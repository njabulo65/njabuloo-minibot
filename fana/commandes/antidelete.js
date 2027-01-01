const { fana } = require("../njabulo/fana");
const config = require("../set");
const axios = require("axios");
const crypto = require("crypto");
const baileys = require("@whiskeysockets/baileys");
const { downloadContentFromMessage } = baileys;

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

// ========== CHANNEL BUTTONS ==========
const CHANNEL_URL =
    config.GURL || "https://whatsapp.com/channel/0029VbAckOZ7tkj92um4KN3u";

const njabulox = [
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg4.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg5.png",
];
const getRandomImage = () =>
    njabulox[Math.floor(Math.random() * njabulox.length)];

async function getButtons(lang) {
    return [
        {
            name: "cta_url",
            buttonParamsJson: JSON.stringify({
                display_text: await translateText("🌐 Channel", lang),
                id: "backup channel",
                url: CHANNEL_URL,
            }),
        },
    ];
}

// ========== SEND INTERACTIVE WITH CHANNEL BUTTON ==========
async function sendFormattedMsg(njabuloai, chat, { header, body, ms, isIOS, lang }) {
    const randomImage = getRandomImage();

    if (!isIOS) {
        const buttons = await getButtons(lang);
        return await njabuloai
            .sendMessage(
                chat,
                {
                    interactiveMessage: {
                        image: { url: randomImage },
                        header: header,
                        body: { text: body },
                        buttons: buttons,
                        headerType: 1,
                    },
                },
                { quoted: ms }
            )
            .catch(() => {});
    }

    const channelLabel = await translateText("🌐 Channel", lang);
    const caption = `${header}\n\n${body}\n\n🔗 *${channelLabel}:* ${CHANNEL_URL}`;
    return await njabuloai
        .sendMessage(
            chat,
            {
                image: { url: randomImage },
                caption,
            },
            { quoted: ms }
        )
        .catch(() => {});
}

// ================================================================
//   SHARED GLOBAL STORAGE
// ================================================================
if (!global.NJABULO_ANTIDELETE_SETTINGS) global.NJABULO_ANTIDELETE_SETTINGS = new Map();
if (!global.NJABULO_ANTIDELETE_CACHE) global.NJABULO_ANTIDELETE_CACHE = new Map();
if (!global.NJABULO_ANTIDELETE_POLLS) global.NJABULO_ANTIDELETE_POLLS = new Map();
if (!global.NJABULO_ANTIDELETE_SOCKET) global.NJABULO_ANTIDELETE_SOCKET = null;

const settings = global.NJABULO_ANTIDELETE_SETTINGS;
const cache = global.NJABULO_ANTIDELETE_CACHE;
const polls = global.NJABULO_ANTIDELETE_POLLS;

const CACHE_TTL = 60 * 60 * 1000; // 1 hour
const MAX_CACHE_PER_CHAT = 300;

function getSetting(chat) {
    return settings.get(chat) || "off";
}
function setSetting(chat, val) {
    settings.set(chat, val);
}

// ========== TIME / DATE ==========
function formatTime(ts) {
    const d = new Date(ts);
    return d.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
    });
}
function formatDate(ts) {
    const d = new Date(ts);
    return `${String(d.getDate()).padStart(2, "0")}/${String(
        d.getMonth() + 1
    ).padStart(2, "0")}/${d.getFullYear()}`;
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
    return metadata.participants?.find((p) => {
        const pid = normalizeJid(p.id);
        const pphone = p.phoneNumber ? normalizeJid(p.phoneNumber) : "";
        const plid = p.lid ? normalizeJid(p.lid) : "";
        return pid === t || pphone === t || plid === t;
    });
}

