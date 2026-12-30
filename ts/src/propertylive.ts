/** LynkProperty's records and money (build section 9B; blueprint 69.6; rules in catalog/property.v1.json): places, units and their
 *  owners, applying, agreements, rent, what is owed, deposits and what each owner gets. It works on its own: signing (LynkFiles),
 *  invoices (LynkInv), checks (LynkCheck) and payments are doors handed in. Whole minor units and whole days only. */
import { PROPERTY } from "./property.generated.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const LR = PROPERTY;
export type LetRole = (typeof LR.roles)[number];
export type LetEvery = keyof typeof LR.lease.every;
export type LetKind = (typeof LR.rent.kinds)[number];
export type LetWay = (typeof LR.rent.ways)[number];
export interface LetRes { ok: boolean; why?: string; id?: string }
export interface LetStaff { id: string; name: string; role: LetRole }
export interface LetShare { owner: string; bp: number }
export interface LetPlace { id: string; name: string; kind: (typeof LR.places.kinds)[number]; currency: string; country: string; shares: { from: string; list: LetShare[] }[]; fee_bp: number; keep: number; cost_limit: number }
export interface LetUnit { id: string; place: string; name: string; kind: (typeof LR.places.unit_kinds)[number]; area: number; inside: string | null; off: { from: string; to: string | null; reason: (typeof LR.places.off_reasons)[number] }[] }
export interface LetExtra { kind: LetKind; name: string; amount: number }
export interface LetTerms {
  unit: string; tenants: string[]; kind: (typeof LR.lease.kinds)[number]; from: string; to: string | null; rent: number; every: LetEvery; align: "start" | "calendar"; due_in: number;
  extras: LetExtra[]; steps: { from: string; rent: number }[]; free: { from: string; to: string; bp: number }[]; deposit: number; notice_days: number;
  rise: { kinds: (typeof LR.lease.rises)[number][]; told_days: number; months_between: number; cap_bp: number | null } | null; late: { after_days: number; amount: number | null; bp: number | null } | null; words: string;
}
export interface LetPage { from: string; rent: number | null; to: string | null; words: string; by: string; ok: string | null; signed: Record<string, string> }
export interface LetRise { id: string; from: string; rent: number; kind: (typeof LR.lease.rises)[number]; source: string; by: string; ok: string | null; told: string | null }
export interface LetLease extends LetTerms { id: string; by: string; ok: string | null; signed: Record<string, string>; rises: LetRise[]; pages: LetPage[]; notice: { by: "tenant" | "landlord"; day: string; last: string } | null }
export interface LetBill { id: string; key: string; lease: string; kind: LetKind; name: string; from: string; to: string; due: string; amount: number; off: number }
export interface LetPay { id: string; lease: string; amount: number; way: LetWay; state: "sent" | "confirmed" | "failed"; day: string; by: string; bill: string | null; put: { bill: string; amount: number; day: string }[] }
export interface LetLess { reason: (typeof LR.deposit.reasons)[number]; amount: number; was: string; is: string; by: string; ok: string | null; says: "agree" | "disagree" | null; settled: boolean }
export interface LetDeposit { lease: string; amount: number; held: (typeof LR.deposit.held)[number]; ref: string; day: string; less: LetLess[]; back: { amount: number; day: string }[] }
export interface LetCost { id: string; place: string; unit: string | null; kind: (typeof LR.owners.costs)[number]; what: string; amount: number; day: string; by: string; ok: string | null; rebill: string | null }
/** Money an owner is asked to put in, for example before a big repair. */
export interface LetPutIn { id: string; place: string; owner: string; amount: number; why: string; due: string; by: string; ok: string | null; state: "prepared" | "asked" | "sent" | "confirmed"; day: string | null }
export interface LetPayout { id: string; place: string; owner: string; amount: number; by: string; ok: string | null; state: "prepared" | "sent" | "confirmed" | "failed"; day: string | null }
export interface LetApply { id: string; unit: string; person: string; day: string; gave: Record<string, string>; screening: { state: "asked" | "answered"; answer: string; why: string } | null; state: "open" | "taken" | "refused" | "withdrawn"; reason: string; by: string | null; second: { asked: string; by: string | null } | null }

const letNo = (why: string): LetRes => ({ ok: false, why }), LET_DAY = 86_400_000;
export const letMs = (d: string): number => Date.parse(`${d}T00:00:00Z`);
export const letDayOk = (d: string): boolean => /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(letMs(d)) && new Date(letMs(d)).toISOString().slice(0, 10) === d;
export const letAdd = (d: string, n: number): string => new Date(letMs(d) + n * LET_DAY).toISOString().slice(0, 10);
export const letDays = (a: string, b: string): number => Math.round((letMs(b) - letMs(a)) / LET_DAY);
/** The same day some months on; the last day of a shorter month when it has no such day. */
export function letMonths(d: string, n: number): string {
  const [y, m, day] = d.split("-").map(Number) as [number, number, number], at = y * 12 + (m - 1) + n, ny = Math.floor(at / 12), nm = at - ny * 12;
  return `${String(ny).padStart(4, "0")}-${String(nm + 1).padStart(2, "0")}-${String(Math.min(day, new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate())).padStart(2, "0")}`;
}
/** Half away from zero, once. */
export function letRound(num: bigint, den: bigint): number { const neg = num < 0n, a = neg ? -num : num; const q = (a * 2n + den) / (den * 2n); return Number(neg ? -q : q); }
/** An amount shared out in whole basis points that add up to 100 percent; what does not divide goes to the largest remainders. */
export function letShare(amount: number, list: readonly LetShare[]): { owner: string; amount: number }[] {
  const sign = amount < 0 ? -1 : 1, a = BigInt(Math.abs(amount)), rows = list.map((s, i) => { const x = a * BigInt(s.bp); return { i, owner: s.owner, amount: Number(x / 10_000n), left: Number(x % 10_000n) }; });
  let more = Math.abs(amount) - rows.reduce((n, r) => n + r.amount, 0);
  for (const r of [...rows].sort((x, y) => y.left - x.left || x.i - y.i)) { if (more-- <= 0) break; r.amount++; }
  return rows.map((r) => ({ owner: r.owner, amount: r.amount === 0 ? 0 : sign * r.amount }));
}
const letWhole = (n: number, min = 1): boolean => Number.isSafeInteger(n) && n >= min;
const letHas = (l: readonly string[], x: string): boolean => l.includes(x);

/** The country's own rule for late fees, confirmed by its lawyer; unknown means none is charged. */
export type LetLateRule = (country: string) => { max_bp: number } | null;

