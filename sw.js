// Transcal: guarda una copia de la app en el dispositivo para que abra sin internet.
// Con internet siempre intenta traer la versión más nueva; sin internet usa la copia guardada.
const CACHE = 'transcal-v2';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => Promise.all(CORE.map(url => cache.add(url).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('transcal-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // La página: primero internet (para tener la versión nueva). Si no hay señal, o la red
  // tarda más de 3 segundos, abre la copia guardada (y la red la actualiza para la próxima vez).
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const cached = await caches.match('./index.html') || await caches.match('./');
      const net = fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./index.html', copy)); }
        return res;
      });
      if (!cached) return net.catch(() => new Response('Sin conexión y sin copia guardada. Abre Transcal una vez con internet.', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } }));
      const timeout = new Promise(resolve => setTimeout(() => resolve(cached), 3000));
      event.waitUntil(net.catch(() => null));
      return Promise.race([net.catch(() => cached), timeout]);
    })());
    return;
  }

  // Tipografías de Google: usa la guardada y actualiza en segundo plano
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.open(CACHE).then(cache =>
        cache.match(req).then(hit => {
          const net = fetch(req).then(res => { cache.put(req, res.clone()); return res; }).catch(() => hit);
          return hit || net;
        })
      )
    );
    return;
  }

  // Íconos, manifest y demás archivos propios: copia guardada, o internet si no la hay
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      }))
    );
  }
});
