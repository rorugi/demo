// Vietnamesisch für den Urlaub: Service Worker. Hält eine Kopie der App bereit, damit sie auch offline startet.
// Online kommt die Seite vom Server (so kommen Neuerungen von selbst an), offline aus der Kopie.
// Der Lernfortschritt liegt im Speicher des Browsers und wird hier nie berührt.
const CACHE = 'usvi-v2';
const PAGE = './urlaubssprache-vi.html';
const CORE = [PAGE, './urlaubssprache-vi.webmanifest', './urlaubssprache-vi-icon-32.png', './urlaubssprache-vi-icon-180.png', './urlaubssprache-vi-icon-192.png', './urlaubssprache-vi-icon-512.png', './urlaubssprache-vi-icon-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('usvi-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate' || /\/urlaubssprache-vi(\.html)?$/.test(url.pathname)) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const net = fetch(new URL(PAGE, location).href, { cache: 'no-cache' })
        .then(res => { if (res.ok) cache.put(PAGE, res.clone()); return res; });
      try {
        // bis zu 3 s auf die neueste Fassung warten, sonst die Kopie nehmen
        const res = await Promise.race([net, new Promise((_, rej) => setTimeout(() => rej(new Error('langsam')), 3000))]);
        if (res.ok) return res;
      } catch (_) {}
      net.catch(() => {});
      return (await cache.match(PAGE)) || fetch(req);
    })());
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});
