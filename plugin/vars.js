import { emma, setMode } from '../lib/handler.js';
import {
  getAllVars,
  setVar,
  delVar,
  formatVarValue,
  parseVarPair
} from '../lib/render.js';

const ownerCmd = (cmd, desc, usage, run) =>
  emma({ cmd, category: 'owner', desc, usage, owner: true }, run);

const resolveKey = (raw) => {
  const key = String(raw || '').trim();
  if (!key) return '';
  if (Object.prototype.hasOwnProperty.call(process.env, key)) return key;
  const match = Object.keys(process.env).find((k) => k.toLowerCase() === key.toLowerCase());
  return match || key.toUpperCase();
};

const formatTarget = (res) =>
  res.source === 'render' ? `Render (${res.serviceName})` : '.env';

const addDeployLine = (lines, res) => {
  if (res.source === 'render') {
    lines.push(res.deployed ? 'Redeploy triggered on Render.' : `Redeploy failed: ${res.deployError}`);
  }
};

ownerCmd('setvar', 'Add or update an environment variable', '.setvar KEY:VALUE', async (m, { match }) => {
  const pair = parseVarPair(match);
  if (!pair || !pair.key) {
    return m.reply('Usage: .setvar KEY:VALUE');
  }
  if (!pair.value) {
    const key = resolveKey(pair.key);
    return m.reply(`Value cannot be empty. Use .delvar ${key} to remove it.`);
  }

  try {
    const res = await setVar(resolveKey(pair.key), pair.value);
    if (res.key === 'MODE' && typeof setMode === 'function') {
      setMode(res.value.toLowerCase());
    }

    const lines = [
      `Set *${res.key}* = \`${formatVarValue(res.key, res.value)}\``,
      `Source: ${formatTarget(res)}`
    ];
    if (res.key === 'PREFIX' && res.value.toLowerCase() === 'null') {
      lines.push('Prefix disabled (no prefix).');
    }
    addDeployLine(lines, res);
    await m.reply(lines.join('\n'));
  } catch (err) {
    await m.reply(`Error: ${err?.message || err}`);
  }
});

ownerCmd('delvar', 'Delete an environment variable', '.delvar KEY', async (m, { match }) => {
  const rawKey = String(match || '').trim().split(/\s+/)[0] || '';
  if (!rawKey) {
    return m.reply('Usage: .delvar KEY');
  }

  try {
    const res = await delVar(resolveKey(rawKey));
    if (!res.deleted) {
      return m.reply(`Variable not found: *${res.key}*`);
    }
    if (res.key === 'MODE' && typeof setMode === 'function') {
      setMode('public');
    }

    const lines = [
      `Deleted *${res.key}*`,
      `Source: ${formatTarget(res)}`
    ];
    if (res.key === 'PREFIX') {
      lines.push('Prefix disabled (no prefix).');
    }
    addDeployLine(lines, res);
    await m.reply(lines.join('\n'));
  } catch (err) {
    await m.reply(`Error: ${err?.message || err}`);
  }
});

ownerCmd('allvar', 'List all environment variables', '.allvar', async (m) => {
  try {
    const data = await getAllVars();
    if (!data.vars.length) return m.reply('No variables found.');

    const header = data.source === 'render'
      ? `*ALL VARS* - Render (${data.serviceName})`
      : '*ALL VARS* - .env';
    const lines = data.vars.map((v) => `• *${v.key}*: \`${formatVarValue(v.key, v.value)}\``);
    await m.reply(`${header}\n\n${lines.join('\n')}`);
  } catch (err) {
    await m.reply(`Error: ${err?.message || err}`);
  }
});
