/**
 * SUPPLIERS.JS - Supplier Management Controller
 */

// ==================== STATE MANAGEMENT ====================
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

    initSuppliersData();
    setupEventListeners();
    renderSuppliers();
    updateStats();
});

function initSuppliersData() {
    fetch('../../backend/suppliers.php')
        .then(response => response.json())
        .then(data => {
            if (data.error) {
                if (data.error === 'Unauthorized') {
                    window.location.href = '../Login/login.html';
                    return;
                }
                throw new Error(data.error);
            }
            suppliers = data || [];
            renderSuppliers();
            updateStats();
        })
        .catch(error => {
            console.error('Error fetching suppliers:', error);
            showNotification(`Failed to load suppliers: ${error.message}`, 'error');
        });
}

// ==================== CRUD OPERATIONS ====================
function addSupplier(data) {
    fetch('../../backend/suppliers.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            company_name: data.companyName,
            contact_person: data.contactPerson,
            status: data.status,
            email: data.email,
            phone: data.phone,
            location: data.location,
            products_supplied: data.productsSupplied,
            rating: data.rating
        })
    })
        .then(response => response.json())
        .then(result => {
            if (result.success) {
                showNotification('Supplier added successfully!', 'success');
                initSuppliersData(); // Refresh list
            } else {
                throw new Error(result.error || 'Failed to add supplier');
            }
        })
        .catch(error => {
            showNotification(error.message, 'error');
        });
}

function updateSupplier(id, data) {
    fetch('../../backend/suppliers.php', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            id: id,
            company_name: data.companyName,
            contact_person: data.contactPerson,
            status: data.status,
            email: data.email,
            phone: data.phone,
            location: data.location,
            products_supplied: data.productsSupplied,
            rating: data.rating
        })
    })
        .then(response => response.json())
        .then(result => {
            if (result.success) {
                showNotification('Supplier updated successfully!', 'success');
                initSuppliersData(); // Refresh list
            } else {
                throw new Error(result.error || 'Failed to update supplier');
            }
        })
        .catch(error => {
            showNotification(error.message, 'error');
        });
}

function deleteSupplier(id) {
    if (!id) {
        showNotification('Error: Supplier ID is missing', 'error');
        console.error('deleteSupplier called without ID');
        return;
    }

    if (confirm('Are you sure you want to remove this supplier?')) {
        console.log(`🗑️ Deleting supplier ID: ${id}`);
        fetch(`../../backend/suppliers.php?id=${id}`, {
            method: 'DELETE'
        })
            .then(response => response.json())
            .then(result => {
                if (result.success) {
                    showNotification('Supplier removed successfully!', 'success');
                    initSuppliersData(); // Refresh list
                } else {
                    throw new Error(result.error || 'Failed to remove supplier');
                }
            })
            .catch(error => {
                showNotification(error.message, 'error');
            });
    }
}

// ==================== UI RENDERING ====================
function renderSuppliers(filterTerm = '') {
    const grid = document.getElementById('suppliersGrid');
    if (!grid) return;

    grid.innerHTML = '';

    const filtered = suppliers.filter(s =>
        (s.company_name || '').toLowerCase().includes(filterTerm.toLowerCase()) ||
        (s.contact_person || '').toLowerCase().includes(filterTerm.toLowerCase()) ||
        (s.location || '').toLowerCase().includes(filterTerm.toLowerCase())
    );

    filtered.forEach(supplier => {
        const card = document.createElement('div');
        card.className = 'supplier-card';
        card.innerHTML = `
            <div class="card-top">
                <div class="company-info">
                    <div class="company-logo-type">
                        <i class="fas fa-truck"></i>
                    </div>
                    <div class="company-meta">
                        <h3>${escapeHTML(supplier.company_name)}</h3>
                        <p class="contact-name">${escapeHTML(supplier.contact_person)}</p>
                        <div class="rating-line">
                            <i class="fas fa-star"></i>
                            <span>${supplier.rating || 'N/A'}</span>
                            <span class="orders-count">(Active)</span>
                        </div>
                    </div>
                </div>
                <span class="status-badge ${supplier.status.toLowerCase()}">${supplier.status}</span>
            </div>

            <div class="card-contact-details">
                <div class="contact-item">
                    <i class="far fa-envelope"></i>
                    <span>${escapeHTML(supplier.email)}</span>
                </div>
                <div class="contact-item">
                    <i class="fas fa-phone-alt"></i>
                    <span>${escapeHTML(supplier.phone)}</span>
                </div>
                <div class="contact-item">
                    <i class="fas fa-map-marker-alt"></i>
                    <span>${escapeHTML(supplier.location)}</span>
                </div>
            </div>

            <div class="card-divider"></div>

            <div class="card-stats-row">
                <div class="card-stat">
                    <span class="card-stat-label">Products</span>
                    <span class="card-stat-value">${supplier.products_supplied}</span>
                </div>
            </div>

            <div class="card-actions">
                <button class="btn-card btn-edit" onclick="openEditModal(${supplier.id})">
                    <i class="far fa-edit"></i> Edit
                </button>
                <button class="btn-card btn-remove" onclick="deleteSupplier(${supplier.id})">
                    <i class="far fa-trash-alt"></i> Remove
                </button>
            </div>
        `;
        grid.appendChild(card);
    });
}

