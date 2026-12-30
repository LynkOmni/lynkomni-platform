/** LynkProj's project portfolio engine (enterprise step 6c, Johnny's PRJ-01, requirements PRJ-001, PRJ-002 and PRJ-003; rules in
 *  catalog/portfolio.v1.json, read through ts/src/portfolio.generated.ts). Portfolios and programmes, projects with a work
 *  breakdown, tasks with links on a working-day calendar (forward and backward pass, float, the critical path), one list of
 *  people, roles and equipment shared by every project with overloads shown and never blocked, budgets with versions approved by
 *  someone other than their preparer, commitments, actual costs from approved time, expenses and supplier bills, earned value
 *  with four ways to forecast, health with its reasons, and billing by time and materials, fixed price, milestone and
 *  percentage of completion, every item billed once. LynkProj works on its own; LynkHR (who the people are) and LynkInv (the
 *  draft invoice) are doors handed in, never brought in as running code. Money whole minor units, shares basis points. */
import { PORTFOLIO } from "./portfolio.generated.js";
import { dayNumber, fromDayNumber, mulDiv } from "./books.js";
import { format, luhnDigit } from "./idformat.js";
import { randomBelow } from "./emulator.js";
import type { LiveInvoices } from "./invlive.js";
import type { LiveWorkforce } from "./workforcelive.js";

const PFR = PORTFOLIO;
export type PfRole = keyof typeof PFR.roles;
export type PfState = (typeof PFR.states)[number];
export type LinkKind = (typeof PFR.links.kinds)[number];
export type BillKind = (typeof PFR.billing.kinds)[number];
export type Method = (typeof PFR.progress.methods)[number];
export type EacMethod = (typeof PFR.earned_value.eac_methods)[number];
export type BudgetKind = (typeof PFR.budgets.kinds)[number];
export interface PfRes { ok: boolean; why?: string; id?: string; value?: number }

export interface Portfolio { id: string; name: string; manager: string }
export interface Programme { id: string; name: string; portfolio: string }
export interface Project {
  id: string; code: string; name: string; portfolio: string; programme: string | null; state: PfState; pm: string;
  start: string; billing: BillKind | null; contract: number; customer: string; capital: boolean; eac: EacMethod; etc: number | null;
  /** Who added it (or asked for it): somebody else approves it. */
  by: string;
}
export interface WbsEl {
  project: string; code: string; name: string; method: Method; closed: boolean;
  percentBp: number; weights: { name: string; weightBp: number; done: boolean }[]; started: boolean; done: boolean; units: [number, number];
}
export interface PfLink { from: string; kind: LinkKind; lag: number }
export interface PfTask { id: string; project: string; wbs: string; name: string; days: number; links: PfLink[]; assign: { resource: string; minutes: number }[]; done: boolean }
export interface Resource { id: string; name: string; kind: (typeof PFR.resources.kinds)[number]; capacity: number; costRate: number; billRate: number; person: string | null }
export interface BudgetVersion { n: number; kind: (typeof PFR.budgets.versions)[number]; lines: { wbs: string; kind: BudgetKind; amount: number }[]; reason: string; by: string; approvedBy: string | null; refusedBy?: string; refusal?: string;
  /** The tasks as they were planned when this version was approved: planned value is measured against these, so a plan that slips shows as late. */
  plan?: { wbs: string; start: string; days: number }[] }
export interface Commitment { id: string; project: string; wbs: string; kind: (typeof PFR.commitments.kinds)[number]; supplier: string; amount: number; billed: number; by: string }
export interface Actual {
  id: string; project: string; wbs: string; source: (typeof PFR.actuals.sources)[number]; day: string; amount: number; by: string; approvedBy: string | null;
  resource: string | null; minutes: number; billable: boolean; markupBp: number; commitment: string | null; bill: string | null; text: string; refusedBy?: string; refusal?: string;
}
export interface FixedLine { id: string; project: string; day: string; amount: number; bill: string | null }
export interface Milestone { id: string; project: string; name: string; amount: number; accepted: { by: string; day: string; ref: string } | null; bill: string | null }
export interface BillLine { ref: string; text: string; amount: number }
export interface PfBill {
  id: string; project: string; day: string; kind: BillKind; lines: BillLine[]; total: number; state: "prepared" | "approved" | "cancelled";
  preparedBy: string; approvedBy: string | null; invoice: string | null; outside: string | null; pocBefore: number;
}
export interface Sched { es: number; ef: number; ls: number; lf: number; float: number; critical: boolean }
export interface EvFigures {
  bac: number; pv: number; ev: number; ac: number; cv: number; sv: number; cpi: number | null; spi: number | null;
  eac: number; etc: number; vac: number; tcpi: number | null; committed: number; margin: number | null; marginBp: number | null;
}
export interface Health { rag: "green" | "amber" | "red"; reasons: { key: string; value?: number | string }[] }

/** LynkHR's door: who the people are. Without LynkHR, LynkProj keeps its own list (PfList). */
export interface PfPeople { exists(p: string): boolean; name(p: string): string }
export class PfList implements PfPeople {
  list: { id: string; name: string }[] = [];
  exists(p: string): boolean { return this.list.some((x) => x.id === p); }
  name(p: string): string { return this.list.find((x) => x.id === p)?.name ?? p; }
}
/** LynkInv's door: the approved bill becomes a draft invoice there (handed in by the host). */
export interface PfInvoicer { has(customer: string): boolean; draft(customer: string, kind: BillKind, lines: BillLine[], ref: string, by: string): PfRes }
/** LynkHR's people as LynkProj's list. */
export function pfPeopleFromWorkforce(w: LiveWorkforce): PfPeople { return { exists: (p) => !!w.person(p), name: (p) => w.person(p)?.name ?? p }; }
/** LynkInv as the invoicer: one line a billed item (quantity one), tax added on the draft in LynkInv. */
export function pfInvoicerFor(inv: LiveInvoices): PfInvoicer {
  return { has: (customer) => !!inv.customer(customer), draft: (customer, kind, lines, ref, by) => {
    const r = inv.draft({ customer, source: kind === "milestone" ? "milestone" : "contract", ref, lines: lines.map((l) => ({ text: l.text, qty: 1000, unit: l.amount, tax_bp: 0 })) }, by);
    return r.ok ? { ok: true, id: r.id } : { ok: false, why: r.why };
  } };
}

const pfDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && fromDayNumber(dayNumber(d)) === d;
const pfOpen = (v: BudgetVersion): boolean => !v.approvedBy && !v.refusedBy;
const pfWhole = (n: number): boolean => Number.isSafeInteger(n);

/** The working-day calendar: Monday to Friday by default (0 is Sunday) less the listed holidays. Working days are numbered so
 *  that the schedule is worked in whole days: index(d) counts working days from the base day, and day(k) turns one back. */
export class PfCalendar {
  work: Set<number>; holidays = new Set<string>(); base: number;
  constructor(base: string, work: readonly number[] = PFR.calendar.work_days) { this.work = new Set(work); this.base = dayNumber(base); }
  isWork(d: string): boolean { const n = dayNumber(d); return this.work.has(((n % 7) + 11) % 7) && !this.holidays.has(d); }
  /** The first working day on or after d. */
  next(d: string): string { let n = dayNumber(d); for (let i = 0; i < 4000 && !this.isWork(fromDayNumber(n)); i++) n++; return fromDayNumber(n); }
  /** The index of the first working day on or after d. */
  index(d: string): number {
    const t = dayNumber(this.next(d)); let k = 0;
    if (t >= this.base) { for (let n = this.base; n < t; n++) if (this.isWork(fromDayNumber(n))) k++; }
    else { for (let n = t; n < this.base; n++) if (this.isWork(fromDayNumber(n))) k--; }
    return k;
  }
  day(k: number): string {
    let n = dayNumber(this.next(fromDayNumber(this.base))), i = 0;
    while (i < k) { n++; if (this.isWork(fromDayNumber(n))) i++; }
    while (i > k) { n--; if (this.isWork(fromDayNumber(n))) i--; }
    return fromDayNumber(n);
  }
  /** Working days from a to b, both counted. */
  between(a: string, b: string): number { return Math.max(0, this.index(b) + (this.isWork(b) ? 1 : 0) - this.index(a)); }
}

