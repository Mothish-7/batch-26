<?php
require_once '../db_connect.php';

header('Content-Type: text/html; charset=utf-8');

echo "<div style='font-family: sans-serif; padding: 20px; max-width: 800px; margin: 0 auto;'>";
echo "<h1 style='color: #2c3e50;'>Database Schema Repair</h1>";
echo "<hr style='border: 0; border-top: 1px solid #eee; margin-bottom: 20px;'>";

try {
    // 1. Add settings column to companies table
    echo "<h3>1. Checking 'companies' table...</h3>";
    $stmt = $pdo->query("SHOW COLUMNS FROM companies LIKE 'settings'");
    if (!$stmt->fetch()) {
        echo "<p>Adding missing 'settings' column to 'companies' table...</p>";
        $pdo->exec("ALTER TABLE companies ADD COLUMN settings TEXT AFTER max_billing_users");
        echo "<p style='color: #27ae60; font-weight: bold;'>✅ 'settings' column added successfully.</p>";
    } else {
        echo "<p style='color: #2980b9;'>ℹ️ 'settings' column already exists.</p>";
    }

    // 2. Add subtotal, discount, tax to orders table if missing
    echo "<h3>2. Checking 'orders' table...</h3>";
    $columnsToAdd = [
        'subtotal' => "DECIMAL(10, 2) NOT NULL DEFAULT 0 AFTER customer_phone",
        'discount' => "DECIMAL(10, 2) DEFAULT 0 AFTER subtotal",
        'tax' => "DECIMAL(10, 2) DEFAULT 0 AFTER discount"
    ];

    foreach ($columnsToAdd as $col => $definition) {
        $stmt = $pdo->query("SHOW COLUMNS FROM orders LIKE '$col'");
        if (!$stmt->fetch()) {
            echo "<p>Adding missing '$col' column to 'orders' table...</p>";
            $pdo->exec("ALTER TABLE orders ADD COLUMN $col $definition");
            echo "<p style='color: #27ae60;'>✅ '$col' added.</p>";
        }
    }
    echo "<p style='color: #2980b9;'>ℹ️ 'orders' table check complete.</p>";

    echo "<div style='margin-top: 30px; padding: 15px; background: #e8f8f5; border-radius: 8px; border-left: 5px solid #27ae60;'>";
    echo "<strong>Success!</strong> All database schema issues have been resolved.";
    echo "</div>";

    echo "<p style='margin-top: 20px;'><a href='../../frontend/Dashboard/dashboard.html' style='display: inline-block; padding: 10px 20px; background: #3498db; color: white; text-decoration: none; border-radius: 5px;'>Return to Dashboard</a></p>";

} catch (Exception $e) {
    echo "<div style='margin-top: 30px; padding: 15px; background: #fdedec; border-radius: 8px; border-left: 5px solid #e74c3c;'>";
    echo "<strong style='color: #c0392b;'>Error occurred:</strong><br>";
    echo "<pre>" . htmlspecialchars($e->getMessage()) . "</pre>";
    echo "</div>";
}

echo "</div>";
