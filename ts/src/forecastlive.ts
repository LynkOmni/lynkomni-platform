/** LynkCRM's territories, quotas and forecast (enterprise step 9, Johnny's CRM-05; requirements TER-001, TER-002 and OPP-003; rules
 *  in catalog/forecast.v1.json, read through ts/src/forecast.generated.ts). Territories form one tree in a model: a model is prepared
 *  in planning, simulated, and goes live from a day only on its current simulation's fingerprint, approved by someone who did not
 *  prepare it; the model it replaces keeps its dates, so the territory of an account on any past day is still answered. An account
 *  moves only by a controlled reassignment with a reason and a start day, approved by an owner or manager who did not ask. Quota plans
 *  ramp new people by month of tenure (LynkHR's join dates through a door, or a typed list), give capacity and coverage, compare
 *  scenarios, and once approved by someone who did not prepare them are handed to LynkCRM's commission quotas once. Every forecast
 *  figure adds up exactly from the deals beneath it; categories are the rep's choice, calls the territory owner's, overrides come
 *  from above and keep what they replaced; snapshots freeze their lines with a fingerprint and work out again to the same figures.
 *  Money is whole minor units of the plan's currency; shares are basis points. */
import { SALES_PLAN } from "./forecast.generated.js";
import type { LiveCRM, Account } from "./crmlive.js";
import type { LiveDeals, Deal } from "./deallive.js";
import type { LiveWorkforce } from "./workforcelive.js";
import type { LiveCommission } from "./comlive.js";
import type { LivePartners } from "./partnerlive.js";
import { mulDiv } from "./books.js";
import { convert, glDecimals, glDayOk } from "./glcore.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const FR = SALES_PLAN;
export const FC_KINDS = FR.territories.kinds as readonly string[];
export const FC_CATEGORIES = FR.forecast.categories as readonly string[];
export const FC_OPEN_CATEGORIES = FR.forecast.open_categories as readonly string[];
export const FC_SCENARIOS = FR.quotas.scenarios as readonly string[];
export const FC_REASONS = FR.reassign.reasons as readonly string[];
export const FC_FIGURES = ["closed", "commit", "best_case", "pipeline"] as const;
export type FcFigure = typeof FC_FIGURES[number];
export interface FcRes { ok: boolean; why?: string; id?: string; value?: number }

export interface Territory {
  code: string; name: string; parent: string | null; kind: string;
  accounts: string[]; countries: string[]; industries: string[]; owner: string; members: string[];
}
export interface TerritoryModel {
  id: string; name: string; state: string; territories: Territory[];
  from: string | null; to: string | null; preparedBy: string; approvedBy: string | null;
}
export interface FcSim { model: string; day: string; fingerprint: string; rows: { account: string; before: string | null; after: string | null; open: number }[] }
export interface FcMove { id: string; model: string; account: string; to: string; from: string; reason: string; askedBy: string; state: "waiting" | "approved" | "refused"; decidedBy: string | null; answer: string }
export interface QuotaPerson { person: string; territory: string; full: number }
export interface QuotaPlan {
  id: string; period: string; scenario: string; state: string; targets: Record<string, number>; people: QuotaPerson[];
  preparedBy: string; approvedBy: string | null; handed: { person: string; amount: number; ok: boolean; why: string }[];
}
export interface FcLine {
  deal: string; n: number; name: string; account: string; territory: string; owner: string; stage: string; category: string; amount: number; currency: string; close: string;
  /** A deal in another currency joined at the organisation's dated rate: its own amount and the rate it used (kept in a snapshot). */
  orig?: { amount: number; currency: string; num: number; den: number; from: string; source: string };
}
/** The organisation's own rate for a currency from a day: one unit of it is num/den units of the forecast currency. */
export interface FcRate { currency: string; from: string; num: number; den: number; source: string; by: string; at: string }
/** One stage of the estimate from history: open amount, how many closed deals reached the stage and how many of those were won. */
export interface FcEstimateRow { stage: string; open: number; reached: number; won: number; rateBp: number | null; estimate: number | null }
/** LynkCRM's partner channel, handed in: which approved partner registration a deal belongs to. */
export interface FcPartnerDoor { partnerOf(deal: number): { id: string; name: string } | null }
export function fcPartnersFrom(p: LivePartners): FcPartnerDoor {
  return { partnerOf: (n) => { const r = p.regs.find((x) => x.deal === n && (x.state === "approved" || x.state === "converted")); const pt = r ? p.partner(r.partner) : undefined; return pt ? { id: pt.id, name: pt.name } : null; } };
}
export interface FcCall { period: string; territory: string; commit: number; best_case: number; by: string; at: string }
export interface FcOverride extends FcCall { reason: string; was: { commit: number; best_case: number } }
export interface FcRow {
  territory: string; parent: string | null; depth: number; own: Record<FcFigure, number>; computed: Record<FcFigure, number>;
  submitted: { commit: number; best_case: number } | null; override: { commit: number; best_case: number } | null; effective: { commit: number; best_case: number };
}
export interface FcSnapshot {
  id: string; period: string; day: string; by: string; currency: string;
  territories: readonly Territory[]; lines: readonly FcLine[]; calls: readonly FcCall[]; overrides: readonly FcOverride[];
  rows: readonly FcRow[]; other: readonly FcLine[]; fingerprint: string;
}
export interface FcEvent { n: number; at: string; who: string; kind: string; ref: string; from?: string; to?: string; reason?: string }

