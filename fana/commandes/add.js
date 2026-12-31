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
async function sendMsg(njabuloai, fanaai, { title, body, ms, isIOS, lang }) {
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

// ========== NORMALIZE JID ==========
function normalizeJid(jid) {
    if (!jid) return '';
    const s = jid.toString();
    if (/:\d+@/gi.test(s)) {
        return s.replace(/:\d+@/, '@');
    }
    return s;
}

// ========== EXTRACT PHONE NUMBERS FROM ARG / MENTION / REPLY / VCARD ==========
function extractNumbersFromVcard(text) {
    const out = [];
    if (!text) return out;
    const matches = text.matchAll(/waid=(\d+)/gi);
    for (const m of matches) {
        if (m[1] && m[1].length >= 9) out.push(`${m[1]}@s.whatsapp.net`);
    }
    return out;
}

async function getTargetNumbers(commandeOptions, njabuloai, groupJid) {
    const { arg, ms, msgRepondu, auteurMsgRepondu } = commandeOptions;
    const targets = new Set();

    // 1. Mentions (@user)
    const mentioned = ms.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
    for (const j of mentioned) {
        if (j) targets.add(normalizeJid(j));
    }

    // 2. Reply to a message
    if (auteurMsgRepondu && !auteurMsgRepondu.endsWith('@lid')) {
        targets.add(normalizeJid(auteurMsgRepondu));
    } else if (auteurMsgRepondu && auteurMsgRepondu.endsWith('@lid')) {
        try {
            const meta = await njabuloai.groupMetadata(groupJid);
            const p = meta.participants?.find(x => normalizeJid(x.id) === normalizeJid(auteurMsgRepondu));
            if (p && p.phoneNumber) targets.add(normalizeJid(p.phoneNumber));
        } catch (e) {}
    }

    // 3. Reply to a vCard / contact message
    if (msgRepondu) {
        const vcardText =
            msgRepondu.contactMessage?.vcard ||
            msgRepondu.contactsMessage?.contacts?.[0]?.vcard ||
            "";
        for (const n of extractNumbersFromVcard(vcardText)) targets.add(n);
    }

    // 4. Raw numbers from args (supports "+267 77 583 363" with spaces)
    if (arg && arg.length) {
        const joined = arg.join(" ");
        const matches = joined.match(/(?:\+?\d[\d\s-]{6,}\d)/g) || [];
        for (const match of matches) {
            const digits = match.replace(/[^0-9]/g, "");
            if (digits.length >= 9 && digits.length <= 15) {
                targets.add(`${digits}@s.whatsapp.net`);
            }
        }
    }

    // 5. Convert any @lid to @s.whatsapp.net via metadata
    if (targets.size) {
        try {
            const meta = await njabuloai.groupMetadata(groupJid);
            const finalSet = new Set();
            for (const t of targets) {
                if (t.endsWith('@lid')) {
                    const p = meta.participants?.find(x => normalizeJid(x.id) === normalizeJid(t));
                    if (p && p.phoneNumber) finalSet.add(normalizeJid(p.phoneNumber));
                } else {
                    finalSet.add(t);
                }
            }
            return Array.from(finalSet);
        } catch (e) {}
    }

    return Array.from(targets);
}

// ========== POLL STATE ==========
if (!global.NJABULO_ADD_POLLS) global.NJABULO_ADD_POLLS = new Map();
if (!global.NJABULO_ADD_LISTENER_SOCKET) global.NJABULO_ADD_LISTENER_SOCKET = null;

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
function attachAddPollListener(njabuloai) {
    if (global.NJABULO_ADD_LISTENER_SOCKET === njabuloai) return;
    global.NJABULO_ADD_LISTENER_SOCKET = njabuloai;
    console.log("✅ Add poll listener attached");

    njabuloai.ev.on('messages.upsert', async (update) => {
        try {
            for (const msg of (update.messages || [])) {
                if (!msg.message?.pollUpdateMessage) continue;

                const pollUpdate = msg.message.pollUpdateMessage;
                const pollKey = pollUpdate.pollCreationMessageKey;
                if (!pollKey?.id) continue;

                const storedData = global.NJABULO_ADD_POLLS.get(pollKey.id);
                if (!storedData) continue;

                if (Date.now() > storedData.expires) {
                    global.NJABULO_ADD_POLLS.delete(pollKey.id);
                    continue;
                }

                const selectedNames = await resolveVoteNames(pollUpdate, storedData, msg, njabuloai);
                if (!selectedNames.length) continue;

                const chosen = selectedNames[0];
                const isYes = chosen === storedData.yesLabel;
                const isNo = chosen === storedData.noLabel;
                if (!isYes && !isNo) continue;

                global.NJABULO_ADD_POLLS.delete(pollKey.id);

                const lang = config.LANGUAGE || "en";

                try {
                    await njabuloai.sendMessage(storedData.chat, {
                        react: { text: '📥', key: storedData.pollKey }
                    });
                } catch (e) {}

                // ========== CANCEL ==========
                if (isNo) {
                    const cancelText = await translateText("❌ Add cancelled.", lang);
                    await sendMsg(njabuloai, storedData.chat, {
                        title: `👥 ${await translateText("ADD MEMBER", lang)}`,
                        body: cancelText,
                        ms: storedData.originalMsg,
                        isIOS: storedData.isIOS,
                        lang
                    });
                    try {
                        await njabuloai.sendMessage(storedData.chat, {
                            react: { text: '👍', key: storedData.pollKey }
                        });
                    } catch (e) {}
                    continue;
                }

                // ========== CONFIRM ADD ==========
                const statusMsg = await njabuloai.sendMessage(storedData.chat, {
                    text: `⏳ *${await translateText("Adding members...", lang)}*`
                }, { quoted: storedData.originalMsg }).catch(() => null);

                try {
                    const targets = storedData.targets;
                    const results = await njabuloai.groupParticipantsUpdate(storedData.chat, targets, "add");

                    let addedLines = [];
                    let failedLines = [];

                    for (let i = 0; i < targets.length; i++) {
                        const jid = targets[i];
                        const num = jid.split('@')[0];
                        const res = Array.isArray(results) ? results.find(r => normalizeJid(r.jid) === normalizeJid(jid)) || results[i] : null;
                        const code = res?.status || res?.content?.status || "200";

                        if (String(code) === "200") {
                            addedLines.push(`✅ +${num}`);
                        } else if (String(code) === "403") {
                            failedLines.push(`🔒 +${num} — ${await translateText("Privacy settings", lang)}`);
                        } else if (String(code) === "408") {
                            failedLines.push(`🚫 +${num} — ${await translateText("Recently left group", lang)}`);
                        } else if (String(code) === "409") {
                            failedLines.push(`ℹ️ +${num} — ${await translateText("Already in group", lang)}`);
                        } else {
                            failedLines.push(`❌ +${num} — ${await translateText("Failed", lang)} (${code})`);
                        }
                    }

                    if (statusMsg?.key) {
                        await njabuloai.sendMessage(storedData.chat, { delete: statusMsg.key }).catch(() => {});
                    }

                    let bodyParts = [];
                    if (addedLines.length) {
                        bodyParts.push(`*${await translateText("Added", lang)}:*\n${addedLines.join("\n")}`);
                    }
                    if (failedLines.length) {
                        bodyParts.push(`*${await translateText("Failed", lang)}:*\n${failedLines.join("\n")}`);
                    }
                    if (!bodyParts.length) {
                        bodyParts.push(await translateText("No result returned.", lang));
                    }

                    await sendMsg(njabuloai, storedData.chat, {
                        title: `👥 ${await translateText("ADD RESULT", lang)}`,
                        body: bodyParts.join("\n\n"),
                        ms: storedData.originalMsg,
                        isIOS: storedData.isIOS,
                        lang
                    });

                    try {
                        await njabuloai.sendMessage(storedData.chat, {
                            react: { text: addedLines.length ? '✅' : '❌', key: storedData.pollKey }
                        });
                    } catch (e) {}

                } catch (err) {
                    console.error("[ADD] error:", err.message);
                    if (statusMsg?.key) {
                        await njabuloai.sendMessage(storedData.chat, { delete: statusMsg.key }).catch(() => {});
                    }
                    const failText = await translateText(`❌ Failed to add: ${err.message}`, lang);
                    await sendMsg(njabuloai, storedData.chat, {
                        title: `👥 ${await translateText("ADD FAILED", lang)}`,
                        body: failText,
                        ms: storedData.originalMsg,
                        isIOS: storedData.isIOS,
                        lang
                    });
                    try {
                        await njabuloai.sendMessage(storedData.chat, {
                            react: { text: '❌', key: storedData.pollKey }
                        });
                    } catch (e) {}
                }
            }
        } catch (err) {
            console.error("[ADD POLL] listener error:", err);
        }
    });
}

// ========== CORE ADD HANDLER ==========
async function handleAdd(fanaai, njabuloai, commandeOptions) {
    const { verifGroupe, verifAdmin, superUser, ms, isIOS } = commandeOptions;
    const lang = config.LANGUAGE || "en";
    attachAddPollListener(njabuloai);

    const title = await translateText("ADD MEMBER", lang);
    const groupOnly = await translateText("This command is for group use only.", lang);
    const adminOnly = await translateText("Only group admins can use this command.", lang);
    const botNotAdmin = await translateText("I need to be a group admin to add members.", lang);
    const noTarget = await translateText(
        "Please reply to a contact, mention @user, or provide a number.\n\n*Examples:*\n• .add 26777821911\n• .add 26777821911, 26771234567\n• .add @user\n• .add (reply to contact)",
        lang
    );

    // 1. Group only
    if (!verifGroupe) {
        return sendMsg(njabuloai, fanaai, {
            title: `👥 ${title}`, body: `🚫 ${groupOnly}`, ms, isIOS, lang
        });
    }

    // 2. Admin / superUser
    if (!(verifAdmin || superUser)) {
        return sendMsg(njabuloai, fanaai, {
            title: `👥 ${title}`, body: `🚫 ${adminOnly}`, ms, isIOS, lang
        });
    }

    // 3. Bot must be admin (FIXED: checks p.id, p.phoneNumber, and p.lid)
    try {
        const meta = await njabuloai.groupMetadata(fanaai);
        const botId = normalizeJid(njabuloai.user?.id);
        const botLid = normalizeJid(njabuloai.user?.lid);

        const botParticipant = meta.participants?.find(p => {
            const pid = normalizeJid(p.id);
            const pphone = normalizeJid(p.phoneNumber);
            const plid = normalizeJid(p.lid);
            return (
                pid === botId ||
                pphone === botId ||
                (botLid && (pid === botLid || plid === botLid))
            );
        });

        if (!botParticipant || !botParticipant.admin) {
            return sendMsg(njabuloai, fanaai, {
                title: `👥 ${title}`, body: `🚫 ${botNotAdmin}`, ms, isIOS, lang
            });
        }
    } catch (e) {
        console.error("[ADD] metadata check error:", e);
    }

    // 4. Target numbers
    const targets = await getTargetNumbers(commandeOptions, njabuloai, fanaai);
    if (!targets.length) {
        return sendMsg(njabuloai, fanaai, {
            title: `👥 ${title}`, body: `❌ ${noTarget}`, ms, isIOS, lang
        });
    }

    // 5. Send confirmation poll
    try {
        const yesLabel = await translateText("✅ Confirm Add", lang);
        const noLabel = await translateText("❌ Cancel", lang);
        const numbersText = targets.map(t => `+${t.split('@')[0]}`).join("\n");

        const pollName = `👥 *${title}*\n\n📱 ${numbersText}\n\n📌 ${await translateText("Confirm adding to group?", lang)}`;

        const pollMsg = await njabuloai.sendMessage(fanaai, {
            poll: {
                name: pollName,
                values: [yesLabel, noLabel],
                selectableCount: 1
            }
        }, { quoted: ms });

        global.NJABULO_ADD_POLLS.set(pollMsg.key.id, {
            chat: fanaai,
            targets,
            yesLabel,
            noLabel,
            pollMessage: pollMsg,
            pollKey: pollMsg.key,
            originalMsg: ms,
            isIOS,
            expires: Date.now() + 300000
        });

        setTimeout(() => {
            if (global.NJABULO_ADD_POLLS.has(pollMsg.key.id)) {
                global.NJABULO_ADD_POLLS.delete(pollMsg.key.id);
            }
        }, 300000);

    } catch (e) {
        console.error("[ADD] poll send error:", e.message);
        await sendMsg(njabuloai, fanaai, {
            title: `👥 ${title}`, body: `❌ ${e.message}`, ms, isIOS, lang
        });
    }
}

// ========== REGISTER COMMAND ==========
fana({
    nomCom: "add",
    aliases: ["addmember", "adduser", "invitemember"],
    categorie: "Group",
    reaction: "➕"
}, handleAdd);

// ========== EXPORTS ==========
module.exports = {
    handleAdd,
    getTargetNumbers,
    normalizeJid,
    sendMsg
};