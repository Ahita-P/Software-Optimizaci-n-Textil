// Only a per-window paint hint. SQLite remains the authority for preferences.
(function () {
  var themes = ['warm', 'cold', 'light', 'dark'];
  var hint = window.name.startsWith('doliop-paint:') ? window.name.slice(13) : '';
  document.documentElement.dataset.theme = themes.includes(hint) ? hint : 'warm';
  // Register before the first paint: outgoing transitions are normally skipped on pagehide.
  function observeTransition(event) {
    if (!event.viewTransition) return;
    event.viewTransition.ready.catch(function () {});
    event.viewTransition.finished?.catch(function () {});
  }
  window.addEventListener('pageswap', observeTransition);
  window.addEventListener('pagereveal', observeTransition);
  window.addEventListener('doliop:navigating', function () {
    var transition = document.activeViewTransition;
    if (!transition) return;
    observeTransition({ viewTransition: transition });
    transition.skipTransition();
  });
})();
