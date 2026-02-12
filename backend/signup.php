<?php
require_once 'db_connect.php';
require_once 'utils/csrf.php';

header('Content-Type: application/json');

// CSRF Protection
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    CSRF::requireToken();
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $data = json_decode(file_get_contents('php://input'), true);

    if (!$data) {
        sendResponse(['error' => 'Invalid input'], 400);
    }

    $companyName = $data['company_name'] ?? '';
    $adminName = $data['full_name'] ?? '';
    $email = $data['email'] ?? '';
    $phone = $data['phone'] ?? '';
    $country = $data['country'] ?? '';
    $state = $data['state'] ?? '';
    $password = $data['password'] ?? '';

    if (!$companyName || !$adminName || !$email || !$password) {
        sendResponse(['error' => 'Missing required fields'], 400);
    }

    try {
        // Check if email already exists
        $stmt = $pdo->prepare("SELECT id FROM users WHERE email = ?");
        $stmt->execute([$email]);
        if ($stmt->fetch()) {
            sendResponse(['error' => 'Email already registered'], 400);
        }

        $pdo->beginTransaction();

        $companyId = generateId('company');
        $userId = generateId('admin');
        $hashedPassword = password_hash($password, PASSWORD_DEFAULT);

        // 1. Create Company
        $stmt = $pdo->prepare("INSERT INTO companies (company_id, company_name, admin_email) VALUES (?, ?, ?)");
        $stmt->execute([$companyId, $companyName, $email]);

        // 2. Create User (Admin)
        $stmt = $pdo->prepare("INSERT INTO users (user_id, company_id, full_name, email, phone, country, state, password, role) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'admin')");
        $stmt->execute([$userId, $companyId, $adminName, $email, $phone, $country, $state, $hashedPassword]);

        // 3. Log Activity
        $stmt = $pdo->prepare("INSERT INTO activity_log (company_id, user_id, action, details) VALUES (?, ?, ?, ?)");
        $stmt->execute([$companyId, $userId, 'Signup', "Admin account created for $companyName"]);

        $pdo->commit();

        sendResponse([
            'success' => true,
            'message' => 'Account created successfully',
            'userId' => $userId,
            'companyId' => $companyId
        ]);

    } catch (Exception $e) {
        if (isset($pdo) && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        sendResponse(['error' => 'An error occurred during registration: ' . $e->getMessage()], 500);
    }
} else {
    sendResponse(['error' => 'Method not allowed'], 405);
}
?>
