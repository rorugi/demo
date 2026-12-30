// Quechua: Service Worker. Hält eine Kopie der App bereit, damit sie auch offline startet.
// Online kommt die Seite vom Server (so kommen Neuerungen von selbst an), offline aus der Kopie.
// Der Lernfortschritt liegt im Speicher des Browsers und wird hier nie berührt.
const CACHE = 'qu-v1';
const SEITEN = { de: './quechua-trainer.html', es: './quechua-trainer-es.html' };
const CORE = [SEITEN.de, SEITEN.es, './quechua-trainer.webmanifest', './quechua-trainer-es.webmanifest', './quechua-trainer-icon-32.png', './quechua-trainer-icon-180.png', './quechua-trainer-icon-192.png', './quechua-trainer-icon-512.png', './quechua-trainer-icon-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('qu-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.searchParams.has('fresh')) return; // Update-Prüfung der App geht direkt ans Netz
  if (req.mode === 'navigate' || /\/quechua-trainer(-es)?(\.html)?$/.test(url.pathname)) {
    const PAGE = /-es(\.html)?$/.test(url.pathname) ? SEITEN.es : SEITEN.de;
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const net = fetch(new URL(PAGE, location).href, { cache: 'no-cache' })
        .then(async res => { if (res.ok) await cache.put(PAGE, res.clone()); return res; });
      try {
        // bis zu 6 s auf die neueste Fassung warten, sonst die Kopie nehmen
        const res = await Promise.race([net, new Promise((_, rej) => setTimeout(() => rej(new Error('langsam')), 6000))]);
        if (res.ok) return res;
      } catch (_) {}
      net.catch(() => {});
      return (await cache.match(PAGE)) || fetch(req);
    })());
    return;
  }
  // Aufnahmen kommen erst bei Bedarf und bleiben dann offline da
  if (/\/quechua-trainer-ton\/[\w-]+\.mp3$/.test(url.pathname)) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE), hit = await cache.match(req.url);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.status === 200) await cache.put(req.url, res.clone());
      return res;
    })());
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});
