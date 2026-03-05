/**
 * logout.js - Handles secure logout process
 */

document.addEventListener('DOMContentLoaded', async () => {
    try {
        // 1. Fetch CSRF Token
        const csrfResp = await fetch('../../backend/get_csrf.php');
        const { csrf_token } = await csrfResp.json();

        // 2. Call backend logout with token
        await fetch('../../backend/logout.php', {
            method: 'POST', // logout.php needs CSRF which is usually for POST, let's check if it accepts headers
            headers: {
                'X-CSRF-TOKEN': csrf_token
            }
        });

        // 3. Clear Session Data
        sessionStorage.removeItem('ims_session');
        localStorage.removeItem('ims_session_backup'); // Clear backup too

        // 4. Animate and Redirect
        setTimeout(() => {
            window.location.replace('../Login/login.html');
        }, 1500);

    } catch (error) {
        console.error('Logout error:', error);
        sessionStorage.removeItem('ims_session');
        window.location.replace('../Login/login.html');
    }
});
