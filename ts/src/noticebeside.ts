/** NOTICE on staff phones (owner 2026-12-29, points 148 and 149): phones side by side ring once, and what may be taken from the top bar with
 *  the copy icon. The port of core/notice_device.py; contract/vectors/notice-device.v1.json proves the two agree. */
import { NOTICE_DEVICE } from "./noticedevices.generated.js";
import { noticeFamily } from "./notice.js";
import { NOTICE } from "./notice.generated.js";
import { MESSAGES } from "./parts.generated.js";

export interface CounterPhone { id: string; role: string; used: number; heard: number }
/** Which of the phones at one counter rings; every other one of the same role lights up. */
export function ringOrLight(me: string, phones: readonly CounterPhone[], kind: string, now: number): "ring" | "light" {
  const b = NOTICE_DEVICE.beside, mine = phones.find((p) => p.id === me);
  if (!mine || !(b.families as readonly string[]).includes(noticeFamily(kind))) return "ring";
  const near = phones.filter((p) => p.role === mine.role && (p.id === me || (now - p.heard >= 0 && now - p.heard <= b.heard_s)));
  return near.reduce((a, p) => (p.used > a.used || (p.used === a.used && p.id < a.id) ? p : a)).id === me ? "ring" : "light";
}
export function mayCopyFrom(kind: string, what: string, value: string, o: { words?: string; private?: boolean; own?: readonly string[] } = {}): boolean {
  const area = MESSAGES.kinds[kind]?.area ?? "security", a = (NOTICE.areas as Record<string, { sensitive: boolean }>)[area];
  if (!(NOTICE_DEVICE.copy.kinds as readonly string[]).includes(what) || (o.words ?? "full") !== "full" || !value || o.private || kind.startsWith("health_") || !a || a.sensitive) return false;
  return what !== "link" || (value.startsWith("https://") && (o.own ?? []).includes(value.slice(8).split(/[/?#]/)[0]!));
}

// ---- the phones at one counter hear each other through the local link -----------------------------------------------------------------
/** The local link: what one phone says, the others beside it hear. In a browser, the pages of one device; on the staff phones, LynkMesh. */
export interface BesideLink { say(m: CounterPhone): void; heard(fn: (m: CounterPhone) => void): void }
/** One phone at a counter. It says only a random name for this visit, its role and when it was last touched: nobody's name, no place. */
export class Beside {
  private others = new Map<string, CounterPhone>(); private used: number; readonly id: string;
  constructor(private link: BesideLink, private role: () => string, private now: () => number = () => Math.floor(Date.now() / 1000), id = [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, "0")).join("")) {
    this.id = id; this.used = now(); link.heard((m) => { if (m.id === this.id) return; const fresh = !this.others.has(m.id); this.others.set(m.id, { ...m, heard: this.now() }); if (fresh && this.role()) this.hello(); });   // a phone just put down here is answered at once
  }
  private me(): CounterPhone { return { id: this.id, role: this.role(), used: this.used, heard: this.now() }; }
  hello(): void { this.link.say(this.me()); }
  /** Somebody touched this phone: it is the one in use. */
  touched(): void { const n = this.now(); if (n - this.used >= 1) { this.used = n; this.hello(); } }
  near(): number { const n = this.now(); return [...this.others.values()].filter((p) => p.role === this.role() && n - p.heard <= NOTICE_DEVICE.beside.heard_s).length; }
  rings(kind: string): "ring" | "light" { return ringOrLight(this.id, [this.me(), ...this.others.values()], kind, this.now()); }
}
/** The pages of one device hear each other here, so two staff phones opened side by side in a browser behave like two on one counter; the
 *  real phones use LynkMesh's local link. Null where the browser has none: every phone then rings, never silence. */
export function pagesLink(): BesideLink | null {
  try { const c = new BroadcastChannel("lynk.beside"); return { say: (m) => c.postMessage(m), heard: (fn) => { c.onmessage = (e) => { const m = e.data as CounterPhone; if (m && typeof m.id === "string" && typeof m.role === "string" && Number.isFinite(m.used)) fn(m); }; } }; } catch { return null; }
}
