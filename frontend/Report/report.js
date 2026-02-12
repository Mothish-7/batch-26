document.addEventListener('DOMContentLoaded', function () {
    // Initialize Report Page
    initReportPage();

    // Setup button event listeners
    setupEventListeners();

    // Highlight active sidebar menu
    highlightActiveMenu();
});

/**
 * Initialize Report Page
 */
async function initReportPage() {
    console.log('Weekly Sales Report initializing...');
    showLoading(true);

    try {
        const response = await fetch('../../backend/report_data.php');
        if (!response.ok) throw new Error('Failed to fetch report data');

        const data = await response.json();
        updateUI(data);
    } catch (error) {
        console.error('Error:', error);
        showErrorState();
    } finally {
        showLoading(false);
    }
}

/**
 * Update UI with real data
 */
function updateUI(data) {
    if (!data) return;

    // 1. Update Week Range
    const rangeElem = document.getElementById('currentWeekRange');
    if (rangeElem && data.weekRange) {
        rangeElem.textContent = `${data.weekRange.start} - ${data.weekRange.end}`;
    }

    // 2. Update Summary Cards
    const summary = data.summary;
    updateCardValue('.total-sales', summary.totalSales);
    updateCardValue('.total-revenue', window.formatCurrency(summary.totalRevenue), true);
    updateCardValue('.total-orders', summary.totalOrders);
    updateCardValue('.avg-order', window.formatCurrency(summary.avgOrderValue), true);

    // 3. Remove Empty States
    if (summary.totalSales > 0 || (data.topItems && data.topItems.length > 0)) {
        document.querySelectorAll('.empty-state').forEach(el => el.style.display = 'none');
        document.querySelectorAll('.card-status').forEach(el => el.textContent = 'Active');
    }

    // 4. Update Top Selling Items
    const topProductsSection = document.querySelector('.top-products');
    if (data.topItems && data.topItems.length > 0) {
        // Check if table already exists
        let table = topProductsSection.querySelector('.report-table');
        if (!table) {
            table = document.createElement('table');
            table.className = 'report-table';
            table.innerHTML = `
                <thead>
                    <tr>
                        <th>Product Name</th>
                        <th>Qty Sold</th>
                        <th>Revenue</th>
                    </tr>
                </thead>
                <tbody></tbody>
            `;
            topProductsSection.appendChild(table);
        }

        const tbody = table.querySelector('tbody');
        tbody.innerHTML = data.topItems.map(item => `
            <tr>
                <td>${item.product_name}</td>
                <td>${item.total_qty}</td>
                <td>${window.formatCurrency(item.total_revenue)}</td>
            </tr>
        `).join('');
    }

    // 5. Update Payment Methods
    if (data.payments && data.payments.length > 0) {
        const paymentSection = document.querySelector('.payment-methods');
        const listContainer = document.createElement('div');
        listContainer.className = 'payment-list';

        data.payments.forEach(p => {
            const item = document.createElement('div');
            item.className = 'payment-item-row';
            item.innerHTML = `
                <div class="payment-info">
                    <span class="payment-label">${p.payment_method}</span>
                    <span class="payment-count">${p.count} orders</span>
                </div>
                <div class="payment-bar-container">
                    <div class="payment-bar" style="width: ${p.percentage}%"></div>
                    <span class="payment-percent">${Math.round(p.percentage)}%</span>
                </div>
            `;
            listContainer.appendChild(item);
        });

        const emptyState = paymentSection.querySelector('.empty-state');
        if (emptyState) {
            emptyState.style.display = 'none';
        }

        // Remove existing list if any
        const existingList = paymentSection.querySelector('.payment-list');
        if (existingList) existingList.remove();

        paymentSection.appendChild(listContainer);
    }
}

function updateCardValue(parentSelector, value, isCurrency = false) {
    const card = document.querySelector(parentSelector);
    if (!card) return;

    const valueElem = card.closest('.summary-card').querySelector('.card-value');
    if (valueElem) {
        valueElem.textContent = value;
    }

    const hintElem = card.closest('.summary-card').querySelector('.card-hint');
    if (hintElem && value !== 0 && value !== '0') {
        hintElem.innerHTML = `<i class="fas fa-check-circle"></i> Updated just now`;
        hintElem.style.color = '#48bb78';
    }
}

/**
 * Setup all event listeners
 */
function setupEventListeners() {
    // Back to Dashboard button
    const backButton = document.getElementById('backToDashboardBtn');
    if (backButton) {
        backButton.addEventListener('click', function () {
            window.location.href = '../Dashboard/dashboard.html';
        });
    }

    // Download Report button
    const downloadButton = document.getElementById('downloadReportBtn');
    if (downloadButton) {
        downloadButton.addEventListener('click', handleDownloadReport);
    }
}

/**
 * Handle Download Report button click
 */
async function handleDownloadReport(event) {
    event.preventDefault();

    try {
        const response = await fetch('../../backend/report_data.php');
        const data = await response.json();

        if (!data.topItems || data.topItems.length === 0) {
            alert('No data available to download');
            return;
        }

        // Generate CSV
        let csvContent = "data:text/csv;charset=utf-8,";
        csvContent += "Weekly Inventory & Sales Report\n";
        csvContent += `Period: ${data.weekRange.start} - ${data.weekRange.end}\n\n`;
        csvContent += "TOP SELLING PRODUCTS\n";
        csvContent += "Product Name,Quantity Sold,Revenue\n";

        data.topItems.forEach(item => {
            csvContent += `"${item.product_name}",${item.total_qty},${item.total_revenue}\n`;
        });

        csvContent += "\nSUMMARY\n";
        csvContent += `Total Sales,${data.summary.totalSales}\n`;
        csvContent += `Total Revenue,${data.summary.totalRevenue}\n`;
        csvContent += `Total Orders,${data.summary.totalOrders}\n`;

        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `Weekly_Report_${data.weekRange.start.replace(' ', '_')}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

    } catch (error) {
        console.error('Download failed:', error);
        alert('Failed to generate report');
    }
}

function showLoading(show) {
    const loader = document.getElementById('pageLoader');
    if (loader) {
        if (show) {
            loader.style.display = 'flex';
            loader.classList.remove('fade-out');
        } else {
            loader.classList.add('fade-out');
            setTimeout(() => loader.style.display = 'none', 600);
        }
    }
}

function showErrorState() {
    const container = document.querySelector('.content-grid');
    if (container) {
        container.innerHTML = `
            <div class="error-state" style="grid-column: 1/-1; text-align: center; padding: 50px; background: white; border-radius: 12px; box-shadow: 0 4px 6px rgba(0,0,0,0.05);">
                <i class="fas fa-exclamation-triangle" style="font-size: 48px; color: #f56565; margin-bottom: 20px;"></i>
                <h3>Unable to load report data</h3>
                <p>Please check your connection and try again.</p>
                <button class="btn btn-primary" onclick="location.reload()" style="margin-top: 20px;">Retry</button>
            </div>
        `;
    }
}

/**
 * Highlight active menu in sidebar
 */
function highlightActiveMenu() {
    const navLinks = document.querySelectorAll('.nav-link');
    navLinks.forEach(link => {
        if (link.href.includes('report.html')) {
            link.classList.add('active');
        }
    });
}