/** LynkHR's door: when a person joined and whether they are on staff on a day. */
export interface FcStaff { exists(p: string): boolean; joined(p: string): string | null; onStaff(p: string, day: string): boolean }
export function fcStaffFromWorkforce(w: LiveWorkforce): FcStaff {
  return { exists: (p) => !!w.person(p), joined: (p) => w.person(p)?.joined ?? null, onStaff: (p, day) => !!w.placed(p, day) };
}
/** A typed list of sales people and their start days, for a business without LynkHR. */
export class FcStaffList implements FcStaff {
  list: { id: string; joined: string; left?: string }[] = [];
  exists(p: string): boolean { return this.list.some((x) => x.id === p); }
  joined(p: string): string | null { return this.list.find((x) => x.id === p)?.joined ?? null; }
  onStaff(p: string, day: string): boolean { const x = this.list.find((y) => y.id === p); return !!x && x.joined <= day && (!x.left || day <= x.left); }
}
/** LynkCRM's commission door: approved quotas are written to the commission engine's quotas, once. */
export interface FcQuotaDoor { set(person: string, quarter: string, amount: number, by: string): { ok: boolean; why?: string } }
export const fcQuotaDoor = (c: LiveCommission): FcQuotaDoor => ({ set: (p, q, a, by) => c.setQuota(p, q, a, by) });

// ---- small helpers -----------------------------------------------------------------------------------------------------------------
const fcDayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const fcQuarterOk = (q: string): boolean => /^\d{4}-Q[1-4]$/.test(q);
export const fcQuarterOf = (d: string): string => `${d.slice(0, 4)}-Q${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1}`;
export const fcQuarterStart = (q: string): string => `${q.slice(0, 4)}-${String((Number(q.slice(6)) - 1) * 3 + 1).padStart(2, "0")}-01`;
const fcMonthNo = (d: string): number => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1;
const fcDayBefore = (d: string): string => new Date(Date.parse(`${d}T00:00:00Z`) - 864e5).toISOString().slice(0, 10);
const fcWhole = (n: number): boolean => Number.isSafeInteger(n) && n >= 0;
const fcCodeOk = (c: string): boolean => new RegExp(`^[A-Z0-9][A-Z0-9-]{0,${FR.territories.code_max - 1}}$`).test(c);
const fcZero = (): Record<FcFigure, number> => ({ closed: 0, commit: 0, best_case: 0, pipeline: 0 });
const fcFinger = (x: unknown): string => shaHex(sha256(shaUtf8(JSON.stringify(x))));
const fcFreeze = <T>(x: T): T => { if (x && typeof x === "object") { for (const v of Object.values(x as object)) fcFreeze(v); Object.freeze(x); } return x; };

/** A deal's forecast category: won is closed, lost omitted, an open deal the rep's choice or its stage's category. */
export function fcCategory(stage: string, chosen: string | undefined): string {
  if (stage === "won" || stage === "lost") return (FR.forecast.by_stage as Record<string, string>)[stage]!;
  return chosen ?? (FR.forecast.by_stage as Record<string, string>)[stage] ?? "pipeline";
}
/** The four figures of a set of lines: each figure adds the categories the register lists for it. */
export function fcFigures(lines: readonly FcLine[]): Record<FcFigure, number> {
  const out = fcZero();
  for (const f of FC_FIGURES) out[f] = lines.filter((l) => (FR.forecast.figures[f] as readonly string[]).includes(l.category)).reduce((s, l) => s + l.amount, 0);
  return out;
}
const fcDepth = (ts: readonly Territory[], code: string): number => { let d = 0, t = ts.find((x) => x.code === code); while (t?.parent && d < 50) { d++; t = ts.find((x) => x.code === t!.parent); } return d; };
/** A territory and every territory below it. */
export function fcSubtree(ts: readonly Territory[], code: string): string[] {
  const out: string[] = [], walk = (c: string): void => { if (out.includes(c)) return; out.push(c); for (const t of ts) if (t.parent === c) walk(t.code); };
  walk(code); return out;
}

/** The roll-up: a pure function of the territories, the deal lines, the calls and the overrides, so a snapshot works out again from
 *  its own inputs. A territory's computed figure is its own deals plus its children's effective figures (closed and pipeline are
 *  facts, commit and best case are calls); overlays never join the geography roll-up. */
export function fcRollup(ts: readonly Territory[], lines: readonly FcLine[], calls: readonly FcCall[], overrides: readonly FcOverride[], period: string): FcRow[] {
  const geo = ts.filter((t) => t.kind !== "overlay"), rows = new Map<string, FcRow>();
  const last = <T extends FcCall>(xs: readonly T[], code: string): T | undefined => xs.filter((x) => x.period === period && x.territory === code).at(-1);
  const work = (code: string): FcRow => {
    const known = rows.get(code); if (known) return known;
    const t = geo.find((x) => x.code === code)!, own = fcFigures(lines.filter((l) => l.territory === code)), computed = { ...own };
    for (const c of geo.filter((x) => x.parent === code)) {
      const r = work(c.code);
      computed.closed += r.computed.closed; computed.pipeline += r.computed.pipeline;
      computed.commit += r.effective.commit; computed.best_case += r.effective.best_case;
    }
    const s = last(calls, code), o = last(overrides, code);
    const submitted = s ? { commit: s.commit, best_case: s.best_case } : null, override = o ? { commit: o.commit, best_case: o.best_case } : null;
    const row: FcRow = { territory: code, parent: t.parent, depth: fcDepth(geo, code), own, computed, submitted, override,
      effective: override ?? submitted ?? { commit: computed.commit, best_case: computed.best_case } };
    rows.set(code, row); return row;
  };
  return geo.map((t) => work(t.code));
}

