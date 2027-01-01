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

// ================================================================
//   SHARED GLOBAL MAPS
// ================================================================
if (!global.NJABULO_LINKDEL_SETTINGS) global.NJABULO_LINKDEL_SETTINGS = new Map();
if (!global.NJABULO_LINKDEL_WARNS) global.NJABULO_LINKDEL_WARNS = new Map();
if (!global.NJABULO_LINKDEL_MODE_POLLS) global.NJABULO_LINKDEL_MODE_POLLS = new Map();
if (!global.NJABULO_LINKDEL_WARN_POLLS) global.NJABULO_LINKDEL_WARN_POLLS = new Map();
if (!global.NJABULO_LINKDEL_LISTENER_SOCKET) global.NJABULO_LINKDEL_LISTENER_SOCKET = null;

const groupLinkSettings = global.NJABULO_LINKDEL_SETTINGS;
const linkWarnCount = global.NJABULO_LINKDEL_WARNS;

function getGroupLinkSetting(groupId) {
    return groupLinkSettings.get(groupId) || 'off';
}
function setGroupLinkSetting(groupId, status) {
    groupLinkSettings.set(groupId, status);
}
function incrementLinkWarn(groupId, userId) {
    const key = `${groupId}_${userId}`;
    const n = (linkWarnCount.get(key) || 0) + 1;
    linkWarnCount.set(key, n);
    return n;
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
    return [{
        name: "cta_url",
        buttonParamsJson: JSON.stringify({
            display_text: await translateText("🌐 Channel", lang),
            id: "backup channel",
            url: config.GURL
        }),
    }];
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
        /(fb\.com\/[^\s]+)/gi,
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

// ========== JID HELPERS ==========
function normalizeJid(jid) {
    if (!jid) return "";
    const str = jid.toString();
    if (/:\d+@/gi.test(str)) {
        const d = baileys.jidDecode ? baileys.jidDecode(str) : null;
        return d?.user ? `${d.user}@${d.server}` : str.replace(/:\d+@/, "@");
    }
    return str;
}

function getJidCandidates(...jids) {
    const out = [];
    const seen = new Set();
    for (const j of jids) {
        if (!j) continue;
        const n = normalizeJid(j);
        if (n && !seen.has(n)) {
            seen.add(n);
            out.push(n);
        }
    }
    return out;
}

function findParticipant(metadata, target) {
    if (!metadata || !target) return null;
    const t = normalizeJid(target);
    return metadata.participants?.find(p => {
        const pid = normalizeJid(p.id);
        const pphone = p.phoneNumber ? normalizeJid(p.phoneNumber) : '';
        const plid = p.lid ? normalizeJid(p.lid) : '';
        return pid === t || pphone === t || plid === t;
    });
}

// ========== POLL HELPERS ==========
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

// ========== DM-SAFE VOTE DECRYPTION ==========
async function resolveVoteNames(pollUpdate, storedData, incomingMsg, njabuloai) {
    const pollUpdateBody = pollUpdate.vote || pollUpdate;
    const encPayload = pollUpdateBody.encPayload || pollUpdate.encPayload;
    const encIv = pollUpdateBody.encIv || pollUpdate.encIv;

    const pollCreationKey = pollUpdate.pollCreationMessageKey || storedData.pollKey;
    const pollMsgId = pollCreationKey?.id || storedData.pollKey?.id;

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
    if (typeof messageSecret === "string") messageSecret = Buffer.from(messageSecret, "base64");
    if (!messageSecret) return [];

    const optionNames = (pollContent?.options || []).map(o => o.optionName);

    const botJid = normalizeJid(njabuloai.user?.id);
    const botLid = normalizeJid(njabuloai.user?.lid || njabuloai.authState?.creds?.me?.lid);

    const creatorCandidates = getJidCandidates(
        pollCreationKey?.participant,
        storedData.pollKey?.participant,
        botJid,
        botLid,
        storedData.chat
    );

    const voterCandidates = getJidCandidates(
        incomingMsg?.key?.participant,
        incomingMsg?.key?.participantAlt,
        incomingMsg?.key?.remoteJid,
        incomingMsg?.key?.remoteJidAlt,
        incomingMsg?.senderPn,
        incomingMsg?.key?.senderPn,
        incomingMsg?.senderLid,
        incomingMsg?.key?.senderLid
    );

    let decrypted = null;
    outer:
    for (const creator of creatorCandidates) {
        for (const voter of voterCandidates) {
            if (typeof baileys.decryptPollVote === "function") {
                try {
                    const res = baileys.decryptPollVote(
                        { encPayload, encIv },
                        { pollCreatorJid: creator, pollMsgId, pollEncKey: messageSecret, voterJid: voter }
                    );
                    if (res && res.selectedOptions !== undefined) {
                        decrypted = res;
                        break outer;
                    }
                } catch (e) {}
            }
        }
    }

    if (!decrypted && typeof njabuloai.decryptPollVote === "function") {
        try { decrypted = await njabuloai.decryptPollVote(pollUpdate); } catch (e) {}
    }
    if (!decrypted || decrypted.selectedOptions === undefined) return [];

    const rawSelected = Array.isArray(decrypted.selectedOptions)
        ? decrypted.selectedOptions
        : [decrypted.selectedOptions];
    const selectedNorm = rawSelected.map(normalizeSelected).filter(x => x !== null);

    const hashedOptions = optionNames.map(name => ({ name, hash: hashOptionName(name) }));
    let matched = hashedOptions.filter(o => selectedNorm.includes(o.hash)).map(o => o.name);

    if (!matched.length) {
        const indices = selectedNorm.filter(x => typeof x === "number" && x >= 0 && x < optionNames.length);
        matched = indices.map(i => optionNames[i]).filter(Boolean);
    }
    return matched;
}

// ================================================================
//   POLL LISTENER — Mode poll + Action poll (Remove/Warn/Dismiss)
// ================================================================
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

                // ===== 1) MODE SELECTOR POLL =====
                if (global.NJABULO_LINKDEL_MODE_POLLS.has(pollKey.id)) {
                    const storedData = global.NJABULO_LINKDEL_MODE_POLLS.get(pollKey.id);
                    if (Date.now() > storedData.expires) {
                        global.NJABULO_LINKDEL_MODE_POLLS.delete(pollKey.id);
                        continue;
                    }

                    const selectedNames = await resolveVoteNames(pollUpdate, storedData, msg, njabuloai);
                    if (!selectedNames.length) continue;

                    const chosen = selectedNames[0];
                    let mode = null;
                    if (chosen === storedData.removeLabel) mode = 'delete';
                    else if (chosen === storedData.warnLabel) mode = 'warn';
                    else if (chosen === storedData.offLabel) mode = 'off';
                    else if (/remove|delete/i.test(chosen)) mode = 'delete';
                    else if (/warn/i.test(chosen)) mode = 'warn';
                    else if (/off/i.test(chosen)) mode = 'off';
                    if (!mode) continue;

                    setGroupLinkSetting(storedData.chat, mode);

                    for (const key of linkWarnCount.keys()) {
                        if (key.startsWith(storedData.chat)) linkWarnCount.delete(key);
                    }

                    global.NJABULO_LINKDEL_MODE_POLLS.delete(pollKey.id);

                    try { await njabuloai.sendMessage(storedData.chat, { react: { text: '📥', key: storedData.pollKey } }); } catch (e) {}

                    const lang = config.LANGUAGE || "en";
                    const confirmMsg = await translateText(`✅ Link deletion mode set to: *${mode.toUpperCase()}*`, lang);

                    await sendLinkMsg(njabuloai, storedData.chat, {
                        title: `🔗 ${await translateText("LINK DELETION", lang)}`,
                        body: confirmMsg,
                        ms: storedData.originalMsg,
                        isIOS: storedData.isIOS,
                        lang
                    });

                    try { await njabuloai.sendMessage(storedData.chat, { react: { text: '✅', key: storedData.pollKey } }); } catch (e) {}
                    console.log(`[LINK-DEL MODE POLL] applied mode=${mode}`);
                    continue;
                }

                // ===== 2) ACTION POLL (Remove / Warn / Dismiss) =====
                if (global.NJABULO_LINKDEL_WARN_POLLS.has(pollKey.id)) {
                    const stored = global.NJABULO_LINKDEL_WARN_POLLS.get(pollKey.id);
                    if (Date.now() > stored.expires) {
                        global.NJABULO_LINKDEL_WARN_POLLS.delete(pollKey.id);
                        continue;
                    }

                    const selectedNames = await resolveVoteNames(pollUpdate, stored, msg, njabuloai);
                    if (!selectedNames.length) continue;

                    const chosen = selectedNames[0];

                    // Only admins vote
                    const voterJid = normalizeJid(msg.key?.participant || msg.key?.remoteJid);
                    try {
                        const meta = await njabuloai.groupMetadata(stored.chat);
                        const voter = findParticipant(meta, voterJid);
                        if (!voter?.admin) {
                            await njabuloai.sendMessage(stored.chat, {
                                text: `🚫 ${await translateText("Only group admins can vote on this poll.", stored.lang)}`
                            }).catch(() => {});
                            continue;
                        }
                    } catch (e) {}

                    let action = null;
                    if (chosen === stored.labels.remove || /remove|kick/i.test(chosen)) action = 'remove';
                    else if (chosen === stored.labels.warn || /warn/i.test(chosen)) action = 'warn';
                    else if (chosen === stored.labels.dismiss || /dismiss|ignore/i.test(chosen)) action = 'dismiss';
                    if (!action) continue;

                    if (!stored.lastVotes) stored.lastVotes = new Map();
                    if (stored.lastVotes.get(voterJid) === action) continue;
                    stored.lastVotes.set(voterJid, action);

                    global.NJABULO_LINKDEL_WARN_POLLS.delete(pollKey.id);

                    try { await njabuloai.sendMessage(stored.chat, { react: { text: '📥', key: stored.pollKey } }); } catch (e) {}

                    const lang = stored.lang || config.LANGUAGE || "en";

                    if (action === 'remove') {
                        try {
                            const meta = await njabuloai.groupMetadata(stored.chat);
                            const p = findParticipant(meta, stored.offender);
                            const removeJid = p?.phoneNumber || p?.id || stored.offender;

                            await njabuloai.groupParticipantsUpdate(stored.chat, [removeJid], "remove");

                            await sendLinkMsg(njabuloai, stored.chat, {
                                title: `🚫 ${await translateText("USER REMOVED", lang)}`,
                                body: await translateText("User has been removed for posting links.", lang),
                                ms: stored.pollMessage,
                                isIOS: false,
                                lang
                            });
                        } catch (e) {
                            console.error('[LINK-DEL POLL] remove failed:', e.message);
                            await sendLinkMsg(njabuloai, stored.chat, {
                                title: `❌ ${await translateText("REMOVE FAILED", lang)}`,
                                body: e.message || String(e),
                                ms: stored.pollMessage,
                                isIOS: false,
                                lang
                            });
                        }
                    } else if (action === 'warn') {
                        await sendLinkMsg(njabuloai, stored.chat, {
                            title: `⚠️ ${await translateText("WARN KEPT", lang)}`,
                            body: await translateText(`User warning count stays at ${stored.warnCount}/3.`, lang),
                            ms: stored.pollMessage,
                            isIOS: false,
                            lang
                        });
                    } else {
                        await sendLinkMsg(njabuloai, stored.chat, {
                            title: `🔓 ${await translateText("DISMISSED", lang)}`,
                            body: await translateText("No further action taken.", lang),
                            ms: stored.pollMessage,
                            isIOS: false,
                            lang
                        });
                    }

                    try { await njabuloai.sendMessage(stored.chat, { react: { text: '✅', key: stored.pollKey } }); } catch (e) {}
                    console.log(`[LINK-DEL POLL] applied action=${action}`);
                    continue;
                }
            }
        } catch (err) {
            console.error("[LINK-DEL POLL] listener error:", err);
        }
    });
}

