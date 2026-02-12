<?php
/**
 * CSRF Protection - Cross-Site Request Forgery Prevention
 * Generates and validates tokens for form submissions
 */

require_once __DIR__ . '/logger.php';

class CSRF {
    private static $tokenName = 'csrf_token';
    private static $tokenExpiry;

    /**
     * Initialize CSRF protection
     */
    public static function init() {
        if (session_status() === PHP_SESSION_NONE) {
            session_start();
        }
        self::$tokenExpiry = (int)Config::get('CSRF_TOKEN_EXPIRY', 3600);
    }

    /**
     * Generate a new CSRF token
     * @return string
     */
    public static function generateToken() {
        self::init();
        
        $token = bin2hex(random_bytes(32));
        $timestamp = time();
        
        $_SESSION[self::$tokenName] = $token;
        $_SESSION[self::$tokenName . '_time'] = $timestamp;
        
        return $token;
    }

    /**
     * Get current CSRF token (generate if doesn't exist)
     * @return string
     */
    public static function getToken() {
        self::init();
        
        if (!isset($_SESSION[self::$tokenName]) || self::isExpired()) {
            return self::generateToken();
        }
        
        return $_SESSION[self::$tokenName];
    }

    /**
     * Validate CSRF token
     * @param string $token - Token to validate
     * @return bool
     */
    public static function validateToken($token) {
        self::init();
        
        if (!isset($_SESSION[self::$tokenName])) {
            return false;
        }
        
        if (self::isExpired()) {
            self::regenerateToken();
            return false;
        }
        
        return hash_equals($_SESSION[self::$tokenName], $token);
    }

    /**
     * Validate token from request
     * Checks POST, headers, and GET (in that order)
     * @return bool
     */
    public static function validateRequest() {
        self::init();
        
        $token = null;
        
        // Check POST
        if (isset($_POST[self::$tokenName])) {
            $token = $_POST[self::$tokenName];
        }
        // Check headers (for AJAX)
        elseif (isset($_SERVER['HTTP_X_CSRF_TOKEN'])) {
            $token = $_SERVER['HTTP_X_CSRF_TOKEN'];
        }
        // Check GET (less secure, use sparingly)
        elseif (isset($_GET[self::$tokenName])) {
            $token = $_GET[self::$tokenName];
        }
        
        if (!$token) {
            return false;
        }
        
        return self::validateToken($token);
    }

    /**
     * Check if token is expired
     * @return bool
     */
    private static function isExpired() {
        if (!isset($_SESSION[self::$tokenName . '_time'])) {
            return true;
        }
        
        $age = time() - $_SESSION[self::$tokenName . '_time'];
        return $age > self::$tokenExpiry;
    }

    /**
     * Regenerate token (after successful use or expiry)
     */
    public static function regenerateToken() {
        return self::generateToken();
    }

    /**
     * Get HTML hidden input field
     * @return string
     */
    public static function getHiddenField() {
        $token = self::getToken();
        return '<input type="hidden" name="' . self::$tokenName . '" value="' . htmlspecialchars($token, ENT_QUOTES, 'UTF-8') . '">';
    }

    /**
     * Get token for JavaScript (AJAX requests)
     * @return array
     */
    public static function getTokenForJS() {
        return [
            'name' => self::$tokenName,
            'value' => self::getToken()
        ];
    }

    /**
     * Require valid CSRF token or die
     * Use at the beginning of POST endpoints
     */
    public static function requireToken() {
        if (!self::validateRequest()) {
            global $pdo;
            $reason = "Unknown";
            if (!isset($_SESSION[self::$tokenName])) {
                $reason = "Missing session token";
            } elseif (!isset($_SERVER['HTTP_X_CSRF_TOKEN']) && !isset($_POST[self::$tokenName])) {
                $reason = "Missing request token header/POST";
            } else {
                $reason = "Token mismatch";
            }

            if (isset($pdo)) {
                Logger::security($pdo, 'CSRF Failure', 'Reason: ' . $reason . ' | Request from ' . ($_SERVER['REQUEST_URI'] ?? 'unknown'));
            }
            
            sendResponse([
                'error' => 'CSRF token validation failed: ' . $reason,
                'code' => 'INVALID_CSRF'
            ], 403);
        }
        
        // REMOVED: self::regenerateToken(); // Rotation can cause issues on multiple clicks
    }
}
