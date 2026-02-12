/**
 * PURCHASE-ORDERS.JS - Purchase Order System Controller
 */

// ==================== STATE ====================
let purchaseOrders = [];
let products = [];
let suppliers = [];
let currentAdmin = null;

// ==================== INITIALIZATION ====================
document.addEventListener('DOMContentLoaded', () => {
    const session = JSON.parse(sessionStorage.getItem('ims_session') || '{}');
    if (!session.adminEmail) {
        window.location.href = '../Login/login.html';
        return;
    }
    currentAdmin = session.adminEmail;

    loadData();
    setupEventListeners();
    renderOrders();
    updateStats();
    populateDropdowns();
});

async function loadData() {
    try {
        // Load POs
        const poResponse = await fetch('../../backend/purchase_orders.php');
        const poData = await poResponse.json();
        if (poData.error) {
            if (poData.error === 'Unauthorized') {
                window.location.href = '../Login/login.html'; return;
            }
            throw new Error(poData.error);
        }
        purchaseOrders = poData;

        // Load Products
        const prodResponse = await fetch('../../backend/products.php');
        const prodData = await prodResponse.json();
        products = prodData.error ? [] : prodData;

        // Load Suppliers
        const suppResponse = await fetch('../../backend/suppliers.php');
        const suppData = await suppResponse.json();
        suppliers = suppData.error ? [] : suppData;

        renderOrders();
        updateStats();
        populateDropdowns();
    } catch (error) {
        console.error('Error loading data:', error);
        showNotification('Failed to load data', 'error');
    }
}

function saveData() {
    // No longer needed for backend sync, but kept empty to prevent errors if called
}

// ==================== UI RENDERING ====================

function renderOrders(filter = '') {
    const tableBody = document.getElementById('poTableBody');
    if (!tableBody) return;

    tableBody.innerHTML = '';

    const filtered = purchaseOrders.filter(po =>
        (po.po_id || '').toLowerCase().includes(filter.toLowerCase()) ||
        (po.supplier_name || '').toLowerCase().includes(filter.toLowerCase())
    );

    if (filtered.length === 0) {
        tableBody.innerHTML = `<tr><td colspan="7" style="text-align: center; padding: 3rem; color: #a0aec0;">No purchase orders found</td></tr>`;
        return;
    }

    filtered.forEach(po => {
        const row = document.createElement('tr');
        const statusClass = po.status.toLowerCase();
        // Use backend fields (po_id, order_date, etc.)
        // Note: Backend returns 'po_id', 'total_amount', 'supplier_name'
        // We'll map them or access directly

        const displayId = po.po_id || po.orderId;
        const displaySupplier = po.supplier_name || po.supplierName || 'Unknown';
        const displayTotal = po.total_amount || po.totalAmount;
        const displayDate = po.order_date || po.orderDate;
        const displayDelivery = po.delivery_date || po.deliveryDate;
        const itemCount = po.items ? po.items.length : 0;

        row.innerHTML = `
            <td><strong>#${displayId}</strong></td>
            <td>${displaySupplier}</td>
            <td>${itemCount} Items</td>
            <td><strong>${formatCurrency(displayTotal)}</strong></td>
            <td>${displayDate}</td>
            <td>${displayDelivery}</td>
            <td>
                <span class="status-badge ${statusClass}">
                    <i class="fas fa-circle status-icon"></i>
                    ${po.status}
                </span>
            </td>
            <td>
                ${po.status === 'Pending' ?
                `<button class="btn-received" onclick="markAsReceived('${po.id}')">
                        Mark as Received
                    </button>` :
                `<span style="color: #48bb78; font-weight: 600;">Completed</span>`
            }
            </td>
        `;
        tableBody.appendChild(row);
    });
}

