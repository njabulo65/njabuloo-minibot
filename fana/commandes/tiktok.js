const { fana } = require('../njabulo/fana');
const fs = require('fs');
const { default: axios } = require('axios');
const config = require("../set");
const crypto = require('crypto');
const sharp = require('sharp');
const { generateWAMessageContent, generateWAMessageFromContent } = require('@whiskeysockets/baileys');
const baileys = require('@whiskeysockets/baileys');

if (!global.NJABULO_TIKTOK_POLLS) global.NJABULO_TIKTOK_POLLS = new Map();
if (!global.NJABULO_TIKTOK_LISTENER_SOCKET) global.NJABULO_TIKTOK_LISTENER_SOCKET = null;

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
        return await sharp(Buffer.from(res.data)).resize(640, 360, { fit: 'cover', position: 'centre' }).jpeg({ quality: 75 }).toBuffer();
    } catch { return undefined; }
}

async function resolveVoteNames(pollUpdate, storedData, incomingMsg, njabuloai) {
    const pollUpdateBody = pollUpdate.vote || pollUpdate;
    const encPayload = pollUpdateBody.encPayload || pollUpdate.encPayload;
    const encIv = pollUpdateBody.encIv || pollUpdate.encIv;
    const pollCreationKey = pollUpdate.pollCreationMessageKey || storedData.pollKey;
    const pollMsgId = pollCreationKey?.id;

    const storedMsg = storedData.pollMessage?.message || {};
    let messageSecret = storedMsg?.messageContextInfo?.messageSecret || storedData.pollMessage?.messageContextInfo?.messageSecret;
    const pollContent =
        storedMsg?.pollCreationMessageV3 || storedMsg?.pollCreationMessageV2 || storedMsg?.pollCreationMessage ||
        storedData.pollMessage?.pollCreationMessageV3 || storedData.pollMessage?.pollCreationMessageV2 || storedData.pollMessage?.pollCreationMessage;

    if (!messageSecret && pollContent?.messageContextInfo?.messageSecret) messageSecret = pollContent.messageContextInfo.messageSecret;
    if (typeof messageSecret === 'string') messageSecret = Buffer.from(messageSecret, 'base64');
    if (!messageSecret) return [];

    const optionNames = (pollContent?.options || []).map(o => o.optionName);
    let pollCreatorJid = pollCreationKey?.participant || (pollCreationKey?.fromMe ? (njabuloai.user?.id || storedData.chat) : (pollCreationKey?.remoteJid || storedData.chat));
    pollCreatorJid = normalizeJid(pollCreatorJid);
    const voterJid = normalizeJid(incomingMsg?.key?.participant || incomingMsg?.key?.remoteJid);

    let decrypted = null;
    if (typeof baileys.decryptPollVote === 'function') {
        try { decrypted = baileys.decryptPollVote({ encPayload, encIv }, { pollCreatorJid, pollMsgId, pollEncKey: messageSecret, voterJid }); } catch (e) {}
    }
    if (!decrypted && typeof njabuloai.decryptPollVote === 'function') {
        try { decrypted = await njabuloai.decryptPollVote(pollUpdate); } catch (e) {}
    }
    if (!decrypted) return [];

    const rawSelected = Array.isArray(decrypted.selectedOptions) ? decrypted.selectedOptions : [decrypted.selectedOptions];
    const selectedNorm = rawSelected.map(normalizeSelected).filter(x => x !== null);
    const hashedOptions = optionNames.map(name => ({ name, hash: hashOptionName(name) }));

    let matched = hashedOptions.filter(o => selectedNorm.includes(o.hash)).map(o => o.name);
    if (!matched.length) {
        const indices = selectedNorm.filter(x => typeof x === 'number' && x >= 0 && x < optionNames.length);
        matched = indices.map(i => optionNames[i]).filter(Boolean);
    }
    return matched;
}

