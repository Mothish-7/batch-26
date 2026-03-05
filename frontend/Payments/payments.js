/**
 * PAYMENTS.JS - Payment & Credit tracking
 */

let payments = [];
let customers = [];

document.addEventListener('DOMContentLoaded', () => {
    const session = JSON.parse(sessionStorage.getItem('ims_session') || '{}');
    if (session.role !== 'admin') {
        window.location.href = '../Login/login.html';
        return;
    }

    initSidebar();
    loadData();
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
            if (window.adminSidebar) window.adminSidebar.setActivePage('payments.html');
        };
        document.body.appendChild(script);
    } catch (error) {
        console.error('Sidebar error:', error);
    }
}

async function loadData() {
    try {
        // Load Payments
        const payResp = await fetch('../../backend/payments.php');
        payments = await payResp.json();
        
        // Load wholesale customers (for the dropdown)
        const custResp = await fetch('../../backend/customers.php?type=Wholesale');
        customers = await custResp.json();

        renderPaymentTable();
        populateCustomerSelect();
    } catch (error) {
        showNotification('Failed to load data', 'error');
    }
}

function renderPaymentTable() {
    const tbody = document.getElementById('paymentTableBody');
    tbody.innerHTML = '';

    if (payments.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center">No payment records found</td></tr>';
        return;
    }

    payments.forEach(p => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${new Date(p.payment_date).toLocaleDateString()}</td>
            <td><strong>${p.customer_name}</strong></td>
            <td>${p.order_id || '---'}</td>
            <td><strong style="color: #15803d">+ ${formatCurrency(p.amount)}</strong></td>
            <td><span class="payment-method-badge">${p.payment_method}</span></td>
            <td><span class="type-badge type-retail">Received</span></td>
        `;
        tbody.appendChild(row);
    });
}

function populateCustomerSelect() {
    const select = document.getElementById('payCustomer');
    select.innerHTML = '<option value="">Choose Customer...</option>';
    customers.forEach(c => {
        if (parseFloat(c.current_due) > 0) {
            select.innerHTML += `<option value="${c.id}">${c.name} (Due: ${formatCurrency(c.current_due)})</option>`;
        } else {
            select.innerHTML += `<option value="${c.id}">${c.name} (No Due)</option>`;
        }
    });
}

function setupEventListeners() {
    const modal = document.getElementById('paymentModal');
    const form = document.getElementById('paymentForm');
    const custSelect = document.getElementById('payCustomer');

    document.getElementById('recordPaymentBtn').onclick = () => {
        form.reset();
        document.getElementById('dueDisplay').style.display = 'none';
        modal.classList.add('active');
    };

    document.querySelector('.close-modal').onclick = () => modal.classList.remove('active');
    document.getElementById('paymentCancel').onclick = () => modal.classList.remove('active');

    custSelect.onchange = () => {
        const c = customers.find(x => x.id == custSelect.value);
        if (c) {
            document.getElementById('outstandingAmt').textContent = formatCurrency(c.current_due);
            document.getElementById('dueDisplay').style.display = 'block';
            document.getElementById('payAmount').max = c.current_due;
        } else {
            document.getElementById('dueDisplay').style.display = 'none';
        }
    };

    form.onsubmit = async (e) => {
        e.preventDefault();
        const data = {
            customer_id: custSelect.value,
            amount: document.getElementById('payAmount').value,
            payment_method: document.getElementById('payMethod').value,
            order_id: document.getElementById('payInvoice').value || null
        };

        try {
            const resp = await fetch('../../backend/payments.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            const result = await resp.json();
            if (result.success) {
                showNotification('Payment recorded successfully', 'success');
                modal.classList.remove('active');
                loadData();
            } else {
                showNotification(result.error, 'error');
            }
        } catch (error) {
            showNotification('Server error', 'error');
        }
    };
}

function showNotification(msg, type) {
    const n = document.getElementById('notification');
    n.textContent = msg;
    n.className = `notification show ${type}`;
    setTimeout(() => n.classList.remove('show'), 3000);
}
