<?php
require_once 'backend/db_connect.php';

function safeExec($pdo, $sql, $msg) {
    try {
        $pdo->exec($sql);
        echo " [OK] $msg\n";
    } catch (PDOException $e) {
        if (strpos($e->getMessage(), 'Duplicate column name') !== false || 
            strpos($e->getMessage(), 'already exists') !== false ||
            strpos($e->getMessage(), 'Duplicate key name') !== false) {
            echo " [SKIP] $msg (Already exists)\n";
        } else {
            echo " [ERROR] $msg: " . $e->getMessage() . "\n";
            throw $e;
        }
    }
}

try {
    echo "Starting Robust Migration...\n";

    // 1. Products
    echo "Processing products...\n";
    if (columnExists($pdo, 'products', 'retail_profit_margin')) {
        safeExec($pdo, "ALTER TABLE products CHANGE COLUMN retail_profit_margin retail_profit_percent DECIMAL(5, 2) DEFAULT 0.00", "Rename retail_profit_margin");
    }
    if (columnExists($pdo, 'products', 'wholesale_profit_margin')) {
        safeExec($pdo, "ALTER TABLE products CHANGE COLUMN wholesale_profit_margin wholesale_profit_percent DECIMAL(5, 2) DEFAULT 0.00", "Rename wholesale_profit_margin");
    }
    
    safeExec($pdo, "ALTER TABLE products ADD COLUMN tax_percent DECIMAL(5, 2) DEFAULT 0.00", "Add tax_percent");
    safeExec($pdo, "ALTER TABLE products ADD COLUMN price_effective_from DATE NULL", "Add price_effective_from");
    safeExec($pdo, "ALTER TABLE products ADD COLUMN price_last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP", "Add price_last_updated");
    safeExec($pdo, "ALTER TABLE products ADD COLUMN price_includes_tax BOOLEAN DEFAULT 0", "Add price_includes_tax");
    
    safeExec($pdo, "ALTER TABLE products ADD INDEX idx_company_id (company_id)", "Add index company_id");
    safeExec($pdo, "ALTER TABLE products ADD INDEX idx_sku (sku)", "Add index sku");
    safeExec($pdo, "ALTER TABLE products ADD INDEX idx_effective_from (price_effective_from)", "Add index price_effective_from");

    // 2. Bulk Rules
    echo "Processing bulk_discount_rules...\n";
    safeExec($pdo, "ALTER TABLE bulk_discount_rules ADD COLUMN company_id INT NOT NULL AFTER id", "Add company_id to bulk_rules");
    safeExec($pdo, "ALTER TABLE bulk_discount_rules ADD COLUMN priority INT DEFAULT 0", "Add priority to bulk_rules");
    safeExec($pdo, "ALTER TABLE bulk_discount_rules ADD COLUMN is_active BOOLEAN DEFAULT 1", "Add is_active to bulk_rules");
    safeExec($pdo, "ALTER TABLE bulk_discount_rules ADD INDEX idx_company_prod_qty (company_id, product_id, min_qty)", "Add index to bulk_rules");

    // 3. Special Prices
    echo "Processing special prices...\n";
    try {
        $pdo->exec("RENAME TABLE special_customer_pricing TO customer_special_prices");
        echo " [OK] Rename special_customer_pricing table\n";
    } catch (Exception $e) {}

    safeExec($pdo, "ALTER TABLE customer_special_prices ADD COLUMN company_id INT NOT NULL AFTER id", "Add company_id to special_prices");
    if (columnExists($pdo, 'customer_special_prices', 'special_discount')) {
        safeExec($pdo, "ALTER TABLE customer_special_prices CHANGE COLUMN special_discount special_discount_percent DECIMAL(5, 2) DEFAULT 0.00", "Rename special_discount");
    }
    safeExec($pdo, "ALTER TABLE customer_special_prices ADD COLUMN valid_from DATE NULL", "Add valid_from");
    safeExec($pdo, "ALTER TABLE customer_special_prices ADD COLUMN valid_to DATE NULL", "Add valid_to");
    safeExec($pdo, "ALTER TABLE customer_special_prices ADD COLUMN is_active BOOLEAN DEFAULT 1", "Add is_active");
    safeExec($pdo, "ALTER TABLE customer_special_prices ADD INDEX idx_company_cust_prod (company_id, customer_id, product_id)", "Add index to special_prices");

    // 4. Price History
    echo "Processing price_history...\n";
    if (columnExists($pdo, 'price_history', 'field_changed')) {
        $pdo->exec("DROP TABLE price_history");
        echo " [OK] Dropped old history\n";
    }
    
    $pdo->exec("CREATE TABLE IF NOT EXISTS price_history (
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
    echo " [OK] Handled price_history table\n";

    // 5. System Settings
    echo "Processing system_settings...\n";
    $pdo->exec("CREATE TABLE IF NOT EXISTS system_settings (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id VARCHAR(50) NOT NULL,
        setting_key VARCHAR(100) NOT NULL,
        setting_value TEXT,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY idx_company_key (company_id, setting_key)
    ) ENGINE=InnoDB;");
    echo " [OK] Handled system_settings table\n";

    // 6. Order Items Audit
    echo "Processing order_items audit fields...\n";
    safeExec($pdo, "ALTER TABLE order_items ADD COLUMN applied_pricing_type ENUM('Retail', 'Wholesale', 'Bulk', 'Special') NULL", "Add pricing_type to order_items");
    safeExec($pdo, "ALTER TABLE order_items ADD COLUMN applied_rule_id INT NULL", "Add rule_id to order_items");

    echo "\nMigration Finished!\n";

} catch (Exception $e) {
    echo "\nFatal Error: " . $e->getMessage() . "\n";
    exit(1);
}

function columnExists($pdo, $table, $column) {
    try {
        $stmt = $pdo->prepare("SHOW COLUMNS FROM `$table` LIKE ?");
        $stmt->execute([$column]);
        return $stmt->fetch() !== false;
    } catch (Exception $e) {
        return false;
    }
}