export class LiveProperty {
  places: LetPlace[] = []; units: LetUnit[] = []; leases: LetLease[] = []; bills: LetBill[] = []; pays: LetPay[] = []; deposits: LetDeposit[] = [];
  costs: LetCost[] = []; payouts: LetPayout[] = []; putins: LetPutIn[] = []; asks: Record<string, string[]> = {}; applied: LetApply[] = [];
  plans: { id: string; lease: string; from: string; parts: { due: string; amount: number }[]; by: string }[] = [];
  letGo: { bill: string; reason: string; by: string; ok: string | null }[] = [];
  private n = 0;
  constructor(public staff: LetStaff[], public today: () => string, public late: LetLateRule = () => null) {}
  private next(p: string): string { return `${p}${++this.n}`; }
  can(by: string, roles: readonly string[]): boolean { const s = this.staff.find((x) => x.id === by); return !!s && roles.includes(s.role); }
  place(id: string): LetPlace | undefined { return this.places.find((p) => p.id === id); }
  unit(id: string): LetUnit | undefined { return this.units.find((u) => u.id === id); }
  lease(id: string): LetLease | undefined { return this.leases.find((l) => l.id === id); }
  placeOf(l: LetLease): LetPlace { return this.place(this.unit(l.unit)!.place)!; }

  // ---- places, units and owners ----
  addPlace(by: string, d: { name: string; kind: LetPlace["kind"]; currency: string; country: string; owners: LetShare[]; from: string; fee_bp?: number; keep?: number; cost_limit?: number }): LetRes {
    if (!this.can(by, LR.places.set)) return letNo("not_allowed");
    if (!d.name.trim() || !letHas(LR.places.kinds, d.kind)) return letNo("name");
    if (!/^[A-Z]{3}$/.test(d.currency) || !/^[A-Z]{2}$/.test(d.country)) return letNo("currency");
    if (!letDayOk(d.from)) return letNo("days");
    const bad = this.sharesBad(d.owners); if (bad) return letNo(bad);
    const fee = d.fee_bp ?? 0, keep = d.keep ?? 0, limit = d.cost_limit ?? 0;
    if (!letWhole(fee, 0) || fee > 10_000 || !letWhole(keep, 0) || !letWhole(limit, 0)) return letNo("amount");
    const id = this.next("p"); this.places.push({ id, name: d.name.trim(), kind: d.kind, currency: d.currency, country: d.country, shares: [{ from: d.from, list: structuredClone(d.owners) }], fee_bp: fee, keep, cost_limit: limit }); return { ok: true, id };
  }
  private sharesBad(l: readonly LetShare[]): string | null {
    if (!l.length || l.some((s) => !s.owner.trim() || !letWhole(s.bp)) || new Set(l.map((s) => s.owner)).size !== l.length) return "owners";
    return l.reduce((n, s) => n + s.bp, 0) === 10_000 ? null : "not_100";
  }
  /** New shares from a day on. An earlier share stays as it was, and money of days before keeps its own shares. */
  setShares(by: string, place: string, from: string, list: LetShare[]): LetRes {
    const p = this.place(place); if (!this.can(by, LR.places.holders)) return letNo("not_allowed"); if (!p) return letNo("place"); if (!letDayOk(from) || from <= p.shares.at(-1)!.from) return letNo("days");
    if (this.payouts.some((x) => x.place === place && x.day !== null && x.day >= from)) return letNo("already_paid_out");
    const bad = this.sharesBad(list); if (bad) return letNo(bad); p.shares.push({ from, list: structuredClone(list) }); return { ok: true };
  }
  sharesOn(p: LetPlace, day: string): readonly LetShare[] { return ([...p.shares].reverse().find((s) => s.from <= day) ?? p.shares[0]!).list; }
  addUnit(by: string, d: { place: string; name: string; kind: LetUnit["kind"]; area?: number; inside?: string }): LetRes {
    if (!this.can(by, LR.places.set)) return letNo("not_allowed");
    const p = this.place(d.place), up = d.inside ? this.unit(d.inside) : undefined;
    if (!p) return letNo("place"); if (!d.name.trim() || !letHas(LR.places.unit_kinds, d.kind)) return letNo("name");
    if (this.units.some((u) => u.place === d.place && u.name === d.name.trim())) return letNo("same_name");
    if (d.inside && (!up || up.place !== d.place || up.inside || !letHas(LR.places.shared, d.kind))) return letNo("inside");
    if (d.area !== undefined && !letWhole(d.area, 0)) return letNo("amount");
    const id = this.next("u"); this.units.push({ id, place: d.place, name: d.name.trim(), kind: d.kind, area: d.area ?? 0, inside: d.inside ?? null, off: [] }); return { ok: true, id };
  }
  offUse(by: string, unit: string, reason: LetUnit["off"][number]["reason"], from: string, to: string | null = null): LetRes {
    const u = this.unit(unit); if (!this.can(by, LR.places.off)) return letNo("not_allowed"); if (!u) return letNo("unit"); if (!letHas(LR.places.off_reasons, reason)) return letNo("reason");
    if (!letDayOk(from) || (to !== null && (!letDayOk(to) || to < from))) return letNo("days");
    if (this.holding(unit, from, to).length) return letNo("let"); u.off.push({ from, to, reason }); return { ok: true };
  }
  backInUse(by: string, unit: string, day: string): LetRes { const o = this.unit(unit)?.off.find((x) => x.from <= day && (x.to === null || x.to >= day)); if (!this.can(by, LR.places.off)) return letNo("not_allowed"); if (!o || !letDayOk(day)) return letNo("in_use"); o.to = letAdd(day, -1); return { ok: true }; }

