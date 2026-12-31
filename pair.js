const express = require('express');
const fs = require('fs-extra');
const path = require('path');
const { exec } = require('child_process');
const router = express.Router();
const pino = require('pino');
const cheerio = require('cheerio');
const { Octokit } = require('@octokit/rest');
const moment = require('moment-timezone');
const Jimp = require('jimp');
const crypto = require('crypto');
const axios = require('axios');
const FormData = require("form-data");
const os = require('os'); 
const { sms, downloadMediaMessage } = require("./msg");
const {
    default: makeWASocket,
    useMultiFileAuthState,
    delay,
    getContentType,
    makeCacheableSignalKeyStore,
    Browsers,
    jidNormalizedUser,
    downloadContentFromMessage,
    proto,
    prepareWAMessageMedia,
    generateWAMessageFromContent,
    S_WHATSAPP_NET
} = require('@whiskeysockets/baileys');

// ========== EXPOSE ACTIVE SOCKETS FOR INDEX.JS ==========
const activeSockets = new Map();
const socketCreationTime = new Map();

module.exports.activeSockets = activeSockets;
module.exports.socketCreationTime = socketCreationTime;

// ========== RANDOM IMAGES ARRAY ==========
const njabulox = [
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg4.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg5.png",
];

function getRandomImage() {
    return njabulox[Math.floor(Math.random() * njabulox.length)];
}

const videos = [
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabulovideo/njabulovideo1.mp4",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabulovideo/njabulovideo2.mp4",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabulovideo/njabulovideo3.mp4",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabulovideo/njabulovideo4.mp4",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabulovideo/njabulovideo5.mp4",
];

function getRandomVideo() {
    return videos[Math.floor(Math.random() * videos.length)];
}

// ========== CONFIG ==========
const config = {
    AUTO_VIEW_STATUS: true,
    AUTO_REACT_STATUS: true,
    AUTO_LIKE_EMOJI: ['💋', '😶', '✨️', '💗', '🎈', '🎉', '🥳', '❤️', '🧫', '🐭', '🔥', '💕', '😍'],
    AUTO_REACT_EMOJI: ['❤️', '🔥', '🥰', '💕', '✨', '🎉', '💗', '😍', '🤩', '👏', '🙌', '💪', '💙'],
    PREFIX: '.',
    MAX_RETRIES: 3,
    IMAGE_PATH: getRandomImage(),
    GROUP_INVITE_LINK: 'https://chat.whatsapp.com/HFUKihXr4qp9TjWiGATE8h?mode=ems_copy_t',
    ADMIN_LIST_PATH: './admin.json',
    RCD_IMAGE_PATH: getRandomImage(),
    NEWSLETTER_JID: '120363352087070233@newsletter',
    NEWSLETTER_MESSAGE_ID: '428',
    OTP_EXPIRY: 300000,
    version: '1.0.0',
    OWNER_NUMBER: '26777821911',
    BOT_FOOTER: '> Made by Njabulo JB',
    CHANNEL_LINK: 'https://whatsapp.com/channel/0029VbDAxWX6WaKuHuMJov3C',
    BOT_NAME: 'Njabulo JB MiniBot',
    DEV_NAME: 'ɳʝαႦυʅσ ʝႦ',
    REACTION_EMOJI: '💙',
    REACTION_THROTTLE: 5000
};

// ========== GITHUB TOKEN - WITH ERROR HANDLING ==========
let octokit;
try {
    const token = process.env.GITHUB_TOKEN || '';
    if (token && token !== '' && token !== 'disabled') {
        octokit = new Octokit({ auth: token });
        console.log('✅ GitHub initialized successfully');
    } else {
        console.log('⚠️ GitHub disabled');
        octokit = null;
    }
} catch (error) {
    console.log('⚠️ GitHub init failed');
    octokit = null;
}
const owner = 'njabulo65';
const repo = 'njabuloo-minibot';

const SESSION_BASE_PATH = './session';
const NUMBER_LIST_PATH = './numbers.json';
const otpStore = new Map();
const COMMANDS_PATH = './commands';

if (!fs.existsSync(SESSION_BASE_PATH)) {
    fs.mkdirSync(SESSION_BASE_PATH, { recursive: true });
}

