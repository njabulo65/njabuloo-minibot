const { fana } = require("../njabulo/fana");
const axios = require("axios");
const config = require("../set");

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

// ── YOUR WORKING APIS ─────────────────────────────────────────────
const AI_APIS = [
    async (q) => {
        const url = `https://mistral.stacktoy.workers.dev/?apikey=Suhail&text=${encodeURIComponent(q)}`;
        const { data } = await axios.get(url, { timeout: 30000 });
        return data?.data?.response || null;
    },
    async (q) => {
        const url = `https://llama.gtech-apiz.workers.dev/?apikey=Suhail&text=${encodeURIComponent(q)}`;
        const { data } = await axios.get(url, { timeout: 30000 });
        return data?.data?.response || data?.response || null;
    },
    async (q) => {
        const url = `https://mistral.gtech-apiz.workers.dev/?apikey=Suhail&text=${encodeURIComponent(q)}`;
        const { data } = await axios.get(url, { timeout: 30000 });
        return data?.data?.response || data?.response || null;
    }
];

// ── AI FETCHER WITH FALLBACK ──────────────────────────────────────
const askAI = async (query) => {
    for (const api of AI_APIS) {
        try {
            const response = await api(query);
            if (response && typeof response === 'string' && response.trim().length > 0) {
                return response.trim();
            }
        } catch (error) {
            continue;
        }
    }
    return "⚠️ AI service is currently unavailable. Please try again later.";
};

// ── Animated typing indicator ─────────────────────────────────────
async function sendTypingAnimation(njabuloai, fanaai, ms) {
    const lang = config.LANGUAGE || "en";
    const thinking = await translateText("ɴᴊᴀʙᴜʟᴏ ᴀɪ ᴛʜɪɴᴋɪɴɢ", lang);
    const frames = ['◐', '◓', '◑', '◒'];
    let i = 0;
    const typingMsg = await njabuloai.sendMessage(fanaai, { text: `🧠 *${thinking}* ${frames[0]}` }, { quoted: ms });

    const interval = setInterval(async () => {
        i = (i + 1) % frames.length;
        try {
            await njabuloai.sendMessage(fanaai, { text: `🧠 *${thinking}* ${frames[i]}`, edit: typingMsg.key });
        } catch (e) {}
    }, 500);

    return { typingMsg, interval };
}

