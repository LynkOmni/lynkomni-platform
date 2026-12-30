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
export interface TvLeg { airline: string; number: string; from: TvAirport; to: TvAirport; dep: number; arr: number; /** The airline whose plane and people really fly it, when that is another one. */ by?: string }
/** One direction of travel. Its fare is for each kind of traveller: the airline's part and the taxes. */
export interface TvSlice { legs: readonly TvLeg[]; fare: Record<TvAge, { base: number; tax: number }>; /** Its own ticket, sold beside the others. */ separate?: boolean }
export interface TvTerms {
  /** What comes back when the traveller cancels: all of the unused part, less `cancel_fee` for each person, or only the taxes. */ cancel: "all" | "fee" | "taxes"; cancel_fee: number;
  change: "free" | "fee" | "no"; change_fee: number; /** The law or the airline lets the traveller cancel free for this long after booking. */ free_s: number;
  /** A change by the airline of this many minutes or more gives a full refund. */ moved_min: number; /** Days the airline has to pay a refund. */ refund_days: number; back_order: (typeof TV.back_order)[number];
}
export interface TvOffer {
  id: string; supplier: string; slices: readonly TvSlice[]; currency: string; terms: TvTerms; /** Bags in the price for each person, and what one more costs for each person and direction. */ bags: number; bag_price: number;
  hold: { until: number; price_kept: boolean } | null; ends: number; /** The airline or supplier takes the card itself (option A). */ card: boolean; /** The youngest age this airline takes alone; null when it takes no child alone. */ alone_age: number | null;
  /** The airline's fare of this name, the cabin, what can be added and which cover the insurer offers with it. */ brand?: TvBrand; cabin?: TvCabin; /** What each person may carry on board: kilograms (0 where only a small bag under the seat is free) and the largest size in centimetres; the weight of a checked bag. */ hand?: { kg: number; cm: readonly [number, number, number] }; bag_kg?: number; /** A fare only for some people, who show their proof at check-in. */ special?: TvSpecial; adds?: readonly TvMore[]; covers?: readonly TvCover[]; /** What the airline takes off this booking for a code the traveller typed. Only the airline's own reference is kept, never the code. */ off?: { ref: string; amount: number }; /** Points of the airline's own club each traveller earns. */ earn?: number;
}
export type TvSpecial = (typeof TV.specials.kinds)[number]; export type TvBrand = (typeof TV.brands)[number]; export type TvCabin = (typeof TV.cabins)[number]; export type TvAddKind = "seat" | "bag" | "sports" | "music" | "pet" | "priority" | "lounge" | "meal" | "wifi"; export type TvCoverKind = (typeof TV.covers.kinds)[number];
/** Something the airline sells with this fare: its price for one person and one direction, or for one person and one flight (a meal, internet). */
export interface TvMore { kind: Exclude<TvAddKind, "seat">; price: number }
/** What the licensed insurer offers: the price for one person, the most it pays, and who it is. */
export interface TvCover { kind: TvCoverKind; price: number; most: number; insurer: string }
/** One flight's own seats as the airline has them now. Rows are named by number, seats by letter; a price is for one person on this flight. */
export interface TvSeats { across: number; walks: readonly number[]; rows: readonly { from: number; to: number; price: number; kind: "front" | "room" | "usual" }[]; taken: readonly string[] }
/** What a person asked for: who is the traveller's place in the party; label is the seat or the kind of meal. */
export interface TvPick { kind: TvAddKind; who: number; slice: number; leg: number; label?: string }
export interface TvAdd extends TvPick { amount: number }
export interface TvSafe { kind: TvCoverKind; amount: number; insurer: string }
/** Value that pays a flight before a card does: kept with one airline instead of money back, a gift card of the partner that holds it (every airline: ""), or points of an airline's club at the worth the airline gives them. */
export type TvValue = "airline" | "gift" | "points";
export interface TvCredit { id: string; kind: TvValue; airline: string; left: number; currency: string; until: number }
/** A change the traveller asked for on a ticket: other seats and extras, or another date. */
export interface TvLater { kind: "adds" | "date"; adds: TvAdd[]; offer: TvOffer | null; ask: number; fare: number; fee: number; state: (typeof TV.later.states)[number]; ref: string }
export interface TvPerson { ref: string; born: string; /** The country of the passport. */ passport?: string; /** For a child who flies alone: who brings and who meets them. */ brings?: string; meets?: string }
export interface TvAsk { people: readonly TvPerson[]; bags: number }
export interface TvPrice { lines: { what: "person" | "bags" | "fee" | "add" | "cover" | "change" | "off"; who: number; slice: number; age: TvAge | null; amount: number; kind?: string }[]; fare: number; fee: number; /** What the insurer takes. */ cover?: number; total: number; currency: string }
export interface TvWarn { what: "separate" | "short" | "night" | "long" | "visa_needed" | "visa_unknown"; slice: number; at: string; min: number }
export interface TvRow { offer: TvOffer; price: TvPrice; min: number; stops: number; /** The same flights sold dearer elsewhere, and why this one is shown. */ beats: { supplier: string; more: number; why: "cheaper" | "refund" | "same" }[]; warns: TvWarn[]; /** The same flights in each of the airline's fares, the cheapest first. */ fares: TvRow[] }
export interface TvChange { t: number; slice: number; leg: number; dep: number | null; arr: number | null }
export interface TvOrder {
  id: string; offer: TvOffer; people: string[]; ages: TvAge[][]; bags: number; price: TvPrice; payer: string; state: TvState; made: number; until: number; route: "supplier" | "partner"; next: TvPrice | null;
  parts: { who: string; amount: number; ref: string }[]; paid: { amount: number; ref: string; how: "card" | "credit"; t: number }[]; paid_at: number | null; tickets: { who: string; number: string }[]; reference: string;
  changes: TvChange[]; right: boolean; accepted: number; flown: number[]; back: { amount: number; ref: string; how: "card" | "credit"; t: number }[]; owed: { card: number; credit: number; by: number; who: "airline" | "partner" } | null; why: string; log: { t: number; what: string }[];
  /** Seats and extras that are paid, the cover, and a change on its way. */ adds: TvAdd[]; covers: TvSafe[]; later: TvLater | null; /** The licensed lender that is asked to pay for the traveller, who then pays the lender in parts. */ lender?: string;
}
export interface TvRes { ok: boolean; why?: string; id?: string }
export interface TvDoors { now: () => number; /** The offer as the supplier has it now, or null when it is gone. off: the airline's reference of a code that was taken. */ reprice: (id: string, off?: string) => TvOffer | null; /** A licensed partner that can hold the money is signed (option B). */ partner_pay: boolean; /** LynkOmni's own fee for one order, shown before paying. */ fee: (o: TvOffer) => number; entry?: (passport: string, place: TvAirport, transit: boolean) => TvVisa; /** The airline's seats on one flight now, or null when it shows none. */ seats?: (o: TvOffer, slice: number, leg: number) => TvSeats | null }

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

