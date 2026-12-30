/** Alerts on this device while the app is closed. Asked for only when the person switches it on, through LynkOmni's own card first, and switched off again on this device alone. */
import { under } from "./base.js";
import { AccessGate, accessState } from "../../ts/src/permissions.js";
import type { Ask } from "./door.js";
/** install: an iPhone or iPad does it only once the app is on the Home Screen; no: this browser can't; off_server: not set up on the server. */
export type Closed = "on" | "off" | "blocked" | "install" | "no" | "off_server";
const bytes = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
export class ClosedAlerts {
  state: Closed = "no"; private key = "";
  constructor(private ask: Ask, private root: () => HTMLElement, private t: (k: string) => string, private icon: (id: string) => string, private words: { fresh: string; vip: string; called: string; soon: string }) {}
  private static can(): boolean { return "serviceWorker" in navigator && "PushManager" in globalThis && "Notification" in globalThis; }
  /** Looks how it stands. A device that is on tells the server again, because browsers change its address now and then. */
  async look(): Promise<Closed> {
    if (!ClosedAlerts.can()) return this.state = "standalone" in navigator && !(navigator as { standalone?: boolean }).standalone ? "install" : "no";
    const a = await this.ask("me.push", {}); this.key = (a.v as { key?: string } | undefined)?.key ?? ""; if (!this.key) return this.state = "off_server"; const on = await (await navigator.serviceWorker.getRegistration(under("") || "/"))?.pushManager.getSubscription(); if (await accessState("notifications") === "blocked") return this.state = "blocked"; return this.state = on && await this.tell(on) ? "on" : "off";
  }
  async turn(on: boolean): Promise<Closed> {
    if (!on) { const s = await (await navigator.serviceWorker.getRegistration(under("") || "/"))?.pushManager.getSubscription(); if (s) { await this.ask("me.push.off", { endpoint: s.endpoint }); await s.unsubscribe(); } return this.state = "off"; }
    const d = await new AccessGate({ root: this.root, t: () => this.t, device: "own", icon: this.icon }).need("notifications"); if (d !== "use") return this.state = await accessState("notifications") === "blocked" ? "blocked" : "off";
    try { await navigator.serviceWorker.register(under("/sw.js"), { scope: under("") || "/" }); const r = await navigator.serviceWorker.ready, old = await r.pushManager.getSubscription(), s = old ?? await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(this.key) }); return this.state = await this.tell(s) ? "on" : "off"; } catch { return this.state = await accessState("notifications") === "blocked" ? "blocked" : "off"; }
  }
  private async tell(s: PushSubscription): Promise<boolean> { const j = s.toJSON(); return !(await this.ask("me.push.on", { device: { endpoint: s.endpoint, p256dh: j.keys?.["p256dh"] ?? "", auth: j.keys?.["auth"] ?? "", zone: Intl.DateTimeFormat().resolvedOptions().timeZone, words: this.words } })).error; }
  /** Alerts that still stand on the locked screen go away once the app is open. */
  async clear(): Promise<void> { if (!ClosedAlerts.can()) return; for (const n of await (await navigator.serviceWorker.getRegistration(under("") || "/"))?.getNotifications() ?? []) n.close(); }
}
