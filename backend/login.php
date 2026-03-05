<?php
require_once 'db_connect.php';
require_once 'utils/csrf.php';
require_once 'utils/logger.php';

header('Content-Type: application/json');

// CSRF Protection
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    CSRF::requireToken();
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    // Rate limiting - prevent brute force
    require_once __DIR__ . '/utils/rate_limiter.php';
    $rateLimiter = new RateLimiter($pdo);
    
    $maxAttempts = (int)Config::get('LOGIN_ATTEMPTS_MAX', 5);
    $window = (int)Config::get('LOGIN_ATTEMPTS_WINDOW', 900); // 15 minutes
    
    $rateCheck = $rateLimiter->check('login', $maxAttempts, $window);
    
    if (!$rateCheck['allowed']) {
        sendResponse([
            'error' => $rateCheck['message'] ?? 'Too many login attempts. Please try again later.',
            'retry_after' => $rateCheck['reset_at']
        ], 429);
    }
    
    $data = json_decode(file_get_contents('php://input'), true);

    if (!$data) {
        sendResponse(['error' => 'Invalid input'], 400);
    }

    $email = isset($data['email']) ? trim($data['email']) : '';
    $password = isset($data['password']) ? trim($data['password']) : '';

    if (!$email || !$password) {
        error_log("[LOGIN_DEBUG] Missing email or password. Data: " . print_r($data, true));
        sendResponse(['error' => 'Missing email or password'], 400);
    }
    
    // DEBUG: Log received password details (Keep for now until verified, or verify via user)
    // error_log("[LOGIN_DEBUG] Attempting login for: $email");

    try {
        $stmt = $pdo->prepare("SELECT * FROM users WHERE email = ?");
        $stmt->execute([$email]);
        $user = $stmt->fetch();

        if ($user && password_verify($password, $user['password'])) {
            // Login success - reset rate limit for this IP
            $rateLimiter->reset(
                $rateLimiter->getClientIP ?? $_SERVER['REMOTE_ADDR'],
                'login'
            );
            
            // Login success
            $_SESSION['user_id'] = $user['user_id'];
            $_SESSION['company_id'] = $user['company_id'];
            $_SESSION['role'] = $user['role'];
            $_SESSION['full_name'] = $user['full_name'];

            // Log activity
            Logger::log($pdo, $user['company_id'], $user['user_id'], 'Login', 'User logged in');

            // Update last_login timestamp and is_online status
            $stmtUpdate = $pdo->prepare("UPDATE users SET last_login = CURRENT_TIMESTAMP, is_online = 1 WHERE user_id = ?");
            $stmtUpdate->execute([$user['user_id']]);

            // Fetch user settings for preloading
            $settings = [];
            
            // Get display settings
            $displayStmt = $pdo->prepare("SELECT * FROM display_settings WHERE user_id = ?");
            $displayStmt->execute([$user['user_id']]);
            $displaySettings = $displayStmt->fetch();
            
            // Get notification settings
            $notifStmt = $pdo->prepare("SELECT * FROM notification_settings WHERE user_id = ?");
            $notifStmt->execute([$user['user_id']]);
            $notifSettings = $notifStmt->fetch();
            
            $settings['display'] = $displaySettings ?: [
                'theme' => 'dark',
                'currency' => 'USD',
                'items_per_page' => 25,
                'language' => 'en',
                'date_format' => 'MM/DD/YYYY'
            ];
            
            $settings['notifications'] = $notifSettings ?: [
                'email_notifications' => 1,
                'low_stock_alerts' => 1,
                'order_updates' => 1,
                'weekly_reports' => 0
            ];

            sendResponse([
                'success' => true,
                'message' => 'Login successful',
                'user' => [
                    'userId' => $user['user_id'],
                    'companyId' => $user['company_id'],
                    'fullName' => $user['full_name'],
                    'role' => $user['role'],
                    'email' => $user['email'],
                    'permissions' => $user['permissions'] ? json_decode($user['permissions']) : null
                ],
                'settings' => $settings  // Preloaded settings
            ]);
        } else {
            sendResponse(['error' => 'Invalid email or password'], 401);
        }
    } catch (Exception $e) {
        sendResponse(['error' => 'An error occurred during login: ' . $e->getMessage()], 500);
    }
} else {
    sendResponse(['error' => 'Method not allowed'], 405);
}
