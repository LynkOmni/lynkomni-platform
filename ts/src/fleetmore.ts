/** More of what LynkMotion's office does with its vehicles (section 7B; catalog/motion.v1.json desk): its own named zones and the
 *  visits to them, groups and who sees them, vehicles sold or put away, time standing with the engine running, fault codes in plain
 *  words, work orders, fuel card files, and the business's own rules with a warning. On ts/src/motionlive.ts and the location core;
 *  positions are only handed in, never kept here. Whole numbers only. */
import { locZoneMoves, locZoneProblems } from "./location.js";
import type { LocKept, LocZone } from "./location.js";
import { MOTION } from "./motion.generated.js";
import type { LiveMotion, MoRes, MoTrip } from "./motionlive.js";

const FMO = MOTION.desk, fmoNo = (why: string): MoRes => ({ ok: false, why }), fmoInt = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const fmoShare = (a: number, b: number, c: number): number => Number((2n * BigInt(a) * BigInt(b) + BigInt(c)) / (2n * BigInt(c)));
export type FmoKind = (typeof FMO.rules.kinds)[number];
export interface FmoZone { id: string; name: string; zone: LocZone; by: string }
export interface FmoVisit { zone: string; unit: string; from: number; to: number | null; /** It was there already at the first position. */ began: boolean }
export interface FmoGroup { id: string; name: string; units: string[]; seers: string[] }
/** `limit`: metres a second times 1000 for speed, seconds for idle and zone_stay; minutes of the day from and to for hours. */
export interface FmoRule { id: string; name: string; kind: FmoKind; limit: number; to: number; zone: string | null; group: string | null; on: boolean; by: string }
export interface FmoWarn { rule: string; unit: string; t: number; value: number }
export interface FmoLine { kind: (typeof FMO.work.kinds)[number]; name: string; amount: number }
export interface FmoWork { id: string; unit: string; what: string; garage: string; day: string; currency: string; lines: FmoLine[]; codes: string[]; done: { day: string; by: string; total: number } | null; by: string }
export interface FmoCard { row: number; unit: string; t: number; amount: number; cost: number; currency: string; ref: string }

/** Which part a fault code is about, in the open code everybody uses; null when it is not such a code. */
export function fmoCode(code: string): { code: string; part: string } | null {
  const c = code.trim().toUpperCase(); if (!/^[PCBU][0-3][0-9A-F]{3}$/.test(c)) return null; const l = FMO.fault_letters[c[0] as "P"], p = c[0] === "P" && c[1] === "0" ? (FMO.engine_parts as Record<string, string>)[c[2]!] : undefined; return { code: c, part: p ?? l };
}

export class LiveFleetMore {
  zones: FmoZone[] = []; groups: FmoGroup[] = []; rules: FmoRule[] = []; work: FmoWork[] = []; warned: FmoWarn[] = []; faults: { unit: string; code: string; t: number }[] = []; private n = 0;
  constructor(readonly M: LiveMotion, private offset_s: () => number = () => 0) {}
  static part(code: string): string | null { return fmoCode(code)?.part ?? null; }
  private role(who: string): string { return this.M.people.find((p) => p.id === who)?.role ?? ""; }
  private boss(who: string): boolean { return (MOTION.roles.manage as readonly string[]).includes(this.role(who)); }
  private id(p: string): string { return `${p}${++this.n}`; }
  private day(t = this.M.now()): string { return new Date((t + this.offset_s()) * 1000).toISOString().slice(0, 10); }

