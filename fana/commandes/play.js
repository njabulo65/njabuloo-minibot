const { fana } = require("../njabulo/fana");
const axios = require('axios');
const ytSearch = require('yt-search');
const conf = require(__dirname + '/../set');
const crypto = require('crypto');
const sharp = require('sharp');
const { generateWAMessageContent, generateWAMessageFromContent } = require('@whiskeysockets/baileys');
const baileys = require('@whiskeysockets/baileys');

// ========== TRANSLATE ==========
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
            if (response.data && response.data.responseData) return response.data.responseData.translatedText || text;
            return text;
        }
    } catch { return text; }
};

const API_BASE = conf.API_BASE || "https://njabulo-ai.vercel.app";

if (!global.NJABULO_PLAY_POLLS) global.NJABULO_PLAY_POLLS = new Map();
if (!global.NJABULO_PLAY_LISTENER_SOCKET) global.NJABULO_PLAY_LISTENER_SOCKET = null;

// ========== HELPERS ==========
function normalizeJid(jid) {
    if (!jid) return '';
    const s = jid.toString();
    if (/:\d+@/gi.test(s)) {
        const decode = baileys.jidDecode ? baileys.jidDecode(s) : null;
        if (decode?.user && decode?.server) return `${decode.user}@${decode.server}`;
        return s.replace(/:\d+@/, '@');
    }
    return s;
}

