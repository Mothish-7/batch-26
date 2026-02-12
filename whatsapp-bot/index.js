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
client.initialize();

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

        // Check if number is registered on WhatsApp
        const isRegistered = await client.getNumberId(formattedNumber);

        if (!isRegistered) {
            return res.status(404).json({ status: 'error', message: 'Number not registered on WhatsApp' });
        }

        const chatId = isRegistered._serialized;

        const response = await client.sendMessage(chatId, message);
        console.log(`Message sent to ${chatId}: ${message}`);
        res.json({ status: 'success', response });
    } catch (error) {
        console.error('Error sending message:', error);
        res.status(500).json({ status: 'error', message: 'Failed to send message', error: error.toString() });
    }
});

// API Endpoint to get messages (simple implementation)
app.get('/messages', (req, res) => {
    fs.readFile('whatsapp_messages.log', 'utf8', (err, data) => {
        if (err) {
            return res.status(500).json({ status: 'error', message: 'Could not read logs' });
        }
        // Split by newline and filter empty
        const messages = data.split('\n').filter(line => line.trim() !== '');
        res.json({ status: 'success', count: messages.length, messages: messages.slice(-50) }); // Return last 50
    });
});

// Start Express Server
app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
    console.log(`To see messages, check whatsapp_messages.log or GET /messages`);
});
