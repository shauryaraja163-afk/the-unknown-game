const version="unknown-d207675f6e93";
const files=["Build/WebPlayer.loader.js", "Build/code-00-6722c759133b84.js", "Build/code-01-b6fbaf33d76be5.js", "Build/data-00-63fee4f61fa826.js", "Build/data-01-5b42b98b572965.js", "Build/data-02-09457f151494c4.js", "Build/data-03-5f29e443096500.js", "Build/data-04-a38230478fd3a1.js", "Build/data-05-bc34ed5ffbb22c.js", "Build/data-06-c7dc5c03a95186.js", "Build/data-07-8811b0acb4c715.js", "Build/data-08-b53468653cd99a.js", "Build/data-09-4ec4984be3403d.js", "Build/data-10-a4d98a35a5c3e0.js", "Build/data-11-cbe98d1291e938.js", "Build/data-12-91e0c061808543.js", "Build/framework-00-ced41967b1d51d.js", "boot.js", "door.png", "favicon.png", "game-files.js", "game.webmanifest", "icon-192.png", "icon-512.png", "index.html", "licenses/Inter-LICENSE.txt", "licenses/NotoSerif-LICENSE.txt", "licenses/RobotoMono-LICENSE.txt", "mono.ttf", "notes.html", "player.js", "serif.ttf", "shell.css", "street.png"];
const root = self.registration.scope;
const prefix = 'the-unknown:' + root + ':';
const storeName = prefix + version;
const supported = new Set(files.map(path => new URL(path, root).href));
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const entry of await caches.keys()) {
    if (entry.startsWith(prefix) && entry !== storeName) await caches.delete(entry);
  }
  await self.clients.claim();
})()));
// Only the shipped game files are eligible. Auth, saves and room traffic bypass this.
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('Authorization')) return;
  let href = req.url === root ? new URL('index.html',root).href : req.url;
  if (!supported.has(href)) return;
  event.respondWith((async () => {
    let cache;
    try {
      cache = await caches.open(storeName);
      const cached = await cache.match(href);
      if (cached) return cached;
    } catch {}
    const response = await fetch(req);
    if (cache && response.status === 200 && response.type === 'basic') {
      try { await cache.put(href,response.clone()); } catch {}
    }
    return response;
  })());
});
