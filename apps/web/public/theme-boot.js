// Applies the saved theme before the app loads, so the page never flashes the wrong colors.
try {
  var me = JSON.parse(localStorage.getItem('sb-me') || 'null');
  var p = me ? JSON.parse(localStorage.getItem('sb-prefs-' + me.user.id) || localStorage.getItem('sb-prefs') || '{}') : {};
  var t = p.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'parchment');
  var design = p.design || 'classic';
  if (design !== 'classic') t = design === 'nightfall' ? 'night' : 'parchment';
  if (p.tone && p.tone !== 'original') {
    t = (p.tone === 'system' ? matchMedia('(prefers-color-scheme: dark)').matches : p.tone === 'dark') ? 'night' : 'parchment';
  }
  document.documentElement.dataset.design = design;
  document.documentElement.dataset.artwork = p.artwork === false ? 'off' : 'on';
  document.documentElement.dataset.motion = p.motion === false ? 'off' : 'on';
  document.documentElement.dataset.theme = t;
  if (p.font) document.documentElement.dataset.font = p.font;
} catch (e) {}
