/** Paid advice in a chat (CHAT improvement 61; rules in catalog/chat-world.v1.json advice). A tutor, a technician or a lawyer sells their
 *  time or one answer. The price comes first and needs a yes; nothing starts before the payment partner confirmed; the clock counts only
 *  while both are there; what was not given is owed back, and counts as given back only when the partner says so. LynkChat works alone: a
 *  business that has LynkBooking hands in its calendar as the door (ts/src/chatdoors.ts cdAdvice), otherwise the adviser's own free
 *  times are kept here. Money is whole minor units; times are whole minutes since 1970 (UTC). */
import { CHAT_WORLD } from "./chatworld.generated.js";
import type { CwPlan, CwRes } from "./chatreach.js";

const ADV = CHAT_WORLD.advice;
export type AvLicensed = (typeof ADV.licensed)[number];
export interface AvOffer { id: string; adviser: string; what: string; by: "time" | "question"; price: number; currency: string; /** the length of a talk, or 0 */ minutes: number; /** a question is answered within this many hours, or 0 */ hours: number; licensed: AvLicensed | null; on: boolean }
export type AvState = "offered" | "paying" | "ready" | "talking" | "waiting_answer" | "done" | "stopped";
export interface AvSale { id: string; offer: string; adviser: string; customer: string; price: number; currency: string; by: "time" | "question"; minutes: number; start: number | null; due: number | null; question: string; answer: string | null; cleared: number; state: AvState; paid: string | null; place: string | null; here: { adviser: boolean; customer: boolean }; came: { adviser: number | null; customer: number | null }; runs: number | null; used: number; owed: number; back: number; why: string }
/** Where the time is kept: LynkBooking's own calendar when the business has it. hold answers the place's own reference, or null when it is taken. */
export interface AvTimes { hold(adviser: string, start: number, minutes: number, customer: string): string | null; /** once it is paid; false when the time was lost meanwhile */ keep(place: string): boolean; free(place: string): void }
/** The adviser's own times, for a business that has only LynkChat. */
export class OwnTimes implements AvTimes {
  private all = new Map<string, { adviser: string; from: number; to: number }>(); private n = 0;
  hold(adviser: string, start: number, minutes: number): string | null { const to = start + minutes; if ([...this.all.values()].some((x) => x.adviser === adviser && x.from < to && x.to > start)) return null; const id = `tm-${++this.n}`; this.all.set(id, { adviser, from: start, to }); return id; }
  keep(place: string): boolean { return this.all.has(place); }
  free(place: string): void { this.all.delete(place); }
}
const avCannot = (why: string): CwRes => ({ ok: false, why }), avCount = (n: number, low = 0): boolean => Number.isSafeInteger(n) && n >= low;

