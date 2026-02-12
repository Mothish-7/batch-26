<?php
require_once 'db_connect.php';
require_once 'utils/csrf.php';
header('Content-Type: application/json');

// CSRF Protection
CSRF::requireToken();

if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(['error' => 'Unauthorized']);
    exit;
}

$userId = $_SESSION['user_id'];
$data = json_decode(file_get_contents('php://input'), true);

if (!$data) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid input']);
    exit;
}

try {
    $emailNotify = isset($data['email_notifications']) ? (int)$data['email_notifications'] : 1;
    $lowStock = isset($data['low_stock_alerts']) ? (int)$data['low_stock_alerts'] : 1;
    $orderUpdates = isset($data['order_updates']) ? (int)$data['order_updates'] : 1;
    $weeklyReports = isset($data['weekly_reports']) ? (int)$data['weekly_reports'] : 0;

    // UPSERT Logic
    $sql = "INSERT INTO notification_settings (user_id, email_notifications, low_stock_alerts, order_updates, weekly_reports)
            VALUES (?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
            email_notifications = VALUES(email_notifications),
            low_stock_alerts = VALUES(low_stock_alerts),
            order_updates = VALUES(order_updates),
            weekly_reports = VALUES(weekly_reports)";
    
    $stmt = $pdo->prepare($sql);
    $stmt->execute([$userId, $emailNotify, $lowStock, $orderUpdates, $weeklyReports]);

    sendResponse(['success' => true, 'message' => 'Notification settings saved']);

} catch (Exception $e) {
    sendResponse(['error' => $e->getMessage()], 500);
}
?>
