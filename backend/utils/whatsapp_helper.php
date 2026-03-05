<?php

class WhatsAppHelper {
    private static $apiUrl = 'http://localhost:3000/send-message';

    public static function sendMessage($number, $message) {
        $logFile = __DIR__ . '/../../php_debug.log';
        $timestamp = date('Y-m-d H:i:s');
        
        $data = [
            'number' => $number,
            'message' => $message
        ];

        file_put_contents($logFile, "[$timestamp] WhatsApp Request: " . json_encode($data) . "\n", FILE_APPEND);

        $ch = curl_init(self::$apiUrl);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($data));
        curl_setopt($ch, CURLOPT_HTTPHEADER, [
            'Content-Type: application/json'
        ]);

        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlError = curl_error($ch);
        curl_close($ch);

        file_put_contents($logFile, "[$timestamp] WhatsApp Response ($httpCode): $response | Curl Error: $curlError\n", FILE_APPEND);

        if ($httpCode >= 200 && $httpCode < 300) {
            $result = json_decode($response, true);
            if(isset($result['status']) && $result['status'] === 'success') {
                 return $result;
            } else {
                 return false;
            }
        } else {
            // Log error
            error_log("Failed to send WhatsApp message. HTTP Code: $httpCode. Response: $response. Curl Error: $curlError");
            
            // If connection refused (Curl Error 7 usually, but let's check string)
            if (strpos($curlError, 'Connection refused') !== false || strpos($curlError, "Couldn't connect to server") !== false) {
                return ['status' => 'error', 'message' => 'WhatsApp Bot server is NOT running. Please start the Node.js server.'];
            }

            $result = json_decode($response, true);
            return $result ? $result : ['status' => 'error', 'message' => 'Failed to send message (HTTP ' . $httpCode . ')'];
        }
    }
}
