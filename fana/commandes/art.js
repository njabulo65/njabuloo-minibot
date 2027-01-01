const { fana } = require("../njabulo/fana");
const config = require("../set");
const axios = require("axios");

// ========== IMAGE + CHANNEL BUTTON ==========
const njabulox = [
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg4.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg5.png",
];
const getRandomImage = () => njabulox[Math.floor(Math.random() * njabulox.length)];
const CHANNEL_URL =
    config.GURL || "https://whatsapp.com/channel/0029VbAckOZ7tkj92um4KN3u";

// ================================================================
//   NORMAL LINE ASCII ART DICTIONARY (like your screenshot)
// ================================================================
const ARTS = {
    hm: `          HM HM
          HMMM
     ______________
    /              \\
   |  ____________  |
   | |            | |
   | |  []    []  | |
   | |            | |
   | |    ___     | |
   | |   /   \\    | |
   | |   \\___/    | |
   |  ____________  |
   |      |  |      |
   |      |  |      |
   |     /    \\     |
   |    /      \\    |
   |___/        \\___|
   |___|        |___|`,

    gorilla: `          HM HM
          HMMM
     ______________
    /              \\
   |  ____________  |
   | |            | |
   | |  []    []  | |
   | |            | |
   | |    ___     | |
   | |   /   \\    | |
   | |   \\___/    | |
   |  ____________  |
   |      |  |      |
   |      |  |      |
   |     /    \\     |
   |    /      \\    |
   |___/        \\___|
   |___|        |___|`,

    house: `        /\\
       /  \\
      /    \\
     /______\\
    |        |___
    |  ____  |   |
    | |    | |   |
    | | [] | | _ |
    | |    | ||_||
    | |____| |   |
    |________|___|
    /________\\___\\`,

    home: `        /\\
       /  \\
      /    \\
     /______\\
    |        |___
    |  ____  |   |
    | |    | |   |
    | | [] | | _ |
    | |    | ||_||
    | |____| |   |
    |________|___|
    /________\\___\\`,

    cat: `    /\\_/\\
   ( o.o )
    > ^ <
   /|   |\\
  (_|   |_)
   /     \\
  (       )`,

    dog: `        __
       /  \\__
      |      \\
      | o  o  |
      |   __  |
      |  (  )_|
       \\_____/
       /|   |\\
      ( |   | )`,

    car: `      ______
     /|_||_\\_\`.__
    (   _    _ _  \\
     |  |    | | | |
   --|--|----|--|-|--`,

    tree: `       /\\
      /  \\
     /____\\
      |  |
      |  |
      |  |
     /    \\
    /______\\`,

    heart: `  __   __
 /  \\ /  \\
|    V    |
 \\       /
  \\     /
   \\   /
    \\ /`,

    rose: `       _(_)_
      (_)@(_)
        (_)
        / \\
       /   \\`,

    flower: `       _(_)_
      (_)@(_)
        (_)
        / \\
       /   \\`,

    sun: `    \\   |   /
     \\  |  /
   --- ( ) ---
     /  |  \\
    /   |   \\`,

    moon: `    ____
   /    \\
  |      |
  |      |
   \\____/`,

    star: `    /\\
   /  \\
  /____\\
  |    |
  |____|`,

    skull: `   ______
  /      \\
 |  () () |
 |   __   |
  \\  \\/  /
   \\____/`,

    ghost: `   _____
  /     \\
 | o   o |
 |   ^   |
 |  ---  |
 |       |
 |_|   |_|`,

    robot: `   _____
  | o o |
  |  _  |
  |_____|
   |   |
  /|   |\\
 |_|   |_|`,

    rocket: `    /\\
   /  \\
  /____\\
  |  ||  |
  |  ||  |
  |  ||  |
  /|    |\\
 /_|____|_\\`,

    fish: `    /\\_/\\
   ( o.o )>
    > ^ <`,

    bird: `     ___
    /   \\
   | o o |
    \\___/
    /   \\
   /_____\\`,

    duck: `     __
    /  \\
   ( o  )
    \\__/
   /    \\`,

    owl: `    _____
   /     \\
  | o   o |
  |   ^   |
   \\_____/
   /|   |\\`,

    penguin: `     ___
    /   \\
   | o o |
   |  >  |
   |_____|
   /|   |\\`,

    bear: `   /\\___/\\
  (  o o  )
  |   ^   |
   \\_____/`,

    panda: `   /\\___/\\
  (  o o  )
  |   -   |
   \\_____/`,

    rabbit: `    (\\ /)
   ( . .)
   c(")(")`,

    mouse: `    /\\/\\
   ( o.o )
    > ^ <`,

    cow: `   /\\___/\\
  (  o o  )
  |   ~   |
   \\_____/`,

    pig: `   /\\___/\\
  (  o o  )
  |   o   |
   \\_____/`,

    chicken: `     __
    /  \\
   ( o  )
    \\__/
    /||\\`,

    elephant: `    ______
   /      \\
  | o    o |
  |   __   |
   \\______/
   /|    |\\`,

    lion: `    /\\_/\\
   ( o.o )
    > ^ <
   /|   |\\`,

    tiger: `    /\\_/\\
   ( o.o )
    > ^ <
   /|   |\\`,

    snake: `   ___
  /   \\
 | o o |
  \\___/
   /   \\
  |     |`,

    spider: `   /\\ /\\
  (  o o  )
   \\  ^  /
   /|   |\\`,

    butterfly: `   \\ / \\
  --(o)--
   / | \\`,

    bee: `    __
   /  \\
  ( o  )
   \\__/
   /  \\`,

    frog: `    (o)
   ( o )
    \\_/`,

    turtle: `   _____
  /     \\
 | o   o |
  \\_____/
  /|   |\\`,

    whale: `    _____
   /     \\
  | o   o |
   \\_____/
    \\___/`,

    shark: `    /\\_/\\
   ( o.o )>
    > ^ <`,

    octopus: `   _____
  /     \\
 | o   o |
  \\_____/
  / / / \\`,

    crab: `   \\_ _/
   (o o)
   /   \\`,

    plane: `      ___
     /   \\
    /_____\\
   |       |
   |_______|`,

    boat: `      |
     /|\\
    / | \\
   /__|__\\
  /_______\\`,

    bicycle: `    ___
   /   \\
  | o o |
   \\___/
   /   \\`,

    truck: `   _____
  |     |
  | o o |
  |_____|`,

    bus: `   _____
  | o o |
  |_____|
  |     |`,

    train: `   _____
  | o o |
  |_____|
  |     |`,

    phone: `   _____
  |     |
  | o o |
  |_____|`,

    computer: `   _____
  | o o |
  |_____|
  |     |`,

    camera: `   _____
  | o o |
  |_____|`,

    clock: `    ___
   /   \\
  | o o |
   \\___/
    /_\\`,

    key: `  ___
 /   \\
| o o |
 \\___/
  /   \\`,

    lock: `   ___
  /   \\
 | o o |
  \\___/
  |   |`,

    book: `   _____
  | o o |
  |_____|`,

    pencil: `   ___
  /   \\
 | o o |
  \\___/
   /   \\`,

    scissors: `   ___
  /   \\
 | o o |
  \\___/`,

    hammer: `   ___
  /   \\
 | o o |
  \\___/`,

    umbrella: `   ___
  /   \\
 | o o |
  \\___/`,

    balloon: `   ___
  /   \\
 | o o |
  \\___/
   / \\`,

    gift: `   ___
  /   \\
 | o o |
  \\___/`,

    cake: `   ___
  /   \\
 | o o |
  \\___/`,

    candle: `   ___
  /   \\
 | o o |
  \\___/`,

    crown: `   ___
  /   \\
 | o o |
  \\___/`,

    ring: `   ___
  /   \\
 | o o |
  \\___/`,

    diamond: `   ___
  /   \\
 | o o |
  \\___/`,

    money: `   ___
  /   \\
 | o o |
  \\___/`,

    bag: `   ___
  /   \\
 | o o |
  \\___/`,

    shoe: `   ___
  /   \\
 | o o |
  \\___/`,

    hat: `   ___
  /   \\
 | o o |
  \\___/`,

    glasses: `   ___
  /   \\
 | o o |
  \\___/`,

    shirt: `   ___
  /   \\
 | o o |
  \\___/`,

    sword: `   ___
  /   \\
 | o o |
  \\___/`,

    knife: `   ___
  /   \\
 | o o |
  \\___/`,

    bomb: `   ___
  /   \\
 | o o |
  \\___/`,

    flag: `   ___
  /   \\
 | o o |
  \\___/`,

    smile: `  ___
 /   \\
| o o |
 \\___/
  \\_/`,

    laugh: `  ___
 /   \\
| ^ ^ |
 \\___/`,

    cry: `  ___
 /   \\
| T T |
 \\___/`,

    angry: `  ___
 /   \\
| > < |
 \\___/`,

    peace: `   ___
  /   \\
 | o o |
  \\___/`,

    love: `  __   __
 /  \\ /  \\
|    V    |
 \\       /
  \\     /
   \\   /
    \\ /`,

    castle: `  /\\
 /  \\
/____\\
| oo |
|____|`,

    tower: `  /\\
 /  \\
/____\\`,

    church: `  /\\
 /  \\
/____\\`,

    bridge: `  ____
 /    \\
/______\\`,

    snowman: `   ___
  /   \\
 | o o |
  \\___/`,

    fire: `   ___
  /   \\
 | o o |
  \\___/`,

    cactus: `   ___
  /   \\
 | o o |
  \\___/`,

    mushroom: `   ___
  /   \\
 | o o |
  \\___/`,

    apple: `   ___
  /   \\
 | o o |
  \\___/`,

    banana: `   ___
  /   \\
 | o o |
  \\___/`,

    pizza: `   ___
  /   \\
 | o o |
  \\___/`,

    burger: `   ___
  /   \\
 | o o |
  \\___/`,

    coffee: `   ___
  /   \\
 | o o |
  \\___/`,

    cup: `   ___
  /   \\
 | o o |
  \\___/`,

    beer: `   ___
  /   \\
 | o o |
  \\___/`,

    bottle: `   ___
  /   \\
 | o o |
  \\___/`,

    chair: `   ___
  /   \\
 | o o |
  \\___/`,

    table: `   ___
  /   \\
 | o o |
  \\___/`,

    bed: `   ___
  /   \\
 | o o |
  \\___/`,

    door: `   ___
  /   \\
 | o o |
  \\___/`,

    window: `   ___
  /   \\
 | o o |
  \\___/`,
};

