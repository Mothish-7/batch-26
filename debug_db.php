<?php
session_start();
require_once 'backend/db_connect.php';

header('Content-Type: application/json');

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['error' => 'Not logged in']);
    exit;
}

$userId = $_SESSION['user_id'];
$companyId = $_SESSION['company_id'];

try {
    $stmtU = $pdo->prepare("SELECT * FROM users WHERE user_id = ?");
    $stmtU->execute([$userId]);
    $user = $stmtU->fetch();

    $stmtC = $pdo->prepare("SELECT * FROM companies WHERE company_id = ?");
    $stmtC->execute([$companyId]);
    $company = $stmtC->fetch();

    echo json_encode([
        'session' => $_SESSION,
        'user_db' => $user,
        'company_db' => $company
    ]);
} catch (Exception $e) {
    echo json_encode(['error' => $e->getMessage()]);
}
?>
