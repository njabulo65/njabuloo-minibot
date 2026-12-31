const { fana } = require("../njabulo/fana");
const config = require("../set");
const axios = require("axios");
const crypto = require("crypto");
const baileys = require("@whiskeysockets/baileys");
const ytSearch = require("yt-search");

// ================================================================
//                     🖼️ FALLBACK IMAGES
// ================================================================
const njabulox = [
  "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
  "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
  "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
];
const pickImg = () => njabulox[Math.floor(Math.random() * njabulox.length)];

// ========== TRANSLATE ==========
let translateText = async (text, targetLang) => {
  try {
    if (!targetLang || targetLang === "en") return text;
    try {
      const { translate } = require("@vitalets/google-translate-api");
      const result = await translate(text, { to: targetLang });
      return result.text;
    } catch {
      const response = await axios.get(
        `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|${targetLang}`,
        { timeout: 5000 }
      );
      return response.data?.responseData?.translatedText || text;
    }
  } catch {
    return text;
  }
};

// ================================================================
//                     🛠️ HELPERS
// ================================================================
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

async function sendLyrics(fanaai, njabuloai, ms, header, body, quoted = null) {
  const quote = quoted || ms;
  try {
    return await njabuloai.sendMessage(fanaai, {
      interactiveMessage: {
        image: { url: pickImg() },
        header,
        body: { text: body },
        buttons: await channelButtons(),
        headerType: 1,
      },
    }, { quoted: quote });
  } catch (e1) {
    console.error("[Lyrics] Interactive failed:", e1.message);
  }

  try {
    return await njabuloai.sendMessage(fanaai, {
      image: { url: pickImg() },
      caption: `${header}\n\n${body}`,
    }, { quoted: quote });
  } catch (e2) {
    console.error("[Lyrics] Image failed:", e2.message);
  }

  return await njabuloai.sendMessage(fanaai, {
    text: `${header}\n\n${body}`,
  }, { quoted: quote }).catch(() => null);
}

async function sendCard(fanaai, njabuloai, ms, header, body) {
  try {
    await njabuloai.sendMessage(fanaai, {
      interactiveMessage: {
        image: { url: pickImg() },
        header,
        body: { text: body },
        buttons: await channelButtons(),
        headerType: 1,
      },
    }, { quoted: ms });
  } catch {
    await njabuloai.sendMessage(fanaai, { text: `${header}\n\n${body}` }, { quoted: ms }).catch(() => {});
  }
}

// ================================================================
//   🔎 SOURCE 0: NJABULO AI LYRICS API (PRIMARY)
// ================================================================
const NJABULO_LYRICS_API = "https://njabulo-ai.vercel.app/api/lyrics";

async function njabuloLyrics(query) {
  try {
    const { data } = await axios.get(NJABULO_LYRICS_API, {
      params: { q: query },
      timeout: 20000,
    });
    if (!data) return null;

    const r = data.result || data.data || data;
    const plain = r.plainLyrics || r.plain || r.lyrics || r.lyric || data.lyrics || null;
    const synced = r.syncedLyrics || r.synced || data.synced || null;
    const title = r.title || r.trackName || r.name || data.title || query;
    const artist = r.artist || r.artistName || data.artist || "Unknown";
    const album = r.album || r.albumName || data.album || null;
    const duration = r.duration || data.duration || null;

    if (plain || synced) {
      return { title, artist, album, duration, plain, synced, source: "Njabulo AI" };
    }

    if (Array.isArray(data.result) && data.result.length > 0) {
      const best = data.result.find(x => x.plainLyrics || x.lyrics || x.syncedLyrics) || data.result[0];
      if (best && (best.plainLyrics || best.lyrics || best.syncedLyrics)) {
        return {
          title: best.title || best.trackName || query,
          artist: best.artist || best.artistName || "Unknown",
          album: best.album || best.albumName || null,
          duration: best.duration || null,
          plain: best.plainLyrics || best.lyrics || null,
          synced: best.syncedLyrics || best.synced || null,
          source: "Njabulo AI",
        };
      }
    }
    return null;
  } catch (e) {
    console.error("[Njabulo Lyrics]", e.message);
    return null;
  }
}

