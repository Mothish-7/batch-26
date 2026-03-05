/**
 * stock-adjust.js — Stock Adjustment Controller
 */

let allProducts = [];
let filteredProducts = [];
let selectedProduct = null;
let adjustType = 'add';   // 'add' | 'subtract' | 'set'
let saleType = 'Retail'; // 'Retail' | 'Wholesale'

// ── Init ────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
    const session = JSON.parse(sessionStorage.getItem('ims_session') || '{}');
    if (!session.adminEmail) {
        window.location.href = '../Login/login.html';
        return;
    }

    initSidebar();
    loadProducts();
    setupFilters();

    document.getElementById('modalClose').onclick = closeModal;
    document.getElementById('adjustModal').addEventListener('click', (e) => {
        if (e.target === document.getElementById('adjustModal')) closeModal();
    });
});

async function initSidebar() {
    try {
        const res = await fetch('../Shared/sidebar.html');
        const html = await res.text();
        document.getElementById('sidebarPlaceholder').innerHTML = html;
        const script = document.createElement('script');
        script.src = '../Shared/sidebar.js';
        script.onload = () => {
            if (window.adminSidebar) window.adminSidebar.setActivePage('stock-adjust.html');
        };
        document.body.appendChild(script);
    } catch (e) { console.error('Sidebar error', e); }
}

// ── Data ─────────────────────────────────────────────────────────────────────

async function loadProducts() {
    try {
        const res = await fetch('../../backend/adjust_stock.php');
        const data = await res.json();
        if (data.error) throw new Error(data.error);
        allProducts = data;
        buildCategoryFilter();
        applyFilters();
        updateSummary();
    } catch (e) {
        showNotification('Failed to load products: ' + e.message, 'error');
    }
}

function buildCategoryFilter() {
    const sel = document.getElementById('categoryFilter');
    const cats = [...new Set(allProducts.map(p => p.category || 'Other'))].sort();
    sel.innerHTML = '<option value="">All Categories</option>';
    cats.forEach(c => sel.innerHTML += `<option value="${c}">${c}</option>`);
}

function setupFilters() {
    document.getElementById('searchInput').addEventListener('input', applyFilters);
    document.getElementById('categoryFilter').addEventListener('change', applyFilters);
    document.getElementById('stockFilter').addEventListener('change', applyFilters);
}

function applyFilters() {
    const search = document.getElementById('searchInput').value.toLowerCase().trim();
    const category = document.getElementById('categoryFilter').value;
    const stockVal = document.getElementById('stockFilter').value;

    filteredProducts = allProducts.filter(p => {
        const matchSearch = !search ||
            p.name.toLowerCase().includes(search) ||
            p.sku.toLowerCase().includes(search) ||
            (p.category || '').toLowerCase().includes(search);

        const matchCat = !category || (p.category || 'Other') === category;

        const qty = parseInt(p.quantity) || 0;
        const min = parseInt(p.min_stock) || 10;
        let stockStatus = 'in_stock';
        if (qty === 0) stockStatus = 'out_stock';
        else if (qty <= min) stockStatus = 'low_stock';
        const matchStock = !stockVal || stockStatus === stockVal;

        return matchSearch && matchCat && matchStock;
    });

    renderTable();
}

function updateSummary() {
    let inStock = 0, lowStock = 0, outStock = 0;
    allProducts.forEach(p => {
        const qty = parseInt(p.quantity) || 0;
        const min = parseInt(p.min_stock) || 10;
        if (qty === 0) outStock++;
        else if (qty <= min) lowStock++;
        else inStock++;
    });
    document.getElementById('totalProducts').textContent = allProducts.length;
    document.getElementById('totalInStock').textContent = inStock;
    document.getElementById('totalLowStock').textContent = lowStock;
    document.getElementById('totalOutStock').textContent = outStock;
}

// ── Render ───────────────────────────────────────────────────────────────────

function renderTable() {
    const tbody = document.getElementById('productsTbody');

    if (filteredProducts.length === 0) {
        tbody.innerHTML = `
            <tr><td colspan="9" style="text-align:center;padding:50px;">
                <div class="empty-state">
                    <i class="fas fa-box-open"></i>
                    <p>No products match your filters</p>
                </div>
            </td></tr>`;
        return;
    }

    tbody.innerHTML = filteredProducts.map(p => {
        const qty = parseInt(p.quantity) || 0;
        const min = parseInt(p.min_stock) || 10;
        let badgeClass = 'stock-in', badgeText = 'In Stock';
        if (qty === 0) { badgeClass = 'stock-out'; badgeText = 'Out of Stock'; }
        else if (qty <= min) { badgeClass = 'stock-low'; badgeText = 'Low Stock'; }

        return `
        <tr>
            <td><strong>${p.name}</strong></td>
            <td><span class="sku-badge">${p.sku}</span></td>
            <td>${p.category || 'Other'}</td>
            <td>${formatCurrency(p.price)}</td>
            <td>${formatCurrency(p.wholesale_price || 0)}</td>
            <td><span class="qty-display">${qty}</span></td>
            <td style="color:#94a3b8">${min}</td>
            <td><span class="stock-badge ${badgeClass}">
                <i class="fas fa-circle" style="font-size:0.45rem"></i> ${badgeText}
            </span></td>
            <td>
                <button class="btn-adjust" onclick="openModal(${p.id})">
                    <i class="fas fa-pen"></i> Adjust
                </button>
            </td>
        </tr>`;
    }).join('');
}

