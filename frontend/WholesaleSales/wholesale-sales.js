/**
 * WHOLESALE-SALES.JS - Bulk Ordering Controller
 */

let products = [];
let customers = [];
let orders = [];
let currentUser = null;
let currentTotals = { subtotal: 0, grandTotal: 0, due: 0 };
let pricingRules = { bulk: [], special: [] };

document.addEventListener('DOMContentLoaded', () => {
    const session = JSON.parse(sessionStorage.getItem('ims_session') || '{}');
    if (!session.role || (session.role !== 'admin' && session.role !== 'wholesale')) {
        window.location.href = '../Login/login.html';
        return;
    }

    currentUser = session;
    initSidebar();
    loadWholesaleData();
    setupEventListeners();
});

async function initSidebar() {
    try {
        const response = await fetch('../Shared/sidebar.html');
        const sidebarHTML = await response.text();
        const sidebarPlaceholder = document.getElementById('sidebarPlaceholder');
        if (sidebarPlaceholder) {
            sidebarPlaceholder.innerHTML = sidebarHTML;
            const script = document.createElement('script');
            script.src = '../Shared/sidebar.js';
            script.onload = () => {
                if (window.adminSidebar) {
                    window.adminSidebar.setActivePage('wholesale-sales.html');
                }
            };
            document.body.appendChild(script);
        }
    } catch (error) {
        console.error('Error loading sidebar:', error);
    }
}

async function loadWholesaleData() {
    try {
        // Load products
        const prodResponse = await fetch('../../backend/products.php');
        products = await prodResponse.json();

        // Load wholesale customers
        const custResponse = await fetch('../../backend/customers.php?type=Wholesale');
        customers = await custResponse.json();

        // Load wholesale orders
        const orderResponse = await fetch('../../backend/orders.php?order_type=Wholesale');
        orders = await orderResponse.json();

        // Load special pricing & bulk rules
        await fetchPricingRules();

        updateCustomerDropdown();
        renderWholesaleHistory();
        resetOrderForm();
    } catch (error) {
        console.error('Error loading data:', error);
        showNotification('Failed to load system data', 'error');
    }
}

async function fetchPricingRules() {
    try {
        const [bulkRes, specialRes] = await Promise.all([
            fetch('../../backend/pricing_rules.php?type=bulk'),
            fetch('../../backend/pricing_rules.php?type=special')
        ]);
        pricingRules.bulk = await bulkRes.json();
        pricingRules.special = await specialRes.json();
    } catch (e) {
        console.error('Error fetching pricing rules:', e);
    }
}

function updateCustomerDropdown() {
    const select = document.getElementById('customerSelect');
    select.innerHTML = '<option value="">Select Wholesale Customer...</option>';
    customers.forEach(c => {
        select.innerHTML += `<option value="${c.id}">${c.name} (${c.phone})</option>`;
    });
}

function setupEventListeners() {
    const form = document.getElementById('wholesaleBillingForm');
    const addBtn = document.getElementById('addItemBtn');
    const discountInput = document.getElementById('billDiscount');
    const customerSelect = document.getElementById('customerSelect');
    const paymentRadios = document.getElementsByName('paymentStatus');
    const paidInput = document.getElementById('paidAmount');

    addBtn.addEventListener('click', addNewItemRow);
    discountInput.addEventListener('input', updateCalculations);
    paidInput.addEventListener('input', updateCalculations);

    const orderSearch = document.getElementById('orderSearch');
    if (orderSearch) {
        orderSearch.addEventListener('input', (e) => renderWholesaleHistory(e.target.value));
    }

    customerSelect.addEventListener('change', () => {
        const customer = customers.find(c => c.id == customerSelect.value);
        const infoBar = document.getElementById('customerDueInfo');
        if (customer) {
            document.getElementById('customerCurrentDue').textContent = formatCurrency(customer.current_due);
            document.getElementById('customerCreditLimit').textContent = formatCurrency(customer.credit_limit);
            infoBar.style.display = 'flex';
        } else {
            infoBar.style.display = 'none';
        }
    });

    paymentRadios.forEach(radio => {
        radio.addEventListener('change', () => {
            const partialInput = document.getElementById('partialPaymentInput');
            const remainingDueLine = document.getElementById('remainingDueLine');

            if (radio.value === 'Partial') {
                partialInput.style.display = 'block';
                remainingDueLine.style.display = 'flex';
            } else if (radio.value === 'Pending') {
                partialInput.style.display = 'none';
                remainingDueLine.style.display = 'flex';
            } else {
                partialInput.style.display = 'none';
                remainingDueLine.style.display = 'none';
            }
            updateCalculations();
        });
    });

    form.addEventListener('submit', handleFormSubmit);
}

