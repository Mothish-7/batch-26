<?php
require_once '../db_connect.php';

echo "<h1>Applying Database Updates...</h1>";

try {
    // 1. Update products table
    $pdo->exec("ALTER TABLE products ADD COLUMN IF NOT EXISTS barcode VARCHAR(100) AFTER sku");

    // 2. Update orders table
    $pdo->exec("ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_name VARCHAR(100) DEFAULT 'Guest' AFTER user_id");
    $pdo->exec("ALTER TABLE orders ADD COLUMN IF NOT EXISTS customer_phone VARCHAR(20) AFTER customer_name");
    $pdo->exec("ALTER TABLE orders ADD COLUMN IF NOT EXISTS subtotal DECIMAL(10, 2) NOT NULL DEFAULT 0 AFTER customer_phone");
    $pdo->exec("ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount DECIMAL(10, 2) DEFAULT 0 AFTER subtotal");
    $pdo->exec("ALTER TABLE orders ADD COLUMN IF NOT EXISTS tax DECIMAL(10, 2) DEFAULT 0 AFTER discount");
    $pdo->exec("ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method VARCHAR(20) DEFAULT 'Cash' AFTER grand_total");

    // 3. Create order_items table if not exists
    $pdo->exec("CREATE TABLE IF NOT EXISTS order_items (
        id INT AUTO_INCREMENT PRIMARY KEY,
        order_id VARCHAR(50) NOT NULL,
        product_id INT NOT NULL,
        quantity INT NOT NULL,
        price_at_sale DECIMAL(10, 2) NOT NULL,
        total DECIMAL(10, 2) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE,
        FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    ) ENGINE=InnoDB");

    echo "<p style='color: green; font-weight: bold;'>✅ Database updated successfully!</p>";
    echo "<p>You can now use the Billing Dashboard without errors.</p>";
    echo "<a href='../../frontend/UserDashboard/user-dashboard.html'>Go back to Dashboard</a>";

} catch (Exception $e) {
    echo "<p style='color: red; font-weight: bold;'>❌ Error updating database:</p>";
    echo "<pre>" . $e->getMessage() . "</pre>";
}
