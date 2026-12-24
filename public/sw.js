// Network first, cache fallback, so the app opens offline after one visit. Same-origin GET requests only.
const CACHE = "fresh-start-planner-v1";
// Files cached on install so the app can be installed and opened offline even before the first reload.
const PRECACHE = ["/", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/maskable-192.png", "/icons/maskable-512.png", "/favicon.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(PRECACHE.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

// The page tells us which files it loaded, so the first visit is fully cached.
self.addEventListener("message", (e) => {
  if (!e.data || e.data.type !== "cache" || !Array.isArray(e.data.urls)) return;
  const urls = e.data.urls.filter((u) => typeof u === "string").slice(0, 60);
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      Promise.all(urls.map((u) => {
        const url = new URL(u, self.location.origin);
        return url.origin === self.location.origin ? c.add(url.pathname + url.search).catch(() => {}) : null;
      })),
    ),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || (req.mode === "navigate" ? caches.match("/") : Response.error()))),
  );
});
