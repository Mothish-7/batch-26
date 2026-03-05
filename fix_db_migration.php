<?php
require_once 'backend/db_connect.php';

try {
    echo "Fixing Special Prices and History Table...\n";

    // Fix customer_special_prices
    $stmt = $pdo->query("DESCRIBE customer_special_prices");
    $cols = $stmt->fetchAll(PDO::FETCH_COLUMN);
    
    if (in_array('special_discount', $cols) && !in_array('special_discount_percent', $cols)) {
        $pdo->exec("ALTER TABLE customer_special_prices CHANGE COLUMN special_discount special_discount_percent DECIMAL(5, 2) DEFAULT 0.00");
        echo " - Renamed special_discount\n";
    }
    
    if (!in_array('valid_from', $cols)) {
        $pdo->exec("ALTER TABLE customer_special_prices ADD COLUMN valid_from DATE NULL, ADD COLUMN valid_to DATE NULL, ADD COLUMN is_active BOOLEAN DEFAULT 1");
        echo " - Added valid/active fields\n";
    }

    // Fix price_history
    $stmt = $pdo->query("DESCRIBE price_history");
    $cols = $stmt->fetchAll(PDO::FETCH_COLUMN);
    if (in_array('field_changed', $cols)) {
        echo " - Recreating price_history table...\n";
        $pdo->exec("DROP TABLE price_history");
        $pdo->exec("CREATE TABLE price_history (
            id INT AUTO_INCREMENT PRIMARY KEY,
            company_id INT NOT NULL,
            product_id INT NOT NULL,
            old_cost DECIMAL(10, 2),
            old_retail DECIMAL(10, 2),
            old_wholesale DECIMAL(10, 2),
            new_cost DECIMAL(10, 2),
            new_retail DECIMAL(10, 2),
            new_wholesale DECIMAL(10, 2),
            changed_by VARCHAR(50),
            change_reason TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_comp_prod (company_id, product_id)
        ) ENGINE=InnoDB;");
    }

    echo "Fix Completed!\n";
} catch (Exception $e) {
    echo "Error: " . $e->getMessage() . "\n";
}