export class LiveForecast {
  models: TerritoryModel[] = []; sims: FcSim[] = []; moves: FcMove[] = []; plans: QuotaPlan[] = [];
  chosen = new Map<string, { category: string; by: string; at: string }>(); calls: FcCall[] = []; overrides: FcOverride[] = [];
  snapshots: FcSnapshot[] = []; log: FcEvent[] = [];
  quotaDoor: FcQuotaDoor | null = null;
  rates: FcRate[] = [];
  partnerDoor: FcPartnerDoor | null = null;
  private seq: Record<string, number> = {};
  constructor(public crm: LiveCRM, public deals: LiveDeals, public staff: FcStaff, public currency: string) {}
  today = (): string => this.crm.today();
  private next(p: string): string { this.seq[p] = (this.seq[p] ?? 0) + 1; return `${p}-${String(this.seq[p]).padStart(3, "0")}`; }
  private role(who: string): string { return this.crm.people.find((p) => p.id === who)?.role ?? ""; }
  private may(who: string, right: string): boolean { return ((FR.roles as Record<string, readonly string[]>)[this.role(who)] ?? []).includes(right); }
  private isPerson(p: string): boolean { return this.crm.people.some((x) => x.id === p); }
  private note(who: string, kind: string, ref: string, extra: Partial<FcEvent> = {}): void { this.log.push({ n: this.log.length + 1, at: this.today(), who, kind, ref, ...extra }); }

  // ---- territory models --------------------------------------------------------------------------------------------------------
  model = (id: string): TerritoryModel | undefined => this.models.find((m) => m.id === id);
  /** The model live on a day: the one whose dates hold that day. */
  modelOn(day: string): TerritoryModel | undefined { return this.models.find((m) => m.from !== null && m.from <= day && (m.to === null || day <= m.to)); }
  /** A new model in planning, a copy of the model live today when there is one. */
  newModel(name: string, who: string): FcRes {
    if (!this.may(who, "plan")) return { ok: false, why: "fc_why_role" };
    if (!name.trim()) return { ok: false, why: "fc_why_name" };
    const live = this.modelOn(this.today()), id = this.next("TM");
    const territories = live ? live.territories.map((t) => ({ ...t, accounts: [...t.accounts], countries: [...t.countries], industries: [...t.industries], members: [...t.members] })) : [];
    // An approved move of the live model is carried into the copy as a named account of its territory, so no reassignment is lost.
    if (live) for (const a of new Set(this.moves.filter((x) => x.model === live.id && x.state === "approved" && x.from <= this.today()).map((x) => x.account))) {
      const to = this.territoryOf(a);
      for (const t of territories) t.accounts = t.accounts.filter((x) => x !== a);
      territories.find((t) => t.code === to)?.accounts.push(a);
    }
    this.models.push({ id, name: name.trim(), state: "planning", territories, from: null, to: null, preparedBy: who, approvedBy: null });
    this.note(who, "model_new", id); return { ok: true, id };
  }
  /** Adds or replaces a territory of a model in planning: unique code, a real parent, no circle, at most the register's depth. */
  setTerritory(modelId: string, t: Territory, who: string): FcRes {
    const m = this.model(modelId);
    if (!m) return { ok: false, why: "fc_why_missing" };
    if (!this.may(who, "plan")) return { ok: false, why: "fc_why_role" };
    if (m.state !== "planning") return { ok: false, why: "fc_why_state" };
    const code = t.code.trim().toUpperCase();
    if (!fcCodeOk(code)) return { ok: false, why: "fc_why_code" };
    if (!t.name.trim()) return { ok: false, why: "fc_why_name" };
    if (!FC_KINDS.includes(t.kind)) return { ok: false, why: "fc_why_kind" };
    if (!this.isPerson(t.owner) || t.members.some((p) => !this.isPerson(p))) return { ok: false, why: "fc_why_person" };
    if (t.accounts.some((a) => !this.crm.account(a))) return { ok: false, why: "fc_why_account" };
    if (t.countries.some((c) => !/^[A-Z]{2}$/.test(c))) return { ok: false, why: "fc_why_country" };
    const others = m.territories.filter((x) => x.code !== code), parent = t.parent ? t.parent.trim().toUpperCase() : null;
    if (parent) {
      const p = others.find((x) => x.code === parent);
      if (!p) return { ok: false, why: "fc_why_parent" };
      if (p.kind === "overlay") return { ok: false, why: "fc_why_overlay_parent" };
      const trial = [...others, { ...t, code, parent }];
      if (fcSubtree(trial, code).includes(parent)) return { ok: false, why: "fc_why_circle" };
      if (fcDepth(trial, code) > FR.territories.max_depth - 1) return { ok: false, why: "fc_why_depth" };
    } else if (t.kind !== "overlay" && others.some((x) => !x.parent && x.kind !== "overlay")) return { ok: false, why: "fc_why_one_top" };
    if (t.kind === "overlay" && others.some((x) => x.parent === code)) return { ok: false, why: "fc_why_overlay_parent" };
    const row: Territory = { code, name: t.name.trim(), parent, kind: t.kind, accounts: [...new Set(t.accounts)], countries: [...new Set(t.countries)], industries: [...new Set(t.industries.map((x) => x.trim()).filter(Boolean))],
      owner: t.owner, members: [...new Set(t.members)] };
    const i = m.territories.findIndex((x) => x.code === code);
    if (i >= 0) m.territories[i] = row; else m.territories.push(row);
    this.note(who, "territory_set", `${m.id}/${code}`); return { ok: true, id: code };
  }
  /** The deepest territory of a model that takes an account: its own account list first, then country, then industry. */
  matchIn(m: TerritoryModel, a: Account): string | null {
    const geo = m.territories.filter((t) => t.kind !== "overlay");
    const deepest = (ts: Territory[]): string | null => ts.sort((x, y) => fcDepth(geo, y.code) - fcDepth(geo, x.code) || (x.code < y.code ? -1 : 1))[0]?.code ?? null;
    const named = geo.filter((t) => t.accounts.includes(a.id));
    if (named.length) return deepest(named);
    const fits = (t: Territory): boolean => (!t.countries.length || t.countries.includes(a.country)) && (!t.industries.length || t.industries.includes(a.industry));
    const byCountry = geo.filter((t) => t.countries.length && fits(t));
    if (byCountry.length) return deepest(byCountry);
    return deepest(geo.filter((t) => !t.accounts.length && !t.countries.length && fits(t)));
  }
  /** The overlays that also follow an account (never counted in the geography roll-up). */
  overlaysOf(accountId: string, day = this.today()): string[] {
    const m = this.modelOn(day), a = this.crm.account(accountId);
    if (!m || !a) return [];
    return m.territories.filter((t) => t.kind === "overlay" && (t.accounts.includes(a.id) || ((t.countries.length || t.industries.length) && (!t.countries.length || t.countries.includes(a.country)) && (!t.industries.length || t.industries.includes(a.industry))))).map((t) => t.code);
  }
  /** The territory of an account on a day: the model live that day, then the latest approved move of that model started by then. */
  territoryOf(accountId: string, day = this.today()): string | null {
    const m = this.modelOn(day), a = this.crm.account(accountId);
    if (!m || !a) return null;
    const mv = this.moves.filter((x) => x.model === m.id && x.account === accountId && x.state === "approved" && x.from <= day).sort((x, y) => (x.from < y.from ? -1 : x.from > y.from ? 1 : 0)).at(-1);
    return mv ? mv.to : this.matchIn(m, a);
  }
  private openFor(accountId: string): number { return this.deals.deals.filter((d) => d.account === accountId && d.stage !== "won" && d.stage !== "lost" && d.currency === this.currency).reduce((s, d) => s + d.amount, 0); }
  private simRows(m: TerritoryModel, day: string): FcSim["rows"] {
    return this.crm.liveAccounts().map((a) => ({ account: a.id, before: this.territoryOf(a.id, day), after: this.matchIn(m, a), open: this.openFor(a.id) })).filter((r) => r.before !== r.after);
  }
  /** What a model would change on a day, without changing anything: every account that would move and its open pipeline. */
  simulate(modelId: string, day: string, who: string): FcRes & { sim?: FcSim } {
    const m = this.model(modelId);
    if (!m) return { ok: false, why: "fc_why_missing" };
    if (!this.may(who, "plan")) return { ok: false, why: "fc_why_role" };
    if (m.state !== "planning") return { ok: false, why: "fc_why_state" };
    if (!fcDayOk(day)) return { ok: false, why: "fc_why_day" };
    if (!m.territories.some((t) => t.kind !== "overlay")) return { ok: false, why: "fc_why_empty" };
    const rows = this.simRows(m, day), sim: FcSim = { model: m.id, day, rows, fingerprint: fcFinger({ model: m.id, day, territories: m.territories, rows }) };
    this.sims = this.sims.filter((s) => s.model !== m.id); this.sims.push(sim);
    this.note(who, "model_simulated", m.id, { to: day }); return { ok: true, id: m.id, sim };
  }
  /** Puts a model live from a day: only on its current simulation, by an approver who did not prepare it; the model live before is
   *  archived the day before, keeping its dates; a later day than any live model's start. */
  activate(modelId: string, who: string): FcRes {
    const m = this.model(modelId);
    if (!m) return { ok: false, why: "fc_why_missing" };
    if (!this.may(who, "approve")) return { ok: false, why: "fc_why_role" };
    if (who === m.preparedBy) return { ok: false, why: "acl_why_own" };
    if (m.state !== "planning") return { ok: false, why: "fc_why_state" };
    const sim = this.sims.find((s) => s.model === m.id);
    if (!sim) return { ok: false, why: "fc_why_sim" };
    if (fcFinger({ model: m.id, day: sim.day, territories: m.territories, rows: this.simRows(m, sim.day) }) !== sim.fingerprint) return { ok: false, why: "fc_why_sim_stale" };
    const before = this.models.filter((x) => x.from !== null && (x.to === null || x.to >= sim.day));
    if (before.some((x) => x.from! >= sim.day)) return { ok: false, why: "fc_why_day_order" };
    for (const x of before) { x.to = fcDayBefore(sim.day); x.state = "archived"; this.note(who, "model_archived", x.id, { to: x.to }); }
    m.state = "active"; m.from = sim.day; m.approvedBy = who;
    this.note(who, "model_active", m.id, { to: sim.day }); return { ok: true, id: m.id };
  }

