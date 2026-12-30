/** LynkCRM's working deals (enterprise step 3c; catalog/requirements.v1.json OPP-001, OPP-002, OPP-004; task CRM-03). Several
 *  pipelines share the register's five stages and differ in their names, win chances, exit questions and playbooks. A deal moves to
 *  a later stage only when every exit question of the stages it leaves is answered (the stage gate), and the playbook shows the next
 *  steps (guided selling). Only the deal's team, a manager of the owner's team and the business owner see or change a deal. The
 *  buying committee names each person's role, influence and stance and who they report to, never in a circle; the mutual action
 *  plan has dated steps for both sides; documents are LynkFiles references. A close date moved later is a slip, kept with its days
 *  and reason. A won or lost deal names its reason (and the competitor when it was lost to one) and keeps a review; competitors keep
 *  their record of wins and losses. The plan is shown in LynkProj only as frozen copies (plans()). Deals have no public id; people
 *  see each deal's sequential number and name. Amounts are whole minor units. */
import { LiveCRM, crmPublicId } from "./crmlive.js";
import type { Result } from "./crmlive.js";
import { forecast, normalise } from "./crm.js";
import type { CrmRegister } from "./crm.js";
import { CRM } from "./crm.generated.js";

interface DealRules { stakeholder_roles: string[]; sentiment: string[]; team_roles: string[]; plan_sides: string[]; slip_reasons: string[] }
const DL = CRM as unknown as CrmRegister & { deals: DealRules; pipelines: CrmRegister["pipelines"] & { stages: string[] } };
export const STAGES = DL.pipelines.stages;
export const OPEN_STAGES = STAGES.filter((s) => s !== "won" && s !== "lost");
export const DEAL_RULES = DL.deals;
export const WIN_REASONS = DL.pipelines.reasons["won"] ?? [];
export const LOSS_REASONS = DL.pipelines.reasons["lost"] ?? [];

export interface DealPerson { id: string; role: string; team: string }
export interface Pipeline { id: string; name: string; chances: Record<string, number>; exit: Record<string, string[]>; playbook: Record<string, string[]> }
export interface Stakeholder { contact: string; role: string; influence: number; stance: string; reports_to: string | null }
export interface PlanStep { n: number; side: string; text: string; due: string; owner: string; done: string | null }
export interface Slip { from: string; to: string; days: number; reason: string; by: string; at: string }
export interface Review { outcome: "won" | "lost"; reason: string; competitor: string; note: string; by: string; at: string }
export interface Deal {
  /** The public id (LODEAL-), the deal's address; n is only its place in the list. */
  id: string;
  n: number; name: string; account: string; pipeline: string; stage: string; amount: number; currency: string; close: string; owner: string;
  team: { who: string; role: string }[]; committee: Stakeholder[]; plan: PlanStep[]; docs: string[]; answers: Record<string, { by: string; at: string }>;
  competitors: string[]; slips: Slip[]; reviews: Review[]; history: { at: string; who: string; kind: string; from?: string; to?: string }[]; source: string;
}
/** What LynkProj may show of a deal's mutual action plan: a frozen copy. */
export interface DealPlanCopy { readonly deal: string; readonly account: string; readonly close: string; readonly steps: readonly Readonly<PlanStep>[] }

const dlDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const dlDaysBetween = (a: string, b: string): number => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const idx = (s: string): number => STAGES.indexOf(s);

export class LiveDeals {
  deals: Deal[] = []; pipelines: Pipeline[] = [];
  /** The deal room's tasks (ts/src/dealroomlive.ts, handed in), shown in LynkProj beside the plan's own steps. */
  roomTasks: (d: Deal) => PlanStep[] = () => [];
  constructor(public crm: LiveCRM, public people: readonly DealPerson[]) {}
  private today = (): string => this.crm.today();
  deal = (n: number): Deal | undefined => this.deals.find((d) => d.n === n);
  /** A deal opened by its address (its LODEAL- public id). */
  byId = (id: string): Deal | undefined => this.deals.find((d) => d.id === id);
  private ids = new Set<string>();
  private person = (id: string): DealPerson | undefined => this.people.find((p) => p.id === id);
  private step(d: Deal, who: string, kind: string, extra: { from?: string; to?: string } = {}): void { d.history.push({ at: this.today(), who, kind, ...extra }); this.crm.record(who, `deal_${kind}`, d.account, { ...extra }); }

