/**
 * settings.js - IMS Settings Module Frontend Logic
 * Handles Profile, Notifications, Display, Security, and System Actions
 */

document.addEventListener('DOMContentLoaded', function () {
    // 1. Session Validation
    const session = JSON.parse(sessionStorage.getItem('ims_session') || '{}');
    if (!session.role || session.role !== 'admin') {
        window.location.href = '../Login/login.html';
        return;
    }

    // 2. Initialize
    initializeSettings();
    attachEventListeners();
});

// --- State ---
let currentSettings = {};

async function initializeSettings() {
    console.log('Fetching settings...');
    showLoading(true);

    try {
        const response = await fetch('../../backend/get_settings.php');
        if (!response.ok) {
            const text = await response.text();
            console.error('Fetch Settings Error:', text);
            throw new Error('Failed to load settings from server (' + response.status + ')');
        }
        const data = await response.json();

        if (data.error) throw new Error(data.error);

        // Populate Profile Fields
        const profileMap = {
            'emailAddress': data.email,
            'fullName': data.full_name,
            'phoneNumber': data.phone,
            'companyName': data.company_name
        };

        for (const [id, value] of Object.entries(profileMap)) {
            const el = document.getElementById(id);
            if (el) {
                el.value = (value === null || value === undefined) ? '' : value;
                // Important for reactive UI in settings.js
                el.dispatchEvent(new Event('input', { bubbles: true }));
            }
        }

        // Store settings
        currentSettings = data.settings || {};

        // Apply to UI
        applySettingsToUI(currentSettings);

        // Sync Sidebar
        if (window.adminSidebar && window.adminSidebar.refreshUI) {
            window.adminSidebar.refreshUI();
        }

    } catch (error) {
        console.error('Error fetching settings:', error);
        showNotification('Failed to load settings', 'error');
    } finally {
        showLoading(false);
    }
}

function applySettingsToUI(settings) {
    if (!settings) return;

    // 1. Display & Data Settings
    if (settings.display) {
        const d = settings.display;
        if (document.getElementById('themeToggle')) {
            document.getElementById('themeToggle').checked = (d.theme === 'dark');
        }
        if (d.currency && document.getElementById('currencySelect')) document.getElementById('currencySelect').value = d.currency;
        if (d.items_per_page && document.getElementById('itemsPerPage')) document.getElementById('itemsPerPage').value = d.items_per_page;
        if (d.language && document.getElementById('languageSelect')) document.getElementById('languageSelect').value = d.language;
        if (d.date_format && document.getElementById('dateFormat')) document.getElementById('dateFormat').value = d.date_format;

        // Apply theme immediately
        applyThemeGlobally(d.theme);

        // Update currency display in header
        updateCurrencyDisplay(d.currency || 'USD');
    }

    // 2. Notification Settings
    if (settings.notifications) {
        const n = settings.notifications;
        if (document.getElementById('emailNotificationsToggle')) {
            document.getElementById('emailNotificationsToggle').checked = n.email_notifications;
        }
        if (document.getElementById('lowStockAlertsToggle')) {
            document.getElementById('lowStockAlertsToggle').checked = n.low_stock_alerts;
        }
        if (document.getElementById('orderUpdatesToggle')) {
            document.getElementById('orderUpdatesToggle').checked = n.order_updates;
        }
        if (document.getElementById('weeklyReportsToggle')) {
            document.getElementById('weeklyReportsToggle').checked = n.weekly_reports;
        }
    }

    // 3. Security Settings
    if (settings.security) {
        const s = settings.security;
        if (s.hasOwnProperty('two_factor') && document.getElementById('twoFactorToggle')) {
            document.getElementById('twoFactorToggle').checked = s.two_factor;
        }
        if (s.session_timeout && document.getElementById('sessionTimeout')) {
            document.getElementById('sessionTimeout').value = s.session_timeout;
        }
    }
}

function updateCurrencyDisplay(currency) {
    const currencyMap = {
        'USD': '$',
        'EUR': '€',
        'GBP': '£',
        'INR': '₹',
        'KWD': 'د.ك',
        'JPY': '¥',
        'CHF': 'CHF'
    };

    const symbol = currencyMap[currency] || '$';
    const displayText = `${currency} ${symbol}`;

    // Update header currency display
    const currencySelector = document.querySelector('.currency-selector span');
    if (currencySelector) {
        currencySelector.textContent = displayText;
    }
}

function applyThemeGlobally(theme) {
    if (theme === 'dark') {
        document.body.classList.add('dark-theme');
        document.body.classList.remove('light-theme');
    } else if (theme === 'light') {
        document.body.classList.add('light-theme');
        document.body.classList.remove('dark-theme');
    } else {
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        document.body.classList.toggle('dark-theme', prefersDark);
    }
}

