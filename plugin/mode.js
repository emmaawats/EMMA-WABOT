import { emma } from '../lib/handler.js';

emma(
  {
    cmd: 'mode',
    category: 'owner',
    desc: 'Switch bot between public and private mode',
    usage: '.mode public | private',
    owner: true
  },
  async (m, { args, getMode, setMode }) => {
    const mode = args[0]?.toLowerCase();
    if (mode !== 'public' && mode !== 'private') {
      return m.reply(`Current mode: *${getMode()}*\nUsage: mode public | private`);
    }
    setMode(mode);
    await m.reply(`Bot mode changed to *${mode}*`);
  }
);
