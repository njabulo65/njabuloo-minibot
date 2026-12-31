const { fana } = require("../njabulo/fana");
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
        return text;
    }
};

// ========== SHARED GLOBAL MAPS ==========
if (!global.NJABULO_ANTILINK_SETTINGS) global.NJABULO_ANTILINK_SETTINGS = new Map();
if (!global.NJABULO_ANTILINK_WARNS) global.NJABULO_ANTILINK_WARNS = new Map();
const groupAntiLinkSettings = global.NJABULO_ANTILINK_SETTINGS;
const userWarnCount = global.NJABULO_ANTILINK_WARNS;

function getGroupAntiLinkSetting(groupId) {
    return groupAntiLinkSettings.get(groupId) || 'off';
}
function setGroupAntiLinkSetting(groupId, status) {
    groupAntiLinkSettings.set(groupId, status);
}
function getUserWarnCount(groupId, userId) {
    return userWarnCount.get(`${groupId}_${userId}`) || 0;
}
function incrementUserWarnCount(groupId, userId) {
    const key = `${groupId}_${userId}`;
    const newCount = (userWarnCount.get(key) || 0) + 1;
    userWarnCount.set(key, newCount);
    return newCount;
}
function resetUserWarnCount(groupId, userId) {
    userWarnCount.delete(`${groupId}_${userId}`);
}

// ========== RANDOM IMAGE ==========
const njabulox = [
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg4.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg5.png",
];
const getRandomImage = () => njabulox[Math.floor(Math.random() * njabulox.length)];

// ========== BUTTONS (ANDROID) ==========
async function getButtons(lang) {
    return [
        {
            name: "cta_url",
            buttonParamsJson: JSON.stringify({
                display_text: await translateText("🌐 Channel", lang),
                id: "backup channel",
                url: config.GURL
            }),
        },
    ];
}

// ========== RESPONSIVE SENDER ==========
async function sendAntiLinkMsg(njabuloai, fanaai, { title, body, ms, isIOS, lang }) {
    const randomImage = getRandomImage();

    if (!isIOS) {
        const buttons = await getButtons(lang);
        return await njabuloai.sendMessage(fanaai, {
            interactiveMessage: {
                image: { url: randomImage },
                header: title,
                body: { text: body },
                buttons: buttons,
                headerType: 1
            }
        }, { quoted: ms }).catch(() => {});
    }

    const channelLabel = await translateText("🌐 Channel", lang);
    const caption = `${title}\n\n${body}\n\n🔗 *${channelLabel}:* ${config.GURL || ""}`;
    return await njabuloai.sendMessage(fanaai, {
        image: { url: randomImage },
        caption
    }, { quoted: ms }).catch(() => {});
}

// ========== LINK DETECTION ==========
function containsLink(text) {
    if (!text) return false;
    const urlPatterns = [
        /(https?:\/\/[^\s]+)/gi,
        /(www\.[^\s]+)/gi,
        /(chat\.whatsapp\.com\/[^\s]+)/gi,
        /(youtu\.be\/[^\s]+)/gi,
        /(youtube\.com\/[^\s]+)/gi,
        /(t\.me\/[^\s]+)/gi,
        /(telegram\.me\/[^\s]+)/gi,
        /(bit\.ly\/[^\s]+)/gi,
        /(tinyurl\.com\/[^\s]+)/gi,
        /(wa\.me\/[^\s]+)/gi,
        /(instagram\.com\/[^\s]+)/gi,
        /(facebook\.com\/[^\s]+)/gi,
        /(twitter\.com\/[^\s]+)/gi,
        /(x\.com\/[^\s]+)/gi,
        /(tiktok\.com\/[^\s]+)/gi,
        /(discord\.gg\/[^\s]+)/gi,
        /(reddit\.com\/[^\s]+)/gi,
        /(linkedin\.com\/[^\s]+)/gi,
        /(pinterest\.com\/[^\s]+)/gi,
        /(snapchat\.com\/[^\s]+)/gi,
        /(spotify\.com\/[^\s]+)/gi,
        /(soundcloud\.com\/[^\s]+)/gi,
        /(twitch\.tv\/[^\s]+)/gi,
        /(github\.com\/[^\s]+)/gi,
    ];
    return urlPatterns.some(pattern => pattern.test(text));
}

