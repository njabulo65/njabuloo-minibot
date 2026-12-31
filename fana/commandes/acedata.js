const { fana } = require("../njabulo/fana");
const config = require("../set");
const axios = require("axios");
const crypto = require("crypto");
const { downloadContentFromMessage } = require("@whiskeysockets/baileys");
const baileys = require("@whiskeysockets/baileys");

// ================================================================
//                     🔑 CONFIG
// ================================================================
const KEY = config.ACEDATA_API_KEY || "1b2ce7b948ce43bda5eebc549b589e82";
const BASE = "https://api.acedata.cloud";

// ================================================================
//                     🖼️ IMAGES (only for fail cards)
// ================================================================
const njabulox = [
  "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
  "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
  "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
  "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg4.png",
  "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg5.png",
];
const pickImg = () => njabulox[Math.floor(Math.random() * njabulox.length)];

// ================================================================
//                     🌍 TRANSLATE
// ================================================================
let translateText = async (text, targetLang) => {
  try {
    if (!targetLang || targetLang === "en") return text;
    try {
      const { translate } = require("@vitalets/google-translate-api");
      const r = await translate(text, { to: targetLang });
      return r.text;
    } catch {
      const r = await axios.get(
        `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|${targetLang}`,
        { timeout: 5000 }
      );
      return r.data?.responseData?.translatedText || text;
    }
  } catch { return text; }
};

// ================================================================
//                     🛠️ HELPERS
// ================================================================
const react = (fanaai, njabuloai, ms, emoji) =>
  njabuloai.sendMessage(fanaai, { react: { text: emoji, key: ms.key } }).catch(() => {});

async function channelButtons(copyCode) {
  const lang = config.LANGUAGE || "en";
  const waChannel = await translateText("🌐 bot Channel", lang);
  const copyText = await translateText("📋 Copy", lang);

  const btns = [
    {
      name: "cta_url",
      buttonParamsJson: JSON.stringify({
        display_text: waChannel,
        id: "backup channel",
        url: config.GURL || "https://github.com/NjabuloJf",
      }),
    },
  ];
  if (copyCode) {
    btns.unshift({
      name: "cta_copy",
      buttonParamsJson: JSON.stringify({
        display_text: copyText,
        id: "copy",
        copy_code: copyCode,
      }),
    });
  }
  return btns;
}

// ❌ FAIL / ERROR / USAGE CARD
async function sendFailCard(fanaai, njabuloai, ms, header, body, copyCode) {
  try {
    await njabuloai.sendMessage(fanaai, {
      interactiveMessage: {
        image: { url: pickImg() },
        header,
        body: { text: body },
        buttons: await channelButtons(copyCode),
        headerType: 1,
      },
    }, { quoted: ms });
  } catch {
    await njabuloai.sendMessage(fanaai, { text: `${header}\n\n${body}` }, { quoted: ms }).catch(() => {});
  }
}

