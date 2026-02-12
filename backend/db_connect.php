<?php
// Emergency Debugging - Log all errors to a file we can read
error_reporting(E_ALL);
ini_set('display_errors', 0); // DO NOT show to browser (breaks JSON)
ini_set('log_errors', 1);
ini_set('error_log', __DIR__ . '/php_debug.log');
ob_start();
// Load environment configuration
require_once __DIR__ . '/config.php';

// Session Security Settings
if (session_status() === PHP_SESSION_NONE) {
    // Basic session setup for localhost compatibility
    ini_set('session.cookie_httponly', 1);
    ini_set('session.use_only_cookies', 1);
    ini_set('session.cookie_samesite', 'Lax');
    
    // Auto-detect secure connection
    $isSecure = (isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on') || Config::get('SESSION_SECURE', 'false') === 'true';
    ini_set('session.cookie_secure', $isSecure ? 1 : 0);
    
    session_start();
}

// Database connection configuration from environment
$host = Config::get('DB_HOST', 'localhost');
$db   = Config::get('DB_NAME', 'ims_system_db');
$user = Config::get('DB_USER', 'root');
$pass = Config::get('DB_PASS', '');
$charset = 'utf8mb4';

$dsn = "mysql:host=$host;dbname=$db;charset=$charset";
$options = [
    PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES   => false,
];

try {
    $pdo = new PDO($dsn, $user, $pass, $options);
} catch (\PDOException $e) {
    // In production, don't show the error details
    $errorMsg = Config::isProduction() 
        ? 'Database connection failed' 
        : 'Database connection failed: ' . $e->getMessage();
    
    header('Content-Type: application/json', true, 500);
    echo json_encode(['error' => $errorMsg]);
    
    // Log error if in production
    if (Config::isProduction()) {
        error_log('DB Connection Error: ' . $e->getMessage());
    }
    exit;
}

// Function to generate a unique ID
function generateId($prefix) {
    return $prefix . '_' . bin2hex(random_bytes(8));
}

// Helper to return JSON response
function sendResponse($data, $status = 200) {
    // Clear ALL buffers to remove any accidental whitespace/warnings
    while (ob_get_level() > 0) {
        ob_end_clean();
    }
    
    header('Content-Type: application/json', true, $status);
    echo json_encode($data);
    exit;
}
