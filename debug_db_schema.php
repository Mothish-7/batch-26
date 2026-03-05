<?php
require_once 'backend/db_connect.php';

$tables = ['products', 'bulk_discount_rules', 'customer_special_prices', 'price_history', 'system_settings', 'order_items', 'special_customer_pricing'];
$output = "";

foreach ($tables as $table) {
    $output .= "--- Table: $table ---\n";
    try {
        $stmt = $pdo->query("DESCRIBE `$table`");
        while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
            $output .= "{$row['Field']} - {$row['Type']}\n";
        }
    } catch (Exception $e) {
        $output .= "Error or table not found: " . $e->getMessage() . "\n";
    }
    $output .= "\n";
}

file_put_contents('schema_dump.txt', $output);
echo "Schema dumped to schema_dump.txt\n";
