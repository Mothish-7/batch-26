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
        // Fetch customers for the company
        try {
            $typeFilter = $_GET['type'] ?? null;
            $query = "SELECT * FROM customers WHERE company_id = ?";
            $params = [$companyId];

            if ($typeFilter) {
                $query .= " AND type = ?";
                $params[] = $typeFilter;
            }
            $query .= " ORDER BY created_at DESC";

            $stmt = $pdo->prepare($query);
            $stmt->execute($params);
            $customers = $stmt->fetchAll();
            sendResponse($customers);
        } catch (Exception $e) {
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'POST':
        // Add new customer
        $data = json_decode(file_get_contents('php://input'), true);
        if (!$data || !isset($data['name'])) sendResponse(['error' => 'Invalid input'], 400);

        try {
            $stmt = $pdo->prepare("INSERT INTO customers (company_id, name, email, phone, type, credit_limit, current_due) VALUES (?, ?, ?, ?, ?, ?, ?)");
            $stmt->execute([
                $companyId,
                $data['name'],
                $data['email'] ?? null,
                $data['phone'] ?? null,
                $data['type'] ?? 'Retail',
                $data['credit_limit'] ?? 0,
                $data['current_due'] ?? 0
            ]);

            // Log activity
            Logger::log($pdo, $companyId, $userId, 'Add Customer', "Customer {$data['name']} added");

            sendResponse(['success' => true, 'id' => $pdo->lastInsertId()]);
        } catch (Exception $e) {
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'PUT':
        // Update existing customer
        $data = json_decode(file_get_contents('php://input'), true);
        if (!$data || !isset($data['id'])) sendResponse(['error' => 'Invalid input'], 400);

        try {
            $stmt = $pdo->prepare("UPDATE customers SET name = ?, email = ?, phone = ?, type = ?, credit_limit = ?, current_due = ? WHERE id = ? AND company_id = ?");
            $stmt->execute([
                $data['name'],
                $data['email'],
                $data['phone'],
                $data['type'],
                $data['credit_limit'],
                $data['current_due'],
                $data['id'],
                $companyId
            ]);

            sendResponse(['success' => true]);
        } catch (Exception $e) {
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'DELETE':
        // Delete customer
        $id = $_GET['id'] ?? null;
        if (!$id) sendResponse(['error' => 'Missing ID'], 400);

        try {
            $stmt = $pdo->prepare("DELETE FROM customers WHERE id = ? AND company_id = ?");
            $stmt->execute([$id, $companyId]);
            sendResponse(['success' => true]);
        } catch (Exception $e) {
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

    default:
        sendResponse(['error' => 'Method not allowed'], 405);
}
