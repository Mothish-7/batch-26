<?php
    require_once 'db_connect.php';
    require_once 'mail_helper.php';

    header('Content-Type: application/json');

    // Logging for debugging
    function debugLog($msg) {
        error_log("[DASHBOARD_DEBUG] " . $msg);
    }

    if (!isset($_SESSION['company_id'])) {
        debugLog("Unauthorized access attempt - no company_id in session");
        sendResponse(['error' => 'Unauthorized'], 401);
    }

    $companyId = $_SESSION['company_id'];
    $userId = $_SESSION['user_id'];
    debugLog("Loading dashboard data for Company ID: $companyId, User ID: $userId");

    try {
        // 0. Fetch Company Email and Settings
        $adminEmail = '';
        $settings = [];
        try {
            $stmtS = $pdo->prepare("SELECT email FROM users WHERE user_id = ?");
            $stmtS->execute([$userId]);
            $userData = $stmtS->fetch();
            $adminEmail = $userData['email'] ?? '';

            $stmtC = $pdo->prepare("SELECT settings FROM companies WHERE company_id = ?");
            $stmtC->execute([$companyId]);
            $compData = $stmtC->fetch();
            $settings = json_decode($compData['settings'] ?? '{}', true);
            debugLog("Successfully fetched settings for company");
        } catch (Exception $e) {
            debugLog("Error fetching settings (non-critical): " . $e->getMessage());
        }

        // 1. Total Products
        $stmt = $pdo->prepare("SELECT COUNT(*) as total FROM products WHERE LOWER(company_id) = LOWER(?)");
        $stmt->execute([$companyId]);
        $totalProducts = (int)($stmt->fetch()['total'] ?? 0);
        debugLog("Total Products calculated: $totalProducts");

        // 2. Low Stock Count
        $stmt = $pdo->prepare("SELECT * FROM products WHERE LOWER(company_id) = LOWER(?) AND quantity <= min_stock");
        $stmt->execute([$companyId]);
        $lowStockProducts = $stmt->fetchAll();
        $lowStockCount = count($lowStockProducts);

        // 3. Inventory Value
        $stmt = $pdo->prepare("SELECT SUM(quantity * price) as value FROM products WHERE LOWER(company_id) = LOWER(?)");
        $stmt->execute([$companyId]);
        $inventoryValue = (float)($stmt->fetch()['value'] ?? 0);

        // 4. Total Orders
        $stmt = $pdo->prepare("SELECT COUNT(*) as total FROM orders WHERE LOWER(company_id) = LOWER(?)");
        $stmt->execute([$companyId]);
        $salesOrders = (int)($stmt->fetch()['total'] ?? 0);

        $stmt = $pdo->prepare("SELECT COUNT(*) as total FROM purchase_orders WHERE LOWER(company_id) = LOWER(?)");
        $stmt->execute([$companyId]);
        $purchaseOrders = (int)($stmt->fetch()['total'] ?? 0);
        $totalOrders = $salesOrders + $purchaseOrders;

        // 5. Total Revenue
        $stmt = $pdo->prepare("SELECT SUM(grand_total) as total FROM orders WHERE LOWER(company_id) = LOWER(?)");
        $stmt->execute([$companyId]);
        $totalRevenue = (float)($stmt->fetch()['total'] ?? 0);

        // 6. Recent Activity
        $stmt = $pdo->prepare("SELECT * FROM activity_log WHERE LOWER(company_id) = LOWER(?) AND action NOT LIKE '[SECURITY]%' ORDER BY created_at DESC LIMIT 5");
        $stmt->execute([$companyId]);
        $recentActivity = $stmt->fetchAll();

        // 7. Sales & Revenue Trend (Monthly for current year)
        $currentYear = date('Y');
        $stmt = $pdo->prepare("
            SELECT 
                MONTH(created_at) as month, 
                COUNT(*) as sales_count, 
                SUM(grand_total) as revenue 
            FROM orders 
            WHERE LOWER(company_id) = LOWER(?) AND YEAR(created_at) = ?
            GROUP BY MONTH(created_at)
            ORDER BY MONTH(created_at)
        ");
        $stmt->execute([$companyId, $currentYear]);
        $salesTrend = $stmt->fetchAll(PDO::FETCH_ASSOC);

        // 8. Inventory Status (In Stock, Low Stock, Out of Stock)
        $stmt = $pdo->prepare("
            SELECT 
                SUM(CASE WHEN quantity = 0 THEN 1 ELSE 0 END) as out_of_stock,
                SUM(CASE WHEN quantity > 0 AND quantity <= min_stock THEN 1 ELSE 0 END) as low_stock,
                SUM(CASE WHEN quantity > min_stock THEN 1 ELSE 0 END) as in_stock
            FROM products 
            WHERE LOWER(company_id) = LOWER(?)
        ");
        $stmt->execute([$companyId]);
        $inventoryStatus = $stmt->fetch(PDO::FETCH_ASSOC);

        // 9. Category Distribution
        $stmt = $pdo->prepare("
            SELECT category, COUNT(*) as count 
            FROM products 
            WHERE LOWER(company_id) = LOWER(?) 
            GROUP BY category
        ");
        $stmt->execute([$companyId]);
        $categoryDistribution = $stmt->fetchAll(PDO::FETCH_ASSOC);

        // 10. Top Selling Products
        $stmt = $pdo->prepare("
            SELECT p.name, SUM(oi.quantity) as total_sold
            FROM order_items oi
            JOIN products p ON oi.product_id = p.id
            JOIN orders o ON oi.order_id = o.order_id
            WHERE LOWER(o.company_id) = LOWER(?)
            GROUP BY p.id
            ORDER BY total_sold DESC
            LIMIT 5
        ");
        $stmt->execute([$companyId]);
        $topProducts = $stmt->fetchAll(PDO::FETCH_ASSOC);

        sendResponse([
            'totalProducts' => $totalProducts,
            'lowStockCount' => $lowStockCount,
            'lowStockProducts' => $lowStockProducts, 
            'inventoryValue' => $inventoryValue,
            'totalOrders' => $totalOrders,
            'totalRevenue' => $totalRevenue,
            'recentActivity' => $recentActivity,
            'salesTrend' => $salesTrend,
            'inventoryStatus' => $inventoryStatus,
            'categoryDistribution' => $categoryDistribution,
            'topProducts' => $topProducts
        ]);

    } catch (Exception $e) {
        debugLog("FATAL ERROR in dashboard_stats.php: " . $e->getMessage());
        sendResponse(['error' => 'Database error: ' . $e->getMessage()], 500);
    }
