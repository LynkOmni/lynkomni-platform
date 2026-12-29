/** Homes, flats, rooms, hostel beds and long stays on LynkBooking's one engine (section 8; blueprint 64.12.12; catalog/homes.v1.json): an equal place
 *  when a host cancels, staying longer, beds in shared rooms, weekly and monthly prices, readings of electricity and water, a town's limit of nights,
 *  who gets which part of the income, helpers, refusals, an outage, a hidden camera, neighbours, workers' beds, a sponsor's terms and homes in a
 *  crisis. It uses ts/src/hotellive.ts for bills and brings in no other service. The engine names what to look at; a person decides about people. */
import { bkAt, bkDate, bkDay, bkShare } from "./booklive.js";
import type { Bk, BkQuote, BkRes, LiveBooking } from "./booklive.js";
import type { LiveHotel } from "./hotellive.js";
import { HOMES } from "./homes.generated.js";
import { locDistanceM } from "./location.js";
import type { LocPlace } from "./location.js";

export type HmKind = (typeof HOMES.kinds)[number];
export type HmMeter = (typeof HOMES.meters.what)[number];
export type HmOut = keyof typeof HOMES.outage.what;
export type HmRight = (typeof HOMES.helper.rights)[number];
export type HmReason = (typeof HOMES.refusal.reasons)[number];
export interface HmHome { /** The kind of stay in the booking engine. */ service: string; owner: string; manager: string; kind: HmKind; at: LocPlace; street: string; /** What it has, such as step_free, quiet or kitchen. */ has: readonly string[]; /** The most nights the town allows. */ limit: { nights: number; per: (typeof HOMES.limit.per)[number] } | null; /** The town's own licence number, where it asks for one. */ licence: string | null; hidden: string | null; /** No night from this day on. */ ends: string | null }
export interface HmPart { who: string; how: (typeof HOMES.share.parts)[number]; amount: number; from: string; to: string | null }
export interface HmPlace { service: string; ask: { date: string; nights: number; guests: number }; quote: BkQuote; away_m: number }
export interface HmMove { booking: string; to: HmPlace; guest_pays: number; extra: number }
export interface HmLine { booking: string; income: number; commission: number; parts: { who: string; amount: number }[]; owner: number }
const hmNo = (why: string): BkRes => ({ ok: false, why }), hmWhole = (n: number, least = 0): boolean => Number.isSafeInteger(n) && n >= least, hmSum = (l: readonly { amount: number }[]): number => l.reduce((n, x) => n + x.amount, 0);
/** How large a kind is: a guest is never moved to something smaller. An unusual place is only like another one. */
const HM_SIZE: Record<HmKind, number> = { bed: 0, room: 1, family_room: 1, flat: 2, home: 3, group_house: 4, unusual: -1 };
const HM_LIVE = ["confirmed", "checked_in", "asked"];

export class LiveHomes {
  homes = new Map<string, HmHome>(); /** What a guest asked for and must have again after a move. */ musts = new Map<string, readonly string[]>(); rules = new Map<string, HmPart[]>(); costs: { service: string; date: string; what: string; amount: number }[] = [];
  long = new Map<string, { week_bp: number; month_bp: number }>(); meters = new Map<string, Partial<Record<HmMeter, { unit: number; free: number }>>>(); reads: { booking: string; what: HmMeter; n: number; print: string; t: number }[] = []; deposits = new Map<string, { amount: number; ref: string; asks: string }>();
  /** A village that lists together: its families with the number each checks its share from, who hosted and cooked, the prices, and what a family asked about. */
  families = new Map<string, { name: string; phone: string }>(); works: { id: string; family: string; day: string; nights: number; meals: number }[] = []; fund = new Map<string, { night: number; meal: number; fund_bp: number }>(); doubts: { family: string; month: string; t: number; state: "asked" | "settled"; by: string | null }[] = [];
  setFund(x: { night: number; meal: number; fund_bp: number }, by: string): BkRes { if (!this.may(by, "set_up")) return hmNo("not_allowed"); if (!hmWhole(x.night, 1) || !hmWhole(x.meal) || !hmWhole(x.fund_bp) || x.fund_bp > 10000) return hmNo("not_whole"); this.fund.set("village", { ...x }); return { ok: true }; }
  /** One number belongs to one family, because the number is how a family is known on a basic phone. */
  family(x: { name: string; phone: string }, by: string): BkRes & { id?: string } { const phone = x.phone.replace(/[^\d+]/g, ""); if (!this.may(by, "set_up")) return hmNo("not_allowed"); if (!x.name.trim()) return hmNo("name"); if (phone && !/^\+\d{8,15}$/.test(phone)) return hmNo("phone"); if ([...this.families.values()].some((f) => f.name.toLowerCase() === x.name.trim().toLowerCase() || (phone && f.phone === phone))) return hmNo("twice"); const id = this.id("vf"); this.families.set(id, { name: x.name.trim(), phone }); return { ok: true, id }; }
  worked(x: { family: string; day: string; nights: number; meals: number }, by: string): BkRes { if (!this.may(by, "desk")) return hmNo("not_allowed"); if (!this.families.has(x.family)) return hmNo("name"); if (!hmWhole(x.nights) || !hmWhole(x.meals) || x.nights + x.meals < 1) return hmNo("not_whole"); this.works.push({ id: this.id("vw"), ...x }); return { ok: true }; }
  /** The whole village in one month ("2026-12"); a family without work that month is there with nothing. */
  village(month: string): ReturnType<typeof hmVillage> & { work: Map<string, { nights: number; meals: number }> } { const work = new Map([...this.families.keys()].sort().map((f) => { const w = this.works.filter((x) => x.family === f && x.day.slice(0, 7) === month); return [f, { nights: hmSum(w.map((x) => ({ amount: x.nights }))), meals: hmSum(w.map((x) => ({ amount: x.meals }))) }] as const; })); return { ...hmVillage([...work].map(([family, w]) => ({ family, ...w })), this.fund.get("village") ?? { night: 0, meal: 0, fund_bp: 0 }), work }; }
  /** Somebody at the desk looked at it with the family. */
  settleDoubt(family: string, month: string, by: string): BkRes { const d = this.doubts.find((x) => x.family === family && x.month === month); if (!d || !this.may(by, "desk") || d.state !== "asked") return hmNo("state"); d.state = "settled"; d.by = by; return { ok: true }; }
  helpers: { host: string; who: string; rights: readonly HmRight[] }[] = []; payouts: { id: string; owner: string; to: string; by: string; t: number; state: "waits_for_host" | "agreed" | "refused" }[] = []; refusals: { host: string; service: string; reason: HmReason; untrue: boolean; t: number }[] = []; looks: { host: string; t: number; heard: string | null; settled: "fair" | "stopped" | null; by: string | null }[] = [];
  reports: { id: string; service: string; t: number; print: string; seal: string; state: "open" | "found" | "nothing"; by: string | null }[] = []; outages: { id: string; what: HmOut; from: number; to: number; rows: { booking: string; back: number; here: boolean; answer: "stay" | "move" | "leave" | null }[] }[] = []; terms = new Map<string, { payer: string; parts: { due: string; amount: number; ref: string | null }[] }>();
  /** Bookings that went on in an equal place: what the guest pays there and what the host pays on top. */
  moves = new Map<string, { new_id: string; service: string; guest_pays: number; extra: number }>();
  private paidOut = new Map<string, number>(); private n = 0;
  constructor(public book: LiveBooking, public hotel: LiveHotel, private x: { digest: (s: string) => string; /** LynkBooking's locked commission on what a booking brought in. */ commission: (b: Bk, income: number) => number }) {
    book.guards.push((s, a, _f, _t, but) => this.closed(s.id, a.date ?? "", a.nights ?? 0, but));
    book.offersOn.push((s, a) => { const l = this.long.get(s.id), n = a.nights ?? 0, m = this.tier(s.id, n); return l && m ? m : null; });
  }
  private id(p: string): string { return `${p}${++this.n}`; }
  private may(who: string, what: keyof typeof HOMES.roles): boolean { const r = this.book.people.find((p) => p.id === who)?.role; return !!r && (HOMES.roles[what] as readonly string[]).includes(r); }
  private zone(service: string): string { return this.book.zone(this.book.service(service)!); }
  private nights(b: Bk): string[] { const z = this.zone(b.service), out: string[] = []; for (let d = bkDate(b.from, z), e = bkDate(b.to, z); d < e; d = bkDay(d, 1)) out.push(d); return out; }
  private live(service: string, but = ""): Bk[] { return this.book.bookings.filter((b) => b.service === service && b.id !== but && (HM_LIVE.includes(b.state) || (b.state === "held" && b.until! > this.book.now()))); }

