/** LynkProperty for shops, offices and warehouses (section 9B; rules in catalog/property.v1.json space): sharing a place's running
 *  costs, rent on sales, key dates and choices, even rent for the books, and values. On LiveProperty; whole numbers only. */
import { PROPERTY } from "./property.generated.js";
import { letAdd, letDayOk, letDays, letMonths, letRound } from "./propertylive.js";
import type { LetLease, LetRes, LiveProperty } from "./propertylive.js";

const LS = PROPERTY.space;
export interface LetLine { name: string; budget: number; actual: number | null; varies_bp: number }
export interface LetPool { id: string; place: string; name: string; from: string; to: string; by_area: boolean; fuller_bp: number; lines: LetLine[]; by: string; closed: { by: string; ok: string | null; rows: LetPart[]; landlord: number; total: number } | null }
export interface LetTakes { lease: string; pool: string; share_bp: number | null; base: number; cap: { last: number; bp: number } | null; handling_bp: number }
export interface LetPart { lease: string; days: number; cost: number; less_base: number; over_cap: number; handling: number; paid: number; due: number }
export interface LetSales { lease: string; from: string; to: string; amount: number; by: string; was: { amount: number; reason: string }[] }
export interface LetOnSales { lease: string; tiers: { over: number; bp: number }[]; natural: boolean }
export interface LetChoice { id: string; lease: string; kind: (typeof LS.options)[number]; unit: string | null; tell_from: string; tell_to: string; words: string; used: string | null }
export interface LetValue { place: string; day: string; amount: number; source: string }

const lsNo = (why: string): LetRes => ({ ok: false, why }), lsWhole = (n: number, min = 0): boolean => Number.isSafeInteger(n) && n >= min;

export class LiveSpace {
  pools: LetPool[] = []; takes: LetTakes[] = []; sales: LetSales[] = []; onSales: LetOnSales[] = []; choices: LetChoice[] = []; values: LetValue[] = [];
  private n = 0;
  constructor(public h: LiveProperty) {}

