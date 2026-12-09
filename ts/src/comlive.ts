/** LynkCRM's sales commission engine (enterprise step 5d, Johnny's CRM-10, requirement COM-001; rules in catalog/commission.v1.json,
 *  read through ts/src/commission.generated.ts). Plans with marginal tiers and quotas by quarter, credit from won deals with exact
 *  splits and overlays, statements with clawbacks, disputes and carried totals, a run prepared by one person and approved by
 *  another, one accrual journal to LynkAcc (key com:<run>) approved there by a second person, and payment only through LynkHR's
 *  payroll as the taxable pay kind commission. LynkHR and LynkAcc are doors: they are handed in, never brought in as running code.
 *  Money whole minor units of the organisation's currency, shares basis points. */
import { COMMISSION } from "./commission.generated.js";
import type { LiveBooks } from "./acclive.js";
import type { LivePay } from "./paylive.js";
import type { LiveWorkforce } from "./workforcelive.js";
import { dayNumber, fromDayNumber, mulDiv } from "./books.js";

const CMR = COMMISSION;
type Line = [string, number, number];
export type ComRole = keyof typeof CMR.roles;
export type ComState = (typeof CMR.states)[number];
export interface ComRes { ok: boolean; why?: string; id?: string; value?: number }

/** A tier starts at an attainment (basis points of quota) and pays its rate on the credit up to the next tier's start. */
export interface Tier { fromBp: number; rateBp: number }
export interface ComPlan { id: string; name: string; tiers: Tier[]; cap: number | null; by: string }
export interface CreditPart { person: string; kind: "split" | "overlay"; bp: number; amount: number }
export interface Credit {
  id: string; deal: string; day: string; value: number; parts: CreditPart[]; by: string;
  cancelled: { day: string; reason: string; by: string; clawback: boolean } | null;
  corrections: { by: string; reason: string; was: CreditPart[] }[];
}
export interface StatementLine { credit: string; deal: string; day: string; kind: "split" | "overlay"; amount: number }
export interface Statement {
  person: string; plan: string; quota: number; credited: number; attainmentBp: number;
  tiers: { fromBp: number; rateBp: number; base: number; amount: number }[]; earned: number; capped: number;
  clawbacks: { credit: string; deal: string; amount: number }[]; adjustments: { dispute: string; amount: number }[];
  carriedIn: number; total: number; payable: number; carriedOut: number; lines: StatementLine[]; cc: string;
}
export interface Dispute { id: string; run: string; person: string; reason: string; state: "open" | "accepted" | "rejected"; amount: number; settledBy: string; answer: string }
export interface ComRun {
  id: string; quarter: string; state: ComState; preparedBy: string; approvedBy: string | null;
  statements: Statement[]; journal: string | null; payPeriod: string | null; total: number;
}
/** LynkHR's door: who the people are, who is above whom on a day, and each person's cost centre. */
export interface ComPeople { exists(p: string): boolean; name(p: string): string; above(a: string, p: string, day: string): boolean; costCentre(p: string, day: string): string }

export function comPeopleFromWorkforce(w: LiveWorkforce): ComPeople {
  const cc = (unit: string): string => { let u = w.unit(unit); while (u && !u.costCentre) u = u.parent ? w.unit(u.parent) : undefined; return u?.costCentre ?? ""; };
  return {
    exists: (p) => !!w.person(p), name: (p) => w.person(p)?.name ?? p,
    above: (a, p, day) => w.above(a, p, day),
    costCentre: (p, day) => { const x = w.placed(p, day); return x ? cc(x.unit) : ""; },
  };
}
/** A plain list of people, for an organisation without LynkHR. */
export class ComList implements ComPeople {
  list: { id: string; name: string; manager: string | null; cc: string }[] = [];
  exists(p: string): boolean { return this.list.some((x) => x.id === p); }
  name(p: string): string { return this.list.find((x) => x.id === p)?.name ?? p; }
  above(a: string, p: string): boolean { let m = this.list.find((x) => x.id === p)?.manager ?? null; for (let i = 0; m && i < 50; i++) { if (m === a) return true; m = this.list.find((x) => x.id === m)?.manager ?? null; } return false; }
  costCentre(p: string): string { return this.list.find((x) => x.id === p)?.cc ?? ""; }
}

