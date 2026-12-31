const { fana } = require("../njabulo/fana");
const config = require("../set");
const { downloadContentFromMessage } = require("@whiskeysockets/baileys");
const fs = require("fs-extra");
const path = require("path");
const ffmpeg = require("fluent-ffmpeg");
const axios = require("axios");
const FormData = require("form-data");

// ========== GOOGLE TRANSLATE API ==========
let translateText = async (text, targetLang) => {
    try {
        if (!targetLang || targetLang === 'en') return text;
        if (!text) return text;
        try {
            const { translate } = require('@vitalets/google-translate-api');
            const result = await translate(text, { to: targetLang });
            return result.text;
        } catch (e) {
            try {
                const response = await axios.get(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|${targetLang}`, {
                    timeout: 5000
                });
                if (response.data && response.data.responseData) {
                    return response.data.responseData.translatedText || text;
                }
                return text;
            } catch (fallbackError) {
                return text;
            }
        }
    } catch (error) {
        return text;
    }
};

// ========== TRANSLATION CACHE ==========
const translationCache = new Map();

let translateTextWithCache = async (text, targetLang) => {
    if (!targetLang || targetLang === 'en') return text;
    if (!text) return text;

    const cacheKey = `${text}_${targetLang}`;
    if (translationCache.has(cacheKey)) {
        return translationCache.get(cacheKey);
    }

    try {
        const result = await translateText(text, targetLang);
        translationCache.set(cacheKey, result);
        setTimeout(() => translationCache.delete(cacheKey), 3600000);
        return result;
    } catch (error) {
        return text;
    }
};

// ========== TRANSLATED BUTTON FUNCTION ==========
async function getTranslatedButtons() {
    const lang = config.LANGUAGE || "en";
    const waChannel = await translateTextWithCache("bot channels", lang);
    const copy = await translateTextWithCache("Copy", lang);
    return { waChannel, copy };
}

// ── Button definition (ANDROID) ─────────────────────────────────────
async function getButtons(copyCode) {
    const btn = await getTranslatedButtons();
    return [
        {
            name: "cta_url",
            buttonParamsJson: JSON.stringify({
                display_text: btn.waChannel,
                id: "backup channel",
                url: config.GURL || "https://whatsapp.com/channel/0029VbE0fXdBVJkvka7HPw3m"
            }),
        },
        {
            name: "cta_copy",
            buttonParamsJson: JSON.stringify({
                display_text: btn.copy,
                id: "copy",
                copy_code: copyCode || "",
            }),
        },
    ];
}

// ── Random image list ─────────────────────────────────────────────
const njabulox = [
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
];
const getRandomImage = () => njabulox[Math.floor(Math.random() * njabulox.length)];

// ── Send interactive message with image + buttons (ANDROID) ─────
async function sendFormattedMessage(njabuloai, fanaai, text, ms, copyCode = text) {
    try {
        const copyButtons = await getButtons(copyCode || text);
        const randomNjabulourl = getRandomImage();

        await njabuloai.sendMessage(
            fanaai,
            {
                interactiveMessage: {
                    image: { url: randomNjabulourl },
                    header: text,
                    buttons: copyButtons,
                    headerType: 1,

                },
            },
            {
                quoted: {
                    key: {
                        fromMe: false,
                        participant: "0@s.whatsapp.net",
                        remoteJid: "status@broadcast",
                    },
                    message: {
                        contactMessage: {
                            displayName: "njᥲbᥙᥣo",
                            vcard: `BEGIN:VCARD\nVERSION:3.0\nN:Njabulo-Jb;BOT;;;\nFN:Njabulo-Jb\nitem1.TEL;waid=26777821911:+26777821911\nitem1.X-ABLabel:Bot\nEND:VCARD`,
                        },
                    },
                },
            }
        );
    } catch (error) {
        console.error("Error in sendFormattedMessage:", error);
        try {
            await njabuloai.sendMessage(fanaai, { text: text }, { quoted: ms });
        } catch (e) {}
    }
}

// ── Download media ─────────────────────────────────────────────
async function downloadMedia(message, type) {
    const stream = await downloadContentFromMessage(message, type);
    let buffer = Buffer.from([]);
    for await (const chunk of stream) {
        buffer = Buffer.concat([buffer, chunk]);
    }
    return buffer;
}

// ── Convert audio to MP3 ─────────────────────────────────────────────
async function convertToMp3(inputPath, outputPath) {
    return new Promise((resolve, reject) => {
        ffmpeg(inputPath)
            .toFormat("mp3")
            .on("error", (err) => reject(err))
            .on("end", () => resolve(outputPath))
            .save(outputPath);
    });
}

// ── Smart Uploader (Catbox -> Tmpfiles -> Uguu) ───────────────────
async function uploadToCatbox(filePath) {
    if (!fs.existsSync(filePath)) throw new Error("File does not exist");

    try {
        const form = new FormData();
        form.append('reqtype', 'fileupload');
        form.append('fileToUpload', fs.createReadStream(filePath));
        const response = await axios.post('https://catbox.moe/user/api.php', form, {
            headers: form.getHeaders(),
            timeout: 30000
        });
        if (response.data && response.data.startsWith('http')) return response.data;
    } catch (err) {
        console.log("Catbox failed, trying tmpfiles...");
    }

    try {
        const form = new FormData();
        form.append('file', fs.createReadStream(filePath));
        const response = await axios.post('https://tmpfiles.org/api/v1/upload', form, {
            headers: form.getHeaders(),
            timeout: 30000
        });
        if (response.data && response.data.data && response.data.data.url) {
            return response.data.data.url.replace('tmpfiles.org/', 'tmpfiles.org/dl/');
        }
    } catch (err) {
        console.log("Tmpfiles failed, trying uguu...");
    }

    try {
        const form = new FormData();
        form.append('files[]', fs.createReadStream(filePath));
        const response = await axios.post('https://uguu.se/upload.php', form, {
            headers: form.getHeaders(),
            timeout: 30000
        });
        if (response.data && response.data.files && response.data.files[0] && response.data.files[0].url) {
            return response.data.files[0].url;
        }
    } catch (err) {
        console.log("Uguu failed");
    }

    throw new Error("All upload servers failed. Please try again.");
}

// ── Command: .url ─────────────────────────────────────────────
fana({
    nomCom: "url",
    categorie: "General",
    reaction: "👨🏿‍💻",
}, async (fanaai, njabuloai, commandeOptions) => {
    const { msgRepondu, repondre, ms } = commandeOptions;
    const lang = config.LANGUAGE || "en";

    const replyToMedia = await translateTextWithCache("Please reply to an image, video, or audio file.", lang);
    const videoTooLong = await translateTextWithCache("The video is too long. Please send a smaller video.", lang);
    const unsupportedMedia = await translateTextWithCache("Unsupported media type. Reply with an image, video, or audio file.", lang);
    const failedToProcess = await translateTextWithCache("Failed to process the audio file.", lang);
    const mediaUploaded = await translateTextWithCache("Media Uploaded Successfully ✅", lang);
    const mediaLink = await translateTextWithCache("Media Link:", lang);
    const size = await translateTextWithCache("Size:", lang);
    const poweredBy = await translateTextWithCache("Pσɯҽɾԃ Ⴆყ ɳʝαႦυʅσ ʝႦ", lang);
    const errorOccurred = await translateTextWithCache("Oops, an error occurred.", lang);
    const mb = await translateTextWithCache("MB", lang);

    if (!msgRepondu) {
        await sendFormattedMessage(njabuloai, fanaai, replyToMedia, ms);
        return;
    }

    const tempDir = path.join(__dirname, '../temp');
    fs.ensureDirSync(tempDir);
    let mediaPath = null;

    try {
        if (msgRepondu.videoMessage) {
            const videoSize = msgRepondu.videoMessage.fileLength || 0;
            if (videoSize > 50 * 1024 * 1024) {
                await sendFormattedMessage(njabuloai, fanaai, videoTooLong, ms);
                return;
            }
            const buffer = await downloadMedia(msgRepondu.videoMessage, "video");
            mediaPath = path.join(tempDir, `url_${Date.now()}.mp4`);
            fs.writeFileSync(mediaPath, buffer);

        } else if (msgRepondu.imageMessage) {
            const buffer = await downloadMedia(msgRepondu.imageMessage, "image");
            mediaPath = path.join(tempDir, `url_${Date.now()}.jpg`);
            fs.writeFileSync(mediaPath, buffer);

        } else if (msgRepondu.audioMessage) {
            const buffer = await downloadMedia(msgRepondu.audioMessage, "audio");
            const rawPath = path.join(tempDir, `url_${Date.now()}.ogg`);
            fs.writeFileSync(rawPath, buffer);

            const outputPath = `${rawPath}.mp3`;
            try {
                await convertToMp3(rawPath, outputPath);
                if (fs.existsSync(rawPath)) fs.unlinkSync(rawPath);
                mediaPath = outputPath;
            } catch (error) {
                await sendFormattedMessage(njabuloai, fanaai, failedToProcess, ms);
                return;
            }
        } else {
            await sendFormattedMessage(njabuloai, fanaai, unsupportedMedia, ms);
            return;
        }

        if (!mediaPath || !fs.existsSync(mediaPath)) {
            throw new Error("Media file not found after download");
        }

        const catboxUrl = await uploadToCatbox(mediaPath);
        const stats = fs.statSync(mediaPath);
        const fileSizeInMB = (stats.size / (1024 * 1024)).toFixed(2);

        if (fs.existsSync(mediaPath)) fs.unlinkSync(mediaPath);

        const replyText = `${mediaUploaded}\n${mediaLink}\n\n${catboxUrl}\n\n${size} ${fileSizeInMB} ${mb}\n> ${poweredBy}`;
        await sendFormattedMessage(njabuloai, fanaai, replyText, ms, catboxUrl);

    } catch (error) {
        console.error("Error while creating your URL:", error);
        await sendFormattedMessage(njabuloai, fanaai, errorOccurred, ms);

        if (mediaPath && fs.existsSync(mediaPath)) {
            try { fs.unlinkSync(mediaPath); } catch (e) {}
        }
    }
}); 