  addHome(h: Omit<HmHome, "hidden" | "ends">, by: string): BkRes { const s = this.book.service(h.service); if (!this.may(by, "set_up")) return hmNo("not_allowed"); if (!s || s.way !== "nights" || this.homes.has(h.service)) return hmNo("no_service"); if (h.limit && !hmWhole(h.limit.nights, 1)) return hmNo("limit"); this.homes.set(h.service, { ...h, hidden: null, ends: null }); return { ok: true, id: h.service }; }

  // ---- nights a town allows, and homes that are closed
  private closed(service: string, date: string, nights: number, but: string): string | null {
    const h = this.homes.get(service); if (!h || !date) return null; if (h.hidden) return "not_open"; if (h.ends && bkDay(date, nights) > h.ends) return "ends"; return h.limit && this.nightsLeft(service, date, nights, but) < nights ? "night_limit" : null;
  }
  /** How many of these nights, from the first one on, the town still allows. */
  nightsLeft(service: string, date: string, nights: number, but = ""): number {
    const h = this.homes.get(service)!; if (!h.limit) return nights; const used = this.live(service, but).flatMap((b) => this.nights(b)), most = h.limit.nights;
    for (let i = 0; i < nights; i++) {
      const d = bkDay(date, i), all = [...used, ...Array.from({ length: i + 1 }, (_, k) => bkDay(date, k))];
      if (h.limit.per === "year") { if (all.filter((x) => x.slice(0, 4) === d.slice(0, 4)).length > most) return i; }
      else for (let k = 0; k < 365; k += 1) { const a = bkDay(d, -k), z = bkDay(a, 364); if (all.filter((x) => x >= a && x <= z).length > most) return i; }
    }
    return nights;
  }

  // ---- an equal place
  /** Homes that are free for every night, of the same kind or larger, with what the guest asked for: the cheapest first, then the nearest. */
  instead(booking: string, from?: string, but: readonly string[] = []): HmPlace[] {
    const b = this.book.get(booking), h = b && this.homes.get(b.service); if (!b || !h) return []; const z = this.zone(b.service), date = from ?? bkDate(b.from, z), nights = Math.round((Date.parse(bkDate(b.to, z)) - Date.parse(date)) / 86_400_000), must = this.musts.get(booking) ?? [], out: HmPlace[] = []; if (nights < 1) return [];
    for (const o of this.homes.values()) {
      if (o === h || o.hidden || but.includes(o.service) || (HM_SIZE[h.kind] < 0 ? o.kind !== h.kind : HM_SIZE[o.kind] < HM_SIZE[h.kind]) || !must.every((m) => o.has.includes(m))) continue; const away_m = locDistanceM(h.at, o.at); if (away_m > HOMES.equal.away_m) continue;
      const s = this.book.service(o.service)!; if (s.currency !== b.quote.currency) continue; const ask = { date, nights, guests: b.guests }; if (this.book.can(o.service, ask) !== null) continue; const q = this.book.quote(o.service, ask); if (typeof q !== "string") out.push({ service: o.service, ask, quote: q, away_m });
    }
    return out.sort((x, y) => x.quote.total - y.quote.total || x.away_m - y.away_m || (x.service < y.service ? -1 : 1));
  }
  /** The host cancels, or the home cannot be used: the guest gets the best equal place at once, pays no more than was booked, and the host pays the
   *  rest and the way there. With nothing equal the guest is named for a person, and gets everything back. */
  hostCancels(booking: string, ride: number, by: string): BkRes & { move?: HmMove; new_id?: string; host_pays?: number; owed_back?: number } {
    const b = this.book.get(booking); if (!this.may(by, "desk")) return hmNo("not_allowed"); if (!b || b.state !== "confirmed" || !hmWhole(ride)) return hmNo("state"); const p = this.instead(booking)[0]; if (!p) { const r = this.book.cancel(booking, "business", by); return { ok: false, why: "none_equal", owed_back: r.owed_back ?? 0 }; }
    const r = this.moveTo(b, p, by); return r.ok ? { ...r, host_pays: r.move!.extra + ride } : r;
  }
  private moveTo(b: Bk, p: HmPlace, by: string): BkRes & { move?: HmMove; new_id?: string; owed_back?: number } {
    const h = this.book.hold(p.service, p.ask, { customer: b.customer, source: b.source }); if (!h.ok) return h; const c = this.book.cancel(b.id, "business", by); if (!c.ok) return c; const k = this.book.book(h.id!); if (!k.ok && k.why !== "pay_first") return k;
    const guest_pays = Math.min(b.quote.total, p.quote.total); this.follow(b.id, h.id!, p, guest_pays); return { ok: true, new_id: h.id!, owed_back: c.owed_back ?? 0, move: { booking: b.id, to: p, guest_pays, extra: p.quote.total - guest_pays } };
  }

