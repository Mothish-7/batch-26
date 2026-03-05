/**
 * PRICE-MANAGEMENT.JS - Advanced Pricing Controller
 */

document.addEventListener('DOMContentLoaded', function () {
    console.log('💰 Price Management initializing...');
    initializePriceManagement();
});

let allProducts = [];
let priceHistory = [];

async function initializePriceManagement() {
    setupTabs();
    setupCalculators();
    await loadInitialData();
    setupFilters();
    loadCategories();
}

async function getCSRFToken() {
    try {
        const response = await fetch('../../backend/get_csrf.php');
        const data = await response.json();
        return data.csrf_token;
    } catch (e) {
        console.error('Failed to get CSRF token', e);
        return null;
    }
}



function setupTabs() {
    const tabs = document.querySelectorAll('.tab-btn');
    tabs.forEach(btn => {
        btn.addEventListener('click', () => {
            tabs.forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

            btn.classList.add('active');
            document.getElementById(`${btn.dataset.tab}-tab`).classList.add('active');

            // Refresh data based on tab
            if (btn.dataset.tab === 'history') loadPriceHistory();
        });
    });
}

async function loadInitialData() {
    try {
        const response = await fetch('../../backend/products.php');
        const data = await response.json();

        if (Array.isArray(data)) {
            allProducts = data;
            renderPriceCards(allProducts);
            updateStats(allProducts);
        }
    } catch (e) {
        console.error('Error loading products:', e);
    }
}

function renderPriceCards(products) {
    const grid = document.getElementById('priceCardsGrid');
    if (!grid) return;

    if (products.length === 0) {
        grid.innerHTML = '<div class="empty-state">No products found.</div>';
        return;
    }

    grid.innerHTML = products.map(p => {
        const retailProfit = parseFloat(p.retail_profit_percent || 0).toFixed(1);
        return `
        <div class="price-card">
            <div class="price-card-header">
                <h4>${p.name}</h4>
                <span class="sku-tag">${p.sku}</span>
            </div>
            <span class="product-cat">${p.category}</span>
            
            <div class="price-stats">
                <div class="stat-item">
                    <span class="stat-label">Retail Price</span>
                    <span class="stat-value retail">${window.formatCurrency(p.price)}</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Wholesale</span>
                    <span class="stat-value wholesale">${window.formatCurrency(p.wholesale_price)}</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Cost Price</span>
                    <span class="stat-value">${window.formatCurrency(p.cost_price || 0)}</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Tax %</span>
                    <span class="stat-value">${p.tax_percent || 0}%</span>
                </div>
                <div class="stat-item">
                    <span class="stat-label">Retail Margin</span>
                    <span class="margin-chip ${retailProfit > 30 ? 'high' : 'mid'}">
                        ${retailProfit}%
                    </span>
                </div>
            </div>

            <div class="price-card-footer">
                <div class="min-qty">Min: ${p.min_wholesale_qty} units</div>
                <button class="btn-edit-price" onclick="openPriceModal(${p.id})">
                    <i class="fas fa-edit"></i> Edit Prices
                </button>
            </div>
        </div>
    `}).join('');
}

function openPriceModal(productId) {
    const p = allProducts.find(prod => prod.id == productId);
    if (!p) return;

    document.getElementById('modalProductId').value = p.id;
    document.getElementById('modalProductName').textContent = p.name;
    document.getElementById('modalProductSKU').textContent = p.sku;
    document.getElementById('modalCostPrice').value = p.cost_price || 0;
    document.getElementById('modalRetailMargin').value = p.retail_profit_percent || 0;
    document.getElementById('modalWholesaleMargin').value = p.wholesale_profit_percent || 0;
    document.getElementById('modalTaxPercent').value = p.tax_percent || 0;
    document.getElementById('modalEffectiveDate').value = p.price_effective_from || '';
    document.getElementById('modalIncludesTax').checked = !!parseInt(p.price_includes_tax);

    // Clear manual overrides when opening
    document.getElementById('manualRetailPrice').value = '';
    document.getElementById('manualWholesalePrice').value = '';

    updateModalPreviews();
    document.getElementById('priceModal').style.display = 'flex';
}

