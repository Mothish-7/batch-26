// adduser.js

/**
 * Global Password Toggle (Bulletproof)
 * Defined at top level to ensure availability for onclick
 */
window.toggleUserPassword = function () {
    console.log('Toggle User Password clicked');
    const passwordInput = document.getElementById('userPassword');
    const toggleBtn = document.getElementById('togglePasswordBtn');

    if (!passwordInput) {
        console.error('Password input not found!');
        return;
    }

    const isPassword = passwordInput.getAttribute('type') === 'password';
    console.log('Current type is:', isPassword ? 'password' : 'text');

    // Toggle type attribute directly
    passwordInput.setAttribute('type', isPassword ? 'text' : 'password');

    // Switch icon class
    const icon = toggleBtn ? toggleBtn.querySelector('i') : null;
    if (icon) {
        if (isPassword) {
            icon.classList.remove('fa-eye');
            icon.classList.add('fa-eye-slash');
        } else {
            icon.classList.remove('fa-eye-slash');
            icon.classList.add('fa-eye');
        }
    }

    passwordInput.focus();
};

document.addEventListener('DOMContentLoaded', function () {
    // 1. Session Validation
    const session = JSON.parse(sessionStorage.getItem('ims_session') || '{}');
    if (!session.adminEmail || session.role !== 'admin') {
        window.location.href = '../Login/login.html'; // Redirect if not admin
        return;
    }

    // 2. Initial Setup
    initDOMElements();
    loadUsers();
    setupPasswordStrength();
    setupEventListeners();
    updateRoleUI(); // Initial UI state
});

// --- State ---
let isEditing = false;
let editingUserId = null;
let currentDataOwner = null;

// Determine Data Owner on load
const session = JSON.parse(sessionStorage.getItem('ims_session') || '{}');
// If I am a sub-admin/user, I have a dataOwner. If I am the root admin, I AM the dataOwner.
currentDataOwner = session.dataOwner || session.adminEmail;

// --- DOM Elements Group ---
// Will be accessed inside functions to ensure availability
let userForm, formTitle, submitBtn, cancelBtn, emailInput, passwordInput, roleSelect, userIdInput, togglePasswordBtn, notification;

function initDOMElements() {
    userForm = document.getElementById('userForm');
    formTitle = document.getElementById('formTitle');
    submitBtn = document.getElementById('submitBtn');
    cancelBtn = document.getElementById('cancelBtn');
    emailInput = document.getElementById('userEmail');
    passwordInput = document.getElementById('userPassword');
    roleSelect = document.getElementById('userRole');
    userIdInput = document.getElementById('userId');
    togglePasswordBtn = document.getElementById('togglePasswordBtn');
    notification = document.getElementById('notification');
}

// --- Functions ---

function loadUsers() {
    const tableBody = document.getElementById('usersTableBody');
    const searchTerm = document.getElementById('searchUser').value.toLowerCase();

    fetch('../../backend/users.php')
        .then(response => response.json())
        .then(data => {
            if (data.error) throw new Error(data.error);

            const myUsers = data || [];
            tableBody.innerHTML = '';

            myUsers.forEach(user => {
                // Simple search filter
                if (searchTerm && !user.email.toLowerCase().includes(searchTerm)) return;

                const row = document.createElement('tr');
                const roleClass = user.role === 'admin' ? 'role-admin' : 'role-user';
                const roleName = user.role === 'admin' ? 'Administrator' : 'User';

                row.innerHTML = `
                <td>
                    <div style="display:flex; flex-direction:column;">
                        <span style="font-weight:500;">${user.email}</span>
                        <span style="font-size:12px; color:#a0aec0;">ID: ${user.user_id}</span>
                    </div>
                </td>
                <td><span class="user-role-badge ${roleClass}">${roleName}</span></td>
                <td>${new Date(user.created_at).toLocaleDateString()}</td>
                <td>
                    <button class="action-btn btn-edit-user" onclick="editUser('${user.user_id}')" title="Edit">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="action-btn btn-delete-user" onclick="deleteUser('${user.user_id}')" title="Delete">
                        <i class="fas fa-trash-alt"></i>
                    </button>
                </td>
            `;
                tableBody.appendChild(row);
            });

            if (tableBody.children.length === 0) {
                tableBody.innerHTML = '<tr><td colspan="4" style="text-align:center;">No users found</td></tr>';
            }
        })
        .catch(error => {
            console.error('Error loading users:', error);
            tableBody.innerHTML = '<tr><td colspan="4" style="text-align:center; color: red;">Failed to load users</td></tr>';
        });
}

let allUsers = []; // Local cache for editing
fetch('../../backend/users.php').then(r => r.json()).then(d => allUsers = d);

// Helper functions removed as backend handles storage

function setupEventListeners() {
    // Submit Handler
    userForm.addEventListener('submit', function (e) {
        e.preventDefault();

        const email = emailInput.value.trim();
        const password = passwordInput.value;
        const role = roleSelect.value;

        if (!validateEmail(email)) return;

        if (isEditing) {
            updateUser(editingUserId, email, password, role);
        } else {
            addUser(email, password, role);
        }
    });

    // Cancel Handler
    cancelBtn.addEventListener('click', resetForm);

    // Search Handler
    document.getElementById('searchUser').addEventListener('input', loadUsers);

    // Role Selection Change
    if (roleSelect) {
        roleSelect.addEventListener('change', updateRoleUI);
    }
}

// Global Toggle defined at top

