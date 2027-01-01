const { exec } = require("child_process");
const { fana } = require("../njabulo/fana");
const { Sticker, StickerTypes } = require("wa-sticker-formatter");
const { ajouterOuMettreAJourJid, mettreAJourAction, verifierEtatJid } = require('../bdd/antilien');
const { atbajouterOuMettreAJourJid, atbverifierEtatJid } = require('../bdd/antibot');
const { search, download } = require('aptoide-scraper');
const fs = require('fs-extra');
const conf = require("../set");
const { default: axios } = require("axios");
const crypto = require("crypto");
const baileys = require("@whiskeysockets/baileys");
const { getBinaryNodeChild, getBinaryNodeChildren } = baileys['default'] || baileys;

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

// ========== TRANSLATED BUTTON FUNCTION ==========
async function getTranslatedButton() {
    const lang = conf.LANGUAGE || "en";
    return await translateText("bot Channel", lang);
}

// ── Random image list ─────────────────────────────────────────────
const njabulox = [
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg4.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg5.png",
];
const getRandomImage = () => njabulox[Math.floor(Math.random() * njabulox.length)];

// ── Base button definition (ANDROID) ────────────────────────────────────────
async function getButtons() {
    const waChannel = await getTranslatedButton();
    return [
        {
            name: "cta_url",
            buttonParamsJson: JSON.stringify({
                display_text: waChannel,
                id: "backup channel",
                url: conf.GURL,
            }),
        },
    ];
}

// ── Helper that sends an interactive message with buttons ─────
async function sendFormattedMessage(njabuloai, fanaai, text, ms, body = "") {
    const buttons = await getButtons();
    const interactive = {
        image: { url: getRandomImage() },
        header: text,
        buttons,
        headerType: 1
    };
    if (body) interactive.body = { text: body };

    await njabuloai.sendMessage(
        fanaai,
        { interactiveMessage: interactive },
        { quoted: ms }
    ).catch(() => {});
}

// ========== NORMALIZE JID ==========
function normalizeJid(jid) {
    if (!jid) return '';
    const s = jid.toString();
    if (/:\d+@/gi.test(s)) {
        const decode = baileys.jidDecode ? baileys.jidDecode(s) : null;
        if (decode?.user && decode?.server) return `${decode.user}@${decode.server}`;
        return s.replace(/:\d+@/, '@');
    }
    return s;
}

// ================================================================
//   🗳️ LINK / INFO POLL STATE
// ================================================================
if (!global.NJABULO_LINK_POLLS) global.NJABULO_LINK_POLLS = new Map();
if (!global.NJABULO_LINK_POLL_SOCKET) global.NJABULO_LINK_POLL_SOCKET = null;

function hashOptionName(name) {
    return crypto.createHash('sha256').update(String(name), 'utf8').digest('base64');
}