function updateStats() {
    const total = purchaseOrders.length;
    const completed = purchaseOrders.filter(po => po.status === 'Completed').length;
    const pending = total - completed;
    const totalAmount = purchaseOrders.reduce((sum, po) => sum + (parseFloat(po.total_amount) || 0), 0);

    document.getElementById('totalPOs').textContent = total;
    document.getElementById('completedPOs').textContent = completed;
    document.getElementById('pendingPOs').textContent = pending;
    document.getElementById('totalPOAmount').textContent = formatCurrency(totalAmount);
}

// ==================== ORDER LIFECYCLE ====================

window.markAsReceived = function (id) {
    console.log('🔄 Marking PO as received. ID:', id);
    // Use low-equality (==) to handle string/number comparison
    const index = purchaseOrders.findIndex(po => po.id == id);

    if (index === -1) {
        console.error('❌ PO not found in local state for ID:', id);
        showNotification('Error: Order not found in list', 'error');
        return;
    }

    if (confirm('Are you sure you want to mark this order as received? This will update your inventory levels.')) {
        const po = purchaseOrders[index];
        console.log('📡 Sending update for PO ID:', po.id);

        fetch('../../backend/purchase_orders.php', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                id: po.id,
                status: 'Completed'
            })
        })
            .then(res => res.json())
            .then(data => {
                if (data.success) {
                    purchaseOrders[index].status = 'Completed';
                    renderOrders();
                    updateStats();
                    showNotification('Order completed and stock updated!', 'success');
                } else {
                    throw new Error(data.error || 'Failed to update order');
                }
            })
            .catch(err => showNotification(err.message, 'error'));
    }
}

function updateInventoryStock(items) {
    const prodKey = `ims_products_${currentAdmin}`;
    let productData = JSON.parse(localStorage.getItem(prodKey) || '[]');

    items.forEach(item => {
        const pIdx = productData.findIndex(p => p.sku === item.sku);
        if (pIdx !== -1) {
            productData[pIdx].quantity = (parseInt(productData[pIdx].quantity) || 0) + parseInt(item.quantity);
        }
    });

    localStorage.setItem(prodKey, JSON.stringify(productData));
}

// ==================== MODAL LOGIC ====================

function populateDropdowns() {
    const suppSelect = document.getElementById('supplierSelect');
    suppSelect.innerHTML = '<option value="">Select a supplier</option>';

    suppliers.forEach(s => {
        // Backend returns 'company_name', 'status'
        if (s.status === 'Active') {
            const opt = document.createElement('option');
            opt.value = s.id;
            opt.textContent = s.company_name; // Backend field
            suppSelect.appendChild(opt);
        }
    });
}

function createItemRow() {
    const container = document.getElementById('itemsContainer');
    const rowId = Date.now();
    const row = document.createElement('div');
    row.className = 'item-row';
    row.id = `row-${rowId}`;

    row.innerHTML = `
        <div class="form-group">
            <label>Product</label>
            <select class="item-product" onchange="handleProductChange(${rowId})" required>
                <option value="">Select Product</option>
                ${products.map(p => `<option value="${p.sku}">${p.name} (${p.sku})</option>`).join('')}
            </select>
        </div>
        <div class="form-group">
            <label>Quantity</label>
            <input type="number" class="item-qty" value="1" min="1" oninput="calculateTotals()" required>
        </div>
        <div class="form-group">
            <label>Unit Price</label>
            <input type="number" class="item-price" value="0" min="0" oninput="calculateTotals()" required>
        </div>
        <div class="form-group">
            <label>Subtotal</label>
            <input type="text" class="item-subtotal" value="0.00" readonly>
        </div>
        <button type="button" class="btn-remove-item" onclick="removeItemRow(${rowId})">
            <i class="fas fa-times"></i>
        </button>
    `;

    container.appendChild(row);
    calculateTotals();
}

window.handleProductChange = function (rowId) {
    const row = document.getElementById(`row-${rowId}`);
    const sku = row.querySelector('.item-product').value;
    const product = products.find(p => p.sku === sku);

    if (product) {
        row.querySelector('.item-price').value = product.price || 0;
    }
    calculateTotals();
}

window.removeItemRow = function (rowId) {
    const row = document.getElementById(`row-${rowId}`);
    if (row) row.remove();
    calculateTotals();
}

