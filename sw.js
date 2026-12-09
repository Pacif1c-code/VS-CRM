/* Offline-Zwischenspeicher. Lädt nur Dateien dieser App, keine fremden Adressen. */
var CACHE = 'vs-crm-8.0.0.0';
var DATEIEN = [
  './',
  'index.html',
  'manifest.webmanifest',
  'assets/css/app.css',
  'assets/js/db.js',
  'assets/js/app.js',
  'assets/fonts/mazius-display-regular.woff2',
  'assets/fonts/great-vibes-400.woff2',
  'assets/fonts/montserrat-variable.woff2',
  'assets/icons/app-icon-180.png',
  'assets/icons/app-icon-512.png',
  'assets/platzhalter/logo.svg',
  'assets/platzhalter/discokugel.svg'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(DATEIEN); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('vs-crm-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

/* Zuerst aus dem Zwischenspeicher antworten, im Hintergrund aktualisieren */
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(req, { ignoreSearch: true }).then(function (treffer) {
      var netz = fetch(req).then(function (antwort) {
        if (antwort && antwort.ok && antwort.type === 'basic') c.put(req, antwort.clone());
        return antwort;
      }).catch(function () { return treffer || c.match('index.html'); });
      return treffer || netz;
    });
  }));
});
