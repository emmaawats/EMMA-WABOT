import fs from 'node:fs'; 
import path from 'node:path';
import { emma, getPluginDir, loadPluginFile, unloadPluginFile } from '../lib/handler.js';
import { initDb, getDbType, getData, postData, deleteData } from '../lib/db.js';

const COLLECTION = 'plugins';
const CORE_FILE = 'plugin.js';

const slugHash = (name = '') =>
  String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const sanitizeBase = (rawName, fallback) => {
  const base = path.basename(String(rawName || ''))
    .replace(/\.js$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .replace(/^_+|_+$/g, '');
  return base || fallback;
};

const extractGistId = (parts) => {
  if (!parts.length) return '';
  const candidate = parts.length === 1 || parts[1] === 'raw' ? parts[0] : parts[1];
  return /^[a-f0-9]+$/i.test(candidate) ? candidate : '';
};

const fetchGistFiles = async (rawUrl) => {
  let u;
  try {
    u = new URL(rawUrl);
  } catch {
    throw new Error('Provide a valid GitHub Gist URL.');
  }

  if (u.hostname === 'gist.githubusercontent.com') {
    const res = await fetch(rawUrl, {
      headers: { 'User-Agent': 'emma-bot' },
      signal: AbortSignal.timeout(20000)
    });
    if (!res.ok) throw new Error(`Gist fetch error (HTTP ${res.status}).`);
    const code = await res.text();
    const parts = u.pathname.split('/').filter(Boolean);
    const last = parts[parts.length - 1] || '';
    const gistId = parts[1] || String(Date.now());
    const name = sanitizeBase(last === 'raw' ? '' : last, `gist_${gistId.slice(0, 8)}`);
    return [{ name, filename: `${name}.js`, code, rawUrl }];
  }

  if (u.hostname !== 'gist.github.com') {
    throw new Error('Provide a valid GitHub Gist URL.');
  }

  const parts = u.pathname.split('/').filter(Boolean);
  const gistId = extractGistId(parts);
  if (!gistId) throw new Error('Could not find Gist ID in URL.');

  const res = await fetch(`https://api.github.com/gists/${gistId}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'emma-bot'
    },
    signal: AbortSignal.timeout(20000)
  });
  if (!res.ok) throw new Error(`Gist API error (HTTP ${res.status}).`);

  const data = await res.json();
  const allFiles = Object.values(data?.files || {}).filter(Boolean);
  if (!allFiles.length) throw new Error('No files found in this gist.');

  const hashFile = u.hash.startsWith('#file-') ? u.hash.slice(6).toLowerCase() : '';
  let picked = hashFile
    ? allFiles.filter((f) => slugHash(f.filename) === hashFile)
    : allFiles.filter((f) => String(f.filename || '').toLowerCase().endsWith('.js'));

  if (!picked.length && allFiles.length === 1) {
    picked = [allFiles[0]];
  }
  if (!picked.length) {
    throw new Error('No .js plugin file found in this gist.');
  }

  const results = [];
  for (const file of picked) {
    let code = '';
    if (!file.truncated && typeof file.content === 'string') {
      code = file.content;
    } else if (file.raw_url) {
      const rawRes = await fetch(file.raw_url, {
        headers: { 'User-Agent': 'emma-bot' },
        signal: AbortSignal.timeout(20000)
      });
      if (!rawRes.ok) throw new Error(`Failed reading ${file.filename} (HTTP ${rawRes.status}).`);
      code = await rawRes.text();
    }
    const name = sanitizeBase(file.filename, `gist_${gistId.slice(0, 8)}`);
    results.push({
      name,
      filename: `${name}.js`,
      code,
      rawUrl: file.raw_url || rawUrl
    });
  }
  return results;
};

emma(
  {
    cmd: 'plugin',
    category: 'owner',
    desc: 'Install plugins from a GitHub Gist URL or list installed plugins',
    usage: '.plugin <gist_url> | .plugin list',
    owner: true
  },
  async (m, { match, plugins }) => {
    const raw = match.trim();
    if (!raw) {
      return m.reply('Usage:\n• .plugin <gist_url>\n• .plugin list\n• .rm <plugin_name>');
    }

    if (raw.toLowerCase() === 'list') {
      let saved = [];
      let dbErr = '';
      try {
        saved = await getData(COLLECTION);
      } catch (err) {
        dbErr = err?.message || String(err);
      }

      const extLines = saved.map((item) => {
        const val = item?.value || {};
        const name = val.name || item.key;
        const filename = val.filename || `${item.key}.js`;
        const liveCmds = [...plugins.values()]
          .filter((p) => p.file === filename)
          .map((p) => p.cmd);
        const cmds = liveCmds.length ? liveCmds : (Array.isArray(val.commands) ? val.commands : []);
        return `• ${name}${cmds.length ? ` (${cmds.join(', ')})` : ''}`;
      });

      const sections = [`*PLUGINS* (${getDbType()})`];
      if (dbErr) {
        sections.push(`DB Error: ${dbErr}`);
      } else {
        sections.push(extLines.length ? extLines.join('\n') : 'No installed plugins.');
      }

      return m.reply(sections.join('\n'));
    }

    try {
      const dbType = await initDb();
      const files = await fetchGistFiles(raw);
      const pluginDir = getPluginDir();

      if (files.some((f) => f.filename === CORE_FILE)) {
        return m.reply(`Cannot overwrite core ${CORE_FILE}.`);
      }

      const installed = [];
      for (const file of files) {
        if (!file.code.trim()) {
          throw new Error(`${file.filename} is empty.`);
        }

        const dest = path.join(pluginDir, file.filename);
        const prevCode = fs.existsSync(dest) ? fs.readFileSync(dest, 'utf8') : null;
        fs.writeFileSync(dest, file.code, 'utf8');

        let commands;
        try {
          commands = await loadPluginFile(dest, true);
        } catch (err) {
          if (prevCode !== null) {
            fs.writeFileSync(dest, prevCode, 'utf8');
          } else {
            fs.rmSync(dest, { force: true });
          }
          throw new Error(`Failed loading ${file.filename}: ${err?.message || err}`);
        }

        try {
          await postData(COLLECTION, file.name, {
            name: file.name,
            filename: file.filename,
            url: raw,
            rawUrl: file.rawUrl,
            commands,
            code: file.code,
            updatedAt: Date.now()
          });
        } catch (err) {
          if (prevCode !== null) {
            fs.writeFileSync(dest, prevCode, 'utf8');
            await loadPluginFile(dest, true).catch(() => {});
          } else {
            fs.rmSync(dest, { force: true });
            unloadPluginFile(file.filename);
          }
          throw new Error(`DB save error: ${err?.message || err}`);
        }

        installed.push(`• *${file.name}* (${commands.length ? commands.join(', ') : 'no commands'})`);
      }

      await m.reply(`Installed to *${dbType}*:\n${installed.join('\n')}`);
    } catch (err) {
      await m.reply(err?.message || 'Failed to install plugin.');
    }
  }
);

emma(
  {
    cmd: 'rm',
    category: 'owner',
    desc: 'Delete an installed or local plugin',
    usage: '.rm <plugin_name>',
    owner: true
  },
  async (m, { match, plugins }) => {
    const raw = match.trim();
    if (!raw) return m.reply('Usage: .rm <plugin_name>');
    if (raw.includes('/') || raw.includes('\\') || raw.includes('..')) {
      return m.reply('Invalid plugin name.');
    }

    const lower = raw.toLowerCase();
    const clean = lower.replace(/\.js$/i, '');
    const pluginDir = getPluginDir();

    let saved = [];
    let dbAccessible = true;
    try {
      saved = await getData(COLLECTION);
    } catch {
      dbAccessible = false;
    }

    const dbItem = saved.find((item) => {
      const val = item?.value || {};
      const key = String(item?.key || '').toLowerCase();
      const fname = String(val.filename || `${key}.js`).toLowerCase();
      const cmds = Array.isArray(val.commands) ? val.commands.map((c) => String(c).toLowerCase()) : [];
      return key === clean || fname === `${clean}.js` || cmds.includes(lower);
    });

    let filename = dbItem?.value?.filename || (dbItem?.key ? `${dbItem.key}.js` : '');
    if (!filename) {
      const loaded = plugins.get(lower);
      if (loaded?.file) filename = loaded.file;
    }
    if (!filename && fs.existsSync(path.join(pluginDir, `${clean}.js`))) {
      filename = `${clean}.js`;
    }

    if (!filename) {
      return m.reply(`Plugin not found: ${raw}`);
    }
    filename = path.basename(filename);
    if (filename === CORE_FILE) {
      return m.reply(`Cannot remove core ${CORE_FILE}.`);
    }

    let removedFromDb = false;
    if (dbItem && dbAccessible) {
      try {
        removedFromDb = await deleteData(COLLECTION, dbItem.key);
      } catch (err) {
        return m.reply(`DB delete error: ${err?.message || err}`);
      }
    }

    const removedCmds = unloadPluginFile(filename);
    const filePath = path.join(pluginDir, filename);
    if (fs.existsSync(filePath)) {
      fs.rmSync(filePath, { force: true });
    }

    const label = dbItem?.value?.name || filename.replace(/\.js$/i, '');
    const cmdInfo = removedCmds.length ? `\nCommands: ${removedCmds.join(', ')}` : '';
    const sourceInfo = removedFromDb ? `DB: ${getDbType()}` : 'local';
    await m.reply(`Removed *${label}* (${sourceInfo})${cmdInfo}`);
  }
);