  // ---- own zones and the visits to them ----
  addZone(by: string, name: string, zone: LocZone): MoRes { if (!this.boss(by)) return fmoNo("not_allowed"); if (!name.trim()) return fmoNo("name_missing"); if (this.zones.some((z) => z.name.toLowerCase() === name.trim().toLowerCase())) return fmoNo("name_taken"); if (this.zones.length >= FMO.zones_most) return fmoNo("too_many"); if (locZoneProblems(zone).length) return fmoNo("zone"); const id = this.id("z"); this.zones.push({ id, name: name.trim(), zone: structuredClone(zone), by }); return { ok: true, id }; }
  dropZone(by: string, id: string): MoRes { if (!this.boss(by)) return fmoNo("not_allowed"); if (!this.zones.some((z) => z.id === id)) return fmoNo("no_zone"); if (this.rules.some((r) => r.zone === id && r.on)) return fmoNo("in_use"); this.zones = this.zones.filter((z) => z.id !== id); return { ok: true }; }
  /** Positions that fall into a private trip are left out before anything is worked. */
  private open(unit: string, kept: readonly LocKept[]): LocKept[] { const p = this.M.trips.filter((t) => t.unit === unit && t.purpose === "private"); return kept.filter((x) => !p.some((t) => x.t >= t.start && x.t <= t.end)); }
  /** Each visit to each zone, the newest first. A visit still going on has no end. */
  visits(who: string, kept: Record<string, readonly LocKept[]>, zone = ""): FmoVisit[] | null {
    if (!this.boss(who) && this.role(who) !== "dispatcher") return null; const out: FmoVisit[] = [];
    for (const [unit, all] of Object.entries(kept)) { const list = this.open(unit, all), first = list.find((x) => x.state === "ok"); if (!first) continue; for (const z of this.zones.filter((y) => !zone || y.id === zone)) { const m = locZoneMoves(list, z.zone).filter((x) => x.what !== "stayed_too_long"); let from: number | null = m[0]?.what === "left" ? first.t : null, began = from !== null; for (const x of m) { if (x.what === "entered") { from = x.t; began = false; } else if (from !== null) { out.push({ zone: z.id, unit, from, to: x.t, began }); from = null; } } if (from !== null) out.push({ zone: z.id, unit, from, to: null, began }); } }
    return out.sort((a, b) => b.from - a.from || (a.unit < b.unit ? -1 : 1));
  }

  // ---- groups, and vehicles sold or put away ----
  addGroup(by: string, name: string, units: readonly string[], seers: readonly string[]): MoRes { if (!this.boss(by)) return fmoNo("not_allowed"); if (!name.trim()) return fmoNo("name_missing"); if (this.groups.some((g) => g.name.toLowerCase() === name.trim().toLowerCase())) return fmoNo("name_taken"); if (this.groups.length >= FMO.groups_most) return fmoNo("too_many"); if (!units.length || units.some((u) => !this.M.unit(u))) return fmoNo("no_unit"); if (seers.some((p) => !this.role(p))) return fmoNo("no_person"); const id = this.id("g"); this.groups.push({ id, name: name.trim(), units: [...new Set(units)], seers: [...new Set(seers)] }); return { ok: true, id }; }
  dropGroup(by: string, id: string): MoRes { if (!this.boss(by)) return fmoNo("not_allowed"); if (this.rules.some((r) => r.group === id && r.on)) return fmoNo("in_use"); const n = this.groups.length; this.groups = this.groups.filter((g) => g.id !== id); return n === this.groups.length ? fmoNo("no_group") : { ok: true }; }
  /** The vehicles a person sees: the owner and managers all, anybody else those of their groups and the one they drive now. */
  sees(who: string): string[] { return this.M.units.filter((u) => this.boss(who) || this.groups.some((g) => g.seers.includes(who) && g.units.includes(u.id)) || this.M.driverAt(u.id, this.M.now()) === who).map((u) => u.id); }
  putAway(by: string, unit: string, why: string): MoRes { const u = this.M.unit(unit); if (!this.boss(by)) return fmoNo("not_allowed"); if (!u) return fmoNo("no_unit"); if (u.away) return fmoNo("put_away"); if (!why.trim()) return fmoNo("reason_missing"); if (this.M.driverAt(unit, this.M.now())) return fmoNo("already_given"); if (this.work.some((w) => w.unit === unit && !w.done)) return fmoNo("work_open"); u.away = { day: this.day(), why: why.trim(), by }; return { ok: true }; }
  bringBack(by: string, unit: string): MoRes { const u = this.M.unit(unit); if (!this.boss(by)) return fmoNo("not_allowed"); if (!u?.away) return fmoNo("state"); delete u.away; return { ok: true }; }

