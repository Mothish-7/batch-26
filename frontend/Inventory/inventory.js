// inventory.js - FIXED
document.addEventListener('DOMContentLoaded', function () {
    // Check if admin is logged in
    const session = JSON.parse(sessionStorage.getItem('ims_session') || '{}');
    if (!session.adminEmail) {
        window.location.href = '../Login/login.html';
        return;
    }

    // Load and show products using Data Owner (Shared Context)
    // If dataOwner exists (sub-user), use that. Else use adminEmail (root admin)
    const dataOwner = session.dataOwner || session.adminEmail;
    loadProducts(dataOwner);

    // Handle view=pricing query parameter
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('view') === 'pricing') {
        const pageTitle = document.querySelector('.title-section h1');
        if (pageTitle) pageTitle.innerHTML = '<i class="fas fa-tags"></i> Price Management';
        const subtitle = document.querySelector('.subtitle');
        if (subtitle) subtitle.textContent = 'Manage retail and wholesale pricing';
    }

    // User Action Listeners
    const backBtn = document.getElementById('backToDashboard');
    const refreshBtn = document.getElementById('refreshBtn');

    if (backBtn) {
        backBtn.addEventListener('click', function () {
            window.location.href = '../Dashboard/dashboard.html';
        });
    }

    if (refreshBtn) {
        refreshBtn.addEventListener('click', function () {
            // Reload the entire page as requested
            location.reload();
        });
    }

    // Setup Filter Event Listeners
    setupFilterListeners();

    // Setup Export Listener
    setupExportListener();

    // Modal Event Listeners
    const closeBtn = document.getElementById('closeEditModal');
    const cancelBtn = document.getElementById('cancelEdit');
    const form = document.getElementById('editProductForm');
    const modal = document.getElementById('editModal');

    if (closeBtn) closeBtn.onclick = () => modal.style.display = 'none';
    if (cancelBtn) cancelBtn.onclick = () => modal.style.display = 'none';
    if (window) window.onclick = (e) => { if (e.target === modal) modal.style.display = 'none'; };
    if (form) form.onsubmit = handleUpdateProduct;
});

// Global variable to store admin email and products
let currentAdminEmail = null;
let allProducts = [];
let currentFilteredProducts = []; // Store filtered state for export

function loadProducts() {
    fetch('../../backend/products.php')
        .then(response => response.json())
        .then(data => {
            if (data.error) throw new Error(data.error);

            allProducts = data || [];
            currentFilteredProducts = allProducts;

            // alert(`Debug: Loaded ${allProducts.length} products.\nFirst Item: ${JSON.stringify(allProducts[0] || {})}`);

            setupDynamicCategories();
            applyFilters();
            updateInventoryStats(allProducts);
        })
        .catch(error => {
            console.error('Error loading products:', error);
            alert('Failed to load inventory: ' + error.message);
        });
}

function setupFilterListeners() {
    const searchInput = document.getElementById('searchInput');
    const categoryFilter = document.getElementById('categoryFilter');
    const stockFilter = document.getElementById('stockFilter');

    if (searchInput) searchInput.addEventListener('input', applyFilters);
    if (categoryFilter) categoryFilter.addEventListener('change', applyFilters);
    if (stockFilter) stockFilter.addEventListener('change', applyFilters);
}


function setupDynamicCategories() {
    const categorySelect = document.getElementById('categoryFilter');
    const editCategorySelect = document.getElementById('editCategory');

    // Get unique categories from currently loaded products
    const categories = [...new Set(allProducts.map(p => {
        if (!p.category) return 'Other';
        return (typeof p.category === 'object' ? p.category.value : p.category) || 'Other';
    }))].sort();

    // Setup Filter Dropdown
    if (categorySelect) {
        const currentSelection = categorySelect.value;
        categorySelect.innerHTML = '<option value="">All Categories</option>';
        categories.forEach(category => {
            const option = document.createElement('option');
            option.value = category;
            option.textContent = category;
            categorySelect.appendChild(option);
        });
        if (categories.includes(currentSelection)) categorySelect.value = currentSelection;
    }

    // Setup Edit Modal Dropdown (Base list)
    if (editCategorySelect) {
        populateEditCategoryDropdown(editCategorySelect, categories);
    }
}

function populateEditCategoryDropdown(select, categories) {
    select.innerHTML = '<option value="">Select Category</option>';
    categories.forEach(cat => {
        if (cat === 'Other') return; // Skip 'Other' in main list to add at end
        const option = document.createElement('option');
        option.value = cat;
        option.textContent = cat;
        select.appendChild(option);
    });
    // Add Other option
    const otherOption = document.createElement('option');
    otherOption.value = 'Other';
    otherOption.textContent = 'Other (Custom)';
    select.appendChild(otherOption);

    // Add listener for Other selection - Use onchange to prevent duplicate listeners
    select.onchange = function () {
        const customContainer = document.getElementById('editCustomCategoryContainer');
        const customInput = document.getElementById('editNewCategory');

        if (customContainer) {
            if (this.value === 'Other') {
                customContainer.style.display = 'block';
                if (customInput) customInput.focus();
            } else {
                customContainer.style.display = 'none';
                if (customInput) customInput.value = '';
            }
        }
    };
}


