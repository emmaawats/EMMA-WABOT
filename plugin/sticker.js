import { emma } from '../lib/handler.js';
import { createSticker } from '../lib/sticker.js';

emma(
  {
    cmd: 'sticker',
    category: 'converter',
    desc: 'Convert image, video, or GIF to sticker',
    usage: '.sticker',
    react: '⏳'
  },
  async (m, { sock }) => {
    const sticker = await createSticker(m, { pack: 'EMMA', author: 'Emma' });
    if (!sticker) {
      await m.react('❌');
      return m.reply('Reply to an image, video, or GIF with .sticker');
    }
    await sock.sendMessage(m.jid, { sticker }, { quoted: m.msg });
    await m.react('✅');
  }
);
