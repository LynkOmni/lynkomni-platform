/** What LynkMotion's office looks after ahead of time (section 7B; catalog/motion.v1.json ahead): warranties, the makers' recalls, tyre
 *  pressure, which vehicles could be electric, when to charge, and kilometres by country. On ts/src/motionlive.ts. Whole numbers only;
 *  private trips are left out; nothing here is a filed tax return, and no charger is ever switched. */
import { MOTION } from "./motion.generated.js";
import type { LiveMotion, MoRes } from "./motionlive.js";

const FAH = MOTION.ahead, fahNo = (why: string): MoRes => ({ ok: false, why }), fahInt = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const fahShare = (a: number, b: number, c: number): number => Number((2n * BigInt(a) * BigInt(b) + BigInt(c)) / (2n * BigInt(c)));
const fahNoOf = (d: string): number => { const m = /^\d{4}-\d\d-\d\d$/.test(d) ? Date.parse(`${d}T00:00:00Z`) : NaN; return !Number.isNaN(m) && new Date(m).toISOString().slice(0, 10) === d ? m / 86_400_000 : NaN; };
export interface FahWarranty { id: string; unit: string; what: string; from: string; days: number | null; metres: number | null; start_m: number; by: string }
export interface FahCover extends FahWarranty { state: "ok" | "soon" | "ended"; left_days: number | null; left_m: number | null }
export interface FahRecall { ref: string; what: string; units: { unit: string; fixed: { day: string; garage: string; by: string } | null }[]; by: string }
export interface FahTyre { unit: string; wheel: string; kpa: number; t: number; by: string }
export interface FahElectric { unit: string; days: number; fit: number; longest_m: number; state: "all" | "some" | "few_days" }
export interface FahCharge { blocks: { from: number; to: number; cheap: boolean }[]; ready: number; full: boolean; need_wh: number; cost: number; plain: number }
export interface FahBorder { unit: string; country: string; odometer_m: number; t: number; by: string }
export interface FahCountry { country: string; metres: number; bought: number; used: number }

export class LiveFleetAhead {
  warranties: FahWarranty[] = []; recalls: FahRecall[] = []; tyres: FahTyre[] = []; target: Record<string, number> = {}; borders: FahBorder[] = []; private n = 0;
  constructor(readonly M: LiveMotion, private offset_s: () => number = () => 0) {}
  private role(who: string): string { return this.M.people.find((p) => p.id === who)?.role ?? ""; }
  private boss(who: string): boolean { return (MOTION.roles.manage as readonly string[]).includes(this.role(who)); }
  private day(t = this.M.now()): string { return new Date((t + this.offset_s()) * 1000).toISOString().slice(0, 10); }

  // ---- warranties ----
  addWarranty(by: string, d: { unit: string; what: string; from: string; days: number | null; metres: number | null; start_m?: number | null }): MoRes {
    if (!this.boss(by)) return fahNo("not_allowed"); if (!this.M.unit(d.unit)) return fahNo("no_unit"); if (!d.what.trim()) return fahNo("name_missing"); if (Number.isNaN(fahNoOf(d.from))) return fahNo("day");
    if ((d.days === null && d.metres === null) || [d.days, d.metres].some((x) => x !== null && (!fahInt(x) || x === 0))) return fahNo("amount"); const now = this.M.odometer(d.unit), start = d.start_m ?? now; if (!fahInt(start) || start > now) return fahNo("reading"); if (this.warranties.length >= FAH.most) return fahNo("too_many");
    const id = `y${++this.n}`; this.warranties.push({ id, unit: d.unit, what: d.what.trim(), from: d.from, days: d.days, metres: d.metres, start_m: start, by }); return { ok: true, id };
  }
  /** Every warranty as it stands, the one that ends first at the top. The last day still counts. */
  covers(unit = ""): FahCover[] {
    const today = fahNoOf(this.day()), out = this.warranties.filter((w) => !unit || w.unit === unit).map((w): FahCover => { const left_days = w.days === null ? null : fahNoOf(w.from) + w.days - 1 - today, left_m = w.metres === null ? null : w.start_m + w.metres - this.M.odometer(w.unit), over = (left_days !== null && left_days < 0) || (left_m !== null && left_m <= 0); return { ...w, left_days, left_m, state: over ? "ended" : (left_days !== null && left_days < FAH.warranty_soon_days) || (left_m !== null && left_m < FAH.warranty_soon_m) ? "soon" : "ok" }; });
    const at = { soon: 0, ok: 1, ended: 2 }; return out.sort((a, b) => at[a.state] - at[b.state] || (a.left_days ?? 1e9) - (b.left_days ?? 1e9));
  }
  dropWarranty(by: string, id: string): MoRes { if (!this.boss(by)) return fahNo("not_allowed"); const n = this.warranties.length; this.warranties = this.warranties.filter((w) => w.id !== id); return n === this.warranties.length ? fahNo("state") : { ok: true }; }

