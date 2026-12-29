/** NOTICE outside LynkOmni's own screen (owner 2026-12-25, points 9 to 22 and 54 to 60): the device's top bar, its locked screen, live
 *  lines, the count on the icon, installing, and notification health. The port of core/notice.py on catalog/notice.v1.json outside,
 *  install and health; contract/vectors/notice.v1.json proves the two agree. The browser's own notifications are used: free for
 *  LynkOmni, and what is sent through them is locked end to end, so no browser maker can read it. */
import { NOTICE_OUT, NOTICE_PERSON } from "./notice.generated.js";
import { MESSAGES } from "./parts.generated.js";
import { mayShowPopup, noticeFamily, noticeLevel, presentNotice } from "./notice.js";
import type { Busy, LockMode, LockWords } from "./notice.js";

export interface OutLine { tag: string; words: LockWords; silent: boolean; ring_again: boolean; stay: boolean; actions: { id: string; way: string }[] }
export const matterOf = (kind: string, record: string | null = null): string => (record ? `r:${record}` : `k:${kind}`);
export function outsideLine(kind: string, record: string | null = null, where: "open" | "closed" | "locked" = "closed", o: { chosen?: LockMode; shared?: boolean; sharingScreen?: boolean; isPrivate?: boolean; again?: boolean; soundPlays?: boolean } = {}): OutLine {
  const p = presentNotice(kind, where, o), danger = p.family === "danger";
  return { tag: matterOf(kind, record), words: p.words, silent: p.sound === null || o.soundPlays === true || (o.again === true && !danger), ring_again: o.again === true && danger,
    stay: (NOTICE_OUT.outside.stay_for as readonly string[]).includes(p.family), actions: p.actions };
}
/** The count on the icon: matters nobody has seen that somebody must or may act on. */
export function iconCount(lines: readonly { kind: string; record?: string | null; seen?: boolean }[]): number {
  const o = NOTICE_OUT.outside;
  return Math.min(o.badge_most, new Set(lines.filter((l) => !l.seen && (o.badge_for as readonly string[]).includes(noticeFamily(l.kind)) && noticeLevel(l.kind) !== "passive").map((l) => matterOf(l.kind, l.record ?? null))).size);
}
export interface LiveLine { at: number; of: number; pct: number; stale: boolean; over: boolean }
export function liveLine(tracker: string, step: number, steps: number, now: number, updated: number, overAt: number | null = null): LiveLine | null {
  const v = NOTICE_OUT.outside.live;
  if (!(v.kinds as readonly string[]).includes(tracker) || steps < 2 || step < 0 || step >= steps || (overAt !== null && now >= overAt + v.over_min * 60)) return null;
  return { at: step + 1, of: steps, pct: overAt !== null ? 100 : Math.floor((step * 100) / (steps - 1)), stale: overAt === null && now > updated + v.stale_min * 60, over: overAt !== null };
}

export type InstallWay = "button" | "share" | "dock" | "menu" | "qr" | "none";
export function installWay(browser: string, canPrompt = false, standalone = false): InstallWay {
  if (standalone) return "none";
  if (canPrompt) return "button";
  return (Object.entries(NOTICE_OUT.install.way_for).find(([, bs]) => (bs as readonly string[]).includes(browser))?.[0] ?? "menu") as InstallWay;
}
export interface InstallFacts { visits?: number; ordered?: boolean; reading?: boolean; shared?: boolean; role?: string; opened?: boolean; screen?: string | null; busy?: Busy | null; asked_this_visit?: number; said?: readonly number[] }
export interface InstallOffer { way: InstallWay; app: "full" | "lite"; other: "full" | "lite"; why: string | null }
export function installOffer(browser: string, weak: string | null, canPrompt: boolean, standalone: boolean, now: number, f: InstallFacts = {}): InstallOffer | null {
  const i = NOTICE_OUT.install, way = installWay(browser, canPrompt, standalone);
  if (way === "none") return null;
  if (!f.opened && (f.shared || f.reading || !(i.offer_on_roles as readonly string[]).includes(f.role ?? "person") || !((f.visits ?? 1) >= i.after_visits || (f.ordered && i.or_after_order)))) return null;
  if (mayShowPopup("install", { screen: f.screen ?? null, busy: f.busy ?? null, asked: f.opened ?? false, askedThisVisit: f.asked_this_visit ?? 0, said: f.said ?? [], now }) !== "show") return null;
  return weak ? { way, app: "lite", other: "full", why: weak } : { way, app: "full", other: "lite", why: null };
}
export function switchOffer(installed: "full" | "lite", weakDays: readonly boolean[]): "full" | "lite" | null {
  const n = NOTICE_OUT.install.switch.days, last = weakDays.slice(-n);
  if (last.length < n) return null;
  return installed === "full" && last.every(Boolean) ? "lite" : installed === "lite" && !last.some(Boolean) ? "full" : null;
}
export type Check = (typeof NOTICE_OUT.health.order)[number];
export type CheckState = "ok" | "fix" | "unsure";
export type Allowed = "granted" | "denied" | "ask" | null;
export function healthOf(supported: boolean, allowed: Allowed, needsInstall: boolean, sound: CheckState, lastArrived: number | null, now: number): [Check, CheckState][] {
  const h = NOTICE_OUT.health, arrives: CheckState = lastArrived === null || now - lastArrived > h.quiet_after_days * 86400 ? "unsure" : "ok";
  const out: Record<string, CheckState> = { can: supported || needsInstall ? "ok" : "fix", installed: needsInstall ? "fix" : "ok", allowed: allowed === "granted" ? "ok" : allowed === null ? "unsure" : "fix", sound, arrives };
  return h.order.map((k) => [k, out[k]!]);
}
export const firstFix = (c: readonly (readonly [Check, CheckState])[]): Check | null => c.find(([, s]) => s === "fix")?.[0] ?? null;