function setupCalculators() {
    const cost = document.getElementById('modalCostPrice');
    const retailMargin = document.getElementById('modalRetailMargin');
    const wholesaleMargin = document.getElementById('modalWholesaleMargin');
    const manualRetail = document.getElementById('manualRetailPrice');
    const manualWholesale = document.getElementById('manualWholesalePrice');

    const updateFromMargin = () => {
        const costVal = parseFloat(cost.value) || 0;
        const rMargin = parseFloat(retailMargin.value) || 0;
        const wMargin = parseFloat(wholesaleMargin.value) || 0;

        manualRetail.value = (costVal * (1 + (rMargin / 100))).toFixed(2);
        manualWholesale.value = (costVal * (1 + (wMargin / 100))).toFixed(2);
        updateModalPreviews();
    };

    const updateFromManual = (type) => {
        const costVal = parseFloat(cost.value) || 0;
        if (costVal <= 0) return;

        if (type === 'retail') {
            const price = parseFloat(manualRetail.value) || 0;
            retailMargin.value = (((price - costVal) / costVal) * 100).toFixed(1);
        } else {
            const price = parseFloat(manualWholesale.value) || 0;
            wholesaleMargin.value = (((price - costVal) / costVal) * 100).toFixed(1);
        }
        updateModalPreviews();
    };

    cost.addEventListener('input', updateFromMargin);
    retailMargin.addEventListener('input', updateFromMargin);
    wholesaleMargin.addEventListener('input', updateFromMargin);

    manualRetail.addEventListener('input', () => updateFromManual('retail'));
    manualWholesale.addEventListener('input', () => updateFromManual('wholesale'));

    // Export Logic
    document.getElementById('exportPriceList').onclick = () => {
        window.location.href = '../../backend/products.php?action=export';
    };

    // Refresh Logic
    document.getElementById('refreshBtn').onclick = () => loadInitialData();

    // Form Submit
    document.getElementById('priceUpdateForm').addEventListener('submit', handlePriceUpdate);
    document.getElementById('cancelPriceUpdate').onclick = () => document.getElementById('priceModal').style.display = 'none';
    document.getElementById('closePriceModal').onclick = () => document.getElementById('priceModal').style.display = 'none';
}

function updateModalPreviews() {
    const manualRetail = parseFloat(document.getElementById('manualRetailPrice').value) || 0;
    const manualWholesale = parseFloat(document.getElementById('manualWholesalePrice').value) || 0;

    document.getElementById('calcRetailPrice').textContent = window.formatCurrency(manualRetail.toFixed(2));
    document.getElementById('calcWholesalePrice').textContent = window.formatCurrency(manualWholesale.toFixed(2));
}

async function handlePriceUpdate(e) {
    e.preventDefault();

    const id = document.getElementById('modalProductId').value;
    const cost = parseFloat(document.getElementById('modalCostPrice').value);
    const retail = parseFloat(document.getElementById('manualRetailPrice').value);
    const wholesale = parseFloat(document.getElementById('manualWholesalePrice').value);
    const taxPercent = parseFloat(document.getElementById('modalTaxPercent').value);
    const effectiveFrom = document.getElementById('modalEffectiveDate').value;
    const includesTax = document.getElementById('modalIncludesTax').checked ? 1 : 0;

    const csrfToken = await getCSRFToken();
    if (!csrfToken) {
        showNotification('Security token missing. Please refresh.', 'error');
        return;
    }

    const updateData = {
        id,
        cost_price: cost,
        price: retail,
        wholesale_price: wholesale,
        tax_percent: taxPercent,
        price_effective_from: effectiveFrom || null,
        price_includes_tax: includesTax,
        change_reason: 'Manual edit from Price Management UI'
    };

    try {
        const response = await fetch('../../backend/products.php', {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRF-TOKEN': csrfToken
            },
            body: JSON.stringify(updateData)
        });

        const res = await response.json();
        if (res.success) {
            showNotification('Prices updated successfully and snapshot history logged.', 'success');
            document.getElementById('priceModal').style.display = 'none';
            await loadInitialData();
            if (document.querySelector('.tab-btn[data-tab="history"]').classList.contains('active')) {
                loadPriceHistory();
            }
        } else {
            showNotification(res.error || 'Update failed', 'error');
        }
    } catch (e) {
        console.error('Update failed:', e);
        showNotification('Network error occurred.', 'error');
    }
}


