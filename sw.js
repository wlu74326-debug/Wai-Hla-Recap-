const APP_VERSION = "5.5.0";
const CACHE_NAME = "wai-hla-recap-v" + APP_VERSION;
const APP_ASSETS = [
  "./", "./index.html", "./manifest.json",
  "./icon-192.png", "./icon-512.png",
  "./01.ttf", "./02.ttf", "./03.ttf", "./04.ttf", "./06.ttf", "./08.ttf", "./13.ttf"
];
self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(APP_ASSETS)));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("message", (e) => { if (e.data?.type === "SKIP_WAITING") self.skipWaiting(); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request).then((r) => {
      if (r && r.status === 200) { const cp = r.clone(); caches.open(CACHE_NAME).then((c) => c.put(e.request, cp)); }
      return r;
    }).catch(() => caches.match(e.request).then((c) => c || caches.match("./index.html")))
  );
});
