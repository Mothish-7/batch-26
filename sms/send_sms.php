<?php
/**
 * Twilio SMS Gateway (Standalone)
 * Location: sms/send_sms.php
 */

$sid    = "AC8f5146309702df4b43219942eb7b6dc3";   // Account SID
$token  = "4492220cc91b12f1707edd13413c899b";   // Auth Token
$from   = "+12253511056";                       // Your Twilio number

// Handle POST data
$to   = $_POST['phone'] ?? '+918148518834';      // Use POST or default verified number
$msg  = $_POST['message'] ?? "Hello Sai 👋 SMS sent successfully from IMS Admin Dashboard";

$url = "https://api.twilio.com/2010-04-01/Accounts/$sid/Messages.json";

$data = http_build_query([
    'From' => $from,
    'To'   => $to,
    'Body' => $msg
]);

$ch = curl_init($url);
curl_setopt($ch, CURLOPT_POST, true);
curl_setopt($ch, CURLOPT_POSTFIELDS, $data);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_USERPWD, "$sid:$token");

$response = curl_exec($ch);
curl_close($ch);

header('Content-Type: application/json');
echo $response;
?>
