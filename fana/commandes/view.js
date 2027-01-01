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

// ========== IMAGES + CHANNEL BUTTON ==========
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

async function sendFormattedMsg(njabuloai, chat, { header, body, ms, isIOS, lang }) {
    const image = getRandomImage();

    if (!isIOS) {
        return await njabuloai
            .sendMessage(
                chat,
                {
                    interactiveMessage: {
                        image: { url: image },
                        header,
                        body: { text: body },
                        buttons: await getButtons(lang),
                        headerType: 1,
                    },
                },
                { quoted: ms }
            )
            .catch(() => {});
    }

    const channelLabel = await translateText("🌐 Channel", lang);
    return await njabuloai
        .sendMessage(
            chat,
            {
                image: { url: image },
                caption: `${header}\n\n${body}\n\n🔗 *${channelLabel}:* ${CHANNEL_URL}`,
            },
            { quoted: ms }
        )
        .catch(() => {});
}

// ========== JID / POLL HELPERS ==========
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

// ========== POLL STATE ==========
if (!global.NJABULO_VV_POLLS) global.NJABULO_VV_POLLS = new Map();
if (!global.NJABULO_VV_SOCKET) global.NJABULO_VV_SOCKET = null;

// ========== MEDIA DOWNLOAD ==========
async function downloadMediaBuffer(message, type) {
    const stream = await downloadContentFromMessage(message, type);
    let buf = Buffer.from([]);
    for await (const chunk of stream) buf = Buffer.concat([buf, chunk]);
    return buf;
}

// ========== RESEND THE REPLIED MESSAGE ==========
async function resendMessage(sock, chat, msgRepondu, mode, lang) {
    if (mode === "cancel") {
        await sendFormattedMsg(sock, chat, {
            header: `❌ ${await translateText("CANCELLED", lang)}`,
            body: await translateText("Saving cancelled.", lang),
            ms: msgRepondu,
            isIOS: false,
            lang,
        });
        return;
    }

    // ===== IMAGE =====
    if (msgRepondu.imageMessage) {
        const buf = await downloadMediaBuffer(msgRepondu.imageMessage, "image");
        const caption = msgRepondu.imageMessage.caption || "";
        if (mode === "document") {
            await sock.sendMessage(
                chat,
                {
                    document: buf,
                    mimetype: msgRepondu.imageMessage.mimetype || "image/jpeg",
                    fileName: `image_${Date.now()}.jpg`,
                    caption,
                },
                { quoted: msgRepondu }
            );
        } else {
            await sock.sendMessage(
                chat,
                {
                    image: buf,
                    caption,
                    mimetype: msgRepondu.imageMessage.mimetype || "image/jpeg",
                },
                { quoted: msgRepondu }
            );
        }
        return;
    }

    // ===== VIDEO =====
    if (msgRepondu.videoMessage) {
        const buf = await downloadMediaBuffer(msgRepondu.videoMessage, "video");
        const caption = msgRepondu.videoMessage.caption || "";
        if (mode === "document") {
            await sock.sendMessage(
                chat,
                {
                    document: buf,
                    mimetype: msgRepondu.videoMessage.mimetype || "video/mp4",
                    fileName: `video_${Date.now()}.mp4`,
                    caption,
                },
                { quoted: msgRepondu }
            );
        } else {
            await sock.sendMessage(
                chat,
                {
                    video: buf,
                    caption,
                    mimetype: msgRepondu.videoMessage.mimetype || "video/mp4",
                },
                { quoted: msgRepondu }
            );
        }
        return;
    }

    // ===== AUDIO =====
    if (msgRepondu.audioMessage) {
        const buf = await downloadMediaBuffer(msgRepondu.audioMessage, "audio");
        if (mode === "document") {
            await sock.sendMessage(
                chat,
                {
                    document: buf,
                    mimetype: msgRepondu.audioMessage.mimetype || "audio/mpeg",
                    fileName: `audio_${Date.now()}.mp3`,
                },
                { quoted: msgRepondu }
            );
        } else {
            await sock.sendMessage(
                chat,
                {
                    audio: buf,
                    mimetype: msgRepondu.audioMessage.mimetype || "audio/mpeg",
                    ptt: msgRepondu.audioMessage.ptt || false,
                },
                { quoted: msgRepondu }
            );
        }
        return;
    }

    // ===== STICKER =====
    if (msgRepondu.stickerMessage) {
        const buf = await downloadMediaBuffer(msgRepondu.stickerMessage, "sticker");
        if (mode === "document") {
            await sock.sendMessage(
                chat,
                {
                    document: buf,
                    mimetype: "image/webp",
                    fileName: `sticker_${Date.now()}.webp`,
                },
                { quoted: msgRepondu }
            );
        } else {
            await sock.sendMessage(chat, { sticker: buf }, { quoted: msgRepondu });
        }
        return;
    }

    // ===== DOCUMENT =====
    if (msgRepondu.documentMessage) {
        const buf = await downloadMediaBuffer(msgRepondu.documentMessage, "document");
        await sock.sendMessage(
            chat,
            {
                document: buf,
                mimetype:
                    msgRepondu.documentMessage.mimetype ||
                    "application/octet-stream",
                fileName: msgRepondu.documentMessage.fileName || "document",
                caption: msgRepondu.documentMessage.caption || "",
            },
            { quoted: msgRepondu }
        );
        return;
    }

    // ===== TEXT =====
    const text =
        msgRepondu.conversation ||
        msgRepondu.extendedTextMessage?.text ||
        "📝 Message copied";
    await sock.sendMessage(chat, { text }, { quoted: msgRepondu });
}