function resetOrderForm() {
    document.getElementById('billItemsContainer').innerHTML = '';
    document.getElementById('invoiceNumber').textContent = '#WHO-' + Math.floor(10000 + Math.random() * 90000);
    document.getElementById('customerDueInfo').style.display = 'none';
    addNewItemRow();
    updateCalculations();
}

function addNewItemRow() {
    const container = document.getElementById('billItemsContainer');
    const rowId = Date.now();
    const row = document.createElement('div');
    row.className = 'bill-item-row wholesale-grid';
    row.id = `row-${rowId}`;

    row.innerHTML = `
        <div class="col-prod">
            <select class="item-select" onchange="handleProductSelect(${rowId})" required>
                <option value="">Select Product...</option>
                ${products.map(p => {
        const stock = parseInt(p.quantity) || 0;
        const disabled = stock <= 0 ? 'disabled' : '';
        const label = stock <= 0 ? ` (Out of Stock)` : '';
        return `<option value="${p.sku}" ${disabled}>${p.name}${label}</option>`;
    }).join('')}
            </select>
        </div>
        <div class="col-qty">
            <input type="text" class="min-qty" value="1" readonly title="Min Wholesale Qty">
        </div>
        <div class="col-qty">
            <input type="number" class="item-qty" value="1" min="1" data-max-stock="0"
                oninput="clampWholesaleQty(this); updateCalculations()" required>
        </div>
        <div class="col-price">
            <input type="number" class="item-price" value="0" readonly>
        </div>
        <div class="col-total">
            <span class="row-total">0.00</span>
            <div class="row-discount-info" style="font-size: 0.75rem; color: #10b981; display: none;">
                <i class="fas fa-arrow-down"></i> <span class="discount-percent">0</span>% Bulk Disc
            </div>
            <div class="row-price-warn" style="display:none; font-size:0.7rem; color:#f59e0b; font-weight:600; margin-top:2px;">
                ⚠ Below min qty — Retail price applied
            </div>
            <div class="row-stock-warn" style="display:none; font-size:0.7rem; color:#ef4444; font-weight:600; margin-top:2px;">
                ⚠ Insufficient Stock
            </div>
        </div>
        <div class="col-stock">
            <span class="stock-status">--</span>
        </div>
        <div class="col-action">
            <button type="button" class="btn-remove" onclick="removeRow(${rowId})">
                <i class="fas fa-trash"></i>
            </button>
        </div>
    `;
    container.appendChild(row);
}

// Clamp qty to available stock on direct keyboard input (wholesale)
window.clampWholesaleQty = function (input) {
    const max = parseInt(input.dataset.maxStock) || 0;
    if (max > 0 && parseInt(input.value) > max) {
        input.value = max;
        showNotification(`Only ${max} unit(s) in stock`, 'error');
    }
    if (parseInt(input.value) < 1 || isNaN(parseInt(input.value))) input.value = 1;
};

window.handleProductSelect = function (rowId) {
    const row = document.getElementById(`row-${rowId}`);
    const sku = row.querySelector('.item-select').value;
    const product = products.find(p => p.sku === sku);
    const qtyInput = row.querySelector('.item-qty');
    const stockEl = row.querySelector('.stock-status');

    if (product) {
        const stock = parseInt(product.quantity) || 0;
        const minWholesaleQty = parseInt(product.minimum_wholesale_qty) || 1;

        // Set max stock cap
        qtyInput.max = stock;
        qtyInput.dataset.maxStock = stock;
        qtyInput.min = minWholesaleQty;
        qtyInput.value = minWholesaleQty;

        // Stock status badge
        if (stockEl) {
            if (stock === 0) {
                stockEl.textContent = 'Out of Stock';
                stockEl.className = 'stock-status out-stock';
                showNotification(`"${product.name}" is out of stock`, 'error');
            } else if (stock <= 10) {
                stockEl.textContent = `Low (${stock})`;
                stockEl.className = 'stock-status low-stock';
            } else {
                stockEl.textContent = `In Stock (${stock})`;
                stockEl.className = 'stock-status in-stock';
            }
        }

        // Set price and min qty display
        row.querySelector('.item-price').value = product.wholesale_price || product.price;
        row.querySelector('.min-qty').value = minWholesaleQty;
        row.dataset.bulkDiscount = product.bulk_discount || 0;

        const discInfo = row.querySelector('.row-discount-info');
        if (discInfo) {
            if (product.bulk_discount > 0) {
                discInfo.style.display = 'block';
                discInfo.querySelector('.discount-percent').textContent = product.bulk_discount;
            } else {
                discInfo.style.display = 'none';
            }
        }
    } else {
        if (stockEl) { stockEl.textContent = '--'; stockEl.className = 'stock-status'; }
        qtyInput.dataset.maxStock = 0;
    }
    updateCalculations();
}

