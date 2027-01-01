const { fana } = require("../njabulo/fana");
const s = require("../set");
const fs = require('fs');
const config = require("../set");
const Heroku = require('heroku-client');
const axios = require("axios");
const crypto = require("crypto");
const baileys = require("@whiskeysockets/baileys");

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

// ========== IMAGE LIST ==========
const njabulox = [
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg4.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg5.png",
];
const getRandomImage = () => njabulox[Math.floor(Math.random() * njabulox.length)];

// ========== BUTTONS ==========
async function getButtons() {
    const lang = config.LANGUAGE || "en";
    const waChannel = await translateText("🌐 Channel", lang);
    return [
        {
            name: "cta_url",
            buttonParamsJson: JSON.stringify({
                display_text: waChannel,
                id: "backup channel",
                url: config.GURL
            })
        }
    ];
}

// ========== IMAGE + BUTTON MESSAGE ==========
async function sendFormattedMessage(njabuloai, fanaai, text, ms, body = "") {
    try {
        const buttons = await getButtons();
        const interactive = {
            image: { url: getRandomImage() },
            header: text,
            buttons,
            headerType: 1
        };
        if (body) interactive.body = { text: body };

        await njabuloai.sendMessage(fanaai, { interactiveMessage: interactive }, { quoted: ms });
    } catch {
        const lang = config.LANGUAGE || "en";
        const channelLabel = await translateText("🌐 Channel", lang);
        const finalText = `${text}\n\n${body ? body + "\n\n" : ""}🔗 *${channelLabel}:* ${config.GURL || ""}`;
        await njabuloai.sendMessage(fanaai, { text: finalText }, { quoted: ms }).catch(() => {});
    }
}

function getDescriptionFromEnv(varName) {
    try {
        const filePath = "./app.json";
        const fileContent = fs.readFileSync(filePath, 'utf-8');
        const configFile = JSON.parse(fileContent);
        return configFile.env[varName]?.description || "The environment variable description was not found.";
    } catch {
        return "Description not available.";
    }
}

// ========== SETTINGS OPTIONS ==========
const SETTINGS_OPTIONS = [
    { nom: "ADM", choix: ['yes', "no"] },
    { nom: "ANTICALL", choix: ['yes', 'no'] },
    { nom: "AUTO_REACT", choix: ['yes', "no"] },
    { nom: "AUTO_VIEW_STATUS", choix: ['yes', "no"] },
    { nom: 'AUTO_SAVE_STATUS', choix: ['yes', "no"] },
    { nom: "PM_PERMIT", choix: ['yes', "no"] },
    { nom: 'MODE', choix: ["public", "private"] },
    { nom: "STARTING_MESSAGE", choix: ['on', "off"] },
    { nom: "AUTO_READ_MESSAGES", choix: ['on', "off"] },
    { nom: 'PRESENCE', choix: ["online", "typing", 'recording'] },
    { nom: "CHAT_BOT", choix: ['on', 'off'] }
];

function decorateChoice(choice) {
    const c = String(choice).toLowerCase();
    if (c === 'yes') return '✅ Yes';
    if (c === 'no') return '❌ No';
    if (c === 'on') return '✅ On';
    if (c === 'off') return '❌ Off';
    if (c === 'public') return '🌍 Public';
    if (c === 'private') return '🔒 Private';
    if (c === 'online') return '🟢 Online';
    if (c === 'typing') return '⌨️ Typing';
    if (c === 'recording') return '🎙️ Recording';
    return String(choice);
}

function undecorateChoice(label, choix) {
    const clean = String(label).replace(/^[^\w]+/, '').trim().toLowerCase();
    return choix.find(c => c.toLowerCase() === clean)
        || choix.find(c => clean.includes(c.toLowerCase()))
        || null;
}

// ========== POLL STATE ==========
if (!global.NJABULO_SETTINGS_POLLS_1) global.NJABULO_SETTINGS_POLLS_1 = new Map();
if (!global.NJABULO_SETTINGS_POLLS_2) global.NJABULO_SETTINGS_POLLS_2 = new Map();
if (!global.NJABULO_SETTINGS_POLL_SOCKET) global.NJABULO_SETTINGS_POLL_SOCKET = null;

