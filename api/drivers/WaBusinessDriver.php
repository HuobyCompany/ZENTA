<?php
declare(strict_types=1);

/**
 * Ormawa 2.0 - WhatsApp Business API Integration Helper
 * Mendukung Fonnte, Wablas, dan driver extensible lainnya.
 */
class WaBusinessDriver {
    public static function send(array $org, string $to, string $message): array {
        $provider = strtolower(trim((string)($org['wa_business_provider'] ?? 'fonnte')));
        $apiKey = trim((string)($org['wa_business_api_key'] ?? ''));

        if (empty($apiKey) || empty($to)) {
            return ['success' => false, 'error' => 'API key WA Business atau nomor tujuan kosong'];
        }

        $cleanTo = preg_replace('/^0/', '62', preg_replace('/[^0-9]/', '', $to));

        try {
            switch ($provider) {
                case 'fonnte':
                    return self::sendFonnte($apiKey, $cleanTo, $message);
                case 'wablas':
                    return self::sendWablas($apiKey, $cleanTo, $message);
                default:
                    return self::sendFonnte($apiKey, $cleanTo, $message);
            }
        } catch (\Throwable $e) {
            error_log('WaBusinessDriver Error: ' . $e->getMessage());
            return ['success' => false, 'error' => $e->getMessage()];
        }
    }

    private static function sendFonnte(string $apiKey, string $target, string $message): array {
        $ch = curl_init('https://api.fonnte.com/send');
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST           => true,
            CURLOPT_POSTFIELDS     => [
                'target' => $target,
                'message' => $message,
                'countryCode' => '62'
            ],
            CURLOPT_HTTPHEADER     => [
                'Authorization: ' . $apiKey
            ],
            CURLOPT_TIMEOUT        => 10
        ]);
        $response = curl_exec($ch);
        $err = curl_error($ch);
        curl_close($ch);

        if ($err) {
            return ['success' => false, 'error' => $err];
        }
        $data = json_decode((string)$response, true);
        return ['success' => true, 'response' => $data];
    }

    private static function sendWablas(string $apiKey, string $target, string $message): array {
        $ch = curl_init('https://solo.wablas.com/api/send-message');
        $payload = json_encode([
            'phone' => $target,
            'message' => $message
        ]);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST           => true,
            CURLOPT_POSTFIELDS     => $payload,
            CURLOPT_HTTPHEADER     => [
                'Authorization: ' . $apiKey,
                'Content-Type: application/json'
            ],
            CURLOPT_TIMEOUT        => 10
        ]);
        $response = curl_exec($ch);
        $err = curl_error($ch);
        curl_close($ch);

        if ($err) {
            return ['success' => false, 'error' => $err];
        }
        $data = json_decode((string)$response, true);
        return ['success' => true, 'response' => $data];
    }
}
