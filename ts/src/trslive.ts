/** LynkAcc's treasury (enterprise step 9, Johnny's ERP-13; requirements TRS-001, TRS-002 and TRS-003; rules in
 *  catalog/treasury.v1.json instruments, read through ts/src/treasury.generated.ts). Borrowings with their lenders, interest at the
 *  effective rate of their own cash flows and covenants tested from the books; debt investments classified under the framework in use,
 *  with effective interest and expected credit loss from probabilities the business records with their source; currency forwards
 *  measured from typed forward rates, with hedge accounting only under a policy validated by someone who did not write it; currency
 *  exposure and the maturity ladder with its liquidity scenario. Every instrument is set up by one person and approved by an owner or
 *  manager who did not set it up; every posting goes once (sendKeyed, key trs:...) to LynkAcc for a second person. LynkAcc's books are
 *  handed in and read only through their entries. Money is whole minor units; rates are basis points or fractions of whole numbers; the
 *  effective rate is found exactly with whole numbers (BigInt) and every amount is rounded once, half away from zero. */
import { TREASURY } from "./treasury.generated.js";
import { mulDiv, addMonths, dayNumber, fromDayNumber } from "./books.js";
import { CHART } from "./books.generated.js";
import { glDecimals } from "./glcore.js";
import type { LiveBooks } from "./acclive.js";

const TI = TREASURY.instruments;
const ACC = TI.accounts;
type Line = [string, number, number];
export type TsFramework = typeof TI.frameworks[number];
export type TsDayCount = typeof TI.day_counts[number];
export interface TsRes { ok: boolean; why?: string; id?: string; value?: number }
export interface TsRate { num: number; den: number; source: string }
export interface TsRow { n: number; from: string; to: string; opening: number; interest: number; coupon: number; principal: number; closing: number; posted: boolean }
export interface TsCovenant { id: string; kind: string; limit: number }
export interface TsBorrowing { id: string; name: string; kind: string; lenders: { name: string; bp: number }[]; currency: string; principal: number; fees: number; rateBp: number; dayCount: TsDayCount; every: number; start: string; maturity: string; repayment: string; covenants: TsCovenant[]; by: string; approvedBy: string | null; drawn: boolean; posted: number[] }
export interface TsInvestment { id: string; name: string; issuer: string; currency: string; face: number; price: number; couponBp: number; dayCount: TsDayCount; every: number; start: string; maturity: string; model: string; sppi: boolean; intent: string; framework: TsFramework; cls: string; stage: number | "lifetime"; pd12Bp: number; pdLifeBp: number; lgdBp: number; riskSource: string; allowance: number; by: string; approvedBy: string | null; bought: boolean; posted: number[]; fvAdj: number; fair: { day: string; value: number; source: string; level: number }[]; sold: string | null }
export interface TsExposure { id: string; kind: "payable" | "receivable"; currency: string; amount: number; due: string; ref: string; by: string; settled: string | null; reclassified: number }
export interface TsPolicy { id: string; objective: string; strategy: string; hedged_risk: string; instrument: string; ratio_bp: number; method: string; by: string; validatedBy: string | null; at: string }
export interface TsMark { date: string; rate: TsRate; fv: number; hyp: number; reserve: number; offsetBp: number | null; by: string }
export interface TsForward { id: string; name: string; buy: string; notional: number; sell: string; rate: TsRate; trade: string; maturity: string; by: string; approvedBy: string | null; marks: TsMark[]; hedge: { policy: string; exposure: string; from: string; ended: string | null } | null; settled: { date: string; bankRef: string } | null }
export interface TsCovTest { borrowing: string; day: string; rows: { id: string; kind: string; value: number | null; limit: number; state: "pass" | "warn" | "breach" | "no_figure" }[]; ebitda: number; netDebt: number; interest: number; cash: number; typed: string | null; by: string }
export interface TsFlow { currency: string; day: string; amount: number; label: string; ref: string }
export interface TsLadder { day: string; buckets: string[]; currencies: { currency: string; opening: number; cells: number[]; running: number[]; lowest: number }[] }

// ---- whole-number helpers ----------------------------------------------------------------------------------------------------
const TS_SCALE = 10n ** 18n;
const bAbs = (x: bigint): bigint => (x < 0n ? -x : x);
/** a × b / d rounded half away from zero, all in BigInt. */
const bRound = (a: bigint, d: bigint): bigint => { const q = bAbs(a) / bAbs(d), r = bAbs(a) % bAbs(d), s = (a < 0n) !== (d < 0n) ? -1n : 1n; return s * (q + (2n * r >= bAbs(d) ? 1n : 0n)); };
/** The effective rate per period of a series of cash flows against the amount at the start, as a fraction of TS_SCALE: the rate at which
 *  the flows discount exactly to the start. Found by halving the interval with whole numbers; null when the flows do not cover it. */
export function tsEffectiveRate(start: number, flows: readonly number[]): bigint | null {
  if (start <= 0 || !flows.length || flows.reduce((t, f) => t + f, 0) < start) return null;
  const n = flows.length, S = BigInt(start);
  /** Σ f_i / (1 + r)^(i+1) above the start? Both sides times (TS_SCALE + R)^n, so only whole numbers are compared. */
  const npvAbove = (R: bigint): boolean => {
    const g = TS_SCALE + R; let lhs = 0n;
    for (let i = 0; i < n; i++) lhs += BigInt(flows[i]!) * TS_SCALE ** BigInt(i + 1) * g ** BigInt(n - 1 - i);
    return lhs > S * g ** BigInt(n);
  };
  let lo = 0n, hi = TS_SCALE;
  for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2n; if (npvAbove(m)) lo = m; else hi = m; }
  return (lo + hi) / 2n;
}
/** Interest for one period on a carrying amount at the effective rate, rounded once. */
export const tsInterest = (carrying: number, R: bigint): number => Number(bRound(BigInt(carrying) * R, TS_SCALE));
/** The rate as a percentage with four decimals, for people (never used in a calculation). */
export const tsRatePct = (R: bigint): string => { const bp6 = bRound(R * 1000000n, TS_SCALE); const s = bp6.toString().padStart(5, "0"); return `${s.slice(0, -4)}.${s.slice(-4)}`; };

