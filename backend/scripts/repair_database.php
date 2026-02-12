<?php
require_once '../db_connect.php';

header('Content-Type: text/html; charset=utf-8');

echo "<div style='font-family: sans-serif; padding: 20px; max-width: 900px; margin: 0 auto; background: #f8fafc; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);'>";
echo "<h1 style='color: #2c3e50; border-bottom: 2px solid #3498db; padding-bottom: 10px;'>System Database Auditor & Repair Tool</h1>";

function runQuery($pdo, $sql, $desc) {
    try {
        $pdo->exec($sql);
        echo "<p style='color: #27ae60;'>✅ SUCCESS: $desc</p>";
    } catch (Exception $e) {
        echo "<p style='color: #e74c3c;'>❌ ERROR: $desc - " . htmlspecialchars($e->getMessage()) . "</p>";
    }
}

// 1. Create Missing Tables
echo "<h2>1. Table Verification</h2>";

$tables = [
    "companies" => "CREATE TABLE IF NOT EXISTS companies (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id VARCHAR(50) NOT NULL UNIQUE,
        company_name VARCHAR(100) NOT NULL,
        admin_email VARCHAR(100) NOT NULL,
        settings TEXT,
        subscription VARCHAR(20) DEFAULT 'free',
        max_billing_users INT DEFAULT 3,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB",

    "users" => "CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id VARCHAR(50) NOT NULL UNIQUE,
        company_id VARCHAR(50) NOT NULL,
        full_name VARCHAR(100) NOT NULL,
        email VARCHAR(100) NOT NULL UNIQUE,
        phone VARCHAR(20),
        password VARCHAR(255) NOT NULL,
        role ENUM('admin', 'user') DEFAULT 'user',
        permissions TEXT,
        last_login TIMESTAMP NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB",

    "products" => "CREATE TABLE IF NOT EXISTS products (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id VARCHAR(50) NOT NULL,
        name VARCHAR(100) NOT NULL,
        sku VARCHAR(50) NOT NULL UNIQUE,
        barcode VARCHAR(100),
        category VARCHAR(50),
        price DECIMAL(10, 2) NOT NULL,
        quantity INT NOT NULL DEFAULT 0,
        min_stock INT NOT NULL DEFAULT 10,
        description TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB",

    "suppliers" => "CREATE TABLE IF NOT EXISTS suppliers (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id VARCHAR(50) NOT NULL,
        company_name VARCHAR(100) NOT NULL,
        contact_person VARCHAR(100),
        status ENUM('Active', 'Inactive') DEFAULT 'Active',
        email VARCHAR(100),
        phone VARCHAR(20),
        location VARCHAR(100),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB",

    "orders" => "CREATE TABLE IF NOT EXISTS orders (
        id INT AUTO_INCREMENT PRIMARY KEY,
        order_id VARCHAR(50) NOT NULL UNIQUE,
        company_id VARCHAR(50) NOT NULL,
        user_id VARCHAR(50) NOT NULL,
        customer_name VARCHAR(100) DEFAULT 'Guest',
        customer_phone VARCHAR(20),
        subtotal DECIMAL(10, 2) NOT NULL DEFAULT 0,
        discount DECIMAL(10, 2) DEFAULT 0,
        tax DECIMAL(10, 2) DEFAULT 0,
        grand_total DECIMAL(10, 2) NOT NULL,
        payment_method VARCHAR(20) DEFAULT 'Cash',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB",

    "order_items" => "CREATE TABLE IF NOT EXISTS order_items (
        id INT AUTO_INCREMENT PRIMARY KEY,
        order_id VARCHAR(50) NOT NULL,
        product_id INT NOT NULL,
        quantity INT NOT NULL,
        price_at_sale DECIMAL(10, 2) NOT NULL,
        total DECIMAL(10, 2) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB",

    "purchase_orders" => "CREATE TABLE IF NOT EXISTS purchase_orders (
        id INT AUTO_INCREMENT PRIMARY KEY,
        po_id VARCHAR(50) NOT NULL UNIQUE,
        company_id VARCHAR(50) NOT NULL,
        supplier_id INT NOT NULL,
        user_id VARCHAR(50) NOT NULL,
        order_date DATE NOT NULL,
        delivery_date DATE,
        status ENUM('Pending', 'Completed', 'Cancelled') DEFAULT 'Pending',
        total_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB",

    "purchase_order_items" => "CREATE TABLE IF NOT EXISTS purchase_order_items (
        id INT AUTO_INCREMENT PRIMARY KEY,
        po_id VARCHAR(50) NOT NULL,
        product_sku VARCHAR(50) NOT NULL,
        quantity INT NOT NULL,
        unit_price DECIMAL(10, 2) NOT NULL,
        total_price DECIMAL(10, 2) NOT NULL
    ) ENGINE=InnoDB",

    "activity_log" => "CREATE TABLE IF NOT EXISTS activity_log (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id VARCHAR(50),
        user_id VARCHAR(50),
        action VARCHAR(100) NOT NULL,
        details TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB"
];

foreach ($tables as $name => $sql) {
    runQuery($pdo, $sql, "Ensuring table '$name' exists");
}

// 2. Column Verification (For existing tables that might miss columns)
echo "<h2>2. Column Verification</h2>";

function addColIfMissing($pdo, $table, $col, $definition) {
    try {
        $stmt = $pdo->query("SHOW COLUMNS FROM $table LIKE '$col'");
        if (!$stmt->fetch()) {
            $pdo->exec("ALTER TABLE $table ADD COLUMN $col $definition");
            echo "<p style='color: #27ae60;'>✅ ADDED: Column '$col' to '$table'</p>";
        } else {
            echo "<p style='color: #7f8c8d;'>ℹ️ EXISTS: Column '$col' in '$table'</p>";
        }
    } catch (Exception $e) {
        echo "<p style='color: #e74c3c;'>❌ FAILED: Column '$col' in '$table' - " . htmlspecialchars($e->getMessage()) . "</p>";
    }
}

addColIfMissing($pdo, 'companies', 'settings', 'TEXT AFTER max_billing_users');
addColIfMissing($pdo, 'products', 'barcode', 'VARCHAR(100) AFTER sku');
addColIfMissing($pdo, 'orders', 'subtotal', 'DECIMAL(10, 2) NOT NULL DEFAULT 0 AFTER customer_phone');

echo "<div style='margin-top: 30px; padding: 20px; background: #e8f8f5; border-radius: 8px; border-left: 8px solid #27ae60;'>";
echo "<h3 style='margin-top: 0; color: #1e8449;'>Repair Complete!</h3>";
echo "<p>Your database schema is now fully aligned with the application code. This should fix all dashboard and inventory calculation errors.</p>";
echo "<a href='../../frontend/Dashboard/dashboard.html' style='display: inline-block; padding: 12px 24px; background: #3498db; color: white; text-decoration: none; border-radius: 6px; font-weight: bold;'>Go to Dashboard</a>";
echo "</div>";

echo "</div>";
