/** Rented vehicles in LynkBooking (section 8; blueprint 64.12.12; catalog/cars.v1.json): the fleet by class, who may drive what, one price that holds, the plan
 *  that promises a vehicle to one person at a time with the fewest upgrades, handing out and taking back, deposits, and a desk that worked without a network.
 *  Money is whole minor units; people are only references. What happens around a rental (damage, fines, thefts, moves) is ts/src/carcare.ts. */
import { bkDate, bkDay, bkShare } from "./booklive.js";
import { CARS } from "./cars.generated.js";

export type CrKind = keyof typeof CARS.kinds;
export type CrState = (typeof CARS.states)[number];
export interface CrRes { ok: boolean; why?: string; id?: string }
export interface CrBranch { id: string; name: string; country: string; zone: string; /** Minutes of the day. */ open: number; close: number; keybox: boolean }
/** Prices of one class. A week is seven days at one price; the season is a share of the day's price. */
export interface CrRate { hour: number; day: number; week: number; /** 28 days at one price, whatever the season; without it a month is four weeks. */ month?: number | null; km_day: number | null; km_extra: number; deposit: number; excess: number }
export interface CrRules { currency: string; tax_bp: number; young_day: number; seat_day: number; seat_most: number; seasons: { from: string; to: string; bp: number }[]; fuel_litre: number; charge_percent: number; clean_most: number; late_grace_min: number; cancel_free_h: number; late_fee_bp: number; /** Giving it back at another branch: what it costs in the same country and over a border (null: not done), and the hours until it is home again. */ way?: { near: number | null; over: number | null; home_h: number } | null }
export interface CrCar { id: string; name: string; plate: string; cls: number; kind: CrKind; branch: string; model: string; colour: string; /** What is really fitted, with the day a person looked. */ fitted: Map<string, string>; countries: string[]; km: number; litres: number; electric: { range_km: number; percent_h: number } | null; charge: number; owner: string | null; state: "ok" | "stopped" | "stolen" | "sold"; busy: { from: number; to: number; why: string }[] }
export interface CrDriver { who: string; age: number; licence: { kinds: string[]; ends: string; abroad: boolean } | null; checked: number | null }
export interface CrAsk { cls: number; kind?: CrKind; out: string; back: string; from: number; to: number; drivers: CrDriver[]; needs?: string[]; seats?: number; countries?: string[]; colour?: string; chauffeur?: boolean; /** What is taken with it, the cover, and a code of the business. */ adds?: { kind: string; n: number }[]; protect?: CrProtect; code?: string; /** The flight they come with: a late one keeps the vehicle. */ flight?: string; /** Their number in the business's own club. */ club?: string; /** Where it is brought to or fetched from. */ spot?: string }
export interface CrReview { stars: number; t: number; words: string; reply: string }
export type CrProtect = keyof typeof CARS.shop.protect;
/** What the full page of a rental business needs beside its prices. `cap`: the most an extra costs for one rental. */
export interface CrShop { there: boolean; /** Nothing today: paid two days before free cancelling ends. */ later?: boolean; quick: boolean; low_deposit: number; protect: { glass: number | null; full: number | null }; extras: { kind: string; name: string; price: number; per: "day" | "stay"; cap: number; most: number }[]; codes: Record<string, number>; /** Into which countries it may be driven, and what the papers and the cover there cost for one rental. */ abroad?: { fee: number; countries: string[]; /** Classes that stay in the country, as "kind|class". */ stay?: string[] } | null; /** A person's own vehicles, not a company's. */ person?: boolean; /** The name of its own club, whose number a customer can give. */ club?: string | null; models: Record<string, { size: string; seats: number; doors: number; bags: number; gear: string | null; fuel: string | null; air: boolean; range_km: number | null }>; where: Record<string, { town: string; place: string; /** Where the desk stands, in millionths of a degree. */ at?: readonly [number, number] | null }> }
export interface CrQuote { weeks: number; days: number; hours: number; lines: { what: string; n: number; amount: number; /** Which extra, cover or code. */ tag?: string }[]; /** What was added, inside the total. */ adds?: number; tax: number; total: number; km: number | null; rate: CrRate; rules: CrRules; currency: string }
export interface CrPhoto { side: string; at: number; by: string; digest: string; marks: string[] }
export interface CrMeter { km: number; /** Parts of eight, or percent for an electric car. */ fuel: number; photos: CrPhoto[] }
export interface CrDeposit { ref: string; amount: number; state: "held" | "released" | "taken"; free_on: string | null }
export interface CrRental { id: string; /** On a page: when the money of what is paid later is due. */ pay_by?: number; /** Another day or car after free cancelling has ended: the business answers first. */ beg?: { ask: Partial<CrAsk>; now: number; ok: boolean | null; t: number }; key: string; customer: string; payer: string; source: "lynkbooking" | "own_link" | "front_desk"; ask: CrAsk; quote: CrQuote; state: CrState; until: number; made: number; car: string | null; out: (CrMeter & { at: number }) | null; in: (CrMeter & { at: number }) | null; due: number; used: { what: string; amount: number; proof: string }[]; deposits: CrDeposit[]; paid: { amount: number; ref: string }[]; drive: { who: string; from: number }[]; accident: string | null; home: number | null; why: string; keep: string | null; group: string | null; owed_back: number; back: { amount: number; ref: string }[]; /** Checked in from home. */ ready?: "key_box" | "desk"; /** Stars from who had it, once it is back; the words are for the business alone. */ review?: CrReview; /** A dearer change that waits for its money. */ want?: { ask: Partial<CrAsk>; now: number } }
export interface CrPlan { ok: boolean; cars: Map<string, string>; without: string[]; upgrades: number; least: number }

