/**
 * USERDASHBOARD.JS - Billing & Cashier Controller
 */

// ==================== STATE ====================
let products = [];
let bills = [];
let allReturns = []; // Global state for returns
let currentAdmin = null;
let currentUser = null;
let billTotals = { subtotal: 0, tax: 0, grandTotal: 0 };
let sessionSales = []; // To track sales in current session
let sessionStartTime = new Date();

// ==================== INITIALIZATION ====================
document.addEventListener('DOMContentLoaded', () => {
    const session = JSON.parse(sessionStorage.getItem('ims_session') || '{}');

    // Check for a valid session (either adminEmail or dataOwner for sub-users)
    const activeAdminEmail = session.adminEmail || session.dataOwner;

    if (!activeAdminEmail) {
        console.warn('No active session found, redirecting...');
        window.location.href = '../Login/login.html';
        return;
    }

    currentAdmin = activeAdminEmail;
    currentUser = session;

    // initSidebar(); // Removed sidebar for POS as per request

    // Load currency settings from backend BEFORE rendering any monetary values
    if (typeof window.preloadSettings === 'function') {
        window.preloadSettings().then(() => {
            loadDashboardData();
            updateUI();
        });
    } else {
        loadDashboardData();
        updateUI();
    }

    setupEventListeners();
});

async function initSidebar() {
    try {
        const response = await fetch('../Shared/sidebar.html');
        const sidebarHTML = await response.text();
        const sidebarPlaceholder = document.getElementById('sidebarPlaceholder');
        if (sidebarPlaceholder) {
            sidebarPlaceholder.innerHTML = sidebarHTML;

            // Load and initialize sidebar script
            const script = document.createElement('script');
            script.src = '../Shared/sidebar.js';
            script.onload = () => {
                if (window.adminSidebar) {
                    window.adminSidebar.setActivePage('user-dashboard.html');
                }
            };
            document.body.appendChild(script);
        }
    } catch (error) {
        console.error('Error loading sidebar:', error);
    }
}

async function loadDashboardData() {
    try {
        // Load products for billing dropdown
        const prodResponse = await fetch('../../backend/products.php');
        products = await prodResponse.json();
        if (products.error) {
            if (products.error === 'Unauthorized') {
                window.location.href = '../Login/login.html';
                return;
            }
            throw new Error(products.error);
        }

        // Load billing history
        const orderResponse = await fetch('../../backend/orders.php');
        bills = await orderResponse.json();
        if (bills.error) {
            if (bills.error === 'Unauthorized') {
                window.location.href = '../Login/login.html';
                return;
            }
            throw new Error(bills.error);
        }

        // Load refund history
        const returnResponse = await fetch('../../backend/get_returns.php');
        allReturns = await returnResponse.json();
        if (allReturns.error && allReturns.error !== 'No returns found') {
            console.warn('Refund history load warning:', allReturns.error);
            allReturns = [];
        }

        updateUI();
    } catch (error) {
        console.error('Error loading dashboard data:', error);
        showNotification('Failed to load data from server', 'error');
    }
}

function updateUI() {
    // Basic Info
    const email = currentUser.adminEmail || currentUser.userEmail || currentUser.email || 'User';
    const displayName = (currentUser.name || email).split('@')[0];
    const formattedName = displayName.charAt(0).toUpperCase() + displayName.slice(1);

    document.getElementById('userNameDisplay').textContent = formattedName;
    document.getElementById('userAvatar').textContent = formattedName.charAt(0);

    // Update Greeting
    const hour = new Date().getHours();
    let timeGreeting = "Good Morning";
    if (hour >= 12 && hour < 17) timeGreeting = "Good Afternoon";
    else if (hour >= 17) timeGreeting = "Good Evening";

    document.getElementById('greeting').textContent = `${timeGreeting}, ${formattedName}`;

    // Stats
    updateStats();

    // Tables
    // Instead of raw renderHistory, try to find an active filter and re-apply
    const activeFilterBtn = document.querySelector('.sales-filters .filter-btn.active');
    if (activeFilterBtn) {
        // Extract filter type from onclick attribute
        const onclickAttr = activeFilterBtn.getAttribute('onclick') || '';
        const match = onclickAttr.match(/'([^']+)'/);
        if (match) {
            applySalesFilter(match[1]);
        } else {
            renderHistory();
        }
    } else {
        renderHistory();
    }

    renderDashboardHistory();
    renderRefundHistory(); // Initial render
}