async function post(path, body) {
  const url = `${BASE}${path}`;
  console.log(`[AceData] POST ${url}`);
  const { data, status } = await axios.post(url, body, {
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${KEY}`,
    },
    timeout: 120000,
    validateStatus: () => true,
  });
  if (status !== 200) {
    const msg = data?.error?.message || data?.message || `HTTP ${status}`;
    throw new Error(msg);
  }
  return data;
}

function pickText(d) {
  return d?.choices?.[0]?.message?.content
    || d?.response
    || d?.result
    || d?.message
    || JSON.stringify(d).slice(0, 3000);
}

function pickImage(d) {
  return d?.data?.[0]?.url
    || d?.images?.[0]?.url
    || d?.image
    || d?.url
    || null;
}

async function downloadMedia(message, type) {
  const stream = await downloadContentFromMessage(message, type);
  let buffer = Buffer.from([]);
  for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);
  return buffer;
}

// ================================================================
//   🎯 MODELS
// ================================================================
const AI_MODELS = {
  gpt: "gpt-4o-mini",
  meta: "meta-llama-3-70b-instruct",
  google: "gemini-1.5-pro",
  deep: "deepseek-v3",
};

async function askAI(model, prompt) {
  const d = await post("/v1/chat/completions", {
    model,
    messages: [{ role: "user", content: prompt }],
    max_tokens: 2048,
  });
  return pickText(d);
}

// ================================================================
//   🎨 IMAGE EDIT / GENERATE
// ================================================================
async function imageGenerate(prompt) {
  const d = await post("/v1/images/generations", {
    model: "flux-schnell",
    prompt,
    n: 1,
    size: "1024x1024",
  });
  return pickImage(d);
}

async function imageEdit(prompt, imageBuffer) {
  const base64 = imageBuffer.toString("base64");
  const d = await post("/v1/images/edits", {
    model: "flux-schnell",
    prompt,
    image: `data:image/jpeg;base64,${base64}`,
    n: 1,
    size: "1024x1024",
  });
  return pickImage(d);
}

// ================================================================
//   🗳️ GLOBAL POLL STATE
// ================================================================
if (!global.NJABULO_AI_POLLS) global.NJABULO_AI_POLLS = new Map();
if (!global.NJABULO_AI_CONTINUE_POLLS) global.NJABULO_AI_CONTINUE_POLLS = new Map();
if (!global.NJABULO_AI_PENDING_MODEL) global.NJABULO_AI_PENDING_MODEL = new Map();
if (!global.NJABULO_AI_LISTENER_SOCKET) global.NJABULO_AI_LISTENER_SOCKET = null;

const AI_OPTIONS = [
  { label: "🤖 GPT",      key: "gpt",    model: AI_MODELS.gpt },
  { label: "🦙 Meta AI",  key: "meta",   model: AI_MODELS.meta },
  { label: "🔍 Google",   key: "google", model: AI_MODELS.google },
  { label: "🌊 DeepSeek", key: "deep",   model: AI_MODELS.deep },
];

function normalizeJid(jid) {
  if (!jid) return "";
  const s = jid.toString();
  if (/:\d+@/gi.test(s)) {
    const d = baileys.jidDecode ? baileys.jidDecode(s) : null;
    return d?.user ? `${d.user}@${d.server}` : s.replace(/:\d+@/, "@");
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
  let messageSecret = storedMsg?.messageContextInfo?.messageSecret || storedData.pollMessage?.messageContextInfo?.messageSecret;
  const pollContent =
    storedMsg?.pollCreationMessageV3 || storedMsg?.pollCreationMessageV2 || storedMsg?.pollCreationMessage ||
    storedData.pollMessage?.pollCreationMessageV3 || storedData.pollMessage?.pollCreationMessageV2 || storedData.pollMessage?.pollCreationMessage;

  if (!messageSecret && pollContent?.messageContextInfo?.messageSecret) messageSecret = pollContent.messageContextInfo.messageSecret;
  if (typeof messageSecret === "string") messageSecret = Buffer.from(messageSecret, "base64");
  if (!messageSecret) return [];

  const optionNames = (pollContent?.options || []).map(o => o.optionName);
  let pollCreatorJid = pollCreationKey?.participant || (pollCreationKey?.fromMe ? (njabuloai.user?.id || storedData.chat) : (pollCreationKey?.remoteJid || storedData.chat));
  pollCreatorJid = normalizeJid(pollCreatorJid);
  const voterJid = normalizeJid(incomingMsg?.key?.participant || incomingMsg?.key?.remoteJid);

  let decrypted = null;
  if (typeof baileys.decryptPollVote === "function") {
    try { decrypted = baileys.decryptPollVote({ encPayload, encIv }, { pollCreatorJid, pollMsgId, pollEncKey: messageSecret, voterJid }); } catch (e) {}
  }
  if (!decrypted && typeof njabuloai.decryptPollVote === "function") {
    try { decrypted = await njabuloai.decryptPollVote(pollUpdate); } catch (e) {}
  }
  if (!decrypted) return [];

  const rawSelected = Array.isArray(decrypted.selectedOptions) ? decrypted.selectedOptions : [decrypted.selectedOptions];
  const selectedNorm = rawSelected.map(normalizeSelected).filter(x => x !== null);
  const hashedOptions = optionNames.map(name => ({ name, hash: hashOptionName(name) }));

  let matched = hashedOptions.filter(o => selectedNorm.includes(o.hash)).map(o => o.name);
  if (!matched.length) {
    const indices = selectedNorm.filter(x => typeof x === "number" && x >= 0 && x < optionNames.length);
    matched = indices.map(i => optionNames[i]).filter(Boolean);
  }
  return matched;
}

// ================================================================
//   🔄 SINGLE MESSAGE: ANSWER + POLL COMBINED IN POLL TITLE
// ================================================================
async function sendAnswerWithPoll(njabuloai, chat, quotedMsg, header, answerBody) {
  try {
    let safeBody = String(answerBody || "").trim();
    // WhatsApp poll title has a length limit (~255-1000 chars depending on client)
    if (safeBody.length > 900) {
      safeBody = safeBody.slice(0, 900) + "\n...";
    }

    const pollPrompt = `🔄 *Continue chatting?*\n_Vote the AI model, then send your next message_`;
    const pollName = `${header}\n\n${safeBody}\n\n──────────────\n${pollPrompt}`;

    const pollMsg = await njabuloai.sendMessage(chat, {
      poll: {
        name: pollName,
        values: AI_OPTIONS.map(o => o.label),
        selectableCount: 1
      }
    }, { quoted: quotedMsg });

    if (!pollMsg?.key?.id) return null;

    global.NJABULO_AI_CONTINUE_POLLS.set(pollMsg.key.id, {
      chat,
      pollMessage: pollMsg,
      pollKey: pollMsg.key,
      originalMsg: quotedMsg,
      lastVotes: new Map(),
      expires: Date.now() + 300000,
    });

    setTimeout(() => {
      if (global.NJABULO_AI_CONTINUE_POLLS.has(pollMsg.key.id)) {
        global.NJABULO_AI_CONTINUE_POLLS.delete(pollMsg.key.id);
      }
    }, 300000);

    return pollMsg;
  } catch (e) {
    console.error("[AI] sendAnswerWithPoll error:", e.message);
    return null;
  }
}

// ================================================================
//   🎧 POLL + TEXT LISTENER
// ================================================================
function attachAIPollListener(njabuloai) {
  if (global.NJABULO_AI_LISTENER_SOCKET === njabuloai) return;
  global.NJABULO_AI_LISTENER_SOCKET = njabuloai;
  console.log("✅ Android AI poll listener attached");

  njabuloai.ev.on("messages.upsert", async (update) => {
    try {
      for (const msg of (update.messages || [])) {
        if (!msg.message) continue;

        const chat = msg.key?.remoteJid;
        if (!chat || chat === "status@broadcast") continue;

        // ============================================================
        //   1) POLL UPDATES (process even in self-chat / fromMe)
        // ============================================================
        if (msg.message.pollUpdateMessage) {
          const pollUpdate = msg.message.pollUpdateMessage;
          const pollKey = pollUpdate.pollCreationMessageKey;
          if (!pollKey?.id) continue;

          // --- (A) INITIAL POLL ---
          if (global.NJABULO_AI_POLLS.has(pollKey.id)) {
            const storedData = global.NJABULO_AI_POLLS.get(pollKey.id);
            if (Date.now() > storedData.expires) {
              global.NJABULO_AI_POLLS.delete(pollKey.id);
              continue;
            }

            const selectedNames = await resolveVoteNames(pollUpdate, storedData, msg, njabuloai);
            if (!selectedNames.length) continue;

            const chosen = AI_OPTIONS.find(opt =>
              selectedNames.some(n => n === opt.label || n.toLowerCase().includes(opt.key))
            );
            if (!chosen) continue;

            const voterJid = normalizeJid(msg.key?.participant || msg.key?.remoteJid);
            if (!storedData.lastVotes) storedData.lastVotes = new Map();
            if (storedData.lastVotes.get(voterJid) === chosen.key) continue;
            storedData.lastVotes.set(voterJid, chosen.key);

            try {
              await njabuloai.sendMessage(chat, {
                react: { text: "📥", key: storedData.pollKey }
              });
            } catch (e) {}

            const statusMsg = await njabuloai.sendMessage(chat, {
              text: `⏳ *${chosen.label}* is thinking...\nPlease wait...`
            }, { quoted: storedData.originalMsg }).catch(() => null);

            try {
              const answer = await askAI(chosen.model, storedData.question);

              if (statusMsg?.key) await njabuloai.sendMessage(chat, { delete: statusMsg.key }).catch(() => {});
              await njabuloai.sendMessage(chat, { react: { text: "✅", key: storedData.pollKey } }).catch(() => {});

              // ✅ ONE MESSAGE ONLY: answer + continuation poll together
              await sendAnswerWithPoll(
                njabuloai,
                chat,
                storedData.originalMsg,
                `${chosen.label} *Answer*\n📝 *Q:* ${storedData.question}`,
                answer
              );
            } catch (err) {
              if (statusMsg?.key) await njabuloai.sendMessage(chat, { delete: statusMsg.key }).catch(() => {});
              await sendFailCard(chat, njabuloai, storedData.originalMsg,
                `❌ *${chosen.label}* failed`, err.message);
              await njabuloai.sendMessage(chat, { react: { text: "❌", key: storedData.pollKey } }).catch(() => {});
            }
            continue;
          }

          // --- (B) CONTINUATION POLL ---
          if (global.NJABULO_AI_CONTINUE_POLLS.has(pollKey.id)) {
            const storedData = global.NJABULO_AI_CONTINUE_POLLS.get(pollKey.id);
            if (Date.now() > storedData.expires) {
              global.NJABULO_AI_CONTINUE_POLLS.delete(pollKey.id);
              continue;
            }

            const selectedNames = await resolveVoteNames(pollUpdate, storedData, msg, njabuloai);
            if (!selectedNames.length) continue;

            const chosen = AI_OPTIONS.find(opt =>
              selectedNames.some(n => n === opt.label || n.toLowerCase().includes(opt.key))
            );
            if (!chosen) continue;

            const voterJid = normalizeJid(msg.key?.participant || msg.key?.remoteJid);
            if (!storedData.lastVotes) storedData.lastVotes = new Map();
            if (storedData.lastVotes.get(voterJid) === chosen.key) continue;
            storedData.lastVotes.set(voterJid, chosen.key);

            global.NJABULO_AI_CONTINUE_POLLS.delete(pollKey.id);

            global.NJABULO_AI_PENDING_MODEL.set(chat, {
              model: chosen.model,
              label: chosen.label,
              key: chosen.key,
              expires: Date.now() + 300000,
            });

            try {
              await njabuloai.sendMessage(chat, { react: { text: "✅", key: storedData.pollKey } });
            } catch (e) {}

            await njabuloai.sendMessage(chat, {
              text: `✅ *${chosen.label}* selected!\n\n📝 Send your next message now — I'll answer with *${chosen.label}*.`
            }, { quoted: storedData.originalMsg }).catch(() => {});
            continue;
          }

          continue;
        }

        // Ignore other fromMe messages
        if (msg.key?.fromMe) continue;

        // ============================================================
        //   2) TEXT MESSAGES — pending model set
        // ============================================================
        const pending = global.NJABULO_AI_PENDING_MODEL.get(chat);
        if (pending && Date.now() < pending.expires) {
          const texte =
            msg.message.conversation ||
            msg.message.extendedTextMessage?.text ||
            "";
          const cleanText = texte.trim();
          if (!cleanText) continue;

          if (cleanText.startsWith(".") || cleanText.startsWith("/") || cleanText.startsWith("!")) continue;
          if (global.njabuloNumberMenus && global.njabuloNumberMenus.has(chat) &&
              ["1","2","3","4","5","6"].includes(cleanText)) continue;

          global.NJABULO_AI_PENDING_MODEL.delete(chat);

          try {
            await njabuloai.sendMessage(chat, { react: { text: "📥", key: msg.key } });
          } catch (e) {}

          const statusMsg = await njabuloai.sendMessage(chat, {
            text: `⏳ *${pending.label}* is thinking...\nPlease wait...`
          }, { quoted: msg }).catch(() => null);

          try {
            const answer = await askAI(pending.model, cleanText);

            if (statusMsg?.key) await njabuloai.sendMessage(chat, { delete: statusMsg.key }).catch(() => {});

            // ✅ ONE MESSAGE ONLY: answer + continuation poll together
            await sendAnswerWithPoll(
              njabuloai,
              chat,
              msg,
              `${pending.label} *Answer*\n📝 *Q:* ${cleanText}`,
              answer
            );
          } catch (err) {
            if (statusMsg?.key) await njabuloai.sendMessage(chat, { delete: statusMsg.key }).catch(() => {});
            await sendFailCard(chat, njabuloai, msg,
              `❌ *${pending.label}* failed`, err.message);
          }
        }
      }
    } catch (err) {
      console.error("[AI POLL] listener error:", err);
    }
  });
}