  // ---- controlled reassignment ---------------------------------------------------------------------------------------------------
  askMove(o: { account: string; to: string; from: string; reason: string }, who: string): FcRes {
    if (!this.may(who, "plan")) return { ok: false, why: "fc_why_role" };
    if (!this.crm.account(o.account)) return { ok: false, why: "fc_why_account" };
    if (!fcDayOk(o.from)) return { ok: false, why: "fc_why_day" };
    if (!FC_REASONS.includes(o.reason)) return { ok: false, why: "fc_why_reason" };
    const m = this.modelOn(o.from);
    if (!m) return { ok: false, why: "fc_why_no_model" };
    const t = m.territories.find((x) => x.code === o.to.trim().toUpperCase());
    if (!t || t.kind === "overlay") return { ok: false, why: "fc_why_territory" };
    if (this.territoryOf(o.account, o.from) === t.code) return { ok: false, why: "fc_why_same" };
    if (this.moves.some((x) => x.account === o.account && x.state === "waiting")) return { ok: false, why: "fc_why_waiting" };
    const id = this.next("MV");
    this.moves.push({ id, model: m.id, account: o.account, to: t.code, from: o.from, reason: o.reason, askedBy: who, state: "waiting", decidedBy: null, answer: "" });
    this.note(who, "move_asked", id, { from: this.territoryOf(o.account, o.from) ?? "", to: t.code, reason: o.reason }); return { ok: true, id };
  }
  decideMove(id: string, yes: boolean, answer: string, who: string): FcRes {
    const mv = this.moves.find((x) => x.id === id);
    if (!mv) return { ok: false, why: "fc_why_missing" };
    if (mv.state !== "waiting") return { ok: false, why: "fc_why_state" };
    if (who === mv.askedBy) return { ok: false, why: "acl_why_own" };
    if (!(FR.reassign.approve as readonly string[]).includes(this.role(who))) return { ok: false, why: "fc_why_role" };
    if (!yes && !answer.trim()) return { ok: false, why: "so_why_reason" };
    mv.state = yes ? "approved" : "refused"; mv.decidedBy = who; mv.answer = answer.trim();
    this.note(who, yes ? "move_approved" : "move_refused", id); return { ok: true, id };
  }

