import { emma } from '../lib/handler.js';
import { toBold } from '../lib/font.js';
import { getRam, getUserTarget, groupCommands } from '../lib/bot.js';
import { sendButton } from '../lib/button.js';
import { reactSticker } from '../lib/sticker.js';

const MENU_IMAGE = 'https://lokixer.onrender.com/file/kpyamhotaveyz.jpg';
const MENU_REACT = 'https://files.catbox.moe/21ssij.mp4';
const CHANNEL_URL = 'https://whatsapp.com/channel/0029VbEo2NpG8l59x6rCHq01';

emma(
  {
    cmd: 'menu',
    category: 'general',
    desc: 'Show all commands',
    usage: '.menu'
  },
  async (m, { sock, plugins, getMode }) => {
    const user = getUserTarget(m, sock);
    const ram = getRam();
    const grouped = [...groupCommands(plugins)].map(([cat, cmds]) => [cat, [...cmds]]);
    const pluginCount = grouped.reduce((sum, [, cmds]) => sum + cmds.length, 0);

    let text = '╭───〔 ❄️ 𝐄 𝐌 𝐌 𝐀 〕───╮\n';
    text += '│\n';
    text += `│  ◦ ${toBold('User')}: ${user.num ? `@${user.num}` : 'Unknown'}\n`;
    text += `│  ◦ ${toBold('Mode')}: ${getMode().toUpperCase()}\n`;
    text += `│  ◦ ${toBold('Ram')}: ${ram.text}\n`;
    text += `│  ◦ ${toBold('Plugins')}: ${pluginCount}\n`;

    let count = 1;
    for (const [cat, cmds] of grouped) {
      text += '│\n';
      text += `│  ✦ ${toBold(cat)}\n`;
      for (const name of cmds) {
        text += `│  ┊ ${String(count++).padStart(2, '0')}. ${name}\n`;
      }
    }

    text += '│\n';
    text += `│  ◦ ${toBold('Channel')}: ${CHANNEL_URL}\n`;
    text += '╰──────────────────╯';

    await sendButton(sock, m.jid, {
      image: MENU_IMAGE,
      body: text,
      footer: '© 𝐄𝐌𝐌𝐀 𝐁𝐎𝐓',
      mentions: user.jid ? [user.jid] : [],
      quoted: m.msg,
      buttons: [
        {
          type: 'url',
          displayText: 'Emma 📎',
          url: CHANNEL_URL,
          merchantUrl: CHANNEL_URL
        }
      ]
    });

    try {
      await reactSticker(sock, { jid: m.jid, msg: { key: m.msg.key } }, MENU_REACT);
    } catch {}
  }
);
