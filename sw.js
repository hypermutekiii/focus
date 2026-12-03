/* ==========================================================================
   Focus Timer Service Worker
   Works 100% offline with network-first updates so bug fixes roll out cleanly.
   ========================================================================== */

const CACHE_VERSION = 'focus-app-v5';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './style.css',
  './scenes.js',
  './app.js',
  './manifest.json',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './backgrounds/backgrounds.js',
  './fonts/bubble.woff2',
  './fonts/default-bold.woff2',
  './fonts/default-light.woff2',
  './fonts/digital.woff2',
  './fonts/handwritten.woff2',
  './fonts/heavy-wide.woff2',
  './fonts/minimal-light.woff2',
  './fonts/minimal.woff2',
  './fonts/serif-condensed.woff2',
  './fonts/serif.woff2',
  './fonts/soft.woff2',
  './fonts/sporty.woff2',
  './fonts/fraunces-latin.woff2',
  './fonts/fraunces-vietnamese.woff2',
  './fonts/nunito-latin.woff2',
  './fonts/nunito-vietnamese.woff2'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Network-first strategy: always try fresh network response, update cache, fallback offline
  event.respondWith(
    fetch(req)
      .then((networkRes) => {
        if (networkRes && networkRes.ok && networkRes.type === 'basic') {
          const copy = networkRes.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return networkRes;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        if (req.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      }))
  );
});