/** The classification of a debt investment under the framework in use. */
export function tsClassify(framework: TsFramework, model: string, sppi: boolean, intent: string): string | null {
  if (framework === "ifrs9") return !sppi ? "fvtpl" : model === "hold_to_collect" ? "amortised_cost" : model === "hold_to_collect_and_sell" ? "fvoci" : "fvtpl";
  return (TI.investment.classes.us_gaap as readonly string[]).includes(intent) ? intent : null;
}
const AMORTISED = ["amortised_cost", "held_to_maturity"];
const dayCountShare = (dc: TsDayCount, from: string, to: string, months: number): [number, number] =>
  dc === "30_360" ? [months * 30, 360] : [dayNumber(to) - dayNumber(from), dc === "act_360" ? 360 : 365];
const okDay = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && fromDayNumber(dayNumber(d)) === d;
const tsWhole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n);

/** The periods of an instrument from its start to its maturity, every so many months. */
function periods(start: string, maturity: string, every: number): [string, string][] {
  const out: [string, string][] = []; let a = start;
  for (let k = 1; out.length < 1200; k++) { const b = addMonths(start, k * every); out.push([a, b > maturity ? maturity : b]); if (b >= maturity) break; a = b; }
  return out;
}
/** The contractual schedule of a borrowing or investment: coupon on the principal outstanding, repayments, and interest at the
 *  effective rate on the carrying amount; the last period takes what is left so the carrying amount ends at nothing. */
export function tsSchedule(o: { principal: number; start: number; rateBp: number; dayCount: TsDayCount; every: number; from: string; maturity: string; repayment: string }): { rate: bigint; rows: TsRow[] } | null {
  const ps = periods(o.from, o.maturity, o.every), n = ps.length;
  const repaid = ps.map((_, i) => (o.repayment === "equal_principal" ? (i === n - 1 ? o.principal - Math.floor(o.principal / n) * (n - 1) : Math.floor(o.principal / n)) : i === n - 1 ? o.principal : 0));
  let out = o.principal; const coupons: number[] = [];
  ps.forEach(([a, b], i) => { const [num, den] = dayCountShare(o.dayCount, a, b, o.every); coupons.push(mulDiv(out, o.rateBp * num, 10000 * den)); out -= repaid[i]!; });
  const flows = coupons.map((c, i) => c + repaid[i]!), R = tsEffectiveRate(o.start, flows);
  if (R === null) return null;
  let carrying = o.start; const rows: TsRow[] = [];
  ps.forEach(([a, b], i) => {
    const interest = i === n - 1 ? flows[i]! - carrying : tsInterest(carrying, R), closing = carrying + interest - flows[i]!;
    rows.push({ n: i + 1, from: a, to: b, opening: carrying, interest, coupon: coupons[i]!, principal: repaid[i]!, closing, posted: false });
    carrying = closing;
  });
  return { rate: R, rows };
}

export class LiveTreasury {
  borrowings: TsBorrowing[] = []; investments: TsInvestment[] = []; exposures: TsExposure[] = []; policies: TsPolicy[] = []; forwards: TsForward[] = [];
  tests: TsCovTest[] = []; log: { n: number; at: string; who: string; what: string; ref: string; ok: boolean }[] = [];
  private seq = 0;
  constructor(public books: LiveBooks, public people: readonly { id: string; role: string }[], public now: () => string = () => new Date().toISOString().slice(0, 19) + "Z") {}
  private role(who: string): string { return this.people.find((p) => p.id === who)?.role ?? ""; }
  private may(who: string, roles: readonly string[]): boolean { return roles.includes(this.role(who)); }
  private note(who: string, what: string, ref: string, ok: boolean): void { this.log.push({ n: this.log.length + 1, at: this.now(), who, what, ref, ok }); }
  private next(p: string): string { return `${p}${++this.seq}`; }
  private no(why: string, who = "", what = "", ref = ""): TsRes { if (who) this.note(who, what, ref, false); return { ok: false, why }; }
  get base(): string { return this.books.gl.entity.currency; }
  /** Only an owner, manager or accountant reads the treasury; every look is logged, refusals included. */
  view(who: string, what = "view"): boolean { const ok = this.may(who, TREASURY.read); this.note(who, what, "", ok); return ok; }
  private approve<T extends { by: string; approvedBy: string | null }>(x: T | undefined, who: string, what: string, id: string): TsRes {
    if (!x) return this.no("ts_why_state");
    if (!this.may(who, TI.approve)) return this.no("ts_why_role", who, what, id);
    if (x.by === who) return this.no("ts_why_own", who, what, id);
    if (x.approvedBy) return this.no("ts_why_state");
    x.approvedBy = who; this.note(who, what, id, true); return { ok: true, id };
  }
  private post(key: string, date: string, ref: string, lines: Line[], by: string): TsRes {
    const clean = lines.filter(([, d, c]) => d || c);
    const r = this.books.sendKeyed({ date, lines: clean, ref, by, key });
    return r.ok ? { ok: true, id: r.id! } : { ok: false, why: r.why ?? "ts_why_books" };
  }

