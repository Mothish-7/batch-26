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

    // 1. Password Change
    if (!empty($data['new_password'])) {
        $hash = password_hash($data['new_password'], PASSWORD_DEFAULT);
        $stmtPw = $pdo->prepare("UPDATE users SET password = ? WHERE user_id = ?");
        $stmtPw->execute([$hash, $userId]);

        // Sync to account_security table (User's specific requirement)
        $stmtSec = $pdo->prepare("INSERT INTO account_security (user_id, change_password) 
                                 VALUES (?, ?) 
                                 ON DUPLICATE KEY UPDATE 
                                 change_password = VALUES(change_password)");
        $stmtSec->execute([$userId, 'Password Updated']); // User requested "change password only store"
    }

    // 2. Security Settings (2FA, Timeout)
    if (isset($data['two_factor']) || isset($data['session_timeout'])) {
        $twoFactor = isset($data['two_factor']) ? (int)$data['two_factor'] : 0;
        $timeout = isset($data['session_timeout']) ? (int)$data['session_timeout'] : 30;

        $sql = "INSERT INTO admin_security (user_id, two_factor, session_timeout)
                VALUES (?, ?, ?)
                ON DUPLICATE KEY UPDATE
                two_factor = VALUES(two_factor),
                session_timeout = VALUES(session_timeout)";
        
        $stmt = $pdo->prepare($sql);
        $stmt->execute([$userId, $twoFactor, $timeout]);
    }

    $pdo->commit();
    sendResponse(['success' => true, 'message' => 'Security settings updated']);

} catch (Exception $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    sendResponse(['error' => $e->getMessage()], 500);
}
?>