function normalizeJid(jid) {
    if (!jid) return '';
    const str = jid.toString();
    if (/:\d+@/gi.test(str)) {
        const decode = baileys.jidDecode ? baileys.jidDecode(str) : null;
        if (decode?.user && decode?.server) return `${decode.user}@${decode.server}`;
        return str.replace(/:\d+@/, '@');
    }
    return str;
}

function hashOptionName(name) {
    return crypto.createHash('sha256').update(String(name), 'utf8').digest('base64');
}

function normalizeSelected(v) {
    if (v == null) return null;
    if (typeof v === 'string') return v;
    if (Buffer.isBuffer(v) || v instanceof Uint8Array) return Buffer.from(v).toString('base64');
    if (typeof v === 'number') return v;
    if (typeof v === 'object') {
        if (v.type === 'Buffer' && Array.isArray(v.data)) return Buffer.from(v.data).toString('base64');
        if (v.value != null) return normalizeSelected(v.value);
        if (v[0] != null && typeof v[0] === 'number') return Buffer.from(v).toString('base64');
    }
    return null;
}

async function resolveVoteNames(pollUpdate, storedData, incomingMsg, njabuloai) {
    const pollUpdateBody = pollUpdate.vote || pollUpdate;
    const encPayload = pollUpdateBody.encPayload || pollUpdate.encPayload;
    const encIv = pollUpdateBody.encIv || pollUpdate.encIv;

    const pollCreationKey = pollUpdate.pollCreationMessageKey || storedData.pollKey;
    const pollMsgId = pollCreationKey?.id;

    const storedMsg = storedData.pollMessage?.message || {};
    let messageSecret =
        storedMsg?.messageContextInfo?.messageSecret ||
        storedData.pollMessage?.messageContextInfo?.messageSecret;

    const pollContent =
        storedMsg?.pollCreationMessageV3 ||
        storedMsg?.pollCreationMessageV2 ||
        storedMsg?.pollCreationMessage ||
        storedData.pollMessage?.pollCreationMessageV3 ||
        storedData.pollMessage?.pollCreationMessageV2 ||
        storedData.pollMessage?.pollCreationMessage;

    if (!messageSecret && pollContent?.messageContextInfo?.messageSecret) {
        messageSecret = pollContent.messageContextInfo.messageSecret;
    }
    if (typeof messageSecret === 'string') messageSecret = Buffer.from(messageSecret, 'base64');
    if (!messageSecret) return [];

    const optionNames = (pollContent?.options || []).map(o => o.optionName);
    let pollCreatorJid =
        pollCreationKey?.participant ||
        (pollCreationKey?.fromMe
            ? (njabuloai.user?.id || storedData.chat)
            : (pollCreationKey?.remoteJid || storedData.chat));
    pollCreatorJid = normalizeJid(pollCreatorJid);
    const voterJid = normalizeJid(incomingMsg?.key?.participant || incomingMsg?.key?.remoteJid);

    let decrypted = null;
    if (typeof baileys.decryptPollVote === 'function') {
        try {
            decrypted = baileys.decryptPollVote(
                { encPayload, encIv },
                { pollCreatorJid, pollMsgId, pollEncKey: messageSecret, voterJid }
            );
        } catch (e) {}
    }
    if (!decrypted && typeof njabuloai.decryptPollVote === 'function') {
        try { decrypted = await njabuloai.decryptPollVote(pollUpdate); } catch (e) {}
    }
    if (!decrypted) return [];

    const rawSelected = Array.isArray(decrypted.selectedOptions)
        ? decrypted.selectedOptions
        : [decrypted.selectedOptions];
    const selectedNorm = rawSelected.map(normalizeSelected).filter(x => x !== null);

    const hashedOptions = optionNames.map(name => ({ name, hash: hashOptionName(name) }));
    let matched = hashedOptions.filter(o => selectedNorm.includes(o.hash)).map(o => o.name);

    if (!matched.length) {
        const indices = selectedNorm.filter(
            x => typeof x === 'number' && x >= 0 && x < optionNames.length
        );
        matched = indices.map(i => optionNames[i]).filter(Boolean);
    }
    return matched;
}