window.removeRow = function (rowId) {
    const row = document.getElementById(`row-${rowId}`);
    if (document.querySelectorAll('.bill-item-row').length > 1) {
        row.remove();
    }
    updateCalculations();
}

const calculationCache = new Map();

async function updateCalculations() {
    let subtotal = 0;
    const customerId = document.getElementById('customerSelect').value;
    const rows = Array.from(document.querySelectorAll('.bill-item-row'));

    for (const row of rows) {
        const sku = row.querySelector('.item-select').value;
        const product = products.find(p => p.sku === sku);
        if (!product) continue;

        const qtyInput = row.querySelector('.item-qty');
        const qty = parseInt(qtyInput.value) || 0;
        const priceInput = row.querySelector('.item-price');
        const totalEl = row.querySelector('.row-total');
        const discInfo = row.querySelector('.row-discount-info');
        const priceWarnEl = row.querySelector('.row-price-warn');
        const stockWarnEl = row.querySelector('.row-stock-warn');

        // Check stock warning locally for speed
        const maxStock = parseInt(qtyInput.dataset.maxStock) || 0;
        if (stockWarnEl) stockWarnEl.style.display = (maxStock > 0 && qty > maxStock) ? 'block' : 'none';

        // Fetch deterministic price from Engine
        const cacheKey = `${product.id}-${customerId}-${qty}`;
        let pricing;

        if (calculationCache.has(cacheKey)) {
            pricing = calculationCache.get(cacheKey);
        } else {
            try {
                const res = await fetch(`../../backend/pricing_rules.php?action=calculate&product_id=${product.id}&customer_id=${customerId}&quantity=${qty}`);
                pricing = await res.json();
                calculationCache.set(cacheKey, pricing);
            } catch (e) {
                console.error("Pricing error for SKU " + sku, e);
                continue;
            }
        }

        if (pricing && !pricing.error) {
            priceInput.value = pricing.unit_price.toFixed(2);
            const rowTotal = pricing.unit_price * qty;
            totalEl.textContent = formatCurrency(rowTotal);
            subtotal += rowTotal;

            // Update UI indicators
            if (discInfo) {
                if (pricing.pricing_type === 'special' || pricing.pricing_type === 'bulk') {
                    discInfo.style.display = 'block';
                    discInfo.querySelector('.discount-percent').textContent = pricing.discount_applied;
                    discInfo.innerHTML = `<i class="fas fa-tag"></i> ${pricing.pricing_type === 'special' ? 'VIP Rate' : 'Bulk Disc'}`;
                } else {
                    discInfo.style.display = 'none';
                }
            }

            if (priceWarnEl) {
                // If it's a wholesale order but engine returned base price (likely retail fallback if qty < min_wholesale)
                const minWholesaleQty = parseInt(product.minimum_wholesale_qty || 1);
                priceWarnEl.style.display = (qty < minWholesaleQty) ? 'block' : 'none';
            }
        }
    }

    const discountP = parseFloat(document.getElementById('billDiscount').value) || 0;
    const grandTotal = subtotal * (1 - discountP / 100);

    document.getElementById('billSubtotal').textContent = formatCurrency(subtotal);
    document.getElementById('billGrandTotal').textContent = formatCurrency(grandTotal);

    const statusArr = document.getElementsByName('paymentStatus');
    let status = 'Paid';
    statusArr.forEach(r => { if (r.checked) status = r.value; });

    let due = 0;
    if (status === 'Pending') {
        due = grandTotal;
    } else if (status === 'Partial') {
        const paid = parseFloat(document.getElementById('paidAmount').value) || 0;
        due = Math.max(0, grandTotal - paid);
    }

    document.getElementById('billBalanceDue').textContent = formatCurrency(due);
    currentTotals = { subtotal, grandTotal, due };
}

