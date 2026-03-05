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
        // Calculate Revenue attributed to this user (Daily Reset)
        const userRevenue = parseFloat(user.daily_revenue || 0);

        // Check if user is "Online" (Using backend flag)
        const isOnline = parseInt(user.is_online) === 1;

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
            <td>
                ${isOnline ? `<button class="btn-reset-status" onclick="forceOffline('${user.user_id}')" title="Force Offline"><i class="fas fa-power-off"></i> Reset</button>` : '<span style="color:#cbd5e0; font-size:0.9em;">-</span>'}
            </td>
        `;
        tableBody.appendChild(row);
    });

    // Update Summary Cards
    document.getElementById('totalTeam').textContent = allUsers.length;
    document.getElementById('activeToday').textContent = activeCount;

    if (filteredUsers.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="7" class="empty-state"><i class="fas fa-user-slash"></i><p>No matching users found</p></td></tr>';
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

async function forceOffline(userId) {
    if (!confirm('Are you sure you want to manually mark this user as offline?')) return;

    try {
        // 1. Get CSRF Token
        const csrfResp = await fetch('../../backend/get_csrf.php');
        const { csrf_token } = await csrfResp.json();

        // 2. Call Reset API
        const response = await fetch('../../backend/users.php', {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRF-TOKEN': csrf_token
            },
            body: JSON.stringify({
                user_id: userId,
                action: 'reset_status'
            })
        });

        const data = await response.json();
        if (data.success) {
            alert('User status reset successfully');
            await loadRequiredData(); // Refresh UI
            renderMonitor();
        } else {
            alert('Error: ' + (data.error || 'Failed to reset status'));
        }

    } catch (error) {
        console.error('Force Offline error:', error);
        alert('Ajax error during reset');
    }
}

function handleLogout() {
    window.location.href = '../Logout/logout.html';
}