  // ---- agreements ----
  /** The last day an agreement holds the unit; null when it goes on. */
  ends(l: LetLease): string | null { const pages = l.pages.filter((p) => this.pageDone(l, p) && p.to !== null), to = pages.length ? pages.at(-1)!.to : l.to; return l.notice && (to === null || l.notice.last < to) ? l.notice.last : to; }
  private pageDone(l: LetLease, p: LetPage): boolean { return !!p.ok && l.tenants.every((t) => p.signed[t]); }
  signedAll(l: LetLease): boolean { return !!l.ok && l.tenants.every((t) => !!l.signed[t]); }
  state(l: LetLease, day = this.today()): (typeof LR.lease.states)[number] { if (!l.ok) return "draft"; if (!this.signedAll(l) || day < l.from) return "agreed"; const e = this.ends(l); return e !== null && day > e ? "ended" : "running"; }
  /** Agreements that hold this unit, what it stands in, or what is inside it, on any of these days. */
  holding(unit: string, from: string, to: string | null, not = ""): LetLease[] {
    const u = this.unit(unit), near = new Set([unit, ...(u?.inside ? [u.inside] : []), ...this.units.filter((x) => x.inside === unit).map((x) => x.id)]);
    return this.leases.filter((l) => l.id !== not && l.ok && near.has(l.unit) && (to === null || l.from <= to) && (this.ends(l) === null || this.ends(l)! >= from));
  }
  private termsBad(d: LetTerms): string | null {
    if (!this.unit(d.unit)) return "unit"; if (!d.tenants.length || new Set(d.tenants).size !== d.tenants.length || d.tenants.some((t) => !t.trim())) return "tenants";
    if (!letHas(LR.lease.kinds, d.kind) || !(d.every in LR.lease.every)) return "kind"; if (!letDayOk(d.from) || (d.to !== null && (!letDayOk(d.to) || d.to < d.from))) return "days";
    if (!letWhole(d.rent, 0) || !letWhole(d.deposit, 0) || d.extras.some((x) => !letWhole(x.amount) || !x.name.trim() || !letHas(LR.rent.kinds, x.kind) || x.kind === "rent" || x.kind === "late")) return "amount";
    if (!letWhole(d.due_in, 0) || d.due_in > LR.lease.due_days[1] || !letWhole(d.notice_days, 0)) return "due";
    if (d.steps.some((s, i) => !letDayOk(s.from) || s.from <= d.from || !letWhole(s.rent, 0) || (i > 0 && s.from <= d.steps[i - 1]!.from))) return "steps";
    if (d.free.some((f) => !letDayOk(f.from) || !letDayOk(f.to) || f.to < f.from || !letWhole(f.bp) || f.bp > 10_000)) return "free";
    if (d.late && ((d.late.amount === null) === (d.late.bp === null) || !letWhole(d.late.after_days, 0) || !letWhole(d.late.amount ?? d.late.bp ?? 0))) return "late";
    return null;
  }
  write(by: string, d: LetTerms): LetRes {
    if (!this.can(by, LR.lease.set)) return letNo("not_allowed"); const bad = this.termsBad(d); if (bad) return letNo(bad); if (this.clash(d.unit, d.from, d.to)) return letNo("taken");
    const id = this.next("l"); this.leases.push({ ...structuredClone(d), id, by, ok: null, signed: {}, rises: [], pages: [], notice: null }); return { ok: true, id };
  }
  private clash(unit: string, from: string, to: string | null, not = ""): boolean { return this.holding(unit, from, to, not).length > 0 || this.unit(unit)!.off.some((o) => (to === null || o.from <= to) && (o.to === null || o.to >= from)); }
  /** What a tenant signs: a fingerprint of every word and figure of the agreement. */
  hash(l: LetLease): string { const { unit, tenants, kind, from, to, rent, every, align, due_in, extras, steps, free, deposit, notice_days, rise, late, words } = l; return shaHex(sha256(shaUtf8(JSON.stringify([unit, tenants, kind, from, to, rent, every, align, due_in, extras, steps, free, deposit, notice_days, rise, late, words])))); }
  agree(id: string, by: string): LetRes { const l = this.lease(id); if (!this.can(by, LR.lease.approve)) return letNo("not_allowed"); if (!l || l.ok) return letNo("nothing_waiting"); if (l.by === by) return letNo("own_work"); if (this.clash(l.unit, l.from, l.to, l.id)) return letNo("taken"); l.ok = by; return { ok: true }; }
  sign(id: string, tenant: string, seen: string): LetRes { const l = this.lease(id); if (!l || !l.ok) return letNo("nothing_waiting"); if (!l.tenants.includes(tenant)) return letNo("not_allowed"); if (seen !== this.hash(l)) return letNo("changed"); l.signed[tenant] = this.today(); return { ok: true }; }
  /** Taken back before everybody signed; the unit is free again. */
  drop(id: string, by: string): LetRes { const l = this.lease(id); if (!this.can(by, LR.lease.approve)) return letNo("not_allowed"); if (!l || this.signedAll(l)) return letNo("signed"); this.leases = this.leases.filter((x) => x !== l); return { ok: true }; }
  /** A change to a signed agreement: a new page with a new last day, a new rent, or both, signed like the first one. */
  addPage(by: string, id: string, d: { from: string; rent?: number; to?: string; words: string }): LetRes {
    const l = this.lease(id); if (!this.can(by, LR.lease.set)) return letNo("not_allowed"); if (!l || !this.signedAll(l)) return letNo("not_signed");
    if (!d.words.trim() || (d.rent === undefined && d.to === undefined)) return letNo("words"); if (d.rent !== undefined && !letWhole(d.rent, 0)) return letNo("amount");
    if (!letDayOk(d.from) || d.from < l.from || (d.to !== undefined && (!letDayOk(d.to) || d.to < d.from))) return letNo("days"); if (l.pages.some((p) => !this.pageDone(l, p))) return letNo("one_at_a_time");
    if (d.rent !== undefined && this.bills.some((b) => b.lease === id && b.kind === "rent" && b.to >= d.from)) return letNo("already_billed");
    if (d.to !== undefined && this.clash(l.unit, d.from, d.to, id)) return letNo("taken");
    l.pages.push({ from: d.from, rent: d.rent ?? null, to: d.to ?? null, words: d.words.trim(), by, ok: null, signed: {} }); return { ok: true, id: String(l.pages.length - 1) };
  }
  pageHash(l: LetLease, at: number): string { const p = l.pages[at]!; return shaHex(sha256(shaUtf8(JSON.stringify([this.hash(l), at, p.from, p.rent, p.to, p.words])))); }
  agreePage(id: string, at: number, by: string): LetRes { const p = this.lease(id)?.pages[at]; if (!this.can(by, LR.lease.approve)) return letNo("not_allowed"); if (!p || p.ok) return letNo("nothing_waiting"); if (p.by === by) return letNo("own_work"); p.ok = by; return { ok: true }; }
  signPage(id: string, at: number, tenant: string, seen: string): LetRes { const l = this.lease(id), p = l?.pages[at]; if (!l || !p?.ok) return letNo("nothing_waiting"); if (!l.tenants.includes(tenant)) return letNo("not_allowed"); if (seen !== this.pageHash(l, at)) return letNo("changed"); p.signed[tenant] = this.today(); return { ok: true }; }

