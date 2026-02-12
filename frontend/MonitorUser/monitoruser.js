/**
 * MONITOR.JS - User Activity & Performance Controller
 */

document.addEventListener('DOMContentLoaded', function () {
    initializeMonitor();
});

// State
let allUsers = [];
let allOrders = [];

async function initializeMonitor() {
    try {
        // 1. Session Validation
        const sessionData = sessionStorage.getItem('ims_session');
        if (!sessionData) {
            window.location.href = '../Login/login.html';
            return;
        }

        const session = JSON.parse(sessionData);
        if (session.role !== 'admin') {
            alert('Access Denied: Admins Only');
            window.location.href = '../Dashboard/dashboard.html';
            return;
        }

        // 2. Load Data from Backend
        await loadRequiredData();

        // 3. Render
        renderMonitor();

        // 4. Setup Listeners
        const roleFilter = document.getElementById('roleFilter');
        if (roleFilter) {
            roleFilter.addEventListener('change', renderMonitor);
        }

    } catch (error) {
        console.error('Monitor Init Error:', error);
    }
}

async function loadRequiredData() {
    try {
        // 1. Load All Users
        const userResponse = await fetch('../../backend/users.php');
        allUsers = await userResponse.json();
        if (allUsers.error) throw new Error(allUsers.error);

        // 2. Load All Orders (for revenue calculation)
        const orderResponse = await fetch('../../backend/orders.php');
        allOrders = await orderResponse.json();
        if (allOrders.error) throw new Error(allOrders.error);

    } catch (error) {
        console.error('Error loading monitor data:', error);
        alert('Failed to load monitoring data');
    }
}

function renderMonitor() {
    const tableBody = document.getElementById('monitorTableBody');
    const roleFilter = document.getElementById('roleFilter');
    if (!tableBody || !roleFilter) return;

    const selectedRole = roleFilter.value;
    tableBody.innerHTML = '';

    const filteredUsers = allUsers.filter(user => {
        if (selectedRole === 'all') return true;
        return user.role === selectedRole;
    });

    let activeCount = 0;

    filteredUsers.forEach(user => {
        // Calculate Revenue attributed to this user
        const userRevenue = allOrders
            .filter(order => order.user_id === user.user_id)
            .reduce((sum, order) => sum + parseFloat(order.grand_total), 0);

        // Check if user is "Online"
        // Logic: if last_login exists and (last_logout is null OR last_login > last_logout)
        const lastLogin = user.last_login ? new Date(user.last_login) : null;
        const lastLogout = user.last_logout ? new Date(user.last_logout) : null;

        let isOnline = false;
        if (lastLogin) {
            if (!lastLogout || lastLogin > lastLogout) {
                // Also check if last_login was within last 24 hours to avoid stale "online" statuses
                // though usually we trust the explicit logout.
                isOnline = true;
            }
        }

        if (isOnline) activeCount++;

        const row = document.createElement('tr');
        row.innerHTML = `
            <td>
                <div class="user-info">
                    <div class="user-avatar">${(user.full_name || user.email).charAt(0).toUpperCase()}</div>
                    <div style="display: flex; flex-direction: column;">
                        <span style="font-weight: 600;">${user.full_name || 'System User'}</span>
                        <span style="font-size: 0.85em; color: #718096;">${user.email}</span>
                    </div>
                </div>
            </td>
            <td><span class="badge badge-${user.role}">${user.role === 'admin' ? 'Administrator' : 'Staff'}</span></td>
            <td>
                <span style="display:flex; align-items:center; gap:8px;">
                    <span style="width:10px; height:10px; border-radius:50%; background:${isOnline ? '#28a745' : '#a0aec0'}"></span>
                    <span style="color: ${isOnline ? '#28a745' : '#718096'}; font-weight: 500;">${isOnline ? 'Online' : 'Offline'}</span>
                </span>
            </td>
            <td>${formatLastActivity(user.last_login)}</td>
            <td>${formatLastActivity(user.last_logout)}</td>
            <td><span class="revenue-value">${formatCurrency(userRevenue)}</span></td>
        `;
        tableBody.appendChild(row);
    });

    // Update Summary Cards
    document.getElementById('totalTeam').textContent = allUsers.length;
    document.getElementById('activeToday').textContent = activeCount;

    if (filteredUsers.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="6" class="empty-state"><i class="fas fa-user-slash"></i><p>No matching users found</p></td></tr>';
    }
}

function formatLastActivity(timestamp) {
    if (!timestamp || timestamp === '0000-00-00 00:00:00') return '<span style="color:#cbd5e0">No records</span>';

    const date = new Date(timestamp);
    const now = new Date();

    if (date.toDateString() === now.toDateString()) {
        return 'Today at ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

// function formatCurrency(amount) {
//     return new Intl.NumberFormat('en-IN', {
//         style: 'currency',
//         currency: 'INR',
//         minimumFractionDigits: 2
//     }).format(amount);
// }

function handleLogout() {
    window.location.href = '../Logout/logout.html';
}
