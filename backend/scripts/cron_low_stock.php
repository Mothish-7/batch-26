<?php
/**
 * cron_low_stock.php - Standalone script to send low stock alerts
 */

require_once __DIR__ . '/../db_connect.php';
require_once __DIR__ . '/../mail_helper.php';

// Ensure this script can only be run via CLI or from a secure source
if (php_sapi_name() !== 'cli') {
    // Simple key-based auth for web triggering (if needed)
    // define('CRON_KEY', 'some_secure_key');
    // if ($_GET['key'] !== CRON_KEY) die('Unauthorized');
}

try {
    // 1. Fetch all low stock products across all companies
    $stmt = $pdo->query("SELECT * FROM products WHERE quantity <= min_stock");
    $allLowStock = $stmt->fetchAll();

    if (empty($allLowStock)) {
        error_log("[CRON_LOW_STOCK] No low stock items found.");
        exit;
    }

    // 2. Group products by company_id and status
    $companyAlerts = [];
    foreach ($allLowStock as $product) {
        $status = ($product['quantity'] <= 0) ? 'out_of_stock' : 'low_stock';
        $companyAlerts[$product['company_id']][$status][] = $product;
    }

    // 3. For each company, fetch admins who want alerts
    foreach ($companyAlerts as $companyId => $alerts) {
        $stmt = $pdo->prepare("
            SELECT u.email, n.low_stock_alerts 
            FROM users u
            JOIN notification_settings n ON u.user_id = n.user_id
            WHERE u.company_id = ? AND u.role = 'admin' AND n.low_stock_alerts = 1
        ");
        $stmt->execute([$companyId]);
        $admins = $stmt->fetchAll();

        foreach ($admins as $admin) {
            // Send Out of Stock Alerts first (higher priority)
            if (!empty($alerts['out_of_stock'])) {
                error_log("[CRON_STOCK] Sending OUT OF STOCK alert to {$admin['email']}");
                sendOutOfStockAlert($admin['email'], $alerts['out_of_stock']);
            }

            // Send Low Stock Alerts
            if (!empty($alerts['low_stock'])) {
                error_log("[CRON_STOCK] Sending LOW STOCK alert to {$admin['email']}");
                sendLowStockAlert($admin['email'], $alerts['low_stock']);
            }
        }
    }

    echo "Stock notifications (Out of Stock & Low Stock) processed.\n";

} catch (Exception $e) {
    error_log("[CRON_LOW_STOCK] FATAL ERROR: " . $e->getMessage());
    echo "Error occurred: " . $e->getMessage() . "\n";
}
