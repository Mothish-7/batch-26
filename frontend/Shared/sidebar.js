/**
 * SIDEBAR.JS - Sidebar Navigation Controller
 */

// Initialize immediately if document is already loaded, otherwise wait
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeSidebar);
} else {
    initializeSidebar();
}

function initializeSidebar() {
    // 1. Sidebar toggle for mobile
    const sidebarToggle = document.getElementById('sidebarToggle');
    const adminSidebar = document.getElementById('adminSidebar');

    if (sidebarToggle && adminSidebar) {
        sidebarToggle.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            adminSidebar.classList.toggle('collapsed');

            const mainContent = document.querySelector('.main-content');
            if (mainContent) {
                mainContent.classList.toggle('sidebar-collapsed');
            }
        });
    }

    // 2. Mobile menu toggle
    const mobileToggle = document.querySelector('.mobile-menu-toggle');
    if (mobileToggle) {
        mobileToggle.addEventListener('click', function () {
            adminSidebar.classList.toggle('mobile-open');
        });
    }

    // 3. Initial UI update
    updateSidebarUI();

    // 4. Attach logout handler
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', handleLogout);
    }

    // 5. Apply Permissions
    applyPermissions();
}

/**
 * Global function to refresh sidebar UI from session
 */
function updateSidebarUI() {
    try {
        const sessionData = sessionStorage.getItem('ims_session');
        if (!sessionData) return;

        const session = JSON.parse(sessionData);

        // Update Name (Using unified fullName key)
        const name = session.fullName || session.name;
        const email = session.adminEmail || session.userEmail || session.email || 'User';
        const displayName = name || email.split('@')[0];

        const adminNameElements = document.querySelectorAll('.admin-name, #sidebarAdminName');
        adminNameElements.forEach(el => {
            if (el) el.textContent = displayName.charAt(0).toUpperCase() + displayName.slice(1);
        });

        // Update Company Name
        const companyName = session.companyName || session.companyId || 'SZA GLOBAL';
        const companyEl = document.getElementById('sidebarCompanyName');
        if (companyEl) {
            companyEl.textContent = companyName;
        }

        // Update Role
        const roleElements = document.querySelectorAll('.admin-role, #sidebarAdminRole');
        roleElements.forEach(el => {
            if (el) {
                const role = session.role || 'Administrator';
                el.textContent = role.charAt(0).toUpperCase() + role.slice(1);
            }
        });

    } catch (error) {
        console.error('Error updating sidebar UI:', error);
    }
}

function applyPermissions() {
    try {
        const sessionData = sessionStorage.getItem('ims_session');
        if (!sessionData) return;

        const session = JSON.parse(sessionData);
        const role = (session.role || '').toLowerCase();

        const moduleMap = {
            'dashboard': 'Dashboard/dashboard.html',
            'userdashboard': 'UserDashboard/user-dashboard.html',
            'inventory': 'Inventory/inventory.html',
            'addproduct': 'AddProduct/addproduct.html',
            'purchaseorders': 'PurchaseOrders/purchase-orders.html',
            'report': 'Report/report.html',
            'usermanagement': 'AddUser/adduser.html',
            'monitoruser': 'MonitorUser/monitoruser.html',
            'suppliers': 'Suppliers/suppliers.html',
            'settings': 'Settings/settings.html',
            'sms': 'sms/index.html',
            'whatsapp': 'WhatsApp/index.html'
        };

        const billingLink = document.getElementById('billingDashboardLink');
        const adminDashboardLink = document.querySelector('.nav-link[href*="Dashboard/dashboard.html"]:not([id="billingDashboardLink"])');
        const smsLink = document.getElementById('smsMarketingLink');

        // Initial Reset (Show everything, then filter)
        document.querySelectorAll('.nav-item').forEach(item => item.style.display = 'block');

        if (role === 'admin' || role === 'sub_admin') {
            // Admin specific overrides
            if (billingLink) billingLink.closest('.nav-item').style.display = 'none';
            if (adminDashboardLink) adminDashboardLink.closest('.nav-item').style.display = 'block';
            if (smsLink) smsLink.closest('.nav-item').style.display = 'block';

            // If root admin, we're done - they see everything
            if (session.isRoot) return;
        } else if (role === 'user' || role === 'billing') {
            // User/Billing: Strict whitelist (Old User Sidebar approach)
            document.querySelectorAll('.nav-item').forEach(item => {
                const link = item.querySelector('.nav-link');
                if (link && link.id === 'billingDashboardLink') {
                    item.style.display = 'block';
                } else {
                    item.style.display = 'none';
                }
            });
            return; // Exit early for standard users
        }

        // Get permissions and normalize for sub-admins
        let p = session.permissions || [];
        if (typeof p === 'string') {
            try { p = JSON.parse(p); } catch (e) { p = []; }
        }
        const permissions = Array.isArray(p) ? p : [];

        // Apply module-based filtering
        const navLinks = document.querySelectorAll('.nav-link');
        navLinks.forEach(link => {
            const href = link.getAttribute('href');
            if (!href || href === '#' || href.includes('logout.html') || href.includes('user-dashboard.html')) return;

            let allowed = false;

            // Check if this link belongs to a module the user has permission for
            for (const [module, pattern] of Object.entries(moduleMap)) {
                if (href.includes(pattern)) {
                    // Always show Purchase Orders and Suppliers for admins
                    if ((role.includes('admin')) && (module === 'purchaseorders' || module === 'suppliers')) {
                        allowed = true;
                    } else if (role.includes('admin') && (module === 'sms' || module === 'whatsapp')) {
                        allowed = true;
                    } else if (permissions.includes(module)) {
                        allowed = true;
                    }
                    break;
                }
            }

            if (!allowed) {
                const item = link.closest('.nav-item');
                if (item) item.style.display = 'none';
            }
        });

    } catch (e) {
        console.error('Permission Error:', e);
    }
}

function handleLogout() {
    const pathParts = window.location.pathname.split('/');
    const batchIdx = pathParts.findIndex(p => p.toLowerCase().includes('batch'));
    let logoutPath = '../Logout/logout.html';

    if (batchIdx !== -1) {
        const hops = pathParts.length - batchIdx - 2;
        logoutPath = (hops > 0 ? '../'.repeat(hops) : '') + 'frontend/Logout/logout.html';
    }

    window.location.href = logoutPath;
}

// Global API
window.adminSidebar = {
    setActivePage: function (pageName) {
        const links = document.querySelectorAll('.nav-link');
        links.forEach(link => link.classList.remove('active'));
        const cleanName = pageName.replace('.html', '');
        const activeLink = document.querySelector(`.nav-link[href*="${cleanName}"]`);
        if (activeLink) activeLink.classList.add('active');
    },
    refreshUI: updateSidebarUI
};

function hidePageLoader() {
    const loader = document.getElementById('pageLoader');
    if (loader) {
        setTimeout(() => {
            loader.classList.add('fade-out');
            setTimeout(() => { if (loader.parentNode) loader.remove(); }, 600);
        }, 500);
    }
}

window.addEventListener('load', hidePageLoader);
setTimeout(hidePageLoader, 3000);