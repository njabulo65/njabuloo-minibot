const { fana } = require("../njabulo/fana");
const config = require("../set");
const axios = require("axios");
const crypto = require("crypto");
const baileys = require("@whiskeysockets/baileys");

// ================================================================
//   ⚠️ 100% SIMULATED / PRANK COMMAND
//   No real data is accessed. All values are generated from the
//   phone number's country code + seeded pseudo-random numbers.
// ================================================================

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

// ========== IMAGES + BUTTONS ==========
const njabulox = [
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg4.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg5.png",
];
const getRandomImage = () =>
    njabulox[Math.floor(Math.random() * njabulox.length)];

const CHANNEL_URL =
    config.GURL || "https://whatsapp.com/channel/0029VbAckOZ7tkj92um4KN3u";

async function getButtons(lang) {
    return [
        {
            name: "cta_url",
            buttonParamsJson: JSON.stringify({
                display_text: await translateText("🌐 Channel", lang),
                id: "backup channel",
                url: CHANNEL_URL,
            }),
        },
    ];
}

async function sendHackMsg(njabuloai, chat, { title, body, ms, isIOS, lang }) {
    const image = getRandomImage();
    if (!isIOS) {
        return await njabuloai
            .sendMessage(
                chat,
                {
                    interactiveMessage: {
                        image: { url: image },
                        header: title,
                        body: { text: body },
                        buttons: await getButtons(lang),
                        headerType: 1,
                    },
                },
                { quoted: ms }
            )
            .catch(() => {});
    }
    const channelLabel = await translateText("🌐 Channel", lang);
    return await njabuloai
        .sendMessage(
            chat,
            {
                image: { url: image },
                caption: `${title}\n\n${body}\n\n🔗 *${channelLabel}:* ${CHANNEL_URL}`,
            },
            { quoted: ms }
        )
        .catch(() => {});
}

// ========== JID / TARGET HELPERS ==========
function normalizeJid(jid) {
    if (!jid) return "";
    const s = jid.toString();
    if (/:\d+@/gi.test(s)) {
        const d = baileys.jidDecode ? baileys.jidDecode(s) : null;
        return d?.user ? `${d.user}@${d.server}` : s.replace(/:\d+@/, "@");
    }
    return s;
}

function jidToDigits(jid) {
    if (!jid) return "";
    const s = jid.toString();
    const user = s.split("@")[0].split(":")[0];
    return user.replace(/[^0-9]/g, "");
}

