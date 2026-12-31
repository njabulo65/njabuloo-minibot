const { fana } = require("../njabulo/fana");
const config = require("../set");
const { generateWAMessageFromContent, generateWAMessageContent } = require("@whiskeysockets/baileys");
const axios = require("axios");

const API_KEY = config.SPORTS_API_KEY || "352fade05a47351eaf530a4bc2c00026";
const BASE_FOOTBALL = "v3.football.api-sports.io";
const CURRENT_YEAR = new Date().getFullYear();
const SEASONS = [CURRENT_YEAR, CURRENT_YEAR - 1, CURRENT_YEAR - 2];

// ========== TRANSLATE ==========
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

// ========== IMAGES ==========
const FALLBACK_IMAGES = [
  "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
  "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
  "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
  "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg4.png",
  "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg5.png",
];
const pickImg = () => FALLBACK_IMAGES[Math.floor(Math.random() * FALLBACK_IMAGES.length)];

// ========== API HELPERS ==========
async function api(base, path) {
  const { data } = await axios.get(`https://${base}${path}`, {
    headers: { "x-apisports-key": API_KEY },
    timeout: 15000,
  });
  if (data?.errors && Object.keys(data.errors).length > 0) {
    throw new Error(typeof data.errors === "object" ? JSON.stringify(data.errors) : String(data.errors));
  }
  return data;
}

async function trySeasons(base, pathFn) {
  for (const season of SEASONS) {
    try {
      const data = await api(base, pathFn(season));
      const res = data?.response || [];
      if (res.length > 0) return res;
    } catch {}
  }
  return [];
}

const react = (fanaai, njabuloai, ms, emoji) =>
  njabuloai.sendMessage(fanaai, { react: { text: emoji, key: ms.key } }).catch(() => {});

