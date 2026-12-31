import { emma } from '../lib/handler.js';
import { reactSticker } from '../lib/sticker.js';

emma(
  {
    cmd: 'sr',
    category: 'tools',
    desc: 'React to a message with a sticker from a URL or replied media',
    usage: '.sr <url>'
  },
  async (m, { sock, match }) => {
    const input = String(match || '').trim().split(/\s+/)[0] || '';
    if (input && !/^https?:\/\/\S+$/i.test(input)) {
      return m.reply('Usage: .sr <url> (reply to a message to react to it)');
    }

    try {
      const res = await reactSticker(sock || m.sock, m, input);
      if (!res) {
        return m.reply('Pass an image, video, GIF, or WebP URL, or reply to media with .sr');
      }
      await m.reply(`Sticker reaction sent (${res.mode}).`);
    } catch (err) {
      await m.reply(`Error: ${err?.message || err}`);
    }
  }
);