  private follow(from: string, to: string, p: HmPlace, guest_pays: number): void { const must = this.musts.get(from); if (must) this.musts.set(to, must); this.moves.set(from, { new_id: to, service: p.service, guest_pays, extra: p.quote.total - guest_pays }); const n = this.book.get(to)!; n.quote = { ...n.quote, free_until: Math.max(n.from, this.book.now()), late_fee: 0 }; }   // the guest did not choose this place, so saying no to it is free
  /** A guest who is already there and has to go at once (a hidden camera, no water): the best equal place for the nights left. The nights slept keep
   *  their price, the others come back, and the guest never pays more than those cost. Without an equal place nothing changes. */
  moveNow(booking: string, by: string): BkRes & { move?: HmMove; new_id?: string; host_pays?: number; owed_back?: number } {
    const b = this.book.get(booking); if (!b || b.state !== "checked_in") return hmNo("state"); const date = bkDate(this.book.now(), this.zone(b.service)), p = this.instead(booking, date)[0]; if (!p) return hmNo("none_equal"); if (this.book.now() <= b.from) return hmNo("state");
    const n = this.nights(b).filter((d) => d < date).length, all = b.quote.lines.filter((l) => l.what === "night"), whole = hmSum(b.quote.lines.filter((l) => ["night", "offer"].includes(l.what))), gross = hmSum(all), slept = hmSum(all.filter((l) => l.tag < date)), stayed = gross ? Math.floor((whole * slept) / gross) : 0, q = this.shorter(b, date, n, stayed, 0, ""), rest = b.quote.total - q.total;
    const h = this.book.hold(p.service, p.ask, { customer: b.customer, source: b.source }); if (!h.ok) return h; const e = this.book.endsAt(booking, this.book.now(), q, by); if (!e.ok) { this.book.cancel(h.id!, "customer", b.customer); return e; } const k = this.book.book(h.id!); if (!k.ok && k.why !== "pay_first") return k;
    const guest_pays = Math.min(rest, p.quote.total); this.follow(booking, h.id!, p, guest_pays); return { ok: true, new_id: h.id!, owed_back: e.owed_back ?? 0, host_pays: p.quote.total - guest_pays, move: { booking, to: p, guest_pays, extra: p.quote.total - guest_pays } };
  }

  // ---- staying longer
  /** What is possible after the last day: how many nights here, which are taken, and the honest choices with their price. Nothing is held. */
  longer(booking: string, nights: number): { here: number; taken: string[]; options: { how: "here" | "part" | "away_and_back" | "elsewhere"; nights: number; total: number; away: HmPlace | null }[] } | null {
    const b = this.book.get(booking); if (!b || b.state !== "checked_in" || !hmWhole(nights, 1)) return null; const s = this.book.service(b.service)!, z = this.zone(b.service), first = bkDate(b.to, z), u = this.book.unit(b.units[0]!)!, days = Array.from({ length: nights }, (_, i) => bkDay(first, i)), allowed = this.homes.get(b.service) ? this.nightsLeft(b.service, first, nights) : nights;
    const free = days.map((d, i) => i < allowed && this.book.unitFree(u, bkAt(d, s.enter, z), bkAt(bkDay(d, 1), s.leave, z), b.id)), stop = free.indexOf(false), here = stop < 0 ? nights : stop, taken = days.filter((_, i) => !free[i]), price = (date: string, n: number): number => { const q = this.book.quote(b.service, { date, nights: n, guests: b.guests }); return typeof q === "string" ? 0 : q.total; };
    type Opt = { how: "here" | "part" | "away_and_back" | "elsewhere"; nights: number; total: number; away: HmPlace | null }; const options: Opt[] = []; if (here === nights) return { here, taken, options: [{ how: "here", nights, total: price(first, nights), away: null }] };
    if (here) options.push({ how: "part", nights: here, total: price(first, here), away: null }); const a = days.indexOf(taken[0]!), e = days.indexOf(taken.at(-1)!), together = e - a + 1 === taken.length, gap = together ? this.free(b, taken[0]!, taken.length) : null, back = nights - e - 1;
    if (gap && back) options.push({ how: "away_and_back", nights, total: (a ? price(first, a) : 0) + gap.quote.total + price(days[e + 1]!, back), away: gap }); const all = this.free(b, first, nights); if (all) options.push({ how: "elsewhere", nights, total: all.quote.total, away: all }); return { here, taken, options };
  }
  private free(b: Bk, date: string, nights: number): HmPlace | null {
    const h = this.homes.get(b.service); if (!h) return null; let best: HmPlace | null = null; const must = this.musts.get(b.id) ?? [];
    for (const o of this.homes.values()) { if (o === h || o.hidden || (HM_SIZE[h.kind] < 0 ? o.kind !== h.kind : HM_SIZE[o.kind] < HM_SIZE[h.kind]) || !must.every((m) => o.has.includes(m))) continue; const away_m = locDistanceM(h.at, o.at), ask = { date, nights, guests: b.guests }; if (away_m > HOMES.equal.away_m || this.book.service(o.service)!.currency !== b.quote.currency || this.book.can(o.service, ask) !== null) continue; const q = this.book.quote(o.service, ask); if (typeof q !== "string" && (!best || q.total < best.quote.total || (q.total === best.quote.total && away_m < best.away_m))) best = { service: o.service, ask, quote: q, away_m }; }
    return best;
  }
  /** Someone who cannot leave, such as a guest who is ill: whoever comes next gets an equal place first, and only when every one of them has one does
   *  the stay go on. The guest who stays pays those nights; what the others' places cost more is named apart, for whoever the rules shown say. */
  mustStay(booking: string, nights: number, by: string): BkRes & { new_id?: string; pays?: number; moved?: (HmMove & { new_id: string })[]; extra?: number; stuck?: string[] } {
    const b = this.book.get(booking); if (!this.may(by, "decide")) return hmNo("not_allowed"); if (!b || b.state !== "checked_in" || !hmWhole(nights, 1)) return hmNo("state"); const s = this.book.service(b.service)!, z = this.zone(b.service), first = bkDate(b.to, z), end = bkAt(bkDay(first, nights), s.leave, z);
    const next = this.book.bookings.filter((o) => o.id !== b.id && o.units.includes(b.units[0]!) && o.state === "confirmed" && o.from < end && o.to > b.to).sort((x, y) => x.from - y.from), used: string[] = [], plan: [Bk, HmPlace][] = [], stuck: string[] = [];
    for (const o of next) { const p = this.instead(o.id, undefined, used)[0]; if (p) { plan.push([o, p]); used.push(p.service); } else stuck.push(o.id); } if (stuck.length) return { ok: false, why: "none_equal", stuck };
    const moved: (HmMove & { new_id: string })[] = []; for (const [o, p] of plan) { const r = this.moveTo(o, p, by); if (!r.ok) return r; moved.push({ ...r.move!, new_id: r.new_id! }); }
    const h = this.book.hold(b.service, { date: first, nights, guests: b.guests, prefer: b.units[0]! }, { customer: b.customer, source: "returning" }); if (!h.ok) return h; const k = this.book.book(h.id!); if (!k.ok && k.why !== "pay_first") return k; return { ok: true, new_id: h.id!, pays: h.quote!.total, moved, extra: hmSum(moved.map((m) => ({ amount: m.extra }))) };
  }