  // ---- the makers' recalls ----
  addRecall(by: string, d: { ref: string; what: string; units: readonly string[] }): MoRes { if (!this.boss(by)) return fahNo("not_allowed"); const ref = d.ref.trim(); if (!ref) return fahNo("ref_missing"); if (!d.what.trim()) return fahNo("name_missing"); if (!d.units.length || d.units.some((u) => !this.M.unit(u))) return fahNo("no_unit"); if (this.recalls.some((r) => r.ref.toLowerCase() === ref.toLowerCase())) return fahNo("already_there"); if (this.recalls.length >= FAH.most) return fahNo("too_many"); this.recalls.push({ ref, what: d.what.trim(), units: [...new Set(d.units)].map((unit) => ({ unit, fixed: null })), by }); return { ok: true, id: ref }; }
  fixRecall(by: string, ref: string, unit: string, garage: string, day = this.day()): MoRes { if (!this.boss(by)) return fahNo("not_allowed"); const u = this.recalls.find((r) => r.ref === ref)?.units.find((x) => x.unit === unit); if (!u || u.fixed) return fahNo("state"); if (!garage.trim()) return fahNo("garage"); if (Number.isNaN(fahNoOf(day)) || day > this.day()) return fahNo("day"); u.fixed = { day, garage: garage.trim(), by }; return { ok: true }; }

  // ---- tyres ----
  setTyre(by: string, unit: string, kpa: number): MoRes { if (!this.boss(by)) return fahNo("not_allowed"); if (!this.M.unit(unit)) return fahNo("no_unit"); if (!this.kpaOk(kpa)) return fahNo("pressure"); this.target[unit] = kpa; return { ok: true }; }
  private kpaOk(k: number): boolean { return fahInt(k) && k >= FAH.tyre_kpa[0]! && k <= FAH.tyre_kpa[1]!; }
  /** Typed at the vehicle, or handed in from a vehicle that reports it. */
  readTyre(by: string, unit: string, wheel: string, kpa: number, t = this.M.now()): MoRes { if (!this.role(by)) return fahNo("not_allowed"); if (!this.M.unit(unit)) return fahNo("no_unit"); const w = wheel.trim(); if (!w) return fahNo("name_missing"); if (!this.kpaOk(kpa)) return fahNo("pressure"); if (t > this.M.now()) return fahNo("day"); if (!this.tyres.some((x) => x.unit === unit && x.wheel === w) && new Set(this.tyres.filter((x) => x.unit === unit).map((x) => x.wheel)).size >= FAH.wheel_most) return fahNo("too_many"); this.tyres.push({ unit, wheel: w, kpa, t, by }); return { ok: true }; }
  /** The newest reading of each wheel; `low` is null while the business has not said what is right for the vehicle. */
  wheels(unit: string): (FahTyre & { low: boolean | null })[] { const last = new Map<string, FahTyre>(); for (const x of this.tyres) if (x.unit === unit && (last.get(x.wheel)?.t ?? -1) <= x.t) last.set(x.wheel, x); const want = this.target[unit]; return [...last.values()].map((x) => ({ ...x, low: want === undefined ? null : x.kpa * 100 < want * FAH.tyre_low_pct })); }

  // ---- which vehicles could be electric ----
  /** For each vehicle that burns fuel: on how many of its days a vehicle with this range would have been enough, a fifth kept spare. */
  electric(who: string, range_m: number): FahElectric[] | null {
    if (!this.boss(who) || !fahInt(range_m) || !range_m) return null; const from = this.M.now() - FAH.electric.days_back * 86_400, use = Math.floor(range_m * (100 - FAH.electric.spare_pct) / 100);
    return this.M.units.filter((u) => u.kind === "vehicle" && !u.away && u.energy !== "electric").map((u): FahElectric => { const days = new Map<string, number>(); for (const t of this.M.trips) if (t.unit === u.id && !t.open && t.purpose !== "private" && t.start >= from) { const d = this.day(t.start); days.set(d, (days.get(d) ?? 0) + t.distance_m); } const v = [...days.values()], fit = v.filter((m) => m <= use).length; return { unit: u.id, days: v.length, fit, longest_m: Math.max(0, ...v), state: v.length < FAH.electric.days_least ? "few_days" : fit === v.length ? "all" : "some" }; }).sort((a, b) => Number(a.state === "few_days") - Number(b.state === "few_days") || b.fit * Math.max(1, a.days) - a.fit * Math.max(1, b.days));
  }