/** Splits an amount by basis points: each part rounded half away from zero, the last part takes what is left. */
export function pfSplit(total: number, bps: readonly number[]): number[] {
  const out: number[] = []; let used = 0;
  bps.forEach((bp, i) => { const n = i === bps.length - 1 ? total - used : mulDiv(total, bp, 10000); out.push(n); used += n; });
  return out;
}
const rdq = (n: bigint, d: bigint): bigint => { const a = n < 0n ? -n : n; const q = (2n * a + d) / (2n * d); return n < 0n ? -q : q; };

/** The forecast at completion: AC plus the work left (BAC less EV) at the chosen pace, rounded once, half away from zero. */
export function eacFor(m: EacMethod, bac: number, ev: number, ac: number, pv: number, etc: number | null): number {
  const left = bac - ev;
  if (m === "plan") return ac + left;
  if (m === "bottom_up") return ac + (etc ?? left);
  if (m === "cpi") return ev > 0 && ac > 0 ? ac + mulDiv(left, ac, ev) : ac + left;
  // cpi_spi: left / (CPI x SPI) = left x AC x PV / (EV x EV)
  if (ev <= 0 || ac <= 0 || pv <= 0) return ac + left;
  return ac + Number(rdq(BigInt(left) * BigInt(ac) * BigInt(pv), BigInt(ev) * BigInt(ev)));
}
const bpOf = (a: number, b: number): number | null => (b > 0 ? mulDiv(a, 10000, b) : null);

export class LivePortfolio {
  roles = new Map<string, PfRole>();
  people: PfPeople;
  invoicer: PfInvoicer | null = null;
  cal: PfCalendar;
  portfolios: Portfolio[] = []; programmes: Programme[] = []; projects: Project[] = [];
  wbs: WbsEl[] = []; tasks: PfTask[] = []; resources: Resource[] = [];
  budgets = new Map<string, BudgetVersion[]>();
  commitments: Commitment[] = []; actuals: Actual[] = []; fixed: FixedLine[] = []; milestones: Milestone[] = []; bills: PfBill[] = [];
  audit: { at: string; by: string; what: string; ref: string; reason?: string }[] = [];
  private used = new Set<string>(); private seq = 0;
  private cache: Map<string, Sched> | null = null;
  today: string;

  constructor(o: { today: string; people?: PfPeople; base?: string }) {
    this.today = o.today; this.people = o.people ?? new PfList(); this.cal = new PfCalendar(o.base ?? o.today);
  }
  private nid(p: string): string { this.seq += 1; return `${p}${this.seq}`; }
  private pubId(code: "PRJ" | "TSK"): string {
    for (;;) { const p11 = String(randomBelow(100000)).padStart(5, "0") + String(randomBelow(1000000)).padStart(6, "0"); const id = format(code, p11 + luhnDigit(p11)); if (!this.used.has(id)) { this.used.add(id); return id; } }
  }
  private log(by: string, what: string, ref: string, reason?: string): void { this.audit.push({ at: this.today, by, what, ref, ...(reason ? { reason } : {}) }); }
  role(p: string): PfRole | undefined { return this.roles.get(p); }
  private may(p: string, list: readonly string[]): boolean { const r = this.roles.get(p); return !!r && list.includes(r); }
  /** A team member never sees rates or margins. */
  seesMoney(p: string): boolean { const r = this.roles.get(p); return !!r && r !== "team_member"; }
  setRole(p: string, r: PfRole, by: string): PfRes {
    if (!(r in PFR.roles)) return { ok: false, why: "role" };
    if (this.roles.size > 0 && this.roles.get(by) !== "owner") return { ok: false, why: "owner_only" };
    if (r !== "owner" && this.roles.get(p) === "owner" && [...this.roles.values()].filter((x) => x === "owner").length === 1) return { ok: false, why: "state" };   // never without an owner
    this.roles.set(p, r); this.log(by, "role", p); return { ok: true };
  }
  // found by id at once, so a portfolio of thousands of tasks stays quick (both lists only grow)
  private pMap = new Map<string, Project>(); private tMap = new Map<string, PfTask>(); private pN = 0; private tN = 0;
  project(id: string): Project | undefined { for (; this.pN < this.projects.length; this.pN++) { const p = this.projects[this.pN]!; this.pMap.set(p.id, p); } return this.pMap.get(id) ?? this.projects.find((x) => x.code === id); }
  task(id: string): PfTask | undefined { for (; this.tN < this.tasks.length; this.tN++) { const t = this.tasks[this.tN]!; this.tMap.set(t.id, t); } return this.tMap.get(id); }
  el(project: string, code: string): WbsEl | undefined { return this.wbs.find((x) => x.project === project && x.code === code); }
  /** Who plans a project: the owner, a portfolio manager, or its own project manager. */
  mayPlan(project: string, by: string): boolean { const p = this.project(project); return !!p && this.canPlan(p, by); }
  private canPlan(p: Project, by: string): boolean { return this.roles.get(by) === "owner" || this.roles.get(by) === "portfolio_manager" || (this.roles.get(by) === "project_manager" && p.pm === by); }

  /** Closed and cancelled projects are not planned or booked to any more. */
  ended(p: Project): boolean { return p.state === "closed" || p.state === "cancelled"; }
  /** The holidays the organisation lists: the whole list each time; every schedule is worked out again. */
  setHolidays(days: readonly string[], by: string): PfRes {
    if (!this.may(by, ["owner", "portfolio_manager", "resource_manager"])) return { ok: false, why: "role" };
    if (!days.every(pfDayOk)) return { ok: false, why: "day" };
    this.cal.holidays = new Set(days); this.cache = null; this.log(by, "holidays", String(this.cal.holidays.size)); return { ok: true, value: this.cal.holidays.size };
  }

