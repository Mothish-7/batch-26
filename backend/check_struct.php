<?php
require_once 'c:/xampp/htdocs/batch 26/backend/db_connect.php';
$stmt = $pdo->query("DESCRIBE products");
$cols = $stmt->fetchAll(PDO::FETCH_ASSOC);
file_put_contents('c:/xampp/htdocs/batch 26/backend/struct_output.json', json_encode($cols, JSON_PRETTY_PRINT));
echo "SUCCESS";
