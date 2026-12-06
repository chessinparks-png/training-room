// Two Pictures service worker (scope: this folder only). The whole app is one page, so it precaches that page, the
// manifest, the icons, the photos (photos/) and Maia (maia-engine.js, ort/ and the 1900 model only), and serves them network-first: fresh when online, the cached copy when offline or when the
// network stalls. The other eight Maia models are not precached: each is cached the first time it is selected (cache-first
// from then on, so it plays offline) in its own cache, which a new app version does not delete. Figtree from Google Fonts is cached the first time it loads; until then the system font is used.
// The tablebase (online, 7 pieces or fewer) is never cached. VERSION is filled in by scripts/build.js, so every build
// installs a fresh cache and drops the old one.
const VERSION = '/*VERSION*/', NAME = 'two-pictures-' + VERSION, STALL_MS = 4000;
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'coach-engine.js', 'coach-voice.md', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', /*PHOTOS*/, /*MAIA*/];
const MODELS = 'tp-maia-models', MODEL = /\/models\/maia-\d{4}\.onnx$/;   // not 'two-pictures-…': activate must not delete it
const FONTS = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
self.addEventListener('install', e => { e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('two-pictures-') && k !== NAME).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET') return;
  if (FONTS.test(r.url)) { e.respondWith(caches.open(NAME).then(c => c.match(r).then(hit => hit || fetch(r).then(res => { c.put(r, res.clone()); return res; })))); return; }
  if (u.origin !== location.origin || !u.pathname.startsWith(new URL('./', self.registration.scope).pathname)) return;
  if (MODEL.test(u.pathname)) { e.respondWith((async () => { const hit = await caches.match(r.url); if (hit) return hit;
    const res = await fetch(r); if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(MODELS).then(c => c.put(r.url, copy))); } return res; })()); return; }
  e.respondWith((async () => {
    const key = r.mode === 'navigate' ? 'index.html' : r;
    const net = fetch(r).then(res => { if (res.ok) { const copy = res.clone(); caches.open(NAME).then(c => c.put(key, copy)); } return res; });
    net.catch(() => {});
    const stall = new Promise(res => setTimeout(res, STALL_MS, 'stall'));
    try { const first = await Promise.race([net, stall]); if (first !== 'stall') return first; const hit = await caches.match(key, { ignoreSearch: true }); return hit || net; }
    catch (err) { const hit = await caches.match(key, { ignoreSearch: true }); if (hit) return hit; throw err; }
  })());
});