/** The number in a name, so that the page and the cloud plan in the same order. */
const crNum = (id: string): number => { const d = id.replace(/\D/g, ""); return d ? Number(d) : Infinity; };
const crNo = (why: string): CrRes => ({ ok: false, why }), crWhole = (n: number, least = 0): boolean => Number.isSafeInteger(n) && n >= least, CR_H = 3600, CR_D = 86400;
interface CrJob { id: string; cls: number; from: number; to: number; pin: string | null; fits: (c: CrCar) => boolean; hard: boolean }

export class LiveCars {
  branches = new Map<string, CrBranch>(); cars = new Map<string, CrCar>(); rates = new Map<string, CrRate>(); rentals = new Map<string, CrRental>(); plan: Map<string, string> = new Map(); log: { t: number; what: string; id: string; by: string; note: string }[] = []; private n = 0; private keys = new Map<string, string>();
  constructor(public people: readonly { id: string; role: string }[], public now: () => number, public rules: CrRules) {}
  may(who: string, what: keyof typeof CARS.roles): boolean { const r = this.people.find((p) => p.id === who)?.role; return !!r && (CARS.roles[what] as readonly string[]).includes(r); }
  note(what: string, id: string, by: string, note = ""): void { this.log.push({ t: this.now(), what, id, by, note }); }
  /** The count behind every name. A desk that works without internet has its own block (ts/src/carcloud.ts). */
  get number(): number { return this.n; }
  set number(n: number) { this.n = n; }
  next(p: string): string { for (;;) { const i = `${p}${++this.n}`; if (!this.branches.has(i) && !this.cars.has(i) && !this.rentals.has(i)) return i; } }

  // ---- setting up
  addBranch(b: CrBranch, by: string): CrRes { if (!this.may(by, "set_up")) return crNo("not_allowed"); if (!b.name.trim() || !(b.open >= 0 && b.open < b.close && b.close <= 1440)) return crNo("hours"); this.branches.set(b.id, b); return { ok: true, id: b.id }; }
  setRate(kind: CrKind, cls: number, r: CrRate, by: string): CrRes { if (!this.may(by, "set_up")) return crNo("not_allowed"); if (![r.hour, r.day, r.week, r.km_extra, r.deposit, r.excess].every((n) => crWhole(n)) || r.day < 1 || (r.month != null && !crWhole(r.month, 1))) return crNo("not_whole"); this.rates.set(`${kind}|${cls}`, { ...r }); return { ok: true }; }
  addCar(x: Partial<CrCar> & { branch: string; cls: number }, by: string): CrRes { if (!this.may(by, "set_up")) return crNo("not_allowed"); const b = this.branches.get(x.branch); if (!b) return crNo("no_branch"); const id = x.id ?? this.next("c"); this.cars.set(id, { name: id, plate: id, kind: "car", model: "", colour: "", fitted: new Map(), countries: [b.country], km: 0, litres: 50, electric: null, charge: 100, owner: null, state: "ok", busy: [], ...x, id }); return { ok: true, id }; }

  setBranch(id: string | null, x: Omit<CrBranch, "id">, by: string): CrRes { if (!this.may(by, "set_up")) return crNo("not_allowed"); if (!x.name.trim() || !(crWhole(x.open) && crWhole(x.close) && x.open < x.close && x.close <= 1440)) return crNo("hours"); const i = id ?? this.next("b"); this.branches.set(i, { ...this.branches.get(i), ...x, name: x.name.trim(), id: i }); return { ok: true, id: i }; }
  /** What the business asks for around a rental. Rentals that were booked keep the rules they were shown. */
  setRules(x: CrRules, ages: Partial<Record<CrKind, number>>, by: string): CrRes {
    if (!this.may(by, "set_up")) return crNo("not_allowed"); const w = x.way; if (![x.tax_bp, x.young_day, x.seat_day, x.seat_most, x.fuel_litre, x.charge_percent, x.clean_most, x.late_grace_min, x.cancel_free_h, x.late_fee_bp].every((n) => crWhole(n)) || x.tax_bp > 10000 || x.late_fee_bp > 10000 || Object.values(ages).some((n) => !crWhole(n) || n > 99)) return crNo("not_whole");
    if (w && ([w.near, w.over].some((n) => n !== null && !crWhole(n)) || !crWhole(w.home_h) || w.home_h > 720)) return crNo("not_whole"); this.rules = structuredClone(x); this.ages = new Map(Object.entries(ages).filter(([, n]) => n) as [CrKind, number][]); return { ok: true };
  }
  /** The stopped vehicles are safe again. */
  fixed(by: string): CrRes { if (!this.may(by, "set_up")) return crNo("not_allowed"); for (const c of this.cars.values()) if (c.state === "stopped") c.state = "ok"; return { ok: true }; }

