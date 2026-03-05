/**
 * CUSTOMER-DUE.JS - Credit monitoring
 */

let customers = [];

document.addEventListener('DOMContentLoaded', () => {
    const session = JSON.parse(sessionStorage.getItem('ims_session') || '{}');
    if (session.role !== 'admin') {
        window.location.href = '../Login/login.html';
        return;
    }

    initSidebar();
    loadDueData();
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
            if (window.adminSidebar) window.adminSidebar.setActivePage('customer-due.html');
        };
        document.body.appendChild(script);
    } catch (error) {
        console.error('Sidebar error:', error);
    }
}

async function loadDueData() {
    try {
        const response = await fetch('../../backend/customers.php?type=Wholesale');
        customers = await response.json();
        renderDueTable();
        updateDueStats();
    } catch (error) {
        showNotification('Failed to load credit data', 'error');
    }
}

function renderDueTable(filter = '') {
    const tbody = document.getElementById('dueTableBody');
    tbody.innerHTML = '';

    const sorted = customers
        .filter(c => (c.name || '').toLowerCase().includes(filter.toLowerCase()))
        .sort((a, b) => b.current_due - a.current_due);

    if (sorted.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center">No records found</td></tr>';
        return;
    }

    sorted.forEach(c => {
        const due = parseFloat(c.current_due) || 0;
        const limit = parseFloat(c.credit_limit) || 0;
        const usage = limit > 0 ? (due / limit) * 100 : (due > 0 ? 100 : 0);

        let usageClass = 'pg-success';
        if (usage > 80) usageClass = 'pg-danger';
        else if (usage > 50) usageClass = 'pg-warning';

        const row = document.createElement('tr');
        row.innerHTML = `
            <td><strong>${c.name}</strong></td>
            <td>${formatCurrency(limit)}</td>
            <td class="${due > 0 ? 'due-high' : ''}">${formatCurrency(due)}</td>
            <td>
                <div style="width: 120px">
                    <span style="font-size: 11px">${usage.toFixed(1)}% used</span>
                    <div class="progress-bar-container">
                        <div class="progress-bar ${usageClass}" style="width: ${Math.min(usage, 100)}%"></div>
                    </div>
                </div>
            </td>
            <td>${new Date(c.updated_at || c.created_at).toLocaleDateString()}</td>
            <td>
                <button class="btn-icon" onclick="window.location.href='../Payments/payments.html?customer=${c.id}'" title="Record Payment">
                    <i class="fas fa-hand-holding-usd"></i>
                </button>
            </td>
        `;
        tbody.appendChild(row);
    });
}

function updateDueStats() {
    const totalDue = customers.reduce((sum, c) => sum + (parseFloat(c.current_due) || 0), 0);
    const overdue = customers.filter(c => parseFloat(c.current_due) > 0).length;
    const totalLimit = customers.reduce((sum, c) => sum + (parseFloat(c.credit_limit) || 0), 0);

    document.getElementById('totalDueAmt').textContent = formatCurrency(totalDue);
    document.getElementById('overdueCount').textContent = overdue;
    document.getElementById('availableCreditAmt').textContent = formatCurrency(Math.max(0, totalLimit - totalDue));
}

function setupEventListeners() {
    const search = document.getElementById('dueSearch');
    if (search) {
        search.oninput = (e) => renderDueTable(e.target.value);
    }
}

function showNotification(msg, type) {
    const n = document.getElementById('notification');
    n.textContent = msg;
    n.className = `notification show ${type}`;
    setTimeout(() => n.classList.remove('show'), 3000);
}
