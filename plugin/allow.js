import  { emma } from '../lib/handler.js';
import {
  getAllowed,
  resolvePlugins,
  allowPlugins,
  unallowPlugins,
  clearAllowed
} from '../lib/chat.js';

emma(
  {
    cmd: 'allow',
    category: 'owner',
    desc: 'Allow plugin(s) in this chat when bot is private',
    usage: '.allow p1;p2 | list | rm p1 | clear',
    owner: true
  },
  async (m, { match, plugins }) => {
    const raw = match.trim();
    const lower = raw.toLowerCase();

    if (!raw || lower === 'list') {
      const list = getAllowed(m);
      return m.reply(list.length ? `*Allowed:*\n${list.map((c) => `• ${c}`).join('\n')}` : 'No allowed plugins in this chat.');
    }

    if (lower === 'clear' || lower === 'reset') {
      const cleared = await clearAllowed(m);
      return m.reply(cleared ? 'Cleared allowed plugins.' : 'No allowed plugins in this chat.');
    }

    const rm = raw.match(/^(rm|del|remove|off)\s+([\s\S]+)$/i);
    if (rm) {
      const { allowed, blocked, missing } = resolvePlugins(rm[2], plugins, true);
      const targets = [...allowed, ...blocked, ...missing];
      if (!targets.length) return m.reply('Usage: .allow rm plugin1;plugin2');
      const { removed, remaining } = await unallowPlugins(m, targets);
      if (!removed.length) return m.reply('Not found in allow list.');
      return m.reply(`Removed: ${removed.join(', ')}${remaining.length ? `\nRemaining: ${remaining.join(', ')}` : ''}`);
    }

    const { allowed, blocked, missing } = resolvePlugins(raw, plugins);
    if (!allowed.length) {
      const msg = [];
      if (blocked.length) msg.push(`Owner-only cannot be allowed: ${blocked.join(', ')}`);
      if (missing.length) msg.push(`Not found: ${missing.join(', ')}`);
      return m.reply(msg.join('\n') || 'Usage: .allow plugin1;plugin2');
    }

    const all = await allowPlugins(m, allowed);
    const out = [`Allowed: ${allowed.join(', ')}`];
    if (all.length > allowed.length) out.push(`All: ${all.join(', ')}`);
    if (blocked.length) out.push(`Skipped owner-only: ${blocked.join(', ')}`);
    if (missing.length) out.push(`Not found: ${missing.join(', ')}`);
    return m.reply(out.join('\n'));
  }
);
