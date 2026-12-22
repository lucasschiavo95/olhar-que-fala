// Deixa o site abrir sem internet depois da primeira visita.
const CACHE = 'olhar-que-fala';
const CASCA = ['./', 'estilo.css', 'site.webmanifest', 'icones/olho-192.png',
  'js/app.js', 'js/camera.js', 'js/olhar.js', 'js/pranchas.js', 'js/voz.js', 'vendor/vision_bundle.mjs'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(CASCA)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const guardado = await c.match(e.request, { ignoreSearch: true });
    // O leitor dos olhos (13 MB) não muda: baixa uma vez só, para poupar dados.
    if (guardado && u.pathname.includes('/vendor/')) return guardado;
    try {
      // Confere sempre a versão nova, para não misturar arquivos antigos e novos.
      const r = await fetch(e.request, { cache: 'no-cache' });
      if (r.ok) e.waitUntil(c.put(e.request, r.clone()));
      return r;
    } catch (erro) {
      if (guardado) return guardado;
      throw erro;
    }
  })());
});