// ================================================================
//   🔎 FALLBACK SOURCES
// ================================================================
const LRCLIB_HEADERS = {
  "User-Agent": "NjabuloBot/1.0 (https://github.com/NjabuloJf)",
  "Lrclib-Client": "NjabuloBot v1.0 (https://github.com/NjabuloJf)",
  Accept: "application/json",
};

async function lrclibSearch(query) {
  try {
    const { data } = await axios.get("https://lrclib.net/api/search", {
      params: { q: query },
      headers: LRCLIB_HEADERS,
      timeout: 20000,
    });
    if (Array.isArray(data) && data.length > 0) {
      const withLyrics = data.filter(x => x.plainLyrics || x.syncedLyrics);
      return withLyrics.length > 0 ? withLyrics : data;
    }
    return null;
  } catch { return null; }
}

async function lrclibGet(artist, title) {
  try {
    const { data } = await axios.get("https://lrclib.net/api/get", {
      params: { track_name: title, artist_name: artist },
      headers: LRCLIB_HEADERS,
      timeout: 20000,
    });
    return data && (data.plainLyrics || data.syncedLyrics) ? data : null;
  } catch { return null; }
}

async function lyricsOvh(artist, title) {
  try {
    const { data } = await axios.get(
      `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`,
      { timeout: 20000, headers: { "User-Agent": "NjabuloBot/1.0" } }
    );
    return data?.lyrics?.trim() || null;
  } catch { return null; }
}

async function textylSearch(query) {
  try {
    const { data } = await axios.get(
      `https://api.textyl.co/api/lyrics?q=${encodeURIComponent(query)}`,
      { timeout: 20000 }
    );
    if (Array.isArray(data) && data.length > 0) return data.map(x => x.lyrics).join("\n");
    return null;
  } catch { return null; }
}

// ================================================================
//   🎯 SMART LYRICS FINDER — Njabulo AI first
// ================================================================
async function findLyricsSmart(input) {
  const nj = await njabuloLyrics(input);
  if (nj) return nj;

  if (input.includes(" - ")) {
    const [artist, title] = input.split(" - ").map(s => s.trim());
    const data = await lrclibGet(artist, title);
    if (data) {
      return {
        title: data.trackName || title,
        artist: data.artistName || artist,
        album: data.albumName,
        duration: data.duration,
        plain: data.plainLyrics || null,
        synced: data.syncedLyrics || null,
        source: "LRCLIB",
      };
    }
  }

  const results = await lrclibSearch(input);
  if (results && results.length > 0) {
    const best = results.find(r => r.plainLyrics) || results[0];
    if (best.plainLyrics || best.syncedLyrics) {
      return {
        title: best.trackName || best.name || input,
        artist: best.artistName || "Unknown",
        album: best.albumName || null,
        duration: best.duration || null,
        plain: best.plainLyrics || null,
        synced: best.syncedLyrics || null,
        source: "LRCLIB",
      };
    }
  }

  const textylResult = await textylSearch(input);
  if (textylResult) {
    return { title: input, artist: "Unknown", album: null, duration: null, plain: textylResult, synced: null, source: "textyl.co" };
  }

  if (input.includes(" - ")) {
    const [artist, title] = input.split(" - ").map(s => s.trim());
    const lyrics = await lyricsOvh(artist, title);
    if (lyrics) {
      return { title, artist, album: null, duration: null, plain: lyrics, synced: null, source: "lyrics.ovh" };
    }
  }

  return null;
}

// ================================================================
//   🎵 POLL STATE + DOWNLOAD HELPERS
// ================================================================
const NJABULO_API_BASE =
  config.NJABULO_API_BASE ||
  config.API_BASE ||
  "https://njabulo-ai.vercel.app";

if (!global.NJABULO_LYRICS_POLLS) global.NJABULO_LYRICS_POLLS = new Map();
if (!global.NJABULO_LYRICS_POLL_SOCKET) global.NJABULO_LYRICS_POLL_SOCKET = null;

