import crypto from 'node:crypto';
import { emma } from '../lib/handler.js';
import { sendCarousel } from '../lib/button.js';

const API_URL = 'https://anonyyy-x.vercel.app/api/spotify?q=';
const FALLBACK_IMAGE = 'https://lokixer.onrender.com/file/kpyamhotaveyz.jpg';
const FOOTER = '© 𝐄𝐌𝐌𝐀 𝐁𝐎𝐓';
const MAX_CARDS = 10;
const CACHE_TTL_MS = 30 * 60 * 1000;

const songCache = new Map();

const getPrefix = () => {
  const raw = process.env.PREFIX ?? '.';
  if (String(raw).toLowerCase() === 'null') return '';
  return raw.split(',').map((p) => p.trim()).filter(Boolean)[0] || '';
};

const pruneCache = () => {
  const now = Date.now();
  for (const [key, item] of songCache) {
    if (now - item.at > CACHE_TTL_MS) songCache.delete(key);
  }
};

const getText = (val) => {
  if (typeof val === 'string') return val.trim();
  if (Array.isArray(val)) {
    return val.map((i) => (typeof i === 'string' ? i : i?.name || '')).filter(Boolean).join(', ');
  }
  return typeof val?.name === 'string' ? val.name.trim() : '';
};

const pickUrl = (val) => {
  const url = typeof val === 'string' ? val.trim() : (typeof val?.url === 'string' ? val.url.trim() : '');
  return /^https?:\/\/\S+$/i.test(url) ? url : '';
};

const formatDuration = (song) => {
  if (typeof song?.duration === 'string' && song.duration.trim()) return song.duration.trim();
  const ms = Number(song?.duration_ms ?? song?.durationMs ?? 0);
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const totalSec = Math.round(ms / 1000);
  return `${Math.floor(totalSec / 60)}:${String(totalSec % 60).padStart(2, '0')}`;
};

const sendAudioPreview = async (sock, m, song) => {
  const res = await fetch(song.previewUrl);
  if (!res.ok) return m.reply(`Download error: HTTP ${res.status}`);

  const buffer = Buffer.from(await res.arrayBuffer());
  const safeName = `${song.title} - ${song.artist}`.replace(/[\\/:*?"<>|]/g, '_').trim() || 'song';
  const quoted = {
    key: { remoteJid: m.jid, fromMe: true, id: `EMMA_${Date.now()}` },
    message: { conversation: '❄️ E M M A' }
  };

  await sock.sendMessage(
    m.jid,
    { audio: buffer, mimetype: 'audio/mpeg', fileName: `${safeName}.mp3` },
    { quoted }
  );
};

emma(
  {
    cmd: 'song',
    category: 'downloader',
    desc: 'Search songs in a carousel and download preview audio',
    usage: '.song <name>'
  },
  async (m, { sock, args, match }) => {
    pruneCache();

    if (args[0] === '__play__') {
      const cached = args[1] ? songCache.get(args[1]) : null;
      if (!cached) return m.reply('Song expired. Search again with .song <name>');
      try {
        return await sendAudioPreview(sock, m, cached);
      } catch (err) {
        return m.reply(`Error: ${err.message}`);
      }
    }

    const q = match.trim();
    if (!q) return m.reply('Usage: .song <name>');

    try {
      const res = await fetch(`${API_URL}${encodeURIComponent(q)}`);
      if (!res.ok) return m.reply(`API error: HTTP ${res.status}`);

      const data = await res.json();
      const tracks = (Array.isArray(data?.results) ? data.results : [])
        .filter((item) => item?.previewUrl)
        .slice(0, MAX_CARDS);

      if (!tracks.length) return m.reply(`No song found for: ${q}`);

      const prefix = getPrefix();
      const cards = tracks.map((song) => {
        const title = getText(song.title) || 'Unknown Title';
        const artist = getText(song.artist || song.artists) || 'Unknown Artist';
        const album = getText(song.album);
        const duration = formatDuration(song);
        const trackUrl = pickUrl(
          song.url || song.spotifyUrl || song.externalUrl || song.link || song.external_urls?.spotify
        );
        const coverUrl =
          pickUrl(
            song.cover ||
              song.thumbnail ||
              song.image ||
              song.albumCover ||
              song.album_art ||
              song.artwork ||
              song.img ||
              song.album?.images?.[0] ||
              song.album?.cover
          ) || FALLBACK_IMAGE;

        const id = crypto.randomBytes(4).toString('hex');
        songCache.set(id, { title, artist, previewUrl: song.previewUrl, at: Date.now() });

        const body = [
          `*${title}*`,
          `Artist: ${artist}`,
          ...(album ? [`Album: ${album}`] : []),
          ...(duration ? [`Duration: ${duration}`] : [])
        ].join('\n');

        const buttons = [{ text: 'Send Audio', id: `${prefix}song __play__ ${id}` }];
        if (trackUrl) buttons.push({ type: 'url', text: 'Open', url: trackUrl });

        return {
          title: title.slice(0, 60),
          subtitle: artist.slice(0, 60),
          image: coverUrl,
          body,
          footer: FOOTER,
          buttons
        };
      });

      await sendCarousel(sock, m.jid, {
        body: `Results for *${q}* (${cards.length})`,
        footer: FOOTER,
        cards,
        quoted: m.msg
      });
    } catch (err) {
      await m.reply(`Error: ${err.message}`);
    }
  }
);
