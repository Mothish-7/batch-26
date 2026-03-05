/**
 * IMS - Inventory Management System
 * FIXED Login Handler with Strict Role-Based Authentication
 * Frontend-only implementation
 */

document.addEventListener("DOMContentLoaded", function () {
    initLoginSystem();
});

/**
 * Initialize login system
 */
function initLoginSystem() {
    // Get DOM elements
    const loginForm = document.getElementById('loginForm');
    const emailInput = document.getElementById('loginEmail');
    const passwordInput = document.getElementById('loginPassword');
    const togglePasswordBtn = document.getElementById('toggleLoginPassword');
    const roleSelect = document.getElementById('loginRole');

    // Basic element check
    if (!loginForm || !emailInput || !passwordInput || !roleSelect) {
        console.error("Required login elements not found");
        return;
    }

    // Password visibility toggle
    if (togglePasswordBtn) {
        togglePasswordBtn.addEventListener('click', function (e) {
            e.preventDefault();
            const showIcon = this.querySelector('.show-icon');
            const hideIcon = this.querySelector('.hide-icon');

            if (passwordInput.type === 'password') {
                passwordInput.type = 'text';
                if (showIcon) showIcon.style.display = 'none';
                if (hideIcon) hideIcon.style.display = 'block';
            } else {
                passwordInput.type = 'password';
                if (showIcon) showIcon.style.display = 'block';
                if (hideIcon) hideIcon.style.display = 'none';
            }
            passwordInput.focus();
        });
    }

    // Role selection change for sub-roles
    roleSelect.addEventListener('change', function () {
        const subRoleGroup = document.getElementById('subRoleGroup');
        if (this.value === 'user') {
            subRoleGroup.style.display = 'block';
        } else {
            subRoleGroup.style.display = 'none';
        }
    });

    // Form submission
    loginForm.addEventListener('submit', function (e) {
        e.preventDefault();
        handleLogin();
    });

    // Clear errors on input
    emailInput.addEventListener('input', clearFieldError);
    passwordInput.addEventListener('input', clearFieldError);
    roleSelect.addEventListener('change', clearFieldError);

    // Set focus
    emailInput.focus();
}

/**
 * Handle login form submission
 */
function handleLogin() {
    // Get form values
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;
    const selectedRole = document.getElementById('loginRole').value;
    const subRole = document.getElementById('subRole').value;

    // Clear previous errors
    clearAllErrors();

    // Validate inputs
    if (!validateForm(email, password, selectedRole)) {
        return;
    }

    // Show loading state
    setLoadingState(true);

    // Prepare data for backend
    const loginData = {
        email: email,
        password: password,
        role: selectedRole
    };

    // Call backend API
    fetch('../../backend/login.php', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(loginData)
    })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                const user = data.user;

                // Determine final effective role based on sub-selection
                let effectiveRole = user.role;
                if (selectedRole === 'user') {
                    effectiveRole = subRole === 'wholesale' ? 'wholesale' : 'user';
                }

                // Store session
                const sessionData = {
                    userId: user.userId,
                    email: user.email,
                    fullName: user.fullName,
                    role: effectiveRole,
                    actualDbRole: user.role, // Keep track of base permission
                    companyId: user.companyId,
                    adminEmail: user.role === 'admin' ? user.email : undefined,
                    userEmail: (user.role === 'user' || user.role === 'wholesale') ? user.email : undefined,
                    dataOwner: user.companyId,
                    permissions: user.permissions || (effectiveRole === 'admin' ?
                        ['dashboard', 'inventory', 'addproduct', 'purchaseorders', 'suppliers', 'report', 'usermanagement', 'monitoruser', 'settings'] :
                        (effectiveRole === 'wholesale' ? ['wholesalesales'] : ['userdashboard']))
                };

                sessionStorage.setItem('ims_session', JSON.stringify(sessionData));

                // Redirect based on effective role
                setTimeout(() => {
                    if (effectiveRole === 'admin') {
                        window.location.href = '../Dashboard/dashboard.html';
                    } else if (effectiveRole === 'wholesale') {
                        window.location.href = '../WholesaleSales/wholesale-sales.html';
                    } else {
                        window.location.href = '../UserDashboard/user-dashboard.html';
                    }
                }, 1000);
            } else {
                showError(data.error || 'Invalid credentials', 'passwordError');
                setLoadingState(false);
            }
        })
        .catch(error => {
            setLoadingState(false);
            showError('System error during login. Please try again.', 'passwordError');
            console.error('Login error:', error);
        });
}