// ================================================================
//   MESSAGE CACHE
// ================================================================
function cacheMessage(msg) {
    try {
        if (!msg.message || !msg.key?.id) return;
        const chat = msg.key.remoteJid;
        if (!chat || chat === "status@broadcast") return;
        if (msg.message.protocolMessage) return;
        if (msg.message.pollUpdateMessage) return;
        if (msg.message.reactionMessage) return;

        cache.set(msg.key.id, {
            chat,
            sender: msg.key.participant || msg.key.remoteJid,
            senderName: msg.pushName || "Unknown",
            message: msg.message,
            timestamp: Date.now(),
            fromMe: !!msg.key.fromMe,
            key: msg.key,
        });

        pruneCache(chat);
    } catch (e) {
        console.error("[ANTIDELETE] cache error:", e.message);
    }
}

function pruneCache(chat) {
    const now = Date.now();
    const entries = [];
    for (const [id, v] of cache) {
        if (v.chat === chat) entries.push([id, v]);
    }
    for (const [id, v] of entries) {
        if (now - v.timestamp > CACHE_TTL) cache.delete(id);
    }
    const remaining = entries.filter(([id]) => cache.has(id));
    if (remaining.length > MAX_CACHE_PER_CHAT) {
        remaining.sort((a, b) => a[1].timestamp - b[1].timestamp);
        const toDelete = remaining.length - MAX_CACHE_PER_CHAT;
        for (let i = 0; i < toDelete; i++) cache.delete(remaining[i][0]);
    }
}

// ========== MEDIA DOWNLOAD ==========
async function downloadMedia(message, type) {
    const stream = await downloadContentFromMessage(message, type);
    let buf = Buffer.from([]);
    for await (const chunk of stream) buf = Buffer.concat([buf, chunk]);
    return buf;
}

