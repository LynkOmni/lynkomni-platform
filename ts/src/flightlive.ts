/** LynkBooking's flights (section 8; master blueprint 64.12; catalog/travel.v1.json): offers from the signed suppliers compared at their whole
 *  price, the checks before paying, holding, one payment and one ticket, the ticketing watchdog, the airline's own changes, cancelling with
 *  the exact money back, and a refund that is owed until the provider confirms it. The supplier and the payment provider are doors: only
 *  their answers, written by the cloud, move an order on, and the same answer twice changes nothing. Money is whole minor units. Travellers
 *  are references; a date of birth is used to answer and never kept here. */
import { bkDate, bkMinute } from "./booklive.js";
import { TRAVEL } from "./travel.generated.js";

const TV = TRAVEL;
export type TvState = (typeof TV.states)[number];
export type TvSort = (typeof TV.sorts)[number];
export type TvAge = "adult" | "child" | "infant";
export type TvVisa = (typeof TV.visa.answers)[number];
export interface TvAirport { code: string; zone: string; country: string }
export interface TvLeg { airline: string; number: string; from: TvAirport; to: TvAirport; dep: number; arr: number }
/** One direction of travel. Its fare is for each kind of traveller: the airline's part and the taxes. */
export interface TvSlice { legs: readonly TvLeg[]; fare: Record<TvAge, { base: number; tax: number }>; /** Its own ticket, sold beside the others. */ separate?: boolean }
export interface TvTerms {
  /** What comes back when the traveller cancels: all of the unused part, less `cancel_fee` for each person, or only the taxes. */ cancel: "all" | "fee" | "taxes"; cancel_fee: number;
  change: "free" | "fee" | "no"; change_fee: number; /** The law or the airline lets the traveller cancel free for this long after booking. */ free_s: number;
  /** A change by the airline of this many minutes or more gives a full refund. */ moved_min: number; /** Days the airline has to pay a refund. */ refund_days: number; back_order: (typeof TV.back_order)[number];
}
export interface TvOffer {
  id: string; supplier: string; slices: readonly TvSlice[]; currency: string; terms: TvTerms; /** Bags in the price for each person, and what one more costs for each person and direction. */ bags: number; bag_price: number;
  hold: { until: number; price_kept: boolean } | null; ends: number; /** The airline or supplier takes the card itself (option A). */ card: boolean; /** The youngest age this airline takes alone; null when it takes no child alone. */ alone_age: number | null; /** This airline needs passport details before a ticket. */ needs_passport?: boolean;
}
export interface TvPerson { ref: string; born: string; /** The country of the passport. */ passport?: string; /** What tvNameFits said of the passport, read on the device. */ name?: "fits" | "family" | "given" | "cut" | "unreadable" | "second"; /** For a child who flies alone: who brings and who meets them. */ brings?: string; meets?: string }
export interface TvAsk { people: readonly TvPerson[]; bags: number }
export interface TvPrice { lines: { what: "person" | "bags" | "fee"; who: number; slice: number; age: TvAge | null; amount: number }[]; fare: number; fee: number; total: number; currency: string }
export interface TvWarn { what: "separate" | "short" | "night" | "long" | "visa_needed" | "visa_unknown"; slice: number; at: string; min: number }
export interface TvRow { offer: TvOffer; price: TvPrice; min: number; stops: number; /** The same flights sold dearer elsewhere, and why this one is shown. */ beats: { supplier: string; more: number; why: "cheaper" | "refund" | "same" }[]; warns: TvWarn[] }
export interface TvChange { t: number; slice: number; leg: number; dep: number | null; arr: number | null }
export interface TvOrder {
  id: string; offer: TvOffer; people: string[]; ages: TvAge[][]; bags: number; price: TvPrice; payer: string; state: TvState; made: number; until: number; route: "supplier" | "partner"; next: TvPrice | null;
  parts: { who: string; amount: number; ref: string }[]; paid: { amount: number; ref: string; how: "card" | "credit"; t: number }[]; paid_at: number | null; tickets: { who: string; number: string }[]; reference: string;
  changes: TvChange[]; right: boolean; accepted: number; flown: number[]; back: { amount: number; ref: string; how: "card" | "credit"; t: number }[]; owed: { card: number; credit: number; by: number; who: "airline" | "partner" } | null; why: string; log: { t: number; what: string }[];
}
export interface TvRes { ok: boolean; why?: string; id?: string }
export interface TvDoors { now: () => number; /** The offer as the supplier has it now, or null when it is gone. */ reprice: (id: string) => TvOffer | null; /** A licensed partner that can hold the money is signed (option B). */ partner_pay: boolean; /** LynkOmni's own fee for one order, shown before paying. */ fee: (o: TvOffer) => number; entry?: (passport: string, place: TvAirport, transit: boolean) => TvVisa }

