const CACHE = 'railway-live-bd-v8';
const ASSETS = ['./','./index.html','./manifest.json','./css/style.css','./js/data.js','./js/i18n.js','./js/store.js','./js/map.js','./js/app.js','./assets/fonts/HindSiliguri.ttf','./assets/fonts/SolaimanLipi.ttf','./assets/train-hero.webp','./assets/icons/icon-192.png','./assets/icons/icon-512.png','./offline.html','./assets/leaflet/leaflet.css','./assets/leaflet/leaflet.js','./assets/leaflet/images/marker-icon.png','./assets/leaflet/images/marker-icon-2x.png','./assets/leaflet/images/marker-shadow.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(res => {
    const copy = res.clone();
    caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
    return res;
  }).catch(() => caches.match(e.request).then(r => r || (e.request.mode === 'navigate' ? caches.match('./offline.html','./assets/leaflet/leaflet.css','./assets/leaflet/leaflet.js','./assets/leaflet/images/marker-icon.png','./assets/leaflet/images/marker-icon-2x.png','./assets/leaflet/images/marker-shadow.png') : undefined))));
});
