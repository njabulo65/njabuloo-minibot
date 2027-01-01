const { fana } = require('../njabulo/fana');
const { attribuerUnevaleur } = require('../bdd/welcome');
const config = require("../set");
const axios = require("axios");
const crypto = require("crypto");
const baileys = require("@whiskeysockets/baileys");

// ========== GOOGLE TRANSLATE API ==========
let translateText = async (text, targetLang) => {
    try {
        if (!targetLang || targetLang === 'en') return text;
        try {
            const { translate } = require('@vitalets/google-translate-api');
            const result = await translate(text, { to: targetLang });
            return result.text;
        } catch (e) {
            const response = await axios.get(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|${targetLang}`, {
                timeout: 5000
            });
            if (response.data && response.data.responseData) {
                return response.data.responseData.translatedText || text;
            }
            return text;
        }
    } catch (error) {
        console.error('Translation error:', error.message);
        return text;
    }
};

// ========== RANDOM IMAGE LIST ==========
const njabulox = [
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg4.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg5.png",
];
const getRandomImage = () => njabulox[Math.floor(Math.random() * njabulox.length)];

// ========== GET TRANSLATED BUTTONS ==========
async function getTranslatedButtons() {
    const lang = config.LANGUAGE || "en";
    const waChannel = await translateText("🌐 channel", lang);
    return { waChannel };
}

// ========== CREATE DYNAMIC BUTTONS (ANDROID) ==========
async function createButtons() {
    const btn = await getTranslatedButtons();
    return [{
        name: "cta_url",
        buttonParamsJson: JSON.stringify({
            display_text: btn.waChannel,
            id: "backup channel",
            url: config.GURL
        }),
    }];
}

// ========== SEND GROUP MSG (ANDROID) ==========
async function sendGroupMsg(njabuloai, fanaai, text, ms) {
    const buttons = await createButtons();
    return await njabuloai.sendMessage(fanaai, {
        interactiveMessage: {
            image: { url: getRandomImage() },
            header: text,
            buttons: buttons,
            headerType: 1
        }
    }, { quoted: ms }).catch(() => {});
}

// ========== TRANSLATED MESSAGE TEMPLATES ==========
async function getTranslatedMessages(nomCom) {
    const lang = config.LANGUAGE || "en";
    const commandDisplay = nomCom.charAt(0).toUpperCase() + nomCom.slice(1);

    return {
        headerHelp: await translateText(`${commandDisplay} on to activate and ${commandDisplay} off to deactivate`, lang),
        headerStatus: await translateText(`${commandDisplay} is now set to`, lang),
        headerError: await translateText('Use "on" to activate or "off" to deactivate', lang),
        headerPermission: await translateText('You don\'t have permission to use this command', lang),
        commandDisplay: commandDisplay,
        statusOn: await translateText('ON', lang),
        statusOff: await translateText('OFF', lang),
        pollOn: await translateText('✅ ON', lang),
        pollOff: await translateText('❌ OFF', lang),
        pollPrompt: await translateText('📌 Vote to change:', lang),
    };
}

// ========== POLL STATE ==========
if (!global.NJABULO_WELCOME_POLLS) global.NJABULO_WELCOME_POLLS = new Map();
if (!global.NJABULO_WELCOME_LISTENER_SOCKET) global.NJABULO_WELCOME_LISTENER_SOCKET = null;

// ========== POLL HELPERS (SHA-256 hash matching) ==========
function normalizeJid(jid) {
    if (!jid) return "";
    const str = jid.toString();
    if (/:\d+@/gi.test(str)) {
        const d = baileys.jidDecode ? baileys.jidDecode(str) : null;
        return d?.user ? `${d.user}@${d.server}` : str.replace(/:\d+@/, "@");
    }
    return str;
}

function hashOptionName(name) {
    return crypto.createHash("sha256").update(String(name), "utf8").digest("base64");
}

function normalizeSelected(v) {
    if (v == null) return null;
    if (typeof v === "string") return v;
    if (Buffer.isBuffer(v) || v instanceof Uint8Array) return Buffer.from(v).toString("base64");
    if (typeof v === "number") return v;
    if (typeof v === "object") {
        if (v.type === "Buffer" && Array.isArray(v.data)) return Buffer.from(v.data).toString("base64");
        if (v.value != null) return normalizeSelected(v.value);
        if (v[0] != null && typeof v[0] === "number") return Buffer.from(v).toString("base64");
    }
    return null;
}

async function resolveVoteNames(pollUpdate, storedData, incomingMsg, njabuloai) {
    const pollUpdateBody = pollUpdate.vote || pollUpdate;
    const encPayload = pollUpdateBody.encPayload || pollUpdate.encPayload;
    const encIv = pollUpdateBody.encIv || pollUpdate.encIv;
    const pollCreationKey = pollUpdate.pollCreationMessageKey || storedData.pollKey;
    const pollMsgId = pollCreationKey?.id;

    const storedMsg = storedData.pollMessage?.message || {};
    let messageSecret = storedMsg?.messageContextInfo?.messageSecret || storedData.pollMessage?.messageContextInfo?.messageSecret;
    const pollContent =
        storedMsg?.pollCreationMessageV3 || storedMsg?.pollCreationMessageV2 || storedMsg?.pollCreationMessage ||
        storedData.pollMessage?.pollCreationMessageV3 || storedData.pollMessage?.pollCreationMessageV2 || storedData.pollMessage?.pollCreationMessage;

    if (!messageSecret && pollContent?.messageContextInfo?.messageSecret) messageSecret = pollContent.messageContextInfo.messageSecret;
    if (typeof messageSecret === "string") messageSecret = Buffer.from(messageSecret, "base64");
    if (!messageSecret) return [];

    const optionNames = (pollContent?.options || []).map(o => o.optionName);
    let pollCreatorJid = pollCreationKey?.participant || (pollCreationKey?.fromMe ? (njabuloai.user?.id || storedData.chat) : (pollCreationKey?.remoteJid || storedData.chat));
    pollCreatorJid = normalizeJid(pollCreatorJid);
    const voterJid = normalizeJid(incomingMsg?.key?.participant || incomingMsg?.key?.remoteJid);

    let decrypted = null;
    if (typeof baileys.decryptPollVote === "function") {
        try { decrypted = baileys.decryptPollVote({ encPayload, encIv }, { pollCreatorJid, pollMsgId, pollEncKey: messageSecret, voterJid }); } catch (e) {}
    }
    if (!decrypted && typeof njabuloai.decryptPollVote === "function") {
        try { decrypted = await njabuloai.decryptPollVote(pollUpdate); } catch (e) {}
    }
    if (!decrypted) return [];

    const rawSelected = Array.isArray(decrypted.selectedOptions) ? decrypted.selectedOptions : [decrypted.selectedOptions];
    const selectedNorm = rawSelected.map(normalizeSelected).filter(x => x !== null);
    const hashedOptions = optionNames.map(name => ({ name, hash: hashOptionName(name) }));

    let matched = hashedOptions.filter(o => selectedNorm.includes(o.hash)).map(o => o.name);
    if (!matched.length) {
        const indices = selectedNorm.filter(x => typeof x === "number" && x >= 0 && x < optionNames.length);
        matched = indices.map(i => optionNames[i]).filter(Boolean);
    }
    return matched;
}

// ========== POLL LISTENER ==========
function attachWelcomePollListener(njabuloai) {
    if (global.NJABULO_WELCOME_LISTENER_SOCKET === njabuloai) return;
    global.NJABULO_WELCOME_LISTENER_SOCKET = njabuloai;
    console.log("✅ Welcome poll listener attached");

    njabuloai.ev.on('messages.upsert', async (update) => {
        try {
            for (const msg of (update.messages || [])) {
                if (!msg.message?.pollUpdateMessage) continue;

                const pollUpdate = msg.message.pollUpdateMessage;
                const pollKey = pollUpdate.pollCreationMessageKey;
                if (!pollKey?.id) continue;

                const storedData = global.NJABULO_WELCOME_POLLS.get(pollKey.id);
                if (!storedData) continue;

                console.log(`[WELCOME POLL] vote detected id=${pollKey.id} cmd=${storedData.nomCom}`);

                if (Date.now() > storedData.expires) {
                    global.NJABULO_WELCOME_POLLS.delete(pollKey.id);
                    continue;
                }

                const selectedNames = await resolveVoteNames(pollUpdate, storedData, msg, njabuloai);
                console.log('[WELCOME POLL] selected:', JSON.stringify(selectedNames));
                if (!selectedNames.length) continue;

                const chosen = selectedNames[0];
                let value = null;
                if (chosen === storedData.pollOn) value = 'on';
                else if (chosen === storedData.pollOff) value = 'off';
                else continue;

                // Apply via BDD
                await attribuerUnevaleur(storedData.chat, storedData.nomCom, value);

                // Cleanup poll
                global.NJABULO_WELCOME_POLLS.delete(pollKey.id);

                try {
                    await njabuloai.sendMessage(storedData.chat, { react: { text: '📥', key: storedData.pollKey } });
                } catch (e) {}

                const statusText = value === 'on' ? storedData.statusOn : storedData.statusOff;
                await sendGroupMsg(njabuloai, storedData.chat,
                    `${storedData.headerStatus} ${statusText}`, storedData.originalMsg);

                try {
                    await njabuloai.sendMessage(storedData.chat, { react: { text: '✅', key: storedData.pollKey } });
                } catch (e) {}

                console.log(`[WELCOME POLL] applied ${storedData.nomCom}=${value}`);
            }
        } catch (err) {
            console.error("[WELCOME POLL] listener error:", err);
        }
    });
}

// ========== REGISTER EVENT COMMANDS ==========
async function events(nomCom) {
    fana({
        nomCom: nomCom,
        categorie: 'Group'
    }, async (fanaai, njabuloai, commandeOptions) => {
        const { ms, arg, repondre, superUser, verifAdmin } = commandeOptions;
        attachWelcomePollListener(njabuloai);

        const messages = await getTranslatedMessages(nomCom);

        if (!(verifAdmin || superUser)) {
            return await sendGroupMsg(njabuloai, fanaai, messages.headerPermission, ms);
        }

        // ========== ARG-BASED (backwards compat) ==========
        if (arg && arg[0]) {
            if (arg[0] === 'on' || arg[0] === 'off') {
                await attribuerUnevaleur(fanaai, nomCom, arg[0]);
                const statusText = arg[0] === 'on' ? messages.statusOn : messages.statusOff;
                return await sendGroupMsg(njabuloai, fanaai, `${messages.headerStatus} ${statusText}`, ms);
            }
            return await sendGroupMsg(njabuloai, fanaai, messages.headerError, ms);
        }

        // ========== POLL-BASED (no arg) ==========
        try {
            const pollName = `⚙️ *${messages.commandDisplay}*\n\n${messages.pollPrompt}`;
            const pollMsg = await njabuloai.sendMessage(fanaai, {
                poll: {
                    name: pollName,
                    values: [messages.pollOn, messages.pollOff],
                    selectableCount: 1
                }
            }, { quoted: ms });

            global.NJABULO_WELCOME_POLLS.set(pollMsg.key.id, {
                chat: fanaai,
                nomCom: nomCom,
                pollOn: messages.pollOn,
                pollOff: messages.pollOff,
                headerStatus: messages.headerStatus,
                statusOn: messages.statusOn,
                statusOff: messages.statusOff,
                pollMessage: pollMsg,
                pollKey: pollMsg.key,
                originalMsg: ms,
                expires: Date.now() + 300000,
            });

            console.log(`[WELCOME] Poll sent for ${nomCom}: ${pollMsg.key.id}`);

            setTimeout(() => {
                if (global.NJABULO_WELCOME_POLLS.has(pollMsg.key.id)) {
                    global.NJABULO_WELCOME_POLLS.delete(pollMsg.key.id);
                }
            }, 300000);

        } catch (e) {
            console.error('[WELCOME] poll send error:', e.message);
            await sendGroupMsg(njabuloai, fanaai, messages.headerError, ms);
        }
    });
}

// ========== REGISTER ALL COMMANDS ==========
events('welcome');
events('goodbye');
events('antipromote');
events('antidemote');