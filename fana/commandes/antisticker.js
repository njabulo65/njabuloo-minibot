const { fana } = require("../njabulo/fana");
const config = require("../set");
const axios = require("axios");
const crypto = require("crypto");
const baileys = require("@whiskeysockets/baileys");

// ========== TRANSLATE ==========
let translateText = async (text, targetLang) => {
    try {
        if (!targetLang || targetLang === "en") return text;
        try {
            const { translate } = require("@vitalets/google-translate-api");
            const result = await translate(text, { to: targetLang });
            return result.text;
        } catch {
            const response = await axios.get(
                `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|${targetLang}`,
                { timeout: 5000 }
            );
            return response.data?.responseData?.translatedText || text;
        }
    } catch {
        return text;
    }
};

// ================================================================
//   SHARED GLOBAL MAPS
// ================================================================
if (!global.NJABULO_ANTISTICKER_SETTINGS) global.NJABULO_ANTISTICKER_SETTINGS = new Map();
if (!global.NJABULO_ANTISTICKER_WARNS) global.NJABULO_ANTISTICKER_WARNS = new Map();
if (!global.NJABULO_ANTISTICKER_MODE_POLLS) global.NJABULO_ANTISTICKER_MODE_POLLS = new Map();
if (!global.NJABULO_ANTISTICKER_WARN_POLLS) global.NJABULO_ANTISTICKER_WARN_POLLS = new Map();
if (!global.NJABULO_ANTISTICKER_LISTENER_SOCKET) global.NJABULO_ANTISTICKER_LISTENER_SOCKET = null;

const groupStickerSettings = global.NJABULO_ANTISTICKER_SETTINGS;
const stickerWarnCount = global.NJABULO_ANTISTICKER_WARNS;

function getGroupStickerSetting(groupId) {
    return groupStickerSettings.get(groupId) || "off";
}
function setGroupStickerSetting(groupId, status) {
    groupStickerSettings.set(groupId, status);
}
function incrementStickerWarn(groupId, userId) {
    const key = `${groupId}_${userId}`;
    const n = (stickerWarnCount.get(key) || 0) + 1;
    stickerWarnCount.set(key, n);
    return n;
}
function resetStickerWarns(groupId) {
    let count = 0;
    for (const key of stickerWarnCount.keys()) {
        if (key.startsWith(groupId)) {
            stickerWarnCount.delete(key);
            count++;
        }
    }
    return count;
}

// ========== RANDOM IMAGE + CHANNEL BUTTON ==========
const njabulox = [
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg4.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg5.png",
];
const getRandomImage = () => njabulox[Math.floor(Math.random() * njabulox.length)];

const CHANNEL_URL =
    config.GURL || "https://whatsapp.com/channel/0029VbAckOZ7tkj92um4KN3u";

async function getButtons(lang) {
    return [{
        name: "cta_url",
        buttonParamsJson: JSON.stringify({
            display_text: await translateText("🌐 Channel", lang),
            id: "backup channel",
            url: CHANNEL_URL,
        }),
    }];
}

async function sendStickerMsg(njabuloai, chat, { title, body, ms, isIOS, lang }) {
    const image = getRandomImage();

    if (!isIOS) {
        return await njabuloai.sendMessage(chat, {
            interactiveMessage: {
                image: { url: image },
                header: title,
                body: { text: body },
                buttons: await getButtons(lang),
                headerType: 1,
            },
        }, { quoted: ms }).catch(() => {});
    }

    const channelLabel = await translateText("🌐 Channel", lang);
    return await njabuloai.sendMessage(chat, {
        image: { url: image },
        caption: `${title}\n\n${body}\n\n🔗 *${channelLabel}:* ${CHANNEL_URL}`,
    }, { quoted: ms }).catch(() => {});
}

