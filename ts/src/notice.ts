/** NOTICE (owner 2026-12-25): the one controller of everything that pops up, rings or asks. The port of core/notice.py on
 *  catalog/notice.v1.json (ts/src/notice.generated.ts, `python3 tools/notice_vectors.py`); contract/vectors/notice.v1.json proves
 *  the two agree. A part that wants to show something asks here first; it works without internet and tells nobody anything. */
import { NOTICE, NOTICE_POPUPS } from "./notice.generated.js";
import { MESSAGES } from "./parts.generated.js";

export type Family = (typeof NOTICE.order)[number];
export type Shape = "top_bar" | "banner" | "centre_card" | "bottom_sheet" | "small_note" | "full_screen" | "badge";
export type MakerLevel = "critical" | "time_sensitive" | "active" | "passive";
export type LockMode = "none" | "neutral" | "full";
export type LockWords = LockMode | "level";
export type Busy = keyof typeof NOTICE.busy;
export type ActionWay = "here" | "unlock" | "open";
export interface Presented { family: Family; level: MakerLevel; shape: Shape; sound: string | null; words: LockWords; actions: { id: string; way: ActionWay }[] }
export interface Waiting { id: string; family: Family; at: number; asked?: boolean; said?: readonly number[] }

const NO_ORDER = NOTICE.order as readonly string[];
const NO_AREA = NOTICE.areas as Record<string, { family: string; sound: string; sensitive: boolean }>;
const NO_SHORT = NOTICE.short as Record<string, { min?: number; level?: string }>;
const NO_DAY = 86400;
const noKind = (kind: string) => { const k = MESSAGES.kinds[kind]; if (!k) throw new Error(`${kind} is not in catalog/messages.v1.json`); return k; };
const noArea = (kind: string) => { const a = NO_AREA[noKind(kind).area]; if (!a) throw new Error(`${kind}: its area has no place in catalog/notice.v1.json`); return a; };