function updateStats() {
    const total = suppliers.length;
    const active = suppliers.filter(s => s.status === 'Active').length;
    const avgRating = total > 0 ? (suppliers.reduce((sum, s) => sum + (parseFloat(s.rating) || 0), 0) / total).toFixed(1) : '0.0';
    const totalProducts = suppliers.reduce((sum, s) => sum + (parseInt(s.products_supplied) || 0), 0);

    document.getElementById('totalSuppliers').textContent = total;
    document.getElementById('activeSuppliers').textContent = active;
    document.getElementById('avgRating').textContent = avgRating;
    document.getElementById('totalProductsSupplied').textContent = totalProducts.toLocaleString();
}

// ==================== EVENT LISTENERS ====================
function setupEventListeners() {
    // Search
    const searchInput = document.getElementById('supplierSearch');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            renderSuppliers(e.target.value);
        });
    }

    // Modal
    const openModalBtn = document.getElementById('openAddSupplierModal');
    const closeModalBtn = document.getElementById('closeModal');
    const cancelModalBtn = document.getElementById('cancelModal');
    const modal = document.getElementById('supplierModal');
    const form = document.getElementById('supplierForm');

    openModalBtn.addEventListener('click', () => {
        form.reset();
        document.getElementById('supplierId').value = '';
        document.getElementById('modalTitle').textContent = 'Add New Supplier';
        document.getElementById('submitSupplier').textContent = 'Add Supplier';
        modal.classList.add('open');
    });

    [closeModalBtn, cancelModalBtn].forEach(btn => {
        btn.addEventListener('click', () => {
            modal.classList.remove('open');
        });
    });

    // Handle outside click
    window.addEventListener('click', (e) => {
        if (e.target === modal) modal.classList.remove('open');
    });

    // Form Submission
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const id = document.getElementById('supplierId').value;
        const data = {
            companyName: document.getElementById('companyName').value,
            contactPerson: document.getElementById('contactPerson').value,
            status: document.getElementById('status').value,
            email: document.getElementById('email').value,
            phone: document.getElementById('phone').value,
            location: document.getElementById('location').value,
            productsSupplied: document.getElementById('productsSupplied').value,
            rating: document.getElementById('supplierRating').value
        };

        if (id) {
            updateSupplier(parseInt(id), data);
        } else {
            addSupplier(data);
        }
        modal.classList.remove('open');
    });
}

// ==================== HELPERS ====================
window.openEditModal = function (id) {
    const supplier = suppliers.find(s => s.id == id);
    if (!supplier) return;

    document.getElementById('supplierId').value = supplier.id;
    document.getElementById('companyName').value = supplier.company_name;
    document.getElementById('contactPerson').value = supplier.contact_person;
    document.getElementById('status').value = supplier.status;
    document.getElementById('email').value = supplier.email;
    document.getElementById('phone').value = supplier.phone;
    document.getElementById('location').value = supplier.location;
    document.getElementById('productsSupplied').value = supplier.products_supplied;
    document.getElementById('supplierRating').value = supplier.rating || 5;

    document.getElementById('modalTitle').textContent = 'Edit Supplier';
    document.getElementById('submitSupplier').textContent = 'Save Changes';
    document.getElementById('supplierModal').classList.add('open');
}

function showNotification(message, type = 'success') {
    const note = document.getElementById('notification');
    note.textContent = message;
    note.className = `notification show ${type}`;
    setTimeout(() => note.classList.remove('show'), 3000);
}

function escapeHTML(str) {
    const p = document.createElement('p');
    p.textContent = str;
    return p.innerHTML;
}
