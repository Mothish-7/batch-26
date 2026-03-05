/**
 * ADDPRODUCT.JS - Fixed Add Product Controller
 */

document.addEventListener('DOMContentLoaded', function () {
    console.log('➕ Add Product page initializing...');
    initializeAddProduct();
});

function initializeAddProduct() {
    try {
        // 1. Validate admin session
        const session = JSON.parse(sessionStorage.getItem('ims_session') || '{}');
        const adminEmail = session.adminEmail;

        if (!adminEmail) {
            console.error('❌ Invalid admin session - redirecting');
            window.location.href = '../Login/login.html';
            return;
        }

        // Get Data Owner (Shared Context)
        const dataOwner = session.dataOwner || adminEmail;
        const currentUserEmail = session.adminEmail || session.userEmail;

        console.log('✅ Valid session for user:', currentUserEmail);
        console.log('📂 Shared data owner:', dataOwner);

        // 2. Setup form and event listeners (Pass dataOwner for storage, currentUser for metadata)
        setupAddProductForm(dataOwner, currentUserEmail);

        // 3. Set today's date
        setCurrentDate();

        // 4. Setup real-time stock preview
        setupStockPreview();

        // 5. Setup category dropdown
        setupCategoryDropdown();

        // 6. Setup pricing calculators
        setupPricingCalculators();

        console.log('✅ Add Product page initialized successfully');

    } catch (error) {
        console.error('❌ Add Product initialization error:', error);
        showNotification('Failed to load add product page', 'error');
    }
}

function setupAddProductForm(adminEmail, currentUserEmail) {
    const form = document.getElementById('addProductForm');
    const resetBtn = document.getElementById('resetFormBtn');
    const submitBtn = document.getElementById('submitProductBtn');

    // Load sidebar stats and activity
    loadInventoryStats(adminEmail);
    loadRecentActivity(adminEmail);

    if (!form) {
        console.error('❌ Form not found!');
        return;
    }

    // Character counter for description
    const descriptionTextarea = document.getElementById('productDescription');
    const charCountSpan = document.getElementById('charCount');

    if (descriptionTextarea && charCountSpan) {
        descriptionTextarea.addEventListener('input', function () {
            charCountSpan.textContent = this.value.length;
        });
    }

    // Form reset handler
    if (resetBtn) {
        resetBtn.addEventListener('click', function () {
            resetStockPreview();
        });
    }

    // Form submit handler
    form.addEventListener('submit', function (e) {
        e.preventDefault();
        handleProductSubmit(adminEmail, currentUserEmail);
    });

    // Real-time validation on input
    setupRealTimeValidation();
}

function handleProductSubmit(adminEmail, currentUserEmail) {
    console.log('🔄 Starting to add product...');

    // Validate all fields
    if (!validateProductForm()) {
        showNotification('Please fix all errors before submitting', 'error');
        return;
    }

    // Get form values
    const productData = getProductFormData();

    // Show loading
    showLoading(true);

    // Call backend API
    fetch('../../backend/products.php', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            name: productData.name,
            sku: productData.sku,
            barcode: productData.barcode,
            category: productData.category,
            price: productData.price,
            wholesale_price: productData.wholesale_price,
            minimum_wholesale_qty: productData.minimum_wholesale_qty,
            bulk_discount: productData.bulk_discount,
            quantity: productData.quantity,
            min_stock: productData.minStock,
            description: productData.description,
            cost_price: productData.cost_price,
            retail_profit_margin: productData.retail_profit_margin,
            wholesale_profit_margin: productData.wholesale_profit_margin
        })
    })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                // Generate Barcode using barcode field (if present) else SKU
                const barcodeValue = productData.barcode || productData.sku;
                generateAndDownloadBarcode(barcodeValue, productData.name);

                // Show Success Modal instead of redirect
                showSuccessModal(productData);

                // Reload stats
                loadInventoryStats(adminEmail);
                loadRecentActivity(adminEmail);

                // Reset form
                document.getElementById('addProductForm').reset();
                resetStockPreview();
                setCurrentDate();
            } else {
                throw new Error(data.error || 'Failed to save product');
            }
        })
        .catch(error => {
            console.error('❌ Error saving product:', error);
            showNotification('Failed to save product: ' + error.message, 'error');
        })
        .finally(() => {
            showLoading(false);
        });
}