/** Splits an amount by basis points: each part rounded half away from zero, the last part takes what is left. */
export function comSplit(total: number, bps: readonly number[]): number[] {
  const out: number[] = []; let used = 0;
  bps.forEach((bp, i) => { const n = i === bps.length - 1 ? total - used : mulDiv(total, bp, 10000); out.push(n); used += n; });
  return out;
}
const comDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && fromDayNumber(dayNumber(d)) === d;
/** The quarter of a day, as 2027-Q1. */
export const quarterOf = (d: string): string => `${d.slice(0, 4)}-Q${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1}`;
const quarterOk = (q: string): boolean => /^\d{4}-Q[1-4]$/.test(q);
export const quarterEnd = (q: string): string => { const y = q.slice(0, 4), n = Number(q.slice(6)); return ["", `${y}-03-31`, `${y}-06-30`, `${y}-09-30`, `${y}-12-31`][n]!; };
const quarterStart = (q: string): string => { const y = q.slice(0, 4), n = Number(q.slice(6)); return `${y}-${String((n - 1) * 3 + 1).padStart(2, "0")}-01`; };

/** Marginal tiers: each tier's rate on the credit between its start and the next tier's start, rounded half away from zero. */
export function tierCommission(credited: number, quota: number, tiers: readonly Tier[]): { fromBp: number; rateBp: number; base: number; amount: number }[] {
  return tiers.map((t, i) => {
    const lower = quota > 0 ? mulDiv(quota, t.fromBp, 10000) : (i === 0 ? 0 : Number.MAX_SAFE_INTEGER);
    const next = tiers[i + 1], upper = next ? (quota > 0 ? mulDiv(quota, next.fromBp, 10000) : Number.MAX_SAFE_INTEGER) : Number.MAX_SAFE_INTEGER;
    const base = Math.max(0, Math.min(credited, upper) - lower);
    return { fromBp: t.fromBp, rateBp: t.rateBp, base, amount: mulDiv(base, t.rateBp, 10000) };
  });
}

export class LiveCommission {
  users: { id: string; role: ComRole }[] = [];
  plans: ComPlan[] = []; assigned: { person: string; plan: string; from: string; by: string }[] = [];
  quotas: { person: string; quarter: string; amount: number; by: string }[] = [];
  credits: Credit[] = []; runs: ComRun[] = []; disputes: Dispute[] = [];
  private seq: Record<string, number> = {};
  constructor(public people: ComPeople, private today: () => string) {}
  private next(p: string): string { this.seq[p] = (this.seq[p] ?? 0) + 1; return `${p}-${String(1000 + this.seq[p]).slice(-4)}`; }
  role(u: string): ComRole | "" { return this.users.find((x) => x.id === u)?.role ?? ""; }
  private is(u: string, roles: readonly string[]): boolean { return roles.includes(this.role(u)); }
  private keeper(u: string): boolean { return this.is(u, ["sales_ops", "owner"]); }

  // plans, assignments and quotas
  setPlan(o: { id: string; name: string; tiers: Tier[]; cap?: number | null }, by: string): ComRes {
    if (!this.keeper(by)) return { ok: false, why: "cm_why_role" };
    const t = o.tiers;
    if (!o.id.trim() || !o.name.trim()) return { ok: false, why: "cm_why_name" };
    if (!t.length || t.length > CMR.plans.max_tiers || t[0]!.fromBp !== 0 || t.some((x, i) => !Number.isSafeInteger(x.fromBp) || !Number.isSafeInteger(x.rateBp) || x.rateBp < 0 || x.rateBp > 10000 || (i > 0 && x.fromBp <= t[i - 1]!.fromBp))) return { ok: false, why: "cm_why_tiers" };
    if (o.cap != null && (!Number.isSafeInteger(o.cap) || o.cap <= 0)) return { ok: false, why: "cm_why_amount" };
    const p: ComPlan = { id: o.id.trim(), name: o.name.trim(), tiers: t.map((x) => ({ ...x })), cap: o.cap ?? null, by };
    const i = this.plans.findIndex((x) => x.id === p.id);
    if (i >= 0) { if (this.runs.some((r) => r.state !== "draft" && r.state !== "calculated" && r.statements.some((s) => s.plan === p.id))) return { ok: false, why: "cm_why_plan_used" }; this.plans[i] = p; } else this.plans.push(p);
    return { ok: true, id: p.id };
  }
  assign(person: string, plan: string, from: string, by: string): ComRes {
    if (!this.keeper(by)) return { ok: false, why: "cm_why_role" };
    if (!this.people.exists(person)) return { ok: false, why: "cm_why_person" };
    if (!this.plans.some((p) => p.id === plan)) return { ok: false, why: "cm_why_plan" };
    if (!comDayOk(from)) return { ok: false, why: "cm_why_day" };
    this.assigned = this.assigned.filter((a) => !(a.person === person && a.from === from)); this.assigned.push({ person, plan, from, by });
    return { ok: true };
  }
  planOn(person: string, day: string): ComPlan | undefined {
    const a = this.assigned.filter((x) => x.person === person && x.from <= day).sort((x, y) => (x.from < y.from ? -1 : 1)).pop();
    return a ? this.plans.find((p) => p.id === a.plan) : undefined;
  }
  setQuota(person: string, quarter: string, amount: number, by: string): ComRes {
    if (!this.keeper(by)) return { ok: false, why: "cm_why_role" };
    if (!this.people.exists(person)) return { ok: false, why: "cm_why_person" };
    if (!quarterOk(quarter)) return { ok: false, why: "cm_why_quarter" };
    if (!Number.isSafeInteger(amount) || amount < 0) return { ok: false, why: "cm_why_amount" };
    this.quotas = this.quotas.filter((q) => !(q.person === person && q.quarter === quarter)); this.quotas.push({ person, quarter, amount, by });
    return { ok: true };
  }
  quota(person: string, quarter: string): number { return this.quotas.find((q) => q.person === person && q.quarter === quarter)?.amount ?? 0; }

