/**
 * USERDASHBOARD.JS - Billing & Cashier Controller
 */

// ==================== STATE ====================
let products = [];
let bills = [];
let currentAdmin = null;
let currentUser = null;
let billTotals = { subtotal: 0, tax: 0, grandTotal: 0 };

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

    initSidebar();
    loadDashboardData();
    updateUI();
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
    renderHistory();
    renderDashboardHistory();
}

function renderDashboardHistory() {
    const tbody = document.getElementById('dashboardRecentTable');
    if (!tbody) return;

    tbody.innerHTML = '';

    // Show only last 5 transactions
    const displayBills = bills.slice(0, 5);

    if (displayBills.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding: 2rem; color: var(--text-muted);">No transactions yet</td></tr>';
        return;
    }

    displayBills.forEach(b => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td><strong>${b.order_id}</strong></td>
            <td>${b.customer_name}</td>
            <td>${b.customer_phone || 'N/A'}</td>
            <td><strong>${formatCurrency(b.grand_total)}</strong></td>
            <td>${new Date(b.created_at).toLocaleTimeString()}</td>
        `;
        tbody.appendChild(row);
    });
}

function updateStats() {
    const today = new Date().toISOString().split('T')[0];
    const todayBills = bills.filter(b => b.created_at.startsWith(today));

    const totalSales = todayBills.reduce((sum, b) => sum + parseFloat(b.grand_total), 0);
    const billsCount = todayBills.length;

    // Total items count might need a separate API or fetching order_items
    // For now we'll count from the orders we have (some logic might be missing here if count is critical)

    document.getElementById('todaySalesAmount').textContent = formatCurrency(totalSales);
    document.getElementById('todayBillsCount').textContent = billsCount;
    // document.getElementById('todayItemsCount').textContent = itemsCount; // Skipping for now
    document.getElementById('pendingPaymentsAmount').textContent = formatCurrency(0);
}

// ==================== VIEW NAVIGATION ====================

window.switchView = function (viewName) {
    document.querySelectorAll('.view-section').forEach(v => v.classList.remove('active'));

    if (viewName === 'dashboard') {
        document.getElementById('dashboardView').classList.add('active');
    } else if (viewName === 'createBill') {
        document.getElementById('createBillView').classList.add('active');
        resetBillForm();
    } else if (viewName === 'history') {
        document.getElementById('historyView').classList.add('active');
        renderHistory();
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
                ${products.map(p => `<option value="${p.sku}">${p.name}</option>`).join('')}
            </select>
        </div>
        <div class="col-qty">
            <input type="number" class="item-qty" value="1" min="1" oninput="updateBillCalculations()" required>
        </div>
        <div class="col-price">
            <input type="number" class="item-price" value="0" readonly>
        </div>
        <div class="col-total">
            <span class="row-total">0.00</span>
        </div>
        <div class="col-action">
            <button type="button" class="btn-remove" onclick="removeRow(${rowId})">
                <i class="fas fa-trash"></i>
            </button>
        </div>
    `;

    container.appendChild(row);
    return rowId;
}

window.handleProductSelect = function (rowId) {
    const row = document.getElementById(`row-${rowId}`);
    const sku = row.querySelector('.item-select').value;
    const product = products.find(p => p.sku === sku);

    if (product) {
        row.querySelector('.item-price').value = product.price || 0;
    }
    updateBillCalculations();
}

window.removeRow = function (rowId) {
    const row = document.getElementById(`row-${rowId}`);
    if (row) row.remove();
    updateBillCalculations();
}

function updateBillCalculations() {
    let subtotal = 0;

    document.querySelectorAll('.bill-item-row').forEach(row => {
        const qty = parseInt(row.querySelector('.item-qty').value) || 0;
        const price = parseFloat(row.querySelector('.item-price').value) || 0;
        const lineTotal = qty * price;

        row.querySelector('.row-total').textContent = formatCurrency(lineTotal);
        subtotal += lineTotal;
    });

    const discountPercent = parseFloat(document.getElementById('billDiscount').value) || 0;
    const discountAmount = subtotal * (discountPercent / 100);
    const taxableAmount = subtotal - discountAmount;
    const gst = taxableAmount * 0.18; // Fixed 18% as per retail standard
    const grandTotal = taxableAmount + gst;

    document.getElementById('billSubtotal').textContent = formatCurrency(subtotal);
    document.getElementById('billTax').textContent = formatCurrency(gst);
    document.getElementById('billGrandTotal').textContent = formatCurrency(grandTotal);

    // Save numeric values to avoid fragile DOM parsing
    billTotals = { subtotal, tax: gst, grandTotal };
}

// ==================== HISTORY RENDERING ====================

function renderHistory(filter = '') {
    const tbody = document.getElementById('historyTableBody');
    if (!tbody) return;

    tbody.innerHTML = '';

    const displayBills = bills.filter(b =>
        (b.order_id || '').toLowerCase().includes(filter.toLowerCase()) ||
        (b.customer_name || '').toLowerCase().includes(filter.toLowerCase())
    );

    if (displayBills.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;">No bills found</td></tr>';
        return;
    }

    displayBills.forEach(b => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td><strong>${b.order_id}</strong></td>
            <td>${formatDate(b.created_at)}</td>
            <td>${b.customer_name}</td>
            <td>${b.customer_phone || 'N/A'}</td>
            <td>Order Items</td>
            <td><strong>${formatCurrency(b.grand_total)}</strong></td>
            <td><span class="payment-badge">${b.payment_method || 'Cash'}</span></td>
            <td>
                <button class="btn-print-sm" onclick="printExistingBill('${b.order_id}')" title="Print Invoice">
                    <i class="fas fa-print"></i>
                </button>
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
    searchInput.addEventListener('input', (e) => renderHistory(e.target.value));

    // Initialize Scanner Logic
    setupScanner();

    form.addEventListener('submit', (e) => {
        e.preventDefault();

        const customerName = document.getElementById('customerName').value;
        const customerPhone = document.getElementById('customerPhone').value;
        const method = form.querySelector('input[name="paymentMethod"]:checked').value;

        const billItems = [];
        document.querySelectorAll('.bill-item-row').forEach(row => {
            const sku = row.querySelector('.item-select').value;
            const qty = parseInt(row.querySelector('.item-qty').value);
            const price = parseFloat(row.querySelector('.item-price').value);
            if (sku) {
                billItems.push({ sku, qty, price });
            }
        });

        if (billItems.length === 0) {
            showNotification('Please add at least one product.', 'error');
            return;
        }

        const orderData = {
            customerName,
            customerPhone,
            items: billItems,
            subtotal: billTotals.subtotal,
            discount: parseFloat(document.getElementById('billDiscount').value) || 0,
            tax: billTotals.tax,
            grandTotal: billTotals.grandTotal,
            method
        };

        // Save Bill to Backend
        fetch('../../backend/orders.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(orderData)
        })
            .then(response => response.json())
            .then(data => {
                if (data.success) {
                    showNotification('Invoice generated successfully! Ready to print.', 'success');
                    loadDashboardData();
                    // Print the new invoice
                    printExistingBill(data.order_id || document.getElementById('invoiceNumber').textContent.replace('#', ''));
                    switchView('history');
                } else {
                    throw new Error(data.error || 'Failed to save order');
                }
            })
            .catch(error => {
                console.error('Error saving order:', error);
                showNotification(error.message, 'error');
            });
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
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.classList.remove('active');
            stopCamera();
        }
    });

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
}

