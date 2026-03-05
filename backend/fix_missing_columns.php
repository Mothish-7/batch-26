<?php
require_once 'db_connect.php';

try {
    echo "Starting comprehensive schema update...\n";
    
    $tables = [
        'cost_price' => "DECIMAL(10, 2) DEFAULT 0.00 AFTER wholesale_price",
        'retail_profit_margin' => "DECIMAL(5, 2) DEFAULT 0.00 AFTER cost_price",
        'wholesale_profit_margin' => "DECIMAL(5, 2) DEFAULT 0.00 AFTER retail_profit_margin",
        'minimum_wholesale_qty' => "INT NOT NULL DEFAULT 1 AFTER wholesale_profit_margin",
        'bulk_discount' => "DECIMAL(10, 2) DEFAULT 0.00 AFTER minimum_wholesale_qty"
    ];

    foreach ($tables as $column => $definition) {
        $stmt = $pdo->query("SHOW COLUMNS FROM products LIKE '$column'");
        if (!$stmt->fetch()) {
            $pdo->exec("ALTER TABLE products ADD COLUMN $column $definition");
            echo "Added $column column.\n";
        } else {
            echo "$column column already exists.\n";
        }
    }

    // Default cost price to retail price where cost is 0
    $pdo->exec("UPDATE products SET cost_price = price WHERE cost_price = 0 OR cost_price IS NULL");
    echo "Updated products with 0/NULL cost price to match retail price.\n";

    echo "Schema update completed successfully.";
} catch (Exception $e) {
    echo "Error: " . $e->getMessage();
}
?>
