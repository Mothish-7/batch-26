/**
 * DASHBOARD.JS - Admin Dashboard Controller
 */

// ==================== INITIALIZATION ====================

document.addEventListener('DOMContentLoaded', function () {
    console.log('📊 Dashboard initializing...');
    initializeDashboard();
});

// Global state for settings
let dashboardSettings = {
    display: {
        currency: 'USD',
        theme: 'dark'
    }
};

/**
 * Main dashboard initialization
 */
async function initializeDashboard() {
    try {
        // 1. Validate admin session
        const session = validateAdminSession();
        if (!session) return;

        // 2. Load Settings First
        await loadSettingsAndSyncProfile();

        // 3. Update UI Info
        updateAdminInfo(session);

        // 4. Load dashboard data
        const dataOwner = session.dataOwner || session.companyId;
        loadDashboardData(dataOwner);

        // 5. Setup event listeners
        setupDashboardEventListeners(dataOwner);

        console.log('✅ Dashboard initialized successfully');

    } catch (error) {
        console.error('❌ Dashboard initialization error:', error);
    }
}

/**
 * Load settings and sync profile info from backend
 */
async function loadSettingsAndSyncProfile() {
    try {
        const response = await fetch('../../backend/profile.php');
        const data = await response.json();

        if (data.error) throw new Error(data.error);

        // Update Session with latest from DB
        const session = JSON.parse(sessionStorage.getItem('ims_session') || '{}');
        session.fullName = data.full_name;
        session.email = data.email;
        session.companyName = data.company_name;
        session.phoneNumber = data.phone;
        if (data.settings) session.settings = data.settings;

        sessionStorage.setItem('ims_session', JSON.stringify(session));
        // Also save to localStorage for persistence across sessions
        localStorage.setItem('ims_session_backup', JSON.stringify(session));
        dashboardSettings = data.settings || dashboardSettings;

        // Apply Global UI Updates (uses the global function from global-settings.js)
        if (typeof window.applyGlobalSettings === 'function') {
            window.applyGlobalSettings(false);
        }

        // Refresh sidebar if loaded
        if (window.adminSidebar && window.adminSidebar.refreshUI) {
            window.adminSidebar.refreshUI();
        }

        console.log('⚙️ Profile and Settings synced from DB');
    } catch (error) {
        console.error('Error syncing profile:', error);
    }
}

// ==================== SESSION MANAGEMENT ====================

function validateAdminSession() {
    try {
        const sessionData = sessionStorage.getItem("ims_session");
        if (!sessionData) {
            redirectToLogin();
            return null;
        }
        const session = JSON.parse(sessionData);
        if (!session || session.role !== "admin") {
            redirectToLogin();
            return null;
        }
        return session;
    } catch (error) {
        redirectToLogin();
        return null;
    }
}

function redirectToLogin() {
    sessionStorage.removeItem("ims_session");
    window.location.href = "../Login/login.html";
}

// ==================== DASHBOARD DATA LOADING ====================

function loadDashboardData(companyId) {
    fetch('../../backend/dashboard_stats.php')
        .then(response => response.json())
        .then(data => {
            if (data.error) throw new Error(data.error);

            updateElementIfExists('totalProducts', data.totalProducts);
            updateElementIfExists('inventoryValue', formatCurrency(data.inventoryValue));
            updateElementIfExists('lowStockItems', data.lowStockCount);
            updateElementIfExists('totalOrders', data.totalOrders);
            updateElementIfExists('totalRevenue', formatCurrency(data.totalRevenue));

            const badge = document.getElementById('currencyBadge');
            if (badge) {
                const currency = dashboardSettings.display.currency || window.currencyCode || 'USD';
                const symbol = window.currencySymbol || '$';
                badge.textContent = `${currency} ${symbol}`;
            }

            updateRecentActivities(data.recentActivity || []);

            // New Charts
            renderSalesTrendChart(data.salesTrend || []);
            renderInventoryStatusChart(data.inventoryStatus || {});
            renderCategoryChart(data.categoryDistribution || []);
            updateTopProducts(data.topProducts || []);

            // Restore Low Stock Alerts
            updateLowStockAlerts(data.lowStockProducts || []);

        })
        .catch(error => console.error('Error loading stats:', error));
}

// ==================== UI UPDATES ====================

function updateAdminInfo(session) {
    // These IDs must match dashboard.html
    const companyNameEl = document.getElementById('companyName');
    if (companyNameEl) {
        companyNameEl.textContent = session.companyName || 'IMS GLOBAL';
    }

    const adminEmailEl = document.getElementById('adminEmail');
    if (adminEmailEl) {
        adminEmailEl.textContent = session.email || 'Admin';
    }

    // Sidebar Name (using unified fullName)
    const adminNameElements = document.querySelectorAll('.admin-name, #adminName');
    adminNameElements.forEach(el => {
        if (el) {
            const name = session.fullName || session.email.split('@')[0];
            el.textContent = name.charAt(0).toUpperCase() + name.slice(1);
        }
    });
}