  // ---- standing with the engine running ----
  /** Minutes and money for each vehicle between two times. Fuel an hour is the business's own figure; the price is that of the last fill
   *  before the end, and without one no money is shown. Private trips are left out. */
  idling(who: string, from: number, to: number, perHour: Record<string, number>): { unit: string; s: number; fuel: number | null; cost: number | null; currency: string }[] | null {
    if (!(MOTION.roles.read_costs as readonly string[]).includes(this.role(who))) return null; const out: { unit: string; s: number; fuel: number | null; cost: number | null; currency: string }[] = [];
    for (const u of this.M.units) { const s = this.M.trips.filter((t) => t.unit === u.id && t.purpose !== "private" && t.start >= from && t.end <= to).reduce((n, t) => n + t.idle_s, 0); if (!s) continue; const h = perHour[u.id], fuel = fmoInt(h) && h > 0 ? fmoShare(s, h, 3600) : null, f = this.M.fills.filter((x) => x.unit === u.id && x.t <= to).sort((a, b) => a.t - b.t).at(-1); out.push({ unit: u.id, s, fuel, cost: fuel === null || !f ? null : fmoShare(fuel, f.cost, f.amount), currency: f?.currency ?? "" }); }
    return out.sort((a, b) => b.s - a.s);
  }

  // ---- fault codes and work orders ----
  fault(by: string, unit: string, code: string, t = this.M.now()): MoRes { if (!this.role(by)) return fmoNo("not_allowed"); if (!this.M.unit(unit)) return fmoNo("no_unit"); const c = fmoCode(code); if (!c) return fmoNo("code"); if (this.faults.some((f) => f.unit === unit && f.code === c.code)) return fmoNo("already_there"); this.faults.push({ unit, code: c.code, t }); return { ok: true }; }
  addWork(by: string, d: { unit: string; what: string; garage: string; currency: string; codes?: readonly string[] }): MoRes { if (!this.boss(by)) return fmoNo("not_allowed"); const u = this.M.unit(d.unit); if (!u) return fmoNo("no_unit"); if (u.away) return fmoNo("put_away"); if (!d.what.trim()) return fmoNo("name_missing"); if (!/^[A-Z]{3}$/.test(d.currency)) return fmoNo("currency"); const codes = [...(d.codes ?? [])]; if (codes.some((c) => !this.faults.some((f) => f.unit === d.unit && f.code === c))) return fmoNo("code"); const id = this.id("w"); this.work.push({ id, unit: d.unit, what: d.what.trim(), garage: d.garage.trim(), day: this.day(), currency: d.currency, lines: [], codes, done: null, by }); return { ok: true, id }; }
  addLine(by: string, id: string, l: FmoLine): MoRes { const w = this.work.find((x) => x.id === id); if (!this.boss(by)) return fmoNo("not_allowed"); if (!w || w.done) return fmoNo("state"); if (!l.name.trim() || !(FMO.work.kinds as readonly string[]).includes(l.kind)) return fmoNo("name_missing"); if (!fmoInt(l.amount)) return fmoNo("amount"); if (w.lines.length >= FMO.work.lines_most) return fmoNo("too_many"); w.lines.push({ ...l, name: l.name.trim() }); return { ok: true }; }
  /** Finished: its cost joins the vehicle's costs once and its codes are taken off. An unsafe fault from a check is cleared on its own page. */
  finish(by: string, id: string): MoRes { const w = this.work.find((x) => x.id === id); if (!this.boss(by)) return fmoNo("not_allowed"); if (!w || w.done) return fmoNo("state"); if (!w.lines.length) return fmoNo("no_lines"); const total = w.lines.reduce((n, l) => n + l.amount, 0); if (total > 0) { const r = this.M.addCost({ unit: w.unit, day: this.day(), kind: "repair", amount: total, currency: w.currency, ref: w.id, by }); if (!r.ok) return r; } w.done = { day: this.day(), by, total }; this.faults = this.faults.filter((f) => f.unit !== w.unit || !w.codes.includes(f.code)); return { ok: true }; }