  // credit from won deals
  private parts(value: number, splits: readonly { person: string; bp: number }[], overlays: readonly { person: string; bp: number }[]): CreditPart[] | string {
    if (!splits.length || splits.some((s) => !Number.isSafeInteger(s.bp) || s.bp <= 0) || splits.reduce((a, s) => a + s.bp, 0) !== CMR.credit.whole_bp) return "cm_why_split";
    if (new Set(splits.map((s) => s.person)).size !== splits.length || new Set(overlays.map((s) => s.person)).size !== overlays.length) return "cm_why_split";
    if (overlays.some((o) => !Number.isSafeInteger(o.bp) || o.bp <= 0 || o.bp > CMR.credit.whole_bp)) return "cm_why_overlay";
    if ([...splits, ...overlays].some((s) => !this.people.exists(s.person))) return "cm_why_person";
    const amounts = comSplit(value, splits.map((s) => s.bp));
    return [...splits.map((s, i) => ({ person: s.person, kind: "split" as const, bp: s.bp, amount: amounts[i]! })),
      ...overlays.map((o) => ({ person: o.person, kind: "overlay" as const, bp: o.bp, amount: mulDiv(value, o.bp, 10000) }))];
  }
  /** A won deal from LynkCRM (a frozen copy): its value in the organisation's currency, closing day and who gets credit. */
  credit(o: { deal: string; day: string; value: number; splits: { person: string; bp: number }[]; overlays?: { person: string; bp: number }[] }, by: string): ComRes {
    if (!this.keeper(by)) return { ok: false, why: "cm_why_role" };
    if (!o.deal.trim()) return { ok: false, why: "cm_why_deal" };
    if (this.credits.some((c) => c.deal === o.deal)) return { ok: false, why: "cm_why_twice" };
    if (!comDayOk(o.day)) return { ok: false, why: "cm_why_day" };
    if (!Number.isSafeInteger(o.value) || o.value <= 0) return { ok: false, why: "cm_why_amount" };
    if (this.finished(quarterOf(o.day))) return { ok: false, why: "cm_why_finished" };
    const parts = this.parts(o.value, o.splits, o.overlays ?? []); if (typeof parts === "string") return { ok: false, why: parts };
    const c: Credit = { id: this.next("CR"), deal: o.deal, day: o.day, value: o.value, parts, by, cancelled: null, corrections: [] };
    this.credits.push(c); return { ok: true, id: c.id };
  }
  /** A changed split is a correction with a reason, only while its quarter's run is not approved. */
  correct(credit: string, splits: { person: string; bp: number }[], overlays: { person: string; bp: number }[], reason: string, by: string): ComRes {
    if (!this.keeper(by)) return { ok: false, why: "cm_why_role" };
    const c = this.credits.find((x) => x.id === credit); if (!c) return { ok: false, why: "cm_why_deal" };
    if (!reason.trim()) return { ok: false, why: "cm_why_reason" };
    if (this.finished(quarterOf(c.day))) return { ok: false, why: "cm_why_finished" };
    const parts = this.parts(c.value, splits, overlays); if (typeof parts === "string") return { ok: false, why: parts };
    c.corrections.push({ by, reason: reason.trim(), was: c.parts }); c.parts = parts; return { ok: true };
  }
  /** A deal cancelled or refunded: within the window its commission comes back in the quarter of the cancellation. */
  cancel(deal: string, day: string, reason: string, by: string): ComRes {
    if (!this.keeper(by)) return { ok: false, why: "cm_why_role" };
    const c = this.credits.find((x) => x.deal === deal); if (!c) return { ok: false, why: "cm_why_deal" };
    if (c.cancelled) return { ok: false, why: "cm_why_twice" };
    if (!comDayOk(day) || day < c.day) return { ok: false, why: "cm_why_day" };
    if (!reason.trim()) return { ok: false, why: "cm_why_reason" };
    const within = dayNumber(day) - dayNumber(c.day) <= CMR.clawback.window_days;
    c.cancelled = { day, reason: reason.trim(), by, clawback: within };
    return { ok: true, value: within ? 1 : 0 };
  }
  private finished(quarter: string): boolean { return this.runs.some((r) => r.quarter === quarter && r.state !== "draft" && r.state !== "calculated"); }
  private done(r: ComRun): boolean { return r.state === "approved" || r.state === "posted" || r.state === "paid"; }
  /** The statement that paid a person in a quarter (from an approved run). */
  private paidStatement(person: string, quarter: string): Statement | undefined {
    return this.runs.find((r) => r.quarter === quarter && this.done(r))?.statements.find((s) => s.person === person);
  }

