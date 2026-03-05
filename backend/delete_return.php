<?php
require_once 'db_connect.php';

header('Content-Type: application/json');

// Check authentication
if (!isset($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(['success' => false, 'error' => 'Unauthorized']);
    exit;
}

$companyId = $_SESSION['company_id'];

$data = json_decode(file_get_contents('php://input'), true);
$return_id = $data['return_id'] ?? null;

if (!$return_id) {
    echo json_encode(['success' => false, 'error' => 'Missing return ID']);
    exit;
}

try {
    $pdo->beginTransaction();

    // 1. Fetch the return record so we know product_id and quantity to reverse
    $stmtFetch = $pdo->prepare(
        "SELECT product_id, quantity FROM returns WHERE return_id = ? AND company_id = ?"
    );
    $stmtFetch->execute([$return_id, $companyId]);
    $returnRecord = $stmtFetch->fetch();

    if (!$returnRecord) {
        $pdo->rollBack();
        echo json_encode(['success' => false, 'error' => 'Return record not found']);
        exit;
    }

    $productId = $returnRecord['product_id'];
    $qty       = (int)$returnRecord['quantity'];

    // 2. Delete the return record
    $stmtDelete = $pdo->prepare("DELETE FROM returns WHERE return_id = ? AND company_id = ?");
    $stmtDelete->execute([$return_id, $companyId]);

    // 3. Reverse the inventory: reduce stock by the returned quantity
    $stmtStock = $pdo->prepare(
        "UPDATE products SET quantity = quantity - ? WHERE id = ? AND company_id = ?"
    );
    $stmtStock->execute([$qty, $productId, $companyId]);

    $pdo->commit();

    echo json_encode(['success' => true]);

} catch (Exception $e) {
    $pdo->rollBack();
    echo json_encode(['success' => false, 'error' => $e->getMessage()]);
}
?>
