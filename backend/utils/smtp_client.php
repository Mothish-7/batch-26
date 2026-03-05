<?php
/**
 * SimpleSMTPClient.php - A lightweight SMTP client for PHP
 * Handles TLS/STARTTLS authentication for Gmail/Outlook.
 */

class SimpleSMTPClient {
    private $host;
    private $port;
    private $username;
    private $password;
    private $timeout;
    private $socket;
    private $debug = true;

    public function __construct($host, $port, $username, $password, $timeout = 30) {
        $this->host = $host;
        $this->port = $port;
        $this->username = $username;
        $this->password = $password;
        $this->timeout = $timeout;
    }

    private function log($msg) {
        if ($this->debug) {
            error_log("[SMTP_LOG] " . $msg);
        }
    }

    private function getResponse() {
        $response = "";
        while ($str = fgets($this->socket, 515)) {
            $response .= $str;
            if (substr($str, 3, 1) == " ") break;
        }
        $this->log("R: " . trim($response));
        return $response;
    }

    private function sendCommand($cmd) {
        $this->log("S: " . trim($cmd));
        fputs($this->socket, $cmd . "\r\n");
        return $this->getResponse();
    }

    public function send($to, $subject, $body, $fromName = "IMS Notifications") {
        try {
            $this->log("Connecting to {$this->host}:{$this->port}...");
            
            // Create SSL context options to bypass verification
            $sslOptions = [
                'ssl' => [
                    'verify_peer' => false,
                    'verify_peer_name' => false,
                    'allow_self_signed' => true
                ]
            ];
            $context = stream_context_create($sslOptions);
            
            // Use stream_socket_client instead of fsockopen to support context
            $this->socket = stream_socket_client("tcp://{$this->host}:{$this->port}", $errno, $errstr, $this->timeout, STREAM_CLIENT_CONNECT, $context);
            
            if (!$this->socket) throw new Exception("Could not connect: $errstr ($errno)");

            $this->getResponse(); // 220
            $this->sendCommand("EHLO " . gethostname());
            
            // STARTTLS
            $resp = $this->sendCommand("STARTTLS");
            if (substr($resp, 0, 3) != "220") throw new Exception("STARTTLS failed");

            // Enable crypto using the context already attached to the stream
            if (!stream_socket_enable_crypto($this->socket, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) {
                throw new Exception("TLS encryption failed");
            }

            $this->sendCommand("EHLO " . gethostname());

            // Auth
            $resp = $this->sendCommand("AUTH LOGIN");
            if (substr($resp, 0, 3) != "334") throw new Exception("AUTH LOGIN failed");

            $this->sendCommand(base64_encode($this->username));
            $this->sendCommand(base64_encode($this->password));

            // Mail From/To
            $this->sendCommand("MAIL FROM:<{$this->username}>");
            $this->sendCommand("RCPT TO:<{$to}>");

            // Data
            $this->sendCommand("DATA");

            $headers = "MIME-Version: 1.0\r\n";
            $headers .= "Content-type: text/html; charset=iso-8859-1\r\n";
            $headers .= "To: <{$to}>\r\n";
            $headers .= "From: {$fromName} <{$this->username}>\r\n";
            $headers .= "Subject: {$subject}\r\n";
            $headers .= "Date: " . date("r") . "\r\n";
            $headers .= "\r\n";

            $this->sendCommand($headers . $body . "\r\n.");
            $this->sendCommand("QUIT");

            fclose($this->socket);
            return true;
        } catch (Exception $e) {
            $this->log("SMTP Error: " . $e->getMessage());
            if ($this->socket) fclose($this->socket);
            return false;
        }
    }
}