  /** A rent rise by the agreement's own words. An index rise is worked from two typed figures and their source. */
  prepareRise(by: string, id: string, d: { from: string; kind: LetRise["kind"]; amount?: number; bp?: number; index?: { was: number; is: number; source: string } }): LetRes {
    const l = this.lease(id); if (!this.can(by, LR.lease.set)) return letNo("not_allowed"); if (!l || !this.signedAll(l)) return letNo("not_signed");
    if (!l.rise || !l.rise.kinds.includes(d.kind)) return letNo("not_in_agreement"); if (!letDayOk(d.from) || d.from <= l.from) return letNo("days");
    const before = [l.from, ...l.rises.filter((r) => r.ok).map((r) => r.from)].sort().at(-1)!; if (d.from < letMonths(before, l.rise.months_between)) return letNo("too_soon");
    if (l.rises.some((r) => !r.ok || r.from >= d.from)) return letNo("one_at_a_time");
    if (this.bills.some((b) => b.lease === id && b.kind === "rent" && b.to >= d.from)) return letNo("already_billed");
    const now = this.rentOn(l, d.from); let rent: number, source = "";
    if (d.kind === "amount") { if (!letWhole(d.amount ?? 0)) return letNo("amount"); rent = now + d.amount!; }
    else if (d.kind === "percent") { if (!letWhole(d.bp ?? 0)) return letNo("amount"); rent = letRound(BigInt(now) * BigInt(10_000 + d.bp!), 10_000n); }
    else { const x = d.index; if (!x || !letWhole(x.was) || !letWhole(x.is) || !x.source.trim()) return letNo("source"); if (x.is <= x.was) return letNo("no_rise"); rent = letRound(BigInt(now) * BigInt(x.is), BigInt(x.was)); source = x.source.trim(); }
    if (l.rise.cap_bp !== null) rent = Math.min(rent, letRound(BigInt(now) * BigInt(10_000 + l.rise.cap_bp), 10_000n));
    const rid = this.next("r"); l.rises.push({ id: rid, from: d.from, rent, kind: d.kind, source, by, ok: null, told: null }); return { ok: true, id: rid };
  }
  /** Approved by someone else and told on that day; it counts only when that is early enough. */
  approveRise(id: string, rise: string, by: string): LetRes {
    const l = this.lease(id), r = l?.rises.find((x) => x.id === rise); if (!this.can(by, LR.lease.approve)) return letNo("not_allowed"); if (!l || !r || r.ok) return letNo("nothing_waiting"); if (r.by === by) return letNo("own_work");
    if (letDays(this.today(), r.from) < l.rise!.told_days) return letNo("told_too_late"); r.ok = by; r.told = this.today(); return { ok: true };
  }
  dropRise(id: string, rise: string, by: string): LetRes { const l = this.lease(id), r = l?.rises.find((x) => x.id === rise); if (!this.can(by, LR.lease.set)) return letNo("not_allowed"); if (!l || !r || r.ok) return letNo("nothing_waiting"); l.rises = l.rises.filter((x) => x !== r); return { ok: true }; }
  /** Written down only: whoever gives notice does it under their own law. What was billed after the last day is taken off. */
  notice(id: string, side: "tenant" | "landlord", by: string, day: string, last: string): LetRes {
    const l = this.lease(id); if (!l || this.state(l, day) === "ended" || !this.signedAll(l)) return letNo("not_signed"); if (side === "tenant" ? !l.tenants.includes(by) && !this.can(by, LR.lease.set) : !this.can(by, LR.lease.approve)) return letNo("not_allowed");
    if (l.notice) return letNo("already"); if (!letDayOk(day) || !letDayOk(last) || letDays(day, last) < l.notice_days) return letNo("notice_days"); const e = this.ends(l); if (e !== null && last > e) return letNo("days");
    l.notice = { by: side, day, last };
    for (const b of this.bills.filter((x) => x.lease === id && x.to > last && letHas(["rent", ...l.extras.map((e2) => e2.kind)], x.kind))) b.off = b.amount - (b.from > last ? 0 : b.kind === "rent" ? this.rentFor(l, b.from, last) : this.extraFor(l, l.extras.find((x) => x.kind === b.kind && x.name === b.name)!, b.from, last));
    this.replace(l); return { ok: true };
  }

