<?php
/**
 * RATE LIMITER - Prevent abuse and brute force attacks
 * Tracks requests by IP/user and endpoint, enforces limits
 */

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../db_connect.php';

class RateLimiter {
    private $pdo;
    private $enabled;

    public function __construct($pdo) {
        $this->pdo = $pdo;
        $this->enabled = Config::get('RATE_LIMIT_ENABLED', 'true') === 'true';
    }

    /**
     * Check if request should be allowed
     * @param string $endpoint - endpoint name (e.g., 'login', 'delete', 'backup')
     * @param int $maxAttempts - max attempts allowed
     * @param int $windowSeconds - time window in seconds
     * @param string $identifier - IP or user_id (defaults to IP)
     * @return array ['allowed' => bool, 'remaining' => int, 'reset_at' => timestamp]
     */
    public function check($endpoint, $maxAttempts, $windowSeconds, $identifier = null) {
        if (!$this->enabled) {
            return ['allowed' => true, 'remaining' => $maxAttempts, 'reset_at' => null];
        }

        $identifier = $identifier ?? $this->getIdentifier();
        
        // Clean up expired records first
        $this->cleanup();

        // Check if currently blocked
        $stmt = $this->pdo->prepare("
            SELECT blocked_until, attempts 
            FROM rate_limits 
            WHERE identifier = ? AND endpoint = ?
        ");
        $stmt->execute([$identifier, $endpoint]);
        $record = $stmt->fetch();

        $now = time();

        if ($record) {
            // Check if still blocked
            if ($record['blocked_until']) {
                $blockedUntil = strtotime($record['blocked_until']);
                if ($blockedUntil > $now) {
                    return [
                        'allowed' => false,
                        'remaining' => 0,
                        'reset_at' => $blockedUntil,
                        'message' => 'Too many attempts. Try again in ' . ($blockedUntil - $now) . ' seconds.'
                    ];
                } else {
                    // Block expired, reset
                    $this->reset($identifier, $endpoint);
                    return $this->check($endpoint, $maxAttempts, $windowSeconds, $identifier);
                }
            }

            // Check attempts within window
            $firstAttempt = strtotime($record['first_attempt']);
            $windowExpiry = $firstAttempt + $windowSeconds;

            if ($now > $windowExpiry) {
                // Window expired, reset counter
                $this->reset($identifier, $endpoint);
                $this->increment($identifier, $endpoint);
                return [
                    'allowed' => true,
                    'remaining' => $maxAttempts - 1,
                    'reset_at' => time() + $windowSeconds
                ];
            }

            // Within window
            $attempts = $record['attempts'];

            if ($attempts >= $maxAttempts) {
                // Block user
                $this->block($identifier, $endpoint, $windowSeconds);
                return [
                    'allowed' => false,
                    'remaining' => 0,
                    'reset_at' => time() + $windowSeconds,
                    'message' => 'Rate limit exceeded. Blocked for ' . $windowSeconds . ' seconds.'
                ];
            }

            // Allow but increment
            $this->increment($identifier, $endpoint);
            return [
                'allowed' => true,
                'remaining' => $maxAttempts - $attempts - 1,
                'reset_at' => $windowExpiry
            ];
        }

        // First attempt
        $this->increment($identifier, $endpoint);
        return [
            'allowed' => true,
            'remaining' => $maxAttempts - 1,
            'reset_at' => time() + $windowSeconds
        ];
    }

    /**
     * Increment attempt counter
     */
    private function increment($identifier, $endpoint) {
        $stmt = $this->pdo->prepare("
            INSERT INTO rate_limits (identifier, endpoint, attempts, first_attempt, last_attempt)
            VALUES (?, ?, 1, NOW(), NOW())
            ON DUPLICATE KEY UPDATE 
                attempts = attempts + 1,
                last_attempt = NOW()
        ");
        $stmt->execute([$identifier, $endpoint]);
    }

    /**
     * Block user for specified duration
     */
    private function block($identifier, $endpoint, $duration) {
        $stmt = $this->pdo->prepare("
            UPDATE rate_limits 
            SET blocked_until = DATE_ADD(NOW(), INTERVAL ? SECOND)
            WHERE identifier = ? AND endpoint = ?
        ");
        $stmt->execute([$duration, $identifier, $endpoint]);
    }

    /**
     * Reset rate limit for identifier + endpoint
     */
    public function reset($identifier, $endpoint) {
        $stmt = $this->pdo->prepare("
            DELETE FROM rate_limits 
            WHERE identifier = ? AND endpoint = ?
        ");
        $stmt->execute([$identifier, $endpoint]);
    }

    /**
     * Clean up old records
     */
    private function cleanup() {
        $this->pdo->query("
            DELETE FROM rate_limits 
            WHERE blocked_until IS NOT NULL 
            AND blocked_until < NOW()
        ");
        
        // Also clean up very old unblocked records (older than 24 hours)
        $this->pdo->query("
            DELETE FROM rate_limits 
            WHERE blocked_until IS NULL 
            AND last_attempt < DATE_SUB(NOW(), INTERVAL 24 HOUR)
        ");
    }

    /**
     * Get identifier (IP address or user ID)
     */
    private function getIdentifier() {
        // Prefer user ID if logged in
        if (isset($_SESSION['user_id'])) {
            return 'user_' . $_SESSION['user_id'];
        }

        // Fall back to IP
        return $this->getClientIP();
    }

    /**
     * Get client IP address
     */
    private function getClientIP() {
        if (!empty($_SERVER['HTTP_CLIENT_IP'])) {
            return $_SERVER['HTTP_CLIENT_IP'];
        } elseif (!empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
            return $_SERVER['HTTP_X_FORWARDED_FOR'];
        } else {
            return $_SERVER['REMOTE_ADDR'] ?? 'unknown';
        }
    }
}

?>