function generateAndDownloadBarcode(sku, productName) {
    const barcodeElement = document.getElementById('barcode');
    if (!barcodeElement) return;

    // Generate Barcode
    try {
        JsBarcode("#barcode", sku, {
            format: "CODE128",
            width: 2,
            height: 60,
            displayValue: true,
            fontSize: 14,
            margin: 10
        });

        // Small delay to ensure SVG is rendered
        setTimeout(() => {
            const svgData = new XMLSerializer().serializeToString(barcodeElement);
            const svgBlob = new Blob([svgData], { type: "image/svg+xml;charset=utf-8" });
            const url = URL.createObjectURL(svgBlob);

            const link = document.createElement('a');
            link.href = url;
            link.download = `Barcode_${sku}_${productName.replace(/\s+/g, '_')}.svg`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        }, 500);
    } catch (error) {
        console.error('Barcode generation failed:', error);
    }
}

function showSuccessModal(product) {
    const modal = document.getElementById('successModal');
    const summary = document.getElementById('productSummary');

    if (modal && summary) {
        summary.innerHTML = `
            <div style="margin-bottom: 10px; padding: 15px; background: #f7fafc; border-radius: 8px; text-align: left;">
                <p><strong>Name:</strong> ${product.name}</p>
                <p><strong>SKU:</strong> ${product.sku}</p>
                <p><strong>Barcode:</strong> ${product.barcode || 'Generated from SKU'}</p>
                <p><strong>Category:</strong> ${product.category}</p>
                <p><strong>Price:</strong> ${window.formatCurrency(product.price)}</p>
                <p><strong>Wholesale Price:</strong> ${window.formatCurrency(product.wholesale_price)}</p>
                <p><strong>Bulk Discount:</strong> ${product.bulk_discount}%</p>
                <p><strong>Quantity:</strong> ${product.quantity}</p>
            </div>
        `;
        modal.style.display = 'flex';
    }

    // Modal buttons
    document.getElementById('addAnotherBtn').onclick = () => modal.style.display = 'none';
    document.getElementById('viewDashboardBtn').onclick = () => window.location.href = '../Dashboard/dashboard.html';
}

function getProductFormData() {
    const productName = document.getElementById('productName').value.trim();
    const productSKU = document.getElementById('productSKU').value.trim().toUpperCase();
    const productBarcode = document.getElementById('productBarcode').value.trim();
    const categorySelect = document.getElementById('productCategory');
    const newCategory = document.getElementById('newCategory');

    let productCategory = '';

    // Handle category (select or custom)
    if (categorySelect.value === 'other' && newCategory && newCategory.value.trim()) {
        productCategory = newCategory.value.trim();
    } else {
        productCategory = categorySelect.value;
    }

    const productPrice = parseFloat(document.getElementById('productPrice').value) || 0;
    const wholesalePrice = parseFloat(document.getElementById('wholesalePrice').value) || 0;
    const costPrice = parseFloat(document.getElementById('costPrice').value) || 0;
    const retailMargin = parseFloat(document.getElementById('retailMargin').value) || 0;
    const wholesaleMargin = parseFloat(document.getElementById('wholesaleMargin').value) || 0;
    const minWholesaleQty = parseInt(document.getElementById('minWholesaleQty').value) || 1;
    const bulkDiscount = parseFloat(document.getElementById('bulkDiscount').value) || 0;
    const productQuantity = parseInt(document.getElementById('productQuantity').value) || 0;
    const productMinStock = parseInt(document.getElementById('productMinStock').value) || 10;
    const productDescription = document.getElementById('productDescription').value.trim();
    const productDate = document.getElementById('productDate').value;
    const adminEmail = getCurrentAdminEmail();

    return {
        id: 'prod_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
        name: productName,
        sku: productSKU,
        barcode: productBarcode,
        category: productCategory,
        price: productPrice,
        wholesale_price: wholesalePrice,
        cost_price: costPrice,
        retail_profit_margin: retailMargin,
        wholesale_profit_margin: wholesaleMargin,
        minimum_wholesale_qty: minWholesaleQty,
        bulk_discount: bulkDiscount,
        quantity: productQuantity,
        minStock: productMinStock,
        description: productDescription,
        dateAdded: productDate || new Date().toISOString().split('T')[0],
        createdBy: adminEmail,
        createdAt: new Date().toISOString(),
        stockStatus: calculateStockStatus(productQuantity, productMinStock)
    };
}