function updateElementIfExists(id, value) {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
}

function updateRecentActivities(activities) {
    const activityList = document.getElementById('activityList');
    if (!activityList) return;
    activityList.innerHTML = '';
    if (!activities || activities.length === 0) {
        activityList.innerHTML = '<div class="empty-activity"><p>No recent activity</p></div>';
        return;
    }
    activities.forEach(activity => {
        const item = document.createElement('div');
        item.className = 'dashboard-activity-item';
        // Basic styling for activity item
        item.style.padding = '10px 0';
        item.style.borderBottom = '1px solid #edf2f7';

        const timeAgo = getTimeAgo(activity.created_at);
        item.innerHTML = `
            <div class="activity-content">
                <div class="activity-title" style="font-weight: 500; font-size: 14px;">${escapeHtml(activity.action)}</div>
                <div class="activity-description" style="color: #718096; font-size: 12px;">${escapeHtml(activity.details || '')}</div>
                <div class="activity-meta" style="font-size: 11px; color: #a0aec0; margin-top: 4px;">${timeAgo}</div>
            </div>
        `;
        activityList.appendChild(item);
    });
}

// ==================== CHART RENDERING ====================

function renderSalesTrendChart(data) {
    const ctx = document.getElementById('salesTrendChart').getContext('2d');

    // Process Data (Standardize to 12 months)
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const salesData = new Array(12).fill(0);
    const revenueData = new Array(12).fill(0);

    data.forEach(item => {
        const idx = parseInt(item.month) - 1;
        if (idx >= 0 && idx < 12) {
            salesData[idx] = item.sales_count;
            revenueData[idx] = parseFloat(item.revenue);
        }
    });

    if (window.salesChartInstance) window.salesChartInstance.destroy();

    window.salesChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: months,
            datasets: [
                {
                    label: 'Revenue ($)',
                    data: revenueData,
                    backgroundColor: '#4299e1',
                    borderRadius: 4,
                    order: 2
                },
                {
                    label: 'Sales Count',
                    data: salesData,
                    type: 'line',
                    borderColor: '#48bb78',
                    backgroundColor: '#48bb78',
                    borderWidth: 2,
                    pointRadius: 4,
                    pointHoverRadius: 6,
                    yAxisID: 'y1',
                    order: 1
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false,
            },
            plugins: {
                tooltip: {
                    backgroundColor: 'rgba(255, 255, 255, 0.9)',
                    titleColor: '#2d3748',
                    bodyColor: '#4a5568',
                    borderColor: '#e2e8f0',
                    borderWidth: 1,
                    padding: 10,
                    boxPadding: 4,
                    usePointStyle: true,
                    callbacks: {
                        label: function (context) {
                            let label = context.dataset.label || '';
                            if (label) {
                                label += ': ';
                            }
                            if (context.parsed.y !== null) {
                                if (context.datasetIndex === 0) {
                                    label += new Intl.NumberFormat('en-US', { style: 'currency', currency: window.currencyCode || 'USD' }).format(context.parsed.y);
                                } else {
                                    label += context.parsed.y;
                                }
                            }
                            return label;
                        }
                    }
                },
                legend: {
                    position: 'bottom'
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    grid: { borderDash: [2, 4], color: '#edf2f7' }
                },
                y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    grid: { drawOnChartArea: false },
                    beginAtZero: true
                },
                x: {
                    grid: { display: false }
                }
            }
        }
    });
}

function renderInventoryStatusChart(status) {
    const ctx = document.getElementById('inventoryStatusChart').getContext('2d');

    // Calculate Percentages for "cool tip" usage if needed, but Chart.js handles values well
    const dataValues = [
        parseInt(status.in_stock || 0),
        parseInt(status.low_stock || 0),
        parseInt(status.out_of_stock || 0)
    ];

    if (window.inventoryChartInstance) window.inventoryChartInstance.destroy();

    window.inventoryChartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['In Stock', 'Low Stock', 'Out of Stock'],
            datasets: [{
                data: dataValues,
                backgroundColor: ['#48bb78', '#ed8936', '#f56565'],
                borderWidth: 0,
                hoverOffset: 10
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '70%',
            plugins: {
                legend: {
                    display: false // Using custom legend HTML if needed, or stick to simple
                },
                tooltip: {
                    backgroundColor: 'rgba(255, 255, 255, 0.9)',
                    bodyColor: '#2d3748',
                    borderColor: '#e2e8f0',
                    borderWidth: 1,
                    callbacks: {
                        label: function (context) {
                            const label = context.label || '';
                            const value = context.parsed || 0;
                            const total = context.chart._metasets[context.datasetIndex].total;
                            const percentage = total > 0 ? Math.round((value / total) * 100) : 0;
                            return `${label}: ${value} (${percentage}%)`;
                        }
                    }
                }
            }
        }
    });

    // Custom Legend Population
    const legendContainer = document.getElementById('inventoryLegend');
    if (legendContainer) {
        legendContainer.innerHTML = `
            <div style="display:flex; align-items:center; gap:5px;"><span style="width:10px; height:10px; background:#48bb78; border-radius:50%;"></span> In Stock (${dataValues[0]})</div>
            <div style="display:flex; align-items:center; gap:5px;"><span style="width:10px; height:10px; background:#ed8936; border-radius:50%;"></span> Low Stock (${dataValues[1]})</div>
            <div style="display:flex; align-items:center; gap:5px;"><span style="width:10px; height:10px; background:#f56565; border-radius:50%;"></span> Out (${dataValues[2]})</div>
        `;
    }
}