  shop: CrShop | null = null;
  setShop(x: CrShop, by: string): CrRes {
    if (!this.may(by, "set_up")) return crNo("not_allowed"); const S = CARS.shop, has = (l: readonly string[], v: string): boolean => l.includes(v); if (!crWhole(x.low_deposit) || Object.values(x.protect).some((n) => n !== null && !crWhole(n))) return crNo("not_whole");
    if (x.extras.length > 30 || new Set(x.extras.map((e) => e.kind)).size !== x.extras.length || x.extras.some((e) => !e.kind || e.kind.length > 40 || !e.name.trim() || e.name.length > 80 || !has(["day", "stay"], e.per) || !crWhole(e.price) || !crWhole(e.cap) || e.cap < e.price || !crWhole(e.most, 1) || e.most > 9)) return crNo("extras");
    if (Object.keys(x.codes).length > 50 || Object.entries(x.codes).some(([k, n]) => !/^[A-Z0-9]{4,20}$/.test(k) || !crWhole(n, 1) || n > 9000)) return crNo("codes");
    for (const [k, m] of Object.entries(x.models)) if (!this.rates.has(k as never) || !has(S.sizes, m.size) || (m.gear !== null && !has(S.gears, m.gear)) || (m.fuel !== null && !has(S.fuels, m.fuel)) || [m.seats, m.doors, m.bags].some((n) => !crWhole(n) || n > 99) || (m.range_km !== null && !crWhole(m.range_km))) return crNo("models");
    if (Object.entries(x.where).some(([b, w]) => !this.branches.has(b) || !has(S.places, w.place) || !w.town.trim() || w.town.length > 80 || (w.at && (w.at.length !== 2 || w.at.some((n) => !Number.isSafeInteger(n) || Math.abs(n) > 180_000_000))))) return crNo("no_branch"); const f = x.abroad; if (f && (!crWhole(f.fee) || f.countries.length < 1 || f.countries.length > 60 || new Set(f.countries).size !== f.countries.length || f.countries.some((c) => !/^[A-Z]{2}$/.test(c)) || (f.stay ?? []).some((k) => !this.rates.has(k)))) return crNo("abroad"); if (x.club != null && (!x.club.trim() || x.club.length > 60)) return crNo("name"); this.shop = structuredClone(x); return { ok: true };
  }

  // ---- one price that holds
  /** The countries it is driven into beside those of its two branches; null: this business does not let it go there. */
  abroad(a: CrAsk): string[] | null { const own = [a.out, a.back].map((b) => this.branches.get(b)?.country), far = (a.countries ?? []).filter((c) => !own.includes(c)), S = this.shop; if (!S) return []; return far.some((c) => !S.abroad?.countries.includes(c)) || (far.length && S.abroad?.stay?.includes(`${a.kind ?? "car"}|${a.cls}`)) ? null : far; }
  /** What it costs to give it back at another branch; null: this business does not do it. */
  wayFee(a: CrAsk): number | null { if (a.back === a.out) return 0; const o = this.branches.get(a.out), b = this.branches.get(a.back), w = this.rules.way; return o && b && w ? w[o.country === b.country ? "near" : "over"] : null; }
  /** Weeks and days at the season's share, then the hours that are left, never dearer than one more day. */
  quote(a: CrAsk): CrQuote | string {
    const r = this.rates.get(`${a.kind ?? "car"}|${a.cls}`), R = this.rules, z = this.branches.get(a.out)?.zone; if (!r || !z) return "no_class"; if (!(a.to > a.from)) return "time";
    let left = a.to - a.from, days = Math.floor(left / CR_D); left -= days * CR_D; let hours = left <= CARS.grace_min * 60 && days ? 0 : Math.ceil(left / CR_H); if (hours * r.hour >= r.day) { hours = 0; days++; }
    const L = CARS.shop.long_from_days, months = r.month ? Math.floor(days / L) : 0, rest = days - months * L, weeks = Math.floor(rest / 7), first = bkDate(a.from, z), by = new Map<number, { w: number; d: number }>(), bpOn = (d: string): number => R.seasons.find((s) => d >= s.from && d <= s.to)?.bp ?? 10000;
    for (let i = months * L; i < days; i++) { const bp = bpOn(bkDay(first, i)), x = by.get(bp) ?? { w: 0, d: 0 }; if (i < months * L + weeks * 7) x.w++; else x.d++; by.set(bp, x); }
    const lines: CrQuote["lines"] = []; let base = 0; for (const [bp, x] of by) { const top = (r.week * x.w + 7 * r.day * x.d) * bp; base += Math.floor((top * 2 + 70000) / 140000); } if (months) lines.push({ what: "months", n: months, amount: months * r.month! }); if (rest) lines.push({ what: "days", n: rest, amount: base });
    if (hours) lines.push({ what: "hours", n: hours, amount: bkShare(hours * r.hour, bpOn(bkDay(first, days))) });
    const charged = days + (hours ? 1 : 0), young = a.drivers.filter((d) => d.age < CARS.young_under).length; if (young && !a.chauffeur && R.young_day) lines.push({ what: "young", n: young, amount: young * charged * R.young_day }); if (a.seats) lines.push({ what: "child_seat", n: a.seats, amount: a.seats * Math.min(R.seat_most, charged * R.seat_day) });
    const fee = this.wayFee(a); if (fee !== null && a.back !== a.out) lines.push({ what: "one_way", n: 1, amount: fee }); const far = this.abroad(a); if (far === null) return "abroad"; if (far.length) lines.push({ what: "abroad", n: 1, amount: this.shop!.abroad!.fee }); const net = lines.reduce((n, l) => n + l.amount, 0), tax = bkShare(net, R.tax_bp), S = this.shop, add: CrQuote["lines"] = [], rate = { ...r };
    // the price of an extra and of a cover is the whole price, never above its most
    for (const x of a.adds ?? []) { const k = S?.extras.find((e) => e.kind === x.kind); if (!k || !crWhole(x.n, 1) || x.n > k.most || add.some((y) => y.tag === x.kind)) return "adds"; add.push({ what: "add", tag: x.kind, n: x.n, amount: x.n * (k.per === "stay" ? k.price : Math.min(k.cap, k.price * charged)) }); }
    const p = a.protect ?? "basic"; if (p !== "basic") { const n = S?.protect[p] ?? null; if (n === null) return "adds"; add.push({ what: "protect", tag: p, n: 1, amount: n * charged }); } const more = add.reduce((n, l) => n + l.amount, 0);
    if (a.code) { const c = a.code.toUpperCase(), bp = S && Object.hasOwn(S.codes, c) ? S.codes[c]! : 0; if (!bp) return "code"; add.push({ what: "code", tag: c, n: 1, amount: -bkShare(net + tax, bp) }); }
    lines.push(...add); if ((CARS.shop.protect[p] as readonly string[]).includes("excess")) { rate.excess = 0; rate.deposit = Math.min(rate.deposit, S!.low_deposit); }
    return { weeks, days, hours, lines, tax, total: net + tax + add.reduce((n, l) => n + l.amount, 0), km: r.km_day === null || add.some((x) => x.tag === "unlimited_km") ? null : r.km_day * charged, rate, ...(add.length ? { adds: more } : {}), rules: structuredClone(R), currency: R.currency };
  }

