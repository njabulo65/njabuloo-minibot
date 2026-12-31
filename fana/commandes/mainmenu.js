const { fana } = require("../njabulo/fana");
const config = require("../set");
const { generateWAMessageContent, generateWAMessageFromContent } = require('@whiskeysockets/baileys');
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
        console.error('Translation error:', error.message);
        return text;
    }
};

// ========== GET TRANSLATED TEXT ==========
async function getTranslatedText(text) {
    const lang = config.LANGUAGE || "en";
    return await translateText(text, lang);
}

// ========== 1. DOWNLOAD MENU ==========
fana({
  nomCom: "download-menu",
  alias: ["speed", "pong"],
  categorie: "General",
  reaction: "📌",
  use: ".ping",
}, async (fanaai, njabuloai, commandeOptions) => {
  console.log('Command triggered!');
  const { repondre, ms, isIOS } = commandeOptions;
  try {
    const njabulox = [
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg4.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg5.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png"
    ];

    const randomNjabulourl = njabulox[Math.floor(Math.random() * njabulox.length)];
    if (!randomNjabulourl) {
      console.error("Error: No image URL found.");
      repondre(await getTranslatedText("An error occurred: No image URL found."));
      return;
    }

    const start = new Date().getTime();
    await njabuloai.sendPresenceUpdate('composing', fanaai);
    const end = new Date().getTime();
    const responseTime = (end - start) / 1000;

    const menuText = `⏳ ᴅᴏᴡɴʟᴏᴀᴅ
*①* .ᴀᴘᴋ  
*②* .ᴘʟᴀʏsᴛᴏʀᴇ  
*③* .ғᴀᴄᴇʙᴏᴋ  
*④* .ᴛɪᴋᴛᴏᴋ  
*⑤* .ʏᴏᴜᴛᴜʙᴇ  
*⑥* .ʏᴛs  
*⑦* .ᴘʟᴀʏ  
*⑧* .ᴠɪᴅᴇᴏ  
*⑨* .ɪᴍɢ  
*⑩* .ɪᴍᴀɢᴇ  
*⑪* .ʟʏʀɪᴄs  
*⑫* .sʟʏʀɪᴄs  
*⑬* .sʜᴀᴢᴀᴍ  
*⑭* .ᴜʀʟ`;

    if (isIOS) {
      const caption =
`╭───────────⊷
┊▢ *${await getTranslatedText("NAME: Njabulo JB")}*
┌┤

${menuText}

┌┤
╰──────────────⊷⳹

🔗 *${await getTranslatedText("𝗪𝗮 𝗖𝗵𝗮𝗻𝗻𝗲𝗹")}:* ${config.GURL}`;
      await njabuloai.sendMessage(fanaai, { image: { url: randomNjabulourl }, caption }, { quoted: ms });
      return;
    }

    const cards = [
      {     
        header: {
          title: `╭───────────⊷
┊▢ *${await getTranslatedText("NAME: Njabulo JB")}*
┌┤`,
          hasMediaAttachment: true,
          imageMessage: (await generateWAMessageContent({ image: { url: randomNjabulourl } }, { upload: njabuloai.waUploadToServer })).imageMessage,
        },
        body: {
          text: menuText,
        },
        footer: {
          text: ` ┌┤
╰──────────────⊷⳹ `,
        },
        nativeFlowMessage: {
          buttons: [
            {
              name: "cta_url",
              buttonParamsJson: JSON.stringify({
                display_text: await getTranslatedText("𝗪𝗮 𝗖𝗵𝗮𝗻𝗻𝗲𝗹"),
                url: config.GURL
              }),
            },
          ],
        },
      },
    ];

    const message = generateWAMessageFromContent(
      fanaai,
      {
        viewOnceMessage: {
          message: {
            messageContextInfo: {
              deviceListMetadata: {},
              deviceListMetadataVersion: 2,
            },
            interactiveMessage: {
              header: { text: await getTranslatedText(`🔍 System Info`) },
              body: { text: await getTranslatedText(`*ｃｏｍｐｌｅｔｅｄ✘*`) },
              headerType: 1,
              carouselMessage: { cards },
            },
          },
        },
      }, { quoted: {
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
        } });
    await njabuloai.relayMessage(fanaai, message.message, { messageId: message.key.id });
  } catch (e) {
    console.error("Error in menu command:", e);
    repondre(await getTranslatedText(`An error occurred: ${e.message}`));
  }
});

