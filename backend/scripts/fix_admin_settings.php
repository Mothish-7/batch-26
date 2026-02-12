<?php
/**
 * fix_admin_settings.php - Force enable all notifications for admin users
 */

require_once __DIR__ . '/../db_connect.php';

try {
    // 1. Get all admin user IDs
    $stmt = $pdo->query("SELECT user_id, email FROM users WHERE role = 'admin'");
    $admins = $stmt->fetchAll();

    echo "Found " . count($admins) . " admin users.\n";

    foreach ($admins as $admin) {
        $userId = $admin['user_id'];
        $email = $admin['email'];

        // 2. UPSERT into notification_settings
        $sql = "INSERT INTO notification_settings (user_id, email_notifications, low_stock_alerts, order_updates, weekly_reports)
                VALUES (?, 1, 1, 1, 1)
                ON DUPLICATE KEY UPDATE
                email_notifications = 1,
                low_stock_alerts = 1,
                order_updates = 1,
                weekly_reports = 1";
        
        $stmtUp = $pdo->prepare($sql);
        $stmtUp->execute([$userId]);
        
        echo "   [ENABLED] Notifications for $email\n";
    }

    echo "\nAll Admin settings are now ON.\n";

} catch (Exception $e) {
    echo "ERROR: " . $e->getMessage() . "\n";
}