  // ---- who may drive
  /** Everything that stands in the way, seen at booking and not at the desk. */
  problems(a: CrAsk): string[] {
    const k = CARS.kinds[a.kind ?? "car"], z = this.branches.get(a.back)?.zone; if (!z) return ["no_branch"]; const last = bkDate(a.to, z), out: string[] = [], add = (w: string): void => { if (!out.includes(w)) out.push(w); }; if (a.chauffeur) return out; if (!a.drivers.length) add("no_driver");
    for (const d of a.drivers) { if (d.age < (this.ages.get(a.kind ?? "car") ?? 0)) add("too_young"); if (!k.licence) continue; if (!d.licence) { add("no_licence"); continue; } if (!d.licence.kinds.includes(k.licence)) add("wrong_licence"); if (d.licence.ends < last) add("licence_ends"); if ((a.countries ?? []).some((c) => c !== this.branches.get(a.out)?.country) && !d.licence.abroad) add("licence_abroad"); }
    return out;
  }
  /** The youngest age for each kind, by the business's own insurer. */
  ages = new Map<CrKind, number>();

  // ---- the plan: one vehicle, one person at a time
  private live(): CrRental[] { this.sweep(); return [...this.rentals.values()].filter((r) => ["held", "confirmed", "out"].includes(r.state)); }
  private sweep(): void { for (const r of this.rentals.values()) if (r.state === "held" && r.until <= this.now()) { r.state = "cancelled"; r.owed_back = this.paidIn(r); this.plan.delete(r.id); } }
  /** A vehicle is taken until it is washed, and one that ends elsewhere until it is home again. */
  private job(r: CrRental): CrJob { const a = r.ask, z = this.branches.get(a.out)!.zone, end = Math.max(r.due, r.state === "out" ? this.now() : 0); return { id: r.id, cls: a.cls, from: r.out?.at ?? a.from, to: Math.max(end + CARS.wash_min * 60, r.home ?? 0), pin: r.state === "out" ? r.car : null, hard: !!(a.needs?.length || a.colour || a.countries?.length), fits: (c) => (a.needs ?? []).every((n) => (c.fitted.get(n) ?? "9") <= bkDate(a.from, z)) && (!a.colour || c.colour === a.colour) && (a.countries ?? []).every((x) => c.countries.includes(x) || !!this.shop?.abroad?.countries.includes(x)) }; }
  /** Places each job in a class; what does not fit is the least that has to go up. */
  private place(jobs: readonly CrJob[], cars: readonly CrCar[]): { on: Map<string, string>; over: CrJob[] } {
    const used = new Map(cars.map((c) => [c.id, c.busy.map((b) => ({ from: b.from, to: b.to, job: null as CrJob | null }))])), on = new Map<string, string>(), over: CrJob[] = [], open = (c: CrCar, j: CrJob): boolean => used.get(c.id)!.every((u) => u.to <= j.from || u.from >= j.to), put = (c: CrCar, j: CrJob): void => { used.get(c.id)!.push({ from: j.from, to: j.to, job: j }); on.set(j.id, c.id); };
    const rest: CrJob[] = []; for (const j of jobs) if (j.pin) { const c = cars.find((x) => x.id === j.pin); if (c) put(c, j); } else rest.push(j); const rank = (j: CrJob): number => (j.hard ? 0 : 1);
    for (const j of rest.sort((a, b) => rank(a) - rank(b) || a.from - b.from || a.to - b.to || (crNum(a.id) === crNum(b.id) ? 0 : crNum(a.id) - crNum(b.id)))) {
      const may = cars.filter((c) => c.state === "ok" && j.fits(c)), free = may.filter((c) => open(c, j)), before = (c: CrCar): number => Math.max(0, ...used.get(c.id)!.filter((u) => u.to <= j.from).map((u) => u.to)), best = free.sort((x, y) => x.fitted.size - y.fitted.size || before(y) - before(x) || (x.id < y.id ? -1 : 1))[0]; if (best) { put(best, j); continue; }
      // full: the one that ends last goes up, because it blocks the most
      const swap = may.map((c) => ({ c, hit: used.get(c.id)!.filter((u) => u.to > j.from && u.from < j.to) })).filter((x) => x.hit.length === 1 && x.hit[0]!.job && !x.hit[0]!.job.pin && !x.hit[0]!.job.hard && x.hit[0]!.to > j.to).sort((x, y) => y.hit[0]!.to - x.hit[0]!.to)[0];
      if (swap && !j.hard) { const l = used.get(swap.c.id)!, u = swap.hit[0]!; l.splice(l.indexOf(u), 1); on.delete(u.job!.id); over.push(u.job!); put(swap.c, j); } else over.push(j);
    }
    return { on, over };
  }
  /** Who gets which vehicle at one branch for one kind. `least` is the fewest upgrades anyone could reach; when both are equal the plan is proven best. */
  work(branch: string, kind: CrKind, extra: CrRental | null = null): CrPlan {
    const l = [...this.live(), ...(extra ? [extra] : [])].filter((r) => r.ask.out === branch && (r.ask.kind ?? "car") === kind), fleet = [...this.cars.values()].filter((c) => c.branch === branch && c.kind === kind), p = this.solve(l.map((r) => this.job(r)), fleet); if (p.ok || extra) return p;
    // too few: whoever was promised one first keeps it
    const keep: CrJob[] = [], left: CrJob[] = [], rank = (r: CrRental): number => (r.state === "out" ? 0 : 1); for (const r of l.sort((a, b) => rank(a) - rank(b) || a.made - b.made || crNum(a.id) - crNum(b.id))) { const j = this.job(r); (this.solve([...keep, j], fleet).ok ? keep : left).push(j); } return { ...this.solve(keep, fleet), ok: false, without: left.map((j) => j.id) };
  }
  private solve(all: readonly CrJob[], fleet: readonly CrCar[]): CrPlan {
    const classes = [...new Set(fleet.map((c) => c.cls))].sort((a, b) => a - b), at = (j: CrJob): number => (j.pin ? fleet.find((c) => c.id === j.pin)?.cls ?? j.cls : j.cls), held = new Map<number, CrJob[]>(), up: CrJob[] = [], without: string[] = [];
    let least = 0; for (const k of classes) { const mine = all.filter((j) => at(j) === k), p = this.place(mine, fleet.filter((c) => c.cls === k)); held.set(k, mine.filter((j) => !p.over.includes(j))); least += p.over.length; up.push(...p.over); } for (const j of all) if (!classes.includes(at(j))) up.push(j);
    let upgrades = 0; for (const j of up.sort((a, b) => a.from - b.from)) { const k = classes.find((c) => c > at(j) && this.place([...held.get(c)!, j], fleet.filter((x) => x.cls === c)).over.length === 0); if (k === undefined) without.push(j.id); else { held.get(k)!.push(j); upgrades++; } }
    const cars = new Map<string, string>(); for (const k of classes) for (const [a, b] of this.place(held.get(k)!, fleet.filter((c) => c.cls === k)).on) cars.set(a, b); return { ok: !without.length, cars, without, upgrades, least };
  }
  /** Works the plan again after a change and says whose vehicle is another one now, and who has none. */
  again(branch: string, kind: CrKind = "car"): { moved: { rental: string; from: string; to: string; up: number }[]; without: string[] } {
    const p = this.work(branch, kind), moved: { rental: string; from: string; to: string; up: number }[] = []; for (const [r, c] of p.cars) { const was = this.plan.get(r); if (was && was !== c) moved.push({ rental: r, from: was, to: c, up: this.cars.get(c)!.cls - this.rentals.get(r)!.ask.cls }); this.plan.set(r, c); } for (const w of p.without) this.plan.delete(w); return { moved, without: p.without };
  }

