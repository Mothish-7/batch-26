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
        // Fetch all products for the company
        try {
            debugLog("Fetching products for Company ID: $companyId");
            $stmt = $pdo->prepare("SELECT * FROM products WHERE LOWER(company_id) = LOWER(?) ORDER BY created_at DESC");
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
            $stmt = $pdo->prepare("INSERT INTO products (company_id, name, sku, barcode, category, price, quantity, min_stock, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
            $stmt->execute([
                $companyId,
                $data['name'],
                $data['sku'],
                $data['barcode'] ?? '',
                $data['category'],
                $data['price'],
                $data['quantity'],
                $data['min_stock'] ?? 10,
                $data['description'] ?? ''
            ]);

            // Log activity
            Logger::log($pdo, $companyId, $userId, 'Add Product', "Product {$data['name']} (SKU: {$data['sku']}) added");

            sendResponse(['success' => true, 'id' => $pdo->lastInsertId()]);
        } catch (Exception $e) {
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'PUT':
        // Update existing product
        $data = json_decode(file_get_contents('php://input'), true);
        if (!$data || !isset($data['id'])) sendResponse(['error' => 'Invalid input'], 400);

        try {
            $stmt = $pdo->prepare("UPDATE products SET name = ?, sku = ?, barcode = ?, category = ?, price = ?, quantity = ?, min_stock = ?, description = ? WHERE id = ? AND company_id = ?");
            $stmt->execute([
                $data['name'],
                $data['sku'],
                $data['barcode'] ?? '',
                $data['category'],
                $data['price'],
                $data['quantity'],
                $data['min_stock'],
                $data['description'],
                $data['id'],
                $companyId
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

        sendResponse(['error' => 'Method not allowed'], 405);
}
