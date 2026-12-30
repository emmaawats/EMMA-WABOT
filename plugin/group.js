import { emma } from '../lib/handler.js';
import { findContext, unwrapMessage } from '../lib/media.js';
import {
  getTargets,
  tagAll,
  hidetag,
  kickUsers,
  leaveGroup,
  joinGroup
} from '../lib/group.js';

const getQuotedText = (msg) => {
  const ctx = findContext(msg?.message);
  const q = unwrapMessage(ctx?.quotedMessage);
  if (!q) return '';
  return (
    q.conversation ||
    q.extendedTextMessage?.text ||
    q.imageMessage?.caption ||
    q.videoMessage?.caption ||
    q.documentMessage?.caption ||
    ''
  );
};

emma(
  {
    cmd: 'kick',
    category: 'group',
    desc: 'Remove member(s) from the group',
    usage: '.kick @user',
    group: true,
    admin: true
  },
  async (m, { sock }) => {
    const targets = getTargets(m);
    if (!targets.length) return m.reply('Reply or tag a user.\nExample: .kick @user');
    await kickUsers(sock, m.jid, targets);
    await m.reply(`Removed ${targets.length} user(s).`);
  }
);

emma(
  {
    cmd: 'left',
    category: 'group',
    desc: 'Make the bot leave the group',
    usage: '.left',
    group: true,
    owner: true
  },
  async (m, { sock }) => {
    await m.reply('Leaving group...');
    await leaveGroup(sock, m.jid);
  }
);

emma(
  {
    cmd: 'join',
    category: 'group',
    desc: 'Join a group via invite link',
    usage: '.join <link>',
    owner: true
  },
  async (m, { sock, match }) => {
    const res = await joinGroup(sock, match.trim());
    if (res === null) {
      return m.reply('Provide a valid invite link.\nExample: .join https://chat.whatsapp.com/...');
    }
    await m.reply(res ? 'Joined group.' : 'Failed to join group.');
  }
);

emma(
  {
    cmd: 'tagall',
    category: 'group',
    desc: 'Mention all group members',
    usage: '.tagall [message]',
    group: true
  },
  async (m, { sock, match }) => {
    await tagAll(sock, m.jid, match.trim(), m.msg);
  }
);

emma(
  {
    cmd: 'tag',
    category: 'group',
    desc: 'Send a hidden-tag message to the group',
    usage: '.tag <message>',
    group: true
  },
  async (m, { sock, match }) => {
    const text = match.trim() || getQuotedText(m.msg);
    if (!text) return m.reply('Provide a message or reply to one.\nExample: .tag hi');
    await hidetag(sock, m.jid, text);
  }
);
