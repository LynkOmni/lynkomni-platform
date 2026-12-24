/** LynkProj's demand, scenarios, sprints in the plan and the risk forecast (section 6 leader gaps; leader Planview AdaptiveWork;
 *  rules in catalog/portfolio.v1.json demand, scenarios, sprints and risk, read through ts/src/portfolio.generated.ts).
 *  - Demand: anyone with a role asks for a project with its cost and length; people other than the asker score it on weighted
 *    criteria; only an owner or portfolio manager who did not ask approves (the project opens as proposed) or rejects with a reason.
 *  - Scenarios: a set of asked-for projects against a budget and working days; a suggestion that fills the budget by score for each
 *    unit of cost, always labelled; nothing changes until a person applies it, which approves each project by the same rules.
 *  - Sprints in the same plan: a sprint belongs to a lowest work breakdown element measured in units; closing it sets the units
 *    to the points done out of all points, so agile work counts in earned value; velocity per closed sprint.
 *  - Risk forecast and status summary: named signals from the project's own figures into points 0 to 100 with every reason, the
 *    finish forecast from SPI; labelled a forecast, and the summary a draft. It never changes the plan.
 *  Money whole minor units, scores and shares basis points, no decimals. LynkProj's portfolio engine is the only place a project
 *  is made or measured; this file only asks it. */
import { PORTFOLIO } from "./portfolio.generated.js";
import { dayNumber, fromDayNumber, mulDiv } from "./books.js";
import type { LivePortfolio, PfRes, PfRole } from "./portlive.js";

const PJ_DEMAND = PORTFOLIO.demand, PJ_RISK = PORTFOLIO.risk, PJ_SPRINT = PORTFOLIO.sprints;
export type DmCriterion = (typeof PJ_DEMAND.criteria)[number]["id"];
export type DmState = (typeof PJ_DEMAND.states)[number];
export const DM_CRITERIA = PJ_DEMAND.criteria.map((c) => c.id) as readonly DmCriterion[];
export const DM_SCALE: number = PJ_DEMAND.scale_max;
export const SP_POINTS = PJ_SPRINT.points as readonly number[];

export interface DmRequest {
  id: string; code: string; title: string; by: string; portfolio: string; cost: number; days: number; state: DmState;
  scores: Map<string, Record<DmCriterion, number>>; decidedBy: string | null; reason: string; project: string | null; n: number;
}
export interface DmScenario { id: string; name: string; budget: number; days: number; picks: string[]; by: string; applied: boolean }
export interface DmTotals { cost: number; days: number; score: number; fits: boolean; over: number; overDays: number }
export interface SpItem { id: string; project: string; wbs: string; title: string; points: number; sprint: string | null; done: boolean }
export interface Sprint { id: string; project: string; wbs: string; name: string; start: string; days: number; state: "planned" | "open" | "closed"; done: number; total: number }
export interface RiskReason { key: string; points: number; value?: number | string }
export interface Risk { points: number; level: "low" | "medium" | "high"; reasons: RiskReason[]; finish: string | null; forecast: string | null }
export interface SummaryLine { key: string; vars: Record<string, string | number> }

const dmWhole = (n: number): boolean => Number.isSafeInteger(n);

/** The weighted score of one scorer in basis points: each criterion 0 to scale_max, a lower-is-better criterion turned round. */
export function dmScore(s: Record<DmCriterion, number>): number {
  let sum = 0;
  for (const c of PJ_DEMAND.criteria) { const v = s[c.id]; sum += c.weight_bp * (c.lower_is_better ? DM_SCALE - v : v); }
  return Math.floor(sum / DM_SCALE);
}

export class LiveDemand {
  requests: DmRequest[] = []; scenarios: DmScenario[] = []; items: SpItem[] = []; sprints: Sprint[] = [];
  private seq = 0;
  constructor(public P: LivePortfolio) {}
  private nid(p: string): string { this.seq += 1; return `${p}${this.seq}`; }
  private role(p: string): PfRole | undefined { return this.P.role(p); }
  private may(p: string, list: readonly string[]): boolean { const r = this.role(p); return !!r && list.includes(r); }
  request(id: string): DmRequest | undefined { return this.requests.find((r) => r.id === id); }