function renderDashboardHistory() {
    const tbody = document.getElementById('dashboardRecentTable');
    if (!tbody) return;

    tbody.innerHTML = '';

    // Show last 5 transactions (from all bills, most recent first)
    const displayBills = bills.slice(0, 5);

    if (displayBills.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding: 2.5rem; color: var(--text-muted); font-size: 0.875rem;">No recent transactions</td></tr>';
        return;
    }

    displayBills.forEach(b => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td><strong>${b.order_id}</strong></td>
            <td>${b.customer_name}</td>
            <td>${b.customer_phone || 'Walk-in'}</td>
            <td><strong>${formatCurrency(b.grand_total)}</strong></td>
            <td><span class="text-muted">${new Date(b.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></td>
            <td>
                <button class="btn-delete-sm" onclick="deleteOrder('${b.order_id}')" title="Delete Sale">
                    <i class="fas fa-trash-alt"></i>
                </button>
            </td>
        `;
        tbody.appendChild(row);
    });
}

function updateStats() {
    const today = new Date().toISOString().split('T')[0];
    const todayBills = bills.filter(b => b.created_at.startsWith(today));

    const totalSales = todayBills.reduce((sum, b) => sum + parseFloat(b.grand_total), 0);
    const billsCount = todayBills.length;

    // Calculate session subtotal
    const sessionTotal = sessionSales.reduce((sum, s) => sum + parseFloat(s.grand_total), 0);

    const todaySalesEl = document.getElementById('todaySalesAmount');
    if (todaySalesEl) todaySalesEl.textContent = formatCurrency(totalSales);

    const todayBillsEl = document.getElementById('todayBillsCount');
    if (todayBillsEl) todayBillsEl.textContent = billsCount;

    const sessionSubtotalEl = document.getElementById('sessionSubtotal');
    if (sessionSubtotalEl) sessionSubtotalEl.textContent = formatCurrency(sessionTotal);

    const pendingAmountEl = document.getElementById('pendingPaymentsAmount');
    if (pendingAmountEl) pendingAmountEl.textContent = formatCurrency(0);
}

// ==================== VIEW NAVIGATION ====================

window.switchView = function (viewName) {
    document.querySelectorAll('.view-section').forEach(v => v.classList.remove('active'));
    document.querySelectorAll('.pos-nav-item').forEach(i => i.classList.remove('active'));

    const section = document.getElementById(viewName.endsWith('View') ? viewName : viewName + 'View');
    if (section) section.classList.add('active');

    // Update Sidebar Active Class
    const navItems = document.querySelectorAll('.pos-nav-item');
    navItems.forEach(item => {
        if (item.getAttribute('onclick') && item.getAttribute('onclick').includes(viewName)) {
            item.classList.add('active');
        }
    });

    if (viewName === 'dashboard' || viewName === 'dashboardView') {
        loadDashboardData();
    } else if (viewName === 'createBill') {
        resetBillForm();
    } else if (viewName === 'history' || viewName === 'historyView') {
        applySalesFilter('today');
        applyRefundFilter('today');
    } else if (viewName === 'shiftSummaryView') {
        updateShiftSummary();
    }
}

// ==================== SALES HISTORY FILTER ====================
window.applySalesFilter = function (filterType) {
    const parent = document.querySelector('.sales-filters');
    parent.querySelectorAll('.filter-btn').forEach(btn => {
        btn.classList.remove('active');
        if (btn.getAttribute('onclick') && btn.getAttribute('onclick').includes(`'${filterType}'`)) {
            btn.classList.add('active');
        }
    });

    const now = new Date();
    const filteredBills = bills.filter(item => {
        if (!item.created_at) return false;

        // Robust date parsing (handles YYYY-MM-DD HH:MM:SS)
        const itemDate = new Date(item.created_at.replace(/-/g, '/'));
        const diffMs = now - itemDate;

        if (filterType === 'today') {
            return itemDate.getDate() === now.getDate() &&
                itemDate.getMonth() === now.getMonth() &&
                itemDate.getFullYear() === now.getFullYear();
        }
        if (filterType === '1h') return diffMs >= 0 && diffMs <= (60 * 60 * 1000);
        if (filterType === '24h') return diffMs >= 0 && diffMs <= (24 * 60 * 60 * 1000);
        if (filterType === '1w') return diffMs >= 0 && diffMs <= (7 * 24 * 60 * 60 * 1000);
        if (filterType === '1m') return diffMs >= 0 && diffMs <= (30 * 24 * 60 * 60 * 1000);

        if (filterType === 'custom') {
            const start = document.getElementById('historyDateStart').value; // YYYY-MM-DD
            const end = document.getElementById('historyDateEnd').value;
            if (!start || !end) return true;

            const itemDateStr = item.created_at.split(' ')[0];
            return itemDateStr >= start && itemDateStr <= end;
        }
        return true;
    });

    renderHistory(filteredBills);

    const total = filteredBills.reduce((sum, b) => sum + parseFloat(b.grand_total), 0);
    document.getElementById('historyTotalSales').textContent = formatCurrency(total);
    document.getElementById('historyTotalCount').textContent = filteredBills.length;
}

// ==================== REFUND HISTORY FILTER ====================
window.applyRefundFilter = function (filterType) {
    const parent = document.querySelector('.refund-filters');
    parent.querySelectorAll('.filter-btn').forEach(btn => {
        btn.classList.remove('active');
        if (btn.getAttribute('onclick') && btn.getAttribute('onclick').includes(`'${filterType}'`)) {
            btn.classList.add('active');
        }
    });

    const now = new Date();
    const todayStr = now.toLocaleDateString('en-CA');

    const filteredReturns = allReturns.filter(item => {
        if (!item.created_at) return false;

        // Robust Cross-browser Parsing
        const itemDate = new Date(item.created_at.replace(/-/g, '/'));
        const itemDateStr = item.created_at.split(' ')[0];
        const diffMs = now - itemDate;

        if (filterType === 'today') return itemDateStr === todayStr;
        if (filterType === '1h') return diffMs >= 0 && diffMs <= (60 * 60 * 1000);
        if (filterType === '24h') return diffMs >= 0 && diffMs <= (24 * 60 * 60 * 1000);
        if (filterType === '1w') return diffMs >= 0 && diffMs <= (7 * 24 * 60 * 60 * 1000);
        if (filterType === '1m') return diffMs >= 0 && diffMs <= (30 * 24 * 60 * 60 * 1000);
        if (filterType === 'custom') {
            const start = document.getElementById('refundDateStart').value;
            const end = document.getElementById('refundDateEnd').value;
            return start && end ? (itemDateStr >= start && itemDateStr <= end) : true;
        }
        return true;
    });

    renderRefundHistory(filteredReturns);

    const total = filteredReturns.reduce((sum, r) => sum + parseFloat(r.refund_amount), 0);
    document.getElementById('refundTotalAmount').textContent = formatCurrency(total);
    document.getElementById('refundTotalCount').textContent = filteredReturns.length;
}

function renderRefundHistory(displayReturns = null) {
    const tbody = document.getElementById('refundHistoryTableBody');
    if (!tbody) return;

    const returnsToRender = displayReturns || allReturns;

    tbody.innerHTML = returnsToRender.length ? '' : '<tr><td colspan="7" style="text-align:center; padding: 2rem; color: var(--text-muted);">No refunds found in this period</td></tr>';

    returnsToRender.forEach(r => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td><strong>${r.return_id}</strong></td>
            <td>${r.order_id}</td>
            <td>${new Date(r.created_at.replace(/-/g, '/')).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</td>
            <td>${r.product_name}</td>
            <td>${r.quantity}</td>
            <td><span class="refund-badge">${formatCurrency(r.refund_amount)}</span></td>
            <td>
                <button class="action-btn delete-btn" onclick="deleteReturn('${r.return_id}')" title="Delete Return & Revert Stock">
                    <i class="fas fa-trash"></i>
                </button>
            </td>
        `;
        tbody.appendChild(row);
    });
}

window.deleteReturn = async function (returnId) {
    if (!confirm('Are you sure you want to delete this return record? This will also DECREASE the product stock back by the returned quantity.')) return;

    try {
        const response = await fetch('../../backend/delete_return.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ return_id: returnId })
        });
        const result = await response.json();

        if (result.success) {
            showNotification('Return deleted and stock reverted.', 'success');
            loadDashboardData(); // Refresh all data including inventory & returns
        } else {
            showNotification(result.error || 'Failed to delete return', 'error');
        }
    } catch (e) {
        console.error("Delete return error:", e);
        showNotification('Server error during deletion', 'error');
    }
}