  // ---- fuel card files ----
  /** Looks at the rows first. Each names its vehicle, its time, how much, what it cost and its own number. */
  lookCards(rows: readonly { unit: string; when: string; amount: number | null; cost: number | null; currency: string; ref: string }[]): { ok: FmoCard[]; bad: { row: number; why: string }[]; there: number } {
    const ok: FmoCard[] = [], bad: { row: number; why: string }[] = []; let there = 0; if (rows.length > FMO.cards_most) return { ok, bad: [{ row: 0, why: "too_many" }], there };
    rows.forEach((r, i) => { const u = this.M.units.find((x) => x.name.toLowerCase() === r.unit.trim().toLowerCase()), m = /^(\d{4}-\d\d-\d\d)(?:[ T](\d\d):(\d\d))?$/.exec(r.when.trim()), at = m ? Date.parse(`${m[1]}T${m[2] ?? "12"}:${m[3] ?? "00"}:00Z`) / 1000 : NaN, t = at - this.offset_s(), real = m && !Number.isNaN(at) && new Date(at * 1000).toISOString().slice(0, 10) === m[1], ref = r.ref.trim();
      const why = !u ? "no_unit" : !real || t > this.M.now() ? "day" : !fmoInt(r.amount) || r.amount === 0 || !fmoInt(r.cost) ? "amount" : !/^[A-Z]{3}$/.test(r.currency) ? "currency" : !ref ? "ref_missing" : ok.some((x) => x.ref === ref) ? "twice" : ""; if (why) { bad.push({ row: i + 1, why }); return; }
      if (this.M.costs.some((c) => c.kind === "fuel" && c.ref === ref)) { there++; return; } ok.push({ row: i + 1, unit: u!.id, t, amount: r.amount!, cost: r.cost!, currency: r.currency, ref }); });
    return { ok: ok.sort((a, b) => a.t - b.t || a.row - b.row), bad, there };
  }
  takeCards(by: string, look: ReturnType<LiveFleetMore["lookCards"]>): MoRes & { joined?: number; check?: number } {
    if (!this.boss(by)) return fmoNo("not_allowed"); if (look.bad.length) return fmoNo("rows"); let joined = 0, check = 0; for (const x of look.ok) { if (this.M.costs.some((c) => c.kind === "fuel" && c.ref === x.ref)) continue; const r = this.M.addFill({ unit: x.unit, amount: x.amount, cost: x.cost, currency: x.currency, full: false, by, ref: x.ref, t: x.t }); if (!r.ok) return fmoNo(r.why!); joined++; if (r.check?.length) check++; } return { ok: true, joined, check };
  }

