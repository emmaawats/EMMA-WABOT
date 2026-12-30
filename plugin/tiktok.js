export default { 
  cmd: 'tiktok',
  category: 'downloader',
  run: async ({ m }) => {
    const url = m.args[0];
    if (!url || !url.includes('tiktok.com')) {
      return m.reply('Usage: .tiktok <tiktok_url>');
    }

    await m.react('⏳');

    const res = await fetch(`https://anonyyy-x.vercel.app/api/tiktok?url=${encodeURIComponent(url)}`);
    const data = await res.json();

    if (!data?.success || !data?.video?.url) {
      await m.react('❌');
      return m.reply('Failed to fetch video.');
    }

    await m.vid(data.video.url, `_*❄️ TIKTOK (${data.video.quality || 'HD'})*_`);
    await m.react('✅');
  }
};
