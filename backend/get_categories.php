<?php
require_once 'db_connect.php';

header('Content-Type: application/json');

if (!isset($_SESSION['company_id'])) {
    http_response_code(401);
    echo json_encode(['error' => 'Unauthorized']);
    exit;
}

$companyId = $_SESSION['company_id'];

try {
    $stmt = $pdo->prepare("SELECT DISTINCT category FROM products WHERE company_id = ? AND category IS NOT NULL AND category != '' ORDER BY category ASC");
    $stmt->execute([$companyId]);
    $categories = $stmt->fetchAll(PDO::FETCH_COLUMN);

    echo json_encode($categories);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}
?>
