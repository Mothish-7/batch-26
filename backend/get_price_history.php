<?php
/**
 * GET_PRICE_HISTORY.PHP - Fetch price audit log
 */
require_once 'db_connect.php';

header('Content-Type: application/json');

// Ensure user is logged in
if (!isset($_SESSION['company_id'])) {
    sendResponse(['error' => 'Unauthorized'], 401);
}

$companyId = $_SESSION['company_id'];

try {
    // We fetch history for all products belonging to this company
    // Joining with products to filter by company_id
    // Joining with users to get the name of the person who made the change
    $stmt = $pdo->prepare("
        SELECT 
            ph.id,
            ph.product_id,
            ph.field_changed,
            ph.old_value,
            ph.new_value,
            ph.created_at as changed_at,
            p.name as product_name,
            p.sku,
            u.full_name as changed_by_name
        FROM price_history ph
        JOIN products p ON ph.product_id = p.id
        LEFT JOIN users u ON ph.changed_by = u.user_id
        WHERE p.company_id = ?
        ORDER BY ph.created_at DESC
        LIMIT 100
    ");
    
    $stmt->execute([$companyId]);
    $history = $stmt->fetchAll();
    
    sendResponse($history);

} catch (Exception $e) {
    error_log("Error in get_price_history: " . $e->getMessage());
    sendResponse(['error' => 'Failed to fetch history'], 500);
}