  // ---- portfolios, programmes and projects ------------------------------------------------------------------------------------
  addPortfolio(name: string, manager: string, by: string): PfRes {
    if (!this.may(by, ["owner", "portfolio_manager"])) return { ok: false, why: "role" };
    if (!name.trim()) return { ok: false, why: "name" };
    const id = this.nid("PF"); this.portfolios.push({ id, name: name.trim(), manager }); this.log(by, "portfolio", id); return { ok: true, id };
  }
  addProgramme(portfolio: string, name: string, by: string): PfRes {
    if (!this.may(by, ["owner", "portfolio_manager"])) return { ok: false, why: "role" };
    if (!this.portfolios.some((x) => x.id === portfolio)) return { ok: false, why: "portfolio" };
    const id = this.nid("PG"); this.programmes.push({ id, name: name.trim(), portfolio }); this.log(by, "programme", id); return { ok: true, id };
  }
  addProject(o: { code: string; name: string; portfolio: string; programme?: string | null; pm: string; start: string; billing?: BillKind | null; contract?: number; customer?: string; capital?: boolean; eac?: EacMethod; askedBy?: string }, by: string): PfRes {
    if (!this.may(by, ["owner", "portfolio_manager", "project_manager"])) return { ok: false, why: "role" };
    if (!o.code.trim() || this.projects.some((x) => x.code === o.code.trim())) return { ok: false, why: "code" };
    if (!this.portfolios.some((x) => x.id === o.portfolio)) return { ok: false, why: "portfolio" };
    if (o.programme && !this.programmes.some((x) => x.id === o.programme && x.portfolio === o.portfolio)) return { ok: false, why: "programme" };
    if (!pfDayOk(o.start)) return { ok: false, why: "day" };
    const contract = o.contract ?? 0;
    if (!pfWhole(contract) || contract < 0) return { ok: false, why: "amount" };
    if (o.capital && o.billing) return { ok: false, why: "capital_not_billed" };
    if (o.billing && !PFR.billing.kinds.includes(o.billing)) return { ok: false, why: "billing" };
    if (o.billing && o.billing !== "time_materials" && contract <= 0) return { ok: false, why: "contract" };
    const id = this.pubId("PRJ");
    this.projects.push({ id, code: o.code.trim(), name: o.name.trim(), portfolio: o.portfolio, programme: o.programme ?? null, state: "proposed", pm: o.pm,
      start: this.cal.next(o.start), billing: o.billing ?? null, contract, customer: o.customer ?? "", capital: !!o.capital, eac: o.eac ?? "cpi", etc: null, by: o.askedBy ?? by });
    this.cache = null; this.log(by, "project", id); return { ok: true, id };
  }
  move(project: string, to: PfState, by: string, reason = ""): PfRes {
    const p = this.project(project); if (!p) return { ok: false, why: "project" };
    if (!(PFR.moves[p.state] as readonly string[]).includes(to)) return { ok: false, why: "move" };
    if (to === "approved" && !this.may(by, ["owner", "portfolio_manager"])) return { ok: false, why: "role" };
    if (!this.canPlan(p, by) && !this.may(by, ["owner", "portfolio_manager"])) return { ok: false, why: "role" };
    if (to === "approved" && p.by === by) return { ok: false, why: "own_work" };
    if (to === "closed" && (this.waiting(p.id).length || this.versions(p.id).some((v) => pfOpen(v)) || this.bills.some((b) => b.project === p.id && b.state === "prepared"))) return { ok: false, why: "still_waiting" };
    if ((to === "cancelled" || to === "on_hold") && !reason.trim()) return { ok: false, why: "reason" };
    p.state = to; this.cache = null; this.log(by, `move:${to}`, p.id, reason || undefined); return { ok: true };
  }

  // ---- work breakdown ------------------------------------------------------------------------------------------------------
  addWbs(project: string, code: string, name: string, method: Method, by: string): PfRes {
    const p = this.project(project); if (!p) return { ok: false, why: "project" };
    if (!this.canPlan(p, by)) return { ok: false, why: "role" };
    if (this.ended(p)) return { ok: false, why: "ended" };
    if (!/^\d+(\.\d+)*$/.test(code) || code.split(".").length > PFR.wbs.max_depth) return { ok: false, why: "wbs_code" };
    if (this.el(p.id, code)) return { ok: false, why: "wbs_twice" };
    const parent = code.includes(".") ? code.slice(0, code.lastIndexOf(".")) : null;
    if (parent && !this.el(p.id, parent)) return { ok: false, why: "wbs_parent" };
    if (!PFR.progress.methods.includes(method)) return { ok: false, why: "method" };
    // what is booked on a lowest element would be left hanging, and counted twice, once something sits below it
    if (parent && this.isLeaf(p.id, parent) && this.inUse(p.id, parent)) return { ok: false, why: "wbs_in_use" };
    if (parent && this.el(p.id, parent)!.closed) return { ok: false, why: "wbs_closed" };
    this.wbs.push({ project: p.id, code, name: name.trim(), method, closed: false, percentBp: 0, weights: [], started: false, done: false, units: [0, 0] });
    this.log(by, "wbs", `${p.id}:${code}`); return { ok: true };
  }
  /** The lowest elements: no other element below them. Budgets, costs and progress sit only there. */
  leaves(project: string): WbsEl[] { const els = this.wbs.filter((x) => x.project === project); return els.filter((e) => !els.some((o) => o.code.startsWith(e.code + "."))); }
  isLeaf(project: string, code: string): boolean { return !!this.el(project, code) && !this.wbs.some((o) => o.project === project && o.code.startsWith(code + ".")); }
  private inUse(project: string, code: string): boolean {
    return this.tasks.some((t) => t.project === project && t.wbs === code) || this.actuals.some((a) => a.project === project && a.wbs === code) || this.commitments.some((c) => c.project === project && c.wbs === code)
      || this.versions(project).some((v) => !v.refusedBy && v.lines.some((l) => l.wbs === code));
  }
  /** An element with costs, time or a budget is never deleted; it is closed. */
  removeWbs(project: string, code: string, by: string): PfRes {
    const p = this.project(project); if (!p || !this.el(p.id, code)) return { ok: false, why: "wbs" };
    if (!this.canPlan(p, by)) return { ok: false, why: "role" };
    const inUse = (c: string): boolean => c === code || c.startsWith(code + ".");
    if (this.versions(p.id).some((v) => !v.refusedBy && v.lines.some((l) => inUse(l.wbs))) || this.actuals.some((a) => a.project === p.id && inUse(a.wbs)) || this.commitments.some((a) => a.project === p.id && inUse(a.wbs))) {
      for (const e of this.wbs) if (e.project === p.id && inUse(e.code)) e.closed = true;
      this.log(by, "wbs_closed", `${p.id}:${code}`); return { ok: true, why: "closed" };
    }
    if (this.tasks.some((t) => t.project === p.id && inUse(t.wbs))) return { ok: false, why: "wbs_has_tasks" };
    this.wbs = this.wbs.filter((e) => !(e.project === p.id && inUse(e.code))); this.log(by, "wbs_removed", `${p.id}:${code}`); return { ok: true };
  }

