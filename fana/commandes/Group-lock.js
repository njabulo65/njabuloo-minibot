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

// ========== SEND GROUP MSG (ANDROID) ==========
async function sendGroupMsg(njabuloai, fanaai, { header, body, buttons, ms }) {
    return await njabuloai.sendMessage(fanaai, {
        interactiveMessage: {
            image: { url: getRandomImage() },
            header: header,
            body: { text: body },
            buttons: buttons,
            headerType: 1
        }
    }, { quoted: ms }).catch(() => {});
}

// ================================================================
//   🗳️ POLL STATE
// ================================================================
if (!global.NJABULO_GROUP_POLLS) global.NJABULO_GROUP_POLLS = new Map();
if (!global.NJABULO_GROUP_POLL_SOCKET) global.NJABULO_GROUP_POLL_SOCKET = null;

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

// ========== MODE DETECTION (robust for translations) ==========
function detectPollMode(chosen, labels) {
    if (!chosen) return null;
    if (chosen === labels.unlock) return 'unlock';
    if (chosen === labels.lock) return 'lock';
    if (chosen === labels.close) return 'close';
    if (chosen === labels.open) return 'open';

    const c = String(chosen).toLowerCase();
    if (c.includes('unlock')) return 'unlock';
    if (c.includes('close')) return 'close';
    if (c.includes('lock')) return 'lock';
    if (c.includes('open')) return 'open';
    return null;
}

// ========== MODE CONFIG (unique text for each mode) ==========
const MODE_CONFIG = {
    open: {
        action: 'not_announcement',
        headerKey: '🔓 GROUP OPEN',
        doneText: 'Group opened. Everyone can send messages now.',
    },
    unlock: {
        action: 'not_announcement',
        headerKey: '🔓 GROUP UNLOCK',
        doneText: 'Group unlocked. Everyone can send messages now.',
    },
    close: {
        action: 'announcement',
        headerKey: '🔒 GROUP CLOSE',
        doneText: 'Group closed. Only admins can send messages now.',
    },
    lock: {
        action: 'announcement',
        headerKey: '🔐 GROUP LOCK',
        doneText: 'Group locked. Only admins can send messages now.',
    },
};

// ================================================================
//   🎧 POLL VOTE LISTENER
// ================================================================
function attachGroupPollListener(njabuloai) {
    if (global.NJABULO_GROUP_POLL_SOCKET === njabuloai) return;
    global.NJABULO_GROUP_POLL_SOCKET = njabuloai;
    console.log("✅ Group poll listener attached");

    njabuloai.ev.on('messages.upsert', async (update) => {
        try {
            for (const msg of (update.messages || [])) {
                if (!msg.message?.pollUpdateMessage) continue;

                const pollUpdate = msg.message.pollUpdateMessage;
                const pollKey = pollUpdate.pollCreationMessageKey;
                if (!pollKey?.id) continue;

                const storedData = global.NJABULO_GROUP_POLLS.get(pollKey.id);
                if (!storedData) continue;

                if (Date.now() > storedData.expires) {
                    global.NJABULO_GROUP_POLLS.delete(pollKey.id);
                    continue;
                }

                const selectedNames = await resolveVoteNames(pollUpdate, storedData, msg, njabuloai);
                if (!selectedNames.length) continue;

                const chosen = selectedNames[0];
                const mode = detectPollMode(chosen, storedData.labels);
                if (!mode) continue;

                // Only admins can vote
                try {
                    const voterJid = normalizeJid(msg.key?.participant || msg.key?.remoteJid);
                    const meta = await njabuloai.groupMetadata(storedData.chat);
                    const p = meta.participants?.find(x => normalizeJid(x.id) === voterJid);
                    if (!p?.admin) {
                        await njabuloai.sendMessage(storedData.chat, {
                            text: `🚫 Only group admins can vote on this poll.`
                        }, { quoted: storedData.originalMsg }).catch(() => {});
                        continue;
                    }
                } catch (e) {}

                global.NJABULO_GROUP_POLLS.delete(pollKey.id);

                try {
                    await njabuloai.sendMessage(storedData.chat, {
                        react: { text: '📥', key: storedData.pollKey }
                    });
                } catch (e) {}

                const lang = config.LANGUAGE || "en";
                const cfg = MODE_CONFIG[mode];

                let bodyText = "";
                try {
                    await njabuloai.groupSettingUpdate(storedData.chat, cfg.action);
                    bodyText = `✅ ${await translateText(cfg.doneText, lang)}`;
                } catch (e) {
                    bodyText = `❌ ${await translateText("Failed:", lang)} ${e.message || e}`;
                }

                const headerText = `🗳️ ${await translateText(cfg.headerKey, lang)}`;

                await sendGroupMsg(njabuloai, storedData.chat, {
                    header: headerText,
                    body: bodyText,
                    buttons: await getButtons(lang),
                    ms: storedData.originalMsg
                });

                try {
                    await njabuloai.sendMessage(storedData.chat, {
                        react: { text: '✅', key: storedData.pollKey }
                    });
                } catch (e) {}

                console.log(`[GROUP POLL] applied mode=${mode}`);
            }
        } catch (err) {
            console.error('[GROUP POLL] listener error:', err);
        }
    });
}