// ================================================================
//   🤖 .ai / .acedata / .ask / .chat / .ace — 1 POLL ONLY
// ================================================================
fana({ nomCom: "ai", aliases: ["acedata", "ask", "chat", "ace"], categorie: "AI", reaction: "🤖" }, async (fanaai, njabuloai, o) => {
  const { ms, arg } = o;
  attachAIPollListener(njabuloai);

  const q = (arg || []).join(" ").trim();
  if (!q) {
    return sendFailCard(
      fanaai, njabuloai, ms,
      "🤖 *AI*",
      "Usage: .ai <your question>\n\n*Example:*\n.ai what is artificial intelligence?\n\n_A poll will appear to choose the AI model._"
    );
  }

  try {
    const shortQ = q.length > 120 ? q.substring(0, 120) + "..." : q;
    const pollName = `🤖 *AI Question*\n📝 ${shortQ}\n\n📌 Choose AI model:`;

    const pollMsg = await njabuloai.sendMessage(fanaai, {
      poll: {
        name: pollName,
        values: AI_OPTIONS.map(o => o.label),
        selectableCount: 1
      }
    }, { quoted: ms });

    global.NJABULO_AI_POLLS.set(pollMsg.key.id, {
      chat: fanaai,
      question: q,
      pollMessage: pollMsg,
      pollKey: pollMsg.key,
      originalMsg: ms,
      lastVotes: new Map(),
      expires: Date.now() + 300000,
    });

    setTimeout(() => {
      if (global.NJABULO_AI_POLLS.has(pollMsg.key.id)) {
        global.NJABULO_AI_POLLS.delete(pollMsg.key.id);
      }
    }, 300000);

  } catch (e) {
    await react(fanaai, njabuloai, ms, "❌");
    await sendFailCard(fanaai, njabuloai, ms, "❌ *ERROR*", e.message);
  }
});