// ========== 2. CONVERSION MENU ==========
fana({
  nomCom: "conversion-menu",
  alias: ["speed", "pong"],
  categorie: "General",
  reaction: "📌",
  use: ".ping",
}, async (fanaai, njabuloai, commandeOptions) => {
  console.log('Command triggered!');
  const { repondre, ms, isIOS } = commandeOptions;
  try {
    const njabulox = [
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg4.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg5.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png"
    ];

    const randomNjabulourl = njabulox[Math.floor(Math.random() * njabulox.length)];
    if (!randomNjabulourl) {
      console.error("Error: No image URL found.");
      repondre(await getTranslatedText("An error occurred: No image URL found."));
      return;
    }

    const start = new Date().getTime();
    await njabuloai.sendPresenceUpdate('composing', fanaai);
    const end = new Date().getTime();
    const responseTime = (end - start) / 1000;

    const menuText = `⚡ ᴄᴏɴᴠᴇʀsɪᴏɴ
*①* .ʙɪʙʟᴇ  
*②* .ғᴀɴᴄʏ  
*③* .sᴛɪᴄᴋᴇʀ  
*④* .sᴛɪᴄᴋᴇʀᴠᴏɪᴄᴇ  
*⑤* .ᴛᴏɪᴍɢ  
*⑥* .ᴏʙғᴜsᴄᴀᴛᴇ`;

    if (isIOS) {
      const caption =
`╭───────────⊷
┊▢ *${await getTranslatedText("NAME: Njabulo JB")}*
┌┤

${menuText}

┌┤
╰──────────────⊷⳹

🔗 *${await getTranslatedText("𝗪𝗮 𝗖𝗵𝗮𝗻𝗻𝗲𝗹")}:* ${config.GURL}`;
      await njabuloai.sendMessage(fanaai, { image: { url: randomNjabulourl }, caption }, { quoted: ms });
      return;
    }

    const cards = [
      {     
        header: {
          title: `╭───────────⊷
┊▢ *${await getTranslatedText("NAME: Njabulo JB")}*
┌┤`,
          hasMediaAttachment: true,
          imageMessage: (await generateWAMessageContent({ image: { url: randomNjabulourl } }, { upload: njabuloai.waUploadToServer })).imageMessage,
        },
        body: {
          text: menuText,
        },
        footer: {
          text: ` ┌┤
╰──────────────⊷⳹ `,
        },
        nativeFlowMessage: {
          buttons: [
            {
              name: "cta_url",
              buttonParamsJson: JSON.stringify({
                display_text: await getTranslatedText("𝗪𝗮 𝗖𝗵𝗮𝗻𝗻𝗲𝗹"),
                url: config.GURL
              }),
            },
          ],
        },
      },
    ];

    const message = generateWAMessageFromContent(
      fanaai,
      {
        viewOnceMessage: {
          message: {
            messageContextInfo: {
              deviceListMetadata: {},
              deviceListMetadataVersion: 2,
            },
            interactiveMessage: {
              header: { text: await getTranslatedText(`🔍 System Info`) },
              body: { text: await getTranslatedText(`*ｃｏｍｐｌｅｔｅｄ✘*`) },
              headerType: 1,
              carouselMessage: { cards },
            },
          },
        },
      }, { quoted: {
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
        } });
    await njabuloai.relayMessage(fanaai, message.message, { messageId: message.key.id });
  } catch (e) {
    console.error("Error in menu command:", e);
    repondre(await getTranslatedText(`An error occurred: ${e.message}`));
  }
});

