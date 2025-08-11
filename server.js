const express = require('express');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const fetch = require('node-fetch');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// Webhook URL
const WEBHOOK_URL = 'https://discord.com/api/webhooks/1404562437578952766/XI2Vj6uMAOHPcRzW0VPYhIUUNwrwEV-9YHR-IEhPEA4G0uz9rVsSsNZEa7obKkCvpJhu';

// Database (simple file-based for this example)
const DB_FILE = 'links.json';

// Initialize database file if it doesn't exist
if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify({}));
}

// Helper function to send data to Discord webhook
async function sendToWebhook(data) {
    // Format the message for Discord
    const message = {
        content: `**New Link Visit**\n\`\`\`json\n${JSON.stringify(data, null, 2)}\n\`\`\``,
        username: 'Link Tracker',
        avatar_url: 'https://cdn-icons-png.flaticon.com/512/2489/2489077.png'
    };
    
    try {
        await fetch(WEBHOOK_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(message)
        });
    } catch (error) {
        console.error('Error sending to webhook:', error);
    }
}

// Create a short link
app.post('/create-link', (req, res) => {
    const { originalUrl } = req.body;
    
    if (!originalUrl) {
        return res.status(400).json({ error: 'URL is required' });
    }
    
    try {
        const links = JSON.parse(fs.readFileSync(DB_FILE));
        const shortId = uuidv4().substr(0, 8);
        
        links[shortId] = {
            originalUrl,
            createdAt: new Date().toISOString(),
            visits: 0
        };
        
        fs.writeFileSync(DB_FILE, JSON.stringify(links, null, 2));
        
        res.json({ shortId });
    } catch (error) {
        console.error('Error creating link:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Redirect short URL
app.get('/:shortId', async (req, res) => {
    try {
        const links = JSON.parse(fs.readFileSync(DB_FILE));
        const linkData = links[req.params.shortId];
        
        if (!linkData) {
            return res.status(404).send('Link not found');
        }
        
        // Update visit count
        links[req.params.shortId].visits += 1;
        links[req.params.shortId].lastVisit = new Date().toISOString();
        fs.writeFileSync(DB_FILE, JSON.stringify(links, null, 2));
        
        // Collect visitor information
        const visitorInfo = {
            shortId: req.params.shortId,
            originalUrl: linkData.originalUrl,
            ip: req.ip || req.headers['x-forwarded-for'] || req.connection.remoteAddress,
            userAgent: req.headers['user-agent'],
            referrer: req.headers['referer'] || 'none',
            acceptLanguage: req.headers['accept-language'],
            timestamp: new Date().toISOString(),
            visitCount: links[req.params.shortId].visits
        };
        
        // Send to Discord webhook
        await sendToWebhook(visitorInfo);
        
        // Redirect to original URL
        res.redirect(linkData.originalUrl);
    } catch (error) {
        console.error('Error redirecting:', error);
        res.status(500).send('Internal server error');
    }
});

// Serve index.html for root route
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start server
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});