function normalizeJid(jid) {
  if (!jid) return "";
  const s = jid.toString();
  if (/:\d+@/gi.test(s)) {
    const decode = baileys.jidDecode ? baileys.jidDecode(s) : null;
    if (decode?.user && decode?.server) return `${decode.user}@${decode.server}`;
    return s.replace(/:\d+@/, "@");
  }
  return s;
}

function hashOptionName(name) {
  return crypto.createHash("sha256").update(String(name), "utf8").digest("base64");
}

function normalizeSelected(v) {
  if (v == null) return null;
  if (typeof v === "string") return v;
  if (Buffer.isBuffer(v) || v instanceof Uint8Array) return Buffer.from(v).toString("base64");
  if (typeof v === "number") return v;
  if (typeof v === "object") {
    if (v.type === "Buffer" && Array.isArray(v.data)) return Buffer.from(v.data).toString("base64");
    if (v.value != null) return normalizeSelected(v.value);
    if (v[0] != null && typeof v[0] === "number") return Buffer.from(v).toString("base64");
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
  if (typeof messageSecret === "string") messageSecret = Buffer.from(messageSecret, "base64");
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
  if (typeof baileys.decryptPollVote === "function") {
    try {
      decrypted = baileys.decryptPollVote(
        { encPayload, encIv },
        { pollCreatorJid, pollMsgId, pollEncKey: messageSecret, voterJid }
      );
    } catch (e) {}
  }
  if (!decrypted && typeof njabuloai.decryptPollVote === "function") {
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
      x => typeof x === "number" && x >= 0 && x < optionNames.length
    );
    matched = indices.map(i => optionNames[i]).filter(Boolean);
  }
  return matched;
}

async function fetchMediaBuffer(url, kind = "audio") {
  const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36",
    Accept: kind === "video"
      ? "video/mp4,video/*;q=0.9,*/*;q=0.8"
      : "audio/mpeg,audio/*;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
  };

  const res = await axios.get(url, {
    responseType: "arraybuffer",
    timeout: 120000,
    maxRedirects: 10,
    maxContentLength: 300 * 1024 * 1024,
    headers,
    validateStatus: () => true,
  });

  if (res.status >= 400) throw new Error(`Media link HTTP ${res.status}`);

  const buf = Buffer.from(res.data);
  const ct = String(res.headers["content-type"] || "").toLowerCase();
  const head = buf.slice(0, 500).toString("utf8").toLowerCase();

  if (ct.includes("text/html") || head.includes("<!doctype html") || head.includes("<html")) {
    throw new Error("Link returned HTML instead of media");
  }

  const minSize = kind === "video" ? 50 * 1024 : 20 * 1024;
  if (buf.length < minSize) {
    throw new Error(`File too small (${(buf.length / 1024).toFixed(1)} kB)`);
  }

  if (kind === "video" && !buf.slice(0, 300).includes(Buffer.from("ftyp"))) {
    throw new Error("Not a valid MP4 (missing ftyp)");
  }

  return { buffer: buf, contentType: ct, size: buf.length };
}

async function callNjabuloDownload(path, query) {
  const endpoint = `${NJABULO_API_BASE}${path}?q=${encodeURIComponent(query)}`;
  console.log(`[LYRICS DL] Fetching: ${endpoint}`);

  const { data, status } = await axios.get(endpoint, {
    timeout: 60000,
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36",
      Accept: "application/json",
    },
    validateStatus: () => true,
  });

  if (status !== 200 || !data) throw new Error(`API HTTP ${status}`);

  const r = data.result || data;
  const direct =
    r.url || r.download_url || r.downloadUrl || r.audio || r.video ||
    data.url || data.download_url || data.downloadUrl || null;
  const proxy = r.proxy_url || data.proxy_url || null;

  if (!direct && !proxy) throw new Error("API returned no download URL");

  return {
    direct, proxy,
    title: r.title || data.title || query,
    thumbnail: r.thumbnail || data.thumbnail || null,
    quality: r.quality || data.quality || null,
    source: r.source || data.source || "njabulo-ai",
  };
}