window.calculateTotals = function () {
    let totalItems = 0;
    let totalAmount = 0;

    document.querySelectorAll('.item-row').forEach(row => {
        const qty = parseInt(row.querySelector('.item-qty').value) || 0;
        const price = parseFloat(row.querySelector('.item-price').value) || 0;
        const subtotal = qty * price;

        row.querySelector('.item-subtotal').value = formatCurrency(subtotal);
        totalItems += qty;
        totalAmount += subtotal;
    });

    document.getElementById('summaryTotalItems').textContent = totalItems;
    document.getElementById('summaryTotalAmount').textContent = formatCurrency(totalAmount);
}

// ==================== EVENT LISTENERS ====================

function setupEventListeners() {
    const modal = document.getElementById('poModal');
    const openBtn = document.getElementById('openCreatePOModal');
    const closeBtn = document.getElementById('closeModal');
    const cancelBtn = document.getElementById('cancelModal');
    const addItemBtn = document.getElementById('addItemRow');
    const form = document.getElementById('poForm');
    const search = document.getElementById('poSearch');

    openBtn.onclick = () => {
        form.reset();
        document.getElementById('itemsContainer').innerHTML = '';
        document.getElementById('deliveryDate').valueAsDate = new Date(Date.now() + 86400000 * 7); // Default 1 week
        createItemRow();
        modal.classList.add('open');
    }

    [closeBtn, cancelBtn].forEach(b => b.onclick = () => modal.classList.remove('open'));

    addItemBtn.onclick = createItemRow;

    form.onsubmit = (e) => {
        e.preventDefault();

        const supplierId = document.getElementById('supplierSelect').value;
        const deliveryDate = document.getElementById('deliveryDate').value;

        const items = [];
        let totalAmount = 0;

        document.querySelectorAll('.item-row').forEach(row => {
            const sku = row.querySelector('.item-product').value;
            const quantity = parseInt(row.querySelector('.item-qty').value);
            const price = parseFloat(row.querySelector('.item-price').value);

            if (sku && quantity > 0) {
                items.push({ sku, quantity, price });
                totalAmount += (quantity * price);
            }
        });

        if (items.length === 0) {
            alert('Please add at least one valid item.');
            return;
        }

        const payload = {
            supplierId,
            orderDate: new Date().toISOString().split('T')[0],
            deliveryDate,
            items,
            totalAmount
        };

        fetch('../../backend/purchase_orders.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        })
            .then(res => res.json())
            .then(data => {
                if (data.success) {
                    showNotification('Purchase order created successfully!', 'success');
                    modal.classList.remove('open');
                    loadData(); // Reload to get new ID and data
                } else {
                    throw new Error(data.error || 'Failed to create PO');
                }
            })
            .catch(err => showNotification(err.message, 'error'));
    }

    search.oninput = (e) => renderOrders(e.target.value);
}

// ==================== HELPERS ====================

// function formatCurrency(num) {
//     return new Intl.NumberFormat('en-IN', {
//         style: 'currency',
//         currency: 'INR',
//         minimumFractionDigits: 2
//     }).format(num || 0);
// }

function logActivity(type, title, po) {
    try {
        const activity = {
            type: type,
            title: title,
            description: `${title} - Total: ${formatCurrency(po.totalAmount)}`,
            timestamp: new Date().toISOString(),
            orderId: po.orderId
        };

        const storageKey = `ims_activities_${currentAdmin}`;
        const activities = JSON.parse(localStorage.getItem(storageKey) || '[]');

        activities.unshift(activity);
        if (activities.length > 100) activities.pop();

        localStorage.setItem(storageKey, JSON.stringify(activities));
    } catch (error) {
        console.error('Error logging activity:', error);
    }
}

function showNotification(msg, type) {
    const n = document.getElementById('notification');
    n.textContent = msg;
    n.className = `notification show ${type}`;
    setTimeout(() => n.classList.remove('show'), 3000);
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
