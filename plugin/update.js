import { emma } from '../lib/handler.js';
import { checkUpdate, applyUpdate, restartBot } from '../lib/bot.js';

let isUpdating = false;

const formatUpdateMsg = (info) => {
  const commits = Array.isArray(info?.commits) ? info.commits : [];
  const count = info?.total ?? commits.length;
  const lines = [
    '*🥂 EMMA - Update Available*',
    '',
    `*CHANGES (${count})*:`
  ];

  commits.forEach((c, i) => {
    const title = c.subject || 'Update';
    const author = c.author || 'unknown';
    const time = c.relTime || 'just now';
    lines.push(`${i + 1}) ${title} - (${author}, ${time})`);
  });

  if (!info?.diverged && count > commits.length) {
    lines.push(`_...and ${count - commits.length} more_`);
  }

  lines.push('', '', 'Run *.update start* to update bot');
  return lines.join('\n');
};

const setText = async (m, sent, text) => {
  if (sent?.key) {
    try {
      await m.edit(sent.key, text);
      return;
    } catch {}
  }
  await m.reply(text);
};

emma(
  {
    cmd: 'update',
    category: 'owner',
    desc: 'Check repo updates or pull and restart bot',
    usage: '.update | .update start',
    owner: true,
    react: '🔄'
  },
  async (m, { sock, args }) => {
    const sub = (args[0] || '').toLowerCase();
    if (sub && sub !== 'check' && sub !== 'start') {
      return m.reply('Usage:\n• .update\n• .update start');
    }

    if (isUpdating) return m.reply('Update already in progress.');

    const sent = await m.reply(sub === 'start' ? 'Checking for updates...' : 'Checking repo for updates...');

    if (sub !== 'start') {
      try {
        const info = await checkUpdate();
        const out = info.upToDate
          ? `Already up to date.\nBranch: \`${info.branch}\` (\`${info.localShort}\`)`
          : formatUpdateMsg(info);
        return await setText(m, sent, out);
      } catch (err) {
        return await setText(m, sent, `Update check failed:\n${err.message}`);
      }
    }

    isUpdating = true;
    try {
      const info = await checkUpdate();
      if (info.upToDate) {
        isUpdating = false;
        return await setText(m, sent, `Already up to date.\nBranch: \`${info.branch}\` (\`${info.localShort}\`)`);
      }

      await setText(m, sent, `Updating \`${info.localShort}\` → \`${info.remoteShort}\`...`);
      const res = await applyUpdate(info);
      const depsNote = res.depsUpdated ? '\nDependencies updated.' : '';
      await setText(m, sent, `Updated to \`${res.remoteShort}\` (${res.branch}).${depsNote}\nRestarting bot...`);
      restartBot(sock);
    } catch (err) {
      isUpdating = false;
      await setText(m, sent, `Update failed:\n${err.message}`);
    }
  }
);
