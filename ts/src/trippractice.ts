/** The full page of buses, trains and ferries on the live bookings, to try without a server (section 8): what services/line_trips.py answers, on the sample town's own engine. A way there and a
 *  way back are held together or not at all, a price is always seen before the yes, and only the practice partner's answer makes anything paid or paid back. */
import type { BdAnswer } from "./bookcloud.js";
import { bkShare } from "./booklive.js";
import type { MpHost } from "./bookmore.js";
import type { RidePart } from "./bookride.js";
import type { LineRide, LrWait } from "./linecloud.js";
import type { LnBagKind, LnKind, LnOrder, LnPerson, LnTicket, LnTo } from "./linelive.js";
import type { OcQuestion } from "./offercloud.js";
import { PracticeMoney } from "./moneypractice.js";
import { TripCloud } from "./tripcloud.js";
import type { TcAdds } from "./tripcloud.js";
import { LinePart } from "./tripview.js";
import type { LvHost } from "./tripview.js";

const TR_KG: Record<"big" | "bicycle", number> = { big: 30, bicycle: 15 }, TR_NO = (why: string, x: object = {}): BdAnswer => ({ ok: false, why, ...x });
interface TrGroup { id: string; made: number; state: "held" | "confirmed" | "off" | "cancelled"; refs: string[]; later?: number; ask: { what: "pay" | "change" | "add"; parts: Map<string, number>; adds?: TcAdds; shares: number[]; in: number } | null }
export interface TrHost { me: string; by: string; now: () => number; code: () => string; m: string; hold: (a: Record<string, unknown>) => BdAnswer; /** A company answered a question. */ told: () => void; unit: number; /** An insurer and a lender are signed here, and answer by themselves. */ signed: boolean; answers: boolean; /** The page reads a journey again; `booked`: a lender paid it. */ after: (trip: string, booked: boolean) => void; /** How long the company thinks; the samples of the tests need less. */ wait?: number }