/**
 * Validate form inputs
 */
function validateForm(email, password, role) {
    let isValid = true;

    // Email validation
    if (!email) {
        showFieldError('emailError', 'Email is required');
        isValid = false;
    } else if (!isValidEmail(email)) {
        showFieldError('emailError', 'Please enter a valid email');
        isValid = false;
    }

    // Password validation
    if (!password) {
        showFieldError('passwordError', 'Password is required');
        isValid = false;
    } else if (password.length < 6) {
        showFieldError('passwordError', 'Password must be at least 6 characters');
        isValid = false;
    }

    // Role validation
    if (!role) {
        showFieldError('roleError', 'Please select a role');
        isValid = false;
    }

    return isValid;
}

/**
 * CRITICAL FIX: Authenticate with STRICT role validation
 * Checks BOTH credentials AND role match - STOPS login on mismatch
 */
function authenticateWithRoleCheck(email, password, selectedRole) {
    try {
        const normalizedEmail = email.toLowerCase();

        // Step 1: Check what type of account this email belongs to
        const userTypeInfo = getUserTypeInfo(normalizedEmail);
        const userType = userTypeInfo.type;

        // Step 2: ENFORCE ROLE MATCH - STOP if mismatch
        if ((userType === 'admin' && selectedRole !== 'admin') ||
            (userType === 'user' && selectedRole !== 'user')) {

            // Allow 'sub_admin' to log in as 'admin' 
            if (userType === 'sub_admin' && selectedRole === 'admin') {
                // matched
            } else if (userType === 'sub_user' && selectedRole === 'user') {
                // matched
            } else {
                return {
                    success: false,
                    message: `Role mismatch: This email is registered as ${userType.toUpperCase()}. Please select correct role.`,
                    errorField: 'roleError'
                };
            }
        }

        // Step 3: If email not found
        if (userType === 'none') {
            return {
                success: false,
                message: 'No account found with this email',
                errorField: 'emailError'
            };
        }

        // Step 4: Validate credentials base on source
        if (userTypeInfo.source === 'ims_admins') {
            return validateAdminCredentials(normalizedEmail, password);
        } else if (userTypeInfo.source === 'ims_companies') {
            return validateUserCredentials(normalizedEmail, password);
        } else if (userTypeInfo.source === 'ims_users') {
            return validateSubUserCredentials(normalizedEmail, password);
        }

        return {
            success: false,
            message: 'System error: Unknown user source',
            errorField: 'passwordError'
        };

    } catch (error) {
        console.error('Authentication error:', error);
        return {
            success: false,
            message: 'System error during authentication',
            errorField: 'passwordError'
        };
    }
}

/**
 * Determine what type of account this email belongs to
 * Returns object: { type: 'admin'|'user'|'none', source: 'ims_admins'|'ims_companies'|'ims_users' }
 */
function getUserTypeInfo(normalizedEmail) {
    // 1. Check ims_admins (Root Admins)
    const adminsData = localStorage.getItem('ims_admins');
    if (adminsData) {
        const admins = JSON.parse(adminsData);
        if (admins.some(a => a.email && a.email.toLowerCase() === normalizedEmail)) {
            return { type: 'admin', source: 'ims_admins' };
        }
    }

    // 2. Check ims_users (Created Sub-Users)
    const usersData = localStorage.getItem('ims_users');
    if (usersData) {
        const users = JSON.parse(usersData);
        const foundUser = users.find(u => u.email && u.email.toLowerCase() === normalizedEmail);
        if (foundUser) {
            return {
                type: foundUser.role === 'admin' ? 'sub_admin' : 'sub_user', // differentiate for strict check if needed, or just return role
                source: 'ims_users'
            };
        }
    }

    // 3. Check ims_companies (Billing Users - Legacy?)
    const companiesData = localStorage.getItem('ims_companies');
    if (companiesData) {
        try {
            const companies = JSON.parse(companiesData);
            const isUser = companies.some(company =>
                company.billingUsers &&
                Array.isArray(company.billingUsers) &&
                company.billingUsers.some(user =>
                    user.email && user.email.toLowerCase() === normalizedEmail
                )
            );
            if (isUser) return { type: 'user', source: 'ims_companies' };
        } catch (e) { console.error(e); }
    }

    return { type: 'none', source: 'none' };
}

