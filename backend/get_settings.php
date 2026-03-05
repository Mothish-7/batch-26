<?php
require_once 'db_connect.php';
header('Content-Type: application/json');

if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(['error' => 'Unauthorized']);
    exit;
}

$userId = $_SESSION['user_id'];

try {
    // 1. Fetch User & Company Info
    $stmt = $pdo->prepare("
        SELECT u.user_id, u.full_name, u.email, u.phone, u.role, c.company_name 
        FROM users u 
        LEFT JOIN companies c ON u.company_id = c.company_id 
        WHERE u.user_id = ?
    ");
    $stmt->execute([$userId]);
    $user = $stmt->fetch(PDO::FETCH_ASSOC);

    if (!$user) {
        throw new Exception("User not found");
    }

    // 2. Fetch Notification Settings
    $stmtNotif = $pdo->prepare("SELECT email_notifications, low_stock_alerts, order_updates, weekly_reports FROM notification_settings WHERE user_id = ?");
    $stmtNotif->execute([$userId]);
    $notif = $stmtNotif->fetch(PDO::FETCH_ASSOC);

    // Default Notifications
    if (!$notif) {
        $notif = [
            'email_notifications' => 1,
            'low_stock_alerts' => 1,
            'order_updates' => 1,
            'weekly_reports' => 0
        ];
    }

    // Convert to boolean for frontend
    foreach ($notif as $k => $v) $notif[$k] = (bool)$v;


    // 3. Fetch Display Settings
    $stmtDisp = $pdo->prepare("SELECT theme, currency, items_per_page, language, date_format, auto_backup, backup_frequency FROM display_settings WHERE user_id = ?");
    $stmtDisp->execute([$userId]);
    $display = $stmtDisp->fetch(PDO::FETCH_ASSOC);

    // If no personal display settings, inherit company defaults (especially currency)
    if (!$display && isset($user['user_id'])) {
        // Find the admin's display settings for this company
        $stmtAdmin = $pdo->prepare("
            SELECT ds.currency, ds.theme, ds.language
            FROM display_settings ds 
            JOIN users u ON ds.user_id = u.user_id 
            WHERE u.company_id = (SELECT company_id FROM users WHERE user_id = ?) 
            AND u.role = 'admin' 
            LIMIT 1
        ");
        $stmtAdmin->execute([$userId]);
        $adminSettings = $stmtAdmin->fetch(PDO::FETCH_ASSOC);

        $display = [
            'theme' => $adminSettings['theme'] ?? 'dark',
            'currency' => $adminSettings['currency'] ?? 'USD',
            'items_per_page' => 25,
            'language' => $adminSettings['language'] ?? 'en',
            'date_format' => 'MM/DD/YYYY',
            'auto_backup' => 1,
            'backup_frequency' => 'daily'
        ];
    }

    $display['auto_backup'] = (bool)$display['auto_backup'];

    // 4. Fetch Security Settings (Masked)
    $stmtSec = $pdo->prepare("SELECT two_factor, session_timeout FROM admin_security WHERE user_id = ?");
    $stmtSec->execute([$userId]);
    $security = $stmtSec->fetch(PDO::FETCH_ASSOC);

    if (!$security) {
        $security = [
            'two_factor' => 0,
            'session_timeout' => 30
        ];
    }
    $security['two_factor'] = (bool)$security['two_factor'];

    // Construct Response
    $response = [
        'user_id' => $user['user_id'],
        'full_name' => $user['full_name'] ?? '',
        'email' => $user['email'] ?? '',
        'phone' => $user['phone'] ?? '',
        'role' => $user['role'],
        'company_name' => $user['company_name'] ?? 'IMS GLOBAL',
        'settings' => [
            'notifications' => $notif,
            'display' => $display,
            'security' => $security
        ]
    ];

    sendResponse($response);

} catch (Exception $e) {
    error_log("Settings Fetch Error: " . $e->getMessage());
    sendResponse(['error' => $e->getMessage()], 500);
}
?>
