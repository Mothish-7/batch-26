class VoiceAgent {
    constructor() {
        // STATE MACHINE
        this.STATES = {
            STANDBY: 'STANDBY',
            LISTENING: 'LISTENING',
            PROCESSING: 'PROCESSING',
            CONFIRMING: 'CONFIRMING',
            FILLING_SLOTS: 'FILLING_SLOTS',
            SPEAKING: 'SPEAKING'
        };
        this.currentState = this.STATES.STANDBY;

        // CONFIG & MEMORY
        this.triggerWord = 'ims';
        this.apiEndpoint = '../../backend/voice_agent_api.php';
        this.recognition = null;
        this.synthesis = window.speechSynthesis;

        // CONTEXT
        this.context = {
            pendingIntent: null,
            missingFields: [],
            tempData: {},
            lastAction: null
        };

        // Load Config (API Key)
        if (typeof VOICE_CONFIG !== 'undefined') {
            this.apiKey = VOICE_CONFIG.apiKey;
        }

        this.initUI();
        this.initSpeechRecognition();
        this.checkIntro();
    }

    checkIntro() {
        const hasIntroduced = localStorage.getItem('IMS_voice_intro_done_v3');
        if (!hasIntroduced) {
            setTimeout(() => {
                this.showPanel();
                this.speak("Welcome Admin. I am IMS. Say IMS to start.");
            }, 1500);
            localStorage.setItem('IMS_voice_intro_done_v3', 'true');
        }
    }

    // --- UI SETUP ---
    initUI() {
        // Remove existing if present to avoid dupes
        const existing = document.querySelector('.voice-agent-container');
        if (existing) existing.remove();

        const container = document.createElement('div');
        container.className = 'voice-agent-container';

        this.panel = document.createElement('div');
        this.panel.className = 'voice-panel';
        this.panel.innerHTML = `
            <div class="voice-header">
                <div class="voice-avatar"><i class="fas fa-robot"></i></div>
                <div class="voice-title">IMS Assistant <small style="font-size: 10px; opacity: 0.5; margin-left: 5px;">v1.1</small></div>
                <div class="voice-state-badge" id="voiceStateBadge">Standby</div>
            </div>
            <div class="voice-content" id="voiceContent">
                <div class="agent-message">Say "IMS" or type below...</div>
            </div>
            <div class="voice-input-area">
                <input type="text" id="voiceTextInput" placeholder="Type a command..." class="voice-text-input">
                <button id="voiceSendBtn" class="voice-send-btn"><i class="fas fa-paper-plane"></i></button>
            </div>
        `;

        this.micBtn = document.createElement('button');
        this.micBtn.className = 'voice-mic-btn';
        this.micBtn.innerHTML = '<i class="fas fa-microphone"></i>';
        this.micBtn.onclick = () => this.toggleManualActivation();

        container.appendChild(this.panel);
        container.appendChild(this.micBtn);
        document.body.appendChild(container);

        this.contentArea = document.getElementById('voiceContent');
        this.stateBadge = document.getElementById('voiceStateBadge');
        this.textInput = document.getElementById('voiceTextInput');
        this.sendBtn = document.getElementById('voiceSendBtn');

        if (this.sendBtn) {
            this.sendBtn.onclick = () => this.handleManualInput();
        }
        if (this.textInput) {
            this.textInput.onkeypress = (e) => {
                if (e.key === 'Enter') this.handleManualInput();
            };
        }
    }

    handleManualInput() {
        const text = this.textInput.value.trim();
        if (!text) return;
        this.textInput.value = '';
        this.handleInput(text);
    }

    // --- SPEECH RECOGNITION ---
    initSpeechRecognition() {
        if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
            console.warn("Speech Recognition not supported in this browser.");
            // We don't add "Voice control not supported" message anymore 
            // since we have a text fallback.
            return;
        }

        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        this.recognition = new SpeechRecognition();
        this.recognition.continuous = true;
        this.recognition.interimResults = false;
        this.recognition.lang = 'en-US';

        this.recognition.onresult = (event) => {
            const last = event.results.length - 1;
            const text = event.results[last][0].transcript.trim().toLowerCase();
            this.handleInput(text);
        };

        this.recognition.onerror = (event) => {
            console.error('Speech error', event.error);
            if (event.error === 'not-allowed') {
                this.updateState(this.STATES.STANDBY);
                this.addMessage("Microphone access denied.", 'agent');
            }
        };

        this.recognition.onend = () => {
            // Auto-restart if not processing/speaking and incorrectly stopped
            if (this.currentState !== this.STATES.PROCESSING && this.currentState !== this.STATES.SPEAKING) {
                setTimeout(() => {
                    try { this.recognition.start(); } catch (e) { }
                }, 1000);
            }
        };

        if (this.recognition) {
            try { this.recognition.start(); } catch (e) { }
        }
    }

    // --- STATE MANAGEMENT ---
    updateState(newState) {
        this.currentState = newState;
        if (this.stateBadge) this.stateBadge.innerText = newState.replace('_', ' ');

        if (this.micBtn) {
            this.micBtn.classList.remove('listening', 'processing', 'confirming');
            this.panel.classList.remove('active'); // Default hide

            switch (newState) {
                case this.STATES.LISTENING:
                case 'FILLING_SLOTS':
                    this.micBtn.classList.add('listening');
                    this.panel.classList.add('active');
                    break;
                case this.STATES.PROCESSING:
                    this.micBtn.classList.add('processing');
                    this.panel.classList.add('active');
                    break;
                case this.STATES.CONFIRMING:
                    this.micBtn.classList.add('confirming');
                    this.panel.classList.add('active');
                    break;
                case this.STATES.STANDBY:
                    // Panel hides in standby unless manually toggled? verify desire.
                    // Keep panel active for a bit? No, hide for cleanliness.
                    break;
            }
        }
    }

    toggleManualActivation() {
        if (this.currentState === this.STATES.STANDBY) {
            this.wakeUp();
        } else {
            this.updateState(this.STATES.STANDBY);
        }
    }

    // --- CORE LOGIC ---
    wakeUp() {
        this.updateState(this.STATES.LISTENING);
        this.speak("Yes Admin, how can I assist?");
    }

    handleInput(text) {
        // Normalize
        const cleanText = text.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, "").trim().toLowerCase();
        console.log(`[${this.currentState}] Heard: ${cleanText}`);

        // IGNORE SELF-ECHO
        if (cleanText.includes('how can i assist') || cleanText.includes('say ims')) return;

        // 1. STANDBY
        if (this.currentState === this.STATES.STANDBY) {
            if (cleanText.includes(this.triggerWord)) {

                // Check immediate command
                const command = cleanText.replace(this.triggerWord, '').trim();
                if (command.length > 2) {
                    this.addMessage(command, 'user');
                    this.processCommand(command);
                } else {
                    this.wakeUp();
                }
            }
            return;
        }

        // 2. LISTENING
        if (this.currentState === this.STATES.LISTENING) {
            if (cleanText === this.triggerWord) return; // Ignore just trigger
            if (cleanText.length < 2) return; // Ignore noise

            this.addMessage(cleanText, 'user');
            this.processCommand(cleanText);
            return;
        }

        // 3. CONFIRMING
        if (this.currentState === this.STATES.CONFIRMING) {
            if (cleanText === this.triggerWord) return;
            this.addMessage(cleanText, 'user');
            this.handleConfirmation(cleanText);
            return;
        }

        // 4. FILLING SLOTS
        if (this.currentState === 'FILLING_SLOTS') {
            if (cleanText === this.triggerWord) return;
            this.addMessage(cleanText, 'user');
            this.handleSlotFilling(cleanText);
            return;
        }
    }

    async processCommand(text) {
        this.updateState(this.STATES.PROCESSING);
        const loadingId = this.addMessage('Thinking...', 'agent-loading');

        console.log(`[VoiceAgent] Processing Command: ${text}`);
        console.log(`[VoiceAgent] API Endpoint: ${this.apiEndpoint}`);

        try {
            const response = await fetch(this.apiEndpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ command: text })
            });

            console.log(`[VoiceAgent] Response Status: ${response.status}`);

            this.removeMessage(loadingId);
            const textResponse = await response.text();
            console.log(`[VoiceAgent] Raw Response: ${textResponse}`);

            let data;
            try {
                data = JSON.parse(textResponse);
            } catch (e) {
                console.error(`[VoiceAgent] JSON Parse Error: ${e.message}`);
                throw new Error("Invalid server response format");
            }

            if (data.status === 'requires_confirmation') {
                this.updateState(this.STATES.CONFIRMING);
                this.context.pendingIntent = data.pending_intent;
                this.addMessage(data.message, 'agent');
                this.speak(data.message);
            }
            else if (data.status === 'missing_slots') {
                this.updateState('FILLING_SLOTS');
                this.context.pendingIntent = data.pending_intent;
                this.context.missingFields = data.missing_fields;
                // Reset temp data
                this.context.tempData = {};
                this.addMessage(data.message, 'agent');
                this.speak(data.message);
            }
            else {
                this.finalizeAction(data);
            }

        } catch (error) {
            this.removeMessage(loadingId);
            console.error(error);
            this.addMessage("Error: " + error.message, 'agent');
            this.speak("System error.");
            this.updateState(this.STATES.STANDBY);
        }
    }

    // --- SLOT FILLING LOGIC ---
    async handleSlotFilling(text) {
        if (!this.context.pendingIntent || this.context.missingFields.length === 0) {
            this.updateState(this.STATES.STANDBY);
            return;
        }

        const currentField = this.context.missingFields[0];

        // Extract Logic
        let extractedValue = null;
        if (currentField === 'price' || currentField === 'quantity') {
            extractedValue = text.replace(/[^0-9.]/g, '');
        } else {
            extractedValue = text;
        }

        if (!extractedValue) {
            this.speak(`Please say a valid ${currentField}.`);
            return;
        }

        // Store
        this.context.tempData[currentField] = extractedValue;
        this.context.missingFields.shift(); // Remove handled field

        // Check next
        if (this.context.missingFields.length > 0) {
            const nextField = this.context.missingFields[0];
            const prompt = `Got it. What is the ${nextField}?`;
            this.addMessage(prompt, 'agent');
            this.speak(prompt);
        } else {
            // All slots filled -> Reconstruct Command
            const baseData = this.context.pendingIntent.data || {};
            const finalData = { ...baseData, ...this.context.tempData };

            // We need to send this as a "Complete" request. 
            // Reuse processCommand? Or specific API call?
            // Easiest: Reconstruct text command (Hacky but works with text parser)
            // Or: Send specialized intent back to API.
            // Let's use text reconstruction for now as it re-uses parser logic safely.

            const name = finalData.name;
            const price = finalData.price || 0;
            const qty = finalData.quantity || 0;
            const cat = finalData.category || 'General';

            const fullCommand = `add product ${name} price ${price} quantity ${qty} category ${cat}`;
            this.processCommand(fullCommand);
        }
    }

    // --- CONFIRMATION ---
    async handleConfirmation(text) {
        const yesWords = ['yes', 'confirmed', 'confirm', 'proceed', 'sure', 'do it', 'okay'];
        const noWords = ['no', 'cancel', 'stop', 'abort', 'wait'];

        if (yesWords.some(w => text.includes(w))) {
            this.executeConfirmedAction();
        } else if (noWords.some(w => text.includes(w))) {
            this.addMessage("Cancelled.", 'agent');
            this.speak("Cancelled.");
            this.context.pendingIntent = null;
            this.updateState(this.STATES.STANDBY);
        } else {
            this.speak("Please say Yes or No.");
        }
    }

    async executeConfirmedAction() {
        if (!this.context.pendingIntent) return;
        this.updateState(this.STATES.PROCESSING);

        try {
            const originalText = this.context.pendingIntent.original_text || '';
            const response = await fetch(this.apiEndpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ command: originalText, confirmed: true })
            });
            const data = await response.json();
            this.finalizeAction(data);
        } catch (error) {
            this.addMessage("Execution error.", 'agent');
            this.updateState(this.STATES.STANDBY);
        }
    }

    finalizeAction(data) {
        this.addMessage(data.message, 'agent');
        this.speak(data.message);
        this.context.pendingIntent = null;

        if (data.status === 'success') {
            if (typeof window.initializeDashboard === 'function') setTimeout(() => window.initializeDashboard(), 1500);
        }
        this.updateState(this.STATES.STANDBY);
    }

    // --- UTILS ---
    addMessage(text, type) {
        const div = document.createElement('div');
        div.id = 'msg-' + Date.now();
        div.className = type === 'user' ? 'user-message' : (type === 'agent' ? 'agent-message' : 'agent-loading');
        div.innerText = text;
        this.contentArea.appendChild(div);
        this.contentArea.scrollTop = this.contentArea.scrollHeight;
        return div.id;
    }

    removeMessage(id) {
        const el = document.getElementById(id);
        if (el) el.remove();
    }

    speak(text) {
        if (this.synthesis.speaking) this.synthesis.cancel();

        // CRITICAL: Stop listening while speaking to avoid self-loop
        this.currentState = this.STATES.SPEAKING; // Flag state
        try { this.recognition.stop(); } catch (e) { }

        // Store reference to prevent Garbage Collection (Common browser bug)
        this.currentUtterance = new SpeechSynthesisUtterance(text);

        this.currentUtterance.onend = () => {
            // Resume listening
            // Restore previous state? Or default to listening if it was interactive?
            // Simplification: Always go to LISTENING if we were in conversation, else STANDBY.
            // Actually, usually we speak then wait for input (LISTENING).
            // Except if finalizing action -> STANDBY.

            // We can check if context exists (pendingIntent). If so -> LISTENING/CONFIRMING/FILLING
            if (this.recognition) {
                if (this.context.pendingIntent) {
                    // Restore state based on intent status
                    if (this.context.missingFields.length > 0) this.updateState('FILLING_SLOTS');
                    else this.updateState(this.STATES.CONFIRMING);

                    // Restart mic
                    try { this.recognition.start(); } catch (e) { }
                } else {
                    if (text.includes("how can I assist") || text.includes("What is the")) {
                        this.updateState(this.STATES.LISTENING);
                        try { this.recognition.start(); } catch (e) { }
                    } else {
                        this.updateState(this.STATES.STANDBY);
                        try { this.recognition.start(); } catch (e) { }
                    }
                }
            }
        };



        this.synthesis.speak(this.currentUtterance);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.voiceAgent = new VoiceAgent();
});