const tvNo = (why: string): TvRes => ({ ok: false, why });
const tvWhole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const tvOf = (o: TvOffer): readonly TvLeg[] => o.slices.flatMap((s) => s.legs);

// ---- people, ages and names
/** Full years on a day. Someone born on 29 February is a year older on 1 March in other years. */
export function tvYears(born: string, day: string): number {
  const [y, m, d] = born.split("-").map(Number) as [number, number, number], [a, b, c] = day.split("-").map(Number) as [number, number, number];
  return a - y - (b < m || (b === m && c < d) ? 1 : 0);
}
export const tvAge = (born: string, day: string): TvAge => { const n = tvYears(born, day); return n < TV.ages.infant_under ? "infant" : n < TV.ages.child_under ? "child" : "adult"; };
/** Each person's kind on each direction, by the local day it leaves. */
export const tvAges = (o: TvOffer, people: readonly TvPerson[]): TvAge[][] => people.map((p) => o.slices.map((s) => tvAge(p.born, bkDate(s.legs[0]!.dep, s.legs[0]!.from.zone))));
/** A name as the machine-readable line of a passport writes it: A to Z only. */
export const tvLine = (s: string): string => s.normalize("NFKD").replace(/\p{M}/gu, "").toUpperCase().replace(/Æ/g, "AE").replace(/Œ/g, "OE").replace(/Ø/g, "OE").replace(/Ð/g, "D").replace(/Þ/g, "TH").replace(/Ł/g, "L").replace(/ẞ|ß/g, "SS").replace(/['’ʼ`-]/g, " ").replace(/[^A-Z ]/g, "").trim().replace(/ +/g, "<");
/** The first passport line as people type it: other signs for "<", spaces in its place, and no "<" at the end, which only fill the line up. */
export const tvTyped = (line: string): string => { const s = line.toUpperCase().replace(/[‹«＜〈]/g, (c) => (c === "«" ? "<<" : "<")).replace(/[\r\n\t]/g, "").trim(), l = s.includes("<<") ? s.replace(/ /g, "") : s.replace(/ /g, "<"); return l.length < 44 && /^P[A-Z<][A-Z]{3}[A-Z<]*[A-Z]<<[A-Z]/.test(l) ? l.padEnd(44, "<") : l; };
/** Whether the name on a ticket is the passport's name: the family name whole, and every given name typed must be there in order. The line is
 *  read on the device and never kept. `cut` names a passport that shortened a long name, which a person has to look at. */
export function tvNameFits(given: string, family: string, line: string): "fits" | "family" | "given" | "cut" | "unreadable" | "second" {
  const m = /^P[A-Z<][A-Z]{3}([A-Z<]{39})$/.exec(tvTyped(line)); if (!m) return /^[A-Z0-9<]{9}[0-9<][A-Z<]{3}[0-9]{6}/.test(tvTyped(line)) ? "second" : "unreadable";
  const [fam = "", giv = ""] = m[1]!.split("<<"), f = tvLine(family), g = tvLine(given), clean = (s: string): string => s.replace(/<+$/, "");
  if (clean(fam) !== f) return f.startsWith(clean(fam)) && clean(fam).length > 30 ? "cut" : "family";
  const have = clean(giv).split("<").filter(Boolean), want = g.split("<").filter(Boolean); if (!want.length) return "given";
  let i = 0; for (const w of want) { const at = have.indexOf(w, i); if (at < 0) return m[1]!.endsWith("<") ? "given" : "cut"; i = at + 1; }
  return "fits";
}

// ---- the whole price
export function tvPrice(o: TvOffer, ages: readonly (readonly TvAge[])[], bags: number, fee: number): TvPrice {
  const lines: TvPrice["lines"] = []; let fare = 0;
  ages.forEach((a, who) => o.slices.forEach((s, slice) => { const f = s.fare[a[slice]!], amount = f.base + f.tax; fare += amount; lines.push({ what: "person", who, slice, age: a[slice]!, amount }); }));
  const more = Math.max(0, bags - o.bags * ages.filter((a) => a[0] !== "infant").length) * o.bag_price * o.slices.length;
  if (more) { fare += more; lines.push({ what: "bags", who: -1, slice: -1, age: null, amount: more }); }
  if (fee) lines.push({ what: "fee", who: -1, slice: -1, age: null, amount: fee });
  return { lines, fare, fee, total: fare + fee, currency: o.currency };
}

// ---- time on the way
/** The minutes from the first take-off to the last landing, whatever the clocks on the ground say. */
export const tvMinutes = (s: TvSlice): number => Math.round((s.legs.at(-1)!.arr - s.legs[0]!.dep) / 60);
/** How many calendar days later it lands: 1 for the next day, -1 when it crosses the date line the other way. */
export function tvDays(l: { dep: number; arr: number; from: TvAirport; to: TvAirport }): number { const a = Date.parse(bkDate(l.dep, l.from.zone)), b = Date.parse(bkDate(l.arr, l.to.zone)); return Math.round((b - a) / 86_400_000); }
export function tvWarns(o: TvOffer, people: readonly TvPerson[], visa?: TvDoors["entry"]): TvWarn[] {
  const out: TvWarn[] = [], L = TV.layover;
  o.slices.forEach((s, slice) => {
    s.legs.forEach((l, i) => {
      const n = s.legs[i + 1]; if (!n) return; const min = Math.round((n.dep - l.arr) / 60), a = bkMinute(l.arr, l.to.zone), b = bkMinute(n.dep, n.from.zone);
      if (min >= L.long_min) out.push({ what: "long", slice, at: l.to.code, min });
      if (a >= L.night_from_min || (a < L.night_to_min) || b <= L.night_to_min || bkDate(l.arr, l.to.zone) !== bkDate(n.dep, n.from.zone)) out.push({ what: "night", slice, at: l.to.code, min });
      if (visa) for (const c of new Set(people.map((p) => p.passport ?? ""))) { const v = c ? visa(c, l.to, true) : "unknown"; if (v !== "not_needed") out.push({ what: v === "needed" ? "visa_needed" : "visa_unknown", slice, at: l.to.code, min: 0 }); }
    });
    const next = o.slices[slice + 1]; if (!s.separate || !next || next.legs[0]!.from.code !== s.legs.at(-1)!.to.code) return;
    const min = Math.round((next.legs[0]!.dep - s.legs.at(-1)!.arr) / 60); if (min < 1440) { out.push({ what: "separate", slice, at: next.legs[0]!.from.code, min }); if (min < TV.separate.transfer_min) out.push({ what: "short", slice, at: next.legs[0]!.from.code, min }); }
  });
  return out;
}
/** The same flights, whoever sells them. */
const tvSame = (o: TvOffer): string => tvOf(o).map((l) => `${l.airline}${l.number}/${l.from.code}/${l.dep}`).join(",");
const BACK = { all: 2, fee: 1, taxes: 0 } as const;

export class LiveFlights {
  offers: TvOffer[] = []; orders: TvOrder[] = []; private n = 0; private seen = new Set<string>();
  constructor(private d: TvDoors) {}

  // ---- finding
  /** Why this party cannot buy this offer, or null. */
  can(o: TvOffer, a: TvAsk): string | null {
    if (o.ends <= this.d.now()) return "over"; if (!o.card && !this.d.partner_pay) return "no_money_route";
    if (!a.people.length || a.people.length > TV.party_max || new Set(a.people.map((p) => p.ref)).size !== a.people.length) return "people";
    if (!tvWhole(a.bags)) return "bags"; if (o.needs_passport && a.people.some((p) => p.name !== undefined && p.name !== "fits")) return "name";
    const ages = tvAges(o, a.people);
    for (let s = 0; s < o.slices.length; s++) {
      const n = (k: TvAge): number => ages.filter((x) => x[s] === k).length; if (n("infant") > n("adult")) return n("adult") ? "infants" : "alone_infant";
      if (n("child") && !n("adult")) {
        if (o.alone_age === null) return "alone_no"; const day = bkDate(o.slices[s]!.legs[0]!.dep, o.slices[s]!.legs[0]!.from.zone);
        if (a.people.some((p) => tvYears(p.born, day) < o.alone_age!)) return "alone_young"; if (a.people.some((p) => !p.brings || !p.meets)) return "alone_adults";
      }
    }
    return null;
  }
  /** Every offer this party can really buy, each at its whole price; the same flights from two suppliers are one row, the truly better one. */
  find(a: TvAsk, sort: TvSort = "best"): TvRow[] {
    const same = new Map<string, TvRow[]>();
    for (const offer of this.offers) {
      if (this.can(offer, a) !== null) continue;
      const legs = offer.slices, row: TvRow = { offer, price: tvPrice(offer, tvAges(offer, a.people), a.bags, this.d.fee(offer)), min: legs.reduce((n, s) => n + tvMinutes(s), 0), stops: legs.reduce((n, s) => n + s.legs.length - 1, 0), beats: [], warns: tvWarns(offer, a.people, this.d.entry) };
      const k = `${tvSame(offer)}|${offer.currency}`; same.set(k, [...(same.get(k) ?? []), row]);
    }
    const rows = [...same.values()].map((g) => {
      g.sort((x, y) => x.price.total - y.price.total || BACK[y.offer.terms.cancel] - BACK[x.offer.terms.cancel] || (x.offer.id < y.offer.id ? -1 : 1)); const [top, ...rest] = g as [TvRow, ...TvRow[]];
      top.beats = rest.map((x) => ({ supplier: x.offer.supplier, more: x.price.total - top.price.total, why: x.price.total > top.price.total ? "cheaper" : BACK[top.offer.terms.cancel] > BACK[x.offer.terms.cancel] ? "refund" : "same" })); return top;
    });
    const low = Math.min(...rows.map((r) => r.price.total)), quick = Math.min(...rows.map((r) => r.min));
    const score = (r: TvRow): number => r.price.total / Math.max(1, low) + r.min / Math.max(1, quick) + r.stops * 0.25;                      // only price, time and stops: what LynkOmni earns never counts
    const by: Record<TvSort, (r: TvRow) => number> = { best: score, price: (r) => r.price.total, time: (r) => r.min, early: (r) => tvOf(r.offer)[0]!.dep };
    return rows.sort((x, y) => by[sort](x) - by[sort](y) || x.price.total - y.price.total || (x.offer.id < y.offer.id ? -1 : 1));
  }

  // ---- one order
  get(id: string): TvOrder | undefined { return this.orders.find((o) => o.id === id); }
  private set(o: TvOrder, s: TvState, what: string = s): boolean { if (!(TV.moves[o.state] as readonly string[]).includes(s)) return false; o.state = s; o.log.push({ t: this.d.now(), what }); return true; }
  start(offer: string, a: TvAsk, payer: string): TvRes {
    const o = this.offers.find((x) => x.id === offer); if (!o || !payer.trim()) return tvNo("no_offer"); const no = this.can(o, a); if (no) return tvNo(no); if (o.needs_passport && a.people.some((p) => p.name !== "fits")) return tvNo("name");
    const id = `fo${++this.n}`, t = this.d.now(), ages = tvAges(o, a.people);
    this.orders.push({ id, offer: o, people: a.people.map((p) => p.ref), ages, bags: a.bags, price: tvPrice(o, ages, a.bags, this.d.fee(o)), payer, state: o.hold ? "held" : "ready", made: t, until: o.hold ? Math.min(o.hold.until, o.ends) : o.ends, route: o.card ? "supplier" : "partner", next: null, parts: [], paid: [], paid_at: null, tickets: [], reference: "", changes: [], right: false, accepted: 0, flown: [], back: [], owed: null, why: "", log: [{ t, what: "made" }] });
    return { ok: true, id };
  }
  /** Asks the supplier for the price of this moment. Anything but the same total waits for the person's own yes; nothing is charged before. */
  ready(id: string): TvRes & { price?: TvPrice } {
    const o = this.get(id); if (!o || !["held", "ready", "asks_yes"].includes(o.state)) return tvNo("not_now");
    if (this.d.now() >= o.until) { this.set(o, "ended"); return tvNo("over"); }
    if (o.offer.hold?.price_kept && o.state === "held") return { ok: true, id, price: o.price };
    const now = this.d.reprice(o.offer.id); if (!now) { this.set(o, "ended", "gone"); return tvNo("gone"); }
    const p = tvPrice(now, o.ages, o.bags, this.d.fee(now));
    if (p.total === o.price.total && p.currency === o.price.currency) { o.offer = now; return { ok: true, id, price: o.price }; }
    o.next = p; o.offer = now; if (o.state !== "asks_yes") this.set(o, "asks_yes"); return { ok: false, why: "price_changed", price: p };
  }
  /** The person's yes to exactly this new total. */
  accept(id: string, total: number): TvRes { const o = this.get(id); if (!o || o.state !== "asks_yes" || !o.next || o.next.total !== total) return tvNo("price_changed"); o.price = o.next; o.next = null; this.set(o, "ready", "accepted_price"); return { ok: true, id }; }
  /** Several people pay: whole parts that add up exactly. Until all are in there is no order at the airline. */
  share(id: string, who: readonly string[]): TvRes {
    const o = this.get(id); if (!o || !["held", "ready"].includes(o.state) || o.paid.length || o.parts.length) return tvNo("not_now"); const n = who.length; if (n < 2 || n > TV.party_max || new Set(who).size !== n) return tvNo("people");
    const each = Math.floor(o.price.total / n), odd = o.price.total - each * n; o.parts = who.map((w, i) => ({ who: w, amount: each + (i < odd ? 1 : 0), ref: "" })); return { ok: true, id };
  }
  /** Asks the provider. The price is checked first, and one request waits at a time. */
  pay(id: string): TvRes & { ask?: number } {
    const o = this.get(id); if (!o) return tvNo("no_order"); if (o.state === "paying") return tvNo("waits");
    if (o.parts.length) return tvNo("shared"); const r = this.ready(id); if (!r.ok) return r; this.set(o, "paying"); return { ok: true, id, ask: o.price.total - this.paidIn(o) };
  }
  paidIn(o: TvOrder): number { return o.paid.reduce((n, p) => n + p.amount, 0); }
  /** The provider's answer. The same reference twice changes nothing. A part of a shared cost names who paid it. */
  paid(id: string, amount: number, ref: string, x: { how?: "card" | "credit"; who?: string } = {}): TvRes {
    const o = this.get(id); if (!o) return tvNo("no_order"); if (!ref || this.seen.has(ref)) return ref ? { ok: true, id } : tvNo("ref"); if (!tvWhole(amount) || !amount) return tvNo("not_whole");
    if (o.parts.length) { const p = o.parts.find((y) => y.who === x.who); if (!p || p.ref || p.amount !== amount) return tvNo("part"); p.ref = ref; }
    this.seen.add(ref); o.paid.push({ amount, ref, how: x.how ?? "card", t: this.d.now() });
    const over = ["ended", "failed", "refund_due", "refunded", "cancelled"].includes(o.state); if (over) { this.owe(o, "late"); return tvNo("over"); }
    if (this.paidIn(o) < o.price.total) return { ok: true, id };
    if (o.state !== "paying") { if (!this.set(o, "paying")) return tvNo("not_now"); } o.paid_at = this.d.now(); this.set(o, "ticketing"); return { ok: true, id };
  }
  /** The provider said no: nothing was taken, and the order can be tried again while the seat is kept. */
  notPaid(id: string): TvRes { const o = this.get(id); if (!o || o.state !== "paying" || o.paid.length) return tvNo("not_now"); o.state = o.offer.hold ? "held" : "ready"; o.log.push({ t: this.d.now(), what: "not_paid" }); return { ok: true, id }; }
  /** The supplier's answer: a ticket number for every traveller and its own reference, or that it failed. */
  ticketed(id: string, reference: string, tickets: readonly { who: string; number: string }[]): TvRes {
    const o = this.get(id); if (!o) return tvNo("no_order"); if (o.state === "ticketed") return o.reference === reference ? { ok: true, id } : tvNo("second_answer");
    if (o.state !== "ticketing") return tvNo("not_paid"); if (!reference.trim() || tickets.length !== o.people.length || o.people.some((p) => tickets.filter((x) => x.who === p && x.number.trim()).length !== 1)) return tvNo("tickets");
    o.reference = reference; o.tickets = tickets.map((x) => ({ ...x })); this.set(o, "ticketed"); return { ok: true, id };
  }
  noTicket(id: string, why: string): TvRes { const o = this.get(id); if (!o || o.state !== "ticketing") return tvNo("not_now"); this.owe(o, why); return { ok: true, id }; }
  /** The watchdog: paid with no ticket in time is owed back in full, and a hold or a shared cost that ran out ends. */
  tick(): { refund_due: string[]; ended: string[] } {
    const t = this.d.now(), out = { refund_due: [] as string[], ended: [] as string[] };
    for (const o of this.orders) {
      if (o.state === "ticketing" && t - o.paid_at! > TV.ticketing_wait_s) { this.owe(o, "no_ticket"); out.refund_due.push(o.id); }
      if (["held", "ready", "asks_yes"].includes(o.state) && t >= o.until) { this.set(o, "ended"); out.ended.push(o.id); if (o.paid.length) this.owe(o, "not_all_paid"); }
    }
    return out;
  }
  private owe(o: TvOrder, why: string): void {
    const had = (h: "card" | "credit"): number => o.paid.filter((p) => p.how === h).reduce((n, p) => n + p.amount, 0) - o.back.filter((p) => p.how === h).reduce((n, p) => n + p.amount, 0);
    this.due(o, { card: had("card"), credit: had("credit") }, why); if (o.state !== "refund_due") { o.state = "refund_due"; o.log.push({ t: this.d.now(), what: `refund_due:${why}` }); }
  }
  /** Who owes it and by when: whoever took the money. LynkOmni never did. */
  private due(o: TvOrder, x: { card: number; credit: number }, why: string): void { o.owed = { ...x, by: this.d.now() + o.offer.terms.refund_days * 86_400, who: o.route === "supplier" ? "airline" : "partner" }; o.why = why; }

  // ---- the airline changes something
  /** The times as they are now. */
  times(o: TvOrder, slice: number, leg: number): { dep: number | null; arr: number | null } { const c = o.changes.filter((x) => x.slice === slice && x.leg === leg).at(-1), l = o.offer.slices[slice]!.legs[leg]!; return c ? { dep: c.dep, arr: c.arr } : { dep: l.dep, arr: l.arr }; }
  moved(id: string, slice: number, leg: number, dep: number | null, arr: number | null): TvRes {
    const o = this.get(id), l = o?.offer.slices[slice]?.legs[leg]; if (!o || !l || o.state !== "ticketed" || o.flown.includes(slice)) return tvNo("not_now"); const was = this.times(o, slice, leg); if (was.dep === dep && was.arr === arr) return { ok: true, id };
    o.changes.push({ t: this.d.now(), slice, leg, dep, arr }); if (dep === null || arr === null || Math.max(Math.abs(dep - l.dep), Math.abs(arr - l.arr)) >= o.offer.terms.moved_min * 60) o.right = true; return { ok: true, id };
  }
  /** One story for each flight that is not as it was booked: then and now. A flight that came back to its first time is not in it. */
  story(id: string): { slice: number; leg: number; was: number; now: number | null; min: number }[] {
    const o = this.get(id); if (!o) return []; return o.offer.slices.flatMap((s, slice) => s.legs.map((l, leg) => { const n = this.times(o, slice, leg); return { slice, leg, was: l.dep, now: n.dep, min: n.dep === null ? 0 : Math.round((n.dep - l.dep) / 60) }; })).filter((x) => x.now !== x.was);
  }
  /** The connections that no longer work with the times as they are now, and who has to put it right: on one ticket the airline finds another
   *  way at no cost; between separate tickets nobody owes the traveller anything, and the next ticket is cancelled by its own rule. */
  missed(id: string): { slice: number; leg: number; short_min: number; who: "airline" | "traveller" }[] {
    const o = this.get(id), out: { slice: number; leg: number; short_min: number; who: "airline" | "traveller" }[] = []; if (!o) return out; const all = o.offer.slices.flatMap((s, slice) => s.legs.map((_, leg) => ({ slice, leg })));
    all.forEach((x, i) => { const n = all[i + 1], a = this.times(o, x.slice, x.leg).arr, d = n && this.times(o, n.slice, n.leg).dep; if (!n || d === null || d === undefined || o.flown.includes(n.slice)) return; if (a === null ? x.slice === n.slice : a > d) out.push({ slice: n.slice, leg: n.leg, short_min: a === null ? 0 : Math.ceil((a - d) / 60), who: x.slice === n.slice ? "airline" : "traveller" }); }); return out;
  }
  /** The traveller keeps the trip as it is now. */
  keep(id: string): TvRes { const o = this.get(id); if (!o || o.state !== "ticketed" || !o.right) return tvNo("not_now"); if (this.story(id).some((x) => x.now === null)) return tvNo("cancelled_flight"); o.right = false; o.accepted = o.changes.length; return { ok: true, id }; }
  /** This direction was flown: the airline's own word. */
  flew(id: string, slice: number): TvRes { const o = this.get(id); if (!o || o.state !== "ticketed" || !o.offer.slices[slice] || o.flown.includes(slice)) return tvNo("not_now"); o.flown.push(slice); return { ok: true, id }; }

  // ---- cancelling
  /** What comes back, worked out before the yes: line by line, and how it is split over what was paid. LynkOmni's own fee comes back only
   *  when the airline broke the trip or the free hours are not over. */
  cancelling(id: string): { lines: { what: "fare" | "tax" | "bags" | "fee" | "airline_fee"; amount: number }[]; back: number; kept: number; card: number; credit: number; free: boolean } | null {
    const o = this.get(id); if (!o || o.state !== "ticketed") return null;
    const T = o.offer.terms, free = o.right || (!o.flown.length && this.d.now() < o.made + T.free_s), un = o.offer.slices.map((_, i) => i).filter((i) => !o.flown.includes(i)); let fare = 0, tax = 0;
    o.ages.forEach((a) => un.forEach((i) => { const f = o.offer.slices[i]!.fare[a[i]!]; fare += f.base; tax += f.tax; }));
    const each = o.price.lines.find((l) => l.what === "bags")?.amount ?? 0, bags = Math.floor(each / o.offer.slices.length) * un.length, keepFare = !free && T.cancel === "taxes";
    const cut = free || T.cancel !== "fee" ? 0 : Math.min(fare + bags, T.cancel_fee * o.people.length);
    const lines = [{ what: "fare" as const, amount: keepFare ? 0 : fare }, { what: "tax" as const, amount: tax }, { what: "bags" as const, amount: keepFare ? 0 : bags }, { what: "fee" as const, amount: free ? o.price.fee : 0 }, { what: "airline_fee" as const, amount: -cut }].filter((l) => l.amount);
    const back = lines.reduce((n, l) => n + l.amount, 0), had = (h: "card" | "credit"): number => o.paid.filter((p) => p.how === h).reduce((n, p) => n + p.amount, 0);
    const first = T.back_order === "credit_first" ? "credit" : "card", a = Math.min(back, had(first)), b = back - a; return { lines, back, kept: this.paidIn(o) - back, card: first === "card" ? a : b, credit: first === "credit" ? a : b, free };
  }
  /** The person's yes to exactly this amount. */
  cancel(id: string, back: number): TvRes {
    const o = this.get(id), c = this.cancelling(id); if (!o || !c) return tvNo("not_now"); if (c.back !== back) return tvNo("changed"); this.set(o, "cancelled");
    if (c.back) { this.due(o, { card: c.card, credit: c.credit }, "cancelled"); this.set(o, "refund_due", "refund_due:cancelled"); } return { ok: true, id };
  }
  /** The provider confirmed that money went back. Never more than is owed. */
  refunded(id: string, amount: number, ref: string, how: "card" | "credit" = "card"): TvRes {
    const o = this.get(id); if (!o?.owed || o.state !== "refund_due") return tvNo("not_now"); if (o.back.some((b) => b.ref === ref)) return { ok: true, id }; if (!tvWhole(amount) || !amount || !ref || amount > o.owed[how]) return tvNo("more_than_owed");
    o.back.push({ amount, ref, how, t: this.d.now() }); o.owed = { ...o.owed, [how]: o.owed[how] - amount }; if (!o.owed.card && !o.owed.credit) this.set(o, "refunded"); return { ok: true, id };
  }
  /** Refunds that are late, so a person at LynkSupport takes them up. */
  late(): TvOrder[] { const t = this.d.now(); return this.orders.filter((o) => o.state === "refund_due" && o.owed && o.owed.by < t); }
}
