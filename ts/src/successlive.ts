/** LynkCRM's customer success engine (enterprise step 6d, Johnny's CRM-09, requirements CS-001 and CS-002; rules in
 *  catalog/success.v1.json, read through ts/src/success.generated.ts). Subscriptions with their term, seats and notice period;
 *  onboarding plans from the template (and an onboarding project in LynkProj); success plans with goals and evidence; health
 *  scores from named, weighted factors, always with their reasons; renewals opened by the daily run exactly lead_days before the
 *  end, with contraction and churn risk; outcomes recorded by one person and approved by another; and expansions co-termed to the
 *  subscription. Revenue is earned only in LynkAcc's contract revenue engine and billing goes only through LynkInv: both are doors
 *  handed in (csRevenueFor, csBillerFor), as is LynkProj (csProjectsFor), never brought in as running code. Money is whole minor
 *  units, shares basis points. */
import { SUCCESS } from "./success.generated.js";
import { dayNumber, fromDayNumber, mulDiv } from "./books.js";
import type { LiveRevenue } from "./revlive.js";
import type { LiveInvoices } from "./invlive.js";
import type { LivePortfolio } from "./portlive.js";

const SR = SUCCESS;
export type CsRole = keyof typeof SR.roles;
export type CsFactor = keyof typeof SR.health.factors;
export type CsOutcome = (typeof SR.renewal.outcomes)[number];
export type CsStep = (typeof SR.onboarding.template)[number]["id"];
export interface CsRes { ok: boolean; why?: string; id?: string; value?: number }

export interface Subscription {
  id: string; account: string; billTo: string; start: string; end: string; months: number; seats: number; unit: number; notice: number; autoRenew: boolean;
  state: (typeof SR.subscription.states)[number]; contract: string | null; billed: number; bills: string[]; previous: string | null; by: string;
}
export interface OnbStep { id: CsStep; target: string; done: string | null; task: string | null }
export interface Onboarding { sub: string; start: string; steps: OnbStep[]; project: string | null }
export interface Goal { id: string; sub: string; text: string; measure: string; target: string; due: string; state: (typeof SR.success_plan.states)[number]; evidence: string; by: string }
export interface HealthInputs { activeSeats: number | null; urgentCases: number | null; overdueDays: number | null; lastTouch: string | null }
export interface FactorScore { factor: CsFactor; value: number | null; points: number; weightBp: number; lost: number }
export interface Health { score: number; rag: "green" | "amber" | "red"; factors: FactorScore[]; reasons: FactorScore[] }
export interface Renewal {
  id: string; sub: string; created: string; end: string; noticeBy: string; currentSeats: number; current: number; proposedSeats: number; proposed: number;
  risks: { key: "contraction" | "churn"; value: number }[]; state: "open" | "recorded" | "approved";
  outcome: CsOutcome | null; seats: number; unit: number; reason: string; evidence: string; noticeDay: string | null; recordedBy: string | null; approvedBy: string | null; next: string | null;
}
export interface Expansion {
  id: string; sub: string; seats: number; from: string; amount: number; state: (typeof SR.expansion.states)[number]; by: string; wonBy: string | null;
  change: string | null; contract: string | null; billed: number; reason: string;
}

/** LynkAcc's contract revenue as the door: open a contract for a term, add a co-termed separate contract, read what it holds. */
export interface CsRevenue {
  open(customer: string, ref: string, start: string, end: string, amount: number, text: string, by: string): CsRes;
  expand(contract: string, from: string, end: string, amount: number, text: string, reason: string, by: string): CsRes;
  contractOf(change: string): string | null;
  status(contract: string): { price: number; billed: number; recognised: number; active: boolean } | null;
}
/** LynkInv as the door: a draft invoice on a contract (issued and approved in LynkInv by its own people). */
export interface CsBiller { bill(customer: string, contract: string, amount: number, text: string, by: string): CsRes }
/** LynkProj as the door: the onboarding project with one task per step, each waiting on the one before. */
export interface CsProjects { open(code: string, name: string, start: string, steps: { id: string; name: string; days: number }[], by: string): { ok: boolean; why?: string; id?: string; tasks?: Record<string, string> }; done(task: string, by: string): CsRes }