  // ---- beds in shared rooms
  /** A bed for everyone or for no one. Those who want a women-only room get one; a group stays in as few rooms as possible, the fullest that fits first. */
  beds(x: { mixed: string; women: string; dorm: (unit: string) => string; date: string; nights: number; people: readonly { who: string; women_only: boolean }[]; by: string }): BkRes & { got?: { who: string; bed: string; booking: string }[] } {
    if (!this.may(x.by, "desk")) return hmNo("not_allowed"); if (!x.people.length || new Set(x.people.map((p) => p.who)).size !== x.people.length) return hmNo("people"); const got: { who: string; bed: string; booking: string }[] = [], undo = (): void => { for (const g of got) this.book.cancel(g.booking, "business", x.by); };
    for (const [service, list] of [[x.women, x.people.filter((p) => p.women_only)], [x.mixed, x.people.filter((p) => !p.women_only)]] as const) {
      if (!list.length) continue; const s = this.book.service(service); if (!s) return hmNo("no_service"); const z = this.zone(service), a = bkAt(x.date, s.enter, z), e = bkAt(bkDay(x.date, x.nights), s.leave, z), rooms = new Map<string, string[]>();
      for (const u of s.needs[0]!) if (this.book.unitFree(this.book.unit(u)!, a, e)) rooms.set(x.dorm(u), [...(rooms.get(x.dorm(u)) ?? []), u]); const left = [...rooms.values()], beds: string[] = [];
      while (beds.length < list.length && left.length) { const need = list.length - beds.length, fits = left.filter((r) => r.length >= need).sort((p, q) => p.length - q.length)[0] ?? left.sort((p, q) => q.length - p.length)[0]!; beds.push(...fits.slice(0, need)); left.splice(left.indexOf(fits), 1); }
      if (beds.length < list.length) { undo(); return hmNo("full"); } for (const [i, p] of list.entries()) { const h = this.book.hold(service, { date: x.date, nights: x.nights, guests: 1, prefer: beds[i]! }, { customer: p.who, source: "own_link" }); if (!h.ok) { undo(); return h; } got.push({ who: p.who, bed: this.book.get(h.id!)!.units[0]!, booking: h.id! }); }
    }
    for (const g of got) { const r = this.book.book(g.booking); if (!r.ok && r.why !== "pay_first") { undo(); return r; } } return { ok: true, got };
  }

  // ---- weekly and monthly prices, and leaving before the end
  setLong(service: string, week_bp: number, month_bp: number, by: string): BkRes { if (!this.may(by, "set_up") || !this.book.service(service) || !hmWhole(week_bp) || !hmWhole(month_bp, week_bp) || month_bp >= 10000) return hmNo("not_allowed"); this.long.set(service, { week_bp, month_bp }); return { ok: true }; }
  private tier(service: string, nights: number): { tag: string; bp: number } | null { const l = this.long.get(service); if (!l) return null; const t = nights >= HOMES.long.month_nights ? { tag: "month", bp: l.month_bp } : nights >= HOMES.long.week_nights ? { tag: "week", bp: l.week_bp } : null; return t && t.bp ? t : null; }
  /** Leaving a long stay early: the nights stayed at the price of a stay that long, plus the share of the rest the house keeps, never above the whole. */
  leaveLong(booking: string, date: string): { quote: BkQuote; stayed: number; keeps: number; back: number } | null {
    const b = this.book.get(booking); if (!b || b.state !== "checked_in" || b.quote.lines.some((l) => l.what === "code" || l.tag === "outage")) return null; const all = this.nights(b), n = all.filter((d) => d < date).length; if (!n || n >= all.length) return null; const s = this.book.service(b.service)!, room = (l: BkQuote["lines"]): number => hmSum(l.filter((x) => ["night", "offer"].includes(x.what)));
    const kept = b.quote.lines.filter((l) => l.what === "night" && l.tag < date), gross = hmSum(kept), t = this.tier(b.service, n), off = t ? bkShare(gross, t.bp) : 0, whole = room(b.quote.lines), stayed = Math.min(whole, gross - off), bp = (this.hotel.early.get(s.place) ?? []).filter((e) => e.t <= b.made).at(-1)?.bp ?? 0, keeps = bkShare(whole - stayed, bp);
    const quote = this.shorter(b, date, n, stayed, keeps, t?.tag ?? ""); return { quote, stayed, keeps, back: b.quote.total - quote.total };
  }
  /** The price of a stay that ends before this date: the nights stayed for this much in all, what the house keeps, and only the taxes of those nights. */
  private shorter(b: Bk, date: string, n: number, stayed: number, keeps: number, tag: string): BkQuote {
    const s = this.book.service(b.service)!, kept = b.quote.lines.filter((l) => l.what === "night" && l.tag < date), gross = hmSum(kept); let left = stayed; const net = kept.map((l, i) => { const amount = i === kept.length - 1 ? left : Math.floor((l.amount * stayed) / Math.max(1, gross)); left -= amount; return { date: l.tag, amount }; });
    const tax = n ? this.hotel.taxLines(s.place, { ...b.ask, nights: n }, net).flatMap((x) => { const w = b.quote.lines.find((l) => l.what === "tax" && l.tag === x.tag); return w ? [{ what: "tax" as const, ...x, amount: Math.min(x.amount, w.amount) }] : []; }) : [];
    const cut = gross - stayed, lines: BkQuote["lines"] = [...kept, ...(cut ? [{ what: "offer" as const, n: 1, each: -cut, amount: -cut, tag }] : []), ...(keeps ? [{ what: "price" as const, n: 1, each: keeps, amount: keeps, tag: "leaves_early" }] : []), ...tax]; return { ...b.quote, lines, total: hmSum(lines) };
  }
  leftLong(booking: string, date: string, back: number, by: string): BkRes & { owed_back?: number } { const p = this.leaveLong(booking, date), b = this.book.get(booking); if (!p || !b || p.back !== back) return hmNo("changed"); return this.book.endsAt(booking, bkAt(date, this.book.service(b.service)!.leave, this.zone(b.service)), p.quote, by); }