  // ---- when to charge ----
  /** Quarter hours between now and the time it must be ready: the cheap ones first, then the others. `power_w` is the charger's; prices are
   *  for one kWh in thousandths of a minor unit, because a price like 0.285 is usual. What does not fit is said: `full` is false and `ready` is the best that can be reached, in percent. */
  charge(d: { battery_wh: number; level: number; want: number; power_w: number; by_t: number; cheap: readonly [number, number] | null; price: number; price_cheap: number }): (FahCharge & { ok: true }) | { ok: false; why: string } {
    const now = this.M.now(), { slot_s, loss_pct, longest_s } = FAH.charge; if (![d.battery_wh, d.power_w].every((x) => fahInt(x) && x > 0) || ![d.price, d.price_cheap].every(fahInt)) return { ok: false, why: "amount" }; if (!fahInt(d.level) || !fahInt(d.want) || d.want > 100 || d.level >= d.want) return { ok: false, why: "level" }; if (!Number.isSafeInteger(d.by_t) || d.by_t <= now || d.by_t - now > longest_s) return { ok: false, why: "time" };
    const need = Math.ceil(d.battery_wh * (d.want - d.level) * (100 + loss_pct) / 10_000), secs = Math.ceil(need * 3600 / d.power_w), slots: { from: number; to: number; cheap: boolean }[] = [];
    const cheapAt = (t: number): boolean => { if (!d.cheap) return false; const m = Math.floor((((t + this.offset_s()) % 86_400) + 86_400) % 86_400 / 60), [a, b] = d.cheap; return a < b ? m >= a && m < b : m >= a || m < b; };
    for (let t = now; t < d.by_t; ) { const to = Math.min(d.by_t, (Math.floor(t / slot_s) + 1) * slot_s); slots.push({ from: t, to, cheap: cheapAt(t) }); t = to; }
    let left = secs, cs = 0, ps = 0; const used: typeof slots = []; for (const x of [...slots.filter((s) => s.cheap), ...slots.filter((s) => !s.cheap)]) { if (!left) break; const n = Math.min(left, x.to - x.from); used.push({ ...x, to: x.from + n }); left -= n; if (x.cheap) cs += n; else ps += n; }
    const blocks: typeof slots = []; for (const x of used.sort((a, b) => a.from - b.from)) { const l = blocks.at(-1); if (l && l.to === x.from && l.cheap === x.cheap) l.to = x.to; else blocks.push({ ...x }); }
    const money = (s: number, p: number): number => fahShare(s * d.power_w, p, 3_600_000_000), got = secs - left; return { ok: true, blocks, full: left === 0, need_wh: need, ready: left === 0 ? d.want : d.level + Math.floor((d.want - d.level) * got / secs), cost: money(cs, d.price_cheap) + money(ps, d.price), plain: money(got, d.price) };
  }

  // ---- kilometres by country ----
  /** The country a vehicle comes into, with what its odometer showed at the border. The first line says where it is based. */
  cross(by: string, unit: string, country: string, odometer_m: number, t = this.M.now()): MoRes { if (!this.role(by)) return fahNo("not_allowed"); if (!this.M.unit(unit)) return fahNo("no_unit"); const c = country.trim().toUpperCase(); if (!/^[A-Z]{2}$/.test(c)) return fahNo("country"); if (t > this.M.now()) return fahNo("day"); const l = this.borders.filter((b) => b.unit === unit).at(-1); if (l && t <= l.t) return fahNo("day"); if (!fahInt(odometer_m) || odometer_m > this.M.odometer(unit) || (l && odometer_m < l.odometer_m)) return fahNo("reading"); if (l?.country === c) return fahNo("already_there"); this.borders.push({ unit, country: c, odometer_m, t, by }); return { ok: true }; }
  /** Adds up to the distance the vehicle itself drove. Fuel used is shared by the distance; fuel bought is where the vehicle was then.
   *  `unknown` is what it drove before its first line. */
  countries(who: string, unit: string, from: number, to: number): { rows: FahCountry[]; metres: number; unknown: number } | null {
    const u = this.M.unit(unit); if (!u || !(MOTION.roles.read_costs as readonly string[]).includes(this.role(who)) || to <= from) return null; const B = this.borders.filter((b) => b.unit === unit), a = this.M.odometer(unit, from), z = Math.max(a, this.M.odometer(unit, to)), m = new Map<string, FahCountry>(), row = (c: string): FahCountry => { let r = m.get(c); if (!r) m.set(c, r = { country: c, metres: 0, bought: 0, used: 0 }); return r; };
    const clip = (x: number): number => Math.min(z, Math.max(a, x)); let known = 0; B.forEach((b, i) => { const n = B[i + 1], d = clip(b.t <= from ? a : b.odometer_m), e = clip(n && n.t < to ? n.odometer_m : z); if (b.t >= to || (n && n.t <= from)) return; const s = Math.max(0, e - d); known += s; row(b.country).metres += s; });
    let fuel = 0; for (const f of this.M.fills) if (f.unit === unit && f.t >= from && f.t < to) { const b = B.filter((x) => x.t <= f.t).at(-1); fuel += f.amount; if (b) row(b.country).bought += f.amount; } const all = z - a; let gone = 0, done = 0; const rows = [...m.values()].sort((x, y) => y.metres - x.metres || (x.country < y.country ? -1 : 1)); for (const r of rows) { done += r.metres; const upto = all ? fahShare(fuel, done, all) : 0; r.used = upto - gone; gone = upto; }
    return { rows, metres: all, unknown: all - known };
  }
}
