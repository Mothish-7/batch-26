<?php
/**
 * PRICING_RULES.PHP - Manage tiered discounts and special customer rates
 */
require_once 'db_connect.php';
require_once 'utils/csrf.php';

header('Content-Type: application/json');

if (!isset($_SESSION['company_id'])) {
    sendResponse(['error' => 'Unauthorized'], 401);
}

// CSRF Protection
if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    CSRF::requireToken();
}

$method = $_SERVER['REQUEST_METHOD'];

$companyId = $_SESSION['company_id'];

try {
    switch ($method) {
        case 'GET':
            $action = $_GET['action'] ?? null;
            $type = $_GET['type'] ?? 'bulk'; // 'bulk' or 'special'
            
            if ($action === 'calculate') {
                require_once 'utils/pricing_engine.php';
                $engine = new PricingEngine($pdo, $companyId);
                $productId = $_GET['product_id'];
                $customerId = $_GET['customer_id'] ?? null;
                $quantity = (int)($_GET['quantity'] ?? 1);
                
                try {
                    $result = $engine->getFinalPrice($productId, $customerId, $quantity);
                    sendResponse($result);
                } catch (Exception $e) {
                    sendResponse(['error' => $e->getMessage()], 400);
                }
                exit;
            }

            if ($type === 'bulk') {
                $productId = $_GET['product_id'] ?? null;
                if ($productId) {
                    $stmt = $pdo->prepare("SELECT * FROM bulk_discount_rules WHERE product_id = ? ORDER BY min_qty ASC");
                    $stmt->execute([$productId]);
                    sendResponse($stmt->fetchAll());
                } else {
                    // Get all global rules or category rules? 
                    // For now, let's fetch all rules for company products
                    $stmt = $pdo->prepare("
                        SELECT br.*, p.name, p.sku 
                        FROM bulk_discount_rules br
                        JOIN products p ON br.product_id = p.id
                        WHERE p.company_id = ?
                        ORDER BY p.id, br.min_qty ASC
                    ");
                    $stmt->execute([$companyId]);
                    sendResponse($stmt->fetchAll());
                }
            } else if ($type === 'special') {
                $customerId = $_GET['customer_id'] ?? null;
                $sql = "SELECT sp.*, p.name as product_name, c.name as customer_name 
                        FROM special_customer_pricing sp
                        JOIN products p ON sp.product_id = p.id
                        JOIN customers c ON sp.customer_id = c.id
                        WHERE p.company_id = ?";
                $params = [$companyId];
                
                if ($customerId) {
                    $sql .= " AND sp.customer_id = ?";
                    $params[] = $customerId;
                }
                
                $stmt = $pdo->prepare($sql);
                $stmt->execute($params);
                sendResponse($stmt->fetchAll());
            }
            break;

        case 'POST':
            $data = JSON_decode(file_get_contents('php://input'), true);
            $type = $data['type'] ?? 'bulk';

            if ($type === 'bulk') {
                $productId = $data['product_id'];
                $tiers = $data['tiers']; // Array of {min_qty, discount}

                $pdo->beginTransaction();
                // Clear old rules for this product
                $pdo->prepare("DELETE FROM bulk_discount_rules WHERE product_id = ?")->execute([$productId]);
                
                // Insert new ones
                $stmt = $pdo->prepare("INSERT INTO bulk_discount_rules (product_id, min_qty, discount_percent) VALUES (?, ?, ?)");
                foreach ($tiers as $tier) {
                    $stmt->execute([$productId, $tier['min_qty'], $tier['discount']]);
                }
                $pdo->commit();
                sendResponse(['success' => true]);
            } else if ($type === 'special') {
                $stmt = $pdo->prepare("INSERT INTO special_customer_pricing (customer_id, product_id, special_price, special_discount) VALUES (?, ?, ?, ?)");
                $stmt->execute([
                    $data['customer_id'],
                    $data['product_id'],
                    $data['special_price'] ?? null,
                    $data['special_discount'] ?? 0
                ]);
                sendResponse(['success' => true]);
            }
            break;

        case 'DELETE':
            $id = $_GET['id'];
            $target = $_GET['target'] ?? 'bulk';
            $table = ($target === 'bulk') ? 'bulk_discount_rules' : 'special_customer_pricing';
            
            $stmt = $pdo->prepare("DELETE FROM $table WHERE id = ?");
            $stmt->execute([$id]);
            sendResponse(['success' => true]);
            break;
    }
} catch (Exception $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    sendResponse(['error' => $e->getMessage()], 500);
}
