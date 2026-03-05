/**
 * GLOBAL SETTINGS LOADER - Enhanced Edition
 * Features:
 * - Smooth theme transitions with animations
 * - Offline support (localStorage fallback)
 * - Preload settings early
 * - Quick theme toggle widget
 */

(function () {
    'use strict';

    // Add theme transition styles
    const style = document.createElement('style');
    style.textContent = `
        :root {
            --primary-color: #3b82f6;
            --primary-hover: #2563eb;
            --success-color: #22c55e;
            --danger-color: #ef4444;
            --warning-color: #f59e0b;
        }

        body.dark-theme {
            --bg-page: #0f172a;
            --bg-card: #1e293b;
            --bg-card-glass: rgba(30, 41, 59, 0.8);
            --text-main: #f8fafc;
            --text-muted: #94a3b8;
            --border-color: #334155;
            --input-bg: #1e293b;
            --sidebar-bg: linear-gradient(180deg, #0f172a 0%, #1e293b 100%);
            --sidebar-header: #0f172a;
            --shadow-color: rgba(0, 0, 0, 0.3);
        }

        body.light-theme {
            --bg-page: #f8fafc;
            --bg-card: #ffffff;
            --bg-card-glass: rgba(255, 255, 255, 0.9);
            --text-main: #1e293b;
            --text-muted: #64748b;
            --border-color: #e2e8f0;
            --input-bg: #ffffff;
            --sidebar-bg: #0f172a; /* Force dark sidebar in light mode too */
            --sidebar-header: #111827;
            --shadow-color: rgba(0, 0, 0, 0.05);
        }

        body {
            background-color: var(--bg-page);
            color: var(--text-main);
            transition: background-color 0.3s ease, color 0.3s ease;
        }
        
        body.theme-transitioning * {
            transition: background-color 0.3s ease, color 0.3s ease, border-color 0.3s ease !important;
        }
        
        /* Theme widget removed - using light theme only */
        
        .fade-in {
            animation: fadeIn 0.3s ease-in;
        }
        
        @keyframes fadeIn {
            from { opacity: 0; transform: translateY(10px); }
            to { opacity: 1; transform: translateY(0); }
        }
    `;
    document.head.appendChild(style);

    /**
     * Load settings from sessionStorage or localStorage (offline fallback)
     */
    function loadSettings() {
        // Try sessionStorage first
        let sessionData = sessionStorage.getItem('ims_session');

        if (!sessionData) {
            // Fallback to localStorage for offline support
            console.log('Session expired, using localStorage fallback');
            sessionData = localStorage.getItem('ims_session_backup');
        }

        if (!sessionData) return null;

        try {
            return JSON.parse(sessionData);
        } catch (e) {
            console.error('Failed to parse settings:', e);
            return null;
        }
    }

    /**
     * Save settings for offline support
     */
    function saveSettingsOffline(session) {
        try {
            localStorage.setItem('ims_session_backup', JSON.stringify(session));
        } catch (e) {
            console.error('Failed to save offline backup:', e);
        }
    }

    /**
     * Apply theme with smooth transition
     */
    function applyTheme(theme, animate = true) {
        if (animate) {
            document.body.classList.add('theme-transitioning');
        }

        if (theme === 'dark') {
            document.body.classList.add('dark-theme');
            document.body.classList.remove('light-theme');
        } else if (theme === 'light') {
            document.body.classList.add('light-theme');
            document.body.classList.remove('dark-theme');
        } else {
            // System default
            const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
            if (prefersDark) {
                document.body.classList.add('dark-theme');
                document.body.classList.remove('light-theme');
            } else {
                document.body.classList.add('light-theme');
                document.body.classList.remove('dark-theme');
            }
        }

        // Remove transition class after animation
        if (animate) {
            setTimeout(() => {
                document.body.classList.remove('theme-transitioning');
            }, 300);
        }
    }

    /**
     * Apply settings from session data to the UI
     */
    function applySettingsFromSession(session, animate) {
        const settings = session.settings || {};
        const display = settings.display || {};

        // Apply Theme
        const theme = display.theme || 'dark';
        applyTheme(theme, animate);

        // Store for easy access
        window.imsSettings = {
            currency: display.currency || 'USD',
            itemsPerPage: display.items_per_page || 25,
            language: display.language || 'en',
            dateFormat: display.date_format || 'MM/DD/YYYY',
            theme: display.theme || 'dark'
        };

        // Apply Currency
        updateCurrencyDisplay(window.imsSettings.currency);
        updateThemeWidget('light');
    }

    /**
     * Load and apply settings - auto-fetches from backend if settings are missing
     */
    function applyGlobalSettings(animate = false) {
        try {
            const session = loadSettings();
            if (!session) {
                document.body.classList.add('dark-theme');
                return;
            }

            // Save for offline use
            saveSettingsOffline(session);

            // Apply immediately from whatever we have in cache
            applySettingsFromSession(session, animate);

            // If session has no settings data, fetch from backend
            // This handles fresh logins and new browser sessions
            if (!session.settings || !session.settings.display || !session.settings.display.currency) {
                fetchAndApplySettings(session);
            }

        } catch (error) {
            console.error('Error applying global settings:', error);
            document.body.classList.add('dark-theme');
        }
    }

    /**
     * Fetch settings from backend and apply them
     * Called automatically when session doesn't have settings
     */
    async function fetchAndApplySettings(existingSession) {
        try {
            const response = await fetch('../../backend/get_settings.php');
            if (!response.ok) return;
            const data = await response.json();

            if (data && !data.error && data.settings) {
                const session = existingSession || loadSettings() || {};
                session.settings = data.settings;
                sessionStorage.setItem('ims_session', JSON.stringify(session));
                saveSettingsOffline(session);
                applySettingsFromSession(session, false);
                console.log('✅ Settings loaded from backend:', data.settings.display?.currency || 'USD');
            }
        } catch (error) {
            console.error('Failed to fetch settings from backend:', error);
        }
    }

    /**
     * Update currency display
     */
    function updateCurrencyDisplay(currency) {
        const currencyMap = {
            'USD': '$',
            'EUR': '€',
            'GBP': '£',
            'INR': '₹',
            'AED': 'د.إ',
            'SAR': '﷼',
            'PKR': 'Rs',
            'BDT': '৳',
            'KWD': 'د.ك',
            'JPY': '¥',
            'CHF': 'CHF'
        };

        const symbol = currencyMap[currency] || '$';

        const currencyElems = document.querySelectorAll('.currency-selector span, .currency-display, #currencyBadge, .invoice-currency');
        currencyElems.forEach(el => {
            if (el.id === 'currencyBadge' || el.classList.contains('currency-display')) {
                el.textContent = `${currency} ${symbol}`;
            } else {
                el.textContent = symbol;
            }
        });

        window.currencySymbol = symbol;
        window.currencyCode = currency;
    }

    /**
     * Toggle theme (for widget)
     */
    function toggleTheme() {
        const session = loadSettings();
        if (!session) return;

        const currentTheme = session.settings?.display?.theme || 'light';
        const newTheme = currentTheme === 'light' ? 'dark' : 'light';

        // Update session
        if (!session.settings) session.settings = {};
        if (!session.settings.display) session.settings.display = {};
        session.settings.display.theme = newTheme;

        // Save to sessionStorage and localStorage
        sessionStorage.setItem('ims_session', JSON.stringify(session));
        saveSettingsOffline(session);

        // Apply with animation
        applyTheme(newTheme, true);

        // Update widget
        updateThemeWidget(newTheme);

        // Notify other tabs
        localStorage.setItem('ims_settings_updated', Date.now());

        // Also save to backend
        saveThemeToBackend(newTheme);
    }

    /**
     * Save theme to backend
     */
    async function saveThemeToBackend(theme) {
        try {
            const session = loadSettings();
            const display = session?.settings?.display || {};

            await fetch('../../backend/update_display.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    theme: theme,
                    currency: display.currency || 'USD',
                    itemsPerPage: display.items_per_page || 25,
                    language: display.language || 'en',
                    dateFormat: display.date_format || 'MM/DD/YYYY'
                })
            });
        } catch (error) {
            console.error('Failed to save theme to backend:', error);
        }
    }

    /**
     * Create quick theme toggle widget
     */
    function createThemeWidget() {
        // Theme widget disabled - always use light theme
        return;

        // Don't create on Settings page
        if (window.location.href.includes('Settings/settings.html')) return;

        const widget = document.createElement('div');
        widget.className = 'quick-settings-widget fade-in';
        widget.innerHTML = `
            <button class="quick-settings-btn" id="quickThemeDark" title="Dark Theme">
                <i class="fas fa-moon"></i>
            </button>
            <button class="quick-settings-btn" id="quickThemeLight" title="Light Theme">
                <i class="fas fa-sun"></i>
            </button>
        `;

        document.body.appendChild(widget);

        // Event listeners
        document.getElementById('quickThemeDark')?.addEventListener('click', () => {
            if (window.imsSettings?.theme !== 'dark') {
                toggleTheme();
            }
        });

        document.getElementById('quickThemeLight')?.addEventListener('click', () => {
            if (window.imsSettings?.theme !== 'light') {
                toggleTheme();
            }
        });
    }

    /**
     * Update theme widget active state
     */
    function updateThemeWidget(theme) {
        const darkBtn = document.getElementById('quickThemeDark');
        const lightBtn = document.getElementById('quickThemeLight');

        if (darkBtn && lightBtn) {
            darkBtn.classList.toggle('active', theme === 'dark');
            lightBtn.classList.toggle('active', theme === 'light');
        }
    }

    /**
     * Listen for settings updates from other tabs
     */
    window.addEventListener('storage', function (e) {
        if (e.key === 'ims_settings_updated') {
            console.log('Settings updated in another tab, applying...');
            // Force sync sessionStorage with newest settings from localStorage backup
            const backup = localStorage.getItem('ims_session_backup');
            if (backup) {
                sessionStorage.setItem('ims_session', backup);
            }
            applyGlobalSettings(true); // Apply with animation
        }
        if (e.key === 'ims_profile_updated') {
            console.log('Profile updated in another tab, refreshing UI...');
            // Sync sessionStorage from localStorage backup
            const backup = localStorage.getItem('ims_session_backup');
            if (backup) {
                sessionStorage.setItem('ims_session', backup);
            }

            // If there's an active sidebar on this page, refresh it
            if (window.adminSidebar && window.adminSidebar.refreshUI) {
                window.adminSidebar.refreshUI();
            }
        }
    });

    /**
     * Preload settings during page load
     */
    window.preloadSettings = async function () {
        try {
            const response = await fetch('../../backend/get_settings.php');
            const data = await response.json();

            if (data && !data.error) {
                const session = loadSettings() || {};
                session.settings = data.settings;
                sessionStorage.setItem('ims_session', JSON.stringify(session));
                saveSettingsOffline(session);
                applyGlobalSettings(false);
            }
        } catch (error) {
            console.error('Failed to preload settings:', error);
        }
    };

    /**
     * Format currency helper
     */
    window.formatCurrency = function (amount) {
        const num = parseFloat(amount) || 0;
        const symbol = window.currencySymbol || '$';

        // Format number with commas
        const formatted = num.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
        return `${symbol}${formatted}`;
    };

    /**
     * Global theme toggle function
     */
    window.toggleTheme = toggleTheme;
    window.applyGlobalSettings = applyGlobalSettings;
    window.updateCurrencyDisplay = updateCurrencyDisplay;
    window.applySettingsFromSession = applySettingsFromSession;

    /**
     * CSRF Protection
     */
    window.csrfToken = null;

    async function fetchCSRFToken() {
        try {
            const response = await originalFetch('../../backend/get_csrf.php');
            if (response.ok) {
                const data = await response.json();
                window.csrfToken = data.csrf_token;
                console.log('CSRF Token initialized');
            }
        } catch (error) {
            // Silent fail
        }
    }

    // Intercept all fetch calls to inject CSRF token
    const originalFetch = window.fetch;
    window.fetch = async function (resource, config) {
        // Only inject for state-changing methods to the same origin
        const method = (config?.method || 'GET').toUpperCase();
        const isStateChanging = ['POST', 'PUT', 'DELETE', 'PATCH'].includes(method);

        if (isStateChanging && typeof resource === 'string' && resource.includes('../../backend/')) {
            if (!config) config = {};
            const headers = config.headers ? new Headers(config.headers) : new Headers();

            if (!window.csrfToken) {
                await fetchCSRFToken();
            }

            if (window.csrfToken) {
                headers.set('X-CSRF-TOKEN', window.csrfToken);
            }
            config.headers = headers;
        }

        const response = await originalFetch(resource, config);

        // After any state-changing request, clear the token so the next one re-fetches
        // This is because the server regenerates the token on every validation
        if (isStateChanging) {
            window.csrfToken = null;
        }

        return response;
    };

    // Execute immediately
    applyGlobalSettings(false);
    fetchCSRFToken();

    // Also execute after DOM ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            applyGlobalSettings(false);
            // Theme widget removed - no longer creating it
        });
    }
    // Theme widget removed - no longer creating it

})();