  // ---- pipelines ---------------------------------------------------------------------------------------------------------------
  /** A pipeline uses the register's stages; chances are whole basis points from 0 to 10000; only an owner or manager saves one. */
  savePipeline(p: Pipeline, who: string): Result {
    const r = this.person(who)?.role;
    if (r !== "owner" && r !== "manager") return { ok: false, why: "dl_why_access" };
    if (!p.name.trim()) return { ok: false, why: "dl_why_name" };
    for (const [s, v] of Object.entries(p.chances)) if (!STAGES.includes(s) || !Number.isInteger(v) || v < 0 || v > 10000) return { ok: false, why: "dl_why_chance" };
    if ([...Object.keys(p.exit), ...Object.keys(p.playbook)].some((s) => !OPEN_STAGES.includes(s))) return { ok: false, why: "dl_why_stage" };
    const copy: Pipeline = { id: p.id, name: p.name.trim(), chances: { ...p.chances }, exit: Object.fromEntries(Object.entries(p.exit).map(([k, v]) => [k, v.map((q) => q.trim()).filter(Boolean)])),
      playbook: Object.fromEntries(Object.entries(p.playbook).map(([k, v]) => [k, v.map((q) => q.trim()).filter(Boolean)])) };
    const at = this.pipelines.findIndex((x) => x.id === p.id);
    if (at >= 0) this.pipelines[at] = copy; else this.pipelines.push(copy);
    return { ok: true, id: p.id };
  }
  pipeline = (id: string): Pipeline | undefined => this.pipelines.find((p) => p.id === id);

  // ---- access ------------------------------------------------------------------------------------------------------------------
  /** The deal's team, a manager of the owner's team and the business owner. */
  maySee(who: string, d: Deal): boolean {
    const p = this.person(who);
    if (!p) return false;
    if (p.role === "owner" || d.team.some((m) => m.who === who)) return true;
    return p.role === "manager" && this.person(d.owner)?.team === p.team;
  }
  visible = (who: string): Deal[] => this.deals.filter((d) => this.maySee(who, d));
  private mine(n: number, who: string): Deal | string {
    const d = this.deal(n);
    if (!d) return "crl_why_missing";
    return this.maySee(who, d) ? d : "dl_why_access";
  }

  // ---- a deal ------------------------------------------------------------------------------------------------------------------
  open(o: { name: string; account: string; pipeline: string; amount: number; currency: string; close: string; owner?: string; source?: string }, who: string): Result {
    if (!o.name.trim()) return { ok: false, why: "dl_why_name" };
    if (!this.crm.account(o.account)) return { ok: false, why: "crl_why_account" };
    if (!this.pipeline(o.pipeline)) return { ok: false, why: "dl_why_pipeline" };
    if (!Number.isInteger(o.amount) || o.amount < 0) return { ok: false, why: "dl_why_amount" };
    if (!/^[A-Z]{3}$/.test(o.currency)) return { ok: false, why: "dl_why_currency" };
    if (!dlDayOk(o.close)) return { ok: false, why: "dl_why_date" };
    const owner = o.owner ?? who;
    if (!this.person(owner)) return { ok: false, why: "dl_why_person" };
    const d: Deal = { id: crmPublicId("DEAL", this.ids), n: this.deals.length + 1, name: o.name.trim(), account: o.account, pipeline: o.pipeline, stage: "new", amount: o.amount, currency: o.currency, close: o.close, owner,
      team: [{ who: owner, role: "owner" }], committee: [], plan: [], docs: [], answers: {}, competitors: [], slips: [], reviews: [], history: [], source: o.source ?? "" };
    this.deals.push(d); this.step(d, who, "opened", { to: "new" });
    return { ok: true, id: String(d.n) };
  }
  /** A deal brought in from an earlier system at the stage it had there (enterprise step 11, MIG-002). */
  bringIn(o: { name: string; account: string; pipeline: string; amount: number; currency: string; close: string; stage: string }, who: string): Result {
    if (!["new", "qualified", "proposal", "won", "lost"].includes(o.stage)) return { ok: false, why: "dl_why_pipeline" };
    const r = this.open({ ...o, source: "import" }, who); if (!r.ok) return r;
    const d = this.deals[this.deals.length - 1]!; if (o.stage !== "new") { d.stage = o.stage; this.step(d, who, "stage", { from: "new", to: o.stage }); } return r;
  }
  /** Adds a person to the deal team with a role; only someone who sees the deal adds people. */
  addMember(n: number, member: string, role: string, who: string): Result {
    const d = this.mine(n, who);
    if (typeof d === "string") return { ok: false, why: d };
    if (!this.person(member)) return { ok: false, why: "dl_why_person" };
    if (!DEAL_RULES.team_roles.includes(role) || role === "owner") return { ok: false, why: "dl_why_role" };
    if (!d.team.some((m) => m.who === member)) { d.team.push({ who: member, role }); this.step(d, who, "team", { to: member }); }
    return { ok: true, id: String(n) };
  }

