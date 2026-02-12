<?php
require_once 'db_connect.php';
require_once 'utils/csrf.php';
require_once 'utils/logger.php';

header('Content-Type: application/json');

// CSRF Protection for state-changing requests
if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    CSRF::requireToken();
}

// Ensure user is logged in
if (!isset($_SESSION['company_id'])) {
    sendResponse(['error' => 'Unauthorized'], 401);
}

$companyId = $_SESSION['company_id'];
$userId = $_SESSION['user_id'];

$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    case 'GET':
        // Fetch all POs for company
        try {
            $stmt = $pdo->prepare("
                SELECT po.*, s.company_name as supplier_name 
                FROM purchase_orders po
                JOIN suppliers s ON po.supplier_id = s.id
                WHERE po.company_id = ? 
                ORDER BY po.created_at DESC
            ");
            $stmt->execute([$companyId]);
            $orders = $stmt->fetchAll();

            // Fetch items for each order
            foreach ($orders as &$order) {
                $stmtItems = $pdo->prepare("SELECT * FROM purchase_order_items WHERE po_id = ?");
                $stmtItems->execute([$order['po_id']]);
                $order['items'] = $stmtItems->fetchAll();
            }

            sendResponse($orders);
        } catch (Exception $e) {
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'POST':
        // Create new PO
        $data = json_decode(file_get_contents('php://input'), true);
        if (!$data) sendResponse(['error' => 'Invalid input'], 400);

        try {
            $pdo->beginTransaction();

            $poId = 'PO-' . strtoupper(uniqid());
            
            $stmt = $pdo->prepare("INSERT INTO purchase_orders (po_id, company_id, supplier_id, user_id, order_date, delivery_date, status, total_amount) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
            $stmt->execute([
                $poId,
                $companyId,
                $data['supplierId'],
                $userId,
                $data['orderDate'],
                $data['deliveryDate'],
                'Pending',
                $data['totalAmount']
            ]);

            $stmtItem = $pdo->prepare("INSERT INTO purchase_order_items (po_id, product_sku, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?)");
            
            foreach ($data['items'] as $item) {
                $stmtItem->execute([
                    $poId,
                    $item['sku'],
                    $item['quantity'],
                    $item['price'],
                    $item['quantity'] * $item['price']
                ]);
            }

            // Log activity
            Logger::log($pdo, $companyId, $userId, 'Create PO', "Created Purchase Order #$poId");

            $pdo->commit();
            sendResponse(['success' => true, 'poId' => $poId]);
        } catch (Exception $e) {
            $pdo->rollBack();
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'PUT':
        // Update PO Status (e.g., Mark as Received)
        $data = json_decode(file_get_contents('php://input'), true);
        if (!$data || !isset($data['id'])) sendResponse(['error' => 'Invalid input'], 400);

        try {
            if (isset($data['status']) && $data['status'] === 'Completed') {
                $pdo->beginTransaction();

                // 1. Update PO Status
                $stmt = $pdo->prepare("UPDATE purchase_orders SET status = 'Completed' WHERE id = ? AND company_id = ?");
                $stmt->execute([$data['id'], $companyId]);

                // 2. Update Inventory Stock
                $stmtGetItems = $pdo->prepare("SELECT * FROM purchase_order_items WHERE po_id = (SELECT po_id FROM purchase_orders WHERE id = ?)");
                $stmtGetItems->execute([$data['id']]);
                $items = $stmtGetItems->fetchAll();

                $stmtUpdateStock = $pdo->prepare("UPDATE products SET quantity = quantity + ? WHERE sku = ? AND company_id = ?");
                foreach ($items as $item) {
                    $stmtUpdateStock->execute([$item['quantity'], $item['product_sku'], $companyId]);
                }

                // 3. Log Activity
                Logger::log($pdo, $companyId, $userId, 'Receive PO', "Received Purchase Order ID " . $data['id']);

                $pdo->commit();
                sendResponse(['success' => true]);
            } else {
                sendResponse(['error' => 'Only completion status update supported currently'], 400);
            }
        } catch (Exception $e) {
            $pdo->rollBack();
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

    default:
        sendResponse(['error' => 'Method not allowed'], 405);
}
?>
