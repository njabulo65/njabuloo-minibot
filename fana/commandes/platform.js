const { fana } = require("../njabulo/fana");
const conf = require("../set");
const fs = require("fs-extra");
const axios = require("axios");

// ========== RANDOM NJABULO IMAGES ==========
const njabulox = [
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg4.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg5.png",
];

function getRandomImage() {
    return njabulox[Math.floor(Math.random() * njabulox.length)];
}

// ========== TRANSLATION FUNCTION ==========
let translateText = async (text, targetLang) => {
    try {
        if (!targetLang || targetLang === 'en') return text;
        targetLang = targetLang.toString().toLowerCase().trim();
        if (targetLang.length > 7 || targetLang.length < 2) return text;
        if (!text) return text;

        try {
            const { translate } = require('@vitalets/google-translate-api');
            const result = await translate(text, { to: targetLang });
            return result.text;
        } catch (e) {
            const response = await axios.get(
                `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|${targetLang}`,
                { timeout: 5000 }
            );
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

// ========== TRANSLATED BUTTON ==========
async function getTranslatedButton(lang) {
    return await translateText("bot Channel", lang);
}

// ========== SEND MESSAGE WITH IMAGE + BUTTON (ANDROID) ==========
async function sendMessage(njabuloai, fanaai, text, ms) {
    const lang = conf.LANGUAGE || "en";
    const buttonText = await getTranslatedButton(lang);
    const channelUrl = conf.GURL || "https://whatsapp.com/channel/0029VbAckOZ7tkj92um4KN3u";
    const randomNjabulourl = getRandomImage();

    const buttons = [
        {
            name: "cta_url",
            buttonParamsJson: JSON.stringify({
                display_text: buttonText,
                id: "backup channel",
                url: channelUrl
            }),
        }
    ];

    await njabuloai.sendMessage(fanaai, {
        interactiveMessage: {
            image: { url: randomNjabulourl },
            header: text,
            buttons,
            headerType: 1
        }
    }, { quoted: ms });
}

// ========== SWITCH PLATFORM ==========
async function switchPlatform(njabuloai, fanaai, ms, platform) {
    const lang = conf.LANGUAGE || "en";

    try {
        const setPath = __dirname + "/../set.js";
        let setContent = fs.readFileSync(setPath, "utf8");

        setContent = setContent.replace(
            /PLATFORM:\s*process\.env\.PLATFORM\s*\|\|\s*['"][^'"]*['"]/,
            `PLATFORM: process.env.PLATFORM || '${platform}'`
        );

        fs.writeFileSync(setPath, setContent);
        conf.PLATFORM = platform;
        global.NJABULO_PLATFORM_OVERRIDE = platform;

        const changedMsg = await translateText("✅ *Platform Changed!*", lang);
        const androidInfo = await translateText("🤖 *Android Mode* (Buttons ON)", lang);
        const iosInfo = await translateText("📱 *iPhone / iOS Mode* (No buttons, reply 1/2/3)", lang);
        const folderAndroid = await translateText("📂 Folder: commandes/", lang);
        const folderIOS = await translateText("📂 Folder: commandescmd/", lang);
        const restartNote = await translateText("⚠️ Restart bot if needed for full command reload.", lang);

        const info = platform === "ios"
            ? `${iosInfo}\n${folderIOS}`
            : `${androidInfo}\n${folderAndroid}`;

        await sendMessage(
            njabuloai,
            fanaai,
            `${changedMsg}\n\n${info}\n\n${restartNote}`,
            ms
        );

    } catch (e) {
        const errorMsg = await translateText("❌ *Error:*", lang);
        await sendMessage(njabuloai, fanaai, `${errorMsg} ${e.message}`, ms);
    }
}

// ========== COMMANDS ==========
fana({
    nomCom: "android",
    alias: ["setandroid", "androidmode"],
    categorie: "HEROKU-CLIENT",
    reaction: "🤖"
}, async (fanaai, njabuloai, commandeOptions) => {
    const { ms, repondre, superUser } = commandeOptions;
    const lang = conf.LANGUAGE || "en";
    const onlyOwnerMsg = await translateText("❌ *Only bot owner can change platform!*", lang);

    if (!superUser) return repondre(onlyOwnerMsg);
    await switchPlatform(njabuloai, fanaai, ms, "android");
});

fana({
    nomCom: "ios",
    alias: ["iphone", "setios", "iosmode"],
    categorie: "HEROKU-CLIENT",
    reaction: "📱"
}, async (fanaai, njabuloai, commandeOptions) => {
    const { ms, repondre, superUser } = commandeOptions;
    const lang = conf.LANGUAGE || "en";
    const onlyOwnerMsg = await translateText("❌ *Only bot owner can change platform!*", lang);

    if (!superUser) return repondre(onlyOwnerMsg);
    await switchPlatform(njabuloai, fanaai, ms, "ios");
});

fana({
    nomCom: "platform",
    alias: ["modeplatform"],
    categorie: "HEROKU-CLIENT",
    reaction: "⚙️"
}, async (fanaai, njabuloai, commandeOptions) => {
    const { ms } = commandeOptions;
    const lang = conf.LANGUAGE || "en";
    const current = global.NJABULO_PLATFORM_OVERRIDE || conf.PLATFORM || process.env.PLATFORM || "auto";

    const currentLabel = await translateText("⚙️ *Current Platform:*", lang);
    const sendLabel = await translateText("Send:", lang);
    const androidCmd = await translateText("🤖 .android", lang);
    const iosCmd = await translateText("📱 .ios", lang);

    await sendMessage(
        njabuloai,
        fanaai,
        `${currentLabel} ${current}\n\n${sendLabel}\n${androidCmd}\n${iosCmd}`,
        ms
    );
});