  // ---- running costs shared ----
  addPool(by: string, d: { place: string; name: string; from: string; to: string; by_area?: boolean; fuller_bp?: number; lines: { name: string; budget: number; varies_bp?: number }[] }): LetRes {
    if (!this.h.can(by, LS.set)) return lsNo("not_allowed"); if (!this.h.place(d.place) || !d.name.trim()) return lsNo("place"); if (!letDayOk(d.from) || !letDayOk(d.to) || d.to <= d.from) return lsNo("days");
    const f = d.fuller_bp ?? 0; if (!lsWhole(f) || f > 10_000 || !d.lines.length || d.lines.some((l) => !l.name.trim() || !lsWhole(l.budget) || !lsWhole(l.varies_bp ?? 0) || (l.varies_bp ?? 0) > 10_000)) return lsNo("amount");
    if (this.pools.some((p) => p.place === d.place && p.name === d.name.trim() && p.from <= d.to && p.to >= d.from)) return lsNo("same_name");
    const id = `s${++this.n}`; this.pools.push({ id, place: d.place, name: d.name.trim(), from: d.from, to: d.to, by_area: d.by_area ?? true, fuller_bp: f, lines: d.lines.map((l) => ({ name: l.name.trim(), budget: l.budget, actual: null, varies_bp: l.varies_bp ?? 0 })), by, closed: null }); return { ok: true, id };
  }
  join(by: string, t: LetTakes): LetRes {
    const p = this.pools.find((x) => x.id === t.pool), l = this.h.lease(t.lease); if (!this.h.can(by, LS.set)) return lsNo("not_allowed"); if (!p || p.closed || !l || this.h.unit(l.unit)!.place !== p.place) return lsNo("place");
    if ((t.share_bp !== null && (!lsWhole(t.share_bp, 1) || t.share_bp > 10_000)) || !lsWhole(t.base) || !lsWhole(t.handling_bp) || t.handling_bp > 10_000 || (t.cap && (!lsWhole(t.cap.last) || !lsWhole(t.cap.bp)))) return lsNo("amount");
    const rest = this.takes.filter((x) => x.pool === t.pool && x.lease !== t.lease); if (rest.reduce((n, x) => n + (x.share_bp ?? 0), t.share_bp ?? 0) > 10_000) return lsNo("over_100"); this.takes = [...this.takes.filter((x) => x.pool !== t.pool || x.lease !== t.lease), structuredClone(t)]; return { ok: true };
  }
  actual(by: string, pool: string, name: string, amount: number): LetRes { const p = this.pools.find((x) => x.id === pool), l = p?.lines.find((x) => x.name === name); if (!this.h.can(by, LS.set)) return lsNo("not_allowed"); if (!p || p.closed || !l) return lsNo("closed"); if (!lsWhole(amount)) return lsNo("amount"); l.actual = amount; return { ok: true }; }
  /** Days an agreement held its unit inside a pool's year. */
  private held(l: LetLease, p: LetPool): number { const e = this.h.ends(l), a = l.from > p.from ? l.from : p.from, b = e !== null && e < p.to ? e : p.to; return this.h.signedAll(l) && b >= a ? letDays(a, b) + 1 : 0; }
  /** How full the place was over the year, by area and days. */
  fullness(pool: string): number {
    const p = this.pools.find((x) => x.id === pool)!, year = letDays(p.from, p.to) + 1, units = this.h.units.filter((u) => u.place === p.place && !u.inside), all = units.reduce((n, u) => n + u.area, 0) * year; if (!all) return 0;
    return letRound(units.reduce((n, u) => n + this.h.leases.filter((l) => l.unit === u.id && l.ok).reduce((m, l) => m + BigInt(u.area) * BigInt(this.held(l, p)), 0n), 0n) * 10_000n, BigInt(all));
  }
  /** What each tenant's part of a year is, on the budget or on what was really spent. */
  parts(pool: string, on: "budget" | "actual"): { rows: LetPart[]; landlord: number; total: number } {
    const p = this.pools.find((x) => x.id === pool)!, year = letDays(p.from, p.to) + 1, full = this.fullness(pool), spent = (l: LetLine): number => (on === "budget" ? l.budget : l.actual ?? 0), total = p.lines.reduce((n, l) => n + spent(l), 0);
    // as if the place were fuller: only the part of a cost that follows how full it is
    const fuller = p.fuller_bp > full && full > 0 ? p.lines.reduce((n, l) => { const v = BigInt(spent(l)) * BigInt(l.varies_bp); return n + spent(l) - letRound(v, 10_000n) + letRound(v * BigInt(p.fuller_bp), 10_000n * BigInt(full)); }, 0) : total;
    const units = this.h.units.filter((u) => u.place === p.place && !u.inside), area = units.reduce((n, u) => n + u.area, 0); let left = total;
    const rows = this.takes.filter((t) => t.pool === pool).map((t) => {
      const l = this.h.lease(t.lease)!, days = this.held(l, p), u = this.h.unit(l.unit)!, [a, b] = t.share_bp !== null ? [t.share_bp, 10_000] : p.by_area ? [u.area, area] : [1, units.length];
      const cost = b ? Math.min(left, letRound(BigInt(fuller) * BigInt(a) * BigInt(days), BigInt(b) * BigInt(year))) : 0, base = Math.min(cost, letRound(BigInt(t.base) * BigInt(days), BigInt(year))), after = cost - base;
      const top = t.cap ? letRound(BigInt(t.cap.last) * BigInt(10_000 + t.cap.bp) * BigInt(days), 10_000n * BigInt(year)) : after, over = Math.max(0, after - top), pays = after - over; left -= pays;
      const handling = letRound(BigInt(pays) * BigInt(t.handling_bp), 10_000n), paid = this.h.bills.filter((x) => x.lease === t.lease && x.key.startsWith(`${t.lease}|service|${pool}:`)).reduce((n, x) => n + x.amount - x.off, 0);
      return { lease: t.lease, days, cost, less_base: base, over_cap: over, handling, paid: on === "budget" ? 0 : paid, due: pays + handling - (on === "budget" ? 0 : paid) };
    });
    return { rows, landlord: left, total };
  }
  /** One month's money on account, from the budget: twelve parts that add up exactly to each tenant's year. */
  onAccount(by: string, pool: string, month: number, due: string): LetRes & { made: string[] } {
    const p = this.pools.find((x) => x.id === pool), made: string[] = []; if (!this.h.can(by, LS.set)) return { ...lsNo("not_allowed"), made }; if (!p || p.closed) return { ...lsNo("closed"), made }; if (!Number.isInteger(month) || month < 1 || month > 12) return { ...lsNo("days"), made };
    for (const r of this.parts(pool, "budget").rows) { const part = Math.floor(r.due / 12) + (month <= r.due % 12 ? 1 : 0); if (part <= 0) continue; const x = this.h.charge(by, r.lease, { kind: "service", name: p.name, amount: part, due, ref: `${pool}:${month}` }); if (x.ok) made.push(x.id!); }
    return { ok: true, made };
  }
  /** Works out the year on what was really spent; someone else looks at it before anybody is asked to pay. */
  prepareYear(by: string, pool: string): LetRes { const p = this.pools.find((x) => x.id === pool); if (!this.h.can(by, LS.set)) return lsNo("not_allowed"); if (!p || p.closed?.ok) return lsNo("closed"); if (this.h.today() <= p.to) return lsNo("not_ended"); if (p.lines.some((l) => l.actual === null)) return lsNo("missing"); p.closed = { by, ok: null, ...this.parts(pool, "actual") }; return { ok: true }; }
  closeYear(by: string, pool: string, due: string): LetRes & { made: string[] } {
    const p = this.pools.find((x) => x.id === pool), made: string[] = [], c = p?.closed; if (!this.h.can(by, LS.approve)) return { ...lsNo("not_allowed"), made }; if (!p || !c || c.ok) return { ...lsNo("nothing_waiting"), made }; if (c.by === by) return { ...lsNo("own_work"), made }; if (!letDayOk(due)) return { ...lsNo("days"), made };
    if (JSON.stringify(this.parts(pool, "actual")) !== JSON.stringify({ rows: c.rows, landlord: c.landlord, total: c.total })) return { ...lsNo("changed"), made }; c.ok = by;
    for (const r of c.rows) { if (r.due > 0) { const x = this.h.charge(by, r.lease, { kind: "service", name: p.name, amount: r.due, due, ref: `${pool}:year` }); if (x.ok) made.push(x.id!); } else if (r.due < 0) this.h.takeOff(r.lease, `${r.lease}|service|${pool}:`, -r.due); }
    return { ok: true, made };
  }

