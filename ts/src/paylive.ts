/** LynkHR's time and pay (enterprise step 5b; catalog/requirements.v1.json HCM-001, HCM-003, HCM-005 and PAY-001; rules in
 *  catalog/payroll.v1.json on top of LynkHR's working records; Johnny's ERP-07). Pay records that take effect from a day with a
 *  second person, allowances and benefits, shifts with rest time, timesheets by project approved by the manager, monthly payroll
 *  runs (salary by calendar days and the full-time share, unpaid leave, overtime, arrears of a back-dated raise, a leaver's final
 *  pay with unused leave), tax and social contributions only from the country payroll engine, payslips the person, HR and the owner
 *  see, the run's one journal to LynkAcc with cost on each cost centre and project, payment only on the partner's confirmation, and
 *  the control check of LynkAcc's payroll accounts against the runs. Money is whole minor units, time whole minutes, rates whole
 *  basis points; every split rounds half away from zero and the parts add up to the whole. */
import { PAYROLL } from "./payroll.generated.js";
import { HR } from "./hr.generated.js";
import { finalPayReady } from "./hr.js";
import type { HrRegister } from "./hr.js";
import type { LiveWorkforce, Placed } from "./workforcelive.js";
import type { LiveBooks } from "./acclive.js";
import { dayNumber, fromDayNumber, mulDiv } from "./books.js";

const PYR = PAYROLL, PYH = HR as unknown as HrRegister & { workers: string[] };
type Line = [string, number, number];
export interface PayRes { ok: boolean; why?: string; id?: string; value?: number }
export type PayKind = (typeof PYR.pay.kinds)[number];
export interface PayRecord { id: string; person: string; from: string; yearly: number; currency: string; by: string; reason: string; state: "waiting" | "in_force" | "refused"; approvedBy: string | null; seq: number; refusal?: string }
export interface Allowance { id: string; person: string; kind: "allowance" | "benefit"; name: string; monthly: number; from: string; to: string | null; by: string }
export interface Shift { id: string; person: string; day: string; start: number; end: number; by: string; agreed: boolean; shortRest: boolean; breakMinutes: number }
/** A shift nobody has yet (LynkAttend's open shifts): staff on that day claim it, a manager approves the claim. */
export interface OpenShift { id: string; day: string; start: number; end: number; breakMinutes: number; by: string; state: (typeof PYR.rosters.open_shift_states)[number]; claimant: string | null; shift: string | null }
/** A shift offered by its person to someone else: they accept, a manager approves, then the shift moves. */
export interface Swap { id: string; shift: string; from: string; to: string; by: string; state: (typeof PYR.rosters.swap_states)[number]; decidedBy: string | null; why: string }
/** Working-time limits in whole minutes; null means no limit set. */
export interface WorkTime { daily_max_minutes: number | null; weekly_max_minutes: number | null; break_after_minutes: number | null; break_minutes: number | null }
export type WorkTimeField = keyof WorkTime;
/** A suggested shift (never planned until a manager plans it), with the reason it was chosen. */
export interface Suggested { person: string; day: string; start: number; end: number; breakMinutes: number; why: "py_why_fewest" }
const WT_FIELDS = PYR.rosters.work_time_fields as readonly WorkTimeField[];
const noLimits = (): WorkTime => ({ daily_max_minutes: null, weekly_max_minutes: null, break_after_minutes: null, break_minutes: null });
export interface TimeLine { day: string; minutes: number; project: string }
export interface Timesheet { id: string; person: string; week: string; lines: TimeLine[]; state: (typeof PYR.time.timesheet_states)[number]; by: string; decidedBy: string | null; why: string }
export interface PayLine { kind: PayKind; amount: number; note: string }
export interface CostLine { cc: string; project: string; wages: number; employer: number }
export interface Payslip { person: string; name: string; lines: PayLine[]; gross: number; employeeTax: number; employeeSocial: number; employerSocial: number; benefits: number; reimbursed: number; accrued: number; /** An advance paid out, less what is taken back this month (never part of gross pay). */ advanced: number; net: number; costs: CostLine[]; cc: string }
/** A one-time payment for one month: asked with a reason, approved by somebody else, never the person paid. */
export interface Bonus { id: string; person: string; period: string; amount: number; reason: string; by: string; state: "waiting" | "approved" | "refused"; approvedBy: string }
/** Money a person gets early and pays back from the months after it, in equal parts. */
export interface Advance extends Bonus { months: number }
/** Expenses repaid with wages (LynkAcc's expense engine hands them over): untaxed, added to net pay, clearing what LynkAcc owes the person. */
export interface Reimbursement { person: string; period: string; amount: number; ref: string; by: string }
export interface PayRun {
  id: string; period: string; /** One run pays in one currency; people paid in another are in that month's run for it. */ currency: string; state: (typeof PYR.runs.states)[number]; by: string; approvedBy: string | null; engine: { name: string; version: string; sample: boolean } | null;
  slips: Payslip[]; held: string[]; journal: string | null; payRef: string | null; total: { gross: number; net: number; tax: number; social: number; employer: number; benefits: number; reimbursed: number; accrued: number; advanced: number };
  /** Final pay in this run: the unused leave it pays out. */
  finals: { person: string; end: string; half: number }[];
}
/** The country payroll engine's door (providers/registry.v1.json payroll_engine; the Python reference is services/payroll_partners.py).
 *  Only its answer counts for tax and social contributions; LynkHR never invents a statutory rate. */
export interface PayrollEngine {
  readonly name: string; readonly version: string; readonly sample: boolean;
  calculate(country: string, period: string, items: readonly { person: string; taxable: number }[]): { ok: boolean; why?: string; results?: { person: string; employeeTax: number; employeeSocial: number; employerSocial: number }[] };
}
/** SANDBOX: made-up flat rates (catalog/payroll.v1.json engine.sandbox_bp) to show the steps; never a real country's law. */
export class SandboxPayrollEngine implements PayrollEngine {
  readonly name = "sandbox"; readonly version = "1"; readonly sample = true;
  calculate(country: string, period: string, items: readonly { person: string; taxable: number }[]) {
    if (!/^[A-Z]{2}$/.test(country) || !/^\d{4}-\d{2}$/.test(period)) return { ok: false, why: "pay_why_engine" };
    const bp = PYR.engine.sandbox_bp;
    return { ok: true, results: items.map((i) => ({ person: i.person, employeeTax: mulDiv(i.taxable, bp.employee_tax, 10000), employeeSocial: mulDiv(i.taxable, bp.employee_social, 10000), employerSocial: mulDiv(i.taxable, bp.employer_social, 10000) })) };
  }
}
/** The payment partner's door for wages (the same bank file partner as supplier payments; ledger bank_transfer). */
export interface WageRail { submit(runId: string, total: number): { ok: boolean; ref?: string; why?: string } }
/** SANDBOX: takes the file and answers with a reference; the confirmation is written by the cloud through paymentConfirmed. */
export class SandboxWageRail implements WageRail { sent: string[] = []; submit(runId: string, total: number) { if (total <= 0) return { ok: false, why: "pay_why_amount" }; this.sent.push(runId); return { ok: true, ref: `SBX-W-${this.sent.length}` }; } }

const payDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && fromDayNumber(dayNumber(d)) === d;
const PAY_WEEK = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const payMonthDays = (period: string): number => { const [y, m] = period.split("-").map(Number) as [number, number]; return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
const payDay = (period: string, d: number): string => `${period}-${String(d).padStart(2, "0")}`;
const payWeekday = (day: string): string => PAY_WEEK[new Date(dayNumber(day) * 86400000).getUTCDay()]!;
/** Shares a whole amount by weights: each part rounded half away from zero, the last part takes what is left, so they add up. */
export function paySplit(total: number, weights: readonly number[]): number[] {
  const w = weights.reduce((a, b) => a + b, 0); if (!w) return weights.map(() => 0);
  const out = weights.slice(0, -1).map((x) => mulDiv(total, x, w));
  return [...out, total - out.reduce((a, b) => a + b, 0)];
}

export class LivePay {
  records: PayRecord[] = []; extras: Allowance[] = []; shifts: Shift[] = []; sheets: Timesheet[] = []; runs: PayRun[] = []; reimbursements: Reimbursement[] = []; commissions: Reimbursement[] = []; projects: { code: string; name: string }[] = [];
  leaving: Record<string, string[]> = {};
  bonuses: Bonus[] = []; advances: Advance[] = [];
  /** The months whose overtime a person takes as time off instead of pay, as person|month. */
  otOff = new Set<string>();
  openShifts: OpenShift[] = []; swaps: Swap[] = [];
  /** The organisation's own working-time limits by country (set by HR or the owner). */
  orgTime: Record<string, WorkTime> = {};
  /** The country packs' working-time limits (people.work_time); only a confirmed pack's values apply. */
  countryTime: Record<string, WorkTime & { confirmed: boolean }> = {};
  engine: PayrollEngine = new SandboxPayrollEngine();
  rail: WageRail = new SandboxWageRail();
  /** What each posted run paid somebody for their time (salary, allowances, overtime, less unpaid leave, with its arrears), by
   *  person and currency, then month. Anything entered late (a raise, a hire, an end, leave, overtime) is the difference between
   *  what the posted months come to now and what they paid, paid or taken back in the next run. */
  private paidFor: Record<string, Record<string, number>> = {};
  /** Final pay already in a posted run, as person|last day. */
  private finalDone = new Set<string>();
  private n: Record<string, number> = {}; private seq = 0;
  constructor(public w: LiveWorkforce) {}
  private next(p: string): string { this.n[p] = (this.n[p] ?? 1000) + 1; return `${p}-${this.n[p]}`; }
  private role(id: string): string { return this.w.user(id)?.role ?? "staff"; }
  private boss(id: string): boolean { const r = this.role(id); return r === "owner" || r === "hr"; }
  private today(): string { return this.w.today(); }
  /** HR sees and sets pay only in the countries they look after. */
  private scopeOk(by: string, person: string): boolean { return this.w.covers(by, this.standing(person)?.country ?? this.w.lastPlace(person)?.country ?? ""); }
  /** A payroll run covers everyone, so only the owner or HR for every country works on it. */
  private whole(by: string): string | null { return !this.boss(by) ? "wf_why_role" : this.role(by) === "hr" && this.w.user(by)?.countries?.length ? "wf_why_scope" : null; }
  /** Where somebody stands on a day, or stood on their last day when they have left by then. */
  private standing(person: string, day = this.today()): Placed | null { return this.w.placed(person, day) ?? ((d) => (d ? this.w.placed(person, d) : null))(this.w.leftOn(person, day)); }

  // ---- pay records (HCM-005, HCM-001) ---------------------------------------------------------------------------------------
  setPay(o: { person: string; from: string; yearly: number; currency: string; reason?: string }, by: string): PayRes {
    const e = this.w.person(o.person); if (!e) return { ok: false, why: "wf_why_person" };
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (!payDayOk(o.from)) return { ok: false, why: "wf_why_day" };
    if (!Number.isInteger(o.yearly) || o.yearly <= 0) return { ok: false, why: "pay_why_amount" };
    if (!/^[A-Z]{3}$/.test(o.currency)) return { ok: false, why: "wf_why_currency" };
    if (!this.scopeOk(by, e.id)) return { ok: false, why: "wf_why_scope" };
    const reason = (o.reason ?? "").trim();
    if (o.from < this.today() && !reason) return { ok: false, why: "wf_why_reason" };
    const first = by !== e.id && !this.records.some((r) => r.person === e.id && r.state === "in_force");   // never one's own
    const id = this.next("PAY");
    this.records.push({ id, person: e.id, from: o.from, yearly: o.yearly, currency: o.currency, by, reason, state: first ? "in_force" : "waiting", approvedBy: first ? by : null, seq: ++this.seq });
    return { ok: true, id };
  }
  /** A person's first record counts at once, unless they set it themself; a change of pay is approved by HR or the owner who did not ask for it, never the person paid. */
  approvePay(id: string, yes: boolean, by: string, reason = ""): PayRes {
    const r = this.records.find((x) => x.id === id); if (!r || r.state !== "waiting") return { ok: false, why: "wf_why_state" };
    if (r.by === by || r.person === by) return { ok: false, why: "wf_why_own" };
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (!this.scopeOk(by, r.person)) return { ok: false, why: "wf_why_scope" };
    if (!yes && !reason.trim()) return { ok: false, why: "wf_why_reason" };
    r.state = yes ? "in_force" : "refused"; r.approvedBy = by; if (!yes) r.refusal = reason.trim(); this.ver++; return { ok: true };
  }
  /** A line of an approved pay round (ts/src/payroundlive.ts): in force from its day, with who prepared and who approved it. */
  fromRound(o: { person: string; from: string; yearly: number; currency: string; reason: string }, by: string, approvedBy: string): void { this.records.push({ id: this.next("PAY"), ...o, by, state: "in_force", approvedBy, seq: ++this.seq }); this.ver++; }
  /** The record in force on a day: the latest one that started on or before it. */
  payOn(person: string, day: string): PayRecord | null {
    let out: PayRecord | null = null; for (const r of this.recordsOf(person)) if (r.from <= day) out = r; return out;
  }
  private ver = 0; private idx: { key: string; by: Map<string, PayRecord[]> } = { key: "", by: new Map() };
  /** A person's records in force, oldest first (kept by person, so a run over thousands of people stays quick). */
  private recordsOf(person: string): PayRecord[] {
    const key = `${this.records.length}|${this.ver}`;
    if (this.idx.key !== key) {
      const by = new Map<string, PayRecord[]>();
      for (const r of this.records) if (r.state === "in_force") { const l = by.get(r.person); if (l) l.push(r); else by.set(r.person, [r]); }
      for (const l of by.values()) l.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.seq - b.seq));
      this.idx = { key, by };
    }
    return this.idx.by.get(person) ?? [];
  }
  /** The currency most people are paid in ("" before anyone has a pay record). */
  mainCurrency(): string {
    const n = new Map<string, number>(); for (const r of this.records) if (r.state === "in_force") n.set(r.currency, (n.get(r.currency) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] ?? "";
  }
  /** The currency somebody is paid in on a day. */
  currencyOn(person: string, day: string): string { return this.payOn(person, day)?.currency ?? this.recordsOf(person)[0]?.currency ?? this.mainCurrency(); }
  addExtra(o: { person: string; kind: "allowance" | "benefit"; name: string; monthly: number; from: string; to?: string | null }, by: string): PayRes {
    if (!this.w.person(o.person)) return { ok: false, why: "wf_why_person" };
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (this.w.person(o.person)!.id === by) return { ok: false, why: "wf_why_own" };
    if (!this.scopeOk(by, this.w.person(o.person)!.id)) return { ok: false, why: "wf_why_scope" };
    if (!o.name.trim()) return { ok: false, why: "wf_why_name" };
    if (!Number.isInteger(o.monthly) || o.monthly <= 0) return { ok: false, why: "pay_why_amount" };
    if (!payDayOk(o.from) || (o.to && (!payDayOk(o.to) || o.to < o.from))) return { ok: false, why: "wf_why_day" };
    const id = this.next("EXT"); this.extras.push({ id, person: this.w.person(o.person)!.id, kind: o.kind, name: o.name.trim(), monthly: o.monthly, from: o.from, to: o.to ?? null, by }); return { ok: true, id };
  }

  /** An allowance or a benefit stops after a day: what was paid before stays, and a day already paid is put right in the next run. */
  endExtra(id: string, to: string, by: string): PayRes {
    const x = this.extras.find((e) => e.id === id); if (!x) return { ok: false, why: "wf_why_state" };
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" }; if (x.person === by) return { ok: false, why: "wf_why_own" }; if (!this.scopeOk(by, x.person)) return { ok: false, why: "wf_why_scope" };
    if (!payDayOk(to) || to < x.from || (x.to && to >= x.to)) return { ok: false, why: "wf_why_day" };
    x.to = to; return { ok: true, id };
  }
  /** Pay already in an approved run stays as it is, so nothing new joins that month. */
  private monthOpen(person: string, period: string): boolean { const r = this.runFor(person, period); return !r || r.state === "draft" || r.state === "calculated"; }
  private askOnce(o: { person: string; period: string; amount: number; reason: string }, by: string): string | null {
    if (!this.boss(by)) return "wf_why_role"; const e = this.w.person(o.person); if (!e) return "wf_why_person"; if (e.id === by) return "wf_why_own"; if (!this.scopeOk(by, e.id)) return "wf_why_scope";
    if (!Number.isSafeInteger(o.amount) || o.amount <= 0) return "pay_why_amount"; if (!o.reason.trim()) return "wf_why_reason";
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(o.period)) return "wf_why_day"; if (!PYH.on_payroll.includes(e.kind) || !this.payOn(e.id, payDay(o.period, payMonthDays(o.period)))) return "pay_why_no_pay";
    return this.monthOpen(e.id, o.period) ? null : "wf_why_state";
  }
  askBonus(o: { person: string; period: string; amount: number; reason: string }, by: string): PayRes {
    const no = this.askOnce(o, by); if (no) return { ok: false, why: no };
    const id = this.next("ONE"); this.bonuses.push({ id, ...o, person: this.w.person(o.person)!.id, reason: o.reason.trim(), by, state: "waiting", approvedBy: "" }); return { ok: true, id };
  }
  askAdvance(o: { person: string; period: string; amount: number; months: number; reason: string }, by: string): PayRes {
    const no = this.askOnce(o, by); if (no) return { ok: false, why: no }; const p = this.w.person(o.person)!.id;
    if (!Number.isInteger(o.months) || o.months < 1 || o.months > PYR.pay.advance_most_months) return { ok: false, why: "wf_why_number" };
    if (this.advances.some((x) => x.person === p && (x.state === "waiting" || (x.state === "approved" && (this.advanceLeft(x.id) > 0 || !this.advanceGiven(x.id)))))) return { ok: false, why: "pay_why_one_advance" };
    const id = this.next("ADV"); this.advances.push({ id, ...o, person: p, reason: o.reason.trim(), by, state: "waiting", approvedBy: "" }); return { ok: true, id };
  }
  answerOnce(id: string, yes: boolean, by: string): PayRes {
    const x = this.bonuses.find((b) => b.id === id) ?? this.advances.find((b) => b.id === id); if (!x || x.state !== "waiting") return { ok: false, why: "wf_why_state" };
    if (x.by === by || x.person === by) return { ok: false, why: "wf_why_own" }; if (!this.boss(by)) return { ok: false, why: "wf_why_role" }; if (!this.scopeOk(by, x.person)) return { ok: false, why: "wf_why_scope" };
    if (yes && !this.monthOpen(x.person, x.period)) return { ok: false, why: "wf_why_state" };
    x.state = yes ? "approved" : "refused"; x.approvedBy = by; return { ok: true, id };
  }
  private advanceLines(id: string): PayLine[] { return this.runs.filter((r) => r.state === "posted" || r.state === "paid").flatMap((r) => r.slips.flatMap((s) => s.lines.filter((l) => l.note === id && (PYR.pay.advances as readonly string[]).includes(l.kind)))); }
  private advanceGiven(id: string): boolean { return this.advanceLines(id).some((l) => l.kind === "advance"); }
  /** What a person still owes of an advance, from the posted runs. */
  advanceLeft(id: string): number { return this.advanceLines(id).reduce((a, l) => a + l.amount, 0); }
  /** Overtime minutes approved in a month, the half days they would give and the minutes that would stay pay. */
  overtimeOf(person: string, period: string): { minutes: number; half: number; paid: number; off: boolean } {
    const thr = PYH.pay.overtime.weekly_minutes_threshold, minutes = this.minutesIn(person, period).weeks.reduce((a, m) => a + Math.max(0, m - thr), 0), bp = PYH.pay.overtime.multiplier_bp, each = (PYR.pay.hours_a_year / 260 / 2) * 60 * 10000;
    const half = Math.floor((minutes * bp) / each); return { minutes, half, paid: minutes - Math.ceil((half * each) / bp), off: this.otOff.has(`${person}|${period}`) };
  }
  /** Only the person chooses, and only while the month's run is not approved. */
  chooseOvertime(person: string, period: string, off: boolean, by: string): PayRes {
    if (by !== person) return { ok: false, why: "wf_why_own_only" }; if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return { ok: false, why: "wf_why_day" }; if (!this.monthOpen(person, period)) return { ok: false, why: "wf_why_state" };
    if (off && !this.overtimeOf(person, period).half) return { ok: false, why: "pay_why_no_overtime" };
    if (off) this.otOff.add(`${person}|${period}`); else this.otOff.delete(`${person}|${period}`); return { ok: true };
  }

  // ---- shifts and timesheets (HCM-003) -----------------------------------------------------------------------------------------
  addProject(code: string, name: string, by: string): PayRes {
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (!code.trim() || !name.trim()) return { ok: false, why: "wf_why_name" };
    if (this.projects.some((p) => p.code === code.trim())) return { ok: false, why: "wf_why_twice" };
    this.projects.push({ code: code.trim(), name: name.trim() }); return { ok: true, id: code.trim() };
  }
  /** Day-to-day answers may also be given by a colleague named to stand in. */
  mayAnswer(by: string, person: string, day: string): boolean { return this.mayManage(by, person, day) || this.w.standsFor(by, person, day); }
  private mayManage(by: string, person: string, day: string): boolean { return this.boss(by) || this.w.above(by, person, day); }
  /** The minutes a shift is worked (its length less its break). */
  private worked(s: { start: number; end: number; breakMinutes?: number }): number { return s.end - s.start - (s.breakMinutes ?? 0); }
  /** The limits that apply in a country: the organisation's own, and the country pack's once confirmed; the stricter wins. */
  timeRules(country: string): { rules: WorkTime; from: Record<WorkTimeField, "organisation" | "country" | "none"> } {
    const org = this.orgTime[country] ?? noLimits(), pack = this.countryTime[country], rules = noLimits(), from = {} as Record<WorkTimeField, "organisation" | "country" | "none">;
    for (const f of WT_FIELDS) {
      const a = org[f], b = pack?.confirmed ? pack[f] : null;
      // a longer break is the stricter one; for every other limit the smaller number is
      const pick = a === null ? b : b === null ? a : f === "break_minutes" ? Math.max(a, b) : Math.min(a, b);
      rules[f] = pick; from[f] = pick === null ? "none" : a !== null && pick === a ? "organisation" : "country";
    }
    return { rules, from };
  }
  /** HR or the owner sets the organisation's own limits for a country (whole minutes, or null for none). */
  setTimeRules(country: string, w: WorkTime, by: string): PayRes {
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (!/^[A-Z]{2}$/.test(country)) return { ok: false, why: "wf_why_country" };
    for (const f of WT_FIELDS) { const v = w[f]; if (v !== null && (!Number.isInteger(v) || v <= 0 || v > 10080)) return { ok: false, why: "pay_why_times" }; }
    if (w.daily_max_minutes !== null && w.daily_max_minutes > 1440) return { ok: false, why: "pay_why_times" };
    this.orgTime[country] = { ...w }; return { ok: true, id: country };
  }
  /** Every rule a shift must keep for a person, whoever plans it; `skip` leaves out a shift being moved, `extra` adds suggestions. */
  private shiftProblem(person: string, s: { day: string; start: number; end: number; breakMinutes: number }, agreed: boolean, skip = "", extra: readonly { person: string; day: string; start: number; end: number; breakMinutes: number }[] = []): { why?: string; short: boolean } {
    if (!Number.isInteger(s.start) || !Number.isInteger(s.end) || s.start < 0 || s.end <= s.start || s.end > 2880) return { why: "pay_why_times", short: false };
    if (!Number.isInteger(s.breakMinutes) || s.breakMinutes < 0 || s.breakMinutes >= s.end - s.start) return { why: "pay_why_times", short: false };
    if (s.end - s.start > PYR.time.longest_shift_minutes) return { why: "pay_why_long_shift", short: false };
    if (this.w.awayOn(person, s.day)) return { why: "pay_why_on_leave", short: false };
    const abs = (x: { day: string; start: number; end: number }): [number, number] => [dayNumber(x.day) * 1440 + x.start, dayNumber(x.day) * 1440 + x.end];
    const others = [...this.shifts.filter((x) => x.person === person && x.id !== skip), ...extra.filter((x) => x.person === person)];
    const [a, b] = abs(s), mine = others.map(abs);
    if (mine.some(([x, y]) => a < y && x < b)) return { why: "pay_why_overlap", short: false };
    const place = this.w.placed(person, s.day), { rules } = this.timeRules(place?.country ?? "");
    if (rules.break_after_minutes !== null && rules.break_minutes !== null && s.end - s.start > rules.break_after_minutes && s.breakMinutes < rules.break_minutes) return { why: "pay_why_break", short: false };
    if (rules.daily_max_minutes !== null && others.filter((x) => x.day === s.day).reduce((t, x) => t + this.worked(x), this.worked(s)) > rules.daily_max_minutes) return { why: "pay_why_daily_max", short: false };
    const wk = this.weekOf(s.day);
    if (rules.weekly_max_minutes !== null && others.filter((x) => this.weekOf(x.day) === wk).reduce((t, x) => t + this.worked(x), this.worked(s)) > rules.weekly_max_minutes) return { why: "pay_why_weekly_max", short: false };
    const short = mine.some(([x, y]) => (y <= a && a - y < PYR.time.rest_minutes_between_shifts) || (b <= x && x - b < PYR.time.rest_minutes_between_shifts));
    if (short && !agreed) return { why: "pay_why_rest", short };
    return { short };
  }
  /** The Monday that starts a day's week. */
  private weekOf(day: string): string { const n = dayNumber(day), back = (new Date(n * 86400000).getUTCDay() + 6) % 7; return fromDayNumber(n - back); }
  planShift(o: { person: string; day: string; start: number; end: number; agreed?: boolean; breakMinutes?: number }, by: string): PayRes {
    const e = this.w.person(o.person); if (!e) return { ok: false, why: "wf_why_person" };
    if (!payDayOk(o.day) || !this.w.placed(e.id, o.day)) return { ok: false, why: "wf_why_not_on_staff" };
    if (!this.mayAnswer(by, e.id, o.day)) return { ok: false, why: "wf_why_scope" };
    const brk = o.breakMinutes ?? 0, chk = this.shiftProblem(e.id, { day: o.day, start: o.start, end: o.end, breakMinutes: brk }, !!o.agreed);
    if (chk.why) return { ok: false, why: chk.why };
    const id = this.next("SHF"); this.shifts.push({ id, person: e.id, day: o.day, start: o.start, end: o.end, by, agreed: !!o.agreed, shortRest: chk.short, breakMinutes: brk }); return { ok: true, id };
  }

  // ---- open shifts and swaps (LynkAttend, leader gap shift_swaps) ---------------------------------------------------------------
  /** Someone who manages at least one person on that day (or HR, or the owner) may post an open shift. */
  private managesAnyone(by: string, day: string): boolean { return this.boss(by) || this.w.scope(by, day).some((p) => p.id !== by && this.w.above(by, p.id, day)); }
  postOpenShift(o: { day: string; start: number; end: number; breakMinutes?: number }, by: string): PayRes {
    if (!payDayOk(o.day)) return { ok: false, why: "wf_why_day" };
    if (!this.managesAnyone(by, o.day)) return { ok: false, why: "wf_why_scope" };
    const brk = o.breakMinutes ?? 0;
    if (!Number.isInteger(o.start) || !Number.isInteger(o.end) || o.start < 0 || o.end <= o.start || o.end > 2880 || !Number.isInteger(brk) || brk < 0 || brk >= o.end - o.start) return { ok: false, why: "pay_why_times" };
    if (o.end - o.start > PYR.time.longest_shift_minutes) return { ok: false, why: "pay_why_long_shift" };
    const id = this.next("OPN"); this.openShifts.push({ id, day: o.day, start: o.start, end: o.end, breakMinutes: brk, by, state: "open", claimant: null, shift: null }); return { ok: true, id };
  }
  /** A person on staff that day claims an open shift for themselves; every rule is checked for them now and again at approval. */
  claimOpenShift(id: string, by: string): PayRes {
    const o = this.openShifts.find((x) => x.id === id); if (!o || o.state !== "open") return { ok: false, why: "wf_why_state" };
    const e = this.w.person(by); if (!e || !this.w.placed(e.id, o.day)) return { ok: false, why: "wf_why_not_on_staff" };
    const chk = this.shiftProblem(e.id, o, false); if (chk.why) return { ok: false, why: chk.why };
    o.state = "claimed"; o.claimant = e.id; return { ok: true, id };
  }
  /** The claimant's manager (never the claimant) approves or refuses; a refusal puts the shift back on offer. */
  decideClaim(id: string, yes: boolean, by: string): PayRes {
    const o = this.openShifts.find((x) => x.id === id); if (!o || o.state !== "claimed" || !o.claimant) return { ok: false, why: "wf_why_state" };
    if (o.claimant === by) return { ok: false, why: "wf_why_own" };
    if (!this.mayAnswer(by, o.claimant, o.day)) return { ok: false, why: "wf_why_scope" };
    if (!yes) { o.state = "open"; o.claimant = null; return { ok: true, id }; }
    const r = this.planShift({ person: o.claimant, day: o.day, start: o.start, end: o.end, breakMinutes: o.breakMinutes }, by);
    if (!r.ok) return r;
    o.state = "filled"; o.shift = r.id!; return { ok: true, id: r.id! };
  }
  withdrawOpenShift(id: string, by: string): PayRes {
    const o = this.openShifts.find((x) => x.id === id); if (!o || (o.state !== "open" && o.state !== "claimed")) return { ok: false, why: "wf_why_state" };
    if (o.by !== by && !this.boss(by)) return { ok: false, why: "wf_why_scope" };
    o.state = "withdrawn"; return { ok: true, id };
  }
  /** A person offers their own planned shift to someone on staff that day. */
  askSwap(shift: string, to: string, by: string): PayRes {
    const s = this.shifts.find((x) => x.id === shift); if (!s) return { ok: false, why: "wf_why_state" };
    if (s.person !== by) return { ok: false, why: "wf_why_own_only" };
    const t = this.w.person(to); if (!t || t.id === by || !this.w.placed(t.id, s.day)) return { ok: false, why: "wf_why_not_on_staff" };
    if (this.swaps.some((x) => x.shift === shift && (x.state === "asked" || x.state === "accepted"))) return { ok: false, why: "pay_why_swap" };
    const id = this.next("SWP"); this.swaps.push({ id, shift, from: by, to: t.id, by, state: "asked", decidedBy: null, why: "" }); return { ok: true, id };
  }
  /** Only the person asked answers; accepting checks every rule for them. */
  answerSwap(id: string, yes: boolean, by: string): PayRes {
    const w = this.swaps.find((x) => x.id === id); if (!w || w.state !== "asked") return { ok: false, why: "wf_why_state" };
    if (w.to !== by) return { ok: false, why: "wf_why_own_only" };
    if (!yes) { w.state = "refused"; w.decidedBy = by; return { ok: true, id }; }
    const s = this.shifts.find((x) => x.id === w.shift)!, chk = this.shiftProblem(w.to, s, false, s.id);
    if (chk.why) return { ok: false, why: chk.why };
    w.state = "accepted"; return { ok: true, id };
  }
  /** A manager of both people (neither of them) approves; the rules are checked again and the shift moves. */
  approveSwap(id: string, yes: boolean, by: string, reason = ""): PayRes {
    const w = this.swaps.find((x) => x.id === id); if (!w || w.state !== "accepted") return { ok: false, why: "wf_why_state" };
    const s = this.shifts.find((x) => x.id === w.shift); if (!s) return { ok: false, why: "wf_why_state" };
    if (by === w.from || by === w.to) return { ok: false, why: "wf_why_own" };
    if (!this.mayAnswer(by, w.from, s.day) || !this.mayAnswer(by, w.to, s.day)) return { ok: false, why: "wf_why_scope" };
    if (!yes) { if (!reason.trim()) return { ok: false, why: "wf_why_reason" }; w.state = "refused"; w.decidedBy = by; w.why = reason.trim(); return { ok: true, id }; }
    const chk = this.shiftProblem(w.to, s, false, s.id); if (chk.why) return { ok: false, why: chk.why };
    s.person = w.to; s.by = by; s.shortRest = chk.short; w.state = "approved"; w.decidedBy = by; return { ok: true, id };
  }
  withdrawSwap(id: string, by: string): PayRes {
    const w = this.swaps.find((x) => x.id === id); if (!w || (w.state !== "asked" && w.state !== "accepted")) return { ok: false, why: "wf_why_state" };
    if (w.from !== by) return { ok: false, why: "wf_why_own_only" };
    w.state = "withdrawn"; return { ok: true, id };
  }

  // ---- suggested rosters from demand (LynkAttend, leader gap demand_scheduling) -------------------------------------------------
  /** People needed in each hour from expected visits in that hour and how many visits one person handles in an hour (rounded up). */
  static demandFromVisits(visits: readonly number[], perPersonPerHour: number): number[] {
    if (!Number.isInteger(perPersonPerHour) || perPersonPerHour <= 0) return visits.map(() => 0);
    return visits.map((v) => (Number.isInteger(v) && v > 0 ? Math.ceil(v / perPersonPerHour) : 0));
  }
  /** Suggests shifts covering the people needed in each hour of a day (24 whole numbers), from the people named, fairly (the person
   *  with the fewest minutes that week first, then in the order the people were given) and keeping every rule. Nothing is planned: a manager plans the suggestion. */
  suggestRoster(o: { day: string; need: readonly number[]; people: readonly string[] }, by: string): PayRes & { suggestions?: Suggested[]; unmet?: number[] } {
    if (!payDayOk(o.day) || o.need.length !== 24 || o.need.some((n) => !Number.isInteger(n) || n < 0 || n > 999)) return { ok: false, why: "pay_why_needs" };
    if (!this.managesAnyone(by, o.day)) return { ok: false, why: "wf_why_scope" };
    const D = PYR.rosters.demand, people = [...new Set(o.people)].filter((p) => this.w.placed(p, o.day) && this.mayManage(by, p, o.day));
    const last = o.need.reduce((l, n, h) => (n > 0 ? h : l), -1), cover = new Array<number>(24).fill(0), out: Suggested[] = [], unmet: number[] = [];
    const wk = this.weekOf(o.day), minutes = (p: string): number => [...this.shifts.filter((s) => s.person === p), ...out.filter((s) => s.person === p)].filter((s) => this.weekOf(s.day) === wk).reduce((t, s) => t + this.worked(s), 0);
    for (let guard = 0; guard < 24 * 50; guard++) {
      const h = o.need.findIndex((n, i) => cover[i]! < n && !unmet.includes(i)); if (h < 0) break;
      const start = h * 60; let end = Math.min(start + D.shift_minutes, PYR.time.longest_shift_minutes + start, (last + 1) * 60);
      if (end - start < D.min_shift_minutes) end = Math.min(start + D.min_shift_minutes, 1440);
      // the break each person's country needs for a shift this long (their organisation's or confirmed country limits)
      const brk = (p: string): number => { const { rules } = this.timeRules(this.w.placed(p, o.day)?.country ?? ""); return rules.break_after_minutes !== null && rules.break_minutes !== null && end - start > rules.break_after_minutes ? rules.break_minutes : 0; };
      const pick = people.slice().sort((a, b) => minutes(a) - minutes(b) || people.indexOf(a) - people.indexOf(b))
        .find((p) => !this.shiftProblem(p, { day: o.day, start, end, breakMinutes: brk(p) }, false, "", out).why);
      if (!pick) { unmet.push(h); continue; }
      out.push({ person: pick, day: o.day, start, end, breakMinutes: brk(pick), why: "py_why_fewest" });
      for (let i = h; i < Math.min(24, Math.ceil(end / 60)); i++) cover[i] = cover[i]! + 1;
    }
    return { ok: true, suggestions: out, unmet: unmet.sort((a, b) => a - b) };
  }
  /** Plans the suggested shifts a manager chose; each one is checked again and any that no longer fits is left out with its reason. */
  planSuggested(list: readonly Suggested[], by: string): PayRes & { failed?: { person: string; why: string }[] } {
    const failed: { person: string; why: string }[] = []; let n = 0;
    for (const s of list) { const r = this.planShift({ person: s.person, day: s.day, start: s.start, end: s.end, breakMinutes: s.breakMinutes }, by); if (r.ok) n++; else failed.push({ person: s.person, why: r.why ?? "wf_why_state" }); }
    return { ok: n > 0 || !list.length, value: n, failed };
  }
  submitTimesheet(o: { person: string; week: string; lines: TimeLine[] }, by: string): PayRes {
    const e = this.w.person(o.person); if (!e) return { ok: false, why: "wf_why_person" };
    if (by !== e.id && !this.boss(by)) return { ok: false, why: "wf_why_own_only" };
    if (!payDayOk(o.week) || payWeekday(o.week) !== "mon") return { ok: false, why: "pay_why_week" };
    if (!o.lines.length) return { ok: false, why: "pay_why_times" };
    const perDay: Record<string, number> = {};
    for (const l of o.lines) {
      const k = dayNumber(l.day) - dayNumber(o.week);
      if (!payDayOk(l.day) || k < 0 || k > 6) return { ok: false, why: "pay_why_week" };
      if (l.day > this.today()) return { ok: false, why: "pay_why_future" };
      if (!Number.isInteger(l.minutes) || l.minutes <= 0) return { ok: false, why: "pay_why_times" };
      if (l.project && !this.projects.some((p) => p.code === l.project)) return { ok: false, why: "pay_why_project" };
      if (!this.w.placed(e.id, l.day)) return { ok: false, why: "wf_why_not_on_staff" };
      perDay[l.day] = (perDay[l.day] ?? 0) + l.minutes; if (perDay[l.day]! > 1440) return { ok: false, why: "pay_why_times" };
    }
    const old = this.sheets.find((s) => s.person === e.id && s.week === o.week && s.state !== "returned");
    if (old && old.state === "approved") return { ok: false, why: "wf_why_twice" };
    if (old) { old.lines = o.lines.map((l) => ({ ...l })); old.state = "submitted"; return { ok: true, id: old.id }; }
    const id = this.next("TS"); this.sheets.push({ id, person: e.id, week: o.week, lines: o.lines.map((l) => ({ ...l })), state: "submitted", by, decidedBy: null, why: "" }); return { ok: true, id };
  }
  decideTimesheet(id: string, yes: boolean, by: string, why = ""): PayRes {
    const s = this.sheets.find((x) => x.id === id); if (!s || s.state !== "submitted") return { ok: false, why: "wf_why_state" };
    if (by === s.person) return { ok: false, why: "wf_why_own" };
    // the last day worked, so somebody who joined in the middle of the week has a manager on it
    if (!this.mayAnswer(by, s.person, s.lines.map((l) => l.day).sort().pop()!)) return { ok: false, why: "wf_why_approver" };
    if (!yes && !why.trim()) return { ok: false, why: "wf_why_reason" };
    s.state = yes ? "approved" : "returned"; s.decidedBy = by; s.why = why.trim(); return { ok: true };
  }
  /** Approved minutes of a person in the weeks that start in a month, by project ("" is time on no project). */
  private minutesIn(person: string, period: string): { byProject: Record<string, number>; weeks: number[] } {
    const byProject: Record<string, number> = {}, weeks: number[] = [];
    for (const s of this.sheets.filter((x) => x.person === person && x.state === "approved" && x.week.startsWith(`${period}-`))) {
      let wk = 0; for (const l of s.lines) { byProject[l.project] = (byProject[l.project] ?? 0) + l.minutes; wk += l.minutes; } weeks.push(wk);
    }
    return { byProject, weeks };
  }
  /** The exit questions were answered (ts/src/hrdesklive.ts): only that, never when or what. */
  exitAnswered(person: string): void { const l = (this.leaving[person] ??= []); if (!l.includes("exit_interview")) l.push("exit_interview"); }
  leavingStep(person: string, step: string, by: string): PayRes {
    if (!this.w.person(person)) return { ok: false, why: "wf_why_person" };
    if (!(PYH.checklists["leaving"] ?? []).some((i) => i.id === step)) return { ok: false, why: "wf_why_step" };
    if (by === person) return { ok: false, why: "wf_why_own" };
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (!this.scopeOk(by, person)) return { ok: false, why: "wf_why_scope" };
    const l = (this.leaving[person] ??= []); if (!l.includes(step)) l.push(step); return { ok: true };
  }

  // ---- payroll runs (HCM-005, PAY-001) ---------------------------------------------------------------------------------------
  private costCentre(unit: string): string { let u = this.w.unit(unit); while (u && !u.costCentre) u = u.parent ? this.w.unit(u.parent) : undefined; return u?.costCentre ?? ""; }
  /** Salary for a month from the records in force on each day: whole segments of the same pay and full-time share. */
  private salary(person: string, period: string, cur: string): { amount: number; days: number } {
    const D = payMonthDays(period); let amount = 0, days = 0, seg: { yearly: number; fte: number; n: number } | null = null;
    const close = (): void => { if (seg) amount += mulDiv(seg.yearly * seg.fte, seg.n, 12 * 10000 * D); seg = null; };
    for (let d = 1; d <= D; d++) {
      const day = payDay(period, d), p = this.w.placed(person, day), r = this.payOn(person, day);
      if (!p || p.away || !r || r.currency !== cur) { close(); continue; }
      days++;
      if (seg && seg.yearly === r.yearly && seg.fte === p.fte) seg.n++; else { close(); seg = { yearly: r.yearly, fte: p.fte, n: 1 }; }
    }
    close(); return { amount, days };
  }
  /** What a month comes to for somebody's time in one currency, from everything known now: salary, allowances (for the days they are
   *  on staff and not on a leave of absence), unpaid leave on the days that fall in the month (never more than the salary) and the
   *  approved overtime of the weeks that start in it. */
  private monthOf(person: string, period: string, cur: string): PayLine[] {
    const D = payMonthDays(period), first = payDay(period, 1), last = payDay(period, D), at = this.standing(person, last), lines: PayLine[] = [];
    const gone = this.w.placed(person, last) ? null : this.w.leftOn(person, last); if (!at || (gone && gone < first)) return lines;
    const sal = this.salary(person, period, cur); if (sal.amount) lines.push({ kind: "salary", amount: sal.amount, note: `${sal.days}/${D}` });
    for (const x of this.extras.filter((a) => a.person === person && a.from <= last && (!a.to || a.to >= first))) {
      let n = 0;
      for (let d = 1; d <= D; d++) { const day = payDay(period, d), p = day >= x.from && (!x.to || day <= x.to) ? this.w.placed(person, day) : null; if (p && !(x.kind === "allowance" && p.away) && this.currencyOn(person, day) === cur) n++; }
      const amt = mulDiv(x.monthly, n, D); if (amt) lines.push({ kind: x.kind, amount: amt, note: x.name });
    }
    const rec = this.payOn(person, gone ?? last); if (!rec || rec.currency !== cur) return lines;
    const half = this.w.leave.filter((q) => q.person === person && q.kind === "unpaid" && q.state === "approved" && q.from <= (gone ?? last) && q.to >= first).reduce((a, q) => a + this.w.halfIn(q, first, gone ?? last), 0);
    const off = Math.min(sal.amount, mulDiv(rec.yearly * at.fte, half, (PYR.pay.hours_a_year / 8) * 2 * 10000)); if (off) lines.push({ kind: "unpaid_leave", amount: -off, note: String(half) });
    const o = this.overtimeOf(person, period), ot = o.off ? o.paid : o.minutes;
    if (ot) lines.push({ kind: "overtime", amount: mulDiv(rec.yearly * ot, PYH.pay.overtime.multiplier_bp, PYR.pay.hours_a_year * 60 * 10000), note: String(ot) });
    return lines;
  }
  private static readonly TIME: readonly PayKind[] = ["salary", "allowance", "unpaid_leave", "overtime", "arrears"];
  private static time(lines: readonly PayLine[]): number { return lines.filter((l) => LivePay.TIME.includes(l.kind)).reduce((a, l) => a + l.amount, 0); }
  private posted(cur: string): PayRun[] { return this.runs.filter((r) => r.currency === cur && (r.state === "posted" || r.state === "paid")); }
  /** What the posted months before one come to now, less what they paid: owed to somebody (above zero) or to be taken back. */
  private behind(person: string, period: string, cur: string): number {
    const paid = this.paidFor[`${person}|${cur}`] ?? {}; let n = 0;
    for (const r of this.posted(cur)) if (r.period < period) n += LivePay.time(this.monthOf(person, r.period, cur)) - (paid[r.period] ?? 0);
    return n;
  }
  /** People who have left and were paid more than they were owed, with nothing left to take it from: asked back, never guessed. */
  owedBack(viewer: string): { person: string; amount: number; currency: string }[] {
    if (!this.boss(viewer)) return [];
    const out: { person: string; amount: number; currency: string }[] = [];
    for (const key of Object.keys(this.paidFor)) {
      const [person, cur] = key.split("|") as [string, string], end = this.w.leftOn(person, this.today()); if (!end || !this.finalDone.has(`${person}|${end}`) || !this.scopeOk(viewer, person)) continue;
      const n = this.behind(person, "9999-99", cur); if (n < 0) out.push({ person, amount: -n, currency: cur });
    }
    return out;
  }
  /** Works out a month's run for everyone on payroll in it, in each currency people are paid in; the country engine gives tax and
   *  social contributions. A leaver whose leaving checklist is not ready is held out until it is, in this run or a later one. A run
   *  not yet approved may be calculated again; an earlier month's run is finished first, so nothing is paid twice. */
  calculate(period: string, by: string): PayRes {
    const no = this.whole(by); if (no) return { ok: false, why: no };
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return { ok: false, why: "wf_why_day" };
    const main = this.mainCurrency(), all = [main, ...[...new Set(this.records.filter((r) => r.state === "in_force").map((r) => r.currency))].filter((c) => c !== main).sort()];
    const made: { cur: string; w: Omit<PayRun, "id" | "state" | "by" | "approvedBy" | "journal" | "payRef"> }[] = [];
    let open = 0;
    for (const cur of all) {
      const run = this.runs.find((r) => r.period === period && r.currency === cur);
      if (run && run.state !== "draft" && run.state !== "calculated") continue;
      if (this.runs.some((r) => r.currency === cur && r.period < period && r.state !== "posted" && r.state !== "paid")) return { ok: false, why: "pay_why_order" };
      const w = this.workOut(period, cur); if (typeof w === "string") return { ok: false, why: w };
      open++; if (cur !== main && !run && !w.slips.length && !w.held.length) continue;
      made.push({ cur, w });
    }
    if (!open) return { ok: false, why: "wf_why_state" };
    let id = "", n = 0;
    for (const { w } of made) {
      let run = this.runs.find((r) => r.period === period && r.currency === w.currency);
      if (run) Object.assign(run, w, { state: "calculated", by });
      else { run = { id: this.next("RUN"), state: "calculated", by, approvedBy: null, journal: null, payRef: null, ...w }; this.runs.push(run); }
      id ||= run.id; n += w.slips.length;
    }
    return made.length ? { ok: true, id, value: n } : { ok: false, why: "wf_why_state" };
  }
  /** One currency's figures for a month from everything known now (nothing is kept), or the reason they cannot be worked out. */
  private workOut(period: string, cur: string): Omit<PayRun, "id" | "state" | "by" | "approvedBy" | "journal" | "payRef"> | string {
    const last = payDay(period, payMonthDays(period)), slips: Payslip[] = [], held: string[] = [], finals: PayRun["finals"] = [];
    const posted = this.posted(cur).filter((r) => r.period < period);
    for (const e of this.w.staff) {
      if (!PYH.on_payroll.includes(e.kind)) continue;
      const place = this.standing(e.id, last); if (!place) continue;
      const end = this.w.placed(e.id, last) && !(this.w.leftOn(e.id, last) === last) ? null : this.w.leftOn(e.id, last), inMonth = !end || end >= payDay(period, 1);
      const owes = !!end && !this.finalDone.has(`${e.id}|${end}`) && (inMonth || posted.some((r) => r.period >= end.slice(0, 7))) && this.currencyOn(e.id, end) === cur;
      const lines = inMonth ? this.monthOf(e.id, period, cur) : [], back = this.behind(e.id, period, cur);
      if (!inMonth && !owes && back <= 0) continue;
      if (owes && !finalPayReady(this.leaving[e.id] ?? [])) { held.push(e.id); continue; }
      const rec = this.payOn(e.id, end ?? last), bal = owes && rec ? Math.max(0, this.w.balance(e.id, "annual", end).available) : 0;
      const out = bal && rec ? mulDiv(rec.yearly * place.fte, bal, (PYR.pay.hours_a_year / 8) * 2 * 10000) : 0;
      // what was paid too much is taken back only as far as this month's pay goes; the rest waits for the next run
      const arrears = Math.max(back, -Math.max(0, LivePay.time(lines) + out));
      if (arrears) lines.push({ kind: "arrears", amount: arrears, note: "" });
      if (out) lines.push({ kind: "leave_payout", amount: out, note: String(bal) });
      if (owes) finals.push({ person: e.id, end, half: bal });
      if (cur === this.currencyOn(e.id, end ?? last)) {
        for (const x of this.reimbursements.filter((q) => q.person === e.id && q.period === period)) lines.push({ kind: "reimbursement", amount: x.amount, note: x.ref });
        for (const x of this.bonuses.filter((q) => q.person === e.id && q.period === period && q.state === "approved")) lines.push({ kind: "bonus", amount: x.amount, note: x.reason });
        for (const x of this.advances.filter((q) => q.person === e.id && q.period === period && q.state === "approved")) lines.push({ kind: "advance", amount: x.amount, note: x.id });
        for (const x of this.commissions.filter((q) => q.person === e.id && q.period === period)) lines.push({ kind: "commission", amount: x.amount, note: x.ref });
      }
      if (!lines.length) continue;
      const gross = lines.filter((l) => (PYR.pay.taxable as readonly string[]).includes(l.kind)).reduce((a, l) => a + l.amount, 0);
      const benefits = lines.filter((l) => (PYR.pay.employer_only as readonly string[]).includes(l.kind)).reduce((a, l) => a + l.amount, 0);
      const reimbursed = lines.filter((l) => (PYR.pay.untaxed as readonly string[]).includes(l.kind)).reduce((a, l) => a + l.amount, 0);
      const accrued = lines.filter((l) => ((PYR.pay as { accrued?: readonly string[] }).accrued ?? []).includes(l.kind)).reduce((a, l) => a + l.amount, 0);
      const advanced = lines.filter((l) => l.kind === "advance").reduce((a, l) => a + l.amount, 0);
      slips.push({ person: e.id, name: e.name, lines, gross, employeeTax: 0, employeeSocial: 0, employerSocial: 0, benefits, reimbursed, accrued, advanced, net: reimbursed + advanced, costs: [], cc: this.costCentre(place.unit) });
    }
    // tax and social contributions only from the country engine, one call per country
    const byCountry = new Map<string, Payslip[]>();
    for (const s of slips) { const c = this.standing(s.person, last)!.country; byCountry.set(c, [...(byCountry.get(c) ?? []), s]); }
    for (const [country, list] of byCountry) {
      const taxed = list.filter((s) => s.gross);
      if (!taxed.length) continue;
      const r = this.engine.calculate(country, period, taxed.map((s) => ({ person: s.person, taxable: s.gross })));
      if (!r.ok || !r.results) return r.why ?? "pay_why_engine";
      for (const s of taxed) { const x = r.results.find((y) => y.person === s.person); if (!x) return "pay_why_engine"; s.employeeTax = x.employeeTax; s.employeeSocial = x.employeeSocial; s.employerSocial = x.employerSocial; s.net = s.gross - x.employeeTax - x.employeeSocial + s.reimbursed + s.advanced; }
    }
    // an advance comes back in equal parts from the months after it, all of it with the final pay, and never more than the net pay
    for (const s of slips) for (const x of this.advances.filter((q) => q.person === s.person && q.state === "approved" && q.period < period)) {
      const left = this.advanceLeft(x.id), back = Math.min(finals.some((f) => f.person === s.person) ? left : Math.ceil(x.amount / x.months), left, Math.max(0, s.net)); if (back <= 0) continue;
      s.lines.push({ kind: "advance_back", amount: -back, note: x.id }); s.advanced -= back; s.net -= back;
    }
    // cost on the cost centre, and on projects by the share of approved hours booked to each
    for (const s of slips) {
      const { byProject } = this.minutesIn(s.person, period), keys = Object.keys(byProject).filter((k) => k).sort(), total = Object.values(byProject).reduce((a, b) => a + b, 0);
      const weights = [...keys.map((k) => byProject[k]!), total - keys.reduce((a, k) => a + byProject[k]!, 0)];
      const own = s.gross - s.accrued, wages = keys.length ? paySplit(own, weights) : [own], er = keys.length ? paySplit(s.employerSocial, weights) : [s.employerSocial];
      s.costs = [...keys.map((k, i) => ({ cc: s.cc, project: k, wages: wages[i]!, employer: er[i]! })), { cc: s.cc, project: "", wages: wages[wages.length - 1]!, employer: er[er.length - 1]! }].filter((c) => c.wages || c.employer);
    }
    const sum = (f: (s: Payslip) => number): number => slips.reduce((a, s) => a + f(s), 0);
    const total = { gross: sum((s) => s.gross), net: sum((s) => s.net), tax: sum((s) => s.employeeTax), social: sum((s) => s.employeeSocial + s.employerSocial), employer: sum((s) => s.employerSocial), benefits: sum((s) => s.benefits), reimbursed: sum((s) => s.reimbursed), accrued: sum((s) => s.accrued), advanced: sum((s) => s.advanced) };
    const engine = { name: this.engine.name, version: this.engine.version, sample: this.engine.sample };
    return { period, currency: cur, engine, slips, held, total, finals };
  }
  run(id: string): PayRun | undefined { return this.runs.find((r) => r.id === id); }
  /** The month's run that pays somebody: the one in the currency they are paid in at its end. */
  runFor(person: string, period: string): PayRun | undefined { const id = this.w.person(person)?.id ?? person, cur = this.currencyOn(id, payDay(period, payMonthDays(period))); return this.runs.find((r) => r.period === period && r.currency === cur); }
  /** Expenses LynkAcc owes a person, repaid with the wages of a month that has not been posted yet; each claim joins one run only. */
  addReimbursement(o: { person: string; period: string; amount: number; ref: string }, by: string): PayRes {
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (!Number.isSafeInteger(o.amount) || o.amount <= 0) return { ok: false, why: "pay_why_amount" };
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(o.period) || !this.w.person(o.person)) return { ok: false, why: "wf_why_person" };
    const run = this.runFor(o.person, o.period);
    if (run && run.state !== "draft" && run.state !== "calculated") return { ok: false, why: "wf_why_state" };
    if (this.reimbursements.some((x) => x.ref === o.ref)) return { ok: false, why: "wf_why_twice" };
    this.reimbursements.push({ ...o, by }); return { ok: true };
  }
  /** Sales commission LynkCRM's run accrued (catalog/commission.v1.json pay): taxable pay for a month not posted yet; its cost was
   *  booked by the commission run, so the payroll journal clears sales commission payable for it. Each statement joins one run only. */
  addCommission(o: { person: string; period: string; amount: number; ref: string }, by: string): PayRes {
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (!Number.isSafeInteger(o.amount) || o.amount <= 0) return { ok: false, why: "pay_why_amount" };
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(o.period) || !this.w.person(o.person)) return { ok: false, why: "wf_why_person" };
    const run = this.runFor(o.person, o.period);
    if (run && run.state !== "draft" && run.state !== "calculated") return { ok: false, why: "wf_why_state" };
    if (this.commissions.some((x) => x.ref === o.ref)) return { ok: false, why: "wf_why_twice" };
    this.commissions.push({ ...o, by }); return { ok: true };
  }
  approveRun(id: string, by: string): PayRes {
    const r = this.run(id); if (!r || r.state !== "calculated") return { ok: false, why: "wf_why_state" };
    if (r.by === by) return { ok: false, why: "wf_why_own" };
    const no = this.whole(by); if (no) return { ok: false, why: no };
    // what is approved is what is true now: leave, pay, hours or a commission added since means the run is calculated again
    const now = this.workOut(r.period, r.currency); if (typeof now === "string") return { ok: false, why: now };
    if (JSON.stringify([now.slips, now.held]) !== JSON.stringify([r.slips, r.held])) return { ok: false, why: "pay_why_changed" };
    r.state = "approved"; r.approvedBy = by; return { ok: true };
  }
  /** The run's journal lines: wages and employer contributions by cost centre and project, benefits by cost centre, then what is owed. */
  journalLines(r: PayRun): { lines: Line[]; dims: Record<string, string>[] } {
    const acc = PYR.accounts, cost = new Map<string, number>();
    const add = (account: string, cc: string, project: string, n: number): void => { if (n) { const k = `${account}|${cc}|${project}`; cost.set(k, (cost.get(k) ?? 0) + n); } };
    for (const s of r.slips) { for (const c of s.costs) { add(acc.wages, c.cc, c.project, c.wages); add(acc.employer_social, c.cc, c.project, c.employer); } add(acc.benefits, s.cc, "", s.benefits); }
    const lines: Line[] = [], dims: Record<string, string>[] = [];
    for (const [k, n] of [...cost.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
      const [account, cc, project] = k.split("|") as [string, string, string];
      lines.push(n > 0 ? [account, n, 0] : [account, 0, -n]); dims.push({ ...(cc ? { cost_centre: cc } : {}), ...(project ? { project } : {}) });
    }
    if (r.total.reimbursed) { lines.push([acc.staff_claims, r.total.reimbursed, 0]); dims.push({}); }
    if (r.total.accrued) { lines.push([acc.commission_payable, r.total.accrued, 0]); dims.push({}); }
    if (r.total.advanced) { lines.push(r.total.advanced > 0 ? [acc.staff_advances, r.total.advanced, 0] : [acc.staff_advances, 0, -r.total.advanced]); dims.push({}); }
    for (const [account, n] of [[acc.net_payable, r.total.net], [acc.tax_withheld, r.total.tax], [acc.social_payable, r.total.social], [acc.benefits_payable, r.total.benefits]] as const) if (n) { lines.push([account, 0, n]); dims.push({}); }
    return { lines, dims };
  }
  /** Sends the approved run to LynkAcc as one journal (key payroll:<run>), which a second person approves there. */
  post(id: string, books: LiveBooks, by: string): PayRes {
    const r = this.run(id); if (!r || r.state !== "approved") return { ok: false, why: "wf_why_state" };
    const no = this.whole(by); if (no) return { ok: false, why: no };
    if (r.currency && r.currency !== books.gl.entity.currency) return { ok: false, why: "pay_why_books_currency" };
    const { lines, dims } = this.journalLines(r);
    for (const d of dims) for (const [kind, code] of Object.entries(d)) if (!books.gl.dims[kind]?.some((v) => v.code === code)) books.gl.addDimValue(kind, code, kind === "project" ? this.projects.find((p) => p.code === code)?.name ?? code : code, by);
    const res = books.sendKeyed({ date: payDay(r.period, payMonthDays(r.period)), lines, ref: r.id, by, key: `payroll:${r.id}`, src: "payroll", dims });
    if (!res.ok) return { ok: false, why: res.why ?? "wf_why_state" };
    r.journal = res.id ?? null; r.state = "posted";
    for (const s of r.slips) (this.paidFor[`${s.person}|${r.currency}`] ??= {})[r.period] = LivePay.time(s.lines);
    for (const s of r.slips) { const o = this.overtimeOf(s.person, r.period); if (o.off && o.half) this.w.credit({ person: s.person, kind: "time_off_in_lieu", year: +r.period.slice(0, 4), half: o.half, reason: "overtime", by: "payroll", day: this.today() }); }
    for (const f of r.finals) { this.finalDone.add(`${f.person}|${f.end}`); delete this.leaving[f.person]; if (f.half) this.w.paidOut.push({ person: f.person, kind: "annual", year: +f.end.slice(0, 4), half: f.half }); }
    return { ok: true, id: res.id ?? "" };
  }
  /** The wages file goes to the payment partner; wages count as paid only when the partner confirms (cloud only). */
  sendPayment(id: string, by: string): PayRes {
    const r = this.run(id); if (!r || r.state !== "posted" || r.payRef) return { ok: false, why: "wf_why_state" };
    const no = this.whole(by); if (no) return { ok: false, why: no };
    const s = this.rail.submit(r.id, r.total.net); if (!s.ok) return { ok: false, why: s.why ?? "pay_why_rail" };
    r.payRef = s.ref ?? null; return { ok: true, id: r.payRef ?? "" };
  }
  paymentConfirmed(id: string, books: LiveBooks, date: string): PayRes {
    const r = this.run(id); if (!r || r.state !== "posted" || !r.payRef) return { ok: false, why: "wf_why_state" };
    if (!books.gl.posted(`payroll:${r.id}`)) return { ok: false, why: "pay_why_not_in_books" };
    const res = books.wagesPaid({ date, ref: r.payRef, amount: r.total.net, by: "partner" });
    if (!res.ok) return { ok: false, why: res.why ?? "wf_why_state" };
    r.state = "paid"; return { ok: true };
  }
  /** LynkAcc's payroll accounts against the runs: what the books owe must equal what the runs say is still owed. */
  reconcile(books: LiveBooks): { account: string; books: number; runs: number; difference: number }[] {
    const inBooks = this.runs.filter((r) => (r.state === "posted" || r.state === "paid") && (!r.currency || r.currency === books.gl.entity.currency) && books.gl.posted(`payroll:${r.id}`));
    const acc = PYR.accounts, owed = (f: (r: PayRun) => number, paidToo: boolean): number => inBooks.filter((r) => paidToo || r.state !== "paid").reduce((a, r) => a + f(r), 0);
    return [[acc.net_payable, owed((r) => r.total.net, false)], [acc.tax_withheld, owed((r) => r.total.tax, true)], [acc.social_payable, owed((r) => r.total.social, true)], [acc.benefits_payable, owed((r) => r.total.benefits, true)]]
      .map(([account, runs]) => { const b = books.balance(account as string); return { account: account as string, books: b, runs: runs as number, difference: b - (runs as number) }; });
  }
  /** A payslip: the person themself, HR in their scope or the owner; never a manager. */
  payslip(runId: string, person: string, viewer: string): Payslip | null {
    const r = this.run(runId); if (!r) return null;
    const ok = viewer === person || (this.role(viewer) === "owner") || (this.role(viewer) === "hr" && this.w.covers(viewer, this.standing(person, payDay(r.period, payMonthDays(r.period)))?.country ?? ""));
    return ok ? r.slips.find((s) => s.person === person) ?? null : null;
  }
  /** What LynkProj may see: approved minutes and the cost posted to each project in one currency (frozen copies). */
  projectCosts(currency = this.mainCurrency()): { project: string; minutes: number; cost: number }[] {
    return this.projects.map((p) => ({ project: p.code,
      minutes: this.sheets.filter((s) => s.state === "approved").reduce((a, s) => a + s.lines.filter((l) => l.project === p.code).reduce((x, l) => x + l.minutes, 0), 0),
      cost: this.posted(currency).reduce((a, r) => a + r.slips.reduce((x, s) => x + s.costs.filter((c) => c.project === p.code).reduce((y, c) => y + c.wages + c.employer, 0), 0), 0) }));
  }
}