/** Whether any flight of the trip goes to another country: only then does the airline need a passport number. */
export const tvAbroad = (o: TvOffer): boolean => o.slices.some((s) => s.legs.some((l) => l.from.country !== l.to.country));
/** A passport as typed: its number, the country that issued it and its last day. Nothing here says that it is real or whose it is; that is for the airport. */
export interface TvPass { no: string; from: string; until: string }
/** What is not filled in the way an airline takes it, or null. It must be good until the trip is over. */
export function tvPassWhy(p: TvPass, o: TvOffer): "no" | "from" | "until" | "old" | null {
  if (!/^[A-Z0-9]{5,20}$/.test(tvPassNo(p.no))) return "no"; if (!/^[A-Z]{2}$/.test(p.from)) return "from"; if (!/^\d{4}-\d{2}-\d{2}$/.test(p.until) || new Date(`${p.until}T00:00:00Z`).toISOString().slice(0, 10) !== p.until) return "until"; const l = o.slices.at(-1)!.legs.at(-1)!; return p.until < bkDate(l.arr, l.to.zone) ? "old" : null;
}
/** Spaces and hyphens are only how a person writes it. */
export const tvPassNo = (s: string): string => s.replace(/[\s-]/g, "").toUpperCase();

// ---- the whole price
/** The airline's own part of the fares: a code never takes anything off the taxes. */
const tvBase = (o: TvOffer, ages: readonly (readonly TvAge[])[]): number => ages.reduce((n, a) => n + o.slices.reduce((m, s, i) => m + s.fare[a[i]!].base, 0), 0);
export function tvPrice(o: TvOffer, ages: readonly (readonly TvAge[])[], bags: number, fee: number, adds: readonly TvAdd[] = [], covers: readonly TvSafe[] = []): TvPrice {
  const lines: TvPrice["lines"] = []; let fare = 0;
  ages.forEach((a, who) => o.slices.forEach((s, slice) => { const f = s.fare[a[slice]!], amount = f.base + f.tax; fare += amount; lines.push({ what: "person", who, slice, age: a[slice]!, amount }); }));
  const more = Math.max(0, bags - o.bags * ages.filter((a) => a[0] !== "infant").length) * o.bag_price * o.slices.length;
  if (more) { fare += more; lines.push({ what: "bags", who: -1, slice: -1, age: null, amount: more }); }
  for (const x of adds) if (x.amount) { fare += x.amount; lines.push({ what: "add", who: x.who, slice: x.slice, age: null, amount: x.amount, kind: x.kind }); }
  const cover = covers.reduce((n, x) => n + x.amount, 0); for (const x of covers) lines.push({ what: "cover", who: -1, slice: -1, age: null, amount: x.amount, kind: x.kind });
  if (o.off) { const n = Math.min(o.off.amount, tvBase(o, ages)); if (n) { fare -= n; lines.push({ what: "off", who: -1, slice: -1, age: null, amount: -n }); } }
  if (fee) lines.push({ what: "fee", who: -1, slice: -1, age: null, amount: fee });
  return { lines, fare, fee, ...(cover ? { cover } : {}), total: fare + fee + cover, currency: o.currency };
}