  // runs and statements
  private statement(person: string, quarter: string, runId: string): Statement {
    const end = quarterEnd(quarter), start = quarterStart(quarter), plan = this.planOn(person, end);
    const lines: StatementLine[] = [];
    for (const c of this.credits) {
      if (quarterOf(c.day) !== quarter) continue;
      if (c.cancelled && quarterOf(c.cancelled.day) === quarter) continue;   // cancelled before its quarter was paid: never credited
      for (const p of c.parts.filter((x) => x.person === person)) lines.push({ credit: c.id, deal: c.deal, day: c.day, kind: p.kind, amount: p.amount });
    }
    const credited = lines.reduce((a, l) => a + l.amount, 0), quota = this.quota(person, quarter);
    const tiers = plan ? tierCommission(credited, quota, plan.tiers) : [];
    const raw = tiers.reduce((a, t) => a + t.amount, 0), earned = plan?.cap != null ? Math.min(raw, plan.cap) : raw;
    const clawbacks: Statement["clawbacks"] = [];
    for (const c of this.credits) {
      if (!c.cancelled?.clawback || quarterOf(c.cancelled.day) !== quarter || quarterOf(c.day) === quarter) continue;
      const st = this.paidStatement(person, quarterOf(c.day)); if (!st || !st.credited) continue;
      const mine = c.parts.filter((p) => p.person === person).reduce((a, p) => a + p.amount, 0); if (!mine) continue;
      clawbacks.push({ credit: c.id, deal: c.deal, amount: mulDiv(mine, st.earned, st.credited) });
    }
    const adjustments = this.disputes.filter((d) => d.run === runId && d.person === person && d.state === "accepted").map((d) => ({ dispute: d.id, amount: d.amount }));
    const prev = this.runs.filter((r) => r.quarter < quarter && this.done(r)).sort((a, b) => (a.quarter < b.quarter ? -1 : 1)).pop();
    const carriedIn = prev?.statements.find((s) => s.person === person)?.carriedOut ?? 0;
    const total = earned - clawbacks.reduce((a, x) => a + x.amount, 0) + adjustments.reduce((a, x) => a + x.amount, 0) + carriedIn;
    return {
      person, plan: plan?.id ?? "", quota, credited, attainmentBp: quota ? mulDiv(credited, 10000, quota) : 0, tiers, earned, capped: raw - earned,
      clawbacks, adjustments, carriedIn, total, payable: Math.max(0, total), carriedOut: Math.min(0, total), lines, cc: this.people.costCentre(person, end) || this.people.costCentre(person, start),
    };
  }
  /** Prepares (or prepares again) the quarter's run: everyone with a plan, a credit, a clawback or a carried total. */
  calculate(quarter: string, by: string): ComRes {
    if (!this.is(by, CMR.approval.prepare)) return { ok: false, why: "cm_why_role" };
    if (!quarterOk(quarter)) return { ok: false, why: "cm_why_quarter" };
    let run = this.runs.find((r) => r.quarter === quarter);
    if (run && run.state !== "draft" && run.state !== "calculated") return { ok: false, why: "cm_why_finished" };
    const end = quarterEnd(quarter), who = new Set<string>();
    for (const a of this.assigned) if (a.from <= end) who.add(a.person);
    for (const c of this.credits) if (quarterOf(c.day) === quarter || (c.cancelled && quarterOf(c.cancelled.day) === quarter)) for (const p of c.parts) who.add(p.person);
    const prev = this.runs.filter((r) => r.quarter < quarter && this.done(r)).sort((a, b) => (a.quarter < b.quarter ? -1 : 1)).pop();
    for (const s of prev?.statements ?? []) if (s.carriedOut) who.add(s.person);
    const id = run?.id ?? this.next("COM");
    const statements = [...who].sort().map((p) => this.statement(p, quarter, id)).filter((s) => s.credited || s.clawbacks.length || s.adjustments.length || s.carriedIn || s.plan);
    const total = statements.reduce((a, s) => a + s.payable, 0);
    if (run) Object.assign(run, { statements, total, preparedBy: by, state: "calculated" });
    else { run = { id, quarter, state: "calculated", preparedBy: by, approvedBy: null, statements, journal: null, payPeriod: null, total }; this.runs.push(run); }
    return { ok: true, id: run.id, value: statements.length };
  }
  run(id: string): ComRun | undefined { return this.runs.find((r) => r.id === id); }
  private refresh(r: ComRun, person: string): void {
    const i = r.statements.findIndex((s) => s.person === person); if (i < 0) return;
    r.statements[i] = this.statement(person, r.quarter, r.id); r.total = r.statements.reduce((a, s) => a + s.payable, 0);
  }

