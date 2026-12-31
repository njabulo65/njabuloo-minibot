const { fana } = require('../njabulo/fana');
const fs = require('fs');
const { default: axios } = require('axios');
const config = require("../set");
const crypto = require('crypto');
const sharp = require('sharp');
const { generateWAMessageContent, generateWAMessageFromContent } = require('@whiskeysockets/baileys');
const baileys = require('@whiskeysockets/baileys');

const API_BASE = config.API_BASE || "https://njabulo-ai.vercel.app";
if (!global.NJABULO_YT_POLLS) global.NJABULO_YT_POLLS = new Map();
if (!global.NJABULO_YT_LISTENER_SOCKET) global.NJABULO_YT_LISTENER_SOCKET = null;

function normalizeJid(jid) {
    if (!jid) return '';
    const s = jid.toString();
    if (/:\d+@/gi.test(s)) { const d = baileys.jidDecode ? baileys.jidDecode(s) : null; return d?.user ? `${d.user}@${d.server}` : s.replace(/:\d+@/, '@'); }
    return s;
}
function hashOptionName(name) { return crypto.createHash('sha256').update(String(name), 'utf8').digest('base64'); }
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
    const pollContent = storedMsg?.pollCreationMessageV3 || storedMsg?.pollCreationMessageV2 || storedMsg?.pollCreationMessage || storedData.pollMessage?.pollCreationMessageV3 || storedData.pollMessage?.pollCreationMessageV2 || storedData.pollMessage?.pollCreationMessage;
    if (!messageSecret && pollContent?.messageContextInfo?.messageSecret) messageSecret = pollContent.messageContextInfo.messageSecret;
    if (typeof messageSecret === 'string') messageSecret = Buffer.from(messageSecret, 'base64');
    if (!messageSecret) return [];

    const optionNames = (pollContent?.options || []).map(o => o.optionName);
    let pollCreatorJid = pollCreationKey?.participant || (pollCreationKey?.fromMe ? (njabuloai.user?.id || storedData.chat) : (pollCreationKey?.remoteJid || storedData.chat));
    pollCreatorJid = normalizeJid(pollCreatorJid);
    const voterJid = normalizeJid(incomingMsg?.key?.participant || incomingMsg?.key?.remoteJid);

    let decrypted = null;
    if (typeof baileys.decryptPollVote === 'function') { try { decrypted = baileys.decryptPollVote({ encPayload, encIv }, { pollCreatorJid, pollMsgId, pollEncKey: messageSecret, voterJid }); } catch (e) {} }
    if (!decrypted && typeof njabuloai.decryptPollVote === 'function') { try { decrypted = await njabuloai.decryptPollVote(pollUpdate); } catch (e) {} }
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