  // ---- electricity, water, gas
  /** The price of one unit and what each month includes, shown before paying. */
  setMeter(service: string, what: HmMeter, unit: number, free: number, by: string): BkRes { if (!this.may(by, "set_up") || !hmWhole(unit, 1) || !hmWhole(free)) return hmNo("not_allowed"); this.meters.set(service, { ...this.meters.get(service), [what]: { unit, free } }); return { ok: true }; }
  /** A reading with its picture. The first is the one at arrival; each later one makes that month's line on the bill. */
  read(booking: string, what: HmMeter, n: number, print: string, by: string): BkRes & { used?: number; pays?: number } {
    const b = this.book.get(booking), m = b && this.meters.get(b.service)?.[what]; if (!this.may(by, "desk")) return hmNo("not_allowed"); if (!b || !m || b.state !== "checked_in") return hmNo("state"); if (!print.trim() || this.reads.some((r) => r.print === print)) return hmNo("no_proof"); const last = this.reads.filter((r) => r.booking === booking && r.what === what).at(-1); if (!hmWhole(n) || (last && n < last.n)) return hmNo("lower");
    this.reads.push({ booking, what, n, print, t: this.book.now() }); if (!last) return { ok: true, used: 0, pays: 0 }; const used = n - last.n, over = Math.max(0, used - m.free), k = this.reads.filter((r) => r.booking === booking && r.what === what).length - 1; if (over) { const r = this.hotel.add({ key: `${booking}|${what}|${k}`, booking, kind: "other", name: what, n: over, each: m.unit, by }); if (!r.ok) { this.reads.pop(); return r; } } return { ok: true, used, pays: over * m.unit };
  }

  // ---- who gets which part
  setParts(service: string, parts: readonly HmPart[], by: string): BkRes { if (!this.may(by, "set_up")) return hmNo("not_allowed"); if (parts.some((p) => !p.who.trim() || !hmWhole(p.amount, 1) || (p.to !== null && p.to < p.from)) || parts.filter((p) => p.how === "bp").some((p) => hmSum(parts.filter((q) => q.how === "bp" && q.from <= (p.to ?? "9999") && (q.to ?? "9999") >= p.from)) > 10000)) return hmNo("parts"); this.rules.set(service, parts.map((p) => ({ ...p }))); return { ok: true }; }
  /** What a booking brought in without its taxes: the price, or the fee that was kept when it did not go on. */
  income(b: Bk): number { return ["cancelled", "no_show"].includes(b.state) ? b.fee : hmSum(b.quote.lines.filter((l) => l.what !== "tax")); }
  /** The parts of one booking: set sums first, then shares of what is left, night by night where a share changed on the way; the owner gets the rest. */
  line(booking: string): HmLine {
    const b = this.book.get(booking)!, income = this.income(b), commission = Math.min(income, this.x.commission(b, income)), net = income - commission, days = b.quote.lines.filter((l) => l.what === "night"), parts: { who: string; amount: number }[] = []; let left = net; const give = (who: string, amount: number): void => { if (amount <= 0) return; const p = parts.find((x) => x.who === who); if (p) p.amount += amount; else parts.push({ who, amount }); left -= amount; };
    const rules = this.rules.get(b.service) ?? [], on = (r: HmPart, d: string): boolean => d >= r.from && (r.to === null || d <= r.to), first = days[0]?.tag ?? bkDate(b.from, this.zone(b.service)); for (const r of rules) if (r.how !== "bp") give(r.who, Math.min(left, r.how === "stay" ? (on(r, first) ? r.amount : 0) : r.amount * days.filter((d) => on(r, d.tag)).length));
    const rest = left, all = hmSum(days); let over = rest; const each = days.map((d, i) => { const amount = i === days.length - 1 ? over : Math.floor((rest * d.amount) / Math.max(1, all)); over -= amount; return { date: d.tag, amount }; }); for (const r of rules) if (r.how === "bp") { const base = each.length ? hmSum(each.filter((d) => on(r, d.date))) : rest; give(r.who, Math.min(left, bkShare(base, r.amount))); } return { booking, income, commission, parts, owner: left };
  }
  /** Pays each their part, once. After a refund it is worked out again, and only the difference moves: below nothing is taken back from the next one. */
  settle(booking: string): { who: string; amount: number }[] { const b = this.book.get(booking)!, l = this.line(booking), now = new Map([...l.parts, { who: this.homes.get(b.service)!.owner, amount: l.owner }].map((p) => [p.who, p.amount])), out: { who: string; amount: number }[] = []; for (const who of new Set([...now.keys(), ...[...this.paidOut.keys()].filter((k) => k.startsWith(`${booking}|`)).map((k) => k.slice(booking.length + 1))])) { const k = `${booking}|${who}`, diff = (now.get(who) ?? 0) - (this.paidOut.get(k) ?? 0); if (diff) { out.push({ who, amount: diff }); this.paidOut.set(k, now.get(who) ?? 0); } } return out; }
  cost(x: { service: string; date: string; what: string; amount: number }): BkRes { if (!this.homes.has(x.service) || !hmWhole(x.amount, 1) || !x.what.trim()) return hmNo("not_whole"); this.costs.push({ ...x }); return { ok: true }; }
  /** One owner's month: every stay that ended in it, each part, the repairs, and what the owner gets. */
  statement(owner: string, from: string, to: string): { lines: HmLine[]; costs: { service: string; date: string; what: string; amount: number }[]; income: number; commission: number; others: number; owner: number } {
    const mine = new Set([...this.homes.values()].filter((h) => h.owner === owner).map((h) => h.service)), lines = this.book.bookings.filter((b) => { if (!mine.has(b.service) || (b.state === "checked_in" && b.to > this.book.now()) || !(b.state === "checked_in" || ((b.state === "cancelled" || b.state === "no_show") && b.fee))) return false; const d = bkDate(b.to, this.zone(b.service)); return d >= from && d <= to; }).map((b) => this.line(b.id)), costs = this.costs.filter((c) => mine.has(c.service) && c.date >= from && c.date <= to);
    const sum = (f: (l: HmLine) => number): number => lines.reduce((n, l) => n + f(l), 0); return { lines, costs, income: sum((l) => l.income), commission: sum((l) => l.commission), others: sum((l) => hmSum(l.parts)), owner: sum((l) => l.owner) - hmSum(costs) };
  }
  /** Another manager from a day on: nights before it stay with the old one, nights from it go to the new one on the same terms; coming guests and
   *  deposits follow. A deposit stays with the licensed partner: only who may ask for it changes. */
  handOver(from: string, to: string, date: string, by: string): BkRes & { homes?: number; coming?: string[]; deposits?: number } {
    if (!this.may(by, "decide") || !to.trim() || from === to) return hmNo("not_allowed"); const list = [...this.homes.values()].filter((h) => h.manager === from); if (!list.length) return hmNo("no_home"); const coming: string[] = []; let deposits = 0;
    for (const h of list) { h.manager = to; const r = this.rules.get(h.service) ?? []; this.rules.set(h.service, r.flatMap((p) => (p.who !== from || (p.to !== null && p.to < date) ? [p] : p.from >= date ? [{ ...p, who: to }] : [{ ...p, to: bkDay(date, -1) }, { ...p, who: to, from: date }]))); for (const b of this.live(h.service)) { if (bkDate(b.to, this.zone(h.service)) <= date) continue; coming.push(b.id); const d = this.deposits.get(b.id); if (d) { d.asks = to; deposits++; } } } return { ok: true, homes: list.length, coming, deposits };
  }

