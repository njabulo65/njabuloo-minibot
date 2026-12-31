const axios = require('axios');
const { translate } = require('@vitalets/google-translate-api');

// ========== RANDOM IMAGE ==========
function getRandomImage() {
    const images = [
        "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
        "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
        "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
        "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg4.png",
        "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg5.png",
    ];
    return images[Math.floor(Math.random() * images.length)];
}

// ========== TRANSLATE TEXT ==========
async function translateText(text, targetLang) {
    try {
        if (!targetLang || targetLang === 'en') return text;
        if (!text) return text;
        try {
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
}

// ========== GET TEXT FROM MESSAGE ==========
function getTextFromMessage(msg) {
    if (!msg) return null;
    
    // Check for conversation
    if (msg.conversation) {
        return msg.conversation;
    }
    
    // Check for extended text message
    if (msg.extendedTextMessage && msg.extendedTextMessage.text) {
        return msg.extendedTextMessage.text;
    }
    
    // Check for image caption
    if (msg.imageMessage && msg.imageMessage.caption) {
        return msg.imageMessage.caption;
    }
    
    // Check for video caption
    if (msg.videoMessage && msg.videoMessage.caption) {
        return msg.videoMessage.caption;
    }
    
    return null;
}

module.exports = {
    name: 'trt',
    aliases: ['translate', 'tl'],
    description: 'Translate text messages',
    execute: async (socket, msg, args, config, utils) => {
        const { fakevCard, sender } = utils;
        const dest = msg.key.remoteJid;
        
        try {
            // Send reaction
            await socket.sendMessage(sender, { react: { text: '💗', key: msg.key } });

            const targetLang = args ? args[0] : null;
            
            // Check if there's a quoted message
            if (!msg.quoted) {
                const randomImage = getRandomImage();
                return await socket.sendMessage(dest, {
                    image: { url: randomImage },
                    caption: '📌 *Reply to a text message with a language code*\n\nExample: Reply with `.trt en`\n\n📌 *Language codes:*\nen - English\nfr - French\nes - Spanish\npt - Portuguese\nsw - Swahili\nzu - Zulu\nar - Arabic\nhi - Hindi\nzh - Chinese\nja - Japanese\n\n> Njabulo JB MiniBot'
                }, { quoted: msg });
            }

            // Check if language code is provided
            if (!targetLang) {
                const randomImage = getRandomImage();
                return await socket.sendMessage(dest, {
                    image: { url: randomImage },
                    caption: '📌 *Please specify a language code*\n\nExample: `.trt en` (English)\n`.trt fr` (French)\n`.trt es` (Spanish)\n\n> Njabulo JB MiniBot'
                }, { quoted: msg });
            }

            // Get the quoted message
            const quotedMsg = msg.quoted;
            
            // Get the text from the quoted message
            let sourceText = getTextFromMessage(quotedMsg.message);
            
            if (!sourceText || sourceText.trim() === '') {
                const randomImage = getRandomImage();
                return await socket.sendMessage(dest, {
                    image: { url: randomImage },
                    caption: '❌ *No text found to translate.*\n\nPlease reply to a text message.\n\n> Njabulo JB MiniBot'
                }, { quoted: msg });
            }

            try {
                // Translate the text
                const translated = await translateText(sourceText, targetLang);

                const randomImage = getRandomImage();

                // Send only translation result
                const resultMessage = `🌐 *Translated (${targetLang.toUpperCase()}):*\n${translated}`;

                await socket.sendMessage(dest, {
                    image: { url: randomImage },
                    caption: resultMessage
                }, { quoted: fakevCard });

            } catch (error) {
                console.error('Translation error:', error);
                const randomImage = getRandomImage();
                await socket.sendMessage(dest, {
                    image: { url: randomImage },
                    caption: `❌ *Translation failed*\nPlease check your language code.\n\n> Njabulo JB MiniBot`
                }, { quoted: msg });
            }

        } catch (error) {
            console.error('[TRT] Error:', error);
            const randomImage = getRandomImage();
            await socket.sendMessage(dest, {
                image: { url: randomImage },
                caption: `❌ *Error:* ${error.message || 'Failed to translate'}`
            }, { quoted: msg });
        }
    }
};
