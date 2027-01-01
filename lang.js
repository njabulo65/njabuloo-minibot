const languageNames = {
    en: "English", sn: "Shona", nd: "Ndebele", af: "Afrikaans", zu: "Zulu",
    pt: "Portuguese", sw: "Swahili", am: "Amharic", ha: "Hausa", yo: "Yoruba",
    ig: "Igbo", so: "Somali", rw: "Kinyarwanda", lg: "Luganda", ny: "Chichewa",
    st: "Sesotho", tn: "Setswana", xh: "Xhosa", ts: "Tsonga", ve: "Venda",
    nso: "Sepedi", ss: "Swati", mg: "Malagasy", fr: "French", ar: "Arabic",
    hi: "Hindi (India)", bn: "Bengali (India)", ta: "Tamil (India)", te: "Telugu (India)",
    mr: "Marathi (India)", gu: "Gujarati (India)", kn: "Kannada (India)", ml: "Malayalam (India)",
    pa: "Punjabi (India/Pakistan)", or: "Odia (India)", as: "Assamese (India)", sa: "Sanskrit (India)",
    ks: "Kashmiri (India/Pakistan)", sd: "Sindhi (Pakistan/India)", kok: "Konkani (India)",
    mai: "Maithili (India)", sat: "Santali (India)", brx: "Bodo (India)", doi: "Dogri (India)",
    mni: "Manipuri (India)", ne: "Nepali (India/Nepal)", si: "Sinhala (Sri Lanka)",
    ur: "Urdu (Pakistan/India)", ps: "Pashto (Pakistan/Afghanistan)", bal: "Balochi (Pakistan)",
    skr: "Saraiki (Pakistan)", hnd: "Hindko (Pakistan)", pnb: "Western Punjabi (Pakistan)",
    zh: "Chinese", ja: "Japanese", ko: "Korean", id: "Indonesian", ms: "Malay", th: "Thai",
    vi: "Vietnamese", tr: "Turkish", ru: "Russian", de: "German", es: "Spanish", it: "Italian",
    nl: "Dutch", pl: "Polish", uk: "Ukrainian", fa: "Persian", he: "Hebrew", el: "Greek",
    sv: "Swedish", no: "Norwegian", da: "Danish", fi: "Finnish", cs: "Czech", ro: "Romanian", hu: "Hungarian"
};

const { translate } = require('@vitalets/google-translate-api');
const cache = new Map();

// Falls back to English if Google Translate is busy or slow
async function tr(text, lang) {
    if (lang === 'en' || !languageNames[lang]) return text;
    const key = lang + ':' + text;
    if (cache.has(key)) return cache.get(key);
    try {
        const result = await Promise.race([
            translate(text, { to: lang }),
            new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 5000)),
        ]);
        cache.set(key, result.text);
        return result.text;
    } catch { return text; }
}

async function startupText(prefix) {
    const lang = String(require('./fana/set').LANGUAGE || 'en').toLowerCase();
    const platform = { android: 'Android', ios: 'iPhone (No Buttons)' }[(process.env.PLATFORM || '').toLowerCase()] || 'Auto';
    const mode = (process.env.MODE || 'yes').toLowerCase() === 'yes' ? 'public' : 'private';
    const [online, bot, connected, pre, md, language, plat, owner, modeName, platName] = await Promise.all(
        ['BOT ONLINE', 'Bot', 'Connected', 'Prefix', 'Mode', 'Language', 'Platform', 'Owner', mode, platform].map((t) => tr(t, lang)));
    return `*╭───────────────*\n*-᳆ .📊 NJABULO-JB ${online}*\n*-᳆ .✅ ${bot}:* ${connected}\n*-᳆ .📌 ${pre}:* ${prefix}\n*-᳆ .📊 ${md}:* ${modeName}\n*-᳆ .🌍 ${language}:* ${languageNames[lang] || 'English'}\n*-᳆ .📱 ${plat}:* ${platName}\n*-᳆ .👤 ${owner}:* Njabulo JB\n*╰───────────────*`;
}

module.exports = { languageNames, startupText };