// ================================================================
//   DIRECT MODE COMMANDS
// ================================================================
const MODES = [
    { cmd: 'linkremove', aliases: ['linkon', 'linkdelete', 'antilinkremove'], mode: 'delete', reaction: '🗑️' },
    { cmd: 'linkwarn',   aliases: ['linkwarning'],                            mode: 'warn',   reaction: '⚠️' },
    { cmd: 'linkoff',    aliases: [],                                          mode: 'off',    reaction: '🔓' },
];

function registerMode(cfg) {
    fana({
        nomCom: cfg.cmd,
        aliases: cfg.aliases,
        categorie: 'Group',
        reaction: cfg.reaction
    }, async (fanaai, njabuloai, commandeOptions) => {
        const { verifGroupe, verifAdmin, superUser, ms, isIOS } = commandeOptions;
        const lang = config.LANGUAGE || "en";
        attachLinkDelPollListener(njabuloai);

        const groupOnlyText = await translateText("This command is for group use only.", lang);
        const adminOnlyText = await translateText("Only group admins can use this command.", lang);

        if (!verifGroupe) return sendLinkMsg(njabuloai, fanaai, {
            title: `${cfg.reaction} ${await translateText("LINK DELETION", lang)}`,
            body: `🚫 ${groupOnlyText}`, ms, isIOS, lang
        });
        if (!(verifAdmin || superUser)) return sendLinkMsg(njabuloai, fanaai, {
            title: `${cfg.reaction} ${await translateText("LINK DELETION", lang)}`,
            body: `🚫 ${adminOnlyText}`, ms, isIOS, lang
        });

        setGroupLinkSetting(fanaai, cfg.mode);

        for (const key of linkWarnCount.keys()) {
            if (key.startsWith(fanaai)) linkWarnCount.delete(key);
        }

        console.log(`[LINK-DEL] group=${fanaai} mode=${cfg.mode} (via .${cfg.cmd})`);

        const doneMsg = await translateText(`✅ Link deletion mode set to: *${cfg.mode.toUpperCase()}*`, lang);
        return sendLinkMsg(njabuloai, fanaai, {
            title: `${cfg.reaction} ${await translateText("LINK DELETION", lang)}`,
            body: doneMsg, ms, isIOS, lang
        });
    });
}