  // ---- tasks, links and the schedule ----------------------------------------------------------------------------------------
  addTask(o: { project: string; wbs: string; name: string; days: number }, by: string): PfRes {
    const p = this.project(o.project); if (!p) return { ok: false, why: "project" };
    if (!this.canPlan(p, by)) return { ok: false, why: "role" };
    if (this.ended(p)) return { ok: false, why: "ended" };
    if (!this.isLeaf(p.id, o.wbs)) return { ok: false, why: "wbs_leaf" };
    if (this.el(p.id, o.wbs)!.closed) return { ok: false, why: "wbs_closed" };
    if (!pfWhole(o.days) || o.days < 0 || o.days > 2000) return { ok: false, why: "days" };
    if (!o.name.trim()) return { ok: false, why: "name" };
    const id = this.pubId("TSK"); this.tasks.push({ id, project: p.id, wbs: o.wbs, name: o.name.trim(), days: o.days, links: [], assign: [], done: false });
    this.cache = null; this.log(by, "task", id); return { ok: true, id };
  }
  /** Changes how long a task takes; everything that waits on it moves. */
  setDays(task: string, days: number, by: string): PfRes {
    const t = this.task(task); if (!t) return { ok: false, why: "task" };
    const p = this.project(t.project)!; if (!this.canPlan(p, by)) return { ok: false, why: "role" };
    if (this.ended(p)) return { ok: false, why: "ended" };
    if (!pfWhole(days) || days < 0 || days > 2000) return { ok: false, why: "days" };
    const was = t.days; t.days = days; this.cache = null; this.log(by, "task_days", t.id, `${was}>${days}`); return { ok: true };
  }
  unlink(task: string, from: string, by: string): PfRes {
    const t = this.task(task); if (!t || !t.links.some((l) => l.from === from)) return { ok: false, why: "task" };
    if (!this.canPlan(this.project(t.project)!, by)) return { ok: false, why: "role" };
    t.links = t.links.filter((l) => l.from !== from); this.cache = null; this.log(by, "unlink", `${from}>${t.id}`); return { ok: true };
  }
  /** A task may wait on a task of any project; links never make a circle. */
  link(task: string, from: string, kind: LinkKind, lag: number, by: string): PfRes {
    const t = this.task(task), f = this.task(from);
    if (!t || !f || t.id === f.id) return { ok: false, why: "task" };
    const p = this.project(t.project)!; if (!this.canPlan(p, by)) return { ok: false, why: "role" };
    if (this.ended(p)) return { ok: false, why: "ended" };
    if (!PFR.links.kinds.includes(kind)) return { ok: false, why: "link_kind" };
    if (!pfWhole(lag) || Math.abs(lag) > PFR.links.max_lag_days) return { ok: false, why: "lag" };
    if (t.links.some((l) => l.from === f.id)) return { ok: false, why: "link_twice" };
    // would f (transitively) wait on t?
    const seen = new Set<string>(), stack = [f.id];
    while (stack.length) { const x = stack.pop()!; if (x === t.id) return { ok: false, why: "circle" }; if (seen.has(x)) continue; seen.add(x); for (const l of this.task(x)?.links ?? []) stack.push(l.from); }
    t.links.push({ from: f.id, kind, lag }); this.cache = null; this.log(by, "link", `${f.id}>${t.id}`); return { ok: true };
  }
  /** The forward and backward pass in working-day indexes: a task runs from es (its first day) to ef (the day after its last);
   *  late values are bound by its own project's finish; float is ls less es and the critical path is the tasks with none. */
  schedule(): Map<string, Sched> {
    if (this.cache) return this.cache;
    const order: PfTask[] = [], indeg = new Map<string, number>(), outs = new Map<string, PfTask[]>();
    for (const t of this.tasks) { indeg.set(t.id, t.links.length); for (const l of t.links) outs.set(l.from, [...(outs.get(l.from) ?? []), t]); }
    const q = this.tasks.filter((t) => t.links.length === 0);
    while (q.length) { const t = q.shift()!; order.push(t); for (const s of outs.get(t.id) ?? []) { const n = indeg.get(s.id)! - 1; indeg.set(s.id, n); if (n === 0) q.push(s); } }
    const es = new Map<string, number>(), ef = new Map<string, number>();
    for (const t of order) {
      let s = this.cal.index(this.project(t.project)!.start);
      for (const l of t.links) {
        const ps = es.get(l.from)!, pf = ef.get(l.from)!;
        const need = l.kind === "finish_start" ? pf + l.lag : l.kind === "start_start" ? ps + l.lag : l.kind === "finish_finish" ? pf + l.lag - t.days : ps + l.lag - t.days;
        s = Math.max(s, need);
      }
      es.set(t.id, s); ef.set(t.id, s + t.days);
    }
    const finish = new Map<string, number>();
    for (const t of order) finish.set(t.project, Math.max(finish.get(t.project) ?? -Infinity, ef.get(t.id)!));
    const lf = new Map<string, number>();
    for (const t of [...order].reverse()) {
      let f = finish.get(t.project)!;
      for (const s of outs.get(t.id) ?? []) {
        const l = s.links.find((x) => x.from === t.id)!, sls = lf.get(s.id)! - s.days, slf = lf.get(s.id)!;
        const lim = l.kind === "finish_start" ? sls - l.lag : l.kind === "start_start" ? sls - l.lag + t.days : l.kind === "finish_finish" ? slf - l.lag : slf - l.lag + t.days;
        f = Math.min(f, lim);
      }
      lf.set(t.id, f);
    }
    const out = new Map<string, Sched>();
    for (const t of order) { const e = es.get(t.id)!, l = lf.get(t.id)! - t.days; out.set(t.id, { es: e, ef: ef.get(t.id)!, ls: l, lf: lf.get(t.id)!, float: l - e, critical: l - e === 0 }); }
    this.cache = out; return out;
  }
  startDay(task: string): string { return this.cal.day(this.schedule().get(task)!.es); }
  /** The last working day of a task; a milestone (0 days) finishes on its start day. */
  finishDay(task: string): string { const s = this.schedule().get(task)!; return this.cal.day(s.ef > s.es ? s.ef - 1 : s.es); }
  projectFinish(project: string): string | null {
    const ts = this.tasks.filter((t) => t.project === project); if (!ts.length) return null;
    return ts.map((t) => this.finishDay(t.id)).sort().pop()!;
  }
  critical(project: string): PfTask[] { const s = this.schedule(); return this.tasks.filter((t) => t.project === project && s.get(t.id)?.critical).sort((a, b) => s.get(a.id)!.es - s.get(b.id)!.es); }
  markDone(task: string, by: string): PfRes {
    const t = this.task(task); if (!t) return { ok: false, why: "task" };
    const p = this.project(t.project)!; const mine = t.assign.some((a) => this.resource(a.resource)?.person === by);
    if (!this.canPlan(p, by) && !mine) return { ok: false, why: "role" };
    t.done = true; this.log(by, "task_done", t.id); return { ok: true };
  }
  /** A finished task is opened again, by whoever may finish it. */
  reopen(task: string, by: string): PfRes {
    const t = this.task(task); if (!t || !t.done) return { ok: false, why: "task" };
    const p = this.project(t.project)!; if (!this.canPlan(p, by) && !t.assign.some((a) => this.resource(a.resource)?.person === by)) return { ok: false, why: "role" };
    if (this.ended(p)) return { ok: false, why: "ended" };
    t.done = false; this.log(by, "task_open", t.id); return { ok: true };
  }

  // ---- shared resources -----------------------------------------------------------------------------------------------------
  resource(id: string): Resource | undefined { return this.resources.find((r) => r.id === id); }
  addResource(o: { name: string; kind: Resource["kind"]; capacity: number; costRate: number; billRate: number; person?: string | null }, by: string): PfRes {
    if (!this.may(by, ["owner", "resource_manager"])) return { ok: false, why: "role" };
    if (!PFR.resources.kinds.includes(o.kind)) return { ok: false, why: "kind" };
    if (![o.capacity, o.costRate, o.billRate].every((n) => pfWhole(n) && n >= 0) || o.capacity > 1440) return { ok: false, why: "amount" };
    if (o.person && !this.people.exists(o.person)) return { ok: false, why: "person" };
    const id = this.nid("RS"); this.resources.push({ id, name: o.name.trim(), kind: o.kind, capacity: o.capacity, costRate: o.costRate, billRate: o.billRate, person: o.person ?? null });
    this.log(by, "resource", id); return { ok: true, id };
  }
  /** Assigning no minutes takes the person off the task. */
  assign(task: string, resource: string, minutes: number, by: string): PfRes {
    const t = this.task(task), r = this.resource(resource); if (!t || !r) return { ok: false, why: "task" };
    if (!this.canPlan(this.project(t.project)!, by) && !this.may(by, ["resource_manager"])) return { ok: false, why: "role" };
    if (this.ended(this.project(t.project)!)) return { ok: false, why: "ended" };
    if (minutes === 0 && t.assign.some((x) => x.resource === r.id)) { t.assign = t.assign.filter((x) => x.resource !== r.id); this.ver++; this.log(by, "unassign", `${r.id}>${t.id}`); return { ok: true }; }
    if (!pfWhole(minutes) || minutes <= 0 || minutes > 1440) return { ok: false, why: "minutes" };
    const a = t.assign.find((x) => x.resource === r.id); if (a) a.minutes = minutes; else t.assign.push({ resource: r.id, minutes });
    this.ver++; this.log(by, "assign", `${r.id}>${t.id}`); return { ok: true };
  }
  /** Assigned minutes on each working day, a cancelled project's left out; over capacity is an overload for the resource manager, never blocked. */
  load(resource: string): Map<number, number> {
    const s = this.schedule(), m = new Map<number, number>();
    for (const t of this.tasks) if (this.project(t.project)!.state !== "cancelled") for (const a of t.assign) if (a.resource === resource) { const x = s.get(t.id)!; for (let k = x.es; k < x.ef; k++) m.set(k, (m.get(k) ?? 0) + a.minutes); }
    return m;
  }
  private over: { s: Map<string, Sched>; n: number; ver: number; list: { resource: string; day: string; minutes: number; capacity: number; projects: string[] }[] } | null = null; private ver = 0;
  overloads(): { resource: string; day: string; minutes: number; capacity: number; projects: string[] }[] {
    const s = this.schedule(); if (this.over && this.over.s === s && this.over.n === this.resources.length && this.over.ver === this.ver) return this.over.list;   // asked for by every project's health
    const out: { resource: string; day: string; minutes: number; capacity: number; projects: string[] }[] = [];
    for (const r of this.resources) { const mine = this.tasks.filter((t) => t.assign.some((a) => a.resource === r.id) && this.project(t.project)!.state !== "cancelled");
      for (const [k, n] of [...this.load(r.id)].sort((a, b) => a[0] - b[0])) if (n > r.capacity) {
      const projects = [...new Set(mine.filter((t) => s.get(t.id)!.es <= k && k < s.get(t.id)!.ef).map((t) => t.project))];
      out.push({ resource: r.id, day: this.cal.day(k), minutes: n, capacity: r.capacity, projects });
    } }
    this.over = { s, n: this.resources.length, ver: this.ver, list: out }; return out;
  }