function updateShiftSummary() {
    document.getElementById('sessionStartTime').textContent = `Started: ${sessionStartTime.toLocaleTimeString()}`;

    const totalSales = sessionSales.reduce((sum, b) => sum + parseFloat(b.grand_total), 0);
    const count = sessionSales.length;

    const cash = sessionSales.filter(b => b.payment_method === 'Cash').reduce((sum, b) => sum + parseFloat(b.grand_total), 0);
    const upi = sessionSales.filter(b => b.payment_method === 'UPI').reduce((sum, b) => sum + parseFloat(b.grand_total), 0);
    const card = sessionSales.filter(b => b.payment_method === 'Card').reduce((sum, b) => sum + parseFloat(b.grand_total), 0);

    document.getElementById('shiftTotalSales').textContent = formatCurrency(totalSales);
    document.getElementById('shiftCount').textContent = count;
    document.getElementById('shiftCashTotal').textContent = formatCurrency(cash);
    document.getElementById('shiftUPITotal').textContent = formatCurrency(upi);
    document.getElementById('shiftCardTotal').textContent = formatCurrency(card);

    // Estimate profit (30% placeholder)
    document.getElementById('shiftNetProfit').textContent = formatCurrency(totalSales * 0.3);
}

window.handleLogout = function () {
    updateShiftSummary();
    const confirmLogout = confirm("Do you want to log out? \n\nCurrent Shift Total: " + formatCurrency(sessionSales.reduce((sum, b) => sum + parseFloat(b.grand_total), 0)));
    if (confirmLogout) {
        sessionStorage.removeItem('ims_session');
        window.location.href = '../Login/login.html';
    }
}

// ==================== BILLING LOGIC ====================

function resetBillForm() {
    const form = document.getElementById('billingForm');
    form.reset();
    document.getElementById('billItemsContainer').innerHTML = '';
    document.getElementById('invoiceNumber').textContent = '#INV-' + Math.floor(10000 + Math.random() * 90000);

    // Add first row
    addNewItemRow();
    updateBillCalculations();
}

function addNewItemRow() {
    const container = document.getElementById('billItemsContainer');
    const rowId = Date.now();
    const row = document.createElement('div');
    row.className = 'bill-item-row';
    row.id = `row-${rowId}`;

    row.innerHTML = `
        <div class="col-prod">
            <select class="item-select" onchange="handleProductSelect(${rowId})" required>
                <option value="">Select Product...</option>
                ${products.map(p => {
        const stock = parseInt(p.quantity) || 0;
        const disabled = stock <= 0 ? 'disabled' : '';
        const stockLabel = stock <= 0 ? ' (Out of Stock)' : '';
        return `<option value="${p.sku}" ${disabled}>${p.name}${stockLabel}</option>`;
    }).join('')}
            </select>
        </div>
        <div class="col-qty">
            <div class="qty-controls">
                <button type="button" class="qty-btn" onclick="changeQty(${rowId}, -1)"><i class="fas fa-minus"></i></button>
                <input type="number" class="item-qty" value="1" min="1" data-max-stock="0" oninput="clampRetailQty(this); updateBillCalculations()" required>
                <button type="button" class="qty-btn" onclick="changeQty(${rowId}, 1)"><i class="fas fa-plus"></i></button>
            </div>
        </div>
        <div class="col-stock">
            <span class="stock-status">--</span>
        </div>
        <div class="col-price">
            <input type="number" class="item-price" value="0" readonly tabindex="-1">
        </div>
        <div class="col-total">
            <span class="row-total">0.00</span>
            <span class="stock-warn" style="display:none;font-size:0.7rem;color:#ef4444;font-weight:600;">⚠ Insufficient Stock</span>
        </div>
        <div class="col-action">
            <button type="button" class="btn-remove" onclick="removeRow(${rowId})">
                <i class="fas fa-trash"></i>
            </button>
        </div>
    `;

    container.appendChild(row);

    // Auto focus on the new select
    const newSelect = row.querySelector('.item-select');
    setTimeout(() => newSelect.focus(), 50);

    // Enter key support for faster billing
    newSelect.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && newSelect.value) {
            addNewItemRow();
            e.preventDefault();
        }
    });

    return rowId;
}

// Clamp qty to available stock on direct keyboard input
window.clampRetailQty = function (input) {
    const max = parseInt(input.dataset.maxStock) || 0;
    if (max > 0 && parseInt(input.value) > max) {
        input.value = max;
        showNotification(`Only ${max} unit(s) available in stock`, 'error');
    }
    if (parseInt(input.value) < 1 || isNaN(parseInt(input.value))) input.value = 1;
};

window.changeQty = function (rowId, delta) {
    const row = document.getElementById(`row-${rowId}`);
    if (!row) return;
    const input = row.querySelector('.item-qty');
    // Read cap from data attribute (set during handleProductSelect)
    const maxStock = parseInt(input.dataset.maxStock) || 0;

    let newVal = (parseInt(input.value) || 0) + delta;
    if (newVal < 1) newVal = 1;
    if (maxStock > 0 && newVal > maxStock) {
        newVal = maxStock;
        showNotification(`Only ${maxStock} unit(s) available in stock`, 'error');
    }
    input.value = newVal;
    updateBillCalculations();
}