  // ---- quotas, capacity and coverage -------------------------------------------------------------------------------------------
  plan = (id: string): QuotaPlan | undefined => this.plans.find((p) => p.id === id);
  newPlan(period: string, scenario: string, who: string): FcRes {
    if (!this.may(who, "plan")) return { ok: false, why: "fc_why_role" };
    if (!fcQuarterOk(period)) return { ok: false, why: "fc_why_period" };
    if (!FC_SCENARIOS.includes(scenario)) return { ok: false, why: "fc_why_scenario" };
    const id = this.next("QP");
    this.plans.push({ id, period, scenario, state: "draft", targets: {}, people: [], preparedBy: who, approvedBy: null, handed: [] });
    this.note(who, "plan_new", id, { to: scenario }); return { ok: true, id };
  }
  private draft(id: string, who: string): QuotaPlan | string {
    const p = this.plan(id);
    if (!p) return "fc_why_missing";
    if (!this.may(who, "plan")) return "fc_why_role";
    return p.state === "draft" ? p : "fc_why_state";
  }
  /** The geography territories of the model live on the quarter's first day (overlays carry no target or quota). */
  geoTerritories(period: string): Territory[] { return (this.modelOn(fcQuarterStart(period))?.territories ?? []).filter((t) => t.kind !== "overlay"); }
  setTarget(id: string, territory: string, amount: number, who: string): FcRes {
    const p = this.draft(id, who);
    if (typeof p === "string") return { ok: false, why: p };
    if (!this.geoTerritories(p.period).some((t) => t.code === territory)) return { ok: false, why: "fc_why_territory" };
    if (!fcWhole(amount)) return { ok: false, why: "fc_why_amount" };
    p.targets[territory] = amount; return { ok: true, id };
  }
  setPerson(id: string, q: QuotaPerson, who: string): FcRes {
    const p = this.draft(id, who);
    if (typeof p === "string") return { ok: false, why: p };
    if (!this.staff.exists(q.person)) return { ok: false, why: "fc_why_person" };
    if (!this.geoTerritories(p.period).some((t) => t.code === q.territory)) return { ok: false, why: "fc_why_territory" };
    if (!fcWhole(q.full)) return { ok: false, why: "fc_why_amount" };
    p.people = p.people.filter((x) => x.person !== q.person); p.people.push({ ...q }); return { ok: true, id };
  }
  /** Each month's share of the full quota by month of tenure: the month someone joins is their first month; before it, nothing. */
  rampShares(person: string, period: string): number[] {
    const j = this.staff.joined(person), first = fcMonthNo(fcQuarterStart(period)), ramp = FR.quotas.ramp_bp as readonly number[];
    return [0, 1, 2].map((k) => { if (!j) return 0; const n = first + k - fcMonthNo(j) + 1; return n <= 0 ? 0 : n <= ramp.length ? ramp[n - 1]! : 10000; });
  }
  /** A person's quota for the quarter: the full quarterly quota times the sum of the three monthly shares, over three, rounded once. */
  ramped(person: string, full: number, period: string): number { return mulDiv(full, this.rampShares(person, period).reduce((a, b) => a + b, 0), 30000); }
  /** Per territory: target, capacity (ramped quotas of the people in it and below), the gap and how much of the target is covered;
   *  pipeline coverage is the open pipeline due in the quarter over what is left to win. */
  planView(id: string): { territory: string; depth: number; target: number; capacity: number; gap: number; coverBp: number; open: number; closed: number; pipelineBp: number }[] {
    const p = this.plan(id);
    if (!p) return [];
    const geo = this.geoTerritories(p.period), lines = this.lines(p.period, fcQuarterStart(p.period)).lines;
    return geo.map((t) => {
      const under = fcSubtree(geo, t.code), target = p.targets[t.code] ?? 0;
      const capacity = p.people.filter((x) => under.includes(x.territory)).reduce((s, x) => s + this.ramped(x.person, x.full, p.period), 0);
      const mine = lines.filter((l) => under.includes(l.territory)), f = fcFigures(mine), open = f.pipeline - f.closed, left = Math.max(0, target - f.closed);
      return { territory: t.code, depth: fcDepth(geo, t.code), target, capacity, gap: target - capacity, coverBp: target ? mulDiv(capacity, 10000, target) : 0, open, closed: f.closed, pipelineBp: left ? mulDiv(open, 10000, left) : 0 };
    });
  }
  /** Every scenario of a quarter side by side: total target and capacity, and the latest plan of each. */
  compare(period: string): { scenario: string; plan: string; state: string; target: number; capacity: number }[] {
    return FC_SCENARIOS.flatMap((s) => {
      const p = this.plans.filter((x) => x.period === period && x.scenario === s).at(-1);
      if (!p) return [];
      const top = this.planView(p.id).find((r) => r.depth === 0);
      return [{ scenario: s, plan: p.id, state: p.state, target: top?.target ?? 0, capacity: p.people.reduce((a, x) => a + this.ramped(x.person, x.full, period), 0) }];
    });
  }
  /** Approves a plan: by someone who did not prepare it; the plan approved before for the quarter is replaced; each person's ramped
   *  quota is handed to the commission quotas once (what the door refuses is kept with its reason). */
  approvePlan(id: string, who: string): FcRes {
    const p = this.plan(id);
    if (!p) return { ok: false, why: "fc_why_missing" };
    if (!this.may(who, "approve")) return { ok: false, why: "fc_why_role" };
    if (who === p.preparedBy) return { ok: false, why: "acl_why_own" };
    if (p.state !== "draft") return { ok: false, why: "fc_why_state" };
    if (!p.people.length) return { ok: false, why: "fc_why_empty" };
    for (const x of this.plans) if (x.period === p.period && x.state === "approved") { x.state = "replaced"; this.note(who, "plan_replaced", x.id); }
    p.state = "approved"; p.approvedBy = who;
    if (this.quotaDoor) for (const x of p.people) { const amount = this.ramped(x.person, x.full, p.period), r = this.quotaDoor.set(x.person, p.period, amount, who); p.handed.push({ person: x.person, amount, ok: r.ok, why: r.why ?? "" }); }
    this.note(who, "plan_approved", id); return { ok: true, id };
  }
  /** The approved quota of a person for a quarter. */
  quotaOf(person: string, period: string): number {
    const p = this.plans.find((x) => x.period === period && x.state === "approved"), q = p?.people.find((x) => x.person === person);
    return p && q ? this.ramped(person, q.full, period) : 0;
  }