// ========== POLL STATE ==========
if (!global.NJABULO_ANTILINK_POLLS) global.NJABULO_ANTILINK_POLLS = new Map();
if (!global.NJABULO_ANTILINK_LISTENER_SOCKET) global.NJABULO_ANTILINK_LISTENER_SOCKET = null;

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
function attachAntiLinkPollListener(njabuloai) {
    if (global.NJABULO_ANTILINK_LISTENER_SOCKET === njabuloai) return;
    global.NJABULO_ANTILINK_LISTENER_SOCKET = njabuloai;
    console.log("✅ Antilink poll listener attached");

    njabuloai.ev.on('messages.upsert', async (update) => {
        try {
            for (const msg of (update.messages || [])) {
                if (!msg.message?.pollUpdateMessage) continue;

                const pollUpdate = msg.message.pollUpdateMessage;
                const pollKey = pollUpdate.pollCreationMessageKey;
                if (!pollKey?.id) continue;

                const storedData = global.NJABULO_ANTILINK_POLLS.get(pollKey.id);
                if (!storedData) continue;

                if (Date.now() > storedData.expires) {
                    global.NJABULO_ANTILINK_POLLS.delete(pollKey.id);
                    continue;
                }

                const selectedNames = await resolveVoteNames(pollUpdate, storedData, msg, njabuloai);
                if (!selectedNames.length) continue;

                const chosen = selectedNames[0];
                let mode = null;
                if (chosen === storedData.warnLabel) mode = 'warn';
                else if (chosen === storedData.deleteLabel) mode = 'delete';
                else if (chosen === storedData.offLabel) mode = 'off';
                else continue;

                setGroupAntiLinkSetting(storedData.chat, mode);
                global.NJABULO_ANTILINK_POLLS.delete(pollKey.id);

                try { await njabuloai.sendMessage(storedData.chat, { react: { text: '📥', key: storedData.pollKey } }); } catch (e) {}

                const lang = config.LANGUAGE || "en";
                const confirmMsg = await translateText(`✅ Anti-link mode set to: *${mode.toUpperCase()}*`, lang);

                await sendAntiLinkMsg(njabuloai, storedData.chat, {
                    title: `🔗 ${await translateText("ANTILINK", lang)}`,
                    body: confirmMsg,
                    ms: storedData.originalMsg,
                    isIOS: storedData.isIOS,
                    lang
                });

                try { await njabuloai.sendMessage(storedData.chat, { react: { text: '✅', key: storedData.pollKey } }); } catch (e) {}
                console.log(`[ANTILINK POLL] applied mode=${mode}`);
            }
        } catch (err) {
            console.error("[ANTILINK POLL] listener error:", err);
        }
    });
}

// ========== DIRECT MODE COMMANDS ==========
const MODES = [
    { cmd: 'antilinkwarn',   mode: 'warn',   reaction: '⚠️' },
    { cmd: 'antilinkdelete', mode: 'delete', reaction: '🗑️' },
    { cmd: 'antilinkoff',    mode: 'off',    reaction: '🔓' },
];

function registerMode(cfg) {
    fana({
        nomCom: cfg.cmd,
        aliases: [cfg.cmd],
        categorie: 'Group',
        reaction: cfg.reaction
    }, async (fanaai, njabuloai, commandeOptions) => {
        const { verifGroupe, verifAdmin, superUser, ms, isIOS } = commandeOptions;
        const lang = config.LANGUAGE || "en";

        const groupOnlyText = await translateText("This command is for group use only.", lang);
        const adminOnlyText = await translateText("Only group admins can use this command.", lang);

        if (!verifGroupe) return sendAntiLinkMsg(njabuloai, fanaai, { title: `${cfg.reaction} ${await translateText("ANTILINK", lang)}`, body: `🚫 ${groupOnlyText}`, ms, isIOS, lang });
        if (!(verifAdmin || superUser)) return sendAntiLinkMsg(njabuloai, fanaai, { title: `${cfg.reaction} ${await translateText("ANTILINK", lang)}`, body: `🚫 ${adminOnlyText}`, ms, isIOS, lang });

        setGroupAntiLinkSetting(fanaai, cfg.mode);

        for (const key of userWarnCount.keys()) {
            if (key.startsWith(fanaai)) userWarnCount.delete(key);
        }

        const msg = await translateText(`✅ Anti-link mode set to: *${cfg.mode.toUpperCase()}*`, lang);
        return sendAntiLinkMsg(njabuloai, fanaai, { title: `${cfg.reaction} ${await translateText("ANTILINK", lang)}`, body: msg, ms, isIOS, lang });
    });
}

MODES.forEach(registerMode);

// ========== .antilink → POLL MODE SELECTOR ==========
fana({
    nomCom: "antilink",
    aliases: ["antilinkmode"],
    categorie: 'Group',
    reaction: "🔗"
}, async (fanaai, njabuloai, commandeOptions) => {
    const { verifGroupe, verifAdmin, superUser, ms, isIOS } = commandeOptions;
    const lang = config.LANGUAGE || "en";
    attachAntiLinkPollListener(njabuloai);

    const groupOnlyText = await translateText("This command is for group use only.", lang);
    const adminOnlyText = await translateText("Only group admins can use this command.", lang);

    if (!verifGroupe) return sendAntiLinkMsg(njabuloai, fanaai, { title: `🔗 ${await translateText("ANTILINK", lang)}`, body: `🚫 ${groupOnlyText}`, ms, isIOS, lang });
    if (!(verifAdmin || superUser)) return sendAntiLinkMsg(njabuloai, fanaai, { title: `🔗 ${await translateText("ANTILINK", lang)}`, body: `🚫 ${adminOnlyText}`, ms, isIOS, lang });

    const current = getGroupAntiLinkSetting(fanaai);
    const warnLabel   = await translateText("⚠️ Warn", lang);
    const deleteLabel = await translateText("🗑️ Delete", lang);
    const offLabel    = await translateText("🔓 Off", lang);

    const pollTitle = `🔗 *${await translateText("ANTILINK", lang)}*\nCurrently: *${current.toUpperCase()}*\n\n📌 ${await translateText("Vote to change mode:", lang)}`;

    try {
        const pollMsg = await njabuloai.sendMessage(fanaai, {
            poll: {
                name: pollTitle,
                values: [warnLabel, deleteLabel, offLabel],
                selectableCount: 1
            }
        }, { quoted: ms });

        global.NJABULO_ANTILINK_POLLS.set(pollMsg.key.id, {
            chat: fanaai,
            warnLabel, deleteLabel, offLabel,
            pollMessage: pollMsg, pollKey: pollMsg.key,
            originalMsg: ms, isIOS,
            expires: Date.now() + 300000
        });

        setTimeout(() => {
            if (global.NJABULO_ANTILINK_POLLS.has(pollMsg.key.id)) global.NJABULO_ANTILINK_POLLS.delete(pollMsg.key.id);
        }, 300000);
    } catch (e) {
        console.error("[ANTILINK] poll send error:", e.message);
    }
});

