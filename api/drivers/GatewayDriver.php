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

    /**
     * Membuat sesi / invoice pembayaran.
     * Mengembalikan parameter siap pakai untuk frontend:
     * - Midtrans: token Snap
     * - Xendit/Tripay/Duitku: invoice_url
     */
    public function createTransaction(array $order, array $items = []): array {
        switch ($this->provider) {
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
            'midtrans' => (float)($body['gross_amount'] ?? $body['amount'] ?? 0),
            'xendit'   => (float)($body['paid_amount'] ?? $body['amount'] ?? 0),
            default    => (float)($body['amount'] ?? 0),
        };
    }
}
