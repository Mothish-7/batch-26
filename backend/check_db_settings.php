<?php
require_once 'db_connect.php';
header('Content-Type: application/json');

try {
    $stmt = $pdo->query("DESCRIBE display_settings");
    $columns = $stmt->fetchAll(PDO::FETCH_COLUMN);
    
    $required = ['auto_backup', 'backup_frequency'];
    $missing = array_diff($required, $columns);
    
    if (!empty($missing)) {
        echo json_encode(['status' => 'missing_columns', 'missing' => $missing]);
        // Try to fix? 
        $pdo->exec("ALTER TABLE display_settings ADD COLUMN auto_backup BOOLEAN DEFAULT TRUE, ADD COLUMN backup_frequency ENUM('daily', 'weekly', 'monthly') DEFAULT 'daily'");
        echo " | Fixed missing columns";
    } else {
        echo json_encode(['status' => 'ok', 'columns' => $columns]);
    }
} catch (Exception $e) {
    echo json_encode(['error' => $e->getMessage()]);
}
