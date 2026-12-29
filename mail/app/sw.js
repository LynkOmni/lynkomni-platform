/* The small helper that shows an alert while the app is closed. It keeps nothing and reads no mail: an alert holds only the words this device chose and the place of the email. */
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
