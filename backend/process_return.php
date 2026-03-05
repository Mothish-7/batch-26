<?php
require_once 'db_connect.php';
require_once 'utils/csrf.php';
require_once 'utils/logger.php';

header('Content-Type: application/json');

// Check authentication
if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(['error' => 'Unauthorized']);
    exit();
}

$userId = $_SESSION['user_id'];
$companyId = $_SESSION['company_id'];
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'POST') {
    $data = json_decode(file_get_contents('php://input'), true);
    
    if (!$data || !isset($data['order_id']) || !isset($data['sku']) || !isset($data['qty'])) {
        echo json_encode(['error' => 'Invalid return data']);
        exit();
    }

    $orderId = $data['order_id'];
    $sku = $data['sku'];
    $returnQty = (int)$data['qty'];
    $reason = $data['reason'] ?? 'Customer Return';

    try {
        $pdo->beginTransaction();

        // 1. Get Product Details
        $stmtProd = $pdo->prepare("SELECT id, price, name FROM products WHERE sku = ? AND company_id = ?");
        $stmtProd->execute([$sku, $companyId]);
        $product = $stmtProd->fetch();

        if (!$product) {
            throw new Exception("Product not found");
        }

        // 2. Verify Order exists and has this item
        $stmtItem = $pdo->prepare("SELECT quantity, price_at_sale FROM order_items WHERE order_id = ? AND product_id = ?");
        $stmtItem->execute([$orderId, $product['id']]);
        $orderItem = $stmtItem->fetch();

        if (!$orderItem) {
            throw new Exception("Item not found in this invoice");
        }

        // 2a. Check already returned quantity
        $stmtReturned = $pdo->prepare("SELECT SUM(quantity) as total_returned FROM returns WHERE order_id = ? AND product_id = ?");
        $stmtReturned->execute([$orderId, $product['id']]);
        $alreadyReturned = (int)$stmtReturned->fetch()['total_returned'];
        
        $remainingQty = $orderItem['quantity'] - $alreadyReturned;

        if ($returnQty > $remainingQty) {
            if ($remainingQty <= 0) {
                throw new Exception("This item has already been fully returned.");
            }
            throw new Exception("Only $remainingQty unit(s) remaining for return. You requested $returnQty.");
        }

        // 3. Insert into returns table
        $returnId = 'RET-' . strtoupper(bin2hex(random_bytes(4)));
        $refundAmount = $returnQty * $orderItem['price_at_sale'];
        
        $stmtReturn = $pdo->prepare("INSERT INTO returns (return_id, company_id, order_id, product_id, quantity, refund_amount, reason) VALUES (?, ?, ?, ?, ?, ?, ?)");
        $stmtReturn->execute([$returnId, $companyId, $orderId, $product['id'], $returnQty, $refundAmount, $reason]);

        // 4. Update product inventory (Increase stock)
        $stmtUpdateStock = $pdo->prepare("UPDATE products SET quantity = quantity + ? WHERE id = ?");
        $stmtUpdateStock->execute([$returnQty, $product['id']]);

        // 5. Log Activity
        $stmtLog = $pdo->prepare("INSERT INTO activity_log (company_id, user_id, action, details) VALUES (?, ?, 'RETURN', ?)");
        $logDetails = "Refunded $returnQty unit(s) of {$product['name']} from Invoice #$orderId";
        $stmtLog->execute([$companyId, $userId, $logDetails]);

        $pdo->commit();

        echo json_encode([
            'success' => true, 
            'message' => 'Return processed successfully',
            'return_id' => $returnId,
            'refund_amount' => $refundAmount,
            'product_name' => $product['name'],
            'qty' => $returnQty
        ]);

    } catch (Exception $e) {
        $pdo->rollBack();
        echo json_encode(['error' => $e->getMessage()]);
    }
} else {
    echo json_encode(['error' => 'Method not allowed']);
}
