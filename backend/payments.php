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
$userId = $_SESSION['user_id'] ?? 'unknown';

$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    case 'GET':
        // Fetch payments
        try {
            $customerId = $_GET['customer_id'] ?? null;
            $orderId = $_GET['order_id'] ?? null;
            
            $query = "SELECT cp.*, c.name as customer_name FROM customer_payments cp 
                      JOIN customers c ON cp.customer_id = c.id 
                      WHERE cp.company_id = ?";
            $params = [$companyId];

            if ($customerId) {
                $query .= " AND cp.customer_id = ?";
                $params[] = $customerId;
            }
            if ($orderId) {
                $query .= " AND cp.order_id = ?";
                $params[] = $orderId;
            }
            $query .= " ORDER BY cp.payment_date DESC";

            $stmt = $pdo->prepare($query);
            $stmt->execute($params);
            $payments = $stmt->fetchAll();
            sendResponse($payments);
        } catch (Exception $e) {
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'POST':
        // Record new payment
        $data = json_decode(file_get_contents('php://input'), true);
        if (!$data || !isset($data['customer_id']) || !isset($data['amount'])) {
            sendResponse(['error' => 'Invalid input'], 400);
        }

        try {
            $pdo->beginTransaction();

            // 1. Insert Payment Record
            $stmt = $pdo->prepare("INSERT INTO customer_payments (company_id, customer_id, order_id, amount, payment_method) VALUES (?, ?, ?, ?, ?)");
            $stmt->execute([
                $companyId,
                $data['customer_id'],
                $data['order_id'] ?? null,
                $data['amount'],
                $data['payment_method'] ?? 'Cash'
            ]);
            $paymentId = $pdo->lastInsertId();

            // 2. Reduce Customer's Due Amount
            $updateStmt = $pdo->prepare("UPDATE customers SET current_due = current_due - ? WHERE id = ? AND company_id = ?");
            $updateStmt->execute([$data['amount'], $data['customer_id'], $companyId]);

            // 3. If tied to an order, optionally update the order's due amount
            if (!empty($data['order_id'])) {
                $orderUpdateStmt = $pdo->prepare("UPDATE orders SET due_amount = GREATEST(0, due_amount - ?) WHERE order_id = ? AND company_id = ?");
                $orderUpdateStmt->execute([$data['amount'], $data['order_id'], $companyId]);

                // Also update status to Paid if fully paid
                $statusCheckStmt = $pdo->prepare("UPDATE orders SET payment_status = IF(due_amount <= 0, 'Paid', 'Partial') WHERE order_id = ? AND company_id = ?");
                $statusCheckStmt->execute([$data['order_id'], $companyId]);
            }

            // Log activity
            Logger::log($pdo, $companyId, $userId, 'Record Payment', "Recorded \${$data['amount']} payment for Customer ID {$data['customer_id']}");

            $pdo->commit();
            sendResponse(['success' => true, 'id' => $paymentId]);
        } catch (Exception $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

    default:
        sendResponse(['error' => 'Method not allowed'], 405);
}