  // ---- budgets --------------------------------------------------------------------------------------------------------------
  versions(project: string): BudgetVersion[] { return this.budgets.get(project) ?? []; }
  /** The latest approved version: the one earned value uses. */
  budget(project: string): BudgetVersion | null { return [...this.versions(project)].reverse().find((v) => v.approvedBy) ?? null; }
  baseline(project: string): BudgetVersion | null { return this.versions(project).find((v) => v.kind === "original" && v.approvedBy) ?? null; }
  prepareBudget(project: string, lines: { wbs: string; kind: BudgetKind; amount: number }[], by: string, reason = ""): PfRes {
    const p = this.project(project); if (!p) return { ok: false, why: "project" };
    if (!this.may(by, PFR.approval.prepare) || !this.canPlan(p, by)) return { ok: false, why: "role" };
    if (this.ended(p)) return { ok: false, why: "ended" };
    if (this.versions(p.id).some(pfOpen)) return { ok: false, why: "budget_waiting" };
    if (!lines.length) return { ok: false, why: "lines" };
    for (const l of lines) {
      if (!this.isLeaf(p.id, l.wbs)) return { ok: false, why: "wbs_leaf" };
      if (!PFR.budgets.kinds.includes(l.kind)) return { ok: false, why: "kind" };
      if (!pfWhole(l.amount) || l.amount < 0) return { ok: false, why: "amount" };
    }
    const first = !this.baseline(p.id);
    if (!first && !reason.trim()) return { ok: false, why: "reason" };
    const vs = this.versions(p.id), n = vs.length + 1;
    vs.push({ n, kind: first ? "original" : "revised", lines: lines.map((l) => ({ ...l })), reason: reason.trim(), by, approvedBy: null });
    this.budgets.set(p.id, vs); this.log(by, "budget", `${p.id}:v${n}`, reason || undefined); return { ok: true, value: n };
  }
  approveBudget(project: string, by: string): PfRes {
    const v = this.versions(project).find(pfOpen); if (!v) return { ok: false, why: "nothing_waiting" };
    if (!this.may(by, PFR.approval.approve_budget)) return { ok: false, why: "role" };
    if (v.by === by) return { ok: false, why: "own_work" };
    v.approvedBy = by; v.plan = this.tasks.filter((t) => t.project === project).map((t) => ({ wbs: t.wbs, start: this.startDay(t.id), days: t.days }));
    this.log(by, "budget_approved", `${project}:v${v.n}`); return { ok: true, value: v.n };
  }
  /** Sends a waiting budget back with the reason (an approver, or whoever prepared it): it is kept, and a new one can be prepared. */
  refuseBudget(project: string, by: string, reason: string): PfRes {
    const v = this.versions(project).find(pfOpen); if (!v) return { ok: false, why: "nothing_waiting" };
    if (v.by !== by && !this.may(by, PFR.approval.approve_budget)) return { ok: false, why: "role" };
    if (!reason.trim()) return { ok: false, why: "reason" };
    v.refusedBy = by; v.refusal = reason.trim(); this.log(by, "budget_refused", `${project}:v${v.n}`, reason.trim()); return { ok: true, value: v.n };
  }
  bacOf(project: string, wbs?: string): number {
    const v = this.budget(project); if (!v) return 0;
    return v.lines.filter((l) => !wbs || l.wbs === wbs || l.wbs.startsWith(wbs + ".")).reduce((s, l) => s + l.amount, 0);
  }

