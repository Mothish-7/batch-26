<?php
require 'backend/db_connect.php';

$users = $pdo->query('SELECT * FROM users')->fetchAll(PDO::FETCH_ASSOC);
echo "All Users:\n";
print_r($users);
?>
