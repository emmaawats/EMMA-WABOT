import { emma } from '../lib/handler.js';
import { getUptime, getRuntime } from '../lib/system.js';

emma(
  {
    cmd: 'uptime',
    category: 'general',
    desc: 'Check current session uptime',
    usage: '.uptime'
  },
  async (m, { sock }) => {
    const text = '`uptime • ' + getUptime() + '`';
    await sock.sendMessage(m.jid, { text }, { quoted: m.msg });
  }
);

emma(
  {
    cmd: 'runtime',
    category: 'general',
    desc: 'Check total bot runtime',
    usage: '.runtime'
  },
  async (m, { sock }) => {
    const text = '`runtime • ' + getRuntime() + '`';
    await sock.sendMessage(m.jid, { text }, { quoted: m.msg });
  }
);