window.handleProductSelect = function (rowId) {
    const row = document.getElementById(`row-${rowId}`);
    const sku = row.querySelector('.item-select').value;
    const product = products.find(p => p.sku === sku);
    const stockEl = row.querySelector('.stock-status');
    const qtyInput = row.querySelector('.item-qty');

    if (product) {
        row.querySelector('.item-price').value = product.price || 0;

        const stock = parseInt(product.quantity) || 0;

        // Set max stock cap on the input so all paths can read it
        qtyInput.max = stock;
        qtyInput.dataset.maxStock = stock;

        // Reset qty to 1 (or 0 if OOS) on product change
        qtyInput.value = stock > 0 ? 1 : 0;

        if (stock === 0) {
            stockEl.textContent = 'Out of Stock';
            stockEl.className = 'stock-status out-stock';
        } else if (stock < 5) {
            stockEl.textContent = `Low Stock (${stock})`;
            stockEl.className = 'stock-status low-stock';
        } else {
            stockEl.textContent = `In Stock (${stock})`;
            stockEl.className = 'stock-status in-stock';
        }
    } else {
        stockEl.textContent = '--';
        stockEl.className = 'stock-status';
        qtyInput.dataset.maxStock = 0;
    }
    updateBillCalculations();
}

window.removeRow = function (rowId) {
    const row = document.getElementById(`row-${rowId}`);
    if (row) row.remove();
    updateBillCalculations();
}

const calculationCache = new Map();

async function updateBillCalculations() {
    let subtotal = 0;
    let totalTax = 0;
    let totalGrandProfit = 0; // Internal tracking if needed

    const rows = Array.from(document.querySelectorAll('.bill-item-row'));

    for (const row of rows) {
        const select = row.querySelector('.item-select');
        const sku = select.value;
        const product = products.find(p => p.sku === sku);
        if (!product) continue;

        const qtyInput = row.querySelector('.item-qty');
        const qty = parseInt(qtyInput.value) || 0;
        const priceInput = row.querySelector('.item-price');
        const totalEl = row.querySelector('.row-total');
        const maxStock = parseInt(qtyInput.dataset.maxStock) || 0;
        const warnEl = row.querySelector('.stock-warn');

        // Local stock check
        if (warnEl) warnEl.style.display = (maxStock > 0 && qty > maxStock) ? 'block' : 'none';

        // Fetch deterministic price & tax from Engine
        const cacheKey = `retail-${product.id}-${qty}`;
        let pricing;

        if (calculationCache.has(cacheKey)) {
            pricing = calculationCache.get(cacheKey);
        } else {
            try {
                // Retail POS passes customer_id=null (Walk-in)
                const res = await fetch(`../../backend/pricing_rules.php?action=calculate&product_id=${product.id}&quantity=${qty}`);
                pricing = await res.json();
                calculationCache.set(cacheKey, pricing);
            } catch (e) {
                console.error("Pricing error for Retail " + sku, e);
                continue;
            }
        }

        if (pricing && !pricing.error) {
            priceInput.value = pricing.unit_price.toFixed(2);
            const lineSubtotal = pricing.unit_price * qty;
            const lineTax = pricing.tax_amount * qty;
            const lineGrandTotal = pricing.total_price * qty;

            totalEl.textContent = formatCurrency(lineGrandTotal);
            subtotal += lineSubtotal;
            totalTax += lineTax;
        }
    }

    const discountPercent = parseFloat(document.getElementById('billDiscount').value) || 0;
    const discountAmount = subtotal * (discountPercent / 100);
    const taxableAmount = subtotal - discountAmount;

    // Final Grand Total
    const grandTotal = taxableAmount + totalTax;

    document.getElementById('billSubtotal').textContent = formatCurrency(subtotal);
    document.getElementById('billTax').textContent = formatCurrency(totalTax);
    document.getElementById('billGrandTotal').textContent = formatCurrency(grandTotal);

    billTotals = { subtotal, tax: totalTax, grandTotal };
}

// ==================== HISTORY RENDERING ====================

