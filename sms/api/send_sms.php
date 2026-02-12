<?php
// sms/api/send_sms.php
header('Content-Type: application/json');

// Path adjusted for integration inside d:\xampp\htdocs\batch 26\sms\api\
require_once '../../backend/db_connect.php';
require_once '../../backend/utils/csrf.php';

// Ensure user is logged in as admin or sub_admin
if (!isset($_SESSION['role']) || !in_array($_SESSION['role'], ['admin', 'sub_admin'])) {
    http_response_code(403);
    echo json_encode(['success' => false, 'message' => 'Unauthorized access']);
    exit;
}

// CSRF Protection
try {
    CSRF::requireToken();
} catch (Exception $e) {
    http_response_code(403);
    echo json_encode(['success' => false, 'message' => 'CSRF validation failed']);
    exit;
}

// Get JSON input
$data = json_decode(file_get_contents('php://input'), true);

if (!isset($data['phone']) || !isset($data['message'])) {
    echo json_encode(['success' => false, 'message' => 'Phone and Message are required']);
    exit;
}

// Use PDO and basic filtering instead of mysqli escape
$phone = trim($data['phone']);
$message = $data['message'];

// ==========================================
// TWILIO CONFIGURATION FROM ENVIRONMENT
// ==========================================
$sid    = Config::get('TWILIO_SID');
$token  = Config::get('TWILIO_TOKEN');
$from   = Config::get('TWILIO_FROM');

if (!$sid || !$token || !$from) {
    echo json_encode(['success' => false, 'message' => 'SMS Gateway configuration missing']);
    exit;
}

$url = "https://api.twilio.com/2010-04-01/Accounts/$sid/Messages.json";

$post_data = http_build_query([
    'From' => $from,
    'To'   => $phone,
    'Body' => $message
]);

$ch = curl_init($url);
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_POSTFIELDS, $post_data);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_USERPWD, "$sid:$token");

$response = curl_exec($ch);
$http_code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

$resp_data = json_decode($response, true);

if ($http_code >= 200 && $http_code < 300) {
    echo json_encode([
        'success' => true, 
        'message' => "SMS successfully sent to $phone",
        'sid' => $resp_data['sid'] ?? ''
    ]);
} else {
    echo json_encode([
        'success' => false, 
        'message' => "Gateway Error: " . ($resp_data['message'] ?? 'Unknown error'),
        'code' => $resp_data['code'] ?? $http_code
    ]);
}
?>
