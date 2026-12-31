const { fana } = require("../njabulo/fana");
const config = require("../set");
const axios = require("axios");
const moment = require("moment-timezone");
const { generateWAMessageContent, generateWAMessageFromContent } = require('@whiskeysockets/baileys');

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

async function getTranslatedButton() {
    const lang = config.LANGUAGE || "en";
    return await translateText("channel bot", lang);
}

async function getTranslatedTexts() {
    const lang = config.LANGUAGE || "en";
    return {
        systemInfo: await translateText("🔍 System Info", lang),
        completed: await translateText("ｃｏｍｐｌｅｔｅｄ✘", lang),
        name: await translateText("ɴᴀᴍᴇ:", lang),
        date: await translateText("ᴅᴀᴛᴇ:", lang),
        time: await translateText("ᴛɪᴍᴇ:", lang),
        totalUsers: await translateText("ᴛᴏᴛᴀʟ ᴜsᴇʀs:", lang),
        users: await translateText("users", lang),
        hallo: await translateText("Hallo family", lang),
        cmd: await translateText("ｃｍｄ", lang),
        menu: await translateText("Ｍｅｎｕ", lang),
        more: await translateText("Ｍｏｒｅ", lang),
        type: await translateText("Ｔｙｐｅ", lang),
        aiMenu: await translateText(".ᴀɪ-ᴍᴇɴᴜ", lang),
        generalMenu: await translateText(".ɢᴇɴᴇʀᴀʟ-ᴍᴇɴᴜ", lang),
        settingMenu: await translateText(".sᴇᴛᴛɪɴɢ-ᴍᴇɴᴜ", lang),
        groupMenu: await translateText(".ɢʀᴏᴜᴘ-ᴍᴇɴᴜ", lang),
        conversionMenu: await translateText(".ᴄᴏɴᴠᴇʀsɪᴏɴ-ᴍᴇɴᴜ", lang),
        downloadMenu: await translateText(".ᴅᴏᴡɴʟᴏᴀᴅ-ᴍᴇɴᴜ", lang),
        sportsMenu: await translateText(".sᴘᴏʀᴛsʜᴇʟᴘ", lang),
    };
}