// Support for legacy function call if it exists else replace
function getUserType(normalizedEmail) {
    const info = getUserTypeInfo(normalizedEmail);
    // Normalize types for simple checks
    if (info.type === 'sub_admin') return 'admin';
    if (info.type === 'sub_user') return 'user';
    return info.type;
}

/**
 * Validate admin credentials (only called when role is CORRECT)
 */
function validateAdminCredentials(normalizedEmail, password) {
    const adminsData = localStorage.getItem('ims_admins');
    const admins = JSON.parse(adminsData || '[]');

    const admin = admins.find(a =>
        a.email && a.email.toLowerCase() === normalizedEmail &&
        a.password === password
    );

    if (admin) {
        return {
            success: true,
            user: admin, // Return full admin object
            dataOwner: admin.email // Root admin is their own data owner
        };
    } else {
        return { success: false, message: 'Incorrect password', errorField: 'passwordError' };
    }
}

function validateSubUserCredentials(normalizedEmail, password) {
    const usersData = localStorage.getItem('ims_users');
    const users = JSON.parse(usersData || '[]');

    const user = users.find(u =>
        u.email && u.email.toLowerCase() === normalizedEmail &&
        u.password === password
    );

    if (user) {
        return {
            success: true,
            user: user, // Return full user object (including permissions)
            dataOwner: user.dataOwner // Inherit data owner
        };
    } else {
        return { success: false, message: 'Incorrect password', errorField: 'passwordError' };
    }
}

/**
 * Validate user credentials (only called when role is CORRECT)
 */
function validateUserCredentials(normalizedEmail, password) {
    const companiesData = localStorage.getItem('ims_companies');
    let companies = [];
    try { companies = JSON.parse(companiesData); } catch (e) { return { success: false, message: 'System error', errorField: 'emailError' }; }

    for (const company of companies) {
        if (company.billingUsers && Array.isArray(company.billingUsers)) {
            const user = company.billingUsers.find(u =>
                u.email && u.email.toLowerCase() === normalizedEmail &&
                u.password === password
            );

            if (user) {
                return {
                    success: true,
                    user: user, // Return full user object
                    companyId: company.companyId,
                    dataOwner: company.billingUsers[0]?.email // Approximation for legacy
                };
            }
        }
    }

    return { success: false, message: 'Incorrect password', errorField: 'passwordError' };
}

/**
 * Store session in sessionStorage (EXACT FORMAT REQUIRED)
 */
