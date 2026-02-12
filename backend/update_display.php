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
    $theme = $data['theme'] ?? 'dark';
    $currency = $data['currency'] ?? 'USD';
    $itemsPerPage = $data['itemsPerPage'] ?? 25;
    $language = $data['language'] ?? 'en';
    $dateFormat = $data['dateFormat'] ?? 'MM/DD/YYYY';
    $autoBackup = isset($data['autoBackup']) ? (int)$data['autoBackup'] : 1;
    $backupFrequency = $data['backupFrequency'] ?? 'daily';

    $sql = "INSERT INTO display_settings (user_id, theme, currency, items_per_page, language, date_format, auto_backup, backup_frequency)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
            theme = VALUES(theme),
            currency = VALUES(currency),
            items_per_page = VALUES(items_per_page),
            language = VALUES(language),
            date_format = VALUES(date_format),
            auto_backup = VALUES(auto_backup),
            backup_frequency = VALUES(backup_frequency)";

    $stmt = $pdo->prepare($sql);
    $stmt->execute([$userId, $theme, $currency, $itemsPerPage, $language, $dateFormat, $autoBackup, $backupFrequency]);

    sendResponse(['success' => true, 'message' => 'Settings saved successfully']);

} catch (Exception $e) {
    sendResponse(['error' => $e->getMessage()], 500);
}
?>