// ========== RESET WARNS ==========
fana({
    nomCom: "resetwarns",
    aliases: ["resetwarn", "clearwarns"],
    categorie: 'Group',
    reaction: "🔄"
}, async (fanaai, njabuloai, commandeOptions) => {
    const { verifGroupe, verifAdmin, superUser, ms, isIOS } = commandeOptions;
    const lang = config.LANGUAGE || "en";

    const groupOnlyText = await translateText("This command is for group use only.", lang);
    const adminOnlyText = await translateText("Only group admins can use this command.", lang);
    const resetText = await translateText("All warning counts have been reset.", lang);

    if (!verifGroupe) return sendAntiLinkMsg(njabuloai, fanaai, { title: `🔄 ${await translateText("RESET WARNS", lang)}`, body: `🚫 ${groupOnlyText}`, ms, isIOS, lang });
    if (!(verifAdmin || superUser)) return sendAntiLinkMsg(njabuloai, fanaai, { title: `🔄 ${await translateText("RESET WARNS", lang)}`, body: `🚫 ${adminOnlyText}`, ms, isIOS, lang });

    let count = 0;
    for (const key of userWarnCount.keys()) {
        if (key.startsWith(fanaai)) { userWarnCount.delete(key); count++; }
    }

    return sendAntiLinkMsg(njabuloai, fanaai, { title: `🔄 ${await translateText("RESET WARNS", lang)}`, body: `✅ ${resetText} (${count} users reset)`, ms, isIOS, lang });
});

// ========== AUTO DELETE LINKS — NO KICK, NO @TAG ==========
async function handleAntiLink(message, njabuloai) {
    try {
        const remoteJid = message.key?.remoteJid;
        if (!remoteJid) return;
        if (!remoteJid.endsWith('@g.us')) return;

        const setting = getGroupAntiLinkSetting(remoteJid);
        if (setting === 'off') return;

        let text = '';
        if (message.message?.conversation) text = message.message.conversation;
        else if (message.message?.extendedTextMessage?.text) text = message.message.extendedTextMessage.text;
        else if (message.message?.imageMessage?.caption) text = message.message.imageMessage.caption;
        else if (message.message?.videoMessage?.caption) text = message.message.videoMessage.caption;
        else if (message.message?.documentMessage?.caption) text = message.message.documentMessage.caption;

        if (text && containsLink(text)) {
            const groupMetadata = await njabuloai.groupMetadata(remoteJid);
            const sender = message.key?.participant || message.key?.remoteJid;
            const isAdmin = groupMetadata.participants?.some(p => p.id === sender && p.admin);
            if (isAdmin) return;

            await njabuloai.sendMessage(remoteJid, {
                delete: {
                    remoteJid: remoteJid,
                    fromMe: false,
                    id: message.key.id,
                    participant: message.key.participant
                }
            });

            const lang = config.LANGUAGE || "en";

            if (setting === 'warn') {
                const warnCount = incrementUserWarnCount(remoteJid, sender);
                const warningText = await translateText(`⚠️ Links are not allowed in this group. Your message has been deleted. Warning ${warnCount}/3.`, lang);
                // NO mentions (no @tag), NO kick
                await njabuloai.sendMessage(remoteJid, { text: warningText });
                console.log(`[ANTI-LINK] Warned ${sender} (${warnCount}/3) in ${remoteJid}`);
            } else if (setting === 'delete') {
                console.log(`[ANTI-LINK] Deleted link from ${sender} in ${remoteJid}`);
            }
        }
    } catch (error) {
        console.error('[ANTI-LINK] Error:', error);
    }
}

// ========== EXPORT FUNCTIONS ==========
module.exports = {
    handleAntiLink,
    getGroupAntiLinkSetting,
    setGroupAntiLinkSetting,
    containsLink,
    groupAntiLinkSettings,
    userWarnCount,
    getUserWarnCount,
    incrementUserWarnCount,
    resetUserWarnCount
};