import { emma } from '../lib/handler.js';

emma(
  {
    cmd: 'ping',
    category: 'general',
    desc: 'Check bot latency',
    usage: '.ping'
  },
  async (m, { sock }) => {
    const start = Date.now();
    const pingMsg = await sock.sendMessage(
      m.jid,
      { text: '`🥂 awake • ...`' },
      { quoted: m.msg }
    );
    const ms = Date.now() - start;
    await sock.sendMessage(m.jid, {
      text: '`🥂 awake • ' + ms + 'ms`',
      edit: pingMsg.key
    });
  }
);