// recordActivity and saveProductToStorage removed as backend handles DB operations

function validateProductForm() {
    let isValid = true;

    // Clear previous errors
    clearAllErrors();

    // Product Name
    const productName = document.getElementById('productName').value.trim();
    if (!productName) {
        showFieldError('productNameError', 'Product name is required');
        isValid = false;
    } else if (productName.length < 2) {
        showFieldError('productNameError', 'Product name must be at least 2 characters');
        isValid = false;
    }

    // SKU
    const productSKU = document.getElementById('productSKU').value.trim();
    if (!productSKU) {
        showFieldError('productSKUError', 'SKU is required');
        isValid = false;
    } else if (productSKU.length < 3) {
        showFieldError('productSKUError', 'SKU must be at least 3 characters');
        isValid = false;
    }

    // Category
    const categorySelect = document.getElementById('productCategory');
    const newCategory = document.getElementById('newCategory');
    let categoryValid = false;

    if (categorySelect.value === 'other') {
        if (newCategory && newCategory.value.trim()) {
            categoryValid = true;
        } else {
            showFieldError('productCategoryError', 'Please enter a custom category');
            isValid = false;
        }
    } else if (categorySelect.value) {
        categoryValid = true;
    }

    if (!categoryValid) {
        showFieldError('productCategoryError', 'Please select or enter a category');
        isValid = false;
    }

    // Price
    const productPrice = parseFloat(document.getElementById('productPrice').value);
    if (!productPrice && productPrice !== 0) {
        showFieldError('productPriceError', 'Price is required');
        isValid = false;
    } else if (productPrice < 0) {
        showFieldError('productPriceError', 'Price cannot be negative');
        isValid = false;
    }

    // Quantity
    const productQuantity = parseInt(document.getElementById('productQuantity').value);
    if (!productQuantity && productQuantity !== 0) {
        showFieldError('productQuantityError', 'Quantity is required');
        isValid = false;
    } else if (productQuantity < 0) {
        showFieldError('productQuantityError', 'Quantity cannot be negative');
        isValid = false;
    }

    // Minimum Stock
    const productMinStock = parseInt(document.getElementById('productMinStock').value);
    if (!productMinStock) {
        showFieldError('productMinStockError', 'Minimum stock is required');
        isValid = false;
    } else if (productMinStock < 1) {
        showFieldError('productMinStockError', 'Minimum stock must be at least 1');
        isValid = false;
    }

    return isValid;
}

function setupRealTimeValidation() {
    // SKU validation (no spaces, alphanumeric)
    const skuInput = document.getElementById('productSKU');
    if (skuInput) {
        skuInput.addEventListener('input', function () {
            this.value = this.value.toUpperCase().replace(/[^A-Z0-9\-]/g, '');
        });
    }
}

function setupStockPreview() {
    const quantityInput = document.getElementById('productQuantity');
    const minStockInput = document.getElementById('productMinStock');
    const previewElement = document.getElementById('stockPreview');

    if (quantityInput && minStockInput && previewElement) {
        const updatePreview = () => {
            const quantity = parseInt(quantityInput.value) || 0;
            const minStock = parseInt(minStockInput.value) || 10;

            // Update preview values
            const previewQuantity = document.getElementById('previewQuantity');
            const previewMinStock = document.getElementById('previewMinStock');
            const previewStatus = document.getElementById('previewStatus');

            if (previewQuantity) previewQuantity.textContent = quantity;
            if (previewMinStock) previewMinStock.textContent = minStock;

            if (previewStatus) {
                let statusText = 'In Stock';
                let statusClass = 'status-normal';

                if (quantity === 0) {
                    statusText = 'Out of Stock';
                    statusClass = 'status-critical';
                } else if (quantity <= minStock) {
                    statusText = 'Low Stock';
                    statusClass = 'status-warning';
                }

                previewStatus.textContent = statusText;
                previewStatus.className = `preview-value ${statusClass}`;
            }

            // Show/hide preview
            if (quantityInput.value || minStockInput.value !== '10') {
                previewElement.style.display = 'block';
            } else {
                previewElement.style.display = 'none';
            }
        };

        quantityInput.addEventListener('input', updatePreview);
        minStockInput.addEventListener('input', updatePreview);

        // Initial update
        updatePreview();
    }
}