MODES.forEach(registerMode);

// ================================================================
//   🔗 .linkdel → POLL SELECTOR
// ================================================================
fana({
    nomCom: "linkdel",
    aliases: ["linkmode", "linkdeletion"],
    categorie: 'Group',
    reaction: "🔗"
}, async (fanaai, njabuloai, commandeOptions) => {
    const { verifGroupe, verifAdmin, superUser, ms, isIOS } = commandeOptions;
    const lang = config.LANGUAGE || "en";
    attachLinkDelPollListener(njabuloai);

    const groupOnlyText = await translateText("This command is for group use only.", lang);
    const adminOnlyText = await translateText("Only group admins can use this command.", lang);

    if (!verifGroupe) return sendLinkMsg(njabuloai, fanaai, {
        title: `🔗 ${await translateText("LINK DELETION", lang)}`,
        body: `🚫 ${groupOnlyText}`, ms, isIOS, lang
    });
    if (!(verifAdmin || superUser)) return sendLinkMsg(njabuloai, fanaai, {
        title: `🔗 ${await translateText("LINK DELETION", lang)}`,
        body: `🚫 ${adminOnlyText}`, ms, isIOS, lang
    });

    const current = getGroupLinkSetting(fanaai);
    const removeLabel = await translateText("🗑️ Remove Links", lang);
    const warnLabel = await translateText("⚠️ Warn Links", lang);
    const offLabel = await translateText("🔓 Off", lang);

    const pollTitle =
        `🔗 *${await translateText("LINK DELETION", lang)}*\n` +
        `Currently: *${current.toUpperCase()}*\n\n` +
        `📌 ${await translateText("Vote to change mode:", lang)}`;

    try {
        const pollMsg = await njabuloai.sendMessage(fanaai, {
            poll: {
                name: pollTitle,
                values: [removeLabel, warnLabel, offLabel],
                selectableCount: 1
            }
        }, { quoted: ms });

        global.NJABULO_LINKDEL_MODE_POLLS.set(pollMsg.key.id, {
            chat: fanaai,
            removeLabel, warnLabel, offLabel,
            pollMessage: pollMsg, pollKey: pollMsg.key,
            originalMsg: ms, isIOS,
            expires: Date.now() + 300000
        });

        setTimeout(() => {
            if (global.NJABULO_LINKDEL_MODE_POLLS.has(pollMsg.key.id)) {
                global.NJABULO_LINKDEL_MODE_POLLS.delete(pollMsg.key.id);
            }
        }, 300000);
    } catch (e) {
        console.error("[LINK-DEL] poll send error:", e.message);
    }
});

