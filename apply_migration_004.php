<?php
require_once __DIR__ . '/backend/db_connect.php';

try {
    $sql = file_get_contents(__DIR__ . '/backend/migrations/004_create_operation_logs.sql');
    $pdo->exec($sql);
    echo "Migration 004 applied successfully.";
} catch (Exception $e) {
    echo "Error applying migration: " . $e->getMessage();
}
?>