export class PaidAdvice {
  offers = new Map<string, AvOffer>(); sales = new Map<string, AvSale>(); private n = 0; private seen = new Set<string>();
  /** may: is this kind of licensed advice open in the country, and was this adviser's licence checked (LynkCheck)? Nothing handed in means no. */
  constructor(public plan: CwPlan, private times: AvTimes = new OwnTimes(), private may: (kind: AvLicensed, adviser: string) => boolean = () => false) {}
  offer(o: Omit<AvOffer, "id" | "on">): CwRes {
    if (!CHAT_WORLD.plans[this.plan].paid_advice) return avCannot("plan"); if (!o.adviser || !o.what.trim()) return avCannot("empty"); if (!avCount(o.price, 1) || !/^[A-Z]{3}$/.test(o.currency)) return avCannot("money");
    if (o.by === "time" ? !avCount(o.minutes) || o.minutes < ADV.minutes[0]! || o.minutes > ADV.minutes[1]! : !avCount(o.hours, 1) || o.hours > ADV.answer_hours_max) return avCannot("time");
    if (o.licensed && !this.may(o.licensed, o.adviser)) return avCannot("licence"); const id = `av-${++this.n}`; this.offers.set(id, { ...o, what: o.what.trim(), minutes: o.by === "time" ? o.minutes : 0, hours: o.by === "question" ? o.hours : 0, id, on: true }); return { ok: true, id };
  }
  stop(id: string): void { const o = this.offers.get(id); if (o) o.on = false; }
  /** The customer chooses and says yes to the whole price. A talk gets its time held; a question is written now and seen by the adviser once it is paid. */
  buy(offer: string, customer: string, yes: boolean, at: number, x: { start?: number; question?: string; child?: boolean } = {}): CwRes {
    const o = this.offers.get(offer); if (!o || !o.on) return avCannot("missing"); if (x.child) return avCannot("child"); if (o.licensed && !this.may(o.licensed, o.adviser)) return avCannot("licence"); if (!yes) return avCannot("yes"); if (!customer || customer === o.adviser) return avCannot("own");
    const q = (x.question ?? "").trim(); let place: string | null = null; if (o.by === "question") { if (!q || q.length > ADV.question_chars) return avCannot("empty"); } else { if (!avCount(x.start ?? -1) || x.start! <= at) return avCannot("time"); place = this.times.hold(o.adviser, x.start!, o.minutes, customer); if (!place) return avCannot("taken"); }
    const id = `as-${++this.n}`; this.sales.set(id, { id, offer, adviser: o.adviser, customer, price: o.price, currency: o.currency, by: o.by, minutes: o.minutes, start: x.start ?? null, due: null, question: q, answer: null, cleared: 0, state: "paying", paid: null, place, here: { adviser: false, customer: false }, came: { adviser: null, customer: null }, runs: null, used: 0, owed: 0, back: 0, why: "" }); return { ok: true, id };
  }
  /** Only the payment partner's own answer. The same one twice changes nothing; one for a sale that is over is owed back whole. */
  partner(id: string, a: { ref: string; paid: boolean; amount: number }, at: number): CwRes {
    const s = this.sales.get(id); if (!s || !a.ref) return avCannot("missing"); if (this.seen.has(a.ref)) return { ok: true, id }; if (a.paid && a.amount !== s.price) return avCannot("amount"); this.seen.add(a.ref);
    if (s.state !== "paying") { if (a.paid && !s.paid) { s.paid = a.ref; s.owed = s.price; } return { ok: true, id }; } if (!a.paid) { this.end(s, "stopped", "not_paid"); return { ok: true, id }; }
    s.paid = a.ref; if (s.place && !this.times.keep(s.place)) { s.owed = s.price; this.end(s, "stopped", "taken"); return { ok: true, id }; } if (s.by === "question") { s.state = "waiting_answer"; s.due = at + this.offers.get(s.offer)!.hours * 60; } else if (s.start! + ADV.absent_minutes <= at) { s.owed = s.price; this.end(s, "stopped", "too_late"); } else s.state = "ready"; return { ok: true, id };
  }
  /** What the adviser may read: a question only once it is paid. */
  question(id: string, who: string): string | null { const s = this.sales.get(id); return s && (who === s.customer || (who === s.adviser && s.paid)) ? s.question : null; }
  private end(s: AvSale, state: "done" | "stopped", why: string): void { s.state = state; s.why = why; s.runs = null; if (s.place && state === "stopped" && why !== "customer_absent") this.times.free(s.place); }
  private run(s: AvSale, at: number): void { if (s.runs !== null) { s.used = Math.min(s.minutes, s.used + at - s.runs); s.runs = null; } }
  left(id: string, at: number): number { const s = this.sales.get(id); return !s ? 0 : Math.max(0, s.minutes - s.used - (s.runs === null ? 0 : Math.max(0, at - s.runs))); }
  warn(id: string, at: number): boolean { const s = this.sales.get(id); return s?.state === "talking" && this.left(id, at) <= ADV.warn_minutes; }
  /** Someone joins the talk. The clock starts when both are there, never before the time that was booked. */
  arrive(id: string, who: string, at: number): CwRes {
    const s = this.sales.get(id), side = s && who === s.adviser ? "adviser" : s && who === s.customer ? "customer" : null; if (!s || !side) return avCannot("missing"); this.tick(at); if (!["ready", "talking"].includes(s.state) || at < s.start! - ADV.absent_minutes) return avCannot("time");
    s.here[side] = true; s.came[side] ??= at; if (s.here.adviser && s.here.customer && s.runs === null) { s.state = "talking"; s.runs = Math.max(at, s.start!); } return { ok: true, id };
  }
  /** The line dropped or someone stepped away: the clock stops at once. */
  away(id: string, who: string, at: number): void { const s = this.sales.get(id); if (!s || !["ready", "talking"].includes(s.state)) return; this.run(s, Math.max(at, s.runs ?? at)); if (who === s.adviser) s.here.adviser = false; else if (who === s.customer) s.here.customer = false; if (s.used >= s.minutes) this.end(s, "done", ""); }
  /** Either side ends the talk. When the adviser does, the minutes that are left are owed back; the customer's own leaving is not. */
  finish(id: string, who: string, at: number): CwRes { const s = this.sales.get(id); this.tick(at); if (!s || s.state !== "talking" || ![s.adviser, s.customer].includes(who)) return avCannot("missing"); this.run(s, Math.max(at, s.runs ?? at)); if (who === s.adviser) s.owed = Math.ceil((s.price * (s.minutes - s.used)) / s.minutes); this.end(s, "done", who === s.adviser && s.owed ? "left_early" : ""); return { ok: true, id }; }
  answer(id: string, who: string, text: string, at: number): CwRes { const s = this.sales.get(id); this.tick(at); if (!s || who !== s.adviser) return avCannot("missing"); if (s.state !== "waiting_answer") return avCannot("late"); if (!text.trim()) return avCannot("empty"); s.answer = s.answer === null ? text.trim() : `${s.answer}\n\n${text.trim()}`; this.end(s, "done", ""); return { ok: true, id }; }
  /** Something in the answer is not clear: asked once, at no price, answered in the same time as the first. */
  clearUp(id: string, who: string, text: string, at: number): CwRes { const s = this.sales.get(id); if (!s || who !== s.customer || s.state !== "done" || s.by !== "question" || s.answer === null) return avCannot("missing"); if (s.cleared >= ADV.clearing_up) return avCannot("once"); if (!text.trim() || text.length > ADV.question_chars) return avCannot("empty"); s.cleared += 1; s.question += `\n\n${text.trim()}`; s.state = "waiting_answer"; s.due = at + this.offers.get(s.offer)!.hours * 60; return { ok: true, id }; }
  /** Before it starts, the customer may leave: all of it is owed back. */
  cancel(id: string, who: string, at: number): CwRes { const s = this.sales.get(id); this.tick(at); if (!s || who !== s.customer || !["paying", "ready"].includes(s.state) || (s.start !== null && at >= s.start)) return avCannot("time"); s.owed = s.paid ? s.price : 0; this.end(s, "stopped", "cancelled"); return { ok: true, id }; }
  /** The clock: a talk that is used up ends, whoever did not come decides what is owed, and a question past its time is owed back. */
  tick(at: number): void {
    for (const s of this.sales.values()) {
      if (s.state === "talking" && this.left(s.id, at) === 0) { this.run(s, at); this.end(s, "done", ""); }
      else if (s.state === "ready" && at >= s.start! + ADV.absent_minutes && (s.came.adviser === null || s.came.customer === null)) { if (s.came.adviser === null) { s.owed = s.price; this.end(s, "stopped", "adviser_absent"); } else this.end(s, "stopped", "customer_absent"); }
      else if ((s.state === "talking" || s.state === "ready") && s.runs === null && at >= s.start! + s.minutes + CHAT_WORLD.team.call_break_minutes) { if (!s.here.adviser) s.owed = Math.ceil((s.price * (s.minutes - s.used)) / s.minutes); this.end(s, "done", s.owed ? "left_early" : ""); }
      else if (s.state === "waiting_answer" && at >= s.due!) { if (s.answer === null) s.owed = s.price; this.end(s, s.answer === null ? "stopped" : "done", s.answer === null ? "not_answered" : ""); }
    }
  }
  /** Given back, as the payment partner tells it: never more than is owed. */
  returned(id: string, ref: string, amount: number): CwRes { const s = this.sales.get(id); if (!s || !ref) return avCannot("missing"); if (this.seen.has(ref)) return { ok: true, id }; if (!avCount(amount, 1) || s.back + amount > s.owed) return avCannot("amount"); this.seen.add(ref); s.back += amount; return { ok: true, id }; }
}