  // ---- more people than agreed
  /** With proof only. Up to `most` more pay the price shown; for the others there is a time to leave, never in the night, and a place to go. */
  over(booking: string, counted: number, proof: string, rule: { most: number; each: number }): BkRes & { pays?: number; extra?: number; must_go?: number; by?: number; place?: HmPlace | null } {
    const b = this.book.get(booking); if (!b || b.state !== "checked_in") return hmNo("state"); if (!proof.trim()) return hmNo("no_proof"); if (counted <= b.guests) return { ok: true, pays: 0, extra: 0, must_go: 0 }; const extra = Math.min(rule.most, counted - b.guests), must_go = counted - b.guests - extra, z = this.zone(b.service), t = this.book.now(), day = bkDate(t, z), m = Math.floor((t - bkAt(day, 0, z)) / 60);
    const by = m >= HOMES.over.night_from ? bkAt(bkDay(day, 1), HOMES.over.leave_by, z) : m < HOMES.over.leave_by ? bkAt(day, HOMES.over.leave_by, z) : bkAt(day, HOMES.over.night_from, z), night = m < 360 ? bkDay(day, -1) : day, left = this.nights(b).filter((d) => d >= night).length; let place: HmPlace | null = null; if (must_go) for (const o of this.homes.values()) { const ask = { date: night, nights: left || 1, guests: must_go }; if (o.service === b.service || o.hidden || this.book.can(o.service, ask) !== null) continue; const q = this.book.quote(o.service, ask); if (typeof q !== "string" && (!place || q.total < place.quote.total)) place = { service: o.service, ask, quote: q, away_m: locDistanceM(this.homes.get(b.service)!.at, o.at) }; }
    return { ok: true, pays: extra * rule.each * left, extra, must_go, ...(must_go ? { by, place } : {}) };
  }

  // ---- helpers and the payout account
  help(host: string, who: string, rights: readonly HmRight[], by: string): BkRes { if (by !== host || who === host || rights.some((r) => !HOMES.helper.rights.includes(r))) return hmNo("not_allowed"); this.helpers = this.helpers.filter((h) => !(h.host === host && h.who === who)); if (rights.length) this.helpers.push({ host, who, rights: [...rights] }); return { ok: true }; }
  mayHelp(who: string, service: string, right: HmRight): boolean { const h = this.homes.get(service); return !!h && (who === h.owner || this.helpers.some((x) => x.host === h.owner && x.who === who && x.rights.includes(right))); }
  /** Anyone who helps may ask; only the host's own yes, on any phone, sends it on to the usual checks and waiting days (ts/src/hotelguard.ts). */
  askPayout(owner: string, to: string, by: string): BkRes { if (!to.trim() || (by !== owner && !this.helpers.some((h) => h.host === owner && h.who === by))) return hmNo("not_allowed"); if (this.payouts.some((p) => p.owner === owner && p.state === "waits_for_host")) return hmNo("waits"); const id = this.id("po"); this.payouts.push({ id, owner, to, by, t: this.book.now(), state: "waits_for_host" }); return { ok: true, id }; }
  hostSays(id: string, who: string, yes: boolean): BkRes { const p = this.payouts.find((x) => x.id === id); if (!p || p.state !== "waits_for_host" || who !== p.owner) return hmNo("not_allowed"); p.state = yes ? "agreed" : "refused"; return { ok: true, id }; }

  // ---- refusals
  /** A host says no with a reason. What the calendar shows to be untrue is counted; nothing about who the guest is is ever asked or kept. */
  refuse(host: string, service: string, ask: { date: string; nights: number; guests: number }, reason: HmReason): BkRes & { untrue?: boolean; look?: boolean } {
    const h = this.homes.get(service), s = this.book.service(service); if (!h || !s || h.owner !== host) return hmNo("not_allowed"); if (!HOMES.refusal.reasons.includes(reason)) return hmNo("reason"); const t = this.book.now(), can = this.book.can(service, ask), untrue = (reason === "not_free" && can === null) || (reason === "too_many_guests" && s.needs[0]!.some((u) => this.book.unit(u)!.fits >= ask.guests)); this.refusals.push({ host, service, reason, untrue, t });
    const look = this.refusals.filter((r) => r.host === host && r.untrue && r.t > t - HOMES.refusal.days * 86400).length >= HOMES.refusal.again; if (look && !this.looks.some((l) => l.host === host && !l.settled)) this.looks.push({ host, t, heard: null, settled: null, by: null }); return { ok: true, untrue, look };
  }
  hear(host: string, words: string): BkRes { const l = this.looks.find((x) => x.host === host && !x.settled); if (!l || !words.trim()) return hmNo("state"); l.heard = words.trim(); return { ok: true }; }
  /** A person decides, and only after the host could answer. */
  judge(host: string, stopped: boolean, by: string): BkRes { const l = this.looks.find((x) => x.host === host && !x.settled); if (!l || by === host || !this.may(by, "decide")) return hmNo("not_allowed"); if (!l.heard) return hmNo("not_heard"); l.settled = stopped ? "stopped" : "fair"; l.by = by; if (stopped) for (const h of this.homes.values()) if (h.owner === host) h.hidden = "refusals"; return { ok: true }; }

  // ---- a hidden camera
  /** The listing is out of sight at once and takes no booking; the guest is moved first; the proof is sealed with the one before it. */
  camera(service: string, booking: string | null, print: string, ride: number): BkRes & { place?: HmPlace | null; coming?: string[]; ride?: number } {
    const h = this.homes.get(service); if (!h || !print.trim()) return hmNo("no_proof"); const t = this.book.now(), last = this.reports.at(-1)?.seal ?? "", id = this.id("rp"), b = booking ? this.book.get(booking) : undefined; h.hidden = "report"; this.reports.push({ id, service, t, print, seal: this.x.digest(`${last}|${service}|${t}|${print}`), state: "open", by: null });
    const z = this.zone(service), m = b ? this.instead(b.id, b.from > t ? undefined : bkDate(t, z))[0] ?? null : null; return { ok: true, id, place: m, ride, coming: this.live(service, booking ?? "").filter((x) => x.from > t).sort((x, y) => x.from - y.from).map((x) => x.id) };
  }
  /** Whether the kept proofs are all still as they were. */
  sealed(): boolean { let last = ""; return this.reports.every((r) => { const ok = r.seal === this.x.digest(`${last}|${r.service}|${r.t}|${r.print}`); last = r.seal; return ok; }); }
  cameraSettled(id: string, found: boolean, by: string): BkRes { const r = this.reports.find((x) => x.id === id), h = r && this.homes.get(r.service); if (!r || !h || r.state !== "open" || !this.may(by, "decide") || by === h.owner) return hmNo("not_allowed"); r.state = found ? "found" : "nothing"; r.by = by; h.hidden = found ? "camera" : null; return { ok: true }; }