  // ---- borrowings and covenants (TRS-001) ---------------------------------------------------------------------------------------
  addBorrowing(o: { name: string; kind: string; lenders: { name: string; bp: number }[]; principal: number; fees: number; rateBp: number; dayCount: TsDayCount; every: number; start: string; maturity: string; repayment: string; covenants?: { kind: string; limit: number }[] }, by: string): TsRes {
    if (!this.may(by, TI.set_up)) return this.no("ts_why_role", by, "borrowing", "");
    if (!o.name.trim()) return this.no("ts_why_name");
    if (!(TI.borrowing.kinds as readonly string[]).includes(o.kind) || !(TI.borrowing.repayment as readonly string[]).includes(o.repayment)) return this.no("ts_why_kind");
    if (!o.lenders.length || o.lenders.some((l) => !l.name.trim() || !tsWhole(l.bp) || l.bp <= 0) || o.lenders.reduce((t, l) => t + l.bp, 0) !== 10000) return this.no("ts_why_lenders");
    if (!tsWhole(o.principal) || o.principal <= 0 || !tsWhole(o.fees) || o.fees < 0 || o.fees >= o.principal) return this.no("ts_why_amount");
    if (!tsWhole(o.rateBp) || o.rateBp < 0 || o.rateBp > 100000) return this.no("ts_why_rate");
    if (!(TI.day_counts as readonly string[]).includes(o.dayCount) || !(TI.every_months as readonly number[]).includes(o.every)) return this.no("ts_why_terms");
    if (!okDay(o.start) || !okDay(o.maturity) || o.maturity <= o.start) return this.no("ts_why_day");
    const covenants: TsCovenant[] = [];
    for (const c of o.covenants ?? []) { if (!(c.kind in TI.covenants.kinds) || !tsWhole(c.limit) || c.limit < 0) return this.no("ts_why_covenant"); covenants.push({ id: this.next("TC"), kind: c.kind, limit: c.limit }); }
    const b: TsBorrowing = { id: this.next("TB"), name: o.name.trim(), kind: o.kind, lenders: o.lenders.map((l) => ({ name: l.name.trim(), bp: l.bp })), currency: this.base, principal: o.principal, fees: o.fees, rateBp: o.rateBp, dayCount: o.dayCount, every: o.every, start: o.start, maturity: o.maturity, repayment: o.repayment, covenants, by, approvedBy: null, drawn: false, posted: [] };
    if (!this.schedule(b)) return this.no("ts_why_cash_flows");
    this.borrowings.push(b); this.note(by, "borrowing", b.id, true); return { ok: true, id: b.id };
  }
  approveBorrowing(id: string, who: string): TsRes { return this.approve(this.borrowings.find((b) => b.id === id), who, "approve", id); }
  schedule(b: TsBorrowing): { rate: bigint; rows: TsRow[] } | null {
    const s = tsSchedule({ principal: b.principal, start: b.principal - b.fees, rateBp: b.rateBp, dayCount: b.dayCount, every: b.every, from: b.start, maturity: b.maturity, repayment: b.repayment });
    if (s) s.rows.forEach((r) => (r.posted = b.posted.includes(r.n)));
    return s;
  }
  /** Each lender's share of the principal, whole minor units adding up exactly (the last lender takes what is left). */
  shares(id: string): { name: string; amount: number }[] {
    const b = this.borrowings.find((x) => x.id === id); if (!b) return [];
    let left = b.principal;
    return b.lenders.map((l, i) => { const a = i === b.lenders.length - 1 ? left : mulDiv(b.principal, l.bp, 10000); left -= a; return { name: l.name, amount: a }; });
  }
  draw(id: string, by: string): TsRes {
    const b = this.borrowings.find((x) => x.id === id);
    if (!b || !b.approvedBy || b.drawn) return this.no("ts_why_state");
    if (!this.may(by, TI.set_up)) return this.no("ts_why_role", by, "draw", id);
    const net = b.principal - b.fees, r = this.post(`trs:${id}:draw`, b.start, b.name, [[ACC.bank, net, 0], [ACC.borrowing, 0, net]], by);
    if (r.ok) { b.drawn = true; this.note(by, "draw", id, true); }
    return r;
  }
  /** One period of a borrowing, in order, once: interest at the effective rate, the coupon and any repayment from the bank. */
  postBorrowingPeriod(id: string, n: number, by: string): TsRes {
    const b = this.borrowings.find((x) => x.id === id), s = b && this.schedule(b), row = s?.rows[n - 1];
    if (!b || !b.drawn || !row || row.posted || b.posted.length !== n - 1) return this.no("ts_why_state");
    if (!this.may(by, TI.set_up)) return this.no("ts_why_role", by, "period", id);
    const toCarrying = row.interest - row.coupon - row.principal;
    const r = this.post(`trs:${id}:p${n}`, row.to, `${b.name} ${n}`, [[ACC.interest_expense, row.interest, 0], [ACC.bank, 0, row.coupon + row.principal], toCarrying >= 0 ? [ACC.borrowing, 0, toCarrying] : [ACC.borrowing, -toCarrying, 0]], by);
    if (r.ok) { b.posted.push(n); this.note(by, "period", id, true); }
    return r;
  }
  private balance(codes: readonly string[], to: string, from = "0000-00-00", credit = false): number {
    let s = 0;
    for (const e of this.books.entries) {
      if (e.date > to || e.date <= from || !this.books.inLedger(e)) continue;
      for (const [a, d, c] of e.lines) if (codes.includes(a) || codes.some((x) => a.startsWith(`${x}.`))) s += credit ? c - d : d - c;
    }
    return s;
  }
  /** Earnings before interest, tax, depreciation and impairment over the twelve months to the day, from the books. */
  ebitda(day: string): number {
    const from = fromDayNumber(dayNumber(addMonths(day, -12))), skip = new Set([ACC.interest_expense, "6610", "6500", "6510", "6910", ACC.credit_loss, ACC.interest_income, ACC.derivative_gain, ACC.derivative_loss]);
    const chart = CHART as Record<string, { group: string }>;
    const inc = Object.keys(chart).filter((k) => ["income", "other_income"].includes(chart[k]!.group) && !skip.has(k));
    const exp = Object.keys(chart).filter((k) => ["expense", "cost_of_sales"].includes(chart[k]!.group) && !skip.has(k));
    return this.balance(inc, day, from, true) - this.balance(exp, day, from);
  }
  /** The covenants of a borrowing tested on a day; EBITDA may be typed with its evidence when the books do not hold a year. */
  testCovenants(id: string, day: string, by: string, typed?: { ebitda: number; evidence: string }): TsRes {
    const b = this.borrowings.find((x) => x.id === id);
    if (!b || !okDay(day)) return this.no("ts_why_state");
    if (!this.may(by, TI.set_up)) return this.no("ts_why_role", by, "covenant", id);
    if (typed && (!tsWhole(typed.ebitda) || !typed.evidence.trim())) return this.no("ts_why_evidence");
    const cashCodes = Object.keys(CHART).filter((k) => (CHART as Record<string, { group: string }>)[k]!.group === "cash");
    const cash = this.balance(cashCodes, day), debt = this.balance([ACC.borrowing], day, "0000-00-00", true), netDebt = debt - cash;
    const ebitda = typed ? typed.ebitda : this.ebitda(day), interest = this.balance([ACC.interest_expense, "6610"], day, fromDayNumber(dayNumber(addMonths(day, -12))));
    const warn = TI.covenants.warn_headroom_bp, kinds = TI.covenants.kinds as Record<string, string>;
    const rows = b.covenants.map((c) => {
      const value = c.kind === "net_debt_to_ebitda" ? (ebitda > 0 ? Math.max(0, mulDiv(netDebt, 10000, ebitda)) : null) : c.kind === "interest_cover" ? (interest > 0 ? mulDiv(ebitda, 10000, interest) : null) : cash;
      const max = kinds[c.kind] === "max";
      const state: TsCovTest["rows"][number]["state"] = value === null ? "no_figure" : max ? (value > c.limit ? "breach" : value > mulDiv(c.limit, 10000 - warn, 10000) ? "warn" : "pass") : (value < c.limit ? "breach" : value < mulDiv(c.limit, 10000 + warn, 10000) ? "warn" : "pass");
      return { id: c.id, kind: c.kind, value, limit: c.limit, state };
    });
    this.tests.push({ borrowing: id, day, rows, ebitda, netDebt, interest, cash, typed: typed ? typed.evidence.trim() : null, by });
    this.note(by, rows.some((r) => r.state === "breach") ? "breach" : "covenant", id, true);
    return { ok: true, id };
  }
  lastTest(id: string): TsCovTest | undefined { return this.tests.filter((t) => t.borrowing === id).at(-1); }