function storeSession(user, role, dataOwnerOrCompanyId) {
    let sessionData = {};

    // Check if the third arg is an object or string (legacy handling)
    // In our new flow, we pass dataOwner. validation logic needs to return it.

    let dataOwner = dataOwnerOrCompanyId;
    // Handle specific legacy return where we might have got companyId but not dataOwner explicitly
    // Since we updated validations to return dataOwner...

    if (role === 'admin') {
        sessionData = {
            adminEmail: user.email,
            role: 'admin',
            dataOwner: dataOwner, // NEW: Shared context
            permissions: user.permissions || ['dashboard', 'inventory', 'addproduct', 'purchaseorders', 'suppliers', 'report', 'usermanagement', 'monitoruser', 'settings'] // Full for sub-admins if not specified
        };

        // Root admin check for absolute full access (Improved Case-Insensitivity)
        const adminsData = localStorage.getItem('ims_admins');
        const admins = JSON.parse(adminsData || '[]');
        const normalizedEmail = user.email.toLowerCase();

        if (admins.some(a => a.email && a.email.toLowerCase() === normalizedEmail)) {
            sessionData.isRoot = true;
            // Ensure root actually has all modules listed
            sessionData.permissions = ['dashboard', 'inventory', 'addproduct', 'purchaseorders', 'suppliers', 'report', 'usermanagement', 'monitoruser', 'settings'];
        }

    } else if (role === 'user' || role === 'wholesale') {
        sessionData = {
            userEmail: user.email,
            role: role,
            dataOwner: dataOwner, // NEW: Shared context
            companyId: dataOwner, // Map dataOwner to companyId for legacy compatibility
            permissions: user.permissions || ['dashboard', 'inventory', 'addproduct', 'report'] // Default subset
        };
    }

    sessionStorage.setItem('ims_session', JSON.stringify(sessionData));
    console.log('Session stored:', sessionData);
}

/**
 * Redirect to appropriate dashboard
 */
function redirectToDashboard(role) {
    // Show success message
    showSuccessMessage(role);

    // Redirect after delay
    setTimeout(() => {
        if (role === 'admin') {
            window.location.href = '../Dashboard/dashboard.html';
        } else if (role === 'wholesale') {
            window.location.href = '../WholesaleSales/wholesale-sales.html';
        } else if (role === 'user') {
            window.location.href = '../UserDashboard/user-dashboard.html';
        }
    }, 1500);
}

/**
 * Show success overlay
 */
function showSuccessMessage(role) {
    const roleName = role === 'admin' ? 'Admin' : 'User';
    const overlay = document.createElement('div');
    overlay.className = 'login-success-overlay';
    overlay.innerHTML = `
        <div class="login-success-modal">
            <div class="success-icon">✓</div>
            <h3>Login Successful</h3>
            <p>Welcome ${roleName}! Redirecting to dashboard...</p>
        </div>
    `;

    // Add minimal styles
    if (!document.getElementById('successStyles')) {
        const style = document.createElement('style');
        style.id = 'successStyles';
        style.textContent = `
            .login-success-overlay {
                position: fixed;
                top: 0; left: 0; right: 0; bottom: 0;
                background: rgba(0, 0, 0, 0.1);
                backdrop-filter: blur(8px);
                -webkit-backdrop-filter: blur(8px);
                display: flex;
                justify-content: center;
                align-items: center;
                z-index: 10000;
            }
            .login-success-modal {
                background: white;
                padding: 40px;
                border-radius: 12px;
                box-shadow: 0 10px 30px rgba(0,0,0,0.1);
                text-align: center;
                max-width: 400px;
                width: 90%;
            }
            .success-icon {
                font-size: 50px;
                color: #48bb78;
                margin-bottom: 20px;
            }
        `;
        document.head.appendChild(style);
    }

    document.body.appendChild(overlay);
}

/**
 * Error handling functions
 */
function showError(message, errorField = 'passwordError') {
    const errorDiv = document.getElementById(errorField);
    if (errorDiv) {
        errorDiv.textContent = message;
        errorDiv.style.display = 'block';
        errorDiv.style.color = '#e53e3e';
        errorDiv.style.fontSize = '14px';
        errorDiv.style.marginTop = '8px';
        errorDiv.style.padding = '8px 12px';
        errorDiv.style.backgroundColor = '#fed7d7';
        errorDiv.style.borderRadius = '6px';
        errorDiv.style.border = '1px solid #fc8181';

        // Shake animation for error
        errorDiv.style.animation = 'shake 0.5s ease';
        setTimeout(() => {
            errorDiv.style.animation = '';
        }, 500);
    }

    // Add shake animation if not present
    if (!document.getElementById('shakeAnimation')) {
        const shakeStyle = document.createElement('style');
        shakeStyle.id = 'shakeAnimation';
        shakeStyle.textContent = `
            @keyframes shake {
                0%, 100% { transform: translateX(0); }
                10%, 30%, 50%, 70%, 90% { transform: translateX(-5px); }
                20%, 40%, 60%, 80% { transform: translateX(5px); }
            }
        `;
        document.head.appendChild(shakeStyle);
    }
}

