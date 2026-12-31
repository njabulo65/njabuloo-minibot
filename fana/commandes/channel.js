const { fana } = require("../njabulo/fana");
const pkg = require("@whiskeysockets/baileys");
const { generateWAMessageFromContent, generateWAMessageContent } = pkg;
const config = require("../set");
const axios = require("axios");

// ========== GOOGLE TRANSLATE API ==========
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
            if (response.data && response.data.responseData) {
                return response.data.responseData.translatedText || text;
            }
            return text;
        }
    } catch (error) {
        return text;
    }
};

// ========== RANDOM IMAGE LIST ==========
const njabulox = [
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg4.png",
    "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg5.png",
];
const getRandomImage = () => njabulox[Math.floor(Math.random() * njabulox.length)];

fana({
  nomCom: "newsletter",
  aliases: ["channel", "channellink", "newsletter"],
  reaction: "📡",
  desc: "Get WhatsApp Channel info from link",
  categorie: "General"
}, async (fanaai, njabuloai, commandeOptions) => {
  const { repondre, arg, ms } = commandeOptions;
  const q = arg.join(" ");
  const lang = config.LANGUAGE || "en";

  const channelInfoText = await translateText("Channel Info", lang);
  const idText = await translateText("ID", lang);
  const nameText = await translateText("Name", lang);
  const followersText = await translateText("Followers", lang);
  const createdOnText = await translateText("Created on", lang);
  const linkText = await translateText("Link", lang);
  const unknownText = await translateText("Unknown", lang);
  const copyIdText = await translateText("📋 COPY ID", lang);
  const copyLinkText = await translateText("📋 COPY LINK", lang);
  const noLinkText = await translateText("Please provide a WhatsApp Channel link.", lang);
  const exampleText = await translateText("Example", lang);
  const invalidFormatText = await translateText("Invalid channel link format.", lang);
  const makeSureText = await translateText("Make sure it looks like", lang);
  const failedFetchText = await translateText("Failed to fetch channel metadata. Make sure the link is correct.", lang);
  const notFoundText = await translateText("Channel not found or inaccessible.", lang);
  const unexpectedErrorText = await translateText("An unexpected error occurred.", lang);
  const channelText = await translateText("Channel", lang);
  const channelStatsText = await translateText("Channel Stats", lang);
  const detailsText = await translateText("Details", lang);

  const getButtons = async () => [
    {
      name: "cta_url",
      buttonParamsJson: JSON.stringify({
        display_text: await translateText("🌐 Channel", lang),
        id: "backup channel",
        url: config.GURL
      }),
    },
  ];

  try {
    const randomNjabulourl = getRandomImage();
    const buttons = await getButtons();

    if (!q) {
      return await njabuloai.sendMessage(fanaai, {
        interactiveMessage: {
          image: { url: randomNjabulourl },
          header: `❎ ${noLinkText}`,
          body: { text: `*${exampleText}:* .channel https://whatsapp.com/channel/123456789` },
          buttons: buttons,
          headerType: 1
        }
      }, { quoted: ms });
    }

    const match = q.match(/whatsapp\.com\/channel\/([\w-]+)/);
    if (!match) {
      return await njabuloai.sendMessage(fanaai, {
        interactiveMessage: {
          image: { url: randomNjabulourl },
          header: `⚠️ *${invalidFormatText}*`,
          body: { text: `${makeSureText}:\nhttps://whatsapp.com/channel/xxxxxxxxx` },
          buttons: buttons,
          headerType: 1
        }
      }, { quoted: ms });
    }

    const inviteId = match[1];
    let metadata;

    try {
      metadata = await njabuloai.newsletterMetadata("invite", inviteId);
    } catch (e) {
      return await njabuloai.sendMessage(fanaai, {
        interactiveMessage: {
          image: { url: getRandomImage() },
          header: `❌ ${failedFetchText}`,
          body: { text: `📡 ${channelText}` },
          buttons: buttons,
          headerType: 1
        }
      }, { quoted: ms });
    }

    if (!metadata || !metadata.id) {
      return await njabuloai.sendMessage(fanaai, {
        interactiveMessage: {
          image: { url: getRandomImage() },
          header: `❌ ${notFoundText}`,
          body: { text: `📡 ${channelText}` },
          buttons: buttons,
          headerType: 1
        }
      }, { quoted: ms });
    }

    let imageUrl = getRandomImage();
    if (metadata.preview) imageUrl = `https://pps.whatsapp.net${metadata.preview}`;

    const card1 = {
      header: {
        title: `📊 ${channelStatsText}`,
        hasMediaAttachment: true,
        imageMessage: (await generateWAMessageContent({ image: { url: imageUrl } }, { upload: njabuloai.waUploadToServer })).imageMessage,
      },
      body: {
        text: `🆔 *${idText}:* ${metadata.id}\n` +
              `📌 *${nameText}:* ${metadata.name || unknownText}\n` +
              `👥 *${followersText}:* ${metadata.subscribers?.toLocaleString() || "N/A"}\n` +
              `📅 *${createdOnText}:* ${metadata.creation_time ? new Date(metadata.creation_time * 1000).toLocaleString("en-US") : unknownText}`,
      },
      footer: { text: `📡 ${channelInfoText}` },
      nativeFlowMessage: {
        buttons: [
          {
            name: "cta_copy",
            buttonParamsJson: JSON.stringify({
              display_text: copyIdText,
              copy_code: metadata.id
            })
          },
          {
            name: "cta_copy",
            buttonParamsJson: JSON.stringify({
              display_text: copyLinkText,
              copy_code: `https://whatsapp.com/channel/${inviteId}`
            })
          },
        ],
      },
    };

    const card2 = {
      header: {
        title: `📋 ${detailsText}`,
        hasMediaAttachment: true,
        imageMessage: (await generateWAMessageContent({ image: { url: imageUrl } }, { upload: njabuloai.waUploadToServer })).imageMessage,
      },
      body: {
        text: `🔗 *${linkText}:* https://whatsapp.com/channel/${inviteId}\n` +
              `🆔 *${idText}:* ${metadata.id}\n` +
              `📌 *${nameText}:* ${metadata.name || unknownText}\n` +
              `👥 *${followersText}:* ${metadata.subscribers?.toLocaleString() || "N/A"}`,
      },
      footer: { text: `🌐 ${channelText}` },
      nativeFlowMessage: {
        buttons: [
          {
            name: "cta_url",
            buttonParamsJson: JSON.stringify({
              display_text: await translateText("🌐 Open Channel", lang),
              url: `https://whatsapp.com/channel/${inviteId}`
            })
          },
          {
            name: "cta_copy",
            buttonParamsJson: JSON.stringify({
              display_text: await translateText("📋 Copy Link", lang),
              copy_code: `https://whatsapp.com/channel/${inviteId}`
            })
          },
        ],
      },
    };

    const message = generateWAMessageFromContent(
      fanaai,
      {
        viewOnceMessage: {
          message: {
            messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 },
            interactiveMessage: {
              header: { text: `📡 ${channelInfoText}` },
              body: { text: `*📂 ${channelText}*` },
              footer: { text: "© NJABULO JB" },
              headerType: 1,
              carouselMessage: { cards: [card1, card2] },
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
              vcard: `BEGIN:VCARD\nVERSION:3.0\nN:Njabulo-Jb;BOT;;;\nFN:Njabulo-Jb\nitem1.TEL;waid=26777821911:+26777821911\nitem1.X-ABLabel:Bot\nEND:VCARD`
            }
          }
        }
      }
    );

    await njabuloai.relayMessage(fanaai, message.message, { messageId: message.key.id });

  } catch (error) {
    console.error("❌ Error in .channel plugin:", error);
    const buttons = await getButtons();
    await njabuloai.sendMessage(fanaai, {
      interactiveMessage: {
        image: { url: getRandomImage() },
        header: `⚠️ ${unexpectedErrorText}`,
        body: { text: `❌ ${error.message}` },
        buttons: buttons,
        headerType: 1
      }
    }, { quoted: ms }).catch(() => {});
  }
});
