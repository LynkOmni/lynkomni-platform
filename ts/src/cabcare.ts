/** What a ride needs besides one car and one rider in LynkBooking (section 8; blueprint 64.12.12; catalog/rides.v1.json): shared rides, school and hospital
 *  rides, a minibus on its line, places without street names, things left behind, two stories about one ride, rides a company pays, charging, floods, a driver's
 *  day and a month's figures. A pattern is only a reason for a person to look; an address of a person is only a fingerprint. Money is whole minor units. */
import { bkMinute, bkShare } from "./booklive.js";
import { cbNo } from "./cablive.js";
import type { CbRes, CbRide, CbWay } from "./cablive.js";
import { CABS } from "./rides.generated.js";

export interface CdRider { who: string; from: string; to: string; /** The latest arrival they said yes to. */ by: number }
export interface CdChild { who: string; stop: number; adults: string[] }
export interface CdDay { rides: readonly { price: number; cash: boolean; source: CbRide["source"]; toll: number; tip: number }[]; advance: number }

export class CabCare {
  constructor(private way: CbWay) {}

  // ---- one car, several riders
  /** The shortest order of stops in which nobody comes later than their own limit, or none at all. */
  pool(at: string, start: number, seats: number, l: readonly CdRider[]): { order: { who: string; what: "in" | "out"; at: number }[]; m: number } | null {
    let best: { order: { who: string; what: "in" | "out"; at: number }[]; m: number } | null = null; const go = (place: string, t: number, m: number, inside: ReadonlySet<number>, left: ReadonlySet<number>, order: { who: string; what: "in" | "out"; at: number }[]): void => { if (best && m >= best.m) return; if (!left.size && !inside.size) { best = { order, m }; return; } for (const i of inside) { const w = this.way(place, l[i]!.to); if (!w || t + w.s > l[i]!.by) continue; const n = new Set(inside); n.delete(i); go(l[i]!.to, t + w.s, m + w.m, n, left, [...order, { who: l[i]!.who, what: "out", at: t + w.s }]); } if (inside.size < seats) for (const i of left) { const w = this.way(place, l[i]!.from); if (!w) continue; const n = new Set(left); n.delete(i); go(l[i]!.from, t + w.s, m + w.m, new Set([...inside, i]), n, [...order, { who: l[i]!.who, what: "in", at: t + w.s }]); } }; go(at, start, 0, new Set(), new Set(l.map((_, i) => i)), []); return best;
  }

