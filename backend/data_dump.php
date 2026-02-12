<?php
require_once 'db_connect.php';

header('Content-Type: application/json');

try {
    $data = [];
    
    // Check products
    $stmt = $pdo->query("SELECT * FROM products");
    $data['products'] = $stmt->fetchAll();
    
    // Check users
    $stmt = $pdo->query("SELECT user_id, company_id, email, full_name FROM users");
    $data['users'] = $stmt->fetchAll();
    
    // Check companies
    $stmt = $pdo->query("SELECT * FROM companies");
    $data['companies'] = $stmt->fetchAll();
    
    // Current session
    $data['session'] = $_SESSION;
    
    echo json_encode($data, JSON_PRETTY_PRINT);
} catch (Exception $e) {
    echo json_encode(['error' => $e->getMessage()]);
}