window.switchWholesaleView = function (view) {
    document.querySelectorAll('.view-section').forEach(v => v.classList.remove('active'));
    document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));

    const tabs = document.querySelectorAll('.nav-tab');
    if (view === 'billing') {
        document.getElementById('wholesaleSalesView').classList.add('active');
        tabs[0].classList.add('active');
    } else {
        document.getElementById('wholesaleHistoryView').classList.add('active');
        tabs[1].classList.add('active');
        renderWholesaleHistory();
    }
}

function renderWholesaleHistory(filter = '') {
    const tbody = document.getElementById('wholesaleHistoryTableBody');
    if (!tbody) return;

    tbody.innerHTML = '';
    const filtered = orders.filter(o =>
        (o.order_id || '').toLowerCase().includes(filter.toLowerCase()) ||
        (o.customer_name || '').toLowerCase().includes(filter.toLowerCase())
    );

    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;">No orders found</td></tr>';
        return;
    }

    filtered.forEach(o => {
        const row = document.createElement('tr');
        const statusClass = (o.due_amount <= 0) ? 'status-paid' : (o.paid_amount > 0 ? 'status-partial' : 'status-pending');
        const statusText = (o.due_amount <= 0) ? 'Fully Paid' : (o.paid_amount > 0 ? 'Partial' : 'Pending');

        row.innerHTML = `
            <td><strong>#${o.order_id}</strong></td>
            <td>${new Date(o.created_at).toLocaleDateString()}</td>
            <td>${o.customer_name}</td>
            <td>${formatCurrency(o.grand_total)}</td>
            <td>${formatCurrency(o.due_amount)}</td>
            <td><span class="status-badge ${statusClass}">${statusText}</span></td>
            <td>
                <button class="btn-print-sm" onclick="printWholesaleInvoice('${o.order_id}')">
                    <i class="fas fa-print"></i>
                </button>
            </td>
        `;
        tbody.appendChild(row);
    });
}

async function handleFormSubmit(e) {
    e.preventDefault();
    const customerId = document.getElementById('customerSelect').value;
    const status = document.querySelector('input[name="paymentStatus"]:checked').value;

    if (!customerId) return showNotification('Please select a customer', 'error');

    const items = [];
    let validationError = null;

    document.querySelectorAll('.bill-item-row').forEach(row => {
        const sku = row.querySelector('.item-select').value;
        if (!sku) return;

        const qty = parseInt(row.querySelector('.item-qty').value) || 0;
        const price = parseFloat(row.querySelector('.item-price').value);
        const qtyInput = row.querySelector('.item-qty');
        const maxStock = parseInt(qtyInput.dataset.maxStock) || 0;
        const product = products.find(p => p.sku === sku);
        const name = product ? product.name : sku;
        const minWholesaleQty = parseInt(product?.minimum_wholesale_qty) || 1;

        if (qty < 1) {
            if (!validationError) validationError = `Invalid quantity for "${name}"."`;
            return;
        }
        if (maxStock > 0 && qty > maxStock) {
            if (!validationError) validationError = `Insufficient Stock: "${name}" — only ${maxStock} unit(s) available`;
            return;
        }

        items.push({ sku, qty, price });
    });

    if (validationError) return showNotification(validationError, 'error');
    if (items.length === 0) return showNotification('Please add at least one valid item', 'error');

    const orderData = {
        customer_id: customerId,
        order_type: 'Wholesale',
        items: items,
        subtotal: currentTotals.subtotal,
        discount: parseFloat(document.getElementById('billDiscount').value) || 0,
        grandTotal: currentTotals.grandTotal,
        payment_status: status,
        due_amount: currentTotals.due,
        method: status === 'Pending' ? 'Credit' : 'Cash'
    };

    try {
        const response = await fetch('../../backend/orders.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(orderData)
        });
        const result = await response.json();
        if (result.success) {
            showNotification('Wholesale order created successfully!', 'success');
            const newOrderId = result.order_id || document.getElementById('invoiceNumber').textContent.replace('#WHO-', '');
            printWholesaleInvoice(newOrderId);
            resetOrderForm();
            // Refresh data AFTER success so inventory is up-to-date
            await loadWholesaleData();
            switchWholesaleView('history');
        } else {
            showNotification(result.error || 'Server error saving order', 'error');
        }
    } catch (error) {
        showNotification('System error saving order', 'error');
    }
}

