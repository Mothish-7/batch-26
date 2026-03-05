<?php
require_once 'db_connect.php';
require_once 'utils/csrf.php';
require_once 'utils/logger.php';

header('Content-Type: application/json');

// CSRF Protection for state-changing requests
if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    CSRF::requireToken();
}

    // Ensure user is logged in and is an admin
    if (!isset($_SESSION['company_id']) || $_SESSION['role'] !== 'admin') {
        sendResponse(['error' => 'Unauthorized or Insufficient Permissions'], 401);
    }

    $companyId = $_SESSION['company_id'];
    $adminId = $_SESSION['user_id'];

    // Fetch Main Admin Email to protect it
    try {
        $stmtOwner = $pdo->prepare("SELECT admin_email FROM companies WHERE company_id = ?");
        $stmtOwner->execute([$companyId]);
        $owner = $stmtOwner->fetch();
        $mainAdminEmail = $owner['admin_email'] ?? '';
    } catch (Exception $e) {
        sendResponse(['error' => 'Database Error'], 500);
    }

    $method = $_SERVER['REQUEST_METHOD'];

    switch ($method) {
        case 'GET':
            try {
                // Fetch all users EXCLUDING the main admin owner, including is_online and Daily Revenue
                $stmt = $pdo->prepare("
                    SELECT 
                        u.user_id, u.full_name, u.email, u.role, u.last_login, u.last_logout, u.created_at, u.permissions, u.is_online,
                        IFNULL((
                            SELECT SUM(grand_total) 
                            FROM orders 
                            WHERE user_id = u.user_id 
                            AND DATE(created_at) = CURDATE()
                        ), 0) as daily_revenue
                    FROM users u 
                    WHERE u.company_id = ? AND u.email != ? 
                    ORDER BY u.role ASC, u.created_at DESC
                ");
                $stmt->execute([$companyId, $mainAdminEmail]);
                $users = $stmt->fetchAll();
                sendResponse($users);
            } catch (Exception $e) {
                sendResponse(['error' => $e->getMessage()], 500);
            }
            break;

        case 'POST':
            // Add new billing user
            $data = json_decode(file_get_contents('php://input'), true);
            if (!$data) sendResponse(['error' => 'Invalid input'], 400);

            try {
                // Check if email already exists
                $stmt = $pdo->prepare("SELECT id FROM users WHERE email = ?");
                $stmt->execute([$data['email']]);
                if ($stmt->fetch()) {
                    sendResponse(['error' => 'Email already registered'], 400);
                }

                $userId = generateId('user');
                $hashedPassword = password_hash($data['password'], PASSWORD_DEFAULT);
                $permissions = isset($data['permissions']) ? json_encode($data['permissions']) : null;

                $stmt = $pdo->prepare("INSERT INTO users (user_id, company_id, full_name, email, password, role, permissions) VALUES (?, ?, ?, ?, ?, ?, ?)");
                $stmt->execute([
                    $userId,
                    $companyId,
                    $data['full_name'] ?? '',
                    $data['email'],
                    $hashedPassword,
                    $data['role'] ?? 'user',
                    $permissions
                ]);

                // Log activity
                Logger::log($pdo, $companyId, $adminId, 'Add User', "User {$data['email']} added");

                sendResponse(['success' => true, 'userId' => $userId]);
            } catch (Exception $e) {
                sendResponse(['error' => $e->getMessage()], 500);
            }
            break;

        case 'PUT':
            // Update user
            $data = json_decode(file_get_contents('php://input'), true);
            if (!$data || !isset($data['user_id'])) sendResponse(['error' => 'Invalid input or Missing User ID'], 400);

            try {
                if (isset($data['action']) && $data['action'] === 'reset_status') {
                    $stmtReset = $pdo->prepare("UPDATE users SET is_online = 0, last_logout = CURRENT_TIMESTAMP WHERE user_id = ? AND company_id = ?");
                    $stmtReset->execute([$data['user_id'], $companyId]);

                    // Log activity
                    Logger::log($pdo, $companyId, $adminId, 'Force Logout', "User {$data['user_id']} status reset by Admin");

                    sendResponse(['success' => true]);
                }

                // Prevent updating the main admin
                // Check if the user being updated is the main admin
                $stmtCheck = $pdo->prepare("SELECT email FROM users WHERE user_id = ?");
                $stmtCheck->execute([$data['user_id']]);
                $targetUser = $stmtCheck->fetch();

                if ($targetUser && $targetUser['email'] === $mainAdminEmail) {
                    sendResponse(['error' => 'Cannot modify Main Admin account'], 403);
                }

                $sql = "UPDATE users SET full_name = ?, role = ?, permissions = ?";
                $params = [$data['full_name'] ?? '', $data['role'] ?? 'user', json_encode($data['permissions'] ?? [])];

                if (!empty($data['password'])) {
                    $sql .= ", password = ?";
                    $params[] = password_hash($data['password'], PASSWORD_DEFAULT);
                }

                // Changed condition: Allow updating admins, just ensure it belongs to company
                $sql .= " WHERE user_id = ? AND company_id = ?";
                $params[] = $data['user_id'];
                $params[] = $companyId;

                $stmt = $pdo->prepare($sql);
                $stmt->execute($params);

                // Log activity
                Logger::log($pdo, $companyId, $adminId, 'Update User', "User {$data['user_id']} updated");

                sendResponse(['success' => true]);
            } catch (Exception $e) {
                sendResponse(['error' => $e->getMessage()], 500);
            }
            break;

        case 'DELETE':
            // Delete user
            $targetUserId = $_GET['user_id'] ?? null;
            if (!$targetUserId) sendResponse(['error' => 'Missing User ID'], 400);

            try {
                // Check identification to prevent deleting main admin
                $stmtCheck = $pdo->prepare("SELECT email FROM users WHERE user_id = ?");
                $stmtCheck->execute([$targetUserId]);
                $targetUser = $stmtCheck->fetch();

                if ($targetUser && $targetUser['email'] === $mainAdminEmail) {
                    sendResponse(['error' => 'Cannot delete Main Admin account'], 403);
                }

                $stmt = $pdo->prepare("DELETE FROM users WHERE user_id = ? AND company_id = ?");
                $stmt->execute([$targetUserId, $companyId]);
                sendResponse(['success' => true]);
            } catch (Exception $e) {
                sendResponse(['error' => $e->getMessage()], 500);
            }
            break;

        default:
            sendResponse(['error' => 'Method not allowed'], 405);
    }
