// Applies the saved theme before the app loads, so the page never flashes the wrong colors.
try {
  var p = JSON.parse(localStorage.getItem('sb-prefs') || '{}');
  var t = p.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'parchment');
  document.documentElement.dataset.theme = t;
  if (p.font) document.documentElement.dataset.font = p.font;
} catch (e) {}