  // ---- an outage in a whole building
  /** One event for every home in it. The share shown for the hours it was gone comes back, worked out over the nights' own prices and rounded once. */
  outage(services: readonly string[], what: HmOut, from: number, to: number, by: string): BkRes & { rows?: { booking: string; back: number; here: boolean }[] } {
    if (!this.may(by, "decide")) return hmNo("not_allowed"); if (!(to > from)) return hmNo("time"); const id = this.id("out"), bp = HOMES.outage.what[what], rows: { booking: string; back: number; here: boolean; answer: null }[] = [];
    for (const service of services) for (const b of this.live(service)) { if (b.from >= to || b.to <= from) continue; const s = this.book.service(service)!, z = this.zone(service); let sum = 0; for (const l of b.quote.lines) if (l.what === "night") { const a = Math.max(from, bkAt(l.tag, s.enter, z)), e = Math.min(to, b.to, bkAt(bkDay(l.tag, 1), s.enter, z)); if (e > a) sum += l.amount * Math.floor((e - a) / 60); } rows.push({ booking: b.id, back: Math.floor((sum * bp + 7_200_000) / 14_400_000), here: b.state === "checked_in", answer: null }); }
    rows.sort((x, y) => Number(y.here) - Number(x.here) || this.book.get(x.booking)!.from - this.book.get(y.booking)!.from); this.outages.push({ id, what, from, to, rows }); return { ok: true, id, rows };
  }
  /** Each guest answers once: stay with the share back, move to an equal place, or leave free of charge. */
  outageAnswer(id: string, booking: string, how: "stay" | "move" | "leave", by: string): BkRes & { back?: number; place?: HmPlace | null; owed_back?: number } {
    const o = this.outages.find((x) => x.id === id), r = o?.rows.find((x) => x.booking === booking), b = this.book.get(booking); if (!o || !r || !b || by !== b.customer) return hmNo("not_allowed"); if (r.answer) return hmNo("already"); const desk = this.book.people.find((p) => (HOMES.roles.desk as readonly string[]).includes(p.role))!.id;
    if (how === "move") { const p = this.instead(booking, r.here ? bkDate(this.book.now(), this.zone(b.service)) : undefined)[0] ?? null; if (!p) return hmNo("none_equal"); r.answer = how; return { ok: true, back: r.back, place: p }; } if (how === "leave" && !r.here) { const c = this.book.cancel(booking, "business", desk); if (!c.ok) return c; r.answer = how; return { ok: true, back: 0, owed_back: c.owed_back ?? 0 }; } if (r.back) { const g = this.book.less(booking, r.back, "outage", desk); if (!g.ok) return g; } r.answer = how; return { ok: true, back: r.back };
  }

  // ---- a town that stops short stays
  /** From a day on no short stay in some streets, unless the home has a licence. Every home and every coming guest is sorted; nobody is forgotten. */
  ban(streets: readonly string[], from: string, by: string): BkRes & { allowed?: string[]; ending?: string[]; stays?: string[]; moved?: { booking: string; new_id: string; extra: number }[]; stuck?: string[] } {
    if (!this.may(by, "decide")) return hmNo("not_allowed"); const hit = new Set(streets), allowed: string[] = [], ending: string[] = [], stays: string[] = [], moved: { booking: string; new_id: string; extra: number }[] = [], stuck: string[] = []; for (const h of this.homes.values()) if (hit.has(h.street) && !h.licence) { h.ends = from; ending.push(h.service); } else allowed.push(h.service); const end = new Set(ending);
    for (const b of this.book.bookings.filter((x) => end.has(x.service) && HM_LIVE.includes(x.state)).sort((x, y) => x.from - y.from)) { if (bkDate(b.to, this.zone(b.service)) <= from) { stays.push(b.id); continue; } const p = b.state === "confirmed" ? this.instead(b.id)[0] : undefined, r = p ? this.moveTo(b, p, by) : null; if (r?.ok) moved.push({ booking: b.id, new_id: r.new_id!, extra: r.move!.extra }); else stuck.push(b.id); } return { ok: true, allowed, ending, stays, moved, stuck };
  }

  // ---- somebody else pays, by term
  /** Parts on set days that make the whole exactly; the last takes what is over. The payer sees what is due, never where the guest is or when. */
  payBy(booking: string, payer: string, parts: readonly { due: string; bp: number }[], by: string): BkRes & { parts?: { due: string; amount: number }[] } { const b = this.book.get(booking); if (!this.may(by, "desk")) return hmNo("not_allowed"); if (!b || !payer.trim() || !parts.length || parts.some((p, i) => !hmWhole(p.bp, 1) || (i && p.due <= parts[i - 1]!.due)) || parts.reduce((n, p) => n + p.bp, 0) !== 10000 || this.terms.has(booking)) return hmNo("parts"); let left = b.quote.total; const out = parts.map((p, i) => { const amount = i === parts.length - 1 ? left : bkShare(b.quote.total, p.bp); left -= amount; return { due: p.due, amount, ref: null }; }); this.terms.set(booking, { payer, parts: out }); return { ok: true, parts: out.map(({ due, amount }) => ({ due, amount })) }; }
  termPaid(booking: string, part: number, amount: number, ref: string): BkRes { const p = this.terms.get(booking)?.parts[part]; if (!p) return hmNo("no_booking"); if (p.ref) return p.ref === ref ? { ok: true } : hmNo("paid_already"); if (amount !== p.amount) return hmNo("amount"); p.ref = ref; return { ok: true }; }
  /** What the payer sees: the days, the sums and what is late. */
  payerSees(payer: string): { due: string; amount: number; state: "paid" | "due" | "late" | "later" }[] { return [...this.terms].filter(([b, t]) => t.payer === payer && this.book.get(b)).flatMap(([b, t]) => { const today = bkDate(this.book.now(), this.zone(this.book.get(b)!.service)); return t.parts.map((p) => ({ due: p.due, amount: p.amount, state: p.ref ? "paid" as const : p.due > today ? "later" as const : p.due === today ? "due" as const : "late" as const })); }); }
}

