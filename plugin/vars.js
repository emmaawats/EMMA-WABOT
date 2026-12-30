import { emma, setMode } from '../lib/handler.js';
import { applySetVar, applyDelVar, formatAllVars } from '../lib/render.js';

const ownerCmd = (cmd, desc, usage, run) =>
  emma({ cmd, category: 'owner', desc, usage, owner: true }, run);

ownerCmd('setvar', 'Add or update an environment variable', '.setvar KEY:VALUE', async (m, { match }) => {
  await m.reply(await applySetVar(match, setMode));
});

ownerCmd('delvar', 'Delete an environment variable', '.delvar KEY', async (m, { match }) => {
  await m.reply(await applyDelVar(match, setMode));
});

ownerCmd('allvar', 'List all environment variables', '.allvar', async (m) => {
  await m.reply(await formatAllVars());
});