function applyFilters() {
    const searchTerm = document.getElementById('searchInput')?.value.toLowerCase().trim() || '';
    const categoryValue = document.getElementById('categoryFilter')?.value || '';
    const stockValue = document.getElementById('stockFilter')?.value || '';

    currentFilteredProducts = allProducts.filter(product => {
        const name = (product.name || '').toLowerCase();
        const sku = (product.sku || '').toLowerCase();

        let category = product.category || 'Other';
        if (typeof category === 'object' && category.value) category = category.value;
        category = String(category);

        const quantity = parseInt(product.quantity) || 0;
        const minStock = parseInt(product.min_stock) || 10;

        // Search Filter
        const matchesSearch = name.includes(searchTerm) ||
            sku.includes(searchTerm) ||
            category.toLowerCase().includes(searchTerm);

        // Category Filter
        const matchesCategory = categoryValue === '' || category === categoryValue;

        // Stock Status Filter
        let stockStatus = 'in_stock';
        if (quantity === 0) stockStatus = 'out_of_stock';
        else if (quantity <= minStock) stockStatus = 'low_stock';

        const matchesStock = stockValue === '' || stockStatus === stockValue;

        return matchesSearch && matchesCategory && matchesStock;
    });

    updateTable(currentFilteredProducts);

    // Update "Showing X products" text
    const tableCount = document.getElementById('tableCount');
    if (tableCount) {
        tableCount.textContent = `Showing ${currentFilteredProducts.length} of ${allProducts.length} products`;
    }
}

function setupExportListener() {
    const exportBtn = document.getElementById('exportBtn'); // Top right export
    const exportBtn2 = document.getElementById('exportReportBtn'); // Dashboard export if present

    const handleExport = () => {
        // Export currently filtered products stored in global state
        // This ensures EXACT match with what is shown in UI
        if (currentFilteredProducts.length === 0) {
            alert('No matching products to export.');
            return;
        }
        exportToCSV(currentFilteredProducts);
    };

    if (exportBtn) exportBtn.addEventListener('click', handleExport);
    if (exportBtn2) exportBtn2.addEventListener('click', handleExport);
}

