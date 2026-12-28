// Hält die App vollständig auf dem Gerät: Sie startet ohne auf das Netz zu warten und läuft auch offline.
// Eine neue Version wird im Hintergrund geladen und erst auf „uebernehmen“ aktiv. Airtable-Daten laufen nie hierüber.
const VERSION = '2.49',
  NAME = 'dividenden-',
  SPEICHER = NAME + VERSION;
const DATEIEN = [
  './',
  'index.html',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'schrift.woff2',
  'css/basis.css',
  'css/mosaik.css',
  'css/bericht.css',
  'css/breit.css',
  'js/sperre.js',
  'js/daten.js',
  'js/rechnen.js',
  'js/vergleich.js',
  'js/geraet.js',
  'js/mosaik.js',
  'js/ansichten.js',
  'js/aktie.js',
  'js/bericht.js',
  'js/auswertung.js',
  'js/planen.js',
  'js/szenarien.js',
  'js/einzeln.js',
  'js/news.js',
  'js/suche.js',
  'js/airtable.js',
  'js/detail.js',
  'js/detail-depot.js',
  'js/dashboards.js',
  'js/investiert.js',
  'js/stand.js',
  'js/methoden.js',
  'js/version.js',
  'js/dialoge.js',
  'js/start.js',
];
// Andere Apps unter derselben Adresse haben eigene Speicher, die bleiben unberührt. Bis Version 2.1 hießen unsere „app-…“.
const meiner = async (x) =>
  x.startsWith(NAME) ||
  (x.startsWith('app-') && (await (await caches.open(x)).keys())[0]?.url.startsWith(self.registration.scope));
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
      .then((k) => Promise.all(k.map(async (x) => x !== SPEICHER && (await meiner(x)) && caches.delete(x))))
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
