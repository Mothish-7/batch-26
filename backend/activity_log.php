<?php
require_once 'db_connect.php';
header('Content-Type: application/json');

if (!isset($_SESSION['company_id'])) {
    sendResponse(['error' => 'Unauthorized'], 401);
}

$companyId = $_SESSION['company_id'];

try {
    $stmt = $pdo->prepare("SELECT action, details, created_at FROM activity_log WHERE company_id = ? ORDER BY created_at DESC");
    $stmt->execute([$companyId]);
    $activities = $stmt->fetchAll();
    sendResponse($activities);
} catch (Exception $e) {
    sendResponse(['error' => $e->getMessage()], 500);
}
?>
