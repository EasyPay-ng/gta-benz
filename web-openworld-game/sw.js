// NOVA HIGH — offline service worker.
//
// Caches the whole game so it launches with no network after the first visit.
// The old MetroVenture cache is deleted on activate, so anyone who played the
// previous game gets the new build instead of a stale cached copy.

const CACHE = 'nova-high-v1';

const PRECACHE = [
  './',
  './index.html',
  './style.css',
  './game.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './vendor/three.module.min.js',
  './src/util.js',
  './src/data.js',
  './src/state.js',
  './src/progression.js',
  './src/worldgen.js',
  './src/school.js',
  './src/combat.js',
  './src/crimes.js',
  './src/story.js',
  './src/textures.js',
  './src/world.js',
  './src/character.js',
  './src/fx.js',
  './src/audio.js',
  './src/input.js',
  './src/player.js',
  './src/enemies.js',
  './src/vehicles.js',
  './src/ui.js',
  './media/audio/vo_intro_1.mp3',
  './media/audio/vo_intro_2.mp3',
  './media/audio/vo_intro_3.mp3',
  './media/audio/vo_title.mp3',
  './media/audio/vo_ada_hint.mp3',
  './media/audio/vo_hollow_taunt.mp3',
  './media/audio/vo_news_1.mp3',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      }).catch(() => {
        if (request.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      });
    }),
  );
});