// ========== SEND VALUE POLL (STEP 2) ==========
async function sendValuePoll(njabuloai, chat, option, lang, originalMsg, allowedJid) {
    const valueLabels = option.choix.map(decorateChoice);
    const description = getDescriptionFromEnv(option.nom);
    const header = `⚙️ *${option.nom}*`;
    const body = `📝 ${description}\n\n_${await translateText("Vote the new value:", lang)}_`;

    await sendFormattedMessage(njabuloai, chat, header, originalMsg, body);

    const pollName =
        `⚙️ *${await translateText("SET VALUE", lang)}: ${option.nom}*\n\n` +
        `_${await translateText("Vote your choice:", lang)}_`;

    const pollMsg = await njabuloai.sendMessage(chat, {
        poll: {
            name: pollName,
            values: valueLabels,
            selectableCount: 1
        }
    }, { quoted: originalMsg });

    global.NJABULO_SETTINGS_POLLS_2.set(pollMsg.key.id, {
        chat,
        option,
        valueLabels,
        allowedJid,
        pollMessage: pollMsg,
        pollKey: pollMsg.key,
        originalMsg,
        expires: Date.now() + 300000
    });

    setTimeout(() => {
        if (global.NJABULO_SETTINGS_POLLS_2.has(pollMsg.key.id)) {
            global.NJABULO_SETTINGS_POLLS_2.delete(pollMsg.key.id);
        }
    }, 300000);
}

// ========== POLL LISTENER ==========
function attachSettingsPollListener(njabuloai) {
    if (global.NJABULO_SETTINGS_POLL_SOCKET === njabuloai) return;
    global.NJABULO_SETTINGS_POLL_SOCKET = njabuloai;
    console.log("✅ Settings poll listener attached");

    njabuloai.ev.on('messages.upsert', async (update) => {
        try {
            for (const msg of (update.messages || [])) {
                if (!msg.message?.pollUpdateMessage) continue;

                const pollUpdate = msg.message.pollUpdateMessage;
                const pollKey = pollUpdate.pollCreationMessageKey;
                if (!pollKey?.id) continue;

                const voterJid = normalizeJid(msg.key?.participant || msg.key?.remoteJid);

                // ===== POLL 1 (SELECT SETTING) =====
                if (global.NJABULO_SETTINGS_POLLS_1.has(pollKey.id)) {
                    const stored = global.NJABULO_SETTINGS_POLLS_1.get(pollKey.id);
                    if (Date.now() > stored.expires) {
                        global.NJABULO_SETTINGS_POLLS_1.delete(pollKey.id);
                        continue;
                    }

                    if (stored.allowedJid && voterJid !== stored.allowedJid) continue;

                    const selectedNames = await resolveVoteNames(pollUpdate, stored, msg, njabuloai);
                    if (!selectedNames.length) continue;

                    const chosen = selectedNames[0];
                    const option = SETTINGS_OPTIONS.find(o =>
                        chosen === o.nom ||
                        chosen.toUpperCase() === o.nom.toUpperCase() ||
                        chosen.toUpperCase().includes(o.nom.toUpperCase())
                    );
                    if (!option) continue;

                    global.NJABULO_SETTINGS_POLLS_1.delete(pollKey.id);

                    try {
                        await njabuloai.sendMessage(stored.chat, {
                            react: { text: '📥', key: stored.pollKey }
                        });
                    } catch (e) {}

                    const lang = config.LANGUAGE || "en";
                    await sendValuePoll(njabuloai, stored.chat, option, lang, stored.originalMsg, stored.allowedJid);
                    continue;
                }

                // ===== POLL 2 (SELECT VALUE) =====
                if (global.NJABULO_SETTINGS_POLLS_2.has(pollKey.id)) {
                    const stored = global.NJABULO_SETTINGS_POLLS_2.get(pollKey.id);
                    if (Date.now() > stored.expires) {
                        global.NJABULO_SETTINGS_POLLS_2.delete(pollKey.id);
                        continue;
                    }

                    if (stored.allowedJid && voterJid !== stored.allowedJid) continue;

                    const selectedNames = await resolveVoteNames(pollUpdate, stored, msg, njabuloai);
                    if (!selectedNames.length) continue;

                    const chosen = selectedNames[0];
                    const value = undecorateChoice(chosen, stored.option.choix);
                    if (!value) continue;

                    global.NJABULO_SETTINGS_POLLS_2.delete(pollKey.id);

                    try {
                        await njabuloai.sendMessage(stored.chat, {
                            react: { text: '📥', key: stored.pollKey }
                        });
                    } catch (e) {}

                    const lang = config.LANGUAGE || "en";

                    try {
                        const heroku = new Heroku({ token: s.HEROKU_API_KEY });
                        await heroku.patch(`/apps/${s.HEROKU_APP_NAME}/config-vars`, {
                            body: { [stored.option.nom]: value }
                        });

                        const doneText = await translateText(
                            `✅ *${stored.option.nom}* has been set to *${value}*.\n\n♻️ Heroku is restarting the bot...`,
                            lang
                        );
                        await sendFormattedMessage(njabuloai, stored.chat, `✅ ${await translateText("SETTING UPDATED", lang)}`, stored.originalMsg, doneText);

                        try {
                            await njabuloai.sendMessage(stored.chat, {
                                react: { text: '✅', key: stored.pollKey }
                            });
                        } catch (e) {}
                    } catch (e) {
                        console.error('[SETTINGS POLL] heroku error:', e.message);
                        const errText = await translateText(`❌ Failed: ${e.message}`, lang);
                        await sendFormattedMessage(njabuloai, stored.chat, `❌ ${await translateText("ERROR", lang)}`, stored.originalMsg, errText);

                        try {
                            await njabuloai.sendMessage(stored.chat, {
                                react: { text: '❌', key: stored.pollKey }
                            });
                        } catch (e) {}
                    }
                }
            }
        } catch (err) {
            console.error('[SETTINGS POLL] listener error:', err);
        }
    });
}