export function csRevenueFor(rev: LiveRevenue): CsRevenue {
  return {
    open: (customer, ref, start, end, amount, text, by) => rev.create({ customer, ref, day: start, currency: rev.base, price: amount, lines: [{ kind: "subscription", text, ssp: amount, start, end }] }, by),
    expand: (contract, from, end, amount, text, reason, by) => rev.change({ contract, kind: "separate_contract", day: from, reason, priceChange: amount, add: [{ kind: "subscription", text, ssp: amount, start: from, end }] }, by),
    contractOf: (change) => rev.changes.find((c) => c.id === change)?.child ?? null,
    status: (id) => { const c = rev.contract(id); return c ? { price: rev.priceOf(c), billed: c.billed, recognised: c.recognised, active: c.state === "active" } : null; },
  };
}
export function csBillerFor(inv: LiveInvoices): CsBiller {
  return { bill: (customer, contract, amount, text, by) => { const r = inv.draft({ customer, source: "contract", ref: contract, lines: [{ text, qty: 1000, unit: amount, tax_bp: 0 }] }, by); return r.ok ? { ok: true, id: r.id } : { ok: false, why: r.why } } };
}
export function csProjectsFor(P: LivePortfolio, portfolio: string, pm: string): CsProjects {
  return {
    open: (code, name, start, steps, by) => {
      const r = P.addProject({ code, name, portfolio, pm, start }, by); if (!r.ok) return { ok: false, why: r.why };
      P.addWbs(r.id!, "1", name, "milestone_weights", by);
      const tasks: Record<string, string> = {}; let prev: string | null = null;
      for (const s of steps) {
        const t = P.addTask({ project: r.id!, wbs: "1", name: s.name, days: 0 }, by).id!; tasks[s.id] = t;
        if (prev) P.link(t, prev, "finish_start", 0, by);
        prev = t;
      }
      return { ok: true, id: r.id, tasks };
    },
    done: (task, by) => P.markDone(task, by),
  };
}

const csDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && fromDayNumber(dayNumber(d)) === d;
const csWhole = (n: number): boolean => Number.isSafeInteger(n);
const csPlusDays = (d: string, n: number): string => fromDayNumber(dayNumber(d) + n);
/** The same day n months later (the last day of a shorter month when it has no such day). */
export function csAddMonths(d: string, n: number): string {
  const [y, m, dd] = d.split("-").map(Number) as [number, number, number];
  const t = (m - 1) + n, yy = y + Math.floor(t / 12), mm = (((t % 12) + 12) % 12) + 1, last = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  return `${yy}-${String(mm).padStart(2, "0")}-${String(Math.min(dd, last)).padStart(2, "0")}`;
}
/** Points of a factor from its bands: higher-is-better bands are checked from the top, lower-is-better from the bottom. */
export function csPoints(factor: CsFactor, value: number): number {
  const f = SR.health.factors[factor], bands = f.bands as readonly (readonly [number, number])[];
  if (f.higher_is_better) { for (const [at, pts] of bands) if (value >= at) return pts; return bands[bands.length - 1]![1]; }
  for (const [at, pts] of bands) if (value <= at) return pts;
  return bands[bands.length - 1]![1];
}

export class LiveSuccess {
  users: { id: string; role: CsRole }[] = [];
  subs: Subscription[] = []; onboarding: Onboarding[] = []; goals: Goal[] = []; renewals: Renewal[] = []; expansions: Expansion[] = [];
  inputs = new Map<string, HealthInputs>();
  revenue: CsRevenue | null = null; biller: CsBiller | null = null; projects: CsProjects | null = null;
  audit: { day: string; by: string; what: string; ref: string }[] = [];
  private seq: Record<string, number> = {};
  constructor(private today: () => string) {}
  private next(p: string): string { this.seq[p] = (this.seq[p] ?? 0) + 1; return `${p}-${this.seq[p]}`; }
  private is(u: string, roles: readonly string[]): boolean { const r = this.users.find((x) => x.id === u)?.role; return !!r && roles.includes(r); }
  private log(by: string, what: string, ref: string): void { this.audit.push({ day: this.today(), by, what, ref }); }
  sub(id: string): Subscription | undefined { return this.subs.find((s) => s.id === id); }
  /** The subscription's whole contracted value for its term: seats at the price per seat plus every won expansion. */
  contracted(id: string): number { const s = this.sub(id)!; return this.baseValue(s) + this.expansions.filter((e) => e.sub === id && e.state === "won").reduce((a, e) => a + e.amount, 0); }
  private baseValue(s: Subscription): number { return (s.seats - this.expansions.filter((e) => e.sub === s.id && e.state === "won").reduce((a, e) => a + e.seats, 0)) * s.unit; }
  seatsOf(id: string): number { return this.sub(id)!.seats; }