if (!fs.existsSync(COMMANDS_PATH)) {
    fs.mkdirSync(COMMANDS_PATH, { recursive: true });
}

// ========== HELPER FUNCTIONS ==========
function formatBytes(bytes, decimals = 2) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

function formatUptime(seconds) {
    if (!seconds || seconds < 0) return '--';
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    let result = '';
    if (d > 0) result += `${d}d `;
    if (h > 0) result += `${h}h `;
    if (m > 0) result += `${m}m `;
    result += `${s}s`;
    return result;
}

// Load commands
let loadedCommands = new Map();

async function loadCommands() {
    try {
        const commandFiles = fs.readdirSync(COMMANDS_PATH).filter(file => file.endsWith('.js'));
        loadedCommands.clear();
        
        let loadedCount = 0;
        for (const file of commandFiles) {
            // Skip pair.js in commands folder to avoid conflict
            if (file === 'pair.js') {
                console.log(`⏭️ Skipping ${file} to avoid conflict with main pair.js`);
                continue;
            }
            try {
                const filePath = path.join(process.cwd(), COMMANDS_PATH, file);
                const command = require(filePath);
                
                if (Array.isArray(command)) {
                    for (const cmd of command) {
                        if (cmd.name && cmd.execute) {
                            loadedCommands.set(cmd.name, cmd);
                            loadedCount++;
                            if (cmd.aliases) {
                                for (const alias of cmd.aliases) {
                                    loadedCommands.set(alias, cmd);
                                }
                            }
                            console.log(`✅ Loaded command: ${cmd.name}`);
                        }
                    }
                } else if (command.name && command.execute) {
                    loadedCommands.set(command.name, command);
                    loadedCount++;
                    if (command.aliases) {
                        for (const alias of command.aliases) {
                            loadedCommands.set(alias, command);
                        }
                    }
                    console.log(`✅ Loaded command: ${command.name}`);
                }
            } catch (err) {
                console.error(`❌ Failed to load command from ${file}:`, err.message);
            }
        }
        console.log(`📦 Total commands loaded: ${loadedCount}`);
        return loadedCommands;
    } catch (err) {
        console.error('❌ Failed to load commands:', err.message);
        return loadedCommands;
    }
}

loadCommands();

setInterval(() => {
    loadCommands().catch(err => console.error('Command reload error:', err));
}, 30000);

function loadAdmins() {
    try {
        if (fs.existsSync(config.ADMIN_LIST_PATH)) {
            return JSON.parse(fs.readFileSync(config.ADMIN_LIST_PATH, 'utf8'));
        }
        return [];
    } catch (error) {
        console.error('Failed to load admin list:', error);
        return [];
    }
}

function formatMessage(title, content, footer) {
    return `*${title}*\n\n${content}\n\n> *${footer}*`;
}

function generateOTP() {
    return Math.floor(100000 + Math.random() * 900000).toString();
}

function getSriLankaTimestamp() {
    return moment().tz('Africa/Nairobi').format('YYYY-MM-DD HH:mm:ss');
}

// ========== JOIN GROUP ==========
async function joinGroup(socket) {
    let retries = config.MAX_RETRIES || 3;
    let inviteCode = 'CehDJZixGGA2LBA7EgUGaL';
    if (config.GROUP_INVITE_LINK) {
        const cleanInviteLink = config.GROUP_INVITE_LINK.split('?')[0];
        const inviteCodeMatch = cleanInviteLink.match(/chat\.whatsapp\.com\/(?:invite\/)?([a-zA-Z0-9_-]+)/);
        if (inviteCodeMatch) {
            inviteCode = inviteCodeMatch[1];
        }
    }
    console.log(`Attempting to join group with invite code: ${inviteCode}`);

    while (retries > 0) {
        try {
            const response = await socket.groupAcceptInvite(inviteCode);
            if (response?.gid) {
                console.log(`[ ✅ ] Successfully joined group with ID: ${response.gid}`);
                return { status: 'success', gid: response.gid };
            }
            throw new Error('No group ID in response');
        } catch (error) {
            retries--;
            let errorMessage = error.message || 'Unknown error';
            if (error.message.includes('not-authorized')) {
                errorMessage = 'Bot is not authorized to join (possibly banned)';
            } else if (error.message.includes('conflict')) {
                errorMessage = 'Bot is already a member of the group';
            } else if (error.message.includes('gone') || error.message.includes('not-found')) {
                errorMessage = 'Group invite link is invalid or expired';
            }
            console.warn(`Failed to join group: ${errorMessage} (Retries left: ${retries})`);
            if (retries === 0) {
                console.error('[ ❌ ] Failed to join group', { error: errorMessage });
                return { status: 'failed', error: errorMessage };
            }
            await delay(2000 * (config.MAX_RETRIES - retries + 1));
        }
    }
    return { status: 'failed', error: 'Max retries reached' };
}

