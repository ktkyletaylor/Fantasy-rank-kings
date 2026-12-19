// Registers the offline service worker when the app runs from its own site
// (home-screen install). Skipped inside the claude.ai artifact frame.
if ('serviceWorker' in navigator && location.protocol === 'https:' && window.top === window.self) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