  // ---- commitments and actuals ----------------------------------------------------------------------------------------------
  commit(o: { project: string; wbs: string; kind: Commitment["kind"]; supplier: string; amount: number }, by: string): PfRes {
    const p = this.project(o.project); if (!p) return { ok: false, why: "project" };
    if (!this.may(by, ["owner", "finance"])) return { ok: false, why: "role" };
    if (this.ended(p)) return { ok: false, why: "ended" };
    if (!this.isLeaf(p.id, o.wbs) || this.el(p.id, o.wbs)!.closed) return { ok: false, why: "wbs_leaf" };
    if (!pfWhole(o.amount) || o.amount <= 0) return { ok: false, why: "amount" };
    const id = this.nid("CM"); this.commitments.push({ id, project: p.id, wbs: o.wbs, kind: o.kind, supplier: o.supplier, amount: o.amount, billed: 0, by });
    this.log(by, "commitment", id); return { ok: true, id };
  }
  /** Still committed: the commitment less the approved supplier bills against it, never below zero. */
  open(c: Commitment): number { return Math.max(0, c.amount - c.billed); }
  /** Time logged by the person who did it, approved later by someone else. */
  logTime(o: { task: string; resource: string; day: string; minutes: number; billable: boolean }, by: string): PfRes {
    const t = this.task(o.task); if (!t) return { ok: false, why: "task" };
    return this.logWork({ project: t.project, wbs: t.wbs, text: t.name, resource: o.resource, day: o.day, minutes: o.minutes, billable: o.billable }, by);
  }
  /** Time on a part of the work, with or without a planned task (LynkProj's own task list, ts/src/tasklive.ts). */
  logWork(o: { project: string; wbs: string; text: string; resource: string; day: string; minutes: number; billable: boolean }, by: string): PfRes {
    const p = this.project(o.project), r = this.resource(o.resource); if (!p || !r) return { ok: false, why: "task" };
    if (r.person !== by && !this.canPlan(p, by)) return { ok: false, why: "own_time" };
    if (this.ended(p)) return { ok: false, why: "ended" };
    if (!this.isLeaf(p.id, o.wbs)) return { ok: false, why: "wbs_leaf" };
    if (!pfDayOk(o.day)) return { ok: false, why: "day" };
    if (o.day > this.today) return { ok: false, why: "future" };
    if (!pfWhole(o.minutes) || o.minutes <= 0 || o.minutes > 1440) return { ok: false, why: "minutes" };
    // a day has 1,440 minutes, however many tasks and projects they are on
    if (this.actuals.filter((a) => a.source === "time" && a.resource === r.id && a.day === o.day && !a.refusedBy).reduce((n, a) => n + a.minutes, o.minutes) > 1440) return { ok: false, why: "minutes" };
    if (this.el(p.id, o.wbs)!.closed) return { ok: false, why: "wbs_closed" };
    const id = this.nid("AT");
    this.actuals.push({ id, project: p.id, wbs: o.wbs, source: "time", day: o.day, amount: mulDiv(o.minutes, r.costRate, 60), by, approvedBy: null,
      resource: r.id, minutes: o.minutes, billable: o.billable, markupBp: 0, commitment: null, bill: null, text: o.text });
    return { ok: true, id };
  }
  /** Expenses, materials and supplier bills; a supplier bill may name the commitment it clears. */
  addCost(o: { project: string; wbs: string; source: "expense" | "supplier_bill" | "material"; day: string; amount: number; text: string; billable?: boolean; markupBp?: number; commitment?: string | null }, by: string): PfRes {
    const p = this.project(o.project); if (!p) return { ok: false, why: "project" };
    if (!this.may(by, ["owner", "finance"]) && !(this.roles.get(by) === "project_manager" && p.pm === by)) return { ok: false, why: "role" };
    // a supplier's bill for something already ordered still comes after the project or the element has closed
    const ordered = !!o.commitment && this.isLeaf(p.id, o.wbs);
    if (this.ended(p) && !ordered) return { ok: false, why: "ended" };
    if (!this.isLeaf(p.id, o.wbs) || (this.el(p.id, o.wbs)!.closed && !ordered)) return { ok: false, why: "wbs_leaf" };
    if (!pfDayOk(o.day) || !pfWhole(o.amount) || o.amount <= 0) return { ok: false, why: "amount" };
    const mk = o.markupBp ?? 0; if (!pfWhole(mk) || mk < 0 || mk > PFR.billing.markup_max_bp) return { ok: false, why: "markup" };
    if (o.commitment) { const c = this.commitments.find((x) => x.id === o.commitment); if (!c || c.project !== p.id || c.wbs !== o.wbs || o.source !== "supplier_bill") return { ok: false, why: "commitment" }; }
    const id = this.nid("AC");
    this.actuals.push({ id, project: p.id, wbs: o.wbs, source: o.source, day: o.day, amount: o.amount, by, approvedBy: null, resource: null, minutes: 0,
      billable: !!o.billable, markupBp: mk, commitment: o.commitment ?? null, bill: null, text: o.text.trim() });
    return { ok: true, id };
  }
  /** Time is approved by the project manager or someone above; costs by finance or the owner; never by the person who entered it. */
  approveActual(id: string, by: string): PfRes {
    const a = this.actuals.find((x) => x.id === id); if (!a) return { ok: false, why: "actual" };
    if (a.approvedBy || a.refusedBy) return { ok: false, why: "done_already" };
    if (a.by === by || (a.resource && this.resource(a.resource)?.person === by)) return { ok: false, why: "own_work" };
    const p = this.project(a.project)!;
    if (a.source === "time") { if (!this.may(by, PFR.approval.approve_time) || (this.roles.get(by) === "project_manager" && p.pm !== by)) return { ok: false, why: "role" }; }
    else if (!this.may(by, ["owner", "finance"])) return { ok: false, why: "role" };
    a.approvedBy = by;
    if (a.commitment) { const c = this.commitments.find((x) => x.id === a.commitment)!; c.billed += a.amount; }
    this.log(by, "actual_approved", a.id); return { ok: true };
  }
  /** What waits for approval on a project: time and costs neither approved nor sent back. */
  waiting(project: string): Actual[] { return this.actuals.filter((a) => a.project === project && !a.approvedBy && !a.refusedBy); }
  /** Sends a time or cost entry back with the reason, by whoever may approve it or by the person who entered it. It never counts. */
  refuseActual(id: string, by: string, reason: string): PfRes {
    const a = this.actuals.find((x) => x.id === id); if (!a) return { ok: false, why: "actual" };
    if (a.approvedBy || a.refusedBy) return { ok: false, why: "done_already" };
    const p = this.project(a.project)!, mine = a.by === by || (!!a.resource && this.resource(a.resource)?.person === by);
    if (!mine && !(a.source === "time" ? this.may(by, PFR.approval.approve_time) && (this.roles.get(by) !== "project_manager" || p.pm === by) : this.may(by, ["owner", "finance"]))) return { ok: false, why: "role" };
    if (!reason.trim()) return { ok: false, why: "reason" };
    a.refusedBy = by; a.refusal = reason.trim(); this.log(by, "actual_refused", a.id, reason.trim()); return { ok: true };
  }

