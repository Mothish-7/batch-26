<?php
/**
 * Database Migration Script - Add Wholesale Features
 * Run this file once to add columns and tables for wholesale
 */

require_once __DIR__ . '/../db_connect.php';

try {
    $pdo->beginTransaction();

    // 1. Update users table role ENUM
    $pdo->exec("ALTER TABLE users MODIFY COLUMN role ENUM('admin', 'user', 'wholesale') DEFAULT 'user'");
    echo "users table updated.\n";

    // 2. Add wholesale columns to products table if they don't exist
    $checkProductsQuery = "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
                           WHERE TABLE_SCHEMA = 'ims_system_db' 
                           AND TABLE_NAME = 'products' 
                           AND COLUMN_NAME = 'wholesale_price'";
    $stmtProducts = $pdo->query($checkProductsQuery);
    if (!$stmtProducts->fetch()) {
        $pdo->exec("ALTER TABLE products 
                    ADD COLUMN wholesale_price DECIMAL(10, 2) AFTER price,
                    ADD COLUMN minimum_wholesale_qty INT DEFAULT 1 AFTER wholesale_price");
        echo "products table updated.\n";
    }

    // 3. Add columns to orders table if they don't exist
    $checkOrdersQuery = "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
                         WHERE TABLE_SCHEMA = 'ims_system_db' 
                         AND TABLE_NAME = 'orders' 
                         AND COLUMN_NAME = 'order_type'";
    $stmtOrders = $pdo->query($checkOrdersQuery);
    if (!$stmtOrders->fetch()) {
        $pdo->exec("ALTER TABLE orders 
                    ADD COLUMN order_type ENUM('Retail', 'Wholesale') DEFAULT 'Retail' AFTER user_id,
                    ADD COLUMN customer_id INT NULL AFTER order_type,
                    ADD COLUMN payment_status ENUM('Paid', 'Pending', 'Partial') DEFAULT 'Paid' AFTER grand_total,
                    ADD COLUMN due_amount DECIMAL(10,2) DEFAULT 0 AFTER payment_status");
        echo "orders table updated.\n";
    }

    // 4. Create customers table
    $pdo->exec("CREATE TABLE IF NOT EXISTS customers (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id VARCHAR(50) NOT NULL,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(100),
        phone VARCHAR(20),
        type ENUM('Retail', 'Wholesale') DEFAULT 'Retail',
        credit_limit DECIMAL(10,2) DEFAULT 0,
        current_due DECIMAL(10,2) DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (company_id) REFERENCES companies(company_id) ON DELETE CASCADE
    ) ENGINE=InnoDB");
    echo "customers table created.\n";

    // 5. Create customer_payments table
    $pdo->exec("CREATE TABLE IF NOT EXISTS customer_payments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id VARCHAR(50) NOT NULL,
        customer_id INT NOT NULL,
        order_id VARCHAR(50), 
        amount DECIMAL(10, 2) NOT NULL,
        payment_method VARCHAR(50) DEFAULT 'Cash',
        payment_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (company_id) REFERENCES companies(company_id) ON DELETE CASCADE,
        FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
    ) ENGINE=InnoDB");
    echo "customer_payments table created.\n";

    $pdo->commit();
    echo "\nMigration 005_wholesale_features completed successfully!\n";

} catch (PDOException $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    echo "Error: " . $e->getMessage() . "\n";
}
?>
