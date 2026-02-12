<?php
require_once 'db_connect.php';
require_once 'mail_helper.php';

header('Content-Type: application/json');

// Check authentication
if (!isset($_SESSION['company_id'])) {
    http_response_code(401);
    echo json_encode(['error' => 'Unauthorized']);
    exit();
}

$companyId = $_SESSION['company_id'];
$userId = $_SESSION['user_id'];

try {
    // 0. Fetch Company Settings and Admin Email
    $stmtS = $pdo->prepare("SELECT u.email, c.id FROM users u JOIN companies c ON u.company_id = c.company_id WHERE u.user_id = ?");
    $stmtS->execute([$userId]);
    $userData = $stmtS->fetch();
    $adminEmail = $userData['email'];
    
    // Try to get settings if column exists
    $settings = [];
    try {
        $stmtCheck = $pdo->prepare("SELECT settings FROM companies WHERE company_id = ?");
        $stmtCheck->execute([$companyId]);
        $compData = $stmtCheck->fetch();
        $settings = json_decode($compData['settings'] ?? '{}', true);
    } catch (Exception $e) {
        // Fallback to empty settings
        $settings = [];
    }

    // Get start and end of current week (Sunday to Saturday)
    $today = new DateTime();
    $dayOfWeek = $today->format('w'); // 0 (Sunday) to 6 (Saturday)
    
    $startOfWeek = clone $today;
    $startOfWeek->modify("- $dayOfWeek days")->setTime(0, 0, 0);
    
    $endOfWeek = clone $startOfWeek;
    $endOfWeek->modify("+ 6 days")->setTime(23, 59, 59);

    $startDate = $startOfWeek->format('Y-m-d H:i:s');
    $endDate = $endOfWeek->format('Y-m-d H:i:s');

    // 1. Weekly Summary Stats
    $stmt = $pdo->prepare("
        SELECT 
            COUNT(*) as total_orders,
            IFNULL(SUM(grand_total), 0) as total_revenue,
            IFNULL(AVG(grand_total), 0) as avg_order_value
        FROM orders 
        WHERE LOWER(company_id) = LOWER(?) AND created_at BETWEEN ? AND ?
    ");
    $stmt->execute([$companyId, $startDate, $endDate]);
    $summary = $stmt->fetch();

    // 2. Total Purchase Orders
    $totalPO = 0;
    try {
        $stmtPO = $pdo->prepare("
            SELECT COUNT(*) as total_po
            FROM purchase_orders
            WHERE LOWER(company_id) = LOWER(?) AND created_at BETWEEN ? AND ?
        ");
        $stmtPO->execute([$companyId, $startDate, $endDate]);
        $totalPO = $stmtPO->fetch()['total_po'] ?? 0;
    } catch (Exception $e) {
        $totalPO = 0;
    }

    // 3. Weekly Sales Breakdown
    $stmtBreakdown = $pdo->prepare("
        SELECT DATE(created_at) as sale_date, COUNT(*) as order_count, SUM(grand_total) as daily_revenue
        FROM orders
        WHERE LOWER(company_id) = LOWER(?) AND created_at BETWEEN ? AND ?
        GROUP BY DATE(created_at)
        ORDER BY sale_date ASC
    ");
    $stmtBreakdown->execute([$companyId, $startDate, $endDate]);
    $breakdown = $stmtBreakdown->fetchAll();

    // 4. Payment Method Summary
    $stmtPayment = $pdo->prepare("
        SELECT payment_method, COUNT(*) as count, (COUNT(*) * 100.0 / (SELECT COUNT(*) FROM orders WHERE LOWER(company_id) = LOWER(?) AND created_at BETWEEN ? AND ?)) as percentage
        FROM orders
        WHERE LOWER(company_id) = LOWER(?) AND created_at BETWEEN ? AND ?
        GROUP BY payment_method
    ");
    $stmtPayment->execute([$companyId, $startDate, $endDate, $companyId, $startDate, $endDate]);
    $payments = $stmtPayment->fetchAll();

    // 5. Top Selling Items
    $stmtTopItems = $pdo->prepare("
        SELECT p.name as product_name, SUM(oi.quantity) as total_qty, SUM(oi.total) as total_revenue
        FROM order_items oi
        JOIN orders o ON oi.order_id = o.order_id
        JOIN products p ON oi.product_id = p.id
        WHERE LOWER(o.company_id) = LOWER(?) AND o.created_at BETWEEN ? AND ?
        GROUP BY p.id
        ORDER BY total_qty DESC
        LIMIT 5
    ");
    $stmtTopItems->execute([$companyId, $startDate, $endDate]);
    $topItems = $stmtTopItems->fetchAll();

    // 6. Inventory Status
    $stmtInv = $pdo->prepare("
        SELECT COUNT(*) as total_products, SUM(CASE WHEN quantity <= min_stock THEN 1 ELSE 0 END) as low_stock_count
        FROM products
        WHERE LOWER(company_id) = LOWER(?)
    ");
    $stmtInv->execute([$companyId]);
    $inventory = $stmtInv->fetch();

    // 7. Weekly Email Trigger Logic
    $emailSent = false;
    $notifiedThisWeek = isset($_SESSION['last_weekly_report']) && $_SESSION['last_weekly_report'] === $startOfWeek->format('Y-W');
    
    if (!empty($settings['notifications']['weeklyreports']) && !$notifiedThisWeek) {
        $reportData = [
            'totalRevenue' => (float)$summary['total_revenue'],
            'totalOrders' => (int)$summary['total_orders'] + (int)$totalPO,
            'topItem' => $topItems[0]['product_name'] ?? 'None'
        ];
        sendWeeklyReportEmail($adminEmail, $reportData);
        $_SESSION['last_weekly_report'] = $startOfWeek->format('Y-W');
        $emailSent = true;
    }

    sendResponse([
        'weekRange' => [
            'start' => $startOfWeek->format('M d'),
            'end' => $endOfWeek->format('M d')
        ],
        'summary' => [
            'totalSales' => (int)$summary['total_orders'],
            'totalRevenue' => (float)$summary['total_revenue'],
            'totalOrders' => (int)$summary['total_orders'] + (int)$totalPO,
            'avgOrderValue' => (float)$summary['avg_order_value']
        ],
        'breakdown' => $breakdown,
        'payments' => $payments,
        'topItems' => $topItems,
        'inventory' => [
            'totalProducts' => (int)$inventory['total_products'],
            'lowStockCount' => (int)$inventory['low_stock_count']
        ],
        'email_sent' => $emailSent
    ]);

} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}