  // ---- debt investments and credit loss (TRS-003) -------------------------------------------------------------------------------
  addInvestment(o: { name: string; issuer: string; face: number; price: number; couponBp: number; dayCount: TsDayCount; every: number; start: string; maturity: string; model: string; sppi: boolean; intent?: string; framework: TsFramework }, by: string): TsRes {
    if (!this.may(by, TI.set_up)) return this.no("ts_why_role", by, "investment", "");
    if (!o.name.trim() || !o.issuer.trim()) return this.no("ts_why_name");
    if (!tsWhole(o.face) || o.face <= 0 || !tsWhole(o.price) || o.price <= 0) return this.no("ts_why_amount");
    if (!tsWhole(o.couponBp) || o.couponBp < 0 || !(TI.day_counts as readonly string[]).includes(o.dayCount) || !(TI.every_months as readonly number[]).includes(o.every)) return this.no("ts_why_terms");
    if (!okDay(o.start) || !okDay(o.maturity) || o.maturity <= o.start) return this.no("ts_why_day");
    if (!(TI.frameworks as readonly string[]).includes(o.framework) || !(TI.investment.business_models as readonly string[]).includes(o.model)) return this.no("ts_why_kind");
    const cls = tsClassify(o.framework, o.model, o.sppi, o.intent ?? "");
    if (!cls) return this.no("ts_why_intent");
    const v: TsInvestment = { id: this.next("TI"), name: o.name.trim(), issuer: o.issuer.trim(), currency: this.base, face: o.face, price: o.price, couponBp: o.couponBp, dayCount: o.dayCount, every: o.every, start: o.start, maturity: o.maturity, model: o.model, sppi: o.sppi, intent: o.intent ?? "", framework: o.framework, cls, stage: o.framework === "us_gaap" ? "lifetime" : 1, pd12Bp: 0, pdLifeBp: 0, lgdBp: 0, riskSource: "", allowance: 0, by, approvedBy: null, bought: false, posted: [], fvAdj: 0, fair: [], sold: null };
    if (!this.invSchedule(v)) return this.no("ts_why_cash_flows");
    this.investments.push(v); this.note(by, "investment", v.id, true); return { ok: true, id: v.id };
  }
  approveInvestment(id: string, who: string): TsRes { return this.approve(this.investments.find((v) => v.id === id), who, "approve", id); }
  invSchedule(v: TsInvestment): { rate: bigint; rows: TsRow[] } | null {
    const s = tsSchedule({ principal: v.face, start: v.price, rateBp: v.couponBp, dayCount: v.dayCount, every: v.every, from: v.start, maturity: v.maturity, repayment: "bullet" });
    if (s) s.rows.forEach((r) => (r.posted = v.posted.includes(r.n)));
    return s;
  }
  /** Buying an investment into the books at its price, whatever its class; one measured at fair value is then remeasured. */
  buy(id: string, by: string): TsRes {
    const v = this.investments.find((x) => x.id === id);
    if (!v || !v.approvedBy || v.bought) return this.no("ts_why_state");
    if (!this.may(by, TI.set_up)) return this.no("ts_why_role", by, "buy", id);
    const r = this.post(`trs:${id}:buy`, v.start, v.name, [[ACC.investment, v.price, 0], [ACC.bank, 0, v.price]], by);
    if (r.ok) { v.bought = true; this.note(by, "buy", id, true); }
    return r;
  }
  gross(v: TsInvestment): number { const s = this.invSchedule(v)!; return v.posted.length ? s.rows[v.posted.length - 1]!.closing : v.price; }
  postInvestmentPeriod(id: string, n: number, by: string): TsRes {
    const v = this.investments.find((x) => x.id === id), s = v && this.invSchedule(v), row = s?.rows[n - 1];
    if (!v || !v.bought || !row || row.posted || v.posted.length !== n - 1) return this.no("ts_why_state");
    if (!this.may(by, TI.set_up)) return this.no("ts_why_role", by, "period", id);
    // a credit-impaired investment (stage 3) earns interest on its net amount; the gross keeps its schedule
    const interest = v.stage === 3 ? tsInterest(row.opening - v.allowance, s!.rate) : row.interest, toGross = row.interest - row.coupon - row.principal;
    const lines: Line[] = [[ACC.bank, row.coupon + row.principal, 0], toGross >= 0 ? [ACC.investment, toGross, 0] : [ACC.investment, 0, -toGross], [ACC.interest_income, 0, interest]];
    if (interest !== row.interest) lines.push(interest < row.interest ? [ACC.allowance, row.interest - interest, 0] : [ACC.allowance, 0, interest - row.interest]);
    const r = this.post(`trs:${id}:p${n}`, row.to, `${v.name} ${n}`, lines, by);
    if (r.ok) { v.posted.push(n); if (interest !== row.interest) v.allowance -= row.interest - interest; this.note(by, "period", id, true); }
    return r;
  }
  /** The credit risk of an investment as the business records it, with its source: the stage and the probabilities of default. */
  setRisk(id: string, o: { stage: number | "lifetime"; pd12Bp: number; pdLifeBp: number; lgdBp: number; source: string }, by: string): TsRes {
    const v = this.investments.find((x) => x.id === id); if (!v) return this.no("ts_why_state");
    if (!this.may(by, TI.set_up)) return this.no("ts_why_role", by, "risk", id);
    if (!(TI.investment.stages[v.framework] as readonly (number | string)[]).includes(o.stage)) return this.no("ts_why_stage");
    for (const bp of [o.pd12Bp, o.pdLifeBp, o.lgdBp]) if (!tsWhole(bp) || bp < 0 || bp > 10000) return this.no("ts_why_rate");
    if (o.pdLifeBp < o.pd12Bp) return this.no("ts_why_pd");
    if (!o.source.trim()) return this.no("ts_why_evidence");
    Object.assign(v, { stage: o.stage, pd12Bp: o.pd12Bp, pdLifeBp: o.pdLifeBp, lgdBp: o.lgdBp, riskSource: o.source.trim() }); this.note(by, "risk", id, true); return { ok: true, id };
  }
  /** The expected credit loss: exposure × probability of default × loss given default, 12 months in stage 1, lifetime otherwise. */
  expectedLoss(id: string): number {
    const v = this.investments.find((x) => x.id === id); if (!v) return 0;
    const pd = v.stage === 1 ? v.pd12Bp : v.pdLifeBp;
    return mulDiv(this.gross(v), pd * v.lgdBp, 100000000);
  }
  postCreditLoss(id: string, date: string, by: string): TsRes {
    const v = this.investments.find((x) => x.id === id);
    if (!v || !v.bought || !v.riskSource) return this.no("ts_why_state");
    if (!this.may(by, TI.set_up)) return this.no("ts_why_role", by, "credit_loss", id);
    const target = this.expectedLoss(id), d = target - v.allowance;
    if (!d) return { ok: true, value: 0 };
    const r = this.post(`trs:${id}:ecl:${date}`, date, `${v.name}`, d > 0 ? [[ACC.credit_loss, d, 0], [ACC.allowance, 0, d]] : [[ACC.allowance, -d, 0], [ACC.credit_loss, 0, -d]], by);
    if (r.ok) { v.allowance = target; this.note(by, "credit_loss", id, true); }
    return { ...r, value: d };
  }

