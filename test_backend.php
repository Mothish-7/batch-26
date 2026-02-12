<?php
// Mock Session
session_start();
$_SESSION['company_id'] = 'company_402062f28f730728';
$_SESSION['user_id'] = 'admin_46a31aacaba9aa9a';

// Capture output
ob_start();
require 'backend/dashboard_stats.php';
$output = ob_get_clean();

echo "Stats Output:\n" . $output . "\n";

// Test Products
ob_start();
$_SERVER['REQUEST_METHOD'] = 'GET';
require 'backend/products.php';
$prodOutput = ob_get_clean();

echo "Products Output:\n" . $prodOutput . "\n";
?>