fana({
    nomCom: "menu",
    alias: ["help", "cmds"],
    categorie: "General",
    reaction: "📚",
    use: ".menu",
}, async (fanaai, njabuloai, commandeOptions) => {
    console.log('Command triggered!');
    const { repondre, ms } = commandeOptions;

    const fetchGitHubStats = async () => {
        try {
            const response = await axios.get("https://api.github.com/repos/NjabuloJf/Njabulo-Jb");
            const forksCount = response.data.forks_count;
            const starsCount = response.data.stargazers_count;
            const totalUsers = forksCount * 2 + starsCount * 2;
            return { forks: forksCount, stars: starsCount, totalUsers };
        } catch (error) {
            return { forks: 0, stars: 0, totalUsers: 0 };
        }
    };

    const quotes = [
        "Dream big, work hard.", "Stay humble, hustle hard.", "Believe in yourself.",
        "Success is earned, not given.", "Actions speak louder than words.",
        "The best is yet to come.", "Keep pushing forward.", "Do more than just exist.",
        "Progress, not perfection.", "Stay positive, work hard.", "Be the change you seek.",
        "Never stop learning.", "Chase your dreams.", "Be your own hero.",
        "Life is what you make of it.", "Do it with passion or not at all.",
        "You are stronger than you think.", "Create your own path.", "Make today count.",
        "Embrace the journey.", "The best way out is always through.",
        "Strive for progress, not perfection.", "Don't wish for it, work for it.",
        "Live, laugh, love.", "Keep going, you're getting there.",
        "Don’t stop until you’re proud.", "Success is a journey, not a destination.",
        "Take the risk or lose the chance.", "It’s never too late.",
        "Believe you can and you're halfway there.", "Small steps lead to big changes.",
        "Happiness depends on ourselves.", "Take chances, make mistakes.",
        "Be a voice, not an echo.", "The sky is the limit.",
        "You miss 100% of the shots you don’t take.",
        "Start where you are, use what you have.",
        "The future belongs to those who believe.",
        "Don’t count the days, make the days count.",
        "Success is not the key to happiness. Happiness is the key to success."
    ];

    const randomQuote = quotes[Math.floor(Math.random() * quotes.length)];
    const emojis = ["😅", "🤕", "😔", "🙄", "😂", "🤔", "😲", "😩"];
    const reactionEmoji = emojis[Math.floor(Math.random() * emojis.length)];

    const { totalUsers } = await fetchGitHubStats();
    const formattedTotalUsers = totalUsers.toLocaleString();

    moment.tz.setDefault("Africa/Botswana");
    const temps = moment().format('HH:mm:ss');
    const date = moment().format('DD/MM/YYYY');

    const hour = moment().hour();
    let greeting = "Good Mornιng";
    if (hour >= 12 && hour < 18) greeting = "Good ᥲftᥱrnnoon!";
    else if (hour >= 18) greeting = "Good Evᥱrnιng!";
    else if (hour >= 22 || hour < 5) greeting = "Good Nιght";

    const waChannel = await getTranslatedButton();
    const texts = await getTranslatedTexts();

    try {
        const njabulox = [
            "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
            "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
            "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png"
        ];
        const randomNjabulourl = njabulox[Math.floor(Math.random() * njabulox.length)];
        if (!randomNjabulourl) return repondre("An error occurred: No image URL found.");

        const njabulov = [
            "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabulovideo/njabulovideo1.mp4",
            "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabulovideo/njabulovideo2.mp4",
            "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabulovideo/njabulovideo3.mp4",
            "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabulovideo/njabulovideo4.mp4",
            "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabulovideo/njabulovideo5.mp4",
            "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabulovideo/njabulovideo6.mp4",
            "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabulovideo/njabulovideo7.mp4",
            "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabulovideo/njabulovideo8.mp4",
            "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabulovideo/njabulovideo4.mp4",
            "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabulovideo/njabulovideo5.mp4",
        ];
        const randomNjabulomp4 = njabulov[Math.floor(Math.random() * njabulov.length)];
        if (!randomNjabulomp4) return repondre("An error occurred: No video URL found.");

        // Header titles shared across cards
        const cardHeader = `╭───────────⊷
┊▢ *${texts.name} ɳʝαႦυʅσ ʝႦ*
┊▢ *${texts.date} ${date}*
┊▢ *${texts.time} ${temps}*
┊▢ *${texts.totalUsers} ${formattedTotalUsers} ${texts.users}*
┌┤`;

        const cardFooter = `┌┤🌇 *${texts.hallo} ${greeting}* 
┊${reactionEmoji} *${randomQuote}*
╰──────────────⊷⳹`;

        const cards = [
            {
                header: {
                    title: cardHeader,
                    hasMediaAttachment: true,
                    imageMessage: (await generateWAMessageContent({ image: { url: randomNjabulourl } }, { upload: njabuloai.waUploadToServer })).imageMessage,
                },
                body: { text: `\n╔\n *${texts.cmd}* \n *${texts.menu}* ＡＩ\n *${texts.more}* ᴏɴ\n *${texts.type}* ${texts.aiMenu}\n╚` },
                footer: { text: cardFooter },
                nativeFlowMessage: { buttons: [{ buttonId: "uptime-btn", buttonText: { displayText: waChannel }, type: 1 }] },
            },
            {
                header: {
                    title: cardHeader,
                    hasMediaAttachment: true,
                    imageMessage: (await generateWAMessageContent({ image: { url: randomNjabulourl } }, { upload: njabuloai.waUploadToServer })).imageMessage,
                },
                body: { text: `\n╔\n *${texts.cmd}* \n *${texts.menu}* Ｇｅｎｅｒａｌ\n *${texts.more}* ᴏɴ\n *${texts.type}* ${texts.generalMenu}\n╚` },
                footer: { text: cardFooter },
                nativeFlowMessage: { buttons: [{ buttonId: "uptime-btn", buttonText: { displayText: waChannel }, type: 1 }] },
            },
            {
                header: {
                    title: cardHeader,
                    hasMediaAttachment: true,
                    imageMessage: (await generateWAMessageContent({ image: { url: randomNjabulourl } }, { upload: njabuloai.waUploadToServer })).imageMessage,
                },
                body: { text: `\n╔\n *${texts.cmd}*\n *${texts.menu}* ｓｅｔｔｉｎｇ\n *${texts.more}* ᴏɴ\n *${texts.type}* ${texts.settingMenu}\n╚` },
                footer: { text: cardFooter },
                nativeFlowMessage: { buttons: [{ buttonId: "uptime-btn", buttonText: { displayText: waChannel }, type: 1 }] },
            },
            {
                header: {
                    title: cardHeader,
                    hasMediaAttachment: true,
                    imageMessage: (await generateWAMessageContent({ image: { url: randomNjabulourl } }, { upload: njabuloai.waUploadToServer })).imageMessage,
                },
                body: { text: `\n╔\n *${texts.cmd}* \n *${texts.menu}* Ｇｒｏｕｐ\n *${texts.more}* ᴏɴ\n *${texts.type}* ${texts.groupMenu}\n╚` },
                footer: { text: cardFooter },
                nativeFlowMessage: { buttons: [{ buttonId: "uptime-btn", buttonText: { displayText: waChannel }, type: 1 }] },
            },
            {
                header: {
                    title: cardHeader,
                    hasMediaAttachment: true,
                    imageMessage: (await generateWAMessageContent({ image: { url: randomNjabulourl } }, { upload: njabuloai.waUploadToServer })).imageMessage,
                },
                body: { text: `\n╔\n *${texts.cmd}* \n *${texts.menu}* Ｃｏｎｖｅｒｓｉｏｎ\n *${texts.more}* ᴏɴ\n *${texts.type}* ${texts.conversionMenu}\n╚` },
                footer: { text: cardFooter },
                nativeFlowMessage: { buttons: [{ buttonId: "uptime-btn", buttonText: { displayText: waChannel }, type: 1 }] },
            },
            {
                header: {
                    title: cardHeader,
                    hasMediaAttachment: true,
                    imageMessage: (await generateWAMessageContent({ image: { url: randomNjabulourl } }, { upload: njabuloai.waUploadToServer })).imageMessage,
                },
                body: { text: `\n╔\n *${texts.cmd}* \n *${texts.menu}* Ｄｏｗｎｌｏａｄ\n *${texts.more}* ᴏɴ\n *${texts.type}* ${texts.downloadMenu}\n╚` },
                footer: { text: cardFooter },
                nativeFlowMessage: { buttons: [{ buttonId: "uptime-btn", buttonText: { displayText: waChannel }, type: 1 }] },
            },
            {
                header: {
                    title: cardHeader,
                    hasMediaAttachment: true,
                    imageMessage: (await generateWAMessageContent({ image: { url: randomNjabulourl } }, { upload: njabuloai.waUploadToServer })).imageMessage,
                },
                body: { text: `\n╔\n *${texts.cmd}* \n *${texts.menu}* Ｓｐｏｒｔｓ\n *${texts.more}* ᴏɴ\n *${texts.type}* ${texts.sportsMenu}\n╚` },
                footer: { text: cardFooter },
                nativeFlowMessage: { buttons: [{ buttonId: "uptime-btn", buttonText: { displayText: waChannel }, type: 1 }] },
            },
        ];

        const message = generateWAMessageFromContent(
            fanaai,
            {
                viewOnceMessage: {
                    message: {
                        messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 },
                        interactiveMessage: {
                            header: { text: texts.systemInfo },
                            body: { text: texts.completed },
                            carouselMessage: { cards },
                        },
                    },
                },
            },
            {
                quoted: {
                    key: { fromMe: false, participant: `0@s.whatsapp.net`, remoteJid: "status@broadcast" },
                    message: {
                        contactMessage: {
                            displayName: "ɳʝαႦυʅσ ʝႦ",
                            vcard: `BEGIN:VCARD\nVERSION:3.0\nN:Njabulo-Jb;BOT;;;\nFN:Njabulo-Jb\nitem1.TEL;waid=26777821911:+26777821911\nitem1.X-ABLabel:Bot\nEND:VCARD`
                        }
                    }
                }
            }
        );

        await njabuloai.sendMessage(fanaai, {
            video: { url: randomNjabulomp4 },
            mimetype: 'video/mp4',
            ptv: true
        });

        await njabuloai.relayMessage(fanaai, message.message, { messageId: message.key.id });

    } catch (err) {
        console.error('[MENU] Error:', err);
        await njabuloai.sendMessage(fanaai, {
            text: `❌ Error: ${err.message}`
        }, { quoted: ms }).catch(() => {});
    }
});
