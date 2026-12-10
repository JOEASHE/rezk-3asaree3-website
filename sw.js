// sw.js — Simple offline cache for the static site (PWA)
const CACHE = "rezk-v1";
const CORE = ["index.html", "css/style.css", "js/config.js", "js/store.js", "js/menu.js", "js/cart.js", "js/admin.js", "js/main.js", "data/menu.json", "data/settings.json"];

// Cache the core files when the service worker installs
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

// Serve from cache first, then network
self.addEventListener("fetch", e => {
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request)));
});