function attachEventListeners() {
    // Profile Form
    const profileForm = document.getElementById('profileForm');
    if (profileForm) {
        profileForm.addEventListener('submit', function (e) {
            e.preventDefault();
            saveProfile();
        });
    }

    // Save Notifications
    const saveNotifBtn = document.getElementById('saveNotificationsBtn');
    if (saveNotifBtn) saveNotifBtn.addEventListener('click', saveNotifications);

    // Save Display
    const saveDispBtn = document.getElementById('saveDisplayBtn');
    if (saveDispBtn) saveDispBtn.addEventListener('click', saveDisplay);

    // Save Security
    const saveSecBtn = document.getElementById('saveSecurityBtn');
    if (saveSecBtn) saveSecBtn.addEventListener('click', saveSecurity);

    // Backup Button
    const backupBtn = document.getElementById('backupBtn');
    if (backupBtn) backupBtn.addEventListener('click', performBackup);

    // Danger Zone
    const deleteBtn = document.getElementById('deleteAllDataBtn');
    if (deleteBtn) deleteBtn.addEventListener('click', handleDeleteAllData);

    // Password Toggle
    const togglePwBtn = document.getElementById('togglePasswordBtn');
    if (togglePwBtn) {
        togglePwBtn.addEventListener('click', function () {
            const input = document.getElementById('newPassword');
            const type = input.getAttribute('type') === 'password' ? 'text' : 'password';
            input.setAttribute('type', type);
            this.classList.toggle('fa-eye');
            this.classList.toggle('fa-eye-slash');
        });
    }

    // Live Profile Updates (Reactive UI)
    const liveFields = {
        'fullName': ['.admin-name', '#sidebarAdminName'],
        'companyName': ['#sidebarCompanyName']
    };

    for (const [id, targets] of Object.entries(liveFields)) {
        const input = document.getElementById(id);
        if (input) {
            input.addEventListener('input', function () {
                targets.forEach(selector => {
                    const el = document.querySelector(selector);
                    if (el) el.textContent = this.value || (id === 'fullName' ? 'Admin' : 'IMS GLOBAL');
                });
            });
        }
    }
}

// --- SAVE FUNCTIONS ---

async function saveProfile() {
    const fullName = document.getElementById('fullName')?.value || '';
    const email = document.getElementById('emailAddress')?.value || '';
    const phone = document.getElementById('phoneNumber')?.value || '';
    const companyName = document.getElementById('companyName')?.value || '';

    try {
        showLoading(true);
        const response = await fetch('../../backend/update_profile.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                full_name: fullName,
                email: email,
                phone: phone,
                company_name: companyName
            })
        });

        if (!response.ok) {
            const text = await response.text();
            console.error('Profile Update Server Error:', text);
            let errorMsg = 'Server error (' + response.status + ')';
            try {
                const errData = JSON.parse(text);
                errorMsg = errData.error || errorMsg;
            } catch (e) { }
            throw new Error(errorMsg);
        }

        const data = await response.json();
        if (data.success) {
            showNotification('Profile updated and synced successfully');

            // Update session for immediate change
            const session = JSON.parse(sessionStorage.getItem('ims_session') || '{}');
            session.fullName = fullName;
            session.email = email;
            session.companyName = companyName;
            sessionStorage.setItem('ims_session', JSON.stringify(session));

            // Backup for logout-recovery
            localStorage.setItem('ims_session_backup', JSON.stringify(session));

            // Notity all tabs to update UI (Sidebar names etc)
            localStorage.setItem('ims_profile_updated', Date.now());

            // Refresh sidebar on this page
            if (window.adminSidebar && window.adminSidebar.refreshUI) {
                window.adminSidebar.refreshUI();
            }

            // Also update any explicit elements showing the profile name
            const profileDisplay = document.querySelector('.user-info h4, .profile-name');
            if (profileDisplay) profileDisplay.textContent = fullName;
        } else {
            throw new Error(data.error || 'Failed to update profile');
        }
    } catch (error) {
        showNotification(error.message, 'error');
    } finally {
        showLoading(false);
    }
}

async function saveNotifications() {
    const notifications = {
        email_notifications: document.getElementById('emailNotificationsToggle')?.checked || false,
        low_stock_alerts: document.getElementById('lowStockAlertsToggle')?.checked || false,
        order_updates: document.getElementById('orderUpdatesToggle')?.checked || false,
        weekly_reports: document.getElementById('weeklyReportsToggle')?.checked || false
    };

    try {
        showLoading(true);
        const response = await fetch('../../backend/update_notifications.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(notifications)
        });

        if (!response.ok) {
            const text = await response.text();
            console.error('Notification Save Server Error:', text);
            throw new Error('Failed to save notifications (' + response.status + ')');
        }

        const data = await response.json();
        if (data.success) {
            showNotification('Preference signals saved to database');
        } else {
            throw new Error(data.error || 'Failed to save');
        }
    } catch (error) {
        showNotification(error.message, 'error');
    } finally {
        showLoading(false);
    }
}

