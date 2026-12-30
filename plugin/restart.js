import { emma } from '../lib/handler.js';

emma(
  {
    cmd: 'restart',
    category: 'owner',
    desc: 'Restart the bot',
    usage: '.restart',
    owner: true
  },
  async (m) => {
    await m.reply('_*❄️ Restarting bot...*_');
    process.exit(0);
  }
);