  // ---- demand ----------------------------------------------------------------------------------------------------------------
  ask(o: { code: string; title: string; portfolio: string; cost: number; days: number }, by: string): PfRes {
    if (!this.role(by)) return { ok: false, why: "role" };
    const code = o.code.trim();
    if (!code || this.requests.some((r) => r.code === code && r.state !== "rejected" && r.state !== "withdrawn") || this.P.project(code)) return { ok: false, why: "code" };
    if (!o.title.trim()) return { ok: false, why: "name" };
    if (!this.P.portfolios.some((p) => p.id === o.portfolio)) return { ok: false, why: "portfolio" };
    if (!dmWhole(o.cost) || o.cost <= 0) return { ok: false, why: "amount" };
    if (!dmWhole(o.days) || o.days <= 0) return { ok: false, why: "days" };
    const id = this.nid("RQ");
    this.requests.push({ id, code, title: o.title.trim(), by, portfolio: o.portfolio, cost: o.cost, days: o.days, state: "submitted", scores: new Map(), decidedBy: null, reason: "", project: null, n: this.requests.length + 1 });
    return { ok: true, id };
  }
  scoreIt(id: string, s: Record<DmCriterion, number>, by: string): PfRes {
    const r = this.request(id); if (!r) return { ok: false, why: "request" };
    if (r.state !== "submitted" && r.state !== "scored") return { ok: false, why: "state" };
    if (r.by === by) return { ok: false, why: "dm_why_own_request" };
    if (!this.may(by, PJ_DEMAND.score)) return { ok: false, why: "role" };
    if (!DM_CRITERIA.every((c) => dmWhole(s[c]) && s[c] >= 0 && s[c] <= DM_SCALE)) return { ok: false, why: "dm_why_scale" };
    r.scores.set(by, { ...s }); r.state = "scored"; return { ok: true, value: this.score(r) ?? 0 };
  }
  /** The request's score: the average of its scorers' weighted scores, rounded down; null before anyone scored. */
  score(r: DmRequest): number | null {
    if (!r.scores.size) return null;
    let t = 0; for (const s of r.scores.values()) t += dmScore(s);
    return Math.floor(t / r.scores.size);
  }
  /** Open requests, highest score first (unscored last), then in the order asked. */
  ranked(): DmRequest[] {
    return this.requests.filter((r) => r.state === "submitted" || r.state === "scored")
      .sort((a, b) => (this.score(b) ?? -1) - (this.score(a) ?? -1) || a.n - b.n);
  }
  approve(id: string, o: { pm: string; start: string }, by: string): PfRes {
    const r = this.request(id); if (!r) return { ok: false, why: "request" };
    if (r.state !== "scored") return { ok: false, why: r.state === "submitted" ? "dm_why_not_scored" : "state" };
    if (r.by === by) return { ok: false, why: "dm_why_own_request" };
    if (!this.may(by, PJ_DEMAND.decide)) return { ok: false, why: "role" };
    const made = this.P.addProject({ code: r.code, name: r.title, portfolio: r.portfolio, pm: o.pm, start: o.start, askedBy: r.by }, by);
    if (!made.ok) return made;
    r.state = "approved"; r.decidedBy = by; r.project = made.id ?? null; return { ok: true, id: made.id };
  }
  reject(id: string, reason: string, by: string): PfRes {
    const r = this.request(id); if (!r) return { ok: false, why: "request" };
    if (r.state !== "submitted" && r.state !== "scored") return { ok: false, why: "state" };
    if (r.by === by) return { ok: false, why: "dm_why_own_request" };
    if (!this.may(by, PJ_DEMAND.decide)) return { ok: false, why: "role" };
    if (!reason.trim()) return { ok: false, why: "reason" };
    r.state = "rejected"; r.decidedBy = by; r.reason = reason.trim(); return { ok: true };
  }
  withdraw(id: string, by: string): PfRes {
    const r = this.request(id); if (!r) return { ok: false, why: "request" };
    if (r.by !== by) return { ok: false, why: "dm_why_asker_only" };
    if (r.state !== "submitted" && r.state !== "scored") return { ok: false, why: "state" };
    r.state = "withdrawn"; return { ok: true };
  }