  /** Takes a person off the deal team: the deal's owner, a manager or the business owner does it, never for the deal's owner. */
  removeMember(n: number, member: string, who: string): Result {
    const d = this.mine(n, who);
    if (typeof d === "string") return { ok: false, why: d };
    const r = this.person(who)?.role;
    if (who !== d.owner && r !== "owner" && r !== "manager") return { ok: false, why: "dl_why_access" };
    if (member === d.owner || !d.team.some((m) => m.who === member)) return { ok: false, why: "dl_why_person" };
    d.team = d.team.filter((m) => m.who !== member); this.step(d, who, "team_out", { from: member });
    return { ok: true, id: String(n) };
  }

  // ---- the buying committee ----------------------------------------------------------------------------------------------------
  private chainHits(d: Deal, from: string | null, target: string): boolean {
    const seen = new Set<string>();
    for (let at = from; at; at = d.committee.find((s) => s.contact === at)?.reports_to ?? null) { if (at === target) return true; if (seen.has(at)) return true; seen.add(at); }
    return false;
  }
  /** One person of the buying committee (a LynkCRM contact); reports_to must be another member and never makes a circle. */
  setStakeholder(n: number, s: Stakeholder, who: string): Result {
    const d = this.mine(n, who);
    if (typeof d === "string") return { ok: false, why: d };
    if (!this.crm.contact(s.contact)) return { ok: false, why: "crl_why_missing" };
    if (!DEAL_RULES.stakeholder_roles.includes(s.role)) return { ok: false, why: "dl_why_role" };
    if (!DEAL_RULES.sentiment.includes(s.stance)) return { ok: false, why: "dl_why_stance" };
    if (![1, 2, 3].includes(s.influence)) return { ok: false, why: "dl_why_influence" };
    if (s.reports_to) {
      if (s.reports_to === s.contact || !d.committee.some((x) => x.contact === s.reports_to)) return { ok: false, why: "dl_why_reports" };
      if (this.chainHits(d, s.reports_to, s.contact)) return { ok: false, why: "crl_why_circle" };
    }
    const at = d.committee.findIndex((x) => x.contact === s.contact), copy = { ...s, reports_to: s.reports_to || null };
    if (at >= 0) d.committee[at] = copy; else d.committee.push(copy);
    this.step(d, who, "committee", { to: s.contact });
    return { ok: true, id: String(n) };
  }
  /** The map: who reports to whom (top first), counts by stance and the key roles still missing. */
  committeeMap(n: number): { tree: { contact: string; depth: number }[]; stance: Record<string, number>; missing: string[] } | null {
    const d = this.deal(n);
    if (!d) return null;
    const tree: { contact: string; depth: number }[] = [];
    const walk = (id: string, depth: number): void => { tree.push({ contact: id, depth }); for (const c of d.committee.filter((x) => x.reports_to === id)) walk(c.contact, depth + 1); };
    for (const top of d.committee.filter((x) => !x.reports_to)) walk(top.contact, 0);
    const stance = Object.fromEntries(DEAL_RULES.sentiment.map((s) => [s, d.committee.filter((x) => x.stance === s).length]));
    const missing = ["decision_maker", "economic_buyer", "champion"].filter((r) => !d.committee.some((x) => x.role === r));
    return { tree, stance, missing };
  }

