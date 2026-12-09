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
export interface PayRecord { id: string; person: string; from: string; yearly: number; currency: string; by: string; reason: string; state: "waiting" | "in_force" | "refused"; approvedBy: string | null; seq: number }
export interface Allowance { id: string; person: string; kind: "allowance" | "benefit"; name: string; monthly: number; from: string; to: string | null; by: string }
export interface Shift { id: string; person: string; day: string; start: number; end: number; by: string; agreed: boolean; shortRest: boolean }
export interface TimeLine { day: string; minutes: number; project: string }
export interface Timesheet { id: string; person: string; week: string; lines: TimeLine[]; state: (typeof PYR.time.timesheet_states)[number]; by: string; decidedBy: string | null; why: string }
export interface PayLine { kind: PayKind; amount: number; note: string }
export interface CostLine { cc: string; project: string; wages: number; employer: number }
export interface Payslip { person: string; name: string; lines: PayLine[]; gross: number; employeeTax: number; employeeSocial: number; employerSocial: number; benefits: number; reimbursed: number; accrued: number; net: number; costs: CostLine[]; cc: string }
/** Expenses repaid with wages (LynkAcc's expense engine hands them over): untaxed, added to net pay, clearing what LynkAcc owes the person. */
export interface Reimbursement { person: string; period: string; amount: number; ref: string; by: string }
export interface PayRun {
  id: string; period: string; state: (typeof PYR.runs.states)[number]; by: string; approvedBy: string | null; engine: { name: string; version: string; sample: boolean } | null;
  slips: Payslip[]; held: string[]; journal: string | null; payRef: string | null; total: { gross: number; net: number; tax: number; social: number; employer: number; benefits: number; reimbursed: number; accrued: number };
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
  engine: PayrollEngine = new SandboxPayrollEngine();
  rail: WageRail = new SandboxWageRail();
  /** Salary already paid for a person and month (with any arrears paid since), so a back-dated raise pays only the difference. */
  private paidSalary: Record<string, Record<string, number>> = {};
  private n: Record<string, number> = {}; private seq = 0;
  constructor(public w: LiveWorkforce) {}
  private next(p: string): string { this.n[p] = (this.n[p] ?? 1000) + 1; return `${p}-${this.n[p]}`; }
  private role(id: string): string { return this.w.user(id)?.role ?? "staff"; }
  private boss(id: string): boolean { const r = this.role(id); return r === "owner" || r === "hr"; }
  private today(): string { return this.w.today(); }

