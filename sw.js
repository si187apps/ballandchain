// Ball and Chain service worker. Scope: / only.
// Pages and JSON go network first so predictions are never stale; the cache is only the offline fallback.
// The live vote counter (votes.si187apps.com) is another origin, so it always goes straight to the network and is never cached.
// Anything outside / (the live scores and Coach hosts, analytics, the cookie banner) is never touched.
const CACHE = 'bc-v33';
const SHELL = ['/', '/record/', '/coach/', '/css/site.css?v=31', '/img/channel_logo.jpg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(SHELL.map(u => c.add(u)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const networkFirst = async req => {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: false }) || (req.mode === 'navigate' ? await cache.match('/') : null);
    if (hit) return hit;
    throw err;
  }
};
// Versioned static files (?v=N): cache first, the version in the URL changes when the file does.
const cacheFirst = async req => {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res && res.ok) cache.put(req, res.clone());
  return res;
};

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith('/')) return;
  if (url.pathname === '/sw.js') return;
  const dynamic = req.mode === 'navigate' || url.pathname.endsWith('.json') || url.pathname.endsWith('.html') || url.pathname.endsWith('/');
  e.respondWith(dynamic ? networkFirst(req) : cacheFirst(req));
});
