<?php
/**
 * Migration: Enhance Activity Log
 * Adds IP Address and User Agent columns
 */

require_once __DIR__ . '/../db_connect.php';

try {
    echo "Starting migration: Enhance Activity Log...\n";

    // Add ip_address column if it doesn't exist
    $pdo->exec("ALTER TABLE activity_log ADD COLUMN IF NOT EXISTS ip_address VARCHAR(45) AFTER user_id");
    
    // Add user_agent column if it doesn't exist
    $pdo->exec("ALTER TABLE activity_log ADD COLUMN IF NOT EXISTS user_agent TEXT AFTER ip_address");

    echo "Migration completed successfully!\n";
} catch (Exception $e) {
    echo "Migration failed: " . $e->getMessage() . "\n";
}
?>
