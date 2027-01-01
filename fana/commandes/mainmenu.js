const { fana } = require("../njabulo/fana");
const config = require("../set");
const { generateWAMessageContent, generateWAMessageFromContent } = require('@whiskeysockets/baileys');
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

// ========== GET TRANSLATED TEXT ==========
async function getTranslatedText(text) {
    const lang = config.LANGUAGE || "en";
    return await translateText(text, lang);
}

// ========== SHARED IMAGE LIST ==========
const njabulox = [
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg4.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg5.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png"
];
const pickImg = () => njabulox[Math.floor(Math.random() * njabulox.length)];

const QUOTED_CONTACT = {
    key: {
        fromMe: false,
        participant: `0@s.whatsapp.net`,
        remoteJid: "status@broadcast"
    },
    message: {
        contactMessage: {
            displayName: "ɳʝαႦυʅσ ʝႦ",
            vcard: `BEGIN:VCARD\nVERSION:3.0\nN:Njabulo-Jb;BOT;;;\nFN:Njabulo-Jb\nitem1.TEL;waid=26777821911:+26777821911\nitem1.X-ABLabel:Bot\nEND:VCARD`
        }
    }
};

// ========== ORIGINAL CARD SENDER (KEPT EXACTLY LIKE YOURS) ==========
async function sendCardMenu(fanaai, njabuloai, commandeOptions, menuText) {
    const { repondre, ms, isIOS } = commandeOptions;
    try {
        const randomNjabulourl = pickImg();
        if (!randomNjabulourl) {
            console.error("Error: No image URL found.");
            repondre(await getTranslatedText("An error occurred: No image URL found."));
            return;
        }

        await njabuloai.sendPresenceUpdate('composing', fanaai).catch(() => {});

        if (isIOS) {
            const caption =
`╭───────────⊷
┊▢ *${await getTranslatedText("NAME: Njabulo JB")}*
┌┤

${menuText}

┌┤
╰──────────────⊷⳹

🔗 *${await getTranslatedText("𝗪𝗮 𝗖𝗵𝗮𝗻𝗻𝗲𝗹")}:* ${config.GURL}`;
            await njabuloai.sendMessage(fanaai, { image: { url: randomNjabulourl }, caption }, { quoted: ms });
            return;
        }

        const cards = [
            {
                header: {
                    title: `╭───────────⊷
┊▢ *${await getTranslatedText("NAME: Njabulo JB")}*
┌┤`,
                    hasMediaAttachment: true,
                    imageMessage: (await generateWAMessageContent({ image: { url: randomNjabulourl } }, { upload: njabuloai.waUploadToServer })).imageMessage,
                },
                body: {
                    text: menuText,
                },
                footer: {
                    text: ` ┌┤
╰──────────────⊷⳹ `,
                },
                nativeFlowMessage: {
                    buttons: [
                        {
                            name: "cta_url",
                            buttonParamsJson: JSON.stringify({
                                display_text: await getTranslatedText("𝗪𝗮 𝗖𝗵𝗮𝗻𝗻𝗲𝗹"),
                                url: config.GURL
                            }),
                        },
                    ],
                },
            },
        ];

        const message = generateWAMessageFromContent(
            fanaai,
            {
                viewOnceMessage: {
                    message: {
                        messageContextInfo: {
                            deviceListMetadata: {},
                            deviceListMetadataVersion: 2,
                        },
                        interactiveMessage: {
                            header: { text: await getTranslatedText(`🔍 System Info`) },
                            body: { text: await getTranslatedText(`*ｃｏｍｐｌｅｔｅｄ✘*`) },
                            headerType: 1,
                            carouselMessage: { cards },
                        },
                    },
                },
            },
            { quoted: QUOTED_CONTACT }
        );
        await njabuloai.relayMessage(fanaai, message.message, { messageId: message.key.id });
    } catch (e) {
        console.error("Error in menu command:", e);
        repondre(await getTranslatedText(`An error occurred: ${e.message}`));
    }
}

// ========== 1. DOWNLOAD MENU ==========
fana({
    nomCom: "download-menu",
    aliases: ["downloadmenu", "dlmenu"],
    categorie: "General",
    reaction: "📌",
    use: ".download-menu",
}, async (fanaai, njabuloai, commandeOptions) => {
    console.log('Command triggered!');
    const menuText = `⏳ ᴅᴏᴡɴʟᴏᴀᴅ
*①* .ᴀᴘᴋ  
*②* .ᴘʟᴀʏsᴛᴏʀᴇ  
*③* .ғᴀᴄᴇʙᴏᴏᴋ / .ғʙ  
*④* .ᴛɪᴋᴛᴏᴋ  
*⑤* .ʏᴏᴜᴛᴜʙᴇ / .ᴠɪᴅᴇᴏ  
*⑥* .ʏᴛs  
*⑦* .ᴘʟᴀʏ / .ᴍᴜsɪᴄ  
*⑧* .ᴠɪᴅᴇᴏ  
*⑨* .ɪᴍɢ  
*⑩* .ɪᴍᴀɢᴇ  
*⑪* .ʟʏʀɪᴄs  
*⑫* .sʟʏʀɪᴄs  
*⑬* .sʜᴀᴢᴀᴍ  
*⑭* .ᴜʀʟ`;
    await sendCardMenu(fanaai, njabuloai, commandeOptions, menuText);
});

