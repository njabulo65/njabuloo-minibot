const { fana } = require("../njabulo/fana");
const config = require("../set");
const { downloadContentFromMessage } = require("@whiskeysockets/baileys");
const axios = require("axios");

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

// ========== DEFAULT CHANNEL JID ==========
const DEFAULT_CHANNEL_JID = config.CHANNEL_JID || config.CHANNEL || "120363433099981195@newsletter";

// ========== BUTTONS (ANDROID) ==========
async function getButtons(lang) {
    return [
        {
            name: "cta_url",
            buttonParamsJson: JSON.stringify({
                display_text: await translateText("🌐 Channel", lang),
                id: "backup channel",
                url: config.GURL || "https://whatsapp.com/channel/0029VbE0fXdBVJkvka7HPw3m"
            }),
        },
    ];
}

// ========== SEND STATUS REPLY (ANDROID) ==========
async function sendStatusMsg(njabuloai, fanaai, { header, body, ms, lang }) {
    const buttons = await getButtons(lang);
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

// ========== MEDIA BUFFER HELPER ==========
async function getBuffer(msg, type) {
    const stream = await downloadContentFromMessage(msg, type);
    let buffer = Buffer.from([]);
    for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);
    return buffer;
}

// ========== GROUP STATUS CONTEXT ==========
function groupStatusContext(sourceType) {
    return {
        isGroupStatus: true,
        statusSourceType: sourceType,
        statusAttributions: [{ type: 10 }],
        statusAudienceMetadata: { audienceType: "CLOSE_FRIENDS" },
    };
}

// ========== CHANNEL STATUS CONTEXT ==========
function channelStatusContext(sourceType) {
    return {
        isGroupStatus: false,
        statusSourceType: sourceType,
        statusAttributions: [{ type: 10 }],
        statusAudienceMetadata: { audienceType: "CLOSE_FRIENDS" },
    };
}

// ========== EXTRACT MEDIA / TEXT FROM MSG OR QUOTED ==========
function extractStatusSource(ms, msgRepondu, inlineText) {
    let caption = null;
    let sourceMsg = null;
    let mediaType = null;
    const quoted = msgRepondu;

    const content = ms.message || {};

    // Unwrap view once direct
    let direct = content;
    if (content.viewOnceMessage?.message) direct = content.viewOnceMessage.message;
    else if (content.viewOnceMessageV2?.message) direct = content.viewOnceMessageV2.message;
    else if (content.viewOnceMessageV2Extension?.message) direct = content.viewOnceMessageV2Extension.message;

    if (direct.imageMessage) {
        sourceMsg = direct.imageMessage;
        mediaType = "image";
        caption = direct.imageMessage?.caption || inlineText || null;
    } else if (direct.videoMessage) {
        sourceMsg = direct.videoMessage;
        mediaType = "video";
        caption = direct.videoMessage?.caption || inlineText || null;
    } else if (direct.audioMessage) {
        sourceMsg = direct.audioMessage;
        mediaType = "audio";
    } else if (quoted) {
        let q = quoted;
        if (quoted.viewOnceMessage?.message) q = quoted.viewOnceMessage.message;
        else if (quoted.viewOnceMessageV2?.message) q = quoted.viewOnceMessageV2.message;
        else if (quoted.viewOnceMessageV2Extension?.message) q = quoted.viewOnceMessageV2Extension.message;

        if (q.imageMessage) {
            sourceMsg = q.imageMessage;
            mediaType = "image";
            caption = q.imageMessage?.caption || inlineText || null;
        } else if (q.videoMessage) {
            sourceMsg = q.videoMessage;
            mediaType = "video";
            caption = q.videoMessage?.caption || inlineText || null;
        } else if (q.audioMessage) {
            sourceMsg = q.audioMessage;
            mediaType = "audio";
        } else if (q.conversation) {
            caption = q.conversation || inlineText || null;
        } else if (q.extendedTextMessage?.text) {
            caption = q.extendedTextMessage.text || inlineText || null;
        }
    } else {
        caption = inlineText || null;
    }

    return { sourceMsg, mediaType, caption };
}

