<?php
require_once __DIR__ . '/../db_connect.php';

$sql = file_get_contents(__DIR__ . '/../migrations/005_create_purchase_orders.sql');

try {
    $pdo->exec($sql);
    echo "Migration 005 executed successfully.\n";
} catch (PDOException $e) {
    echo "Migration failed: " . $e->getMessage() . "\n";
}
