<?php
/**
 * forgot_password.php - Handle password reset requests
 */

require_once 'db_connect.php';
require_once 'mail_helper.php';
require_once 'utils/csrf.php';

header('Content-Type: application/json');

// CSRF Protection
CSRF::requireToken();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    sendResponse(['error' => 'Method not allowed'], 405);
}

$data = json_decode(file_get_contents('php://input'), true);
$email = $data['email'] ?? '';

if (!$email) {
    sendResponse(['error' => 'Email address is required'], 400);
}

try {
    // 1. Check if user exists
    $stmt = $pdo->prepare("SELECT user_id, full_name FROM users WHERE email = ?");
    $stmt->execute([$email]);
    $user = $stmt->fetch();

    if (!$user) {
        // For security, don't reveal if user exists or not
        // But in this context (internal tool), we can be more helpful
        sendResponse(['error' => 'No account found with this email address'], 404);
    }

    // 2. Generate new random password
    $characters = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ!@#$%';
    $newPassword = substr(str_shuffle($characters), 0, 10);
    $hashedPassword = password_hash($newPassword, PASSWORD_DEFAULT);

    // 3. Update database
    $stmtUpdate = $pdo->prepare("UPDATE users SET password = ? WHERE user_id = ?");
    $stmtUpdate->execute([$hashedPassword, $user['user_id']]);

    // 4. Send email
    $subject = "Your New IMS Password";
    $body = "<h2>Password Reset Successful</h2>";
    $body .= "<p>Hello <b>{$user['full_name']}</b>,</p>";
    $body .= "<p>Your password for the Inventory Management System has been reset as requested.</p>";
    $body .= "<div style='background: #f4f4f4; padding: 15px; border-radius: 5px; font-size: 1.2rem; text-align: center; border: 1px dashed #ccc;'>";
    $body .= "New Password: <code style='color: #4361ee; font-weight: bold;'>$newPassword</code>";
    $body .= "</div>";
    $body .= "<p>Please login and change your password immediately from the profile settings.</p>";
    $body .= "<p><a href='#'>Login Now</a></p>";

    $sent = sendIMSEmail($email, $subject, $body);

    if ($sent) {
        sendResponse(['success' => true, 'message' => 'A new password has been sent to your email address.']);
    } else {
        throw new Exception("Could not send email. Please contact administrator.");
    }

} catch (Exception $e) {
    sendResponse(['error' => $e->getMessage()], 500);
}