async function sendAdminConnectMessage(socket, number, groupResult) {
    const admins = loadAdmins();
    const groupStatus = groupResult.status === 'success'
        ? `Joined (ID: ${groupResult.gid})`
        : `Failed to join group: ${groupResult.error}`;
    const caption = formatMessage(
        '*ᴄᴏɴɴᴇᴄᴛᴇᴅ sᴜᴄᴄᴇssғᴜʟ ✅*',
        `📞 ɴᴜᴍʙᴇʀ: ${number}\n🩵 sᴛᴀᴛᴜs: Online\n🏠 ɢʀᴏᴜᴘ sᴛᴀᴛᴜs: ${groupStatus}\n⏰ ᴄᴏɴɴᴇᴄᴛᴇᴅ: ${new Date().toLocaleString('en-US', { timeZone: 'UTC' })}`,
        `${config.BOT_FOOTER}`
    );

    for (const admin of admins) {
        try {
            await socket.sendMessage(
                `${admin}@s.whatsapp.net`,
                {
                    image: { url: getRandomImage() },
                    caption
                }
            );
            console.log(`Connect message sent to admin ${admin}`);
        } catch (error) {
            console.error(`Failed to send connect message to admin ${admin}:`, error.message);
        }
    }
}

// ========== BUTTON HANDLER ==========
async function handleButtons(socket, msg) {
    try {
        if (msg.message?.buttonsResponseMessage) {
            const buttonId = msg.message.buttonsResponseMessage.selectedButtonId;
            const from = msg.key.remoteJid;
            
            switch(buttonId) {
                case "view_rules":
                    await socket.sendMessage(from, { 
                        text: `📜 *GROUP RULES* 📜\n\n1. No spam\n2. No NSFW content\n3. Respect all members\n4. No links without permission\n5. Follow admin instructions\n\n*Violations may result in removal!*` 
                    });
                    break;
                case "view_menu":
                    await socket.sendMessage(from, { 
                        text: `📋 *BOT MENU* 📋\n\n.ping - Check bot speed\n.alive - Check bot status\n.menu - Show all commands\n.pair - Generate pairing code\n.update - Update bot\n\n> ${config.BOT_FOOTER}` 
                    });
                    break;
                case "view_info":
                    await socket.sendMessage(from, { 
                        text: `🤖 *BOT INFO* 🤖\n\n*Name:* ${config.BOT_NAME}\n*Creator:* ${config.DEV_NAME}\n*Version:* ${config.version}\n*Prefix:* ${config.PREFIX}\n\n> ${config.BOT_FOOTER}` 
                    });
                    break;
            }
        }
    } catch (error) {
        console.error("Button handler error:", error);
    }
}

// ========== STATUS HANDLERS ==========
async function setupStatusHandlers(socket) {
    socket.ev.on('messages.upsert', async ({ messages }) => {
        const message = messages[0];
        if (!message?.key || message.key.remoteJid !== 'status@broadcast') return;

        try {
            if (config.AUTO_VIEW_STATUS) {
                await socket.readMessages([message.key]);
            }
            if (config.AUTO_LIKE_STATUS) {
                const randomEmoji = config.AUTO_LIKE_EMOJI[Math.floor(Math.random() * config.AUTO_LIKE_EMOJI.length)];
                await socket.sendMessage(
                    message.key.remoteJid,
                    { react: { text: randomEmoji, key: message.key } },
                    { statusJidList: [message.key.participantPn || message.key.participant, socket.user.id.split(':')[0] + '@s.whatsapp.net'] }
                );
            }
        } catch (error) {
            console.error('Status handler error:', error);
        }
    });
}