function normalizeSelected(v) {
    if (v == null) return null;
    if (typeof v === 'string') return v;
    if (Buffer.isBuffer(v) || v instanceof Uint8Array) return Buffer.from(v).toString('base64');
    if (typeof v === 'number') return v;
    if (typeof v === 'object') {
        if (v.type === 'Buffer' && Array.isArray(v.data)) return Buffer.from(v.data).toString('base64');
        if (v.value != null) return normalizeSelected(v.value);
        if (v[0] != null && typeof v[0] === 'number') return Buffer.from(v).toString('base64');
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
    let messageSecret =
        storedMsg?.messageContextInfo?.messageSecret ||
        storedData.pollMessage?.messageContextInfo?.messageSecret;

    const pollContent =
        storedMsg?.pollCreationMessageV3 ||
        storedMsg?.pollCreationMessageV2 ||
        storedMsg?.pollCreationMessage ||
        storedData.pollMessage?.pollCreationMessageV3 ||
        storedData.pollMessage?.pollCreationMessageV2 ||
        storedData.pollMessage?.pollCreationMessage;

    if (!messageSecret && pollContent?.messageContextInfo?.messageSecret) {
        messageSecret = pollContent.messageContextInfo.messageSecret;
    }
    if (typeof messageSecret === 'string') messageSecret = Buffer.from(messageSecret, 'base64');
    if (!messageSecret) return [];

    const optionNames = (pollContent?.options || []).map(o => o.optionName);
    let pollCreatorJid =
        pollCreationKey?.participant ||
        (pollCreationKey?.fromMe
            ? (njabuloai.user?.id || storedData.chat)
            : (pollCreationKey?.remoteJid || storedData.chat));
    pollCreatorJid = normalizeJid(pollCreatorJid);
    const voterJid = normalizeJid(incomingMsg?.key?.participant || incomingMsg?.key?.remoteJid);

    let decrypted = null;
    if (typeof baileys.decryptPollVote === 'function') {
        try {
            decrypted = baileys.decryptPollVote(
                { encPayload, encIv },
                { pollCreatorJid, pollMsgId, pollEncKey: messageSecret, voterJid }
            );
        } catch (e) {}
    }
    if (!decrypted && typeof njabuloai.decryptPollVote === 'function') {
        try { decrypted = await njabuloai.decryptPollVote(pollUpdate); } catch (e) {}
    }
    if (!decrypted) return [];

    const rawSelected = Array.isArray(decrypted.selectedOptions)
        ? decrypted.selectedOptions
        : [decrypted.selectedOptions];
    const selectedNorm = rawSelected.map(normalizeSelected).filter(x => x !== null);

    const hashedOptions = optionNames.map(name => ({ name, hash: hashOptionName(name) }));
    let matched = hashedOptions.filter(o => selectedNorm.includes(o.hash)).map(o => o.name);

    if (!matched.length) {
        const indices = selectedNorm.filter(
            x => typeof x === 'number' && x >= 0 && x < optionNames.length
        );
        matched = indices.map(i => optionNames[i]).filter(Boolean);
    }
    return matched;
}

// ========== DETECT LINK/INFO CHOICE ==========
function detectLinkChoice(chosen, labels) {
    if (!chosen) return null;
    if (chosen === labels.link) return 'link';
    if (chosen === labels.info) return 'info';

    const c = String(chosen).toLowerCase();
    if (c.includes('link') || c.includes('invite')) return 'link';
    if (c.includes('info')) return 'info';
    return null;
}

// ========== BUILD GROUP INFO TEXT ==========
async function buildGroupInfo(njabuloai, groupJid, lang) {
    const meta = await njabuloai.groupMetadata(groupJid);
    const participants = meta.participants || [];
    const admins = participants.filter(p => p.admin);
    const ownerJid = meta.owner ? normalizeJid(meta.owner) : null;

    const subject = meta.subject || await translateText("Unnamed Group", lang);
    const desc = meta.desc || await translateText("No description", lang);
    const memberCount = participants.length;
    const adminCount = admins.length;
    const created = meta.creation
        ? new Date(meta.creation * 1000).toISOString().split('T')[0]
        : await translateText("Unknown", lang);

    const ownerText = ownerJid
        ? `@${ownerJid.split('@')[0]}`
        : await translateText("Unknown", lang);

    const adminList = admins.length
        ? admins.map(p => `@${normalizeJid(p.id).split('@')[0]}`).join(", ")
        : await translateText("No admins", lang);

    const infoText =
        `📌 *${await translateText("Name:", lang)}* ${subject}\n\n` +
        `📝 *${await translateText("Description:", lang)}*\n${desc}\n\n` +
        `👑 *${await translateText("Owner:", lang)}* ${ownerText}\n` +
        `👥 *${await translateText("Members:", lang)}* ${memberCount}\n` +
        `🛡️ *${await translateText("Admins:", lang)}* ${adminCount}\n` +
        `👤 *${await translateText("Admin list:", lang)}* ${adminList}\n` +
        `📅 *${await translateText("Created:", lang)}* ${created}`;

    const mentions = [ownerJid, ...admins.map(p => normalizeJid(p.id))].filter(Boolean);

    return { infoText, mentions };
}

// ========== ATTACH POLL LISTENER ==========
function attachLinkPollListener(njabuloai) {
    if (global.NJABULO_LINK_POLL_SOCKET === njabuloai) return;
    global.NJABULO_LINK_POLL_SOCKET = njabuloai;
    console.log("✅ Link/Info poll listener attached");

    njabuloai.ev.on('messages.upsert', async (update) => {
        try {
            for (const msg of (update.messages || [])) {
                if (!msg.message?.pollUpdateMessage) continue;

                const pollUpdate = msg.message.pollUpdateMessage;
                const pollKey = pollUpdate.pollCreationMessageKey;
                if (!pollKey?.id) continue;

                const storedData = global.NJABULO_LINK_POLLS.get(pollKey.id);
                if (!storedData) continue;

                if (Date.now() > storedData.expires) {
                    global.NJABULO_LINK_POLLS.delete(pollKey.id);
                    continue;
                }

                const selectedNames = await resolveVoteNames(pollUpdate, storedData, msg, njabuloai);
                if (!selectedNames.length) continue;

                const chosen = selectedNames[0];
                const mode = detectLinkChoice(chosen, storedData.labels);
                if (!mode) continue;

                global.NJABULO_LINK_POLLS.delete(pollKey.id);

                const lang = conf.LANGUAGE || "en";

                try {
                    await njabuloai.sendMessage(storedData.chat, {
                        react: { text: '📥', key: storedData.pollKey }
                    });
                } catch (e) {}

                if (mode === 'link') {
                    try {
                        const inviteCode = await njabuloai.groupInviteCode(storedData.chat);
                        const header = `🔗 ${await translateText("GROUP LINK", lang)}`;
                        const body = `https://chat.whatsapp.com/${inviteCode}`;
                        await sendFormattedMessage(njabuloai, storedData.chat, header, storedData.originalMsg, body);
                    } catch (e) {
                        await sendFormattedMessage(
                            njabuloai,
                            storedData.chat,
                            `❌ ${await translateText("Failed to get group link.", lang)}`,
                            storedData.originalMsg,
                            e.message || String(e)
                        );
                    }
                } else {
                    try {
                        const { infoText, mentions } = await buildGroupInfo(njabuloai, storedData.chat, lang);
                        const header = `ℹ️ ${await translateText("GROUP INFO", lang)}`;
                        const buttons = await getButtons();
                        await njabuloai.sendMessage(storedData.chat, {
                            interactiveMessage: {
                                image: { url: getRandomImage() },
                                header: header,
                                body: { text: infoText },
                                buttons,
                                headerType: 1
                            }
                        }, { quoted: storedData.originalMsg, mentions }).catch(() => {});
                    } catch (e) {
                        await sendFormattedMessage(
                            njabuloai,
                            storedData.chat,
                            `❌ ${await translateText("Failed to get group info.", lang)}`,
                            storedData.originalMsg,
                            e.message || String(e)
                        );
                    }
                }

                try {
                    await njabuloai.sendMessage(storedData.chat, {
                        react: { text: '✅', key: storedData.pollKey }
                    });
                } catch (e) {}

                console.log(`[LINK POLL] applied mode=${mode}`);
            }
        } catch (err) {
            console.error('[LINK POLL] listener error:', err);
        }
    });
}

// ================================================================
//   🗳️ .invite / .link  →  SENDS POLL DIRECTLY
// ================================================================
fana({
    nomCom: 'invite',
    aliases: ['link', 'grouplink', 'linkpoll', 'infopoll', 'groupmenu'],
    categorie: 'Group',
    reaction: '🪄'
}, async (fanaai, njabuloai, commandeOptions) => {
    const { verifGroupe, ms } = commandeOptions;
    const lang = conf.LANGUAGE || "en";
    attachLinkPollListener(njabuloai);

    const groupsOnly = await translateText("❌ This command works in groups only!", lang);

    if (!verifGroupe) {
        return await sendFormattedMessage(njabuloai, fanaai, groupsOnly, ms);
    }

    const linkLabel = await translateText("🔗 Vote Group Link", lang);
    const infoLabel = await translateText("ℹ️ Vote Group Info", lang);

    const pollName =
        `🗳️ *${await translateText("GROUP LINK / INFO", lang)}*\n\n` +
        `_${await translateText("Vote what you want:", lang)}_`;

    try {
        const pollMsg = await njabuloai.sendMessage(fanaai, {
            poll: {
                name: pollName,
                values: [linkLabel, infoLabel],
                selectableCount: 1
            }
        }, { quoted: ms });

        global.NJABULO_LINK_POLLS.set(pollMsg.key.id, {
            chat: fanaai,
            lang,
            labels: { link: linkLabel, info: infoLabel },
            pollMessage: pollMsg,
            pollKey: pollMsg.key,
            originalMsg: ms,
            expires: Date.now() + 300000
        });

        setTimeout(() => {
            if (global.NJABULO_LINK_POLLS.has(pollMsg.key.id)) {
                global.NJABULO_LINK_POLLS.delete(pollMsg.key.id);
            }
        }, 300000);

        console.log(`[LINK POLL] Sent: ${pollMsg.key.id}`);
    } catch (e) {
        console.error("[LINK POLL] send error:", e.message);
        await sendFormattedMessage(njabuloai, fanaai, `❌ ${e.message}`, ms);
    }
});
