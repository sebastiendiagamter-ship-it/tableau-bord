const C = 'tb-v282';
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
// ---- notifications : message chiffré envoyé par le script Google (titre, texte, nombre de nouveautés non lues) ----
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { t: 'Tableau de bord', b: e.data ? e.data.text() : '' }; }
  const n = +d.n || 0;
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.t || 'Tableau de bord', { body: d.b || 'Nouveauté dans ton tableau de bord', tag: d.id || 'nouv', data: { id: d.id || '' }, icon: 'icon-192.png', badge: 'icon-192.png' }),
    self.navigator && self.navigator.setAppBadge ? (n ? self.navigator.setAppBadge(n) : self.navigator.clearAppBadge()).catch(() => {}) : null, // pastille sur l'icône
    self.clients.matchAll({ type: 'window' }).then((cs) => cs.forEach((c) => c.postMessage({ nvMaj: 1 }))),
  ]));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close(); const id = (e.notification.data && e.notification.data.id) || '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    const c = cs.find((x) => x.url.startsWith(self.registration.scope));
    if (c) { c.postMessage({ nv: id }); return c.focus(); }
    return self.clients.openWindow('./?nv=' + encodeURIComponent(id));
  }));
});