  // statements are seen only by the person, the people above them, sales operations, finance and the owner
  maySee(viewer: string, person: string, day: string): boolean {
    return viewer === person || this.is(viewer, ["sales_ops", "finance", "owner"]) || (this.is(viewer, ["manager"]) && this.people.above(viewer, person, day));
  }
  statementFor(runId: string, person: string, viewer: string): Statement | null {
    const r = this.run(runId); if (!r || !this.maySee(viewer, person, quarterEnd(r.quarter))) return null;
    return r.statements.find((s) => s.person === person) ?? null;
  }
  statementsFor(runId: string, viewer: string): Statement[] {
    const r = this.run(runId); if (!r) return [];
    return r.statements.filter((s) => this.maySee(viewer, s.person, quarterEnd(r.quarter)));
  }

  // disputes
  raise(runId: string, reason: string, by: string): ComRes {
    const r = this.run(runId); if (!r || r.state !== "calculated") return { ok: false, why: "cm_why_state" };
    if (!r.statements.some((s) => s.person === by)) return { ok: false, why: "cm_why_own" };
    if (!reason.trim()) return { ok: false, why: "cm_why_reason" };
    const d: Dispute = { id: this.next("DSP"), run: runId, person: by, reason: reason.trim(), state: "open", amount: 0, settledBy: "", answer: "" };
    this.disputes.push(d); return { ok: true, id: d.id };
  }
  settle(id: string, outcome: "accepted" | "rejected", amount: number, answer: string, by: string): ComRes {
    const d = this.disputes.find((x) => x.id === id); if (!d || d.state !== "open") return { ok: false, why: "cm_why_state" };
    const r = this.run(d.run)!;
    if (by === d.person) return { ok: false, why: "cm_why_settle_own" };
    const day = quarterEnd(r.quarter);
    if (!(this.is(by, ["sales_ops", "owner"]) || (this.is(by, ["manager"]) && this.people.above(by, d.person, day)))) return { ok: false, why: "cm_why_role" };
    if (!answer.trim()) return { ok: false, why: "cm_why_reason" };
    if (outcome === "accepted" && (!Number.isSafeInteger(amount) || amount === 0)) return { ok: false, why: "cm_why_amount" };
    Object.assign(d, { state: outcome, amount: outcome === "accepted" ? amount : 0, settledBy: by, answer: answer.trim() });
    if (outcome === "accepted") this.refresh(r, d.person);
    return { ok: true };
  }
  openDisputes(runId: string): Dispute[] { return this.disputes.filter((d) => d.run === runId && d.state === "open"); }