// ================================================================
//   🧠 DIRECT SHORTCUTS — SINGLE POLL WITH ANSWER INSIDE TITLE
// ================================================================
fana({ nomCom: "gpt", aliases: ["chatgpt"], categorie: "AI", reaction: "🤖" }, async (fanaai, njabuloai, o) => {
  const { ms, arg } = o;
  attachAIPollListener(njabuloai);
  const q = (arg || []).join(" ").trim();
  if (!q) return sendFailCard(fanaai, njabuloai, ms, "🤖 *GPT*", "Usage: .gpt hello");
  await react(fanaai, njabuloai, ms, "⌛");
  try {
    const text = await askAI(AI_MODELS.gpt, q);
    await react(fanaai, njabuloai, ms, "✅");
    await sendAnswerWithPoll(njabuloai, fanaai, ms, `🤖 *GPT* *Answer*\n📝 *Q:* ${q}`, text);
  } catch (e) {
    await react(fanaai, njabuloai, ms, "❌");
    await sendFailCard(fanaai, njabuloai, ms, "❌ *ERROR*", e.message);
  }
});

fana({ nomCom: "meta", aliases: ["metaai", "llama"], categorie: "AI", reaction: "🦙" }, async (fanaai, njabuloai, o) => {
  const { ms, arg } = o;
  attachAIPollListener(njabuloai);
  const q = (arg || []).join(" ").trim();
  if (!q) return sendFailCard(fanaai, njabuloai, ms, "🦙 *META AI*", "Usage: .meta hello");
  await react(fanaai, njabuloai, ms, "⌛");
  try {
    const text = await askAI(AI_MODELS.meta, q);
    await react(fanaai, njabuloai, ms, "✅");
    await sendAnswerWithPoll(njabuloai, fanaai, ms, `🦙 *META AI* *Answer*\n📝 *Q:* ${q}`, text);
  } catch (e) {
    await react(fanaai, njabuloai, ms, "❌");
    await sendFailCard(fanaai, njabuloai, ms, "❌ *ERROR*", e.message);
  }
});