  // ---- subscriptions ---------------------------------------------------------------------------------------------------------------
  addSubscription(o: { account: string; billTo: string; start: string; months: number; seats: number; unit: number; notice?: number; autoRenew?: boolean }, by: string): CsRes {
    if (!this.is(by, SR.approval.record)) return { ok: false, why: "cs_why_role" };
    if (!o.account.trim()) return { ok: false, why: "cs_why_account" };
    if (!csDayOk(o.start)) return { ok: false, why: "cs_why_day" };
    if (!(SR.subscription.term_months as readonly number[]).includes(o.months)) return { ok: false, why: "cs_why_term" };
    if (!csWhole(o.seats) || o.seats <= 0 || !csWhole(o.unit) || o.unit < 0) return { ok: false, why: "cs_why_amount" };
    const notice = o.notice ?? SR.subscription.notice_days_default; if (!csWhole(notice) || notice < 0 || notice > 365) return { ok: false, why: "cs_why_notice" };
    const id = this.next("SUB");
    this.subs.push({ id, account: o.account.trim(), billTo: o.billTo, start: o.start, end: csPlusDays(csAddMonths(o.start, o.months), -1), months: o.months, seats: o.seats, unit: o.unit, notice, autoRenew: o.autoRenew ?? true,
      state: "active", contract: null, billed: 0, bills: [], previous: null, by });
    this.log(by, "subscription", id); return { ok: true, id };
  }
  /** Finance sends the term to LynkAcc as a contract (approved there by a second person). */
  sendToBooks(id: string, by: string): CsRes {
    const s = this.sub(id); if (!s) return { ok: false, why: "cs_why_sub" };
    if (!this.is(by, SR.approval.send_to_books)) return { ok: false, why: "cs_why_role" };
    if (s.contract) return { ok: false, why: "cs_why_twice" };
    if (!this.revenue) return { ok: false, why: "cs_why_no_books" };
    // The term's own seats only: a won expansion goes to LynkAcc as its own co-termed contract (sendExpansion), never twice.
    const base = this.baseValue(s), seats = s.unit ? base / s.unit : s.seats;
    const r = this.revenue.open(s.account, s.id, s.start, s.end, base, `${seats} seats, ${s.start} to ${s.end}`, by);
    if (!r.ok) return { ok: false, why: r.why }; s.contract = r.id!; this.log(by, "to_books", id); return { ok: true, id: r.id };
  }
  /** The term billed in advance through LynkInv, once, on its approved contract. */
  bill(id: string, by: string): CsRes {
    const s = this.sub(id); if (!s) return { ok: false, why: "cs_why_sub" };
    if (!this.is(by, SR.approval.send_to_books)) return { ok: false, why: "cs_why_role" };
    if (!s.contract || !this.revenue?.status(s.contract)?.active) return { ok: false, why: "cs_why_contract" };
    if (!this.biller) return { ok: false, why: "cs_why_no_billing" };
    const due = this.baseValue(s) - s.billed; if (due <= 0) return { ok: false, why: "cs_why_billed" };
    const r = this.biller.bill(s.billTo, s.contract, due, `${s.account}: ${s.start} to ${s.end}`, by); if (!r.ok) return { ok: false, why: r.why };
    s.billed += due; s.bills.push(r.id!); this.log(by, "bill", id); return { ok: true, id: r.id, value: due };
  }

