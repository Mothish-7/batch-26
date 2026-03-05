<?php
require_once 'db_connect.php';
require_once 'utils/csrf.php';

header('Content-Type: application/json');

// CSRF Protection
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    CSRF::requireToken();
}

if (!isset($_SESSION['user_id'])) {
    sendResponse(['error' => 'Unauthorized'], 401);
}

$userId = $_SESSION['user_id'];
$companyId = $_SESSION['company_id'];

$method = $_SERVER['REQUEST_METHOD'];

switch ($method) {
    case 'GET':
        try {
            $stmt = $pdo->prepare("SELECT u.user_id, u.full_name, u.email, u.phone, u.role, c.company_name 
                                 FROM users u 
                                 JOIN companies c ON u.company_id = c.company_id 
                                 WHERE u.user_id = ?");
            $stmt->execute([$userId]);
            $user = $stmt->fetch();
            
            // 2. Fetch Display Settings from display_settings table
            $stmtDisp = $pdo->prepare("SELECT theme, currency, items_per_page, language, date_format FROM display_settings WHERE user_id = ?");
            $stmtDisp->execute([$userId]);
            $display = $stmtDisp->fetch(PDO::FETCH_ASSOC);

            if ($display) {
                $user['settings'] = [
                    'display' => [
                        'currency' => $display['currency'],
                        'theme' => $display['theme'],
                        'items_per_page' => $display['items_per_page'],
                        'language' => $display['language'],
                        'date_format' => $display['date_format']
                    ]
                ];
            } else {
                // Default settings if none found in display_settings
                $user['settings'] = [
                    'display' => [
                        'currency' => 'USD',
                        'theme' => 'light',
                        'items_per_page' => '25',
                        'language' => 'en',
                        'date_format' => 'MM/DD/YYYY'
                    ]
                ];
            }
            
            // 3. Fetch Notifications (Optional for profile sync but good for completeness)
            $stmtNotif = $pdo->prepare("SELECT email_notifications, low_stock_alerts, order_updates, weekly_reports FROM notification_settings WHERE user_id = ?");
            $stmtNotif->execute([$userId]);
            $notif = $stmtNotif->fetch(PDO::FETCH_ASSOC);
            if ($notif) {
                $user['settings']['notifications'] = $notif;
            }

            sendResponse($user);
        } catch (Exception $e) {
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

    case 'POST':
        // Update profile
        $data = json_decode(file_get_contents('php://input'), true);
        if (!$data) sendResponse(['error' => 'Invalid input'], 400);

        try {
            $pdo->beginTransaction();

            // 1. Update User basic info (Name, Email, Phone)
            $updateUser = [];
            $paramsU = [];
            
            if (isset($data['full_name'])) {
                $updateUser[] = "full_name = ?";
                $paramsU[] = $data['full_name'];
            }
            if (isset($data['email'])) {
                // Check if email already exists for others
                $stmtCheck = $pdo->prepare("SELECT id FROM users WHERE email = ? AND user_id != ?");
                $stmtCheck->execute([$data['email'], $userId]);
                if ($stmtCheck->fetch()) {
                    throw new Exception("Email address is already in use by another user");
                }

                // If admin, also update the companies table admin_email for alerts sync
                if ($_SESSION['role'] === 'admin') {
                    $stmtInfo = $pdo->prepare("UPDATE companies SET admin_email = ? WHERE company_id = ?");
                    $stmtInfo->execute([$data['email'], $companyId]);
                }

                $updateUser[] = "email = ?";
                $paramsU[] = $data['email'];
                // Update session email
                $_SESSION['adminEmail'] = $data['email'];
            }
            if (isset($data['phone'])) {
                $updateUser[] = "phone = ?";
                $paramsU[] = $data['phone'];
            }

            if (!empty($updateUser)) {
                $sqlU = "UPDATE users SET " . implode(", ", $updateUser) . " WHERE user_id = ?";
                $paramsU[] = $userId;
                $stmtU = $pdo->prepare($sqlU);
                $stmtU->execute($paramsU);
            }

            // 2. If admin, update company details
            if ($_SESSION['role'] === 'admin') {
                if (isset($data['company_name'])) {
                    $stmtC = $pdo->prepare("UPDATE companies SET company_name = ? WHERE company_id = ?");
                    $stmtC->execute([$data['company_name'], $companyId]);
                }
                
                if (isset($data['settings'])) {
                    $settingsJson = json_encode($data['settings']);
                    $stmtS = $pdo->prepare("UPDATE companies SET settings = ? WHERE company_id = ?");
                    $stmtS->execute([$settingsJson, $companyId]);
                }
            }

            $pdo->commit();
            sendResponse(['success' => true]);
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            sendResponse(['error' => $e->getMessage()], 500);
        }
        break;

    default:
        sendResponse(['error' => 'Method not allowed'], 405);
}
?>