  // ---- rent ----
  rentOn(l: LetLease, day: string): number {
    const at = [{ from: l.from, rent: l.rent }, ...l.steps, ...l.pages.filter((p) => p.rent !== null && this.pageDone(l, p)).map((p) => ({ from: p.from, rent: p.rent! })), ...l.rises.filter((r) => r.ok)].filter((x) => x.from <= day);
    return at.reduce((a, b) => (b.from >= a.from ? b : a)).rent;
  }
  /** The whole period a day is in: its first and last day. */
  period(l: LetLease, day: string): { from: string; to: string } {
    if (l.every === "week") { const k = Math.floor(letDays(l.from, day) / 7); return { from: letAdd(l.from, k * 7), to: letAdd(l.from, k * 7 + 6) }; }
    const m = LR.lease.every[l.every], base = l.align === "calendar" ? `${l.from.slice(0, 4)}-${String(Math.floor((Number(l.from.slice(5, 7)) - 1) / m) * m + 1).padStart(2, "0")}-01` : l.from; let k = 0;
    while (letMonths(base, (k + 1) * m) <= day) k++; return { from: letMonths(base, k * m), to: letAdd(letMonths(base, (k + 1) * m), -1) };
  }
  /** Rent from one day to another inside one period: every day at that day's rent, free days left out, rounded once at the end. */
  rentFor(l: LetLease, from: string, to: string): number {
    const p = this.period(l, from), all = BigInt(letDays(p.from, p.to) + 1); let sum = 0n;
    for (let d = from; d <= to; d = letAdd(d, 1)) sum += BigInt(this.rentOn(l, d)) * BigInt(10_000 - (l.free.find((f) => f.from <= d && f.to >= d)?.bp ?? 0));
    return letRound(sum, all * 10_000n);
  }
  extraFor(l: LetLease, x: LetExtra, from: string, to: string): number { const p = this.period(l, from); return letRound(BigInt(x.amount) * BigInt(letDays(from, to) + 1), BigInt(letDays(p.from, p.to) + 1)); }
  /** Bills every period that has begun by a day, once each, for every running agreement. */
  billAll(by: string, upTo = this.today()): LetRes & { made: string[] } {
    const made: string[] = []; if (!this.can(by, LR.rent.set)) return { ...letNo("not_allowed"), made }; if (!letDayOk(upTo)) return { ...letNo("days"), made };
    for (const l of this.leases) {
      if (!this.signedAll(l)) continue; const end = this.ends(l);
      for (let d = l.from; d <= upTo && (end === null || d <= end); ) {
        const p = this.period(l, d), to = end !== null && end < p.to ? end : p.to, rent = this.rentFor(l, d, to), due = letAdd(d, l.due_in);
        for (const [kind, name, amount] of [["rent", "", rent] as const, ...l.extras.map((x) => [x.kind, x.name, this.extraFor(l, x, d, to)] as const)]) { const key = `${l.id}|${kind}|${name}|${d}`; if (amount > 0 && !this.bills.some((b) => b.key === key)) made.push(this.put(l.id, kind, name, d, to, due, amount, key)); }
        d = letAdd(p.to, 1);
      }
      this.settle(l.id);
    }
    return { ok: true, made };
  }
  private put(lease: string, kind: LetKind, name: string, from: string, to: string, due: string, amount: number, key: string): string { const id = this.next("b"); this.bills.push({ id, key, lease, kind, name, from, to, due, amount, off: 0 }); return id; }
  /** One more thing to pay, such as water read from a meter. The reference keeps the same thing from being charged twice. */
  charge(by: string, lease: string, d: { kind: LetKind; name: string; amount: number; due: string; ref: string }): LetRes {
    const l = this.lease(lease); if (!this.can(by, LR.rent.set)) return letNo("not_allowed"); if (!l || !this.signedAll(l)) return letNo("not_signed"); if (!letHas(LR.rent.kinds, d.kind) || d.kind === "rent" || d.kind === "late" || !d.name.trim() || !d.ref.trim()) return letNo("name");
    if (!letWhole(d.amount)) return letNo("amount"); if (!letDayOk(d.due)) return letNo("days"); const key = `${lease}|${d.kind}|${d.ref.trim()}`; if (this.bills.some((b) => b.key === key)) return letNo("already_billed");
    const id = this.put(lease, d.kind, d.name.trim(), this.today(), this.today(), d.due, d.amount, key); this.settle(lease); return { ok: true, id };
  }
  paidOn(bill: string): number { return this.pays.filter((p) => p.state === "confirmed").reduce((n, p) => n + p.put.filter((x) => x.bill === bill).reduce((m, x) => m + x.amount, 0), 0); }
  open(b: LetBill): number { return b.amount - b.off - this.paidOn(b.id); }
  owed(lease: string, day = this.today()): number { return this.bills.filter((b) => b.lease === lease && b.due <= day).reduce((n, b) => n + this.open(b), 0); }
  /** What was paid and is not yet used: the tenant's own money. */
  credit(lease: string): number { return this.pays.filter((p) => p.lease === lease && p.state === "confirmed").reduce((n, p) => n + p.amount - p.put.reduce((m, x) => m + x.amount, 0), 0); }
  pay(by: string, lease: string, amount: number, way: LetWay, bill: string | null = null): LetRes {
    const l = this.lease(lease); if (!l) return letNo("not_signed"); if (!letHas(LR.rent.ways, way) || !letWhole(amount)) return letNo("amount"); if (way === "cash" ? !this.can(by, LR.rent.take) : !l.tenants.includes(by) && !this.can(by, LR.rent.set)) return letNo("not_allowed");
    if (bill !== null && !this.bills.some((b) => b.id === bill && b.lease === lease && this.open(b) > 0)) return letNo("bill");
    const id = this.next("y"); this.pays.push({ id, lease, amount, way, state: way === "cash" ? "confirmed" : "sent", day: this.today(), by, bill, put: [] }); if (way === "cash") this.settle(lease); return { ok: true, id };
  }
  /** The provider's answer, written by the cloud alone. The same answer again changes nothing. */
  answer(id: string, paid: boolean, day = this.today()): LetRes { const p = this.pays.find((x) => x.id === id); if (!p || p.way === "cash") return letNo("bill"); if (p.state !== "sent") return { ok: true }; p.state = paid ? "confirmed" : "failed"; p.day = day; if (paid) this.settle(p.lease); return { ok: true }; }
  private settle(lease: string): void {
    for (const p of this.pays.filter((x) => x.lease === lease && x.state === "confirmed")) {
      let left = p.amount - p.put.reduce((n, x) => n + x.amount, 0); if (left <= 0) continue;
      for (const b of this.bills.filter((x) => x.lease === lease).sort((a, c) => Number(c.id === p.bill) - Number(a.id === p.bill) || a.due.localeCompare(c.due) || Number(a.id.slice(1)) - Number(c.id.slice(1)))) { const a = Math.min(left, this.open(b)); if (a > 0) { p.put.push({ bill: b.id, amount: a, day: this.today() }); left -= a; } if (!left) break; }
    }
  }
  /** After something was taken off a bill: money that now covers nothing goes back, on that day, to the tenant's credit and on to the next bill. */
  private replace(l: LetLease): void {
    for (const b of this.bills.filter((x) => x.lease === l.id)) {
      let over = -this.open(b);
      for (const p of [...this.pays].reverse()) { const t = Math.min(over, p.put.filter((y) => y.bill === b.id).reduce((n, y) => n + y.amount, 0)); if (t > 0) { p.put.push({ bill: b.id, amount: -t, day: this.today() }); over -= t; } }
    }
    this.settle(l.id);
  }
  /** Takes an amount off bills of one kind already made, the newest first: money given back after a year was worked out. */
  takeOff(lease: string, key: string, amount: number): number {
    let left = amount; for (const b of this.bills.filter((x) => x.lease === lease && x.key.startsWith(key)).reverse()) { const t = Math.min(left, b.amount - b.off); b.off += t; left -= t; } this.replace(this.lease(lease)!); return amount - left;
  }
  /** What is owed by how long it is late, for one agreement or for a place. */
  aged(of: { lease?: string; place?: string }, day = this.today()): { soon: number; late: number[] } {
    const out = { soon: 0, late: [0, 0, 0, 0] };
    for (const b of this.bills) { const l = this.lease(b.lease)!; if ((of.lease && l.id !== of.lease) || (of.place && this.unit(l.unit)!.place !== of.place)) continue; const o = this.open(b), n = letDays(b.due, day); if (n <= 0) out.soon += o; else { const i = LR.rent.ages.findIndex((x) => n <= x); out.late[i < 0 ? 3 : i]! += o; } }
    return out;
  }
  lateFees(by: string, day = this.today()): LetRes & { made: string[]; skipped: { lease: string; why: string }[] } {
    const made: string[] = [], skipped: { lease: string; why: string }[] = []; if (!this.can(by, LR.rent.set)) return { ...letNo("not_allowed"), made, skipped };
    for (const l of this.leases) {
      if (!l.late) continue; const late = this.bills.filter((b) => b.lease === l.id && b.kind !== "late" && this.open(b) > 0 && letDays(b.due, day) > l.late!.after_days && !this.bills.some((x) => x.key === `${l.id}|late|${b.id}`)); if (!late.length) continue;
      const rule = this.late(this.placeOf(l).country); if (!rule) { skipped.push({ lease: l.id, why: "country_not_confirmed" }); continue; } if (this.planOk(l.id, day)) { skipped.push({ lease: l.id, why: "plan_kept" }); continue; }
      for (const b of late) { const o = this.open(b), max = letRound(BigInt(o) * BigInt(rule.max_bp), 10_000n), fee = Math.min(max, l.late.amount ?? letRound(BigInt(o) * BigInt(l.late.bp!), 10_000n)); if (fee > 0) made.push(this.put(l.id, "late", b.id, day, day, day, fee, `${l.id}|late|${b.id}`)); }
      this.settle(l.id);
    }
    return { ok: true, made, skipped };
  }
  askLetGo(by: string, bill: string, reason: string): LetRes { const b = this.bills.find((x) => x.id === bill); if (!this.can(by, LR.rent.set)) return letNo("not_allowed"); if (!b || b.kind !== "late" || this.open(b) <= 0 || this.letGo.some((x) => x.bill === bill)) return letNo("bill"); if (!reason.trim()) return letNo("reason"); this.letGo.push({ bill, reason: reason.trim(), by, ok: null }); return { ok: true }; }
  letItGo(bill: string, by: string): LetRes { const g = this.letGo.find((x) => x.bill === bill && !x.ok), b = this.bills.find((x) => x.id === bill); if (!this.can(by, LR.rent.approve)) return letNo("not_allowed"); if (!g || !b) return letNo("nothing_waiting"); if (g.by === by) return letNo("own_work"); g.ok = by; b.off += this.open(b); return { ok: true }; }
  /** What is owed today paid in parts that add up exactly. While the parts are kept, no late fee is added. */
  plan(by: string, lease: string, n: number, first: string): LetRes {
    const o = this.owed(lease); if (!this.can(by, LR.rent.set)) return letNo("not_allowed"); if (!Number.isSafeInteger(n) || n < LR.rent.plan_parts[0] || n > LR.rent.plan_parts[1]) return letNo("parts"); if (o < n) return letNo("nothing_owed"); if (!letDayOk(first) || first < this.today()) return letNo("days");
    if (this.planOk(lease, this.today())) return letNo("already"); const base = Math.floor(o / n), more = o - base * n;
    const id = this.next("n"); this.plans.push({ id, lease, from: this.today(), by, parts: Array.from({ length: n }, (_, i) => ({ due: letMonths(first, i), amount: base + (i < more ? 1 : 0) })) }); return { ok: true, id };
  }
  /** Is there a plan, and was every part due by a day paid. */
  planOk(lease: string, day: string): boolean {
    const p = this.plans.filter((x) => x.lease === lease).at(-1); if (!p) return false; const all = p.parts.reduce((n, x) => n + x.amount, 0), due = p.parts.filter((x) => x.due < day).reduce((n, x) => n + x.amount, 0);
    const old = this.bills.filter((b) => b.lease === lease && b.due <= p.from).reduce((n, b) => n + this.open(b), 0); return old > 0 && all - old >= due;
  }

