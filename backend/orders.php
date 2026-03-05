<?php
require_once 'db_connect.php';
require_once 'utils/csrf.php';
require_once 'utils/logger.php';
require_once 'mail_helper.php';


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
            } elseif (isset($_GET['search'])) {
                // Search orders by ID or Phone (Used by Return Module)
                $query = $_GET['search'];
                $stmt = $pdo->prepare("
                    SELECT * FROM orders 
                    WHERE (order_id LIKE ? OR customer_phone LIKE ?) 
                    AND company_id = ? 
                    ORDER BY created_at DESC 
                    LIMIT 20
                ");
                $stmt->execute(["%$query%", "%$query%", $companyId]);
                $orders = $stmt->fetchAll();

                // Attach items to each order for return processing
                foreach ($orders as &$order) {
                    $stmtItems = $pdo->prepare("
                        SELECT oi.*, p.name, p.sku,
                        COALESCE((SELECT SUM(r.quantity) FROM returns r WHERE r.order_id = oi.order_id AND r.product_id = oi.product_id), 0) as total_returned
                        FROM order_items oi
                        JOIN products p ON oi.product_id = p.id
                        WHERE oi.order_id = ?
                    ");
                    $stmtItems->execute([$order['order_id']]);
                    $order['items'] = $stmtItems->fetchAll();
                }

                sendResponse($orders);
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
        // Create new order (ERP-Grade with PricingEngine)
        $data = json_decode(file_get_contents('php://input'), true);
        
        if (!$data || !isset($data['items']) || empty($data['items'])) {
            sendResponse(['error' => 'Invalid order data'], 400);
        }

        require_once 'utils/pricing_engine.php';
        $engine = new PricingEngine($pdo, $companyId);

        try {
            $pdo->beginTransaction();

            $orderId = 'INV-' . strtoupper(bin2hex(random_bytes(4)));
            $customerName = $data['customerName'] ?? 'Guest';
            $customerPhone = $data['customerPhone'] ?? '';
            $paymentMethod = $data['method'] ?? 'Cash';
            $orderType = $data['order_type'] ?? 'Retail';
            $customerId = $data['customer_id'] ?? null;
            $paymentStatus = $data['payment_status'] ?? 'Paid';
            
            $calcSubtotal = 0;
            $calcDiscount = 0;
            $calcTax = 0;
            $calcGrandTotal = 0;

            $validatedItems = [];
            foreach ($data['items'] as $item) {
                $sku = trim($item['sku'] ?? '');
                $reqQty = (int)($item['qty'] ?? 0);

                if (!$sku || $reqQty <= 0) {
                    throw new Exception("Invalid item data (SKU: {$sku}, Qty: {$reqQty})");
                }

                // Lock the product row
                $stmtProd = $pdo->prepare("SELECT id, quantity FROM products WHERE sku = ? AND company_id = ? FOR UPDATE");
                $stmtProd->execute([$sku, $companyId]);
                $product = $stmtProd->fetch();

                if (!$product) {
                    throw new Exception("Product not found (SKU: {$sku})");
                }

                if ($reqQty > (int)$product['quantity']) {
                    throw new Exception("Insufficient Stock for SKU {$sku}: requested {$reqQty}, available {$product['quantity']}");
                }

                // ── RESOLVE PRICING VIA ENGINE ──
                $pricing = $engine->getFinalPrice($product['id'], $customerId, $reqQty);

                $calcSubtotal += $pricing['unit_price'] * $reqQty;
                $calcTax += $pricing['tax_amount'] * $reqQty;
                $calcGrandTotal += $pricing['total_price'] * $reqQty;

                $validatedItems[] = [
                    'product_id'   => $product['id'],
                    'qty'          => $reqQty,
                    'price'        => $pricing['unit_price'],
                    'total'        => $pricing['total_price'] * $reqQty,
                    'pricing_type' => $pricing['pricing_type'],
                    'rule_id'      => $pricing['rule_id']
                ];
            }

            // Final totals logic (Discount passed from frontend as manual override if any)
            $manualDiscount = (float)($data['discount'] ?? 0);
            $calcGrandTotal -= $manualDiscount;
            $dueAmount = ($paymentStatus === 'Paid') ? 0 : $calcGrandTotal;

            // Insert order header
            $stmt = $pdo->prepare("INSERT INTO orders
                (order_id, company_id, user_id, order_type, customer_id, customer_name,
                 customer_phone, subtotal, discount, tax, grand_total, payment_status,
                 due_amount, payment_method)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
            $stmt->execute([
                $orderId, $companyId, $userId, $orderType, $customerId,
                $customerName, $customerPhone, $calcSubtotal, $manualDiscount, $calcTax,
                $calcGrandTotal, $paymentStatus, $dueAmount, $paymentMethod
            ]);

            // Insert items and deduct stock
            foreach ($validatedItems as $vi) {
                $stmtItem = $pdo->prepare("INSERT INTO order_items 
                    (order_id, product_id, quantity, price_at_sale, total, applied_pricing_type, applied_rule_id)
                     VALUES (?, ?, ?, ?, ?, ?, ?)");
                $stmtItem->execute([
                    $orderId, $vi['product_id'], $vi['qty'], $vi['price'], $vi['total'], 
                    $vi['pricing_type'], $vi['rule_id']
                ]);

                $stmtDeduct = $pdo->prepare("UPDATE products SET quantity = quantity - ? WHERE id = ? AND company_id = ? AND quantity >= ?");
                $stmtDeduct->execute([$vi['qty'], $vi['product_id'], $companyId, $vi['qty']]);
                if ($stmtDeduct->rowCount() === 0) throw new Exception("Stock deduction failed (Race condition).");
            }

            if ($customerId && $dueAmount > 0) {
                $pdo->prepare("UPDATE customers SET current_due = current_due + ? WHERE id = ? AND company_id = ?")
                    ->execute([$dueAmount, $customerId, $companyId]);
            }

            $pdo->commit();
            sendResponse(['success' => true, 'order_id' => $orderId, 'grand_total' => $calcGrandTotal]);

        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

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

    case 'DELETE':
        // Delete an order and restore stock
        if (!isset($_GET['order_id'])) {
            sendResponse(['error' => 'Order ID required'], 400);
        }
        $orderId = $_GET['order_id'];

        try {
            $pdo->beginTransaction();

            // 1. Fetch items and subtract already returned quantities to find net stock to restore
            $stmtItems = $pdo->prepare("
                SELECT oi.product_id, oi.quantity as sold_qty,
                COALESCE((SELECT SUM(r.quantity) FROM returns r WHERE r.order_id = oi.order_id AND r.product_id = oi.product_id), 0) as returned_qty
                FROM order_items oi
                WHERE oi.order_id = ?
            ");
            $stmtItems->execute([$orderId]);
            $items = $stmtItems->fetchAll();

            foreach ($items as $item) {
                $netRestore = $item['sold_qty'] - $item['returned_qty'];
                if ($netRestore > 0) {
                    $stmtRestore = $pdo->prepare("UPDATE products SET quantity = quantity + ? WHERE id = ? AND company_id = ?");
                    $stmtRestore->execute([$netRestore, $item['product_id'], $companyId]);
                }
            }

            // 2. Delete order (cascades to order_items and returns)
            $stmtDelete = $pdo->prepare("DELETE FROM orders WHERE order_id = ? AND company_id = ?");
            $stmtDelete->execute([$orderId, $companyId]);

            if ($stmtDelete->rowCount() === 0) {
                throw new Exception("Order not found or already deleted");
            }

            $pdo->commit();
            sendResponse(['success' => true, 'message' => 'Order deleted and stock restored']);

        } catch (Exception $e) {
            $pdo->rollBack();
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

    default:
        sendResponse(['error' => 'Method not allowed'], 405);
        break;
}