function exportToCSV(products) {
    if (!products || products.length === 0) {
        alert('No data to export');
        return;
    }

    // CSV Headers
    const headers = ['Product Name', 'SKU', 'Category', 'Price', 'Quantity', 'Min Stock', 'Stock Status', 'Date Added'];

    // CSV Rows
    const rows = products.map(p => {
        const quantity = parseInt(p.quantity) || 0;
        const minStock = parseInt(p.min_stock) || 10;
        let status = 'In Stock';
        if (quantity === 0) status = 'Out of Stock';
        else if (quantity <= minStock) status = 'Low Stock';

        let category = p.category || 'Other';
        if (typeof category === 'object' && category.value) category = category.value;

        return [
            `"${(p.name || '').replace(/"/g, '""')}"`,
            `"${(p.sku || '').replace(/"/g, '""')}"`,
            `"${(category || '').replace(/"/g, '""')}"`,
            p.price,
            p.quantity,
            p.minStock,
            status,
            p.dateAdded || ''
        ].join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    const date = new Date().toISOString().slice(0, 10);
    link.setAttribute('href', url);
    link.setAttribute('download', `inventory_export_${date}.csv`);
    link.style.visibility = 'hidden';

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

function updateInventoryStats(products) {
    try {
        let totalProducts = products.length;
        let lowStockCount = 0;
        let outOfStockCount = 0;
        let inventoryValue = 0;

        products.forEach(p => {
            const quantity = parseInt(p.quantity) || 0;
            const price = parseFloat(p.price) || 0;
            const cost = parseFloat(p.cost_price) || 0;
            const minStock = parseInt(p.min_stock) || 10;

            // Value (Using Retail Price for total inventory value)
            inventoryValue += quantity * price;

            // Stock Status
            if (quantity === 0) {
                outOfStockCount++;
            } else if (quantity <= minStock) {
                lowStockCount++;
            }
        });

        // Update UI
        updateElement('totalProducts', totalProducts);
        updateElement('lowStockItems', lowStockCount);
        updateElement('outOfStockItems', outOfStockCount);
        updateElement('inventoryValue', formatCurrency(inventoryValue));


    } catch (error) {
        console.error('Error updating inventory stats:', error);
    }
}

function updateElement(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
}

function updateTable(products) {
    const tableBody = document.getElementById('inventoryTableBody');
    if (!tableBody) return;

    // Clear table
    tableBody.innerHTML = '';

    if (products.length === 0) {
        tableBody.innerHTML = `
            <tr><td colspan="9" style="text-align:center; padding: 20px;">No products found in inventory</td></tr>
        `;
        return;
    }

    // Add each product to table
    products.forEach(product => {
        const row = document.createElement('tr');

        let stockClass = '';
        let stockText = 'In Stock';
        const quantity = parseInt(product.quantity);
        const minStock = parseInt(product.min_stock);

        if (quantity === 0) {
            stockClass = 'status-critical';
            stockText = 'Out of Stock';
        } else if (quantity <= minStock) {
            stockClass = 'status-warning';
            stockText = 'Low Stock';
        } else {
            stockClass = 'status-normal';
        }

        let category = product.category || 'Other';
        if (typeof category === 'object' && category?.value) category = category.value;

        const realProductValue = (parseFloat(product.cost_price) || 0) * quantity;

        row.innerHTML = `
            <td>${product.name}</td>
            <td><code>${product.sku}</code></td>
            <td>${category}</td>
            <td>${formatCurrency(product.price)}</td>
            <td>${formatCurrency(product.wholesale_price || 0)}</td>
            <td><span style="color:#10b981; font-weight:600;">${formatCurrency(product.cost_price || 0)}</span></td>
            <td><span style="color:#6366f1; font-weight:600;">${formatCurrency(realProductValue)}</span></td>

            <td class="text-center">${product.quantity}</td>
            <td class="text-center">${minStock}</td>
            <td><span class="status-badge ${stockClass}">${stockText}</span></td>
            <td style="text-align: center;">
                <button class="btn-icon btn-barcode" onclick="viewBarcode('${product.sku}', '${product.name}', '${product.barcode || ''}')" title="View Barcode">
                    <i class="fas fa-barcode"></i>
                </button>
            </td>
            <td>${formatDate(product.created_at || new Date())}</td>
            <td>
                <div class="action-buttons">
                    <button class="btn-icon btn-edit" onclick="editProduct('${product.id}')" title="Edit">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn-icon btn-delete" onclick="deleteProduct('${product.id}')" title="Delete">
                        <i class="fas fa-trash-alt"></i>
                    </button>
                </div>
            </td>
        `;
        tableBody.appendChild(row);
    });
}


// Action Functions

function editProduct(productId) {
    const product = allProducts.find(p => p.id == productId);

    if (!product) {
        alert('Product not found!');
        return;
    }

    // Populate form
    document.getElementById('editProductId').value = product.id;
    document.getElementById('editOriginalSku').value = product.sku;
    document.getElementById('editName').value = product.name;
    document.getElementById('editSku').value = product.sku;


    const catEl = document.getElementById('editCategory');
    const newCatContainer = document.getElementById('editCustomCategoryContainer');
    const newCatInput = document.getElementById('editNewCategory');

    if (catEl) {
        // Refresh categories to ensure list is up to date
        setupDynamicCategories();

        let currentCat = product.category || 'Other';
        if (typeof currentCat === 'object' && currentCat.value) currentCat = currentCat.value;

        // Check if category exists in the dropdown options
        const options = Array.from(catEl.options).map(o => o.value);

        if (options.includes(currentCat)) {
            catEl.value = currentCat;
            if (newCatContainer) newCatContainer.style.display = 'none';
        } else {
            catEl.value = 'Other';
            if (newCatContainer) {
                newCatContainer.style.display = 'block';
                if (newCatInput) newCatInput.value = currentCat;
            }
        }
        // Force trigger onchange to ensure state is consistent if needed, 
        // but manually setting display is safer to avoid clearing input
    }

    const barEl = document.getElementById('editBarcode');
    if (barEl) barEl.value = product.barcode || '';


    document.getElementById('editPrice').value = product.price;
    document.getElementById('editWholesalePrice').value = product.wholesale_price || 0;
    document.getElementById('editMinWholesaleQty').value = product.minimum_wholesale_qty || 1;
    document.getElementById('editBulkDiscount').value = product.bulk_discount || 0;
    document.getElementById('editQuantity').value = product.quantity;
    document.getElementById('editMinStock').value = product.min_stock || 0;
    document.getElementById('editDescription').value = product.description || '';

    // Show modal
    const modal = document.getElementById('editModal');
    if (modal) modal.style.display = 'flex';
}

function handleUpdateProduct(e) {
    e.preventDefault();

    const productId = document.getElementById('editProductId').value;
    const originalSku = document.getElementById('editOriginalSku').value;
    const newSku = document.getElementById('editSku').value.trim();

    // Skip SKU uniqueness check on frontend, let backend handle it
    // or we could fetch allProducts again, but for now we skip legacy getProducts()

    const updatedProduct = {
        id: productId,
        name: document.getElementById('editName').value.trim(),
        sku: newSku,
        barcode: document.getElementById('editBarcode')?.value?.trim() || '',
        category: (document.getElementById('editCategory').value === 'Other')
            ? document.getElementById('editNewCategory').value.trim()
            : document.getElementById('editCategory').value,
        price: parseFloat(document.getElementById('editPrice').value),
        wholesale_price: parseFloat(document.getElementById('editWholesalePrice').value) || 0,
        minimum_wholesale_qty: parseInt(document.getElementById('editMinWholesaleQty').value) || 1,
        bulk_discount: parseFloat(document.getElementById('editBulkDiscount').value) || 0,
        quantity: parseInt(document.getElementById('editQuantity').value),
        min_stock: parseInt(document.getElementById('editMinStock').value),
        description: document.getElementById('editDescription').value.trim()
    };

    fetch('../../backend/products.php', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedProduct)
    })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                alert('Product updated successfully!');
                document.getElementById('editModal').style.display = 'none';
                loadProducts();
            } else {
                throw new Error(data.error || 'Failed to update product');
            }
        })
        .catch(error => {
            alert(error.message);
        });
}