  // ---- deposits ----
  takeDeposit(by: string, lease: string, amount: number, held: LetDeposit["held"], ref: string): LetRes { const l = this.lease(lease); if (!this.can(by, LR.deposit.take)) return letNo("not_allowed"); if (!l || !this.signedAll(l)) return letNo("not_signed"); if (!letHas(LR.deposit.held, held) || !ref.trim()) return letNo("where"); if (amount !== l.deposit || !letWhole(amount)) return letNo("amount"); if (this.deposits.some((d) => d.lease === lease)) return letNo("already"); this.deposits.push({ lease, amount, held, ref: ref.trim(), day: this.today(), less: [], back: [] }); return { ok: true }; }
  keepBack(by: string, lease: string, d: { reason: LetLess["reason"]; amount: number; was: string; is: string }): LetRes {
    const x = this.deposits.find((y) => y.lease === lease), l = this.lease(lease); if (!this.can(by, LR.deposit.take)) return letNo("not_allowed"); if (!x || !l) return letNo("no_deposit"); if (this.state(l) !== "ended") return letNo("not_ended");
    if (!letHas(LR.deposit.reasons, d.reason) || !d.was.trim() || !d.is.trim()) return letNo("reason"); if (!letWhole(d.amount)) return letNo("amount"); if (x.less.reduce((n, y) => n + y.amount, 0) + d.amount > x.amount - x.back.reduce((n, y) => n + y.amount, 0)) return letNo("more_than_deposit");
    x.less.push({ reason: d.reason, amount: d.amount, was: d.was.trim(), is: d.is.trim(), by, ok: null, says: null, settled: false }); return { ok: true, id: String(x.less.length - 1) };
  }
  okKeep(lease: string, at: number, by: string): LetRes { const x = this.deposits.find((y) => y.lease === lease)?.less[at]; if (!this.can(by, LR.deposit.approve)) return letNo("not_allowed"); if (!x || x.ok) return letNo("nothing_waiting"); if (x.by === by) return letNo("own_work"); x.ok = by; return { ok: true }; }
  noKeep(lease: string, at: number, by: string): LetRes { const d = this.deposits.find((y) => y.lease === lease), x = d?.less[at]; if (!this.can(by, LR.deposit.approve)) return letNo("not_allowed"); if (!d || !x || x.settled || x.says === "agree") return letNo("nothing_waiting"); x.amount = 0; x.settled = true; return { ok: true }; }
  says(lease: string, at: number, tenant: string, agree: boolean): LetRes { const x = this.deposits.find((y) => y.lease === lease)?.less[at]; if (!this.lease(lease)?.tenants.includes(tenant)) return letNo("not_allowed"); if (!x?.ok || x.says) return letNo("nothing_waiting"); x.says = agree ? "agree" : "disagree"; x.settled = agree; return { ok: true }; }
  /** The scheme or the two sides settled a line nobody agreed on, with what was decided. */
  decided(lease: string, at: number, by: string, amount: number): LetRes { const x = this.deposits.find((y) => y.lease === lease)?.less[at]; if (!this.can(by, LR.deposit.approve)) return letNo("not_allowed"); if (!x || x.says !== "disagree" || x.settled) return letNo("nothing_waiting"); if (!letWhole(amount, 0) || amount > x.amount) return letNo("amount"); x.amount = amount; x.settled = true; return { ok: true }; }
  /** What goes back now: everything no line stands against. */
  toGiveBack(lease: string): number { const x = this.deposits.find((y) => y.lease === lease), l = this.lease(lease); return !x || !l || this.state(l) !== "ended" ? 0 : x.amount - x.less.reduce((n, y) => n + y.amount, 0) - x.back.reduce((n, y) => n + y.amount, 0); }
  giveBack(by: string, lease: string): LetRes { const a = this.toGiveBack(lease); if (!this.can(by, LR.deposit.approve)) return letNo("not_allowed"); if (a <= 0) return letNo("nothing_waiting"); this.deposits.find((y) => y.lease === lease)!.back.push({ amount: a, day: this.today() }); return { ok: true }; }