async function downloadMediaForMode(mode, ytUrl, title) {
  const path = mode === "audio" ? "/api/ytmp3" : "/api/ytmp4";
  const kind = mode === "audio" ? "audio" : "video";

  let apiRes;
  try {
    apiRes = await callNjabuloDownload(path, ytUrl);
  } catch (e) {
    console.log(`[LYRICS DL] API by URL failed, trying title: ${title}`);
    apiRes = await callNjabuloDownload(path, title);
  }

  const candidates = [apiRes.direct, apiRes.proxy].filter(Boolean);
  let lastError = null;

  for (const url of candidates) {
    try {
      const media = await fetchMediaBuffer(url, kind);
      return { ...apiRes, ...media, finalUrl: url };
    } catch (e) {
      console.error(`[LYRICS DL] ${kind} candidate failed:`, e.message);
      lastError = e;
    }
  }
  throw lastError || new Error("No valid media URL found");
}

// ========== POLL LISTENER ==========
function attachLyricsPollListener(njabuloai) {
  if (global.NJABULO_LYRICS_POLL_SOCKET === njabuloai) return;
  global.NJABULO_LYRICS_POLL_SOCKET = njabuloai;
  console.log("✅ Lyrics Audio/Video poll listener attached");

  njabuloai.ev.on("messages.upsert", async (update) => {
    try {
      for (const msg of (update.messages || [])) {
        if (!msg.message?.pollUpdateMessage) continue;

        const pollUpdate = msg.message.pollUpdateMessage;
        const pollKey = pollUpdate.pollCreationMessageKey;
        if (!pollKey?.id) continue;

        const stored = global.NJABULO_LYRICS_POLLS.get(pollKey.id);
        if (!stored) continue;

        if (Date.now() > stored.expires) {
          global.NJABULO_LYRICS_POLLS.delete(pollKey.id);
          continue;
        }

        const selectedNames = await resolveVoteNames(pollUpdate, stored, msg, njabuloai);
        if (!selectedNames.length) {
          console.log("[LYRICS POLL] no vote decrypted");
          continue;
        }

        const chosen = selectedNames[0];
        let mode = null;
        if (chosen === stored.labels.audio) mode = "audio";
        else if (chosen === stored.labels.video) mode = "video";
        else if (/audio|mp3/i.test(chosen)) mode = "audio";
        else if (/video|mp4/i.test(chosen)) mode = "video";

        if (!mode) continue;

        global.NJABULO_LYRICS_POLLS.delete(pollKey.id);

        try {
          await njabuloai.sendMessage(stored.chat, {
            react: { text: "📥", key: stored.pollKey }
          });
        } catch (e) {}

        const lang = config.LANGUAGE || "en";
        const statusText = mode === "audio"
          ? `⏳ *${await translateText("Downloading audio...", lang)}*`
          : `⏳ *${await translateText("Downloading video...", lang)}*`;

        const statusMsg = await njabuloai.sendMessage(stored.chat, {
          text: statusText
        }, { quoted: stored.originalMsg }).catch(() => null);

        try {
          const media = await downloadMediaForMode(mode, stored.ytUrl, stored.searchTitle);

          if (statusMsg?.key) {
            await njabuloai.sendMessage(stored.chat, { delete: statusMsg.key }).catch(() => {});
          }

          const caption =
            `🎵 *${stored.title}*\n` +
            `👤 ${stored.author}\n` +
            (stored.timestamp ? `⏱️ ${stored.timestamp}` : "");

          if (mode === "audio") {
            try {
              await njabuloai.sendMessage(stored.chat, {
                audio: media.buffer,
                mimetype: media.contentType || "audio/mpeg",
                fileName: `${stored.safeTitle}.mp3`,
                ptt: false,
                caption,
              }, { quoted: stored.originalMsg });
            } catch (sendErr) {
              await njabuloai.sendMessage(stored.chat, {
                document: media.buffer,
                mimetype: media.contentType || "audio/mpeg",
                fileName: `${stored.safeTitle}.mp3`,
                caption: `📄 ${caption}\n\n⚠️ Sent as document: ${sendErr.message}`,
              }, { quoted: stored.originalMsg });
            }
          } else {
            try {
              await njabuloai.sendMessage(stored.chat, {
                video: media.buffer,
                mimetype: media.contentType || "video/mp4",
                fileName: `${stored.safeTitle}.mp4`,
                caption: `🎬 ${caption}`,
              }, { quoted: stored.originalMsg });
            } catch (sendErr) {
              await njabuloai.sendMessage(stored.chat, {
                document: media.buffer,
                mimetype: media.contentType || "video/mp4",
                fileName: `${stored.safeTitle}.mp4`,
                caption: `📄 ${caption}\n\n⚠️ Sent as document: ${sendErr.message}`,
              }, { quoted: stored.originalMsg });
            }
          }

          try {
            await njabuloai.sendMessage(stored.chat, {
              react: { text: "✅", key: stored.pollKey }
            });
          } catch (e) {}
        } catch (err) {
          console.error("[LYRICS POLL] send error:", err.message);

          if (statusMsg?.key) {
            await njabuloai.sendMessage(stored.chat, { delete: statusMsg.key }).catch(() => {});
          }

          await sendCard(stored.chat, njabuloai, stored.originalMsg,
            "❌ *DOWNLOAD FAILED*",
            `Could not download ${mode}: ${err.message}`
          );

          try {
            await njabuloai.sendMessage(stored.chat, {
              react: { text: "❌", key: stored.pollKey }
            });
          } catch (e) {}
        }
      }
    } catch (err) {
      console.error("[LYRICS POLL] listener error:", err);
    }
  });
}

