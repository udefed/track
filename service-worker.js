// Tiny service worker — caches the app shell so the PWA opens offline.
// Data (Gist sync) still requires network.

const CACHE = 'track-shell-v1';
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './lib/util.js',
  './lib/state.js',
  './lib/gist.js',
  './lib/charts.js',
  './lib/modal.js',
  './sections/habits.js',
  './sections/study.js',
  './sections/trading.js',
  './sections/books.js',
  './sections/spending.js',
  './sections/body.js',
  './sections/workouts.js',
  './sections/goals.js',
  './icons/icon.svg',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Never cache GitHub API (data must be fresh)
  if (url.hostname.includes('api.github.com')) return;

  e.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req).then((resp) => {
        if (resp.ok && url.origin === self.location.origin) {
          const copy = resp.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return resp;
      }).catch(() => cached);
      return cached || networkFetch;
    }),
  );
});
