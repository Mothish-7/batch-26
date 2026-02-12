<?php
// Test Script for Voice Agent API
// This simulates a POST request to the API

// Base URL - assumes localhost
$url = 'http://localhost/batch 26/backend/voice_agent_api.php';

// Mock Session (Need to ensure the API can access session or we bypass it for test)
// Since we can't easily share session with curl, we might need to temporarily disable session check in API or mock it.
// However, the API checks $_SESSION. CLI script won't have it.
// We can modify the API to accept a secret key for testing, or just use `php-cgi` or simulate environment variables.

// Easiest is to modify `voice_agent_api.php` temporarily or include it directly and mock session.
// Let's include the file and mock the input.

$_SERVER['REQUEST_METHOD'] = 'POST';
$_SESSION['user_id'] = 'admin_User_123';
$_SESSION['company_id'] = 'comp_123'; // Dummy data

// Mock Input
$inputs = [
    'add product VoiceTestItem price 500 quantity 100',
    'update product VoiceTestItem set price 450.50',
    'delete product VoiceTestItem',
    'undo last operation'
];

// We need to bypass the `file_get_contents` in the API.
// We can use a different approach: create a wrapper that includes the API logic but we need to mock input stream.
// Or just curl if we can pass a cookie.

// Let's try curl with a bypass for session if possible, OR
// actually, I'll write a PHP script that includes `db_connect.php`, `VoiceCommandParser.php`, `VoiceAgentAction.php` and runs the logic directly.

require_once 'backend/db_connect.php'; // Ensure path is correct relative to where we run this
require_once 'backend/utils/VoiceCommandParser.php';
require_once 'backend/utils/VoiceAgentAction.php';

// Mock DB session values
$companyId = 'COMP-' . bin2hex(random_bytes(4));
$userId = 'USER-TEST';

// Create a dummy company/user? Or just assume they exist for FK constraints?
// FK constraints might fail.
// I should use existing company if possible. `companies` table exists.
// I'll insert a dummy company first.

try {
    // 1. Setup Dummy Company
    $stmt = $pdo->prepare("INSERT IGNORE INTO companies (company_id, company_name, admin_email) VALUES (?, ?, ?)");
    $stmt->execute([$companyId, 'VoiceTestCorp', 'test@voice.com']);

    // 2. Setup Dummy User
    $stmt = $pdo->prepare("INSERT IGNORE INTO users (user_id, company_id, full_name, email, password) VALUES (?, ?, ?, ?, ?)");
    $stmt->execute([$userId, $companyId, 'VoiceAdmin', 'admin@voice.com', 'hashedpassword']);

    $action = new VoiceAgentAction($pdo, $companyId, $userId);

    echo "--- TESTING VOICE AGENT LOGIC ---\n";

    // TEST 1: Add Product
    echo "\nTest 1: Add Product 'VoiceTestItem'\n";
    $cmd = 'add product VoiceTestItem price 500 quantity 100';
    $parsed = VoiceCommandParser::parse($cmd);
    print_r($parsed);
    if ($parsed['intent'] === 'add_product') {
        $res = $action->addProduct($parsed['name'], $parsed['price'], $parsed['quantity']);
        print_r($res);
    }

    // TEST 2: Update Product
    echo "\nTest 2: Update Product 'VoiceTestItem' price\n";
    $cmd = 'update product VoiceTestItem set price 450';
    $parsed = VoiceCommandParser::parse($cmd);
    print_r($parsed);
    if ($parsed['intent'] === 'update_product_price') {
        $res = $action->updateProduct($parsed['identifier'], 'price', $parsed['price']);
        print_r($res);
    }

    // TEST 3: Delete Product
    echo "\nTest 3: Delete Product 'VoiceTestItem'\n";
    $cmd = 'delete product VoiceTestItem';
    $parsed = VoiceCommandParser::parse($cmd);
    print_r($parsed);
    if ($parsed['intent'] === 'delete_product') {
        $res = $action->deleteProduct($parsed['identifier']);
        print_r($res);
    }

    // TEST 4: Undo
    echo "\nTest 4: Undo (Should restore product)\n";
    $res = $action->undoLastOperation();
    print_r($res);

    // Verify it's back
    $stmt = $pdo->prepare("SELECT * FROM products WHERE company_id = ? AND name = 'VoiceTestItem'");
    $stmt->execute([$companyId]);
    $prod = $stmt->fetch();
    if ($prod) {
        echo "SUCCESS: Product restored.\n";
    } else {
        echo "FAIL: Product not restored.\n";
    }
    
    // Cleanup
    echo "\nCleaning up...\n";
    // Delete product if exists
    $pdo->prepare("DELETE FROM products WHERE company_id = ? AND name = 'VoiceTestItem'")->execute([$companyId]);
    // Delete Logs
    $pdo->prepare("DELETE FROM operation_logs WHERE company_id = ?")->execute([$companyId]);
    // Delete User/Company (Optional, keeping for debug)

} catch (Exception $e) {
    echo "Error: " . $e->getMessage();
}
?>
