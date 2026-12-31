import { emma } from '../lib/handler.js';

const API = 'https://jerrycoder.oggyapi.workers.dev/down/insta?url=';
const IG_RE = /https?:\/\/(?:www\.)?(?:instagram\.com|instagr\.am)\/[^\s"'<>]+/i;

const getQuotedText = (msg) => {
  const q = msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage;
  return (
    q?.conversation ||
    q?.extendedTextMessage?.text ||
    q?.imageMessage?.caption ||
    q?.videoMessage?.caption ||
    ''
  );
};

emma(
  {
    cmd: 'insta',
    category: 'downloader',
    desc: 'Download Instagram video or image',
    usage: '.insta <url>'
  },
  async (m, ctx = {}) => {
    const { sock } = ctx;
    const raw = [
      ctx.text,
      ctx.q,
      ctx.match,
      Array.isArray(ctx.args) ? ctx.args.join(' ') : ctx.args,
      m.body,
      m.text,
      getQuotedText(m.msg)
    ]
      .filter(Boolean)
      .join(' ');
    const url = raw.match(IG_RE)?.[0];

    if (!url) {
      await sock.sendMessage(
        m.jid,
        { text: 'Send or reply to an Instagram link: .insta <url>' },
        { quoted: m.msg }
      );
      return;
    }

    try {
      const res = await fetch(API + encodeURIComponent(url), {
        signal: AbortSignal.timeout(30000)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const json = await res.json();
      const mediaUrl = json?.data?.url;
      if (json?.status !== 'success' || !mediaUrl) {
        throw new Error('Media not found');
      }

      const mediaRes = await fetch(mediaUrl, {
        signal: AbortSignal.timeout(60000)
      });
      if (!mediaRes.ok) throw new Error(`Download HTTP ${mediaRes.status}`);

      const buffer = Buffer.from(await mediaRes.arrayBuffer());
      const contentType = String(mediaRes.headers.get('content-type') || '');
      const isImage = json.data.type === 'image' || contentType.startsWith('image/');

      await sock.sendMessage(
        m.jid,
        isImage
          ? { image: buffer, caption: 'emma' }
          : { video: buffer, mimetype: 'video/mp4', caption: 'emma' },
        { quoted: m.msg }
      );
    } catch (err) {
      await sock.sendMessage(
        m.jid,
        { text: `Failed: ${err?.message || 'unknown error'}` },
        { quoted: m.msg }
      );
    }
  }
);
