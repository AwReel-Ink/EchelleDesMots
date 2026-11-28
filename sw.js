// Service worker : l'application fonctionne hors ligne (partie sur ce téléphone).
// Changez VERSION à chaque mise à jour du site pour que les téléphones récupèrent la nouvelle version.
const VERSION = 'echelle-v10';
const SHELL = [
  './', './index.html', './css/style.css', './js/app.js', './js/game.js', './js/net.js', './js/words.js', './js/config.js', './js/relay.js', './js/dico.js', './js/wheel.js', './js/hangman.js',
  './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png'
];
const OPTIONAL = ['./vendor/trystero-nostr.min.js'];
const RUNTIME_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await c.addAll(SHELL);
    for (const u of OPTIONAL) { try { await c.add(u); } catch (err) {} }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  if (!same && !RUNTIME_HOSTS.includes(url.hostname)) return;
  // Réponse immédiate depuis le cache, mise à jour en arrière-plan
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    const hit = await c.match(req, { ignoreSearch: same });
    const net = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()); return r; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const r = await net;
    if (r) return r;
    if (req.mode === 'navigate') return (await c.match('./index.html')) || Response.error();
    return Response.error();
  })());
});