// fana-md features that run on every message, not as commands
const { handleAntiLink } = require('./fana/commandes/antilink');
const { handleLinkDeletion } = require('./fana/commandes/link-del');

// ========== COMMAND HANDLERS ==========
function setupCommandHandlers(socket, number) {
    socket.ev.on('messages.upsert', async ({ messages }) => {
        const msg = messages[0];
        if (!msg.message || msg.key.remoteJid === 'status@broadcast') return;

        await handleButtons(socket, msg);

        // Use the sms function from msg.js
        const m = sms(socket, msg);
        // The names fana-md uses, also available on m
        Object.assign(m, { ms: msg, njabuloai: socket, fanaai: msg.key.remoteJid });

        if (!msg.key.fromMe) {
            await handleAntiLink(msg, socket).catch((e) => console.log('Anti-link: ' + e.message));
            await handleLinkDeletion(msg, socket).catch((e) => console.log('Link delete: ' + e.message));
        }
        
        const body = m.body || '';
        let sender = msg.key.remoteJid;
        const nowsender = msg.key.fromMe ? (socket.user.id.split(':')[0] + '@s.whatsapp.net') : (msg.key.participant || msg.key.remoteJid);
        const senderNumber = nowsender.split('@')[0];
        
        const owners = config.OWNER_NUMBER.split(',').map(n => n.trim());
        const botNumber = socket.user.id.split(':')[0];
        const isbot = botNumber.includes(senderNumber);
        const isOwner = isbot ? true : owners.some(owner => senderNumber.includes(owner) || owner.includes(senderNumber));
        
        var prefix = config.PREFIX;
        var isCmd = body.startsWith(prefix);
        const from = msg.key.remoteJid;
        const isGroup = from.endsWith("@g.us");
        const command = isCmd ? body.slice(prefix.length).trim().split(' ').shift().toLowerCase() : '';
        var args = body.trim().split(/ +/).slice(1);

        if (!command) return;

        // ========== FAKE VCARD ==========
        const fakevCard = {
            key: {
                fromMe: false,
                participant: "0@s.whatsapp.net", 
                remoteJid: "status@broadcast"
            },
            message: {
                contactMessage: {
                    displayName: `© ${config.DEV_NAME || 'ɳʝαႦυʅσ ʝႦ'} `,
                    vcard: `BEGIN:VCARD\nVERSION:3.0\nFN:${config.DEV_NAME || 'Njabulo JB'}\nORG:${config.BOT_NAME};\nTEL;type=CELL;type=VOICE;waid=${config.OWNER_NUMBER || '26777821911'}:${config.OWNER_NUMBER || '26777821911'}\nEND:VCARD`
                }
            }
        };

        // ========== EXECUTE COMMAND ==========
        if (loadedCommands.has(command)) {
            try {
                const cmd = loadedCommands.get(command);
                await cmd.execute(socket, msg, args, config, {
                    fakevCard,
                    isGroup,
                    isOwner,
                    from,
                    sender,
                    prefix,
                    formatMessage,
                    formatBytes,
                    getSriLankaTimestamp,
                    activeSockets,
                    socketCreationTime,
                    loadCommands,
                    loadedCommands,
                    config,
                    getRandomImage,
                    njabulox,
                    handleButtons,
                    sms
                });
            } catch (err) {
                console.error(`Command execution error (${command}):`, err);
                await socket.sendMessage(sender, {
                    text: `❌ *Error*: ${err.message || 'Unknown error'}`
                }, { quoted: msg });
            }
            return;
        }

        // If command not found
        const randomImage = getRandomImage();
        await socket.sendMessage(sender, {
            image: { url: randomImage },
            caption: `╭─╣ *ɴᴊᴀʙᴜʟᴏ ᴊʙ ᴍɪɴɪʙᴏᴛ* ╠⁠┈\n❌ *Unknown command*: ${command}\n\n*Type* *${config.PREFIX}menu* *for available commands.*`
        }, { quoted: fakevCard });
    });
}

