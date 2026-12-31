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

// ========== SHARED GLOBAL MAP ==========
if (!global.NJABULO_LINKDEL_SETTINGS) global.NJABULO_LINKDEL_SETTINGS = new Map();
const groupLinkSettings = global.NJABULO_LINKDEL_SETTINGS;

function getGroupLinkSetting(groupId) {
    return groupLinkSettings.get(groupId) || 'off';
}
function setGroupLinkSetting(groupId, status) {
    groupLinkSettings.set(groupId, status);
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
async function sendLinkMsg(njabuloai, fanaai, { title, body, ms, isIOS, lang }) {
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
if (!global.NJABULO_LINKDEL_POLLS) global.NJABULO_LINKDEL_POLLS = new Map();
if (!global.NJABULO_LINKDEL_LISTENER_SOCKET) global.NJABULO_LINKDEL_LISTENER_SOCKET = null;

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
function attachLinkDelPollListener(njabuloai) {
    if (global.NJABULO_LINKDEL_LISTENER_SOCKET === njabuloai) return;
    global.NJABULO_LINKDEL_LISTENER_SOCKET = njabuloai;
    console.log("✅ Link-del poll listener attached");

    njabuloai.ev.on('messages.upsert', async (update) => {
        try {
            for (const msg of (update.messages || [])) {
                if (!msg.message?.pollUpdateMessage) continue;

                const pollUpdate = msg.message.pollUpdateMessage;
                const pollKey = pollUpdate.pollCreationMessageKey;
                if (!pollKey?.id) continue;

                const storedData = global.NJABULO_LINKDEL_POLLS.get(pollKey.id);
                if (!storedData) continue;

                if (Date.now() > storedData.expires) {
                    global.NJABULO_LINKDEL_POLLS.delete(pollKey.id);
                    continue;
                }

                const selectedNames = await resolveVoteNames(pollUpdate, storedData, msg, njabuloai);
                if (!selectedNames.length) continue;

                const chosen = selectedNames[0];
                let value = null;
                if (chosen === storedData.onLabel) value = 'on';
                else if (chosen === storedData.offLabel) value = 'off';
                else continue;

                setGroupLinkSetting(storedData.chat, value);
                global.NJABULO_LINKDEL_POLLS.delete(pollKey.id);

                try { await njabuloai.sendMessage(storedData.chat, { react: { text: '📥', key: storedData.pollKey } }); } catch (e) {}

                const lang = config.LANGUAGE || "en";
                const confirmMsg = value === 'on'
                    ? await translateText("✅ Link deletion has been enabled.", lang)
                    : await translateText("✅ Link deletion has been disabled.", lang);

                await sendLinkMsg(njabuloai, storedData.chat, {
                    title: `🔗 ${await translateText("LINK DELETION", lang)}`,
                    body: confirmMsg,
                    ms: storedData.originalMsg,
                    isIOS: storedData.isIOS,
                    lang
                });

                try { await njabuloai.sendMessage(storedData.chat, { react: { text: '✅', key: storedData.pollKey } }); } catch (e) {}
                console.log(`[LINK-DEL POLL] applied ${value}`);
            }
        } catch (err) {
            console.error("[LINK-DEL POLL] listener error:", err);
        }
    });
}

// ========== LINK ON COMMAND ==========
fana({
    nomCom: "linkon",
    aliases: ["linkon"],
    categorie: 'Group',
    reaction: "🔗"
}, async (fanaai, njabuloai, commandeOptions) => {
    const { verifGroupe, verifAdmin, superUser, ms, isIOS } = commandeOptions;
    const lang = config.LANGUAGE || "en";

    const groupOnlyText = await translateText("This command is for group use only.", lang);
    const adminOnlyText = await translateText("Only group admins can use this command.", lang);
    const linkOnText = await translateText("Link deletion has been enabled.", lang);
    const alreadyOnText = await translateText("Link deletion is already enabled.", lang);
    const linkOnTitle = await translateText("LINK ON", lang);

    if (!verifGroupe) return sendLinkMsg(njabuloai, fanaai, { title: `🔗 ${linkOnTitle}`, body: `🚫 ${groupOnlyText}`, ms, isIOS, lang });
    if (!(verifAdmin || superUser)) return sendLinkMsg(njabuloai, fanaai, { title: `🔗 ${linkOnTitle}`, body: `🚫 ${adminOnlyText}`, ms, isIOS, lang });

    if (getGroupLinkSetting(fanaai) === 'on') {
        return sendLinkMsg(njabuloai, fanaai, { title: `🔗 ${linkOnTitle}`, body: `⚠️ ${alreadyOnText}`, ms, isIOS, lang });
    }

    setGroupLinkSetting(fanaai, 'on');
    return sendLinkMsg(njabuloai, fanaai, { title: `🔗 ${linkOnTitle}`, body: `✅ ${linkOnText}`, ms, isIOS, lang });
});

// ========== LINK OFF COMMAND ==========
fana({
    nomCom: "linkoff",
    aliases: ["linkoff"],
    categorie: 'Group',
    reaction: "🔗"
}, async (fanaai, njabuloai, commandeOptions) => {
    const { verifGroupe, verifAdmin, superUser, ms, isIOS } = commandeOptions;
    const lang = config.LANGUAGE || "en";

    const groupOnlyText = await translateText("This command is for group use only.", lang);
    const adminOnlyText = await translateText("Only group admins can use this command.", lang);
    const linkOffText = await translateText("Link deletion has been disabled.", lang);
    const alreadyOffText = await translateText("Link deletion is already disabled.", lang);
    const linkOffTitle = await translateText("LINK OFF", lang);

    if (!verifGroupe) return sendLinkMsg(njabuloai, fanaai, { title: `🔗 ${linkOffTitle}`, body: `🚫 ${groupOnlyText}`, ms, isIOS, lang });
    if (!(verifAdmin || superUser)) return sendLinkMsg(njabuloai, fanaai, { title: `🔗 ${linkOffTitle}`, body: `🚫 ${adminOnlyText}`, ms, isIOS, lang });

    if (getGroupLinkSetting(fanaai) === 'off') {
        return sendLinkMsg(njabuloai, fanaai, { title: `🔗 ${linkOffTitle}`, body: `⚠️ ${alreadyOffText}`, ms, isIOS, lang });
    }

    setGroupLinkSetting(fanaai, 'off');
    return sendLinkMsg(njabuloai, fanaai, { title: `🔗 ${linkOffTitle}`, body: `✅ ${linkOffText}`, ms, isIOS, lang });
});

// ========== LINKDEL POLL COMMAND ==========
fana({
    nomCom: "linkdel",
    aliases: ["linkdelete", "linkmode"],
    categorie: 'Group',
    reaction: "🔗"
}, async (fanaai, njabuloai, commandeOptions) => {
    const { verifGroupe, verifAdmin, superUser, ms, isIOS } = commandeOptions;
    const lang = config.LANGUAGE || "en";
    attachLinkDelPollListener(njabuloai);

    const groupOnlyText = await translateText("This command is for group use only.", lang);
    const adminOnlyText = await translateText("Only group admins can use this command.", lang);

    if (!verifGroupe) return sendLinkMsg(njabuloai, fanaai, { title: `🔗 ${await translateText("LINK DELETION", lang)}`, body: `🚫 ${groupOnlyText}`, ms, isIOS, lang });
    if (!(verifAdmin || superUser)) return sendLinkMsg(njabuloai, fanaai, { title: `🔗 ${await translateText("LINK DELETION", lang)}`, body: `🚫 ${adminOnlyText}`, ms, isIOS, lang });

    const current = getGroupLinkSetting(fanaai);
    const onLabel = await translateText("🔗 Link On", lang);
    const offLabel = await translateText("🔕 Link Off", lang);
    const pollTitle = `🔗 *${await translateText("LINK DELETION", lang)}*\nCurrently: *${current === 'on' ? await translateText("ON", lang) : await translateText("OFF", lang)}*\n\n📌 ${await translateText("Vote to change:", lang)}`;

    try {
        const pollMsg = await njabuloai.sendMessage(fanaai, {
            poll: { name: pollTitle, values: [onLabel, offLabel], selectableCount: 1 }
        }, { quoted: ms });

        global.NJABULO_LINKDEL_POLLS.set(pollMsg.key.id, {
            chat: fanaai, onLabel, offLabel,
            pollMessage: pollMsg, pollKey: pollMsg.key,
            originalMsg: ms, isIOS,
            expires: Date.now() + 300000
        });

        setTimeout(() => {
            if (global.NJABULO_LINKDEL_POLLS.has(pollMsg.key.id)) global.NJABULO_LINKDEL_POLLS.delete(pollMsg.key.id);
        }, 300000);
    } catch (e) {
        console.error("[LINK-DEL] poll send error:", e.message);
    }
});

// ========== AUTO DELETE LINKS — NO KICK, NO @TAG ==========
async function handleLinkDeletion(message, njabuloai) {
    try {
        const remoteJid = message.key?.remoteJid;
        if (!remoteJid) return;
        if (!remoteJid.endsWith('@g.us')) return;

        const setting = getGroupLinkSetting(remoteJid);
        if (setting !== 'on') return;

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
            const warningText = await translateText("⚠️ Links are not allowed in this group. Your message has been deleted.", lang);

            // NO mentions (no @tag)
            await njabuloai.sendMessage(remoteJid, { text: warningText });

            console.log(`[LINK-DEL] Deleted link from ${sender} in ${remoteJid}`);
        }
    } catch (error) {
        console.error('[LINK-DEL] Error:', error);
    }
}

// ========== EXPORT FUNCTIONS ==========
module.exports = {
    handleLinkDeletion,
    getGroupLinkSetting,
    setGroupLinkSetting,
    containsLink,
    groupLinkSettings
};