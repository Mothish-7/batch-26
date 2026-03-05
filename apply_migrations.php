<?php
/**
 * apply_migrations.php - Applies pending database schema changes
 * Run once via browser: http://localhost/batch%2026/apply_migrations.php
 */
require_once 'backend/db_connect.php';

header('Content-Type: text/html; charset=utf-8');

echo "<div style='font-family: Inter, sans-serif; padding: 30px; max-width: 700px; margin: 0 auto;'>";
echo "<h1 style='color: #2d3748;'>🔧 Database Migration Runner</h1>";
echo "<hr style='border: 0; border-top: 1px solid #e2e8f0; margin-bottom: 20px;'>";

$results = [];

// --- Migration 1: Add is_online column to users ---
echo "<h3>1. Users → <code>is_online</code> column</h3>";
try {
    $stmt = $pdo->query("SHOW COLUMNS FROM users LIKE 'is_online'");
    if (!$stmt->fetch()) {
        $pdo->exec("ALTER TABLE users ADD COLUMN is_online TINYINT(1) DEFAULT 0 AFTER permissions");
        echo "<p style='color: #27ae60;'>✅ Added <code>is_online</code> column.</p>";
    } else {
        echo "<p style='color: #2980b9;'>ℹ️ Column already exists.</p>";
    }
} catch (Exception $e) {
    echo "<p style='color: #e74c3c;'>❌ Error: " . htmlspecialchars($e->getMessage()) . "</p>";
}

// --- Migration 2: Add last_logout column to users ---
echo "<h3>2. Users → <code>last_logout</code> column</h3>";
try {
    $stmt = $pdo->query("SHOW COLUMNS FROM users LIKE 'last_logout'");
    if (!$stmt->fetch()) {
        $pdo->exec("ALTER TABLE users ADD COLUMN last_logout TIMESTAMP NULL AFTER last_login");
        echo "<p style='color: #27ae60;'>✅ Added <code>last_logout</code> column.</p>";
    } else {
        echo "<p style='color: #2980b9;'>ℹ️ Column already exists.</p>";
    }
} catch (Exception $e) {
    echo "<p style='color: #e74c3c;'>❌ Error: " . htmlspecialchars($e->getMessage()) . "</p>";
}

// --- Migration 3: Add daily_revenue column to users ---
echo "<h3>3. Users → <code>daily_revenue</code> column</h3>";
try {
    $stmt = $pdo->query("SHOW COLUMNS FROM users LIKE 'daily_revenue'");
    if (!$stmt->fetch()) {
        $pdo->exec("ALTER TABLE users ADD COLUMN daily_revenue DECIMAL(10,2) DEFAULT 0.00 AFTER is_online");
        echo "<p style='color: #27ae60;'>✅ Added <code>daily_revenue</code> column.</p>";
    } else {
        echo "<p style='color: #2980b9;'>ℹ️ Column already exists.</p>";
    }
} catch (Exception $e) {
    echo "<p style='color: #e74c3c;'>❌ Error: " . htmlspecialchars($e->getMessage()) . "</p>";
}

// --- Migration 4: Create whatsapp_logs table ---
echo "<h3>4. <code>whatsapp_logs</code> table</h3>";
try {
    $stmt = $pdo->query("SHOW TABLES LIKE 'whatsapp_logs'");
    if (!$stmt->fetch()) {
        $pdo->exec("
            CREATE TABLE whatsapp_logs (
                id INT AUTO_INCREMENT PRIMARY KEY,
                company_id VARCHAR(50) NOT NULL,
                customer_name VARCHAR(100),
                customer_phone VARCHAR(20) NOT NULL,
                message_content TEXT NOT NULL,
                status ENUM('success', 'failed') DEFAULT 'success',
                error_message TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (company_id) REFERENCES companies(company_id) ON DELETE CASCADE
            ) ENGINE=InnoDB
        ");
        echo "<p style='color: #27ae60;'>✅ Created <code>whatsapp_logs</code> table.</p>";
    } else {
        echo "<p style='color: #2980b9;'>ℹ️ Table already exists.</p>";
    }
} catch (Exception $e) {
    echo "<p style='color: #e74c3c;'>❌ Error: " . htmlspecialchars($e->getMessage()) . "</p>";
}

// --- Migration 5: Change products.quantity to BIGINT ---
echo "<h3>5. Products → <code>quantity</code> BIGINT</h3>";
try {
    $stmt = $pdo->query("DESCRIBE products 'quantity'");
    $row = $stmt->fetch();
    if ($row && strpos(strtolower($row['Type']), 'bigint') === false) {
        $pdo->exec("ALTER TABLE products MODIFY COLUMN quantity BIGINT NOT NULL DEFAULT 0");
        echo "<p style='color: #27ae60;'>✅ Modified <code>quantity</code> to BIGINT.</p>";
    } else {
        echo "<p style='color: #2980b9;'>ℹ️ Column already BIGINT or table missing.</p>";
    }
} catch (Exception $e) {
    // If DESCRIBE variant doesn't work on this MySQL version, we can try SHOW COLUMNS
    try {
        $pdo->exec("ALTER TABLE products MODIFY COLUMN quantity BIGINT NOT NULL DEFAULT 0");
        echo "<p style='color: #27ae60;'>✅ Modified <code>quantity</code> to BIGINT (forced).</p>";
    } catch (Exception $e2) {
        echo "<p style='color: #e74c3c;'>❌ Error: " . htmlspecialchars($e2->getMessage()) . "</p>";
    }
}
echo "<div style='margin-top: 30px; padding: 15px; background: #e8f8f5; border-radius: 8px; border-left: 5px solid #27ae60;'>";
echo "<strong>Migration complete.</strong> All checks have been run.";
echo "</div>";

echo "<p style='margin-top: 20px;'><a href='frontend/Dashboard/dashboard.html' style='display: inline-block; padding: 10px 20px; background: #4299e1; color: white; text-decoration: none; border-radius: 5px;'>Return to Dashboard</a></p>";

echo "</div>";
?>
