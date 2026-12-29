/* The small helper that shows an alert while the app is closed, and opens the app without internet on a device whose owner chose to keep mail there. An alert holds only the words this device chose and
 * the place of the email. It keeps only the empty page of the app; the mail itself lies locked, and only a file the person opens is unlocked here. */
"use strict";
const SCREEN = { type: "window", includeUncontrolled: true };
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { /* shown without its words */ }
  const text = (x) => typeof x === "string" ? x.slice(0, 80) : "", title = text(d.title) || self.registration.scope.replace(/^https?:\/\/|\/$/g, "");
  e.waitUntil(self.clients.matchAll(SCREEN).then((l) => {
    const here = l.find((c) => c.visibilityState === "visible" && c.focused); if (here) here.postMessage({ mail: "look" });          // the open app tells it itself, so nobody is alerted twice
    return self.registration.showNotification(title, { tag: text(d.tag) || "mail", icon: "/icon-192.png", badge: "/badge.png", silent: !!here, data: { open: text(d.open) } }).then(() => here ? self.registration.getNotifications({ tag: text(d.tag) || "mail" }).then((n) => n.forEach((x) => x.close())) : undefined);
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close(); const open = (e.notification.data || {}).open || "", at = /^[a-z0-9-]{1,60}\/[0-9a-f]{32}$/.test(open) ? open : "";
  e.waitUntil(self.clients.matchAll(SCREEN).then((l) => { const c = l.find((x) => x.focused) || l[0]; if (!c) return self.clients.openWindow(at ? `/#mail=${at}` : "/"); if (at) c.postMessage({ mail: "open", at }); return c.focus(); }));
});
/* without internet */
const SHELL = "shell", drawer = (k) => new Promise((ok) => { const r = indexedDB.open("mail", 1); r.onupgradeneeded = () => { r.transaction.abort(); }; r.onerror = () => ok(undefined); r.onsuccess = () => { try { const g = r.result.transaction("kept").objectStore("kept").get(k); g.onsuccess = () => { ok(g.result); r.result.close(); }; g.onerror = () => ok(undefined); } catch { ok(undefined); } }; });
self.addEventListener("message", (e) => { const what = (e.data || {}).mail; if (what === "keep") e.waitUntil(caches.open(SHELL).then((c) => c.add("/")).catch(() => undefined)); if (what === "forget") e.waitUntil(caches.delete(SHELL)); });
const file = async (u) => {
  const x = await drawer(`f:${u.searchParams.get("box")}:${u.searchParams.get("id")}:${u.searchParams.get("path")}`), key = x && await drawer("key"); if (!key) return Response.error();
  try { return new Response(await crypto.subtle.decrypt({ name: "AES-GCM", iv: x.iv }, key, x.data), { headers: { "content-type": x.type || "application/octet-stream", "content-disposition": "attachment", "content-security-policy": "default-src 'none'; sandbox", "x-content-type-options": "nosniff" } }); } catch { return Response.error(); }
};
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== self.location.origin) return;
  if (u.pathname === "/" && e.request.mode === "navigate") e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.has(SHELL).then((on) => on ? caches.open(SHELL).then((c) => c.put("/", copy)) : undefined)); } return r; }).catch(async () => (await caches.match("/", { cacheName: SHELL })) || Response.error()));
  else if (u.pathname === "/api/file" && u.searchParams.has("id")) e.respondWith(fetch(e.request).catch(() => file(u)));
});