  // ---- the mutual action plan and documents ------------------------------------------------------------------------------------
  addPlanStep(n: number, s: { side: string; text: string; due: string; owner?: string }, who: string): Result {
    const d = this.mine(n, who);
    if (typeof d === "string") return { ok: false, why: d };
    if (!DEAL_RULES.plan_sides.includes(s.side)) return { ok: false, why: "dl_why_side" };
    if (!s.text.trim()) return { ok: false, why: "dl_why_step" };
    if (!dlDayOk(s.due)) return { ok: false, why: "dl_why_date" };
    d.plan.push({ n: d.plan.length + 1, side: s.side, text: s.text.trim(), due: s.due, owner: (s.owner ?? "").trim(), done: null });
    this.step(d, who, "plan", { to: s.text.trim() });
    return { ok: true, id: String(n) };
  }
  stepDone(n: number, step: number, who: string): Result {
    const d = this.mine(n, who);
    if (typeof d === "string") return { ok: false, why: d };
    const s = d.plan.find((x) => x.n === step);
    if (!s) return { ok: false, why: "dl_why_step" };
    if (!s.done) { s.done = this.today(); this.step(d, who, "plan_done", { to: s.text }); }
    return { ok: true, id: String(n) };
  }
  overdue = (d: Deal): PlanStep[] => d.plan.filter((s) => !s.done && s.due < this.today());
  /** A LynkFiles document reference on the deal (the file stays in LynkFiles). */
  attach(n: number, doc: string, who: string): Result {
    const d = this.mine(n, who);
    if (typeof d === "string") return { ok: false, why: d };
    if (!doc.trim()) return { ok: false, why: "dl_why_doc" };
    if (!d.docs.includes(doc.trim())) { d.docs.push(doc.trim()); this.step(d, who, "document", { to: doc.trim() }); }
    return { ok: true, id: String(n) };
  }

  // ---- stages, the gate and guided selling -------------------------------------------------------------------------------------
  answer(n: number, question: string, who: string): Result {
    const d = this.mine(n, who);
    if (typeof d === "string") return { ok: false, why: d };
    const p = this.pipeline(d.pipeline)!;
    if (!OPEN_STAGES.some((s) => (p.exit[s] ?? []).includes(question))) return { ok: false, why: "dl_why_question" };
    if (!d.answers[question]) { d.answers[question] = { by: who, at: this.today() }; this.step(d, who, "answered", { to: question }); }
    return { ok: true, id: String(n) };
  }
  /** Exit questions still open between the deal's stage and the target (every stage it would leave). */
  gate(d: Deal, to: string): string[] {
    const p = this.pipeline(d.pipeline)!, from = idx(d.stage), end = to === "lost" ? from : Math.min(idx(to), idx("won"));
    const leaving = to === "lost" ? [] : OPEN_STAGES.filter((s) => idx(s) >= from && idx(s) < end);
    return leaving.flatMap((s) => (p.exit[s] ?? []).filter((q) => !d.answers[q]));
  }
  /** Moves a deal; later stages pass the gate; won and lost name a register reason and keep a review (and the competitor if lost to one). */
  move(n: number, to: string, who: string, close?: { reason: string; competitor?: string; note?: string }): Result & { missing?: string[] } {
    const d = this.mine(n, who);
    if (typeof d === "string") return { ok: false, why: d };
    if (!(DL.pipelines.moves[d.stage] ?? []).includes(to)) return { ok: false, why: "dl_why_move" };
    const missing = this.gate(d, to);
    if (missing.length) return { ok: false, why: "dl_why_gate", missing };
    if (to === "won" || to === "lost") {
      const reasons = to === "won" ? WIN_REASONS : LOSS_REASONS;
      if (!close || !reasons.includes(close.reason)) return { ok: false, why: "dl_why_reason" };
      const competitor = (close.competitor ?? "").trim();
      if (to === "lost" && close.reason === "competitor" && !competitor) return { ok: false, why: "dl_why_competitor" };
      if (competitor && !d.competitors.some((c) => normalise(c) === normalise(competitor))) d.competitors.push(competitor);
      d.reviews.push({ outcome: to, reason: close.reason, competitor, note: (close.note ?? "").trim(), by: who, at: this.today() });
    }
    const from = d.stage; d.stage = to; this.step(d, who, "stage", { from, to });
    return { ok: true, id: String(n) };
  }
  /** Guided selling: the playbook's steps for this stage and the exit questions still open. */
  guide(d: Deal): { steps: string[]; open: string[] } {
    const p = this.pipeline(d.pipeline)!;
    return { steps: p.playbook[d.stage] ?? [], open: (p.exit[d.stage] ?? []).filter((q) => !d.answers[q]) };
  }