// ========== 2. CONVERSION MENU ==========
fana({
    nomCom: "conversion-menu",
    aliases: ["conversionmenu", "convmenu"],
    categorie: "General",
    reaction: "📌",
    use: ".conversion-menu",
}, async (fanaai, njabuloai, commandeOptions) => {
    console.log('Command triggered!');
    const menuText = `⚡ ᴄᴏɴᴠᴇʀsɪᴏɴ
*①* .ʙɪʙʟᴇ  
*②* .ғᴀɴᴄʏ  
*③* .sᴛɪᴄᴋᴇʀ  
*④* .sᴛɪᴄᴋᴇʀᴠᴏɪᴄᴇ / .ᴀᴜᴅɪᴏsᴛɪᴄᴋᴇʀ  
*⑤* .ᴛᴏɪᴍɢ  
*⑥* .ᴏʙғᴜsᴄᴀᴛᴇ

_ℹ️ WhatsApp stickers are WebP — they cannot carry audio. Use .toimg or send audio separately._`;
    await sendCardMenu(fanaai, njabuloai, commandeOptions, menuText);
});

// ========== 3. GROUP MENU ==========
fana({
    nomCom: "group-menu",
    aliases: ["groupmenu", "gmenu"],
    categorie: "General",
    reaction: "📌",
    use: ".group-menu",
}, async (fanaai, njabuloai, commandeOptions) => {
    console.log('Command triggered!');
    const menuText = `⛱️ɢʀᴏᴜᴘ
*①* .ᴀɴᴛɪʟɪɴᴋ
*②* .ᴀɴᴛɪʟɪɴᴋᴡᴀʀɴ / .ʟɪɴᴋᴡᴀʀɴ
*③* .ᴀɴᴛɪʟɪɴᴋᴅᴇʟᴇᴛᴇ / .ʟɪɴᴋʀᴇᴍᴏᴠᴇ
*④* .ʟɪɴᴋᴅᴇʟ / .ʟɪɴᴋᴍᴏᴅᴇ
*⑤* .ʟɪɴᴋᴏғғ
*⑥* .ʀᴇsᴇᴛᴡᴀʀɴs
*⑦* .ᴀɴᴛɪsᴛɪᴄᴋᴇʀ
*⑧* .sᴛɪᴄᴋᴇʀʀᴇᴍᴏᴠᴇ / .sᴛɪᴄᴋᴇʀᴅᴇʟ
*⑨* .sᴛɪᴄᴋᴇʀᴡᴀʀɴ
*⑩* .sᴛɪᴄᴋᴇʀᴏғғ
*⑪* .ʀᴇsᴇᴛsᴛɪᴄᴋᴇʀᴡᴀʀɴs
*⑫* .ᴄʟᴏsᴇ
*⑬* .ᴏᴘᴇɴ
*⑭* .ʟᴏᴄᴋ
*⑮* .ᴜɴʟᴏᴄᴋ
*⑯* .ᴘʀᴏᴍᴏᴛᴇ
*⑰* .ᴅᴇᴍᴏᴛᴇ
*⑱* .ɪɴᴠɪᴛᴇ / .ʟɪɴᴋ
*⑲* .ᴀᴅᴅ
*⑳* .ɢʀᴏᴜᴘᴘᴏʟʟ / .ɢᴘᴏʟʟ
*㉑* .ɢʀᴏᴜᴘ-ᴍᴇɴᴜ`;
    await sendCardMenu(fanaai, njabuloai, commandeOptions, menuText);
});