// ================================================================
//   🗳️ .settings → POLL FLOW (image + button + poll)
// ================================================================
fana({
    nomCom: 'settings',
    categorie: "HEROKU-CLIENT"
}, async (fanaai, njabuloai, context) => {
    const { ms, superUser } = context;
    const lang = config.LANGUAGE || "en";
    attachSettingsPollListener(njabuloai);

    const ownerOnly = await translateText("❌ This command is for my owner only!", lang);
    const chooseVariable = await translateText("📌 Please vote to choose which setting to change", lang);

    if (!superUser) {
        return sendFormattedMessage(njabuloai, fanaai, `🚫 ${ownerOnly}`, ms);
    }

    const allowedJid = normalizeJid(ms.key?.participant || ms.key?.remoteJid);

    const settingLabels = SETTINGS_OPTIONS.map(o => o.nom);

    const header = `⚙️ ${await translateText("NJABULO SETTINGS", lang)}`;
    const body =
        `📌 ${chooseVariable}\n\n` +
        `📋 ${SETTINGS_OPTIONS.length} ${await translateText("options available", lang)}\n` +
        `_${await translateText("Vote on the poll below:", lang)}_`;

    try {
        await sendFormattedMessage(njabuloai, fanaai, header, ms, body);

        const pollName =
            `⚙️ *${await translateText("SETTINGS", lang)}*\n\n` +
            `_${await translateText("Which setting do you want to change?", lang)}_`;

        const pollMsg = await njabuloai.sendMessage(fanaai, {
            poll: {
                name: pollName,
                values: settingLabels,
                selectableCount: 1
            }
        }, { quoted: ms });

        global.NJABULO_SETTINGS_POLLS_1.set(pollMsg.key.id, {
            chat: fanaai,
            allowedJid,
            pollMessage: pollMsg,
            pollKey: pollMsg.key,
            originalMsg: ms,
            expires: Date.now() + 300000
        });

        setTimeout(() => {
            if (global.NJABULO_SETTINGS_POLLS_1.has(pollMsg.key.id)) {
                global.NJABULO_SETTINGS_POLLS_1.delete(pollMsg.key.id);
            }
        }, 300000);

        console.log(`[SETTINGS POLL 1] Sent: ${pollMsg.key.id}`);
    } catch (e) {
        console.error('[SETTINGS] poll send error:', e.message);
        await sendFormattedMessage(njabuloai, fanaai, `❌ ${e.message}`, ms);
    }
});