// ================================================================
//   RECOVER DELETED MESSAGE
// ================================================================
async function recoverDeleted(revokeMsg, sock) {
    try {
        const revokedId = revokeMsg.message?.protocolMessage?.key?.id;
        if (!revokedId) return;

        const chat = revokeMsg.key?.remoteJid;
        if (!chat) return;
        if (revokeMsg.key?.fromMe) return;
        if (getSetting(chat) !== "on") return;

        const original = cache.get(revokedId);
        if (!original) {
            console.log(`[ANTIDELETE] no cache for revoked message ${revokedId}`);
            return;
        }

        cache.delete(revokedId);

        const lang = config.LANGUAGE || "en";
        const deletionTime = Date.now();
        const origMsg = original.message;
        const deleterJid = normalizeJid(
            revokeMsg.key?.participant || revokeMsg.key?.remoteJid
        );
        const deleterName = revokeMsg.pushName || "Unknown";

        const meta =
            `👤 *Sender:* ${original.senderName}\n` +
            `🗑️ *Deleted by:* ${deleterName}\n` +
            `📍 *Chat:* ${chat.endsWith("@g.us") ? "Group" : "Private / DM"}\n` +
            `🕐 *Deleted at:* ${formatTime(deletionTime)}\n` +
            `📅 *Deleted date:* ${formatDate(deletionTime)}\n` +
            `───────────────────`;

        const header = `🗑️ *ANTI-DELETE RECOVERED*`;
        const channelFooter = `\n\n🔗 *${await translateText("🌐 Channel", lang)}:* ${CHANNEL_URL}`;

        // ===== TEXT (with channel button) =====
        if (origMsg.conversation || origMsg.extendedTextMessage?.text) {
            const text =
                origMsg.conversation || origMsg.extendedTextMessage.text;
            await sendFormattedMsg(sock, chat, {
                header,
                body: `${meta}\n\n📝 *Message:*\n${text}`,
                ms: revokeMsg,
                isIOS: false,
                lang,
            });
            return;
        }

        // ===== IMAGE =====
        if (origMsg.imageMessage) {
            const buf = await downloadMedia(origMsg.imageMessage, "image");
            await sock.sendMessage(chat, {
                image: buf,
                mimetype: origMsg.imageMessage.mimetype || "image/jpeg",
                caption: `${header}\n\n${meta}\n\n🖼️ *Caption:* ${
                    origMsg.imageMessage.caption || "(no caption)"
                }${channelFooter}`,
            });
            return;
        }

        // ===== VIDEO =====
        if (origMsg.videoMessage) {
            const buf = await downloadMedia(origMsg.videoMessage, "video");
            await sock.sendMessage(chat, {
                video: buf,
                mimetype: origMsg.videoMessage.mimetype || "video/mp4",
                caption: `${header}\n\n${meta}\n\n🎥 *Caption:* ${
                    origMsg.videoMessage.caption || "(no caption)"
                }${channelFooter}`,
            });
            return;
        }

        // ===== AUDIO =====
        if (origMsg.audioMessage) {
            const buf = await downloadMedia(origMsg.audioMessage, "audio");
            await sock.sendMessage(chat, {
                audio: buf,
                mimetype: origMsg.audioMessage.mimetype || "audio/mpeg",
                ptt: origMsg.audioMessage.ptt || false,
            });
            await sendFormattedMsg(sock, chat, {
                header,
                body: `${meta}\n\n🎵 *Voice / audio recovered*`,
                ms: revokeMsg,
                isIOS: false,
                lang,
            });
            return;
        }

        // ===== STICKER =====
        if (origMsg.stickerMessage) {
            const buf = await downloadMedia(origMsg.stickerMessage, "sticker");
            await sock.sendMessage(chat, { sticker: buf });
            await sendFormattedMsg(sock, chat, {
                header,
                body: `${meta}\n\n🔖 *Sticker recovered*`,
                ms: revokeMsg,
                isIOS: false,
                lang,
            });
            return;
        }

        // ===== DOCUMENT =====
        if (origMsg.documentMessage) {
            const buf = await downloadMedia(origMsg.documentMessage, "document");
            await sock.sendMessage(chat, {
                document: buf,
                mimetype:
                    origMsg.documentMessage.mimetype ||
                    "application/octet-stream",
                fileName: origMsg.documentMessage.fileName || "document",
                caption: `${header}\n\n${meta}\n\n📄 *Document recovered*${channelFooter}`,
            });
            return;
        }

        // ===== CONTACT =====
        if (origMsg.contactMessage) {
            await sendFormattedMsg(sock, chat, {
                header,
                body: `${meta}\n\n👤 *Contact:*\n${
                    origMsg.contactMessage.displayName || "Contact"
                }`,
                ms: revokeMsg,
                isIOS: false,
                lang,
            });
            return;
        }

        // ===== LOCATION =====
        if (origMsg.locationMessage) {
            await sendFormattedMsg(sock, chat, {
                header,
                body: `${meta}\n\n📍 *Location:*\nLat: ${origMsg.locationMessage.degreesLatitude}\nLng: ${origMsg.locationMessage.degreesLongitude}`,
                ms: revokeMsg,
                isIOS: false,
                lang,
            });
            return;
        }

        // ===== FALLBACK =====
        await sendFormattedMsg(sock, chat, {
            header,
            body: `${meta}\n\n📦 *Media message recovered (unsupported type)*`,
            ms: revokeMsg,
            isIOS: false,
            lang,
        });
    } catch (e) {
        console.error("[ANTIDELETE] recover error:", e.message);
    }
}

// ================================================================
//   POLL DECRYPTION (DM + GROUP safe)
// ================================================================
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

