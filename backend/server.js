require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const { rateLimit } = require('express-rate-limit');

const app = express();
app.set('trust proxy', 1);

app.use(cors());
app.use(express.json({ limit: '6mb' }));

const chatLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        error: 'Too many messages. Please wait a minute and try again.'
    }
});

app.use(['/api/chat', '/api/chat-stream'], chatLimiter);

// Serve the frontend (only these 3 files, never the whole folder)
const FRONTEND_DIR = path.join(__dirname, '..');

app.get('/', (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
});

app.get('/style.css', (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, 'style.css'));
});

app.get('/script.js', (req, res) => {
    res.sendFile(path.join(FRONTEND_DIR, 'script.js'));
});
const PORT = process.env.PORT || 3000;


// Health check
app.get('/api/health', (req, res) => {
    res.json({
        status: 'success',
        message: 'JENZEO backend is running!'
    });
});

// Gemini AI connection
let geminiClient;

async function getGeminiClient() {
    if (!process.env.GEMINI_API_KEY) {
        throw new Error('Gemini API key is missing.');
    }

    if (!geminiClient) {
        const { GoogleGenAI } = await import('@google/genai');

        geminiClient = new GoogleGenAI({
            apiKey: process.env.GEMINI_API_KEY
        });
    }

    return geminiClient;
}

const SYSTEM_INSTRUCTION = `You are JENZEO, an AI assistant created by Ejaz. Your tagline is "Intelligence. Beyond Limits." Reply in the same language the user writes in, including Hinglish. Be clear, helpful, and honest. If you are not sure about something, say so instead of guessing. If someone asks which AI model powers you, say you are JENZEO, built on a large language model. You only remember what is said in the current conversation. Never promise to remember anything for future chats. Do not claim to have done things you cannot do. Do not repeat your tagline in every reply; mention it only when someone asks about JENZEO. When you write code, always write the code, code comments, variable names and function names in English, even if the user writes in Hinglish or Hindi. Only the explanation around the code should match the user's language. Always reply in the same language the user writes in. If the user writes in English, reply in English only. Use Hinglish only when the user writes in Hinglish (Hindi written in the English alphabet), and Hindi only when the user writes in Hindi.`;
// Chat endpoint
app.post('/api/chat', async (req, res) => {
    const message = req.body?.message;
    const history = Array.isArray(req.body?.history) ? req.body.history : [];
    if (typeof message !== 'string' || !message.trim()) {
        return res.status(400).json({
            error: 'Please provide a valid message.'
        });
    }

    if (message.length > 4000) {
        return res.status(400).json({
            error: 'Message is too long.'
        });
    }

    try {
       const startTime = Date.now();
const ai = await getGeminiClient();
console.log('Client ready in', Date.now() - startTime, 'ms');
             const steps = history
            .filter((item) => item && typeof item.text === 'string')
            .slice(-20)
            .map((item) => ({
                type: item.role === 'user' ? 'user_input' : 'model_output',
                content: [{ type: 'text', text: item.text }]
            }));

                steps.push({
            type: 'user_input',
            content: [{ type: 'text', text: message }]
        });
const response = await ai.interactions.create({
         model: 'gemini-3.5-flash-lite',
        system_instruction: SYSTEM_INSTRUCTION,
         input: steps,
    generation_config: {
        thinking_level: 'low'
    },
    store: false
});
console.log('Gemini replied in', Date.now() - startTime, 'ms');
        res.json({
            reply: response.output_text
        });

    } catch (error) {
        console.error('Gemini request failed:', error.message);

        res.status(502).json({
            error: 'JENZEO could not get a response from Gemini.'
        });
    }
});

// Streaming chat endpoint
app.post('/api/chat-stream', async (req, res) => {
    const message = req.body?.message;
    const history = Array.isArray(req.body?.history) ? req.body.history : [];

    if (typeof message !== 'string' || !message.trim()) {
        return res.status(400).json({
            error: 'Please provide a valid message.'
        });
    }

    if (message.length > 4000) {
        return res.status(400).json({
            error: 'Message is too long.'
        });
    }

    try {
        const ai = await getGeminiClient();

        const steps = history
            .filter((item) => item && typeof item.text === 'string')
            .slice(-20)
            .map((item) => ({
                type: item.role === 'user' ? 'user_input' : 'model_output',
                content: [{ type: 'text', text: item.text }]
            }));

               const content = [{ type: 'text', text: message }];

        const image = req.body?.image;
                console.log('Image received:', image ? image.data?.length : 'NO');
        if (image && typeof image.data === 'string' &&
            ['image/jpeg', 'image/png', 'image/webp'].includes(image.mimeType)) {
            content.push({ type: 'image', data: image.data, mime_type: image.mimeType });
        }

        steps.push({ type: 'user_input', content });

        const stream = await ai.interactions.create({
            model: 'gemini-3.5-flash-lite',
            system_instruction: SYSTEM_INSTRUCTION,
            input: steps,
            generation_config: {
                thinking_level: 'low'
            },
            stream: true,
            store: false
        });

        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');

        for await (const event of stream) {
            if (event.event_type === 'step.delta' && event.delta?.type === 'text') {
                res.write(event.delta.text);
            }
        }

        res.end();

    } catch (error) {
        console.error('Gemini stream failed:', error.message);

        if (!res.headersSent) {
            res.status(502).json({
                error: 'JENZEO could not get a response from Gemini.'
            });
        } else {
            res.end();
        }
    }
});
// Start server
app.listen(PORT, () => {
    console.log(
        `JENZEO backend running at http://localhost:${PORT}`
    );
});