fana({
    nomCom: "njabuloai",
    alias: ["njabuloaai", "naai", "njabulo-ai", "ai"],
    categorie: "AI",
    reaction: "🧠",
}, async (fanaai, njabuloai, commandeOptions) => {
    const { ms, repondre, arg } = commandeOptions;
    const lang = config.LANGUAGE || "en";

    const query = arg.join(' ').trim();

    const njabuloAI = await translateText("ɴᴊᴀʙᴜʟᴏ ᴀɪ ᴛʜɪɴᴋɪɴɢ", lang);
    const howToUse = await translateText("🤖 *How to use:*", lang);
    const askAnything = await translateText("• Ask me anything!", lang);
    const getIntelligent = await translateText("• Get intelligent responses", lang);
    const chatLearn = await translateText("• Chat and learn", lang);
    const example = await translateText("📝 *Example:*", lang);
    const poweredBy = await translateText("💫 *ɴᴊᴀʙᴜʟᴏ ᴀɪ ᴀssɪsᴛᴀɴᴛ ᴜɪ*", lang);
    const aiUnavailable = await translateText("❌ *AI Service Unavailable*", lang);
    const tryAgainLater = await translateText("Please try again later.", lang);
    const errorMsg = await translateText("❌ *Error*", lang);
    const fullAnswer = await translateText("📝 *FULL ANSWER:*", lang);
    const question = await translateText("📝 ɴᴊᴀʙᴜʟᴏ ᴀɪ ǫᴜᴇsᴛɪᴏɴ:", lang);
    const answer = await translateText("💬 ᴀɴsᴡᴇʀ:", lang);
    const aiAnswerPreview = await translateText("AI Answer Preview:", lang);

    if (!query) {
        return repondre(`📌 *${njabuloAI}*

${howToUse}
${askAnything}
${getIntelligent}
${chatLearn}

${example}
.njabuloai What is artificial intelligence?

${poweredBy}`);
    }

    const { typingMsg, interval } = await sendTypingAnimation(njabuloai, fanaai, ms);

    try {
        const response = await askAI(query);

        clearInterval(interval);
        if (typingMsg && typingMsg.key) {
            await njabuloai.sendMessage(fanaai, { delete: typingMsg.key }).catch(() => {});
        }

        if (!response || response.includes("unavailable")) {
            return repondre(`${aiUnavailable}\n\n${tryAgainLater}`);
        }

        const maxPreviewLength = 500;
        const responsePreview = response.length > maxPreviewLength ? response.substring(0, maxPreviewLength) + '...' : response;

        const introText = `*${aiAnswerPreview}*
${responsePreview}
> ${poweredBy}`;

        const responseId = Math.random().toString(36).substring(2);

        const encodedData = Buffer.from(JSON.stringify({
            "response_id": responseId,
            "sections": [
                {
                    "view_model": {
                        "primitive": {
                            "text": introText,
                            "__typename": "GenAIMarkdownTextUXPrimitive"
                        },
                        "__typename": "GenAISingleLayoutViewModel"
                    }
                },
                {
                    "view_model": {
                        "primitive": {
                            "language": "text",
                            "code_blocks": [
                                {
                                    "content": `${question}\n${query}\n\n${answer}\n${response}`,
                                    "type": "DEFAULT"
                                }
                            ],
                            "__typename": "GenAICodeUXPrimitive"
                        },
                        "__typename": "GenAISingleLayoutViewModel"
                    }
                }
            ]
        })).toString('base64');

        const content = {
            messageContextInfo: {
                threadId: [],
                deviceListMetadata: {
                    senderKeyIndexes: [],
                    recipientKeyIndexes: []
                },
                deviceListMetadataVersion: 2,
                botMetadata: {
                    pluginMetadata: {},
                    richResponseSourcesMetadata: {
                        sources: []
                    }
                }
            },
            botForwardedMessage: {
                message: {
                    richResponseMessage: {
                        submessages: [
                            {
                                messageType: 2,
                                messageText: introText
                            },
                            {
                                messageType: 3,
                                codeMetadata: {
                                    codeLanguage: "text",
                                    codeBlocks: [
                                        {
                                            highlightType: 0,
                                            codeContent: `${question}\n${query}\n\n${answer}\n${response}`
                                        }
                                    ]
                                }
                            }
                        ],
                        messageType: 1,
                        unifiedResponse: {
                            data: encodedData
                        },
                        contextInfo: {
                            mentionedJid: [],
                            groupMentions: [],
                            statusAttributions: [],
                            forwardingScore: 743,
                            isForwarded: true,
                            forwardedAiBotMessageInfo: {
                                botJid: "867051314767696@bot"
                            },
                            forwardOrigin: 4
                        }
                    }
                }
            }
        };

        try {
            await njabuloai.relayMessage(fanaai, content, {});
        } catch (relayError) {
            console.error("Relay error, falling back to simple text:", relayError.message);
            await repondre(introText);
            await repondre(`${fullAnswer}\n\n${response}`);
        }

        await njabuloai.sendMessage(fanaai, { react: { text: "✅", key: ms.key } }).catch(() => {});

    } catch (error) {
        console.error('AI Error:', error);
        clearInterval(interval);
        if (typingMsg && typingMsg.key) {
            await njabuloai.sendMessage(fanaai, { delete: typingMsg.key }).catch(() => {});
        }
        repondre(`${errorMsg}\n\n${error.message}\n\n${tryAgainLater}`);
    }
}); 
