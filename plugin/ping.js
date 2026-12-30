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
    const quoted = {
      key: {
        remoteJid: m.jid,
        fromMe: false,
        id: `EMMA_${start}`,
        participant: '0@s.whatsapp.net'
      },
      message: {
        conversation: 'E M M A'
      }
    };
    const pingMsg = await sock.sendMessage(
      m.jid,
      { text: '_*❄️ LATENCY: ...*_' },
      { quoted }
    );
    const ms = Date.now() - start;
    await sock.sendMessage(m.jid, {
      text: `_*❄️ LATENCY: ${ms}ms*_`,
      edit: pingMsg.key
    });
  }
);
