<?php
require_once 'backend/db_connect.php';
header('Content-Type: application/json');
try {
    $stmt = $pdo->query("SELECT id, name, sku, barcode FROM products");
    echo json_encode($stmt->fetchAll(PDO::FETCH_ASSOC));
} catch (Exception $e) {
    echo json_encode(['error' => $e->getMessage()]);
}
?>