async function loadCategories() {
    try {
        const response = await fetch('../../backend/get_categories.php');
        const data = await response.json();
        const sel = document.getElementById('bulkCategory');
        if (sel && Array.isArray(data)) {
            sel.innerHTML = '<option value="">Select Category</option>' +
                data.map(c => `<option value="${c}">${c}</option>`).join('');
        }
    } catch (e) { console.error('Error loading categories:', e); }
}

// --- Bulk & Special Controls ---
if (document.getElementById('addTierBtn')) {
    document.getElementById('addTierBtn').onclick = () => {
        const container = document.getElementById('discountTiers');
        const tier = document.createElement('div');
        tier.className = 'tier-item';
        tier.style.display = 'flex';
        tier.style.gap = '10px';
        tier.style.marginTop = '10px';
        tier.innerHTML = `
            <div class="form-group" style="flex:1">
                <input type="number" name="qty[]" placeholder="Min Qty (e.g. 50)" min="1" required style="width:100%; padding:8px; border:1px solid #e2e8f0; border-radius:6px;">
            </div>
            <div class="form-group" style="flex:1">
                <input type="number" name="discount[]" placeholder="Discount %" min="0" max="100" step="0.1" required style="width:100%; padding:8px; border:1px solid #e2e8f0; border-radius:6px;">
            </div>
            <button type="button" class="btn-remove-tier" style="background:#fee2e2; color:#ef4444; border:none; border-radius:6px; padding:0 12px; cursor:pointer;"><i class="fas fa-times"></i></button>
        `;
        container.appendChild(tier);
        tier.querySelector('.btn-remove-tier').onclick = () => tier.remove();
    };
}

// Bulk form handling
if (document.getElementById('bulkRuleForm')) {
    document.getElementById('bulkTarget').onchange = (e) => {
        document.getElementById('bulkCatGroup').style.display = e.target.value === 'category' ? 'block' : 'none';
    };

    document.getElementById('bulkRuleForm').onsubmit = handleBulkUpdate;
}

async function handleBulkUpdate(e) {
    e.preventDefault();
    const target = document.getElementById('bulkTarget').value;
    const category = document.getElementById('bulkCategory').value;
    const qtys = Array.from(document.getElementsByName('qty[]')).map(i => parseInt(i.value));
    const discounts = Array.from(document.getElementsByName('discount[]')).map(i => parseFloat(i.value));

    const tiers = qtys.map((q, idx) => ({ min_qty: q, discount: discounts[idx] }));
    const csrfToken = await getCSRFToken();

    // Fetch products to update
    const targets = target === 'all' ? allProducts : allProducts.filter(p => p.category === category);

    if (targets.length === 0) {
        showNotification('No products selected for bulk rules', 'error');
        return;
    }

    try {
        let successCount = 0;
        for (const p of targets) {
            const response = await fetch('../../backend/pricing_rules.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
                body: JSON.stringify({ type: 'bulk', product_id: p.id, tiers })
            });
            const res = await response.json();
            if (res.success) successCount++;
        }
        showNotification(`Rules applied to ${successCount} products`, 'success');
    } catch (e) {
        showNotification('Error applying bulk rules', 'error');
    }
}

// Special Pricing logic
async function loadSpecialPricing() {
    const list = document.getElementById('specialPricingList');
    if (!list) return;
    try {
        const response = await fetch('../../backend/pricing_rules.php?type=special');
        const data = await response.json();
        if (data.length > 0) {
            list.innerHTML = data.map(s => `
                <div class="special-price-item" style="display:flex; justify-content:space-between; align-items:center; background:white; padding:12px; border-radius:8px; margin-bottom:10px; border:1px solid #edf2f7;">
                    <div>
                        <strong>${s.customer_name}</strong> → <strong>${s.product_name}</strong>
                        <div style="font-size:0.85rem; color:#64748b;">
                            Override: ${s.special_price ? window.formatCurrency(s.special_price) : s.special_discount + '% Discount'}
                        </div>
                    </div>
                    <button class="btn-delete" onclick="deleteSpecialPrice(${s.id})" style="color:#ef4444; background:none; border:none; cursor:pointer;"><i class="fas fa-trash"></i></button>
                </div>
            `).join('');
        } else {
            list.innerHTML = '<div class="empty-state">No special pricing rules yet.</div>';
        }
    } catch (e) { console.error(e); }
}

