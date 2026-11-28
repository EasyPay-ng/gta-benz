// MetroVenture 3D — offline service worker.
//
// Once the game has been opened once (from a local server or any static host),
// this worker caches every game file and serves them cache-first, so the game
// loads and plays with zero internet — airplane mode included. The save itself
// lives in localStorage (see src/storage.js); this worker only caches the
// game code, never player data.
//
// Bump CACHE_VERSION whenever game files change so old caches are replaced.

const CACHE_VERSION = 'metroventure-v1';

const PRECACHE = [
  './',
  './index.html',
  './style.css',
  './game.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './vendor/three.module.min.js',
  './src/data.js',
  './src/storage.js',
  './src/economy.js',
  './src/vehicleCond.js',
  './src/time.js',
  './src/streaming.js',
  './src/vehCard.js',
  './src/heat.js',
  './src/customization.js',
  './src/camera.js',
  './src/university.js',
  './src/build.js',
  './src/phone.js',
  './src/phoneview.js',
  './src/interiors.js',
  './src/props.js',
  './src/publicPlaces.js',
  './src/groceries.js',
  './src/character.js',
  './src/world.js',
  './src/vehicles.js',
  './src/textures.js',
  './src/fx.js',
  './src/mobile.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  // Only handle same-origin game files; never intercept anything else.
  if (new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        // Cache successful responses for next time (e.g. files added later).
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
        }
        return response;
      }).catch(() => {
        // Offline and not cached: navigations get the game shell.
        if (request.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      });
    }),
  );
});