  // ---- pay records (HCM-005, HCM-001) ---------------------------------------------------------------------------------------
  setPay(o: { person: string; from: string; yearly: number; currency: string; reason?: string }, by: string): PayRes {
    const e = this.w.person(o.person); if (!e) return { ok: false, why: "wf_why_person" };
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (!payDayOk(o.from)) return { ok: false, why: "wf_why_day" };
    if (!Number.isInteger(o.yearly) || o.yearly <= 0) return { ok: false, why: "pay_why_amount" };
    if (!/^[A-Z]{3}$/.test(o.currency)) return { ok: false, why: "wf_why_currency" };
    const reason = (o.reason ?? "").trim();
    if (o.from < this.today() && !reason) return { ok: false, why: "wf_why_reason" };
    const first = !this.records.some((r) => r.person === e.id && r.state === "in_force");
    const id = this.next("PAY");
    this.records.push({ id, person: e.id, from: o.from, yearly: o.yearly, currency: o.currency, by, reason, state: first ? "in_force" : "waiting", approvedBy: first ? by : null, seq: ++this.seq });
    return { ok: true, id };
  }
  /** A change of pay is approved by HR or the owner who did not ask for it, never the person paid. */
  approvePay(id: string, yes: boolean, by: string, reason = ""): PayRes {
    const r = this.records.find((x) => x.id === id); if (!r || r.state !== "waiting") return { ok: false, why: "wf_why_state" };
    if (r.by === by || r.person === by) return { ok: false, why: "wf_why_own" };
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (!yes && !reason.trim()) return { ok: false, why: "wf_why_reason" };
    r.state = yes ? "in_force" : "refused"; r.approvedBy = by; return { ok: true };
  }
  /** The record in force on a day: the latest one that started on or before it. */
  payOn(person: string, day: string): PayRecord | null {
    return this.records.filter((r) => r.person === person && r.state === "in_force" && r.from <= day).sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.seq - b.seq)).pop() ?? null;
  }
  addExtra(o: { person: string; kind: "allowance" | "benefit"; name: string; monthly: number; from: string; to?: string | null }, by: string): PayRes {
    if (!this.w.person(o.person)) return { ok: false, why: "wf_why_person" };
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (!o.name.trim()) return { ok: false, why: "wf_why_name" };
    if (!Number.isInteger(o.monthly) || o.monthly <= 0) return { ok: false, why: "pay_why_amount" };
    if (!payDayOk(o.from) || (o.to && (!payDayOk(o.to) || o.to < o.from))) return { ok: false, why: "wf_why_day" };
    const id = this.next("EXT"); this.extras.push({ id, person: this.w.person(o.person)!.id, kind: o.kind, name: o.name.trim(), monthly: o.monthly, from: o.from, to: o.to ?? null, by }); return { ok: true, id };
  }

  // ---- shifts and timesheets (HCM-003) -----------------------------------------------------------------------------------------
  addProject(code: string, name: string, by: string): PayRes {
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (!code.trim() || !name.trim()) return { ok: false, why: "wf_why_name" };
    if (this.projects.some((p) => p.code === code.trim())) return { ok: false, why: "wf_why_twice" };
    this.projects.push({ code: code.trim(), name: name.trim() }); return { ok: true, id: code.trim() };
  }
  private mayManage(by: string, person: string, day: string): boolean { return this.boss(by) || this.w.above(by, person, day); }
  planShift(o: { person: string; day: string; start: number; end: number; agreed?: boolean }, by: string): PayRes {
    const e = this.w.person(o.person); if (!e) return { ok: false, why: "wf_why_person" };
    if (!payDayOk(o.day) || !this.w.placed(e.id, o.day)) return { ok: false, why: "wf_why_not_on_staff" };
    if (!this.mayManage(by, e.id, o.day)) return { ok: false, why: "wf_why_scope" };
    if (!Number.isInteger(o.start) || !Number.isInteger(o.end) || o.start < 0 || o.end <= o.start || o.end > 2880) return { ok: false, why: "pay_why_times" };
    if (o.end - o.start > PYR.time.longest_shift_minutes) return { ok: false, why: "pay_why_long_shift" };
    const abs = (s: { day: string; start: number; end: number }): [number, number] => [dayNumber(s.day) * 1440 + s.start, dayNumber(s.day) * 1440 + s.end];
    const [a, b] = abs(o), mine = this.shifts.filter((s) => s.person === e.id).map(abs);
    if (mine.some(([x, y]) => a < y && x < b)) return { ok: false, why: "pay_why_overlap" };
    const short = mine.some(([x, y]) => (y <= a && a - y < PYR.time.rest_minutes_between_shifts) || (b <= x && x - b < PYR.time.rest_minutes_between_shifts));
    if (short && !o.agreed) return { ok: false, why: "pay_why_rest" };
    const id = this.next("SHF"); this.shifts.push({ id, person: e.id, day: o.day, start: o.start, end: o.end, by, agreed: !!o.agreed, shortRest: short }); return { ok: true, id };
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
    if (!this.mayManage(by, s.person, s.week)) return { ok: false, why: "wf_why_approver" };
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
  leavingStep(person: string, step: string, by: string): PayRes {
    if (!this.w.person(person)) return { ok: false, why: "wf_why_person" };
    if (!(PYH.checklists["leaving"] ?? []).some((i) => i.id === step)) return { ok: false, why: "wf_why_step" };
    if (by === person) return { ok: false, why: "wf_why_own" };
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    const l = (this.leaving[person] ??= []); if (!l.includes(step)) l.push(step); return { ok: true };
  }

  // ---- payroll runs (HCM-005, PAY-001) ---------------------------------------------------------------------------------------
  private endDay(person: string): string | null { return this.w.history(person).filter((c) => c.kind === "end" && c.state === "in_force").map((c) => c.day).pop() ?? null; }
  private costCentre(unit: string): string { let u = this.w.unit(unit); while (u && !u.costCentre) u = u.parent ? this.w.unit(u.parent) : undefined; return u?.costCentre ?? ""; }
  /** Salary for a month from the records in force on each day: whole segments of the same pay and full-time share. */
  private salary(person: string, period: string): { amount: number; days: number } {
    const D = payMonthDays(period); let amount = 0, days = 0, seg: { yearly: number; fte: number; n: number } | null = null;
    const close = (): void => { if (seg) amount += mulDiv(seg.yearly * seg.fte, seg.n, 12 * 10000 * D); seg = null; };
    for (let d = 1; d <= D; d++) {
      const day = payDay(period, d), p = this.w.placed(person, day), r = this.payOn(person, day);
      if (!p || p.away || !r) { close(); continue; }
      days++;
      if (seg && seg.yearly === r.yearly && seg.fte === p.fte) seg.n++; else { close(); seg = { yearly: r.yearly, fte: p.fte, n: 1 }; }
    }
    close(); return { amount, days };
  }
  private lastPlace(person: string, period: string): Placed | null { const D = payMonthDays(period); for (let d = D; d >= 1; d--) { const p = this.w.placed(person, payDay(period, d)); if (p) return p; } return null; }
  /** Works out a month's run for everyone on payroll in it; the country engine gives tax and social contributions. A leaver whose
   *  leaving checklist is not ready is held out of the run until it is. A run not yet approved may be calculated again. */
  calculate(period: string, by: string): PayRes {
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return { ok: false, why: "wf_why_day" };
    let run = this.runs.find((r) => r.period === period);
    if (run && run.state !== "draft" && run.state !== "calculated") return { ok: false, why: "wf_why_state" };
    const D = payMonthDays(period), first = payDay(period, 1), last = payDay(period, D);
    const slips: Payslip[] = [], held: string[] = [];
    for (const e of this.w.staff) {
      if (!PYH.on_payroll.includes(e.kind)) continue;
      const place = this.lastPlace(e.id, period); if (!place) continue;
      const end = this.endDay(e.id), leaver = !!end && end >= first && end <= last;
      if (leaver && !finalPayReady(this.leaving[e.id] ?? [])) { held.push(e.id); continue; }
      const lines: PayLine[] = [], recNow = this.payOn(e.id, last) ?? this.payOn(e.id, end ?? last);
      const sal = this.salary(e.id, period); if (sal.amount) lines.push({ kind: "salary", amount: sal.amount, note: `${sal.days}/${D}` });
      for (const x of this.extras.filter((a) => a.person === e.id && a.from <= last && (!a.to || a.to >= first))) {
        let n = 0; for (let d = 1; d <= D; d++) { const day = payDay(period, d); if (day >= x.from && (!x.to || day <= x.to) && this.w.placed(e.id, day)) n++; }
        const amt = mulDiv(x.monthly, n, D); if (amt) lines.push({ kind: x.kind, amount: amt, note: x.name });
      }
      if (recNow) {
        const half = this.w.leave.filter((q) => q.person === e.id && q.kind === "unpaid" && q.state === "approved" && q.from >= first && q.from <= last).reduce((a, q) => a + q.half, 0);
        if (half) lines.push({ kind: "unpaid_leave", amount: -mulDiv(recNow.yearly * place.fte, half, (PYR.pay.hours_a_year / 8) * 2 * 10000), note: String(half) });
        const { weeks } = this.minutesIn(e.id, period), thr = PYH.pay.overtime.weekly_minutes_threshold;
        const ot = weeks.reduce((a, m) => a + Math.max(0, m - thr), 0);
        if (ot) lines.push({ kind: "overtime", amount: mulDiv(recNow.yearly * ot, PYH.pay.overtime.multiplier_bp, PYR.pay.hours_a_year * 60 * 10000), note: String(ot) });
        let arrears = 0;
        for (const [m, paid] of Object.entries(this.paidSalary[e.id] ?? {})) if (m < period) arrears += this.salary(e.id, m).amount - paid;
        if (arrears) lines.push({ kind: "arrears", amount: arrears, note: "" });
        if (leaver) {
          const bal = Math.max(0, this.w.balance(e.id, "annual", end!).available);
          if (bal) lines.push({ kind: "leave_payout", amount: mulDiv(recNow.yearly * place.fte, bal, (PYR.pay.hours_a_year / 8) * 2 * 10000), note: String(bal) });
        }
      }
      for (const x of this.reimbursements.filter((q) => q.person === e.id && q.period === period)) lines.push({ kind: "reimbursement", amount: x.amount, note: x.ref });
      for (const x of this.commissions.filter((q) => q.person === e.id && q.period === period)) lines.push({ kind: "commission", amount: x.amount, note: x.ref });
      if (!lines.length) continue;
      const gross = lines.filter((l) => (PYR.pay.taxable as readonly string[]).includes(l.kind)).reduce((a, l) => a + l.amount, 0);
      const benefits = lines.filter((l) => (PYR.pay.employer_only as readonly string[]).includes(l.kind)).reduce((a, l) => a + l.amount, 0);
      const reimbursed = lines.filter((l) => (PYR.pay.untaxed as readonly string[]).includes(l.kind)).reduce((a, l) => a + l.amount, 0);
      const accrued = lines.filter((l) => ((PYR.pay as { accrued?: readonly string[] }).accrued ?? []).includes(l.kind)).reduce((a, l) => a + l.amount, 0);
      slips.push({ person: e.id, name: e.name, lines, gross, employeeTax: 0, employeeSocial: 0, employerSocial: 0, benefits, reimbursed, accrued, net: reimbursed, costs: [], cc: this.costCentre(place.unit) });
    }
    // tax and social contributions only from the country engine, one call per country
    const byCountry = new Map<string, Payslip[]>();
    for (const s of slips) { const c = this.lastPlace(s.person, period)!.country; byCountry.set(c, [...(byCountry.get(c) ?? []), s]); }
    for (const [country, list] of byCountry) {
      const taxed = list.filter((s) => s.gross);
      if (!taxed.length) continue;
      const r = this.engine.calculate(country, period, taxed.map((s) => ({ person: s.person, taxable: s.gross })));
      if (!r.ok || !r.results) return { ok: false, why: r.why ?? "pay_why_engine" };
      for (const s of taxed) { const x = r.results.find((y) => y.person === s.person); if (!x) return { ok: false, why: "pay_why_engine" }; s.employeeTax = x.employeeTax; s.employeeSocial = x.employeeSocial; s.employerSocial = x.employerSocial; s.net = s.gross - x.employeeTax - x.employeeSocial + s.reimbursed; }
    }
    // cost on the cost centre, and on projects by the share of approved hours booked to each
    for (const s of slips) {
      const { byProject } = this.minutesIn(s.person, period), keys = Object.keys(byProject).filter((k) => k).sort(), total = Object.values(byProject).reduce((a, b) => a + b, 0);
      const weights = [...keys.map((k) => byProject[k]!), total - keys.reduce((a, k) => a + byProject[k]!, 0)];
      const own = s.gross - s.accrued, wages = keys.length ? paySplit(own, weights) : [own], er = keys.length ? paySplit(s.employerSocial, weights) : [s.employerSocial];
      s.costs = [...keys.map((k, i) => ({ cc: s.cc, project: k, wages: wages[i]!, employer: er[i]! })), { cc: s.cc, project: "", wages: wages[wages.length - 1]!, employer: er[er.length - 1]! }].filter((c) => c.wages || c.employer);
    }
    const sum = (f: (s: Payslip) => number): number => slips.reduce((a, s) => a + f(s), 0);
    const total = { gross: sum((s) => s.gross), net: sum((s) => s.net), tax: sum((s) => s.employeeTax), social: sum((s) => s.employeeSocial + s.employerSocial), employer: sum((s) => s.employerSocial), benefits: sum((s) => s.benefits), reimbursed: sum((s) => s.reimbursed), accrued: sum((s) => s.accrued) };
    const engine = { name: this.engine.name, version: this.engine.version, sample: this.engine.sample };
    if (run) Object.assign(run, { slips, held, total, engine, state: "calculated", by });
    else { run = { id: this.next("RUN"), period, state: "calculated", by, approvedBy: null, engine, slips, held, journal: null, payRef: null, total }; this.runs.push(run); }
    return { ok: true, id: run.id, value: slips.length };
  }
  run(id: string): PayRun | undefined { return this.runs.find((r) => r.id === id); }
  /** Expenses LynkAcc owes a person, repaid with the wages of a month that has not been posted yet; each claim joins one run only. */
  addReimbursement(o: { person: string; period: string; amount: number; ref: string }, by: string): PayRes {
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    if (!Number.isSafeInteger(o.amount) || o.amount <= 0) return { ok: false, why: "pay_why_amount" };
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(o.period) || !this.w.person(o.person)) return { ok: false, why: "wf_why_person" };
    const run = this.runs.find((r) => r.period === o.period);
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
    const run = this.runs.find((r) => r.period === o.period);
    if (run && run.state !== "draft" && run.state !== "calculated") return { ok: false, why: "wf_why_state" };
    if (this.commissions.some((x) => x.ref === o.ref)) return { ok: false, why: "wf_why_twice" };
    this.commissions.push({ ...o, by }); return { ok: true };
  }
  approveRun(id: string, by: string): PayRes {
    const r = this.run(id); if (!r || r.state !== "calculated") return { ok: false, why: "wf_why_state" };
    if (r.by === by) return { ok: false, why: "wf_why_own" };
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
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
    for (const [account, n] of [[acc.net_payable, r.total.net], [acc.tax_withheld, r.total.tax], [acc.social_payable, r.total.social], [acc.benefits_payable, r.total.benefits]] as const) if (n) { lines.push([account, 0, n]); dims.push({}); }
    return { lines, dims };
  }
  /** Sends the approved run to LynkAcc as one journal (key payroll:<run>), which a second person approves there. */
  post(id: string, books: LiveBooks, by: string): PayRes {
    const r = this.run(id); if (!r || r.state !== "approved") return { ok: false, why: "wf_why_state" };
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
    const { lines, dims } = this.journalLines(r);
    for (const d of dims) for (const [kind, code] of Object.entries(d)) if (!books.gl.dims[kind]?.some((v) => v.code === code)) books.gl.addDimValue(kind, code, kind === "project" ? this.projects.find((p) => p.code === code)?.name ?? code : code, by);
    const res = books.sendKeyed({ date: payDay(r.period, payMonthDays(r.period)), lines, ref: r.id, by, key: `payroll:${r.id}`, src: "payroll", dims });
    if (!res.ok) return { ok: false, why: res.why ?? "wf_why_state" };
    r.journal = res.id ?? null; r.state = "posted";
    for (const s of r.slips) { const m = (this.paidSalary[s.person] ??= {}); for (const k of [...Object.keys(m).filter((x) => x < r.period), r.period]) m[k] = this.salary(s.person, k).amount; }
    return { ok: true, id: res.id ?? "" };
  }
  /** The wages file goes to the payment partner; wages count as paid only when the partner confirms (cloud only). */
  sendPayment(id: string, by: string): PayRes {
    const r = this.run(id); if (!r || r.state !== "posted" || r.payRef) return { ok: false, why: "wf_why_state" };
    if (!this.boss(by)) return { ok: false, why: "wf_why_role" };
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
    const inBooks = this.runs.filter((r) => (r.state === "posted" || r.state === "paid") && books.gl.posted(`payroll:${r.id}`));
    const acc = PYR.accounts, owed = (f: (r: PayRun) => number, paidToo: boolean): number => inBooks.filter((r) => paidToo || r.state !== "paid").reduce((a, r) => a + f(r), 0);
    return [[acc.net_payable, owed((r) => r.total.net, false)], [acc.tax_withheld, owed((r) => r.total.tax, true)], [acc.social_payable, owed((r) => r.total.social, true)], [acc.benefits_payable, owed((r) => r.total.benefits, true)]]
      .map(([account, runs]) => { const b = books.balance(account as string); return { account: account as string, books: b, runs: runs as number, difference: b - (runs as number) }; });
  }
  /** A payslip: the person themself, HR in their scope or the owner; never a manager. */
  payslip(runId: string, person: string, viewer: string): Payslip | null {
    const r = this.run(runId); if (!r) return null;
    const ok = viewer === person || (this.role(viewer) === "owner") || (this.role(viewer) === "hr" && this.w.inScope(viewer, person, payDay(r.period, 1)));
    return ok ? r.slips.find((s) => s.person === person) ?? null : null;
  }
  /** What LynkProj may see: approved minutes and the cost posted to each project (frozen copies). */
  projectCosts(): { project: string; minutes: number; cost: number }[] {
    return this.projects.map((p) => ({ project: p.code,
      minutes: this.sheets.filter((s) => s.state === "approved").reduce((a, s) => a + s.lines.filter((l) => l.project === p.code).reduce((x, l) => x + l.minutes, 0), 0),
      cost: this.runs.filter((r) => r.state === "posted" || r.state === "paid").reduce((a, r) => a + r.slips.reduce((x, s) => x + s.costs.filter((c) => c.project === p.code).reduce((y, c) => y + c.wages + c.employer, 0), 0), 0) }));
  }
}
