const { fana } = require("../njabulo/fana");
const config = require("../set");
const { downloadContentFromMessage } = require("@whiskeysockets/baileys");
const axios = require("axios");
const FormData = require("form-data");
const ytSearch = require('yt-search');
const crypto = require('crypto');
const sharp = require('sharp');
const baileys = require('@whiskeysockets/baileys');

// ================================================================
//                     🔑 CONFIG
// ================================================================
const SHAZAM_API = "https://njabulo-ai.vercel.app/api/shazam";
const YT_API_BASE = "https://njabulo-ai.vercel.app";

if (!global.NJABULO_SHAZAM_POLLS) global.NJABULO_SHAZAM_POLLS = new Map();
if (!global.NJABULO_SHAZAM_LISTENER_SOCKET) global.NJABULO_SHAZAM_LISTENER_SOCKET = null;

const njabulox = [
  "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
  "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
  "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
];
const pickImg = () => njabulox[Math.floor(Math.random() * njabulox.length)];

const react = (fanaai, njabuloai, ms, emoji) =>
  njabuloai.sendMessage(fanaai, { react: { text: emoji, key: ms.key } }).catch(() => {});

async function channelButtons() {
  return [{
    name: "cta_url",
    buttonParamsJson: JSON.stringify({
      display_text: "🌐 bot Channel",
      id: "backup channel",
      url: config.GURL || "https://github.com/NjabuloJf",
    }),
  }];
}

async function sendCard(fanaai, njabuloai, ms, header, body, imageUrl = null) {
  await njabuloai.sendMessage(fanaai, {
    interactiveMessage: {
      image: { url: imageUrl || pickImg() },
      header: header,
      body: { text: body },
      buttons: await channelButtons(),
      headerType: 1,
    },
  }, { quoted: ms }).catch(() => {});
}

async function downloadMedia(message, type) {
  const stream = await downloadContentFromMessage(message, type);
  let buffer = Buffer.from([]);
  for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);
  return buffer;
}

// ================================================================
//   🎵 Get Audio via Njabulo AI API
// ================================================================
async function getMp3Link(query) {
  try {
    const search = await ytSearch(query);
    if (!search || !search.videos || !search.videos.length) return null;
    const video = search.videos[0];
    const ytUrl = `https://youtu.be/${video.videoId}`;

    const apiUrl = `${YT_API_BASE}/api/ytmp3?q=${encodeURIComponent(ytUrl)}`;
    const { data } = await axios.get(apiUrl, { timeout: 30000 });

    const downloadUrl =
      data?.result?.downloadUrl ||
      data?.downloadUrl ||
      data?.url ||
      data?.result?.url ||
      data?.result?.audio;

    if (downloadUrl) {
      return {
        url: downloadUrl,
        title: video.title,
        thumbnail: video.thumbnail,
      };
    }
    return null;
  } catch (e) {
    console.error("[MP3 ERROR]", e.message);
    return null;
  }
}

// ================================================================
//   🎬 Get Video via Njabulo AI API
// ================================================================
async function getMp4Link(query) {
  try {
    const search = await ytSearch(query);
    if (!search || !search.videos || !search.videos.length) return null;
    const video = search.videos[0];
    const ytUrl = `https://youtu.be/${video.videoId}`;

    const apiUrl = `${YT_API_BASE}/api/ytmp4?q=${encodeURIComponent(ytUrl)}`;
    const { data } = await axios.get(apiUrl, { timeout: 60000 });

    const downloadUrl =
      data?.result?.downloadUrl ||
      data?.downloadUrl ||
      data?.url ||
      data?.result?.url ||
      data?.result?.video;

    if (downloadUrl) {
      return {
        url: downloadUrl,
        title: video.title,
        thumbnail: video.thumbnail,
      };
    }
    return null;
  } catch (e) {
    console.error("[MP4 ERROR]", e.message);
    return null;
  }
}

// ================================================================
//   POLL HELPERS (SHA-256 hash matching)
// ================================================================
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
    return await sharp(Buffer.from(res.data))
      .resize(640, 360, { fit: 'cover', position: 'centre' })
      .jpeg({ quality: 75 })
      .toBuffer();
  } catch { return undefined; }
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
  let pollCreatorJid = pollCreationKey?.participant;
  if (!pollCreatorJid) {
    pollCreatorJid = pollCreationKey?.fromMe
      ? (njabuloai.user?.id || storedData.chat)
      : (pollCreationKey?.remoteJid || storedData.chat);
  }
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
    const indices = selectedNorm.filter(x => typeof x === 'number' && x >= 0 && x < optionNames.length);
    matched = indices.map(i => optionNames[i]).filter(Boolean);
  }
  return matched;
}

