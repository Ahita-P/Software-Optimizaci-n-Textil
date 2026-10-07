// Only a per-window paint hint. SQLite remains the authority for preferences.
(function () {
  var themes = ['warm', 'cold', 'light', 'dark'];
  var hint = window.name.startsWith('doliop-paint:') ? window.name.slice(13) : '';
  document.documentElement.dataset.theme = themes.includes(hint) ? hint : 'warm';
})();
