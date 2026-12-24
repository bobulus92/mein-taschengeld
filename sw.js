/* Mein Taschengeld – Service Worker: App-Dateien offline cachen.
 * Bei Updates CACHE-Version erhöhen, dann ersetzt die neue Version die alte. */
var CACHE = 'mein-taschengeld-v1';
var FILES = [
  '.',
  'index.html',
  'style.css',
  'logic.js',
  'app.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png'
];

self.addEventListener('install', function (ev) {
  ev.waitUntil(
    caches.open(CACHE).then(function (cache) { return cache.addAll(FILES); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (ev) {
  ev.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        return k === CACHE ? null : caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (ev) {
  if (ev.request.method !== 'GET') return;
  var url = new URL(ev.request.url);
  if (url.origin !== self.location.origin) return; // keine externen Requests
  ev.respondWith(
    caches.match(ev.request, { ignoreSearch: true }).then(function (hit) {
      var net = fetch(ev.request).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) { cache.put(ev.request, copy); });
        }
        return res;
      }).catch(function () { return hit; });
      // Cache zuerst (schnell + offline), Netz aktualisiert im Hintergrund.
      return hit || net;
    })
  );
});
