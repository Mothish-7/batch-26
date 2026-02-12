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
        // Fetch all suppliers for the company
        try {
            $stmt = $pdo->prepare("SELECT * FROM suppliers WHERE company_id = ? ORDER BY created_at DESC");
            $stmt->execute([$companyId]);
            $suppliers = $stmt->fetchAll();
            sendResponse($suppliers);
        } catch (Exception $e) {
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'POST':
        // Add new supplier
        $data = json_decode(file_get_contents('php://input'), true);
        if (!$data) sendResponse(['error' => 'Invalid input'], 400);

        try {
            $stmt = $pdo->prepare("INSERT INTO suppliers (company_id, company_name, contact_person, status, email, phone, location) VALUES (?, ?, ?, ?, ?, ?, ?)");
            $stmt->execute([
                $companyId,
                $data['company_name'],
                $data['contact_person'],
                $data['status'] ?? 'Active',
                $data['email'],
                $data['phone'],
                $data['location']
            ]);

            // Log activity
            Logger::log($pdo, $companyId, $userId, 'Add Supplier', "Supplier {$data['company_name']} added");

            sendResponse(['success' => true, 'id' => $pdo->lastInsertId()]);
        } catch (Exception $e) {
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'PUT':
        // Update existing supplier
        $data = json_decode(file_get_contents('php://input'), true);
        if (!$data || !isset($data['id'])) sendResponse(['error' => 'Invalid input'], 400);

        try {
            $stmt = $pdo->prepare("UPDATE suppliers SET company_name = ?, contact_person = ?, status = ?, email = ?, phone = ?, location = ? WHERE id = ? AND company_id = ?");
            $stmt->execute([
                $data['company_name'],
                $data['contact_person'],
                $data['status'],
                $data['email'],
                $data['phone'],
                $data['location'],
                $data['id'],
                $companyId
            ]);

            sendResponse(['success' => true]);
        } catch (Exception $e) {
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'DELETE':
        // Delete supplier
        $id = $_GET['id'] ?? null;
        if (!$id) sendResponse(['error' => 'Missing ID'], 400);

        try {
            $stmt = $pdo->prepare("DELETE FROM suppliers WHERE id = ? AND company_id = ?");
            $stmt->execute([$id, $companyId]);
            sendResponse(['success' => true]);
        } catch (Exception $e) {
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

    default:
        sendResponse(['error' => 'Method not allowed'], 405);
}
