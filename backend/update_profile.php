<?php
require_once 'db_connect.php';
require_once 'utils/csrf.php';
header('Content-Type: application/json');

// CSRF Protection
CSRF::requireToken();

if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(['error' => 'Unauthorized']);
    exit;
}

$userId = $_SESSION['user_id'];
$data = json_decode(file_get_contents('php://input'), true);

if (!$data) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid input']);
    exit;
}

try {
    $pdo->beginTransaction();

    // 1. Update User Info
    $fields = [];
    $params = [];

    if (isset($data['full_name'])) {
        $fields[] = "full_name = ?";
        $params[] = $data['full_name'];
    }
    if (isset($data['phone'])) {
        $fields[] = "phone = ?";
        $params[] = $data['phone'];
    }
    if (isset($data['email'])) {
        // Check uniqueness
        $stmtCheck = $pdo->prepare("SELECT id FROM users WHERE email = ? AND user_id != ?");
        $stmtCheck->execute([$data['email'], $userId]);
        if ($stmtCheck->fetch()) {
            throw new Exception("Email already in use");
        }
        $fields[] = "email = ?";
        $params[] = $data['email'];
        $_SESSION['email'] = $data['email']; // Update session
    }

    if (!empty($fields)) {
        $sql = "UPDATE users SET " . implode(", ", $fields) . " WHERE user_id = ?";
        $params[] = $userId;
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
    }

    // 2. Update Company Info (if provided and user is admin)
    if (isset($data['company_name']) && $_SESSION['role'] === 'admin') {
        // Find company_id for this user
        $stmtC = $pdo->prepare("SELECT company_id FROM users WHERE user_id = ?");
        $stmtC->execute([$userId]);
        $row = $stmtC->fetch();
        if ($row) {
            $stmtUpdC = $pdo->prepare("UPDATE companies SET company_name = ? WHERE company_id = ?");
            $stmtUpdC->execute([$data['company_name'], $row['company_id']]);
        }
    }

    // 3. Sync to profile_settings table (User's specific requirement)
    $stmtProfile = $pdo->prepare("INSERT INTO profile_settings (user_id, full_name, email_id, phone_number, company_name) 
                                VALUES (?, ?, ?, ?, ?) 
                                ON DUPLICATE KEY UPDATE 
                                full_name = VALUES(full_name), 
                                email_id = VALUES(email_id), 
                                phone_number = VALUES(phone_number), 
                                company_name = VALUES(company_name)");
    $stmtProfile->execute([
        $userId,
        $data['full_name'] ?? null,
        $data['email'] ?? null,
        $data['phone'] ?? null,
        $data['company_name'] ?? null
    ]);

    $pdo->commit();
    sendResponse(['success' => true, 'message' => 'Profile updated successfully']);

} catch (Exception $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    sendResponse(['error' => $e->getMessage()], 500);
}
?>
