const C = 'tb-v110';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(C).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== 'GET') return;
  // réseau d'abord (données fraîches), cache en secours pour le hors-connexion
  // cache: 'no-cache' : redemande toujours au serveur (GitHub garde sinon une ancienne version 10 minutes)
  e.respondWith(fetch(u.href, { cache: 'no-cache', credentials: 'same-origin' }).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(C).then((c) => c.put(u.pathname.endsWith('vault.json') ? 'vault.json' : e.request, copy)); }
    return r;
  }).catch(() => caches.match(u.pathname.endsWith('vault.json') ? 'vault.json' : e.request, { ignoreSearch: true })));
});
