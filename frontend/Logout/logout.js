/**
 * logout.js - Handles secure logout process
 */

document.addEventListener('DOMContentLoaded', () => {
    // 1. Call backend logout
    fetch('../../backend/logout.php')
        .then(() => {
            // 2. Clear Session Data
            sessionStorage.removeItem('ims_session');

            // 3. Animate and Redirect
            setTimeout(() => {
                window.location.replace('../Login/login.html');
            }, 1500);
        })
        .catch(error => {
            console.error('Logout error:', error);
            sessionStorage.removeItem('ims_session');
            window.location.replace('../Login/login.html');
        });
});