function getJidCandidates(...jids) {
    const out = [];
    const seen = new Set();
    for (const j of jids) {
        if (!j) continue;
        const n = normalizeJid(j);
        if (n && !seen.has(n)) {
            seen.add(n);
            out.push(n);
        }
    }
    return out;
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

async function getThumbBuffer(imageUrl) {
    try {
        if (!imageUrl) return undefined;
        const res = await axios.get(imageUrl, { responseType: 'arraybuffer', timeout: 10000 });
        return await sharp(Buffer.from(res.data))
            .resize(640, 360, { fit: 'cover', position: 'centre' })
            .jpeg({ quality: 75 })
            .toBuffer();
    } catch { return undefined; }
}

async function fetchPlayDownloadUrl(ytUrl) {
    let downloadLink = null;
    for (const endpoint of [`${API_BASE}/api/ytmp3`, `${API_BASE}/api/ytmp4`]) {
        try {
            const apiURL = `${endpoint}?q=${encodeURIComponent(ytUrl)}`;
            const response = await axios.get(apiURL, { timeout: 30000 });
            const data = response.data;
            downloadLink =
                data?.result?.downloadUrl ||
                data?.downloadUrl ||
                data?.url ||
                data?.result?.url ||
                data?.result?.audio ||
                data?.result?.mp3;
            if (downloadLink) break;
        } catch (e) {}
    }
    return downloadLink;
}

// ========== FIXED FOR PRIVATE CHAT + GROUPS + LID ==========
async function resolveVoteNames(pollUpdate, storedData, incomingMsg, njabuloai) {
    const pollUpdateBody = pollUpdate.vote || pollUpdate;
    const encPayload = pollUpdateBody.encPayload || pollUpdate.encPayload;
    const encIv = pollUpdateBody.encIv || pollUpdate.encIv;

    const pollCreationKey = pollUpdate.pollCreationMessageKey || storedData.pollKey;
    const pollMsgId = pollCreationKey?.id || storedData.pollKey?.id;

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
    if (!messageSecret) {
        console.log("[PLAY POLL] ❌ No messageSecret");
        return [];
    }

    const optionNames = (pollContent?.options || []).map(o => o.optionName);

    const botJid = normalizeJid(njabuloai.user?.id);
    const botLid = normalizeJid(
        njabuloai.user?.lid ||
        njabuloai.authState?.creds?.me?.lid
    );

    // Creator candidates
    const creatorCandidates = getJidCandidates(
        pollCreationKey?.participant,
        storedData.pollKey?.participant,
        botJid,
        botLid,
        storedData.chat
    );

    // Voter candidates
    const voterCandidates = getJidCandidates(
        incomingMsg?.key?.participant,
        incomingMsg?.key?.participantAlt,
        incomingMsg?.key?.remoteJid,
        incomingMsg?.key?.remoteJidAlt,
        incomingMsg?.senderPn,
        incomingMsg?.key?.senderPn,
        incomingMsg?.senderLid,
        incomingMsg?.key?.senderLid
    );

    let decrypted = null;

    outer:
    for (const creator of creatorCandidates) {
        for (const voter of voterCandidates) {
            if (typeof baileys.decryptPollVote === 'function') {
                try {
                    const res = baileys.decryptPollVote(
                        { encPayload, encIv },
                        {
                            pollCreatorJid: creator,
                            pollMsgId,
                            pollEncKey: messageSecret,
                            voterJid: voter
                        }
                    );
                    if (res && res.selectedOptions !== undefined) {
                        decrypted = res;
                        console.log(`[PLAY POLL] ✅ decrypted creator=${creator} voter=${voter}`);
                        break outer;
                    }
                } catch (e) {
                    // try next
                }
            }
        }
    }

    if (!decrypted && typeof njabuloai.decryptPollVote === 'function') {
        try {
            decrypted = await njabuloai.decryptPollVote(pollUpdate);
            if (decrypted) console.log("[PLAY POLL] ✅ socket.decryptPollVote ok");
        } catch (e) {}
    }

    if (!decrypted || decrypted.selectedOptions === undefined) {
        console.log("[PLAY POLL] ❌ Could not decrypt vote in DM/group");
        return [];
    }

    const rawSelected = Array.isArray(decrypted.selectedOptions)
        ? decrypted.selectedOptions
        : [decrypted.selectedOptions];
    const selectedNorm = rawSelected.map(normalizeSelected).filter(x => x !== null);

    const hashedOptions = optionNames.map(name => ({ name, hash: hashOptionName(name) }));

    let matched = hashedOptions.filter(o => selectedNorm.includes(o.hash)).map(o => o.name);
    if (!matched.length) {
        const indices = selectedNorm.filter(x => typeof x === 'number' && x >= 0 && x < optionNames.length);
        matched = indices.map(i => optionNames[i]).filter(Boolean);
    }

    console.log("[PLAY POLL] Matched option names:", matched);
    return matched;
}

// ========== POLL LISTENER ==========
function attachPlayPollListener(njabuloai) {
    if (global.NJABULO_PLAY_LISTENER_SOCKET === njabuloai) return;
    global.NJABULO_PLAY_LISTENER_SOCKET = njabuloai;
    console.log("✅ Android Play poll listener attached");

    njabuloai.ev.on('messages.upsert', async (update) => {
        try {
            for (const msg of (update.messages || [])) {
                if (!msg.message?.pollUpdateMessage) continue;

                const pollUpdate = msg.message.pollUpdateMessage;
                const pollKey = pollUpdate.pollCreationMessageKey;
                if (!pollKey?.id) continue;

                const storedData = global.NJABULO_PLAY_POLLS.get(pollKey.id);
                if (!storedData) continue;

                if (Date.now() > storedData.expires) {
                    global.NJABULO_PLAY_POLLS.delete(pollKey.id);
                    continue;
                }

                const selectedNames = await resolveVoteNames(pollUpdate, storedData, msg, njabuloai);
                if (!selectedNames.length) continue;

                const isDocument = selectedNames.some(n => /document/i.test(n));
                const isAudio = selectedNames.some(n => /audio/i.test(n));
                if (!isDocument && !isAudio) continue;

                const chosen = isDocument ? 'document' : 'audio';

                const voterJid = normalizeJid(msg.key?.participant || msg.key?.remoteJid);
                if (!storedData.lastVotes) storedData.lastVotes = new Map();
                if (storedData.lastVotes.get(voterJid) === chosen) continue;
                storedData.lastVotes.set(voterJid, chosen);

                try {
                    await njabuloai.sendMessage(storedData.chat, {
                        react: { text: '📥', key: storedData.pollKey }
                    });
                } catch (e) {}

                const comingText = isDocument
                    ? `📄 *Preparing document...*\n⏳ Please wait...`
                    : `🎵 *Music coming...*\n⏳ Please wait...`;

                const statusMsg = await njabuloai.sendMessage(storedData.chat, {
                    text: comingText
                }, { quoted: storedData.originalMsg }).catch(() => null);

                try {
                    const downloadLink = await fetchPlayDownloadUrl(storedData.ytUrl);
                    if (!downloadLink) throw new Error('Could not get download link');

                    if (isDocument) {
                        const thumbBuffer = await getThumbBuffer(storedData.thumbnail);

                        const docPayload = {
                            document: { url: downloadLink },
                            mimetype: 'audio/mpeg',
                            fileName: `${storedData.safeTitle}.mp3`,
                            caption: `📄 *${storedData.title}*\n👤 ${storedData.artist}\n⏱️ ${storedData.timestamp}`,
                            contextInfo: {
                                externalAdReply: {
                                    title: storedData.title,
                                    body: `${storedData.artist} • ${storedData.timestamp}`,
                                    mediaType: 1,
                                    thumbnail: thumbBuffer,
                                    renderLargerThumbnail: true,
                                    showAdAttribution: true,
                                    sourceUrl: storedData.ytUrl
                                }
                            }
                        };
                        if (thumbBuffer) docPayload.jpegThumbnail = thumbBuffer;

                        await njabuloai.sendMessage(storedData.chat, docPayload, { quoted: storedData.originalMsg });
                    } else {
                        await njabuloai.sendMessage(storedData.chat, {
                            audio: { url: downloadLink },
                            mimetype: 'audio/mpeg',
                            fileName: `${storedData.safeTitle}.mp3`,
                            ptt: false
                        }, { quoted: storedData.originalMsg });
                    }

                    if (statusMsg?.key) {
                        await njabuloai.sendMessage(storedData.chat, { delete: statusMsg.key }).catch(() => {});
                    }
                    await njabuloai.sendMessage(storedData.chat, {
                        react: { text: '✅', key: storedData.pollKey }
                    }).catch(() => {});

                } catch (sendErr) {
                    if (statusMsg?.key) {
                        await njabuloai.sendMessage(storedData.chat, { delete: statusMsg.key }).catch(() => {});
                    }
                    await njabuloai.sendMessage(storedData.chat, {
                        text: `❌ Failed: ${sendErr.message}`
                    }, { quoted: storedData.originalMsg }).catch(() => {});
                    await njabuloai.sendMessage(storedData.chat, {
                        react: { text: '❌', key: storedData.pollKey }
                    }).catch(() => {});
                }
            }
        } catch (err) {
            console.error('[PLAY POLL] listener error:', err);
        }
    });
}

// ========== MAIN PLAY COMMAND ==========
fana({
    nomCom: "play",
    aliases: ["music", "play", "mp3"],
    categorie: "download",
    reaction: "🎵"
}, async (fanaai, njabuloai, commandOptions) => {
    const { arg, ms } = commandOptions;
    const lang = conf.LANGUAGE || "en";

    attachPlayPollListener(njabuloai);

    const provideSong = await translateText("Please provide a song name or keyword.", lang);
    const noResults = await translateText("No results found for your query.", lang);
    const searchResults = await translateText("🔍 Search Results for:", lang);
    const foundResults = await translateText("📂 Found", lang);
    const resultsLabel = await translateText("results", lang);
    const errorOccurred = await translateText("An error occurred:", lang);

    let query = arg ? arg.join(' ') : '';

    if (!query || query.trim() === '') {
        return njabuloai.sendMessage(fanaai, {
            text: provideSong
        }, { quoted: ms });
    }

    try {
        const search = await ytSearch(query);
        if (!search || !search.videos || !search.videos[0]) {
            return njabuloai.sendMessage(fanaai, {
                text: noResults
            }, { quoted: ms });
        }

        const firstVideo = search.videos[0];
        const videoId = firstVideo.videoId;
        const title = firstVideo.title;
        const artist = firstVideo.author.name;
        const safeTitle = title.replace(/[\\/:*?"<>|]/g, '');
        const ytUrl = `https://youtu.be/${videoId}`;
        const thumbnail = firstVideo.thumbnail;

        // ======================================================
        //   ANDROID: CAROUSEL CARDS + BUTTONS
        // ======================================================
        const viewOnYoutube = await translateText("view on YouTube channel", lang);

        const cards = await Promise.all(
            search.videos.slice(0, 5).map(async (video) => ({
                header: {
                    title: `*🎧 ${video.title}*`,
                    hasMediaAttachment: true,
                    imageMessage: (await generateWAMessageContent({ image: { url: video.thumbnail } }, { upload: njabuloai.waUploadToServer })).imageMessage,
                },
                body: {
                    text: `⏱️ ${video.duration || 'Unknown'}\n👤 ${video.author?.name || 'Unknown'}\n\n📌 *Vote in poll below to choose format*`,
                },
                footer: { text: "" },
                nativeFlowMessage: {
                    buttons: [
                        {
                            name: "cta_url",
                            buttonParamsJson: JSON.stringify({
                                display_text: viewOnYoutube,
                                url: `https://youtu.be/${video.videoId}`,
                            }),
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
                            body: { text: `${searchResults} ${query}` },
                            footer: { text: `${foundResults} ${search.videos.length} ${resultsLabel}` },
                            carouselMessage: { cards },
                        },
                    },
                },
            },
            {
                quoted: {
                    key: {
                        fromMe: false,
                        participant: `0@s.whatsapp.net`,
                        remoteJid: "status@broadcast"
                    },
                    message: {
                        contactMessage: {
                            displayName: "ɳʝαႦυʅσ ʝႦ",
                            vcard: `BEGIN:VCARD\nVERSION:3.0\nN:Njabulo-Jb;BOT;;;\nFN:Njabulo-Jb\nitem1.TEL;waid=26777821911:+26777821911\nitem1.X-AbLabel:Bot\nEND:VCARD`
                        }
                    }
                }
            }
        );

        await njabuloai.relayMessage(fanaai, message.message, { messageId: message.key.id });

        // ======================================================
        //   POLL — Audio / Document
        // ======================================================
        const pollName = `🎵 *${title}*\n👤 ${artist}\n⏱️ ${firstVideo.timestamp}\n\n📌 How to send this song?`;
        const pollMsg = await njabuloai.sendMessage(fanaai, {
            poll: {
                name: pollName,
                values: ["🎵 Audio", "📄 Document"],
                selectableCount: 1
            }
        }, { quoted: ms });

        global.NJABULO_PLAY_POLLS.set(pollMsg.key.id, {
            chat: fanaai,
            ytUrl: ytUrl,
            title: title,
            artist: artist,
            timestamp: firstVideo.timestamp,
            safeTitle,
            thumbnail,
            pollMessage: pollMsg,
            pollKey: pollMsg.key,
            originalMsg: ms,
            lastVotes: new Map(),
            expires: Date.now() + 300000
        });

        console.log(`[SONG] Poll sent: ${pollMsg.key.id}`);

        setTimeout(() => {
            if (global.NJABULO_PLAY_POLLS.has(pollMsg.key.id)) {
                global.NJABULO_PLAY_POLLS.delete(pollMsg.key.id);
                console.log(`[SONG] Poll expired: ${pollMsg.key.id}`);
            }
        }, 300000);

    } catch (err) {
        console.error('[SONG] Error:', err);
        await njabuloai.sendMessage(fanaai, {
            text: `${errorOccurred} ${err.message}`,
        }, { quoted: ms });
    }
});
