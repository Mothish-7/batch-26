<?php
require_once 'db_connect.php';
require_once 'utils/csrf.php';
require_once 'utils/logger.php';

header('Content-Type: application/json');

if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(['error' => 'Unauthorized']);
    exit;
}

// Only admins may adjust stock
if (!isset($_SESSION['role']) || $_SESSION['role'] !== 'admin') {
    http_response_code(403);
    echo json_encode(['error' => 'Admin access required']);
    exit;
}

$companyId = $_SESSION['company_id'];
$userId    = $_SESSION['user_id'];
$method    = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    // Return all products with current stock
    try {
        $stmt = $pdo->prepare(
            "SELECT id, name, sku, category, price, wholesale_price, quantity, min_stock, minimum_wholesale_qty
             FROM products WHERE company_id = ? ORDER BY name ASC"
        );
        $stmt->execute([$companyId]);
        $products = $stmt->fetchAll();
        echo json_encode($products);
    } catch (Exception $e) {
        echo json_encode(['error' => $e->getMessage()]);
    }
    exit;
}

if ($method === 'POST') {
    CSRF::requireToken();

    $data = json_decode(file_get_contents('php://input'), true);

    $productId  = $data['product_id'] ?? null;
    $adjustType = $data['adjust_type'] ?? null;   // 'add' | 'subtract' | 'set'
    $saleType   = $data['sale_type'] ?? 'Retail'; // 'Retail' | 'Wholesale'
    $amount     = (int)($data['amount'] ?? 0);
    $reason     = trim($data['reason'] ?? '');

    if (!$productId || !$adjustType || $amount < 0) {
        echo json_encode(['error' => 'Invalid adjustment data']);
        exit;
    }

    if ($amount === 0 && $adjustType !== 'set') {
        echo json_encode(['error' => 'Adjustment amount cannot be zero']);
        exit;
    }

    try {
        $pdo->beginTransaction();

        // Fetch current stock
        $stmtProd = $pdo->prepare(
            "SELECT id, name, sku, quantity FROM products WHERE id = ? AND company_id = ? FOR UPDATE"
        );
        $stmtProd->execute([$productId, $companyId]);
        $product = $stmtProd->fetch();

        if (!$product) {
            throw new Exception('Product not found');
        }

        $currentQty = (int)$product['quantity'];
        $newQty     = $currentQty;

        if ($adjustType === 'add') {
            $newQty = $currentQty + $amount;
        } elseif ($adjustType === 'subtract') {
            if ($currentQty < $amount) {
                throw new Exception("Cannot subtract more than current stock ({$currentQty})");
            }
            $newQty = $currentQty - $amount;
        } elseif ($adjustType === 'set') {
            if ($amount < 0) throw new Exception("Quantity cannot be negative");
            $newQty = $amount;
        }

        // Update stock directly
        $stmtUpdate = $pdo->prepare("UPDATE products SET quantity = ? WHERE id = ? AND company_id = ?");
        $stmtUpdate->execute([$newQty, $productId, $companyId]);

        // Log the adjustment to stock_adjustment_log
        $logStmt = $pdo->prepare(
            "INSERT INTO stock_adjustment_log
                (company_id, product_id, user_id, old_qty, new_qty, adjust_type, sale_type, reason)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
        );
        $logStmt->execute([
            $companyId,
            $productId,
            $userId,
            $currentQty,
            $newQty,
            $adjustType,
            $saleType,
            $reason ?: null
        ]);

        // Log activity (existing activity_log via Logger)
        $typeLabel = $adjustType === 'add' ? 'Added' : ($adjustType === 'subtract' ? 'Subtracted' : 'Set to');
        $logDetail = "[{$saleType}] Stock adjusted for {$product['name']} (SKU: {$product['sku']}): "
                   . "{$typeLabel} {$amount} | {$currentQty} → {$newQty}"
                   . ($reason ? " | Reason: {$reason}" : '');

        Logger::log($pdo, $companyId, $userId, 'Stock Adjustment', $logDetail);

        $pdo->commit();

        echo json_encode([
            'success'      => true,
            'product_name' => $product['name'],
            'old_qty'      => $currentQty,
            'new_qty'      => $newQty,
        ]);
    } catch (Exception $e) {
        $pdo->rollBack();
        echo json_encode(['error' => $e->getMessage()]);
    }
    exit;
}

echo json_encode(['error' => 'Method not allowed']);
?>