// ================================================================
//   DIRECT COMMANDS (same texts as poll)
// ================================================================
async function runGroupMode(fanaai, njabuloai, commandeOptions, modeKey, aliasesUsed = []) {
    const { verifGroupe, verifAdmin, superUser, ms } = commandeOptions;
    const lang = config.LANGUAGE || "en";
    const cfg = MODE_CONFIG[modeKey];

    const groupOnlyText = await translateText("This command is for group use only.", lang);
    const adminOnlyText = await translateText("Sorry, only group admins can use this command.", lang);

    const buttons = await getButtons(lang);

    if (!verifGroupe) {
        return await sendGroupMsg(njabuloai, fanaai, {
            header: `🗳️ ${await translateText(cfg.headerKey, lang)}`,
            body: `🚫 ${groupOnlyText}`,
            buttons,
            ms
        });
    }

    if (!(verifAdmin || superUser)) {
        return await sendGroupMsg(njabuloai, fanaai, {
            header: `🗳️ ${await translateText(cfg.headerKey, lang)}`,
            body: `🚫 ${adminOnlyText}`,
            buttons,
            ms
        });
    }

    try {
        await njabuloai.groupSettingUpdate(fanaai, cfg.action);
        return await sendGroupMsg(njabuloai, fanaai, {
            header: `🗳️ ${await translateText(cfg.headerKey, lang)}`,
            body: `✅ ${await translateText(cfg.doneText, lang)}`,
            buttons,
            ms
        });
    } catch (e) {
        return await sendGroupMsg(njabuloai, fanaai, {
            header: `🗳️ ${await translateText(cfg.headerKey, lang)}`,
            body: `❌ ${await translateText("Failed:", lang)} ${e.message || e}`,
            buttons,
            ms
        });
    }
}

fana({
    nomCom: 'open',
    aliases: ['groupopen'],
    categorie: 'Group',
    reaction: '🔓'
}, async (fanaai, njabuloai, o) => runGroupMode(fanaai, njabuloai, o, 'open'));

fana({
    nomCom: 'unlock',
    aliases: ['groupunlock'],
    categorie: 'Group',
    reaction: '🔓'
}, async (fanaai, njabuloai, o) => runGroupMode(fanaai, njabuloai, o, 'unlock'));

fana({
    nomCom: 'close',
    aliases: ['groupclose'],
    categorie: 'Group',
    reaction: '🔒'
}, async (fanaai, njabuloai, o) => runGroupMode(fanaai, njabuloai, o, 'close'));

fana({
    nomCom: 'lock',
    aliases: ['grouplock'],
    categorie: 'Group',
    reaction: '🔐'
}, async (fanaai, njabuloai, o) => runGroupMode(fanaai, njabuloai, o, 'lock'));

// ================================================================
//   🗳️ POLL COMMAND: .grouppoll
// ================================================================
fana({
    nomCom: 'grouppoll',
    aliases: ['groupmode', 'gpoll', 'groupcontrol', 'chatcontrol'],
    categorie: 'Group',
    reaction: '🗳️'
}, async (fanaai, njabuloai, commandeOptions) => {
    const { verifGroupe, verifAdmin, superUser, ms } = commandeOptions;
    const lang = config.LANGUAGE || "en";
    attachGroupPollListener(njabuloai);

    const groupOnlyText = await translateText("This command is for group use only.", lang);
    const adminOnlyText = await translateText("Only group admins can use this command.", lang);

    if (!verifGroupe) {
        return await sendGroupMsg(njabuloai, fanaai, {
            header: `🗳️ GROUP POLL`, body: `🚫 ${groupOnlyText}`, buttons: await getButtons(lang), ms
        });
    }
    if (!(verifAdmin || superUser)) {
        return await sendGroupMsg(njabuloai, fanaai, {
            header: `🗳️ GROUP POLL`, body: `🚫 ${adminOnlyText}`, buttons: await getButtons(lang), ms
        });
    }

    let currentMode = "unknown";
    try {
        const meta = await njabuloai.groupMetadata(fanaai);
        currentMode = meta.announce ? "CLOSED / LOCKED" : "OPEN / UNLOCKED";
    } catch (e) {}

    const openLabel   = await translateText("🔓 Open Group", lang);
    const closeLabel  = await translateText("🔒 Close Group", lang);
    const lockLabel   = await translateText("🔐 Lock Group", lang);
    const unlockLabel = await translateText("🔓 Unlock Group", lang);

    const pollName =
        `🗳️ *${await translateText("GROUP CONTROL", lang)}*\n` +
        `📌 ${await translateText("Current status:", lang)} *${currentMode}*\n\n` +
        `_${await translateText("Vote to change:", lang)}_`;

    try {
        const pollMsg = await njabuloai.sendMessage(fanaai, {
            poll: {
                name: pollName,
                values: [openLabel, closeLabel, lockLabel, unlockLabel],
                selectableCount: 1
            }
        }, { quoted: ms });

        global.NJABULO_GROUP_POLLS.set(pollMsg.key.id, {
            chat: fanaai,
            labels: {
                open: openLabel,
                close: closeLabel,
                lock: lockLabel,
                unlock: unlockLabel
            },
            pollMessage: pollMsg,
            pollKey: pollMsg.key,
            originalMsg: ms,
            expires: Date.now() + 300000
        });

        setTimeout(() => {
            if (global.NJABULO_GROUP_POLLS.has(pollMsg.key.id)) {
                global.NJABULO_GROUP_POLLS.delete(pollMsg.key.id);
            }
        }, 300000);

        console.log(`[GROUP POLL] Sent: ${pollMsg.key.id}`);
    } catch (e) {
        console.error("[GROUP POLL] send error:", e.message);
        await sendGroupMsg(njabuloai, fanaai, {
            header: `🗳️ GROUP POLL`,
            body: `❌ ${e.message}`,
            buttons: await getButtons(lang),
            ms
        });
    }
});
