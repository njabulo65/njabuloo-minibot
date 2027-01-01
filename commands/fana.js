// Runs fana-md commands inside the minibot.
const fs = require('fs');
const path = require('path');
const conf = require('../fana/set');
const { cm } = require('../fana/njabulo/fana');

const dir = path.join(__dirname, '../fana/commandes');
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.js'))) {
  try { require(path.join(dir, file)); } catch (e) { console.log(`fana ${file} skipped: ${e.message}`); }
}

// The minibot's own commands win when two have the same name.
const taken = new Set(['fanamenu', 'poll']);
for (const file of fs.readdirSync(__dirname)) {
  if (!file.endsWith('.js') || file === 'fana.js' || file === 'pair.js') continue;
  try { [].concat(require(path.join(__dirname, file))).forEach((c) => [c.name, ...(c.aliases || [])].forEach((n) => taken.add(n))); } catch {}
}

async function run(cmd, socket, msg, args) {
  const chat = msg.key.remoteJid;
  const isGroup = chat.endsWith('@g.us');
  const bare = (jid = '') => jid.split('@')[0].split(':')[0];
  const sender = msg.key.fromMe ? socket.user.id : msg.key.participant || chat;
  const info = isGroup ? await socket.groupMetadata(chat).catch(() => null) : null;
  const admins = (info?.participants || []).filter((p) => p.admin).map((p) => bare(p.id));
  const context = msg.message?.extendedTextMessage?.contextInfo;
  await socket.sendMessage(chat, { react: { text: cmd.reaction, key: msg.key } }).catch(() => {});
  await cmd.fonction(chat, socket, {
    ms: msg,
    arg: args,
    repondre: (text) => socket.sendMessage(chat, { text }, { quoted: msg }),
    prefixe: conf.PREFIXE,
    superUser: msg.key.fromMe === true,
    verifGroupe: isGroup,
    infosGroupe: info,
    verifAdmin: admins.includes(bare(sender)),
    auteurMessage: sender,
    nomAuteurMessage: msg.pushName || '',
    idBot: bare(socket.user.id) + '@s.whatsapp.net',
    msgRepondu: context?.quotedMessage,
    auteurMsgRepondu: context?.participant,
  });
}

const commands = cm
  .filter((c) => c.nomCom && !taken.has(c.nomCom))
  .map((c) => ({
    name: c.nomCom,
    aliases: (c.aliases || []).filter((a) => !taken.has(a)),
    execute: (socket, msg, args) => run(c, socket, msg, args),
  }));

commands.push({
  name: 'fanamenu',
  aliases: ['ollmenu', 'help'],
  execute: (socket, msg) => socket.sendMessage(msg.key.remoteJid,
    { text: '*Fana commands*\n' + commands.map((c) => '.' + c.name).join('\n') }, { quoted: msg }),
});
module.exports = commands;
