import { emma } from '../lib/handler.js';
import { extractMedia, downloadMedia, setAudioMeta } from '../lib/media.js';

const VIDEO_EXT_RE = /\.(mp4|mkv|mov|webm|avi|3gp|m4v|flv)$/i;

const getVideoTarget = (m) => {
  const video = extractMedia(m, ['video']);
  if (video) return video;

  const doc = extractMedia(m, ['document']);
  if (!doc) return null;

  const mime = String(doc.media?.mimetype || '').split(';')[0].trim().toLowerCase();
  const fileName = String(doc.media?.fileName || '');
  return mime.startsWith('video/') || VIDEO_EXT_RE.test(fileName) ? doc : null;
};

emma(
  {
    cmd: 'mp3',
    category: 'media',
    desc: 'Convert video to MP3 audio',
    usage: '.mp3'
  },
  async (m, { sock }) => {
    const target = getVideoTarget(m);
    if (!target) {
      await sock.sendMessage(
        m.jid,
        { text: 'Reply to a video or send a video with caption .mp3' },
        { quoted: m.msg }
      );
      return;
    }

    try {
      const data = await downloadMedia(target);
      const buffer = await setAudioMeta(data.buffer, {
        mime: data.mime,
        ext: data.ext
      });
      const baseName = target.media?.fileName
        ? data.filename.replace(/\.[^.]+$/, '') || 'audio'
        : 'audio';

      await sock.sendMessage(
        m.jid,
        {
          audio: buffer,
          mimetype: 'audio/mpeg',
          fileName: `${baseName}.mp3`,
          ptt: false
        },
        { quoted: m.msg }
      );
    } catch (err) {
      const detail = String(err?.message || err);
      const reply = /matches no streams|does not contain any stream/i.test(detail)
        ? 'This video has no audio track.'
        : `Conversion failed: ${detail}`;
      await sock.sendMessage(m.jid, { text: reply }, { quoted: m.msg });
    }
  }
);
