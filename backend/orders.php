<?php
require_once 'db_connect.php';
require_once 'utils/csrf.php';
require_once 'utils/logger.php';

header('Content-Type: application/json');

// CSRF Protection for state-changing requests
if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    CSRF::requireToken();
}

// Check authentication
if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(['error' => 'Unauthorized']);
    exit();
}

$userId = $_SESSION['user_id'];
$companyId = $_SESSION['company_id'];
$method = $_SERVER['REQUEST_METHOD'];



switch ($method) {
    case 'GET':
        // Fetch orders for the company
        try {
            if (isset($_GET['order_id'])) {
                // Fetch single order details
                $stmt = $pdo->prepare("SELECT * FROM orders WHERE order_id = ? AND company_id = ?");
                $stmt->execute([$_GET['order_id'], $companyId]);
                $order = $stmt->fetch();

                if (!$order) {
                    sendResponse(['error' => 'Order not found'], 404);
                }

                // Fetch order items
                $stmtItems = $pdo->prepare("
                    SELECT oi.*, p.name, p.sku 
                    FROM order_items oi
                    JOIN products p ON oi.product_id = p.id
                    WHERE oi.order_id = ?
                ");
                $stmtItems->execute([$_GET['order_id']]);
                $order['items'] = $stmtItems->fetchAll();

                sendResponse($order);
            } else {
                // Fetch all orders
                $stmt = $pdo->prepare("SELECT * FROM orders WHERE company_id = ? ORDER BY created_at DESC");
                $stmt->execute([$companyId]);
                $orders = $stmt->fetchAll();
                sendResponse($orders);
            }
        } catch (Exception $e) {
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'POST':
        // Create new order
        $data = json_decode(file_get_contents('php://input'), true);
        
        if (!$data || !isset($data['items']) || empty($data['items'])) {
            sendResponse(['error' => 'Invalid order data'], 400);
        }

        try {
            $pdo->beginTransaction();

            $orderId = 'INV-' . strtoupper(bin2hex(random_bytes(4)));
            $customerName = $data['customerName'] ?? 'Guest';
            $customerPhone = $data['customerPhone'] ?? '';
            $subtotal = $data['subtotal'];
            $discount = $data['discount'] ?? 0;
            $tax = $data['tax'] ?? 0;
            $grandTotal = $data['grandTotal'];
            $paymentMethod = $data['method'] ?? 'Cash';

            // 1. Insert into orders table
            $stmt = $pdo->prepare("INSERT INTO orders (order_id, company_id, user_id, customer_name, customer_phone, subtotal, discount, tax, grand_total, payment_method) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
            $stmt->execute([$orderId, $companyId, $userId, $customerName, $customerPhone, $subtotal, $discount, $tax, $grandTotal, $paymentMethod]);

            // 2. Insert items and update stock
            foreach ($data['items'] as $item) {
                // Get product ID and current stock from SKU
                $stmtProd = $pdo->prepare("SELECT id, quantity, name FROM products WHERE sku = ? AND company_id = ?");
                $stmtProd->execute([$item['sku'], $companyId]);
                $product = $stmtProd->fetch();

                if (!$product) {
                    throw new Error("Product with SKU {$item['sku']} not found");
                }

                if ($product['quantity'] < $item['qty']) {
                    throw new Error("Insufficient stock for product: {$product['name']}");
                }

                // Insert into order_items
                $stmtItem = $pdo->prepare("INSERT INTO order_items (order_id, product_id, quantity, price_at_sale, total) VALUES (?, ?, ?, ?, ?)");
                $total = $item['qty'] * $item['price'];
                $stmtItem->execute([$orderId, $product['id'], $item['qty'], $item['price'], $total]);

                // Update product stock
                $stmtUpdate = $pdo->prepare("UPDATE products SET quantity = quantity - ? WHERE id = ?");
                $stmtUpdate->execute([$item['qty'], $product['id']]);
            }

            // 3. Log activity
            Logger::log($pdo, $companyId, $userId, 'Create Invoice', "Invoice {$orderId} generated for {$customerName}");

            $pdo->commit();
            
            // 4. Send WhatsApp Notification
            if (!empty($customerPhone)) {
                try {
                    require_once 'utils/whatsapp_helper.php';
                    $whatsappMessage = "Hello {$customerName}, your order {$orderId} of {$grandTotal} has been placed successfully. Thank you for shopping with us!";
                    WhatsAppHelper::sendMessage($customerPhone, $whatsappMessage);
                } catch (Exception $e) {
                    // Don't fail the order if WhatsApp fails, just log it
                    error_log("WhatsApp notification failed: " . $e->getMessage());
                }
            }

            sendResponse(['success' => true, 'order_id' => $orderId]);

        } catch (Exception $e) {
            $pdo->rollBack();
            sendResponse(['error' => $e->getMessage()], 500);
        } catch (Error $e) {
            $pdo->rollBack();
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

    default:
        sendResponse(['error' => 'Method not allowed'], 405);
        break;
}