  // ---- scenarios ---------------------------------------------------------------------------------------------------------------
  scenario(id: string): DmScenario | undefined { return this.scenarios.find((s) => s.id === id); }
  addScenario(o: { name: string; budget: number; days: number; picks: string[] }, by: string): PfRes {
    if (!this.may(by, PJ_DEMAND.decide) && !this.may(by, ["finance"])) return { ok: false, why: "role" };
    if (!o.name.trim()) return { ok: false, why: "name" };
    if (!dmWhole(o.budget) || o.budget <= 0) return { ok: false, why: "amount" };
    if (!dmWhole(o.days) || o.days < 0) return { ok: false, why: "days" };
    const open = new Set(this.ranked().map((r) => r.id));
    if (!o.picks.every((p) => open.has(p)) || new Set(o.picks).size !== o.picks.length) return { ok: false, why: "request" };
    const id = this.nid("SC"); this.scenarios.push({ id, name: o.name.trim(), budget: o.budget, days: o.days, picks: [...o.picks], by, applied: false });
    return { ok: true, id };
  }
  totals(s: DmScenario): DmTotals {
    let cost = 0, days = 0, score = 0;
    for (const id of s.picks) { const r = this.request(id)!; if (r.state === "rejected" || r.state === "withdrawn") continue; cost += r.cost; days += r.days; score += this.score(r) ?? 0; }
    const over = Math.max(0, cost - s.budget), overDays = s.days > 0 ? Math.max(0, days - s.days) : 0;
    return { cost, days, score, fits: over === 0 && overDays === 0, over, overDays };
  }
  /** The suggestion: scored requests by score for each unit of cost (compared without division), ties by higher score then the
   *  order asked, added while the budget and the days still hold. Always labelled a suggestion on screen. */
  suggest(budget: number, days: number): string[] {
    const list = this.ranked().filter((r) => this.score(r) !== null);
    list.sort((a, b) => { const sa = this.score(a)!, sb = this.score(b)!; return (sb * a.cost - sa * b.cost) || (sb - sa) || a.n - b.n; });
    const out: string[] = []; let c = 0, d = 0;
    for (const r of list) if (c + r.cost <= budget && (days <= 0 || d + r.days <= days)) { out.push(r.id); c += r.cost; d += r.days; }
    return out;
  }
  /** Applying approves each project of the scenario by the same rules; what cannot be approved is reported, never forced. */
  apply(id: string, o: { pm: string; start: string }, by: string): PfRes & { done?: string[]; failed?: { id: string; why: string }[] } {
    const s = this.scenario(id); if (!s) return { ok: false, why: "scenario" };
    if (s.applied) return { ok: false, why: "state" };
    if (!this.may(by, PJ_DEMAND.decide)) return { ok: false, why: "role" };
    if (!this.totals(s).fits) return { ok: false, why: "dm_why_not_fit" };
    const done: string[] = [], failed: { id: string; why: string }[] = [];
    for (const r of s.picks) { if (this.request(r)!.state === "approved") continue; const a = this.approve(r, o, by); if (a.ok) done.push(r); else failed.push({ id: r, why: a.why ?? "state" }); }
    // what could not be approved yet may be tried again once its reason is gone
    s.applied = !failed.some((f) => { const st = this.request(f.id)!.state; return st === "submitted" || st === "scored"; }); return { ok: true, done, failed };
  }

