<?php
/**
 * mail_helper.php - Email Dispatch Utility for IMS
 */

require_once __DIR__ . '/utils/smtp_client.php';

function sendIMSEmail($to, $subject, $body) {
    // Gmail SMTP Settings
    $host = 'smtp.gmail.com';
    $port = 587;
    $username = 'szaglobalims@gmail.com';
    $password = 'gdjxzxdveztxgnli';

    $mailer = new SimpleSMTPClient($host, $port, $username, $password);
    $result = $mailer->send($to, $subject, $body);

    // Log the result
    $logEntry = "[" . date('Y-m-d H:i:s') . "] TO: $to | SUBJECT: $subject | STATUS: " . ($result ? "SUCCESS" : "FAILED") . "\n";
    if (!$result) {
        $logEntry .= "ERROR: Check PHP error log for SMTP_LOG entries.\n";
    }
    $logEntry .= "--------------------------------------------------------\n";
    file_put_contents(__DIR__ . '/emails.log', $logEntry, FILE_APPEND);
    
    return $result;
}

/**
 * Send Low Stock notification
 */
function sendLowStockAlert($adminEmail, $products) {
    if (empty($products)) return;

    $subject = "⚠️ Low Stock Alert - Inventory Management System";
    $body = "<h2>Low Stock Alert</h2>";
    $body .= "<p>The following items have reached or fallen below their minimum stock levels:</p>";
    $body .= "<table border='1' cellpadding='10' cellspacing='0'>";
    $body .= "<tr><th>Product</th><th>SKU</th><th>Quantity</th><th>Min Stock</th></tr>";
    
    foreach ($products as $p) {
        $body .= "<tr><td>{$p['name']}</td><td>{$p['sku']}</td><td><b>{$p['quantity']}</b></td><td>{$p['min_stock']}</td></tr>";
    }
    
    $body .= "</table>";
    $body .= "<p><a href='#'>Login to Dashboard</a> to restock these items.</p>";
    
    return sendIMSEmail($adminEmail, $subject, $body);
}

/**
 * Send Out of Stock notification
 */
function sendOutOfStockAlert($adminEmail, $products) {
    if (empty($products)) return;

    $subject = "🛑 CRITICAL: Out of Stock Alert - IMS";
    $body = "<h2>Out of Stock Alert</h2>";
    $body .= "<p style='color: red; font-weight: bold;'>The following items are completely OUT OF STOCK (Zero Quantity):</p>";
    $body .= "<table border='1' cellpadding='10' cellspacing='0' style='border-collapse: collapse; border: 1px solid #ff0000;'>";
    $body .= "<tr style='background: #ffe6e6;'><th>Product</th><th>SKU</th><th>Quantity</th></tr>";
    
    foreach ($products as $p) {
        $body .= "<tr><td>{$p['name']}</td><td>{$p['sku']}</td><td style='color: red;'><b>0</b></td></tr>";
    }
    
    $body .= "</table>";
    $body .= "<p>Please restock these items immediately to avoid losing sales.</p>";
    $body .= "<p><a href='#'>Login to Dashboard</a></p>";
    
    return sendIMSEmail($adminEmail, $subject, $body);
}

/**
 * Send Weekly Report notification
 */
function sendWeeklyReportEmail($adminEmail, $reportData) {
    $subject = "📊 Weekly Inventory & Sales Report";
    $body = "<h2>Weekly Summary Report</h2>";
    $body .= "<p>Here is your summary for the week:</p>";
    $body .= "<ul>";
    $body .= "<li>Total Revenue: ₹" . number_format($reportData['totalRevenue'], 2) . "</li>";
    $body .= "<li>Total Orders: " . $reportData['totalOrders'] . "</li>";
    $body .= "<li>Top Item: " . ($reportData['topItem'] ?? 'N/A') . "</li>";
    $body .= "</ul>";
    $body .= "<p>Full report available in the <a href='#'>Admin Portal</a>.</p>";
    
    return sendIMSEmail($adminEmail, $subject, $body);
}
?>