  // ---- rent on sales ----
  setOnSales(by: string, d: LetOnSales): LetRes { if (!this.h.can(by, LS.set)) return lsNo("not_allowed"); if (!this.h.lease(d.lease)) return lsNo("place"); if (!d.tiers.length || d.tiers.some((t, i) => !lsWhole(t.over) || !lsWhole(t.bp, 1) || t.bp > 10_000 || (i > 0 && t.over <= d.tiers[i - 1]!.over)) || (d.natural && d.tiers.length !== 1)) return lsNo("amount"); this.onSales = [...this.onSales.filter((x) => x.lease !== d.lease), structuredClone(d)]; return { ok: true }; }
  /** Sales as the tenant says or their till counts; a second report for the same days needs a reason and keeps the first. */
  report(by: string, lease: string, from: string, to: string, amount: number, reason = ""): LetRes {
    const l = this.h.lease(lease); if (!l || !this.onSales.some((x) => x.lease === lease)) return lsNo("place"); if (!l.tenants.includes(by) && !this.h.can(by, LS.set)) return lsNo("not_allowed"); if (!lsWhole(amount)) return lsNo("amount"); if (!letDayOk(from) || !letDayOk(to) || to < from || from < l.from) return lsNo("days");
    const same = this.sales.find((s) => s.lease === lease && s.from === from && s.to === to); if (same) { if (!reason.trim()) return lsNo("reason"); same.was.push({ amount: same.amount, reason: reason.trim() }); same.amount = amount; same.by = by; return { ok: true }; }
    if (this.sales.some((s) => s.lease === lease && s.from <= to && s.to >= from)) return lsNo("same_days"); this.sales.push({ lease, from, to, amount, by, was: [] }); return { ok: true };
  }
  /** Days of a year nobody has reported yet. */
  unreported(lease: string, from: string, to: string): number { const got = this.sales.filter((s) => s.lease === lease && s.from >= from && s.to <= to).reduce((n, s) => n + letDays(s.from, s.to) + 1, 0); return letDays(from, to) + 1 - got; }
  /** Rent on sales for a year from a day: above each step only its own share, less what was already charged for that year. */
  yearSales(lease: string, from: string): { to: string; sales: number; steps: { over: number; bp: number; on: number; rent: number }[]; rent: number; charged: number; due: number; whole: boolean } {
    const d = this.onSales.find((x) => x.lease === lease)!, l = this.h.lease(lease)!, year = letAdd(letMonths(from, 12), -1), e = this.h.ends(l), to = e !== null && e < year ? e : year, all = letDays(from, year) + 1, days = letDays(from, to) + 1;
    const sales = this.sales.filter((s) => s.lease === lease && s.from >= from && s.to <= to).reduce((n, s) => n + s.amount, 0); let base = 0; for (let a = from; a <= to; ) { const p = this.h.period(l, a), b = p.to < to ? p.to : to; base += this.h.rentFor(l, a, b); a = letAdd(b, 1); }
    const overs = d.tiers.map((t) => (d.natural ? letRound(BigInt(base) * 10_000n, BigInt(t.bp)) : letRound(BigInt(t.over) * BigInt(days), BigInt(all))));
    const steps = d.tiers.map((t, i) => { const on = Math.max(0, Math.min(sales, overs[i + 1] ?? sales) - overs[i]!); return { over: overs[i]!, bp: t.bp, on, rent: letRound(BigInt(on) * BigInt(t.bp), 10_000n) }; });
    const rent = steps.reduce((n, s) => n + s.rent, 0), charged = this.h.bills.filter((b) => b.key.startsWith(`${lease}|turnover|${from}:`)).reduce((n, b) => n + b.amount - b.off, 0); return { to, sales, steps, rent, charged, due: rent - charged, whole: this.unreported(lease, from, to) === 0 };
  }
  chargeSales(by: string, lease: string, from: string, due: string): LetRes {
    const y = this.yearSales(lease, from); if (!this.h.can(by, LS.set)) return lsNo("not_allowed"); if (!y.due) return lsNo("nothing_waiting"); if (y.due < 0) { if (!y.whole) return lsNo("not_ended"); this.h.takeOff(lease, `${lease}|turnover|${from}:`, -y.due); return { ok: true }; }
    return this.h.charge(by, lease, { kind: "turnover", name: "turnover", amount: y.due, due, ref: `${from}:${this.h.bills.filter((b) => b.key.startsWith(`${lease}|turnover|${from}:`)).length + 1}` });
  }

