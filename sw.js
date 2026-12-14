const CACHE = 'gym-pwa-v4';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Aviso de fin de descanso. La página le envía los milisegundos y, si para entonces la app no está
// a la vista, muestra una notificación que vibra. waitUntil mantiene vivo el service worker mientras
// espera (los navegadores lo permiten unos minutos como máximo).
let rest = null;
function cancelRest() { if (rest) { clearTimeout(rest.timer); rest.done(); rest = null; } }

self.addEventListener('message', e => {
  const d = e.data || {};
  if (d.type === 'rest-cancel') { cancelRest(); return; }
  if (d.type !== 'rest-start') return;
  cancelRest();
  const ms = Math.min(Math.max(0, d.ms | 0), 290000);
  e.waitUntil(new Promise(done => {
    const timer = setTimeout(async () => {
      rest = null;
      try {
        const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        if (!wins.some(c => c.visibilityState === 'visible')) {
          await self.registration.showNotification(d.title || '¡Descanso terminado!', {
            body: d.body || 'Toca para volver a tu rutina',
            icon: 'icons/icon-192.png', badge: 'icons/icon-192.png',
            tag: 'rest-timer', renotify: true,
            vibrate: [300, 150, 300, 150, 300]
          });
        }
      } catch (_) { /* sin permiso de notificaciones: no se puede avisar */ }
      done();
    }, ms);
    rest = { timer, done };
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(wins =>
    wins.length ? wins[0].focus() : self.clients.openWindow('./')
  ));
});

// Cache primero; si no está, red; y si falla, la página principal (modo offline)
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      if (res.ok && new URL(e.request.url).origin === location.origin) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match('./index.html')))
  );
});
