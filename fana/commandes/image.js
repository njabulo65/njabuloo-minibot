const { fana } = require("../njabulo/fana");
const axios = require("axios");
const conf = require(__dirname + "/../set");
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
        console.error('Translation error:', error.message);
        return text;
    }
};

// ========== TRANSLATED BUTTON FUNCTION ==========
async function getTranslatedButton() {
    const lang = conf.LANGUAGE || "en";
    return await translateText("🌐 View Original", lang);
}

// Google Custom Search API credentials
const GCSE_KEY = 'AIzaSyDMbI3nvmQUrfjoCJYLS69Lej1hSXQjnWI';
const GCSE_CX = 'baf9bdb0c631236e5';

// ── Random image list ─────────────────────────────────────────────
const njabulox = [
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg4.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg5.png",
];
const getRandomImage = () => njabulox[Math.floor(Math.random() * njabulox.length)];

// ── Base button definition ────────────────────────────────────────
async function getBaseButtons() {
    const viewOriginal = await getTranslatedButton();
    return [
        {
            name: "cta_url",
            buttonParamsJson: JSON.stringify({
                display_text: viewOriginal,
                id: "backup channel",
                url: conf.GURL || "https://whatsapp.com/channel/0029VbAckOZ7tkj92um4KN3u",
            }),
        },
    ];
}

// ── Helper that sends an interactive message with image + buttons ─────
async function sendFormattedMessage(njabuloai, fanaai, text, ms, isLoading = false) {
    const baseButtons = await getBaseButtons();
    const buttons = JSON.parse(JSON.stringify(baseButtons));

    let messageContent;

    if (isLoading) {
        messageContent = { text: text };
    } else {
        messageContent = {
            interactiveMessage: {
                image: { url: getRandomImage() },
                header: text,
                buttons,
                headerType: 1,
            },
        };
    }

    return await njabuloai.sendMessage(fanaai, messageContent, { quoted: ms }).catch(() => null);
}

// ── Image search using Google Custom Search API ────────────────────
async function searchImages(query) {
    try {
        const { data } = await axios.get('https://www.googleapis.com/customsearch/v1', {
            params: {
                q: query,
                key: GCSE_KEY,
                cx: GCSE_CX,
                searchType: 'image',
                num: 8,
                safe: 'off'
            },
            timeout: 15000
        });

        if (!data.items || data.items.length === 0) return [];

        return data.items.map(item => ({
            url: item.link,
            title: item.title,
            snippet: item.snippet
        }));
    } catch (error) {
        console.error("Google Images API error:", error.response?.data || error.message);
        return [];
    }
}

// ── Shared runner for both .img and .image ────────────────────────
async function runImageSearch(fanaai, njabuloai, commandeOptions, footerBrand = "") {
    const { ms, arg } = commandeOptions;
    const lang = conf.LANGUAGE || "en";

    const whichImage = await translateText("Which image?", lang);
    const searching = await translateText("⏳ Searching for", lang);
    const imagesText = await translateText("images...", lang);
    const noImages = await translateText("No images found.", lang);
    const searchResults = await translateText("🔍 Search Results for:", lang);
    const foundImages = await translateText("📂 Found", lang);
    const imagesFound = await translateText("images", lang);
    const errorMsg = await translateText("❌ Error:", lang);
    const viewOriginal = await translateText("🌐 View Original", lang);

    if (!arg[0]) {
        return await sendFormattedMessage(njabuloai, fanaai, whichImage, ms);
    }

    const q = arg.join(" ");
    const loadingMsg = await sendFormattedMessage(njabuloai, fanaai, `${searching} ${q} ${imagesText}*`, ms, true);

    try {
        const images = await searchImages(q);

        if (!images || images.length === 0) {
            await sendFormattedMessage(njabuloai, fanaai, noImages, ms);
            if (loadingMsg?.key) await njabuloai.sendMessage(fanaai, { delete: loadingMsg.key }).catch(() => {});
            return;
        }

        const results = images.slice(0, 8);
        const picked = await Promise.all(
            results.map(async (img) => {
                try {
                    const bufferRes = await axios.get(img.url, { responseType: "arraybuffer", timeout: 10000 });
                    return { buffer: bufferRes.data, directLink: img.url };
                } catch {
                    console.error("Image download failed:", img.url);
                    return null;
                }
            })
        );

        const validImages = picked.filter(Boolean);
        if (validImages.length === 0) {
            await sendFormattedMessage(njabuloai, fanaai, noImages, ms);
            if (loadingMsg?.key) await njabuloai.sendMessage(fanaai, { delete: loadingMsg.key }).catch(() => {});
            return;
        }

        const cards = await Promise.all(
            validImages.map(async (item, i) => ({
                header: {
                    title: `📸 Image ${i + 1}`,
                    hasMediaAttachment: true,
                    imageMessage: (await generateWAMessageContent({ image: item.buffer }, { upload: njabuloai.waUploadToServer })).imageMessage,
                },
                body: { text: `*🔍 Search: ${q}*` },
                footer: { text: footerBrand || "" },
                nativeFlowMessage: {
                    buttons: [
                        {
                            name: "cta_url",
                            buttonParamsJson: JSON.stringify({ display_text: viewOriginal, url: item.directLink }),
                        },
                    ],
                },
            }))
        );

        const message = generateWAMessageFromContent(
            fanaai,
            {
                viewOnceMessage: {
                    message: {
                        messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 },
                        interactiveMessage: {
                            body: { text: `${searchResults} ${q}` },
                            footer: { text: `${foundImages} ${validImages.length} ${imagesFound}` },
                            carouselMessage: { cards },
                        },
                    },
                },
            },
            { quoted: ms }
        );

        await njabuloai.relayMessage(fanaai, message.message, { messageId: message.key.id });
        if (loadingMsg?.key) await njabuloai.sendMessage(fanaai, { delete: loadingMsg.key }).catch(() => {});

    } catch (error) {
        console.error("Error searching images:", error.response ? error.response.data : error.message);
        await sendFormattedMessage(njabuloai, fanaai, `${errorMsg} ${error.message}`, ms);
        if (loadingMsg?.key) await njabuloai.sendMessage(fanaai, { delete: loadingMsg.key }).catch(() => {});
    }
}

// ── .img command ──────────────────────────────────────────────────
fana({
    nomCom: "img",
    aliases: ["image", "images"],
    categorie: "Download",
    reaction: "☘️",
}, async (fanaai, njabuloai, commandeOptions) => {
    await runImageSearch(fanaai, njabuloai, commandeOptions, "");
});

// ── .image command ────────────────────────────────────────────────
fana({
    nomCom: "image",
    aliases: ["img", "images"],
    categorie: "Download",
    reaction: "☘️",
}, async (fanaai, njabuloai, commandeOptions) => {
    await runImageSearch(fanaai, njabuloai, commandeOptions, "Nᴊᴀʙᴜʟᴏ Jʙ ᴘʜᴏᴛᴏ ɢʀᴀᴍ 🙄");
});
