<?php
// backend/get_customers.php
header('Content-Type: application/json');

require_once 'db_connect.php';

// Ensure user is logged in
if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(['error' => 'Unauthorized access']);
    exit;
}

$companyId = $_SESSION['company_id'];

try {
    // Fetch unique customers from the orders table for this company
    // Using DISTINCT to avoid duplicates
    $stmt = $pdo->prepare("
        SELECT DISTINCT customer_name as name, customer_phone as phone 
        FROM orders 
        WHERE company_id = ? AND customer_phone IS NOT NULL AND customer_phone != ''
        ORDER BY customer_name ASC
    ");
    $stmt->execute([$companyId]);
    $customers = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    // Return empty array if no customers found
    echo json_encode($customers ?: []);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Database error: ' . $e->getMessage()]);
}
?>