// ================================================================
//   AUTO HANDLER — DELETE + POLL IN BOTH MODES
// ================================================================
async function handleLinkDeletion(message, njabuloai) {
    try {
        const remoteJid = message.key?.remoteJid;
        if (!remoteJid || !remoteJid.endsWith('@g.us')) return;

        attachLinkDelPollListener(njabuloai);

        if (message.key?.fromMe) return;
        if (message.message?.pollUpdateMessage) return;
        if (message.message?.protocolMessage) return;

        const setting = getGroupLinkSetting(remoteJid);
        if (setting === 'off') return;

        let text = '';
        if (message.message?.conversation) text = message.message.conversation;
        else if (message.message?.extendedTextMessage?.text) text = message.message.extendedTextMessage.text;
        else if (message.message?.imageMessage?.caption) text = message.message.imageMessage.caption;
        else if (message.message?.videoMessage?.caption) text = message.message.videoMessage.caption;
        else if (message.message?.documentMessage?.caption) text = message.message.documentMessage.caption;

        if (!text) return;
        if (!containsLink(text)) return;

        const groupMetadata = await njabuloai.groupMetadata(remoteJid);
        const sender = message.key?.participant || message.key?.remoteJid;
        const participant = findParticipant(groupMetadata, sender);
        const isAdmin = !!participant?.admin;

        console.log(`[LINK-DEL] 🔗 Link detected in ${remoteJid} from ${sender} isAdmin=${isAdmin} setting=${setting}`);

        if (isAdmin) return;

        // ===== DELETE MESSAGE =====
        try {
            await njabuloai.sendMessage(remoteJid, {
                delete: {
                    remoteJid: remoteJid,
                    fromMe: false,
                    id: message.key.id,
                    participant: message.key.participant
                }
            });
            console.log(`[LINK-DEL] ✅ Deleted message ${message.key.id}`);
        } catch (delErr) {
            console.error(`[LINK-DEL] ❌ Delete failed:`, delErr.message);
        }

        const lang = config.LANGUAGE || "en";

        // ===== BOTH delete AND warn modes send poll =====
        let warnCount = 0;
        let warningText;

        if (setting === 'warn') {
            warnCount = incrementLinkWarn(remoteJid, sender);
            warningText = await translateText(
                `⚠️ Links are not allowed in this group. Your message has been deleted. Warning ${warnCount}/3.`,
                lang
            );
        } else {
            // setting === 'delete'
            warningText = await translateText(
                `⚠️ Links are not allowed in this group. Your message has been deleted.`,
                lang
            );
        }

        const removeLbl = await translateText("👢 Remove User", lang);
        const warnLbl = await translateText("⚠️ Warn Only", lang);
        const dismissLbl = await translateText("🔓 Dismiss", lang);

        try {
            const pollMsg = await njabuloai.sendMessage(remoteJid, {
                poll: {
                    name: warningText,
                    values: [removeLbl, warnLbl, dismissLbl],
                    selectableCount: 1
                }
            });

            global.NJABULO_LINKDEL_WARN_POLLS.set(pollMsg.key.id, {
                chat: remoteJid,
                offender: sender,
                warnCount,
                mode: setting,
                lang,
                labels: {
                    remove: removeLbl,
                    warn: warnLbl,
                    dismiss: dismissLbl
                },
                pollMessage: pollMsg,
                pollKey: pollMsg.key,
                lastVotes: new Map(),
                expires: Date.now() + 300000
            });

            setTimeout(() => {
                if (global.NJABULO_LINKDEL_WARN_POLLS.has(pollMsg.key.id)) {
                    global.NJABULO_LINKDEL_WARN_POLLS.delete(pollMsg.key.id);
                }
            }, 300000);
        } catch (e) {
            console.error('[LINK-DEL] poll failed:', e.message);
            await njabuloai.sendMessage(remoteJid, { text: warningText }).catch(() => {});
        }

        console.log(`[LINK-DEL] Poll sent for ${sender} in ${remoteJid} (mode=${setting})`);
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
    groupLinkSettings,
    linkWarnCount,
    incrementLinkWarn,
    attachLinkDelPollListener
};
