<?php
// sms/config/db.php
$host = 'localhost';
$user = 'root';
$pass = '';
$db   = 'ims_system_db';

$conn = new mysqli($host, $user, $pass, $db);

if ($conn->connect_error) {
    die(json_encode(['error' => 'Connection failed: ' . $conn->connect_error]));
}

// Set charset
$conn->set_charset("utf8mb4");
?>
