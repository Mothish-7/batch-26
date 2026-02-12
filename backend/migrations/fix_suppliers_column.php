<?php
/**
 * Database Migration Script - Add products_supplied column to suppliers table
 * Run this file once to fix the "Unknown column 'products_supplied'" error
 */

require_once 'db_connect.php';

try {
    // Check if column exists
    $checkQuery = "SELECT COLUMN_NAME 
                   FROM INFORMATION_SCHEMA.COLUMNS 
                   WHERE TABLE_SCHEMA = 'ims_system_db' 
                   AND TABLE_NAME = 'suppliers' 
                   AND COLUMN_NAME = 'products_supplied'";
    
    $stmt = $pdo->query($checkQuery);
    $columnExists = $stmt->fetch();
    
    if (!$columnExists) {
        // Column doesn't exist, add it
        $alterQuery = "ALTER TABLE suppliers 
                       ADD COLUMN products_supplied INT DEFAULT 0 
                       AFTER location";
        
        $pdo->exec($alterQuery);
        
        echo json_encode([
            'success' => true,
            'message' => 'Column products_supplied added successfully to suppliers table!'
        ]);
    } else {
        echo json_encode([
            'success' => true,
            'message' => 'Column products_supplied already exists in suppliers table.'
        ]);
    }
    
} catch (PDOException $e) {
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}
?>
