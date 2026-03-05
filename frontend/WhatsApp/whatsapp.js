(function () {
    let csrfToken = '';

    // Initialize Page
    document.addEventListener('DOMContentLoaded', () => {
        checkSession();
        loadSidebar();
        fetchCustomers().then(() => {
            // Check URL params for auto-selection
            const urlParams = new URLSearchParams(window.location.search);
            const phone = urlParams.get('phone');
            if (phone) {
                const select = document.getElementById('customerSelect');
                if (select.querySelector(`option[value="${phone}"]`)) {
                    select.value = phone;
                } else {
                    document.getElementById('manualPhone').value = phone;
                }
            }
        });

        document.getElementById('sendBtn').addEventListener('click', sendMessage);
    });

    async function checkSession() {
        const sessionData = sessionStorage.getItem('ims_session');
        if (!sessionData) {
            window.location.href = '../Login/login.html';
            return;
        }
        try {
            const session = JSON.parse(sessionData);
            if (session.role !== 'admin' && session.role !== 'sub_admin') {
                alert('Unauthorized access.');
                window.location.href = '../Dashboard/dashboard.html';
            }
        } catch (e) {
            window.location.href = '../Login/login.html';
        }
    }

    async function loadSidebar() {
        try {
            const response = await fetch('../Shared/sidebar.html');
            if (!response.ok) throw new Error('Sidebar load failed');
            const html = await response.text();

            // Fix relative paths for nested location is handled by sidebar.js usually, 
            // but we might need to adjust if we are loading raw HTML.
            // In this structure, WhatsApp is in frontend/WhatsApp, Shared is in frontend/Shared.
            // They are siblings. 
            // However, sidebar logic replaces ../ with correct path.
            // Let's rely on sidebar.js logic or manual fix if needed.

            document.getElementById('sidebarTarget').innerHTML = html;

            // Load Sidebar Script
            const script = document.createElement('script');
            script.src = '../Shared/sidebar.js';
            document.body.appendChild(script);

            // Set active link
            setTimeout(() => {
                if (window.adminSidebar && window.adminSidebar.setActivePage) {
                    window.adminSidebar.setActivePage('WhatsApp/index.html');
                }
            }, 500);
        } catch (err) {
            console.error('Sidebar error:', err);
        }
    }

    async function fetchCustomers() {
        const select = document.getElementById("customerSelect");
        try {
            const res = await fetch("../../backend/get_customers.php");
            const data = await res.json();

            if (!data || data.length === 0) {
                const opt = document.createElement("option");
                opt.value = "";
                opt.textContent = "No customers found";
                select.appendChild(opt);
                return;
            }

            // Clear loading option
            select.innerHTML = '<option value="">-- Choose a Customer --</option>';

            // Add All Customers option
            const allOpt = document.createElement("option");
            allOpt.value = "all";
            allOpt.textContent = "-- All Customers --";
            allOpt.style.fontWeight = "bold";
            select.appendChild(allOpt);


            data.forEach(c => {
                const opt = document.createElement("option");
                opt.value = c.phone || ''; // Handle empty phone
                const phoneDisplay = c.phone ? `(${c.phone})` : '(No Phone)';
                opt.textContent = `${c.name} ${phoneDisplay}`;
                opt.dataset.name = c.name; // Store name
                select.appendChild(opt);
            });

            // Allow manual override
            select.addEventListener('change', function () {
                if (this.value === 'all') {
                    document.getElementById('manualPhone').value = '';
                    document.getElementById('manualName').value = 'All Customers';
                    document.getElementById('manualPhone').placeholder = 'Sending to everyone...';
                    return;
                }

                // Get selected option
                const selectedOpt = this.options[this.selectedIndex];
                const phone = selectedOpt.value;
                const name = selectedOpt.dataset.name || '';

                if (phone) {
                    document.getElementById('manualPhone').value = phone;
                } else {
                    document.getElementById('manualPhone').value = '';
                    document.getElementById('manualPhone').placeholder = 'Enter phone number for ' + name;
                    document.getElementById('manualPhone').focus();
                }

                document.getElementById('manualName').value = name;
            });
        } catch (err) {
            console.error("Fetch customers error:", err);
            // showStatus("Failed to load customer list", "error");
        }
    }

    async function sendMessage() {
        const manualPhone = document.getElementById("manualPhone").value.trim();
        const manualName = document.getElementById("manualName").value.trim();
        const selectPhone = document.getElementById("customerSelect").value;
        const number = manualPhone || selectPhone;

        // Use manual name if provided, otherwise check if selected option has a name
        let name = manualName;
        if (!name && selectPhone && document.getElementById("customerSelect").selectedOptions[0]) {
            name = document.getElementById("customerSelect").selectedOptions[0].dataset.name;
        }

        const message = document.getElementById("message").value.trim();
        const btn = document.getElementById("sendBtn");
        const btnText = btn.querySelector('span');
        const btnIcon = btn.querySelector('i');
        const statusDiv = document.getElementById('statusMessage');

        if (!number) {
            showStatus('Please select a recipient or enter a number', 'error');
            return;
        }
        if (!message) {
            showStatus('Message content cannot be empty', 'error');
            return;
        }

        // UI Loading State
        btn.disabled = true;
        btnText.textContent = 'Sending...';
        btnIcon.className = 'fas fa-circle-notch fa-spin';
        statusDiv.style.display = 'none';

        try {
            const response = await fetch('../../backend/send_whatsapp.php', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ number, message, name })
            });


            const data = await response.json();

            if (data.status === 'success') {
                showStatus('Message sent successfully!', 'success');
                document.getElementById('message').value = '';
            } else {
                showStatus('Failed: ' + (data.message || 'Unknown error'), 'error');
            }
        } catch (error) {
            console.error('Error:', error);
            showStatus('Network error occurred', 'error');
        } finally {
            btn.disabled = false;
            btnText.textContent = 'Send Message';
            btnIcon.className = 'fas fa-paper-plane';
        }
    }

    function showStatus(text, type) {
        const statusDiv = document.getElementById('statusMessage');
        statusDiv.textContent = text;
        statusDiv.className = `status-container status-${type}`;
        statusDiv.style.display = 'block';

        if (type === 'success') {
            setTimeout(() => {
                statusDiv.style.display = 'none';
            }, 5000);
        }
    }
})();
