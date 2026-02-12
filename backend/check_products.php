<?php
require_once __DIR__ . '/db_connect.php';

echo "Checking Products Table...\n";
try {
    $stmt = $pdo->query("SELECT * FROM products");
    $products = $stmt->fetchAll(PDO::FETCH_ASSOC);
    echo "Total Products: " . count($products) . "\n";
    foreach ($products as $p) {
        echo "ID: {$p['id']} | Name: {$p['name']} | Company: {$p['company_id']} | Category: " . ($p['category'] ?? 'N/A') . "\n";
    }
} catch (Exception $e) {
    echo "Error: " . $e->getMessage() . "\n";
}