// ================================================================
//   ALL OTHER COMMANDS (unchanged)
// ================================================================
fana({
    nomCom: 'status-read',
    categorie: "HEROKU-CLIENT"
}, async (fanaai, njabuloai, context) => {
    const { ms, superUser, arg } = context;
    const lang = config.LANGUAGE || "en";

    const restricted = await translateText("❌ This command is restricted to the bot owner.", lang);
    const instructions = await translateText("📌 Instructions:\n\nType 'readstatus yes' to enable or 'readstatus no' to disable.", lang);
    const invalidOption = await translateText("❌ Invalid option. Type 'readstatus yes' or 'readstatus no'.", lang);
    const enabled = await translateText("✅ Auto-read status has been enabled successfully.", lang);
    const disabled = await translateText("✅ Auto-read status has been disabled successfully.", lang);

    if (!superUser) return sendFormattedMessage(njabuloai, fanaai, restricted, ms);
    if (!arg[0]) return sendFormattedMessage(njabuloai, fanaai, instructions, ms);

    const option = arg.join(' ').toLowerCase();
    let responseMessage;
    switch (option) {
        case "yes": s.AUTO_READ_STATUS = 'yes'; responseMessage = enabled; break;
        case "no": s.AUTO_READ_STATUS = 'no'; responseMessage = disabled; break;
        default: return sendFormattedMessage(njabuloai, fanaai, invalidOption, ms);
    }
    await sendFormattedMessage(njabuloai, fanaai, responseMessage, ms);
});

fana({
    nomCom: 'startmessage',
    categorie: "HEROKU-CLIENT"
}, async (fanaai, njabuloai, context) => {
    const { ms, superUser, arg } = context;
    const lang = config.LANGUAGE || "en";

    const restricted = await translateText("❌ This command is restricted to the bot owner.", lang);
    const instructions = await translateText("📌 Instructions:\n\nType 'startmessage yes' to enable or 'startmessage no' to disable.", lang);
    const invalidOption = await translateText("❌ Invalid option. Type 'startmessage yes' or 'startmessage no'.", lang);
    const enabled = await translateText("✅ Start message has been enabled successfully.", lang);
    const disabled = await translateText("✅ Start message has been disabled successfully.", lang);

    if (!superUser) return sendFormattedMessage(njabuloai, fanaai, restricted, ms);
    if (!arg[0]) return sendFormattedMessage(njabuloai, fanaai, instructions, ms);

    const option = arg.join(' ').toLowerCase();
    let responseMessage;
    switch (option) {
        case "yes": s.DP = 'yes'; responseMessage = enabled; break;
        case "no": s.DP = 'no'; responseMessage = disabled; break;
        default: return sendFormattedMessage(njabuloai, fanaai, invalidOption, ms);
    }
    await sendFormattedMessage(njabuloai, fanaai, responseMessage, ms);
});

fana({
    nomCom: 'publicmode',
    categorie: "HEROKU-CLIENT"
}, async (fanaai, njabuloai, context) => {
    const { ms, superUser, arg } = context;
    const lang = config.LANGUAGE || "en";

    const restricted = await translateText("❌ This command is restricted to the bot owner.", lang);
    const instructions = await translateText("📌 Instructions:\n\nType 'publicmode yes' to enable or 'publicmode no' to disable.", lang);
    const invalidOption = await translateText("❌ Invalid option. Type 'publicmode yes' or 'publicmode no'.", lang);
    const enabled = await translateText("✅ Public mode has been enabled successfully.", lang);
    const disabled = await translateText("✅ Public mode has been disabled successfully.", lang);

    if (!superUser) return sendFormattedMessage(njabuloai, fanaai, restricted, ms);
    if (!arg[0]) return sendFormattedMessage(njabuloai, fanaai, instructions, ms);

    const option = arg.join(' ').toLowerCase();
    let responseMessage;
    switch (option) {
        case "yes": s.MODE = 'yes'; responseMessage = enabled; break;
        case "no": s.MODE = 'no'; responseMessage = disabled; break;
        default: return sendFormattedMessage(njabuloai, fanaai, invalidOption, ms);
    }
    await sendFormattedMessage(njabuloai, fanaai, responseMessage, ms);
});

