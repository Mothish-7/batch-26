<?php
/**
 * Cron Backup Script - Automated Inventory Backups
 * Designed to be run via Windows Task Scheduler or Linux Cron
 */

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../db_connect.php';
require_once __DIR__ . '/../utils/logger.php';

// Only allow CLI execution for security
if (php_sapi_name() !== 'cli') {
    die("Access Denied: This script must be run via CLI.");
}

$backupDir = __DIR__ . '/../backups/';
if (!file_exists($backupDir)) {
    mkdir($backupDir, 0777, true);
}

try {
    $filename = 'auto_backup_' . date('Y-m-d_H-i-s') . '.sql';
    $filepath = $backupDir . $filename;
    
    $user = Config::get('DB_USER', 'root');
    $pass = Config::get('DB_PASS', '');
    $dbName = Config::get('DB_NAME', 'ims_system_db');
    $host = Config::get('DB_HOST', 'localhost');
    
    // Command for Windows XAMPP (Assuming default path)
    $mysqldump = "c:\\xampp\\mysql\\bin\\mysqldump";
    if (!file_exists($mysqldump . ".exe")) {
        // Fallback to just mysqldump if path is different
        $mysqldump = "mysqldump";
    }

    $cmd = "\"$mysqldump\" --user=$user --password=$pass --host=$host $dbName > \"$filepath\"";
    
    exec($cmd, $output, $returnVar);

    if ($returnVar === 0) {
        Logger::log($pdo, null, null, 'Auto Backup', "Backup created successfully: $filename");
        
        // Cleanup old backups (older than 30 days)
        $files = glob($backupDir . '*.sql');
        $now = time();
        foreach ($files as $file) {
            if (is_file($file)) {
                if ($now - filemtime($file) >= 60 * 60 * 24 * 30) { // 30 days
                    unlink($file);
                }
            }
        }
        
        echo "Backup completed: $filename\n";
    } else {
        throw new Exception("Backup failed with exit code $returnVar");
    }
} catch (Exception $e) {
    Logger::log($pdo, 'SYSTEM', 'CRON', 'Auto Backup Failed', $e->getMessage());
    echo "Error: " . $e->getMessage() . "\n";
}
?>