async function resolveVoteNames(pollUpdate, stored, incomingMsg, sock) {
    const pollUpdateBody = pollUpdate.vote || pollUpdate;
    const encPayload = pollUpdateBody.encPayload || pollUpdate.encPayload;
    const encIv = pollUpdateBody.encIv || pollUpdate.encIv;

    const pollCreationKey = pollUpdate.pollCreationMessageKey || stored.pollKey;
    const pollMsgId = pollCreationKey?.id || stored.pollKey?.id;

    const storedMsg = stored.pollMessage?.message || {};
    let messageSecret =
        storedMsg?.messageContextInfo?.messageSecret ||
        stored.pollMessage?.messageContextInfo?.messageSecret;

    const pollContent =
        storedMsg?.pollCreationMessageV3 ||
        storedMsg?.pollCreationMessageV2 ||
        storedMsg?.pollCreationMessage ||
        stored.pollMessage?.pollCreationMessageV3 ||
        stored.pollMessage?.pollCreationMessageV2 ||
        stored.pollMessage?.pollCreationMessage;

    if (!messageSecret && pollContent?.messageContextInfo?.messageSecret)
        messageSecret = pollContent.messageContextInfo.messageSecret;
    if (typeof messageSecret === "string")
        messageSecret = Buffer.from(messageSecret, "base64");
    if (!messageSecret) return [];

    const optionNames = (pollContent?.options || []).map((o) => o.optionName);

    const botJid = normalizeJid(sock.user?.id);
    const botLid = normalizeJid(
        sock.user?.lid || sock.authState?.creds?.me?.lid
    );

    const creators = getJidCandidates(
        pollCreationKey?.participant,
        stored.pollKey?.participant,
        botJid,
        botLid,
        stored.chat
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
    outer: for (const c of creators) {
        for (const v of voters) {
            if (typeof baileys.decryptPollVote === "function") {
                try {
                    const res = baileys.decryptPollVote(
                        { encPayload, encIv },
                        {
                            pollCreatorJid: c,
                            pollMsgId,
                            pollEncKey: messageSecret,
                            voterJid: v,
                        }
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
        try {
            decrypted = await sock.decryptPollVote(pollUpdate);
        } catch (e) {}
    }
    if (!decrypted || decrypted.selectedOptions === undefined) return [];

    const rawSelected = Array.isArray(decrypted.selectedOptions)
        ? decrypted.selectedOptions
        : [decrypted.selectedOptions];
    const selectedNorm = rawSelected
        .map(normalizeSelected)
        .filter((x) => x !== null);

    const hashed = optionNames.map((name) => ({
        name,
        hash: hashOptionName(name),
    }));
    let matched = hashed
        .filter((o) => selectedNorm.includes(o.hash))
        .map((o) => o.name);
    if (!matched.length) {
        const idxs = selectedNorm.filter(
            (x) => typeof x === "number" && x >= 0 && x < optionNames.length
        );
        matched = idxs.map((i) => optionNames[i]).filter(Boolean);
    }
    return matched;
}

// ================================================================
//   MAIN LISTENER
// ================================================================
function attachAntideleteListener(sock) {
    if (global.NJABULO_ANTIDELETE_SOCKET === sock) return;
    global.NJABULO_ANTIDELETE_SOCKET = sock;
    console.log("✅ Antidelete listener attached (DM + Group)");

    sock.ev.on("messages.upsert", async (update) => {
        try {
            for (const msg of update.messages || []) {
                if (!msg.message) continue;

                // ===== POLL VOTE =====
                if (msg.message.pollUpdateMessage) {
                    const pollUpdate = msg.message.pollUpdateMessage;
                    const pollKey = pollUpdate.pollCreationMessageKey;
                    if (!pollKey?.id) continue;

                    const stored = polls.get(pollKey.id);
                    if (!stored) continue;
                    if (Date.now() > stored.expires) {
                        polls.delete(pollKey.id);
                        continue;
                    }

                    const selected = await resolveVoteNames(
                        pollUpdate,
                        stored,
                        msg,
                        sock
                    );
                    if (!selected.length) continue;

                    const chosen = selected[0];
                    let val = null;
                    if (
                        chosen === stored.onLabel ||
                        /^on$/i.test(chosen) ||
                        /✅/.test(chosen)
                    )
                        val = "on";
                    else if (
                        chosen === stored.offLabel ||
                        /^off$/i.test(chosen) ||
                        /❌/.test(chosen)
                    )
                        val = "off";
                    if (!val) continue;

                    setSetting(stored.chat, val);
                    polls.delete(pollKey.id);

                    try {
                        await sock.sendMessage(stored.chat, {
                            react: { text: "📥", key: stored.pollKey },
                        });
                    } catch (e) {}

                    const lang = config.LANGUAGE || "en";
                    await sendFormattedMsg(sock, stored.chat, {
                        header: `🗑️ ${await translateText(
                            "ANTIDELETE",
                            lang
                        )}`,
                        body: `✅ Antidelete is now *${val.toUpperCase()}* in this ${
                            stored.isGroup ? "group" : "chat"
                        }.`,
                        ms: stored.originalMsg,
                        isIOS: stored.isIOS,
                        lang,
                    });

                    try {
                        await sock.sendMessage(stored.chat, {
                            react: { text: "✅", key: stored.pollKey },
                        });
                    } catch (e) {}
                    console.log(`[ANTIDELETE POLL] ${stored.chat} -> ${val}`);
                    continue;
                }

                // ===== CACHE EVERY MESSAGE =====
                cacheMessage(msg);

                // ===== HANDLE REVOKE =====
                if (msg.message.protocolMessage?.type === 0) {
                    await recoverDeleted(msg, sock);
                }
            }
        } catch (err) {
            console.error("[ANTIDELETE] listener error:", err);
        }
    });
}

// ================================================================
//   COMMAND — .antidelete (DM + Group + Channel Button)
// ================================================================
fana(
    {
        nomCom: "antidelete",
        aliases: ["antidel", "delguard"],
        categorie: "Group",
        reaction: "🗑️",
    },
    async (fanaai, njabuloai, o) => {
        const { verifAdmin, superUser, ms, arg, isIOS } = o;
        const lang = config.LANGUAGE || "en";
        attachAntideleteListener(njabuloai);

        const isGroup = fanaai.endsWith("@g.us");
        const header = `🗑️ ${await translateText("ANTIDELETE", lang)}`;

        // Permissions
        if (isGroup) {
            if (!(verifAdmin || superUser)) {
                return sendFormattedMsg(njabuloai, fanaai, {
                    header,
                    body: `🚫 ${await translateText(
                        "Only group admins can toggle antidelete here.",
                        lang
                    )}`,
                    ms,
                    isIOS,
                    lang,
                });
            }
        } else {
            if (!superUser) {
                return sendFormattedMsg(njabuloai, fanaai, {
                    header,
                    body: `🚫 ${await translateText(
                        "Only the bot owner can toggle antidelete in DM.",
                        lang
                    )}`,
                    ms,
                    isIOS,
                    lang,
                });
            }
        }

        // Direct on/off
        const direct = (arg || []).join(" ").trim().toLowerCase();
        if (direct === "on" || direct === "off") {
            setSetting(fanaai, direct);
            return sendFormattedMsg(njabuloai, fanaai, {
                header,
                body: `✅ ${await translateText(
                    `Antidelete is now *${direct.toUpperCase()}* in this ${
                        isGroup ? "group" : "chat"
                    }.`,
                    lang
                )}`,
                ms,
                isIOS,
                lang,
            });
        }

        // Poll selector
        const current = getSetting(fanaai);
        const onLabel = await translateText("✅ On", lang);
        const offLabel = await translateText("❌ Off", lang);

        try {
            const pollMsg = await njabuloai.sendMessage(
                fanaai,
                {
                    poll: {
                        name:
                            `🗑️ *${await translateText("ANTIDELETE", lang)}*\n` +
                            `Current: *${current.toUpperCase()}*\n\n` +
                            `📌 ${await translateText("Vote to toggle:", lang)}`,
                        values: [onLabel, offLabel],
                        selectableCount: 1,
                    },
                },
                { quoted: ms }
            );

            polls.set(pollMsg.key.id, {
                chat: fanaai,
                onLabel,
                offLabel,
                pollMessage: pollMsg,
                pollKey: pollMsg.key,
                originalMsg: ms,
                isIOS,
                isGroup,
                expires: Date.now() + 300000,
            });

            setTimeout(() => {
                if (polls.has(pollMsg.key.id)) polls.delete(pollMsg.key.id);
            }, 300000);

            console.log(
                `[ANTIDELETE POLL] sent in ${fanaai} (isGroup=${isGroup})`
            );
        } catch (e) {
            console.error("[ANTIDELETE] poll send error:", e.message);
        }
    }
);

// ========== EXPORTS ==========
module.exports = {
    attachAntideleteListener,
    getSetting,
    setSetting,
    cacheMessage,
    recoverDeleted,
    sendFormattedMsg,
};
