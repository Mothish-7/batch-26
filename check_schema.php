<?php
require_once 'backend/db_connect.php';

echo "USERS TABLE SCHEMA:\n";
try {
    $stmt = $pdo->query("DESCRIBE users");
    while($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
        echo "- {$row['Field']} ({$row['Type']})\n";
    }
} catch (Exception $e) {
    echo "Error: " . $e->getMessage() . "\n";
}

echo "\nWHATSAPP_LOGS TABLE SCHEMA:\n";
try {
    $stmt = $pdo->query("DESCRIBE whatsapp_logs");
    while($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
        echo "- {$row['Field']} ({$row['Type']})\n";
    }
} catch (Exception $e) {
    echo "Error: " . $e->getMessage() . "\n";
}
?>