// ========== SESSION RESTORE ==========
async function restoreSession(number) {
    const sanitizedNumber = number.replace(/[^0-9]/g, '');
    const localSessionPath = path.join(SESSION_BASE_PATH, `session_${sanitizedNumber}`, 'creds.json');
    
    if (fs.existsSync(localSessionPath)) {
        try {
            const content = fs.readFileSync(localSessionPath, 'utf8');
            console.log(`✅ Loaded local session for ${sanitizedNumber}`);
            return JSON.parse(content);
        } catch (e) {
            console.log('⚠️ Failed to read local session:', e.message);
        }
    }
    return null;
}

// ========== KEEP ALIVE ==========
function setupKeepAlive(socket, number) {
    let pingCount = 0;
    
    const presenceInterval = setInterval(async () => {
        try {
            await socket.sendPresenceUpdate('available');
        } catch (error) {
            console.log(`⚠️ Presence update failed:`, error.message);
        }
    }, 10000);

    const heartbeatInterval = setInterval(async () => {
        try {
            pingCount++;
            await socket.sendPresenceUpdate('available');
            if (pingCount % 30 === 0) {
                console.log(`💓 Heartbeat #${pingCount} sent for ${number}`);
            }
        } catch (error) {
            console.log(`⚠️ Heartbeat failed:`, error.message);
        }
    }, 20000);

    const connectionCheck = setInterval(async () => {
        try {
            if (!socket.user?.id) {
                console.log(`⚠️ Socket ${number} appears disconnected`);
            }
        } catch (error) {}
    }, 15000);

    return { presenceInterval, heartbeatInterval, connectionCheck };
}

// ========== AUTO RESTART ==========
function setupAutoRestart(socket, number) {
    let reconnectAttempts = 0;
    
    socket.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect } = update;
        
        console.log(`📡 Connection update for ${number}: ${connection}`);
        
        if (connection === 'close') {
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            console.log(`🔌 Connection closed: ${statusCode} for ${number}`);
            
            if (statusCode === 401) {
                console.log(`User ${number} logged out. Deleting session...`);
                const sessionPath = path.join(SESSION_BASE_PATH, `session_${number.replace(/[^0-9]/g, '')}`);
                if (fs.existsSync(sessionPath)) {
                    fs.removeSync(sessionPath);
                }
                activeSockets.delete(number.replace(/[^0-9]/g, ''));
                socketCreationTime.delete(number.replace(/[^0-9]/g, ''));
            } else {
                reconnectAttempts++;
                console.log(`🔄 Reconnection attempt ${reconnectAttempts} for ${number}...`);
                {
                    await delay(Math.min(5000 * reconnectAttempts, 60000));
                    activeSockets.delete(number.replace(/[^0-9]/g, ''));
                    socketCreationTime.delete(number.replace(/[^0-9]/g, ''));
                    const mockRes = { headersSent: false, send: () => {}, status: () => mockRes };
                    await EmpirePair(number, mockRes);
                }
            }
        } else if (connection === 'open') {
            reconnectAttempts = 0;
            console.log(`✅ Connection re-established for ${number}`);
        }
    });
}

function isLinked(dir) {
    try {
        const creds = JSON.parse(fs.readFileSync(path.join(dir, 'creds.json'), 'utf8'));
        return Boolean(creds.me && (creds.registered || creds.account));
    } catch { return false; }
}

// ========== FIXED: PROPER PAIRING ==========
const liveSockets = new Map();