function renderCategoryChart(data) {
    const ctx = document.getElementById('categoryChart').getContext('2d');

    const labels = data.map(d => d.category || 'Uncategorized');
    const values = data.map(d => d.count);
    // Generate random colors or use a palette
    const colors = ['#4299e1', '#ed64a6', '#48bb78', '#ecc94b', '#9f7aea', '#38b2ac'];

    if (window.categoryChartInstance) window.categoryChartInstance.destroy();

    window.categoryChartInstance = new Chart(ctx, {
        type: 'bar', // or 'polarArea' for variety
        data: {
            labels: labels,
            datasets: [{
                label: 'Products',
                data: values,
                backgroundColor: colors.slice(0, labels.length),
                borderRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            indexAxis: 'y', // Horizontal bar for better category name readability
            plugins: {
                legend: { display: false }
            },
            scales: {
                x: { beginAtZero: true, grid: { borderDash: [2, 2] } },
                y: { grid: { display: false } }
            }
        }
    });
}

function updateTopProducts(products) {
    const list = document.getElementById('topProductsList');
    if (!list) return;
    list.innerHTML = '';

    if (!products || products.length === 0) {
        list.innerHTML = '<li style="text-align:center; padding:20px; color:#a0aec0;">No sales data yet</li>';
        return;
    }

    products.forEach((p, index) => {
        const li = document.createElement('li');
        li.style.display = 'flex';
        li.style.justifyContent = 'space-between';
        li.style.padding = '10px 0';
        li.style.borderBottom = '1px solid #f7fafc';

        li.innerHTML = `
            <div style="display:flex; align-items:center; gap:10px;">
                <span style="background:#edf2f7; color:#4a5568; width:24px; height:24px; display:flex; align-items:center; justify-content:center; border-radius:50%; font-size:12px; font-weight:bold;">${index + 1}</span>
                <span style="font-weight:500; font-size:14px; color:#2d3748;">${escapeHtml(p.name)}</span>
            </div>
            <span style="font-weight:600; color:#4299e1; font-size:14px;">${p.total_sold} sold</span>
        `;
        list.appendChild(li);
    });
}

// Low Stock Alerts (Preserved from original)
function updateLowStockAlerts(products) {
    const tableBody = document.getElementById('lowStockTableBody');
    if (!tableBody) return;
    tableBody.innerHTML = '';
    const lowStock = products.filter(p => Number(p.quantity) <= Number(p.min_stock));
    if (lowStock.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="7">No low stock items</td></tr>';
        return;
    }
    lowStock.forEach(p => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${escapeHtml(p.name)}</td>
            <td><code>${escapeHtml(p.sku)}</code></td>
            <td>${escapeHtml(p.category)}</td>
            <td>${p.quantity}</td>
            <td>${p.min_stock}</td>
            <td><span class="status-badge status-warning">Low Stock</span></td>
            <td><button class="btn btn-small" onclick="window.location.href='../Inventory/inventory.html'">Restock</button></td>
        `;
        tableBody.appendChild(row);
    });
}

function setupDashboardEventListeners(dataOwner) {
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) logoutBtn.addEventListener('click', handleLogout);

    window.addEventListener('storage', (e) => {
        if (e.key === 'ims_settings_updated') {
            loadSettingsAndSyncProfile().then(() => {
                const session = JSON.parse(sessionStorage.getItem('ims_session'));
                updateAdminInfo(session);
                loadDashboardData(dataOwner);
            });
        }
    });

    // View All Activity Button
    const viewAllBtn = document.getElementById('viewAllActivityBtn');
    if (viewAllBtn) {
        viewAllBtn.addEventListener('click', () => {
            window.location.href = '../Activity/activity.html';
        });
    }
}

// Utils
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function getTimeAgo(timestamp) {
    // Basic implementation since moment.js might not be available
    const date = new Date(timestamp);
    const now = new Date();
    const seconds = Math.floor((now - date) / 1000);

    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
}

function handleLogout() {
    sessionStorage.removeItem("ims_session");
    window.location.href = "../Login/login.html";
}