  // ---- sprints in the plan --------------------------------------------------------------------------------------------------------
  sprint(id: string): Sprint | undefined { return this.sprints.find((s) => s.id === id); }
  /** A backlog item belongs to one lowest element of one project, measured in units. */
  addItem(o: { project: string; wbs: string; title: string; points: number }, by: string): PfRes {
    if (!this.role(by)) return { ok: false, why: "role" };
    const p = this.P.project(o.project); if (!p) return { ok: false, why: "project" };
    const e = this.P.el(p.id, o.wbs); if (!e || !this.P.isLeaf(p.id, o.wbs)) return { ok: false, why: "wbs_leaf" };
    if (e.method !== "units") return { ok: false, why: "dm_why_units" };
    if (!o.title.trim()) return { ok: false, why: "name" };
    if (!SP_POINTS.includes(o.points)) return { ok: false, why: "dm_why_points" };
    const id = this.nid("IT"); this.items.push({ id, project: p.id, wbs: o.wbs, title: o.title.trim(), points: o.points, sprint: null, done: false }); return { ok: true, id };
  }
  addSprint(o: { project: string; wbs: string; name: string; start: string; days: number }, by: string): PfRes {
    const p = this.P.project(o.project); if (!p) return { ok: false, why: "project" };
    const e = this.P.el(p.id, o.wbs); if (!e || !this.P.isLeaf(p.id, o.wbs)) return { ok: false, why: "wbs_leaf" };
    if (e.method !== "units") return { ok: false, why: "dm_why_units" };
    if (!(this.role(by) === "owner" || this.role(by) === "portfolio_manager" || (this.role(by) === "project_manager" && p.pm === by))) return { ok: false, why: "role" };
    if (!o.name.trim()) return { ok: false, why: "name" };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(o.start) || fromDayNumber(dayNumber(o.start)) !== o.start) return { ok: false, why: "day" };
    if (!dmWhole(o.days) || o.days < 1 || o.days > PJ_SPRINT.max_days) return { ok: false, why: "days" };
    const id = this.nid("SP"); this.sprints.push({ id, project: p.id, wbs: o.wbs, name: o.name.trim(), start: o.start, days: o.days, state: "planned", done: 0, total: 0 });
    return { ok: true, id };
  }
  plan(item: string, sprint: string | null, by: string): PfRes {
    const it = this.items.find((x) => x.id === item); if (!it) return { ok: false, why: "item" };
    if (!this.role(by)) return { ok: false, why: "role" };
    if (it.done) return { ok: false, why: "state" };
    if (sprint !== null) { const s = this.sprint(sprint); if (!s || s.state === "closed") return { ok: false, why: "state" }; if (s.project !== it.project || s.wbs !== it.wbs) return { ok: false, why: "dm_why_other_element" }; }
    if (it.sprint !== null && this.sprint(it.sprint)?.state === "open" && sprint !== it.sprint && sprint !== null) return { ok: false, why: "dm_why_one_sprint" };
    it.sprint = sprint; return { ok: true };
  }
  start(id: string, by: string): PfRes {
    const s = this.sprint(id); if (!s || s.state !== "planned") return { ok: false, why: "state" };
    if (!this.role(by)) return { ok: false, why: "role" };
    if (this.sprints.some((x) => x.wbs === s.wbs && x.project === s.project && x.state === "open")) return { ok: false, why: "dm_why_one_open" };
    if (!this.items.some((i) => i.sprint === id)) return { ok: false, why: "dm_why_empty" };
    s.state = "open"; return { ok: true };
  }
  finishItem(item: string, by: string): PfRes {
    const it = this.items.find((x) => x.id === item); if (!it || it.done) return { ok: false, why: "state" };
    const s = it.sprint ? this.sprint(it.sprint) : undefined; if (!s || s.state !== "open") return { ok: false, why: "dm_why_not_open" };
    if (!this.role(by)) return { ok: false, why: "role" };
    it.done = true; return { ok: true };
  }
  /** Closing counts the sprint's points, sets the element's units to all points done over all points of its backlog, and sends
   *  unfinished items back to the backlog. */
  close(id: string, by: string): PfRes {
    const s = this.sprint(id); if (!s || s.state !== "open") return { ok: false, why: "state" };
    const mine = this.items.filter((i) => i.sprint === id);
    s.done = mine.filter((i) => i.done).reduce((t, i) => t + i.points, 0); s.total = mine.reduce((t, i) => t + i.points, 0);
    const el = this.items.filter((i) => i.project === s.project && i.wbs === s.wbs);
    const doneAll = el.filter((i) => i.done).reduce((t, i) => t + i.points, 0), all = el.reduce((t, i) => t + i.points, 0);
    const r = this.P.setProgress(s.project, s.wbs, { units: [doneAll, Math.max(1, all)] }, by);
    if (!r.ok) { s.done = 0; s.total = 0; return r; }
    for (const i of mine) if (!i.done) i.sprint = null;
    s.state = "closed"; return { ok: true, value: s.done };
  }
  velocity(project: string, wbs: string): number[] { return this.sprints.filter((s) => s.project === project && s.wbs === wbs && s.state === "closed").map((s) => s.done); }
  /** The ideal line from all the sprint's points to nothing over its days, and the points still left now. */
  burndown(id: string): { planned: number[]; left: number } {
    const s = this.sprint(id)!; const mine = this.items.filter((i) => i.sprint === id);
    const total = s.state === "closed" ? s.total : mine.reduce((t, i) => t + i.points, 0);
    const left = s.state === "closed" ? s.total - s.done : mine.filter((i) => !i.done).reduce((t, i) => t + i.points, 0);
    const planned = Array.from({ length: s.days + 1 }, (_, d) => total - mulDiv(total, d, s.days));
    return { planned, left };
  }

  // ---- risk forecast and status summary ------------------------------------------------------------------------------------------
  risk(project: string, status: string): Risk {
    const P = this.P, p = P.project(project)!, f = P.ev(p.id, status), th = PORTFOLIO.earned_value.thresholds_bp, w = PJ_RISK.weights;
    const reasons: RiskReason[] = [];
    if (f.cpi !== null && f.cpi < th.amber) reasons.push({ key: "cpi", points: f.cpi < th.red ? w.cpi_red : w.cpi_amber, value: f.cpi });
    if (f.spi !== null && f.spi < th.amber) reasons.push({ key: "spi", points: f.spi < th.red ? w.spi_red : w.spi_amber, value: f.spi });
    const late = P.lateMilestones(p.id, status).length;
    if (late) reasons.push({ key: "late_milestones", points: Math.min(w.late_cap, late * w.late_milestone), value: late });
    const over = P.overloads().filter((o) => o.projects.includes(p.id)).length;
    if (over) reasons.push({ key: "overloads", points: Math.min(w.overload_cap, over * w.overload), value: over });
    if (f.bac > 0 && f.ac > f.bac) reasons.push({ key: "over_budget", points: w.over_budget, value: f.ac - f.bac });
    const left = Math.max(0, f.bac - f.ac);
    if (f.bac > 0 && f.committed > left) reasons.push({ key: "commitments_over", points: w.commitments_over, value: f.committed - left });
    const vs = [...new Set(this.sprints.filter((s) => s.project === p.id).map((s) => s.wbs))].map((c) => this.velocity(p.id, c)).filter((v) => v.length >= 2);
    if (vs.some((v) => v[v.length - 1]! < v[v.length - 2]!)) reasons.push({ key: "velocity_down", points: w.velocity_down });
    const points = Math.min(100, reasons.reduce((t, r) => t + r.points, 0));
    const level = points >= PJ_RISK.levels.high ? "high" : points >= PJ_RISK.levels.medium ? "medium" : "low";
    const finish = P.projectFinish(p.id);
    let forecast: string | null = finish;
    if (finish && f.spi !== null && f.spi > 0 && f.spi < 10000) {
      const now = P.cal.index(status), end = P.cal.index(finish);
      if (end > now) forecast = P.cal.day(now + Math.ceil(((end - now) * 10000) / f.spi));
    }
    // past the planned finish with work left: the work left at the pace so far, counted from the status date; no pace, no forecast
    if (finish && finish < status && f.bac > 0 && f.ev < f.bac) {
      const first = P.cal.index(p.start), now = P.cal.index(status);
      forecast = f.ev > 0 ? P.cal.day(now + Math.ceil(((now - first) * (f.bac - f.ev)) / f.ev)) : null;
    }
    return { points, level, reasons, finish, forecast };
  }
  /** A draft status summary from the project's own figures. A person checks it and sends it; LynkAssist never sends it. */
  summary(project: string, status: string): SummaryLine[] {
    const P = this.P, p = P.project(project)!, f = P.ev(p.id, status), h = P.health(p.id, status), r = this.risk(p.id, status);
    const tasks = P.tasks.filter((t) => t.project === p.id), done = tasks.filter((t) => t.done).length;
    const out: SummaryLine[] = [{ key: "dm_sum_head", vars: { code: p.code, name: p.name, day: status } }, { key: `dm_sum_rag_${h.rag}`, vars: {} }];
    out.push({ key: "dm_sum_tasks", vars: { done, n: tasks.length } });
    if (f.bac > 0) out.push({ key: "dm_sum_progress", vars: { pct: `${Math.floor(mulDiv(f.ev, 10000, f.bac) / 100)}` } });
    if (r.finish && r.forecast) out.push({ key: r.forecast !== r.finish ? "dm_sum_finish_late" : "dm_sum_finish", vars: { day: r.finish, forecast: r.forecast ?? r.finish } });
    out.push({ key: `dm_sum_risk_${r.level}`, vars: { n: r.points } });
    return out;
  }
}
