// Raeomatic offline. After one visit the page, its fonts and its icons are kept on this device.
//  - The page itself is fetched fresh whenever there's a connection, so an update shows up the next
//    time the game is opened. With no connection, or a very slow one, the kept copy opens instead.
//  - Fonts, icons and the manifest are served from the kept copy and refreshed in the background.
// Your sky never passes through here: it lives in the browser's localStorage, and saves to an account or a save
// place go straight to it.
//  - The Constellation library is fetched fresh when there's a connection, and kept for when there isn't.
const CACHE = "goal-galaxy-shell-v2";
const SHELL = [
  "./",
  "manifest.webmanifest",
  "fonts/bebas-neue-latin-400-normal.woff2",
  "fonts/courier-prime-latin-400-normal.woff2",
  "fonts/courier-prime-latin-700-normal.woff2",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/apple-touch-icon.png"
];
const WAIT_MS = 4000;      // how long to wait for the network before opening the kept page

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith("goal-galaxy-shell-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  // Saves go straight to the save place, never through the kept copies: a call with the device pass, or anything
  // outside the game's own folder (the arcade's /index.php?rest_route=…, a WordPress site's API).
  if (req.headers.has("X-Starmatic-Token") || !url.href.startsWith(self.registration.scope) || url.pathname.endsWith(".php")) return;
  // On raeomatic.com the game shares its folder with WordPress: only the game's own page is kept, never /wp-admin/ or another page
  const home = new URL(self.registration.scope).pathname, isPage = url.pathname === home || url.pathname === home + "index.html";
  if (!isPage && (req.mode === "navigate" || url.pathname.endsWith("/") || url.pathname.startsWith(home + "wp-"))) return;
  e.respondWith(isPage ? page(req) : url.pathname.includes("/constellations/") ? fresh(req) : kept(req));
});

// The page: network first, the kept copy if that fails or takes too long.
async function page(req){
  const cache = await caches.open(CACHE);
  const net = fetch(req.url, {cache: "no-cache"}).then(r => { if (r.ok) cache.put("./", r.clone()); return r; });
  net.catch(() => {});
  try {
    const r = await Promise.race([net, new Promise(done => setTimeout(done, WAIT_MS, null))]);
    if (r && r.ok) return r;
  } catch (err) {}
  const copy = await cache.match("./");
  if (copy) return copy;
  return net.catch(() => new Response("Raeomatic needs a connection the first time it opens.", {status: 503, headers: {"Content-Type": "text/plain"}}));
}
// The Constellation library (constellations/): the newest copy when there's a connection, so new ones show up
// right away; the copy kept from the last visit when there isn't.
async function fresh(req){
  const cache = await caches.open(CACHE);
  try {
    const r = await fetch(req.url, {cache: "no-cache"});
    if (r.ok) cache.put(req.url, r.clone());
    return r;
  } catch (err) {
    return (await cache.match(req.url)) || Response.error();
  }
}
// Everything else: the kept copy right away, refreshed in the background.
async function kept(req){
  const cache = await caches.open(CACHE);
  const copy = await cache.match(req);
  const net = fetch(req).then(r => { if (r.ok) cache.put(req, r.clone()); return r; }).catch(() => null);
  return copy || (await net) || Response.error();
}
