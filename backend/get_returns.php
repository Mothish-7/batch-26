<?php
require_once 'db_connect.php';

header('Content-Type: application/json');

if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(['error' => 'Unauthorized']);
    exit();
}

$companyId = $_SESSION['company_id'];

try {
    $stmt = $pdo->prepare("
        SELECT r.*, p.name as product_name 
        FROM returns r
        JOIN products p ON r.product_id = p.id
        WHERE r.company_id = ? 
        ORDER BY r.created_at DESC
    ");
    $stmt->execute([$companyId]);
    $returns = $stmt->fetchAll();
    
    echo json_encode($returns);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}