// ========== 3. GROUP MENU ==========
fana({
  nomCom: "group-menu",
  alias: ["speed", "pong"],
  categorie: "General",
  reaction: "📌",
  use: ".ping",
}, async (fanaai, njabuloai, commandeOptions) => {
  console.log('Command triggered!');
  const { repondre, ms, isIOS } = commandeOptions;
  try {
    const njabulox = [
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg4.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg5.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png"
    ];

    const randomNjabulourl = njabulox[Math.floor(Math.random() * njabulox.length)];
    if (!randomNjabulourl) {
      console.error("Error: No image URL found.");
      repondre(await getTranslatedText("An error occurred: No image URL found."));
      return;
    }

    const start = new Date().getTime();
    await njabuloai.sendPresenceUpdate('composing', fanaai);
    const end = new Date().getTime();
    const responseTime = (end - start) / 1000;

    const menuText = `⛱️ɢʀᴏᴜᴘ
*①* .ᴀɴᴛɪʟɪɴᴋ
*②* .ᴀɴᴛɪʟɪɴᴋᴡᴀʀɴ  
*③* .ᴀɴᴛɪʟɪɴᴋᴅᴇʟᴇᴛᴇ  
*④* .ᴀɴᴛɪʟɪɴᴋʀᴇᴍᴏᴠᴇ  
*⑤* .ᴀɴᴛɪʟɪɴᴋᴏғ  
*⑥* .ʀᴇsᴇᴛᴡᴀʀɴs  
*⑦* .ᴄʟᴏsᴇ  
*⑧* .ᴏᴘᴇɴ  
*⑨* .ʟᴏᴄᴋ  
*⑩* .ᴜɴʟᴏᴄᴋ  
*⑪* .ᴘʀᴏᴍᴏᴛᴇ  
*⑫* .ᴅᴇᴍᴏᴛᴇ  
*⑬* .ɪɴᴠɪᴛᴇ  
*⑭* .ᴡᴇʟᴄᴏᴍᴇ  
*⑮* .ɢᴏᴏᴅʙʏᴇ  
*⑯* .ᴀɴᴛɪᴘʀᴏᴍᴏᴛᴇ  
*⑰* .ᴀɴᴛɪᴅᴇᴍᴏᴛᴇ  
*⑱* .ɢsᴛᴀᴛᴜs  
*⑲* .ᴄʜᴀɴɴᴇʟ-sᴛᴀᴛᴜs`;

    if (isIOS) {
      const caption =
`╭───────────⊷
┊▢ *${await getTranslatedText("NAME: Njabulo JB")}*
┌┤

${menuText}

┌┤
╰──────────────⊷⳹

🔗 *${await getTranslatedText("𝗪𝗮 𝗖𝗵𝗮𝗻𝗻𝗲𝗹")}:* ${config.GURL}`;
      await njabuloai.sendMessage(fanaai, { image: { url: randomNjabulourl }, caption }, { quoted: ms });
      return;
    }

    const cards = [
      {     
        header: {
          title: `╭───────────⊷
┊▢ *${await getTranslatedText("NAME: Njabulo JB")}*
┌┤`,
          hasMediaAttachment: true,
          imageMessage: (await generateWAMessageContent({ image: { url: randomNjabulourl } }, { upload: njabuloai.waUploadToServer })).imageMessage,
        },
        body: {
          text: menuText,
        },
        footer: {
          text: ` ┌┤
╰──────────────⊷⳹ `,
        },
        nativeFlowMessage: {
          buttons: [
            {
              name: "cta_url",
              buttonParamsJson: JSON.stringify({
                display_text: await getTranslatedText("𝗪𝗮 𝗖𝗵𝗮𝗻𝗻𝗲𝗹"),
                url: config.GURL
              }),
            },
          ],
        },
      },
    ];

    const message = generateWAMessageFromContent(
      fanaai,
      {
        viewOnceMessage: {
          message: {
            messageContextInfo: {
              deviceListMetadata: {},
              deviceListMetadataVersion: 2,
            },
            interactiveMessage: {
              header: { text: await getTranslatedText(`🔍 System Info`) },
              body: { text: await getTranslatedText(`*ｃｏｍｐｌｅｔｅｄ✘*`) },
              headerType: 1,
              carouselMessage: { cards },
            },
          },
        },
      }, { quoted: {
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
        } });
    await njabuloai.relayMessage(fanaai, message.message, { messageId: message.key.id });
  } catch (e) {
    console.error("Error in menu command:", e);
    repondre(await getTranslatedText(`An error occurred: ${e.message}`));
  }
});