/** Where a message stands in the one order: a real-life alert is danger, whatever its area. */
export function noticeFamily(kind: string): Family {
  const k = noKind(kind), own = (NOTICE.family_of as Record<string, string>)[kind];
  if (own) return own as Family;
  if (k.alert || (k.basis === "safety" && k.priority === "critical")) return "danger";
  const f = noArea(kind).family;
  if (f === "danger") return "security";
  if (f === "security" && (k.priority === "normal" || k.priority === "low")) return "waited";
  return f as Family;
}
/** The phone makers' level, by what the message is, never higher to get attention. */
export function noticeLevel(kind: string): MakerLevel {
  const k = noKind(kind);
  if (k.alert === "sos") return "critical";
  if (k.priority === "critical" || k.alert || noticeFamily(kind) === "security") return "time_sensitive";
  if (k.priority === "low" || k.group === "daily" || k.group === "summary") return "passive";
  return (NO_SHORT[kind]?.level ?? "active") as MakerLevel;
}
export function noticeSound(kind: string): string {
  if (noticeFamily(kind) === "danger") return "danger";
  const s = noArea(kind).sound;
  return s === "danger" ? "security" : s;
}
/** The last second a message is worth ringing for, or null (until answered). */
export function usefulUntil(kind: string, at: number, until: number | null = null): number | null {
  if (noticeFamily(kind) === "danger") return null;
  const m = NO_SHORT[kind]?.min ?? (NOTICE.useful_min as Record<string, number | null>)[noKind(kind).priority] ?? null;
  const ends = [m === null ? null : at + m * 60, until].filter((x): x is number => x !== null);
  return ends.length ? Math.min(...ends) : null;
}
export const stillUseful = (kind: string, at: number, now: number, until: number | null = null): boolean => { const e = usefulUntil(kind, at, until); return e === null || now <= e; };
export function actionWay(kind: string, action: string): ActionWay {
  const own = (NOTICE.actions.by_kind as Record<string, Record<string, string>>)[kind]?.[action];
  return (own ?? ((NOTICE.actions.here as readonly string[]).includes(action) ? "here" : (NOTICE.actions.unlock as readonly string[]).includes(action) ? "unlock" : "open")) as ActionWay;
}
/** What a locked screen shows. isPrivate: the record itself is private (a clinic's booking), whatever the message's area says. */
export function lockedWords(kind: string, chosen: LockMode = "neutral", shared = false, sharingScreen = false, isPrivate = false): LockWords {
  if (noticeFamily(kind) === "danger" && noKind(kind).alert) return "level";
  if (shared || chosen === "none") return "none";
  if (chosen === "full" && !sharingScreen && !isPrivate && !noArea(kind).sensitive) return "full";
  return "neutral";
}
/** How a message shows: LynkOmni open on the screen, closed while the device is in use, or the device locked. */
export function presentNotice(kind: string, where: "open" | "closed" | "locked" = "closed", o: { chosen?: LockMode; shared?: boolean; sharingScreen?: boolean; isPrivate?: boolean } = {}): Presented {
  const level = noticeLevel(kind), family = noticeFamily(kind), k = noKind(kind);
  const lock = lockedWords(kind, o.chosen, o.shared, o.sharingScreen, o.isPrivate);
  const shape: Shape = where === "open" ? (level !== "passive" && (k.priority === "critical" || k.priority === "high") ? "banner" : "badge")
    : where === "locked" && lock === "none" ? "badge" : level === "critical" ? "full_screen" : "top_bar";
  const actions = ((k.actions ?? []) as readonly string[]).slice(0, NOTICE.actions.max).map((id) => { const w = actionWay(kind, id); return { id, way: where === "locked" && w !== "here" ? "unlock" as const : w }; });
  return { family, level, shape, sound: level === "passive" ? null : noticeSound(kind), words: where === "locked" ? lock : o.sharingScreen ? (family === "danger" ? "level" : "neutral") : "full", actions };
}
/** One pop-up, alone: show, wait (it comes back when the person is free) or never (only when the person opens it). */
export function mayShowPopup(family: Family, o: { screen?: string | null; busy?: Busy | null; asked?: boolean; askedThisVisit?: number; said?: readonly number[]; now?: number } = {}): "show" | "wait" | "never" {
  if (!NO_ORDER.includes(family)) throw new Error(`${family} is not in the order of catalog/notice.v1.json`);
  if (o.screen && (NOTICE.protected as readonly string[]).includes(o.screen) && !(NOTICE.let_through as readonly string[]).includes(family)) return "wait";
  if (o.asked) return "show";
  if (o.busy && !(NOTICE.busy[o.busy] as readonly string[]).includes(family)) return "wait";
  if ((NOTICE.asks as readonly string[]).includes(family)) {
    const r = NOTICE.asking, said = o.said ?? [], last = said[said.length - 1];
    if (said.length >= r.never_after) return "never";
    if (last !== undefined && (o.now ?? 0) < last + (r.not_now_days[Math.min(said.length, r.not_now_days.length) - 1] ?? 0) * NO_DAY) return "wait";
    if ((o.askedThisVisit ?? 0) >= r.per_visit) return "wait";
  }
  return "show";
}
/** Which one of the waiting pop-ups shows now: one at a time, by the order, then the one that came first; null: nothing. */
export function pickPopup(waiting: readonly Waiting[], o: { screen?: string | null; busy?: Busy | null; askedThisVisit?: number; now?: number } = {}): string | null {
  const can = waiting.filter((w) => mayShowPopup(w.family, { ...o, ...(w.asked ? { asked: true } : {}), said: w.said ?? [] }) === "show");
  can.sort((a, b) => NO_ORDER.indexOf(a.family) - NO_ORDER.indexOf(b.family) || a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return can[0]?.id ?? null;
}
/** The one line shown inside LynkOmni now, of the messages that would show a banner: never two at once. */
export function bannerNow<L extends { nid: string; kind: string; at: number }>(lines: readonly L[], o: { screen?: string | null; busy?: Busy | null } = {}): L | null {
  const id = pickPopup(lines.filter((l) => presentNotice(l.kind, "open").shape === "banner").map((l) => ({ id: l.nid, family: noticeFamily(l.kind), at: l.at })), o);
  return lines.find((l) => l.nid === id) ?? null;
}

/** What a page keeps about its own questions: at most one a visit, and Not now is remembered on the device. */
export interface AskMemory { get(id: string): readonly number[]; add(id: string, at: number): void }
export class AskDesk {
  private asked = 0; private open: string | null = null;
  constructor(private memory: AskMemory, private now: () => number = () => Math.floor(Date.now() / 1000)) {}
  /** True when this pop-up may be drawn now; it is then the one that is open until said() or closed(). */
  ask(id: string, o: { screen?: string | null; busy?: Busy | null; opened?: boolean } = {}): boolean {
    const p = NOTICE_POPUPS[id];
    if (!p) throw new Error(`${id} is not a pop-up of catalog/notice.v1.json`);
    if (this.open === id) return true;
    if (this.open !== null) return false;
    const fam = p.family as Family;
    if (mayShowPopup(fam, { screen: o.screen ?? null, busy: o.busy ?? null, asked: Boolean(o.opened), askedThisVisit: this.asked, said: this.memory.get(id), now: this.now() }) !== "show") return false;
    if (!o.opened && (NOTICE.asks as readonly string[]).includes(fam)) this.asked++;
    this.open = id;
    return true;
  }
  /** The person said Not now (or closed it, which is the same answer). */
  notNow(id: string): void { this.memory.add(id, this.now()); this.closed(id); }
  closed(id: string): void { if (this.open === id) this.open = null; }
}
