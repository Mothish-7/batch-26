<?php
require 'backend/db_connect.php';

echo "<h2>Users (Admins & Sub-users)</h2>";
$users = $pdo->query("SELECT id, full_name, role, company_id, email FROM users")->fetchAll(PDO::FETCH_ASSOC);
echo "<pre>";
print_r($users);
echo "</pre>";

echo "<h2>Products</h2>";
$products = $pdo->query("SELECT id, name, company_id, quantity FROM products LIMIT 10")->fetchAll(PDO::FETCH_ASSOC);
echo "<pre>";
print_r($products);
echo "</pre>";

echo "<h2>Suppliers</h2>";
$suppliers = $pdo->query("SELECT id, company_name, company_id FROM suppliers LIMIT 10")->fetchAll(PDO::FETCH_ASSOC);
echo "<pre>";
print_r($suppliers);
echo "</pre>";
?>
