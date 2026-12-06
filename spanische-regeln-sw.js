// Spanische Regeln – Trainer: Service Worker. Hält eine Kopie der Seite bereit, damit sie auch offline startet.
// Online kommt die Seite vom Server (so kommen Neuerungen von selbst an), offline aus der Kopie.
// Der Lernfortschritt wird hier nie berührt: er liegt im Speicher des Browsers.
const CACHE = 'srt-v1';
const FONTS = 'srt-fonts';
const PAGE = './spanische-regeln.html';
const CORE = [PAGE, './spanische-regeln.webmanifest', './spanische-regeln-icon-192.png', './spanische-regeln-icon-512.png', './spanische-regeln-icon-maskable-512.png', './spanische-regeln-icon-180.png', './spanische-regeln-icon-32.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('srt-') && k !== CACHE && k !== FONTS).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Google Fonts: gespeicherte Kopie verwenden, im Hintergrund auffrischen
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate' || /\/spanische-regeln(\.html)?$/.test(url.pathname)) {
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
