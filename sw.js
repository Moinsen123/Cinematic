// Service Worker: Die App startet auch ohne Internet.
// Online wird immer zuerst die neueste Version geholt, deshalb wirken Uploads beim nächsten Neuladen.
const CACHE = 'cinematic-v7';
const DATEIEN = [
  './', 'index.html', 'manifest.webmanifest',
  'css/basis.css', 'css/layout.css', 'css/komponenten.css', 'css/sonne.css', 'css/karte.css', 'css/ideen.css', 'css/planung.css',
  'js/speicher.js', 'js/standort.js', 'js/wetter.js', 'js/sonne.js', 'js/gelaende.js', 'js/horizont.js', 'js/timeline.js',
  'js/karte.js', 'js/drehzeiten.js', 'js/equipment.js', 'js/fotos.js', 'js/orte.js', 'js/shotlists.js', 'js/ideendaten.js',
  'js/ideen.js', 'js/einstellungen.js', 'js/router.js', 'js/app.js',
  'lib/suncalc.js', 'lib/maplibre-gl.js', 'lib/maplibre-gl.css',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'
];
const WARTEN = 4000; // bei sehr langsamem Netz danach die gespeicherte Datei nehmen

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(DATEIEN.map((d) => new Request(d, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // Nur eigene alte Speicher löschen: auf github.io teilen sich alle Projekte eine Adresse
  e.waitUntil(caches.keys()
    .then((namen) => Promise.all(namen.filter((n) => n.startsWith('cinematic-') && n !== CACHE).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

// Wetter, Karte und Geländedaten (fremde Adressen) laufen nicht über den Service Worker
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;

  const netz = fetch(e.request.url, { cache: 'no-cache' }).then(async (antwort) => {
    if (antwort.ok) {
      const c = await caches.open(CACHE);
      await c.put(e.request.url, antwort.clone()).catch(() => {});
    }
    return antwort;
  });
  e.waitUntil(netz.catch(() => {}));

  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const alt = await c.match(e.request.url, { ignoreSearch: true }) ||
      (e.request.mode === 'navigate' ? await c.match('index.html') : undefined);
    if (!alt) return netz;
    const frist = new Promise((ok) => setTimeout(ok, WARTEN, alt));
    return Promise.race([netz.then((a) => a.ok ? a : alt), frist]).catch(() => alt);
  })());
});