// ========== POLL LISTENER ==========
function attachVVPollListener(sock) {
    if (global.NJABULO_VV_SOCKET === sock) return;
    global.NJABULO_VV_SOCKET = sock;
    console.log("✅ VV poll listener attached");

    sock.ev.on("messages.upsert", async (update) => {
        try {
            for (const msg of update.messages || []) {
                if (!msg.message?.pollUpdateMessage) continue;

                const pollUpdate = msg.message.pollUpdateMessage;
                const pollKey = pollUpdate.pollCreationMessageKey;
                if (!pollKey?.id) continue;

                const stored = global.NJABULO_VV_POLLS.get(pollKey.id);
                if (!stored) continue;
                if (Date.now() > stored.expires) {
                    global.NJABULO_VV_POLLS.delete(pollKey.id);
                    continue;
                }

                // Only initiator or group admins can vote
                const voterJid = normalizeJid(
                    msg.key?.participant || msg.key?.remoteJid
                );
                let allowed = voterJid === stored.allowedJid;
                if (!allowed) {
                    try {
                        const meta = await sock.groupMetadata(stored.chat);
                        allowed = !!meta.participants?.find(
                            (p) => normalizeJid(p.id) === voterJid && p.admin
                        );
                    } catch {}
                }
                if (!allowed) continue;

                const selected = await resolveVoteNames(pollUpdate, stored, msg, sock);
                if (!selected.length) continue;

                const chosen = selected[0];
                let mode = null;
                if (chosen === stored.labels.here || /save here|📥/i.test(chosen))
                    mode = "here";
                else if (
                    chosen === stored.labels.doc ||
                    /document|📄/i.test(chosen)
                )
                    mode = "document";
                else if (chosen === stored.labels.cancel || /cancel|❌/i.test(chosen))
                    mode = "cancel";
                if (!mode) continue;

                global.NJABULO_VV_POLLS.delete(pollKey.id);

                try {
                    await sock.sendMessage(stored.chat, {
                        react: { text: "📥", key: stored.pollKey },
                    });
                } catch {}

                try {
                    await resendMessage(
                        sock,
                        stored.chat,
                        stored.msgRepondu,
                        mode,
                        stored.lang
                    );
                    await sock
                        .sendMessage(stored.chat, {
                            react: { text: "✅", key: stored.pollKey },
                        })
                        .catch(() => {});
                    console.log(`[VV POLL] applied mode=${mode}`);
                } catch (e) {
                    console.error("[VV POLL] error:", e.message);
                    await sendFormattedMsg(sock, stored.chat, {
                        header: `❌ ${await translateText("ERROR", stored.lang)}`,
                        body: e.message || String(e),
                        ms: stored.originalMsg,
                        isIOS: stored.isIOS,
                        lang: stored.lang,
                    });
                    await sock
                        .sendMessage(stored.chat, {
                            react: { text: "❌", key: stored.pollKey },
                        })
                        .catch(() => {});
                }
            }
        } catch (err) {
            console.error("[VV POLL] listener error:", err);
        }
    });
}

