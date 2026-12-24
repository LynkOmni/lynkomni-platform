/** LynkAcc's fixed assets and leases at enterprise level (enterprise step 6b, Johnny's ERP-08, requirements FA-001 to FA-004,
 *  LSE-001 and the construction-in-progress part of PRJ-003; rules in catalog/fixed.v1.json, read through ts/src/fixed.generated.ts).
 *  The asset register itself stays in LiveBooks (bought, brought in, depreciated, impaired, reviewed, revalued, settled, sold); this
 *  engine adds what an enterprise keeps around it: components of a group, construction in progress settled into the register,
 *  transfers, the schedule ahead, physical counts with evidence, insurance and maintenance links, the register agreeing with the
 *  ledger, and leases (IFRS 16 / ASC 842: term with options, discount rate, right-of-use asset, liability, the monthly run and
 *  remeasurement). Every money effect goes to LynkAcc through LiveBooks and waits for a second person. LynkProj and LynkStock read
 *  frozen copies. Money is whole minor units, rates whole basis points a year. */
import { FIXED } from "./fixed.generated.js";
import { BOOKS } from "./books.generated.js";
import type { LiveBooks, Asset } from "./acclive.js";
import type { BooksRegister } from "./books.js";
import { dayNumber, depreciationTo, fromDayNumber, mulDiv } from "./books.js";

const FX = FIXED;
const FB = BOOKS as unknown as BooksRegister;
type Line = [string, number, number];
export type FxRole = keyof typeof FX.roles;
export type FxTiming = (typeof FX.leases.timings)[number];
export type FxExempt = (typeof FX.leases.exemptions)[number];
export type FxResult = (typeof FX.verification.results)[number];
export type FxMaint = (typeof FX.maintenance.kinds)[number];
export interface FxRes { ok: boolean; why?: string; id?: string; value?: number }

const fxDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && fromDayNumber(dayNumber(d)) === d;
const fxWhole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n);
const fxMonthOk = (m: string): boolean => /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
/** The last day of a month (2027-02 → 2027-02-28). */
export const fxMonthEnd = (m: string): string => { const [y, mo] = m.split("-").map(Number) as [number, number]; return `${m}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, "0")}`; };
/** The month after a month (2027-12 → 2028-01). */
export const fxNextMonth = (m: string): string => { const y = Number(m.slice(0, 4)), mo = Number(m.slice(5, 7)); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`; };
/** Months from one month to another, counting both (2027-01 to 2027-03 → 3). */
export const fxMonthsBetween = (a: string, b: string): number => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7)) + 1;
const addM = (m: string, n: number): string => { let x = m; for (let i = 0; i < n; i++) x = fxNextMonth(x); return x; };

// ---- exact present value, in whole numbers --------------------------------------------------------------------------------------
const D = 120000n;   // a month's rate is the yearly basis points divided by 12: rate = bp / 120000
/** Rounded half away from zero: n / d for whole numbers (d > 0). */
const rdiv = (n: bigint, d: bigint): bigint => { const neg = n < 0n, a = neg ? -n : n, q = (2n * a + d) / (2n * d); return neg ? -q : q; };
/** The present value of `count` payments of `pay`, the first `first` months away (1 in arrears, 0 for a payment now), at a yearly
 *  rate in basis points; worked exactly as a fraction and rounded once, half away from zero. */
export function fxPresentValue(pay: number, count: number, rateBp: number, first: 0 | 1): number {
  if (count <= 0 || pay === 0) return 0;
  const q = D + BigInt(rateBp), last = first + count - 1;
  // Σ pay × D^k / q^k for k = first..last, over the common denominator q^last
  let num = 0n;
  for (let k = first; k <= last; k++) num += D ** BigInt(k) * q ** BigInt(last - k);
  return Number(rdiv(BigInt(pay) * num, q ** BigInt(last)));
}
export interface FxRow { idx: number; month: string; opening: number; interest: number; payment: number; closing: number }
/** The liability schedule from an opening amount: interest on the opening (after a payment in advance) at the month's rate,
 *  rounded half away from zero; the last interest-bearing month takes what is left so the liability ends exactly at nothing. */
export function fxSchedule(o: { opening: number; pay: number; months: number; rateBp: number; timing: FxTiming; fromIdx: number; fromMonth: string; payFirst: boolean }): FxRow[] {
  const rows: FxRow[] = []; let L = o.opening;
  for (let m = 1; m <= o.months; m++) {
    const month = addM(o.fromMonth, m - 1), opening = L;
    if (o.timing === "arrears") {
      let interest = Number(rdiv(BigInt(L) * BigInt(o.rateBp), D));
      if (m === o.months) interest = o.pay - L;
      L = L + interest - o.pay;
      rows.push({ idx: o.fromIdx + m - 1, month, opening, interest, payment: o.pay, closing: L });
    } else {
      // in advance: this month's payment falls due at its start (the very first one at commencement is outside the liability)
      const payment = m === 1 && !o.payFirst ? 0 : o.pay;
      const after = L - payment;
      let interest = m === o.months ? 0 : Number(rdiv(BigInt(after) * BigInt(o.rateBp), D));
      if (m === o.months - 1) interest = o.pay - after;
      if (o.months === 1) interest = 0;
      L = after + interest;
      rows.push({ idx: o.fromIdx + m - 1, month, opening, interest, payment, closing: L });
    }
  }
  return rows;
}

// ---- records -------------------------------------------------------------------------------------------------------------------
export interface FxUser { id: string; role: FxRole }
export interface FxCipCost { id: string; source: "supplier_bill" | "own_work"; date: string; amount: number; ref: string; key: string | null; by: string }
export interface FxSettlement { id: string; pending: string; date: string; amount: number; codes: string[]; by: string }
export interface FxCip { id: string; code: string; name: string; project: string; parent: string; costs: FxCipCost[]; settlements: FxSettlement[]; by: string }
export interface FxMove { id: string; asset: string; date: string; field: "location" | "custodian" | "cost_centre"; from: string; to: string; by: string }
export interface FxPolicy { id: string; insurer: string; number: string; from: string; to: string; sum: number; assets: string[]; by: string }
export interface FxMaintLink { id: string; asset: string; date: string; kind: FxMaint; ref: string; cost: number; next: string; note: string; by: string }
export interface FxCountLine { asset: string; result: FxResult | null; evidence: string; note: string; found: string }
export interface FxCount { id: string; location: string; date: string; by: string; lines: FxCountLine[]; state: "counted" | "approved" | "open"; approvedBy: string | null }
export interface FxOption { kind: "extend" | "terminate"; months: number; certain: boolean }
export interface FxLeaseChange { id: string; lease: string; day: string; months: number; pay: number; rateBp: number; reason: string; by: string; approvedBy: string | null; state: "waiting" | "approved"; delta: number; gain: number; journal: string | null }
export interface FxLease {
  id: string; code: string; lessor: string; asset: string; location: string; start: string; months: number; pay: number; timing: FxTiming; rateBp: number;
  options: FxOption[]; exempt: FxExempt; state: "waiting" | "active" | "ended"; by: string; approvedBy: string | null; journal: string | null;
  term: number; liability: number; rouCost: number; rouDep: number; rou: { base: number; fromIdx: number; months: number; done: number };
  rows: FxRow[]; doneIdx: number; changes: string[];
}
export interface FxRun { id: string; month: string; by: string; journal: string | null; lines: Line[]; interest: number; payments: number; rou: number; exempt: number }

export class LiveFixed {
  users: FxUser[] = [];
  cips: FxCip[] = []; moves: FxMove[] = []; policies: FxPolicy[] = []; maint: FxMaintLink[] = []; counts: FxCount[] = [];
  leases: FxLease[] = []; changes: FxLeaseChange[] = []; runs: FxRun[] = [];
  private seq = 0;
  constructor(public books: LiveBooks, public today: () => string) {}
  private next(p: string): string { this.seq += 1; return `${p}-${String(this.seq).padStart(4, "0")}`; }
  private role(who: string): FxRole | null { return this.users.find((u) => u.id === who)?.role ?? null; }
  private is(who: string, roles: readonly string[]): boolean { const r = this.role(who); return r !== null && roles.includes(r); }
  private asset(id: string): Asset | undefined { return this.books.assets.find((a) => a.id === id || a.code === id); }

  // ---- components ----------------------------------------------------------------------------------------------------------------
  /** A group's components (the assets naming it as parent) with their totals. */
  group(parent: string): { parts: Asset[]; cost: number; dep: number; imp: number; carrying: number } {
    const parts = this.books.assets.filter((a) => a.parent === parent && !a.disposed);
    return { parts, cost: parts.reduce((s, a) => s + a.cost, 0), dep: parts.reduce((s, a) => s + a.so_far, 0), imp: parts.reduce((s, a) => s + a.imp, 0), carrying: parts.reduce((s, a) => s + this.books.carrying(a), 0) };
  }
  groups(): string[] { return [...new Set(this.books.assets.filter((a) => a.parent && !a.disposed).map((a) => a.parent!))].sort(); }
  /** An impairment test of a whole group: the loss (carrying amount above the recoverable amount) is shared over its components by
   *  their carrying amounts, the last taking what is left; each share waits for a second person as the component's own impairment. */
  impairGroup(parent: string, o: { date: string; recoverable: number; basis: string; note: string }, by: string): FxRes & { loss?: number; pending?: string[] } {
    if (!this.is(by, FX.approval.prepare)) return { ok: false, why: "fa_why_role" };
    const g = this.group(parent);
    if (!g.parts.length) return { ok: false, why: "fa_why_group" };
    if (!fxWhole(o.recoverable) || o.recoverable < 0) return { ok: false, why: "fa_why_amount" };
    const loss = Math.max(0, g.carrying - o.recoverable), shares: number[] = [];
    let given = 0;
    g.parts.forEach((a, i) => { const s = i === g.parts.length - 1 ? loss - given : mulDiv(loss, this.books.carrying(a), g.carrying); shares.push(s); given += s; });
    const pending: string[] = [];
    for (let i = 0; i < g.parts.length; i++) {
      const a = g.parts[i]!, r = this.books.impairmentTest(a.id, { date: o.date, recoverable: this.books.carrying(a) - shares[i]!, basis: o.basis, note: o.note, by });
      if (!r.ok) return { ok: false, why: r.why ?? "fa_why_state" };
      if (shares[i]! > 0) pending.push(r.id!);
    }
    return { ok: true, loss, pending };
  }

  // ---- construction in progress ---------------------------------------------------------------------------------------------
  openCip(o: { code: string; name: string; project?: string; parent?: string }, by: string): FxRes {
    if (!this.is(by, FX.approval.prepare)) return { ok: false, why: "fa_why_role" };
    const code = o.code.trim();
    if (!code || !o.name.trim()) return { ok: false, why: "fa_why_name" };
    if (this.cips.some((c) => c.code.toLowerCase() === code.toLowerCase())) return { ok: false, why: "fa_why_code_taken" };
    const id = this.next("CIP");
    this.cips.push({ id, code, name: o.name.trim(), project: (o.project ?? "").trim(), parent: (o.parent ?? "").trim() || code, costs: [], settlements: [], by });
    return { ok: true, id };
  }
  cip(id: string): FxCip | undefined { return this.cips.find((c) => c.id === id || c.code === id); }
  /** Takes an approved supplier bill coded to construction in progress into a project, once. */
  takeBill(cipId: string, billId: string, by: string): FxRes {
    const c = this.cip(cipId), b = this.books.bills.find((x) => x.id === billId || x.number === billId);
    if (!this.is(by, FX.approval.prepare)) return { ok: false, why: "fa_why_role" };
    if (!c) return { ok: false, why: "fa_why_state" };
    if (!b || b.account !== FX.cip.account || !b.approved) return { ok: false, why: "fa_why_bill" };
    if (this.cips.some((x) => x.costs.some((k) => k.source === "supplier_bill" && k.ref === b.id))) return { ok: false, why: "fa_why_twice" };
    const id = this.next("CC");
    c.costs.push({ id, source: "supplier_bill", date: b.date, amount: b.approved, ref: b.id, key: null, by });
    return { ok: true, id, value: b.approved };
  }
  /** The business's own staff time and materials put into the asset: a journal (1530 against 4600) a second person approves. */
  ownWork(cipId: string, o: { date: string; amount: number; note: string }, by: string): FxRes {
    const c = this.cip(cipId);
    if (!this.is(by, FX.approval.prepare)) return { ok: false, why: "fa_why_role" };
    if (!c) return { ok: false, why: "fa_why_state" };
    if (!fxWhole(o.amount) || o.amount <= 0) return { ok: false, why: "fa_why_amount" };
    if (!fxDayOk(o.date)) return { ok: false, why: "fa_why_date" };
    if (!o.note.trim()) return { ok: false, why: "fa_why_reason" };
    const id = this.next("CC"), key = `cip:${c.id}:${id}`;
    const r = this.books.sendKeyed({ date: o.date, lines: [[FX.cip.account, o.amount, 0], [FX.cip.own_work_account, 0, o.amount]], ref: `${c.code} ${o.note.trim()}`, by, key, src: "cip" });
    if (!r.ok) return { ok: false, why: r.why ?? "fa_why_state" };
    c.costs.push({ id, source: "own_work", date: o.date, amount: o.amount, ref: o.note.trim(), key, by });
    return { ok: true, id };
  }
  /** What a project holds: costs that are in the books, less what has been settled or waits to be settled. */
  cipTotals(c: FxCip): { costs: number; waiting: number; settled: number; settling: number; left: number } {
    const counted = (k: FxCipCost): boolean => k.source === "supplier_bill" || (k.key !== null && !!this.books.gl.posted(k.key));
    const costs = c.costs.filter(counted).reduce((s, k) => s + k.amount, 0), waiting = c.costs.filter((k) => !counted(k)).reduce((s, k) => s + k.amount, 0);
    const isWaiting = (s: FxSettlement): boolean => this.books.pending.some((p) => p.id === s.pending);
    const settled = c.settlements.filter((s) => !isWaiting(s)).reduce((x, s) => x + s.amount, 0), settling = c.settlements.filter(isWaiting).reduce((x, s) => x + s.amount, 0);
    return { costs, waiting, settled, settling, left: costs - settled - settling };
  }
  cipState(c: FxCip): "open" | "settled" { const t = this.cipTotals(c); return t.costs > 0 && t.left === 0 && t.settling === 0 && t.waiting === 0 ? "settled" : "open"; }
  /** Settles a project into the register as components of its group; never more than it holds. */
  settle(cipId: string, rows: readonly { code: string; name: string; category?: string; location?: string; useFrom: string; cost: number; residual: number; years: number; method: string; rateBp: number; custodian?: string; costCentre?: string }[], date: string, by: string): FxRes & { why_rows?: (string | null)[] } {
    const c = this.cip(cipId);
    if (!this.is(by, FX.approval.prepare)) return { ok: false, why: "fa_why_role" };
    if (!c) return { ok: false, why: "fa_why_state" };
    if (!rows.length) return { ok: false, why: "fa_why_nothing" };
    const amount = rows.reduce((s, r) => s + r.cost, 0);
    if (rows.some((r) => !fxWhole(r.cost) || r.cost <= 0)) return { ok: false, why: "fa_why_amount" };
    if (amount > this.cipTotals(c).left) return { ok: false, why: "fa_why_more_than_cip" };
    const r = this.books.prepareSettlement(rows.map((x) => ({ ...x, parent: c.parent })), { date, by, ref: `${c.code} ${c.name}` });
    if (!r.id) return { ok: false, why: r.why.find(Boolean) ?? "fa_why_state", why_rows: r.why };
    const id = this.next("ST");
    c.settlements.push({ id, pending: r.id, date, amount, codes: rows.map((x) => x.code.trim()), by });
    return { ok: true, id, value: amount };
  }

  // ---- transfers, insurance, maintenance -----------------------------------------------------------------------------------
  /** Moves an asset to another location, custodian or cost centre; the history keeps what it was, when and who. */
  move(assetId: string, o: { date: string; location?: string; custodian?: string; costCentre?: string }, by: string): FxRes {
    if (!this.is(by, ["asset_manager", "accountant", "owner"])) return { ok: false, why: "fa_why_role" };
    const a = this.asset(assetId);
    if (!a || a.disposed) return { ok: false, why: "fa_why_state" };
    if (!fxDayOk(o.date)) return { ok: false, why: "fa_why_date" };
    const changes: [FxMove["field"], string, string][] = [];
    if (o.location !== undefined && o.location.trim() !== a.location) changes.push(["location", a.location, o.location.trim()]);
    if (o.custodian !== undefined && o.custodian.trim() !== (a.custodian ?? "")) changes.push(["custodian", a.custodian ?? "", o.custodian.trim()]);
    if (o.costCentre !== undefined && o.costCentre.trim() !== (a.costCentre ?? "")) changes.push(["cost_centre", a.costCentre ?? "", o.costCentre.trim()]);
    if (!changes.length) return { ok: false, why: "fa_why_no_change" };
    this.books.moveAsset(a.id, o);
    for (const [field, from, to] of changes) this.moves.push({ id: this.next("MV"), asset: a.id, date: o.date, field, from, to, by });
    return { ok: true, id: a.id };
  }
  addPolicy(o: { insurer: string; number: string; from: string; to: string; sum: number; assets: string[] }, by: string): FxRes {
    if (!this.is(by, ["asset_manager", "accountant", "owner"])) return { ok: false, why: "fa_why_role" };
    if (!o.insurer.trim() || !o.number.trim()) return { ok: false, why: "fa_why_name" };
    if (!fxDayOk(o.from) || !fxDayOk(o.to) || o.to < o.from) return { ok: false, why: "fa_why_date" };
    if (!fxWhole(o.sum) || o.sum <= 0) return { ok: false, why: "fa_why_amount" };
    const ids = o.assets.map((x) => this.asset(x)?.id);
    if (!ids.length || ids.some((x) => !x)) return { ok: false, why: "fa_why_asset" };
    const id = this.next("POL");
    this.policies.push({ id, insurer: o.insurer.trim(), number: o.number.trim(), from: o.from, to: o.to, sum: o.sum, assets: ids as string[], by });
    return { ok: true, id };
  }
  /** On a day: policies past their end, policies whose covered assets are carried above the sum insured, and assets with no policy in force. */
  insurance(day: string): { expired: FxPolicy[]; under: { policy: FxPolicy; carrying: number }[]; uninsured: Asset[] } {
    const live = this.policies.filter((p) => p.from <= day && p.to >= day);
    const carrying = (p: FxPolicy): number => p.assets.reduce((s, id) => { const a = this.asset(id); return s + (a && !a.disposed ? this.books.carrying(a) : 0); }, 0);
    return { expired: this.policies.filter((p) => p.to < day && !live.some((l) => l.assets.some((x) => p.assets.includes(x)))),
      under: live.filter((p) => carrying(p) > p.sum).map((p) => ({ policy: p, carrying: carrying(p) })),
      uninsured: this.books.assets.filter((a) => !a.disposed && !live.some((p) => p.assets.includes(a.id))) };
  }
  linkMaintenance(assetId: string, o: { date: string; kind: FxMaint; ref: string; cost: number; next: string; note: string }, by: string): FxRes {
    if (!this.is(by, ["asset_manager", "accountant", "finance", "owner"])) return { ok: false, why: "fa_why_role" };
    const a = this.asset(assetId);
    if (!a) return { ok: false, why: "fa_why_state" };
    if (!(FX.maintenance.kinds as readonly string[]).includes(o.kind)) return { ok: false, why: "fa_why_kind" };
    if (!fxDayOk(o.date) || (o.next && (!fxDayOk(o.next) || o.next <= o.date))) return { ok: false, why: "fa_why_date" };
    if (!o.ref.trim()) return { ok: false, why: "fa_why_ref" };
    if (!fxWhole(o.cost) || o.cost < 0) return { ok: false, why: "fa_why_amount" };
    const id = this.next("MT");
    this.maint.push({ id, asset: a.id, date: o.date, kind: o.kind, ref: o.ref.trim(), cost: o.cost, next: o.next, note: o.note.trim(), by });
    return { ok: true, id };
  }
  /** Maintenance due by a day: each asset's latest link whose next day has come. */
  maintenanceDue(day: string): FxMaintLink[] {
    const latest = new Map<string, FxMaintLink>();
    for (const m of [...this.maint].sort((a, b) => (a.date < b.date ? -1 : 1))) latest.set(m.asset, m);
    return [...latest.values()].filter((m) => m.next && m.next <= day && !this.asset(m.asset)?.disposed);
  }

  // ---- physical counts -----------------------------------------------------------------------------------------------------
  /** Starts a count of every asset the register expects at a location. */
  startCount(location: string, date: string, by: string): FxRes {
    if (!this.is(by, FX.approval.count)) return { ok: false, why: "fa_why_role" };
    if (!fxDayOk(date)) return { ok: false, why: "fa_why_date" };
    const expected = this.books.assets.filter((a) => !a.disposed && a.location.toLowerCase() === location.trim().toLowerCase());
    if (!expected.length) return { ok: false, why: "fa_why_location" };
    const id = this.next("CNT");
    this.counts.push({ id, location: location.trim(), date, by, lines: expected.map((a) => ({ asset: a.id, result: null, evidence: "", note: "", found: "" })), state: "open", approvedBy: null });
    return { ok: true, id };
  }
  /** Records one asset's result with its evidence (a file kept in LynkFiles, by its reference). */
  countLine(countId: string, asset: string, o: { result: FxResult; evidence: string; note: string; found?: string }, by: string): FxRes {
    const c = this.counts.find((x) => x.id === countId), a = this.asset(asset);
    if (!c || c.state !== "open") return { ok: false, why: "fa_why_state" };
    if (by !== c.by) return { ok: false, why: "fa_why_counter" };
    const l = c.lines.find((x) => x.asset === a?.id);
    if (!l) return { ok: false, why: "fa_why_asset" };
    if (!(FX.verification.results as readonly string[]).includes(o.result)) return { ok: false, why: "fa_why_kind" };
    if (o.result !== "found" && !o.evidence.trim() && o.result !== "missing") return { ok: false, why: "fa_why_evidence" };
    if (o.result === "found" && !o.evidence.trim()) return { ok: false, why: "fa_why_evidence" };
    if (o.result === "moved" && !(o.found ?? "").trim()) return { ok: false, why: "fa_why_location" };
    if (o.result === "missing" && !o.note.trim()) return { ok: false, why: "fa_why_reason" };
    l.result = o.result; l.evidence = o.evidence.trim(); l.note = o.note.trim(); l.found = (o.found ?? "").trim();
    return { ok: true, id: c.id };
  }
  finishCount(countId: string, by: string): FxRes {
    const c = this.counts.find((x) => x.id === countId);
    if (!c || c.state !== "open") return { ok: false, why: "fa_why_state" };
    if (by !== c.by) return { ok: false, why: "fa_why_counter" };
    if (c.lines.some((l) => !l.result)) return { ok: false, why: "fa_why_unfinished" };
    c.state = "counted";
    return { ok: true, id: c.id };
  }
  /** Approves a count (never by the person who counted): damaged assets are marked broken down, moved ones get their location;
   *  missing ones are listed to be written off, never removed by the count. */
  approveCount(countId: string, who: string): FxRes {
    const c = this.counts.find((x) => x.id === countId);
    if (!c || c.state !== "counted") return { ok: false, why: "fa_why_state" };
    if (who === c.by) return { ok: false, why: "fa_why_own" };
    if (!this.is(who, FX.approval.approve_count)) return { ok: false, why: "fa_why_role" };
    for (const l of c.lines) {
      if (l.result === "damaged") this.books.setCondition(l.asset, "broken_down", l.note);
      if (l.result === "moved") this.move(l.asset, { date: c.date, location: l.found }, this.is(who, ["asset_manager", "accountant", "owner"]) ? who : c.by);
    }
    c.state = "approved"; c.approvedBy = who;
    return { ok: true, id: c.id };
  }
  /** Assets an approved count could not find and that are still in the register: to be written off by a disposal. */
  missing(): { asset: Asset; count: FxCount }[] {
    const out: { asset: Asset; count: FxCount }[] = [];
    for (const c of this.counts.filter((x) => x.state === "approved")) for (const l of c.lines.filter((x) => x.result === "missing")) {
      const a = this.asset(l.asset);
      if (a && !a.disposed && !out.some((o) => o.asset.id === a.id)) out.push({ asset: a, count: c });
    }
    return out;
  }

  // ---- the schedule ahead and the ledger check ---------------------------------------------------------------------------------
  /** An asset's loss of value month by month from the month after a day to the end of its life, by its current method. */
  scheduleAhead(assetId: string, from: string): { month: string; amount: number; left: number }[] {
    const a = this.asset(assetId);
    if (!a || a.disposed) return [];
    const out: { month: string; amount: number; left: number }[] = [];
    let m = fxNextMonth(from.slice(0, 7)), prev = depreciationTo(FB, a.anchor, fxMonthEnd(from.slice(0, 7))), carrying = this.books.carrying(a) - Math.max(0, prev - a.anchor.done);
    for (let i = 0; i < 1200 && carrying > Math.min(a.anchor.residual, carrying); i++) {
      const to = depreciationTo(FB, a.anchor, fxMonthEnd(m)), amount = to - prev;
      if (amount > 0) { carrying -= amount; out.push({ month: m, amount, left: carrying }); }
      prev = to; m = fxNextMonth(m);
      if (to >= a.anchor.base - a.anchor.residual) break;
    }
    return out;
  }
  /** The register against the ledger on a day: assets, construction in progress and leases. */
  ledgerCheck(day: string): { key: string; register: number; ledger: number }[] {
    const mv = this.books.assetMovements("0000-01-01", day), tb = (c: string): number => this.books.balance(c);
    const cip = this.cips.reduce((s, c) => { const t = this.cipTotals(c); return s + t.costs - t.settled; }, 0);
    const active = this.leases.filter((l) => l.state !== "waiting" && l.exempt === "none");
    return [
      { key: "1500", register: mv.totals["cost_close"]!, ledger: mv.ledger.cost }, { key: "1510", register: mv.totals["dep_close"]!, ledger: mv.ledger.dep },
      { key: "1520", register: mv.totals["imp_close"]!, ledger: mv.ledger.imp }, { key: "1530", register: cip, ledger: tb("1530") },
      { key: "1540", register: active.reduce((s, l) => s + l.rouCost, 0), ledger: tb("1540") }, { key: "1545", register: active.reduce((s, l) => s + l.rouDep, 0), ledger: -tb("1545") },
      { key: "2610", register: active.reduce((s, l) => s + l.liability, 0), ledger: tb("2610") },
    ];
  }

  // ---- leases --------------------------------------------------------------------------------------------------------------
  /** The lease term: the non-cancellable months plus extensions reasonably certain, less terminations reasonably certain. */
  static term(months: number, options: readonly FxOption[]): number {
    return months + options.filter((o) => o.certain && o.kind === "extend").reduce((s, o) => s + o.months, 0) - options.filter((o) => o.certain && o.kind === "terminate").reduce((s, o) => s + o.months, 0);
  }
  /** Sets up a lease; it counts once finance or the owner who did not set it up approves it. */
  addLease(o: { code: string; lessor: string; asset: string; location?: string; start: string; months: number; pay: number; timing: FxTiming; rateBp: number; options?: FxOption[]; exempt?: FxExempt }, by: string): FxRes {
    if (!this.is(by, FX.approval.prepare)) return { ok: false, why: "fa_why_role" };
    const code = o.code.trim(), options = o.options ?? [], exempt = o.exempt ?? "none";
    if (!code || !o.lessor.trim() || !o.asset.trim()) return { ok: false, why: "fa_why_name" };
    if (this.leases.some((l) => l.code.toLowerCase() === code.toLowerCase())) return { ok: false, why: "fa_why_code_taken" };
    if (!fxDayOk(o.start) || o.start.slice(8) !== "01") return { ok: false, why: "fa_why_start" };
    if (!Number.isInteger(o.months) || o.months < 1 || o.months > 600) return { ok: false, why: "fa_why_months" };
    if (!fxWhole(o.pay) || o.pay <= 0) return { ok: false, why: "fa_why_amount" };
    if (!(FX.leases.timings as readonly string[]).includes(o.timing)) return { ok: false, why: "fa_why_kind" };
    if (!(FX.leases.exemptions as readonly string[]).includes(exempt)) return { ok: false, why: "fa_why_kind" };
    if (exempt === "none" && (!Number.isInteger(o.rateBp) || o.rateBp <= 0 || o.rateBp > 10000)) return { ok: false, why: "fa_why_rate" };
    if (options.some((x) => !(FX.leases.options as readonly string[]).includes(x.kind) || !Number.isInteger(x.months) || x.months < 1)) return { ok: false, why: "fa_why_option" };
    const term = LiveFixed.term(o.months, options);
    if (term < 1) return { ok: false, why: "fa_why_option" };
    if (exempt === "short_term" && term > FX.leases.short_term_months) return { ok: false, why: "fa_why_short_term" };
    const id = this.next("LSE");
    this.leases.push({ id, code, lessor: o.lessor.trim(), asset: o.asset.trim(), location: (o.location ?? "").trim(), start: o.start, months: o.months, pay: o.pay, timing: o.timing, rateBp: exempt === "none" ? o.rateBp : 0,
      options, exempt, state: "waiting", by, approvedBy: null, journal: null, term, liability: 0, rouCost: 0, rouDep: 0, rou: { base: 0, fromIdx: 1, months: term, done: 0 }, rows: [], doneIdx: 0, changes: [] });
    return { ok: true, id };
  }
  lease(id: string): FxLease | undefined { return this.leases.find((l) => l.id === id || l.code === id); }
  /** What a lease measures at commencement: the liability (present value of the term's payments) and the right-of-use asset. */
  measure(l: Pick<FxLease, "pay" | "timing" | "rateBp" | "term">): { liability: number; rou: number } {
    const liability = l.timing === "arrears" ? fxPresentValue(l.pay, l.term, l.rateBp, 1) : fxPresentValue(l.pay, l.term - 1, l.rateBp, 1);
    return { liability, rou: liability + (l.timing === "advance" ? l.pay : 0) };
  }
  /** Approves a lease's set-up: it becomes active and its commencement journal goes to LynkAcc for a second person. */
  approveLease(id: string, who: string): FxRes {
    const l = this.lease(id);
    if (!l || l.state !== "waiting") return { ok: false, why: "fa_why_state" };
    if (who === l.by) return { ok: false, why: "fa_why_own" };
    if (!this.is(who, FX.approval.approve)) return { ok: false, why: "fa_why_role" };
    if (l.exempt === "none") {
      const m = this.measure(l), L = FX.leases;
      const lines: Line[] = [[L.rou_account, m.rou, 0], [L.liability_account, 0, m.liability], ...(l.timing === "advance" ? [[L.due_account, 0, l.pay] as Line] : [])];
      const r = this.books.sendKeyed({ date: l.start, lines, ref: `${l.code} ${l.asset}`, by: l.by, key: `lease:${l.id}:start`, src: "lease" });
      if (!r.ok) return { ok: false, why: r.why ?? "fa_why_state" };
      l.journal = r.id ?? null; l.liability = m.liability; l.rouCost = m.rou;
      l.rou = { base: m.rou, fromIdx: 1, months: l.term, done: 0 };
      l.rows = fxSchedule({ opening: m.liability, pay: l.pay, months: l.term, rateBp: l.rateBp, timing: l.timing, fromIdx: 1, fromMonth: l.start.slice(0, 7), payFirst: false });
    }
    l.state = "active"; l.approvedBy = who;
    return { ok: true, id: l.id };
  }
  /** The month a lease month index falls in. */
  private monthOf(l: FxLease, idx: number): string { return addM(l.start.slice(0, 7), idx - 1); }
  private idxOf(l: FxLease, month: string): number { return fxMonthsBetween(l.start.slice(0, 7), month); }
  lastRun(): string | null { return this.runs.length ? this.runs[this.runs.length - 1]!.month : null; }
  /** What a month's run would post, lease by lease. */
  preview(month: string): { lines: Line[]; interest: number; payments: number; rou: number; exempt: number; per: { lease: string; idx: number; interest: number; payment: number; rou: number; exempt: number }[] } {
    const L = FX.leases, per: { lease: string; idx: number; interest: number; payment: number; rou: number; exempt: number }[] = [];
    for (const l of this.leases.filter((x) => x.state === "active")) {
      const idx = this.idxOf(l, month);
      if (idx < 1 || idx > l.term || idx <= l.doneIdx) continue;
      if (l.exempt !== "none") { per.push({ lease: l.id, idx, interest: 0, payment: 0, rou: 0, exempt: l.pay }); continue; }
      const row = l.rows.find((r) => r.idx === idx);
      const used = idx - l.rou.fromIdx + 1, rou = mulDiv(l.rou.base, Math.min(used, l.rou.months), l.rou.months) - l.rou.done;
      per.push({ lease: l.id, idx, interest: row?.interest ?? 0, payment: row?.payment ?? 0, rou, exempt: 0 });
    }
    const sum = (k: "interest" | "payment" | "rou" | "exempt"): number => per.reduce((s, p) => s + p[k], 0);
    const interest = sum("interest"), payments = sum("payment"), rou = sum("rou"), exempt = sum("exempt");
    const lines: Line[] = [];
    if (interest) lines.push([L.interest_account, interest, 0]);
    if (rou) lines.push([L.rou_charge_account, rou, 0]);
    if (exempt) lines.push([L.exempt_account, exempt, 0]);
    // the liability moves by interest less payments; payments and exempt charges fall due to the lessors
    const liab = interest - payments;
    if (liab > 0) lines.push([L.liability_account, 0, liab]); else if (liab < 0) lines.push([L.liability_account, -liab, 0]);
    if (rou) lines.push([L.rou_dep_account, 0, rou]);
    if (payments + exempt) lines.push([L.due_account, 0, payments + exempt]);
    return { lines, interest, payments, rou, exempt, per };
  }
  /** Runs a month: once, in order from the first lease's first month, as one journal a second person approves in LynkAcc. */
  run(month: string, by: string): FxRes {
    if (!this.is(by, FX.approval.prepare)) return { ok: false, why: "fa_why_role" };
    if (!fxMonthOk(month)) return { ok: false, why: "fa_why_month" };
    const last = this.lastRun();
    if (last && month !== fxNextMonth(last)) return { ok: false, why: last >= month ? "fa_why_twice" : "fa_why_order" };
    const first = this.leases.filter((l) => l.state === "active").map((l) => l.start.slice(0, 7)).sort()[0];
    if (!first) return { ok: false, why: "fa_why_nothing" };
    if (!last && month !== first) return { ok: false, why: "fa_why_order" };
    if (this.changes.some((c) => c.state === "waiting" && c.day.slice(0, 7) <= month)) return { ok: false, why: "fa_why_change_waiting" };
    if (fxMonthEnd(month) > this.today()) return { ok: false, why: "fa_why_month_open" };
    const p = this.preview(month), id = this.next("RUN");
    let journal: string | null = null;
    if (p.lines.length) {
      const r = this.books.sendKeyed({ date: fxMonthEnd(month), lines: p.lines, ref: id, by, key: `lease:${month}`, src: "lease" });
      if (!r.ok) return { ok: false, why: r.why ?? "fa_why_state" };
      journal = r.id ?? null;
    }
    for (const x of p.per) {
      const l = this.lease(x.lease)!;
      l.doneIdx = x.idx; l.liability += x.interest - x.payment; l.rouDep += x.rou; l.rou.done += x.rou;
      if (x.idx === l.term) l.state = "ended";
    }
    this.runs.push({ id, month, by, journal, lines: p.lines, interest: p.interest, payments: p.payments, rou: p.rou, exempt: p.exempt });
    return { ok: true, id };
  }
  /** A change to a lease's term or payments, from the first day of a month whose earlier months are all run: the remaining payments
   *  are discounted at the revised rate; it waits for a second person and holds that month's run. `months` is the new number of
   *  months left from that day. */
  changeLease(id: string, o: { day: string; months: number; pay: number; rateBp: number; reason: string }, by: string): FxRes {
    const l = this.lease(id);
    if (!this.is(by, FX.approval.prepare)) return { ok: false, why: "fa_why_role" };
    if (!l || l.state !== "active" || l.exempt !== "none") return { ok: false, why: "fa_why_state" };
    if (!fxDayOk(o.day) || o.day.slice(8) !== "01") return { ok: false, why: "fa_why_start" };
    if (this.idxOf(l, o.day.slice(0, 7)) !== l.doneIdx + 1) return { ok: false, why: "fa_why_change_month" };
    if (!Number.isInteger(o.months) || o.months < 1 || o.months > 600) return { ok: false, why: "fa_why_months" };
    if (!fxWhole(o.pay) || o.pay <= 0) return { ok: false, why: "fa_why_amount" };
    if (!Number.isInteger(o.rateBp) || o.rateBp <= 0 || o.rateBp > 10000) return { ok: false, why: "fa_why_rate" };
    if (!o.reason.trim()) return { ok: false, why: "fa_why_reason" };
    if (this.changes.some((c) => c.lease === l.id && c.state === "waiting")) return { ok: false, why: "fa_why_change_waiting" };
    const cid = this.next("LCH");
    this.changes.push({ id: cid, lease: l.id, day: o.day, months: o.months, pay: o.pay, rateBp: o.rateBp, reason: o.reason.trim(), by, approvedBy: null, state: "waiting", delta: 0, gain: 0, journal: null });
    l.changes.push(cid);
    return { ok: true, id: cid };
  }
  /** What a change would do: the new liability, the move and any gain. */
  remeasure(c: Pick<FxLeaseChange, "lease" | "months" | "pay" | "rateBp">): { liability: number; delta: number; rouMove: number; gain: number } {
    const l = this.lease(c.lease)!;
    const liability = l.timing === "arrears" ? fxPresentValue(c.pay, c.months, c.rateBp, 1) : fxPresentValue(c.pay, c.months, c.rateBp, 0);
    const delta = liability - l.liability, carrying = l.rouCost - l.rouDep;
    const rouMove = delta >= 0 ? delta : -Math.min(-delta, carrying), gain = delta >= 0 ? 0 : -delta - Math.min(-delta, carrying);
    return { liability, delta, rouMove, gain };
  }
  approveChange(id: string, who: string): FxRes {
    const c = this.changes.find((x) => x.id === id);
    if (!c || c.state !== "waiting") return { ok: false, why: "fa_why_state" };
    if (who === c.by) return { ok: false, why: "fa_why_own" };
    if (!this.is(who, FX.approval.approve)) return { ok: false, why: "fa_why_role" };
    const l = this.lease(c.lease)!, m = this.remeasure(c), L = FX.leases;
    if (this.idxOf(l, c.day.slice(0, 7)) !== l.doneIdx + 1) return { ok: false, why: "fa_why_change_month" };
    const lines: Line[] = m.delta >= 0 ? (m.delta ? [[L.rou_account, m.delta, 0], [L.liability_account, 0, m.delta]] : [])
      : [[L.liability_account, -m.delta, 0], ...(m.rouMove ? [[L.rou_account, 0, -m.rouMove] as Line] : []), ...(m.gain ? [[L.gain_account, 0, m.gain] as Line] : [])];
    if (lines.length) {
      const r = this.books.sendKeyed({ date: c.day, lines, ref: `${l.code} ${c.reason}`, by: c.by, key: `lease:${l.id}:${c.id}`, src: "lease" });
      if (!r.ok) return { ok: false, why: r.why ?? "fa_why_state" };
      c.journal = r.id ?? null;
    }
    const fromIdx = l.doneIdx + 1;
    l.liability = m.liability; l.rouCost += m.rouMove;
    l.pay = c.pay; l.rateBp = c.rateBp; l.term = l.doneIdx + c.months;
    l.rows = [...l.rows.filter((r) => r.idx <= l.doneIdx), ...fxSchedule({ opening: m.liability, pay: c.pay, months: c.months, rateBp: c.rateBp, timing: l.timing, fromIdx, fromMonth: c.day.slice(0, 7), payFirst: true })];
    l.rou = { base: l.rouCost - l.rouDep, fromIdx, months: c.months, done: 0 };
    c.state = "approved"; c.approvedBy = who; c.delta = m.delta; c.gain = m.gain;
    return { ok: true, id: c.id, value: m.delta };
  }
  /** The liability split on the last run: what the schedule pays off in the next twelve months, and the rest. */
  split(l: FxLease): { current: number; nonCurrent: number } {
    const ahead = l.rows.filter((r) => r.idx > l.doneIdx && r.idx <= l.doneIdx + 12);
    const current = Math.min(l.liability, ahead.reduce((s, r) => s + r.payment - r.interest, 0));
    return { current, nonCurrent: l.liability - current };
  }
  /** The month a lease is at: the next month to run for it. */
  nextMonthOf(l: FxLease): string { return this.monthOf(l, l.doneIdx + 1); }
  /** Frozen copies for LynkProj: the construction projects of a project. */
  projectCopies(project?: string): { code: string; name: string; project: string; costs: number; settled: number; left: number; state: "open" | "settled" }[] {
    return this.cips.filter((c) => !project || c.project === project).map((c) => { const t = this.cipTotals(c); return Object.freeze({ code: c.code, name: c.name, project: c.project, costs: t.costs, settled: t.settled, left: t.left, state: this.cipState(c) }); });
  }
  /** Frozen copies for LynkStock: the assets at each location with their condition, custodian, last count and maintenance due. */
  locationCopies(day: string): { location: string; code: string; name: string; condition: string; custodian: string; counted: string; due: string }[] {
    const due = this.maintenanceDue(day);
    return this.books.assets.filter((a) => !a.disposed).map((a) => {
      const c = [...this.counts].reverse().find((x) => x.state === "approved" && x.lines.some((l) => l.asset === a.id));
      return Object.freeze({ location: a.location, code: a.code, name: a.name, condition: a.condition, custodian: a.custodian ?? "", counted: c?.date ?? "", due: due.find((m) => m.asset === a.id)?.next ?? "" });
    }).sort((x, y) => (x.location + x.code < y.location + y.code ? -1 : 1));
  }
}