// ========== JID HELPERS ==========
function normalizeJid(jid) {
    if (!jid) return "";
    const s = jid.toString();
    if (/:\d+@/gi.test(s)) {
        const d = baileys.jidDecode ? baileys.jidDecode(s) : null;
        return d?.user ? `${d.user}@${d.server}` : s.replace(/:\d+@/, "@");
    }
    return s;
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
        const pphone = p.phoneNumber ? normalizeJid(p.phoneNumber) : "";
        const plid = p.lid ? normalizeJid(p.lid) : "";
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
    if (Buffer.isBuffer(v) || v instanceof Uint8Array)
        return Buffer.from(v).toString("base64");
    if (typeof v === "number") return v;
    if (typeof v === "object") {
        if (v.type === "Buffer" && Array.isArray(v.data))
            return Buffer.from(v.data).toString("base64");
        if (v.value != null) return normalizeSelected(v.value);
        if (v[0] != null && typeof v[0] === "number")
            return Buffer.from(v).toString("base64");
    }
    return null;
}

async function resolveVoteNames(pollUpdate, storedData, incomingMsg, sock) {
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

    if (!messageSecret && pollContent?.messageContextInfo?.messageSecret)
        messageSecret = pollContent.messageContextInfo.messageSecret;
    if (typeof messageSecret === "string")
        messageSecret = Buffer.from(messageSecret, "base64");
    if (!messageSecret) return [];

    const optionNames = (pollContent?.options || []).map(o => o.optionName);

    const botJid = normalizeJid(sock.user?.id);
    const botLid = normalizeJid(
        sock.user?.lid || sock.authState?.creds?.me?.lid
    );

    const creators = getJidCandidates(
        pollCreationKey?.participant,
        storedData.pollKey?.participant,
        botJid,
        botLid,
        storedData.chat
    );
    const voters = getJidCandidates(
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
    for (const c of creators) {
        for (const v of voters) {
            if (typeof baileys.decryptPollVote === "function") {
                try {
                    const res = baileys.decryptPollVote(
                        { encPayload, encIv },
                        { pollCreatorJid: c, pollMsgId, pollEncKey: messageSecret, voterJid: v }
                    );
                    if (res && res.selectedOptions !== undefined) {
                        decrypted = res;
                        break outer;
                    }
                } catch (e) {}
            }
        }
    }

    if (!decrypted && typeof sock.decryptPollVote === "function") {
        try { decrypted = await sock.decryptPollVote(pollUpdate); } catch (e) {}
    }
    if (!decrypted || decrypted.selectedOptions === undefined) return [];

    const rawSelected = Array.isArray(decrypted.selectedOptions)
        ? decrypted.selectedOptions
        : [decrypted.selectedOptions];
    const selectedNorm = rawSelected.map(normalizeSelected).filter(x => x !== null);

    const hashedOptions = optionNames.map(name => ({ name, hash: hashOptionName(name) }));
    let matched = hashedOptions.filter(o => selectedNorm.includes(o.hash)).map(o => o.name);

    if (!matched.length) {
        const indices = selectedNorm.filter(
            x => typeof x === "number" && x >= 0 && x < optionNames.length
        );
        matched = indices.map(i => optionNames[i]).filter(Boolean);
    }
    return matched;
}

// ================================================================
//   POLL LISTENER — Mode poll + Action poll (Remove/Warn/Dismiss)
// ================================================================
function attachAntiStickerPollListener(sock) {
    if (global.NJABULO_ANTISTICKER_LISTENER_SOCKET === sock) return;
    global.NJABULO_ANTISTICKER_LISTENER_SOCKET = sock;
    console.log("✅ Anti-sticker poll listener attached");

    sock.ev.on("messages.upsert", async (update) => {
        try {
            for (const msg of update.messages || []) {
                if (!msg.message?.pollUpdateMessage) continue;

                const pollUpdate = msg.message.pollUpdateMessage;
                const pollKey = pollUpdate.pollCreationMessageKey;
                if (!pollKey?.id) continue;

                // ===== 1) MODE SELECTOR POLL =====
                if (global.NJABULO_ANTISTICKER_MODE_POLLS.has(pollKey.id)) {
                    const storedData = global.NJABULO_ANTISTICKER_MODE_POLLS.get(pollKey.id);
                    if (Date.now() > storedData.expires) {
                        global.NJABULO_ANTISTICKER_MODE_POLLS.delete(pollKey.id);
                        continue;
                    }

                    const selectedNames = await resolveVoteNames(pollUpdate, storedData, msg, sock);
                    if (!selectedNames.length) continue;

                    const chosen = selectedNames[0];
                    let mode = null;
                    if (chosen === storedData.removeLabel || /remove|delete/i.test(chosen)) mode = "delete";
                    else if (chosen === storedData.warnLabel || /warn/i.test(chosen)) mode = "warn";
                    else if (chosen === storedData.offLabel || /off/i.test(chosen)) mode = "off";
                    if (!mode) continue;

                    setGroupStickerSetting(storedData.chat, mode);
                    resetStickerWarns(storedData.chat);
                    global.NJABULO_ANTISTICKER_MODE_POLLS.delete(pollKey.id);

                    try { await sock.sendMessage(storedData.chat, { react: { text: "📥", key: storedData.pollKey } }); } catch {}

                    const lang = config.LANGUAGE || "en";
                    const confirmMsg = await translateText(`✅ Anti-sticker mode set to: *${mode.toUpperCase()}*`, lang);

                    await sendStickerMsg(sock, storedData.chat, {
                        title: `🎨 ${await translateText("ANTISTICKER", lang)}`,
                        body: confirmMsg,
                        ms: storedData.originalMsg,
                        isIOS: storedData.isIOS,
                        lang,
                    });

                    try { await sock.sendMessage(storedData.chat, { react: { text: "✅", key: storedData.pollKey } }); } catch {}
                    console.log(`[ANTISTICKER MODE POLL] applied mode=${mode}`);
                    continue;
                }

                // ===== 2) ACTION POLL (Remove / Warn / Dismiss) =====
                if (global.NJABULO_ANTISTICKER_WARN_POLLS.has(pollKey.id)) {
                    const stored = global.NJABULO_ANTISTICKER_WARN_POLLS.get(pollKey.id);
                    if (Date.now() > stored.expires) {
                        global.NJABULO_ANTISTICKER_WARN_POLLS.delete(pollKey.id);
                        continue;
                    }

                    const selectedNames = await resolveVoteNames(pollUpdate, stored, msg, sock);
                    if (!selectedNames.length) continue;

                    const chosen = selectedNames[0];
                    const voterJid = normalizeJid(msg.key?.participant || msg.key?.remoteJid);

                    try {
                        const meta = await sock.groupMetadata(stored.chat);
                        const voter = findParticipant(meta, voterJid);
                        if (!voter?.admin) {
                            await sock.sendMessage(stored.chat, {
                                text: `🚫 ${await translateText("Only group admins can vote on this poll.", stored.lang)}`,
                            }).catch(() => {});
                            continue;
                        }
                    } catch {}

                    let action = null;
                    if (chosen === stored.labels.remove || /remove|kick/i.test(chosen)) action = "remove";
                    else if (chosen === stored.labels.warn || /warn/i.test(chosen)) action = "warn";
                    else if (chosen === stored.labels.dismiss || /dismiss|ignore/i.test(chosen)) action = "dismiss";
                    if (!action) continue;

                    if (!stored.lastVotes) stored.lastVotes = new Map();
                    if (stored.lastVotes.get(voterJid) === action) continue;
                    stored.lastVotes.set(voterJid, action);

                    global.NJABULO_ANTISTICKER_WARN_POLLS.delete(pollKey.id);

                    try { await sock.sendMessage(stored.chat, { react: { text: "📥", key: stored.pollKey } }); } catch {}

                    const lang = stored.lang || config.LANGUAGE || "en";

                    if (action === "remove") {
                        try {
                            const meta = await sock.groupMetadata(stored.chat);
                            const p = findParticipant(meta, stored.offender);
                            const removeJid = p?.phoneNumber || p?.id || stored.offender;

                            await sock.groupParticipantsUpdate(stored.chat, [removeJid], "remove");

                            await sendStickerMsg(sock, stored.chat, {
                                title: `🚫 ${await translateText("USER REMOVED", lang)}`,
                                body: await translateText("User has been removed for posting stickers.", lang),
                                ms: stored.pollMessage,
                                isIOS: false,
                                lang,
                            });
                        } catch (e) {
                            console.error("[ANTISTICKER POLL] remove failed:", e.message);
                            await sendStickerMsg(sock, stored.chat, {
                                title: `❌ ${await translateText("REMOVE FAILED", lang)}`,
                                body: e.message || String(e),
                                ms: stored.pollMessage,
                                isIOS: false,
                                lang,
                            });
                        }
                    } else if (action === "warn") {
                        await sendStickerMsg(sock, stored.chat, {
                            title: `⚠️ ${await translateText("WARN KEPT", lang)}`,
                            body: await translateText(`User warning count stays at ${stored.warnCount}/3.`, lang),
                            ms: stored.pollMessage,
                            isIOS: false,
                            lang,
                        });
                    } else {
                        await sendStickerMsg(sock, stored.chat, {
                            title: `🔓 ${await translateText("DISMISSED", lang)}`,
                            body: await translateText("No further action taken.", lang),
                            ms: stored.pollMessage,
                            isIOS: false,
                            lang,
                        });
                    }

                    try { await sock.sendMessage(stored.chat, { react: { text: "✅", key: stored.pollKey } }); } catch {}
                    console.log(`[ANTISTICKER POLL] applied action=${action}`);
                }
            }
        } catch (err) {
            console.error("[ANTISTICKER POLL] listener error:", err);
        }
    });
}

// ================================================================
//   DIRECT MODE COMMANDS
// ================================================================
const MODES = [
    { cmd: "stickerremove", aliases: ["stickerdel", "antistickerremove"], mode: "delete", reaction: "🗑️" },
    { cmd: "stickerwarn",   aliases: ["antistickerwarn"],                 mode: "warn",   reaction: "⚠️" },
    { cmd: "stickeroff",    aliases: ["antistickeroff"],                   mode: "off",    reaction: "🔓" },
];

function registerMode(cfg) {
    fana({
        nomCom: cfg.cmd,
        aliases: cfg.aliases,
        categorie: "Group",
        reaction: cfg.reaction,
    }, async (fanaai, njabuloai, commandeOptions) => {
        const { verifGroupe, verifAdmin, superUser, ms, isIOS } = commandeOptions;
        const lang = config.LANGUAGE || "en";
        attachAntiStickerPollListener(njabuloai);

        const groupOnlyText = await translateText("This command is for group use only.", lang);
        const adminOnlyText = await translateText("Only group admins can use this command.", lang);

        if (!verifGroupe) {
            return sendStickerMsg(njabuloai, fanaai, {
                title: `${cfg.reaction} ${await translateText("ANTISTICKER", lang)}`,
                body: `🚫 ${groupOnlyText}`,
                ms, isIOS, lang,
            });
        }
        if (!(verifAdmin || superUser)) {
            return sendStickerMsg(njabuloai, fanaai, {
                title: `${cfg.reaction} ${await translateText("ANTISTICKER", lang)}`,
                body: `🚫 ${adminOnlyText}`,
                ms, isIOS, lang,
            });
        }

        setGroupStickerSetting(fanaai, cfg.mode);
        resetStickerWarns(fanaai);
        console.log(`[ANTISTICKER] group=${fanaai} mode=${cfg.mode} (via .${cfg.cmd})`);

        const doneMsg = await translateText(`✅ Anti-sticker mode set to: *${cfg.mode.toUpperCase()}*`, lang);
        return sendStickerMsg(njabuloai, fanaai, {
            title: `${cfg.reaction} ${await translateText("ANTISTICKER", lang)}`,
            body: doneMsg, ms, isIOS, lang,
        });
    });
}

MODES.forEach(registerMode);

// ================================================================
//   🎨 .antisticker → POLL SELECTOR
// ================================================================
fana({
    nomCom: "antisticker",
    aliases: ["stickerpoll", "stickermode"],
    categorie: "Group",
    reaction: "🎨",
}, async (fanaai, njabuloai, commandeOptions) => {
    const { verifGroupe, verifAdmin, superUser, ms, isIOS } = commandeOptions;
    const lang = config.LANGUAGE || "en";
    attachAntiStickerPollListener(njabuloai);

    const groupOnlyText = await translateText("This command is for group use only.", lang);
    const adminOnlyText = await translateText("Only group admins can use this command.", lang);

    if (!verifGroupe) {
        return sendStickerMsg(njabuloai, fanaai, {
            title: `🎨 ${await translateText("ANTISTICKER", lang)}`,
            body: `🚫 ${groupOnlyText}`,
            ms, isIOS, lang,
        });
    }
    if (!(verifAdmin || superUser)) {
        return sendStickerMsg(njabuloai, fanaai, {
            title: `🎨 ${await translateText("ANTISTICKER", lang)}`,
            body: `🚫 ${adminOnlyText}`,
            ms, isIOS, lang,
        });
    }

    const current = getGroupStickerSetting(fanaai);
    const removeLabel = await translateText("🗑️ Remove Stickers", lang);
    const warnLabel = await translateText("⚠️ Warn Stickers", lang);
    const offLabel = await translateText("🔓 Off", lang);

    const pollTitle =
        `🎨 *${await translateText("ANTISTICKER", lang)}*\n` +
        `Currently: *${current.toUpperCase()}*\n\n` +
        `📌 ${await translateText("Vote to change mode:", lang)}`;

    try {
        const pollMsg = await njabuloai.sendMessage(fanaai, {
            poll: {
                name: pollTitle,
                values: [removeLabel, warnLabel, offLabel],
                selectableCount: 1,
            },
        }, { quoted: ms });

        global.NJABULO_ANTISTICKER_MODE_POLLS.set(pollMsg.key.id, {
            chat: fanaai,
            removeLabel, warnLabel, offLabel,
            pollMessage: pollMsg, pollKey: pollMsg.key,
            originalMsg: ms, isIOS,
            expires: Date.now() + 300000,
        });

        setTimeout(() => {
            if (global.NJABULO_ANTISTICKER_MODE_POLLS.has(pollMsg.key.id)) {
                global.NJABULO_ANTISTICKER_MODE_POLLS.delete(pollMsg.key.id);
            }
        }, 300000);
    } catch (e) {
        console.error("[ANTISTICKER] poll send error:", e.message);
    }
});

// ================================================================
//   🔄 RESET STICKER WARNS
// ================================================================
fana({
    nomCom: "resetstickerwarns",
    aliases: ["resetstickerwarn", "clearstickerwarns"],
    categorie: "Group",
    reaction: "🔄",
}, async (fanaai, njabuloai, commandeOptions) => {
    const { verifGroupe, verifAdmin, superUser, ms, isIOS } = commandeOptions;
    const lang = config.LANGUAGE || "en";

    const groupOnlyText = await translateText("This command is for group use only.", lang);
    const adminOnlyText = await translateText("Only group admins can use this command.", lang);
    const resetText = await translateText("All sticker warning counts have been reset.", lang);

    if (!verifGroupe) {
        return sendStickerMsg(njabuloai, fanaai, {
            title: `🔄 ${await translateText("RESET STICKER WARNS", lang)}`,
            body: `🚫 ${groupOnlyText}`, ms, isIOS, lang,
        });
    }
    if (!(verifAdmin || superUser)) {
        return sendStickerMsg(njabuloai, fanaai, {
            title: `🔄 ${await translateText("RESET STICKER WARNS", lang)}`,
            body: `🚫 ${adminOnlyText}`, ms, isIOS, lang,
        });
    }

    const count = resetStickerWarns(fanaai);
    return sendStickerMsg(njabuloai, fanaai, {
        title: `🔄 ${await translateText("RESET STICKER WARNS", lang)}`,
        body: `✅ ${resetText} (${count} users reset)`,
        ms, isIOS, lang,
    });
});

// ================================================================
//   AUTO HANDLER — CALL FROM INDEX.JS ON EVERY GROUP MESSAGE
// ================================================================
function unwrapStickerMessage(message) {
    if (!message) return null;
    let cur = message;
    let guard = 0;
    while (cur && guard < 10) {
        guard++;
        if (cur.viewOnceMessage?.message) { cur = cur.viewOnceMessage.message; continue; }
        if (cur.viewOnceMessageV2?.message) { cur = cur.viewOnceMessageV2.message; continue; }
        if (cur.viewOnceMessageV2Extension?.message) { cur = cur.viewOnceMessageV2Extension.message; continue; }
        if (cur.ephemeralMessage?.message) { cur = cur.ephemeralMessage.message; continue; }
        break;
    }
    return cur;
}

async function handleAntiSticker(message, sock) {
    try {
        const remoteJid = message.key?.remoteJid;
        if (!remoteJid || !remoteJid.endsWith("@g.us")) return;

        attachAntiStickerPollListener(sock);

        if (message.key?.fromMe) return;
        if (message.message?.pollUpdateMessage) return;
        if (message.message?.protocolMessage) return;

        const setting = getGroupStickerSetting(remoteJid);
        if (setting === "off") return;

        const content = unwrapStickerMessage(message.message);
        if (!content) return;
        if (!content.stickerMessage) return;

        console.log(`[ANTISTICKER] 🎨 Sticker detected in ${remoteJid} from ${message.key.participant}`);

        const groupMetadata = await sock.groupMetadata(remoteJid);
        const sender = message.key?.participant || message.key?.remoteJid;
        const participant = findParticipant(groupMetadata, sender);
        const isAdmin = !!participant?.admin;

        console.log(`[ANTISTICKER] Sender=${sender} isAdmin=${isAdmin} setting=${setting}`);

        if (isAdmin) {
            console.log(`[ANTISTICKER] Skipping admin ${sender}`);
            return;
        }

        // ===== DELETE STICKER MESSAGE =====
        try {
            await sock.sendMessage(remoteJid, {
                delete: {
                    remoteJid: remoteJid,
                    fromMe: false,
                    id: message.key.id,
                    participant: message.key.participant,
                },
            });
            console.log(`[ANTISTICKER] ✅ Deleted sticker message ${message.key.id}`);
        } catch (delErr) {
            console.error(`[ANTISTICKER] ❌ Delete failed:`, delErr.message);
        }

        const lang = config.LANGUAGE || "en";

        // ===== BOTH delete AND warn modes send poll =====
        let warnCount = 0;
        let warningText;

        if (setting === "warn") {
            warnCount = incrementStickerWarn(remoteJid, sender);
            warningText = await translateText(
                `⚠️ Stickers are not allowed in this group. Your message has been deleted. Warning ${warnCount}/3.`,
                lang
            );
        } else {
            warningText = await translateText(
                `⚠️ Stickers are not allowed in this group. Your message has been deleted.`,
                lang
            );
        }

        const removeLbl = await translateText("👢 Remove User", lang);
        const warnLbl = await translateText("⚠️ Warn Only", lang);
        const dismissLbl = await translateText("🔓 Dismiss", lang);

        try {
            const pollMsg = await sock.sendMessage(remoteJid, {
                poll: {
                    name: warningText,
                    values: [removeLbl, warnLbl, dismissLbl],
                    selectableCount: 1,
                },
            });

            global.NJABULO_ANTISTICKER_WARN_POLLS.set(pollMsg.key.id, {
                chat: remoteJid,
                offender: sender,
                warnCount,
                mode: setting,
                lang,
                labels: {
                    remove: removeLbl,
                    warn: warnLbl,
                    dismiss: dismissLbl,
                },
                pollMessage: pollMsg,
                pollKey: pollMsg.key,
                lastVotes: new Map(),
                expires: Date.now() + 300000,
            });

            setTimeout(() => {
                if (global.NJABULO_ANTISTICKER_WARN_POLLS.has(pollMsg.key.id)) {
                    global.NJABULO_ANTISTICKER_WARN_POLLS.delete(pollMsg.key.id);
                }
            }, 300000);
        } catch (e) {
            console.error("[ANTISTICKER] poll failed:", e.message);
            await sock.sendMessage(remoteJid, { text: warningText }).catch(() => {});
        }

        console.log(`[ANTISTICKER] Poll sent for ${sender} in ${remoteJid} (mode=${setting})`);
    } catch (error) {
        console.error("[ANTISTICKER] Error:", error);
    }
}

// ========== EXPORTS ==========
module.exports = {
    handleAntiSticker,
    getGroupStickerSetting,
    setGroupStickerSetting,
    groupStickerSettings,
    stickerWarnCount,
    incrementStickerWarn,
    resetStickerWarns,
    attachAntiStickerPollListener,
    sendStickerMsg,
    translateText,
    normalizeJid,
    getJidCandidates,
    findParticipant,
};