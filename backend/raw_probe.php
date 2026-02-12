<?php
require_once 'db_connect.php';
$stmt = $pdo->prepare("SELECT user_id, company_id FROM users WHERE email='syed1@gmail.com'");
$stmt->execute();
$u = $stmt->fetch();
echo "USER_DATA: " . $u['user_id'] . " | " . $u['company_id'] . "\n";

$stmt = $pdo->query("SELECT DISTINCT company_id FROM products");
while($row = $stmt->fetch()) {
    echo "PROD_COMPANY_ID: " . $row['company_id'] . "\n";
}