// ========== 4. SETTING MENU ==========
fana({
  nomCom: "setting-menu",
  alias: ["speed", "pong"],
  categorie: "General",
  reaction: "📌",
  use: ".ping",
}, async (fanaai, njabuloai, commandeOptions) => {
  console.log('Command triggered!');
  const { repondre, ms, isIOS } = commandeOptions;
  try {
    const njabulox = [
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg4.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg5.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png"
    ];

    const randomNjabulourl = njabulox[Math.floor(Math.random() * njabulox.length)];
    if (!randomNjabulourl) {
      console.error("Error: No image URL found.");
      repondre(await getTranslatedText("An error occurred: No image URL found."));
      return;
    }

    const start = new Date().getTime();
    await njabuloai.sendPresenceUpdate('composing', fanaai);
    const end = new Date().getTime();
    const responseTime = (end - start) / 1000;

    const menuText = `📌 _ʜᴇʀᴏᴋᴜ-ᴄʟɪᴇɴᴛ_ 
*①* .sᴛᴀᴛᴜs-ʀᴇᴀᴅ  
*②* .sᴛᴀʀᴛᴍᴇssᴀɢᴇ  
*③* .ᴘᴜʙʟɪᴄᴍᴏᴅᴇ  
*④* .ᴘʀɪᴠᴀᴛᴇᴍᴏᴅᴇ  
*⑤* .ᴀᴜᴛᴏʀᴇᴄᴏʀᴅ  
*⑥* .ᴀᴜᴛᴏᴛʏᴘɪɴɢ  
*⑦* .ᴀʟᴡᴀʏsᴏɴʟɪɴᴇ  
*⑧* .sᴛᴀᴛᴜs-ʟɪᴋᴇ  
*⑨* .sᴇᴛᴛɪɴɢs  
*⑩* .sᴇᴛᴘʀᴇғɪx  
*⑪* .ᴍᴇɴᴜʟɪɴᴋs  
*⑫* .sᴇᴛʟᴀɴɢ  
*⑬* .ᴀɴᴅʀᴏɪᴅ  
*⑭* .ɪᴏs  
*⑮* .ᴘʟᴀᴛғᴏʀᴍ  
*⑯* .ᴜᴘᴅᴀᴛᴇ`;

    if (isIOS) {
      const caption =
`╭───────────⊷
┊▢ *${await getTranslatedText("NAME: Njabulo JB")}*
┌┤

${menuText}

┌┤
╰──────────────⊷⳹

🔗 *${await getTranslatedText("𝗪𝗮 𝗖𝗵𝗮𝗻𝗻𝗲𝗹")}:* ${config.GURL}`;
      await njabuloai.sendMessage(fanaai, { image: { url: randomNjabulourl }, caption }, { quoted: ms });
      return;
    }

    const cards = [
      {     
        header: {
          title: `╭───────────⊷
┊▢ *${await getTranslatedText("NAME: Njabulo JB")}*
┌┤`,
          hasMediaAttachment: true,
          imageMessage: (await generateWAMessageContent({ image: { url: randomNjabulourl } }, { upload: njabuloai.waUploadToServer })).imageMessage,
        },
        body: {
          text: menuText,
        },
        footer: {
          text: ` ┌┤
╰──────────────⊷⳹ `,
        },
        nativeFlowMessage: {
          buttons: [
            {
              name: "cta_url",
              buttonParamsJson: JSON.stringify({
                display_text: await getTranslatedText("𝗪𝗮 𝗖𝗵𝗮𝗻𝗻𝗲𝗹"),
                url: config.GURL
              }),
            },
          ],
        },
      },
    ];

    const message = generateWAMessageFromContent(
      fanaai,
      {
        viewOnceMessage: {
          message: {
            messageContextInfo: {
              deviceListMetadata: {},
              deviceListMetadataVersion: 2,
            },
            interactiveMessage: {
              header: { text: await getTranslatedText(`🔍 System Info`) },
              body: { text: await getTranslatedText(`*ｃｏｍｐｌｅｔｅｄ✘*`) },
              headerType: 1,
              carouselMessage: { cards },
            },
          },
        },
      }, { quoted: {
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
        } });
    await njabuloai.relayMessage(fanaai, message.message, { messageId: message.key.id });
  } catch (e) {
    console.error("Error in menu command:", e);
    repondre(await getTranslatedText(`An error occurred: ${e.message}`));
  }
});

