<?php
require_once 'backend/db_connect.php';
try {
    $pdo->query("UPDATE products SET quantity = 100 WHERE sku = 'SW-003'");
    $pdo->query("UPDATE products SET quantity = 100 WHERE sku = 'GD-002'");
    $pdo->query("UPDATE products SET quantity = 100 WHERE sku = 'SP-001'");
    echo "Stock updated successfully for all test products.";
} catch (Exception $e) {
    echo "Error: " . $e->getMessage();
}
?>