  // ---- progress and earned value --------------------------------------------------------------------------------------------
  setProgress(project: string, code: string, o: { percentBp?: number; weights?: WbsEl["weights"]; done?: boolean; started?: boolean; units?: [number, number]; milestone?: string }, by: string): PfRes {
    const p = this.project(project), e = p ? this.el(p.id, code) : undefined; if (!p || !e) return { ok: false, why: "wbs" };
    if (!this.canPlan(p, by)) return { ok: false, why: "role" };
    if (this.ended(p)) return { ok: false, why: "ended" };
    if (!this.isLeaf(p.id, code)) return { ok: false, why: "wbs_leaf" };
    if (o.percentBp !== undefined) { if (e.method !== "percent" || !pfWhole(o.percentBp) || o.percentBp < 0 || o.percentBp > 10000) return { ok: false, why: "percent" }; e.percentBp = o.percentBp; }
    if (o.weights) { if (e.method !== "milestone_weights" || o.weights.reduce((s, w) => s + w.weightBp, 0) !== 10000 || new Set(o.weights.map((w) => w.name.trim())).size !== o.weights.length || o.weights.some((w) => !w.name.trim()) || !o.weights.every((w) => pfWhole(w.weightBp) && w.weightBp > 0)) return { ok: false, why: "weights" }; e.weights = o.weights.map((w) => ({ ...w })); }
    if (o.milestone) { const w = e.weights.find((x) => x.name === o.milestone); if (!w) return { ok: false, why: "milestone" }; w.done = true; }
    if (o.started !== undefined) e.started = o.started || e.started;
    if (o.done !== undefined) { e.done = o.done; if (o.done) e.started = true; }
    if (o.units) { if (e.method !== "units" || !o.units.every((n) => pfWhole(n) && n >= 0) || o.units[0] > o.units[1] || o.units[1] <= 0) return { ok: false, why: "units" }; e.units = [o.units[0], o.units[1]]; }
    this.log(by, "progress", `${p.id}:${code}`); return { ok: true };
  }
  /** Progress of an element as basis points, by its one method. */
  progressBp(e: WbsEl): number {
    switch (e.method) {
      case "percent": return e.percentBp;
      case "milestone_weights": return e.weights.filter((w) => w.done).reduce((s, w) => s + w.weightBp, 0);
      case "zero_hundred": return e.done ? 10000 : 0;
      case "fifty_fifty": return e.done ? 10000 : e.started ? 5000 : 0;
      case "units": return e.units[1] > 0 ? mulDiv(e.units[0], 10000, e.units[1]) : 0;
    }
  }
  /** Planned value of an element at a status date: its budget times the working days passed over the working days planned, on the
   *  dates the approved budget was made with (an element with no tasks then uses its tasks now). */
  pvOf(project: string, code: string, status: string): number {
    const bac = this.bacOf(project, code); if (!bac) return 0;
    const s = this.schedule(), cut = this.cal.index(fromDayNumber(dayNumber(status) + 1));
    let planned = 0, passed = 0, milestoneDue = false, any = false;
    const base = (this.budget(project)?.plan ?? []).filter((t) => t.wbs === code).map((t) => ({ es: this.cal.index(t.start), days: t.days }));
    for (const t of base.length ? base : this.tasks.filter((x) => x.project === project && x.wbs === code).map((x) => ({ es: s.get(x.id)!.es, days: x.days }))) {
      any = true; planned += t.days; passed += Math.min(t.days, Math.max(0, cut - t.es)); if (t.days === 0 && cut > t.es) milestoneDue = true;
    }
    if (!any) return 0;
    if (planned === 0) return milestoneDue ? bac : 0;
    return mulDiv(bac, passed, planned);
  }
  acOf(project: string, status: string, code?: string): number {
    return this.actuals.filter((a) => a.project === project && a.approvedBy && a.day <= status && (!code || a.wbs === code || a.wbs.startsWith(code + "."))).reduce((s, a) => s + a.amount, 0);
  }
  /** Earned value of a project at a status date: each lowest element's figures rounded once and added up. */
  ev(project: string, status: string): EvFigures {
    const p = this.project(project)!; const v = this.budget(p.id);
    const codes = v ? [...new Set(v.lines.map((l) => l.wbs))] : [];
    let bac = 0, pv = 0, ev = 0;
    for (const c of codes) { const b = this.bacOf(p.id, c); bac += b; pv += this.pvOf(p.id, c, status); ev += mulDiv(b, this.progressBp(this.el(p.id, c)!), 10000); }
    const ac = this.acOf(p.id, status);
    const eac = eacFor(p.eac, bac, ev, ac, pv, p.etc);
    const committed = this.commitments.filter((c) => c.project === p.id).reduce((s, c) => s + this.open(c), 0);
    const margin = p.billing && p.contract > 0 ? p.contract - eac : null; // time and materials with no cap has no contract value to set against
    return { bac, pv, ev, ac, cv: ev - ac, sv: ev - pv, cpi: bpOf(ev, ac), spi: bpOf(ev, pv), eac, etc: eac - ac, vac: bac - eac,
      tcpi: bac > ac ? bpOf(bac - ev, bac - ac) : null, committed, margin, marginBp: margin !== null && p.contract > 0 ? bpOf(margin, p.contract) : null };
  }
  setEtc(project: string, etc: number, by: string): PfRes {
    const p = this.project(project); if (!p) return { ok: false, why: "project" };
    if (!this.canPlan(p, by)) return { ok: false, why: "role" };
    if (!pfWhole(etc) || etc < 0) return { ok: false, why: "amount" };
    p.etc = etc; p.eac = "bottom_up"; this.log(by, "etc", p.id); return { ok: true };
  }
  setEacMethod(project: string, m: EacMethod, by: string): PfRes {
    const p = this.project(project); if (!p) return { ok: false, why: "project" };
    if (!this.canPlan(p, by) && !this.may(by, ["finance"])) return { ok: false, why: "role" };
    if (!PFR.earned_value.eac_methods.includes(m)) return { ok: false, why: "method" };
    if (m === "bottom_up" && p.etc === null) return { ok: false, why: "etc" };
    p.eac = m; this.log(by, "eac_method", p.id); return { ok: true };
  }
  lateMilestones(project: string, status: string): PfTask[] { return this.tasks.filter((t) => t.project === project && t.days === 0 && !t.done && this.finishDay(t.id) < status); }
  /** Green, amber or red from CPI and SPI against the thresholds, red as well when a milestone is late; always with its reasons. */
  health(project: string, status: string): Health {
    const f = this.ev(project, status), th = PFR.earned_value.thresholds_bp, reasons: Health["reasons"] = [];
    let rag: Health["rag"] = "green";
    const worse = (r: Health["rag"]): void => { if (r === "red" || (r === "amber" && rag === "green")) rag = r; };
    if (f.cpi !== null && f.cpi < th.amber) { worse(f.cpi < th.red ? "red" : "amber"); reasons.push({ key: "cpi", value: f.cpi }); }
    if (f.spi !== null && f.spi < th.amber) { worse(f.spi < th.red ? "red" : "amber"); reasons.push({ key: "spi", value: f.spi }); }
    const late = this.lateMilestones(project, status); if (late.length) { worse("red"); reasons.push({ key: "late_milestones", value: late.length }); }
    const res = new Set(this.tasks.filter((t) => t.project === project).flatMap((t) => t.assign.map((a) => a.resource)));
    const over = this.overloads().filter((o) => res.has(o.resource) && o.projects.includes(project)).length;
    if (over) { worse("amber"); reasons.push({ key: "overloads", value: over }); }
    if (f.bac > 0 && f.ac > f.bac) { worse("amber"); reasons.push({ key: "budget_used", value: bpOf(f.ac, f.bac) ?? 0 }); }
    if (!reasons.length) reasons.push({ key: "on_track" });
    return { rag, reasons };
  }
  /** The portfolio roll-up: projects not cancelled, their figures added up. */
  rollup(portfolio: string | null, status: string): EvFigures & { projects: number; red: number; amber: number; green: number } {
    const ps = this.projects.filter((p) => (!portfolio || p.portfolio === portfolio) && p.state !== "cancelled");
    const z = { bac: 0, pv: 0, ev: 0, ac: 0, eac: 0, committed: 0, contract: 0, red: 0, amber: 0, green: 0 };
    for (const p of ps) { const f = this.ev(p.id, status); z.bac += f.bac; z.pv += f.pv; z.ev += f.ev; z.ac += f.ac; z.eac += f.eac; z.committed += f.committed; if (p.billing && p.contract > 0) z.contract += p.contract; z[this.health(p.id, status).rag] += 1; }
    const billed = ps.filter((p) => p.billing && p.contract > 0).map((p) => this.ev(p.id, status).eac).reduce((s, n) => s + n, 0);
    const margin = z.contract ? z.contract - billed : null;
    return { bac: z.bac, pv: z.pv, ev: z.ev, ac: z.ac, cv: z.ev - z.ac, sv: z.ev - z.pv, cpi: bpOf(z.ev, z.ac), spi: bpOf(z.ev, z.pv), eac: z.eac, etc: z.eac - z.ac,
      vac: z.bac - z.eac, tcpi: z.bac > z.ac ? bpOf(z.bac - z.ev, z.bac - z.ac) : null, committed: z.committed, margin, marginBp: margin !== null ? bpOf(margin, z.contract) : null,
      projects: ps.length, red: z.red, amber: z.amber, green: z.green };
  }