function setupPricingCalculators() {
    const costInput = document.getElementById('costPrice');
    const retailMarginInput = document.getElementById('retailMargin');
    const wholesaleMarginInput = document.getElementById('wholesaleMargin');
    const retailPriceInput = document.getElementById('productPrice');
    const wholesalePriceInput = document.getElementById('wholesalePrice');

    if (!costInput) return;

    const calculatePrices = () => {
        const cost = parseFloat(costInput.value) || 0;
        const retailMargin = parseFloat(retailMarginInput.value) || 0;
        const wholesaleMargin = parseFloat(wholesaleMarginInput.value) || 0;

        if (cost > 0) {
            if (retailMargin > 0) {
                const retailPrice = cost * (1 + (retailMargin / 100));
                retailPriceInput.value = retailPrice.toFixed(2);
            }
            if (wholesaleMargin > 0) {
                const wholesalePrice = cost * (1 + (wholesaleMargin / 100));
                wholesalePriceInput.value = wholesalePrice.toFixed(2);
            }
        }
    };

    // Auto-calculate margins if prices are entered manually
    const calculateMargins = () => {
        const cost = parseFloat(costInput.value) || 0;
        const retailPrice = parseFloat(retailPriceInput.value) || 0;
        const wholesalePrice = parseFloat(wholesalePriceInput.value) || 0;

        if (cost > 0) {
            if (retailPrice > 0) {
                const retailMargin = ((retailPrice - cost) / cost) * 100;
                retailMarginInput.value = retailMargin.toFixed(1);
            }
            if (wholesalePrice > 0) {
                const wholesaleMargin = ((wholesalePrice - cost) / cost) * 100;
                wholesaleMarginInput.value = wholesaleMargin.toFixed(1);
            }
        }
    };

    costInput.addEventListener('input', calculatePrices);
    retailMarginInput.addEventListener('input', calculatePrices);
    wholesaleMarginInput.addEventListener('input', calculatePrices);

    retailPriceInput.addEventListener('input', calculateMargins);
    wholesalePriceInput.addEventListener('input', calculateMargins);
}

function resetStockPreview() {
    const previewElement = document.getElementById('stockPreview');
    if (previewElement) {
        previewElement.style.display = 'none';
    }
}


function setupCategoryDropdown() {
    const categorySelect = document.getElementById('productCategory');
    const customCategoryDiv = document.getElementById('categoryCustom');

    if (categorySelect && customCategoryDiv) {
        // Fetch categories dynamically
        fetch('../../backend/get_categories.php')
            .then(response => response.json())
            .then(categories => {
                if (Array.isArray(categories)) {
                    // Keep the first "Select" option
                    categorySelect.innerHTML = '<option value="">Select a category</option>';

                    categories.forEach(cat => {
                        if (cat === 'Other') return;
                        const option = document.createElement('option');
                        option.value = cat;
                        option.textContent = cat;
                        categorySelect.appendChild(option);
                    });

                    // Add Other option
                    const otherOption = document.createElement('option');
                    otherOption.value = 'other'; // Lowercase to match existing logic
                    otherOption.textContent = 'Other (Custom)';
                    categorySelect.appendChild(otherOption);
                }
            })
            .catch(error => console.error('Error fetching categories:', error));

        categorySelect.addEventListener('change', function () {
            if (this.value === 'other') {
                customCategoryDiv.style.display = 'block';
            } else {
                customCategoryDiv.style.display = 'none';
            }
        });
    }
}


function setCurrentDate() {
    const dateField = document.getElementById('productDate');
    if (dateField) {
        const today = new Date();
        const formattedDate = today.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
        dateField.value = formattedDate;
    }
}

function calculateStockStatus(quantity, minStock) {
    if (quantity === 0) return 'out_of_stock';
    if (quantity <= minStock) return 'low_stock';
    return 'in_stock';
}

function getCurrentAdminEmail() {
    try {
        const sessionData = sessionStorage.getItem('ims_session');
        if (sessionData) {
            const session = JSON.parse(sessionData);
            return session.adminEmail || '';
        }
    } catch (e) {
        console.error('Error getting admin email:', e);
    }
    return '';
}

