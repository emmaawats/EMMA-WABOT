import { emma } from '../lib/handler.js';
import { extractMedia, takeSticker, takeAudio } from '../lib/media.js';

const parseAudioArgs = (raw) => {
  const parts = raw.split(';').map((s) => s.trim());
  if (parts.length >= 3) {
    if (parts[0] && !/^https?:\/\/\S+$/i.test(parts[0])) {
      throw new Error('First value must be a valid http/https image URL.');
    }
    return {
      imgUrl: parts[0] || null,
      title: parts[1] || '',
      artist: parts.slice(2).join(';').trim()
    };
  }
  if (parts.length === 2) {
    if (/^https?:\/\/\S+$/i.test(parts[0])) {
      return { imgUrl: parts[0], title: parts[1] || '', artist: '' };
    }
    return { imgUrl: null, title: parts[0] || '', artist: parts[1] || '' };
  }
  return { imgUrl: null, title: parts[0] || '', artist: '' };
};

emma(
  {
    cmd: 'take',
    category: 'converter',
    desc: 'Change sticker pack/author or audio metadata',
    usage: '.take name;author'
  },
  async (m, { sock, match }) => {
    const target = extractMedia(m, ['sticker', 'audio']);
    if (!target || !match.trim()) {
      return m.reply('Reply to sticker or audio');
    }

    try {
      if (target.type === 'sticker') {
        const [pack = '', author = ''] = match.split(';').map((s) => s.trim());
        const { buffer } = await takeSticker(target, { pack, author });
        return await sock.sendMessage(m.jid, { sticker: buffer }, { quoted: m.msg });
      }

      const opts = parseAudioArgs(match);
      const result = await takeAudio(target, opts);
      const showCard = result.cover && result.cover.length <= 2 * 1024 * 1024;

      await sock.sendMessage(
        m.jid,
        {
          audio: result.buffer,
          mimetype: result.mime,
          fileName: result.filename,
          ptt: false,
          ...(showCard
            ? {
                contextInfo: {
                  externalAdReply: {
                    title: result.title || result.artist || 'Audio',
                    body: result.artist || '',
                    mediaType: 1,
                    renderLargerThumbnail: false,
                    thumbnail: result.cover,
                    ...(result.imgUrl ? { sourceUrl: result.imgUrl } : {})
                  }
                }
              }
            : {})
        },
        { quoted: m.msg }
      );
    } catch (err) {
      await m.reply(err?.message || 'Failed to update media metadata.');
    }
  }
);