// ========== 5. AI MENU ==========
fana({
  nomCom: "ai-menu",
  alias: ["speed", "pong"],
  categorie: "General",
  reaction: "📌",
  use: ".ping",
}, async (fanaai, njabuloai, commandeOptions) => {
  console.log('Command triggered!');
  const { repondre, ms, isIOS } = commandeOptions;
  try {
    const njabulox = [
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg4.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg5.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png"
    ];

    const randomNjabulourl = njabulox[Math.floor(Math.random() * njabulox.length)];
    if (!randomNjabulourl) {
      console.error("Error: No image URL found.");
      repondre(await getTranslatedText("An error occurred: No image URL found."));
      return;
    }

    const start = new Date().getTime();
    await njabuloai.sendPresenceUpdate('composing', fanaai);
    const end = new Date().getTime();
    const responseTime = (end - start) / 1000;

    const menuText = `🤖 *ᴀɪ*
*①* .ɴᴊᴀʙᴜʟᴏᴀɪ
*②* .ᴀᴄᴇᴅᴀᴛᴀ
*③* .ɢᴘᴛ
*④* .ᴍᴇᴛᴀ
*⑤* .ɢᴏᴏɢʟᴇ
*⑥* .ᴅᴇᴇᴘ
*⑦* .ɪᴍᴀɢɪɴᴇ
*⑧* .ɪᴍɢᴇᴅɪᴛ`;

    if (isIOS) {
      const caption =
`╭───────────⊷
┊▢ *${await getTranslatedText("NAME: Njabulo JB")}*
┌┤

${menuText}

┌┤
╰──────────────⊷⳹

🔗 *${await getTranslatedText("𝗪𝗮 𝗖𝗵𝗮𝗻𝗻𝗲𝗹")}:* ${config.GURL}`;
      await njabuloai.sendMessage(fanaai, { image: { url: randomNjabulourl }, caption }, { quoted: ms });
      return;
    }

    const cards = [
      {     
        header: {
          title: `╭───────────⊷
┊▢ *${await getTranslatedText("NAME: Njabulo JB")}*
┌┤`,
          hasMediaAttachment: true,
          imageMessage: (await generateWAMessageContent({ image: { url: randomNjabulourl } }, { upload: njabuloai.waUploadToServer })).imageMessage,
        },
        body: {
          text: menuText,
        },
        footer: {
          text: ` ┌┤
╰──────────────⊷⳹ `,
        },
        nativeFlowMessage: {
          buttons: [
            {
              name: "cta_url",
              buttonParamsJson: JSON.stringify({
                display_text: await getTranslatedText("𝗪𝗮 𝗖𝗵𝗮𝗻𝗻𝗲𝗹"),
                url: config.GURL
              }),
            },
          ],
        },
      },
    ];

    const message = generateWAMessageFromContent(
      fanaai,
      {
        viewOnceMessage: {
          message: {
            messageContextInfo: {
              deviceListMetadata: {},
              deviceListMetadataVersion: 2,
            },
            interactiveMessage: {
              header: { text: await getTranslatedText(`🔍 System Info`) },
              body: { text: await getTranslatedText(`*ｃｏｍｐｌｅｔｅｄ✘*`) },
              headerType: 1,
              carouselMessage: { cards },
            },
          },
        },
      }, { quoted: {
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
        } });
    await njabuloai.relayMessage(fanaai, message.message, { messageId: message.key.id });
  } catch (e) {
    console.error("Error in menu command:", e);
    repondre(await getTranslatedText(`An error occurred: ${e.message}`));
  }
});