async function fetchTikTokInfo(url) {
    const apis = [
        {
            url: `https://api.nexray.web.id/downloader/tiktok?url=${encodeURIComponent(url)}`,
            parse: (data) => {
                if (!data || !data.result) return null;
                const r = data.result;
                return {
                    title: r.title || r.desc || "TikTok Video",
                    author: r.author?.unique_id || r.author?.username || "Unknown",
                    duration: r.duration || "0:00",
                    views: r.views || r.play_count || 0,
                    likes: r.likes || r.digg_count || 0,
                    comments: r.comments || r.comment_count || 0,
                    shares: r.shares || r.share_count || 0,
                    thumbnail: r.cover || r.thumbnail || null,
                    videoUrl: r.video_url || r.video,
                    videoUrlHd: r.video_url_hd || r.video_hd || r.video_url,
                    videoUrlSd: r.video_url_sd || r.video_sd || r.video_url,
                    audioUrl: r.audio_url || r.music_url || r.audio,
                };
            }
        },
        {
            url: `https://www.tikwm.com/api/?url=${encodeURIComponent(url)}`,
            parse: (data) => {
                if (!data || !data.data) return null;
                const r = data.data;
                return {
                    title: r.title || "TikTok Video",
                    author: r.author?.unique_id || r.author?.username || "Unknown",
                    duration: r.duration || "0:00",
                    views: r.play_count || 0,
                    likes: r.digg_count || 0,
                    comments: r.comment_count || 0,
                    shares: r.share_count || 0,
                    thumbnail: r.cover || r.thumbnail || null,
                    videoUrl: r.play || r.video,
                    videoUrlHd: r.hd_play || r.video_hd || r.play,
                    videoUrlSd: r.play || r.video,
                    audioUrl: r.music || r.audio,
                };
            }
        }
    ];
    for (const api of apis) {
        try {
            const response = await axios.get(api.url, { timeout: 30000, headers: { 'User-Agent': 'Mozilla/5.0' } });
            if (response.status === 200) {
                const parsed = api.parse(response.data);
                if (parsed && parsed.videoUrl) return parsed;
            }
        } catch { continue; }
    }
    return null;
}

