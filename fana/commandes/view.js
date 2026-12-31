const { fana } = require("../njabulo/fana");
const { getContentType } = require("@whiskeysockets/baileys");
const { Sticker, StickerTypes } = require("wa-sticker-formatter");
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
        console.error('Translation error:', error.message);
        return text;
    }
};

// ========== GET TRANSLATED BUTTONS ==========
async function getTranslatedButtons() {
    const lang = config.LANGUAGE || "en";
    const waChannel = await translateText("bot channel", lang);
    const mentionMessage = await translateText("*Mention the message that you want to save*", lang);
    const errorMessage = await translateText("Error sending message", lang);
    const unsupportedMessage = await translateText("Unsupported message type", lang);
    const channelLabel = await translateText("🌐 Channel", lang);
    const videoSent = await translateText("✅ *Video sent!*", lang);

    return {
        waChannel,
        mentionMessage,
        errorMessage,
        unsupportedMessage,
        channelLabel,
        videoSent
    };
}

// ========== CREATE DYNAMIC BUTTONS ==========
async function createButtons() {
    const btn = await getTranslatedButtons();
    return [{
        name: "cta_url",
        buttonParamsJson: JSON.stringify({
            display_text: btn.waChannel,
            id: "backup channel",
            url: config.GURL
        }),
    }];
}

// ========== RANDOM BANNER (for video confirm card on Android) ==========
const NJABULO_IMGS = [
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
];
const pickImg = () => NJABULO_IMGS[Math.floor(Math.random() * NJABULO_IMGS.length)];

fana({
    nomCom: "vv",
    aliases: ["send", "keep"],
    categorie: "General"
}, async (fanaai, njabuloai, commandeOptions) => {
    try {
        const { repondre, msgRepondu, superUser, ms, isIOS } = commandeOptions;
        const lang = config.LANGUAGE || "en";

        const translated = await getTranslatedButtons();
        const buttons = await createButtons();
        const channelUrl = config.GURL || "";

        // ========== Helper: send text with (Android) or without (iPhone) buttons ==========
        const sendText = async (text) => {
            if (isIOS) {
                await njabuloai.sendMessage(fanaai, {
                    text: `${text}\n\n🔗 *${translated.channelLabel}:* ${channelUrl}`
                }, { quoted: ms }).catch(() => {});
            } else {
                await njabuloai.sendMessage(fanaai, {
                    interactiveMessage: {
                        header: text,
                        buttons: buttons,
                        headerType: 1
                    }
                }, { quoted: ms }).catch(() => {});
            }
        };

        // ========== Helper: send image ==========
        const sendImage = async (media, caption) => {
            if (isIOS) {
                await njabuloai.sendMessage(fanaai, {
                    image: { url: media },
                    caption: `${caption}\n\n🔗 *${translated.channelLabel}:* ${channelUrl}`
                }, { quoted: ms }).catch(() => {});
            } else {
                await njabuloai.sendMessage(fanaai, {
                    interactiveMessage: {
                        image: { url: media },
                        header: caption,
                        headerType: 1,
                        buttons: buttons,
                    },
                }, { quoted: ms }).catch(() => {});
            }
        };

        // ========== Helper: send video ==========
        const sendVideo = async (media, caption) => {
            if (isIOS) {
                await njabuloai.sendMessage(fanaai, {
                    video: { url: media },
                    caption: `${caption}\n\n🔗 *${translated.channelLabel}:* ${channelUrl}`
                }, { quoted: ms }).catch(() => {});
            } else {
                // Android — video first, then small confirm card with button
                await njabuloai.sendMessage(fanaai, {
                    video: { url: media },
                    caption: caption
                }, { quoted: ms }).catch(() => {});

                await njabuloai.sendMessage(fanaai, {
                    interactiveMessage: {
                        image: { url: pickImg() },
                        header: translated.videoSent,
                        headerType: 1,
                        buttons: buttons,
                    },
                }, { quoted: ms }).catch(() => {});
            }
        };

        // ========== NO REPLY ==========
        if (!msgRepondu) {
            await sendText(translated.mentionMessage);
            return;
        }

        const type = getContentType(msgRepondu);

        // ========== TEXT ==========
        if (type === 'conversation') {
            await sendText(msgRepondu.conversation);
            return;
        }

        // ========== EXTENDED TEXT ==========
        if (type === 'extendedTextMessage') {
            await sendText(msgRepondu.extendedTextMessage?.text || "");
            return;
        }

        // ========== IMAGE ==========
        if (type === 'imageMessage') {
            const media = await njabuloai.downloadAndSaveMediaMessage(msgRepondu.imageMessage);
            const caption = msgRepondu.imageMessage.caption || '';

            let translatedCaption = caption;
            if (lang !== 'en' && caption) {
                translatedCaption = await translateText(caption, lang);
            }

            await sendImage(media, translatedCaption);
            return;
        }

        // ========== VIDEO ==========
        if (type === 'videoMessage') {
            const media = await njabuloai.downloadAndSaveMediaMessage(msgRepondu.videoMessage);
            const caption = msgRepondu.videoMessage.caption || '';

            let translatedCaption = caption;
            if (lang !== 'en' && caption) {
                translatedCaption = await translateText(caption, lang);
            }

            await sendVideo(media, translatedCaption);
            return;
        }

        // ========== STICKER ==========
        if (type === 'stickerMessage') {
            const media = await njabuloai.downloadAndSaveMediaMessage(msgRepondu.stickerMessage);

            let packName = 'Njabulo Jb';
            if (lang !== 'en') {
                packName = await translateText('Njabulo Jb', lang);
            }

            const stickerMess = new Sticker(media, {
                pack: packName,
                type: StickerTypes.CROPPED,
                categories: ["🤩", "🎉"],
                id: "12345",
                quality: 70,
                background: "transparent",
            });
            const stickerBuffer2 = await stickerMess.toBuffer();

            await njabuloai.sendMessage(fanaai, { sticker: stickerBuffer2 }, { quoted: ms }).catch(() => {});
            return;
        }

        // ========== UNSUPPORTED ==========
        await sendText(translated.unsupportedMessage);

    } catch (error) {
        console.error("Error in vv command:", error);
        const lang = config.LANGUAGE || "en";
        const errorText = await translateText("Error sending message", lang);
        const buttons = await createButtons();
        const { ms, isIOS } = commandeOptions;

        if (isIOS) {
            await njabuloai.sendMessage(fanaai, {
                text: `${errorText}\n\n🔗 *🌐 Channel:* ${config.GURL || ""}`
            }, { quoted: ms }).catch(() => {});
        } else {
            await njabuloai.sendMessage(fanaai, {
                interactiveMessage: {
                    header: errorText,
                    buttons: buttons,
                    headerType: 1
                }
            }, { quoted: ms }).catch(() => {});
        }
    }
});
