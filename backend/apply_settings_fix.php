<?php
/**
 * SETTINGS SYSTEM AUTO-FIX (FOR PHPMYADMIN ALTERNATIVE)
 * Navigate to: http://localhost/batch%2026/backend/apply_settings_fix.php
 */

require_once 'db_connect.php';

echo "<h1>IMS Settings System - Database Fix</h1>";
echo "<p>Checking database columns for high-reliability settings...</p>";

try {
    // 1. Check display_settings
    $stmt = $pdo->query("DESCRIBE display_settings");
    $columns = $stmt->fetchAll(PDO::FETCH_COLUMN);

    if (!in_array('auto_backup', $columns)) {
        echo "<p style='color:orange;'>- Adding column 'auto_backup' to display_settings...</p>";
        $pdo->exec("ALTER TABLE display_settings ADD COLUMN auto_backup BOOLEAN DEFAULT TRUE");
    }

    if (!in_array('backup_frequency', $columns)) {
        echo "<p style='color:orange;'>- Adding column 'backup_frequency' to display_settings...</p>";
        $pdo->exec("ALTER TABLE display_settings ADD COLUMN backup_frequency ENUM('daily', 'weekly', 'monthly') DEFAULT 'daily'");
    }

    // 2. Check notification_settings
    $stmtN = $pdo->query("DESCRIBE notification_settings");
    $columnsN = $stmtN->fetchAll(PDO::FETCH_COLUMN);

    if (!in_array('weekly_reports', $columnsN)) {
        echo "<p style='color:orange;'>- Adding column 'weekly_reports' to notification_settings...</p>";
        $pdo->exec("ALTER TABLE notification_settings ADD COLUMN weekly_reports BOOLEAN DEFAULT FALSE");
    }

    // 3. Ensure Security Table is robust
    $pdo->exec("CREATE TABLE IF NOT EXISTS admin_security (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id VARCHAR(50) NOT NULL UNIQUE,
        two_factor BOOLEAN DEFAULT FALSE,
        session_timeout INT DEFAULT 30,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
    ) ENGINE=InnoDB");

    echo "<h2 style='color:green;'>SUCCESS: All settings columns are correctly configured!</h2>";
    echo "<p>Please close this tab and refresh your Settings page (Ctrl + F5).</p>";

} catch (Exception $e) {
    echo "<h2 style='color:red;'>ERROR: " . $e->getMessage() . "</h2>";
    echo "<p>Please ensure your database 'ims_system_db' exists.</p>";
}
