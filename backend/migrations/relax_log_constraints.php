<?php
/**
 * Migration: Relax Activity Log Constraints
 * Allows NULL for company_id and user_id for system actions
 */

require_once __DIR__ . '/../db_connect.php';

try {
    echo "Starting migration: Relax Activity Log Constraints...\n";

    // 1. Drop foreign keys temporarily if needed (or just alter columns)
    // In MySQL, to make a FK column nullable, we just alter it.
    
    $pdo->exec("ALTER TABLE activity_log MODIFY COLUMN company_id VARCHAR(50) NULL");
    $pdo->exec("ALTER TABLE activity_log MODIFY COLUMN user_id VARCHAR(50) NULL");

    echo "Migration completed successfully!\n";
} catch (Exception $e) {
    echo "Migration failed: " . $e->getMessage() . "\n";
}
?>