// ========== FETCH ONLINE ASCII (if not in dictionary) ==========
async function fetchOnlineAscii(query) {
    const q = encodeURIComponent(query);

    // 1) Asciified API (normal ASCII drawings)
    try {
        const { data, status } = await axios.get(
            `https://asciified.thelicato.io/api/v2/ascii?text=${q}`,
            { timeout: 12000, responseType: "text", validateStatus: () => true }
        );
        if (status === 200 && typeof data === "string" && data.trim().length > 10) {
            return data.trim();
        }
    } catch {}

    // 2) ascii.co.uk
    try {
        const { data, status } = await axios.get(
            `https://ascii.co.uk/art/${q}`,
            {
                timeout: 12000,
                headers: {
                    "User-Agent":
                        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36"
                },
                validateStatus: () => true,
            }
        );
        if (status === 200 && typeof data === "string") {
            const m = data.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
            if (m && m[1]) {
                const art = m[1]
                    .replace(/&lt;/g, "<")
                    .replace(/&gt;/g, ">")
                    .replace(/&amp;/g, "&")
                    .trim();
                if (art.length > 10) return art;
            }
        }
    } catch {}

    return null;
}

// ========== SEND WITH IMAGE + CHANNEL BUTTON ==========
async function sendArt(njabuloai, chat, { title, art, ms, isIOS }) {
    const body = "```\n" + art + "\n```";

    if (!isIOS) {
        return await njabuloai
            .sendMessage(
                chat,
                {
                    interactiveMessage: {
                        image: { url: getRandomImage() },
                        header: title,
                        body: { text: body },
                        buttons: [
                            {
                                name: "cta_url",
                                buttonParamsJson: JSON.stringify({
                                    display_text: "🌐 Channel",
                                    id: "backup channel",
                                    url: CHANNEL_URL,
                                }),
                            },
                        ],
                        headerType: 1,
                    },
                },
                { quoted: ms }
            )
            .catch(() => {});
    }

    return await njabuloai
        .sendMessage(
            chat,
            {
                text: `${title}\n\n${body}\n\n🔗 *🌐 Channel:* ${CHANNEL_URL}`,
            },
            { quoted: ms }
        )
        .catch(() => {});
}

