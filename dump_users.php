<?php
session_start();
require_once 'backend/db_connect.php';

echo "<h1>Users Dump</h1>";
echo "Session Data: <pre>" . print_r($_SESSION, true) . "</pre>";

$stmt = $pdo->query("SELECT * FROM users");
$users = $stmt->fetchAll();

echo "<table border='1'><tr>";
if (count($users) > 0) {
    foreach (array_keys($users[0]) as $col) echo "<th>$col</th>";
    echo "</tr>";
    foreach ($users as $u) {
        echo "tr>";
        foreach ($u as $v) echo "<td>" . (is_null($v) ? 'NULL' : htmlspecialchars($v)) . "</td>";
        echo "</tr>";
    }
} else {
    echo "<tr><td>No users found</td></tr>";
}
echo "</table>";
?>
