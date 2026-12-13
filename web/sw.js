// Keeps the app itself on the tablet so it opens even with no WiFi.
const CACHE = 'stockdeck-v14';
const SHELL = ['./', 'index.html', 'core.js', 'ui.js', 'extras.js', 'qrcode.js', 'pos.js', 'guided.js', 'stage.js', 'more.js', 'salesviz.js', 'register.js', 'reports.js', 'variants.js', 'register.css', 'reports.css', 'variants.css', 'tablet.css', 'desk.css', 'theme.css', 'items.js', 'start.js', 'start.css', 'fonts/inter-latin-400-normal.woff2', 'fonts/inter-latin-500-normal.woff2', 'fonts/inter-latin-600-normal.woff2', 'fonts/inter-latin-700-normal.woff2', 'style.css', 'manifest.json', 'icon.svg', 'zxing.min.js', 'icon-192.png', 'fonts/barlow-latin-400-normal.woff2', 'fonts/barlow-latin-500-normal.woff2', 'fonts/barlow-latin-600-normal.woff2', 'fonts/barlow-condensed-latin-600-normal.woff2', 'fonts/barlow-condensed-latin-700-normal.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.startsWith('/api/')) return; // data always goes to the server
  // Try the server first (so updates arrive), fall back to the saved copy after 2.5s or when offline.
  const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 2500));
  e.respondWith(
    Promise.race([fetch(e.request), timeout])
      .then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});
