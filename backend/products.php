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

// Ensure user is logged in
if (!isset($_SESSION['company_id'])) {
    error_log("[PRODUCTS_DEBUG] UNAUTHORIZED access attempt");
    sendResponse(['error' => 'Unauthorized'], 401);
}

error_log("[PRODUCTS_DEBUG] API Called - Method: " . $_SERVER['REQUEST_METHOD'] . " | Company: " . $_SESSION['company_id']);

$companyId = $_SESSION['company_id'];
$userId = $_SESSION['user_id'];

// Logging for debugging
function debugLog($msg) {
    error_log("[PRODUCTS_DEBUG] " . $msg);
}

$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    case 'GET':
        if (isset($_GET['action']) && $_GET['action'] === 'export') {
            // ERP-Grade Server-Side Export
            try {
                $stmt = $pdo->prepare("
                    SELECT 
                        p.name as 'Product Name', 
                        p.sku as 'SKU', 
                        p.cost_price as 'Cost Price', 
                        p.price as 'Retail Price', 
                        p.wholesale_price as 'Wholesale Price',
                        p.retail_profit_percent as 'Retail Profit %',
                        p.wholesale_profit_percent as 'Wholesale Profit %',
                        p.min_wholesale_qty as 'Min Wholesale Qty',
                        p.tax_percent as 'Tax %',
                        (SELECT CONCAT(min_qty, ' qty -> ', discount_percent, '%') 
                         FROM bulk_discount_rules 
                         WHERE product_id = p.id AND is_active = 1 
                         ORDER BY min_qty DESC LIMIT 1) as 'Active Bulk Rule',
                        (SELECT special_price FROM customer_special_prices 
                         WHERE product_id = p.id AND is_active = 1 LIMIT 1) as 'Special Price',
                        p.price_effective_from as 'Price Effective From',
                        p.price_last_updated as 'Last Updated'
                    FROM products p
                    WHERE p.company_id = ?
                    ORDER BY p.name ASC
                ");
                $stmt->execute([$companyId]);
                $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

                header('Content-Type: text/csv');
                header('Content-Disposition: attachment; filename="price_list_'.date('Ymd').'.csv"');
                $fp = fopen('php://output', 'w');
                if (!empty($rows)) {
                    fputcsv($fp, array_keys($rows[0]));
                    foreach ($rows as $row) {
                        fputcsv($fp, $row);
                    }
                }
                fclose($fp);
                exit;
            } catch (Exception $e) {
                sendResponse(['error' => $e->getMessage()], 500);
            }
        }

        // Fetch all products for the company
        try {
            debugLog("Fetching products for Company ID: $companyId");
            $stmt = $pdo->prepare("SELECT * FROM products WHERE company_id = ? ORDER BY created_at DESC");
            $stmt->execute([$companyId]);
            $products = $stmt->fetchAll();
            debugLog("Found " . count($products) . " products");
            sendResponse($products);
        } catch (Exception $e) {
            debugLog("ERROR in products.php GET: " . $e->getMessage());
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'POST':
        // Add new product
        $data = json_decode(file_get_contents('php://input'), true);
        if (!$data) sendResponse(['error' => 'Invalid input'], 400);

        try {
            // ERP Profit Recalculation
            $cost = (float)($data['cost_price'] ?? 0);
            $retail = (float)($data['price'] ?? 0);
            $wholesale = (float)($data['wholesale_price'] ?? 0);
            
            $retailProfit = ($cost > 0) ? (($retail - $cost) / $cost) * 100 : 0;
            $wholesaleProfit = ($cost > 0) ? (($wholesale - $cost) / $cost) * 100 : 0;

            $stmt = $pdo->prepare("INSERT INTO products 
                (company_id, name, sku, barcode, category, price, wholesale_price, cost_price, 
                 retail_profit_percent, wholesale_profit_percent, min_wholesale_qty, 
                 tax_percent, price_effective_from, price_includes_tax, quantity, min_stock, description) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
            $stmt->execute([
                $companyId,
                $data['name'],
                $data['sku'],
                $data['barcode'] ?? '',
                $data['category'],
                $retail,
                $wholesale,
                $cost,
                $retailProfit,
                $wholesaleProfit,
                $data['min_wholesale_qty'] ?? 1,
                $data['tax_percent'] ?? 0,
                $data['price_effective_from'] ?? null,
                $data['price_includes_tax'] ?? 0,
                $data['quantity'],
                $data['min_stock'] ?? 10,
                $data['description'] ?? ''
            ]);

            $newId = $pdo->lastInsertId();

            // ERP Snapshot History
            $hist = $pdo->prepare("INSERT INTO price_history 
                (company_id, product_id, old_cost, old_retail, old_wholesale, new_cost, new_retail, new_wholesale, changed_by, change_reason) 
                VALUES (?, ?, 0, 0, 0, ?, ?, ?, ?, 'Initial Creation')");
            $hist->execute([$companyId, $newId, $cost, $retail, $wholesale, $userId]);

            Logger::log($pdo, $companyId, $userId, 'Add Product', "Product {$data['name']} (SKU: {$data['sku']}) added with Retail Price: $retail");

            sendResponse(['success' => true, 'id' => $newId]);
        } catch (Exception $e) {
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'PUT':
        // Update existing product
        $data = json_decode(file_get_contents('php://input'), true);
        if (!$data || !isset($data['id'])) sendResponse(['error' => 'Invalid input'], 400);

        try {
            // Track price changes (Snapshot Model)
            $oldProductStmt = $pdo->prepare("SELECT price, wholesale_price, cost_price FROM products WHERE id = ? AND company_id = ?");
            $oldProductStmt->execute([$data['id'], $companyId]);
            $old = $oldProductStmt->fetch();

            if ($old) {
                // ERP Profit Recalculation
                $cost = (float)($data['cost_price'] ?? $old['cost_price']);
                $retail = (float)($data['price'] ?? $old['price']);
                $wholesale = (float)($data['wholesale_price'] ?? $old['wholesale_price']);
                
                $retailProfit = ($cost > 0) ? (($retail - $cost) / $cost) * 100 : 0;
                $wholesaleProfit = ($cost > 0) ? (($wholesale - $cost) / $cost) * 100 : 0;

                // Log Snapshot if any price/cost changed
                if ((float)$old['price'] != $retail || (float)$old['wholesale_price'] != $wholesale || (float)$old['cost_price'] != $cost) {
                    $hist = $pdo->prepare("INSERT INTO price_history 
                        (company_id, product_id, old_cost, old_retail, old_wholesale, new_cost, new_retail, new_wholesale, changed_by, change_reason) 
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
                    $hist->execute([
                        $companyId, $data['id'], 
                        $old['cost_price'], $old['price'], $old['wholesale_price'],
                        $cost, $retail, $wholesale,
                        $userId, $data['change_reason'] ?? 'Price Management Update'
                    ]);
                }
            }

            $stmt = $pdo->prepare("UPDATE products SET 
                name = ?, sku = ?, barcode = ?, category = ?, 
                price = ?, wholesale_price = ?, cost_price = ?, 
                retail_profit_percent = ?, wholesale_profit_percent = ?, 
                min_wholesale_qty = ?, tax_percent = ?, 
                price_effective_from = ?, price_includes_tax = ?,
                quantity = ?, min_stock = ?, description = ?, 
                price_last_updated = CURRENT_TIMESTAMP
                WHERE id = ? AND company_id = ?");
            $stmt->execute([
                $data['name'], $data['sku'], $data['barcode'] ?? '', $data['category'],
                $retail, $wholesale, $cost,
                $retailProfit, $wholesaleProfit,
                $data['min_wholesale_qty'] ?? 1, $data['tax_percent'] ?? 0,
                $data['price_effective_from'] ?? null, $data['price_includes_tax'] ?? 0,
                $data['quantity'], $data['min_stock'], $data['description'],
                $data['id'], $companyId
            ]);

            sendResponse(['success' => true]);
        } catch (Exception $e) {
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'DELETE':
        // Delete product
        $id = $_GET['id'] ?? null;
        if (!$id) sendResponse(['error' => 'Missing ID'], 400);

        try {
            $stmt = $pdo->prepare("DELETE FROM products WHERE id = ? AND company_id = ?");
            $stmt->execute([$id, $companyId]);
            sendResponse(['success' => true]);
        } catch (Exception $e) {
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

    default:
        sendResponse(['error' => 'Method not allowed'], 405);
}