async function saveDisplay() {
    const displaySettings = {
        theme: 'light', // Always use light theme
        currency: document.getElementById('currencySelect')?.value || 'USD',
        itemsPerPage: document.getElementById('itemsPerPage')?.value || '10',
        language: document.getElementById('languageSelect')?.value || 'en',
        dateFormat: document.getElementById('dateFormat')?.value || 'MM/DD/YYYY'
    };

    try {
        showLoading(true);
        const response = await fetch('../../backend/update_display.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(displaySettings)
        });

        if (!response.ok) {
            const text = await response.text();
            console.error('Display Update Server Error:', text);
            let errorMsg = 'Server error (' + response.status + ')';
            try {
                const errData = JSON.parse(text);
                errorMsg = errData.error || errorMsg;
            } catch (e) { }
            throw new Error(errorMsg);
        }

        const data = await response.json();
        if (data.success) {
            showNotification('Display settings saved globally');

            // Apply theme immediately
            applyThemeGlobally(displaySettings.theme);

            // Update currency display immediately
            updateCurrencyDisplay(displaySettings.currency);

            // Update session
            const session = JSON.parse(sessionStorage.getItem('ims_session') || '{}');
            session.settings = session.settings || {};
            session.settings.display = {
                theme: displaySettings.theme,
                currency: displaySettings.currency,
                items_per_page: displaySettings.itemsPerPage,
                language: displaySettings.language,
                date_format: displaySettings.dateFormat
            };
            sessionStorage.setItem('ims_session', JSON.stringify(session));
            localStorage.setItem('ims_session_backup', JSON.stringify(session));

            // Notify other tabs to change theme/currency
            localStorage.setItem('ims_settings_updated', Date.now());
        } else {
            throw new Error(data.error || 'Failed to save');
        }
    } catch (error) {
        showNotification(error.message, 'error');
    } finally {
        showLoading(false);
    }
}

async function saveSecurity() {
    const twoFactor = document.getElementById('twoFactorToggle')?.checked || false;
    const sessionTimeout = document.getElementById('sessionTimeout')?.value || '30';
    const newPassword = document.getElementById('newPassword')?.value || '';

    const payload = {
        two_factor: twoFactor ? 1 : 0,
        session_timeout: parseInt(sessionTimeout) || 30
    };

    if (newPassword) {
        payload.new_password = newPassword;
    }

    try {
        showLoading(true);
        const response = await fetch('../../backend/update_security.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            const text = await response.text();
            console.error('Security Update Server Error:', text);
            throw new Error('Security update failed (' + response.status + ')');
        }

        const data = await response.json();
        if (data.success) {
            showNotification('Account security updated in database');
            // Clear password field
            const pwInput = document.getElementById('newPassword');
            if (pwInput) pwInput.value = '';
        } else {
            throw new Error(data.error || 'Failed to update');
        }
    } catch (error) {
        showNotification(error.message, 'error');
    } finally {
        showLoading(false);
    }
}

async function performBackup() {
    if (!confirm('Start full system backup now? This will create a fresh SQL snapshot.')) return;

    try {
        showLoading(true);
        const formData = new FormData();
        formData.append('action', 'backup');

        const response = await fetch('../../backend/system_actions.php', {
            method: 'POST',
            body: formData
        });

        const data = await response.json();
        if (data.success) {
            showNotification('Backup generated successfully!');
        } else {
            throw new Error(data.error || 'Backup failed');
        }
    } catch (error) {
        showNotification(error.message, 'error');
    } finally {
        showLoading(false);
    }
}

async function handleDeleteAllData() {
    if (!confirm('⚠️ CRITICAL WARNING: This will permanently PURGE all inventory, bills, and user records. This CANNOT BE UNDONE!')) return;

    const confirmation = prompt('To confirm permanent deletion, type "DELETE":');
    if (confirmation !== 'DELETE') {
        showNotification('Purge cancelled', 'error');
        return;
    }

    try {
        showLoading(true);
        const formData = new FormData();
        formData.append('action', 'delete_all');
        formData.append('confirmation', confirmation);

        const response = await fetch('../../backend/system_actions.php', {
            method: 'POST',
            body: formData
        });

        const data = await response.json();
        if (data.success) {
            showNotification('All data successfully purged. System reset.', 'success');
            setTimeout(() => location.reload(), 2000);
        } else {
            throw new Error(data.error || 'Purge operation failed');
        }
    } catch (error) {
        showNotification(error.message, 'error');
    } finally {
        showLoading(false);
    }
}

// --- UTILITIES ---

function showNotification(msg, type = 'success') {
    let nav = document.getElementById('notification');
    if (!nav) {
        const div = document.createElement('div');
        div.id = 'notification';
        div.className = 'notification';
        div.innerHTML = `<i class="fas fa-info-circle"></i> <span id="notificationMessage"></span>`;
        document.body.appendChild(div);
        nav = div;
    }
    const icon = nav.querySelector('i');
    icon.className = type === 'error' ? 'fas fa-exclamation-triangle' : 'fas fa-check-circle';

    nav.querySelector('#notificationMessage').textContent = msg;
    nav.className = 'notification ' + (type === 'error' ? 'error' : 'success') + ' show';
    setTimeout(() => nav.classList.remove('show'), 3500);
}

function showLoading(show) {
    const loader = document.getElementById('pageLoader');
    if (!loader) return;
    if (show) {
        loader.style.display = 'flex';
        loader.classList.remove('fade-out');
    } else {
        loader.classList.add('fade-out');
        setTimeout(() => loader.style.display = 'none', 600);
    }
}