  // ---- onboarding (CS-001) -----------------------------------------------------------------------------------------------------------
  startOnboarding(sub: string, start: string, by: string, names?: Record<string, string>): CsRes {
    const s = this.sub(sub); if (!s) return { ok: false, why: "cs_why_sub" };
    if (!this.is(by, SR.approval.record)) return { ok: false, why: "cs_why_role" };
    if (this.onboarding.some((o) => o.sub === sub)) return { ok: false, why: "cs_why_twice" };
    if (!csDayOk(start)) return { ok: false, why: "cs_why_day" };
    const plan: Onboarding = { sub, start, steps: SR.onboarding.template.map((t) => ({ id: t.id, target: csPlusDays(start, t.days), done: null, task: null })), project: null };
    if (this.projects) {
      const r = this.projects.open(`ONB-${s.id}`, s.account, start, SR.onboarding.template.map((t) => ({ id: t.id, name: names?.[t.id] ?? t.id, days: t.days })), by);
      if (r.ok) { plan.project = r.id!; for (const st of plan.steps) st.task = r.tasks?.[st.id] ?? null; }
    }
    this.onboarding.push(plan); this.log(by, "onboarding", sub); return { ok: true, id: plan.project ?? sub };
  }
  markStep(sub: string, step: CsStep, day: string, by: string): CsRes {
    const p = this.onboarding.find((o) => o.sub === sub); const st = p?.steps.find((x) => x.id === step); if (!p || !st) return { ok: false, why: "cs_why_step" };
    if (!this.is(by, SR.approval.record)) return { ok: false, why: "cs_why_role" };
    if (st.done) return { ok: false, why: "cs_why_twice" };
    if (!csDayOk(day) || day < p.start) return { ok: false, why: "cs_why_day" };
    const i = p.steps.indexOf(st); if (p.steps.slice(0, i).some((x) => !x.done)) return { ok: false, why: "cs_why_step_order" };
    st.done = day; if (st.task && this.projects) this.projects.done(st.task, by);
    this.log(by, `step:${step}`, sub); return { ok: true };
  }
  lateSteps(sub: string, day: string): OnbStep[] { const p = this.onboarding.find((o) => o.sub === sub); return p ? p.steps.filter((s) => !s.done && s.target < day) : []; }
  onboardingDone(sub: string): boolean { const p = this.onboarding.find((o) => o.sub === sub); return !!p && p.steps.every((s) => s.done); }

  // ---- success plans -----------------------------------------------------------------------------------------------------------------
  addGoal(o: { sub: string; text: string; measure: string; target: string; due: string }, by: string): CsRes {
    if (!this.sub(o.sub)) return { ok: false, why: "cs_why_sub" };
    if (!this.is(by, SR.approval.record)) return { ok: false, why: "cs_why_role" };
    if (!o.text.trim() || !o.measure.trim() || !o.target.trim()) return { ok: false, why: "cs_why_goal" };
    if (!csDayOk(o.due)) return { ok: false, why: "cs_why_day" };
    const id = this.next("GOAL"); this.goals.push({ id, sub: o.sub, text: o.text.trim(), measure: o.measure.trim(), target: o.target.trim(), due: o.due, state: "open", evidence: "", by }); return { ok: true, id };
  }
  achieve(goal: string, evidence: string, by: string): CsRes {
    const g = this.goals.find((x) => x.id === goal); if (!g || g.state !== "open") return { ok: false, why: "cs_why_goal" };
    if (!this.is(by, SR.approval.record)) return { ok: false, why: "cs_why_role" };
    if (!evidence.trim()) return { ok: false, why: "cs_why_evidence" };
    g.state = "achieved"; g.evidence = evidence.trim(); return { ok: true };
  }
  goalState(g: Goal, day: string): Goal["state"] { return g.state === "open" && g.due < day ? "missed" : g.state; }