// ---- seats and extras
/** The price of one seat, or null when the airline does not sell it now. */
export function tvSeat(m: TvSeats | null, label: string): number | null {
  const x = /^([1-9]\d?)([A-K])$/.exec(label), row = Number(x?.[1]), r = m?.rows.find((y) => row >= y.from && row <= y.to); if (!m || !x || !r || x[2]!.charCodeAt(0) - 65 >= m.across || m.taken.includes(label)) return null; return r.price;
}
/** What was asked for at the airline's own prices, or why it cannot be: a price never comes from the page. A baby has no seat of its own. */
export function tvAdds(o: TvOffer, ages: readonly (readonly TvAge[])[], picks: readonly TvPick[], seats: TvDoors["seats"]): { adds: TvAdd[] } | { why: string } {
  const out: TvAdd[] = [], used = new Set<string>(), once = new Set<string>(), M: readonly string[] = TV.adds.meals, legs: readonly string[] = TV.adds.person_leg;
  for (const p of picks) {
    const a = ages[p.who], s = o.slices[p.slice], per = legs.includes(p.kind); if (!a || !s || (per && !s.legs[p.leg]) || (!per && p.leg !== 0)) return { why: "adds" }; const k = `${p.kind}|${p.who}|${p.slice}|${p.leg}`; if (once.has(k)) return { why: "twice" }; once.add(k);
    if (p.kind === "seat") { const n = tvSeat(seats?.(o, p.slice, p.leg) ?? null, p.label ?? ""), q = `${p.slice}|${p.leg}|${p.label}`; if (a[p.slice] === "infant") return { why: "lap" }; if (n === null || used.has(q)) return { why: "seat_taken" }; used.add(q); out.push({ ...p, amount: n }); continue; }
    const x = o.adds?.find((y) => y.kind === p.kind); if (!x || (p.kind === "meal" && !M.includes(p.label ?? "")) || (a[p.slice] === "infant" && p.kind !== "bag")) return { why: "adds" }; out.push({ ...p, amount: x.price });
  }
  return { adds: out };
}
/** The cover the person said yes to, at the insurer's price for everyone on the booking. */
export function tvCovers(o: TvOffer, people: number, yes: readonly TvCoverKind[]): TvSafe[] { return (o.covers ?? []).filter((c) => yes.includes(c.kind)).map((c) => ({ kind: c.kind, amount: c.price * people, insurer: c.insurer })); }