  /** Whether one more like this fits, without promising it to anybody. */
  free(a: CrAsk): boolean { const q = this.quote(a); if (typeof q === "string") return false; const r = { id: "?", ask: a, state: "held", until: Infinity, car: null, out: null, due: a.to, home: this.homeAt(a) } as unknown as CrRental; return this.work(a.out, a.kind ?? "car", r).ok; }

  // ---- booking
  private homeAt(a: CrAsk): number | null { return a.back !== a.out && this.rules.way ? a.to + this.rules.way.home_h * CR_H : null; }
  /** Holds a class for these days by the business's own rules, also to give it back somewhere else: nobody is promised a vehicle that is not there. */
  book(a: CrAsk, x: Parameters<LiveCars["hold"]>[1]): ReturnType<LiveCars["hold"]> {
    const seen = this.keys.get(x.key); if (seen) return { ok: true, id: seen, total: this.rentals.get(seen)!.quote.total }; if (a.from < this.now()) return crNo("past"); const o = this.branches.get(a.out), b = this.branches.get(a.back); if (!o || !b) return crNo("no_branch");
    const ask = o.country === b.country ? a : { ...a, countries: [...new Set([o.country, b.country, ...(a.countries ?? [])])] }, bad = this.problems(ask); if (bad.length) return { ok: false, why: bad[0]!, problems: bad }; const q = this.quote(ask); if (typeof q === "string") return crNo(q); if (this.wayFee(ask) === null) return crNo("way_home"); return this.take(ask, q, x, this.homeAt(ask));
  }
  hold(a: CrAsk, x: { customer: string; key: string; payer?: string; source?: CrRental["source"]; group?: string }): CrRes & { total?: number; problems?: string[] } {
    const seen = this.keys.get(x.key); if (seen) return { ok: true, id: seen, total: this.rentals.get(seen)!.quote.total }; if (a.from < this.now()) return crNo("past"); const bad = this.problems(a); if (bad.length) return { ok: false, why: bad[0]!, problems: bad }; const q = this.quote(a); if (typeof q === "string") return crNo(q); if (a.back !== a.out && !this.branches.has(a.back)) return crNo("no_branch"); if (a.back !== a.out) return crNo("one_way");
    return this.take(a, q, x, null);
  }
  /** Puts a rental in the plan, or refuses it: nobody is promised a vehicle that is not there. */
  take(a: CrAsk, q: CrQuote, x: { customer: string; key: string; payer?: string; source?: CrRental["source"]; group?: string }, home: number | null): CrRes & { total?: number } {
    const was = this.n, r: CrRental = { id: this.next("r"), key: x.key, customer: x.customer, payer: x.payer ?? x.customer, source: x.source ?? "lynkbooking", ask: a, quote: q, state: "held", until: this.now() + CARS.hold_s, made: this.now(), car: null, out: null, in: null, due: a.to, used: [], deposits: [], paid: [], drive: [], accident: null, home, why: "", keep: a.flight ? "flight" : null, group: x.group ?? null, owed_back: 0, back: [] }, p = this.work(a.out, a.kind ?? "car", r); if (!p.ok) { this.n = was; return crNo((a.needs ?? []).length && !p.cars.has(r.id) ? "not_fitted" : "full"); }
    this.rentals.set(r.id, r); this.keys.set(x.key, r.id); this.plan = new Map([...this.plan, ...p.cars]); return { ok: true, id: r.id, total: q.total };
  }
  /** The provider's answer. Only this confirms. */
  paid(id: string, amount: number, ref: string): CrRes { const r = this.rentals.get(id); if (!r) return crNo("no_booking"); if (r.paid.some((p) => p.ref === ref)) return { ok: true, id }; this.sweep(); r.paid.push({ amount, ref }); if (r.state === "cancelled") { r.owed_back += amount; return crNo("time_over"); } if (r.state === "held" && this.paidIn(r) >= r.quote.total) r.state = "confirmed"; else if (r.state === "confirmed" && r.want) { const w = r.want; delete r.want; const x = this.change(id, w.ask, true); if (x.ok && x.now === w.now) this.change(id, w.ask); else r.owed_back += amount; } return { ok: true, id }; }
  /** The share of the rental that was shown at booking; what was added comes back in full until a day before. */
  fee(r: CrRental): number { const q = r.quote, more = q.adds ?? 0; return (this.now() <= r.ask.from - q.rules.cancel_free_h * CR_H ? 0 : bkShare(q.total - more, q.rules.late_fee_bp)) + (this.now() > r.ask.from - CR_D ? more : 0); }
  /** Other days, another class, another place to give it back, or something more with it, for the same rental. All of it fits, or nothing changes; `look` only tells the price. */
  change(id: string, x: Partial<CrAsk>, look = false): CrRes & { was?: number; now?: number; ask?: number } {
    const r = this.rentals.get(id); if (!r || r.state !== "confirmed") return crNo("state"); const given = r.back.reduce((n, b) => n + b.amount, 0), had = this.paidIn(r) - given - r.owed_back, was = r.quote.total, m = this.move(id, { ...r.ask, ...x }, look); if (!m.ok) return crNo(m.why!);
    const now = m.quote!.total; if (!look) { delete r.ready; r.owed_back = Math.max(0, this.paidIn(r) - given - now); } return { ok: true, id, was, now, ask: had ? Math.max(0, now - had) : 0 };
  }
  /** A dearer change waits for its money; null: it was put aside. */
  wants(id: string, ask: Partial<CrAsk> | null, now: number): CrRes { const r = this.rentals.get(id); if (!r || r.state !== "confirmed") return crNo("state"); delete r.want; if (ask) r.want = { ask, now }; return { ok: true }; }
  /** After free cancelling has ended the business has to say yes first; null: the person takes it back. */
  beg(id: string, ask: Partial<CrAsk> | null, now: number): CrRes { const r = this.rentals.get(id); if (!r || r.state !== "confirmed") return crNo("state"); delete r.beg; if (ask) r.beg = { ask, now, ok: null, t: this.now() }; return { ok: true }; }
  /** The business's answer; a yes stands for a day. */
  begged(id: string, yes: boolean, by: string): CrRes { const r = this.rentals.get(id); if (!this.may(by, "desk")) return crNo("not_allowed"); if (!r || r.state !== "confirmed" || !r.beg || r.beg.ok !== null) return crNo("state"); r.beg = { ...r.beg, ok: yes, t: this.now() }; return { ok: true }; }
  /** Checking in from home in the last three days, once the terms are read. Where the business has it, the key waits without a desk. */
  ready(id: string, stated: boolean): CrRes & { ready?: string } { const r = this.rentals.get(id); if (!r || r.state !== "confirmed" || this.now() < r.ask.from - 3 * CR_D || this.now() > r.ask.from + CR_H) return crNo("state"); if (!stated) return crNo("not_read"); r.ready ??= this.shop?.quick ? "key_box" : "desk"; return { ok: true, ready: r.ready }; }
  paidIn(r: CrRental): number { return r.paid.reduce((n, p) => n + p.amount, 0); }
  /** What is with the business now: paid, less what went back already. */
  private has(r: CrRental): number { return this.paidIn(r) - r.back.reduce((n, b) => n + b.amount, 0); }
  cancel(id: string, who: string): CrRes & { fee?: number; owed_back?: number } { const r = this.rentals.get(id); if (!r || !["held", "confirmed"].includes(r.state)) return crNo("state"); const own = this.may(who, "desk"); if (!own && who !== r.customer) return crNo("not_allowed"); const fee = own ? 0 : this.fee(r); r.state = "cancelled"; this.plan.delete(id); this.note("cancelled", id, who); r.owed_back = Math.max(0, this.has(r) - fee); return { ok: true, fee: Math.min(fee, this.has(r)), owed_back: r.owed_back }; }
  /** Booked without paying online: the business takes the money at the desk or on the later day it named. */
  /** When the money of a rental that is paid later is due; null: not offered here, or free cancelling ends too soon. */
  payBy(r: CrRental, start = r.ask.from): number | null { const t = start - r.quote.rules.cancel_free_h * CR_H - CARS.shop.later_before_s; return this.shop?.later && t > this.now() ? t : null; }
  promise(id: string): CrRes { this.sweep(); const r = this.rentals.get(id); if (!r || r.state !== "held") return crNo("state"); r.state = "confirmed"; this.note("promised", id, r.customer); return { ok: true, id }; }
  /** Other days, another class or another place to give it back. All of it fits, or nothing changes; `look` only tries. */
  move(id: string, a: CrAsk, look = false): CrRes & { quote?: CrQuote } {
    const r = this.rentals.get(id), o = this.branches.get(a.out), b = this.branches.get(a.back); if (!r || r.state !== "confirmed") return crNo("state"); if (!o || !b) return crNo("no_branch"); if (a.from < this.now()) return crNo("past"); const ask = o.country === b.country ? a : { ...a, countries: [...new Set([o.country, b.country, ...(a.countries ?? [])])] }, bad = this.problems(ask)[0]; if (bad) return crNo(bad); const q = this.quote(ask); if (typeof q === "string") return crNo(q); if (this.wayFee(ask) === null) return crNo("way_home");
    const was = { ask: r.ask, quote: r.quote, due: r.due, home: r.home }; Object.assign(r, { ask, quote: q, due: ask.to, home: this.homeAt(ask) }); const p = this.work(ask.out, ask.kind ?? "car"); if (!p.ok || look) Object.assign(r, was); if (!p.ok) return crNo("full"); if (!look) { this.plan = new Map([...this.plan, ...p.cars]); this.note("moved", id, r.customer); } return { ok: true, id, quote: q };
  }
  /** Nobody came for it within an hour: it ends by the rule that was shown, and the vehicle is free for somebody else. */
  noShow(id: string, by: string): ReturnType<LiveCars["cancel"]> { const r = this.rentals.get(id); if (!this.may(by, "desk")) return crNo("not_allowed"); if (!r || r.state !== "confirmed" || r.keep || this.now() < r.ask.from + CR_H) return crNo("state"); const fee = Math.min(this.has(r), this.fee(r)); r.why = "no_show"; r.state = "cancelled"; this.plan.delete(id); r.owed_back = this.has(r) - fee; this.note("no_show", id, by); return { ok: true, fee, owed_back: r.owed_back }; }
  refunded(id: string, amount: number, ref: string): CrRes { const r = this.rentals.get(id); if (!r || r.back.some((b) => b.ref === ref)) return { ok: !!r }; if (!crWhole(amount, 1) || amount > r.owed_back) return crNo("not_whole"); r.back.push({ amount, ref }); r.owed_back -= amount; return { ok: true }; }