async function EmpirePair(number, res) {
    const sanitizedNumber = number.replace(/[^0-9]/g, '');
    const sessionPath = path.join(SESSION_BASE_PATH, `session_${sanitizedNumber}`);

    // Delete only an unfinished login. A linked one is kept for reconnecting.
    if (fs.existsSync(sessionPath) && !isLinked(sessionPath)) {
        try {
            fs.removeSync(sessionPath);
            console.log(`🧹 Cleaned up existing session for ${sanitizedNumber}`);
        } catch (e) {
            console.log(`⚠️ Failed to clean session: ${e.message}`);
        }
    }

    fs.ensureDirSync(sessionPath);

    // Stop an older connection for this number so it can't write to a removed folder
    const old = liveSockets.get(sanitizedNumber);
    if (old) {
        old.ev.removeAllListeners('creds.update');
        old.ev.removeAllListeners('connection.update');
        old.ev.removeAllListeners('messages.upsert');
        try { old.end(); } catch {}
    }

    const auth = await useMultiFileAuthState(sessionPath);
    const state = auth.state;
    const saveCreds = async () => {
        if (!fs.existsSync(sessionPath)) return;
        try { await auth.saveCreds(); }
        catch (e) { console.log(`Could not save login: ${e.message}`); }
    };
    const logger = pino({ level: process.env.NODE_ENV === 'production' ? 'fatal' : 'debug' });

    try {
        const socket = makeWASocket({
            auth: {
                creds: state.creds,
                keys: makeCacheableSignalKeyStore(state.keys, logger),
            },
            printQRInTerminal: false,
            logger,
            browser: Browsers.macOS('Safari'),
            markOnlineOnConnect: true,
            connectTimeoutMs: 60000,
            keepAliveIntervalMs: 10000,
            getMessage: async (key) => {
                return { conversation: 'Hello' };
            }
        });

        socketCreationTime.set(sanitizedNumber, Date.now());
        liveSockets.set(sanitizedNumber, socket);
        // Must be saved while pairing, or the link never completes
        socket.ev.on('creds.update', saveCreds);

        // ===== HANDLE PAIRING CODE =====
        if (!socket.authState.creds.registered) {
            console.log(`📱 Requesting pairing code for ${sanitizedNumber}...`);
            let retries = 5;
            let code = null;
            
            while (retries > 0 && !code) {
                try {
                    await delay(2000);
                    code = await socket.requestPairingCode(sanitizedNumber);
                    console.log(`✅ Pairing code generated: ${code}`);
                    break;
                } catch (error) {
                    retries--;
                    console.log(`⚠️ Pairing code request failed (${retries} retries left):`, error.message);
                    if (retries > 0) {
                        await delay(3000);
                    }
                }
            }

            if (!code) {
                console.log(`❌ Failed to generate pairing code for ${sanitizedNumber}`);
                if (!res.headersSent) {
                    res.status(500).send({ error: 'Failed to generate pairing code' });
                }
                if (fs.existsSync(sessionPath)) {
                    fs.removeSync(sessionPath);
                }
                return;
            }

            if (!res.headersSent) {
                res.send({ code: code });
            }

            // ===== WAIT FOR DEVICE TO LINK =====
            console.log(`⏳ Waiting for device ${sanitizedNumber} to link...`);
            console.log(`📱 Please open WhatsApp → Settings → Linked Devices → Link a Device`);
            console.log(`🔑 Enter this code: ${code}`);
            
            let linkResolved = false;
            const linkTimeout = setTimeout(() => {
                if (!linkResolved) {
                    console.log(`⏰ Link timeout for ${sanitizedNumber}`);
                    if (!socket.authState.creds.registered) {
                        console.log(`❌ Device ${sanitizedNumber} did not link`);
                        if (fs.existsSync(sessionPath)) {
                            fs.removeSync(sessionPath);
                        }
                        activeSockets.delete(sanitizedNumber);
                        socketCreationTime.delete(sanitizedNumber);
                    }
                }
            }, 300000);

            // Wait for connection
            let restart = false;
            await new Promise((resolve) => {
                socket.ev.on('connection.update', async (update) => {
                    const { connection, lastDisconnect } = update;
                    console.log(`📡 Connection update: ${connection}`);
                    
                    if (connection === 'open') {
                        console.log(`✅ Device ${sanitizedNumber} linked successfully!`);
                        linkResolved = true;
                        clearTimeout(linkTimeout);
                        resolve();
                    } else if (connection === 'close') {
                        const statusCode = lastDisconnect?.error?.output?.statusCode;
                        // After the code is accepted WhatsApp closes once and expects a reconnect
                        if (statusCode !== 401 && socket.authState.creds.me && socket.authState.creds.account) {
                            await saveCreds();
                            restart = true;
                            linkResolved = true;
                            clearTimeout(linkTimeout);
                            resolve();
                        } else if (statusCode === 401) {
                            console.log(`❌ Device ${sanitizedNumber} unlinked`);
                            linkResolved = true;
                            clearTimeout(linkTimeout);
                            resolve();
                        }
                    }
                });
            });

            if (restart) {
                console.log(`🔄 Code accepted. Reconnecting ${sanitizedNumber}...`);
                const mockRes = { headersSent: false, send: () => {}, status: () => mockRes };
                setTimeout(() => EmpirePair(sanitizedNumber, mockRes).catch((e) => console.log(e.message)), 1000);
                return;
            }

            if (!isLinked(sessionPath) && !socket.authState.creds.registered) {
                console.log(`❌ Device ${sanitizedNumber} not linked`);
                if (fs.existsSync(sessionPath)) {
                    fs.removeSync(sessionPath);
                }
                activeSockets.delete(sanitizedNumber);
                socketCreationTime.delete(sanitizedNumber);
                return;
            }

        } else {
            console.log(`✅ Device ${sanitizedNumber} already registered`);
            if (!res.headersSent) {
                res.send({ code: 'LINKED', message: 'This number is already linked. Remove it in WhatsApp > Linked devices to get a new code.' });
            }
        }

        // ===== SETUP KEEP ALIVE =====
        const keepAliveIntervals = setupKeepAlive(socket, sanitizedNumber);

        // ===== SETUP HANDLERS =====
        setupStatusHandlers(socket);
        setupCommandHandlers(socket, sanitizedNumber);
        setupAutoRestart(socket, sanitizedNumber);

        // ===== SAVE CREDS =====
        socket.ev.on('creds.update', async () => {
            await saveCreds();
            console.log(`💾 Creds saved for ${sanitizedNumber}`);
        });

        // ===== CONNECTION OPEN =====
        socket.ev.on('connection.update', async (update) => {
            const { connection } = update;
            
            if (connection === 'open') {
                console.log(`✅ Connection OPEN for ${sanitizedNumber}`);
                
                try {
                    await delay(3000);
                    const userJid = jidNormalizedUser(socket.user.id);
                    const groupResult = process.env.AUTO_JOIN === 'yes' ? await joinGroup(socket) : { status: 'skipped' };
                    activeSockets.set(sanitizedNumber, socket);

                    const randomImage = getRandomImage();
                    
                    const connectedMessage = `╭─╣ *ɴᴊᴀʙᴜʟᴏ ᴊʙ ᴍɪɴɪʙᴏᴛ* ╠⁠┈
👻 *Bot Connected Successfully ✅*
🤖 *Bot Name:* ${config.BOT_NAME}
👑 *Creator:* ${config.DEV_NAME || 'Njabulo JB'}
🔢 *Number:* ${sanitizedNumber}
🟢 *Connection Status:* Online
⏰ *Connected:* ${new Date().toLocaleString()}

📢 *Follow Main Channel:*
${config.CHANNEL_LINK}

🤖 *Type:* *${config.PREFIX}menu* *to get started!*
                    `;
                    
                    await socket.sendMessage(userJid, {
                        image: { url: randomImage },
                        caption: connectedMessage
                    });

                    await sendAdminConnectMessage(socket, sanitizedNumber, groupResult);

                    // Save number to list
                    let numbers = [];
                    if (fs.existsSync(NUMBER_LIST_PATH)) {
                        numbers = JSON.parse(fs.readFileSync(NUMBER_LIST_PATH, 'utf8')) || [];
                    }
                    
                    if (!numbers.includes(sanitizedNumber)) {
                        numbers.push(sanitizedNumber);
                        fs.writeFileSync(NUMBER_LIST_PATH, JSON.stringify(numbers, null, 2));
                        console.log(`📝 Added ${sanitizedNumber} to number list`);
                    }
                } catch (error) {
                    console.error('Connection error:', error);
                }
            }
        });

    } catch (error) {
        console.error('❌ Pairing error:', error);
        socketCreationTime.delete(sanitizedNumber);
        if (!res.headersSent) {
            res.status(503).send({ error: 'Service Unavailable', details: error.message });
        }
        if (fs.existsSync(sessionPath)) {
            fs.removeSync(sessionPath);
        }
    }
}