function attachTikTokPollListener(njabuloai) {
    if (global.NJABULO_TIKTOK_LISTENER_SOCKET === njabuloai) return;
    global.NJABULO_TIKTOK_LISTENER_SOCKET = njabuloai;
    console.log("✅ Android TikTok poll listener attached");

    njabuloai.ev.on('messages.upsert', async (update) => {
        try {
            for (const msg of (update.messages || [])) {
                if (!msg.message?.pollUpdateMessage) continue;
                const pollUpdate = msg.message.pollUpdateMessage;
                const pollKey = pollUpdate.pollCreationMessageKey;
                if (!pollKey?.id) continue;

                const storedData = global.NJABULO_TIKTOK_POLLS.get(pollKey.id);
                if (!storedData) continue;
                if (Date.now() > storedData.expires) { global.NJABULO_TIKTOK_POLLS.delete(pollKey.id); continue; }

                const selectedNames = await resolveVoteNames(pollUpdate, storedData, msg, njabuloai);
                if (!selectedNames.length) continue;

                const isDocument = selectedNames.some(n => /document/i.test(n));
                const isAudio = selectedNames.some(n => /audio/i.test(n));
                const isHd = selectedNames.some(n => /hd/i.test(n));
                const isSd = selectedNames.some(n => /sd/i.test(n));
                const isVideo = selectedNames.some(n => /video/i.test(n)) && !isHd && !isSd;
                if (!isDocument && !isAudio && !isHd && !isSd && !isVideo) continue;

                const chosen = isDocument ? 'document' : isAudio ? 'audio' : isHd ? 'hd' : isSd ? 'sd' : 'video';

                const voterJid = normalizeJid(msg.key?.participant || msg.key?.remoteJid);
                if (!storedData.lastVotes) storedData.lastVotes = new Map();
                if (storedData.lastVotes.get(voterJid) === chosen) continue;
                storedData.lastVotes.set(voterJid, chosen);

                try { await njabuloai.sendMessage(storedData.chat, { react: { text: '📥', key: storedData.pollKey } }); } catch (e) {}
                const statusMsg = await njabuloai.sendMessage(storedData.chat, { text: `⏳ *Processing ${chosen}...*` }, { quoted: storedData.originalMsg }).catch(() => null);

                try {
                    const d = storedData.data;
                    const thumbBuffer = await getThumbBuffer(d.thumbnail);
                    const safeTitle = (d.title || 'tiktok_video').replace(/[\\/:*?"<>|]/g, '_').substring(0, 50);

                    if (isDocument) {
                        const payload = {
                            document: { url: d.videoUrl },
                            mimetype: 'video/mp4',
                            fileName: `${safeTitle}.mp4`,
                            caption: `📄 *${d.title}*\n👤 ${d.author}\n⏱️ ${d.duration}`,
                            contextInfo: {
                                externalAdReply: {
                                    title: d.title, body: `${d.author} • ${d.duration}`, mediaType: 1,
                                    thumbnail: thumbBuffer, renderLargerThumbnail: true, showAdAttribution: true, sourceUrl: storedData.url
                                }
                            }
                        };
                        if (thumbBuffer) payload.jpegThumbnail = thumbBuffer;
                        await njabuloai.sendMessage(storedData.chat, payload, { quoted: storedData.originalMsg });
                    } else if (isAudio) {
                        await njabuloai.sendMessage(storedData.chat, {
                            audio: { url: d.audioUrl || d.videoUrl },
                            mimetype: 'audio/mpeg',
                            fileName: `${safeTitle}.mp3`,
                            ptt: false
                        }, { quoted: storedData.originalMsg });
                    } else if (isHd) {
                        await njabuloai.sendMessage(storedData.chat, { video: { url: d.videoUrlHd || d.videoUrl }, mimetype: 'video/mp4', caption: `🔷 *HD* • ${d.title}` }, { quoted: storedData.originalMsg });
                    } else if (isSd) {
                        await njabuloai.sendMessage(storedData.chat, { video: { url: d.videoUrlSd || d.videoUrl }, mimetype: 'video/mp4', caption: `🔹 *SD* • ${d.title}` }, { quoted: storedData.originalMsg });
                    } else {
                        await njabuloai.sendMessage(storedData.chat, { video: { url: d.videoUrl }, mimetype: 'video/mp4', caption: `🎥 *${d.title}*\n👤 ${d.author}\n⏱️ ${d.duration}` }, { quoted: storedData.originalMsg });
                    }

                    if (statusMsg?.key) await njabuloai.sendMessage(storedData.chat, { delete: statusMsg.key }).catch(() => {});
                    await njabuloai.sendMessage(storedData.chat, { react: { text: '✅', key: storedData.pollKey } }).catch(() => {});
                } catch (err) {
                    if (statusMsg?.key) await njabuloai.sendMessage(storedData.chat, { delete: statusMsg.key }).catch(() => {});
                    await njabuloai.sendMessage(storedData.chat, { text: `❌ Failed: ${err.message}` }, { quoted: storedData.originalMsg }).catch(() => {});
                }
            }
        } catch (err) { console.error('[TIKTOK POLL]', err); }
    });
}

fana({
    nomCom: "tiktok",
    alias: ["tt", "ttdl", "tiktokdl"],
    categorie: "Download",
    reaction: "🎵"
}, async (fanaai, njabuloai, commandeOptions) => {
    const { repondre, ms, arg } = commandeOptions;
    attachTikTokPollListener(njabuloai);

    if (!arg[0]) return await repondre(`⚠️ *Please insert a public TikTok video link!*\n\n📌 Example: .tiktok https://www.tiktok.com/@user/video/xxxxx`);

    const queryURL = arg.join(" ");
    await njabuloai.sendPresenceUpdate('composing', fanaai);
    await njabuloai.sendMessage(fanaai, { text: "📡 Fetching video info..." }, { quoted: ms });

    try {
        const result = await fetchTikTokInfo(queryURL);
        if (!result || !result.videoUrl) throw new Error('No video found');

        const title = result.title || "TikTok Video";
        const author = result.author || "Unknown";
        const duration = result.duration || "0:00";
        const views = result.views || 0;
        const likes = result.likes || 0;
        const comments = result.comments || 0;
        const shares = result.shares || 0;
        const thumbnail = result.thumbnail || null;

        // ========== ANDROID CAROUSEL CARDS + BUTTONS ==========
        let imageMessage = null;
        try {
            imageMessage = (await generateWAMessageContent({ image: { url: thumbnail } }, { upload: njabuloai.waUploadToServer })).imageMessage;
        } catch (e) {}

        const buttons = [{
            name: "cta_url",
            buttonParamsJson: JSON.stringify({
                display_text: "🌐 WA Channel",
                url: config.GURL || "https://whatsapp.com/channel/0029VbAckOZ7tkj92um4KN3u"
            })
        }];

        const cards = [
            {
                header: { title: `📥 *TIKTOK VIDEO*`, hasMediaAttachment: true, imageMessage },
                body: { text: `📹 *Title:* ${title}\n👤 *Author:* ${author}\n⏱️ *Duration:* ${duration}\n👁️ *Views:* ${views}\n❤️ *Likes:* ${likes}\n💬 *Comments:* ${comments}\n📤 *Shares:* ${shares}\n\n📌 *Vote in poll below to choose format*` },
                footer: { text: `🔹 TikTok Downloader` },
                nativeFlowMessage: { buttons }
            },
            {
                header: { title: `📥 *TIKTOK VIDEO*`, hasMediaAttachment: true, imageMessage },
                body: { text: `📌 *Quick Download*\n\n🔹 🎵 Audio (MP3)\n🔹 🎥 Video (MP4)\n🔹 📄 Document (MP4)\n🔹 🔷 HD Video\n🔹 🔹 SD Video\n\n📌 *Select from poll below*` },
                footer: { text: `🔹 Reply by voting` },
                nativeFlowMessage: {
                    buttons: [
                        { name: "cta_copy", buttonParamsJson: JSON.stringify({ display_text: "📋 Copy Link", copy_code: queryURL }) },
                        { name: "cta_url", buttonParamsJson: JSON.stringify({ display_text: "🌐 WA Channel", url: config.GURL || "https://whatsapp.com/channel/0029VbAckOZ7tkj92um4KN3u" }) }
                    ]
                }
            }
        ];

        const message = generateWAMessageFromContent(fanaai, {
            viewOnceMessage: { message: { messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 }, interactiveMessage: { body: { text: `📥 *TikTok Video Downloader*` }, footer: { text: `🔹 Choose your format` }, carouselMessage: { cards } } } }
        }, { quoted: ms });
        await njabuloai.relayMessage(fanaai, message.message, { messageId: message.key.id });

        // Poll
        const pollMsg = await njabuloai.sendMessage(fanaai, {
            poll: { name: `📥 *TikTok Download*\n🎬 ${title}`, values: ["🎵 Audio", "🎥 Video", "📄 Document", "🔷 HD Video", "🔹 SD Video"], selectableCount: 1 }
        }, { quoted: ms });

        global.NJABULO_TIKTOK_POLLS.set(pollMsg.key.id, {
            chat: fanaai, url: queryURL, data: result, pollMessage: pollMsg, pollKey: pollMsg.key, originalMsg: ms, lastVotes: new Map(), expires: Date.now() + 300000
        });
        setTimeout(() => { if (global.NJABULO_TIKTOK_POLLS.has(pollMsg.key.id)) global.NJABULO_TIKTOK_POLLS.delete(pollMsg.key.id); }, 300000);
    } catch (err) {
        await repondre(`⚠️ API unavailable.\n\n❌ Error downloading`);
    }
});
