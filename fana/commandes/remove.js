const { fana } = require("../njabulo/fana");
const config = require("../set");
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

// ========== GET TARGET USER (mention → reply → number) ==========
function getTargetUser(commandeOptions) {
    const { arg, ms, auteurMsgRepondu } = commandeOptions;

    // 1. Mention (@tag)
    const mentioned = ms.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
    if (mentioned.length > 0) {
        return normalizeJid(mentioned[0]);
    }

    // 2. Reply to a message
    if (auteurMsgRepondu) {
        return normalizeJid(auteurMsgRepondu);
    }

    // 3. Phone number argument
    if (arg && arg[0]) {
        const num = arg.join('').replace(/[^0-9]/g, '');
        if (num.length >= 10) {
            return `${num}@s.whatsapp.net`;
        }
    }

    return null;
}

// ========== CORE REMOVE HANDLER (exported) ==========
async function handleRemove(fanaai, njabuloai, commandeOptions) {
    const { verifGroupe, verifAdmin, superUser, ms, isIOS } = commandeOptions;
    const lang = config.LANGUAGE || "en";

    const groupOnly = await translateText("This command is for group use only.", lang);
    const adminOnly = await translateText("Only group admins can use this command.", lang);
    const noTarget = await translateText("Please reply, mention @user, or provide a number.\n\n*Examples:*\n• .remove (reply to message)\n• .remove @user\n• .remove 26777821911", lang);
    const userNotFound = await translateText("User not found in the group.", lang);
    const cannotRemoveAdmin = await translateText("Cannot remove an admin.", lang);
    const cannotRemoveOwner = await translateText("Cannot remove the group owner.", lang);
    const cannotRemoveBot = await translateText("Cannot remove the bot itself.", lang);
    const removedTitle = await translateText("MEMBER REMOVED", lang);
    const failTitle = await translateText("REMOVE FAILED", lang);
    const title = await translateText("REMOVE MEMBER", lang);

    // GROUP ONLY
    if (!verifGroupe) {
        return sendMsg(njabuloai, fanaai, {
            title: `👢 ${title}`, body: `🚫 ${groupOnly}`, ms, isIOS, lang
        });
    }

    // ADMIN / OWNER ONLY
    if (!(verifAdmin || superUser)) {
        return sendMsg(njabuloai, fanaai, {
            title: `👢 ${title}`, body: `🚫 ${adminOnly}`, ms, isIOS, lang
        });
    }

    // TARGET
    const target = getTargetUser(commandeOptions);
    if (!target) {
        return sendMsg(njabuloai, fanaai, {
            title: `👢 ${title}`, body: `❌ ${noTarget}`, ms, isIOS, lang
        });
    }

    try {
        const metadata = await njabuloai.groupMetadata(fanaai);
        const participant = metadata.participants?.find(p => normalizeJid(p.id) === target);

        if (!participant) {
            return sendMsg(njabuloai, fanaai, {
                title: `👢 ${title}`, body: `❌ ${userNotFound}`, ms, isIOS, lang
            });
        }

        if (metadata.owner && normalizeJid(metadata.owner) === target) {
            return sendMsg(njabuloai, fanaai, {
                title: `👢 ${title}`, body: `🚫 ${cannotRemoveOwner}`, ms, isIOS, lang
            });
        }

        if (participant.admin) {
            return sendMsg(njabuloai, fanaai, {
                title: `👢 ${title}`, body: `🚫 ${cannotRemoveAdmin}`, ms, isIOS, lang
            });
        }

        const botId = normalizeJid(njabuloai.user.id);
        if (target === botId) {
            return sendMsg(njabuloai, fanaai, {
                title: `👢 ${title}`, body: `🚫 ${cannotRemoveBot}`, ms, isIOS, lang
            });
        }

        // PERFORM REMOVE
        await njabuloai.groupParticipantsUpdate(fanaai, [target], "remove");

        const removedText = await translateText("has been removed from the group", lang);
        const displayNum = target.split('@')[0];
        const successBody = `✅ @${displayNum} ${removedText}`;

        return sendMsg(njabuloai, fanaai, {
            title: `👢 ${removedTitle}`, body: successBody, ms, isIOS, lang
        });

    } catch (e) {
        console.error("[REMOVE] Error:", e);
        const errMsg = await translateText(`Failed: ${e.message}`, lang);
        return sendMsg(njabuloai, fanaai, {
            title: `👢 ${failTitle}`, body: `❌ ${errMsg}`, ms, isIOS, lang
        });
    }
}

// ========== REGISTER COMMAND ==========
fana({
    nomCom: "remove",
    aliases: ["kick", "removemember", "rm"],
    categorie: "Group",
    reaction: "👢"
}, handleRemove);

// ========== EXPORTS (for index.js or other modules) ==========
module.exports = {
    handleRemove,
    getTargetUser,
    normalizeJid,
    sendMsg
};