  // ---- places people name by what is there
  /** A landmark in any of its names. Two that fit are asked back, never guessed. */
  static find(said: string, marks: readonly { id: string; names: readonly string[] }[]): { id: string | null; ask: string[] } { const w = (x: string): string[] => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((y) => y.length > 2), s = new Set(w(said)), l = marks.map((k) => ({ id: k.id, n: Math.max(0, ...k.names.map((x) => { const y = w(x); return y.length && y.every((z) => s.has(z)) ? y.length : 0; })) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n), top = l.filter((x) => x.n === l[0]!.n); return top.length === 1 ? { id: top[0]!.id, ask: [] } : { id: null, ask: top.map((x) => x.id) }; }

  // ---- a school's shuttle
  private aboard = new Map<string, Set<string>>();
  /** At a stop: who got in, and who should have and did not. The school and the family hear it before the bus leaves. */
  board(run: string, stop: number, list: readonly CdChild[], seen: readonly string[]): { missing: string[]; unknown: string[] } { const on = this.aboard.get(run) ?? new Set<string>(); this.aboard.set(run, on); const due = list.filter((c) => c.stop === stop).map((c) => c.who); for (const s of seen) if (due.includes(s)) on.add(s); return { missing: due.filter((d) => !seen.includes(d)), unknown: seen.filter((s) => !due.includes(s)) }; }
  /** A child leaves the bus only with an adult the family named. */
  hand(run: string, child: string, adult: string, list: readonly CdChild[]): CbRes { const on = this.aboard.get(run), c = list.find((x) => x.who === child); if (!on?.has(child) || !c) return cbNo("not_on_board"); if (!c.adults.includes(adult)) return cbNo("not_named"); on.delete(child); return { ok: true }; }
  /** Who is on the bus now, as the desk's own records say. */ load(run: string, who: readonly string[]): void { this.aboard.set(run, new Set(who)); }
  still(run: string): string[] { return [...(this.aboard.get(run) ?? [])]; }

  // ---- a hospital's day
  /** With so many cars, how long does anyone wait after calling? Rides are served in the order they are ready. */
  static waits(cars: number, rides: readonly { ready: number; s: number }[]): number[] { const free = Array<number>(cars).fill(-Infinity); return [...rides].sort((a, b) => a.ready - b.ready).map((r) => { let i = 0; free.forEach((f, k) => { if (f < free[i]!) i = k; }); const at = Math.max(r.ready, free[i]!); free[i] = at + r.s; return at - r.ready; }); }
  /** The fewest cars that keep the promise, even when every return comes at its worst hour. */
  static cars(rides: readonly { ready: number; s: number }[], promise_s: number): number { for (let n = 1; n <= rides.length; n++) if (CabCare.waits(n, rides).every((w) => w <= promise_s)) return n; return rides.length; }

  // ---- a minibus on its line
  /** Places that are truly free when it comes to a stop: whoever gets off before has left, whoever booked ahead has theirs. */
  static places(seats: number, standing: number, on: readonly { to: number }[], booked: readonly { from: number; to: number }[], stop: number): { seats: number; standing: number } { const inside = on.filter((p) => p.to > stop).length + booked.filter((b) => b.from <= stop && b.to > stop).length; return { seats: Math.max(0, seats - inside), standing: Math.max(0, Math.min(standing, seats + standing - inside)) }; }

  // ---- things left behind
  /** Medicine first, then papers. The way back costs its fare; medicine costs the owner nothing. */
  back(list: readonly { ride: string; what: (typeof CABS.left_behind)[number]; at: string; home: string; found: number }[], fare: (m: number, s: number) => number): { ride: string; what: string; pays: number; s: number }[] { const o: readonly string[] = CABS.left_behind; return [...list].sort((a, b) => o.indexOf(a.what) - o.indexOf(b.what) || a.found - b.found).map((x) => { const w = this.way(x.at, x.home)!; return { ride: x.ride, what: x.what, pays: x.what === "medicine" ? 0 : fare(w.m, w.s), s: w.s }; }); }

  // ---- two stories
  /** What the ride itself can say about each claim. What it cannot is left to a person. */
  static facts(r: Pick<CbRide, "price" | "arrives" | "started" | "ended" | "steps">, claims: readonly { by: string; says: "came_late" | "longer_way" | "never_started" | "rude"; n?: number }[], driven_m: number): { known: { by: string; says: string; true_: boolean; seen: number }[]; person: { by: string; says: string }[] } { const known: { by: string; says: string; true_: boolean; seen: number }[] = [], person: { by: string; says: string }[] = [], here = r.steps.find((s) => s.what === "at_door")?.t; for (const c of claims) { if (c.says === "came_late" && here !== undefined && r.arrives !== null) { const s = Math.max(0, here - r.arrives); known.push({ by: c.by, says: c.says, true_: s > 300, seen: Math.round(s / 60) }); } else if (c.says === "longer_way") known.push({ by: c.by, says: c.says, true_: driven_m * 10 > r.price.m * 12, seen: driven_m - r.price.m }); else if (c.says === "never_started") known.push({ by: c.by, says: c.says, true_: r.started === null, seen: r.started ?? 0 }); else person.push({ by: c.by, says: c.says }); } return { known, person }; }

  // ---- rides a company pays
  /** Only at the agreed hours, from work, to the person's own address. The company never reads an address, only that something did not fit. */
  staff(p: { after: number; before: number; work: string; zone: string; home: ReadonlyMap<string, string>; digest: (s: string) => string }, a: { who: string; from: string; to: string; t: number }): CbRes & { flag?: { who: string; why: string } } { const m = bkMinute(a.t, p.zone), hours = p.after <= p.before ? m >= p.after && m < p.before : m >= p.after || m < p.before, why = !p.home.has(a.who) ? "not_listed" : !hours ? "hours" : a.from !== p.work ? "not_from_work" : p.home.get(a.who) !== p.digest(a.to) ? "other_address" : ""; return why ? { ...cbNo(why), flag: { who: a.who, why } } : { ok: true }; }

  // ---- electric cars and few chargers
  /** As many cars as the chargers can finish before the evening starts, and the rest stay on the road. */
  static charge(cars: readonly { id: string; percent: number }[], chargers: number, percent_h: number, from: number, peak: number): { plan: { id: string; charger: number; from: number; to: number }[]; ready: number; at_plug_peak: number } {
    const full = CABS.peak_charge_percent, done = cars.filter((c) => c.percent >= full).length, jobs = cars.filter((c) => c.percent < full).map((c) => ({ id: c.id, s: Math.ceil(((full - c.percent) * 3600) / percent_h) })).sort((a, b) => a.s - b.s || (a.id < b.id ? -1 : 1)), room = peak - from;
    /** So many of the shortest, the longest of them placed first, each where the least room is left over. */
    const pack = (n: number): { id: string; s: number }[][] | null => { const on: { id: string; s: number }[][] = Array.from({ length: chargers }, () => []), used = Array<number>(chargers).fill(0); for (const j of jobs.slice(0, n).reverse()) { let i = -1; used.forEach((u, k) => { if (u + j.s <= room && (i < 0 || u > used[i]!)) i = k; }); if (i < 0) return null; on[i]!.push(j); used[i]! += j.s; } return on; };
    let n = jobs.length, on = pack(n); while (!on) on = pack(--n); const plan = on.flatMap((l, charger) => { let t = from; return l.reverse().map((j) => { const x = { id: j.id, charger, from: t, to: t + j.s }; t += j.s; return x; }); }); return { plan, ready: done + n, at_plug_peak: plan.filter((p) => p.to > peak).length };
  }

  // ---- water in the streets
  /** People inside the area first, those who cannot walk before the others. A place no dry way leads to is said so, and handed to the rescue service's list. */
  flood(cars: readonly { id: string; at: string }[], people: readonly { who: string; at: string; inside: boolean; walks: boolean }[]): { send: { car: string; who: string; s: number }[]; by_rescue: string[]; waiting: string[] } { const free = [...cars], send: { car: string; who: string; s: number }[] = [], by_rescue: string[] = [], waiting: string[] = []; for (const p of [...people].sort((a, b) => Number(b.inside) - Number(a.inside) || Number(a.walks) - Number(b.walks))) { const l = free.map((c) => ({ c, w: this.way(c.at, p.at) })).filter((x) => x.w).sort((a, b) => a.w!.s - b.w!.s)[0]; if (l) { free.splice(free.indexOf(l.c), 1); send.push({ car: l.c.id, who: p.who, s: l.w!.s }); } else if (cars.some((c) => this.way(c.at, p.at))) waiting.push(p.who); else by_rescue.push(p.who); } return { send, by_rescue, waiting }; }

  // ---- a card a driver can read
  /** The visitor's place in the letters the driver reads, with the landmark and the price that everybody pays. */
  static card(place: { names: Readonly<Record<string, string>>; near: Readonly<Record<string, string>> }, driver: string, rider: string, price: string): { driver: string[]; rider: string[] } { const say = (l: string): string[] => [place.names[l] ?? place.names["en"]!, place.near[l] ?? place.near["en"]!, price]; return { driver: say(driver), rider: say(rider) }; }

  // ---- money: a driver's day and a month
  static commission(price: number, source: CbRide["source"]): number { return bkShare(price, source === "lynkbooking" ? CABS.commission.transport_bps : CABS.commission.own_customers_bps); }
  /** Tips and tolls are the driver's in full. Cash is already in the pocket. */
  static day(d: CdDay): { rides: number; tips: number; tolls: number; commission: number; earned: number; cash: number; advance: number; pays_out: number } { const x = { rides: 0, tips: 0, tolls: 0, commission: 0, cash: 0 }; for (const r of d.rides) { x.rides += r.price; x.tips += r.tip; x.tolls += r.toll; x.commission += CabCare.commission(r.price, r.source); if (r.cash) x.cash += r.price + r.tip + r.toll; } const earned = x.rides + x.tips + x.tolls - x.commission; return { ...x, earned, advance: d.advance, pays_out: earned - x.cash - d.advance }; }
}

/** A month of rides in many towns, counted once each. What riders paid is what drivers, the commission, tolls, the tax and refunds add up to, in every town. */
export class CabMonth {
  private t: Float64Array; rows = 0;
  constructor(public towns: number, private tax_bp: number) { this.t = new Float64Array(towns * 6); }
  row(town: number, price: number, toll: number, back: number, found: boolean): void { const c = back ? 0 : CabCare.commission(price, found ? "lynkbooking" : "own_link"), kept = price - back, tax = bkShare(kept, this.tax_bp), i = town * 6, a = this.t; a[i]! += price + toll; a[i + 1]! += kept - tax - c; a[i + 2]! += c; a[i + 3]! += toll; a[i + 4]! += tax; a[i + 5]! += back; this.rows++; }
  town(i: number): { paid: number; drivers: number; commission: number; tolls: number; tax: number; back: number } { const a = this.t, k = i * 6; return { paid: a[k]!, drivers: a[k + 1]!, commission: a[k + 2]!, tolls: a[k + 3]!, tax: a[k + 4]!, back: a[k + 5]! }; }
  agrees(): boolean { return Array.from({ length: this.towns }, (_, i) => this.town(i)).every((x) => x.paid === x.drivers + x.commission + x.tolls + x.tax + x.back); }
  /** Compared with the books of each town: which ones differ, and by how much. */
  differ(books: ReadonlyMap<number, number>): { town: number; by: number }[] { return [...books].map(([town, paid]) => ({ town, by: this.town(town).paid - paid })).filter((x) => x.by); }
}
