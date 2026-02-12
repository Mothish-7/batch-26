<?php
/**
 * cron_weekly_report.php - Standalone script to send weekly summary reports
 */

require_once __DIR__ . '/../db_connect.php';
require_once __DIR__ . '/../mail_helper.php';

try {
    // Get start and end of previous week
    $today = new DateTime();
    $endOfWeek = clone $today;
    $startOfWeek = clone $today;
    $startOfWeek->modify("-7 days");

    $startDate = $startOfWeek->format('Y-m-d H:i:s');
    $endDate = $endOfWeek->format('Y-m-d H:i:s');

    // Fetch all companies
    $stmtC = $pdo->query("SELECT DISTINCT company_id FROM companies");
    $companies = $stmtC->fetchAll(PDO::FETCH_COLUMN);

    foreach ($companies as $companyId) {
        // Fetch admins who want weekly reports
        $stmtA = $pdo->prepare("
            SELECT u.email, n.weekly_reports 
            FROM users u
            JOIN notification_settings n ON u.user_id = n.user_id
            WHERE u.company_id = ? AND u.role = 'admin' AND n.weekly_reports = 1
        ");
        $stmtA->execute([$companyId]);
        $admins = $stmtA->fetchAll();

        if (empty($admins)) continue;

        // Generate report data for this company
        // 1. Weekly Summary Stats
        $stmt = $pdo->prepare("
            SELECT 
                COUNT(*) as total_orders,
                IFNULL(SUM(grand_total), 0) as total_revenue
            FROM orders 
            WHERE LOWER(company_id) = LOWER(?) AND created_at BETWEEN ? AND ?
        ");
        $stmt->execute([$companyId, $startDate, $endDate]);
        $summary = $stmt->fetch();

        // 2. Top Selling Item
        $stmtTop = $pdo->prepare("
            SELECT p.name
            FROM order_items oi
            JOIN orders o ON oi.order_id = o.order_id
            JOIN products p ON oi.product_id = p.id
            WHERE LOWER(o.company_id) = LOWER(?) AND o.created_at BETWEEN ? AND ?
            GROUP BY p.id
            ORDER BY SUM(oi.quantity) DESC
            LIMIT 1
        ");
        $stmtTop->execute([$companyId, $startDate, $endDate]);
        $topItem = $stmtTop->fetchColumn();

        $reportData = [
            'totalRevenue' => (float)$summary['total_revenue'],
            'totalOrders' => (int)$summary['total_orders'],
            'topItem' => $topItem ?: 'None'
        ];

        foreach ($admins as $admin) {
            error_log("[CRON_WEEKLY] Sending report to {$admin['email']} for Company {$companyId}");
            sendWeeklyReportEmail($admin['email'], $reportData);
        }
    }

    echo "Weekly reports processed.\n";

} catch (Exception $e) {
    error_log("[CRON_WEEKLY] FATAL ERROR: " . $e->getMessage());
    echo "Error occurred: " . $e->getMessage() . "\n";
}
