/**
 * Activity Page Logic
 * Handles loading and displaying the full user activity log
 */

document.addEventListener('DOMContentLoaded', function () {
    // Check Auth
    // Check Auth - Fixed to use compatible session key
    const sessionData = sessionStorage.getItem('ims_session');
    if (!sessionData) {
        window.location.href = '../Login/login.html';
        return;
    }

    const session = JSON.parse(sessionData);
    // Validate strict admin session
    if (session.role !== 'admin' || !session.adminEmail) {
        window.location.href = '../Login/login.html';
        return;
    }

    const adminEmail = session.adminEmail;

    // Update Profile Name
    const adminNameDisplay = document.getElementById('adminNameDisplay');
    if (adminNameDisplay) {
        // format name from email
        const namePart = adminEmail.split('@')[0];
        const formattedName = namePart.charAt(0).toUpperCase() + namePart.slice(1);
        adminNameDisplay.textContent = formattedName;
    }

    // Load logs for the Data Owner context
    const dataOwner = session.dataOwner || adminEmail;
    loadFullActivityLog(dataOwner);
});

function loadFullActivityLog() {
    const activityContainer = document.getElementById('fullActivityList');
    if (!activityContainer) return;

    fetch('../../backend/activity_log.php')
        .then(response => response.json())
        .then(data => {
            if (data.error) throw new Error(data.error);

            const activities = data || [];

            if (activities.length === 0) {
                activityContainer.innerHTML = `
                <div class="no-activity-placeholder">
                    <i class="fas fa-stream"></i>
                    <p>No activity history found.</p>
                </div>
            `;
                return;
            }

            let html = '';
            activities.forEach(activity => {
                const timeString = formatTimeAgo(new Date(activity.created_at));

                // Map action to type
                let type = 'info';
                if (activity.action.includes('Add Product')) type = 'add_product';
                else if (activity.action.includes('Update Product')) type = 'update_product';
                else if (activity.action.includes('Delete Product')) type = 'delete_product';
                else if (activity.action.includes('Add Supplier')) type = 'add_supplier';
                else if (activity.action.includes('Login')) type = 'login';

                const { iconClass, colorClass } = getActivityTypeInfo(type);

                html += `
                <div class="dashboard-activity-item">
                    <div class="activity-icon ${colorClass}">
                        <i class="${iconClass}"></i>
                    </div>
                    <div class="activity-content">
                        <div class="activity-title">${escapeHtml(activity.action)}</div>
                        <div class="activity-description">${escapeHtml(activity.details)}</div>
                        <div class="activity-meta">
                            <span class="activity-time">${timeString}</span>
                        </div>
                    </div>
                </div>
            `;
            });

            activityContainer.innerHTML = html;
        })
        .catch(error => {
            console.error('Error loading activity logs:', error);
            activityContainer.innerHTML = '<p style="color:red; text-align:center;">Failed to load activity log</p>';
        });
}

// Reuse helper functions similar to dashboard.js to maintain consistency
function formatTimeAgo(date) {
    const now = new Date();
    const diffInSeconds = Math.floor((now - date) / 1000);

    if (diffInSeconds < 60) return 'Just now';
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
    if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)}d ago`;
    return date.toLocaleDateString();
}

function getActivityTypeInfo(type) {
    // Aligned with dashboard.js types
    const types = {
        'add_product': { iconClass: 'fas fa-plus-circle', colorClass: 'add' },
        'update_product': { iconClass: 'fas fa-edit', colorClass: 'update' },
        'delete_product': { iconClass: 'fas fa-trash-alt', colorClass: 'delete' },
        'low_stock': { iconClass: 'fas fa-exclamation-triangle', colorClass: 'warning' },
        'restock': { iconClass: 'fas fa-boxes', colorClass: 'restock' },
        'sale': { iconClass: 'fas fa-shopping-cart', colorClass: 'sale' },
        // Legacy support if needed
        'add': { iconClass: 'fas fa-plus-circle', colorClass: 'add' },
        'update': { iconClass: 'fas fa-edit', colorClass: 'update' },
        'delete': { iconClass: 'fas fa-trash-alt', colorClass: 'delete' },
        'warning': { iconClass: 'fas fa-exclamation-triangle', colorClass: 'warning' }
    };

    return types[type] || { iconClass: 'fas fa-info-circle', colorClass: 'info' };
}

function escapeHtml(text) {
    if (typeof text !== 'string') return String(text || '');
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