  // ---- the forecast ------------------------------------------------------------------------------------------------------------
  /** The rep chooses a category for an open deal they own or work on; won and lost deals are always closed and omitted. */
  setCategory(dealN: number, category: string, who: string): FcRes {
    const d = this.deals.deal(dealN);
    if (!d) return { ok: false, why: "fc_why_missing" };
    if (!d.team.some((m) => m.who === who) && d.owner !== who) return { ok: false, why: "fc_why_role" };
    if (d.stage === "won" || d.stage === "lost") return { ok: false, why: "fc_why_closed" };
    if (!FC_OPEN_CATEGORIES.includes(category)) return { ok: false, why: "fc_why_category" };
    const was = fcCategory(d.stage, this.chosen.get(d.id)?.category);
    this.chosen.set(d.id, { category, by: who, at: this.today() });
    this.note(who, "category", d.id, { from: was, to: category }); return { ok: true, id: d.id };
  }
  categoryOf = (d: Deal): string => fcCategory(d.stage, this.chosen.get(d.id)?.category);
  /** Every deal closing in the quarter, in the territory of its account on the day; deals in another currency are listed apart. */
  lines(period: string, day = this.today()): { lines: FcLine[]; other: FcLine[] } {
    const all = this.deals.deals.filter((d) => fcQuarterOf(d.close) === period).map((d): FcLine => ({ deal: d.id, n: d.n, name: d.name, account: d.account, territory: this.territoryOf(d.account, day) ?? "",
      owner: d.owner, stage: d.stage, category: this.categoryOf(d), amount: d.amount, currency: d.currency, close: d.close }));
    const lines: FcLine[] = [], other: FcLine[] = [];
    for (const l of all) {
      if (l.currency === this.currency) { lines.push(l); continue; }
      const j = this.joined(l.amount, l.currency, day);
      if (j) lines.push({ ...l, amount: j.amount, currency: this.currency, orig: { amount: l.amount, currency: l.currency, num: j.rate.num, den: j.rate.den, from: j.rate.from, source: j.rate.source } });
      else other.push(l);
    }
    return { lines, other };
  }
  // ---- the organisation's dated rates ---------------------------------------------------------------------------------------------
  /** The rate for a currency on a day: the latest one typed from that day or before; none means the deal stays apart. */
  rateOn(currency: string, day: string): FcRate | null {
    return this.rates.filter((r) => r.currency === currency && r.from <= day).sort((a, b) => (a.from < b.from ? 1 : -1))[0] ?? null;
  }
  /** An amount in another currency in the forecast currency at the rate of the day, rounded once; null without a usable rate. */
  joined(amount: number, currency: string, day: string): { amount: number; rate: FcRate } | null {
    const r = this.rateOn(currency, day); if (!r) return null;
    const v = convert(amount, currency, this.currency, { num: r.num, den: r.den, source: r.source, date: r.from });
    return v === null ? null : { amount: v, rate: r };
  }
  /** An owner or manager types the organisation's own rate for a currency from a day, with its source; a typed rate is never changed
   *  (a later day takes over), so every forecast and snapshot can be worked again. */
  setRate(o: { currency: string; from: string; num: number; den: number; source: string }, who: string): FcRes {
    if (!this.may(who, "rates")) return { ok: false, why: "fc_why_role" };
    const cur = o.currency.trim().toUpperCase(), lim = 10 ** FR.rates.max_digits;
    if (glDecimals(cur) === null || cur === this.currency) return { ok: false, why: "fc_why_currency" };
    if (!glDayOk(o.from)) return { ok: false, why: "fc_why_day" };
    if (![o.num, o.den].every((x) => Number.isInteger(x) && x > 0 && x < lim)) return { ok: false, why: "fc_why_rate" };
    if (!(FR.rates.sources as readonly string[]).includes(o.source)) return { ok: false, why: "fc_why_source" };
    if (this.rates.some((r) => r.currency === cur && r.from === o.from)) return { ok: false, why: "fc_why_rate_twice" };
    this.rates.push({ currency: cur, from: o.from, num: o.num, den: o.den, source: o.source, by: who, at: this.today() });
    this.note(who, "rate", cur, { to: `${o.num}/${o.den} ${o.from}` }); return { ok: true, id: cur };
  }

