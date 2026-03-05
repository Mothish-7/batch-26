<?php
require_once 'db_connect.php';
require_once 'utils/VoiceCommandParser.php';
require_once 'utils/VoiceAgentAction.php';

// Allow CORS
header("Access-Control-Allow-Origin: *");
header("Content-Type: application/json; charset=UTF-8");
header("Access-Control-Allow-Methods: POST");
header("Access-Control-Allow-Headers: Content-Type, Access-Control-Allow-Headers, Authorization, X-Requested-With");

// Debug Logging
function log_voice_debug($msg) {
    file_put_contents(__DIR__ . '/voice_debug.log', "[" . date('Y-m-d H:i:s') . "] " . $msg . "\n", FILE_APPEND);
}

log_voice_debug("API Hit. Method: " . $_SERVER['REQUEST_METHOD']);

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method Not Allowed']);
    exit;
}

// Session check
if (session_status() === PHP_SESSION_NONE) session_start();

if (!isset($_SESSION['user_id']) || !isset($_SESSION['company_id'])) {
    log_voice_debug("Unauthorized Access Attempt");
    http_response_code(401);
    echo json_encode(['error' => 'Unauthorized']);
    exit;
}

$input = json_decode(file_get_contents("php://input"), true);
$command = $input['command'] ?? '';

log_voice_debug("Received Command: " . $command);

// Check command provided
if (empty($command)) {
    echo json_encode(['status' => 'error', 'message' => 'No command provided']);
    exit;
}

// Parse Command
$result = VoiceCommandParser::parse($command);
log_voice_debug("Parsed Intent: " . print_r($result, true));

    // Check Confirmation Logic
    $isConfirmed = $input['confirmed'] ?? false;
    
    // Check Missing Slots (Partial Intents)
    if (isset($result['intent']) && strpos($result['intent'], '_partial') !== false) {
        echo json_encode([
            'status' => 'missing_slots',
            'message' => $result['message'],
            'pending_intent' => $result,
            'missing_fields' => $result['missing_slots']
        ]);
        exit;
    }

    if (isset($result['requires_confirmation']) && $result['requires_confirmation'] && !$isConfirmed) {
        // Return early asking for confirmation
        echo json_encode([
            'status' => 'requires_confirmation',
            'message' => 'This action is destructive. Are you sure you want to proceed?',
            'pending_intent' => $result
        ]);
        exit;
    }

    $action = new VoiceAgentAction($pdo, $_SESSION['company_id'], $_SESSION['user_id']);
    $response = ['status' => 'error', 'message' => 'I did not understand that command. Please try again.'];

    try {
        switch ($result['intent']) {
            // PRODUCT
            case 'add_product':
                // Check if we have data array (new parser) or direct keys (old fallback)
                $name = $result['data']['name'] ?? $result['name'] ?? null;
                $price = $result['data']['price'] ?? $result['price'] ?? null;
                $qty = $result['data']['quantity'] ?? $result['quantity'] ?? null;
                $category = $result['data']['category'] ?? 'General';
                
                $response = $action->addProduct($name, $price, $qty, $category);
                break;
        case 'update_product_price':
            $response = $action->updateProduct($result['data']['identifier'], 'price', $result['data']['price']);
            break;
        case 'update_product_stock':
            $response = $action->updateProduct($result['data']['identifier'], 'quantity', $result['data']['quantity']);
            break;
        case 'delete_product':
            $response = $action->deleteProduct($result['data']['identifier']);
            break;
        case 'undo_product':
            $response = $action->undoLastOperation();
            break;

        // SUPPLIER
        case 'add_supplier':
            $response = $action->addSupplier($result['data']['name'] ?? '', $result['data']['phone'] ?? '');
            break;
        case 'update_supplier_phone':
            $response = $action->updateSupplier($result['data']['identifier'], 'phone', $result['data']['phone']);
            break;
        case 'delete_supplier':
            $response = $action->deleteSupplier($result['data']['identifier']);
            break;

        // PURCHASE
        case 'create_purchase':
            $response = $action->createPurchase($result['data']['product_name'] ?? '', $result['data']['quantity'] ?? 0, $result['data']['supplier_name'] ?? '');
            break;
        
        // GLOBAL
        case 'undo_last_global':
            $response = $action->undoLastOperation();
            break;

        case 'unknown':
            $response = ['status' => 'error', 'message' => "I didn't capture that correctly. Could you repeat?"];
            break;
    }
} catch (Exception $e) {
    $response = ['status' => 'error', 'message' => 'System error: ' . $e->getMessage()];
    log_voice_debug("Exception: " . $e->getMessage());
}

echo json_encode($response);
?>