// ---- what the person chose: how much may ring, quiet times, one cause ------------------------------------------------------------------
export type HowMuch = (typeof NOTICE_PERSON.how_much)[number];
export interface QuietTime { why: string; days: readonly number[]; from: number; to: number }
const ntHas = (list: readonly string[], x: string): boolean => list.includes(x);
export function wantedKind(kind: string, much: HowMuch = "everything"): boolean {
  const f = noticeFamily(kind);
  if (ntHas(NOTICE_PERSON.important_families, f) || much === "everything") return f === "danger" || f === "security" || much !== "danger";
  return much === "important" && ntHas(NOTICE_PERSON.important_priorities, MESSAGES.kinds[kind]?.priority ?? "normal");
}
export function inQuiet(times: readonly QuietTime[], weekday: number, minute: number): number | null {
  const i = times.findIndex((q) => (q.from < q.to && q.days.includes(weekday) && q.from <= minute && minute < q.to) || (q.from > q.to && ((q.days.includes(weekday) && minute >= q.from) || (q.days.includes((weekday + 6) % 7) && minute < q.to))));
  return i < 0 ? null : i;
}
export function ringsNow(kind: string, much: HowMuch, times: readonly QuietTime[], weekday: number, minute: number, onShift: boolean | null = null, onCall = false): "ring" | "chosen" | "quiet" | "off_shift" {
  const f = noticeFamily(kind);
  if (f === "danger" || f === "security") return "ring";
  if (!wantedKind(kind, much)) return "chosen";
  if (inQuiet(times, weekday, minute) !== null) return "quiet";
  return onShift === false && !onCall && ntHas(NOTICE_PERSON.off_shift_holds, f) ? "off_shift" : "ring";
}
export interface Fact { id: string | number; kind: string; place: string; device?: string; at: number }
/** One line for one cause: many devices of one place at once, or very many alike; danger is never folded as a storm. */
export function foldFacts(facts: readonly Fact[]): { ids: (string | number)[]; why: "one" | "cause" | "storm" }[] {
  const c = NOTICE_PERSON.cause, st = NOTICE_PERSON.storm, used = new Set<string | number>(), out: { ids: (string | number)[]; why: "one" | "cause" | "storm" }[] = [];
  for (const f of facts) {
    if (used.has(f.id)) continue;
    const near = facts.filter((x) => !used.has(x.id) && x.place === f.place && x.at >= f.at && x.at - f.at <= c.within_s), devices = near.filter((x) => x.device), alike = near.filter((x) => x.kind === f.kind && x.at - f.at <= st.within_s);
    const line = f.device && new Set(devices.map((x) => x.device)).size >= c.least ? { ids: devices.map((x) => x.id), why: "cause" as const } : alike.length >= st.least && noticeFamily(f.kind) !== "danger" ? { ids: alike.map((x) => x.id), why: "storm" as const } : { ids: [f.id], why: "one" as const };
    line.ids.forEach((i) => used.add(i)); out.push(line);
  }
  return out;
}

