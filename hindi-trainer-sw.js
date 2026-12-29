// Hindi in zwölf Schritten: Service Worker. Hält eine Kopie der App bereit, damit sie auch offline startet.
// Online kommt die Seite vom Server (so kommen Neuerungen von selbst an), offline aus der Kopie.
// Der Lernfortschritt liegt im Speicher des Browsers und wird hier nie berührt.
const CACHE = 'hi12-v1';
const PAGE = './hindi-trainer.html';
const CORE = [PAGE, './hindi-trainer.webmanifest', './hindi-trainer-font.woff2', './hindi-trainer-icon-32.png', './hindi-trainer-icon-180.png', './hindi-trainer-icon-192.png', './hindi-trainer-icon-512.png', './hindi-trainer-icon-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('hi12-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.searchParams.has('fresh')) return; // Update-Prüfung der App geht direkt ans Netz
  if (req.mode === 'navigate' || /\/hindi-trainer(\.html)?$/.test(url.pathname)) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const net = fetch(new URL(PAGE, location).href, { cache: 'no-cache' })
        .then(async res => { if (res.ok) await cache.put(PAGE, res.clone()); return res; });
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
  // 3D-Bilder und Aufnahmen sind groß und kommen erst bei Bedarf. ?v= ändert sich mit dem Inhalt, die alte Fassung fliegt dann raus.
  if (/\/hindi-trainer-(raum\.js|ton\/[\w-]+\.mp3)$/.test(url.pathname)) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE), hit = await cache.match(req.url);
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res.ok) {
          for (const k of await cache.keys()) if (new URL(k.url).pathname === url.pathname) await cache.delete(k);
          await cache.put(req.url, res.clone());
        }
        return res;
      } catch (err) {
        const alt = await cache.match(req.url, { ignoreSearch: true });
        if (alt) return alt;
        throw err;
      }
    })());
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});
