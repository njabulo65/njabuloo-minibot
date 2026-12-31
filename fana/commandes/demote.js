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

// ========== SEND ADMIN MESSAGE WITH BUTTONS ==========
async function sendAdminMsg(njabuloai, fanaai, { header, body, buttons, ms, image }) {
    return await njabuloai.sendMessage(fanaai, {
        interactiveMessage: {
            image: { url: image || getRandomImage() },
            header: header,
            body: { text: body },
            buttons: buttons,
            headerType: 1
        }
    }, { quoted: ms }).catch(() => {});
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

// ========== FIND PARTICIPANT (supports @lid / phoneNumber) ==========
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

// ========== GET TARGET USER ==========
function getTargetUser(commandeOptions) {
    const { utilisateur, arg, ms, msgRepondu, auteurMsgRepondu } = commandeOptions;

    if (utilisateur) return utilisateur;

    const mentionedJid = ms.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
    if (mentionedJid.length > 0) return mentionedJid[0];

    if (auteurMsgRepondu) return auteurMsgRepondu;

    if (msgRepondu) {
        if (msgRepondu.key && msgRepondu.key.participant) return msgRepondu.key.participant;
        if (msgRepondu.participant) return msgRepondu.participant;
        if (msgRepondu.key && msgRepondu.key.remoteJid && !msgRepondu.key.remoteJid.includes('@g.us')) {
            return msgRepondu.key.remoteJid;
        }
        if (msgRepondu.message?.extendedTextMessage?.contextInfo?.participant) {
            return msgRepondu.message.extendedTextMessage.contextInfo.participant;
        }
    }

    if (arg && arg[0]) {
        const number = arg[0].replace(/[^0-9]/g, '');
        if (number.length >= 9) {
            return `${number}@s.whatsapp.net`;
        }
    }

    return null;
}

// ================================================================
//   SHARED PROMOTE / DEMOTE ACTION
// ================================================================
async function applyAdminAction(njabuloai, fanaai, ms, targetUser, action, lang) {
    const randomImage = getRandomImage();
    const buttons = await getButtons(lang);

    const isPromote = action === 'promote';

    const promoteText = await translateText("PROMOTE", lang);
    const demoteText = await translateText("DEMOTE", lang);
    const failedText = await translateText("Failed. Make sure I'm an admin and the user is in the group.", lang);
    const cannotPromoteOwnerText = await translateText("Cannot promote the group owner.", lang);
    const cannotDemoteOwnerText = await translateText("Cannot demote the group owner.", lang);
    const alreadyAdminText = await translateText("User is already an admin.", lang);
    const notAdminText = await translateText("User is not an admin.", lang);
    const userNotFoundText = await translateText("User not found in the group.", lang);
    const promotedText = await translateText("has been promoted to group admin", lang);
    const demotedText = await translateText("has been demoted from group admin", lang);

    const header = `🔃 ${isPromote ? promoteText : demoteText}`;

    try {
        const metadata = await njabuloai.groupMetadata(fanaai);
        const participant = findParticipant(metadata, targetUser);

        if (!participant) {
            return await sendAdminMsg(njabuloai, fanaai, {
                image: randomImage,
                header,
                body: `❌ ${userNotFoundText}`,
                buttons,
                ms
            });
        }

        const updateJid = participant.id;
        const owner = metadata.owner ? normalizeJid(metadata.owner) : '';
        const isOwner =
            owner &&
            (owner === normalizeJid(participant.id) ||
                (participant.phoneNumber && owner === normalizeJid(participant.phoneNumber)));

        if (isPromote) {
            if (participant.admin) {
                return await sendAdminMsg(njabuloai, fanaai, {
                    image: randomImage,
                    header,
                    body: `⚠️ ${alreadyAdminText}`,
                    buttons,
                    ms
                });
            }
            if (isOwner) {
                return await sendAdminMsg(njabuloai, fanaai, {
                    image: randomImage,
                    header,
                    body: `🚫 ${cannotPromoteOwnerText}`,
                    buttons,
                    ms
                });
            }

            await njabuloai.groupParticipantsUpdate(fanaai, [updateJid], "promote");

            const mention = updateJid.split("@")[0];
            return await sendAdminMsg(njabuloai, fanaai, {
                image: randomImage,
                header,
                body: `🎊 @${mention} ${promotedText}! 🎊`,
                buttons,
                ms
            });
        } else {
            if (!participant.admin) {
                return await sendAdminMsg(njabuloai, fanaai, {
                    image: randomImage,
                    header,
                    body: `⚠️ ${notAdminText}`,
                    buttons,
                    ms
                });
            }
            if (isOwner) {
                return await sendAdminMsg(njabuloai, fanaai, {
                    image: randomImage,
                    header,
                    body: `🚫 ${cannotDemoteOwnerText}`,
                    buttons,
                    ms
                });
            }

            await njabuloai.groupParticipantsUpdate(fanaai, [updateJid], "demote");

            const mention = updateJid.split("@")[0];
            return await sendAdminMsg(njabuloai, fanaai, {
                image: randomImage,
                header,
                body: `@${mention} ${demotedText}!`,
                buttons,
                ms
            });
        }
    } catch (e) {
        console.error('Admin action error:', e);
        const msg = (e.message || e).toString();
        let body = `❌ ${e.message || e}`;
        if (msg.includes('forbidden') || msg.includes('not-authorized') || msg.includes('403')) {
            body = `❌ ${failedText}`;
        }
        return await sendAdminMsg(njabuloai, fanaai, {
            image: randomImage,
            header,
            body,
            buttons,
            ms
        });
    }
}

// ================================================================
//   🗳️ ADMIN POLL STATE
// ================================================================
if (!global.NJABULO_ADMIN_POLLS) global.NJABULO_ADMIN_POLLS = new Map();
if (!global.NJABULO_ADMIN_POLL_SOCKET) global.NJABULO_ADMIN_POLL_SOCKET = null;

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

// ========== DETECT POLL ACTION ==========
function detectAction(chosen, labels) {
    if (!chosen) return null;
    if (chosen === labels.promote) return 'promote';
    if (chosen === labels.demote) return 'demote';

    const c = String(chosen).toLowerCase();
    if (c.includes('promote')) return 'promote';
    if (c.includes('demote')) return 'demote';
    return null;
}

// ========== ATTACH POLL LISTENER ==========
function attachAdminPollListener(njabuloai) {
    if (global.NJABULO_ADMIN_POLL_SOCKET === njabuloai) return;
    global.NJABULO_ADMIN_POLL_SOCKET = njabuloai;
    console.log("✅ Admin poll listener attached");

    njabuloai.ev.on('messages.upsert', async (update) => {
        try {
            for (const msg of (update.messages || [])) {
                if (!msg.message?.pollUpdateMessage) continue;

                const pollUpdate = msg.message.pollUpdateMessage;
                const pollKey = pollUpdate.pollCreationMessageKey;
                if (!pollKey?.id) continue;

                const storedData = global.NJABULO_ADMIN_POLLS.get(pollKey.id);
                if (!storedData) continue;

                if (Date.now() > storedData.expires) {
                    global.NJABULO_ADMIN_POLLS.delete(pollKey.id);
                    continue;
                }

                const selectedNames = await resolveVoteNames(pollUpdate, storedData, msg, njabuloai);
                if (!selectedNames.length) continue;

                const chosen = selectedNames[0];
                const action = detectAction(chosen, storedData.labels);
                if (!action) continue;

                // Only group admins can vote
                try {
                    const voterJid = normalizeJid(msg.key?.participant || msg.key?.remoteJid);
                    const meta = await njabuloai.groupMetadata(storedData.chat);
                    const voter = findParticipant(meta, voterJid);
                    if (!voter?.admin) {
                        await sendAdminMsg(njabuloai, storedData.chat, {
                            header: `🗳️ ${await translateText("ADMIN POLL", storedData.lang)}`,
                            body: `🚫 ${await translateText("Only group admins can vote on this poll.", storedData.lang)}`,
                            buttons: await getButtons(storedData.lang),
                            ms: storedData.originalMsg
                        });
                        continue;
                    }
                } catch (e) {}

                global.NJABULO_ADMIN_POLLS.delete(pollKey.id);

                try {
                    await njabuloai.sendMessage(storedData.chat, {
                        react: { text: '📥', key: storedData.pollKey }
                    });
                } catch (e) {}

                await applyAdminAction(
                    njabuloai,
                    storedData.chat,
                    storedData.originalMsg,
                    storedData.targetUser,
                    action,
                    storedData.lang
                );

                try {
                    await njabuloai.sendMessage(storedData.chat, {
                        react: { text: '✅', key: storedData.pollKey }
                    });
                } catch (e) {}

                console.log(`[ADMIN POLL] applied action=${action}`);
            }
        } catch (err) {
            console.error('[ADMIN POLL] listener error:', err);
        }
    });
}

// ========== PROMOTE COMMAND ==========
fana({
    nomCom: "promote",
    aliases: ["makeadmin", "setadmin"],
    categorie: 'Group',
    reaction: "🔃"
}, async (fanaai, njabuloai, commandeOptions) => {
    const { verifGroupe, verifAdmin, superUser, ms } = commandeOptions;
    const lang = config.LANGUAGE || "en";

    const groupOnlyText = await translateText("This command is for group use only.", lang);
    const adminOnlyText = await translateText("Only group admins can use this command.", lang);
    const noUserText = await translateText("Please mention, reply, or provide a number to promote.", lang);
    const promoteText = await translateText("PROMOTE", lang);

    const randomImage = getRandomImage();
    const buttons = await getButtons(lang);

    if (!verifGroupe) {
        return await sendAdminMsg(njabuloai, fanaai, {
            image: randomImage,
            header: `🔃 ${promoteText}`,
            body: `🚫 ${groupOnlyText}`,
            buttons,
            ms
        });
    }

    if (!(verifAdmin || superUser)) {
        return await sendAdminMsg(njabuloai, fanaai, {
            image: randomImage,
            header: `🔃 ${promoteText}`,
            body: `🚫 ${adminOnlyText}`,
            buttons,
            ms
        });
    }

    const targetUser = getTargetUser(commandeOptions);
    if (!targetUser) {
        return await sendAdminMsg(njabuloai, fanaai, {
            image: randomImage,
            header: `🔃 ${promoteText}`,
            body: `❌ ${noUserText}`,
            buttons,
            ms
        });
    }

    await applyAdminAction(njabuloai, fanaai, ms, targetUser, 'promote', lang);
});

// ========== DEMOTE COMMAND ==========
fana({
    nomCom: "demote",
    aliases: ["removeadmin", "unadmin"],
    categorie: 'Group',
    reaction: "🔃"
}, async (fanaai, njabuloai, commandeOptions) => {
    const { verifGroupe, verifAdmin, superUser, ms } = commandeOptions;
    const lang = config.LANGUAGE || "en";

    const groupOnlyText = await translateText("This command is for group use only.", lang);
    const adminOnlyText = await translateText("Only group admins can use this command.", lang);
    const noUserText = await translateText("Please mention, reply, or provide a number to demote.", lang);
    const demoteText = await translateText("DEMOTE", lang);

    const randomImage = getRandomImage();
    const buttons = await getButtons(lang);

    if (!verifGroupe) {
        return await sendAdminMsg(njabuloai, fanaai, {
            image: randomImage,
            header: `🔃 ${demoteText}`,
            body: `🚫 ${groupOnlyText}`,
            buttons,
            ms
        });
    }

    if (!(verifAdmin || superUser)) {
        return await sendAdminMsg(njabuloai, fanaai, {
            image: randomImage,
            header: `🔃 ${demoteText}`,
            body: `🚫 ${adminOnlyText}`,
            buttons,
            ms
        });
    }

    const targetUser = getTargetUser(commandeOptions);
    if (!targetUser) {
        return await sendAdminMsg(njabuloai, fanaai, {
            image: randomImage,
            header: `🔃 ${demoteText}`,
            body: `❌ ${noUserText}`,
            buttons,
            ms
        });
    }

    await applyAdminAction(njabuloai, fanaai, ms, targetUser, 'demote', lang);
});

// ================================================================
//   🗳️ POLL COMMAND: .adminpoll
// ================================================================
fana({
    nomCom: "adminpoll",
    aliases: ["rolepoll", "promotepoll", "demotepoll", "adminaction"],
    categorie: 'Group',
    reaction: "🗳️"
}, async (fanaai, njabuloai, commandeOptions) => {
    const { verifGroupe, verifAdmin, superUser, ms } = commandeOptions;
    const lang = config.LANGUAGE || "en";
    attachAdminPollListener(njabuloai);

    const groupOnlyText = await translateText("This command is for group use only.", lang);
    const adminOnlyText = await translateText("Only group admins can use this command.", lang);
    const noUserText = await translateText("Please mention, reply, or provide a number first.", lang);

    const randomImage = getRandomImage();
    const buttons = await getButtons(lang);
    const header = `🗳️ ${await translateText("ADMIN POLL", lang)}`;

    if (!verifGroupe) {
        return await sendAdminMsg(njabuloai, fanaai, {
            image: randomImage, header, body: `🚫 ${groupOnlyText}`, buttons, ms
        });
    }

    if (!(verifAdmin || superUser)) {
        return await sendAdminMsg(njabuloai, fanaai, {
            image: randomImage, header, body: `🚫 ${adminOnlyText}`, buttons, ms
        });
    }

    const targetUser = getTargetUser(commandeOptions);
    if (!targetUser) {
        return await sendAdminMsg(njabuloai, fanaai, {
            image: randomImage, header, body: `❌ ${noUserText}`, buttons, ms
        });
    }

    const promoteLabel = await translateText("✅ Promote", lang);
    const demoteLabel = await translateText("❌ Demote", lang);

    const mention = targetUser.split("@")[0];
    const pollName =
        `👑 *${await translateText("ADMIN ACTION", lang)}*\n` +
        `👤 ${await translateText("Target:", lang)} @${mention}\n\n` +
        `_${await translateText("Vote to choose action:", lang)}_`;

    try {
        const pollMsg = await njabuloai.sendMessage(fanaai, {
            poll: {
                name: pollName,
                values: [promoteLabel, demoteLabel],
                selectableCount: 1
            }
        }, { quoted: ms });

        global.NJABULO_ADMIN_POLLS.set(pollMsg.key.id, {
            chat: fanaai,
            targetUser,
            lang,
            labels: { promote: promoteLabel, demote: demoteLabel },
            pollMessage: pollMsg,
            pollKey: pollMsg.key,
            originalMsg: ms,
            expires: Date.now() + 300000
        });

        setTimeout(() => {
            if (global.NJABULO_ADMIN_POLLS.has(pollMsg.key.id)) {
                global.NJABULO_ADMIN_POLLS.delete(pollMsg.key.id);
            }
        }, 300000);

        console.log(`[ADMIN POLL] Sent: ${pollMsg.key.id}`);
    } catch (e) {
        console.error("[ADMIN POLL] send error:", e.message);
        await sendAdminMsg(njabuloai, fanaai, {
            image: randomImage,
            header,
            body: `❌ ${e.message}`,
            buttons,
            ms
        });
    }
});