// ---- what this browser is, worked out on the device and never sent --------------------------------------------------------------------
export interface BrowserLook { ua: string; touch: number; standalone: boolean }
/** The browser's kind for the install steps and the permission help only; never for how a screen looks (that is the device's shape). */
export function browserKind(b: BrowserLook): string {
  const ua = b.ua, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && b.touch > 1);
  if (ios) return /CriOS|FxiOS|EdgiOS|OPT\//.test(ua) ? "ios_other" : "ios_safari";
  if (/Android/.test(ua)) return /SamsungBrowser/.test(ua) ? "samsung" : /Firefox/.test(ua) ? "android_firefox" : /Chrome/.test(ua) ? "android_chrome" : "android_other";
  if (/Edg\//.test(ua)) return "desktop_edge";
  if (/Firefox/.test(ua)) return "desktop_firefox";
  if (/Chrome\//.test(ua)) return "desktop_chrome";
  return /Macintosh/.test(ua) && /Safari/.test(ua) ? "mac_safari" : "desktop_other";
}
export function browserHere(): BrowserLook {
  const n = (typeof navigator === "undefined" ? { userAgent: "", maxTouchPoints: 0 } : navigator) as { userAgent: string; maxTouchPoints?: number; standalone?: boolean };
  let alone = n.standalone === true; try { alone ||= matchMedia("(display-mode: standalone)").matches; } catch { /* a browser that cannot say */ }
  return { ua: n.userAgent ?? "", touch: n.maxTouchPoints ?? 0, standalone: alone };
}
/** Whether this browser can show notifications at all, whether the person allowed them, and whether an iPhone needs the Home Screen first. */
export function outsideHere(b: BrowserLook = browserHere()): { supported: boolean; allowed: Allowed; needsInstall: boolean } {
  const N = (globalThis as { Notification?: { permission: string } }).Notification, ios = browserKind(b).startsWith("ios_");
  return { supported: N !== undefined, allowed: N ? (N.permission === "granted" ? "granted" : N.permission === "denied" ? "denied" : "ask") : null, needsInstall: ios && !b.standalone && N === undefined };
}
/** Asked only after LynkOmni's own card (ts/src/permissions.ts AccessGate), by the person's tap. */
export async function askOutside(): Promise<Allowed> {
  const N = (globalThis as { Notification?: { requestPermission(): Promise<string> } }).Notification;
  if (!N) return null;
  try { const p = await N.requestPermission(); return p === "granted" ? "granted" : p === "denied" ? "denied" : "ask"; } catch { return null; }
}

// ---- showing, moving on and taking back ------------------------------------------------------------------------------------------------
export interface OutWords { title: string; body: string }
interface ShownNote { tag: string; close(): void }
interface OutReg { showNotification(title: string, o: Record<string, unknown>): Promise<void>; getNotifications(o?: { tag?: string }): Promise<ShownNote[]> }
/** What the browser gets for one line. words: already chosen for the lock-screen rule by the caller (hidden, neutral, level or full);
 *  address: the exact record inside LynkOmni; only its path travels, never an outside address. */
export function outsideOptions(l: OutLine, w: OutWords, o: { address: string; at: number; icon?: string; labels?: Record<string, string>; lang?: string; rtl?: boolean }): Record<string, unknown> {
  if (!o.address.startsWith("/") || o.address.startsWith("//")) throw new Error("only an address inside LynkOmni");
  return { body: w.body, tag: l.tag, renotify: l.ring_again, silent: l.silent && !l.ring_again, requireInteraction: l.stay, timestamp: o.at, lang: o.lang ?? "en", dir: o.rtl ? "rtl" : "ltr", ...(o.icon ? { icon: o.icon, badge: o.icon } : {}),
    data: { address: o.address, ways: Object.fromEntries(l.actions.map((a) => [a.id, a.way])) }, actions: l.actions.map((a) => ({ action: a.id, title: o.labels?.[a.id] ?? "" })).filter((a) => a.title) };
}
/** Shows a line, or moves the one of the same matter on. False when this browser cannot (the bell, email and tab count take over). */
export async function showOutside(reg: OutReg | null, l: OutLine, w: OutWords, o: Parameters<typeof outsideOptions>[2]): Promise<boolean> {
  if (!reg || l.words === "none") return false;
  const opt = outsideOptions(l, w, o);
  if (new TextEncoder().encode(JSON.stringify([w.title, opt])).length > NOTICE_OUT.outside.bytes_most) return false;
  try { await reg.showNotification(w.title, opt); return true; } catch { return false; }
}
/** Takes back what is over, read elsewhere or no longer true; with no tags, everything (Lock everything, sign out). */
export async function takeBackOutside(reg: OutReg | null, tags: readonly string[] | null = null): Promise<number> {
  if (!reg) return 0;
  const all = (await reg.getNotifications()).filter((n) => tags === null || tags.includes(n.tag));
  all.forEach((n) => n.close()); return all.length;
}
/** The count on the icon where the device has one, and always in the tab's own title: "(3) LynkOmni". */
let ntTitle: string | null = null;
export function showCount(n: number): void {
  const nav = (typeof navigator === "undefined" ? {} : navigator) as { setAppBadge?(n: number): Promise<void>; clearAppBadge?(): Promise<void> };
  try { void (n > 0 ? nav.setAppBadge?.(n) : nav.clearAppBadge?.())?.catch(() => undefined); } catch { /* no count on this icon */ }
  if (typeof document === "undefined") return;
  const plain = document.title.replace(/^\(\d+\+?\) /, ""); if (ntTitle !== plain) ntTitle = plain;
  document.title = n > 0 ? `(${n >= NOTICE_OUT.outside.badge_most ? `${NOTICE_OUT.outside.badge_most}+` : n}) ${ntTitle}` : ntTitle;
}