// ================================================================
//   COMMAND: .vv / .view / .keep / .grab  →  PUBLIC (no restriction)
// ================================================================
fana(
    {
        nomCom: "vv",
        aliases: ["view", "keep", "grab"],
        categorie: "General",
        reaction: "📥",
    },
    async (fanaai, njabuloai, commandeOptions) => {
        const { msgRepondu, ms, isIOS } = commandeOptions;
        const lang = config.LANGUAGE || "en";
        attachVVPollListener(njabuloai);

        const header = `📥 ${await translateText("VIEW / SAVE MESSAGE", lang)}`;

        if (!msgRepondu) {
            return sendFormattedMsg(njabuloai, fanaai, {
                header,
                body: `📥 ${await translateText(
                    "Reply to the message you want to save",
                    lang
                )}`,
                ms,
                isIOS,
                lang,
            });
        }

        // Detect message type
        let typeLabel = "Text";
        let preview = "";

        if (msgRepondu.imageMessage) {
            typeLabel = "Image";
            preview = msgRepondu.imageMessage.caption || "";
        } else if (msgRepondu.videoMessage) {
            typeLabel = "Video";
            preview = msgRepondu.videoMessage.caption || "";
        } else if (msgRepondu.audioMessage) {
            typeLabel = "Audio";
        } else if (msgRepondu.stickerMessage) {
            typeLabel = "Sticker";
        } else if (msgRepondu.documentMessage) {
            typeLabel = "Document";
            preview = msgRepondu.documentMessage.fileName || "";
        } else {
            typeLabel = "Text";
            preview =
                msgRepondu.conversation ||
                msgRepondu.extendedTextMessage?.text ||
                "";
        }

        if (preview.length > 80) preview = preview.slice(0, 80) + "...";

        // 1) Info card (image + channel button)
        await sendFormattedMsg(njabuloai, fanaai, {
            header,
            body:
                `📌 *${await translateText("Type:", lang)}* ${typeLabel}\n` +
                (preview
                    ? `📝 *${await translateText("Preview:", lang)}* ${preview}\n`
                    : "") +
                `\n📌 ${await translateText(
                    "Vote below to choose how to save:",
                    lang
                )}`,
            ms,
            isIOS,
            lang,
        });

        // 2) Poll
        const hereLbl = await translateText("📥 Save Here", lang);
        const docLbl = await translateText("📄 Save as Document", lang);
        const cancelLbl = await translateText("❌ Cancel", lang);

        const pollName =
            `📥 *${await translateText("SAVE MESSAGE", lang)}* — ${typeLabel}\n\n` +
            `📌 ${await translateText("How to save?", lang)}`;

        try {
            const pollMsg = await njabuloai.sendMessage(
                fanaai,
                {
                    poll: {
                        name: pollName,
                        values: [hereLbl, docLbl, cancelLbl],
                        selectableCount: 1,
                    },
                },
                { quoted: ms }
            );

            global.NJABULO_VV_POLLS.set(pollMsg.key.id, {
                chat: fanaai,
                msgRepondu,
                lang,
                labels: {
                    here: hereLbl,
                    doc: docLbl,
                    cancel: cancelLbl,
                },
                allowedJid: normalizeJid(ms.key?.participant || ms.key?.remoteJid),
                pollMessage: pollMsg,
                pollKey: pollMsg.key,
                originalMsg: ms,
                isIOS,
                expires: Date.now() + 300000,
            });

            setTimeout(() => {
                if (global.NJABULO_VV_POLLS.has(pollMsg.key.id)) {
                    global.NJABULO_VV_POLLS.delete(pollMsg.key.id);
                }
            }, 300000);

            console.log(`[VV POLL] sent: ${pollMsg.key.id}`);
        } catch (e) {
            console.error("[VV] poll send error:", e.message);
            await sendFormattedMsg(njabuloai, fanaai, {
                header,
                body: `❌ ${e.message}`,
                ms,
                isIOS,
                lang,
            });
        }
    }
);
