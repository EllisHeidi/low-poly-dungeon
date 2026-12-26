// Lets the installed game start without internet. It runs beside the page.
// Code: always the newest from the site, and the saved copy only when there is no connection.
// Sounds, pictures and fonts: the saved copy at once, and a fresh one is fetched for next time.
const BOX = 'dungeon',
  HEAVY = /\.(mp3|webp|png|woff2|glb)$|\/js\/lib\//;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (
    e.request.method !== 'GET' ||
    url.origin !== location.origin ||
    url.pathname.startsWith('/api/') ||
    e.request.headers.has('range')
  )
    return;
  const saved = () => caches.match(e.request, { ignoreSearch: true });
  const fresh = fetch(e.request).then(async (r) => {
    if (r.status === 200) await (await caches.open(BOX)).put(url.origin + url.pathname, r.clone());
    return r;
  });
  if (HEAVY.test(url.pathname)) {
    e.waitUntil(fresh.catch(() => {}));
    e.respondWith(saved().then((s) => s ?? fresh));
  } else e.respondWith(fresh.catch(async () => (await saved()) ?? Response.error()));
});
