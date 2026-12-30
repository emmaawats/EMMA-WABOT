import crypto from 'node:crypto';
import {
  generateWAMessageFromContent,
  prepareWAMessageMedia,
  proto
} from '@whiskeysockets/baileys';
import { emma } from '../lib/handler.js';

const API_URL = 'https://anonyyy-x.vercel.app/api/spotify?q=';
const FALLBACK_IMAGE = 'https://lokixer.onrender.com/file/kpyamhotaveyz.jpg';
const MAX_CARDS = 10;
const CACHE_TTL_MS = 30 * 60 * 1000;
const IMAGE_TIMEOUT_MS = 8000;

const songCache = new Map();

const getPrefix = () => {
  const raw = process.env.PREFIX ?? '.';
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
    return val
      .map((item) => (typeof item === 'string' ? item : item?.name || ''))
      .filter(Boolean)
      .join(', ');
  }
  if (val && typeof val === 'object' && typeof val.name === 'string') {
    return val.name.trim();
  }
  return '';
};

const getCoverUrl = (song) => {
  const raw =
    song?.cover ||
    song?.thumbnail ||
    song?.image ||
    song?.albumCover ||
    song?.album_art ||
    song?.artwork ||
    song?.img ||
    song?.album?.images?.[0]?.url ||
    song?.album?.cover ||
    '';
  const url = typeof raw === 'string'
    ? raw.trim()
    : (typeof raw?.url === 'string' ? raw.url.trim() : '');
  return /^https?:\/\/\S+$/i.test(url) ? url : '';
};

const getTrackUrl = (song) => {
  const raw =
    song?.url ||
    song?.spotifyUrl ||
    song?.externalUrl ||
    song?.link ||
    song?.external_urls?.spotify ||
    '';
  const url = typeof raw === 'string' ? raw.trim() : '';
  return /^https?:\/\/\S+$/i.test(url) ? url : '';
};

const formatDuration = (song) => {
  if (typeof song?.duration === 'string' && song.duration.trim()) {
    return song.duration.trim();
  }
  const ms = Number(song?.duration_ms ?? song?.durationMs ?? 0);
  if (Number.isFinite(ms) && ms > 0) {
    const totalSec = Math.round(ms / 1000);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${min}:${String(sec).padStart(2, '0')}`;
  }
  return '';
};

const fetchImageMessage = async (sock, url) => {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS) });
    if (!res.ok) return null;
    const type = String(res.headers.get('content-type') || '').toLowerCase();
    if (type && !type.startsWith('image/')) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length) return null;
    const media = await prepareWAMessageMedia(
      { image: buf },
      { upload: sock.waUploadToServer }
    );
    return media?.imageMessage || null;
  } catch {
    return null;
  }
};

const sendAudioPreview = async (sock, m, song) => {
  const audioRes = await fetch(song.previewUrl);
  if (!audioRes.ok) return m.reply(`Download error: HTTP ${audioRes.status}`);

  const buffer = Buffer.from(await audioRes.arrayBuffer());
  const safeName = `${song.title} - ${song.artist}`.replace(/[\\/:*?"<>|]/g, '_').trim() || 'song';
  const quoted = {
    key: { remoteJid: m.jid, fromMe: true, id: `EMMA_${Date.now()}` },
    message: { conversation: '❄️ E M M A' }
  };

  await sock.sendMessage(
    m.jid,
    {
      audio: buffer,
      mimetype: 'audio/mpeg',
      fileName: `${safeName}.mp3`
    },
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
      const id = args[1];
      const cached = id ? songCache.get(id) : null;
      if (!cached) {
        return m.reply('Song expired. Search again with .song <name>');
      }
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
      let fallbackPromise = null;
      const getFallback = () => {
        if (!fallbackPromise) {
          fallbackPromise = fetchImageMessage(sock, FALLBACK_IMAGE);
        }
        return fallbackPromise;
      };

      const built = await Promise.all(
        tracks.map(async (song) => {
          const title = getText(song.title) || 'Unknown Title';
          const artist = getText(song.artist || song.artists) || 'Unknown Artist';
          const album = getText(song.album);
          const duration = formatDuration(song);
          const trackUrl = getTrackUrl(song);
          const coverUrl = getCoverUrl(song);

          const imageMessage = (coverUrl ? await fetchImageMessage(sock, coverUrl) : null) || (await getFallback());
          if (!imageMessage) return null;

          const id = crypto.randomBytes(4).toString('hex');
          songCache.set(id, {
            title,
            artist,
            previewUrl: song.previewUrl,
            at: Date.now()
          });

          const details = [
            `*${title}*`,
            `Artist: ${artist}`,
            ...(album ? [`Album: ${album}`] : []),
            ...(duration ? [`Duration: ${duration}`] : [])
          ].join('\n');

          const buttons = [
            {
              name: 'quick_reply',
              buttonParamsJson: JSON.stringify({
                display_text: 'Send Audio',
                id: `${prefix}song __play__ ${id}`
              })
            }
          ];

          if (trackUrl) {
            buttons.push({
              name: 'cta_url',
              buttonParamsJson: JSON.stringify({
                display_text: 'Open',
                url: trackUrl,
                merchant_url: trackUrl
              })
            });
          }

          return proto.Message.InteractiveMessage.create({
            header: {
              title: title.slice(0, 60),
              subtitle: artist.slice(0, 60),
              hasMediaAttachment: true,
              imageMessage
            },
            body: { text: details },
            footer: { text: '© 𝐄𝐌𝐌𝐀 𝐁𝐎𝐓' },
            nativeFlowMessage: {
              buttons,
              messageParamsJson: '',
              messageVersion: 1
            }
          });
        })
      );

      const cards = built.filter(Boolean);
      if (!cards.length) {
        return m.reply('Failed to prepare song carousel images.');
      }

      const msg = generateWAMessageFromContent(
        m.jid,
        {
          viewOnceMessage: {
            message: {
              messageContextInfo: {
                deviceListMetadata: {},
                deviceListMetadataVersion: 2
              },
              interactiveMessage: proto.Message.InteractiveMessage.create({
                header: {
                  hasMediaAttachment: false
                },
                body: { text: `Results for *${q}* (${cards.length})` },
                footer: { text: '© 𝐄𝐌𝐌𝐀 𝐁𝐎𝐓' },
                carouselMessage: proto.Message.InteractiveMessage.CarouselMessage.create({
                  cards,
                  messageVersion: 1
                })
              })
            }
          }
        },
        {
          userJid: sock.user?.id,
          quoted: m.msg
        }
      );

      await sock.relayMessage(m.jid, msg.message, {
        messageId: msg.key.id,
        additionalNodes: [
          {
            tag: 'biz',
            attrs: {},
            content: [
              {
                tag: 'interactive',
                attrs: { type: 'native_flow', v: '1' },
                content: [
                  {
                    tag: 'native_flow',
                    attrs: { v: '9', name: 'mixed' }
                  }
                ]
              }
            ]
          }
        ]
      });
    } catch (err) {
      await m.reply(`Error: ${err.message}`);
    }
  }
);
