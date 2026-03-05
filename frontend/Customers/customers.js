/**
 * CUSTOMERS.JS - Customer Management logic
 */

let customers = [];
let currentUser = null;

document.addEventListener('DOMContentLoaded', () => {
    const session = JSON.parse(sessionStorage.getItem('ims_session') || '{}');
    if (session.role !== 'admin') {
        window.location.href = '../Login/login.html';
        return;
    }
    currentUser = session;

    initSidebar();
    loadCustomers();
    setupEventListeners();
});

async function initSidebar() {
    try {
        const response = await fetch('../Shared/sidebar.html');
        const sidebarHTML = await response.text();
        document.getElementById('sidebarPlaceholder').innerHTML = sidebarHTML;
        const script = document.createElement('script');
        script.src = '../Shared/sidebar.js';
        script.onload = () => {
            if (window.adminSidebar) window.adminSidebar.setActivePage('customers.html');
        };
        document.body.appendChild(script);
    } catch (error) {
        console.error('Sidebar error:', error);
    }
}

async function loadCustomers() {
    try {
        const response = await fetch('../../backend/customers.php');
        customers = await response.json();
        renderCustomerTable();
        updateStats();
    } catch (error) {
        showNotification('Failed to load customers', 'error');
    }
}

function renderCustomerTable(filter = '') {
    const tbody = document.getElementById('customerTableBody');
    tbody.innerHTML = '';

    const filtered = customers.filter(c => 
        (c.name || '').toLowerCase().includes(filter.toLowerCase()) ||
        (c.phone || '').includes(filter) ||
        (c.email || '').toLowerCase().includes(filter.toLowerCase())
    );

    filtered.forEach(c => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>
                <div class="cust-name-cell">
                    <strong>${c.name}</strong><br>
                    <small>${c.email || 'No Email'}</small>
                </div>
            </td>
            <td>${c.phone}</td>
            <td><span class="type-badge type-${c.type.toLowerCase()}">${c.type}</span></td>
            <td>
                <div class="due-cell">
                    <span class="due-amount">${formatCurrency(c.current_due)}</span><br>
                    <span class="credit-limit">Limit: ${formatCurrency(c.credit_limit)}</span>
                </div>
            </td>
            <td>${new Date(c.created_at).toLocaleDateString()}</td>
            <td>
                <button class="btn-icon" onclick="editCustomer(${c.id})"><i class="fas fa-edit"></i></button>
                <button class="btn-icon delete" onclick="deleteCustomer(${c.id})"><i class="fas fa-trash"></i></button>
            </td>
        `;
        tbody.appendChild(row);
    });
}

function updateStats() {
    document.getElementById('totalCustCount').textContent = customers.length;
    document.getElementById('wholesaleCustCount').textContent = customers.filter(c => c.type === 'Wholesale').length;
    const receivables = customers.reduce((sum, c) => sum + parseFloat(c.current_due), 0);
    document.getElementById('totalReceivables').textContent = formatCurrency(receivables);
}

function setupEventListeners() {
    const modal = document.getElementById('customerModal');
    const form = document.getElementById('customerForm');
    const typeSelect = document.getElementById('custType');
    const search = document.getElementById('customerSearch');

    document.getElementById('addCustomerBtn').onclick = () => {
        form.reset();
        document.getElementById('customerId').value = '';
        document.getElementById('modalTitle').textContent = 'Add New Customer';
        modal.classList.add('active');
    };

    document.querySelector('.close-modal').onclick = () => modal.classList.remove('active');
    document.getElementById('cancelBtn').onclick = () => modal.classList.remove('active');

    typeSelect.onchange = () => {
        document.getElementById('wholesaleFields').style.display = typeSelect.value === 'Wholesale' ? 'block' : 'none';
    };

    search.oninput = (e) => renderCustomerTable(e.target.value);

    form.onsubmit = async (e) => {
        e.preventDefault();
        const id = document.getElementById('customerId').value;
        const data = {
            id: id || undefined,
            name: document.getElementById('custName').value,
            phone: document.getElementById('custPhone').value,
            email: document.getElementById('custEmail').value,
            type: document.getElementById('custType').value,
            credit_limit: document.getElementById('custLimit').value || 0,
            current_due: document.getElementById('custDue').value || 0
        };

        const method = id ? 'PUT' : 'POST';
        try {
            const resp = await fetch('../../backend/customers.php', {
                method: method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            const result = await resp.json();
            if (result.success) {
                showNotification(id ? 'Customer updated' : 'Customer added', 'success');
                modal.classList.remove('active');
                loadCustomers();
            } else {
                showNotification(result.error, 'error');
            }
        } catch (error) {
            showNotification('Server error', 'error');
        }
    };
}

window.editCustomer = function(id) {
    const c = customers.find(x => x.id == id);
    if (!c) return;

    document.getElementById('customerId').value = c.id;
    document.getElementById('custName').value = c.name;
    document.getElementById('custPhone').value = c.phone;
    document.getElementById('custEmail').value = c.email || '';
    document.getElementById('custType').value = c.type;
    document.getElementById('custLimit').value = c.credit_limit;
    document.getElementById('custDue').value = c.current_due;
    
    document.getElementById('wholesaleFields').style.display = c.type === 'Wholesale' ? 'block' : 'none';
    document.getElementById('modalTitle').textContent = 'Edit Customer';
    document.getElementById('customerModal').classList.add('active');
};

window.deleteCustomer = async function(id) {
    if (!confirm('Are you sure you want to delete this customer?')) return;
    try {
        const resp = await fetch('../../backend/customers.php', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id })
        });
        const result = await resp.json();
        if (result.success) {
            showNotification('Customer deleted', 'success');
            loadCustomers();
        } else {
            showNotification(result.error, 'error');
        }
    } catch (error) {
        showNotification('Server error', 'error');
    }
};

function showNotification(msg, type) {
    const n = document.getElementById('notification');
    n.textContent = msg;
    n.className = `notification show ${type}`;
    setTimeout(() => n.classList.remove('show'), 3000);
}
