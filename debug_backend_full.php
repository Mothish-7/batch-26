<?php
session_start();
require_once 'backend/db_connect.php';

function testEndpoint($url) {
    echo "<h3>Testing: $url</h3>";
    try {
        // We simulate a local request if possible, or just include it
        // Since we are already in the same environment, let's just use the logic
        // But better to see what the actual file DOES.
        
        // Let's use file_get_contents with a cookie to preserve session
        $opts = [
            'http' => [
                'header' => "Cookie: " . session_name() . "=" . session_id() . "\r\n"
            ]
        ];
        $context = stream_context_create($opts);
        $protocol = isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on' ? "https" : "http";
        $fullUrl = $protocol . "://" . $_SERVER['HTTP_HOST'] . dirname($_SERVER['REQUEST_URI']) . "/" . $url;
        
        echo "URL: $fullUrl<br>";
        $response = file_get_contents($fullUrl, false, $context);
        
        if ($response === false) {
            echo "<span style='color:red;'>Failed to fetch response.</span><br>";
        } else {
            echo "Raw Response: <pre>" . htmlspecialchars($response) . "</pre>";
            $json = json_decode($response);
            if (json_last_error() === JSON_ERROR_NONE) {
                echo "<span style='color:green;'>SUCCESS: Valid JSON received.</span>";
            } else {
                echo "<span style='color:red;'>ERROR: Invalid JSON. Error: " . json_last_error_msg() . "</span>";
            }
        }
    } catch (Exception $e) {
        echo "Error: " . $e->getMessage();
    }
    echo "<hr>";
}

echo "<h1>Full Backend Debug</h1>";
echo "Session ID: " . session_id() . "<br>";
echo "Company ID: " . ($_SESSION['company_id'] ?? 'NONE') . "<br>";

testEndpoint('backend/purchase_orders.php');
testEndpoint('backend/products.php');
testEndpoint('backend/suppliers.php');
testEndpoint('backend/dashboard_stats.php');
?>
