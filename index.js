import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestWaWebVersion,
  fetchLatestBaileysVersion
} from '@whiskeysockets/baileys';
import pino from 'pino';
import { loadPlugins, handleMessage, getMode, toBool, getPluginDir } from './lib/handler.js';
import { loadSession } from './lib/session.js';
import { initDb, getDbType, getData } from './lib/db.js';

const require = createRequire(import.meta.url);
let baileysVersion = 'unknown';
try {
  baileysVersion = require('@whiskeysockets/baileys/package.json').version;
} catch {}

const SESSION_DIR = './session';
let retryCount = 0;
const MAX_RETRIES = 5;
let hasNotifiedStart = false;
let cachedWaVersion = null;
let cachedWaVersionAt = 0;
let presenceTimer = null;

const getBackoffMs = (attempt) => {
  const base = Math.min(5000 * Math.pow(2, attempt), 60000);
  const jitter = Math.floor(Math.random() * 2000);
  return base + jitter;
};

const clearSessionDir = () => {
  try {
    fs.rmSync(SESSION_DIR, { recursive: true, force: true });
  } catch {}
};

const stopPresenceTimer = () => {
  if (presenceTimer) {
    clearInterval(presenceTimer);
    presenceTimer = null;
  }
};

const startServer = () => {
  const port = Number(process.env.PORT);
  if (!Number.isFinite(port) || port <= 0) return;

  const server = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('OK');
  });
  server.on('error', (err) => {
    console.log('HTTP server error:', err?.message || err);
  });
  server.listen(port, '0.0.0.0', () => {
    console.log(`HTTP server listening on :${port}`);
  });
};

const syncPluginsFromDb = async () => {
  try {
    await initDb();
    const saved = await getData('plugins');
    const pluginDir = getPluginDir();
    let synced = 0;

    for (const item of saved) {
      const file = item?.value?.filename || (item?.key ? `${item.key}.js` : '');
      const code = item?.value?.code;
      if (!file || typeof code !== 'string') continue;
      const safeName = path.basename(file);
      if (safeName === 'plugin.js') continue;
      const dest = path.join(pluginDir, safeName);
      if (!fs.existsSync(dest) || fs.readFileSync(dest, 'utf8') !== code) {
        fs.writeFileSync(dest, code, 'utf8');
        synced++;
      }
    }

    console.log(`DB ready (${getDbType()}), synced ${synced}/${saved.length} plugin(s)`);
  } catch (err) {
    console.log('DB sync skipped:', err?.message || err);
  }
};

const getWaVersion = async () => {
  if (cachedWaVersion && Date.now() - cachedWaVersionAt < 3600000) {
    return cachedWaVersion;
  }

  const wa = await fetchLatestWaWebVersion().catch(() => null);
  if (wa?.isLatest && wa?.version) {
    cachedWaVersion = wa.version;
    cachedWaVersionAt = Date.now();
    return cachedWaVersion;
  }

  const fallback = await fetchLatestBaileysVersion().catch(() => null);
  if (fallback?.isLatest && fallback?.version) {
    cachedWaVersion = fallback.version;
    cachedWaVersionAt = Date.now();
    return cachedWaVersion;
  }

  return cachedWaVersion || wa?.version || fallback?.version;
};