  // ---- billing --------------------------------------------------------------------------------------------------------------
  /** A fixed-price schedule: lines that add up exactly to the contract value. */
  setSchedule(project: string, lines: { day: string; amount: number }[], by: string): PfRes {
    const p = this.project(project); if (!p || p.billing !== "fixed") return { ok: false, why: "billing" };
    if (!this.canPlan(p, by)) return { ok: false, why: "role" };
    if (this.fixed.some((f) => f.project === p.id && f.bill)) return { ok: false, why: "billed_already" };
    if (!lines.every((l) => pfDayOk(l.day) && pfWhole(l.amount) && l.amount > 0)) return { ok: false, why: "amount" };
    if (lines.reduce((s, l) => s + l.amount, 0) !== p.contract) return { ok: false, why: "not_contract" };
    this.fixed = this.fixed.filter((f) => f.project !== p.id);
    for (const l of lines) this.fixed.push({ id: this.nid("FX"), project: p.id, day: l.day, amount: l.amount, bill: null });
    this.log(by, "schedule", p.id); return { ok: true };
  }
  /** Billing milestones: amounts that add up exactly to the contract value. */
  setMilestones(project: string, list: { name: string; amount: number }[], by: string): PfRes {
    const p = this.project(project); if (!p || p.billing !== "milestone") return { ok: false, why: "billing" };
    if (!this.canPlan(p, by)) return { ok: false, why: "role" };
    if (this.milestones.some((m) => m.project === p.id && (m.bill || m.accepted))) return { ok: false, why: "billed_already" };
    if (!list.every((l) => l.name.trim() && pfWhole(l.amount) && l.amount > 0)) return { ok: false, why: "amount" };
    if (list.reduce((s, l) => s + l.amount, 0) !== p.contract) return { ok: false, why: "not_contract" };
    this.milestones = this.milestones.filter((m) => m.project !== p.id);
    for (const l of list) this.milestones.push({ id: this.nid("MS"), project: p.id, name: l.name.trim(), amount: l.amount, accepted: null, bill: null });
    this.log(by, "milestones", p.id); return { ok: true };
  }
  /** The customer's acceptance of a milestone, with its reference (an email, a signed note). */
  accept(milestone: string, day: string, ref: string, by: string): PfRes {
    const m = this.milestones.find((x) => x.id === milestone); if (!m) return { ok: false, why: "milestone" };
    if (!this.canPlan(this.project(m.project)!, by)) return { ok: false, why: "role" };
    if (m.accepted) return { ok: false, why: "done_already" };
    if (!pfDayOk(day) || !ref.trim()) return { ok: false, why: "reference" };
    if (day > this.today) return { ok: false, why: "future" };
    m.accepted = { by, day, ref: ref.trim() }; this.log(by, "accepted", m.id); return { ok: true };
  }
  billedSoFar(project: string): number { return this.bills.filter((b) => b.project === project && b.state !== "cancelled").reduce((s, b) => s + b.total, 0); }
  /** What would go on the next bill on a day: nothing already on a bill, nothing twice. A time-and-materials contract value is a
   *  ceiling: the item that reaches it is billed for the part below it, and nothing goes on a bill above it. */
  due(project: string, day: string): BillLine[] {
    const p = this.project(project)!; const out: BillLine[] = [];
    if (p.billing === "time_materials") {
      let room = p.contract > 0 ? p.contract - this.billedSoFar(p.id) : Infinity;
      const put = (ref: string, text: string, amount: number): void => { const n = Math.min(amount, room); if (n > 0) { out.push({ ref, text, amount: n }); room -= n; } };
      for (const a of this.actuals.filter((x) => x.project === p.id && x.approvedBy && x.billable && !x.bill && x.day <= day).sort((x, y) => (x.day < y.day ? -1 : x.day > y.day ? 1 : 0))) {
        if (a.source === "time") { const r = this.resource(a.resource!)!; put(a.id, `${a.text} · ${r.name} · ${a.day}`, mulDiv(a.minutes, r.billRate, 60)); }
        else put(a.id, `${a.text} · ${a.day}`, a.amount + mulDiv(a.amount, a.markupBp, 10000));
      }
    } else if (p.billing === "fixed") {
      for (const f of this.fixed) if (f.project === p.id && !f.bill && f.day <= day) out.push({ ref: f.id, text: f.day, amount: f.amount });
    } else if (p.billing === "milestone") {
      for (const m of this.milestones) if (m.project === p.id && !m.bill && m.accepted && m.accepted.day <= day) out.push({ ref: m.id, text: m.name, amount: m.amount });
    } else if (p.billing === "percent_complete") {
      const f = this.ev(p.id, day); const earned = f.eac > 0 ? Math.min(p.contract, mulDiv(p.contract, f.ac, f.eac)) : 0;
      const n = earned - this.billedSoFar(p.id); if (n > 0) out.push({ ref: `poc:${day}`, text: day, amount: n });
    }
    return out;
  }
  prepareBill(project: string, day: string, by: string): PfRes {
    const p = this.project(project); if (!p || !p.billing) return { ok: false, why: p?.capital ? "capital_not_billed" : "billing" };
    if (!this.may(by, PFR.approval.prepare) || !this.canPlan(p, by)) return { ok: false, why: "role" };
    if (!pfDayOk(day)) return { ok: false, why: "day" };
    if (this.bills.some((b) => b.project === p.id && b.state === "prepared")) return { ok: false, why: "bill_waiting" };
    const lines = this.due(p.id, day); if (!lines.length) return { ok: false, why: "nothing_due" };
    const id = this.nid("BL");
    for (const l of lines) {
      const a = this.actuals.find((x) => x.id === l.ref); if (a) a.bill = id;
      const f = this.fixed.find((x) => x.id === l.ref); if (f) f.bill = id;
      const m = this.milestones.find((x) => x.id === l.ref); if (m) m.bill = id;
    }
    this.bills.push({ id, project: p.id, day, kind: p.billing, lines, total: lines.reduce((s, l) => s + l.amount, 0), state: "prepared", preparedBy: by, approvedBy: null, invoice: null, outside: null, pocBefore: this.billedSoFar(p.id) });
    this.log(by, "bill", id); return { ok: true, id };
  }
  /** Approved by finance or the owner who did not prepare it; with LynkInv (and the customer kept there) it becomes a draft
   *  invoice there, otherwise the reference of the invoice made elsewhere is recorded after. */
  approveBill(id: string, by: string): PfRes {
    const b = this.bills.find((x) => x.id === id); if (!b || b.state !== "prepared") return { ok: false, why: "bill" };
    if (!this.may(by, PFR.approval.approve_bill)) return { ok: false, why: "role" };
    if (b.preparedBy === by) return { ok: false, why: "own_work" };
    const p = this.project(b.project)!;
    if (this.invoicer && this.invoicer.has(p.customer)) { const r = this.invoicer.draft(p.customer, b.kind, b.lines, `${p.code}:${b.id}`, by);
      if (!r.ok) return { ok: false, why: r.why ?? "invoice" };
      b.invoice = r.id ?? null;
    }
    b.state = "approved"; b.approvedBy = by; this.log(by, "bill_approved", b.id); return { ok: true, id: b.invoice ?? b.id };
  }
  /** Without LynkInv: the reference of the invoice made elsewhere. */
  recordOutside(id: string, ref: string, by: string): PfRes {
    const b = this.bills.find((x) => x.id === id); if (!b || b.state !== "approved" || b.invoice) return { ok: false, why: "bill" };
    if (!this.may(by, ["owner", "finance"])) return { ok: false, why: "role" };
    if (!ref.trim()) return { ok: false, why: "reference" };
    b.outside = ref.trim(); this.log(by, "bill_outside", b.id); return { ok: true };
  }
  /** A prepared bill that is not wanted: its items are free again for the next bill. */
  cancelBill(id: string, by: string, reason: string): PfRes {
    const b = this.bills.find((x) => x.id === id); if (!b || b.state !== "prepared") return { ok: false, why: "bill" };
    if (b.preparedBy !== by && !this.may(by, ["owner", "finance"])) return { ok: false, why: "role" };
    if (!reason.trim()) return { ok: false, why: "reason" };
    for (const a of this.actuals) if (a.bill === b.id) a.bill = null;
    for (const f of this.fixed) if (f.bill === b.id) f.bill = null;
    for (const m of this.milestones) if (m.bill === b.id) m.bill = null;
    b.state = "cancelled"; this.log(by, "bill_cancelled", b.id, reason); return { ok: true };
  }
  /** A capital project's cost so far: construction in progress in LynkAcc, settled there into the asset register. */
  capitalCost(project: string, status: string): number { const p = this.project(project); return p?.capital ? this.acOf(p.id, status) : 0; }
}