function updateRoleUI() {
    const role = roleSelect.value;
    const permissionsSection = document.querySelector('.permissions-section');

    // 1. Toggle Permissions Section (Only for Admin)
    if (permissionsSection) {
        permissionsSection.style.display = (role === 'admin') ? 'block' : 'none';
    }

    // 2. Update Submit Button Text
    const actionText = isEditing ? 'Update' : 'Save';
    const roleText = (role === 'admin') ? 'Admin' : 'User';

    // Preserve the icon
    const icon = submitBtn.querySelector('i').outerHTML;
    submitBtn.innerHTML = `${icon} ${actionText} ${roleText}`;
}

function validateEmail(email) {
    return true; // Email validation will be handled by backend uniqueness check
}

function addUser(email, password, role) {
    const permissions = getSelectedPermissions();

    fetch('../../backend/users.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            email: email,
            password: password,
            role: role,
            permissions: permissions,
            full_name: email.split('@')[0] // Fallback name
        })
    })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                showNotification('User added successfully');
                resetForm();
                loadUsers();
            } else {
                throw new Error(data.error || 'Failed to add user');
            }
        })
        .catch(error => {
            showNotification(error.message);
        });
}

function updateUser(id, email, password, role) {
    const permissions = getSelectedPermissions();

    fetch('../../backend/users.php', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            user_id: id,
            email: email,
            password: password,
            role: role,
            permissions: permissions,
            full_name: email.split('@')[0]
        })
    })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                showNotification('User updated successfully');
                resetForm();
                loadUsers();
            } else {
                throw new Error(data.error || 'Failed to update user');
            }
        })
        .catch(error => {
            showNotification(error.message);
        });
}

// Global scope for HTML access
window.deleteUser = function (id) {
    if (!confirm('Are you sure you want to delete this user?')) return;

    fetch(`../../backend/users.php?user_id=${id}`, {
        method: 'DELETE'
    })
        .then(response => response.json())
        .then(data => {
            if (data.success) {
                showNotification('User deleted');
                loadUsers();
            } else {
                throw new Error(data.error || 'Failed to delete user');
            }
        })
        .catch(error => {
            showNotification(error.message);
        });
}

window.editUser = function (id) {
    // Find user from local cache or fetch again
    const user = allUsers.find(u => u.user_id === id);
    if (!user) return;

    // Set Form State
    isEditing = true;
    editingUserId = id;

    // UI Updates
    formTitle.innerHTML = '<i class="fas fa-user-edit"></i> Edit User';
    submitBtn.innerHTML = '<i class="fas fa-save"></i> Update User';
    cancelBtn.style.display = 'block';

    // Populate Data
    emailInput.value = user.email;
    passwordInput.value = ''; // Don't show hashed password
    roleSelect.value = user.role;
    userIdInput.value = user.user_id;

    // Set Permissions
    setPermissions(user.permissions);

    // Scroll to top
    document.querySelector('.main-content').scrollTop = 0;

    // Trigger password check
    passwordInput.dispatchEvent(new Event('input'));

    // Update UI based on role
    updateRoleUI();
}

function resetForm() {
    isEditing = false;
    editingUserId = null;
    userForm.reset();

    formTitle.innerHTML = '<i class="fas fa-user-plus"></i> Add New User';
    submitBtn.innerHTML = '<i class="fas fa-save"></i> Save User';
    cancelBtn.style.display = 'none';

    document.getElementById('emailError').textContent = '';

    // Reset Strength Meter
    document.getElementById('passwordStrengthContainer').style.display = 'none';

    // Reset Permissions (Select all by default)
    setPermissions(['dashboard', 'inventory', 'addproduct', 'report', 'usermanagement', 'monitoruser', 'settings']);

    // Reset UI to default role (User)
    updateRoleUI();
}

// --- Permissions Helpers ---
function getSelectedPermissions() {
    const checkboxes = document.querySelectorAll('.permissions-grid input[type="checkbox"]');
    const permissions = [];
    checkboxes.forEach(cb => {
        if (cb.checked) permissions.push(cb.getAttribute('data-module'));
    });
    return permissions;
}

function setPermissions(permissionsList) {
    const checkboxes = document.querySelectorAll('.permissions-grid input[type="checkbox"]');
    checkboxes.forEach(cb => {
        const module = cb.getAttribute('data-module');
        cb.checked = permissionsList ? permissionsList.includes(module) : false;
    });
}

function showNotification(msg) {
    notification.querySelector('#notificationMessage').textContent = msg;
    notification.classList.add('show');
    setTimeout(() => notification.classList.remove('show'), 3000);
}

// --- Password Strength Logic ---
function setupPasswordStrength() {
    passwordInput.addEventListener('input', function () {
        const password = this.value;
        const container = document.getElementById('passwordStrengthContainer');
        const text = document.getElementById('strengthText');
        const containerClass = container.classList; // used for scoping styles if needed

        if (password.length === 0) {
            container.style.display = 'none';
            return;
        }

        container.style.display = 'block';

        let strength = 0;

        if (password.length >= 6) strength++;
        if (password.length >= 10) strength++;
        if (/[A-Z]/.test(password) && /[0-9]/.test(password)) strength++;

        // Remove old classes
        container.classList.remove('strength-weak', 'strength-normal', 'strength-strong');

        if (strength <= 1) {
            container.classList.add('strength-weak');
            text.textContent = 'Weak';
        } else if (strength === 2) {
            container.classList.add('strength-normal');
            text.textContent = 'Normal';
        } else {
            container.classList.add('strength-strong');
            text.textContent = 'Strong';
        }
    });
}
