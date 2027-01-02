// Nachklang service worker: makes the app files available offline.
// Always try the network first (so updates arrive immediately) and only
// fall back to the cache when offline. Spotify requests never use the cache.
const CACHE = "nachklang-v28";
const SHELL = [
  "./",
  "index.html",
  "css/app.css",
  "css/design.css",
  "css/cinema.css",
  "js/app.js",
  "js/adjust.js",
  "js/api.js",
  "js/auth.js",
  "js/beat.js",
  "js/cache.js",
  "js/calm.js",
  "js/cinema.js",
  "js/color.js",
  "js/config.js",
  "js/demo.js",
  "js/desktop.js",
  "js/echo.js",
  "js/embed.js",
  "js/facts.js",
  "js/gate.js",
  "js/home.js",
  "js/icons.js",
  "js/library.js",
  "js/links.js",
  "js/listening.js",
  "js/log.js",
  "js/looks.js",
  "js/motion.js",
  "js/phone.js",
  "js/picker.js",
  "js/play.js",
  "js/radio.js",
  "js/scapes.js",
  "js/scenes.js",
  "js/scroll.js",
  "js/shaders.js",
  "js/speaker.js",
  "js/stages.js",
  "js/stats.js",
  "js/store.js",
  "js/sync.js",
  "js/taste.js",
  "js/themes.js",
  "js/titles.js",
  "js/ui.js",
  "js/worlds.js",
  "fonts/onest-latin-wght-normal.woff2",
  "fonts/fraunces-latin-wght-normal.woff2",
  "fonts/fraunces-latin-wght-italic.woff2",
  "fonts/barlow-condensed-latin-600-normal.woff2",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "no-cache" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;

  // navigation requests must not get extra fetch options
  const fresh = e.request.mode === "navigate" ? fetch(e.request) : fetch(e.request, { cache: "no-cache" });
  e.respondWith(
    fresh
      .then((res) => {
        if (res.ok && url.search === "") {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || (e.request.mode === "navigate" ? caches.match("index.html") : Response.error()))
  );
});
