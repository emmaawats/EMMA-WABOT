import { emma } from '../lib/handler.js';
import { mediaToCatbox } from '../lib/media.js';

emma(
  {
    cmd: 'url',
    category: 'tools',
    desc: 'Upload replied image, video, audio, or sticker to Catbox',
    usage: '.url (reply to media)'
  },
  async (m) => {
    try {
      const { url } = await mediaToCatbox(m, {
        types: ['image', 'video', 'audio', 'sticker']
      });
      await m.reply(url);
    } catch (err) {
      await m.reply(err?.message || 'Failed to upload media to Catbox.');
    }
  }
);
