<?php
require_once 'db_connect.php';
require_once 'utils/csrf.php';
header('Content-Type: application/json');

// CSRF Protection
CSRF::requireToken();

if (!isset($_SESSION['user_id']) || $_SESSION['role'] !== 'admin') {
    http_response_code(403);
    echo json_encode(['error' => 'Unauthorized']);
    exit;
}

$action = $_POST['action'] ?? '';
$backupDir = __DIR__ . '/backups/';

if (!file_exists($backupDir)) {
    mkdir($backupDir, 0777, true);
}

try {
    if ($action === 'backup') {
        $filename = 'backup_' . date('Y-m-d_H-i-s') . '.sql';
        $filepath = $backupDir . $filename;
        $dbName = 'ims_system_db';
        $user = 'root'; // Should ideally be from config
        $pass = ''; 
        
        // Command for Windows XAMPP
        $cmd = "c:\\xampp\\mysql\\bin\\mysqldump --user=$user --password=$pass --host=localhost $dbName > \"$filepath\"";
        
        exec($cmd, $output, $returnVar);

        if ($returnVar === 0) {
            echo json_encode(['success' => true, 'message' => 'Backup created: ' . $filename]);
        } else {
            throw new Exception("Backup failed with code $returnVar");
        }

    } elseif ($action === 'delete_all') {
        // Danger Zone
        $confirmation = $_POST['confirmation'] ?? '';
        if ($confirmation !== 'DELETE') {
            throw new Exception("Invalid confirmation code");
        }

        $tables = ['order_items', 'orders', 'products', 'purchase_order_items', 'purchase_orders', 'suppliers', 'activity_log'];
        
        $pdo->query("SET FOREIGN_KEY_CHECKS = 0");
        foreach ($tables as $table) {
            $pdo->query("TRUNCATE TABLE $table");
        }
        $pdo->query("SET FOREIGN_KEY_CHECKS = 1");

        echo json_encode(['success' => true, 'message' => 'All data permanently deleted']);

    } else {
        throw new Exception("Invalid action");
    }

} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}
?>