  // ---- health (CS-001) ---------------------------------------------------------------------------------------------------------------
  setInputs(sub: string, o: Partial<HealthInputs>, by: string): CsRes {
    if (!this.sub(sub)) return { ok: false, why: "cs_why_sub" };
    if (!this.is(by, SR.approval.record)) return { ok: false, why: "cs_why_role" };
    for (const k of ["activeSeats", "urgentCases", "overdueDays"] as const) { const v = o[k]; if (v !== undefined && v !== null && (!csWhole(v) || v < 0)) return { ok: false, why: "cs_why_amount" }; }
    if (o.lastTouch && !csDayOk(o.lastTouch)) return { ok: false, why: "cs_why_day" };
    const cur = this.inputs.get(sub) ?? { activeSeats: null, urgentCases: null, overdueDays: null, lastTouch: null };
    this.inputs.set(sub, { ...cur, ...o }); return { ok: true };
  }
  /** The score with every factor, and the reasons: each factor that lost points, the most first. */
  health(sub: string, day: string): Health {
    const s = this.sub(sub)!, i = this.inputs.get(sub) ?? { activeSeats: null, urgentCases: null, overdueDays: null, lastTouch: null };
    const plan = this.onboarding.find((o) => o.sub === sub);
    const values: Record<CsFactor, number | null> = {
      usage: i.activeSeats === null ? null : mulDiv(i.activeSeats, 10000, s.seats),
      support: i.urgentCases, payment: i.overdueDays,
      engagement: i.lastTouch === null ? null : Math.max(0, dayNumber(day) - dayNumber(i.lastTouch)),
      onboarding: plan ? this.lateSteps(sub, day).length : null,
    };
    let sum = 0;
    const factors = (Object.keys(SR.health.factors) as CsFactor[]).map((f) => {
      const w = SR.health.factors[f].weight_bp, v = values[f], pts = v === null ? 100 : csPoints(f, v);
      sum += w * pts; return { factor: f, value: v, points: pts, weightBp: w, lost: mulDiv(w, 100 - pts, 10000) };
    });
    const score = mulDiv(sum, 1, 10000), th = SR.health.thresholds;
    return { score, rag: score >= th.green ? "green" : score >= th.amber ? "amber" : "red", factors, reasons: factors.filter((f) => f.points < 100).sort((a, b) => b.lost - a.lost) };
  }

