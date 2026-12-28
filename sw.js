/* Fantasy Rank Kings service worker: opens the home-screen app from the phone, with or without signal.
   App files (SHELL) come from this build's own cache first, so a launch never waits on the network and never mixes
   two builds. A new ship changes VERSION (the deploy scripts do it): the phone downloads that build in the background,
   and js/pwa.js switches to it. On the live site every js, css and data address carries its build (b/<build>/js/app.js, put
   in by frk-deploy/stamp.sh), because iPhones also keep files in memory by address and were handing a new page old files
   (Dec 24). A page always gets the files of its own build: the build before this one is kept for pages still open on it.
   Photos live in their own cache that survives a ship: shown at once, refreshed behind.
   Every js, css, data and font file must be in SHELL (frk-tests/run.sh checks). */
const VERSION = 'frk-202612282205';
const MEDIA = 'frk-media';
const SHELL = ['./', 'js/leagues.js', 'js/screens/leagues.js', 'css/leagues.css', 'css/landscape.css', 'js/screens/sidecard.js', 'js/tiernames.js', 'js/tiersets.js', 'js/screens/tierpick.js', 'js/screens/slidesel.js', 'js/screens/tabcascade.js', 'js/screens/boardswap.js', 'manifest.webmanifest', 'css/app.css', 'css/tour.css', 'css/account.css', 'css/ads.css', 'css/auction.css', 'css/share.css', 'css/backup.css', 'css/keepercards.css', 'css/history.css', 'css/cardback.css', 'css/moments.css',
  'js/app.js', 
  'js/screens/shared.js', 'js/screens/table.js', 'js/screens/gestures.js', 'js/screens/rankings.js', 'js/screens/filters.js', 'js/screens/card.js', 'js/screens/lists.js', 'js/screens/find.js', 'js/screens/compare.js', 'js/screens/keepers.js', 'js/screens/share.js', 'js/screens/profile.js', 'js/screens/motionlab.js',
  'js/data.js', 'js/engine.js', 'js/icons.js', 'js/motion.js', 'js/store.js', 'js/tour.js', 'js/account.js', 'js/ads.js', 'js/auction.js', 'js/sharecard.js', 'js/backup.js', 'js/keepercards.js', 'js/history.js', 'js/screens/cardback.js', 'js/screens/hearts.js', 'css/hearts.css', 'js/moments.js',
  'js/pwa.js', 'js/claudecopy.js', 'js/sources/adp.js', 'js/sources/news.js', 'js/sources/experts.js', 'js/vendor/preact-htm.js', 'data/mlb-2027-preseason.json', 'data/history.json', 'data/minors-2026.json', 'data/bio.json',
  'fonts/oswald-600.woff2'];
const PICS = ['img/sites/yahoo.png', 'img/sites/espn.png', 'img/sites/cbs.png', 'img/sites/fantrax.png', 'img/app/apple-touch-icon.png', 'img/app/icon-192.png', 'img/sil/sil1.webp', 'img/sil/sil2.webp', 'img/sil/sil3.webp',
  'img/onb/rank.webp', 'img/onb/photo.webp', 'img/onb/card-swipe.webp', 'img/onb/duel.webp', 'img/app/logo-art.svg',
  'img/ads/espn-c.webp', 'img/ads/athletic-c.webp', 'img/ads/dk-c.webp', 'img/ads/espn-s.webp', 'img/ads/athletic-s.webp', 'img/ads/dk-s.webp'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    // All or nothing: if one file fails, the phone keeps the build it has and tries again next time.
    await (await caches.open(VERSION)).addAll(SHELL.map(u => new Request(u, { cache: 'no-cache' })));
    await (await caches.open(MEDIA)).addAll(PICS).catch(() => {});
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil(Promise.all([caches.keys(), before()])
    .then(([keys, prev]) => Promise.all(keys.filter(k => k !== VERSION && k !== MEDIA && k !== prev).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const home = new URL('./', self.location).pathname;
// The newest build on this phone other than this one (names are frk-<date and time>, so they sort by age).
async function before() { return (await caches.keys()).filter(k => /^frk-\d+$/.test(k) && k < VERSION).sort().pop(); }
const stamped = /^frk-\d+$/.test(VERSION);
// Which build a file belongs to. Its address says so; one without a build comes from a page opened before addresses had them.
async function owner(path) {
  const m = path.match(/^b\/(\d+)\/(.*)$/);
  if (m) return { build: 'frk-' + m[1], file: m[2] };
  if (stamped && /^(js|css|data)\//.test(path)) return { build: await before() || VERSION, file: path };
  return { build: VERSION, file: path };
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !fonts) return;

  if (fonts || /^(b\/\d+\/)?img\//.test(url.pathname.slice(home.length))) {      // show the saved copy now, refresh it for next time
    const fresh = caches.open(MEDIA).then(async c => {
      const res = await fetch(req, fonts ? undefined : { cache: 'no-cache' });
      if (res.ok || res.type === 'opaque') await c.put(req, res.clone());
      return res;
    });
    e.respondWith(caches.open(MEDIA).then(c => c.match(req)).then(hit => hit || fresh));
    e.waitUntil(fresh.catch(() => {}));
    return;
  }

  e.respondWith((async () => {
    const page = req.mode === 'navigate' && (url.pathname === home || url.pathname === home + 'index.html');
    const own = page ? { build: VERSION, file: '' } : await owner(url.pathname.slice(home.length));
    const cache = await caches.open(await caches.has(own.build) ? own.build : VERSION);
    const hit = await cache.match(new URL(home + own.file, url.origin).href, { ignoreSearch: true });
    // Without its own address: a saved file remembers js/app.js, and its imports would then skip the build in b/<build>/js/app.js.
    if (hit) return new Response(hit.body, { status: hit.status, statusText: hit.statusText, headers: hit.headers });
    try { return await fetch(req); } catch (err) {
      const shell = req.mode === 'navigate' && await cache.match('./');
      if (shell) return shell;
      throw err;
    }
  })());
});
