<?php
/**
 * Logger Utility - Enhanced Audit Logging
 */

class Logger {
    /**
     * Log an action to the activity_log table
     * 
     * @param PDO $pdo - Database connection
     * @param string $companyId - ID of the company
     * @param string $userId - ID of the user performing the action
     * @param string $action - Short description of the action (e.g., 'Update Profile')
     * @param string $details - Detailed description or JSON data
     * @return bool
     */
    public static function log($pdo, $companyId, $userId, $action, $details = '') {
        try {
            $ipAddress = $_SERVER['REMOTE_ADDR'] ?? 'Unknown';
            $userAgent = $_SERVER['HTTP_USER_AGENT'] ?? 'Unknown';
            
            // Handle Proxies
            if (isset($_SERVER['HTTP_X_FORWARDED_FOR'])) {
                $ipAddress = $_SERVER['HTTP_X_FORWARDED_FOR'];
            }

            $stmt = $pdo->prepare("INSERT INTO activity_log (company_id, user_id, ip_address, user_agent, action, details) VALUES (?, ?, ?, ?, ?, ?)");
            return $stmt->execute([
                $companyId,
                $userId,
                $ipAddress,
                $userAgent,
                $action,
                $details
            ]);
        } catch (Exception $e) {
            error_log('Logging failed: ' . $e->getMessage());
            return false;
        }
    }

    /**
     * Log a security-related event (e.g., failed login, CSRF failure)
     */
    public static function security($pdo, $action, $details = '') {
        $companyId = $_SESSION['company_id'] ?? null;
        $userId = $_SESSION['user_id'] ?? null;
        
        return self::log($pdo, $companyId, $userId, '[SECURITY] ' . $action, $details);
    }
}
