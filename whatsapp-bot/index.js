const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const express = require('express');
const bodyParser = require('body-parser');
const fs = require('fs');

// Initialize Express app
const app = express();
const port = 3000;

let isClientReady = false;

app.use(bodyParser.json());

// Initialize WhatsApp Client
const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
        headless: true,
        executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-accelerated-2d-canvas',
            '--no-first-run',
            '--no-zygote',
            '--disable-gpu'
        ]
    }
});

// Generate QR Code
client.on('qr', (qr) => {
    console.log('QR RECEIVED', qr);
    qrcode.generate(qr, { small: true });
    console.log('Scan the QR code above to log in.');
    isClientReady = false;
});

// Client Ready
client.on('ready', () => {
    console.log('WhatsApp Client is ready!');
    isClientReady = true;
});

// Also set ready if messages are already coming through (sometimes 'ready' event delay)
client.on('authenticated', () => {
    console.log('WhatsApp Client is authenticated!');
    // We don't set isClientReady to true here because ready event is better, 
    // but we know we are logged in.
});

// Client Authenticated
client.on('authenticated', () => {
    console.log('WhatsApp Client is authenticated!');
});

// Client Auth Failure
client.on('auth_failure', (msg) => {
    console.error('AUTHENTICATION FAILURE', msg);
    isClientReady = false;
    // Clear session on failure to force re-scan
    fs.rm('.wwebjs_auth', { recursive: true, force: true }, (err) => {
        if (err) console.error('Error clearing session:', err);
        else console.log('Session cleared due to auth failure.');
    });
});

// Client Disconnected
client.on('disconnected', (reason) => {
    console.log('Client was logged out', reason);
    isClientReady = false;
    // Clear session to allow fresh login
    fs.rm('.wwebjs_auth', { recursive: true, force: true }, (err) => {
        if (err) console.error('Error clearing session:', err);
    });
});

// Message handling
client.on('message', async msg => {
    console.log('MESSAGE RECEIVED:', msg.body);

    // Log message to file for end-to-end visibility
    const logEntry = `[${new Date().toISOString()}] From: ${msg.from} - Body: ${msg.body}\n`;
    fs.appendFile('whatsapp_messages.log', logEntry, (err) => {
        if (err) console.error('Error writing to log file:', err);
    });

    if (msg.body === '!ping') {
        msg.reply('pong');
    }
});

// Initialize Client
client.initialize().catch(err => {
    console.error('FAILED TO INITIALIZE WHATSAPP CLIENT:', err.message);
    if (err.message.includes('ERR_INTERNET_DISCONNECTED')) {
        console.error('ERROR: No internet connection detected. Please check your network and try again.');
    } else {
        console.error('Check your Chrome installation or internet connection.');
    }
});

// API Endpoint to send messages
app.post('/send-message', async (req, res) => {
    const { number, message } = req.body;

    if (!isClientReady) {
        return res.status(503).json({ status: 'error', message: 'WhatsApp Client not ready. Please scan QR code in terminal.' });
    }

    if (!number || !message) {
        return res.status(400).json({ status: 'error', message: 'Missing number or message' });
    }

    try {
        // WhatsApp number formatting
        let formattedNumber = number.replace(/\D/g, ''); // Remove non-digits

        // If number is 10 digits, assume India (91)
        if (formattedNumber.length === 10) {
            formattedNumber = '91' + formattedNumber;
        }

        console.log(`Attempting to send message to: ${formattedNumber}`);

        // Check if number is registered on WhatsApp
        // Some versions of wwebjs might fail on getNumberId if client is not fully synced
        let isRegistered;
        try {
            isRegistered = await client.getNumberId(formattedNumber);
        } catch (regError) {
            console.error('Error checking registration:', regError);
            return res.status(500).json({ status: 'error', message: 'Error verifying number registration', error: regError.toString() });
        }

        if (!isRegistered) {
            console.log(`Number ${formattedNumber} is not registered on WhatsApp.`);
            return res.status(404).json({ status: 'error', message: 'Number not registered on WhatsApp' });
        }

        const chatId = isRegistered._serialized;

        try {
            const response = await client.sendMessage(chatId, message);
            console.log(`Message sent to ${chatId}: ${message}`);
            res.json({ status: 'success', response });
        } catch (sendError) {
            console.error('Error in client.sendMessage:', sendError);
            res.status(500).json({ status: 'error', message: 'Failed to send message via WhatsApp Client', error: sendError.toString() });
        }
    } catch (error) {
        console.error('Outer error sending message:', error);
        res.status(500).json({ status: 'error', message: 'Internal server error', error: error.toString() });
    }
});

// API Endpoint to get messages (simple implementation)
app.get('/messages', (req, res) => {
    if (!fs.existsSync('whatsapp_messages.log')) {
        return res.json({ status: 'success', count: 0, messages: [] });
    }
    fs.readFile('whatsapp_messages.log', 'utf8', (err, data) => {
        if (err) {
            return res.status(500).json({ status: 'error', message: 'Could not read logs' });
        }
        const messages = data.split('\n').filter(line => line.trim() !== '');
        res.json({ status: 'success', count: messages.length, messages: messages.slice(-50) });
    });
});

// API Endpoint to force logout/re-scan
app.post('/logout', (req, res) => {
    console.log('Logout requested...');
    isClientReady = false;
    client.logout().then(() => {
        fs.rm('.wwebjs_auth', { recursive: true, force: true }, (err) => {
            res.json({ status: 'success', message: 'Logged out. Please restart the server to see new QR code.' });
        });
    }).catch(err => {
        res.status(500).json({ status: 'error', message: err.message });
    });
});

// Start Express Server
app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
    console.log(`To see messages, check whatsapp_messages.log or GET /messages`);
});