  // ---- close dates, competitors and the forecast ---------------------------------------------------------------------------------
  /** A later close date is a slip and needs a reason from the register; an earlier one is just a change. */
  setClose(n: number, date: string, who: string, reason = ""): Result {
    const d = this.mine(n, who);
    if (typeof d === "string") return { ok: false, why: d };
    if (!dlDayOk(date)) return { ok: false, why: "dl_why_date" };
    if (date > d.close) {
      if (!DEAL_RULES.slip_reasons.includes(reason)) return { ok: false, why: "dl_why_slip" };
      d.slips.push({ from: d.close, to: date, days: dlDaysBetween(d.close, date), reason, by: who, at: this.today() });
    }
    const from = d.close; d.close = date; this.step(d, who, date > from ? "slipped" : "close", { from, to: date });
    return { ok: true, id: String(n) };
  }
  /** Changes a deal's name, amount or owner later; the new owner takes the earlier one's place on the team, and only the owner, a manager or the business owner hands it over. */
  change(n: number, o: { name?: string; amount?: number; owner?: string }, who: string): Result {
    const d = this.mine(n, who); if (typeof d === "string") return { ok: false, why: d };
    if (o.name !== undefined && !o.name.trim()) return { ok: false, why: "dl_why_name" }; if (o.amount !== undefined && (!Number.isSafeInteger(o.amount) || o.amount < 0)) return { ok: false, why: "dl_why_amount" };
    if (o.owner !== undefined && o.owner !== d.owner) { const r = this.person(who)?.role; if (!this.person(o.owner)) return { ok: false, why: "dl_why_person" }; if (who !== d.owner && r !== "owner" && r !== "manager") return { ok: false, why: "dl_why_access" }; }
    if (o.name !== undefined && o.name.trim() !== d.name) { const from = d.name; d.name = o.name.trim(); this.step(d, who, "renamed", { from, to: d.name }); }
    if (o.amount !== undefined && o.amount !== d.amount) { const from = String(d.amount); d.amount = o.amount; this.step(d, who, "amount", { from, to: String(o.amount) }); }
    if (o.owner !== undefined && o.owner !== d.owner) { const from = d.owner; d.owner = o.owner; d.team = [{ who: o.owner, role: "owner" }, ...d.team.filter((m) => m.who !== o.owner && m.role !== "owner")]; this.step(d, who, "handed", { from, to: o.owner }); }
    return { ok: true, id: String(n) };
  }
  addCompetitor(n: number, name: string, who: string): Result {
    const d = this.mine(n, who);
    if (typeof d === "string") return { ok: false, why: d };
    if (!name.trim()) return { ok: false, why: "dl_why_name" };
    if (!d.competitors.some((c) => normalise(c) === normalise(name))) { d.competitors.push(name.trim()); this.step(d, who, "competitor", { to: name.trim() }); }
    return { ok: true, id: String(n) };
  }
  /** Each competitor met: open deals against them, deals won against them and deals lost to them. */
  competitors(who: string): { name: string; open: number; won: number; lost: number }[] {
    const by = new Map<string, { name: string; open: number; won: number; lost: number }>();
    for (const d of this.visible(who)) for (const c of d.competitors) {
      const k = normalise(c), row = by.get(k) ?? { name: c, open: 0, won: 0, lost: 0 };
      const lostTo = d.stage === "lost" && d.reviews.some((r) => r.outcome === "lost" && normalise(r.competitor) === k);
      if (d.stage === "won") row.won++; else if (lostTo) row.lost++; else if (d.stage !== "lost") row.open++;
      by.set(k, row);
    }
    return [...by.values()].sort((a, b) => a.name.localeCompare(b.name));
  }
  /** The weighted forecast of the open deals a person sees, by each deal's pipeline chances; an estimate. */
  forecast(who: string): { total: number; deals: { id: string; weighted: number }[] } {
    const rows = this.visible(who).flatMap((d) => forecast(DL, [{ id: String(d.n), amount: d.amount, stage: d.stage }], this.pipeline(d.pipeline)?.chances ?? {}).deals);
    return { total: rows.reduce((s, r) => s + r.weighted, 0), deals: rows };
  }

  // ---- the LynkProj door -------------------------------------------------------------------------------------------------------
  /** Mutual action plans as frozen copies for LynkProj (it shows them and never changes them). */
  plans(who: string): readonly DealPlanCopy[] {
    return Object.freeze(this.visible(who).filter((d) => (d.plan.length || this.roomTasks(d).length) && d.stage !== "lost").map((d) => Object.freeze({ deal: d.name, account: this.crm.account(d.account)?.name ?? "", close: d.close,
      steps: Object.freeze([...d.plan, ...this.roomTasks(d)].map((s) => Object.freeze({ ...s }))) })));
  }
}