export class PracticeTrips {
  groups = new Map<string, TrGroup>(); private asked: OcQuestion[] = []; /** What travellers gave everybody to read, by company. */ said: Record<string, { key: string; stars: number; words: string; reply: string; t: number }[]> = {}; private saved = new Set<string>(); private waits: Omit<LrWait, "free">[] = []; private n = 0;
  private mon: PracticeMoney; private lent = new Set<string>();
  constructor(private T: RidePart, private h: TrHost) {
    const l = (id: string): LnOrder[] => this.groups.get(id)!.refs.map((i) => this.o(i)), sum = (x: readonly { amount: number; ref: string }[]): number => x.filter((p) => p.ref.startsWith("gift:")).reduce((n, p) => n + p.amount, 0);
    this.mon = new PracticeMoney({ now: h.now, code: h.code, unit: h.unit, signed: h.signed, answers: h.answers, at: (id) => { const g = this.groups.get(id)!; this.look(g); return { total: this.due(g), open: l(id).reduce((n, o) => n + this.open(o), 0), held: g.state === "held", free: Math.min(...l(id).map((o) => o.free_until ?? 0)), from: Math.min(...l(id).flatMap((o) => this.live(o).map((t) => T.L.at(t.trip, t.from, true)))) }; },
      keep: (id) => { for (const o of l(id)) o.until = Math.max(o.until, h.now() + 7200); }, after: (id) => h.after(id, this.lent.delete(id)),
      pay: (id, amount, ref) => { let n = amount; if (ref.startsWith("loan-")) this.lent.add(id); for (const o of l(id)) { const k = Math.min(n, this.open(o)); if (k) { T.L.paid(o.id, k, ref); T.L.settle(o); n -= k; } } this.goes(this.groups.get(id)!); },
      back: (id) => l(id).reduce((all, o) => { const n = Math.min(o.owed_back, sum(o.paid) - sum(o.back)); if (n > 0) T.L.refunded(o.id, n, `gift:back-${o.id}-${o.back.length}`); return all + Math.max(0, n); }, 0) });
  }
  private owes(g: TrGroup): boolean { return g.state === "confirmed" && !!g.later && !g.refs.some((i) => this.o(i).paid.length); }
  /** Everything of a held journey is paid: it is booked, all of it. */
  private goes(g: TrGroup): void { const l = g.refs.map((i) => this.o(i)); if (g.state === "held" && l.every((o) => o.state === "held" && !this.open(o))) { for (const o of l) this.T.L.goes(o.id); g.state = "confirmed"; } }
  private o(i: string): LnOrder { return this.T.L.orders.get(i)!; }
  private live(o: LnOrder): LnTicket[] { return o.tickets.map((k) => this.T.L.tickets.get(k)!).filter((t) => t.state === "live" || t.state === "boarded"); }
  private open(o: LnOrder): number { const L = this.T.L; return Math.max(0, L.due(o) - L.paidIn(o) + o.back.reduce((n, b) => n + b.amount, 0) + o.owed_back); }
  private has(o: LnOrder): TcAdds { const l = this.live(o), ids = new Set(l.map((t) => t.id)), n = (k: LnBagKind): number => [...this.T.O.bags.values()].filter((b) => ids.has(b.ticket) && b.kind === k).length; this.T.O.follow(); return { big: n("big"), bicycle: n("bicycle"), meal: l.some((t) => t.meal) ? 1 : 0 }; }
  private look(g: TrGroup): void { this.T.L.sweep(); if (g.state === "held" && g.refs.some((i) => this.o(i).state === "released")) { for (const i of g.refs) this.T.L.letGo(i); g.state = "off"; } if (this.owes(g) && g.later! <= this.h.now()) { for (const i of g.refs) for (const t of this.live(this.o(i))) this.T.O.cancel(t.id, "customer", this.h.me); g.state = "cancelled"; } }
  private load(o: LnOrder, adds: TcAdds, had: TcAdds): string | null {
    const l = this.live(o).filter((t) => t.seat), { O, L } = this.T; if (adds.meal && !had.meal) { const r = L.putMeal(o.id, this.h.by); if (!r.ok) return r.why ?? "not_taken"; }
    for (const k of ["big", "bicycle"] as const) for (let j = had[k]; j < adds[k]; j++) { const r = O.addBag(l[j % l.length]!.id, k, TR_KG[k], this.h.by); if (!r.ok) return r.why ?? "no_room"; } return null;
  }
  private tell(was: number, now: number, ask: number, seen: unknown): BdAnswer | null { return seen === undefined ? { ok: true, was, now, ask, seen: false } : seen !== now ? TR_NO("changed", { was, now, ask }) : null; }
  private due(g: TrGroup): number { return g.refs.reduce((n, i) => n + this.T.L.due(this.o(i)), 0); }
  answer(op: string, a: Record<string, unknown>): BdAnswer | null {
    const { L } = this.T, { me, now } = this.h;
    if (op === "answers_first") return { ok: true, asks: [{ id: "s1", q: "Can I sit next to my friend?", a: "Yes. Choose your seats on the plan before you pay." }, ...this.asked] };
    if (op === "saved") return { ok: true, saved: [...this.saved].map((id) => ({ id, kind: "line" })) }; if (op === "save") { if (a["on"] === false) this.saved.delete(String(a["id"])); else this.saved.add(String(a["id"])); return { ok: true }; }
    if (op === "ask_first") { const q: OcQuestion = { id: `q${++this.n}`, q: String(a["words"]), a: null, mine: true }; this.asked.push(q); setTimeout(() => { q.a = "Yes. We are happy to help."; this.h.told(); }, this.h.wait ?? 5000); return { ok: true, id: q.id }; }
    if (op === "review") { const o = L.orders.get(String(a["order"])), l = o && o.customer === me ? this.live(o) : []; if (!o || !l.length || o.review || now() < Math.max(...l.map((t) => L.at(t.trip, t.to, true)))) return TR_NO("state"); o.review = { stars: a["stars"] as number, t: now(), words: String(a["words"] ?? ""), reply: "" }; if (a["open"] === true && a["words"]) (this.said[o.company] ??= []).unshift({ key: `w${o.id}`, stars: a["stars"] as number, words: String(a["words"]), reply: "", t: now() }); return { ok: true }; }
    if (op === "said_bad") return Object.values(this.said).flat().some((y) => y.key === a["key"]) ? { ok: true } : TR_NO("none");
    if (!op.startsWith("trip")) return null;
    if (op === "trip_wait") { const w = { business: String(a["business"]), trip: String(a["trip"]), from: a["from"] as number, to: a["to"] as number, adults: a["adults"] as number, kids: a["kids"] as number }, had = this.waits.findIndex((y) => y.trip === w.trip && y.from === w.from && y.to === w.to); if (had >= 0) this.waits.splice(had, 1); if (a["on"] !== false) this.waits.push(w); return { ok: true }; }
    if (op === "trips") return { ok: true, waits: this.waits.filter((w) => L.trips.get(w.trip)?.state === "planned" && L.at(w.trip, w.from, true) > now()).map((w) => ({ ...w, free: L.free(w.trip, w.from, w.to, {}, new Set()).length >= w.adults + w.kids })), trips: [...this.groups.values()].flatMap((g) => { this.look(g); const l = g.refs.map((i) => this.o(i)); if (g.state === "off" && !l.some((o) => o.owed_back)) return []; const s = g.ask?.shares ?? []; return [{ id: g.id, state: g.state, made: g.made, legs: g.refs.map((order) => ({ business: this.h.m, order })), adds: this.has(l[0]!), ...(this.owes(g) ? { pay_by: g.later } : {}), ...this.mon.card(g.id), parts: s.length > 1 ? s.map((amount, i) => ({ who: String(i + 1), amount, paid: i < g.ask!.in })) : [] }]; }) };
    if (op === "trip_price") {
      const kind = String(a["kind"] ?? ""), code = String(a["code"] ?? ""), legs = a["legs"] as (LnTo & { people: LnPerson[] })[], R = legs.map((x) => L.route(L.trips.get(x.trip)!).rules); if (code && !R.some((r) => Object.hasOwn(r.codes, code))) return TR_NO("code"); let total = 0;
      for (const [i, x] of legs.entries()) { const bp = kind ? R[i]!.kinds?.[kind as LnKind] ?? null : 0, taken = new Set<string>(); if (bp === null) return TR_NO("kind"); for (const p of x.people) { const seat = p.lap ? null : L.free(x.trip, x.from, x.to, p, taken).find((s) => !p.seat || s.no === p.seat); if (seat === undefined) return TR_NO("full"); if (seat) taken.add(seat.no); const n = L.price(x.trip, x.from, x.to, p, seat?.add ?? 0, code).total; total += bp ? bkShare(n, 10_000 + bp) : n; } } return { ok: true, total };
    }
    if (op === "trip_order") {
      const id = `jo-${String(a["key"])}`, had = this.groups.get(id), legs = a["legs"] as (LnTo & Record<string, unknown>)[], shown = (g: TrGroup): BdAnswer => ({ ok: true, trip: g.id, state: g.state, total: this.due(g) }); if (had) return shown(had); if (legs[1] && L.at(legs[1].trip, legs[1].from, true) <= L.at(legs[0]!.trip, legs[0]!.to, true)) return TR_NO("no_trip");
      const g: TrGroup = { id, made: now(), state: "held", refs: [], ask: null }; for (const [n, x] of legs.entries()) { let r = this.h.hold({ ...x, key: `${id}:${n}`, code: a["code"], kind: a["kind"] }); if (r.ok) { const o = this.o(String(r["order"])); g.refs.push(o.id); o.trip_of = id; o.waits = true; const why = this.load(o, a["adds"] as TcAdds, { big: 0, bicycle: 0, meal: 0 }); if (why) r = TR_NO(why); } if (!r.ok) { for (const i of g.refs) L.letGo(i); return { ...r, leg: n }; } } this.groups.set(id, g); return shown(g);
    }
    const mn = op === "trip_gift_worth" || this.groups.has(String(a["trip"])) ? this.mon.answer(op.slice(5), { ...a, order: a["trip"] }) : null; if (mn) return mn; const g = this.groups.get(String(a["trip"])); if (!g) return TR_NO("none"); this.look(g); const l = g.refs.map((i) => this.o(i));
    if (op === "trip_later") { const due = Math.min(...l.map((o) => o.free_until ?? 0)) - 2 * 86_400; if (g.state !== "held" || l.some((o) => o.paid.length)) return TR_NO("state"); if (due <= now() || l.some((o) => !L.route(L.trips.get(this.live(o)[0]!.trip)!).rules.later)) return TR_NO("pay_first"); for (const o of l) L.promise(o.id); g.state = "confirmed"; g.later = due; return { ok: true, trip: g.id, state: g.state, total: this.due(g), pay_by: due }; }
    if ((op === "trip_change" || op === "trip_add") && this.owes(g)) return TR_NO("pay_first");
    if (op === "trip_pay") {
      const n = (a["n"] as number | undefined) ?? 1, parts = new Map(l.flatMap((o) => (this.live(o).length && this.open(o) ? [[o.id, this.open(o)] as const] : []))), open = [...parts.values()].reduce((x, y) => x + y, 0), all = open && open + this.mon.due(g.id); if (g.state === "off") return TR_NO("hold_over"); if (!all) return TR_NO("nothing_due"); if (n > 1) { if (g.state !== "held") return TR_NO("state"); for (const o of l) o.until = Math.max(o.until, now() + 7200); }
      const each = Math.floor(all / n); g.ask = { what: "pay", parts, in: 0, shares: Array.from({ length: n }, (_, i) => (i ? each : all - each * (n - 1))) }; return { ok: true, trip: g.id, pay: this.h.code(), amount: all, until: Math.min(...l.map((o) => o.until)) };
    }
    const link = (what: "change" | "add", parts: Map<string, number>, amount: number, more: object = {}): BdAnswer => { g.ask = { what, parts, in: 0, shares: [amount], ...more }; return { ok: true, trip: g.id, pay: this.h.code(), amount, until: now() + 600 }; };
    if (op === "trip_change") {
      const n = a["leg"] as number, o = l[n], to = a["to"] as LnTo, y = l[1 - n] && this.live(l[1 - n]!)[0]; if (g.state !== "confirmed" || !o) return TR_NO("state"); const r = L.change(o.id, to, true); if (!r.ok) return TR_NO(r.why!); if (y && (n ? L.at(to.trip, to.from, true) <= L.at(y.trip, y.to, true) : L.at(to.trip, to.to, true) >= L.at(y.trip, y.from, true))) return TR_NO("too_early");
      const more = this.due(g) - r.was!, said = this.tell(r.was! + more, r.now! + more, r.ask!, a["now"]); if (said) return said; const tell = { was: r.was! + more, now: r.now! + more, ask: r.ask! }; if (!r.ask) { L.change(o.id, to); return { ok: true, ...tell, done: true }; } L.wants(o.id, to, r.now!); return { ...link("change", new Map([[o.id, r.ask]]), r.ask), ...tell };
    }
    if (op === "trip_add") {
      const adds = a["adds"] as TcAdds, parts = new Map<string, number>(); if (g.state !== "confirmed" || l.some((o) => !this.live(o).length || this.live(o).some((t) => t.state !== "live" || now() >= L.at(t.trip, t.from, true)))) return TR_NO("state");
      for (const o of l) { const had = this.has(o), t = this.live(o)[0]!, r = L.route(L.trips.get(t.trip)!).rules; let n = 0, kg = 0; if ((Object.keys(had) as (keyof TcAdds)[]).some((k) => adds[k] < had[k])) return TR_NO("bag_less"); for (const k of ["big", "bicycle"] as const) if (adds[k] > had[k]) { const p = r.bags.price[k]; if (p === undefined) return TR_NO("not_taken"); n += (adds[k] - had[k]) * p; kg += (adds[k] - had[k]) * TR_KG[k]; } if (kg && this.T.O.load(t.trip, t.from, t.to) + kg > L.vehicles.get(L.trips.get(t.trip)!.vehicle)!.hold_kg) return TR_NO("no_room"); if (adds.meal && !had.meal) { if (!r.meal) return TR_NO("not_taken"); n += r.meal * this.live(o).filter((x) => x.seat).length; } if ((Object.keys(had) as (keyof TcAdds)[]).some((k) => adds[k] !== had[k])) parts.set(o.id, n); }
      if (!parts.size) return TR_NO("same"); const was = this.due(g), ask = [...parts.values()].reduce((x, y) => x + y, 0), said = this.tell(was, was + ask, ask, a["now"]); if (said) return said; if (!ask) { for (const o of l) this.load(o, adds, this.has(o)); return { ok: true, was, now: was, ask, done: true }; } return { ...link("add", parts, ask, { adds }), was, now: was + ask, ask };
    }
    if (op === "trip_drop") { if (g.ask?.in) return TR_NO("state"); g.ask = null; for (const o of l) if (o.want) L.wants(o.id, null, 0); return { ok: true }; }
    if (op === "trip_cancel" || op === "trip_cost") {
      if (g.state === "held" && op === "trip_cancel") { for (const i of g.refs) L.letGo(i); g.state = "off"; this.mon.cancelled(g.id, 0); return { ok: true, fee: 0, back: 0 }; } const can = l.flatMap((o) => { const c = L.costs(o.id); return c.ok ? [{ o, ...c }] : []; }), fee = can.reduce((n, c) => n + c.fee!, 0), back = can.reduce((n, c) => n + c.back!, 0); if (!can.length) return TR_NO("state"); if (op === "trip_cost") return { ok: true, fee, ...(this.mon.helps(g.id, fee) ? { helps: this.mon.helps(g.id, fee) } : {}), back }; if (a["back"] !== back) return TR_NO("changed", { fee, back });
      this.mon.cancelled(g.id, fee); for (const { o } of can) for (const t of this.live(o)) { this.T.O.cancel(t.id, "customer", me); this.T.told.delete(t.id); } if (l.every((o) => o.tickets.every((k) => ["cancelled", "moved"].includes(L.tickets.get(k)!.state)))) g.state = "cancelled"; return { ok: true, fee, back };
    }
    return TR_NO("none");
  }
  // ---- the practice partner's own answers
  /** One payment, or one part of it: everything is booked with the last. */
  paid(id: string, ref: string): boolean {
    const g = this.groups.get(id), x = g?.ask, L = this.T.L; if (!g || !x) return false; if (++x.in < x.shares.length) return true; g.ask = null; const l = g.refs.map((i) => this.o(i)); for (const o of l) { const n = x.parts.get(o.id); if (!n) continue; if (x.what === "add" && o.state === "confirmed") this.load(o, x.adds!, this.has(o)); L.paid(o.id, n, `${ref}-${o.id}`); L.settle(o); }
    this.goes(g); if (x.what === "pay") this.mon.paid(id); return true;
  }
  shares(id: string): boolean { const x = this.groups.get(id)?.ask; return !!x && x.shares.length > 1 && x.in < x.shares.length; }
  back(id: string): void { this.mon.refunded(id); const gift = (x: readonly { amount: number; ref: string }[]): number => x.filter((p) => p.ref.startsWith("gift:")).reduce((n, p) => n + p.amount, 0); for (const i of this.groups.get(id)?.refs ?? []) { const o = this.o(i), n = o.owed_back - Math.max(0, Math.min(o.owed_back, gift(o.paid) - gift(o.back))); if (n > 0) this.T.L.refunded(i, n, `back-${i}-${o.back.length}`); } }
}
/** The full page of the lines, asking the practice cloud of ts/src/linepractice.ts; opened once the later part has arrived. */
export function trOpen(C: LineRide, page: LvHost & MpHost, me: string): LinePart { let k = 0; return new LinePart({ ...page, trips: (O, books) => new TripCloud(C, O, books, { me, key: () => `j${++k}`, own: () => undefined }) }); }
