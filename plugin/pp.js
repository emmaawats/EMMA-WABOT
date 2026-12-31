import { getImageBuffer, setFullPP } from '../lib/bot.js';

const GROUP_FLAGS = new Set(['-g', '--group', 'group', 'gpp']);

const toTokens = (raw) => {
  if (Array.isArray(raw)) return raw.map((v) => String(v || '').trim()).filter(Boolean);
  if (typeof raw === 'string') return raw.trim().split(/\s+/).filter(Boolean);
  return [];
};

const isGroupJid = (val = '') =>
  /^\d+(?:-\d+)?@g\.us$/i.test(val) || /^\d{5,}-\d+$/.test(val);

const isHttpUrl = (val = '') => /^https?:\/\/\S+$/i.test(val);

export default {
  cmd: 'pp',
  category: 'owner',
  run: async ({ sock, m, args, text }) => {
    const tokens = toTokens(Array.isArray(args) && args.length ? args : (text || args));
    let isGroupMode = false;
    let explicitGroup = '';
    let url = '';

    for (const token of tokens) {
      const lower = token.toLowerCase();
      if (GROUP_FLAGS.has(lower)) {
        isGroupMode = true;
      } else if (!url && isHttpUrl(token)) {
        url = token;
      } else if (!explicitGroup && isGroupJid(token)) {
        explicitGroup = lower.endsWith('@g.us') ? lower : `${lower}@g.us`;
        isGroupMode = true;
      }
    }

    let target = '';
    if (isGroupMode) {
      if (explicitGroup) {
        target = explicitGroup;
      } else if (m.isGroup || String(m.jid || '').endsWith('@g.us')) {
        target = m.jid;
      } else {
        return await m.reply('Run .gpp or .pp -g inside a group, or pass a group JID.');
      }
    }

    try {
      const source = url || (await getImageBuffer(sock, m));
      if (!source) {
        return await m.reply(
          isGroupMode
            ? 'Reply to an image, send an image with .gpp or .pp -g, or pass an image URL.'
            : 'Reply to an image, send an image with .pp, or pass an image URL.'
        );
      }

      const info = await setFullPP(sock, source, isGroupMode ? { target, group: true } : undefined);
      const label = info.isGroup ? 'Group icon' : 'Profile picture';
      await m.reply(`${label} updated (${info.width}x${info.height}).`);
    } catch (err) {
      const code = Number(err?.data);
      if (isGroupMode && (code === 401 || code === 403)) {
        return await m.reply('Failed to update group icon: admin permission required.');
      }
      if (isGroupMode && code === 404) {
        return await m.reply('Failed to update group icon: group not found or bot is not a member.');
      }
      const msg = err?.cause?.code || err?.cause?.message || err?.message || 'Failed to update image.';
      const status = err?.data ? ` (${err.data})` : '';
      const label = isGroupMode ? 'group icon' : 'profile picture';
      await m.reply(`Failed to update ${label}: ${msg}${status}`);
    }
  }
};