function fmtDate(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  return d.toLocaleString("en-GB", { weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

// ========== CARD BUILDERS ==========
async function buildImageMessage(imageUrl, njabuloai) {
  try {
    const msgContent = await generateWAMessageContent(
      { image: { url: imageUrl || pickImg() } },
      { upload: njabuloai.waUploadToServer }
    );
    return msgContent.imageMessage;
  } catch {
    try {
      const msgContent = await generateWAMessageContent(
        { image: { url: pickImg() } },
        { upload: njabuloai.waUploadToServer }
      );
      return msgContent.imageMessage;
    } catch { return undefined; }
  }
}

async function buildGameCard(game, njabuloai, leagueName, lang) {
  const fix = game.fixture || game;
  const home = game.teams?.home || { name: "-", logo: pickImg() };
  const away = game.teams?.away || { name: "-", logo: pickImg() };
  const short = game.status?.short || fix.status?.short || "NS";
  const liveStatuses = ["1H","2H","HT","ET","P","BT","LIVE"];
  const isLive = liveStatuses.includes(short);
  const isUpcoming = short === "NS";

  const hScore = game.goals?.home ?? 0;
  const aScore = game.goals?.away ?? 0;
  const elapsed = fix.status?.elapsed || "";

  let goalsText = "";
  if (game.events && Array.isArray(game.events)) {
    const goals = game.events.filter(e => e.type === "Goal");
    if (goals.length > 0) {
      goalsText = "\n⚽ *Goals:*\n" + goals.map(g => {
        const min = g.time?.elapsed ?? "?";
        const pl = g.player?.name || "?";
        const tm = g.team?.name || "?";
        return `  ${min}' ${pl} (${tm})`;
      }).join("\n");
    }
  }

  const scoreLine = isUpcoming ? `🗓️ ${fmtDate(fix.date || game.date)}` : `${hScore} - ${aScore}`;
  const statusText = isUpcoming ? "⏳ Not Started" : isLive ? `🔴 Live ${elapsed}'` : "✅ Final";
  const btnLabel = isLive ? `🔴 Live ${elapsed}'` : isUpcoming ? "📅 Next Game" : "✅ Result";

  const imageMessage = await buildImageMessage(home.logo, njabuloai);

  return {
    header: { title: `⚽ ${home.name} vs ${away.name}`, hasMediaAttachment: true, imageMessage },
    body: {
      text: `*${game.league?.name || leagueName}*\n🏟️ ${fix.venue?.name || game.venue?.name || "TBD"}\n\n*${home.name}*  ${scoreLine}  *${away.name}*\n${statusText}\n📅 ${fmtDate(fix.date || game.date)}${goalsText}`,
    },
    footer: { text: `🏆 ${await translateText(leagueName, lang)}` },
    nativeFlowMessage: {
      buttons: [
        { name: "cta_url", buttonParamsJson: JSON.stringify({ display_text: btnLabel, url: `https://www.espn.com/search/_/q/${encodeURIComponent(home.name + " vs " + away.name)}` }) },
        { name: "cta_url", buttonParamsJson: JSON.stringify({ display_text: `🔗 ${await translateText("View Match", lang)}`, url: `https://www.espn.com/soccer/scoreboard` }) },
      ],
    },
  };
}

async function buildStandingsCard(team, njabuloai, lang) {
  const name = team.team?.name || team.name || "-";
  const logo = team.team?.logo || team.logo || pickImg();
  const rank = team.rank || team.position || "-";
  const points = team.points ?? 0;
  const played = team.all?.played ?? "-";
  const wins = team.all?.win ?? 0;
  const draws = team.all?.draw ?? 0;
  const losses = team.all?.lose ?? 0;
  const gd = team.goalsDiff ?? "-";
  const imageMessage = await buildImageMessage(logo, njabuloai);
  return {
    header: { title: `🏆 ${name}`, hasMediaAttachment: true, imageMessage },
    body: { text: `🏆 *${name}*\n📊 Played: ${played}\n✅ W: ${wins}  ⚖️ D: ${draws}  ❌ L: ${losses}\n📈 GD: ${gd}\n⭐ *Points: ${points}*\n\n#${rank}` },
    footer: { text: `🏆 ${await translateText("Standings", lang)}` },
    nativeFlowMessage: {
      buttons: [{ name: "cta_url", buttonParamsJson: JSON.stringify({ display_text: `🔗 ${await translateText("View Team", lang)}`, url: `https://www.espn.com/search/_/q/${encodeURIComponent(name)}` }) }],
    },
  };
}

async function buildTeamCard(teamObj, njabuloai, lang) {
  const team = teamObj.team || teamObj;
  const name = team.name || "-";
  const logo = team.logo || teamObj.logo || pickImg();
  const imageMessage = await buildImageMessage(logo, njabuloai);
  return {
    header: { title: `${name}`, hasMediaAttachment: true, imageMessage },
    body: { text: `🏟️ *${name}*\n📍 ${teamObj.venue?.city || teamObj.city || "-"}\n🏟️ ${teamObj.venue?.name || "-"}\n🌍 ${team.country || teamObj.country || "-"}` },
    footer: { text: `🏆 ${await translateText("Team", lang)}` },
    nativeFlowMessage: {
      buttons: [{ name: "cta_url", buttonParamsJson: JSON.stringify({ display_text: `🔗 ${await translateText("View Team", lang)}`, url: `https://www.espn.com/search/_/q/${encodeURIComponent(name)}` }) }],
    },
  };
}

async function buildPlayerCard(playerObj, njabuloai, lang) {
  const name = playerObj.name || "-";
  const photo = playerObj.photo || pickImg();
  const imageMessage = await buildImageMessage(photo, njabuloai);
  return {
    header: { title: `👤 ${name}`, hasMediaAttachment: true, imageMessage },
    body: { text: `👤 *${name}*\n🌍 ${playerObj.nationality || "-"}\n🎂 Age: ${playerObj.age || "-"}\n📍 Position: ${playerObj.position || "-"}\n🏟️ Team: ${playerObj.team || "-"}\n🏆 League: ${playerObj.league || "-"}` },
    footer: { text: `🏆 ${await translateText("Player", lang)}` },
    nativeFlowMessage: {
      buttons: [{ name: "cta_url", buttonParamsJson: JSON.stringify({ display_text: `🔗 ${await translateText("View Player", lang)}`, url: `https://www.espn.com/search/_/q/${encodeURIComponent(name)}` }) }],
    },
  };
}

// ========== SENDERS (ANDROID) ==========
async function sendCards(fanaai, njabuloai, ms, headerText, bodyText, cards) {
  const carousel = generateWAMessageFromContent(
    fanaai,
    { viewOnceMessage: { message: { messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 }, interactiveMessage: { header: { text: headerText }, body: { text: bodyText }, carouselMessage: { cards: cards } } } } },
    { quoted: ms }
  );
  await njabuloai.relayMessage(fanaai, carousel.message, { messageId: carousel.key.id });
}

async function sendInfoCard(fanaai, njabuloai, ms, emoji, header, body, lang) {
  await njabuloai.sendMessage(fanaai, {
    interactiveMessage: {
      image: { url: pickImg() },
      header: `${emoji} ${header}`,
      body: { text: body },
      buttons: [{ name: "cta_url", buttonParamsJson: JSON.stringify({ display_text: await translateText("🌐 Channel", lang), id: "backup channel", url: config.GURL || "https://github.com/NjabuloJf" }) }],
      headerType: 1,
    },
  }, { quoted: ms });
}

// ========== LEAGUES: EPL, LALIGA, WORLDCUP ==========
const FOOTBALL_LEAGUES = [
  { id: 39,  cmd: "epl",       name: "Premier League", emoji: "🏴" },
  { id: 140, cmd: "laliga",    name: "La Liga",        emoji: "🇪🇸" },
  { id: 1,   cmd: "worldcup",  name: "World Cup",      emoji: "🌍" },
];

function registerFootballLeague(lg) {
  fana({ nomCom: lg.cmd, aliases: [`${lg.cmd}games`, `${lg.cmd}matches`, `${lg.cmd}live`, `${lg.cmd}next`], categorie: "Sports", reaction: lg.emoji || "⚽" }, async (fanaai, njabuloai, o) => {
    const { ms, arg } = o;
    const lang = config.LANGUAGE || "en";
    const mode = (arg?.[0] || "").toLowerCase();
    try {
      await react(fanaai, njabuloai, ms, "⌛");
      let games = await trySeasons(BASE_FOOTBALL, s => `/fixtures?league=${lg.id}&season=${s}`);
      const liveStatuses = ["1H","2H","HT","ET","P","BT"];
      if (mode === "live") games = games.filter(g => liveStatuses.includes(g.fixture?.status?.short));
      else if (mode === "next") games = games.filter(g => g.fixture?.status?.short === "NS").sort((a, b) => new Date(a.fixture.date) - new Date(b.fixture.date));
      else {
        const live = games.filter(g => liveStatuses.includes(g.fixture?.status?.short));
        if (live.length) games = live;
        else games = games.filter(g => g.fixture?.status?.short === "NS").sort((a, b) => new Date(a.fixture.date) - new Date(b.fixture.date));
      }
      if (!games.length) { await react(fanaai, njabuloai, ms, "❌"); return sendInfoCard(fanaai, njabuloai, ms, lg.emoji || "⚽", lg.name, "No games found.", lang); }
      const cards = [];
      for (const game of games.slice(0, 10)) cards.push(await buildGameCard(game, njabuloai, lg.name, lang));
      await sendCards(fanaai, njabuloai, ms, `${lg.emoji || "⚽"} ${await translateText(lg.name.toUpperCase(), lang)}`, `📊 ${games.length} ${await translateText("games", lang)}`, cards);
      await react(fanaai, njabuloai, ms, "✅");
    } catch (e) { console.error(e); await react(fanaai, njabuloai, ms, "❌"); }
  });

  fana({ nomCom: `${lg.cmd}table`, aliases: [`${lg.cmd}standings`], categorie: "Sports", reaction: "🏆" }, async (fanaai, njabuloai, o) => {
    const { ms } = o;
    const lang = config.LANGUAGE || "en";
    try {
      await react(fanaai, njabuloai, ms, "⌛");
      const standings = await trySeasons(BASE_FOOTBALL, s => `/standings?league=${lg.id}&season=${s}`);
      const table = standings?.[0]?.league?.standings?.[0] || [];
      if (!table.length) { await react(fanaai, njabuloai, ms, "❌"); return sendInfoCard(fanaai, njabuloai, ms, "🏆", `${lg.name} TABLE`, "No standings data.", lang); }
      const cards = [];
      for (const row of table.slice(0, 10)) cards.push(await buildStandingsCard(row, njabuloai, lang));
      await sendCards(fanaai, njabuloai, ms, `🏆 ${await translateText(lg.name.toUpperCase() + " TABLE", lang)}`, `📊 ${table.length} ${await translateText("teams", lang)}`, cards);
      await react(fanaai, njabuloai, ms, "✅");
    } catch (e) { console.error(e); await react(fanaai, njabuloai, ms, "❌"); }
  });

  fana({ nomCom: `${lg.cmd}teams`, aliases: [`${lg.cmd}clubs`], categorie: "Sports", reaction: "🏟️" }, async (fanaai, njabuloai, o) => {
    const { ms } = o;
    const lang = config.LANGUAGE || "en";
    try {
      await react(fanaai, njabuloai, ms, "⌛");
      const teams = await trySeasons(BASE_FOOTBALL, s => `/teams?league=${lg.id}&season=${s}`);
      if (!teams.length) { await react(fanaai, njabuloai, ms, "❌"); return; }
      const cards = [];
      for (const t of teams.slice(0, 10)) cards.push(await buildTeamCard(t, njabuloai, lang));
      await sendCards(fanaai, njabuloai, ms, `🏟️ ${await translateText(lg.name.toUpperCase() + " TEAMS", lang)}`, `📊 ${teams.length} ${await translateText("clubs", lang)}`, cards);
      await react(fanaai, njabuloai, ms, "✅");
    } catch (e) { console.error(e); await react(fanaai, njabuloai, ms, "❌"); }
  });
}

for (const lg of FOOTBALL_LEAGUES) registerFootballLeague(lg);

// ========== DAILY FIXTURES ==========
async function sendDailyFixtures(fanaai, njabuloai, ms, offsetDays, title) {
  const lang = config.LANGUAGE || "en";
  try {
    await react(fanaai, njabuloai, ms, "⌛");
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    const date = d.toISOString().split("T")[0];
    const data = await api(BASE_FOOTBALL, `/fixtures?date=${date}`);
    const fixtures = data?.response || [];
    if (!fixtures.length) { await react(fanaai, njabuloai, ms, "❌"); return sendInfoCard(fanaai, njabuloai, ms, "📅", title, "No games found.", lang); }
    const cards = [];
    for (const f of fixtures.slice(0, 10)) cards.push(await buildGameCard(f, njabuloai, f.league?.name || "Football", lang));
    await sendCards(fanaai, njabuloai, ms, `📅 ${title}`, `📊 ${fixtures.length} ${await translateText("games", lang)}`, cards);
    await react(fanaai, njabuloai, ms, "✅");
  } catch (e) { console.error(e); await react(fanaai, njabuloai, ms, "❌"); }
}

fana({ nomCom: "today", aliases: ["todaygames", "fixtures", "todayfixtures"], categorie: "Sports", reaction: "📅" }, async (fanaai, njabuloai, o) => {
  await sendDailyFixtures(fanaai, njabuloai, o.ms, 0, "TODAY'S GAMES");
});

fana({ nomCom: "tomorrow", aliases: ["tomorrowgames", "nextday"], categorie: "Sports", reaction: "📆" }, async (fanaai, njabuloai, o) => {
  await sendDailyFixtures(fanaai, njabuloai, o.ms, 1, "TOMORROW'S GAMES");
});

fana({ nomCom: "yesterday", aliases: ["yesterdaygames", "results"], categorie: "Sports", reaction: "📋" }, async (fanaai, njabuloai, o) => {
  await sendDailyFixtures(fanaai, njabuloai, o.ms, -1, "YESTERDAY'S RESULTS");
});

fana({ nomCom: "livescores", aliases: ["livescore", "livematches", "live"], categorie: "Sports", reaction: "🔴" }, async (fanaai, njabuloai, o) => {
  const { ms } = o;
  const lang = config.LANGUAGE || "en";
  try {
    await react(fanaai, njabuloai, ms, "⌛");
    const data = await api(BASE_FOOTBALL, `/fixtures?live=all`);
    const fixtures = data?.response || [];
    if (!fixtures.length) { await react(fanaai, njabuloai, ms, "❌"); return sendInfoCard(fanaai, njabuloai, ms, "🔴", "LIVE SCORES", "No live matches.", lang); }
    const cards = [];
    for (const f of fixtures.slice(0, 10)) cards.push(await buildGameCard(f, njabuloai, f.league?.name || "Live", lang));
    await sendCards(fanaai, njabuloai, ms, "🔴 LIVE SCORES", `📊 ${fixtures.length} ${await translateText("live", lang)}`, cards);
    await react(fanaai, njabuloai, ms, "✅");
  } catch (e) { console.error(e); await react(fanaai, njabuloai, ms, "❌"); }
});

// ========== GAME SEARCH ==========
fana({ nomCom: "gamesearch", aliases: ["findgame", "matchsearch", "game"], categorie: "Sports", reaction: "🔍" }, async (fanaai, njabuloai, o) => {
  const { ms, arg } = o;
  const lang = config.LANGUAGE || "en";
  const q = (arg || []).join(" ").trim();
  if (!q) return sendInfoCard(fanaai, njabuloai, ms, "🔍", "GAME SEARCH", "Usage:\n.gamesearch Real Madrid\n.gamesearch Real Madrid vs Barcelona", lang);
  try {
    await react(fanaai, njabuloai, ms, "⌛");

    if (/\bvs\b|\bv\b/i.test(q)) {
      const parts = q.split(/\s+(?:vs|v)\s+/i).map(s => s.trim()).filter(Boolean);
      if (parts.length === 2) {
        const [teamA, teamB] = parts;
        const a = await api(BASE_FOOTBALL, `/teams?search=${encodeURIComponent(teamA)}`);
        const b = await api(BASE_FOOTBALL, `/teams?search=${encodeURIComponent(teamB)}`);
        if (!a?.response?.[0] || !b?.response?.[0]) {
          await react(fanaai, njabuloai, ms, "❌");
          return sendInfoCard(fanaai, njabuloai, ms, "🔍", "GAME SEARCH", `Team not found: "${teamA}" or "${teamB}".`, lang);
        }
        const idA = a.response[0].team.id;
        const idB = b.response[0].team.id;
        const data = await api(BASE_FOOTBALL, `/fixtures/headtohead?h2h=${idA}-${idB}`);
        const fixtures = (data?.response || []).slice(-10);
        if (!fixtures.length) { await react(fanaai, njabuloai, ms, "❌"); return sendInfoCard(fanaai, njabuloai, ms, "🔍", "GAME SEARCH", "No matches found.", lang); }
        const cards = [];
        for (const f of fixtures) cards.push(await buildGameCard(f, njabuloai, "H2H", lang));
        await sendCards(fanaai, njabuloai, ms, `🔍 ${teamA} vs ${teamB}`, `📊 ${fixtures.length} matches`, cards);
        await react(fanaai, njabuloai, ms, "✅");
        return;
      }
    }

    const t = await api(BASE_FOOTBALL, `/teams?search=${encodeURIComponent(q)}`);
    const teams = t?.response || [];
    if (!teams.length) { await react(fanaai, njabuloai, ms, "❌"); return sendInfoCard(fanaai, njabuloai, ms, "🔍", "GAME SEARCH", `Team not found: "${q}".`, lang); }
    const teamId = teams[0].team.id;
    const teamName = teams[0].team.name;
    const games = await trySeasons(BASE_FOOTBALL, s => `/fixtures?team=${teamId}&season=${s}`);
    if (!games.length) { await react(fanaai, njabuloai, ms, "❌"); return sendInfoCard(fanaai, njabuloai, ms, "🔍", "GAME SEARCH", "No games found for this team.", lang); }
    const cards = [];
    for (const g of games.slice(-10)) cards.push(await buildGameCard(g, njabuloai, "Matches", lang));
    await sendCards(fanaai, njabuloai, ms, `🔍 ${teamName}`, `📊 ${games.length} games`, cards);
    await react(fanaai, njabuloai, ms, "✅");

  } catch (e) { console.error(e); await react(fanaai, njabuloai, ms, "❌"); }
});

// ========== PLAYER SEARCH ==========
async function searchPlayer(name) {
  const results = [];
  try {
    const d = await api(BASE_FOOTBALL, `/players?search=${encodeURIComponent(name)}`);
    (d?.response || []).slice(0, 8).forEach(x => results.push({
      type: "football", id: x.player?.id, name: x.player?.name,
      photo: x.player?.photo, nationality: x.player?.nationality,
      age: x.player?.age, position: x.statistics?.[0]?.games?.position,
      team: x.statistics?.[0]?.team?.name, league: x.statistics?.[0]?.league?.name,
    }));
  } catch {}
  return results;
}

fana({ nomCom: "playersearch", aliases: ["findplayer", "psearch", "player"], categorie: "Sports", reaction: "👤" }, async (fanaai, njabuloai, o) => {
  const { ms, arg } = o;
  const lang = config.LANGUAGE || "en";
  const q = (arg || []).join(" ").trim();
  if (!q) return sendInfoCard(fanaai, njabuloai, ms, "👤", "PLAYER SEARCH", "Usage: .playersearch Messi", lang);
  try {
    await react(fanaai, njabuloai, ms, "⌛");
    const players = await searchPlayer(q);
    if (!players.length) { await react(fanaai, njabuloai, ms, "❌"); return sendInfoCard(fanaai, njabuloai, ms, "👤", "PLAYER SEARCH", `No player found for "${q}".`, lang); }
    const cards = [];
    for (const p of players.slice(0, 10)) cards.push(await buildPlayerCard(p, njabuloai, lang));
    await sendCards(fanaai, njabuloai, ms, `👤 ${await translateText("PLAYER SEARCH", lang)}`, `📊 ${players.length} "${q}"`, cards);
    await react(fanaai, njabuloai, ms, "✅");
  } catch (e) { console.error(e); await react(fanaai, njabuloai, ms, "❌"); }
});

// ========== HELP ==========
fana({ nomCom: "sportshelp", aliases: ["sportmenu", "sportcommands"], categorie: "Sports", reaction: "📋" }, async (fanaai, njabuloai, o) => {
  const { ms } = o;
  const lang = config.LANGUAGE || "en";
  const body = [
    "📋 *SPORTS COMMANDS*",
    "",
    "⚽ *LEAGUES*",
    "• .worldcup",
    "• .epl",
    "• .laliga",
    "",
    "📅 *MATCHES*",
    "• .today",
    "• .tomorrow",
    "• .yesterday",
    "• .livescores",
    "",
    "🔍 *SEARCH*",
    "• .gamesearch Real Madrid",
    "• .gamesearch Real Madrid vs Barcelona",
    "• .playersearch Messi",
    "",
    "🏆 *EXTRA*",
    "• .h2h Arsenal vs Chelsea",
    "• .teamsearch <team>",
  ].join("\n");
  await sendInfoCard(fanaai, njabuloai, ms, "📋", "SPORTS HELP", body, lang);
});
