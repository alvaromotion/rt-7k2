// Guarda la app en el teléfono para que abra sin internet (los videos sí necesitan conexión).
// Al publicar cambios, sube el número de CACHE para que los teléfonos boten la copia vieja.
const CACHE = 'rutina-v2';
const SHELL = ['./', './index.html', './manifest.json', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];
const ESPERA_RED = 4000; // ms que se espera a la red antes de usar la copia guardada

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const guardar = (req, res) => caches.open(CACHE).then(c => c.put(req, res)).catch(() => {});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // App propia: primero red (para recibir cambios). Si no hay red, o la señal es tan mala
  // que no responde en 4 s, usa la copia guardada.
  if (url.origin === location.origin) {
    const red = fetch(e.request).then(r => {
      if (r.ok) guardar(e.request, r.clone()); // nunca guarda una página de error
      return r;
    });
    red.catch(() => {}); // si ya se respondió con la copia, un fallo tardío de la red no importa
    const copia = () => caches.match(e.request).then(r => r || caches.match('./index.html'));
    e.respondWith(
      Promise.race([red, new Promise(ok => setTimeout(ok, ESPERA_RED))])
        .then(r => r || caches.match(e.request).then(c => c || red))
        .catch(copia)
    );
    return;
  }
  // Fuentes y miniaturas: copia guardada si existe.
  if (url.host.includes('fonts.g') || url.host === 'i.ytimg.com') {
    e.respondWith(
      caches.match(e.request).then(hit => hit || fetch(e.request).then(r => {
        if (r.ok || r.type === 'opaque') guardar(e.request, r.clone());
        return r;
      }))
    );
  }
});
