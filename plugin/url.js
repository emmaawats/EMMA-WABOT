import { mediaToCatbox } from '../lib/media.js';

export default {
  cmd: 'url',
  category: 'tools',
  run: async ({ m }) => {
    try {
      const { url } = await mediaToCatbox(m, {
        types: ['image', 'video', 'audio']
      });
      await m.reply(url);
    } catch (err) {
      await m.reply(err?.message || 'Failed to upload media to Catbox.');
    }
  }
};