// ================================================================
//   POLL VOTE LISTENER
// ================================================================
function attachShazamPollListener(njabuloai) {
  if (global.NJABULO_SHAZAM_LISTENER_SOCKET === njabuloai) return;
  global.NJABULO_SHAZAM_LISTENER_SOCKET = njabuloai;
  console.log("✅ Android Shazam poll listener attached");

  njabuloai.ev.on('messages.upsert', async (update) => {
    try {
      for (const msg of (update.messages || [])) {
        if (!msg.message?.pollUpdateMessage) continue;

        const pollUpdate = msg.message.pollUpdateMessage;
        const pollKey = pollUpdate.pollCreationMessageKey;
        if (!pollKey?.id) continue;

        const storedData = global.NJABULO_SHAZAM_POLLS.get(pollKey.id);
        if (!storedData) continue;

        if (Date.now() > storedData.expires) {
          global.NJABULO_SHAZAM_POLLS.delete(pollKey.id);
          continue;
        }

        const selectedNames = await resolveVoteNames(pollUpdate, storedData, msg, njabuloai);
        if (!selectedNames.length) continue;

        // Determine chosen format
        let chosen = null;
        if (selectedNames.some(n => /audio document/i.test(n))) chosen = 'audio-doc';
        else if (selectedNames.some(n => /video document/i.test(n))) chosen = 'video-doc';
        else if (selectedNames.some(n => /audio/i.test(n))) chosen = 'audio';
        else if (selectedNames.some(n => /video/i.test(n))) chosen = 'video';

        if (!chosen) continue;

        const voterJid = normalizeJid(msg.key?.participant || msg.key?.remoteJid);
        if (!storedData.lastVotes) storedData.lastVotes = new Map();
        if (storedData.lastVotes.get(voterJid) === chosen) continue;
        storedData.lastVotes.set(voterJid, chosen);

        // React 📥 on poll
        try {
          await njabuloai.sendMessage(storedData.chat, {
            react: { text: '📥', key: storedData.pollKey }
          });
        } catch (e) {}

        const statusMsg = await njabuloai.sendMessage(storedData.chat, {
          text: `⏳ *Processing ${chosen}...*\nPlease wait...`
        }, { quoted: storedData.originalMsg }).catch(() => null);

        try {
          const query = `${storedData.title} ${storedData.artist}`;
          const isAudio = chosen === 'audio' || chosen === 'audio-doc';
          const isDoc = chosen === 'audio-doc' || chosen === 'video-doc';

          const media = isAudio ? await getMp3Link(query) : await getMp4Link(query);
          if (!media) throw new Error('Could not find on YouTube');

          const safeTitle = (media.title || storedData.title)
            .replace(/[\\/:*?"<>|]/g, '_')
            .substring(0, 50);
          const thumbBuf = await getThumbBuffer(media.thumbnail || storedData.albumArt);

          if (isDoc) {
            const docPayload = {
              document: { url: media.url },
              mimetype: isAudio ? 'audio/mpeg' : 'video/mp4',
              fileName: `${safeTitle}.${isAudio ? 'mp3' : 'mp4'}`,
              caption: `${isAudio ? '📄' : '🎥'} *${storedData.title}*\n👤 ${storedData.artist}`,
              contextInfo: {
                externalAdReply: {
                  title: storedData.title,
                  body: storedData.artist,
                  mediaType: 1,
                  thumbnail: thumbBuf,
                  renderLargerThumbnail: true,
                  showAdAttribution: true
                }
              }
            };
            if (thumbBuf) docPayload.jpegThumbnail = thumbBuf;
            await njabuloai.sendMessage(storedData.chat, docPayload, { quoted: storedData.originalMsg });
          } else if (isAudio) {
            await njabuloai.sendMessage(storedData.chat, {
              audio: { url: media.url },
              mimetype: 'audio/mpeg',
              fileName: `${safeTitle}.mp3`,
              ptt: false
            }, { quoted: storedData.originalMsg });
          } else {
            await njabuloai.sendMessage(storedData.chat, {
              video: { url: media.url },
              mimetype: 'video/mp4',
              caption: `🎬 *${media.title || storedData.title}*\n👤 ${storedData.artist}`,
              fileName: `${safeTitle}.mp4`
            }, { quoted: storedData.originalMsg });
          }

          if (statusMsg?.key) {
            await njabuloai.sendMessage(storedData.chat, { delete: statusMsg.key }).catch(() => {});
          }
          await njabuloai.sendMessage(storedData.chat, {
            react: { text: '✅', key: storedData.pollKey }
          }).catch(() => {});

        } catch (sendErr) {
          console.error('[SHAZAM POLL] send error:', sendErr.message);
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
      console.error("[SHAZAM POLL] listener error:", err);
    }
  });
}

// ================================================================
//   🎼 .shazam Command
// ================================================================
fana({
  nomCom: "shazam",
  aliases: ["findsong", "whatsong", "recognize", "find", "songid"],
  categorie: "Tools",
  reaction: "🎼",
}, async (fanaai, njabuloai, o) => {
  const { ms, msgRepondu } = o;

  attachShazamPollListener(njabuloai);

  if (!msgRepondu) {
    return sendCard(fanaai, njabuloai, ms, "🎼 *SHAZAM*",
      "Reply to an audio or video message with *.shazam* to identify the song."
    );
  }

  const hasAudio = !!msgRepondu.audioMessage;
  const hasVideo = !!msgRepondu.videoMessage;
  if (!hasAudio && !hasVideo) {
    return sendCard(fanaai, njabuloai, ms, "🎼 *SHAZAM*",
      "❌ Please reply to a *voice note*, *audio file*, or *video*."
    );
  }

  await react(fanaai, njabuloai, ms, "⌛");

  try {
    let buffer;
    if (hasAudio) {
      buffer = await downloadMedia(msgRepondu.audioMessage, "audio");
    } else {
      buffer = await downloadMedia(msgRepondu.videoMessage, "video");
    }

    if (!buffer || buffer.length < 1000) throw new Error("Media too small");

    // --- SEND TO NJABULO AI SHAZAM API ---
    const form = new FormData();
    form.append("file", buffer, { filename: "audio.mp3" });

    const { data } = await axios.post(SHAZAM_API, form, {
      headers: { ...form.getHeaders() },
      timeout: 60000,
      maxBodyLength: Infinity,
      maxContentLength: Infinity,
    });

    const track = data?.track || data?.result || data?.data || null;
    const title = track?.title || track?.name || data?.title || null;
    const artist = track?.subtitle || track?.artist || data?.artist || null;
    const albumArt = track?.images?.coverart || track?.cover || data?.image || null;

    if (!title) {
      await react(fanaai, njabuloai, ms, "❌");
      return sendCard(fanaai, njabuloai, ms, "🎼 *NO MATCH*",
        "❌ Could not identify the song.\n\n*Tips:*\n• Use a longer clip (5+ seconds)\n• Clear music, not just vocals"
      );
    }

    // Send "Song Found" card
    const bodyText = `🎵 *Title:* ${title}\n👤 *Artist:* ${artist || "Unknown"}\n\n📌 *Vote in poll below to choose format*`;
    await sendCard(fanaai, njabuloai, ms, "🎼 *SONG FOUND*", bodyText, albumArt);
    await react(fanaai, njabuloai, ms, "✅");

    // ========== POLL — Audio / Video / Document variants ==========
    const pollName = `🎼 *${title}*\n👤 ${artist || "Unknown"}\n\n📌 How to send this song?`;
    const pollMsg = await njabuloai.sendMessage(fanaai, {
      poll: {
        name: pollName,
        values: ["🎵 Audio", "🎬 Video", "📄 Audio Document", "🎥 Video Document"],
        selectableCount: 1
      }
    }, { quoted: ms });

    global.NJABULO_SHAZAM_POLLS.set(pollMsg.key.id, {
      chat: fanaai,
      title,
      artist: artist || "Unknown",
      albumArt,
      pollMessage: pollMsg,
      pollKey: pollMsg.key,
      originalMsg: ms,
      lastVotes: new Map(),
      expires: Date.now() + 300000
    });

    console.log(`[SHAZAM] Poll sent: ${pollMsg.key.id}`);

    setTimeout(() => {
      if (global.NJABULO_SHAZAM_POLLS.has(pollMsg.key.id)) {
        global.NJABULO_SHAZAM_POLLS.delete(pollMsg.key.id);
      }
    }, 300000);

  } catch (e) {
    console.error("[Shazam Error]", e.response?.data || e.message);
    await react(fanaai, njabuloai, ms, "❌");
    const errMsg = e.response?.data?.message || e.message;
    await sendCard(fanaai, njabuloai, ms, "❌ *ERROR*", `Failed: ${errMsg}`);
  }
});