function deleteProduct(productId) {
    if (!confirm('Are you sure you want to delete this product? This action cannot be undone.')) {
        return;
    }

    fetch(`../../backend/products.php?id=${productId}`, {
        method: 'DELETE'
    })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                alert('Product deleted successfully');
                loadProducts();
            } else {
                throw new Error(data.error || 'Failed to delete product');
            }
        })
        .catch(error => {
            console.error('Error deleting product:', error);
            alert(error.message);
        });
}

// Helpers for Data Access
// LocalStorage helpers removed

// Helpers
function viewBarcode(sku, productName, barcode = null) {
    const modal = document.getElementById('viewModal');
    const container = document.getElementById('viewProductDetails');
    if (!modal || !container) return;

    const barcodeToUse = barcode || sku;

    container.innerHTML = `
        <div style="text-align: center; padding: 20px;">
            <h2 style="margin-bottom: 20px; color: #2d3748;">Product Barcode</h2>
            <div style="display: inline-block; padding: 20px; background: white; border: 1px solid #e2e8f0; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);">
                <svg id="modal-barcode"></svg>
            </div>
            <div style="margin-top: 25px; padding: 15px; background: #f8fafc; border-radius: 8px; text-align: left; border: 1px solid #edf2f7;">
                <p style="margin-bottom: 8px;"><strong>Product:</strong> ${productName}</p>
                <p style="margin-bottom: 8px;"><strong>Barcode:</strong> <code>${barcode || 'N/A (Using SKU)'}</code></p>
                <p><strong>SKU (Identity):</strong> <code>${sku}</code></p>
            </div>
            <div style="margin-top: 25px; display: flex; gap: 10px; justify-content: center;">
                <button class="btn-add-product" onclick="downloadBarcode('${barcodeToUse}', '${productName}')" style="background: #4a5568;">
                    <i class="fas fa-download"></i> Download Barcode
                </button>
                <button class="btn-cancel" onclick="document.getElementById('viewModal').style.display='none'">Close</button>
            </div>
        </div>
    `;

    modal.style.display = 'flex';

    // Generate Barcode
    setTimeout(() => {
        JsBarcode("#modal-barcode", barcodeToUse, {
            format: "CODE128",
            width: 2,
            height: 80,
            displayValue: true,
            fontSize: 14,
            margin: 10
        });
    }, 100);
}

function downloadBarcode(sku, productName) {
    const barcodeSvg = document.getElementById('modal-barcode');
    if (barcodeSvg) {
        const svgData = new XMLSerializer().serializeToString(barcodeSvg);
        const svgBlob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
        const url = URL.createObjectURL(svgBlob);

        const link = document.createElement('a');
        link.href = url;
        link.download = `Barcode_${sku}_${productName.replace(/\s+/g, '_')}.svg`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    } else {
        alert('Barcode not ready for download. Please wait a moment.');
    }
}

document.getElementById('closeViewModal').onclick = () => document.getElementById('viewModal').style.display = 'none';

// Use global formatCurrency from global-settings.js
// function formatCurrency(amount) {
//     return new Intl.NumberFormat('en-IN', {
//         style: 'currency',
//         currency: 'INR',
//         minimumFractionDigits: 2
//     }).format(amount);
// }

function formatDate(dateStr) {
    return new Date(dateStr).toLocaleDateString('en-US', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
    });
}