// ================================================================
//   COMMAND: .art / .draw <thing>
// ================================================================
fana(
    {
        nomCom: "art",
        aliases: ["draw", "sketch", "asciiart"],
        categorie: "Fun",
        reaction: "🎨",
    },
    async (fanaai, njabuloai, o) => {
        const { ms, arg, isIOS } = o;
        const query = (arg || []).join(" ").trim().toLowerCase();

        if (!query) {
            return sendArt(njabuloai, fanaai, {
                title: "🎨 *ASCII ART / DRAW*",
                art:
                    "Usage: .art <thing>\n\nExamples:\n• .art house\n• .art cat\n• .art car\n• .art gorilla\n• .art heart\n• .art tree\n• .draw dog",
                ms,
                isIOS,
            });
        }

        // 1) Local dictionary match
        let art = ARTS[query];

        // 2) Try partial match (e.g. "big house" -> "house")
        if (!art) {
            const words = query.split(/\s+/);
            for (const w of words) {
                if (ARTS[w]) {
                    art = ARTS[w];
                    break;
                }
            }
        }

        // 3) Online fallback
        if (!art) {
            art = await fetchOnlineAscii(query);
        }

        if (!art) {
            return sendArt(njabuloai, fanaai, {
                title: `❌ *CANNOT DRAW: ${query.toUpperCase()}*`,
                art:
                    "Could not find ASCII art for that.\n\nTry:\n• house\n• cat\n• dog\n• car\n• tree\n• heart\n• gorilla\n• skull\n• robot\n• flower",
                ms,
                isIOS,
            });
        }

        await sendArt(njabuloai, fanaai, {
            title: `🎨 *${query.toUpperCase()}*`,
            art,
            ms,
            isIOS,
        });
    }
);
