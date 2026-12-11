// Deliberately minimal: this app shows live-ish financial/personal data, so
// the service worker never caches pages or API responses - only the offline
// fallback shell itself. Its whole job is "don't show the browser's ugly
// offline error," not "work fully offline with stale numbers."
const CACHE_NAME = "mj-shell-v1";
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.add(OFFLINE_URL)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      // Navigation preload (speed, Dec 2026): the browser starts fetching
      // the page while this worker is still waking up, instead of after.
      // Matters most when the installed app is opened cold.
      self.registration.navigationPreload ? self.registration.navigationPreload.enable() : null,
      caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))),
    ]).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    (async () => {
      try {
        const preloaded = await event.preloadResponse;
        if (preloaded) return preloaded;
        return await fetch(event.request);
      } catch {
        return caches.match(OFFLINE_URL);
      }
    })(),
  );
});
