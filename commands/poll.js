module.exports = {
  name: 'poll',
  description: 'Create a poll: .poll Question | Option 1 | Option 2',
  execute: async (socket, msg) => {
    const chat = msg.key.remoteJid;
    const text = msg.message?.conversation || msg.message?.extendedTextMessage?.text || '';
    const [name, ...values] = text.replace(/^\S+\s*/, '').split('|').map((s) => s.trim()).filter(Boolean);
    if (values.length < 2 || values.length > 12) {
      return socket.sendMessage(chat, { text: 'Use: .poll Question | Option 1 | Option 2' }, { quoted: msg });
    }
    await socket.sendMessage(chat, { poll: { name, values, selectableCount: 1 } });
  },
};