  // approval, LynkAcc and payroll
  approve(runId: string, by: string): ComRes {
    const r = this.run(runId); if (!r || r.state !== "calculated") return { ok: false, why: "cm_why_state" };
    if (!this.is(by, CMR.approval.approve)) return { ok: false, why: "cm_why_role" };
    if (r.preparedBy === by) return { ok: false, why: "cm_why_prepared" };
    if (r.statements.some((s) => s.person === by)) return { ok: false, why: "cm_why_own_statement" };
    if (this.openDisputes(runId).length) return { ok: false, why: "cm_why_disputes" };
    r.state = "approved"; r.approvedBy = by; return { ok: true };
  }
  /** The accrual: sales commission on each cost centre, sales commission payable for the total; negative carried totals are never booked. */
  journalLines(r: ComRun): { lines: Line[]; dims: Record<string, string>[] } {
    const by = new Map<string, number>();
    for (const s of r.statements) if (s.payable) by.set(s.cc, (by.get(s.cc) ?? 0) + s.payable);
    const lines: Line[] = [], dims: Record<string, string>[] = [];
    for (const [cc, n] of [...by.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) { lines.push([CMR.accounts.expense, n, 0]); dims.push(cc ? { cost_centre: cc } : {}); }
    if (r.total) { lines.push([CMR.accounts.payable, 0, r.total]); dims.push({}); }
    return { lines, dims };
  }
  post(runId: string, books: LiveBooks, by: string): ComRes {
    const r = this.run(runId); if (!r || r.state !== "approved") return { ok: false, why: "cm_why_state" };
    if (!this.is(by, CMR.approval.approve)) return { ok: false, why: "cm_why_role" };
    if (!r.total) { r.state = "posted"; return { ok: true, value: 0 }; }
    const { lines, dims } = this.journalLines(r);
    for (const d of dims) for (const [kind, code] of Object.entries(d)) if (!books.gl.dims[kind]?.some((v) => v.code === code)) books.gl.addDimValue(kind, code, code, by);
    const res = books.sendKeyed({ date: quarterEnd(r.quarter), lines, ref: r.id, by, key: `com:${r.id}`, src: "commission", dims });
    if (!res.ok) return { ok: false, why: res.why ?? "cm_why_state" };
    r.journal = res.id ?? null; r.state = "posted"; return { ok: true, id: res.id ?? undefined, value: r.total };
  }
  /** LynkHR takes the run's payable statements into the payroll of a month (its own people decide; each statement joins once). */
  toPayroll(runId: string, pay: LivePay, period: string, by: string): ComRes {
    const r = this.run(runId); if (!r || r.state !== "posted") return { ok: false, why: "cm_why_state" };
    if (r.payPeriod) return { ok: false, why: "cm_why_twice" };
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period) || period <= quarterEnd(r.quarter).slice(0, 7)) return { ok: false, why: "cm_why_period" };
    let n = 0;
    for (const s of r.statements.filter((x) => x.payable)) {
      const res = pay.addCommission({ person: s.person, period, amount: s.payable, ref: `${r.id}:${s.person}` }, by);
      if (!res.ok) return { ok: false, why: res.why ?? "cm_why_state" };
      n++;
    }
    r.payPeriod = period; return { ok: true, value: n };
  }
  /** Paid only when the payroll that carries it is paid (on the payment partner's confirmation). */
  settlePaid(runId: string, pay: LivePay): ComRes {
    const r = this.run(runId); if (!r || r.state !== "posted" || !r.payPeriod) return { ok: false, why: "cm_why_state" };
    if (pay.runs.find((x) => x.period === r.payPeriod)?.state !== "paid") return { ok: false, why: "cm_why_not_paid" };
    r.state = "paid"; return { ok: true };
  }
  /** What LynkAcc should hold in sales commission payable: posted runs not yet paid. */
  payableOpen(): number { return this.runs.filter((r) => r.state === "posted").reduce((a, r) => a + r.total, 0); }

  // frozen copies for the doors
  forPerson(person: string): { quarter: string; run: string; state: ComState; earned: number; payable: number; carriedOut: number }[] {
    return this.runs.flatMap((r) => r.statements.filter((s) => s.person === person).map((s) => ({ quarter: r.quarter, run: r.id, state: r.state, earned: s.earned, payable: s.payable, carriedOut: s.carriedOut })));
  }
  quarterNow(): string { return quarterOf(this.today()); }
}
