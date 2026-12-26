// Hält die App vollständig auf dem Gerät: Sie startet ohne auf das Netz zu warten und läuft auch offline.
// Eine neue Version wird im Hintergrund geladen und erst auf „uebernehmen“ aktiv. Airtable-Daten laufen nie hierüber.
const VERSION = '1.6',
  SPEICHER = 'app-' + VERSION;
const DATEIEN = [
  './',
  'index.html',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'schrift.woff2',
  'css/basis.css',
  'css/mosaik.css',
  'js/daten.js',
  'js/rechnen.js',
  'js/mosaik.js',
  'js/ansichten.js',
  'js/auswertung.js',
  'js/airtable.js',
  'js/detail.js',
  'js/version.js',
  'js/dialoge.js',
  'js/start.js',
];
self.addEventListener('install', (e) =>
  e.waitUntil(caches.open(SPEICHER).then((c) => c.addAll(DATEIEN.map((d) => new Request(d, { cache: 'reload' }))))),
);
self.addEventListener('message', (e) => {
  if (e.data === 'uebernehmen') self.skipWaiting();
});
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((k) => Promise.all(k.filter((x) => x.startsWith('app-') && x !== SPEICHER).map((x) => caches.delete(x))))
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('/version.json')) return;
  e.respondWith(
    caches
      .open(SPEICHER)
      .then((c) => c.match(e.request, { ignoreSearch: true }))
      .then((a) => a || fetch(e.request)),
  );
});
