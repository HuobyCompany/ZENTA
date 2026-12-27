<?php
declare(strict_types=1);

/**
 * Ormawa 2.0 - Payment Gateway Driver Agnostik
 * Menghubungkan Midtrans, Xendit, Tripay, Duitku ke sistem Ormawa.
 */
class GatewayDriver {
    protected array $org;
    protected string $provider;
    protected string $serverKey;
    protected string $clientKey;
    protected string $mode;

    public function __construct(array $org) {
        $this->org = $org;
        $this->provider = strtolower(trim((string)($org['payment_gateway_provider'] ?? 'midtrans')));
        $this->serverKey = trim((string)($org['payment_gateway_server_key'] ?? ''));
        $this->clientKey = trim((string)($org['payment_gateway_client_key'] ?? ''));
        $this->mode = strtolower(trim((string)($org['payment_gateway_mode'] ?? 'sandbox')));
    }

    public static function make(array $org): self {
        return new self($org);
    }

    public function getClientKey(): string {
        return $this->clientKey;
    }

    public function getMode(): string {
        return $this->mode;
    }

    public function getProvider(): string {
        return $this->provider;
    }

    private function applyCaBundle($ch): void {
        $host = explode(':', (string)($_SERVER['HTTP_HOST'] ?? 'localhost'))[0];
        $isLocal = in_array($host, ['localhost', '127.0.0.1'], true) || php_sapi_name() === 'cli';
        if ($isLocal) {
            curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
            return;
        }
        if (ini_get('curl.cainfo') || ini_get('openssl.cafile')) return;
        foreach ([
            'C:\\xampp\\apache\\bin\\curl-ca-bundle.crt',
            'C:\\xampp\\php\\extras\\ssl\\cacert.pem',
        ] as $caPath) {
            if (is_file($caPath)) {
                curl_setopt($ch, CURLOPT_CAINFO, $caPath);
                return;
            }
        }
    }

    private function dokuBaseUrl(): string {
        return $this->mode === 'production'
            ? 'https://api.doku.com'
            : 'https://api-sandbox.doku.com';
    }