// ========== 4. SETTING MENU ==========
fana({
    nomCom: "setting-menu",
    aliases: ["settingmenu", "settingsmenu"],
    categorie: "General",
    reaction: "📌",
    use: ".setting-menu",
}, async (fanaai, njabuloai, commandeOptions) => {
    console.log('Command triggered!');
    const menuText = `📌 _ʜᴇʀᴏᴋᴜ-ᴄʟɪᴇɴᴛ_ 
*①* .sᴛᴀᴛᴜs-ʀᴇᴀᴅ  
*②* .sᴛᴀʀᴛᴍᴇssᴀɢᴇ  
*③* .ᴘᴜʙʟɪᴄᴍᴏᴅᴇ  
*④* .ᴘʀɪᴠᴀᴛᴇᴍᴏᴅᴇ  
*⑤* .ᴀᴜᴛᴏʀᴇᴄᴏʀᴅ  
*⑥* .ᴀᴜᴛᴏᴛʏᴘɪɴɢ  
*⑦* .ᴀʟᴡᴀʏsᴏɴʟɪɴᴇ  
*⑧* .sᴛᴀᴛᴜs-ʟɪᴋᴇ  
*⑨* .sᴛᴀᴛᴜsʀᴇᴀᴄᴛ  
*⑩* .sᴇᴛᴛɪɴɢs  
*⑪* .sᴇᴛᴘʀᴇғɪx  
*⑫* .ᴍᴇɴᴜʟɪɴᴋs  
*⑬* .sᴇᴛʟᴀɴɢ  
*⑭* .ᴀɴᴛɪᴅᴇʟᴇᴛᴇ  
*⑮* .ᴀɴᴅʀᴏɪᴅ  
*⑯* .ɪᴏs  
*⑰* .ᴘʟᴀᴛғᴏʀᴍ  
*⑱* .ᴜᴘᴅᴀᴛᴇ`;
    await sendCardMenu(fanaai, njabuloai, commandeOptions, menuText);
});

// ========== 5. AI MENU ==========
fana({
    nomCom: "ai-menu",
    aliases: ["aimenu"],
    categorie: "General",
    reaction: "📌",
    use: ".ai-menu",
}, async (fanaai, njabuloai, commandeOptions) => {
    console.log('Command triggered!');
    const menuText = `🤖 *ᴀɪ*
*①* .ɴᴊᴀʙᴜʟᴏᴀɪ / .ᴀɪ
*②* .ᴀᴄᴇᴅᴀᴛᴀ
*③* .ɢᴘᴛ
*④* .ᴍᴇᴛᴀ
*⑤* .ɢᴏᴏɢʟᴇ
*⑥* .ᴅᴇᴇᴘ
*⑦* .ɪᴍᴀɢɪɴᴇ
*⑧* .ɪᴍɢᴇᴅɪᴛ`;
    await sendCardMenu(fanaai, njabuloai, commandeOptions, menuText);
});

// ========== 6. GENERAL MENU ==========
fana({
    nomCom: "general-menu",
    aliases: ["generalmenu", "genmenu"],
    categorie: "General",
    reaction: "📌",
    use: ".general-menu",
}, async (fanaai, njabuloai, commandeOptions) => {
    console.log('Command triggered!');
    const menuText = `🎉 ɢᴇɴᴇʀᴀʟ
*①* .ᴘɪɴɢ  
*②* .ᴀʟɪᴠᴇ  
*③* .ᴜᴘᴛɪᴍᴇ  
*④* .ᴘʀᴏғɪʟᴇ  
*⑤* .ᴏᴡɴᴇʀ  
*⑥* .ʀᴇᴘᴏ  
*⑦* .ᴘᴀɪʀ  
*⑧* .ᴠᴠ / .ᴠɪᴇᴡ / .ᴋᴇᴇᴘ / .ɢʀᴀʙ  
*⑨* .ɴᴇᴡsʟᴇᴛᴛᴇʀ  
*⑩* .ᴜʀʟ  
*⑪* .ᴏʙғᴜsᴄᴀᴛᴇ  
*⑫* .ᴀʀᴛ / .ᴅʀᴀᴡ  
*⑬* .ʜᴀᴄᴋ  
*⑭* .ʟɪɴᴋᴘᴏʟʟ`;
    await sendCardMenu(fanaai, njabuloai, commandeOptions, menuText);
});

// ========== 7. SPORTS MENU ==========
fana({
    nomCom: "sports-menu",
    aliases: ["sportsmenu", "sports", "sport"],
    categorie: "General",
    reaction: "⚽",
    use: ".sports-menu",
}, async (fanaai, njabuloai, commandeOptions) => {
    console.log('Command triggered!');
    const menuText = `⚽ sᴘᴏʀᴛs
*①* .sᴘᴏʀᴛs
*②* .ʟɪᴠᴇ
*③* .sᴄᴏʀᴇ
*④* .ғɪxᴛᴜʀᴇs
*⑤* .ᴛᴀʙʟᴇ
*⑥* .sᴛᴀɴᴅɪɴɢs
*⑦* .ᴛᴇᴀᴍ
*⑧* .ᴘʟᴀʏᴇʀ
*⑨* .sᴘᴏʀᴛsɴᴇᴡs
*⑩* .ғᴏᴏᴛʙᴀʟʟ
*⑪* .ʙᴀsᴋᴇᴛʙᴀʟʟ
*⑫* .ᴛᴇɴɴɪs

_📌 Powered by Njabulo JB Sports API_`;
    await sendCardMenu(fanaai, njabuloai, commandeOptions, menuText);
});