// ---- without a booking of its own
/** Listings under different names that share a payout account, a device, an address or a picture, as one group each, with what links them. */
export function hmRings(list: readonly { id: string; owner: string; payout: string; device: string; address: string; prints: readonly string[] }[], far: (a: string, b: string) => number): { ids: string[]; owners: number; links: ("payout" | "device" | "address" | "picture")[] }[] {
  const up = list.map((_, i) => i), top = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]!]!; return i; }, why = new Map<number, Set<"payout" | "device" | "address" | "picture">>(), links: [number, "payout" | "device" | "address" | "picture"][] = [], join = (i: number, j: number, w: "payout" | "device" | "address" | "picture"): void => { links.push([i, w]); up[top(i)] = top(j); };
  for (const k of ["payout", "device", "address"] as const) { const at = new Map<string, number>(); list.forEach((x, i) => { const j = at.get(x[k]); if (j === undefined) at.set(x[k], i); else if (x[k]) join(i, j, k); }); } for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) if (list[i]!.owner !== list[j]!.owner && list[i]!.prints.some((p) => list[j]!.prints.some((q) => far(p, q) <= HOMES.rings.near_bits))) join(i, j, "picture");
  for (const [i, w] of links) { const t = top(i); why.set(t, (why.get(t) ?? new Set()).add(w)); } const g = new Map<number, number[]>(); list.forEach((_, i) => g.set(top(i), [...(g.get(top(i)) ?? []), i])); return [...g].map(([t, m]) => ({ ids: m.map((i) => list[i]!.id), owners: new Set(m.map((i) => list[i]!.owner)).size, links: [...(why.get(t) ?? [])].sort() })).filter((x) => x.owners > 1);
}

/** Beds a company takes for its workers: people come and go, one person a bed a night, and one bill counts the nights really used. */
export class HmCrew {
  people: { who: string; bed: string; from: string; to: string | null }[] = [];
  constructor(public company: string, private beds: readonly string[], private price: number, private ends: string) {}
  private taken(bed: string, from: string): boolean { return this.people.some((p) => p.bed === bed && (p.to === null || p.to > from)); }
  /** `to` is the day a person leaves: the bed is free that night. */
  join(who: string, from: string): BkRes { if (from >= this.ends) return hmNo("ends"); if (this.people.some((p) => p.who === who && (p.to === null || p.to > from))) return hmNo("already"); const bed = this.beds.find((b) => !this.taken(b, from)); if (!bed) return hmNo("full"); this.people.push({ who, bed, from, to: null }); return { ok: true, id: bed }; }
  leave(who: string, day: string): BkRes { const p = this.people.find((x) => x.who === who && x.to === null); if (!p || day <= p.from) return hmNo("state"); p.to = day; return { ok: true }; }
  bill(from: string, to: string): { nights: number; amount: number; people: number } { let nights = 0, people = 0; const end = [bkDay(to, 1), this.ends].sort()[0]!; for (const p of this.people) { const a = p.from > from ? p.from : from, z = p.to !== null && p.to < end ? p.to : end, n = Math.round((Date.parse(z) - Date.parse(a)) / 86_400_000); if (n > 0) { nights += n; people++; } } return { nights, amount: nights * this.price, people }; }
}

/** The neighbour's line: no account, only a number to follow it with. */
export class HmNeighbours {
  calls: { id: string; home: string; what: (typeof HOMES.neighbour.what)[number]; t: number; answered: { by: string; t: number } | null; done: { by: string; t: number; what: string } | null }[] = [];
  constructor(private now: () => number, private code: () => string) {}
  call(home: string, what: (typeof HOMES.neighbour.what)[number]): BkRes { if (!home.trim() || !HOMES.neighbour.what.includes(what)) return hmNo("what"); const id = this.code(); this.calls.push({ id, home, what, t: this.now(), answered: null, done: null }); return { ok: true, id }; }
  answer(id: string, by: string): BkRes { const c = this.calls.find((x) => x.id === id); if (!c || c.answered || !by.trim()) return hmNo("state"); c.answered = { by, t: this.now() }; return { ok: true }; }
  close(id: string, by: string, what: string): BkRes { const c = this.calls.find((x) => x.id === id); if (!c?.answered || c.done || !what.trim()) return hmNo("state"); c.done = { by, t: this.now(), what: what.trim() }; return { ok: true }; }
  /** Calls nobody answered in time: the next person is asked at once. */
  late(): string[] { return this.calls.filter((c) => !c.answered && this.now() > c.t + HOMES.neighbour.answer_s).map((c) => c.id); }
  /** What the neighbour reads: never who stays there. */
  where(id: string): { state: "asked" | "answered" | "done"; answered_s: number | null } | null { const c = this.calls.find((x) => x.id === id); return c ? { state: c.done ? "done" : c.answered ? "answered" : "asked", answered_s: c.answered ? c.answered.t - c.t : null } : null; }
}

/** Homes offered in a crisis: the most urgent need first, then who asked first. A family stays together in the smallest home that fits, and one that
 *  needs to get in without steps gets such a home or waits, named. */
export function hmCrisis(families: readonly { id: string; size: number; needs: readonly (typeof HOMES.crisis.needs)[number][]; t: number }[], homes: readonly { id: string; fits: number; has: readonly string[] }[]): { placed: { id: string; home: string }[]; left: string[] } {
  const rank = (n: readonly (typeof HOMES.crisis.needs)[number][]): number => Math.min(HOMES.crisis.needs.length, ...n.map((x) => HOMES.crisis.needs.indexOf(x))), open = [...homes].sort((a, b) => a.fits - b.fits || Number(a.has.includes("step_free")) - Number(b.has.includes("step_free")) || (a.id < b.id ? -1 : 1)), placed: { id: string; home: string }[] = [], left: string[] = [];
  for (const f of [...families].sort((a, b) => rank(a.needs) - rank(b.needs) || a.t - b.t || (a.id < b.id ? -1 : 1))) { const i = open.findIndex((h) => h.fits >= f.size && (!f.needs.includes("step_free") || h.has.includes("step_free"))); if (i < 0) left.push(f.id); else placed.push({ id: f.id, home: open.splice(i, 1)[0]!.id }); } return { placed, left };
}

/** A village that lists together: a share of everything for the common fund, the nights to whoever hosted, the meals to whoever cooked. Every part is
 *  whole and they make the income exactly; the fund takes what is over. */
export function hmVillage(work: readonly { family: string; nights: number; meals: number }[], price: { night: number; meal: number; fund_bp: number }): { income: number; fund: number; families: { family: string; amount: number }[] } { const families = work.map((w) => ({ family: w.family, amount: Math.floor(((w.nights * price.night + w.meals * price.meal) * (10000 - price.fund_bp)) / 10000) })), income = work.reduce((n, w) => n + w.nights * price.night + w.meals * price.meal, 0); return { income, fund: income - hmSum(families), families }; }