  // ---- renewals (CS-002) -------------------------------------------------------------------------------------------------------------
  /** The daily run: a renewal opens exactly lead_days before the end (or on the first run inside the window), never earlier. */
  run(day: string): string[] {
    const made: string[] = [];
    for (const s of this.subs) {
      if (s.state !== "active" || this.renewals.some((r) => r.sub === s.id)) continue;
      const left = dayNumber(s.end) - dayNumber(day); if (left > SR.renewal.lead_days || left < 0) continue;
      const i = this.inputs.get(s.id), h = this.health(s.id, day), risks: Renewal["risks"] = [];
      let proposedSeats = s.seats;
      if (i?.activeSeats !== null && i?.activeSeats !== undefined && mulDiv(i.activeSeats, 10000, s.seats) < SR.renewal.contraction_below_bp) { proposedSeats = i.activeSeats; risks.push({ key: "contraction", value: (s.seats - i.activeSeats) * s.unit }); }
      if (h.rag === "red") risks.push({ key: "churn", value: s.seats * s.unit });
      const id = this.next("REN");
      this.renewals.push({ id, sub: s.id, created: day, end: s.end, noticeBy: csPlusDays(s.end, -s.notice), currentSeats: s.seats, current: s.seats * s.unit, proposedSeats, proposed: proposedSeats * s.unit, risks,
        state: "open", outcome: null, seats: 0, unit: s.unit, reason: "", evidence: "", noticeDay: null, recordedBy: null, approvedBy: null, next: null });
      s.state = "renewing"; made.push(id); this.log("system", "renewal", id);
    }
    return made;
  }
  renewal(id: string): Renewal | undefined { return this.renewals.find((r) => r.id === id); }
  /** One person records the outcome with its reason and evidence; churn needs written notice on or before the deadline. */
  record(id: string, o: { outcome: CsOutcome; seats?: number; unit?: number; reason?: string; evidence?: string; noticeDay?: string }, by: string): CsRes {
    const r = this.renewal(id); if (!r || r.state === "approved") return { ok: false, why: "cs_why_renewal" };
    if (!this.is(by, SR.approval.record)) return { ok: false, why: "cs_why_role" };
    if (!(SR.renewal.outcomes as readonly string[]).includes(o.outcome)) return { ok: false, why: "cs_why_outcome" };
    const s = this.sub(r.sub)!, seats = o.outcome === "churned" ? 0 : o.outcome === "renewed" ? (o.seats ?? s.seats) : o.seats ?? -1, unit = o.unit ?? s.unit;
    if (!csWhole(seats) || seats < 0 || !csWhole(unit) || unit < 0) return { ok: false, why: "cs_why_amount" };
    if (o.outcome === "renewed" && seats !== s.seats) return { ok: false, why: "cs_why_seats" };
    if (o.outcome === "expanded" && seats <= s.seats) return { ok: false, why: "cs_why_seats" };
    if (o.outcome === "contracted" && (seats >= s.seats || seats <= 0)) return { ok: false, why: "cs_why_seats" };
    if ((o.outcome === "contracted" || o.outcome === "churned") && (!o.reason?.trim() || !o.evidence?.trim())) return { ok: false, why: "cs_why_evidence" };
    if (o.outcome === "churned") {
      if (!o.noticeDay || !csDayOk(o.noticeDay)) return { ok: false, why: "cs_why_notice_day" };
      if (s.autoRenew && o.noticeDay > r.noticeBy) return { ok: false, why: "cs_why_notice_late" };
    }
    Object.assign(r, { state: "recorded", outcome: o.outcome, seats, unit, reason: (o.reason ?? "").trim(), evidence: (o.evidence ?? "").trim(), noticeDay: o.noticeDay ?? null, recordedBy: by });
    this.log(by, `outcome:${o.outcome}`, id); return { ok: true };
  }
  /** Approved by a customer success manager, finance or the owner who did not record it; a renewal starts the next term. */
  approve(id: string, by: string): CsRes {
    const r = this.renewal(id); if (!r || r.state !== "recorded") return { ok: false, why: "cs_why_renewal" };
    if (!this.is(by, SR.approval.approve_outcome)) return { ok: false, why: "cs_why_role" };
    if (r.recordedBy === by) return { ok: false, why: "cs_why_own" };
    const s = this.sub(r.sub)!; r.state = "approved"; r.approvedBy = by;
    if (r.outcome === "churned") { s.state = "churned"; this.log(by, "churned", id); return { ok: true }; }
    s.state = "renewed";
    const start = csPlusDays(s.end, 1), nid = this.next("SUB");
    this.subs.push({ id: nid, account: s.account, billTo: s.billTo, start, end: csPlusDays(csAddMonths(start, s.months), -1), months: s.months, seats: r.seats, unit: r.unit, notice: s.notice, autoRenew: s.autoRenew,
      state: "active", contract: null, billed: 0, bills: [], previous: s.id, by });
    r.next = nid; this.log(by, "renewed", id); return { ok: true, id: nid };
  }
  /** The value before and after each approved renewal: the evidence that ties renewals, expansion, contraction and churn together. */
  movement(): { renewal: string; account: string; outcome: CsOutcome; before: number; after: number; change: number; reason: string; evidence: string }[] {
    return this.renewals.filter((r) => r.state === "approved").map((r) => { const s = this.sub(r.sub)!, after = r.seats * r.unit;
      return { renewal: r.id, account: s.account, outcome: r.outcome!, before: r.current, after, change: after - r.current, reason: r.reason, evidence: r.evidence }; });
  }