// ================================================================
//   📜 .lyrics <song name> → LYRICS + POLL (Audio / Video)
// ================================================================
fana({
  nomCom: "lyrics",
  aliases: ["lyric", "lirik", "songlyrics", "letras", "ly"],
  categorie: "Music",
  reaction: "📜",
}, async (fanaai, njabuloai, o) => {
  const { ms, arg } = o;
  const query = (arg || []).join(" ").trim();
  const lang = config.LANGUAGE || "en";

  if (!query) {
    return sendCard(fanaai, njabuloai, ms, "📜 *LYRICS*",
      "❌ Usage: *.lyrics <song name>*\n\n*Examples:*\n• .lyrics faded\n• .lyrics coldplay yellow"
    );
  }

  attachLyricsPollListener(njabuloai);
  await react(fanaai, njabuloai, ms, "🔎");

  // ---------- 1) SEND LYRICS ----------
  let lyricsMsg = null;
  let result = null;
  let displayTitle = query;
  let displayArtist = "Unknown";

  try {
    result = await findLyricsSmart(query);

    if (result && (result.plain || result.synced)) {
      displayTitle = result.title || query;
      displayArtist = result.artist || "Unknown";

      const lyricsText = result.plain || result.synced;
      const maxDisplay = 3000;
      const displayTrim = lyricsText.length > maxDisplay
        ? lyricsText.slice(0, maxDisplay) + "\n\n_...truncated_"
        : lyricsText;

      const header = `📜 *${displayTitle}*`;
      const body = [
        `👤 *Artist:* ${displayArtist}`,
        result.album ? `💿 *Album:* ${result.album}` : "",
        result.duration ? `⏱️ ${Math.floor(result.duration / 60)}:${String(result.duration % 60).padStart(2, "0")}` : "",
        "",
        "━━━━━━━━━━━━━━━━━",
        displayTrim,
        "━━━━━━━━━━━━━━━━━",
        "",
        `📡 Source: ${result.source}`,
      ].filter(Boolean).join("\n");

      lyricsMsg = await sendLyrics(fanaai, njabuloai, ms, header, body);
    } else {
      await react(fanaai, njabuloai, ms, "⚠️");
      await sendCard(fanaai, njabuloai, ms, "📜 *NO LYRICS FOUND*",
        `⚠️ Could not find lyrics for: *${query}*\n\n_Vote below to download audio or video anyway_`
      );
    }
  } catch (e) {
    console.error("[Lyrics] error:", e.message);
  }

  // ---------- 2) RESOLVE YT URL FOR POLL ----------
  let ytUrl = query;
  let searchTitle = query;
  let author = displayArtist;
  let timestamp = "";
  let safeTitle = displayTitle.replace(/[\\/:*?"<>|]/g, "").slice(0, 80);

  try {
    const search = await ytSearch(query);
    const first = search?.videos?.[0];
    if (first) {
      ytUrl = `https://youtu.be/${first.videoId}`;
      searchTitle = first.title || query;
      author = first.author?.name || author;
      timestamp = first.timestamp || "";
      safeTitle = (first.title || displayTitle).replace(/[\\/:*?"<>|]/g, "").slice(0, 80);
    }
  } catch (e) {
    console.error("[Lyrics] ytSearch failed:", e.message);
  }

  // ---------- 3) SEND AUDIO / VIDEO POLL ----------
  try {
    const audioLabel = await translateText("🎵 Audio (MP3)", lang);
    const videoLabel = await translateText("🎬 Video (MP4)", lang);

    const pollName =
      `🎵 *${displayTitle}*\n` +
      `👤 ${author}\n` +
      (timestamp ? `⏱️ ${timestamp}\n` : "") +
      `\n📌 ${await translateText("Vote to download:", lang)}`;

    const pollMsg = await njabuloai.sendMessage(fanaai, {
      poll: {
        name: pollName,
        values: [audioLabel, videoLabel],
        selectableCount: 1
      }
    }, { quoted: lyricsMsg || ms });

    global.NJABULO_LYRICS_POLLS.set(pollMsg.key.id, {
      chat: fanaai,
      ytUrl,
      searchTitle,
      title: displayTitle,
      author,
      timestamp,
      safeTitle,
      labels: { audio: audioLabel, video: videoLabel },
      pollMessage: pollMsg,
      pollKey: pollMsg.key,
      originalMsg: ms,
      expires: Date.now() + 300000
    });

    setTimeout(() => {
      if (global.NJABULO_LYRICS_POLLS.has(pollMsg.key.id)) {
        global.NJABULO_LYRICS_POLLS.delete(pollMsg.key.id);
      }
    }, 300000);

    await react(fanaai, njabuloai, ms, "✅");
    console.log(`[LYRICS POLL] Sent: ${pollMsg.key.id}`);
  } catch (e) {
    console.error("[Lyrics] poll send error:", e.message);
    await react(fanaai, njabuloai, ms, "❌");
    await sendCard(fanaai, njabuloai, ms, "❌ *ERROR*", `Failed: ${e.message}`);
  }
});

// ================================================================
//   🎼 .slyrics <song name> — Synced lyrics only (no poll)
// ================================================================
fana({
  nomCom: "slyrics",
  aliases: ["syncedlyrics", "lrc", "synclyrics"],
  categorie: "Music",
  reaction: "🎼",
}, async (fanaai, njabuloai, o) => {
  const { ms, arg } = o;
  const query = (arg || []).join(" ").trim();

  if (!query) {
    return sendCard(fanaai, njabuloai, ms, "🎼 *SYNCED LYRICS*",
      "❌ Usage: *.slyrics <song name>*"
    );
  }

  await react(fanaai, njabuloai, ms, "🔎");

  try {
    const result = await findLyricsSmart(query);

    if (!result || !result.synced) {
      await react(fanaai, njabuloai, ms, "⚠️");
      return sendCard(fanaai, njabuloai, ms, "🎼 *NOT AVAILABLE*",
        `⚠️ Synced lyrics not available for *${query}*.`
      );
    }

    const maxDisplay = 3000;
    const displayTrim = result.synced.length > maxDisplay
      ? result.synced.slice(0, maxDisplay) + "\n\n_...truncated_"
      : result.synced;

    const body = [
      `🎵 *${result.title}*`,
      `👤 ${result.artist}`,
      "",
      "━━━━━━━━━━━━━━━━━",
      displayTrim,
      "━━━━━━━━━━━━━━━━━",
      "",
      `📡 Source: ${result.source}`,
    ].join("\n");

    await sendLyrics(fanaai, njabuloai, ms, "🎼 *SYNCED*", body);
    await react(fanaai, njabuloai, ms, "✅");
  } catch (e) {
    console.error("[Synced] error:", e.message);
    await react(fanaai, njabuloai, ms, "❌");
    await sendCard(fanaai, njabuloai, ms, "❌ *ERROR*", `Failed: ${e.message}`);
  }
});
