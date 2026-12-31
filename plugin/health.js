import { emma } from '../lib/handler.js';

const formatDuration = (seconds) => {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const parts = [];
  if (d) parts.push(`${d}d`);
  if (h) parts.push(`${h}h`);
  if (m) parts.push(`${m}m`);
  if (s || !parts.length) parts.push(`${s}s`);
  return parts.join(' ');
};

emma(
  {
    cmd: 'uptime',
    category: 'general',
    desc: 'Check bot uptime',
    usage: '.uptime'
  },
  async (m, { sock }) => {
    const text = '`uptime • ' + formatDuration(process.uptime()) + '`';
    await sock.sendMessage(m.jid, { text }, { quoted: m.msg });
  }
);

emma(
  {
    cmd: 'runtime',
    category: 'general',
    desc: 'Check bot runtime',
    usage: '.runtime'
  },
  async (m, { sock }) => {
    const text = '`runtime • ' + formatDuration(process.uptime()) + '`';
    await sock.sendMessage(m.jid, { text }, { quoted: m.msg });
  }
);
