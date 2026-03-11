# WhatsUp Summariser

WhatsUp Summariser is an intelligent web dashboard and background service that monitors your WhatsApp account, automatically categorizes unread messages, and provides concise, AI-generated summaries to help you focus on what matters most.

## 🚀 Key Features

*   **Real-time WhatsApp Integration:** Connects directly via session-based Web Client using a secure QR code sign-in.
*   **Intelligent Summarization:** Utilizes Google's Gemini AI to parse, summarize, and extract intent from long or complex messages.
*   **Smart Categorization:** Automatically assigns context-aware tags to messages (e.g., *Casual*, *Important*, *Meeting*, *Task*).
*   **Priority Triage:** Determines message urgency level (High, Medium, Low) and highlights high-priority discussions.
*   **Clean UI Dashboard:** A modern, beautiful web app featuring a custom dark mode, live search filtering, and individual message inspection.
*   **Lightning Fast:** Includes local static caching, HTTP compression, and optimized headless browser startup settings.

## 🛠️ Technology Stack

*   **Backend:** Node.js, Express.js
*   **WhatsApp Network Layer:** `whatsapp-web.js` (Puppeteer integration)
*   **Artificial Intelligence:** `@google/generative-ai` (Gemini 2.5 Flash Model)
*   **Frontend UI:** HTML5, modern Vanilla CSS, standard JavaScript
*   **Real-time Communication:** Socket.io
*   **Performance:** `compression` middleware

## ⚙️ Hardware/Software Prerequisites

Ensure you have the following installed on your machine:
*   [Node.js](https://nodejs.org/) (v16.x or newer is recommended)
*   NPM (Comes bundled with Node.js)
*   A valid [Google Gemini API Key](https://aistudio.google.com/app/apikey)

## 📦 Setup Instructions

1. **Clone the repository** (if pulling down from Git):
   ```bash
   git clone <repository-url>
   cd whatsup_summariser
   ```

2. **Install Dependencies:**
   ```bash
   npm install
   ```
   *This will fetch necessary packages including `puppeteer`, `express`, `socket.io`, and `whatsapp-web.js`.*

3. **Configure Environment Variables:**
   Create a `.env` file in the root folder of the project. Add your Gemini API Key here:
   ```env
   GEMINI_API_KEY=Your_Google_Gemini_API_Key_Here
   ```
   *(Note: The application falls back to a development key if left unconfigured, but applying your own is heavily recommended).*

4. **Start the Application Server:**
   ```bash
   npm start
   ```
   *Or optionally `node server.js`.*

## 📱 How to Use

1. Once the server is running, open a web browser and navigate to: **`http://localhost:3000`**
2. The UI will prompt you with a **QR Code**. Open WhatsApp on your primary smartphone.
3. On your phone, go to **Settings > Linked Devices > Link a Device**, and scan the QR Code on the computer screen.
4. The dashboard will authenticate you. Click **Sync Unread Messages**.
5. The application will fetch your unread chats, securely process them through Gemini AI in batches (extracting summaries, intents, priorities, and origin timestamps), and beautifully display them on the web dashboard.

---

### Known Issues / Troubleshooting
*   **QR Code is not appearing:** Occasionally, headless Chromium requires additional startup time. Check the server console log for errors.
*   **Memory Spikes:** `whatsapp-web.js` can consume substantial memory over long running streaks. The server has been optimized (`--disable-dev-shm-usage`) to avoid crashing out in limited dockerized or virtual environments.

### Credits
Developed originally with assistance from Antigravity.