/** How many letters differ between two names, accents and spaces left out. */
export function tvLetters(a: string, b: string): number {
  const s = (x: string): string[] => [...x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[\s'’-]/g, "")], p = s(a), q = s(b); let row = q.map((_, i) => i + 1); row.unshift(0);
  p.forEach((c, i) => { const next = [i + 1]; q.forEach((d, j) => { next.push(Math.min(row[j + 1]! + 1, next[j]! + 1, row[j]! + (c === d ? 0 : 1))); }); row = next; }); return row.at(-1)!;
}
/** Whether a name may be put right on a ticket: a spelling mistake, never another person. */
export const tvMayFix = (was: string, now: string): boolean => { const n = tvLetters(was, now); return now.trim().length > 1 && n > 0 && n <= TV.names.most_letters && n * 2 < [...was].length; };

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
/** Which thing it is, so that a new choice takes the place of the old one. */
const tvThing = (x: TvPick): string => `${x.kind}|${x.who}|${x.slice}|${x.leg}`;
const BACK = { all: 2, fee: 1, taxes: 0 } as const;

export class LiveFlights {
  offers: TvOffer[] = []; orders: TvOrder[] = []; private n = 0; private seen = new Set<string>();
  constructor(private d: TvDoors) {}

  /** The airline's seats as they are now. */
  get seats(): TvDoors["seats"] { return this.d.seats; }
  // ---- finding
  /** Why this party cannot buy this offer, or null. */
  can(o: TvOffer, a: TvAsk): string | null {
    if (o.ends <= this.d.now()) return "over"; if (!o.card && !this.d.partner_pay) return "no_money_route";
    if (!a.people.length || a.people.length > TV.party_max || new Set(a.people.map((p) => p.ref)).size !== a.people.length) return "people";
    if (!tvWhole(a.bags)) return "bags";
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
      const legs = offer.slices, row: TvRow = { offer, price: tvPrice(offer, tvAges(offer, a.people), a.bags, this.d.fee(offer)), min: legs.reduce((n, s) => n + tvMinutes(s), 0), stops: legs.reduce((n, s) => n + s.legs.length - 1, 0), beats: [], warns: tvWarns(offer, a.people, this.d.entry), fares: [] };
      const k = `${tvSame(offer)}|${offer.currency}|${offer.brand ?? ""}`; same.set(k, [...(same.get(k) ?? []), row]);
    }
    const each = [...same.values()].map((g) => {
      g.sort((x, y) => x.price.total - y.price.total || BACK[y.offer.terms.cancel] - BACK[x.offer.terms.cancel] || (x.offer.id < y.offer.id ? -1 : 1)); const [top, ...rest] = g as [TvRow, ...TvRow[]];
      top.beats = rest.map((x) => ({ supplier: x.offer.supplier, more: x.price.total - top.price.total, why: x.price.total > top.price.total ? "cheaper" : BACK[top.offer.terms.cancel] > BACK[x.offer.terms.cancel] ? "refund" : "same" })); return top;
    });
    const flights = new Map<string, TvRow[]>(); for (const r of each) { const k = `${tvSame(r.offer)}|${r.offer.currency}`; flights.set(k, [...(flights.get(k) ?? []), r]); }
    const rows = [...flights.values()].map((g) => { const l = g.sort((x, y) => x.price.total - y.price.total || (x.offer.id < y.offer.id ? -1 : 1)); l[0]!.fares = l; return l[0]!; });
    const low = Math.min(...rows.map((r) => r.price.total)), quick = Math.min(...rows.map((r) => r.min));
    const score = (r: TvRow): number => r.price.total / Math.max(1, low) + r.min / Math.max(1, quick) + r.stops * 0.25;                      // only price, time and stops: what LynkOmni earns never counts
    const by: Record<TvSort, (r: TvRow) => number> = { best: score, price: (r) => r.price.total, time: (r) => r.min, early: (r) => tvOf(r.offer)[0]!.dep };
    return rows.sort((x, y) => by[sort](x) - by[sort](y) || x.price.total - y.price.total || (x.offer.id < y.offer.id ? -1 : 1));
  }

  /** The airline's answer to a code: what it takes off this offer. A second code takes the place of the first. */
  promo(offer: string, off: { ref: string; amount: number }): TvRes { const i = this.offers.findIndex((o) => o.id === offer); if (i < 0 || !off.ref || !tvWhole(off.amount) || !off.amount) return tvNo("no_offer"); this.offers[i] = { ...this.offers[i]!, off: { ...off } }; return { ok: true }; }
  // ---- one order
  get(id: string): TvOrder | undefined { return this.orders.find((o) => o.id === id); }
  private set(o: TvOrder, s: TvState, what: string = s): boolean { if (!(TV.moves[o.state] as readonly string[]).includes(s)) return false; o.state = s; o.log.push({ t: this.d.now(), what }); return true; }
  start(offer: string, a: TvAsk, payer: string, picks: readonly TvPick[] = [], yes: readonly TvCoverKind[] = []): TvRes {
    const o = this.offers.find((x) => x.id === offer); if (!o || !payer.trim()) return tvNo("no_offer"); const no = this.can(o, a); if (no) return tvNo(no);
    const ages = tvAges(o, a.people), x = tvAdds(o, ages, picks, this.d.seats); if ("why" in x) return tvNo(x.why); const id = `fo${++this.n}`, t = this.d.now(), covers = tvCovers(o, a.people.length, yes);
    this.orders.push({ id, offer: o, people: a.people.map((p) => p.ref), ages, bags: a.bags, price: tvPrice(o, ages, a.bags, this.d.fee(o), x.adds, covers), adds: x.adds, covers, later: null, payer, state: o.hold ? "held" : "ready", made: t, until: o.hold ? Math.min(o.hold.until, o.ends) : o.ends, route: o.card ? "supplier" : "partner", next: null, parts: [], paid: [], paid_at: null, tickets: [], reference: "", changes: [], right: false, accepted: 0, flown: [], back: [], owed: null, why: "", log: [{ t, what: "made" }] });
    return { ok: true, id };
  }
  /** Asks the supplier for the price of this moment. Anything but the same total waits for the person's own yes; nothing is charged before. */
  ready(id: string): TvRes & { price?: TvPrice } {
    const o = this.get(id); if (!o || !["held", "ready", "asks_yes"].includes(o.state)) return tvNo("not_now");
    if (this.d.now() >= o.until) { this.set(o, "ended"); return tvNo("over"); }
    if (o.offer.hold?.price_kept && o.state === "held") return { ok: true, id, price: o.price };
    const now = this.d.reprice(o.offer.id, o.offer.off?.ref); if (!now) { this.set(o, "ended", "gone"); return tvNo("gone"); }
    const p = tvPrice(now, o.ages, o.bags, this.d.fee(now), o.adds, o.covers);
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
    if (o.later?.state === "paying") { if (amount !== o.later.ask) return tvNo("part"); this.seen.add(ref); o.later.ref = ref; o.later.state = o.state === "ticketed" ? "sent" : "owed"; return { ok: true, id }; }
    if (o.parts.length) { const p = o.parts.find((y) => y.who === x.who); if (!p || p.ref || p.amount !== amount) return tvNo("part"); p.ref = ref; }
    this.seen.add(ref); o.paid.push({ amount, ref, how: x.how ?? "card", t: this.d.now() });
    const over = ["ended", "failed", "refund_due", "refunded", "cancelled"].includes(o.state); if (over) { this.owe(o, "late"); return tvNo("over"); }
    if (this.paidIn(o) < o.price.total) return { ok: true, id };
    if (o.state !== "paying") { if (!this.set(o, "paying")) return tvNo("not_now"); } o.paid_at = this.d.now(); this.set(o, "ticketing"); return { ok: true, id };
  }
  /** The provider said no: nothing was taken, and the order can be tried again while the seat is kept. */
  notPaid(id: string): TvRes { const o = this.get(id); if (o?.later?.state === "paying") { o.later.state = "asks"; return { ok: true, id }; } if (!o || o.state !== "paying" || o.paid.some((p) => p.how === "card")) return tvNo("not_now"); o.state = o.offer.hold ? "held" : "ready"; o.log.push({ t: this.d.now(), what: "not_paid" }); return { ok: true, id }; }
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

  /** Ten people or more at the price the airline gave: one order, one ticket for every name. */
  groupOrder(offer: TvOffer, people: readonly string[], payer: string, until: number): TvRes {
    if (people.length < TV.groups.from || people.length > TV.groups.most || new Set(people).size !== people.length || !payer.trim()) return tvNo("people"); if (this.d.now() >= until) return tvNo("over");
    const ages = people.map(() => offer.slices.map((): TvAge => "adult")), id = `fo${++this.n}`, t = this.d.now(); this.orders.push({ id, offer: { ...offer, hold: { until, price_kept: true } }, people: [...people], ages, bags: 0, price: tvPrice(offer, ages, 0, 0), adds: [], covers: [], later: null, payer, state: "held", made: t, until, route: offer.card ? "supplier" : "partner", next: null, parts: [], paid: [], paid_at: null, tickets: [], reference: "", changes: [], right: false, accepted: 0, flown: [], back: [], owed: null, why: "", log: [{ t, what: "made" }] }); return { ok: true, id };
  }
  /** Asks a licensed lender to pay the whole price now. LynkOmni lends nothing: a yes is the provider's payment like any other, a no leaves the order as it was. */
  lend(id: string, lender: string): TvRes & { ask?: number } { const o = this.get(id); if (!o || !lender.trim() || o.paid.length) return tvNo("not_now"); const r = this.pay(id); if (r.ok) o.lender = lender; return r; }
  /** The lender's answer, written by the cloud. */
  lent(id: string, ok: boolean, ref: string): TvRes { const o = this.get(id); if (!o?.lender || o.state !== "paying") return tvNo("not_now"); if (ok) return this.paid(id, o.price.total, ref); delete o.lender; return this.notPaid(id); }

  // ---- something more, or another date, on a ticket
  /** Other seats and extras: each at the airline's price now, less what was already paid for the same thing. */
  more(id: string, picks: readonly TvPick[]): TvRes {
    const o = this.get(id); if (!o || o.state !== "ticketed" || (o.later && !["done", "back"].includes(o.later.state))) return tvNo("not_now"); if (!picks.length || picks.some((p) => o.flown.includes(p.slice))) return tvNo("adds");
    const x = tvAdds(o.offer, o.ages, picks, this.d.seats); if ("why" in x) return tvNo(x.why); const had = (p: TvAdd): number => o.adds.find((y) => tvThing(y) === tvThing(p))?.amount ?? 0;
    o.later = { kind: "adds", adds: x.adds, offer: null, ask: x.adds.reduce((n, p) => n + Math.max(0, p.amount - had(p)), 0), fare: 0, fee: 0, state: "asks", ref: "" }; return { ok: true, id };
  }
  /** The same trip on other days, or to another city when `route` is asked: the difference when the fare is dearer, and the airline's change fee for each person. */
  move(id: string, now: TvOffer, route = false): TvRes {
    const o = this.get(id), T = o?.offer.terms; if (!o || !T || o.state !== "ticketed" || o.flown.length || (o.later && !["done", "back"].includes(o.later.state))) return tvNo("not_now"); if (T.change === "no") return tvNo("no_change");
    const ends = (f: TvOffer): string => f.slices.map((s) => `${s.legs[0]!.from.code}-${s.legs.at(-1)!.to.code}`).join(); if (now.currency !== o.offer.currency || (!route && ends(now) !== ends(o.offer)) || now.slices.length !== o.offer.slices.length || now.brand !== o.offer.brand || now.cabin !== o.offer.cabin) return tvNo("other_trip");
    const fare = Math.max(0, tvPrice(now, o.ages, o.bags, 0).fare - tvPrice(o.offer, o.ages, o.bags, 0).fare), fee = T.change === "fee" && !o.right ? T.change_fee * o.people.length : 0; o.later = { kind: "date", adds: [], offer: now, ask: fare + fee, fare, fee, state: "asks", ref: "" }; return { ok: true, id };
  }
  /** The person's yes to exactly this amount. Nothing to pay goes straight to the airline. */
  laterPay(id: string, ask: number): TvRes & { ask?: number } { const l = this.get(id)?.later; if (!l || l.state !== "asks") return tvNo("not_now"); if (l.ask !== ask) return tvNo("changed"); l.state = ask ? "paying" : "sent"; return { ok: true, id, ask }; }
  laterDrop(id: string): TvRes { const o = this.get(id); if (o?.later?.state !== "asks") return tvNo("not_now"); o.later = null; return { ok: true, id }; }
  /** The airline's own answer. A no leaves the ticket as it was, and that payment is owed back in full. */
  laterAnswer(id: string, ok: boolean): TvRes {
    const o = this.get(id), l = o?.later; if (!o || !l || l.state !== "sent") return tvNo("not_now"); if (!ok) { l.state = l.ask ? "owed" : "back"; o.log.push({ t: this.d.now(), what: "change_refused" }); return { ok: true, id }; }
    if (l.ask) o.paid.push({ amount: l.ask, ref: l.ref, how: "card", t: this.d.now() }); if (l.kind === "adds") o.adds = [...o.adds.filter((y) => !l.adds.some((p) => tvThing(p) === tvThing(y))), ...l.adds]; else { o.offer = l.offer!; o.adds = o.adds.map((x) => (x.kind === "seat" ? { ...x, label: "" } : x)); o.changes = []; o.accepted = 0; o.right = false; }
    const p = tvPrice(o.offer, o.ages, o.bags, o.price.fee, o.adds, o.covers), all = this.paidIn(o); if (all !== p.total) p.lines.push({ what: "change", who: -1, slice: -1, age: null, amount: all - p.total }); o.price = { ...p, total: all }; l.state = "done"; o.log.push({ t: this.d.now(), what: l.kind === "date" ? "new_date" : "added" }); return { ok: true, id };
  }
  /** The provider gave the payment of a refused change back. */
  laterBack(id: string, amount: number): TvRes { const l = this.get(id)?.later; if (l?.state !== "owed" || amount !== l.ask) return tvNo("not_now"); l.state = "back"; return { ok: true, id }; }
  // ---- credit with an airline instead of money back
  credits: TvCredit[] = [];
  private airline(o: TvOffer): string | null { const l = new Set(tvOf(o).map((x) => x.airline)); return l.size === 1 ? [...l][0]! : null; }
  /** What could be kept with the airline: the unused trip less its change fee. Null when it is not more than the money back. */
  creditOf(id: string): { airline: string; amount: number; until: number } | null {
    const o = this.get(id), c = this.cancelling(id), a = o && this.airline(o.offer); if (!o || !c || !a || c.free || o.flown.length || o.offer.terms.change === "no" || (o.later && !["done", "back"].includes(o.later.state))) return null;
    const amount = tvPrice(o.offer, o.ages, o.bags, 0).fare - (o.offer.terms.change === "fee" ? o.offer.terms.change_fee * o.people.length : 0); return amount > c.back ? { airline: a, amount, until: this.d.now() + TV.credit.days * 86_400 } : null;
  }
  /** The person's yes to exactly this credit. */
  keepCredit(id: string, amount: number): TvRes { const o = this.get(id), c = this.creditOf(id); if (!o || !c) return tvNo("not_now"); if (c.amount !== amount) return tvNo("changed"); this.set(o, "cancelled", "credit"); this.credits.push({ id: `cr${id}`, kind: "airline", airline: c.airline, left: amount, currency: o.price.currency, until: c.until }); return { ok: true, id }; }
  creditFor(o: TvOffer): TvCredit[] { const a = this.airline(o), t = this.d.now(); return this.credits.filter((c) => (c.airline === a || !c.airline) && c.currency === o.currency && c.left > 0 && c.until > t); }
  /** A gift card or points, as the partner or the airline answered. The same one twice changes nothing. */
  addValue(c: TvCredit): TvRes { if (!c.id || !tvWhole(c.left) || !c.left || c.until <= this.d.now()) return tvNo("over"); if (!this.credits.some((x) => x.id === c.id)) this.credits.push({ ...c }); return { ok: true }; }
  /** Credit pays first, the one that ends first before the others; the rest is paid as always. */
  useCredit(id: string, kinds: readonly TvValue[] = ["airline", "gift", "points"]): TvRes { const o = this.get(id); if (!o || !["held", "ready"].includes(o.state) || o.parts.length) return tvNo("not_now"); for (const c of this.creditFor(o.offer).filter((x) => kinds.includes(x.kind)).sort((x, y) => x.until - y.until)) { const n = Math.min(c.left, o.price.total - this.paidIn(o)); if (n <= 0) break; c.left -= n; this.paid(id, n, `${c.id}:${id}`, { how: "credit" }); } return { ok: true, id }; }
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
  cancelling(id: string): { lines: { what: "fare" | "tax" | "bags" | "adds" | "cover" | "fee" | "airline_fee"; amount: number }[]; back: number; kept: number; card: number; credit: number; free: boolean } | null {
    const o = this.get(id); if (!o || o.state !== "ticketed") return null;
    const T = o.offer.terms, free = o.right || (!o.flown.length && this.d.now() < o.made + T.free_s), un = o.offer.slices.map((_, i) => i).filter((i) => !o.flown.includes(i)); let fare = 0, tax = 0;
    o.ages.forEach((a) => un.forEach((i) => { const f = o.offer.slices[i]!.fare[a[i]!]; fare += f.base; tax += f.tax; }));
    const each = o.price.lines.find((l) => l.what === "bags")?.amount ?? 0, bags = Math.floor(each / o.offer.slices.length) * un.length, off = o.offer.off ? Math.min(o.offer.off.amount, tvBase(o.offer, o.ages)) : 0; fare -= off - Math.floor((off * o.flown.length) / o.offer.slices.length); fare = Math.max(0, fare); const keepFare = !free && T.cancel === "taxes";
    const cut = free || T.cancel !== "fee" ? 0 : Math.min(fare + bags, T.cancel_fee * o.people.length);
    const lines = [{ what: "fare" as const, amount: keepFare ? 0 : fare }, { what: "tax" as const, amount: tax }, { what: "bags" as const, amount: keepFare ? 0 : bags }, { what: "adds" as const, amount: free ? o.adds.filter((x) => un.includes(x.slice)).reduce((n, x) => n + x.amount, 0) : 0 }, { what: "cover" as const, amount: !o.flown.length && this.d.now() < o.made + TV.covers.free_s ? o.covers.reduce((n, x) => n + x.amount, 0) : 0 }, { what: "fee" as const, amount: free ? o.price.fee : 0 }, { what: "airline_fee" as const, amount: -cut }].filter((l) => l.amount);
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
    o.back.push({ amount, ref, how, t: this.d.now() }); o.owed = { ...o.owed, [how]: o.owed[how] - amount }; if (how === "credit") { let n = amount; for (const p of [...o.paid].reverse().filter((q) => q.how === "credit")) { const c = this.credits.find((x) => p.ref === `${x.id}:${id}`), m = Math.min(n, p.amount); if (c) c.left += m; n -= m; } } if (!o.owed.card && !o.owed.credit) this.set(o, "refunded"); return { ok: true, id };
  }
  /** Refunds that are late, so a person at LynkSupport takes them up. */
  late(): TvOrder[] { const t = this.d.now(); return this.orders.filter((o) => o.state === "refund_due" && o.owed && o.owed.by < t); }
}
