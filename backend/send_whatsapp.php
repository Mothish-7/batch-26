<?php
require_once 'db_connect.php';
require_once 'utils/whatsapp_helper.php';

header('Content-Type: application/json');

// Check method
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['status' => 'error', 'message' => 'Method not allowed']);
    exit();
}

// Check authentication
if (!isset($_SESSION['company_id'])) {
    http_response_code(401);
    echo json_encode(['status' => 'error', 'message' => 'Unauthorized']);
    exit();
}

$input = json_decode(file_get_contents('php://input'), true);

if (!isset($input['number']) || !isset($input['message'])) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'Missing number or message']);
    exit();
}

$number = $input['number'];
$message = $input['message'];
$companyId = $_SESSION['company_id'];

if ($number === 'all') {
    // Bulk Send
    try {
        $stmt = $pdo->prepare("SELECT DISTINCT customer_phone FROM orders WHERE company_id = ? AND customer_phone IS NOT NULL AND customer_phone != ''");
        $stmt->execute([$companyId]);
        $customers = $stmt->fetchAll(PDO::FETCH_COLUMN);

        if (empty($customers)) {
            echo json_encode(['status' => 'error', 'message' => 'No customers found to send message to']);
            exit();
        }

        $successCount = 0;
        $failCount = 0;
        $errors = [];

        foreach ($customers as $phone) {
            $res = WhatsAppHelper::sendMessage($phone, $message);
            if ($res && isset($res['status']) && $res['status'] === 'success') {
                $successCount++;
            } else {
                $failCount++;
                $errorMsg = ($res && isset($res['message'])) ? $res['message'] : 'Unknown error';
                // Avoid cluttering with too many duplicate errors
                if (count($errors) < 5) $errors[] = "$phone: $errorMsg"; 
            }
        }


        if ($successCount > 0) {
            // Log successful bulk sends (summary)
            try {
                $stmt = $pdo->prepare("INSERT INTO whatsapp_logs (company_id, customer_phone, message_content, status, created_at) VALUES (?, 'BULK', ?, 'success', NOW())");
                $stmt->execute([$companyId, $message]);
            } catch (Exception $e) {
                // Ignore logging error
            }

            $msg = "Sent to $successCount customers.";
            if ($failCount > 0) $msg .= " Failed for $failCount.";
            echo json_encode(['status' => 'success', 'message' => $msg, 'errors' => $errors]);
        } else {
            http_response_code(500);
            echo json_encode(['status' => 'error', 'message' => "Failed to send to any customer. Errors: " . implode(", ", $errors)]);
        }

    } catch (Exception $e) {
        http_response_code(500);
        echo json_encode(['status' => 'error', 'message' => 'Database error: ' . $e->getMessage()]);
    }

} else {
    // Single Send
    $customerName = $input['name'] ?? null; // Get customer name if provided
    $result = WhatsAppHelper::sendMessage($number, $message);

    // Log the attempt
    try {
        $status = ($result && isset($result['status']) && $result['status'] === 'success') ? 'success' : 'failed';
        $errorMsg = ($status === 'failed' && isset($result['message'])) ? $result['message'] : null;

        $stmt = $pdo->prepare("INSERT INTO whatsapp_logs (company_id, customer_name, customer_phone, message_content, status, error_message, created_at) VALUES (?, ?, ?, ?, ?, ?, NOW())");
        $stmt->execute([$companyId, $customerName, $number, $message, $status, $errorMsg]);
    } catch (Exception $e) {
        error_log("Failed to log WhatsApp message: " . $e->getMessage());
    }

    if ($result && isset($result['status']) && $result['status'] === 'success') {
        echo json_encode(['status' => 'success', 'message' => 'Message sent successfully']);
    } else {
        // If result contains an error message, use it
        $errorMsg = ($result && isset($result['message'])) ? $result['message'] : 'Failed to send message';
        
        // Determine HTTP code
        $httpCode = 500;
        if ($errorMsg && strpos($errorMsg, 'not ready') !== false) {
            $httpCode = 503;
        } elseif ($errorMsg && strpos($errorMsg, 'not registered') !== false) {
            $httpCode = 404;
        }

        http_response_code($httpCode);
        echo json_encode(['status' => 'error', 'message' => $errorMsg]);
    }
}