  // ---- fair value: remeasurement and sale -------------------------------------------------------------------------------------------
  private toOci(v: TsInvestment): boolean { return (TI.investment.fair_value.to_oci as readonly string[]).includes(v.cls); }
  /** The fair value carrying amount: the amortised cost (gross) plus the fair value adjustment. */
  carrying(id: string): number { const v = this.investments.find((x) => x.id === id); return v ? this.gross(v) + v.fvAdj : 0; }
  /** Remeasures an investment at fair value to the value the business records, with its source and level: the change goes to the
   *  fair value reserve (other comprehensive income) or to profit or loss, posted once for a second person. */
  remeasure(id: string, o: { day: string; value: number; source: string; level: number }, by: string): TsRes {
    const v = this.investments.find((x) => x.id === id);
    if (!v || !v.bought || v.sold) return this.no("ts_why_state");
    if (!(TI.investment.fair_value.classes as readonly string[]).includes(v.cls)) return this.no("ts_why_amortised");
    if (!this.may(by, TI.set_up)) return this.no("ts_why_role", by, "fair_value", id);
    if (!okDay(o.day) || v.fair.some((f) => f.day >= o.day)) return this.no("ts_why_day");
    if (!tsWhole(o.value) || o.value <= 0) return this.no("ts_why_amount");
    if (!(TI.investment.fair_value.sources as readonly string[]).includes(o.source) || !(TI.investment.fair_value.levels as readonly number[]).includes(o.level)) return this.no("ts_why_evidence");
    const d = o.value - this.carrying(id);
    let pending: string | undefined;
    if (d) {
      const other = this.toOci(v) ? ACC.fv_reserve : d > 0 ? ACC.fv_gain : ACC.fv_loss;
      const r = this.post(`trs:${id}:fv:${o.day}`, o.day, `${v.name}`, d > 0 ? [[ACC.fv_adjustment, d, 0], [other, 0, d]] : [[other, -d, 0], [ACC.fv_adjustment, 0, -d]], by);
      if (!r.ok) return r;
      pending = r.id;
    }
    v.fvAdj += d; v.fair.push({ day: o.day, value: o.value, source: o.source, level: o.level }); this.note(by, "fair_value", id, true);
    return pending ? { ok: true, id: pending, value: d } : { ok: true, value: d };   // the posting waiting for a second person (none when the value did not move)
  }
  /** Sells an investment: proceeds to the bank, the carrying amount out, the reserve built up moved to profit or loss, and the rest a
   *  gain or loss, posted once for a second person. */
  sell(id: string, o: { day: string; proceeds: number }, by: string): TsRes {
    const v = this.investments.find((x) => x.id === id);
    if (!v || !v.bought || v.sold) return this.no("ts_why_state");
    if (!this.may(by, TI.set_up)) return this.no("ts_why_role", by, "sell", id);
    if (!okDay(o.day) || o.day < v.start) return this.no("ts_why_day");
    if (!tsWhole(o.proceeds) || o.proceeds <= 0) return this.no("ts_why_amount");
    const g = this.gross(v), f = v.fvAdj, a = v.allowance, oci = this.toOci(v);
    const pl = o.proceeds + a - g - (oci ? 0 : f);
    const lines: Line[] = [[ACC.bank, o.proceeds, 0], [ACC.allowance, a, 0], [ACC.investment, 0, g], f >= 0 ? [ACC.fv_adjustment, 0, f] : [ACC.fv_adjustment, -f, 0]];
    if (oci && f) lines.push(f > 0 ? [ACC.fv_reserve, f, 0] : [ACC.fv_reserve, 0, -f]);
    if (pl) lines.push(pl > 0 ? [ACC.fv_gain, 0, pl] : [ACC.fv_loss, -pl, 0]);
    const r = this.post(`trs:${id}:sold`, o.day, `${v.name}`, lines, by);
    if (!r.ok) return r;
    v.sold = o.day; this.note(by, "sell", id, true);
    return { ok: true, ...(r.id ? { id: r.id } : {}), value: pl };
  }

