const JavaScriptObfuscator = require("javascript-obfuscator");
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
        console.error('Translation error:', error.message);
        return text;
    }
};

// ========== TRANSLATED BUTTON FUNCTION ==========
async function getTranslatedButton() {
    const lang = config.LANGUAGE || "en";
    return await translateText("📋 Copy Code", lang);
}

// ── Base button definition (Copy button) ────────────────────────
async function getButtons(copyCode) {
    const copyCodeText = await getTranslatedButton();
    return [
        {
            name: "cta_copy",
            buttonParamsJson: JSON.stringify({
                display_text: copyCodeText,
                id: "copy",
                copy_code: copyCode || "",
            }),
        },
    ];
}

// ── Helper that sends an interactive message with buttons ─────
async function sendFormattedMessage(njabuloai, fanaai, text, ms) {
    const buttons = await getButtons(text);
    await njabuloai.sendMessage(
        fanaai,
        {
            interactiveMessage: {
                header: text,
                buttons: buttons,
                headerType: 1
            }
        },
        { quoted: ms }
    ).catch(() => {});
}

// ── Obfuscate command ─────────────────────────────────────────────
fana(
    {
        nomCom: "obfuscate",
        alias: ["obfuscate", "encrypt"],
        categorie: "General",
        reaction: "🔒",
    },
    async (fanaai, njabuloai, commandeOptions) => {
        const { ms, arg, repondre } = commandeOptions;
        const lang = config.LANGUAGE || "en";

        const jsObfuscator = await translateText("📌 *JavaScript Obfuscator*", lang);
        const afterCommand = await translateText("After the command, provide a valid JavaScript code for encryption.", lang);
        const example = await translateText("📝 *Example:*", lang);
        const errorMsg = await translateText("❌ *Error*", lang);
        const somethingWrong = await translateText("Something went wrong. Check if your code is logical and has the correct syntax.", lang);
        const validCode = await translateText("Make sure you entered valid JavaScript code.", lang);
        const codeTruncated = await translateText("Code truncated due to length", lang);

        if (!arg[0]) {
            return sendFormattedMessage(
                njabuloai,
                fanaai,
                `${jsObfuscator}\n\n${afterCommand}\n\n${example} .obfuscate console.log('Hello World')`,
                ms
            );
        }

        try {
            const code = arg.join(" ");
            const obfuscated = JavaScriptObfuscator.obfuscate(code, {
                compact: true,
                controlFlowFlattening: true,
                controlFlowFlatteningThreshold: 1,
                numbersToExpressions: true,
                simplify: true,
                stringArrayShuffle: true,
                splitStrings: true,
                stringArrayThreshold: 1,
            });

            let finalText = obfuscated.getObfuscatedCode();
            if (finalText.length > 3000) {
                finalText = finalText.substring(0, 2970) + `\n\n...*[${codeTruncated}]*`;
            }

            await sendFormattedMessage(njabuloai, fanaai, finalText, ms);

        } catch (error) {
            console.error("Obfuscation error:", error);
            await sendFormattedMessage(
                njabuloai,
                fanaai,
                `${errorMsg}\n\n${somethingWrong}\n\n${validCode}`,
                ms
            );
        }
    }
);
