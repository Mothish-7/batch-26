/**
 * IMS - Forgot Password Handler
 */

document.addEventListener("DOMContentLoaded", function () {
    const forgotForm = document.getElementById('forgotForm');
    const emailInput = document.getElementById('forgotEmail');
    const statusBox = document.getElementById('statusMessage');
    const submitBtn = document.getElementById('submitBtn');

    if (forgotForm) {
        forgotForm.addEventListener('submit', function (e) {
            e.preventDefault();
            handleReset();
        });
    }

    function handleReset() {
        const email = emailInput.value.trim();

        if (!email) return;

        // Loading state
        submitBtn.disabled = true;
        const originalText = submitBtn.querySelector('.button-text').innerHTML;
        submitBtn.querySelector('.button-text').innerHTML = 'Sending...';

        // Clear status
        statusBox.style.display = 'none';
        statusBox.className = 'status-box';

        // Get CSRF Token and send request
        fetch('../../backend/get_csrf.php')
            .then(r => r.json())
            .then(csrf => {
                return fetch('../../backend/forgot_password.php', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRF-TOKEN': csrf.csrf_token
                    },
                    body: JSON.stringify({ email: email })
                });
            })
            .then(response => response.json())
            .then(data => {
                submitBtn.disabled = false;
                submitBtn.querySelector('.button-text').innerHTML = originalText;

                statusBox.style.display = 'block';
                if (data.success) {
                    statusBox.textContent = data.message;
                    statusBox.classList.add('status-success');
                    forgotForm.reset();
                } else {
                    statusBox.textContent = data.error || 'Error resetting password';
                    statusBox.classList.add('status-error');
                }
            })
            .catch(err => {
                submitBtn.disabled = false;
                submitBtn.querySelector('.button-text').innerHTML = originalText;
                statusBox.style.display = 'block';
                statusBox.textContent = 'System error. Please try again.';
                statusBox.classList.add('status-error');
            });
    }
});
