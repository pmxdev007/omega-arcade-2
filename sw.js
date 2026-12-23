/* Omega Arcade 2: lets saved games run without internet and hands freshly
   downloaded games to the player. The site itself always comes from the network
   first, so updates show up straight away. */
const SHELL = "oa2-shell", ART = "oa2-art", SAVED = "oa2-saved", PLAY = "oa2-play";
const root = new URL("./", self.location).href;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

const keep = (name, req, res) => caches.open(name).then(c => c.put(req, res)).catch(() => {});

async function networkFirst(e, key) {
  try {
    const res = await fetch(e.request);
    if (res.ok) e.waitUntil(keep(SHELL, key, res.clone()));
    return res;
  } catch (err) {
    const old = await (await caches.open(SHELL)).match(key);
    if (old) return old;
    throw err;
  }
}

async function artwork(e) {
  const old = await (await caches.open(ART)).match(e.request.url);
  const fresh = fetch(e.request).then(res => {
    if (res.status === 200) e.waitUntil(keep(ART, e.request.url, res.clone()));
    return res;
  });
  if (old) { e.waitUntil(fresh.catch(() => {})); return old; }
  return fresh;
}

async function game(e) {
  const plain = e.request.url.split(/[?#]/)[0];
  const ready = await (await caches.open(PLAY)).match(plain);
  if (ready && Date.now() - Number(ready.headers.get("x-oa2-at")) < 60000) return ready;
  try { return await fetch(e.request); }
  catch (err) {
    const saved = await (await caches.open(SAVED)).match(plain);
    if (saved) return saved;
    throw err;
  }
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || !req.url.startsWith(root) || req.headers.has("x-oa2") || req.headers.has("range")) return;
  const path = req.url.slice(root.length).split(/[?#]/)[0];
  if (path === "" || path === "index.html") e.respondWith(networkFirst(e, root));
  else if (path === "info.json" || path === "arcade.cmd") e.respondWith(networkFirst(e, root + path));
  else if (path.startsWith("thumbnails/")) e.respondWith(artwork(e));
  else if (req.mode === "navigate" && /\.html?$/i.test(path)) e.respondWith(game(e));
});