  // ---- expansion (CS-002) ------------------------------------------------------------------------------------------------------------
  /** Seats added from a day to the end of the term, priced for the days left, rounded once. */
  addExpansion(o: { sub: string; seats: number; from: string; reason?: string }, by: string): CsRes {
    const s = this.sub(o.sub); if (!s || (s.state !== "active" && s.state !== "renewing")) return { ok: false, why: "cs_why_sub" };
    if (!this.is(by, SR.approval.record)) return { ok: false, why: "cs_why_role" };
    if (!csWhole(o.seats) || o.seats <= 0) return { ok: false, why: "cs_why_amount" };
    if (!csDayOk(o.from) || o.from < s.start || o.from > s.end) return { ok: false, why: "cs_why_day" };
    const left = dayNumber(s.end) - dayNumber(o.from) + 1, term = dayNumber(s.end) - dayNumber(s.start) + 1;
    const id = this.next("EXP");
    this.expansions.push({ id, sub: s.id, seats: o.seats, from: o.from, amount: mulDiv(o.seats * s.unit, left, term), state: "open", by, wonBy: null, change: null, contract: null, billed: 0, reason: (o.reason ?? "").trim() });
    return { ok: true, id, value: this.expansions[this.expansions.length - 1]!.amount };
  }
  win(id: string, by: string): CsRes {
    const e = this.expansions.find((x) => x.id === id); if (!e || e.state !== "open") return { ok: false, why: "cs_why_expansion" };
    if (!this.is(by, SR.approval.approve_outcome)) return { ok: false, why: "cs_why_role" };
    if (e.by === by) return { ok: false, why: "cs_why_own" };
    e.state = "won"; e.wonBy = by; this.sub(e.sub)!.seats += e.seats; this.log(by, "expansion_won", id); return { ok: true };
  }
  lose(id: string, reason: string, by: string): CsRes {
    const e = this.expansions.find((x) => x.id === id); if (!e || e.state !== "open") return { ok: false, why: "cs_why_expansion" };
    if (!this.is(by, SR.approval.record)) return { ok: false, why: "cs_why_role" };
    if (!reason.trim()) return { ok: false, why: "cs_why_evidence" };
    e.state = "lost"; e.reason = reason.trim(); return { ok: true };
  }
  /** Finance sends a won expansion to LynkAcc as a separate contract at its selling price, then bills it once it is approved there. */
  sendExpansion(id: string, by: string): CsRes {
    const e = this.expansions.find((x) => x.id === id); if (!e || e.state !== "won" || e.change) return { ok: false, why: "cs_why_expansion" };
    if (!this.is(by, SR.approval.send_to_books)) return { ok: false, why: "cs_why_role" };
    const s = this.sub(e.sub)!; if (!this.revenue || !s.contract) return { ok: false, why: "cs_why_contract" };
    const r = this.revenue.expand(s.contract, e.from, s.end, e.amount, `${e.seats} more seats from ${e.from}`, e.reason || "Expansion", by);
    if (!r.ok) return { ok: false, why: r.why }; e.change = r.id!; return { ok: true, id: r.id };
  }
  billExpansion(id: string, by: string): CsRes {
    const e = this.expansions.find((x) => x.id === id); if (!e || !e.change) return { ok: false, why: "cs_why_expansion" };
    if (!this.is(by, SR.approval.send_to_books)) return { ok: false, why: "cs_why_role" };
    e.contract ??= this.revenue?.contractOf(e.change) ?? null; if (!e.contract) return { ok: false, why: "cs_why_contract" };
    if (e.billed >= e.amount) return { ok: false, why: "cs_why_billed" };
    if (!this.biller) return { ok: false, why: "cs_why_no_billing" };
    const s = this.sub(e.sub)!, r = this.biller.bill(s.billTo, e.contract, e.amount - e.billed, `${s.account}: ${e.seats} seats from ${e.from}`, by);
    if (!r.ok) return { ok: false, why: r.why }; e.billed = e.amount; return { ok: true, id: r.id, value: e.amount };
  }

  // ---- contracted value against deferred revenue -------------------------------------------------------------------------------------
  /** Per subscription: the contracted value here against the contract prices in LynkAcc, what was billed here against what LynkAcc
   *  holds as billed, and the deferred revenue (billed and not yet earned) in LynkAcc. */
  ledger(): { sub: string; account: string; contracted: number; inBooks: number; billed: number; billedInBooks: number; recognised: number; deferred: number; agrees: boolean }[] {
    return this.subs.filter((s) => s.contract).map((s) => {
      const ids = [s.contract!, ...this.expansions.filter((e) => e.sub === s.id && e.contract).map((e) => e.contract!)];
      const st = ids.map((x) => this.revenue?.status(x)).filter((x): x is NonNullable<typeof x> => !!x);
      const inBooks = st.reduce((a, x) => a + x.price, 0), billedInBooks = st.reduce((a, x) => a + x.billed, 0), recognised = st.reduce((a, x) => a + x.recognised, 0);
      const billed = s.billed + this.expansions.filter((e) => e.sub === s.id).reduce((a, e) => a + e.billed, 0), contracted = this.contracted(s.id);
      const sent = this.expansions.filter((e) => e.sub === s.id && e.state === "won").every((e) => e.contract);
      return { sub: s.id, account: s.account, contracted, inBooks, billed, billedInBooks, recognised, deferred: Math.max(0, billedInBooks - recognised), agrees: sent && contracted === inBooks && billed === billedInBooks };
    });
  }
}
