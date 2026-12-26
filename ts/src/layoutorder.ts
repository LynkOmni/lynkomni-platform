/** One order with several sellers, begun from a layout (LL piece 5: E1, E2, E3, E13 Book It All, E14; owner locked 26 December 2026; section 8; blueprint 64.12.12): the port of
 *  core/layout_order.py, held against contract/vectors/layout-order.v1.json (`python3 tools/layout_order_vectors.py` after a change). Every part keeps its own price, rule and
 *  state; one part that fails is given back alone; nothing is charged at a total the host did not see; only the partner's answer books what is paid online. */
import { roundDiv } from "./books.js";

export type LoState = "chosen" | "asked" | "agreed" | "refused" | "waiting" | "booked" | "done" | "failed" | "cancelled";
export interface LoPart { id: string; earning: string; seller: string; amount: number; pay: "online" | "cash"; free_until: number; keep_bp: number; of: string; instead: string; state: LoState; owed: number; back: number; /** What is taken online first (0: all of it), and what was taken so far. */ now: number; taken: number; late?: boolean }
export interface LoOrder { ref: string; cur: string; parts: LoPart[]; due: number; answers: Record<string, number> }
export class LoBad extends Error {}
const LO_ENDED: readonly LoState[] = ["refused", "failed", "cancelled"], loWhole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
/** keep_bp: what the seller keeps when the host cancels after free_until (a day). of: the hire that a delivery belongs to. */
export function loPart(id: string, earning: string, seller: string, amount: number, m: Partial<Pick<LoPart, "pay" | "free_until" | "keep_bp" | "of" | "instead" | "now">> = {}): LoPart {
  const pay = m.pay ?? "online", keep = m.keep_bp ?? 0, now = m.now ?? 0; if (!id || !seller || !["online", "cash"].includes(pay) || !loWhole(amount) || !loWhole(keep) || keep > 10000 || !loWhole(now) || now > amount) throw new LoBad("number");
  return { id, earning, seller, amount, pay, free_until: m.free_until ?? 0, keep_bp: keep, of: m.of ?? "", instead: m.instead ?? "", state: "chosen", owed: 0, back: 0, now, taken: 0 };
}
export function loOrder(ref: string, cur: string, parts: readonly LoPart[]): LoOrder { const ids = new Set(parts.map((p) => p.id)); if (!ref || !parts.length || ids.size !== parts.length || parts.some((p) => p.of && !ids.has(p.of))) throw new LoBad("number"); return { ref, cur, parts: parts.map((p) => ({ ...p })), due: 0, answers: {} }; }
const loCopy = (o: LoOrder): LoOrder => ({ ...o, parts: o.parts.map((p) => ({ ...p })), answers: { ...o.answers } });
export function loGet(o: LoOrder, id: string): LoPart { const p = o.parts.find((x) => x.id === id); if (!p) throw new LoBad("none"); return p; }
function loTo(o: LoOrder, id: string, was: readonly LoState[], now: LoState): LoPart { const p = loGet(o, id); if (!was.includes(p.state)) throw new LoBad("state"); p.state = now; return p; }
export const loTotal = (o: LoOrder): number => o.parts.reduce((a, p) => a + (LO_ENDED.includes(p.state) ? 0 : p.amount), 0);
/** The host presses send: only now does a seller hear of it. */
export function loAsk(x: LoOrder): LoOrder { const o = loCopy(x), l = o.parts.filter((p) => p.state === "chosen"); if (!l.length) throw new LoBad("state"); for (const p of l) p.state = "asked"; return o; }
export function loReply(x: LoOrder, id: string, yes: boolean): LoOrder { const o = loCopy(x); loTo(o, id, ["asked"], yes ? "agreed" : "refused"); if (!yes) for (const q of o.parts) if (q.of === id && ["asked", "agreed", "chosen"].includes(q.state)) q.state = "refused"; return o; }
export function loLeave(x: LoOrder, id: string): LoOrder { const o = loCopy(x); loTo(o, id, ["chosen", "asked", "agreed", "refused"], "refused"); o.parts = o.parts.filter((p) => p.id !== id && p.of !== id); return o; }
export const loReady = (o: LoOrder): boolean => o.parts.some((p) => p.state === "agreed") && !o.parts.some((p) => ["chosen", "asked", "waiting"].includes(p.state));
/** seen: the total that stood on the screen. What is paid in person is booked by the seller's yes; the rest waits for the partner's one answer. */
export function loPay(x: LoOrder, seen: number): LoOrder { const o = loCopy(x); if (!loReady(o)) throw new LoBad("state"); const l = o.parts.filter((p) => p.state === "agreed"); if (seen !== l.reduce((a, p) => a + p.amount, 0)) throw new LoBad("changed"); for (const p of l) p.state = p.pay === "online" ? "waiting" : "booked"; o.due = l.reduce((a, p) => a + (p.pay === "online" ? loFirst(p) : 0), 0); return o; }
export const loFirst = (p: LoPart): number => p.now || p.amount;
/** The same answer again changes nothing. A part that ended while the answer was on its way is owed back at once. */
export function loPaid(x: LoOrder, answer: string, amount: number): LoOrder { if (Object.hasOwn(x.answers, answer)) return x; const o = loCopy(x); if (!o.due || amount !== o.due) throw new LoBad("amount"); o.answers[answer] = amount; o.due = 0; for (const p of o.parts) if (p.state === "waiting") { p.state = "booked"; p.taken = loFirst(p); } else if (p.state === "failed" && p.late) { p.taken = p.owed = loFirst(p); delete p.late; } return o; }
/** A later part of the same price, on its own day. */
export function loTook(x: LoOrder, id: string, answer: string, amount: number): LoOrder { if (Object.hasOwn(x.answers, answer)) return x; const o = loCopy(x), p = loGet(o, id); if (!["booked", "done"].includes(p.state) || p.pay !== "online" || !amount || p.taken + amount > p.amount) throw new LoBad("amount"); p.taken += amount; o.answers[answer] = amount; return o; }
export function loUnpaid(x: LoOrder): LoOrder { const o = loCopy(x); o.due = 0; for (const p of o.parts) { if (p.state === "waiting" || (p.state === "booked" && p.pay === "cash" && !Object.keys(o.answers).length)) p.state = "agreed"; delete p.late; } return o; }
function loEnd(o: LoOrder, p: LoPart, state: "failed" | "cancelled", keep: number): void { const was = p.state; p.state = state; if (was === "waiting") p.late = true; else if (p.pay === "online") p.owed = Math.max(0, p.taken - keep); for (const q of o.parts) if (q.of === p.id && (q.state === "booked" || q.state === "waiting")) loEnd(o, q, state, 0); }
/** The seller cannot do it: all of this part goes back, and the other parts stay as they are. */
export function loFail(x: LoOrder, id: string): LoOrder { const o = loCopy(x), p = loGet(o, id); if (p.state !== "booked" && p.state !== "waiting") throw new LoBad("state"); loEnd(o, p, "failed", 0); return o; }
export const loKept = (p: LoPart, day: number): number => (day <= p.free_until ? 0 : roundDiv(p.amount * p.keep_bp, 10000));
export function loCancel(x: LoOrder, id: string, day: number): LoOrder { const o = loCopy(x), p = loGet(o, id); if (p.state !== "booked") throw new LoBad("state"); loEnd(o, p, "cancelled", loKept(p, day)); return o; }
export function loDone(x: LoOrder, id: string): LoOrder { const o = loCopy(x); loTo(o, id, ["booked"], "done"); return o; }
export function loGivenBack(x: LoOrder, id: string, answer: string, amount: number): LoOrder { if (Object.hasOwn(x.answers, answer)) return x; const o = loCopy(x), p = loGet(o, id); if (!loWhole(amount) || !amount || amount > p.owed - p.back) throw new LoBad("amount"); p.back += amount; o.answers[answer] = -amount; return o; }
/** Another seller in the place of one who failed or refused, chosen like any other part: a dearer one is never taken without the host's yes. */
export function loReplace(x: LoOrder, id: string, part: LoPart): LoOrder { const o = loCopy(x), p = loGet(o, id); if (!["failed", "refused"].includes(p.state) || o.parts.some((q) => q.id === part.id || (q.instead === id && !LO_ENDED.includes(q.state)))) throw new LoBad("state"); o.parts.push({ ...part, instead: id, state: "chosen", owed: 0, back: 0, taken: 0 }); return o; }
export const loMore = (o: LoOrder, id: string): number => { const p = loGet(o, id); return p.instead ? p.amount - loGet(o, p.instead).amount : 0; };
export const loOwed = (o: LoOrder): number => o.parts.reduce((a, p) => a + p.owed - p.back, 0);
export const loSpent = (o: LoOrder): number => Object.values(o.answers).reduce((a, n) => a + n, 0);

export interface LoHall { most: number; w: number; h: number }
/** How much of the hall stays unused, in basis points, or null when the layout does not fit. A hall may be turned. */
export function loFits(hall: LoHall, need: { people: number; w: number; h: number }): number | null { if (need.people > hall.most || !((need.w <= hall.w && need.h <= hall.h) || (need.w <= hall.h && need.h <= hall.w))) return null; return 10000 - roundDiv(need.people * 10000, Math.max(1, hall.most)); }
export interface LoFound { id: string; unfit: number; metres: number; price: number; stars: number }
/** What fits best, then nearest, cheapest and best rated. Nobody pays to stand higher here. */
export function loBest(l: readonly LoFound[]): string[] { const f = (x: LoFound): number[] => [Math.floor(x.unfit / 1000), Math.floor(x.metres / 5000), x.price, -x.stars]; return [...l].sort((a, b) => { const p = f(a), q = f(b); for (let i = 0; i < 4; i++) if (p[i] !== q[i]) return p[i]! - q[i]!; return a.id < b.id ? -1 : 1; }).map((x) => x.id); }