  // ---- deposits: only the bank's answer counts
  deposit(id: string, amount: number, ref: string): CrRes & { twice?: string } { const r = this.rentals.get(id); if (!r) return crNo("no_booking"); if (r.deposits.some((d) => d.ref === ref)) return { ok: true, id }; const had = r.deposits.find((d) => d.state === "held"); r.deposits.push({ ref, amount, state: "held", free_on: null }); return had ? { ok: true, id, twice: ref } : { ok: true, id }; }
  /** The bank says a deposit is free, and on which day the customer sees it. */
  released(id: string, ref: string, free_on: string): CrRes { const d = this.rentals.get(id)?.deposits.find((x) => x.ref === ref); if (!d || d.state !== "held") return crNo("state"); d.state = "released"; d.free_on = free_on; return { ok: true }; }

  // ---- handing out and taking back
  /** The licences of everybody who will drive were looked at. */
  seen(id: string, by: string): CrRes { const r = this.rentals.get(id); if (!this.may(by, "desk")) return crNo("not_allowed"); if (!r || !["confirmed", "out"].includes(r.state)) return crNo("state"); for (const d of r.ask.drivers) d.checked ??= this.now(); return { ok: true }; }
  out(id: string, m: CrMeter, by: string, x: { car?: string; at?: number } = {}): CrRes {
    const r = this.rentals.get(id); if (!this.may(by, "desk")) return crNo("not_allowed"); if (!r || r.state !== "confirmed") return crNo("state"); const at = x.at ?? this.now(), c = this.cars.get(x.car ?? this.plan.get(id) ?? ""); if (!c || c.state !== "ok") return crNo("car_stopped"); if (!r.ask.chauffeur && !r.ask.drivers.some((d) => d.checked !== null)) return crNo("driver_check"); if (r.quote.rate.deposit && !r.deposits.some((d) => d.state === "held" && d.amount >= r.quote.rate.deposit)) return crNo("deposit"); if (CARS.sides.some((s) => !m.photos.some((p) => p.side === s))) return crNo("photos");
    if (c.cls < r.ask.cls || [...this.rentals.values()].some((o) => o.state === "out" && o.car === c.id)) return crNo("car_taken"); r.state = "out"; r.car = c.id; r.out = { ...m, at }; r.drive = [{ who: r.ask.drivers.find((d) => d.checked !== null)?.who ?? "chauffeur", from: at }]; c.km = m.km; this.plan.set(id, c.id); this.note("out", id, by); return { ok: true, id: c.id };
  }
  back(id: string, m: CrMeter, by: string, at = this.now()): CrRes & { used?: CrRental["used"] } {
    const r = this.rentals.get(id); if (!this.may(by, "desk")) return crNo("not_allowed"); if (!r || r.state !== "out") return crNo("state"); const c = this.cars.get(r.car!)!; if (m.km < r.out!.km) return crNo("km"); r.in = { ...m, at }; r.state = "back"; r.due = at; c.km = m.km; if (c.electric) c.charge = m.fuel; this.plan.delete(id); const q = r.quote, add = (what: string, amount: number, proof: string): void => { if (amount > 0) r.used.push({ what, amount, proof }); };
    const km = m.km - r.out!.km; if (q.km !== null) add("km", Math.max(0, km - q.km) * q.rate.km_extra, `${km} - ${q.km}`); const f = r.out!.fuel - m.fuel; if (f > 0) { if (c.electric) add("charge", f * q.rules.charge_percent, `${f}%`); else add("fuel", bkShare(Math.round((f * c.litres * q.rules.fuel_litre) / CARS.fuel_parts), 10000), `${f}/${CARS.fuel_parts} x ${c.litres}`); } add("late", this.lateFee(q, at - r.ask.to), String(at - r.ask.to)); this.note("back", id, by); return { ok: true, used: r.used };
  }
  /** Each hour that was started, never dearer than the day. The rule was shown at booking. */
  lateFee(q: CrQuote, late: number): number { if (late <= q.rules.late_grace_min * 60) return 0; const d = Math.floor(late / CR_D), h = Math.ceil((late - d * CR_D) / CR_H); return d * q.rate.day + Math.min(q.rate.day, h * q.rate.hour); }
  /** The bill: the first price, and only what was used after it, each with its proof. */
  bill(id: string): { first: number; used: { what: string; amount: number; proof: string }[]; total: number; paid: number; open: number } { const r = this.rentals.get(id)!, total = r.quote.total + r.used.reduce((n, u) => n + u.amount, 0), paid = this.paidIn(r); return { first: r.quote.total, used: r.used, total, paid, open: total - paid }; }