// ========== SEND MEDIA/TEXT TO TARGET (GROUP OR CHANNEL) ==========
async function postStatusToTarget(njabuloai, targetJid, { sourceMsg, mediaType, caption }, contextFn) {
    if (mediaType === "image") {
        const buffer = await getBuffer(sourceMsg, "image");
        const messageObj = { image: buffer, contextInfo: contextFn("IMAGE") };
        if (caption) messageObj.caption = caption;
        await njabuloai.sendMessage(targetJid, messageObj);
    } else if (mediaType === "video") {
        const buffer = await getBuffer(sourceMsg, "video");
        const messageObj = { video: buffer, contextInfo: contextFn("VIDEO") };
        if (caption) messageObj.caption = caption;
        await njabuloai.sendMessage(targetJid, messageObj);
    } else if (mediaType === "audio") {
        const buffer = await getBuffer(sourceMsg, "audio");
        await njabuloai.sendMessage(targetJid, {
            audio: buffer,
            mimetype: "audio/mp4",
            contextInfo: contextFn("AUDIO"),
        });
    } else {
        await njabuloai.sendMessage(targetJid, {
            text: caption,
            contextInfo: contextFn("TEXT"),
        });
    }
}

// ========== GROUP STATUS COMMAND ==========
fana({
    nomCom: "gstatus",
    aliases: ["groupstatus", "gs"],
    categorie: "Group",
    reaction: "👥",
}, async (fanaai, njabuloai, commandeOptions) => {
    const { repondre, verifGroupe, arg, ms, msgRepondu, prefixe } = commandeOptions;
    const lang = config.LANGUAGE || "en";

    const groupStatusText = await translateText("GROUP STATUS", lang);
    const replyToMediaText = await translateText("Reply to media and provide a group link or JID.", lang);
    const exampleText = await translateText("Example", lang);
    const invalidLinkText = await translateText("Invalid or expired group link.", lang);
    const invalidJidText = await translateText("Invalid group link or JID.", lang);
    const errorText = await translateText("Error", lang);
    const postedText = await translateText("Status posted to group!", lang);
    const replyImageText = await translateText("Reply to an image, video, audio, or include text.", lang);

    const react = (emoji) => njabuloai.sendMessage(fanaai, { react: { text: emoji, key: ms.key } }).catch(() => {});

    try {
        const afterCmd = (arg || []).join(" ").trim();

        let targetGroupJid = null;
        let inlineText = null;

        if (verifGroupe) {
            targetGroupJid = fanaai;
            inlineText = afterCmd || null;
        } else {
            if (!afterCmd) {
                await react("❌");
                return await sendStatusMsg(njabuloai, fanaai, {
                    header: `👥 ${groupStatusText}`,
                    body: `${replyToMediaText}\n\n📌 ${exampleText}:\n${prefixe}gstatus https://chat.whatsapp.com/xxxxx\n${prefixe}gstatus 120363@g.us`,
                    ms,
                    lang
                });
            }
            const parts = afterCmd.split(/\s+/);
            const input = parts[0];
            const rest = parts.slice(1).join(" ").trim();

            if (input.includes("chat.whatsapp.com")) {
                let code;
                try {
                    const url = new URL(input);
                    code = url.pathname.replace(/^\/+/, "");
                } catch {
                    code = input.split("/").pop();
                }
                try {
                    const res = await njabuloai.groupGetInviteInfo(code);
                    targetGroupJid = res?.id || res?.groupId || res?.gid;
                    if (!targetGroupJid) throw new Error("no id");
                } catch {
                    await react("❌");
                    return await sendStatusMsg(njabuloai, fanaai, {
                        header: `👥 ${groupStatusText}`,
                        body: `❌ ${invalidLinkText}`,
                        ms,
                        lang
                    });
                }
            } else if (input.includes("@g.us")) {
                targetGroupJid = input.trim();
            } else {
                await react("❌");
                return await sendStatusMsg(njabuloai, fanaai, {
                    header: `👥 ${groupStatusText}`,
                    body: `❌ ${invalidJidText}`,
                    ms,
                    lang
                });
            }

            inlineText = rest || null;
        }

        await react("⌛");

        const { sourceMsg, mediaType, caption } = extractStatusSource(ms, msgRepondu, inlineText);

        if (!mediaType && !caption) {
            await react("❌");
            return await sendStatusMsg(njabuloai, fanaai, {
                header: `👥 ${groupStatusText}`,
                body: `${replyImageText}\n\n📌 ${exampleText}: ${prefixe}gstatus Check out this update!`,
                ms,
                lang
            });
        }

        await postStatusToTarget(njabuloai, targetGroupJid, { sourceMsg, mediaType, caption }, groupStatusContext);

        await react("✅");
        if (!verifGroupe) {
            return await sendStatusMsg(njabuloai, fanaai, {
                header: `👥 ${groupStatusText}`,
                body: `✅ ${postedText}`,
                ms,
                lang
            });
        }
    } catch (error) {
        console.error("GStatus Error:", error);
        await react("❌");
        return await sendStatusMsg(njabuloai, fanaai, {
            header: `👥 ${groupStatusText}`,
            body: `❌ ${errorText}: ${error.message}`,
            ms,
            lang
        });
    }
});