  // ---- costs and owners ----
  cost(by: string, d: { place: string; unit?: string; kind: LetCost["kind"]; what: string; amount: number; day: string }): LetRes {
    const p = this.place(d.place); if (!this.can(by, LR.owners.set)) return letNo("not_allowed"); if (!p || (d.unit && this.unit(d.unit)?.place !== d.place)) return letNo("place"); if (!letHas(LR.owners.costs, d.kind) || !d.what.trim()) return letNo("what"); if (!letWhole(d.amount)) return letNo("amount"); if (!letDayOk(d.day)) return letNo("days");
    const id = this.next("c"); this.costs.push({ id, place: d.place, unit: d.unit ?? null, kind: d.kind, what: d.what.trim(), amount: d.amount, day: d.day, by, ok: d.amount <= p.cost_limit ? by : null, rebill: null }); return { ok: true, id };
  }
  okCost(id: string, by: string): LetRes { const c = this.costs.find((x) => x.id === id); if (!this.can(by, LR.owners.approve)) return letNo("not_allowed"); if (!c || c.ok) return letNo("nothing_waiting"); if (c.by === by) return letNo("own_work"); c.ok = by; return { ok: true }; }
  /** A cost the tenant pays by the agreement, charged on once. */
  rebill(by: string, id: string, lease: string, due: string): LetRes { const c = this.costs.find((x) => x.id === id), l = this.lease(lease); if (!c?.ok || !l || this.unit(l.unit)!.place !== c.place) return letNo("place"); if (c.rebill) return letNo("already_billed"); const r = this.charge(by, lease, { kind: "rebill", name: c.what, amount: c.amount, due, ref: id }); if (r.ok) c.rebill = r.id!; return r; }
  /** Every movement of a place's money that is the owners': rent as it was received, the fee on it, and approved costs. */
  private moves(p: LetPlace, to: string): { day: string; what: "income" | "cost"; feeOn: number; amount: number }[] {
    const mine = new Set(this.leases.filter((l) => this.unit(l.unit)!.place === p.id).map((l) => l.id)), kind = new Map(this.bills.map((b) => [b.id, b.kind]));
    return [...this.pays.filter((y) => mine.has(y.lease) && y.state === "confirmed").flatMap((y) => y.put.filter((x) => x.day <= to).map((x) => ({ day: x.day, what: "income" as const, feeOn: kind.get(x.bill) === "rent" || kind.get(x.bill) === "turnover" ? x.amount : 0, amount: x.amount }))),
      ...this.costs.filter((c) => c.place === p.id && c.ok && c.day <= to).map((c) => ({ day: c.day, what: "cost" as const, feeOn: 0, amount: -c.amount }))];
  }
  /** Each owner's money in a place from one day to another. The fee is rounded once for each day, so two statements that follow each other always agree. */
  statement(place: string, from: string, to: string): { owner: string; opening: number; income: number; fee: number; costs: number; paid: number; put: number; closing: number }[] {
    const p = this.place(place); if (!p || !letDayOk(from) || !letDayOk(to) || to < from) return [];
    type Row = { opening: number; income: number; fee: number; costs: number; paid: number; put: number }; const rows = new Map<string, Row>(), row = (o: string): Row => { let r = rows.get(o); if (!r) rows.set(o, r = { opening: 0, income: 0, fee: 0, costs: 0, paid: 0, put: 0 }); return r; };
    const groups = new Map<string, { early: boolean; list: readonly LetShare[]; income: number; feeOn: number; costs: number }>();
    for (const m of this.moves(p, to)) { const list = this.sharesOn(p, m.day), early = m.day < from, key = m.day; const g = groups.get(key) ?? { early, list, income: 0, feeOn: 0, costs: 0 }; groups.set(key, g); if (m.what === "income") { g.income += m.amount; g.feeOn += m.feeOn; } else g.costs += m.amount; }
    for (const g of groups.values()) for (const [k, a] of [["income", g.income], ["fee", -letRound(BigInt(g.feeOn) * BigInt(p.fee_bp), 10_000n)], ["costs", g.costs]] as const) for (const s of letShare(a, g.list)) { const r = row(s.owner); if (g.early) r.opening += s.amount; else r[k] += s.amount; }
    for (const x of this.payouts.filter((y) => y.place === place && y.state === "confirmed" && y.day! <= to)) { const r = row(x.owner); if (x.day! < from) r.opening -= x.amount; else r.paid -= x.amount; }
    for (const x of this.putins.filter((y) => y.place === place && y.state === "confirmed" && y.day! <= to)) { const r = row(x.owner); if (x.day! < from) r.opening += x.amount; else r.put += x.amount; }
    for (const s of this.sharesOn(p, to)) row(s.owner);
    return [...rows].map(([owner, r]) => ({ owner, ...r, closing: r.opening + r.income + r.fee + r.costs + r.paid + r.put }));
  }
  /** What an owner may be paid today: their money less their share of what is kept in hand and what is already on its way. */
  free(place: string, owner: string): number {
    const p = this.place(place); if (!p) return 0; const has2 = this.statement(place, "0001-01-01", this.today()).find((r) => r.owner === owner)?.closing ?? 0, keep = letShare(p.keep, this.sharesOn(p, this.today())).find((s) => s.owner === owner)?.amount ?? 0;
    return Math.max(0, has2 - keep - this.payouts.filter((x) => x.place === place && x.owner === owner && (x.state === "prepared" || x.state === "sent")).reduce((n, x) => n + x.amount, 0));
  }
  preparePayout(by: string, place: string, owner: string, amount: number): LetRes { if (!this.can(by, LR.owners.set)) return letNo("not_allowed"); if (!letWhole(amount)) return letNo("amount"); if (amount > this.free(place, owner)) return letNo("not_there"); const id = this.next("o"); this.payouts.push({ id, place, owner, amount, by, ok: null, state: "prepared", day: null }); return { ok: true, id }; }
  approvePayout(id: string, by: string): LetRes { const x = this.payouts.find((y) => y.id === id); if (!this.can(by, LR.owners.approve)) return letNo("not_allowed"); if (!x || x.state !== "prepared") return letNo("nothing_waiting"); if (x.by === by) return letNo("own_work"); x.ok = by; x.state = "sent"; return { ok: true }; }
  payoutAnswer(id: string, paid: boolean, day = this.today()): LetRes { const x = this.payouts.find((y) => y.id === id); if (!x || x.state === "prepared") return letNo("nothing_waiting"); if (x.state !== "sent") return { ok: true }; x.state = paid ? "confirmed" : "failed"; x.day = paid ? day : null; return { ok: true }; }
  /** Asks every owner of today for their own share of an amount; the shares add up exactly. */
  askOwners(by: string, place: string, amount: number, why: string, due: string): LetRes { const p = this.place(place); if (!this.can(by, LR.owners.set)) return letNo("not_allowed"); if (!p) return letNo("place"); if (!letWhole(amount)) return letNo("amount"); if (!why.trim()) return letNo("what"); if (!letDayOk(due) || due < this.today()) return letNo("days"); for (const s of letShare(amount, this.sharesOn(p, this.today()))) if (s.amount > 0) this.putins.push({ id: this.next("i"), place, owner: s.owner, amount: s.amount, why: why.trim(), due, by, ok: null, state: "prepared", day: null }); return { ok: true }; }
  approveAsk(id: string, by: string): LetRes { const x = this.putins.find((y) => y.id === id); if (!this.can(by, LR.owners.approve)) return letNo("not_allowed"); if (!x || x.state !== "prepared") return letNo("nothing_waiting"); if (x.by === by) return letNo("own_work"); x.ok = by; x.state = "asked"; return { ok: true }; }
  dropAsk(id: string, by: string): LetRes { const x = this.putins.find((y) => y.id === id); if (!this.can(by, LR.owners.set)) return letNo("not_allowed"); if (!x || (x.state !== "prepared" && x.state !== "asked")) return letNo("nothing_waiting"); this.putins = this.putins.filter((y) => y !== x); return { ok: true }; }
  putIn(id: string, owner: string): LetRes { const x = this.putins.find((y) => y.id === id); if (!x || x.owner !== owner || x.state !== "asked") return letNo("nothing_waiting"); x.state = "sent"; return { ok: true }; }
  /** The provider's answer, written by the cloud alone; a payment that failed may be made again. */
  putInAnswer(id: string, paid: boolean, day = this.today()): LetRes { const x = this.putins.find((y) => y.id === id); if (!x || x.state === "prepared" || x.state === "asked") return letNo("nothing_waiting"); if (x.state !== "sent") return { ok: true }; x.state = paid ? "confirmed" : "asked"; x.day = paid ? day : null; return { ok: true }; }
  /** The proof that nothing is lost: all that came in is the owners', was a fee, a cost or a payout, or is still a tenant's credit. */
  proof(place: string, day = this.today()): { came_in: number; owners: number; fees: number; costs: number; paid_out: number; put_in: number; credit: number; whole: boolean } {
    const p = this.place(place)!, mine = this.leases.filter((l) => this.unit(l.unit)!.place === p.id).map((l) => l.id), st = this.statement(place, "0001-01-01", day), sum = (k: "fee" | "costs" | "paid" | "put" | "closing"): number => st.reduce((n, r) => n + r[k], 0);
    const came_in = this.pays.filter((y) => mine.includes(y.lease) && y.state === "confirmed" && y.day <= day).reduce((n, y) => n + y.amount, 0), used = this.moves(p, day).filter((m) => m.what === "income").reduce((n, m) => n + m.amount, 0), credit = came_in - used;
    const out = { came_in, owners: sum("closing"), fees: -sum("fee"), costs: -sum("costs"), paid_out: -sum("paid"), put_in: sum("put"), credit }; return { ...out, whole: came_in + out.put_in === out.owners + out.fees + out.costs + out.paid_out + credit };
  }