  // ---- exposures, forwards and hedges (TRS-002) ---------------------------------------------------------------------------------
  addExposure(o: { kind: "payable" | "receivable"; currency: string; amount: number; due: string; ref: string }, by: string): TsRes {
    if (!this.may(by, TI.set_up)) return this.no("ts_why_role", by, "exposure", "");
    if (glDecimals(o.currency) === null || o.currency === this.base) return this.no("ts_why_currency");
    if (!tsWhole(o.amount) || o.amount <= 0) return this.no("ts_why_amount");
    if (!okDay(o.due) || !o.ref.trim() || !["payable", "receivable"].includes(o.kind)) return this.no("ts_why_day");
    const x: TsExposure = { id: this.next("TE"), kind: o.kind, currency: o.currency, amount: o.amount, due: o.due, ref: o.ref.trim(), by, settled: null, reclassified: 0 };
    this.exposures.push(x); this.note(by, "exposure", x.id, true); return { ok: true, id: x.id };
  }
  addPolicy(o: { objective: string; strategy: string; hedged_risk: string; instrument: string; ratio_bp: number; method: string }, by: string): TsRes {
    if (!this.may(by, TI.set_up)) return this.no("ts_why_role", by, "policy", "");
    for (const f of TI.derivatives.policy_fields) { const v = (o as unknown as Record<string, unknown>)[f]; if (f === "ratio_bp" ? !tsWhole(v) || (v as number) <= 0 : !String(v ?? "").trim()) return this.no("ts_why_policy_field"); }
    const p: TsPolicy = { id: this.next("TP"), ...o, by, validatedBy: null, at: this.now() };
    this.policies.push(p); this.note(by, "policy", p.id, true); return { ok: true, id: p.id };
  }
  validatePolicy(id: string, who: string): TsRes {
    const p = this.policies.find((x) => x.id === id);
    if (!p || p.validatedBy) return this.no("ts_why_state");
    if (!this.may(who, TI.approve)) return this.no("ts_why_role", who, "validate", id);
    if (p.by === who) return this.no("ts_why_own", who, "validate", id);
    p.validatedBy = who; this.note(who, "validate", id, true); return { ok: true, id };
  }
  addForward(o: { name: string; buy: string; notional: number; rate: TsRate; trade: string; maturity: string }, by: string): TsRes {
    if (!this.may(by, TI.set_up)) return this.no("ts_why_role", by, "forward", "");
    if (!o.name.trim()) return this.no("ts_why_name");
    if (glDecimals(o.buy) === null || o.buy === this.base) return this.no("ts_why_currency");
    if (!tsWhole(o.notional) || o.notional <= 0) return this.no("ts_why_amount");
    if (!tsWhole(o.rate.num) || !tsWhole(o.rate.den) || o.rate.num <= 0 || o.rate.den <= 0 || !o.rate.source.trim()) return this.no("ts_why_rate");
    if (!okDay(o.trade) || !okDay(o.maturity) || o.maturity <= o.trade) return this.no("ts_why_day");
    const f: TsForward = { id: this.next("TF"), name: o.name.trim(), buy: o.buy, notional: o.notional, sell: this.base, rate: { ...o.rate, source: o.rate.source.trim() }, trade: o.trade, maturity: o.maturity, by, approvedBy: null, marks: [], hedge: null, settled: null };
    this.forwards.push(f); this.note(by, "forward", f.id, true); return { ok: true, id: f.id };
  }
  approveForward(id: string, who: string): TsRes { return this.approve(this.forwards.find((f) => f.id === id), who, "approve", id); }
  /** What the base currency pays at maturity: the notional at the contract rate, rounded once. */
  sellAmount(f: TsForward): number { return this.convert(f.notional, f.buy, f.rate); }
  private convert(amount: number, cur: string, r: { num: number; den: number }): number {
    const shift = (glDecimals(this.base) ?? 2) - (glDecimals(cur) ?? 2);
    return shift >= 0 ? mulDiv(amount, r.num * 10 ** shift, r.den) : mulDiv(amount, r.num, r.den * 10 ** -shift);
  }
  /** A value in the base currency of buying an amount at a new forward rate instead of the contract rate. */
  private valueAt(amount: number, cur: string, contract: { num: number; den: number }, now: { num: number; den: number }): number { return this.convert(amount, cur, now) - this.convert(amount, cur, contract); }
  /** Designating a forward as the hedge of an exposure: only under a validated policy, documented from its first day onward. */
  designate(id: string, o: { policy: string; exposure: string; from: string }, by: string): TsRes {
    const f = this.forwards.find((x) => x.id === id), p = this.policies.find((x) => x.id === o.policy), x = this.exposures.find((e) => e.id === o.exposure);
    if (!f || !f.approvedBy || f.hedge || f.settled) return this.no("ts_why_state");
    if (!this.may(by, TI.set_up)) return this.no("ts_why_role", by, "designate", id);
    if (!p || !p.validatedBy) return this.no("ts_why_policy", by, "designate", id);
    if (!x || x.currency !== f.buy || x.kind !== "payable" || x.settled) return this.no("ts_why_hedged_item");
    if (!okDay(o.from) || o.from < f.trade || (f.marks.at(-1) && o.from < f.marks.at(-1)!.date)) return this.no("ts_why_day");
    f.hedge = { policy: p.id, exposure: x.id, from: o.from, ended: null }; this.note(by, "designate", id, true); return { ok: true, id };
  }
  /** Measuring a forward on a day from a forward rate with its source. Undesignated: the whole change to profit or loss. Designated:
   *  dollar offset against the hedged amount at the same rates; inside the band the effective part goes to the reserve, outside the
   *  band the hedge ends from that day and the change goes to profit or loss. */
  mark(id: string, o: { date: string; rate: TsRate }, by: string): TsRes {
    const f = this.forwards.find((x) => x.id === id);
    if (!f || !f.approvedBy || f.settled) return this.no("ts_why_state");
    if (!this.may(by, TI.set_up)) return this.no("ts_why_role", by, "mark", id);
    if (!okDay(o.date) || o.date < f.trade || o.date > f.maturity || (f.marks.at(-1) && o.date <= f.marks.at(-1)!.date)) return this.no("ts_why_day");
    if (!tsWhole(o.rate.num) || !tsWhole(o.rate.den) || o.rate.num <= 0 || o.rate.den <= 0 || !o.rate.source.trim()) return this.no("ts_why_rate");
    const prev = f.marks.at(-1), fv = this.valueAt(f.notional, f.buy, f.rate, o.rate);
    const h = f.hedge && !f.hedge.ended ? f.hedge : null, x = h ? this.exposures.find((e) => e.id === h.exposure)! : null;
    const hyp = x ? this.valueAt(x.amount, x.currency, f.rate, o.rate) : 0;
    let reserve = prev?.reserve ?? 0, offsetBp: number | null = null;
    if (h) {
      offsetBp = hyp ? mulDiv(hyp < 0 ? -fv : fv, 10000, Math.abs(hyp)) : null;
      const [lo, hi] = TI.derivatives.effective_band_bp;
      if (offsetBp !== null && offsetBp >= lo! && offsetBp <= hi!) reserve = Math.sign(fv) * Math.min(Math.abs(fv), Math.abs(hyp));
      else if (offsetBp !== null || fv) h.ended = o.date;
    }
    const prevFv = prev?.fv ?? 0, dRes = reserve - (prev?.reserve ?? 0), dPl = fv - prevFv - dRes;
    const position = (v: number): Line[] => (v >= 0 ? [[ACC.derivative_asset, v, 0]] : [[ACC.derivative_liability, 0, -v]]);
    const lines: Line[] = [...position(fv), ...position(prevFv).map(([a, d, c]) => [a, c, d] as Line),
      dRes >= 0 ? [ACC.hedge_reserve, 0, dRes] : [ACC.hedge_reserve, -dRes, 0], dPl >= 0 ? [ACC.derivative_gain, 0, dPl] : [ACC.derivative_loss, -dPl, 0]];
    const net = new Map<string, number>(); for (const [a, d, c] of lines) net.set(a, (net.get(a) ?? 0) + d - c);
    const r: TsRes = [...net].some(([, v]) => v) ? this.post(`trs:${id}:m:${o.date}`, o.date, f.name, [...net].sort(([a], [b]) => a.localeCompare(b)).map(([a, v]) => (v >= 0 ? [a, v, 0] : [a, 0, -v]) as Line), by) : { ok: true };
    if (!r.ok) return r;
    f.marks.push({ date: o.date, rate: { ...o.rate, source: o.rate.source.trim() }, fv, hyp, reserve, offsetBp, by }); this.note(by, "mark", id, true);
    return { ...r, value: fv };   // id: the journal waiting for its second person
  }
  /** Settlement at maturity, net in the base currency, only on the bank's confirmation reference; the last mark is the settlement rate. */
  settle(id: string, o: { date: string; bankRef: string }, by: string): TsRes {
    const f = this.forwards.find((x) => x.id === id), last = f?.marks.at(-1);
    if (!f || f.settled || !last || last.date !== f.maturity || o.date < f.maturity) return this.no("ts_why_state");
    if (!this.may(by, TI.set_up)) return this.no("ts_why_role", by, "settle", id);
    if (!o.bankRef.trim()) return this.no("ts_why_bank");
    const r = this.post(`trs:${id}:settle`, o.date, `${f.name} ${o.bankRef.trim()}`, last.fv >= 0 ? [[ACC.bank, last.fv, 0], [ACC.derivative_asset, 0, last.fv]] : [[ACC.derivative_liability, -last.fv, 0], [ACC.bank, 0, -last.fv]], by);
    if (r.ok) { f.settled = { date: o.date, bankRef: o.bankRef.trim() }; this.note(by, "settle", id, true); }
    return r;
  }
  /** The hedged payment is made: the reserve for it goes to profit or loss, once. */
  paid(exposureId: string, date: string, by: string): TsRes {
    const x = this.exposures.find((e) => e.id === exposureId);
    if (!x || x.settled || !okDay(date)) return this.no("ts_why_state");
    if (!this.may(by, TI.set_up)) return this.no("ts_why_role", by, "paid", exposureId);
    if (this.forwards.some((f) => f.hedge?.exposure === x.id && !f.hedge.ended && !f.settled)) return this.no("ts_why_forward_open");
    const reserve = this.forwards.filter((f) => f.hedge?.exposure === x.id).reduce((t, f) => t + (f.marks.at(-1)?.reserve ?? 0), 0);
    const r: TsRes = reserve ? this.post(`trs:${x.id}:reclass`, date, x.ref, reserve > 0 ? [[ACC.hedge_reserve, reserve, 0], [ACC.fx_gain, 0, reserve]] : [[ACC.fx_loss, -reserve, 0], [ACC.hedge_reserve, 0, -reserve]], by) : { ok: true };
    if (!r.ok) return r;
    x.settled = date; x.reclassified = reserve; this.note(by, "paid", x.id, true); return { ...r, value: reserve };
  }