function showFieldError(elementId, message) {
    const element = document.getElementById(elementId);
    if (element) {
        element.textContent = message;
        element.style.display = 'block';
    }
}

function clearFieldError(e) {
    const errorId = e.target.id + 'Error';
    const errorElement = document.getElementById(errorId);
    if (errorElement) {
        errorElement.textContent = '';
        errorElement.style.display = 'none';
    }
}

function clearAllErrors() {
    const errorElements = document.querySelectorAll('.error-message');
    errorElements.forEach(el => {
        el.textContent = '';
        el.style.display = 'none';
    });
}

/**
 * Utility functions
 */
function isValidEmail(email) {
    const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return regex.test(email);
}

function setLoadingState(loading) {
    const submitBtn = document.querySelector('.submit-btn');
    if (!submitBtn) return;

    if (loading) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = 'Authenticating...';
        submitBtn.style.opacity = '0.7';
    } else {
        submitBtn.disabled = false;
        submitBtn.innerHTML = `
            <span class="button-text">Login to Dashboard</span>
            <span class="button-arrow">→</span>
        `;
        submitBtn.style.opacity = '1';
    }
}

// ==================== COMPATIBLE DASHBOARD SESSION VALIDATION ====================

/**
 * ADMIN DASHBOARD VALIDATION (dashboard.html & inventory.html)
 * Must match the EXACT session format from login.js
 */
function validateAdminSession() {
    try {
        const sessionData = sessionStorage.getItem('ims_session');

        // No session found
        if (!sessionData) {
            console.warn('No admin session found - redirecting to login');
            redirectToLogin();
            return null;
        }

        const session = JSON.parse(sessionData);

        // CRITICAL: Check EXACT session format from login.js
        if (session.role !== 'admin' || !session.adminEmail) {
            console.warn('Invalid admin session format:', session);
            sessionStorage.removeItem('ims_session');
            window.location.href = '../Login/login.html';
            return null;
        }

        console.log('Valid admin session found for:', session.adminEmail);
        return session;
    } catch (error) {
        console.error('Error validating admin session:', error);
        sessionStorage.removeItem('ims_session');
        window.location.href = '../Login/login.html';
        return null;
    }
}

/**
 * USER DASHBOARD VALIDATION (user-dashboard.html)
 */
function validateUserSession() {
    try {
        const sessionData = sessionStorage.getItem('ims_session');

        if (!sessionData) {
            redirectToLogin();
            return null;
        }

        const session = JSON.parse(sessionData);

        if (session.role !== 'user' || !session.userEmail || !session.companyId) {
            redirectToLogin();
            return null;
        }

        return session;
    } catch (error) {
        redirectToLogin();
        return null;
    }
}

function redirectToLogin() {
    sessionStorage.removeItem('ims_session');
    window.location.href = '../Login/login.html';
}

function logAuthActivity(type, email, dataOwner) {
    try {
        const storageKey = `ims_activities_${dataOwner}`;
        const activities = JSON.parse(localStorage.getItem(storageKey) || '[]');

        const activity = {
            id: 'auth_' + Date.now(),
            type: type, // 'login' or 'logout'
            title: `User ${type === 'login' ? 'Logged In' : 'Logged Out'}`,
            description: `User ${email} ${type === 'login' ? 'entered' : 'left'} the system`,
            timestamp: new Date().toISOString(),
            userEmail: email
        };

        activities.unshift(activity);
        if (activities.length > 100) activities.pop();
        localStorage.setItem(storageKey, JSON.stringify(activities));
    } catch (e) {
        console.error('Error logging auth activity:', e);
    }
}

// Make functions available globally
if (typeof window !== 'undefined') {
    window.validateAdminSession = validateAdminSession;
    window.validateUserSession = validateUserSession;
    window.redirectToLogin = redirectToLogin;
    window.logAuthActivity = logAuthActivity;
}