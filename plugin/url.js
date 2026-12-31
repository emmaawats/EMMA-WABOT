import { mediaToCatbox } from '../lib/media.js';

export default {
  cmd: 'url',
  category: 'tools',
  run: async ({ m }) => {
    try {
      const { url } = await mediaToCatbox(m, {
        types: ['image', 'video', 'audio', 'sticker']
      });
      await m.reply(url);
    } catch (err) {
      const reason =
        err?.cause?.code || err?.cause?.message || err?.message || 'Failed to upload media to Catbox.';
      await m.reply(reason);
    }
  }
};