  // ---- currency exposure, the maturity ladder and the liquidity scenario ---------------------------------------------------------
  private bankByCurrency(day: string): Map<string, number> {
    const B = this.books, out = new Map<string, number>();
    for (const code of B.banks.codes()) {
      const cur = B.bankCurrency(code); let s = 0;
      for (const e of B.entries) { if (e.date > day || !B.inLedger(e)) continue; e.lines.forEach(([a, d, c], i) => { if (a !== code) return; const tx = e.cur && e.cur.code === cur && cur !== this.base ? e.cur.tx[i] : null; s += tx ? tx[0] - tx[1] : d - c; }); }
      out.set(cur, (out.get(cur) ?? 0) + s);
    }
    return out;
  }
  exposure(day: string): { currency: string; bank: number; items: number; forwards: number; net: number }[] {
    const curs = new Set<string>([...this.exposures.filter((x) => !x.settled).map((x) => x.currency), ...this.forwards.filter((f) => !f.settled).map((f) => f.buy)]);
    const bank = this.bankByCurrency(day);
    return [...curs].sort().map((cur) => {
      const items = this.exposures.filter((x) => x.currency === cur && !x.settled && x.due >= day).reduce((t, x) => t + (x.kind === "payable" ? -x.amount : x.amount), 0);
      const fw = this.forwards.filter((f) => f.buy === cur && !f.settled && f.maturity >= day).reduce((t, f) => t + f.notional, 0), b = bank.get(cur) ?? 0;
      return { currency: cur, bank: b, items, forwards: fw, net: b + items + fw };
    });
  }
  /** Every contractual flow of the treasury from a day: interest, coupons, repayments, forward settlements and exposures. */
  flows(day: string, scenario?: { accelerate?: string[]; sell?: { id: string; haircutBp: number }[] }): TsFlow[] {
    const out: TsFlow[] = [];
    for (const b of this.borrowings.filter((x) => x.drawn)) {
      const rows = this.schedule(b)!.rows.filter((r) => r.to > day);
      if (scenario?.accelerate?.includes(b.id)) { const owed = rows.reduce((t, r) => t + r.principal, 0); if (owed) out.push({ currency: b.currency, day, amount: -owed, label: `accelerate:${b.name}`, ref: b.id }); continue; }
      for (const r of rows) out.push({ currency: b.currency, day: r.to, amount: -(r.coupon + r.principal), label: `${b.name} ${r.n}`, ref: b.id });
    }
    for (const v of this.investments.filter((x) => x.bought)) {
      const rows = this.invSchedule(v)!.rows.filter((r) => r.to > day), sell = scenario?.sell?.find((s) => s.id === v.id);
      if (sell) { out.push({ currency: v.currency, day, amount: mulDiv(this.gross(v), 10000 - sell.haircutBp, 10000), label: `sell:${v.name}`, ref: v.id }); continue; }
      for (const r of rows) out.push({ currency: v.currency, day: r.to, amount: r.coupon + r.principal, label: `${v.name} ${r.n}`, ref: v.id });
    }
    for (const f of this.forwards.filter((x) => !x.settled && x.approvedBy && x.maturity >= day)) {
      out.push({ currency: f.buy, day: f.maturity, amount: f.notional, label: f.name, ref: f.id }, { currency: f.sell, day: f.maturity, amount: -this.sellAmount(f), label: f.name, ref: f.id });
    }
    for (const x of this.exposures.filter((e) => !e.settled && e.due >= day)) out.push({ currency: x.currency, day: x.due, amount: x.kind === "payable" ? -x.amount : x.amount, label: x.ref, ref: x.id });
    return out.sort((a, b) => a.day.localeCompare(b.day) || a.label.localeCompare(b.label));
  }
  ladder(day: string, scenario?: { accelerate?: string[]; sell?: { id: string; haircutBp: number }[] }): TsLadder | null {
    if (!okDay(day)) return null;
    const edges = TI.ladder.buckets_days as readonly number[], buckets = [...edges.map(String), "later"], fl = this.flows(day, scenario), bank = this.bankByCurrency(day);
    const curs = [...new Set([this.base, ...fl.map((f) => f.currency)])];
    const bucketOf = (d: string): number => { const k = dayNumber(d) - dayNumber(day); const i = edges.findIndex((e) => k <= e); return i < 0 ? edges.length : i; };
    return { day, buckets, currencies: curs.map((cur) => {
      const cells = buckets.map(() => 0); for (const f of fl.filter((x) => x.currency === cur)) cells[bucketOf(f.day)]! += f.amount;
      const opening = bank.get(cur) ?? 0, running: number[] = []; let t = opening; for (const c of cells) { t += c; running.push(t); }
      return { currency: cur, opening, cells, running, lowest: Math.min(opening, ...running) };
    }) };
  }
}

/** The treasury's flows for LynkAcc's cash forecast (ts/src/cashlive.ts), handed in, never brought in as running code. */
export function tsForecastFrom(t: LiveTreasury): { due(from: string, to: string): { ref: string; day: string; currency: string; amount: number; label: string }[] } {
  return { due: (from, to) => t.flows(from).filter((f) => f.day >= from && f.day <= to).map((f) => ({ ref: f.ref, day: f.day, currency: f.currency, amount: f.amount, label: f.label })) };
}