  // ---- own rules with a warning ----
  private ruleOk(r: Omit<FmoRule, "id" | "on" | "by">): string {
    if (!r.name.trim()) return "name_missing"; if (!(FMO.rules.kinds as readonly string[]).includes(r.kind)) return "state"; const z = r.kind.startsWith("zone_"); if (z && !this.zones.some((x) => x.id === r.zone)) return "no_zone"; if (r.group && !this.groups.some((g) => g.id === r.group)) return "no_group";
    if (r.kind === "hours") return fmoInt(r.limit) && fmoInt(r.to) && r.limit < 1440 && r.to < 1440 && r.limit !== r.to ? "" : "amount"; return r.kind === "zone_enter" || r.kind === "zone_leave" || (fmoInt(r.limit) && r.limit > 0) ? "" : "amount";
  }
  private tripWarn(r: FmoRule, t: MoTrip): number | null {
    if (r.kind === "speed") return t.top_mms > r.limit ? t.top_mms : null; if (r.kind === "idle") return t.idle_s > r.limit ? t.idle_s : null; if (r.kind !== "hours") return null;
    const m = Math.floor((((t.start + this.offset_s()) % 86_400) + 86_400) % 86_400 / 60), inside = r.limit < r.to ? m >= r.limit && m < r.to : m >= r.limit || m < r.to; return inside ? null : m;
  }
  /** What a rule would say for trips and positions from a time on. */
  private find(r: FmoRule, from: number, kept: Record<string, readonly LocKept[]>): FmoWarn[] {
    const g = r.group ? this.groups.find((x) => x.id === r.group)?.units ?? [] : null, mine = (u: string): boolean => (!g || g.includes(u)) && !this.M.unit(u)?.away, out: FmoWarn[] = [];
    if (!r.zone) { for (const t of this.M.trips) if (mine(t.unit) && t.purpose !== "private" && !t.open && t.start >= from) { const v = this.tripWarn(r, t); if (v !== null) out.push({ rule: r.id, unit: t.unit, t: t.start, value: v }); } return out; }
    const z = this.zones.find((x) => x.id === r.zone); if (!z) return out; const what = r.kind === "zone_enter" ? "entered" : r.kind === "zone_leave" ? "left" : "stayed_too_long";
    for (const [u, all] of Object.entries(kept)) if (mine(u)) for (const m of locZoneMoves(this.open(u, all), z.zone, r.kind === "zone_stay" ? r.limit : null)) if (m.what === what && m.t >= from) out.push({ rule: r.id, unit: u, t: m.t, value: 0 }); return out;
  }
  /** How often a rule would have warned in the last 30 days; nothing is told to anybody. */
  tryRule(by: string, d: Omit<FmoRule, "id" | "on" | "by">, kept: Record<string, readonly LocKept[]> = {}): MoRes & { times?: FmoWarn[] } { if (!this.boss(by)) return fmoNo("not_allowed"); const why = this.ruleOk(d); if (why) return fmoNo(why); return { ok: true, times: this.find({ ...d, id: "", on: true, by }, this.M.now() - FMO.rules.try_days * 86_400, kept) }; }
  addRule(by: string, d: Omit<FmoRule, "id" | "on" | "by">): MoRes { if (!this.boss(by)) return fmoNo("not_allowed"); const why = this.ruleOk(d); if (why) return fmoNo(why); if (this.rules.length >= FMO.rules.most) return fmoNo("too_many"); const id = this.id("r"); this.rules.push({ ...d, name: d.name.trim(), id, on: true, by }); this.from.set(id, this.M.now()); return { ok: true, id }; }
  private from = new Map<string, number>();
  /** The labelled sample starts a rule earlier, so it has something to show. */
  since(id: string, t: number): void { this.from.set(id, t); }
  setRule(by: string, id: string, on: boolean): MoRes { const r = this.rules.find((x) => x.id === id); if (!this.boss(by)) return fmoNo("not_allowed"); if (!r) return fmoNo("state"); if (on && !r.on) this.from.set(id, this.M.now()); r.on = on; return { ok: true }; }
  /** New warnings since the rule was switched on; each is told once. */
  watch(kept: Record<string, readonly LocKept[]> = {}): FmoWarn[] { const out: FmoWarn[] = []; for (const r of this.rules) if (r.on) for (const w of this.find(r, this.from.get(r.id) ?? this.M.now(), kept)) if (!this.warned.some((x) => x.rule === w.rule && x.unit === w.unit && x.t === w.t)) { this.warned.push(w); out.push(w); } return out; }
}