function showNotification(msg, type) {
    const n = document.getElementById('notification');
    n.textContent = msg;
    n.className = `notification show ${type}`;
    setTimeout(() => n.classList.remove('show'), 3000);
}

window.printWholesaleInvoice = async function (orderId) {
    try {
        const response = await fetch(`../../backend/orders.php?order_id=${orderId}`);
        const order = await response.json();

        if (order.error) throw new Error(order.error);

        const printWindow = window.open('', '_blank', 'width=800,height=900');
        printWindow.document.write(`
            <html>
            <head>
                <title>Wholesale Invoice #${order.order_id}</title>
                <style>
                    body { font-family: 'Inter', sans-serif; padding: 40px; color: #334155; }
                    .invoice-header { display: flex; justify-content: space-between; border-bottom: 2px solid #e2e8f0; padding-bottom: 20px; margin-bottom: 30px; }
                    .brand h2 { margin: 0; color: #2563eb; }
                    .details { text-align: right; }
                    .customer-section { margin-bottom: 30px; }
                    .customer-info { background: #f8fafc; padding: 20px; border-radius: 8px; border: 1px solid #e2e8f0; }
                    .invoice-table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
                    .invoice-table th { text-align: left; padding: 12px; background: #f1f5f9; border-bottom: 2px solid #cbd5e1; }
                    .invoice-table td { padding: 12px; border-bottom: 1px solid #e2e8f0; }
                    .summary { float: right; width: 300px; }
                    .summary-line { display: flex; justify-content: space-between; padding: 8px 0; }
                    .grand-total { border-top: 2px solid #e2e8f0; margin-top: 10px; padding-top: 10px; font-weight: bold; font-size: 1.2rem; color: #1e293b; }
                    .wholesale-badge { display: inline-block; background: #2563eb; color: white; padding: 4px 12px; border-radius: 9999px; font-size: 0.75rem; margin-top: 10px; }
                </style>
            </head>
            <body>
                <div class="invoice-header">
                    <div class="brand">
                        <h2>IMS GLOBAL</h2>
                        <span class="wholesale-badge">WHOLESALE INVOICE</span>
                    </div>
                    <div class="details">
                        <p><strong>Invoice #:</strong> ${order.order_id}</p>
                        <p><strong>Date:</strong> ${new Date(order.created_at).toLocaleDateString()}</p>
                    </div>
                </div>
                <div class="customer-section">
                    <div class="customer-info">
                        <h3>Billed To:</h3>
                        <p><strong>${order.customer_name}</strong></p>
                        <p>Phone: ${order.customer_phone || 'N/A'}</p>
                        <p>Customer Type: Wholesale</p>
                    </div>
                </div>
                <table class="invoice-table">
                    <thead>
                        <tr>
                            <th>Item Description</th>
                            <th>Qty</th>
                            <th>Price</th>
                            <th>Discount</th>
                            <th style="text-align: right;">Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${order.items.map(item => `
                            <tr>
                                <td>${item.name}<br><small>${item.sku}</small></td>
                                <td>${item.quantity}</td>
                                <td>${formatCurrency(item.price_at_sale)}</td>
                                <td>${item.discount_at_sale || 0}%</td>
                                <td style="text-align: right;">${formatCurrency(item.total)}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
                <div class="summary">
                    <div class="summary-line"><span>Subtotal</span><span>${formatCurrency(order.subtotal)}</span></div>
                    <div class="summary-line"><span>Invoice Discount</span><span>${order.discount || 0}%</span></div>
                    <div class="grand-total"><div class="summary-line"><span>Grand Total</span><span>${formatCurrency(order.grand_total)}</span></div></div>
                    <div class="summary-line"><span>Amount Paid</span><span>${formatCurrency(order.paid_amount || (order.grand_total - order.due_amount))}</span></div>
                    <div class="summary-line" style="color:#ef4444; font-weight:bold;"><span>Balance Due</span><span>${formatCurrency(order.due_amount)}</span></div>
                </div>
            </body>
            </html>
        `);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => printWindow.print(), 500);
    } catch (err) {
        showNotification('Print Error: ' + err.message, 'error');
    }
}
