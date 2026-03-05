<?php
require_once 'backend/db_connect.php';
require_once 'backend/utils/VoiceCommandParser.php';
require_once 'backend/utils/VoiceAgentAction.php';

// Mock session if needed
if (session_status() === PHP_SESSION_NONE) session_start();
$_SESSION['user_id'] = $_SESSION['user_id'] ?? 'admin_test';
$_SESSION['company_id'] = $_SESSION['company_id'] ?? 'company_b364a8fba9ab6cca';

$testCommands = [
    "add product Magic Beans price 50 quantity 100",
    "add product Gold Dust price Rs. 5000 quantity 10 units category Luxury",
    "add product Large Inventory price 10.50 quantity 5000000000", // Large BIGINT test
    "update product Magic Beans set quantity 200",
];

echo "--- Voice Command Parser & Action Test ---\n\n";

$action = new VoiceAgentAction($pdo, $_SESSION['company_id'], $_SESSION['user_id']);

foreach ($testCommands as $cmd) {
    echo "Testing Command: \"$cmd\"\n";
    $result = VoiceCommandParser::parse($cmd);
    echo "Parsed Intent: " . ($result['intent'] ?? 'unknown') . "\n";
    
    if ($result['intent'] === 'add_product') {
        $res = $action->addProduct(
            $result['data']['name'], 
            $result['data']['price'], 
            $result['data']['quantity'], 
            $result['data']['category'] ?? 'General'
        );
        echo "Result: " . $res['status'] . " - " . $res['message'] . "\n";
    } elseif ($result['intent'] === 'update_product_stock') {
        $res = $action->updateProduct($result['identifier'], 'quantity', $result['quantity']);
        echo "Result: " . $res['status'] . " - " . $res['message'] . "\n";
    }
    echo "------------------------------------------\n";
}

// Check Database for large inventory
echo "\nChecking Large Inventory in DB:\n";
$stmt = $pdo->prepare("SELECT name, quantity FROM products WHERE name = 'Large Inventory'");
$stmt->execute();
$product = $stmt->fetch(PDO::FETCH_ASSOC);
if ($product) {
    echo "Product: {$product['name']}, Quantity: {$product['quantity']}\n";
} else {
    echo "Large Inventory product not found.\n";
}

// Cleanup tests
$pdo->exec("DELETE FROM products WHERE name IN ('Magic Beans', 'Gold Dust', 'Large Inventory')");
echo "\nCleanup done.\n";
?>