  // ---- a desk without a network
  /** Every step has its own key and is taken once, in the order it happened. What does not fit is told, never hidden. */
  join(list: readonly ({ key: string; t: number; by: string } & ({ what: "out"; rental: string; car: string; meter: CrMeter } | { what: "back"; rental: string; meter: CrMeter } | { what: "walk_in"; ask: CrAsk; customer: string; car: string; meter: CrMeter; amount: number }))[]): { taken: string[]; again: number; clash: { key: string; why: string }[] } {
    const taken: string[] = [], clash: { key: string; why: string }[] = []; let again = 0; for (const e of [...list].sort((a, b) => a.t - b.t || (a.key < b.key ? -1 : 1))) {
      if (this.keys.has(`off:${e.key}`)) { again++; continue; } let r: CrRes; if (e.what === "out") r = this.out(e.rental, e.meter, e.by, { car: e.car, at: e.t }); else if (e.what === "back") r = this.back(e.rental, e.meter, e.by, e.t); else { const q = this.quote(e.ask); if (typeof q === "string") r = crNo(q); else { const id = this.next("r"), a = e.ask; this.rentals.set(id, { id, key: e.key, customer: e.customer, payer: e.customer, source: "front_desk", ask: a, quote: q, state: "confirmed", until: 0, made: e.t, car: null, out: null, in: null, due: a.to, used: [], deposits: q.rate.deposit ? [{ ref: `cash-${e.key}`, amount: q.rate.deposit, state: "held", free_on: null }] : [], paid: [{ amount: e.amount, ref: `cash:${e.key}` }], drive: [], accident: null, home: null, why: "", keep: null, group: null, owed_back: 0, back: [] }); r = this.out(id, e.meter, e.by, { car: e.car, at: e.t }); if (!r.ok) this.rentals.get(id)!.state = "cancelled"; } }
      this.keys.set(`off:${e.key}`, "1"); if (r.ok) taken.push(e.key); else clash.push({ key: e.key, why: r.why! });
    }
    for (const k of new Set([...this.cars.values()].map((c) => `${c.branch}|${c.kind}`))) for (const w of this.again(k.split("|")[0]!, k.split("|")[1] as CrKind).without) clash.push({ key: w, why: "no_car" }); return { taken, again, clash };
  }
}