fana({ nomCom: "google", aliases: ["gemini", "bard"], categorie: "AI", reaction: "🔍" }, async (fanaai, njabuloai, o) => {
  const { ms, arg } = o;
  attachAIPollListener(njabuloai);
  const q = (arg || []).join(" ").trim();
  if (!q) return sendFailCard(fanaai, njabuloai, ms, "🔍 *GOOGLE AI*", "Usage: .google hello");
  await react(fanaai, njabuloai, ms, "⌛");
  try {
    const text = await askAI(AI_MODELS.google, q);
    await react(fanaai, njabuloai, ms, "✅");
    await sendAnswerWithPoll(njabuloai, fanaai, ms, `🔍 *GOOGLE AI* *Answer*\n📝 *Q:* ${q}`, text);
  } catch (e) {
    await react(fanaai, njabuloai, ms, "❌");
    await sendFailCard(fanaai, njabuloai, ms, "❌ *ERROR*", e.message);
  }
});

fana({ nomCom: "deep", aliases: ["deepseek"], categorie: "AI", reaction: "🌊" }, async (fanaai, njabuloai, o) => {
  const { ms, arg } = o;
  attachAIPollListener(njabuloai);
  const q = (arg || []).join(" ").trim();
  if (!q) return sendFailCard(fanaai, njabuloai, ms, "🌊 *DEEPSEEK*", "Usage: .deep hello");
  await react(fanaai, njabuloai, ms, "⌛");
  try {
    const text = await askAI(AI_MODELS.deep, q);
    await react(fanaai, njabuloai, ms, "✅");
    await sendAnswerWithPoll(njabuloai, fanaai, ms, `🌊 *DEEPSEEK* *Answer*\n📝 *Q:* ${q}`, text);
  } catch (e) {
    await react(fanaai, njabuloai, ms, "❌");
    await sendFailCard(fanaai, njabuloai, ms, "❌ *ERROR*", e.message);
  }
});

