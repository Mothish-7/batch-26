<?php
require_once 'db_connect.php';
require_once 'utils/csrf.php';

// CSRF Protection for logout
CSRF::requireToken();

if (isset($_SESSION['user_id'])) {
    $userId = $_SESSION['user_id'];
    $companyId = $_SESSION['company_id'];

    // Update last_logout timestamp and offline status
    $stmt = $pdo->prepare("UPDATE users SET last_logout = CURRENT_TIMESTAMP, is_online = 0 WHERE user_id = ?");
    $stmt->execute([$userId]);

    // Log activity
    $stmtLog = $pdo->prepare("INSERT INTO activity_log (company_id, user_id, action, details) VALUES (?, ?, ?, 'User logged out')");
    $stmtLog->execute([$companyId, $userId, 'Logout']);
}

session_unset();
session_destroy();

header('Content-Type: application/json');
echo json_encode(['success' => true]);