  // ---- an estimate from history -------------------------------------------------------------------------------------------------
  /** The furthest open stage a deal reached: its opening stage and every stage it moved to (a won deal reached every stage). */
  private reachedIndex(d: Deal, open: readonly string[]): number {
    if (d.stage === "won") return open.length - 1;
    let top = -1;
    for (const h of d.history) for (const st of [h.from, h.to]) { const i = st ? open.indexOf(st) : -1; if (i > top) top = i; }
    return Math.max(top, 0);
  }
  /** An estimate of the quarter from history, always labelled an estimate and never a call: for each open stage, the open amount
   *  (forecast currency, dated rates included) times the share of deals closed in the window that reached that stage and were won,
   *  shown only from min_history such deals and rounded once per stage. */
  estimate(period: string, day = this.today()): { rows: FcEstimateRow[]; estimated: number; notEstimated: number; history: number } {
    const open = Object.keys(FR.forecast.by_stage).filter((st) => st !== "won" && st !== "lost");
    const start = (() => { const d = new Date(`${day}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - FR.predict.window_months); return d.toISOString().slice(0, 10); })();
    const closed = this.deals.deals.filter((d) => (d.stage === "won" || d.stage === "lost") && d.close <= day && d.close > start);
    const lines = this.lines(period, day).lines.filter((l) => l.stage !== "won" && l.stage !== "lost");
    const rows = open.map((stage, i): FcEstimateRow => {
      const amount = lines.filter((l) => l.stage === stage).reduce((a, l) => a + l.amount, 0);
      const reached = closed.filter((d) => this.reachedIndex(d, open) >= i), won = reached.filter((d) => d.stage === "won").length;
      const ok = reached.length >= FR.predict.min_history;
      return { stage, open: amount, reached: reached.length, won, rateBp: ok ? mulDiv(won, 10000, reached.length) : null, estimate: ok ? mulDiv(amount, won, reached.length) : null };
    });
    return { rows, estimated: rows.reduce((a, r) => a + (r.estimate ?? 0), 0), notEstimated: rows.filter((r) => r.estimate === null).reduce((a, r) => a + r.open, 0), history: closed.length };
  }

  // ---- partner deals ---------------------------------------------------------------------------------------------------------------
  /** The quarter's figures by partner beside the direct deals; they add up to the same totals as the whole forecast. */
  partnerFigures(period: string, day = this.today()): { rows: { partner: string; name: string; figures: Record<FcFigure, number> }[]; total: Record<FcFigure, number> } {
    const { lines } = this.lines(period, day), by = new Map<string, { name: string; lines: FcLine[] }>();
    for (const l of lines) {
      const p = this.partnerDoor?.partnerOf(l.n) ?? null, key = p?.id ?? FR.partners.direct;
      const g = by.get(key) ?? { name: p?.name ?? "", lines: [] }; g.lines.push(l); by.set(key, g);
    }
    const rows = [...by.entries()].map(([partner, g]) => ({ partner, name: g.name, figures: fcFigures(g.lines) }))
      .sort((a, b) => (a.partner === FR.partners.direct ? 1 : b.partner === FR.partners.direct ? -1 : a.name.localeCompare(b.name)));
    return { rows, total: fcFigures(lines) };
  }
  rollup(period: string, day = this.today()): FcRow[] {
    const m = this.modelOn(day);
    return m ? fcRollup(m.territories, this.lines(period, day).lines, this.calls, this.overrides, period) : [];
  }
  private territoryNow(code: string): Territory | undefined { return this.modelOn(this.today())?.territories.find((t) => t.code === code); }
  /** The territory's owner submits the call: commit and best case, best case never below commit. */
  submit(period: string, territory: string, call: { commit: number; best_case: number }, who: string): FcRes {
    const t = this.territoryNow(territory);
    if (!t || t.kind === "overlay") return { ok: false, why: "fc_why_territory" };
    if (t.owner !== who) return { ok: false, why: "fc_why_not_owner" };
    if (!fcQuarterOk(period)) return { ok: false, why: "fc_why_period" };
    if (!fcWhole(call.commit) || !fcWhole(call.best_case)) return { ok: false, why: "fc_why_amount" };
    if (call.best_case < call.commit) return { ok: false, why: "fc_why_best_below" };
    this.calls.push({ period, territory: t.code, commit: call.commit, best_case: call.best_case, by: who, at: this.today() });
    this.note(who, "call", t.code, { to: `${call.commit}/${call.best_case}` }); return { ok: true, id: t.code };
  }
  /** Someone above changes a territory's figure: the owner of a territory higher in the tree, or the business owner; never on their own
   *  territory; a reason always; the figure it replaced is kept with who and when. */
  override(period: string, territory: string, call: { commit: number; best_case: number }, reason: string, who: string): FcRes {
    const m = this.modelOn(this.today()), t = this.territoryNow(territory);
    if (!m || !t || t.kind === "overlay") return { ok: false, why: "fc_why_territory" };
    const above: string[] = []; for (let p = t.parent; p; p = m.territories.find((x) => x.code === p)?.parent ?? null) above.push(m.territories.find((x) => x.code === p)!.owner);
    if (!(this.role(who) === "owner" || above.includes(who)) || !this.may(who, "override")) return { ok: false, why: "fc_why_not_above" };
    if (t.owner === who) return { ok: false, why: "acl_why_own" };
    if (!reason.trim()) return { ok: false, why: "so_why_reason" };
    if (!fcWhole(call.commit) || !fcWhole(call.best_case)) return { ok: false, why: "fc_why_amount" };
    if (call.best_case < call.commit) return { ok: false, why: "fc_why_best_below" };
    const was = this.rollup(period).find((r) => r.territory === t.code)!.effective;
    this.overrides.push({ period, territory: t.code, commit: call.commit, best_case: call.best_case, by: who, at: this.today(), reason: reason.trim(), was: { ...was } });
    this.note(who, "override", t.code, { from: `${was.commit}/${was.best_case}`, to: `${call.commit}/${call.best_case}`, reason: reason.trim() }); return { ok: true, id: t.code };
  }
  /** Freezes the quarter's forecast: every deal line, call, override and territory as they are now, with their figures and fingerprint. */
  snapshot(period: string, who: string): FcRes {
    if (!this.may(who, "plan")) return { ok: false, why: "fc_why_role" };
    const day = this.today(), m = this.modelOn(day);
    if (!m) return { ok: false, why: "fc_why_no_model" };
    const { lines, other } = this.lines(period, day), calls = this.calls.filter((c) => c.period === period), overrides = this.overrides.filter((c) => c.period === period);
    const territories = m.territories.map((t) => ({ ...t })), rows = fcRollup(territories, lines, calls, overrides, period), id = this.next("FS");
    const snap: FcSnapshot = { id, period, day, by: who, currency: this.currency, territories, lines, calls: calls.map((c) => ({ ...c })), overrides: overrides.map((o) => ({ ...o, was: { ...o.was } })), rows, other,
      fingerprint: fcFinger({ period, day, currency: this.currency, territories, lines, calls, overrides, rows }) };
    this.snapshots.push(fcFreeze(snap)); this.note(who, "snapshot", id); return { ok: true, id };
  }
  /** Works a snapshot out again from its own frozen lines: the same figures and the same fingerprint, or the difference. */
  recheck(id: string): { same: boolean; fingerprint: string } {
    const s = this.snapshots.find((x) => x.id === id);
    if (!s) return { same: false, fingerprint: "" };
    const rows = fcRollup(s.territories, s.lines, s.calls, s.overrides, s.period);
    const fingerprint = fcFinger({ period: s.period, day: s.day, currency: s.currency, territories: s.territories, lines: s.lines, calls: s.calls, overrides: s.overrides, rows });
    return { same: fingerprint === s.fingerprint && JSON.stringify(rows) === JSON.stringify(s.rows), fingerprint };
  }
  /** How close a snapshot's commit call came to what was won in each territory (in the territories of the snapshot day). */
  accuracy(id: string): { territory: string; call: number; won: number; diff: number; accuracyBp: number }[] {
    const s = this.snapshots.find((x) => x.id === id);
    if (!s) return [];
    const geo = s.territories.filter((t) => t.kind !== "overlay");
    const won = this.deals.deals.filter((d) => d.stage === "won" && fcQuarterOf(d.close) === s.period)
      .map((d) => ({ account: d.account, amount: d.currency === s.currency ? d.amount : this.joined(d.amount, d.currency, s.day)?.amount ?? null }))
      .filter((d): d is { account: string; amount: number } => d.amount !== null);
    return s.rows.map((r) => {
      const under = fcSubtree(geo, r.territory), w = won.filter((d) => under.includes(this.territoryOf(d.account, s.day) ?? "")).reduce((a, d) => a + d.amount, 0), diff = r.effective.commit - w;
      return { territory: r.territory, call: r.effective.commit, won: w, diff, accuracyBp: w ? Math.max(0, 10000 - mulDiv(Math.abs(diff), 10000, w)) : (r.effective.commit ? 0 : 10000) };
    });
  }
  /** Overlay figures, shown apart and never added to the geography roll-up. */
  overlayFigures(period: string, day = this.today()): { territory: string; figures: Record<FcFigure, number> }[] {
    const m = this.modelOn(day), { lines } = this.lines(period, day);
    return (m?.territories ?? []).filter((t) => t.kind === "overlay").map((t) => ({ territory: t.code, figures: fcFigures(lines.filter((l) => this.overlaysOf(l.account, day).includes(t.code))) }));
  }

  // ---- who sees what ---------------------------------------------------------------------------------------------------------------
  /** The owner sees every territory; anyone else the territories they own or belong to and everything below them. */
  visible(who: string, day = this.today()): string[] {
    const m = this.modelOn(day);
    if (!m) return [];
    if (this.may(who, "see_all")) return m.territories.map((t) => t.code);
    const mine = m.territories.filter((t) => t.owner === who || t.members.includes(who)).map((t) => t.code);
    return [...new Set(mine.flatMap((c) => fcSubtree(m.territories, c)))];
  }

  // ---- doors -------------------------------------------------------------------------------------------------------------------
  /** What LynkStat shows: frozen copies of the roll-up a person may see, with the quota of each territory's people. */
  statRows(period: string, who: string): readonly Readonly<FcRow & { quota: number }>[] {
    const seen = this.visible(who), plan = this.plans.find((x) => x.period === period && x.state === "approved"), m = this.modelOn(this.today());
    const quota = (code: string): number => { if (!plan || !m) return 0; const under = fcSubtree(m.territories, code); return plan.people.filter((x) => under.includes(x.territory)).reduce((s, x) => s + this.ramped(x.person, x.full, period), 0); };
    return fcFreeze(this.rollup(period).filter((r) => seen.includes(r.territory)).map((r) => ({ ...r, quota: quota(r.territory) })));
  }
  /** What LynkHR shows: frozen copies of each person's ramp and quota in the approved plan of a quarter. */
  rampRows(period: string): readonly Readonly<{ person: string; territory: string; joined: string; shares: number[]; full: number; quota: number }>[] {
    const p = this.plans.find((x) => x.period === period && x.state === "approved");
    return fcFreeze((p?.people ?? []).map((x) => ({ person: x.person, territory: x.territory, joined: this.staff.joined(x.person) ?? "", shares: this.rampShares(x.person, period), full: x.full, quota: this.ramped(x.person, x.full, period) })));
  }
}
