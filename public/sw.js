// Offline copy: serve the saved page and schedule first, then refresh them in the background.
const CACHE = "smart-next-train-v1";
const SHELL = ["/", "/manifest.webmanifest", "/icon.svg", "/api/schedule"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.all(SHELL.map((url) => cache.add(url).catch(() => {})));
      // The built page references hashed JS/CSS files; cache those too, so the very first
      // visit is enough to open offline.
      const page = await cache.match("/");
      if (page) {
        const html = await page.text();
        const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
        await Promise.all(assets.map((url) => cache.add(url).catch(() => {})));
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Every page navigation is the same one-page app.
  const key = req.mode === "navigate" ? "/" : url.pathname;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(key);
      const network = fetch(req)
        .then(async (res) => {
          if (res.ok) await cache.put(key, res.clone());
          return res;
        })
        .catch(() => null);
      if (cached) {
        event.waitUntil(network);
        return cached;
      }
      const res = await network;
      return res || new Response("Offline", { status: 503, statusText: "Offline" });
    })(),
  );
});