  // ---- applying ----
  /** What everybody who applies for a unit is asked for. It is fixed once the first person has applied. */
  setAsks(by: string, unit: string, asks: string[]): LetRes { if (!this.can(by, LR.applying.set)) return letNo("not_allowed"); if (!this.unit(unit)) return letNo("unit"); if (asks.some((a) => !letHas(LR.applying.asks, a))) return letNo("may_not_ask"); if (this.applied.some((a) => a.unit === unit && a.state === "open")) return letNo("already_open"); this.asks[unit] = [...new Set(asks)]; return { ok: true }; }
  apply(person: string, unit: string, gave: Record<string, string>): LetRes { if (!this.asks[unit]) return letNo("not_open"); if (Object.keys(gave).some((k) => !this.asks[unit]!.includes(k))) return letNo("may_not_ask"); if (this.applied.some((a) => a.unit === unit && a.person === person && a.state === "open")) return letNo("already"); const id = this.next("a"); this.applied.push({ id, unit, person, day: this.today(), gave: { ...gave }, screening: null, state: "open", reason: "", by: null, second: null }); return { ok: true, id }; }
  missing(id: string): string[] { const a = this.applied.find((x) => x.id === id); return a ? this.asks[a.unit]!.filter((k) => !a.gave[k]?.trim()) : []; }
  /** A tenant check starts only with the person's own yes; only the licensed partner's answer, written by the cloud, fills it in. */
  screen(id: string, person: string): LetRes { const a = this.applied.find((x) => x.id === id && x.state === "open"); if (!a || a.person !== person) return letNo("not_allowed"); if (a.screening) return letNo("already"); a.screening = { state: "asked", answer: "", why: "" }; return { ok: true }; }
  screened(id: string, answer: string, why: string): LetRes { const s = this.applied.find((x) => x.id === id)?.screening; if (!s || s.state !== "asked") return letNo("nothing_waiting"); if (!why.trim()) return letNo("reason"); Object.assign(s, { state: "answered", answer, why: why.trim() }); return { ok: true }; }
  decide(id: string, by: string, take: boolean, reason: (typeof LR.applying.refused)[number] | "" = ""): LetRes {
    const a = this.applied.find((x) => x.id === id); if (!this.can(by, LR.applying.decide)) return letNo("not_allowed"); if (!a || (a.state !== "open" && !(a.second && !a.second.by))) return letNo("nothing_waiting"); if (a.second && a.by === by) return letNo("own_work");
    if (a.screening?.state === "asked") return letNo("partner_waiting"); if (!take && !letHas(LR.applying.refused, reason)) return letNo("reason"); if (take && this.missing(id).length) return letNo("asks_not_met"); if (take && this.applied.some((x) => x.unit === a.unit && x.state === "taken")) return letNo("let_to_another");
    if (reason === "partner_answer" && a.screening?.state !== "answered") return letNo("reason"); if (reason === "asks_not_met" && !this.missing(id).length) return letNo("reason");
    if (a.second) a.second.by = by; else a.by = by; a.state = take ? "taken" : "refused"; a.reason = take ? "" : reason; return { ok: true };
  }
  askAgain(id: string, person: string): LetRes { const a = this.applied.find((x) => x.id === id); if (!a || a.person !== person) return letNo("not_allowed"); if (a.state !== "refused" || a.second) return letNo("already"); a.second = { asked: this.today(), by: null }; return { ok: true }; }
  /** Takes away what those who did not get a unit gave, once the days kept have passed. */
  tidy(day = this.today()): number { let n = 0; for (const a of this.applied) if ((a.state === "refused" || a.state === "withdrawn") && !(a.second && !a.second.by) && letDays(a.day, day) > LR.applying.keep_days && (Object.keys(a.gave).length || a.screening)) { a.gave = {}; a.screening = null; n++; } return n; }

  // ---- what is let, and who may see what ----
  status(unit: string, day = this.today()): "let" | "partly" | "empty" | "off" { const u = this.unit(unit)!, on = this.holding(unit, day, day).filter((l) => this.signedAll(l)); if (on.some((l) => l.unit === unit || l.unit === u.inside)) return "let"; if (on.length) return "partly"; return u.off.some((o) => o.from <= day && (o.to === null || o.to >= day)) ? "off" : "empty"; }
  /** The rent roll of a day: every unit that can be let, its agreement and its rent. */
  roll(place: string, day = this.today()): { unit: string; status: string; lease: string | null; rent: number; every: LetEvery | null; ends: string | null; owed: number }[] {
    return this.units.filter((u) => u.place === place && !this.units.some((x) => x.inside === u.id && !this.holding(u.id, day, day).some((l) => l.unit === u.id))).map((u) => { const l = this.holding(u.id, day, day).find((x) => x.unit === u.id && this.signedAll(x)); return { unit: u.id, status: this.status(u.id, day), lease: l?.id ?? null, rent: l ? this.rentOn(l, day) : 0, every: l?.every ?? null, ends: l ? this.ends(l) : null, owed: l ? this.owed(l.id, day) : 0 }; });
  }
  tenantSees(person: string): { leases: LetLease[]; bills: LetBill[]; pays: LetPay[]; deposits: LetDeposit[] } { const mine = this.leases.filter((l) => l.tenants.includes(person) && l.ok), is = (x: { lease: string }): boolean => mine.some((l) => l.id === x.lease); return { leases: mine, bills: this.bills.filter(is), pays: this.pays.filter(is), deposits: this.deposits.filter(is) }; }
  ownerSees(owner: string): string[] { return this.places.filter((p) => p.shares.some((s) => s.list.some((x) => x.owner === owner))).map((p) => p.id); }
}