const startBot = async () => {
  const { state, saveCreds } = await useMultiFileAuthState(SESSION_DIR);

  if (!state.creds.registered || !(state.creds.noiseKey?.private instanceof Uint8Array)) {
    console.log('No valid session found. Set SESSION_ID in .env or run: node pair.js');
    clearSessionDir();
    process.exit(1);
  }

  const version = await getWaVersion();
  const alwaysOnline = toBool(process.env.ALWAYS_ONLINE, false);

  const sock = makeWASocket({
    ...(version ? { version } : {}),
    logger: pino({ level: 'error' }),
    browser: ['Ubuntu', 'Chrome', '20.0.04'],
    markOnlineOnConnect: alwaysOnline,
    syncFullHistory: false,
    auth: state
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async ({ connection, lastDisconnect, loginFailure }) => {
    if (loginFailure) {
      console.log(
        `Login failure: kind=${loginFailure.kind || 'unknown'} reason=${loginFailure.reason ?? 'unknown'} msg=${loginFailure.message || ''}${loginFailure.expiresAt ? ` expiresAt=${loginFailure.expiresAt}` : ''}`
      );
    }

    if (connection === 'close') {
      stopPresenceTimer();
      const err = lastDisconnect?.error;
      const statusCode = err?.output?.statusCode;
      const errMsg = err?.message || 'unknown';
      const errData = err?.data ?? null;
      let dataText = 'null';
      try {
        dataText = JSON.stringify(errData);
      } catch {
        dataText = String(errData);
      }
      console.log(
        `Close detail: code=${statusCode ?? 'unknown'} baileys=${baileysVersion} msg=${errMsg} data=${dataText}`
      );

      const fatalCodes = [
        DisconnectReason.loggedOut,
        DisconnectReason.connectionReplaced,
        DisconnectReason.forbidden,
        401,
        403,
        428,
        440
      ];

      if (statusCode === DisconnectReason.loggedOut || statusCode === 401) {
        clearSessionDir();
        console.log('Fatal disconnect (401). Cleared ./session — pair a new SESSION_ID if this repeats.');
        process.exit(1);
      }

      if (fatalCodes.includes(statusCode)) {
        console.log(`Fatal disconnect (${statusCode}). Stopping to protect account.`);
        process.exit(1);
      }

      if (statusCode === 429) {
        console.log('Rate limited (429). Waiting 5 minutes before retrying...');
        setTimeout(() => {
          startBot().catch((e) => {
            console.error('Reconnect error:', e?.message || e);
          });
        }, 300000);
        return;
      }

      if (retryCount >= MAX_RETRIES) {
        console.log(`Reached max reconnect retries (${MAX_RETRIES}). Exiting safely.`);
        process.exit(1);
      }

      const delay = statusCode === DisconnectReason.restartRequired ? 2000 : getBackoffMs(retryCount);
      retryCount++;
      console.log(`Disconnected (${statusCode || 'unknown'}). Retrying in ${Math.round(delay / 1000)}s (${retryCount}/${MAX_RETRIES})...`);
      setTimeout(() => {
        startBot().catch((e) => {
          console.error('Reconnect error:', e?.message || e);
        });
      }, delay);
    } else if (connection === 'open') {
      retryCount = 0;
      console.log('❄️ EMMA CONNECTED\n~ LOG 🖇️');

      stopPresenceTimer();
      if (alwaysOnline) {
        await sock.sendPresenceUpdate('available').catch(() => {});
        presenceTimer = setInterval(() => {
          sock.sendPresenceUpdate('available').catch(() => {});
        }, 60000);
      }

      if (!hasNotifiedStart && sock.user?.id) {
        hasNotifiedStart = true;
        const botNum = sock.user.id.split(':')[0].split('@')[0];
        const botJid = `${botNum}@s.whatsapp.net`;
        const mode = getMode().toUpperCase();
        const prefix = process.env.PREFIX ?? '.';

        const startText = [
          '    *EMMA Started 🥂*',
          '',
          '`MODE` : ```[' + mode + ']```',
          '`PREFIX` : ```[' + (prefix || 'none') + ']```'
        ].join('\n');

        await sock.sendMessage(botJid, { text: startText }).catch(() => {});
      }
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    for (const msg of messages || []) {
      if (!msg?.message) continue;
      await handleMessage(sock, msg, type);
    }
  });
};

const boot = async () => {
  startServer();

  const sessionId = (process.env.SESSION_ID || '').trim();
  if (sessionId) {
    await loadSession(sessionId);
    console.log(`Loaded session: ${sessionId}`);
  }

  await syncPluginsFromDb();
  await loadPlugins();
  await startBot();
};

boot().catch((err) => {
  console.error('Startup error:', err?.message || err);
  process.exit(1);
});
