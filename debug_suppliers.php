<?php
session_start();
require_once 'backend/db_connect.php';

echo "<h1>Suppliers Debug</h1>";
echo "<pre>Session: " . print_r($_SESSION, true) . "</pre>";

if (isset($_SESSION['company_id'])) {
    $cid = $_SESSION['company_id'];
    $stmt = $pdo->prepare("SELECT * FROM suppliers WHERE company_id = ?");
    $stmt->execute([$cid]);
    $suppliers = $stmt->fetchAll();
    
    echo "<h2>Suppliers list:</h2>";
    echo "<table border='1'><tr><th>ID</th><th>Name</th></tr>";
    foreach ($suppliers as $s) {
        echo "<tr><td>{$s['id']}</td><td>{$s['company_name']}</td></tr>";
    }
    echo "</table>";
} else {
    echo "No company_id in session.";
}
?>