// ========== 6. GENERAL MENU ==========
fana({
  nomCom: "general-menu",
  alias: ["speed", "pong"],
  categorie: "General",
  reaction: "📌",
  use: ".ping",
}, async (fanaai, njabuloai, commandeOptions) => {
  console.log('Command triggered!');
  const { repondre, ms, isIOS } = commandeOptions;
  try {
    const njabulox = [
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg2.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg3.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg4.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg5.png",
      "https://raw.githubusercontent.com/NjabuloJf/njabulo-data/main/njabuloimg/njabuloimg.png"
    ];

    const randomNjabulourl = njabulox[Math.floor(Math.random() * njabulox.length)];
    if (!randomNjabulourl) {
      console.error("Error: No image URL found.");
      repondre(await getTranslatedText("An error occurred: No image URL found."));
      return;
    }

    const start = new Date().getTime();
    await njabuloai.sendPresenceUpdate('composing', fanaai);
    const end = new Date().getTime();
    const responseTime = (end - start) / 1000;

    const menuText = `🎉 ɢᴇɴᴇʀᴀʟ
*①* .ᴘɪɴɢ  
*②* .ᴀʟɪᴠᴇ  
*③* .ᴜᴘᴛɪᴍᴇ  
*④* .ᴘʀᴏғɪʟᴇ  
*⑤* .ᴏᴡɴᴇʀ  
*⑥* .ʀᴇᴘᴏ  
*⑦* .ᴘᴀɪʀ  
*⑧* .ᴠᴠ  
*⑨* .ɴᴇᴡsʟᴇᴛᴛᴇʀ  
*⑩* .ᴜʀʟ  
*⑪* .ᴏʙғᴜsᴄᴀᴛᴇ`;

    if (isIOS) {
      const caption =
`╭───────────⊷
┊▢ *${await getTranslatedText("NAME: Njabulo JB")}*
┌┤

${menuText}

┌┤
╰──────────────⊷⳹

🔗 *${await getTranslatedText("𝗪𝗮 𝗖𝗵𝗮𝗻𝗻𝗲𝗹")}:* ${config.GURL}`;
      await njabuloai.sendMessage(fanaai, { image: { url: randomNjabulourl }, caption }, { quoted: ms });
      return;
    }

    const cards = [
      {     
        header: {
          title: `╭───────────⊷
┊▢ *${await getTranslatedText("NAME: Njabulo JB")}*
┌┤`,
          hasMediaAttachment: true,
          imageMessage: (await generateWAMessageContent({ image: { url: randomNjabulourl } }, { upload: njabuloai.waUploadToServer })).imageMessage,
        },
        body: {
          text: menuText,
        },
        footer: {
          text: ` ┌┤
╰──────────────⊷⳹ `,
        },
        nativeFlowMessage: {
          buttons: [
            {
              name: "cta_url",
              buttonParamsJson: JSON.stringify({
                display_text: await getTranslatedText("𝗪𝗮 𝗖𝗵𝗮𝗻𝗻𝗲𝗹"),
                url: config.GURL
              }),
            },
          ],
        },
      },
    ];

    const message = generateWAMessageFromContent(
      fanaai,
      {
        viewOnceMessage: {
          message: {
            messageContextInfo: {
              deviceListMetadata: {},
              deviceListMetadataVersion: 2,
            },
            interactiveMessage: {
              header: { text: await getTranslatedText(`🔍 System Info`) },
              body: { text: await getTranslatedText(`*ｃｏｍｐｌｅｔｅｄ✘*`) },
              headerType: 1,
              carouselMessage: { cards },
            },
          },
        },
      }, { quoted: {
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
        } });
    await njabuloai.relayMessage(fanaai, message.message, { messageId: message.key.id });
  } catch (e) {
    console.error("Error in menu command:", e);
    repondre(await getTranslatedText(`An error occurred: ${e.message}`));
  }
}); 