function renderHistory(displayBills = null) {
    const tbody = document.getElementById('historyTableBody');
    if (!tbody) return;

    tbody.innerHTML = '';

    const billsToRender = displayBills || bills;

    if (billsToRender.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;">No bills found</td></tr>';
        return;
    }

    billsToRender.forEach(b => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td><strong>${b.order_id}</strong></td>
            <td>${new Date(b.created_at).toLocaleString()}</td>
            <td>${b.customer_name}</td>
            <td>Order Items</td>
            <td><strong>${formatCurrency(b.grand_total)}</strong></td>
            <td>
                <div class="row-actions">
                    <button class="btn-print-sm" onclick="printExistingBill('${b.order_id}')" title="Print Invoice">
                        <i class="fas fa-print"></i>
                    </button>
                    <button class="btn-delete-sm" onclick="deleteOrder('${b.order_id}')" title="Delete Sale">
                        <i class="fas fa-trash-alt"></i>
                    </button>
                </div>
            </td>
        `;
        tbody.appendChild(row);
    });
}
function formatDate(dateStr) {
    return new Date(dateStr).toLocaleDateString('en-US', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
    });
}

// ==================== EVENT LISTENERS ====================

function setupEventListeners() {
    const form = document.getElementById('billingForm');
    const addBtn = document.getElementById('addItemBtn');
    const discountInput = document.getElementById('billDiscount');
    const searchInput = document.getElementById('historySearch');

    addBtn.addEventListener('click', addNewItemRow);
    discountInput.addEventListener('input', updateBillCalculations);

    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            const query = e.target.value.toLowerCase();
            const filtered = bills.filter(b =>
                b.order_id.toLowerCase().includes(query) ||
                b.customer_name.toLowerCase().includes(query) ||
                (b.customer_phone && b.customer_phone.includes(query))
            );
            renderHistory(filtered);
        });
    }

    // Initialize Scanner Logic
    setupScanner();

    // Walk-in Toggle Logic
    const walkInToggle = document.getElementById('walkInToggle');
    const detailsWrapper = document.getElementById('customerDetailsWrapper');
    const customerNameInput = document.getElementById('customerName');

    if (walkInToggle) {
        walkInToggle.addEventListener('change', () => {
            if (walkInToggle.checked) {
                detailsWrapper.classList.add('hidden');
                customerNameInput.value = 'Walk-in Customer';
                customerNameInput.removeAttribute('required');
            } else {
                detailsWrapper.classList.remove('hidden');
                customerNameInput.value = '';
                customerNameInput.setAttribute('required', '');
                customerNameInput.focus();
            }
        });
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const customerName = document.getElementById('customerName').value;
        const customerPhone = document.getElementById('customerPhone').value;
        const method = form.querySelector('input[name="paymentMethod"]:checked').value;

        const billItems = [];
        let stockError = null;

        document.querySelectorAll('.bill-item-row').forEach(row => {
            const sku = row.querySelector('.item-select').value;
            const qty = parseInt(row.querySelector('.item-qty').value) || 0;
            const price = parseFloat(row.querySelector('.item-price').value);
            const qtyInput = row.querySelector('.item-qty');
            const maxStock = parseInt(qtyInput.dataset.maxStock) || 0;

            if (!sku) return;

            // 1. Min Qty for Retail (requested: 4)
            if (qty < 4) {
                if (!stockError) stockError = `Minimum quantity for Retail is 4. Current: ${qty}`;
                return;
            }

            // 2. Max Stock Validation
            if (maxStock > 0 && qty > maxStock) {
                const product = products.find(p => p.sku === sku);
                const name = product ? product.name : sku;
                if (!stockError) stockError = `Insufficient Stock: "${name}" — only ${maxStock} unit(s) available`;
                return;
            }

            // 3. Wholesale Qty Warning in Retail
            if (qty >= 30) {
                showNotification(`Notice: Qty ${qty} is in wholesale range. You may want to use Wholesale POS for better pricing.`, 'warning');
            }

            billItems.push({ sku, qty, price });
        });

        console.log('📦 Collected Bill Items:', billItems);

        if (stockError) {
            console.warn('❌ Stock/Qty Error:', stockError);
            showNotification(stockError, 'error');
            return;
        }

        if (billItems.length === 0) {
            showNotification('Please add at least one product.', 'error');
            return;
        }

        const orderData = {
            orderType: 'Retail', // Explicitly set for backend clarity
            customerName,
            customerPhone,
            items: billItems,
            subtotal: billTotals.subtotal,
            discount: parseFloat(document.getElementById('billDiscount').value) || 0,
            tax: billTotals.tax,
            grandTotal: billTotals.grandTotal,
            method
        };

        console.log('🚀 Sending Order Data:', orderData);

        try {
            const response = await fetch('../../backend/orders.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(orderData)
            });
            const data = await response.json();

            if (data.success) {
                showNotification('Invoice generated successfully! Ready to print.', 'success');

                sessionSales.push({
                    ...orderData,
                    grand_total: orderData.grandTotal,
                    payment_method: orderData.method,
                    created_at: new Date().toISOString()
                });

                // Refresh data THEN print so inventory is up-to-date
                await loadDashboardData();
                printExistingBill(data.order_id || document.getElementById('invoiceNumber').textContent.replace('#', ''));
                switchView('history');
            } else {
                showNotification(data.error || 'Failed to save order', 'error');
            }
        } catch (error) {
            console.error('Error saving order:', error);
            showNotification(error.message, 'error');
        }
    });
}

function updateInventory(items) {
    const prodKey = `ims_products_${currentAdmin}`;
    let productData = JSON.parse(localStorage.getItem(prodKey) || '[]');

    items.forEach(sold => {
        const idx = productData.findIndex(p => p.sku === sold.sku);
        if (idx !== -1) {
            productData[idx].quantity = (parseInt(productData[idx].quantity) || 0) - sold.qty;
            if (productData[idx].quantity < 0) productData[idx].quantity = 0;
        }
    });

    localStorage.setItem(prodKey, JSON.stringify(productData));
}

// ==================== HELPERS ====================

// ==================== BARCODE SCANNING ====================
let html5QrCode = null;
let scannerActive = false;

function setupScanner() {
    const scanBtn = document.getElementById('startScanBtn');
    const closeBtn = document.getElementById('closeScannerBtn');
    const modal = document.getElementById('scannerModal');

    if (scanBtn) {
        scanBtn.addEventListener('click', () => {
            modal.classList.add('active');
            startCamera();
        });
    }

    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            modal.classList.remove('active');
            stopCamera();
        });
    }

    // Modal click-outside
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.classList.remove('active');
                stopCamera();
            }
        });
    }

    // Initialize UI Elements Once
    if (modal && !document.getElementById('manualScanInput')) {
        const bodyArr = modal.getElementsByClassName('scanner-body');
        if (bodyArr.length > 0) {
            const body = bodyArr[0];

            // Manual Input
            const manualDiv = document.createElement('div');
            manualDiv.className = 'manual-input-container';
            manualDiv.innerHTML = `
                <div class="manual-input-group">
                    <input type="text" id="manualScanInput" placeholder="Enter Product SKU/Barcode manually">
                    <button type="button" id="manualScanSubmit"><i class="fas fa-check"></i></button>
                </div>
            `;
            body.appendChild(manualDiv);

            // Debug Log
            if (!document.getElementById('scannerDebugLog')) {
                const logDiv = document.createElement('div');
                logDiv.id = 'scannerDebugLog';
                logDiv.style.cssText = 'margin-top: 10px; font-size: 11px; color: #64748b; max-height: 80px; overflow-y: auto; background: #f8fafc; padding: 5px; border-radius: 4px; border: 1px solid #e2e8f0; font-family: monospace;';
                logDiv.innerHTML = '<div>Scanner Log initialized...</div>';
                body.appendChild(logDiv);
            }

            // Version info
            const versionSpan = document.createElement('span');
            versionSpan.style.cssText = 'position: absolute; bottom: 5px; right: 10px; font-size: 9px; color: #94a3b8; font-family: sans-serif;';
            versionSpan.textContent = 'Scanner v3.1 (Firefox Fix)';
            const modalInner = modal.querySelector('.scanner-modal');
            if (modalInner) modalInner.appendChild(versionSpan);

            // Button Listeners
            const manualBtn = document.getElementById('manualScanSubmit');
            if (manualBtn) {
                manualBtn.onclick = () => {
                    const val = document.getElementById('manualScanInput').value;
                    if (val) {
                        addScannerLog(`Manual input: ${val}`);
                        handleBarcodeScan(val);
                    }
                };
            }

            const manualInput = document.getElementById('manualScanInput');
            if (manualInput) {
                manualInput.onkeypress = (e) => {
                    if (e.key === 'Enter') {
                        addScannerLog(`Manual input: ${e.target.value}`);
                        handleBarcodeScan(e.target.value);
                    }
                };
            }

            const resetBtn = document.getElementById('resetScannerBtn');
            if (resetBtn) {
                resetBtn.onclick = () => {
                    addScannerLog('🔄 Resetting scanner...');
                    stopCamera();
                    setTimeout(startCamera, 500);
                };
            }
        }
    }
}

// Global Key Listener for External HID Scanners
// HID scanners work like high-speed keyboards that end with "Enter"
let barcodeBuffer = "";
let lastKeyTime = Date.now();

document.addEventListener('keydown', (e) => {
    const currentTime = Date.now();

    // If typing is very fast (latency < 30ms), it's likely a scanner
    if (currentTime - lastKeyTime > 100) {
        barcodeBuffer = ""; // Reset if it's slow manual typing
    }

    if (e.key === 'Enter') {
        if (barcodeBuffer.length > 2) {
            console.log('Scanner detected:', barcodeBuffer);
            handleBarcodeScan(barcodeBuffer);
            barcodeBuffer = "";
            e.preventDefault();
        }
    } else if (e.key.length === 1) {
        barcodeBuffer += e.key;
    }

    lastKeyTime = currentTime;
});

function startCamera() {
    if (scannerActive) return;

    addScannerLog(`🌐 Browser: ${navigator.userAgent.substring(0, 50)}...`);

    // Check if the library is loaded correctly
    if (typeof Html5Qrcode === 'undefined') {
        addScannerLog('❌ Error: Html5Qrcode library not loaded!');
        showNotification('Scanner library failed to load. Please refresh.', 'error');
        return;
    }

    // Use property of Html5Qrcode if global is missing
    const SupportedFormats = window.Html5QrcodeSupportedFormats ||
        (window.Html5Qrcode && window.Html5Qrcode.SupportedFormats) ||
        {};

    addScannerLog(`📚 Lib Version: ${window.Html5Qrcode && window.Html5Qrcode.VERSION ? window.Html5Qrcode.VERSION : 'Loaded'}`);

    // Initialize with supported formats for better performance
    const formatsToSupport = [
        SupportedFormats.QR_CODE,
        SupportedFormats.EAN_13,
        SupportedFormats.EAN_8,
        SupportedFormats.CODE_128,
        SupportedFormats.CODE_39,
        SupportedFormats.UPC_A,
        SupportedFormats.UPC_E,
        SupportedFormats.ITF
    ].filter(f => f !== undefined);

    // Create reader with verbose logging to help debug (visible in browser console)
    html5QrCode = new Html5Qrcode("reader", {
        formatsToSupport: formatsToSupport,
        verbose: true
    });

    // Config: Simplified for maximum compatibility across browsers (Firefox/Chrome)
    const config = {
        fps: 20,
        qrbox: { width: 280, height: 150 },
        aspectRatio: 1.0,
        showTorchButtonIfSupported: true,
        // Disable some experimental features that might hang in Firefox
        disableFlip: false
    };

    const cameras = [
        { facingMode: "environment" },
        { facingMode: "user" },
        true
    ];

    let currentTry = 0;

    const tryStart = (cameraConfig) => {
        addScannerLog(`🔍 Attempting camera: ${JSON.stringify(cameraConfig)}`);
        const feedback = document.querySelector('.scan-feedback');
        if (feedback) feedback.textContent = 'Accessing Camera...';

        html5QrCode.start(
            cameraConfig,
            config,
            (decodedText) => {
                console.log('✅ Barcode Decoded:', decodedText);
                addScannerLog(`🎯 Decoded: ${decodedText}`);
                handleBarcodeScan(decodedText);
            },
            (errorMessage) => { }
        ).then(() => {
            scannerActive = true;
            addScannerLog('🚀 Scanner started successfully');

            // Remove our status message to show the video
            const statusMsg = document.querySelector('.scanner-status-msg');
            if (statusMsg) statusMsg.remove();

            // Try to force disable Picture-in-Picture on the created video element
            const video = document.querySelector('#reader video');
            if (video) {
                video.disablePictureInPicture = true;
                video.setAttribute('disablePictureInPicture', 'true');
                video.setAttribute('playsinline', 'true');
                video.setAttribute('webkit-playsinline', 'true');
                video.style.objectFit = 'cover';
                video.style.width = '100%';

                video.addEventListener('playing', () => {
                    addScannerLog('🎥 Video stream active');
                });
            }

            const feedback = document.querySelector('.scan-feedback');
            if (feedback) feedback.textContent = 'Scanner Ready - Focus on Barcode';

            // UI elements are now initialized in setupScanner or once modal opens
        }).catch(err => {
            console.error('Camera Error:', err);
            addScannerLog(`❌ Camera Error (${currentTry + 1}/${cameras.length}): ${err.name} - ${err.message}`);

            currentTry++;
            if (currentTry < cameras.length) {
                setTimeout(() => tryStart(cameras[currentTry]), 300);
            } else {
                addScannerLog('🚫 All camera attempts failed.');
                showNotification(`Could not access camera: ${err.message}`, 'error');
                document.getElementById('scannerModal').classList.remove('active');
            }
        });
    };

    tryStart(cameras[currentTry]);
}

function stopCamera() {
    if (html5QrCode && scannerActive) {
        addScannerLog('🛑 Stopping scanner...');
        html5QrCode.stop().then(() => {
            scannerActive = false;
            addScannerLog('✅ Scanner stopped.');
        }).catch(err => {
            console.warn('Stop Error (Ignored):', err);
            scannerActive = false;
        });
    }
}

function addScannerLog(msg) {
    const log = document.getElementById('scannerDebugLog');
    if (log) {
        const div = document.createElement('div');
        div.textContent = `> ${new Date().toLocaleTimeString()}: ${msg}`;
        log.prepend(div);
    }
}

function handleBarcodeScan(barcode) {
    console.log('Handling scan for:', barcode);
    addScannerLog(`Processing scan: "${barcode}"`);

    const modal = document.querySelector('.scanner-modal');
    if (!modal) return;

    // 1. Find product in inventory (Search both SKU and Barcode fields)
    const barcodeLower = barcode.toString().trim().toLowerCase();

    const product = products.find(p => {
        const skuMatch = (p.sku && p.sku.toString().trim().toLowerCase() === barcodeLower);
        const barcodeMatch = (p.barcode && p.barcode.toString().trim().toLowerCase() === barcodeLower);
        return skuMatch || barcodeMatch;
    });

    if (!product) {
        console.warn('Product not found for barcode:', barcodeLower);
        addScannerLog(`❌ Product not found for "${barcodeLower}"`);
        showNotification(`Product "${barcode}" not found in inventory`, 'error');
        modal.classList.add('error');
        setTimeout(() => modal.classList.remove('error'), 800);
        return;
    }

    addScannerLog(`✅ Found: ${product.name}`);
    // Success Signal
    modal.classList.add('success');
    setTimeout(() => modal.classList.remove('success'), 800);
    showNotification(`Added: ${product.name}`, 'success');

    // 2. Check if product already in bill
    const rows = document.querySelectorAll('.bill-item-row');
    let existingRow = null;

    rows.forEach(row => {
        const select = row.querySelector('.item-select');
        if (select.value === product.sku) {
            existingRow = row;
        }
    });

    if (existingRow) {
        // Increment quantity — enforce stock cap
        const qtyInput = existingRow.querySelector('.item-qty');
        const maxStock = parseInt(qtyInput.dataset.maxStock) || 0;
        const newQty = parseInt(qtyInput.value) + 1;
        if (maxStock > 0 && newQty > maxStock) {
            showNotification(`Insufficient Stock: only ${maxStock} unit(s) of "${product.name}" available`, 'error');
        } else {
            qtyInput.value = newQty;
        }
        existingRow.classList.add('row-highlight');
        setTimeout(() => existingRow.classList.remove('row-highlight'), 1000);
    } else {
        // Add new row and fully initialise it via handleProductSelect
        const rowId = addNewItemRow();
        const row = document.getElementById(`row-${rowId}`);
        const select = row.querySelector('.item-select');
        select.value = product.sku;
        // Initialise stock cap, price and stock label
        handleProductSelect(rowId);
        row.classList.add('row-highlight');
        setTimeout(() => row.classList.remove('row-highlight'), 1000);
    }

    updateBillCalculations();
}

// function formatCurrency(num) {
//     return new Intl.NumberFormat('en-IN', {
//         style: 'currency',
//         currency: 'INR',
//         minimumFractionDigits: 2
//     }).format(num);
// }

function showNotification(msg, type) {
    const notif = document.getElementById('notification');
    if (!notif) return;
    notif.textContent = msg;
    notif.className = `notification show ${type}`;
    // Add custom colors for types
    if (type === 'error') {
        notif.style.borderLeft = '4px solid #ef4444';
    } else {
        notif.style.borderLeft = '4px solid #10b981';
    }
    setTimeout(() => { notif.classList.remove('show'); }, 3000);
}

// Sale Deletion
async function deleteOrder(orderId) {
    if (!confirm(`Are you sure you want to delete sale ${orderId}? This will restore stock for all items.`)) {
        return;
    }

    try {
        const response = await fetch(`../../backend/orders.php?order_id=${orderId}`, {
            method: 'DELETE'
        });
        const data = await response.json();

        if (data.success) {
            showNotification('Order deleted and stock restored!', 'success');
            await loadDashboardData(); // Refresh everything
        } else {
            showNotification(data.error || 'Failed to delete order', 'error');
        }
    } catch (error) {
        console.error('Delete Error:', error);
        showNotification('Ajax error during deletion', 'error');
    }
}

window.printExistingBill = async function (orderId) {
    // Hide notifications immediately so they don't appear in print
    const notification = document.getElementById('notification');
    if (notification) notification.classList.remove('show');

    try {
        const response = await fetch(`../../backend/orders.php?order_id=${orderId}`);
        const order = await response.json();

        if (order.error) throw new Error(order.error);

        const subtotal = parseFloat(order.subtotal) || 0;
        const discount = parseFloat(order.discount) || 0;
        const tax = parseFloat(order.tax) || 0;
        const total = parseFloat(order.grand_total) || 0;

        let itemsHtml = '';
        order.items.forEach(item => {
            itemsHtml += `
                <tr>
                    <td>${item.name}<br><small>${item.sku}</small></td>
                    <td>${item.quantity}</td>
                    <td>${formatCurrency(item.price_at_sale)}</td>
                    <td style="text-align: right;">${formatCurrency(item.total)}</td>
                </tr>
            `;
        });

        const printWindow = window.open('', '_blank', 'width=800,height=900');
        printWindow.document.write(`
            <html>
            <head>
                <title>Invoice #${order.order_id}</title>
                <style>
                    body { font-family: 'Courier New', Courier, monospace; padding: 20px; color: black; background: white; }
                    .receipt-header { text-align: center; border-bottom: 2px dashed #000; padding-bottom: 15px; margin-bottom: 20px; }
                    .receipt-header h2 { margin: 5px 0; font-size: 24px; }
                    .receipt-info { display: flex; justify-content: space-between; margin-bottom: 20px; font-size: 14px; }
                    .receipt-table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
                    .receipt-table th { text-align: left; border-bottom: 2px solid #000; padding: 10px 5px; background: #f0f0f0; }
                    .receipt-table td { padding: 10px 5px; border-bottom: 1px dotted #ccc; }
                    .receipt-footer { margin-top: 20px; border-top: 2px dashed #000; padding-top: 15px; }
                    .receipt-line { display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 15px; }
                    .total { font-weight: bold; font-size: 20px; border-top: 2px solid #000; padding-top: 10px; margin-top: 10px; }
                    .thank-you { text-align: center; margin-top: 30px; font-weight: bold; }
                    @media print { body { padding: 0; } .no-print { display: none; } }
                </style>
            </head>
            <body>
                <div class="receipt-header">
                    <h2>IMS GLOBAL - RETAIL</h2>
                    <p>123 Business Street, Tech City</p>
                    <p>Tel: +91 98765 43210</p>
                    <h3 style="margin-top: 15px;">INVOICE</h3>
                </div>
                <div class="receipt-info">
                    <div>
                        <strong>To:</strong> ${order.customer_name}<br>
                        <strong>Ph:</strong> ${order.customer_phone || 'N/A'}
                    </div>
                    <div style="text-align: right;">
                        <strong>Invoice:</strong> #${order.order_id}<br>
                        <strong>Date:</strong> ${new Date(order.created_at).toLocaleDateString()}
                    </div>
                </div>
                <table class="receipt-table">
                    <thead>
                        <tr>
                            <th>Item</th>
                            <th>Qty</th>
                            <th>Price</th>
                            <th style="text-align: right;">Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${itemsHtml}
                    </tbody>
                </table>
                <div class="receipt-footer">
                    <div class="receipt-line">
                        <span>Subtotal:</span>
                        <span>${formatCurrency(subtotal)}</span>
                    </div>
                    <div class="receipt-line">
                        <span>Discount:</span>
                        <span>-${formatCurrency(subtotal * (discount / 100))} (${discount}%)</span>
                    </div>
                    <div class="receipt-line">
                        <span>Tax (18% GST):</span>
                        <span>${formatCurrency(tax)}</span>
                    </div>
                    <div class="receipt-line total">
                        <span>Grand Total:</span>
                        <span>${formatCurrency(total)}</span>
                    </div>
                    <div class="thank-you">
                        <p>THANK YOU FOR YOUR BUSINESS!</p>
                        <p style="font-size: 12px; font-weight: normal; margin-top: 10px;">Payment: ${order.payment_method}</p>
                    </div>
                </div>
                <script>
                    window.onload = function() {
                        window.print();
                        setTimeout(() => window.close(), 500);
                    };
                <\/script>
            </body>
            </html>
        `);
    } catch (error) {
        console.error('Print error:', error);
        showNotification('Failed to load invoice for printing: ' + error.message, 'error');
    }
}

// ==================== RETURN / REFUND MODULE ====================
window.searchOrderForReturn = async function () {
    const query = document.getElementById('returnOrderSearch').value.trim();
    if (!query) return;

    try {
        const response = await fetch(`../../backend/orders.php?search=${query}`);
        const orders = await response.json();
        const container = document.getElementById('returnOrderDetails');

        if (!orders || orders.length === 0) {
            showNotification('Invoice not found.', 'error');
            container.classList.add('hidden');
            return;
        }

        const order = orders[0]; // Take most recent match
        container.classList.remove('hidden');

        let itemsHtml = order.items.map(item => {
            const purchased = parseInt(item.quantity) || 0;
            const returned = parseInt(item.total_returned) || 0;
            const remaining = purchased - returned;
            const isFullyReturned = remaining <= 0;

            return `
                <div class="return-item-row ${isFullyReturned ? 'fully-returned' : ''}">
                    <div class="r-name">${item.name}</div>
                    <div class="r-info">
                        Purchased: ${purchased} | 
                        Returned: <span class="text-danger">${returned}</span> | 
                        <strong>Remaining: ${remaining}</strong>
                    </div>
                    <div class="r-action">
                        <input type="number" class="ret-qty-input" data-sku="${item.sku}" 
                            value="${remaining > 0 ? 1 : 0}" min="1" max="${remaining}" 
                            ${isFullyReturned ? 'disabled' : ''}>
                        <button class="btn-ret-item" 
                            onclick="processReturnItem('${order.order_id}', '${item.sku}')" 
                            ${isFullyReturned ? 'disabled' : ''}>
                            ${isFullyReturned ? 'Fully Refunded' : 'Return Item'}
                        </button>
                    </div>
                </div>
            `;
        }).join('');

        container.innerHTML = `
            <div class="return-header">
                <h3>Invoice #${order.order_id}</h3>
                <p>Customer: ${order.customer_name} | Date: ${new Date(order.created_at).toLocaleDateString()}</p>
            </div>
            <div class="return-items-list">
                ${itemsHtml}
            </div>
        `;
    } catch (error) {
        console.error('Search error:', error);
        showNotification('Failed to search invoice.', 'error');
    }
}

window.processReturnItem = async function (orderId, sku) {
    const btn = window.event.currentTarget;
    const row = btn.closest('.return-item-row');
    const qty = parseInt(row.querySelector('.ret-qty-input').value);

    if (qty <= 0) {
        showNotification('Enter a quantity to return.', 'error');
        return;
    }

    if (confirm(`Confirm return of ${qty} unit(s)? Stock will be updated.`)) {
        try {
            const response = await fetch('../../backend/process_return.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ order_id: orderId, sku, qty })
            });
            const result = await response.json();

            if (result.success) {
                showNotification(`Return successful. Refund: ${formatCurrency(result.refund_amount)}`, 'success');
                loadDashboardData();
                showReturnReceipt(result);
                switchView('history');
            } else {
                showNotification(result.error || 'Return failed', 'error');
            }
        } catch (e) {
            console.error("Return error:", e);
            showNotification('Server error during return', 'error');
        }
    }
}

function showReturnReceipt(data) {
    const printWindow = window.open('', '_blank', 'width=400,height=600');
    printWindow.document.write(`
        <html>
        <head><title>Return Receipt</title></head>
        <body style="font-family: monospace; padding: 20px;">
            <h2 style="text-align: center;">RETURN RECEIPT</h2>
            <hr>
            <p><strong>Return ID:</strong> ${data.return_id}</p>
            <p><strong>Date:</strong> ${new Date().toLocaleString()}</p>
            <hr>
            <p><strong>Product:</strong> ${data.product_name}</p>
            <p><strong>Qty Returned:</strong> ${data.qty}</p>
            <h3><strong>Refund Total:</strong> ${formatCurrency(data.refund_amount)}</h3>
            <hr>
            <p style="text-align: center;">Voucher for Store Credit/Cash</p>
            <script>window.onload = function() { window.print(); window.close(); };<\/script>
        </body>
        </html>
    `);
}

function handleLogout() {
    // Redirect to the unified logout page
    window.location.href = '../Logout/logout.html';
}
