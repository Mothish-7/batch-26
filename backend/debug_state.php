<?php
require_once 'db_connect.php';

header('Content-Type: text/html; charset=utf-8');

echo "<h1>System Debugger</h1>";

echo "<h2>1. Session Data</h2>";
echo "<pre>";
print_r($_SESSION);
echo "</pre>";

if (!isset($_SESSION['company_id'])) {
    echo "<p style='color: red;'>No company_id in session!</p>";
} else {
    $companyId = $_SESSION['company_id'];
    $userId = $_SESSION['user_id'];

    echo "<h2>2. Database Counts for Company [$companyId]</h2>";
    
    try {
        // Products
        $stmt = $pdo->prepare("SELECT COUNT(*) as total FROM products WHERE company_id = ?");
        $stmt->execute([$companyId]);
        $count = $stmt->fetch()['total'];
        echo "Products: <strong>$count</strong><br>";

        // Orders
        $stmt = $pdo->prepare("SELECT COUNT(*) as total FROM orders WHERE company_id = ?");
        $stmt->execute([$companyId]);
        $count = $stmt->fetch()['total'];
        echo "Orders: <strong>$count</strong><br>";

        // Users
        $stmt = $pdo->prepare("SELECT COUNT(*) as total FROM users WHERE company_id = ?");
        $stmt->execute([$companyId]);
        $count = $stmt->fetch()['total'];
        echo "Users in company: <strong>$count</strong><br>";

        echo "<h2>3. User Record</h2>";
        $stmt = $pdo->prepare("SELECT * FROM users WHERE user_id = ?");
        $stmt->execute([$userId]);
        $user = $stmt->fetch();
        echo "<pre>";
        print_r($user);
        echo "</pre>";

        echo "<h2>4. Company Record</h2>";
        $stmt = $pdo->prepare("SELECT * FROM companies WHERE company_id = ?");
        $stmt->execute([$companyId]);
        $company = $stmt->fetch();
        echo "<pre>";
        print_r($company);
        echo "</pre>";

    } catch (Exception $e) {
        echo "<p style='color: red;'>Error: " . $e->getMessage() . "</p>";
    }
}
