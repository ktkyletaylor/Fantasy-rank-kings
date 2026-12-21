/* Fantasy Rank Kings service worker: lets the home-screen app open offline.
   Network first, so every launch with signal gets the latest build; the cache
   is only the fallback. Bump VERSION to force a clean cache. */
const VERSION = 'frk-202612211444';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'css/tour.css', 'css/account.css', 'css/ads.css', 'css/auction.css', 'css/share.css', 'css/backup.css',
  'js/app.js', 'js/data.js', 'js/engine.js', 'js/icons.js', 'js/motion.js', 'js/store.js', 'js/tour.js', 'js/account.js', 'js/ads.js', 'js/auction.js', 'js/sharecard.js', 'js/backup.js',
  'js/pwa.js', 'js/sources/adp.js', 'js/sources/news.js', 'js/sources/experts.js', 'js/vendor/preact-htm.js', 'data/mlb-2027-preseason.json',
  'img/app/apple-touch-icon.png', 'img/app/icon-192.png',
  'img/sil/sil1.webp', 'img/sil/sil2.webp', 'img/sil/sil3.webp'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !fonts) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    try {
      const res = await fetch(req, fonts ? undefined : { cache: 'no-cache' });
      if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(req, { ignoreSearch: true })
        || (req.mode === 'navigate' && await cache.match('index.html'));
      if (hit) return hit;
      throw err;
    }
  })());
});
