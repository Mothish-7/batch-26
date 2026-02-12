<?php
session_start();
require_once 'backend/db_connect.php';

echo "=== SESSION DIAGNOSTICS ===\n";
echo "Session ID: " . session_id() . "\n";
echo "Session data:\n";
print_r($_SESSION);
echo "\n";

if (!isset($_SESSION['company_id'])) {
    echo "ERROR: No company_id in session!\n";
    exit;
}

$companyId = $_SESSION['company_id'];

echo "=== DATABASE STATS FOR COMPANY: $companyId ===\n";

// Count products
$stmt = $pdo->prepare("SELECT COUNT(*) as total FROM products WHERE company_id = ?");
$stmt->execute([$companyId]);
$prodCount = $stmt->fetch()['total'];
echo "Products in DB: $prodCount\n";

// Count suppliers
$stmt = $pdo->prepare("SELECT COUNT(*) as total FROM suppliers WHERE company_id = ?");
$stmt->execute([$companyId]);
$suppCount = $stmt->fetch()['total'];
echo "Suppliers in DB: $suppCount\n";

// Check for recent activity
$stmt = $pdo->prepare("SELECT COUNT(*) as total FROM activity_log WHERE company_id = ?");
$stmt->execute([$companyId]);
$logCount = $stmt->fetch()['total'];
echo "Activity Logs in DB: $logCount\n";

echo "\n=== PRODUCT SAMPLES ===\n";
$stmt = $pdo->prepare("SELECT name, sku, company_id FROM products LIMIT 5");
$stmt->execute();
print_r($stmt->fetchAll(PDO::FETCH_ASSOC));

echo "\n=== ALL USERS ===\n";
$stmt = $pdo->prepare("SELECT email, company_id, role FROM users");
$stmt->execute();
print_r($stmt->fetchAll(PDO::FETCH_ASSOC));
?>