async function fetchYouTubeInfo(url) {
    const cleanUrl = url.split('&')[0].split('?')[0];
    const apiUrl = `https://noobs-api.top/dipto/alldl?url=${encodeURIComponent(cleanUrl)}`;
    const response = await axios.get(apiUrl, { timeout: 30000, headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (response.status === 200 && response.data) {
        const data = response.data;
        let videoUrl = data.result || data.video || data.video_url || data.download_url || null;
        let audioUrl = data.audio || data.audio_url || null;
        let title = data.videoTitle || data.title || data.caption || "YouTube Video";
        let channel = data.author || data.channel || data.uploader || "Unknown";
        let duration = data.duration || "0:00";
        let views = data.views || data.viewCount || 0;
        let likes = data.likes || data.likeCount || 0;
        let thumbnail = data.imageUrl || data.thumbnail || data.cover || null;
        if (Array.isArray(videoUrl)) videoUrl = videoUrl[0];
        if (Array.isArray(audioUrl)) audioUrl = audioUrl[0];
        if (videoUrl && videoUrl.includes('?token=')) { const m = videoUrl.match(/(https?:\/\/[^?]+)/); if (m) videoUrl = m[1]; }
        if (!audioUrl && videoUrl) audioUrl = videoUrl;
        return { title, channel, duration, views, likes, thumbnail, videoUrl, audioUrl };
    }
    throw new Error('No data received');
}

async function fetchYtAudioFallback(ytUrl) {
    for (const ep of [`${API_BASE}/api/ytmp3`, `${API_BASE}/api/ytmp4`]) {
        try {
            const res = await axios.get(`${ep}?q=${encodeURIComponent(ytUrl)}`, { timeout: 30000 });
            const data = res.data;
            const link = data?.result?.downloadUrl || data?.downloadUrl || data?.url || data?.result?.url || data?.result?.audio;
            if (link) return link;
        } catch (e) {}
    }
    return null;
}

function attachYTPollListener(njabuloai) {
    if (global.NJABULO_YT_LISTENER_SOCKET === njabuloai) return;
    global.NJABULO_YT_LISTENER_SOCKET = njabuloai;
    console.log("✅ Android YouTube poll listener attached");

    njabuloai.ev.on('messages.upsert', async (update) => {
        try {
            for (const msg of (update.messages || [])) {
                if (!msg.message?.pollUpdateMessage) continue;
                const pollUpdate = msg.message.pollUpdateMessage;
                const pollKey = pollUpdate.pollCreationMessageKey;
                if (!pollKey?.id) continue;
                const storedData = global.NJABULO_YT_POLLS.get(pollKey.id);
                if (!storedData) continue;
                if (Date.now() > storedData.expires) { global.NJABULO_YT_POLLS.delete(pollKey.id); continue; }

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
                    const safeTitle = (d.title || 'youtube_video').replace(/[\\/:*?"<>|]/g, '_').substring(0, 50);

                    if (isDocument) {
                        const payload = {
                            document: { url: d.videoUrl },
                            mimetype: 'video/mp4',
                            fileName: `${safeTitle}.mp4`,
                            caption: `📄 *${d.title}*\n📺 ${d.channel}\n⏱️ ${d.duration}`,
                            contextInfo: { externalAdReply: { title: d.title, body: `${d.channel} • ${d.duration}`, mediaType: 1, thumbnail: thumbBuffer, renderLargerThumbnail: true, showAdAttribution: true, sourceUrl: storedData.url } }
                        };
                        if (thumbBuffer) payload.jpegThumbnail = thumbBuffer;
                        await njabuloai.sendMessage(storedData.chat, payload, { quoted: storedData.originalMsg });
                    } else if (isAudio) {
                        let audioUrl = d.audioUrl || d.videoUrl;
                        if (!audioUrl || !/\.mp3|audio/i.test(audioUrl)) {
                            const fb = await fetchYtAudioFallback(storedData.url);
                            if (fb) audioUrl = fb;
                        }
                        await njabuloai.sendMessage(storedData.chat, { audio: { url: audioUrl }, mimetype: 'audio/mpeg', fileName: `${safeTitle}.mp3`, ptt: false }, { quoted: storedData.originalMsg });
                    } else if (isHd) {
                        await njabuloai.sendMessage(storedData.chat, { video: { url: d.videoUrl }, mimetype: 'video/mp4', caption: `🔷 *HD* • ${d.title}\n📺 ${d.channel}` }, { quoted: storedData.originalMsg });
                    } else if (isSd) {
                        await njabuloai.sendMessage(storedData.chat, { video: { url: d.videoUrl }, mimetype: 'video/mp4', caption: `🔹 *SD* • ${d.title}\n📺 ${d.channel}` }, { quoted: storedData.originalMsg });
                    } else {
                        await njabuloai.sendMessage(storedData.chat, { video: { url: d.videoUrl }, mimetype: 'video/mp4', caption: `🎬 *${d.title}*\n📺 ${d.channel}\n⏱️ ${d.duration}` }, { quoted: storedData.originalMsg });
                    }

                    if (statusMsg?.key) await njabuloai.sendMessage(storedData.chat, { delete: statusMsg.key }).catch(() => {});
                    await njabuloai.sendMessage(storedData.chat, { react: { text: '✅', key: storedData.pollKey } }).catch(() => {});
                } catch (err) {
                    if (statusMsg?.key) await njabuloai.sendMessage(storedData.chat, { delete: statusMsg.key }).catch(() => {});
                    await njabuloai.sendMessage(storedData.chat, { text: `❌ Failed: ${err.message}` }, { quoted: storedData.originalMsg }).catch(() => {});
                }
            }
        } catch (err) { console.error('[YT POLL]', err); }
    });
}

fana({
    nomCom: "youtube",
    alias: ["yt", "ytdl", "ytmp3", "ytmp4"],
    categorie: "Download",
    reaction: "▶️"
}, async (fanaai, njabuloai, commandeOptions) => {
    const { repondre, ms, arg } = commandeOptions;
    attachYTPollListener(njabuloai);

    if (!arg[0]) return await repondre(`⚠️ *Please insert a YouTube link!*\n\n📌 Example: .youtube https://www.youtube.com/watch?v=xxxxx`);

    const queryURL = arg.join(" ");
    await njabuloai.sendPresenceUpdate('composing', fanaai);
    await njabuloai.sendMessage(fanaai, { text: "📡 Fetching video info..." }, { quoted: ms });

    try {
        const result = await fetchYouTubeInfo(queryURL);
        if (!result || !result.videoUrl) throw new Error('No media found');

        const title = result.title || "YouTube Video";
        const channel = result.channel || "Unknown";
        const duration = result.duration || "0:00";
        const views = result.views || 0;
        const likes = result.likes || 0;
        const thumbnail = result.thumbnail || null;

        let imageMessage = null;
        try { imageMessage = (await generateWAMessageContent({ image: { url: thumbnail } }, { upload: njabuloai.waUploadToServer })).imageMessage; } catch (e) {}

        const buttons = [{ name: "cta_url", buttonParamsJson: JSON.stringify({ display_text: "🌐 WA Channel", url: config.GURL || "https://whatsapp.com/channel/0029VbAckOZ7tkj92um4KN3u" }) }];

        const cards = [
            {
                header: { title: `📥 *YOUTUBE VIDEO*`, hasMediaAttachment: true, imageMessage },
                body: { text: `📹 *Title:* ${title}\n📺 *Channel:* ${channel}\n⏱️ *Duration:* ${duration}\n👁️ *Views:* ${views.toLocaleString()}\n❤️ *Likes:* ${likes.toLocaleString()}\n\n📌 *Vote in poll below to choose format*` },
                footer: { text: `🔹 YouTube Downloader` },
                nativeFlowMessage: { buttons }
            },
            {
                header: { title: `📥 *YOUTUBE VIDEO*`, hasMediaAttachment: true, imageMessage },
                body: { text: `📌 *Quick Download*\n\n🔹 🎵 Audio (MP3)\n🔹 🎥 Video (MP4)\n🔹 📄 Document (MP4)\n🔹 🔷 HD Video\n🔹 🔹 SD Video\n\n📌 *Select from poll below*` },
                footer: { text: `🔹 Reply by voting` },
                nativeFlowMessage: { buttons: [{ name: "cta_copy", buttonParamsJson: JSON.stringify({ display_text: "📋 Copy Link", copy_code: queryURL }) }, { name: "cta_url", buttonParamsJson: JSON.stringify({ display_text: "🌐 WA Channel", url: config.GURL || "https://whatsapp.com/channel/0029VbAckOZ7tkj92um4KN3u" }) }] }
            }
        ];

        const message = generateWAMessageFromContent(fanaai, {
            viewOnceMessage: { message: { messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 }, interactiveMessage: { body: { text: `📥 *YouTube Downloader*` }, footer: { text: `🔹 Choose your format` }, carouselMessage: { cards } } } }
        }, { quoted: ms });
        await njabuloai.relayMessage(fanaai, message.message, { messageId: message.key.id });

        const pollMsg = await njabuloai.sendMessage(fanaai, {
            poll: { name: `📥 *YouTube Download*\n🎬 ${title}`, values: ["🎵 Audio", "🎥 Video", "📄 Document", "🔷 HD Video", "🔹 SD Video"], selectableCount: 1 }
        }, { quoted: ms });

        global.NJABULO_YT_POLLS.set(pollMsg.key.id, {
            chat: fanaai, url: queryURL, data: result, pollMessage: pollMsg, pollKey: pollMsg.key, originalMsg: ms, lastVotes: new Map(), expires: Date.now() + 300000
        });
        setTimeout(() => { if (global.NJABULO_YT_POLLS.has(pollMsg.key.id)) global.NJABULO_YT_POLLS.delete(pollMsg.key.id); }, 300000);
    } catch (err) {
        await repondre(`⚠️ API unavailable.\n\n❌ Error downloading`);
    }
});