    private function generateUuidV4(): string {
        $data = random_bytes(16);
        $data[6] = chr((ord($data[6]) & 0x0f) | 0x40);
        $data[8] = chr((ord($data[8]) & 0x3f) | 0x80);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($data), 4));
    }

    private function buildDokuSignature(string $requestId, string $timestamp, string $requestTarget, ?string $rawBody = null): string {
        $lines = [
            'Client-Id:' . $this->clientKey,
            'Request-Id:' . $requestId,
            'Request-Timestamp:' . $timestamp,
            'Request-Target:' . $requestTarget,
        ];
        if ($rawBody !== null) {
            $digest = base64_encode(hash('sha256', $rawBody, true));
            $lines[] = 'Digest:' . $digest;
        }
        $component = implode("\n", $lines);
        return 'HMACSHA256=' . base64_encode(hash_hmac('sha256', $component, $this->serverKey, true));
    }

    /**
     * Cek status transaksi langsung ke provider (Midtrans / DOKU).
     */
    public function checkTransactionStatus(string $orderId): array {
        return match ($this->provider) {
            'doku' => $this->checkDokuStatus($orderId),
            'midtrans' => $this->checkMidtransStatus($orderId),
            default => ['error' => 'Provider ' . $this->provider . ' tidak mendukung cek status langsung'],
        };
    }

    /**
     * Cek status transaksi langsung ke DOKU Checkout Status API (/orders/v1/status/{invoice_number}).
     */
    public function checkDokuStatus(string $invoiceNumber): array {
        if (empty($this->serverKey) || empty($this->clientKey) || $invoiceNumber === '') {
            return ['error' => 'Client ID, Secret Key DOKU, atau invoice number kosong'];
        }

        $target = '/orders/v1/status/' . rawurlencode($invoiceNumber);
        $endpoint = $this->dokuBaseUrl() . $target;
        $requestId = $this->generateUuidV4();
        $timestamp = gmdate('Y-m-d\TH:i:s\Z');
        $signature = $this->buildDokuSignature($requestId, $timestamp, $target, null);

        $ch = curl_init($endpoint);
        $this->applyCaBundle($ch);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => [
                'Accept: application/json',
                'Client-Id: ' . $this->clientKey,
                'Request-Id: ' . $requestId,
                'Request-Timestamp: ' . $timestamp,
                'Signature: ' . $signature,
            ],
            CURLOPT_TIMEOUT => 15,
        ]);
        $res = curl_exec($ch);
        $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);

        if ($err) {
            return ['error' => $err];
        }
        $json = json_decode((string)$res, true);
        if (!is_array($json)) {
            return ['error' => 'Respons DOKU tidak valid (HTTP ' . $httpCode . ')'];
        }
        if ($httpCode >= 400 && empty($json['transaction']['status'])) {
            $msg = $json['error']['message'] ?? $json['message'][0] ?? $json['message'] ?? ('DOKU API error (HTTP ' . $httpCode . ')');
            return ['error' => is_string($msg) ? $msg : json_encode($msg), 'raw' => $json];
        }
        return $json;
    }

    /**
     * Cek status transaksi langsung ke Midtrans Core API (/v2/{order_id}/status).
     * Berguna untuk sinkronisasi di localhost atau sebagai fallback webhook.
     */
    public function checkMidtransStatus(string $orderId): array {
        if (empty($this->serverKey) || $orderId === '') {
            return ['error' => 'Server key atau order ID kosong'];
        }
        $endpoint = $this->mode === 'production'
            ? 'https://api.midtrans.com/v2/' . rawurlencode($orderId) . '/status'
            : 'https://api.sandbox.midtrans.com/v2/' . rawurlencode($orderId) . '/status';

        $ch = curl_init($endpoint);
        $this->applyCaBundle($ch);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => [
                'Accept: application/json',
                'Authorization: Basic ' . base64_encode($this->serverKey . ':')
            ],
            CURLOPT_TIMEOUT => 15
        ]);
        $res = curl_exec($ch);
        $err = curl_error($ch);
        curl_close($ch);

        if ($err) {
            return ['error' => $err];
        }
        return json_decode((string)$res, true) ?: ['error' => 'Respons Midtrans tidak valid'];
    }

    /**
     * Membuat transaksi QRIS langsung via Midtrans Core API (/v2/charge)
     * tanpa menggunakan popup template Snap.
     * Mencoba beberapa channel QRIS/GoPay secara berurutan bila salah satu belum diaktifkan.
     */
    public function createMidtransQris(array $order, bool $forceNew = false): array {
        if (empty($this->serverKey)) {
            return ['error' => 'Server Key Midtrans belum dikonfigurasi'];
        }

        $endpoint = $this->mode === 'production'
            ? 'https://api.midtrans.com/v2/charge'
            : 'https://api.sandbox.midtrans.com/v2/charge';

        $baseOrderCode = (string)($order['order_code'] ?: ('ORD-' . $order['id']));
        $grossAmount = max(1, (int)round((float)($order['total'] ?? 0)));

        $doCharge = function (string $midtransOrderId, array $channelSpec) use ($endpoint, $grossAmount, $order): array {
            $payload = array_merge($channelSpec, [
                'transaction_details' => [
                    'order_id' => $midtransOrderId,
                    'gross_amount' => $grossAmount
                ],
                'customer_details' => [
                    'first_name' => $order['buyer_name'] ?? 'Pembeli Ormawa',
                    'email' => $order['buyer_email'] ?: 'pembeli@ormawa.local',
                    'phone' => $order['buyer_phone'] ?? ''
                ]
            ]);

            $ch = curl_init($endpoint);
            $this->applyCaBundle($ch);
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_POST => true,
                CURLOPT_POSTFIELDS => json_encode($payload),
                CURLOPT_HTTPHEADER => [
                    'Content-Type: application/json',
                    'Accept: application/json',
                    'Authorization: Basic ' . base64_encode($this->serverKey . ':')
                ],
                CURLOPT_TIMEOUT => 15
            ]);
            $res = curl_exec($ch);
            $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            $err = curl_error($ch);
            curl_close($ch);

            return [$httpCode, $err, json_decode((string)$res, true) ?: []];
        };

        $channelAttempts = [
            ['payment_type' => 'qris', 'qris' => ['acquirer' => 'gopay']],
            ['payment_type' => 'qris', 'qris' => ['acquirer' => 'airpay shopee']],
            ['payment_type' => 'gopay'],
        ];

        $midtransOrderId = $forceNew ? ($baseOrderCode . '-Q' . substr((string)time(), -4)) : $baseOrderCode;
        $httpCode = 0;
        $err = '';
        $json = [];
        $channelNotActivated = false;

        foreach ($channelAttempts as $idx => $channelSpec) {
            if ($idx > 0) {
                $midtransOrderId = $baseOrderCode . '-Q' . substr((string)time(), -4) . random_int(10, 99);
            }
            [$httpCode, $err, $json] = $doCharge($midtransOrderId, $channelSpec);

            // Jika terjadi HTTP 409 Conflict (order_id sudah pernah di-charge di Midtrans), buat ID percobaan baru
            if (!$err && ($httpCode === 409 || (int)($json['status_code'] ?? 0) === 409)) {
                $midtransOrderId = $baseOrderCode . '-Q' . substr((string)time(), -4) . random_int(10, 99);
                [$httpCode, $err, $json] = $doCharge($midtransOrderId, $channelSpec);
            }

            if ($err) {
                return ['error' => $err];
            }

            $statusCode = (string)($json['status_code'] ?? '');
            $errMsg = (string)($json['status_message'] ?? $json['error_messages'][0] ?? '');
            $isChannelDisabled = (
                $httpCode === 402
                || $statusCode === '402'
                || stripos($errMsg, 'not activated') !== false
                || stripos($errMsg, 'pop id') !== false
            );

            if ($httpCode < 400 && ($statusCode === '' || (int)$statusCode < 400)) {
                $channelNotActivated = false;
                break;
            }

            if ($isChannelDisabled) {
                $channelNotActivated = true;
                continue;
            }

            // Error lain (mis. server key salah, parameter invalid, dll): langsung kembalikan
            return [
                'error' => $errMsg !== '' ? $errMsg : ('Midtrans Core API error (HTTP ' . $httpCode . ')'),
                'status_code' => $statusCode,
                'raw' => $json
            ];
        }

        $statusCode = (string)($json['status_code'] ?? '');
        if ($channelNotActivated || $httpCode >= 400 || ($statusCode !== '' && (int)$statusCode >= 400)) {
            $errMsg = $json['status_message'] ?? $json['error_messages'][0] ?? ('Midtrans Core API error (HTTP ' . $httpCode . ')');
            return [
                'error' => $errMsg,
                'status_code' => $statusCode,
                'fallback_snap' => $channelNotActivated,
                'raw' => $json
            ];
        }

        $qrUrl = null;
        if (!empty($json['actions']) && is_array($json['actions'])) {
            foreach ($json['actions'] as $act) {
                $actName = $act['name'] ?? '';
                if (($actName === 'generate-qr-code' || $actName === 'generate-qr-code-v2') && !empty($act['url'])) {
                    $qrUrl = $act['url'];
                    break;
                }
            }
        }

        return [
            'type' => 'qris',
            'provider' => 'midtrans',
            'order_code' => $baseOrderCode,
            'midtrans_order_id' => $midtransOrderId,
            'amount' => $grossAmount,
            'transaction_id' => $json['transaction_id'] ?? null,
            'transaction_status' => $json['transaction_status'] ?? 'pending',
            'qr_url' => $qrUrl,
            'qr_string' => $json['qr_string'] ?? null,
            'expiry_time' => $json['expiry_time'] ?? null
        ];
    }

    /**
     * Membuat sesi / invoice pembayaran.
     * Mengembalikan parameter siap pakai untuk frontend:
     * - Midtrans: token Snap
     * - Xendit/Tripay/Duitku: invoice_url
     */
    public function createTransaction(array $order, array $items = []): array {
        switch ($this->provider) {
            case 'doku':
                return $this->createDokuCheckout($order, $items);
            case 'midtrans':
                return $this->createMidtransSnap($order, $items);
            case 'xendit':
                return $this->createXenditInvoice($order);
            case 'tripay':
                return $this->createTripayClosed($order, $items);
            case 'duitku':
                return $this->createDuitkuInvoice($order);
            default:
                return $this->createMidtransSnap($order, $items);
        }
    }

    private function createDokuCheckout(array $order, array $items = []): array {
        if (empty($this->serverKey) || empty($this->clientKey)) {
            return [
                'type' => 'error',
                'provider' => 'doku',
                'error' => 'Client ID atau Secret Key DOKU belum dikonfigurasi'
            ];
        }

        $target = '/checkout/v1/payment';
        $endpoint = $this->dokuBaseUrl() . $target;
        $invoiceNumber = (string)($order['order_code'] ?: ('ORD-' . $order['id']));
        $amount = max(1, (int)round((float)($order['total'] ?? 0)));

        $customerPhone = preg_replace('/[^0-9]/', '', (string)($order['buyer_phone'] ?? ''));
        $customer = [
            'id' => 'CUST-' . substr(md5((string)($order['buyer_email'] ?? $invoiceNumber)), 0, 10),
            'name' => trim((string)($order['buyer_name'] ?? '')) ?: 'Pembeli Ormawa',
            'email' => trim((string)($order['buyer_email'] ?? '')) ?: 'pembeli@ormawa.local',
        ];
        if ($customerPhone !== '') {
            $customer['phone'] = $customerPhone;
        }

        $payload = [
            'order' => [
                'amount' => $amount,
                'invoice_number' => $invoiceNumber,
                'currency' => 'IDR',
            ],
            'payment' => [
                'payment_due_date' => 60,
            ],
            'customer' => $customer,
        ];

        $rawBody = json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        $requestId = $this->generateUuidV4();
        $timestamp = gmdate('Y-m-d\TH:i:s\Z');
        $digest = base64_encode(hash('sha256', (string)$rawBody, true));
        $signature = $this->buildDokuSignature($requestId, $timestamp, $target, (string)$rawBody);

        $ch = curl_init($endpoint);
        $this->applyCaBundle($ch);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $rawBody,
            CURLOPT_HTTPHEADER => [
                'Content-Type: application/json',
                'Accept: application/json',
                'Client-Id: ' . $this->clientKey,
                'Request-Id: ' . $requestId,
                'Request-Timestamp: ' . $timestamp,
                'Digest: ' . $digest,
                'Signature: ' . $signature,
            ],
            CURLOPT_TIMEOUT => 20,
        ]);
        $res = curl_exec($ch);
        $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);

        if ($err) {
            return ['type' => 'error', 'provider' => 'doku', 'error' => $err];
        }

        $json = json_decode((string)$res, true) ?: [];
        $paymentUrl = $json['response']['payment']['url'] ?? $json['payment']['url'] ?? null;
        if ($httpCode >= 400 || empty($paymentUrl)) {
            $errMsg = $json['error']['message']
                ?? (is_array($json['message'] ?? null) ? implode(', ', $json['message']) : ($json['message'] ?? ''))
                ?: ('DOKU Checkout error (HTTP ' . $httpCode . ')');
            return [
                'type' => 'error',
                'provider' => 'doku',
                'error' => $errMsg,
                'raw' => $json,
            ];
        }

        return [
            'type' => 'redirect',
            'provider' => 'doku',
            'redirect_url' => $paymentUrl,
            'invoice_number' => $json['response']['order']['invoice_number'] ?? $json['order']['invoice_number'] ?? $invoiceNumber,
            'order_code' => $invoiceNumber,
            'expired_date' => $json['response']['payment']['expired_date'] ?? $json['payment']['expired_date'] ?? null,
            'raw' => $json,
        ];
    }

    private function createMidtransSnap(array $order, array $items): array {
        if (empty($this->serverKey)) {
            // Jika belum diisi key-nya, sediakan mock snap token untuk sandbox testing
            return [
                'type' => 'snap',
                'provider' => 'midtrans',
                'is_mock' => true,
                'snap_token' => 'mock_snap_' . bin2hex(random_bytes(16)),
                'redirect_url' => null,
                'order_code' => $order['order_code']
            ];
        }

        $endpoint = $this->mode === 'production'
            ? 'https://app.midtrans.com/snap/v1/transactions'
            : 'https://app.sandbox.midtrans.com/snap/v1/transactions';

        $payload = [
            'transaction_details' => [
                'order_id' => $order['order_code'] ?: ('ORD-' . $order['id']),
                'gross_amount' => (int)round((float)$order['total'])
            ],
            'customer_details' => [
                'first_name' => $order['buyer_name'] ?? 'Pembeli Ormawa',
                'email' => $order['buyer_email'] ?: 'pembeli@ormawa.local',
                'phone' => $order['buyer_phone'] ?? ''
            ]
        ];

        $ch = curl_init($endpoint);
        $this->applyCaBundle($ch);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => json_encode($payload),
            CURLOPT_HTTPHEADER => [
                'Content-Type: application/json',
                'Accept: application/json',
                'Authorization: Basic ' . base64_encode($this->serverKey . ':')
            ],
            CURLOPT_TIMEOUT => 15
        ]);
        $res = curl_exec($ch);
        $err = curl_error($ch);
        curl_close($ch);

        if ($err) {
            return ['type' => 'snap', 'error' => $err];
        }

        $json = json_decode((string)$res, true) ?: [];
        return [
            'type' => 'snap',
            'provider' => 'midtrans',
            'snap_token' => $json['token'] ?? null,
            'redirect_url' => $json['redirect_url'] ?? null,
            'order_code' => $order['order_code'],
            'raw' => $json
        ];
    }

    private function createXenditInvoice(array $order): array {
        if (empty($this->serverKey)) {
            return [
                'type' => 'redirect',
                'provider' => 'xendit',
                'is_mock' => true,
                'invoice_url' => 'https://checkout-staging.xendit.co/web/mock_' . $order['order_code']
            ];
        }

        $endpoint = 'https://api.xendit.co/v2/invoices';
        $payload = [
            'external_id' => $order['order_code'] ?: ('ORD-' . $order['id']),
            'amount' => (int)round((float)$order['total']),
            'payer_email' => $order['buyer_email'] ?: 'pembeli@ormawa.local',
            'description' => 'Pembayaran Merchandise Ormawa #' . ($order['order_code'] ?: $order['id'])
        ];

        $ch = curl_init($endpoint);
        $this->applyCaBundle($ch);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => json_encode($payload),
            CURLOPT_HTTPHEADER => [
                'Content-Type: application/json',
                'Authorization: Basic ' . base64_encode($this->serverKey . ':')
            ],
            CURLOPT_TIMEOUT => 15
        ]);
        $res = curl_exec($ch);
        curl_close($ch);

        $json = json_decode((string)$res, true) ?: [];
        return [
            'type' => 'redirect',
            'provider' => 'xendit',
            'invoice_url' => $json['invoice_url'] ?? null,
            'order_code' => $order['order_code']
        ];
    }

    private function createTripayClosed(array $order, array $items): array {
        return [
            'type' => 'error',
            'provider' => 'tripay',
            'error' => 'Integrasi provider Tripay belum diaktifkan pada server ini'
        ];
    }

    private function createDuitkuInvoice(array $order): array {
        return [
            'type' => 'error',
            'provider' => 'duitku',
            'error' => 'Integrasi provider Duitku belum diaktifkan pada server ini'
        ];
    }

    /**
     * Verifikasi signature webhook
     */
    public function verifyWebhook(array $headers, array $body): bool {
        $envVal = function_exists('appEnv') ? appEnv('ORMAWA_ENV', 'production') : (getenv('ORMAWA_ENV') ?: 'production');
        $isDev = ((string)$envVal) === 'development';

        // Jika serverKey kosong dan mock test: hanya izinkan dalam mode development
        if (empty($this->serverKey) && !empty($body['is_mock'])) {
            return $isDev;
        }

        if (empty($this->serverKey)) {
            return false;
        }

        switch ($this->provider) {
            case 'doku':
                $normHeaders = [];
                foreach ($headers as $k => $v) {
                    $normHeaders[strtolower((string)$k)] = (string)$v;
                }
                $clientId = $normHeaders['client-id'] ?? '';
                $requestId = $normHeaders['request-id'] ?? '';
                $timestamp = $normHeaders['request-timestamp'] ?? '';
                $signature = $normHeaders['signature'] ?? '';
                if ($clientId === '' || $requestId === '' || $timestamp === '' || $signature === '') {
                    return false;
                }
                if ($this->clientKey !== '' && !hash_equals($this->clientKey, $clientId)) {
                    return false;
                }
                $rawBody = file_get_contents('php://input');
                if ($rawBody === false || $rawBody === '') {
                    $rawBody = json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
                }
                $requestTarget = parse_url((string)($_SERVER['REQUEST_URI'] ?? '/api/index.php'), PHP_URL_PATH) ?: '/api/index.php';
                $expected = $this->buildDokuSignature($requestId, $timestamp, $requestTarget, (string)$rawBody);
                return hash_equals($expected, $signature);

            case 'midtrans':
                $orderId = (string)($body['order_id'] ?? '');
                $statusCode = (string)($body['status_code'] ?? '');
                $grossAmount = (string)($body['gross_amount'] ?? '');
                $expected = hash('sha512', $orderId . $statusCode . $grossAmount . $this->serverKey);
                return hash_equals($expected, (string)($body['signature_key'] ?? ''));

            case 'xendit':
                $xCallbackToken = (string)($headers['x-callback-token'] ?? $headers['X-Callback-Token'] ?? '');
                return hash_equals($this->serverKey, $xCallbackToken);

            default:
                return false;
        }
    }

    /**
     * Pastikan status transaksi dari webhook benar-benar sudah lunas/berhasil.
     */
    public function isPaymentSettled(array $body): bool {
        if (!empty($body['is_mock'])) {
            $envVal = function_exists('appEnv') ? appEnv('ORMAWA_ENV', 'production') : (getenv('ORMAWA_ENV') ?: 'production');
            return ((string)$envVal) === 'development';
        }
        switch ($this->provider) {
            case 'doku':
                $txStatus = strtoupper(trim((string)($body['transaction']['status'] ?? $body['order']['status'] ?? '')));
                return in_array($txStatus, ['SUCCESS', 'SETTLED', 'PAID'], true);

            case 'midtrans':
                $txStatus = strtolower(trim((string)($body['transaction_status'] ?? '')));
                $fraudStatus = strtolower(trim((string)($body['fraud_status'] ?? 'accept')));
                return $txStatus === 'settlement' || ($txStatus === 'capture' && $fraudStatus === 'accept');

            case 'xendit':
                $status = strtoupper(trim((string)($body['status'] ?? '')));
                return in_array($status, ['PAID', 'SETTLED'], true);

            default:
                return false;
        }
    }

    /**
     * Ekstrak nominal pembayaran dari payload webhook.
     */
    public function extractPaidAmount(array $body): float {
        return match ($this->provider) {
            'doku'     => (float)($body['order']['amount'] ?? $body['transaction']['amount'] ?? $body['amount'] ?? 0),
            'midtrans' => (float)($body['gross_amount'] ?? $body['amount'] ?? 0),
            'xendit'   => (float)($body['paid_amount'] ?? $body['amount'] ?? 0),
            default    => (float)($body['amount'] ?? 0),
        };
    }
}