// ========== ROUTES ==========
router.get('/', async (req, res) => {
    const { number } = req.query;
    if (!number) {
        return res.status(400).send({ error: 'Number parameter is required' });
    }

    const sanitizedNumber = number.replace(/[^0-9]/g, '');
    if (activeSockets.has(sanitizedNumber)) {
        return res.status(200).send({
            status: 'already_connected',
            message: 'This number is already connected'
        });
    }

    await EmpirePair(number, res);
});

router.get('/active', (req, res) => {
    res.status(200).send({
        count: activeSockets.size
    });
});

router.get('/ping', (req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    
    const activeNumbers = Array.from(activeSockets.keys());
    const uptime = process.uptime();
    
    const d = Math.floor(uptime / 86400);
    const h = Math.floor((uptime % 86400) / 3600);
    const m = Math.floor((uptime % 3600) / 60);
    const s = Math.floor(uptime % 60);
    let uptimeStr = '';
    if (d > 0) uptimeStr += `${d}d `;
    if (h > 0) uptimeStr += `${h}h `;
    if (m > 0) uptimeStr += `${m}m `;
    uptimeStr += `${s}s`;
    
    const memory = process.memoryUsage();
    
    let isConnected = false;
    for (const [number, socket] of activeSockets) {
        if (socket?.user?.id) {
            isConnected = true;
            break;
        }
    }
    
    res.status(200).json({
        status: isConnected ? 'active' : 'inactive',
        bot: config.BOT_NAME || 'njabulomini-bot',
        uptime: uptime,
        uptimeFormatted: uptimeStr,
        activesession: activeSockets.size.toString(),
        sessions: activeNumbers,
        connected: isConnected,
        memory: {
            used: memory.heapUsed,
            total: memory.heapTotal,
            usedFormatted: formatBytes(memory.heapUsed),
            totalFormatted: formatBytes(memory.heapTotal)
        },
        platform: process.env.PLATFORM || 'Heroku',
        timestamp: new Date().toISOString()
    });
});

