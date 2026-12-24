/* LynkOmni Lite's service worker (LITE UPDATE 96; catalog/lite.v1.json web_app). It keeps only the app's own public files, one cache
   for each version. web/litesite.mjs fills in the version, the files every visit needs and every file it may keep. */
const VERSION = "__VERSION__", PREFIX = "__PREFIX__", CACHE = PREFIX + VERSION;
const SHELL = __SHELL__, FILES = new Set(__FILES__), LANGS = __LANGS__;
const base = new URL("./", self.location.href);
const nameOf = (url) => { const u = new URL(url, base); return u.origin === base.origin && u.pathname.startsWith(base.pathname) && !u.search ? u.pathname.slice(base.pathname.length) || null : null; };
const older = async () => (await caches.keys()).filter((k) => k.startsWith(PREFIX) && k !== CACHE);

self.addEventListener("install", (e) => e.waitUntil((async () => {
  const cache = await caches.open(CACHE), want = new Set(SHELL), old = await older();
  for (const k of old) for (const r of await (await caches.open(k)).keys()) {          // the languages and fonts this person already has
    const n = nameOf(r.url), lang = n && /(?:^|\/)lang\/([\w-]+)\./.exec(n);
    if (lang && LANGS[lang[1]]) want.add(LANGS[lang[1]]); else if (n && FILES.has(n)) want.add(n);
  }
  try {
    await Promise.all([...want].map(async (n) => {
      if (!n.endsWith("shell.html")) for (const k of old) { const hit = await (await caches.open(k)).match(new URL(n, base)); if (hit) return cache.put(new URL(n, base), hit); }   // unchanged: its name holds its fingerprint
      const r = await fetch(new URL(n, base), { cache: n.endsWith("shell.html") ? "no-cache" : "default" });
      if (!r.ok) throw new Error(n);
      return cache.put(new URL(n, base), r);
    }));
  } catch (err) { await caches.delete(CACHE); throw err; }                              // something did not arrive: the old version stays
})()));
self.addEventListener("activate", (e) => e.waitUntil((async () => { for (const k of await older()) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener("fetch", (e) => {
  const r = e.request; if (r.method !== "GET") return;
  if (r.mode === "navigate") {                                                          // a page of the website: the newest from the network; without internet, or when it is very slow, the app kept here opens the same address
    const u = new URL(r.url); if (u.origin !== base.origin || /\.\w+$/.test(u.pathname)) return;
    e.respondWith((async () => {
      const shell = () => caches.open(CACHE).then((c) => c.match(new URL(SHELL[0], base)));
      const slow = new Promise((done) => setTimeout(() => shell().then((x) => x && done(x)), 4000));
      try { return await Promise.race([fetch(r), slow]); } catch { return (await shell()) ?? Response.error(); }
    })());
    return;
  }
  const n = nameOf(r.url);
  if (!n || !FILES.has(n)) return;                                                      // anything else is the network's own business and is never kept
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), hit = await cache.match(new URL(n, base));
    if (hit) return hit;
    const got = await fetch(r);
    if (got.ok) await cache.put(new URL(n, base), got.clone());
    return got;
  })());
});
self.addEventListener("message", (e) => {
  if (e.data?.type === "take-over") self.skipWaiting();
  if (e.data?.type === "keep") e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const u of e.data.urls ?? []) { const n = nameOf(u); if (n && FILES.has(n) && !(await cache.match(new URL(n, base)))) await cache.add(new URL(n, base)).catch(() => undefined); }
  })());
});