// ========== CHANNEL STATUS COMMAND (NEW) ==========
fana({
    nomCom: "channel-status",
    aliases: ["channelstatus", "cs", "cstatus"],
    categorie: "General",
    reaction: "📢",
}, async (fanaai, njabuloai, commandeOptions) => {
    const { repondre, arg, ms, msgRepondu, prefixe, superUser } = commandeOptions;
    const lang = config.LANGUAGE || "en";

    const channelStatusText = await translateText("CHANNEL STATUS", lang);
    const replyImageText = await translateText("Reply to an image, video, audio, or include text.", lang);
    const exampleText = await translateText("Example", lang);
    const postedText = await translateText("Status posted to channel!", lang);
    const errorText = await translateText("Error", lang);
    const onlyOwnerText = await translateText("Only bot owner can post channel status.", lang);

    const react = (emoji) => njabuloai.sendMessage(fanaai, { react: { text: emoji, key: ms.key } }).catch(() => {});

    if (!superUser) {
        return await sendStatusMsg(njabuloai, fanaai, {
            header: `📢 ${channelStatusText}`,
            body: `🚫 ${onlyOwnerText}`,
            ms,
            lang
        });
    }

    try {
        const inlineText = (arg || []).join(" ").trim() || null;
        const targetChannelJid = DEFAULT_CHANNEL_JID;

        await react("⌛");

        const { sourceMsg, mediaType, caption } = extractStatusSource(ms, msgRepondu, inlineText);

        if (!mediaType && !caption) {
            await react("❌");
            return await sendStatusMsg(njabuloai, fanaai, {
                header: `📢 ${channelStatusText}`,
                body: `${replyImageText}\n\n📌 ${exampleText}: ${prefixe}channel-status Check out this update!`,
                ms,
                lang
            });
        }

        await postStatusToTarget(njabuloai, targetChannelJid, { sourceMsg, mediaType, caption }, channelStatusContext);

        await react("✅");
        return await sendStatusMsg(njabuloai, fanaai, {
            header: `📢 ${channelStatusText}`,
            body: `✅ ${postedText}`,
            ms,
            lang
        });

    } catch (error) {
        console.error("ChannelStatus Error:", error);
        await react("❌");
        return await sendStatusMsg(njabuloai, fanaai, {
            header: `📢 ${channelStatusText}`,
            body: `❌ ${errorText}: ${error.message}`,
            ms,
            lang
        });
    }
});
