// Indologie-Prüfungsvorbereitung: Service Worker. Hält eine Kopie der Seite bereit, damit sie auch offline startet.
// Online kommt die Seite vom Server (so kommen Neuerungen von selbst an), offline aus der Kopie.
// Lernstand und Folienbilder werden hier nie berührt: sie liegen im Speicher des Browsers.
const CACHE = 'indo-v3';
const PAGE = './indologie-pruefungsvorbereitung.html';
const CORE = [PAGE, './indologie-pruefungsvorbereitung.webmanifest', './indologie-icon-192.png', './indologie-icon-512.png', './indologie-icon-maskable-512.png', './indologie-icon-180.png', './indologie-icon-32.png',
  './pdfjs/pdf.min.js', './pdfjs/pdf.worker.min.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('indo-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (/-version\.json$/.test(url.pathname)) return; // Versionsprüfung immer direkt vom Server
  if (url.searchParams.has('neu')) { // Update: frische Seite holen und als Kopie ablegen, ohne Zeitlimit
    e.respondWith(fetch(new URL(PAGE, location).href, { cache: 'reload' }).then(async res => { if (res.ok) await (await caches.open(CACHE)).put(PAGE, res.clone()); return res; }));
    return;
  }
  if (req.mode === 'navigate' || /\/indologie-pruefungsvorbereitung(\.html)?$/.test(url.pathname)) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const net = fetch(new URL(PAGE, location).href, { cache: 'no-cache' })
        .then(res => { if (res.ok) cache.put(PAGE, res.clone()); return res; });
      try {
        // bis zu 3 s auf die neueste Fassung warten, sonst die Kopie nehmen (der Download aktualisiert sie trotzdem)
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