  // ---- key dates and choices ----
  addChoice(by: string, d: Omit<LetChoice, "id" | "used">): LetRes { if (!this.h.can(by, LS.set)) return lsNo("not_allowed"); if (!this.h.lease(d.lease) || !(LS.options as readonly string[]).includes(d.kind) || !d.words.trim()) return lsNo("words"); if ((d.kind === "bigger" || d.kind === "first_refusal") && (!d.unit || !this.h.unit(d.unit))) return lsNo("unit"); if (!letDayOk(d.tell_from) || !letDayOk(d.tell_to) || d.tell_to < d.tell_from) return lsNo("days"); const id = `o${++this.n}`; this.choices.push({ ...d, id, used: null }); return { ok: true, id }; }
  use(id: string, tenant: string): LetRes { const c = this.choices.find((x) => x.id === id), day = this.h.today(); if (!c || !this.h.lease(c.lease)!.tenants.includes(tenant)) return lsNo("not_allowed"); if (c.used) return lsNo("already"); if (day < c.tell_from) return lsNo("too_soon"); if (day > c.tell_to) return lsNo("too_late"); c.used = day; return { ok: true }; }
  /** Whose first refusal stands on a unit on a day: they are asked before it is offered to anybody. */
  firstAsk(unit: string, day = this.h.today()): string[] { return this.choices.filter((c) => c.kind === "first_refusal" && c.unit === unit && !c.used && c.tell_from <= day && c.tell_to >= day && this.h.state(this.h.lease(c.lease)!, day) === "running").map((c) => c.lease); }
  /** Everything with a day ahead of it, the nearest first, and whether it is inside the days to warn. */
  dates(place: string, day = this.h.today()): { day: string; what: "ends" | "choice" | "rise" | "step"; lease: string; id: string | null; left: number; warn: boolean }[] {
    const out: { day: string; what: "ends" | "choice" | "rise" | "step"; lease: string; id: string | null }[] = [];
    for (const l of this.h.leases) { if (this.h.unit(l.unit)!.place !== place || !this.h.signedAll(l) || this.h.state(l, day) === "ended") continue; const e = this.h.ends(l); if (e) out.push({ day: e, what: "ends", lease: l.id, id: null }); for (const s of l.steps) out.push({ day: s.from, what: "step", lease: l.id, id: null }); for (const r of l.rises) if (r.ok) out.push({ day: r.from, what: "rise", lease: l.id, id: r.id }); for (const c of this.choices) if (c.lease === l.id && !c.used) out.push({ day: c.tell_to, what: "choice", lease: l.id, id: c.id }); }
    return out.filter((x) => x.day >= day).map((x) => ({ ...x, left: letDays(day, x.day), warn: letDays(day, x.day) <= LS.warn_days[0] })).sort((a, b) => a.day.localeCompare(b.day) || a.lease.localeCompare(b.lease));
  }