fana({
    nomCom: 'autorecord',
    categorie: "HEROKU-CLIENT"
}, async (fanaai, njabuloai, context) => {
    const { ms, superUser, arg } = context;
    const lang = config.LANGUAGE || "en";

    const restricted = await translateText("❌ This command is restricted to the bot owner.", lang);
    const instructions = await translateText("📌 Instructions:\n\nType 'autorecord yes' to enable or 'autorecord no' to disable.", lang);
    const invalidOption = await translateText("❌ Invalid option. Type 'autorecord yes' or 'autorecord no'.", lang);
    const enabled = await translateText("✅ Auto-record has been enabled successfully.", lang);
    const disabled = await translateText("✅ Auto-record has been disabled successfully.", lang);

    if (!superUser) return sendFormattedMessage(njabuloai, fanaai, restricted, ms);
    if (!arg[0]) return sendFormattedMessage(njabuloai, fanaai, instructions, ms);

    const option = arg.join(' ').toLowerCase();
    let responseMessage;
    switch (option) {
        case "yes": s.ETAT = '3'; responseMessage = enabled; break;
        case "no": s.ETAT = 'no'; responseMessage = disabled; break;
        default: return sendFormattedMessage(njabuloai, fanaai, invalidOption, ms);
    }
    await sendFormattedMessage(njabuloai, fanaai, responseMessage, ms);
});

fana({
    nomCom: 'autotyping',
    categorie: "HEROKU-CLIENT"
}, async (fanaai, njabuloai, context) => {
    const { ms, superUser, arg } = context;
    const lang = config.LANGUAGE || "en";

    const restricted = await translateText("❌ This command is restricted to the bot owner.", lang);
    const instructions = await translateText("📌 Instructions:\n\nType 'autotyping yes' to enable or 'autotyping no' to disable.", lang);
    const invalidOption = await translateText("❌ Invalid option. Type 'autotyping yes' or 'autotyping no'.", lang);
    const enabled = await translateText("✅ Auto-typing has been enabled successfully.", lang);
    const disabled = await translateText("✅ Auto-typing has been disabled successfully.", lang);

    if (!superUser) return sendFormattedMessage(njabuloai, fanaai, restricted, ms);
    if (!arg[0]) return sendFormattedMessage(njabuloai, fanaai, instructions, ms);

    const option = arg.join(' ').toLowerCase();
    let responseMessage;
    switch (option) {
        case "yes": s.ETAT = '2'; responseMessage = enabled; break;
        case "no": s.ETAT = 'no'; responseMessage = disabled; break;
        default: return sendFormattedMessage(njabuloai, fanaai, invalidOption, ms);
    }
    await sendFormattedMessage(njabuloai, fanaai, responseMessage, ms);
});

fana({
    nomCom: 'alwaysonline',
    categorie: "HEROKU-CLIENT"
}, async (fanaai, njabuloai, context) => {
    const { ms, superUser, arg } = context;
    const lang = config.LANGUAGE || "en";

    const restricted = await translateText("❌ This command is restricted to the bot owner.", lang);
    const instructions = await translateText("📌 Instructions:\n\nType 'alwaysonline yes' to enable or 'alwaysonline no' to disable.", lang);
    const invalidOption = await translateText("❌ Invalid option. Type 'alwaysonline yes' or 'alwaysonline no'.", lang);
    const enabled = await translateText("✅ Always online has been enabled successfully.", lang);
    const disabled = await translateText("✅ Always online has been disabled successfully.", lang);

    if (!superUser) return sendFormattedMessage(njabuloai, fanaai, restricted, ms);
    if (!arg[0]) return sendFormattedMessage(njabuloai, fanaai, instructions, ms);

    const option = arg.join(' ').toLowerCase();
    let responseMessage;
    switch (option) {
        case "yes": s.ETAT = '1'; responseMessage = enabled; break;
        case "no": s.ETAT = 'no'; responseMessage = disabled; break;
        default: return sendFormattedMessage(njabuloai, fanaai, invalidOption, ms);
    }
    await sendFormattedMessage(njabuloai, fanaai, responseMessage, ms);
});

