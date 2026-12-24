// Registers the service worker (sw.js) when the app runs from its own site (home-screen install), so it opens from the
// phone at once. Skipped inside the claude.ai artifact frame.
// A newer build downloads in the background. It takes over right away if you haven't touched the app yet; otherwise it
// waits until you next come back to the app with nothing open, so it never interrupts a Compare set, a card or a form.
if ('serviceWorker' in navigator && location.protocol === 'https:' && window.top === window.self) {
  const sw = navigator.serviceWorker, hadOne = !!sw.controller;
  let touched = false, ready = false;
  for (const ev of ['pointerdown', 'keydown', 'wheel']) addEventListener(ev, () => { touched = true; }, { capture: true, passive: true, once: true });
  const busy = () => !!document.querySelector('.pushed,.layer,.onb,.wiz,.acct,.lgset,.srchup,.editing');
  sw.addEventListener('controllerchange', () => {
    if (!hadOne || ready) return;                          // the very first install: this page is already the latest
    ready = true;
    if (!touched) location.reload();
  });
  window.addEventListener('load', () => {
    sw.register('sw.js', { updateViaCache: 'none' }).then(reg => {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') return;
        if (ready && !busy()) location.reload(); else reg.update().catch(() => {});
      });
    }).catch(() => {});
  });
}