window.deleteSpecialPrice = async (id) => {
    if (!confirm('Delete this special price?')) return;
    const csrfToken = await getCSRFToken();
    try {
        const response = await fetch(`../../backend/pricing_rules.php?type=special&id=${id}`, {
            method: 'DELETE',
            headers: { 'X-CSRF-TOKEN': csrfToken }
        });
        if ((await response.json()).success) {
            showNotification('Deleted', 'success');
            loadSpecialPricing();
        }
    } catch (e) { showNotification('Delete failed', 'error'); }
};

// Initial calls for tabs
document.addEventListener('click', (e) => {
    if (e.target.closest('.tab-btn[data-tab="special"]')) loadSpecialPricing();
});

// Special pricing modal handlers
if (document.getElementById('addSpecialPriceBtn')) {
    document.getElementById('addSpecialPriceBtn').onclick = () => {
        openSpecialModal();
    };
}

async function openSpecialModal() {
    const custSel = document.getElementById('specialCustomer');
    const prodSel = document.getElementById('specialProduct');

    document.getElementById('specialPriceModal').style.display = 'flex';

    // Load customers
    try {
        const resp = await fetch('../../backend/get_customers.php');
        const customers = await resp.json();
        custSel.innerHTML = '<option value="">Select Customer</option>' +
            customers.map(c => `<option value="${c.id}">${c.name} (${c.type})</option>`).join('');
    } catch (e) { console.error('Error loading customers'); }

    // Load products
    prodSel.innerHTML = '<option value="">Select Product</option>' +
        allProducts.map(p => `<option value="${p.id}">${p.name} (${p.sku})</option>`).join('');
}

document.getElementById('closeSpecialModal').onclick = () => document.getElementById('specialPriceModal').style.display = 'none';
document.getElementById('cancelSpecialPrice').onclick = () => document.getElementById('specialPriceModal').style.display = 'none';

document.getElementById('specialPriceForm').onsubmit = async (e) => {
    e.preventDefault();
    const data = {
        type: 'special',
        customer_id: document.getElementById('specialCustomer').value,
        product_id: document.getElementById('specialProduct').value,
        special_price: document.getElementById('specialFixedPrice').value || null,
        special_discount: document.getElementById('specialDiscountPercent').value || 0
    };

    const csrfToken = await getCSRFToken();
    try {
        const response = await fetch('../../backend/pricing_rules.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
            body: JSON.stringify(data)
        });
        if ((await response.json()).success) {
            showNotification('Special pricing saved', 'success');
            document.getElementById('specialPriceModal').style.display = 'none';
            loadSpecialPricing();
        }
    } catch (e) { showNotification('Save failed', 'error'); }
};



function setupFilters() {
    const search = document.getElementById('productSearch');
    if (search) {
        search.addEventListener('input', (e) => {
            const query = e.target.value.toLowerCase();
            const filtered = allProducts.filter(p =>
                p.name.toLowerCase().includes(query) || p.sku.toLowerCase().includes(query)
            );
            renderPriceCards(filtered);
        });
    }
}

function showNotification(msg, type) {
    const toast = document.createElement('div');
    toast.style.cssText = `position:fixed; bottom:20px; right:20px; padding:16px 24px; border-radius:12px; background:${type === 'success' ? '#10b981' : '#ef4444'}; color:white; z-index:9999; box-shadow:0 10px 15px -3px rgba(0,0,0,0.1); animation: slideUp 0.3s ease-out; font-weight:600;`;
    toast.innerHTML = `<i class="fas fa-${type === 'success' ? 'check-circle' : 'exclamation-circle'}" style="margin-right:8px"></i> ${msg}`;
    document.body.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transition = 'opacity 0.5s ease-out';
        setTimeout(() => toast.remove(), 500);
    }, 3000);
}

// Global Exports
window.openPriceModal = openPriceModal;
window.formatCurrency = (val) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(val);