function startCamera() {
    if (scannerActive) return;

    html5QrCode = new Html5Qrcode("reader");
    const config = { fps: 10, qrbox: { width: 250, height: 150 } };

    // Try environment camera first, then user, then let it pick
    const cameras = [
        { facingMode: "environment" },
        { facingMode: "user" },
        true // Any available camera
    ];

    let currentTry = 0;

    const tryStart = (cameraConfig) => {
        // Clear previous reader content
        document.getElementById('reader').innerHTML = '';

        html5QrCode.start(
            cameraConfig,
            config,
            (decodedText) => {
                handleBarcodeScan(decodedText);
                showNotification('Product Scanned!', 'success');
                // Optional: Stop after scan? User might want to scan multiple. 
                // Let's keep it open but provide feedback.
            },
            (errorMessage) => { }
        ).then(() => {
            scannerActive = true;
            console.log('Scanner started successfully');
        }).catch(err => {
            console.error('Camera Error:', err);
            currentTry++;
            if (currentTry < cameras.length) {
                tryStart(cameras[currentTry]);
            } else {
                showNotification(`Could not access camera: ${err.message}`, 'error');
                document.getElementById('scannerModal').classList.remove('active');
            }
        });
    };

    tryStart(cameras[currentTry]);
}

function stopCamera() {
    if (html5QrCode && scannerActive) {
        html5QrCode.stop().then(() => {
            scannerActive = false;
        }).catch(err => console.error(err));
    }
}

function handleBarcodeScan(barcode) {
    const modal = document.querySelector('.scanner-modal');
    if (!modal) return;

    // 1. Find product in inventory (Search both SKU and Barcode fields)
    const product = products.find(p =>
        (p.sku && p.sku.toString().toLowerCase() === barcode.toString().toLowerCase()) ||
        (p.barcode && p.barcode.toString().toLowerCase() === barcode.toString().toLowerCase())
    );

    if (!product) {
        showNotification(`Product with barcode ${barcode} not found`, 'error');
        modal.classList.add('error');
        setTimeout(() => modal.classList.remove('error'), 800);
        return;
    }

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
        // Increment quantity
        const qtyInput = existingRow.querySelector('.item-qty');
        qtyInput.value = parseInt(qtyInput.value) + 1;
        existingRow.classList.add('row-highlight');
        setTimeout(() => existingRow.classList.remove('row-highlight'), 1000);
    } else {
        // Add new row
        const rowId = addNewItemRow();
        const row = document.getElementById(`row-${rowId}`);
        const select = row.querySelector('.item-select');
        select.value = product.sku;
        row.querySelector('.item-price').value = product.price || 0;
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
    const n = document.getElementById('notification');
    n.textContent = msg;
    n.className = `notification show ${type}`;
    // Add custom colors for types
    if (type === 'error') {
        n.style.borderLeft = '4px solid #ef4444';
    } else {
        n.style.borderLeft = '4px solid #10b981';
    }
    setTimeout(() => n.classList.remove('show'), 3000);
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
                    <h2>SZA GLOBAL - RETAIL</h2>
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
        printWindow.document.close();

    } catch (error) {
        console.error('Print error:', error);
        showNotification('Failed to load invoice for printing: ' + error.message, 'error');
    }
}