function getTargetDigits(commandeOptions, njabuloai, groupJid) {
    const { utilisateur, arg, ms, msgRepondu, auteurMsgRepondu } = commandeOptions;

    // 1. explicit utilisateur
    if (utilisateur) {
        const d = jidToDigits(utilisateur);
        if (d.length >= 8) return d;
    }

    // 2. mention
    const mentioned =
        ms.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
    if (mentioned.length > 0) {
        const d = jidToDigits(mentioned[0]);
        if (d.length >= 8) return d;
    }

    // 3. reply author
    if (auteurMsgRepondu) {
        const d = jidToDigits(auteurMsgRepondu);
        if (d.length >= 8) return d;
    }

    // 4. quoted message key participant / remoteJid
    if (msgRepondu) {
        const cand =
            msgRepondu.key?.participant ||
            msgRepondu.participant ||
            msgRepondu.key?.remoteJid ||
            "";
        const d = jidToDigits(cand);
        if (d.length >= 8) return d;
    }

    // 5. raw number in args (supports "+267 77 583 363")
    if (arg && arg.length) {
        const joined = arg.join(" ");
        const matches = joined.match(/(?:\+?\d[\d\s-]{6,}\d)/g) || [];
        for (const m of matches) {
            const digits = m.replace(/[^0-9]/g, "");
            if (digits.length >= 8 && digits.length <= 15) return digits;
        }
    }

    return null;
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

// ========== COUNTRY CODE LOOKUP ==========
const COUNTRY_CODES = {
    "267": { country: "Botswana", flag: "🇧🇼", capital: "Gaborone", region: "Southern Africa", lat: -24.6282, lng: 25.9231 },
    "27":  { country: "South Africa", flag: "🇿🇦", capital: "Johannesburg", region: "Southern Africa", lat: -26.2041, lng: 28.0473 },
    "263": { country: "Zimbabwe", flag: "🇿🇼", capital: "Harare", region: "Southern Africa", lat: -17.8252, lng: 31.0335 },
    "264": { country: "Namibia", flag: "🇳🇦", capital: "Windhoek", region: "Southern Africa", lat: -22.5594, lng: 17.0832 },
    "260": { country: "Zambia", flag: "🇿🇲", capital: "Lusaka", region: "Southern Africa", lat: -15.3875, lng: 28.3228 },
    "258": { country: "Mozambique", flag: "🇲🇿", capital: "Maputo", region: "Southern Africa", lat: -25.9692, lng: 32.5732 },
    "265": { country: "Malawi", flag: "🇲🇼", capital: "Lilongwe", region: "Southern Africa", lat: -13.9626, lng: 33.7741 },
    "266": { country: "Lesotho", flag: "🇱🇸", capital: "Maseru", region: "Southern Africa", lat: -29.3151, lng: 27.4869 },
    "268": { country: "Eswatini", flag: "🇸🇿", capital: "Mbabane", region: "Southern Africa", lat: -26.3054, lng: 31.1367 },
    "234": { country: "Nigeria", flag: "🇳🇬", capital: "Abuja", region: "West Africa", lat: 9.0765, lng: 7.3986 },
    "254": { country: "Kenya", flag: "🇰🇪", capital: "Nairobi", region: "East Africa", lat: -1.2864, lng: 36.8172 },
    "233": { country: "Ghana", flag: "🇬🇭", capital: "Accra", region: "West Africa", lat: 5.6037, lng: -0.1870 },
    "256": { country: "Uganda", flag: "🇺🇬", capital: "Kampala", region: "East Africa", lat: 0.3476, lng: 32.5825 },
    "255": { country: "Tanzania", flag: "🇹🇿", capital: "Dodoma", region: "East Africa", lat: -6.1630, lng: 35.7516 },
    "250": { country: "Rwanda", flag: "🇷🇼", capital: "Kigali", region: "East Africa", lat: -1.9441, lng: 30.0619 },
    "257": { country: "Burundi", flag: "🇧🇮", capital: "Gitega", region: "East Africa", lat: -3.4271, lng: 29.9246 },
    "20":  { country: "Egypt", flag: "🇪🇬", capital: "Cairo", region: "North Africa", lat: 30.0444, lng: 31.2357 },
    "212": { country: "Morocco", flag: "🇲🇦", capital: "Rabat", region: "North Africa", lat: 34.0209, lng: -6.8416 },
    "213": { country: "Algeria", flag: "🇩🇿", capital: "Algiers", region: "North Africa", lat: 36.7538, lng: 3.0588 },
    "216": { country: "Tunisia", flag: "🇹🇳", capital: "Tunis", region: "North Africa", lat: 36.8065, lng: 10.1815 },
    "218": { country: "Libya", flag: "🇱🇾", capital: "Tripoli", region: "North Africa", lat: 32.8872, lng: 13.1913 },
    "1":   { country: "United States", flag: "🇺🇸", capital: "Washington D.C.", region: "North America", lat: 38.9072, lng: -77.0369 },
    "44":  { country: "United Kingdom", flag: "🇬🇧", capital: "London", region: "Europe", lat: 51.5074, lng: -0.1278 },
    "91":  { country: "India", flag: "🇮🇳", capital: "New Delhi", region: "South Asia", lat: 28.6139, lng: 77.2090 },
    "86":  { country: "China", flag: "🇨🇳", capital: "Beijing", region: "East Asia", lat: 39.9042, lng: 116.4074 },
    "81":  { country: "Japan", flag: "🇯🇵", capital: "Tokyo", region: "East Asia", lat: 35.6762, lng: 139.6503 },
    "82":  { country: "South Korea", flag: "🇰🇷", capital: "Seoul", region: "East Asia", lat: 37.5665, lng: 126.9780 },
    "49":  { country: "Germany", flag: "🇩🇪", capital: "Berlin", region: "Europe", lat: 52.5200, lng: 13.4050 },
    "33":  { country: "France", flag: "🇫🇷", capital: "Paris", region: "Europe", lat: 48.8566, lng: 2.3522 },
    "39":  { country: "Italy", flag: "🇮🇹", capital: "Rome", region: "Europe", lat: 41.9028, lng: 12.4964 },
    "34":  { country: "Spain", flag: "🇪🇸", capital: "Madrid", region: "Europe", lat: 40.4168, lng: -3.7038 },
    "31":  { country: "Netherlands", flag: "🇳🇱", capital: "Amsterdam", region: "Europe", lat: 52.3676, lng: 4.9041 },
    "32":  { country: "Belgium", flag: "🇧🇪", capital: "Brussels", region: "Europe", lat: 50.8503, lng: 4.3517 },
    "41":  { country: "Switzerland", flag: "🇨🇭", capital: "Bern", region: "Europe", lat: 46.9480, lng: 7.4474 },
    "46":  { country: "Sweden", flag: "🇸🇪", capital: "Stockholm", region: "Europe", lat: 59.3293, lng: 18.0686 },
    "47":  { country: "Norway", flag: "🇳🇴", capital: "Oslo", region: "Europe", lat: 59.9139, lng: 10.7522 },
    "45":  { country: "Denmark", flag: "🇩🇰", capital: "Copenhagen", region: "Europe", lat: 55.6761, lng: 12.5683 },
    "358": { country: "Finland", flag: "🇫🇮", capital: "Helsinki", region: "Europe", lat: 60.1699, lng: 24.9384 },
    "48":  { country: "Poland", flag: "🇵🇱", capital: "Warsaw", region: "Europe", lat: 52.2297, lng: 21.0122 },
    "380": { country: "Ukraine", flag: "🇺🇦", capital: "Kyiv", region: "Europe", lat: 50.4501, lng: 30.5234 },
    "40":  { country: "Romania", flag: "🇷🇴", capital: "Bucharest", region: "Europe", lat: 44.4268, lng: 26.1025 },
    "30":  { country: "Greece", flag: "🇬🇷", capital: "Athens", region: "Europe", lat: 37.9838, lng: 23.7275 },
    "351": { country: "Portugal", flag: "🇵🇹", capital: "Lisbon", region: "Europe", lat: 38.7223, lng: -9.1393 },
    "353": { country: "Ireland", flag: "🇮🇪", capital: "Dublin", region: "Europe", lat: 53.3498, lng: -6.2603 },
    "7":   { country: "Russia", flag: "🇷🇺", capital: "Moscow", region: "Europe/Asia", lat: 55.7558, lng: 37.6173 },
    "90":  { country: "Turkey", flag: "🇹🇷", capital: "Ankara", region: "Middle East", lat: 39.9334, lng: 32.8597 },
    "971": { country: "UAE", flag: "🇦🇪", capital: "Abu Dhabi", region: "Middle East", lat: 24.4539, lng: 54.3773 },
    "966": { country: "Saudi Arabia", flag: "🇸🇦", capital: "Riyadh", region: "Middle East", lat: 24.7136, lng: 46.6753 },
    "974": { country: "Qatar", flag: "🇶🇦", capital: "Doha", region: "Middle East", lat: 25.2854, lng: 51.5310 },
    "965": { country: "Kuwait", flag: "🇰🇼", capital: "Kuwait City", region: "Middle East", lat: 29.3759, lng: 47.9774 },
    "92":  { country: "Pakistan", flag: "🇵🇰", capital: "Islamabad", region: "South Asia", lat: 33.6844, lng: 73.0479 },
    "880": { country: "Bangladesh", flag: "🇧🇩", capital: "Dhaka", region: "South Asia", lat: 23.8103, lng: 90.4125 },
    "94":  { country: "Sri Lanka", flag: "🇱🇰", capital: "Colombo", region: "South Asia", lat: 6.9271, lng: 79.8612 },
    "977": { country: "Nepal", flag: "🇳🇵", capital: "Kathmandu", region: "South Asia", lat: 27.7172, lng: 85.3240 },
    "63":  { country: "Philippines", flag: "🇵🇭", capital: "Manila", region: "Southeast Asia", lat: 14.5995, lng: 120.9842 },
    "62":  { country: "Indonesia", flag: "🇮🇩", capital: "Jakarta", region: "Southeast Asia", lat: -6.2088, lng: 106.8456 },
    "60":  { country: "Malaysia", flag: "🇲🇾", capital: "Kuala Lumpur", region: "Southeast Asia", lat: 3.1390, lng: 101.6869 },
    "65":  { country: "Singapore", flag: "🇸🇬", capital: "Singapore", region: "Southeast Asia", lat: 1.3521, lng: 103.8198 },
    "66":  { country: "Thailand", flag: "🇹🇭", capital: "Bangkok", region: "Southeast Asia", lat: 13.7563, lng: 100.5018 },
    "84":  { country: "Vietnam", flag: "🇻🇳", capital: "Hanoi", region: "Southeast Asia", lat: 21.0278, lng: 105.8342 },
    "61":  { country: "Australia", flag: "🇦🇺", capital: "Canberra", region: "Oceania", lat: -35.2809, lng: 149.1300 },
    "64":  { country: "New Zealand", flag: "🇳🇿", capital: "Wellington", region: "Oceania", lat: -41.2866, lng: 174.7756 },
    "55":  { country: "Brazil", flag: "🇧🇷", capital: "Brasília", region: "South America", lat: -15.7939, lng: -47.8828 },
    "52":  { country: "Mexico", flag: "🇲🇽", capital: "Mexico City", region: "North America", lat: 19.4326, lng: -99.1332 },
    "54":  { country: "Argentina", flag: "🇦🇷", capital: "Buenos Aires", region: "South America", lat: -34.6037, lng: -58.3816 },
    "57":  { country: "Colombia", flag: "🇨🇴", capital: "Bogotá", region: "South America", lat: 4.7110, lng: -74.0721 },
    "56":  { country: "Chile", flag: "🇨🇱", capital: "Santiago", region: "South America", lat: -33.4489, lng: -70.6693 },
    "51":  { country: "Peru", flag: "🇵🇪", capital: "Lima", region: "South America", lat: -12.0464, lng: -77.0428 },
};

const COUNTRY_KEYS = Object.keys(COUNTRY_CODES).sort(
    (a, b) => b.length - a.length
);

function lookupCountry(digits) {
    const clean = digits.replace(/^\+/, "");
    for (const code of COUNTRY_KEYS) {
        if (clean.startsWith(code)) return { code, ...COUNTRY_CODES[code] };
    }
    return null;
}

// ========== SEEDED PRNG ==========
function seededRandom(seedStr) {
    let h = 0;
    for (let i = 0; i < seedStr.length; i++) {
        h = (Math.imul(31, h) + seedStr.charCodeAt(i)) | 0;
    }
    return function () {
        h = Math.imul(h ^ (h >>> 15), 2246822507);
        h = Math.imul(h ^ (h >>> 13), 3266489909);
        h ^= h >>> 16;
        return (h >>> 0) / 4294967296;
    };
}

function buildFakeData(digits, country) {
    const rnd = seededRandom(digits);
    const ip = `${Math.floor(rnd() * 223) + 1}.${Math.floor(rnd() * 255)}.${Math.floor(
        rnd() * 255
    )}.${Math.floor(rnd() * 255)}`;
    const lat = (country.lat + (rnd() - 0.5) * 0.4).toFixed(6);
    const lng = (country.lng + (rnd() - 0.5) * 0.4).toFixed(6);

    const devices = [
        "iPhone 15 Pro",
        "Samsung Galaxy S24 Ultra",
        "Tecno Camon 20",
        "Infinix Zero 30",
        "Xiaomi Redmi Note 13",
        "Google Pixel 8",
        "Huawei P60 Pro",
        "Oppo Reno 11",
        "Nokia G22",
        "iPhone 14",
        "Samsung Galaxy A54",
    ];
    const carriers = [
        "MTN",
        "Airtel",
        "Vodacom",
        "Orange",
        "Safaricom",
        "Glo",
        "Tigo",
        "Econet",
        "Mascom",
        "Cell C",
        "Telkom",
    ];
    const browsers = [
        "Chrome Mobile",
        "WhatsApp Android",
        "WhatsApp iOS",
        "Facebook App",
        "Instagram App",
        "UC Browser",
    ];
    const addresses = [
        "Main Road",
        "Independence Ave",
        "Market Street",
        "Church Street",
        "Station Road",
        "Airport Road",
        "Park Lane",
    ];

    return {
        ip,
        lat,
        lng,
        address: `${addresses[Math.floor(rnd() * addresses.length)]}, ${country.capital}`,
        device: devices[Math.floor(rnd() * devices.length)],
        carrier: carriers[Math.floor(rnd() * carriers.length)],
        browser: browsers[Math.floor(rnd() * browsers.length)],
        battery: Math.floor(rnd() * 60) + 30,
        signal: Math.floor(rnd() * 40) + 60,
        os: rnd() > 0.5 ? "Android 14" : "iOS 17",
        screen: rnd() > 0.5 ? "1080x2400" : "1170x2532",
        sessions: Math.floor(rnd() * 8) + 1,
    };
}

// ================================================================
//   POLL STATE + LISTENER
// ================================================================
if (!global.NJABULO_HACK_POLLS) global.NJABULO_HACK_POLLS = new Map();
if (!global.NJABULO_HACK_SOCKET) global.NJABULO_HACK_SOCKET = null;

function hashOptionName(name) {
    return crypto.createHash("sha256").update(String(name), "utf8").digest("base64");
}
function normalizeSelected(v) {
    if (v == null) return null;
    if (typeof v === "string") return v;
    if (Buffer.isBuffer(v) || v instanceof Uint8Array)
        return Buffer.from(v).toString("base64");
    if (typeof v === "number") return v;
    if (typeof v === "object") {
        if (v.type === "Buffer" && Array.isArray(v.data))
            return Buffer.from(v.data).toString("base64");
        if (v.value != null) return normalizeSelected(v.value);
        if (v[0] != null && typeof v[0] === "number")
            return Buffer.from(v).toString("base64");
    }
    return null;
}

async function resolveVoteNames(pollUpdate, stored, incomingMsg, sock) {
    const pollUpdateBody = pollUpdate.vote || pollUpdate;
    const encPayload = pollUpdateBody.encPayload || pollUpdate.encPayload;
    const encIv = pollUpdateBody.encIv || pollUpdate.encIv;

    const pollCreationKey = pollUpdate.pollCreationMessageKey || stored.pollKey;
    const pollMsgId = pollCreationKey?.id || stored.pollKey?.id;

    const storedMsg = stored.pollMessage?.message || {};
    let messageSecret =
        storedMsg?.messageContextInfo?.messageSecret ||
        stored.pollMessage?.messageContextInfo?.messageSecret;

    const pollContent =
        storedMsg?.pollCreationMessageV3 ||
        storedMsg?.pollCreationMessageV2 ||
        storedMsg?.pollCreationMessage ||
        stored.pollMessage?.pollCreationMessageV3 ||
        stored.pollMessage?.pollCreationMessageV2 ||
        stored.pollMessage?.pollCreationMessage;

    if (!messageSecret && pollContent?.messageContextInfo?.messageSecret)
        messageSecret = pollContent.messageContextInfo.messageSecret;
    if (typeof messageSecret === "string")
        messageSecret = Buffer.from(messageSecret, "base64");
    if (!messageSecret) return [];

    const optionNames = (pollContent?.options || []).map((o) => o.optionName);

    const botJid = normalizeJid(sock.user?.id);
    const botLid = normalizeJid(
        sock.user?.lid || sock.authState?.creds?.me?.lid
    );

    const creators = getJidCandidates(
        pollCreationKey?.participant,
        stored.pollKey?.participant,
        botJid,
        botLid,
        stored.chat
    );
    const voters = getJidCandidates(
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
    outer: for (const c of creators) {
        for (const v of voters) {
            if (typeof baileys.decryptPollVote === "function") {
                try {
                    const res = baileys.decryptPollVote(
                        { encPayload, encIv },
                        {
                            pollCreatorJid: c,
                            pollMsgId,
                            pollEncKey: messageSecret,
                            voterJid: v,
                        }
                    );
                    if (res && res.selectedOptions !== undefined) {
                        decrypted = res;
                        break outer;
                    }
                } catch (e) {}
            }
        }
    }
    if (!decrypted && typeof sock.decryptPollVote === "function") {
        try {
            decrypted = await sock.decryptPollVote(pollUpdate);
        } catch (e) {}
    }
    if (!decrypted || decrypted.selectedOptions === undefined) return [];

    const rawSelected = Array.isArray(decrypted.selectedOptions)
        ? decrypted.selectedOptions
        : [decrypted.selectedOptions];
    const selectedNorm = rawSelected
        .map(normalizeSelected)
        .filter((x) => x !== null);

    const hashed = optionNames.map((name) => ({
        name,
        hash: hashOptionName(name),
    }));
    let matched = hashed
        .filter((o) => selectedNorm.includes(o.hash))
        .map((o) => o.name);
    if (!matched.length) {
        const idxs = selectedNorm.filter(
            (x) => typeof x === "number" && x >= 0 && x < optionNames.length
        );
        matched = idxs.map((i) => optionNames[i]).filter(Boolean);
    }
    return matched;
}

function attachHackPollListener(sock) {
    if (global.NJABULO_HACK_SOCKET === sock) return;
    global.NJABULO_HACK_SOCKET = sock;
    console.log("✅ Hack poll listener attached");

    sock.ev.on("messages.upsert", async (update) => {
        try {
            for (const msg of update.messages || []) {
                if (!msg.message?.pollUpdateMessage) continue;

                const pollUpdate = msg.message.pollUpdateMessage;
                const pollKey = pollUpdate.pollCreationMessageKey;
                if (!pollKey?.id) continue;

                const stored = global.NJABULO_HACK_POLLS.get(pollKey.id);
                if (!stored) continue;
                if (Date.now() > stored.expires) {
                    global.NJABULO_HACK_POLLS.delete(pollKey.id);
                    continue;
                }

                const selected = await resolveVoteNames(pollUpdate, stored, msg, sock);
                if (!selected.length) continue;

                const chosen = selected[0];
                let action = null;
                if (chosen === stored.labels.location || /location/i.test(chosen))
                    action = "location";
                else if (chosen === stored.labels.network || /network|ip/i.test(chosen))
                    action = "network";
                else if (chosen === stored.labels.device || /device|phone/i.test(chosen))
                    action = "device";
                else if (chosen === stored.labels.camera || /camera/i.test(chosen))
                    action = "camera";
                else if (chosen === stored.labels.exit || /exit|close|cancel/i.test(chosen))
                    action = "exit";

                if (!action) continue;

                global.NJABULO_HACK_POLLS.delete(pollKey.id);

                try {
                    await sock.sendMessage(stored.chat, {
                        react: { text: "📥", key: stored.pollKey },
                    });
                } catch (e) {}

                const lang = stored.lang || config.LANGUAGE || "en";
                const c = stored.country;
                const f = stored.fake;
                const num = stored.digits;
                const baseTitle = `💻 ${await translateText("HACK SIMULATION", lang)}`;

                if (action === "exit") {
                    await sendHackMsg(sock, stored.chat, {
                        title: `🔓 ${await translateText("SESSION CLOSED", lang)}`,
                        body: `\n📴 *Target:* +${num}\n❌ *Status:* Session terminated (simulated)\n\n_No real access was made._`,
                        ms: stored.originalMsg,
                        isIOS: stored.isIOS,
                        lang,
                    });
                } else if (action === "location") {
                    const mapsLink = `https://www.google.com/maps?q=${f.lat},${f.lng}`;
                    await sendHackMsg(sock, stored.chat, {
                        title: `📍 ${await translateText("LOCATION FOUND", lang)}`,
                        body:
                            `\n👤 *Target:* +${num}\n` +
                            `${c.flag} *Country:* ${c.country}\n` +
                            `🏙️ *Capital:* ${c.capital}\n` +
                            `🌍 *Region:* ${c.region}\n` +
                            `📌 *Address:* ${f.address}\n` +
                            `📡 *Coordinates:* ${f.lat}, ${f.lng}\n` +
                            `🗺️ *Maps:* ${mapsLink}\n\n` +
                            `_⚠️ Simulated prank data — not real._`,
                        ms: stored.originalMsg,
                        isIOS: stored.isIOS,
                        lang,
                    });
                } else if (action === "network") {
                    await sendHackMsg(sock, stored.chat, {
                        title: `📡 ${await translateText("NETWORK INFO", lang)}`,
                        body:
                            `\n👤 *Target:* +${num}\n` +
                            `🌐 *Fake IP:* ${f.ip}\n` +
                            `📶 *Carrier:* ${f.carrier}\n` +
                            `📊 *Signal:* ${f.signal}%\n` +
                            `🧭 *Browser:* ${f.browser}\n` +
                            `🛰️ *Sessions:* ${f.sessions} active\n\n` +
                            `_⚠️ Simulated prank data — not real._`,
                        ms: stored.originalMsg,
                        isIOS: stored.isIOS,
                        lang,
                    });
                } else if (action === "device") {
                    await sendHackMsg(sock, stored.chat, {
                        title: `🔋 ${await translateText("DEVICE INFO", lang)}`,
                        body:
                            `\n👤 *Target:* +${num}\n` +
                            `📱 *Device:* ${f.device}\n` +
                            `💻 *OS:* ${f.os}\n` +
                            `🖥️ *Screen:* ${f.screen}\n` +
                            `🔋 *Battery:* ${f.battery}%\n` +
                            `📡 *Network:* ${f.carrier}\n\n` +
                            `_⚠️ Simulated prank data — not real._`,
                        ms: stored.originalMsg,
                        isIOS: stored.isIOS,
                        lang,
                    });
                } else if (action === "camera") {
                    await sendHackMsg(sock, stored.chat, {
                        title: `📷 ${await translateText("CAMERA ACCESS", lang)}`,
                        body:
                            `\n👤 *Target:* +${num}\n` +
                            `📸 *Front Camera:* Simulated access granted\n` +
                            `🎥 *Rear Camera:* Standby\n` +
                            `🖼️ *Snapshot:* _not available (prank mode)_\n\n` +
                            `_⚠️ Simulated prank — no camera was accessed._`,
                        ms: stored.originalMsg,
                        isIOS: stored.isIOS,
                        lang,
                    });
                }

                try {
                    await sock.sendMessage(stored.chat, {
                        react: { text: "✅", key: stored.pollKey },
                    });
                } catch (e) {}
            }
        } catch (err) {
            console.error("[HACK POLL] listener error:", err);
        }
    });
}

// ================================================================
//   COMMAND: .hack
// ================================================================
fana(
    {
        nomCom: "hack",
        aliases: ["prankhack", "fakehack"],
        categorie: "Fun",
        reaction: "💻",
    },
    async (fanaai, njabuloai, commandeOptions) => {
        const { ms, isIOS } = commandeOptions;
        const lang = config.LANGUAGE || "en";
        attachHackPollListener(njabuloai);

        const title = `💻 ${await translateText("HACK SIMULATION", lang)}`;
        const digits = getTargetDigits(commandeOptions, njabuloai, fanaai);

        if (!digits) {
            return sendHackMsg(njabuloai, fanaai, {
                title,
                body: `\n❌ ${await translateText(
                    "Reply to a number/message, mention a user, or provide a number.",
                    lang
                )}\n\n*Examples:*\n• .hack (reply to a message)\n• .hack @user\n• .hack +267 77 583 363`,
                ms,
                isIOS,
                lang,
            });
        }

        const country = lookupCountry(digits);
        if (!country) {
            return sendHackMsg(njabuloai, fanaai, {
                title,
                body: `\n❌ ${await translateText(
                    "Unknown country code for",
                    lang
                )} *+${digits}*`,
                ms,
                isIOS,
                lang,
            });
        }

        const fake = buildFakeData(digits, country);

        // 1) Initial scan card
        await sendHackMsg(njabuloai, fanaai, {
            title,
            body:
                `\n🎯 *Target:* +${digits}\n` +
                `${country.flag} *Country:* ${country.country}\n` +
                `🏙️ *Capital:* ${country.capital}\n` +
                `🌍 *Region:* ${country.region}\n\n` +
                `✅ ${await translateText("Scan complete. Vote below to see more:", lang)}\n\n` +
                `_⚠️ 100% simulated prank — nothing real is accessed._`,
            ms,
            isIOS,
            lang,
        });

        // 2) Poll
        const locLbl = await translateText("📍 Location", lang);
        const netLbl = await translateText("📡 Network", lang);
        const devLbl = await translateText("🔋 Device", lang);
        const camLbl = await translateText("📷 Camera", lang);
        const exitLbl = await translateText("❌ Exit", lang);

        const pollName =
            `💻 *${await translateText("HACK", lang)}* — +${digits}\n` +
            `${country.flag} ${country.country}\n\n` +
            `📌 ${await translateText("Vote what to reveal:", lang)}`;

        try {
            const pollMsg = await njabuloai.sendMessage(
                fanaai,
                {
                    poll: {
                        name: pollName,
                        values: [locLbl, netLbl, devLbl, camLbl, exitLbl],
                        selectableCount: 1,
                    },
                },
                { quoted: ms }
            );

            global.NJABULO_HACK_POLLS.set(pollMsg.key.id, {
                chat: fanaai,
                digits,
                country,
                fake,
                lang,
                labels: {
                    location: locLbl,
                    network: netLbl,
                    device: devLbl,
                    camera: camLbl,
                    exit: exitLbl,
                },
                pollMessage: pollMsg,
                pollKey: pollMsg.key,
                originalMsg: ms,
                isIOS,
                expires: Date.now() + 300000,
            });

            setTimeout(() => {
                if (global.NJABULO_HACK_POLLS.has(pollMsg.key.id)) {
                    global.NJABULO_HACK_POLLS.delete(pollMsg.key.id);
                }
            }, 300000);

            console.log(`[HACK POLL] sent for +${digits} (${country.country})`);
        } catch (e) {
            console.error("[HACK] poll send error:", e.message);
        }
    }
); 
