const express = require('express');
const http = require('http');
const compression = require('compression');
const { Server } = require('socket.io');
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const path = require('path');
const { GoogleGenerativeAI } = require("@google/generative-ai");
require('dotenv').config();

const apiKey = process.env.GEMINI_API_KEY || "AIzaSyBSZ_0OO18GMYBwdzFhpN22vCgiFMeYxVU";
const genAI = new GoogleGenerativeAI(apiKey);

const app = express();
app.use(compression());
const server = http.createServer(app);
const io = new Server(server);

const port = 3000;

app.use(express.static('public', {
    maxAge: '1d' // Cache static assets
}));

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
            '--single-process',
            '--disable-gpu'
        ]
    }
});

let isClientReady = false;
let currentQR = null;

client.on('qr', (qr) => {
    console.log('QR RECEIVED');
    currentQR = qr;
    qrcode.generate(qr, { small: true });
    io.emit('qr', qr);
});

client.on('loading_screen', (percent, message) => {
    console.log('LOADING SCREEN', percent, message);
    io.emit('loading', { percent, message });
});

client.on('ready', () => {
    console.log('Client is ready!');
    isClientReady = true;
    currentQR = null;
    io.emit('ready', 'WhatsApp is connected!');
});

client.on('authenticated', () => {
    console.log('Authenticated');
});

client.on('disconnected', () => {
    console.log('Client disconnected');
    isClientReady = false;
    currentQR = null;
});

client.on('auth_failure', msg => {
    console.error('AUTHENTICATION FAILURE', msg);
    isClientReady = false;
});

io.on('connection', (socket) => {
    console.log('a user connected');

    // Immediately send the current state so the UI doesn't hang
    if (isClientReady) {
        socket.emit('ready', 'WhatsApp is connected!');
    } else if (currentQR) {
        socket.emit('qr', currentQR);
    }

    socket.on('get-unread', async () => {
        try {
            const chats = await client.getChats();
            const unreadChats = chats.filter(chat => chat.unreadCount > 0);

            socket.emit('loading', { percent: 10, message: 'Fetching messages from WhatsApp...' });

            const summaries = [];
            const chatDataList = [];

            for (const chat of unreadChats) {
                const messages = await chat.fetchMessages({ limit: chat.unreadCount });
                chatDataList.push({
                    chatName: chat.name,
                    isGroup: chat.isGroup,
                    unreadCount: chat.unreadCount,
                    messages: messages.map(m => {
                        let t = new Date(m.timestamp * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                        return {
                            body: m.body,
                            from: m.author ? m.author.replace(/@c\.us/, '') : (m.from ? m.from.replace(/@c\.us/, '') : 'User'),
                            timestamp: t
                        }
                    })
                });
            }

            socket.emit('loading', { percent: 35, message: 'AI is analyzing all chats simultaneously... (This takes ~5 seconds)' });

            // Send to Batch AI Processor
            const aiResults = await aiProcessBatch(chatDataList);

            for (const chat of chatDataList) {
                let aiData = aiResults[chat.chatName];
                let summarized_messages = [];
                if (aiData && aiData.summarized_messages) {
                    summarized_messages = aiData.summarized_messages;
                } else {
                    // Fallback
                    chat.messages.forEach(m => {
                        summarized_messages.push({
                            sender: m.from,
                            summary: "Message received.",
                            preview: m.body.substring(0, 60),
                            tag: "Casual",
                            priority: "Low",
                            timestamp: m.timestamp
                        });
                    });
                }

                summaries.push({
                    name: chat.chatName,
                    isGroup: chat.isGroup,
                    unreadCount: chat.unreadCount,
                    summarized_messages: summarized_messages,
                    messages: chat.messages
                });
            }

            socket.emit('loading', { percent: 100, message: 'Complete!' });
            socket.emit('unread-data', summaries);
        } catch (err) {
            console.error(err);
            socket.emit('error', 'Failed to fetch unread messages');
        }
    });
});

async function aiProcessBatch(chatDataList) {
    const results = {};
    const batchSize = 10;

    // Process in chunks of 10 chats per API request
    for (let i = 0; i < chatDataList.length; i += batchSize) {
        const batch = chatDataList.slice(i, i + batchSize);

        let batchText = batch.map(c => `[CHAT START]
Chat Name: ${c.chatName}
Messages:
${c.messages.map(m => `[T:${m.timestamp}] ${m.from}: ${m.body}`).join('\n').substring(0, 3000)}
[CHAT END]
`).join('\n\n');

        // Use Gemini for all ML aspects
        try {
            const model = genAI.getGenerativeModel({
                model: "gemini-2.5-flash",
                systemInstruction: "You are an intelligent messaging assistant analyzing WhatsApp data. Reply ONLY with valid JSON."
            });

            const prompt = `Analyze these multiple WhatsApp chat logs. Return a JSON object where the keys are the EXACT Chat Names, and the values are the summary objects.
You must strictly conform to this JSON structure:
{
  "Chat Name 1": {
    "summarized_messages": [
      {
         "sender": "Name of the person who sent it",
         "summary": "AI generated 1-2 line summary of what they said",
         "preview": "A short exact quote or excerpt of the original message (up to 80 chars)",
         "tag": "Strictly ONE of: Task, Important, Meeting, Casual",
         "priority": "Strictly ONE of: High, Medium, Low",
         "timestamp": "Extract the [T:XX:XX] time from the prompt and put here" 
      }
    ]
  },
  "Chat Name 2": { ... }
}

CRITICAL INSTRUCTION: Completely explain the ACTUAL underlying purpose or intent of the messages. NEVER just quote a link or text back. If there is a link (like skribbl.io, zoom.us, maps.google, etc), you MUST investigate and explain what the link is for (e.g., 'This is an invitation link to play the multiplayer drawing game Skribbl with the group', or 'This is a Zoom meeting link for the upcoming discussion'). Be highly descriptive.

Logs to analyze:
${batchText}
            `;

            const result = await model.generateContent(prompt);
            let responseText = result.response.text();

            // Clean up formatting in case of markdown blocks
            if (responseText.startsWith('\`\`\`json')) {
                responseText = responseText.replace(/^\`\`\`json/m, '').replace(/\`\`\`$/m, '');
            } else if (responseText.startsWith('\`\`\`')) {
                responseText = responseText.replace(/^\`\`\`/m, '').replace(/\`\`\`$/m, '');
            }

            const data = JSON.parse(responseText);
            Object.assign(results, data);

        } catch (e) {
            console.error("Batch AI summarization error:", e);
        }
    }

    return results;
}

client.initialize();

server.listen(port, () => {
    console.log(`Server running at http://localhost:${port}`);
});