// ================================================================
//   🎨 .imagine / .imgedit
// ================================================================
fana({ nomCom: "imagine", aliases: ["imgai", "generate", "gen"], categorie: "AI", reaction: "🎨" }, async (fanaai, njabuloai, o) => {
  const { ms, arg } = o;
  const q = (arg || []).join(" ").trim();
  if (!q) return sendFailCard(fanaai, njabuloai, ms, "🎨 *IMAGE GEN*", "Usage: .imagine a cat in space");
  await react(fanaai, njabuloai, ms, "⌛");
  try {
    const imgUrl = await imageGenerate(q);
    if (!imgUrl) throw new Error("No image returned");
    await njabuloai.sendMessage(fanaai, {
      image: { url: imgUrl },
      caption: `🎨 *AI IMAGE*\n\n📝 *Prompt:* ${q}`
    }, { quoted: ms });
    await react(fanaai, njabuloai, ms, "✅");
  } catch (e) {
    await react(fanaai, njabuloai, ms, "❌");
    await sendFailCard(fanaai, njabuloai, ms, "❌ *ERROR*", e.message);
  }
});

fana({ nomCom: "imgedit", aliases: ["editimg", "aiedit", "iе"], categorie: "AI", reaction: "🖌️" }, async (fanaai, njabuloai, o) => {
  const { ms, arg, msgRepondu } = o;
  const q = (arg || []).join(" ").trim();
  if (!q) return sendFailCard(fanaai, njabuloai, ms, "🖌️ *IMAGE EDIT*", "Reply to an image with .imgedit <prompt>");
  if (!msgRepondu || !msgRepondu.imageMessage) {
    return sendFailCard(fanaai, njabuloai, ms, "🖌️ *IMAGE EDIT*", "❌ Please reply to an image with .imgedit <prompt>");
  }
  await react(fanaai, njabuloai, ms, "⌛");
  try {
    const buffer = await downloadMedia(msgRepondu.imageMessage, "image");
    const imgUrl = await imageEdit(q, buffer);
    if (!imgUrl) throw new Error("No image returned");
    await njabuloai.sendMessage(fanaai, {
      image: { url: imgUrl },
      caption: `🖌️ *EDITED IMAGE*\n\n📝 *Prompt:* ${q}`
    }, { quoted: ms });
    await react(fanaai, njabuloai, ms, "✅");
  } catch (e) {
    await react(fanaai, njabuloai, ms, "❌");
    await sendFailCard(fanaai, njabuloai, ms, "❌ *ERROR*", e.message);
  }
});