import { emma } from '../lib/handler.js';

emma(
  {
    cmd: 'ping',
    category: 'general',
    desc: 'Check bot latency',
    usage: '.ping'
  },
  async (m, { sock }) => {
    const start = performance.now();

    try {
      await sock.query(
        {
          tag: 'iq',
          attrs: {
            to: '@s.whatsapp.net',
            type: 'get',
            xmlns: 'w:p'
          },
          content: [{ tag: 'ping', attrs: {} }]
        },
        5000
      );
      const ms = Math.max(1, Math.round(performance.now() - start));
      await sock.sendMessage(
        m.jid,
        { text: '`🥂 awake • ' + ms + 'ms`' },
        { quoted: m.msg }
      );
    } catch {
      const sendStart = performance.now();
      const pingMsg = await sock.sendMessage(
        m.jid,
        { text: '`🥂 awake • ...`' },
        { quoted: m.msg }
      );
      const ms = Math.max(1, Math.round(performance.now() - sendStart));
      await sock.sendMessage(m.jid, {
        text: '`🥂 awake • ' + ms + 'ms`',
        edit: pingMsg.key
      });
    }
  }
);