function loadInventoryStats(adminEmail) {
    fetch('../../backend/dashboard_stats.php')
        .then(response => response.json())
        .then(data => {
            if (data.error) throw new Error(data.error);

            const totalEl = document.getElementById('totalProductsCount');
            const lowStockEl = document.getElementById('lowStockCount');
            const valueEl = document.getElementById('inventoryValue');

            if (totalEl) totalEl.textContent = data.totalProducts;
            if (lowStockEl) lowStockEl.textContent = data.lowStockCount;
            if (valueEl) valueEl.textContent = formatCurrency(data.inventoryValue);
        })
        .catch(error => {
            console.error('Error loading inventory stats:', error);
        });
}

function loadRecentActivity(adminEmail) {
    fetch('../../backend/dashboard_stats.php')
        .then(response => response.json())
        .then(data => {
            if (data.error) throw new Error(data.error);

            const activityContainer = document.getElementById('activityPreview');
            if (!activityContainer) return;

            const activities = data.recentActivity || [];

            if (activities.length === 0) {
                activityContainer.innerHTML = `
                <div class="empty-activity">
                    <i class="fas fa-stream"></i>
                    <p>No recent activity</p>
                </div>
            `;
                return;
            }

            let html = '';
            activities.forEach(activity => {
                const timeAgo = getTimeAgo(activity.created_at);
                let iconClass = 'fas fa-info';
                let iconType = 'default';

                if (activity.action.includes('Add Product')) {
                    iconClass = 'fas fa-plus';
                    iconType = 'add';
                } else if (activity.action.includes('Update')) {
                    iconClass = 'fas fa-edit';
                    iconType = 'update';
                } else if (activity.action.includes('Delete')) {
                    iconClass = 'fas fa-trash-alt';
                    iconType = 'delete';
                }

                html += `
                <div class="dashboard-activity-item" style="padding-bottom: 20px;">
                    <div class="activity-icon ${iconType}">
                        <i class="${iconClass}"></i>
                    </div>
                    <div class="activity-content">
                        <div class="activity-title" style="font-size: 13px;">${activity.action}</div>
                        <div class="activity-time" style="font-size: 11px;">${timeAgo}</div>
                    </div>
                </div>
            `;
            });

            activityContainer.innerHTML = `<div class="activity-list" style="padding: 0 5px; margin-top: 10px;">${html}</div>`;
        })
        .catch(error => {
            console.error('Error loading recent activity:', error);
        });
}

// function formatCurrency(amount) {
//     return new Intl.NumberFormat('en-IN', {
//         style: 'currency',
//         currency: 'INR',
//         minimumFractionDigits: 0,
//         maximumFractionDigits: 0
//     }).format(amount);
// }

function getTimeAgo(timestamp) {
    const now = new Date();
    const date = new Date(timestamp);
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${diffDays}d ago`;
}

function validateAdminSession() {
    try {
        const sessionData = sessionStorage.getItem("ims_session");

        if (!sessionData) {
            redirectToLogin();
            return null;
        }

        const session = JSON.parse(sessionData);

        if (!session || session.role !== "admin" || !session.adminEmail) {
            redirectToLogin();
            return null;
        }

        return session.adminEmail;

    } catch (error) {
        console.error('Session validation error:', error);
        redirectToLogin();
        return null;
    }
}

function redirectToLogin() {
    sessionStorage.removeItem("ims_session");
    window.location.href = "../Login/login.html";
}

function showLoading(show) {
    const submitBtn = document.getElementById('submitProductBtn');
    if (!submitBtn) return;

    if (show) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Adding Product...';
    } else {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i class="fas fa-plus-circle"></i> Add Product to Inventory';
    }
}

function showNotification(message, type = 'info') {
    alert(`${type}: ${message}`); // Simple alert for now
}

function showFieldError(elementId, message) {
    const element = document.getElementById(elementId);
    if (element) {
        element.textContent = message;
        element.style.display = 'block';
    }
}

function clearAllErrors() {
    const errorElements = document.querySelectorAll('.error-message');
    errorElements.forEach(el => {
        el.textContent = '';
        el.style.display = 'none';
    });
}

// Make globally available
window.redirectToLogin = redirectToLogin;