// ── Modal ─────────────────────────────────────────────────────────────────────

function openModal(productId) {
    selectedProduct = allProducts.find(p => p.id == productId);
    if (!selectedProduct) return;

    // Populate modal product info
    document.getElementById('mpName').textContent = selectedProduct.name;
    document.getElementById('mpMeta').textContent =
        `SKU: ${selectedProduct.sku} | Min Wholesale Qty: ${selectedProduct.minimum_wholesale_qty || 1}`;
    document.getElementById('mpCurrentQty').textContent = `Current Stock: ${selectedProduct.quantity}`;

    // Reset controls
    setAdjustType('add');
    setSaleType('Retail');
    document.getElementById('adjustAmount').value = 0;
    document.getElementById('adjustReason').value = '';
    updatePreview();

    document.getElementById('adjustModal').classList.add('active');
    document.getElementById('adjustAmount').focus();
}

function closeModal() {
    document.getElementById('adjustModal').classList.remove('active');
    selectedProduct = null;
}

// ── Controls ──────────────────────────────────────────────────────────────────

window.setAdjustType = function (type) {
    adjustType = type;
    document.getElementById('optAdd').className = 'adjust-opt' + (type === 'add' ? ' active-add' : '');
    document.getElementById('optSubtract').className = 'adjust-opt' + (type === 'subtract' ? ' active-subtract' : '');
    document.getElementById('optSet').className = 'adjust-opt' + (type === 'set' ? ' active-set' : '');

    const labels = { add: 'Quantity to Add', subtract: 'Quantity to Remove', set: 'Set Stock to Exact Value' };
    document.getElementById('amountLabel').textContent = labels[type];
    updatePreview();
};

window.setSaleType = function (type) {
    saleType = type;
    const tabR = document.getElementById('tabRetail');
    const tabW = document.getElementById('tabWholesale');
    tabR.className = 'sale-tab' + (type === 'Retail' ? ' active-tab-retail' : '');
    tabW.className = 'sale-tab' + (type === 'Wholesale' ? ' active-tab-wholesale' : '');
};

window.updatePreview = function () {
    if (!selectedProduct) return;
    const currentQty = parseInt(selectedProduct.quantity) || 0;
    const amount = parseInt(document.getElementById('adjustAmount').value) || 0;
    let newQty = currentQty;

    if (adjustType === 'add') newQty = currentQty + amount;
    else if (adjustType === 'subtract') newQty = Math.max(0, currentQty - amount);
    else if (adjustType === 'set') newQty = amount;

    const colorClass = adjustType === 'add' ? 'add-color' : (adjustType === 'subtract' ? 'subtract-color' : 'set-color');
    document.getElementById('previewOld').textContent = currentQty;
    document.getElementById('previewNew').textContent = newQty;
    document.getElementById('previewNew').className = `new-val ${colorClass}`;
};

// ── Submit ────────────────────────────────────────────────────────────────────

window.submitAdjustment = async function () {
    if (!selectedProduct) return;

    const amount = parseInt(document.getElementById('adjustAmount').value) || 0;
    const reason = document.getElementById('adjustReason').value.trim();

    if (adjustType !== 'set' && amount <= 0) {
        showNotification('Please enter an amount greater than 0', 'error');
        return;
    }
    if (adjustType === 'set' && amount < 0) {
        showNotification('Quantity cannot be negative', 'error');
        return;
    }

    const btn = document.getElementById('btnSubmitAdj');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving…';

    try {
        const res = await fetch('../../backend/adjust_stock.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                product_id: selectedProduct.id,
                adjust_type: adjustType,
                sale_type: saleType,
                amount: amount,
                reason: reason
            })
        });
        const result = await res.json();

        if (result.success) {
            // Update local state immediately (no full reload needed)
            const idx = allProducts.findIndex(p => p.id == selectedProduct.id);
            if (idx !== -1) allProducts[idx].quantity = result.new_qty;

            const action = adjustType === 'add' ? 'Added' : (adjustType === 'subtract' ? 'Removed' : 'Set to');
            showNotification(
                `✓ ${result.product_name}: ${action} ${amount} → New stock: ${result.new_qty}`,
                'success'
            );
            closeModal();
            applyFilters();
            updateSummary();
        } else {
            showNotification(result.error || 'Failed to adjust stock', 'error');
        }
    } catch (e) {
        showNotification('Server error: ' + e.message, 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fas fa-check"></i> Apply Adjustment';
    }
};

// ── Notification ──────────────────────────────────────────────────────────────

function showNotification(msg, type = 'success') {
    const n = document.getElementById('notification');
    n.className = `notification show ${type}`;
    n.innerHTML = `<i class="fas fa-${type === 'success' ? 'check-circle' : 'exclamation-circle'}"></i> ${msg}`;
    clearTimeout(window._notifTimer);
    window._notifTimer = setTimeout(() => n.classList.remove('show'), 4000);
}
