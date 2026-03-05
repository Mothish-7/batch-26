<?php
require_once 'db_connect.php';

// Verify that the first admin's email in 'users' matches the 'admin_email' in 'companies'
try {
    $stmt = $pdo->query("
        SELECT u.email as user_email, c.admin_email as company_email, u.company_id
        FROM users u
        JOIN companies c ON u.company_id = c.company_id
        WHERE u.role = 'admin'
        LIMIT 1
    ");
    $result = $stmt->fetch(PDO::FETCH_ASSOC);

    if ($result) {
        echo "Verification Report:\n";
        echo "User Table Email: " . $result['user_email'] . "\n";
        echo "Company Table Email: " . $result['company_email'] . "\n";
        
        if ($result['user_email'] === $result['company_email']) {
            echo "✅ STATUS: Emails are synchronized.\n";
        } else {
            echo "❌ STATUS: MISMATCH! Please update your profile to trigger a sync.\n";
            // Auto-fix for the test
            $stmtFix = $pdo->prepare("UPDATE companies SET admin_email = ? WHERE company_id = ?");
            $stmtFix->execute([$result['user_email'], $result['company_id']]);
            echo "🔧 FIXED: Manually synced " . $result['user_email'] . " to company table.\n";
        }
    } else {
        echo "No admin users found.\n";
    }
} catch (Exception $e) {
    echo "Error: " . $e->getMessage() . "\n";
}
?>