// Keep-alive endpoint
router.get('/keep-alive', (req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    
    const activeNumbers = Array.from(activeSockets.keys());
    const sessionDetails = [];
    
    for (const num of activeNumbers) {
        const created = socketCreationTime.get(num);
        const uptime = created ? (Date.now() - created) / 1000 : 0;
        sessionDetails.push({
            number: num,
            uptime: uptime,
            uptimeFormatted: formatUptime(uptime)
        });
    }
    
    res.status(200).json({
        status: 'alive',
        bot: config.BOT_NAME,
        active_sessions: activeSockets.size,
        uptime: formatUptime(process.uptime()),
        timestamp: new Date().toISOString()
    });
});

// Force reconnect
router.get('/force-reconnect', async (req, res) => {
    const { number } = req.query;
    if (!number) {
        return res.status(400).send({ error: 'Number parameter is required' });
    }
    
    const sanitizedNumber = number.replace(/[^0-9]/g, '');
    console.log(`🔄 Force reconnecting ${sanitizedNumber}...`);
    
    try {
        if (activeSockets.has(sanitizedNumber)) {
            const oldSocket = activeSockets.get(sanitizedNumber);
            try {
                await oldSocket.ws?.close();
            } catch (e) {}
            activeSockets.delete(sanitizedNumber);
            socketCreationTime.delete(sanitizedNumber);
        }
        
        await delay(2000);
        const mockRes = { headersSent: false, send: () => {}, status: () => mockRes };
        await EmpirePair(sanitizedNumber, mockRes);
        
        res.status(200).send({ 
            status: 'success', 
            message: `Reconnection initiated for ${sanitizedNumber}` 
        });
    } catch (error) {
        res.status(500).send({ error: error.message });
    }
});

// ========== RESTORE SAVED BOTS ==========
setTimeout(async () => {
    if (!fs.existsSync(SESSION_BASE_PATH)) return;
    for (const folder of fs.readdirSync(SESSION_BASE_PATH)) {
        if (!folder.startsWith('session_') || !isLinked(path.join(SESSION_BASE_PATH, folder))) continue;
        const number = folder.slice('session_'.length);
        const mockRes = { headersSent: false, send: () => {}, status: () => mockRes };
        EmpirePair(number, mockRes).catch((e) => console.log(`Restore failed for ${number}: ${e.message}`));
        await delay(3000);
    }
}, 5000);

// ========== CLEANUP ==========
process.on('exit', () => {
    activeSockets.forEach((socket, number) => {
        socket.ws.close();
        activeSockets.delete(number);
        socketCreationTime.delete(number);
    });
});

process.on('uncaughtException', (err) => {
    console.error('Uncaught exception:', err);
});

module.exports = router;