fana({
    nomCom: 'privatemode',
    categorie: "HEROKU-CLIENT"
}, async (fanaai, njabuloai, context) => {
    const { ms, superUser, arg } = context;
    const lang = config.LANGUAGE || "en";

    const restricted = await translateText("❌ This command is restricted to the bot owner.", lang);
    const instructions = await translateText("📌 Instructions:\n\nType 'privatemode yes' to enable or 'privatemode no' to disable.", lang);
    const invalidOption = await translateText("❌ Invalid option. Type 'privatemode yes' or 'privatemode no'.", lang);
    const enabled = await translateText("✅ Private mode has been enabled successfully.", lang);
    const disabled = await translateText("✅ Private mode has been disabled successfully.", lang);

    if (!superUser) return sendFormattedMessage(njabuloai, fanaai, restricted, ms);
    if (!arg[0]) return sendFormattedMessage(njabuloai, fanaai, instructions, ms);

    const option = arg.join(' ').toLowerCase();
    let responseMessage;
    switch (option) {
        case "yes": s.MODE = 'no'; responseMessage = enabled; break;
        case "no": s.MODE = 'yes'; responseMessage = disabled; break;
        default: return sendFormattedMessage(njabuloai, fanaai, invalidOption, ms);
    }
    await sendFormattedMessage(njabuloai, fanaai, responseMessage, ms);
});

fana({
    nomCom: 'status-like',
    categorie: "HEROKU-CLIENT"
}, async (fanaai, njabuloai, context) => {
    const { ms, superUser, arg } = context;
    const lang = config.LANGUAGE || "en";

    const restricted = await translateText("❌ This command is restricted to the bot owner.", lang);
    const instructions = await translateText("📌 Instructions:\n\nType 'autolikestatus yes' to enable or 'autolikestatus no' to disable.", lang);
    const invalidOption = await translateText("❌ Invalid option. Type 'autolikestatus yes' or 'autolikestatus no'.", lang);
    const enabled = await translateText("✅ Auto-like status has been enabled successfully.", lang);
    const disabled = await translateText("✅ Auto-like status has been disabled successfully.", lang);

    if (!superUser) return sendFormattedMessage(njabuloai, fanaai, restricted, ms);
    if (!arg[0]) return sendFormattedMessage(njabuloai, fanaai, instructions, ms);

    const option = arg.join(' ').toLowerCase();
    let responseMessage;
    switch (option) {
        case "yes": s.AUTO_LIKE_STATUS = 'yes'; responseMessage = enabled; break;
        case "no": s.AUTO_LIKE_STATUS = 'no'; responseMessage = disabled; break;
        default: return sendFormattedMessage(njabuloai, fanaai, invalidOption, ms);
    }
    await sendFormattedMessage(njabuloai, fanaai, responseMessage, ms);
});

// ========== changevars helper (unchanged) ==========
function changevars(commandName, varName) {
    fana({
        nomCom: commandName,
        categorie: 'HEROKU-CLIENT'
    }, async (fanaai, njabuloai, context) => {
        const { arg, superUser, ms } = context;
        const lang = config.LANGUAGE || "en";

        const ownerOnly = await translateText("❌ This command is for my owner only!", lang);
        const missingVars = await translateText("❌ Fill in the HEROKU_APP_NAME and HEROKU_API_KEY environment variables", lang);
        const changing = await translateText("✅ Heroku variable is changing. The bot is restarting...", lang);

        if (!superUser) return sendFormattedMessage(njabuloai, fanaai, ownerOnly, ms);
        if (!s.HEROKU_APP_NAME || !s.HEROKU_API_KEY) return sendFormattedMessage(njabuloai, fanaai, missingVars, ms);
        if (!arg[0]) return sendFormattedMessage(njabuloai, fanaai, `📌 ${getDescriptionFromEnv(varName)}`, ms);

        const heroku = new Heroku({ token: s.HEROKU_API_KEY });
        await heroku.patch(`/apps/${s.HEROKU_APP_NAME}/config-vars`, {
            body: { [varName]: arg.join(" ") }
        });

        await sendFormattedMessage(njabuloai, fanaai, changing, ms);
    });
}

changevars("setprefix", "PREFIXES");
changevars("menulinks", "BOT_MENU_LINKS");