  // ---- for the books and the owners ----
  /** The same rent in every period of a fixed agreement, for the books: free months and steps are spread. It adds up exactly. */
  even(lease: string): { from: string; to: string; billed: number; even: number; ahead: number }[] {
    const l = this.h.lease(lease)!, end = this.h.ends(l); if (end === null) return []; const rows: { from: string; to: string; billed: number; days: number }[] = [];
    for (let d = l.from; d <= end; ) { const p = this.h.period(l, d), to = p.to < end ? p.to : end; rows.push({ from: d, to, billed: this.h.rentFor(l, d, to), days: letDays(d, to) + 1 }); d = letAdd(to, 1); }
    const total = rows.reduce((n, r) => n + BigInt(r.billed), 0n), days = BigInt(rows.reduce((n, r) => n + r.days, 0)); let seen = 0, put = 0, ahead = 0;
    return rows.map((r) => { seen += r.days; const upTo = letRound(total * BigInt(seen), days), even = upTo - put; put = upTo; ahead += even - r.billed; return { from: r.from, to: r.to, billed: r.billed, even, ahead }; });
  }
  value(by: string, place: string, day: string, amount: number, source: string): LetRes { if (!this.h.can(by, LS.set)) return lsNo("not_allowed"); if (!this.h.place(place)) return lsNo("place"); if (!lsWhole(amount, 1) || !source.trim()) return lsNo("source"); if (!letDayOk(day)) return lsNo("days"); this.values.push({ place, day, amount, source: source.trim() }); return { ok: true }; }
  /** A year's rent at today's rents against the newest value, and how much of the place is let. Null where there is no value. */
  figures(place: string, day = this.h.today()): { year_rent: number; yield_bp: number | null; let_bp: number; ends_within_year_bp: number } {
    const per = { week: [365, 7], month: [12, 1], quarter: [4, 1], year: [1, 1] } as const, units = this.h.units.filter((u) => u.place === place && !u.inside), area = units.reduce((n, u) => n + u.area, 0);
    const on = this.h.leases.filter((l) => this.h.unit(l.unit)!.place === place && this.h.state(l, day) === "running"), rent = (l: LetLease): number => letRound(BigInt(this.h.rentOn(l, day)) * BigInt(per[l.every][0]), BigInt(per[l.every][1])), year = on.reduce((n, l) => n + rent(l), 0);
    const v = this.values.filter((x) => x.place === place && x.day <= day).sort((a, b) => a.day.localeCompare(b.day)).at(-1), soon = on.filter((l) => { const e = this.h.ends(l); return e !== null && e < letMonths(day, 12); }).reduce((n, l) => n + rent(l), 0), bp = (a: number, b: number): number => (b ? letRound(BigInt(a) * 10_000n, BigInt(b)) : 0);
    return { year_rent: year, yield_bp: v ? bp(year, v.amount) : null, let_bp: bp(units.filter((u) => this.h.status(u.id, day) === "let").reduce((n, u) => n + u.area, 0), area), ends_within_year_bp: bp(soon, year) };
  }
}
