/** LynkStat's executive reporting (enterprise step 9, Johnny's STA-01; requirement ANL-001 and LynkStat's door to GL-016; rules in
 *  catalog/board.v1.json, read through ts/src/board.generated.ts). A board pack holds pipeline, revenue, margin, cash, headcount,
 *  service, health and renewals, each figure with its definition, read from the service that owns it at the moment the pack is
 *  prepared (never a copy). Every figure reconciles to its source: it is read from the records and again through the source's own
 *  report, both are kept side by side with any difference, and the parts of a breakdown add up to its total, hidden groups included.
 *  A figure with no joined service is typed by an owner or manager with its evidence and marked typed. Any breakdown of people hides
 *  every group below 5, and the next smallest too when only one is hidden. A pack is prepared, approved by someone who did not
 *  prepare it, and issued; an issued pack never changes and keeps its parameters and the fingerprint of its figures, so running it
 *  again shows whether anything changed since. Own measures are formulas of the pack's figures; questions are answered only from the
 *  pack. The services are doors handed in (bdBooksDoor, bdCrmDoor, bdHrDoor, bdServiceDoor, bdSuccessDoor); this engine brings in
 *  none of them as running code. Money is whole minor units; days are YYYY-MM-DD; a period is a month YYYY-MM. */
import { BOARD_PACK } from "./board.generated.js";
import { mulDiv } from "./books.js";
import { formulaNames, formulaValue } from "./stats.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import type { LiveBooks } from "./acclive.js";
import type { ReportFigures, ReportParams } from "./glreport.js";
import type { LiveDeals } from "./deallive.js";
import type { LiveWorkforce } from "./workforcelive.js";
import type { LiveService } from "./servicelive.js";
import type { LiveSuccess } from "./successlive.js";

const BD = BOARD_PACK;
export type BdMetric = keyof typeof BD.metrics;
export type BdSection = typeof BD.sections[number];
export type BdSource = typeof BD.sources[number];
export type BdUnit = typeof BD.units[number];
export type BdState = typeof BD.pack.states[number];
export type BdCompare = typeof BD.compare[number];
interface MetricDef { section: BdSection; unit: BdUnit; kind: "flow" | "snapshot"; source: Exclude<BdSource, "typed">; check: string; breakdown?: string; people?: boolean; estimate?: boolean }
export const BD_METRIC: Record<BdMetric, MetricDef> = BD.metrics as unknown as Record<BdMetric, MetricDef>;
export const BD_METRICS = Object.keys(BD.metrics) as BdMetric[];
export const BD_SECTIONS = BD.sections as readonly BdSection[];
export const BD_COMPARE = BD.compare as readonly BdCompare[];
export const BD_STATES = BD.pack.states as readonly BdState[];
export const BD_MIN_GROUP: number = BD.privacy.min_group;

export interface BdRes { ok: boolean; why?: string; id?: string; value?: number }
/** One part of a breakdown; a hidden group keeps its value in the engine only for the parts check, never on screen. */
export interface BdRow { group: string; value: number | null; hidden?: boolean }
/** One reading of a source: the figure from its records, the same figure through the source's own report (null when the source has
 *  none), the parts with the total they must add up to, and amounts kept in another currency, never converted. */
export interface BdReading { value: number | null; check: number | null; rows: { group: string; value: number }[]; whole: number | null; other: { currency: string; value: number }[] }
export interface BdDoor { source: Exclude<BdSource, "typed">; currency?: string; read(metric: BdMetric, from: string, to: string, currency: string): BdReading | null }
export interface BdTyped { metric: BdMetric; period: string; value: number; evidence: string; by: string; at: string; replaced: boolean }
export interface BdMeasure { name: string; formula: string; unit: BdUnit; by: string; at: string }
export interface BdFigure {
  metric: BdMetric; source: BdSource; value: number | null; check: number | null; agrees: boolean; diff: number | null;
  /** No joined service and nothing typed: the pack cannot be submitted (a figure that is nothing, such as a margin with no revenue, is not missing). */
  missing: boolean;
  rows: BdRow[]; parts: number | null; whole: number | null; other: { currency: string; value: number }[];
  compare: number | null; typed: { by: string; evidence: string } | null; estimate: boolean; readAt: string;
}
export interface BdPack {
  id: string; period: string; from: string; to: string; compare: BdCompare; currency: string; sections: BdSection[];
  state: BdState; preparedBy: string; preparedAt: string; approvedBy: string | null; issuedAt: string | null; hash: string | null;
  figures: BdFigure[]; measures: { name: string; formula: string; unit: BdUnit; value: number | null }[];
  history: { state: BdState; by: string; at: string; reason?: string }[];
}
export interface BdLog { n: number; at: string; who: string; what: string; ref: string; ok: boolean }
export type BdChartKind = typeof BD.charts.kinds[number];
export interface BdLayout { name: string; items: { metric: BdMetric; kind: BdChartKind }[]; by: string; at: string }
export interface BdPoint { period: string; value: number | null; pack: string; typed: boolean; estimate: boolean }
export interface BdSchedule { id: string; day: number; currency: string; to: string[]; by: string; at: string; active: boolean }
export type BdDeliveryState = typeof BD.schedule.states[number];
export interface BdDelivery { id: string; schedule: string; period: string; pack: string | null; to: string; state: BdDeliveryState | "waiting"; at: string; message: string }
export interface BdAnswer { ok: boolean; why?: string; metric?: string; period?: string; value?: number | null; compare?: number | null; change?: number | null; unit?: BdUnit; source?: BdSource; estimate?: boolean; typed?: boolean; holds?: string[] }

// ---- days and months ---------------------------------------------------------------------------------------------------------------
const BD_DAY = 864e5;
export const bdMonthOk = (m: string): boolean => /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
const dayNo = (d: string): number => Math.floor(Date.parse(`${d}T00:00:00Z`) / BD_DAY);
const dayOf = (n: number): string => new Date(n * BD_DAY).toISOString().slice(0, 10);
export const bdMonthEnd = (m: string): string => { const [y, mo] = m.split("-").map(Number) as [number, number]; return `${m}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, "0")}`; };
export const bdMonthBefore = (m: string): string => { const [y, mo] = m.split("-").map(Number) as [number, number]; return mo === 1 ? `${String(y - 1).padStart(4, "0")}-12` : `${String(y).padStart(4, "0")}-${String(mo - 1).padStart(2, "0")}`; };
export const bdComparePeriod = (m: string, how: BdCompare): string => how === "previous_period" ? bdMonthBefore(m) : `${String(Number(m.slice(0, 4)) - 1).padStart(4, "0")}-${m.slice(5)}`;
const bdWhole = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n);

/** A breakdown of people with every group below the minimum hidden, and the next smallest too when only one is hidden. */
export function bdHideSmall(rows: readonly { group: string; value: number }[], min = BD_MIN_GROUP): BdRow[] {
  const out: BdRow[] = rows.map((r) => ({ group: r.group, value: r.value, ...(r.value < min ? { hidden: true } : {}) }));
  if (out.filter((r) => r.hidden).length === 1) {
    const next = out.filter((r) => !r.hidden).sort((a, b) => (a.value ?? 0) - (b.value ?? 0) || a.group.localeCompare(b.group))[0];
    if (next) next.hidden = true;
  }
  return out;
}
/** A board figure from its reading: agreement with the source's report and with its parts, hidden groups masked. */
function figureOf(metric: BdMetric, src: BdSource, r: BdReading | null, at: string): BdFigure {
  const def = BD_METRIC[metric];
  const masked: BdRow[] = def.people ? bdHideSmall(r?.rows ?? []) : (r?.rows ?? []).map((x) => ({ ...x }));
  const parts = r && r.rows.length ? r.rows.reduce((s, x) => s + x.value, 0) : null;
  const diff = r && r.value !== null && r.check !== null ? r.value - r.check : null;
  const agrees = !!r && (r.value === null ? r.check === null : r.check === null || diff === 0) && (r.whole === null || parts === null || parts === r.whole);
  return { metric, source: src, value: r?.value ?? null, check: r?.check ?? null, agrees, diff, missing: !r, rows: masked.map((x) => (x.hidden ? { group: x.group, value: null, hidden: true } : x)),
    parts, whole: r?.whole ?? null, other: r?.other ?? [], compare: null, typed: null, estimate: !!def.estimate, readAt: at };
}

export class LiveBoard {
  doors: Partial<Record<Exclude<BdSource, "typed">, BdDoor>> = {};
  typed: BdTyped[] = []; measures: BdMeasure[] = []; packs: BdPack[] = []; log: BdLog[] = [];
  layouts: BdLayout[] = []; schedules: BdSchedule[] = []; deliveries: BdDelivery[] = [];
  private seq = 0; private sseq = 0; private dseq = 0;
  constructor(public people: readonly { id: string; role: string }[], public now: () => string = () => new Date().toISOString().slice(0, 19) + "Z") {}
  join(door: BdDoor): void { this.doors[door.source] = door; }
  private role(who: string): string { return this.people.find((p) => p.id === who)?.role ?? ""; }
  private may(who: string, roles: readonly string[]): boolean { return roles.includes(this.role(who)); }
  private note(who: string, what: string, ref: string, ok: boolean): void { this.log.push({ n: this.log.length + 1, at: this.now(), who, what, ref, ok }); }
  pack(id: string): BdPack | undefined { return this.packs.find((p) => p.id === id); }

  // ---- typed figures (LynkStat on its own) -------------------------------------------------------------------------------------
  /** An owner or manager types a figure no joined service gives, with its evidence; a newer one replaces it and the older is kept. */
  typeFigure(o: { metric: string; period: string; value: number; evidence: string }, by: string): BdRes {
    if (!this.may(by, BD.pack.prepare)) return { ok: false, why: "bd_why_role" };
    if (!(BD_METRICS as string[]).includes(o.metric)) return { ok: false, why: "bd_why_metric" };
    if (!bdMonthOk(o.period)) return { ok: false, why: "bd_why_period" };
    if (!bdWhole(o.value) || (BD_METRIC[o.metric as BdMetric].unit !== "money" && o.value < 0)) return { ok: false, why: "bd_why_value" };
    if (!o.evidence.trim()) return { ok: false, why: "bd_why_evidence" };
    for (const t of this.typed) if (t.metric === o.metric && t.period === o.period) t.replaced = true;
    this.typed.push({ metric: o.metric as BdMetric, period: o.period, value: o.value, evidence: o.evidence.trim(), by, at: this.now(), replaced: false });
    return { ok: true };
  }
  typedFor(metric: BdMetric, period: string): BdTyped | undefined { return this.typed.find((t) => t.metric === metric && t.period === period && !t.replaced); }

  // ---- own measures --------------------------------------------------------------------------------------------------------------
  addMeasure(o: { name: string; formula: string; unit: string }, by: string): BdRes {
    if (!this.may(by, BD.model.add)) return { ok: false, why: "bd_why_role" };
    const name = o.name.trim();
    if (!name || this.measures.some((m) => m.name === name) || (BD_METRICS as string[]).includes(name)) return { ok: false, why: "bd_why_name" };
    if (!(BD.units as readonly string[]).includes(o.unit)) return { ok: false, why: "bd_why_unit" };
    if (this.measures.length >= BD.model.max_measures) return { ok: false, why: "bd_why_measures" };
    try { formulaNames(BD_METRICS, BD.model.max_terms, o.formula); } catch { return { ok: false, why: "bd_why_formula" }; }
    this.measures.push({ name, formula: o.formula.trim(), unit: o.unit as BdUnit, by, at: this.now() });
    return { ok: true };
  }
  removeMeasure(name: string, by: string): BdRes {
    if (!this.may(by, BD.model.add)) return { ok: false, why: "bd_why_role" };
    const i = this.measures.findIndex((m) => m.name === name); if (i < 0) return { ok: false, why: "bd_why_name" };
    this.measures.splice(i, 1); return { ok: true };
  }
  /** A measure's value on a pack's figures: nothing when a figure it needs is missing, on division by zero or when too large. */
  measureValue(formula: string, figures: readonly BdFigure[]): number | null {
    const names = formulaNames(BD_METRICS, BD.model.max_terms, formula), f: Record<string, number> = {};
    for (const n of names) { const v = figures.find((x) => x.metric === n)?.value; if (v === null || v === undefined) return null; f[n] = v; }
    return formulaValue(BD_METRICS, BD.model.max_terms, formula, f);
  }

  // ---- reading the sources ---------------------------------------------------------------------------------------------------------
  /** One figure for a month: from its joined service, else a typed figure, else missing. */
  read(metric: BdMetric, period: string, currency: string): BdFigure {
    const def = BD_METRIC[metric], door = this.doors[def.source], at = this.now();
    if (door) return figureOf(metric, def.source, door.read(metric, `${period}-01`, bdMonthEnd(period), currency), at);
    const t = this.typedFor(metric, period);
    if (!t) return figureOf(metric, def.source, null, at);
    return { ...figureOf(metric, "typed", { value: t.value, check: null, rows: [], whole: null, other: [] }, at), typed: { by: t.by, evidence: t.evidence } };
  }
  private figures(p: Pick<BdPack, "period" | "compare" | "currency" | "sections">): BdFigure[] {
    const was = bdComparePeriod(p.period, p.compare);
    const earlier = this.packs.filter((x) => x.state === "issued" && x.period === was && x.currency === p.currency).at(-1);
    return BD_METRICS.filter((m) => p.sections.includes(BD_METRIC[m].section)).map((m) => {
      const f = this.read(m, p.period, p.currency), def = BD_METRIC[m];
      // a flow from the books is worked out again for the earlier month; anything else comes from the pack issued for it
      const fromBooks = def.kind === "flow" && f.source === "lynkacc" ? this.read(m, was, p.currency).value : null;
      return { ...f, compare: fromBooks ?? earlier?.figures.find((x) => x.metric === m)?.value ?? null };
    });
  }
  private measuresFor(figures: readonly BdFigure[]): BdPack["measures"] { return this.measures.map((m) => ({ name: m.name, formula: m.formula, unit: m.unit, value: this.measureValue(m.formula, figures) })); }

  // ---- the pack ---------------------------------------------------------------------------------------------------------------------
  prepare(o: { period: string; compare: string; currency: string; sections?: readonly string[] }, by: string): BdRes {
    if (!this.may(by, BD.pack.prepare)) { this.note(by, "prepare", o.period, false); return { ok: false, why: "bd_why_role" }; }
    if (!bdMonthOk(o.period)) return { ok: false, why: "bd_why_period" };
    if (!(BD.compare as readonly string[]).includes(o.compare)) return { ok: false, why: "bd_why_compare" };
    if (!/^[A-Z]{3}$/.test(o.currency)) return { ok: false, why: "bd_why_currency" };
    const sections = (o.sections?.length ? o.sections : BD_SECTIONS).filter((s): s is BdSection => (BD_SECTIONS as readonly string[]).includes(s));
    if (!sections.length) return { ok: false, why: "bd_why_sections" };
    const base = { period: o.period, compare: o.compare as BdCompare, currency: o.currency, sections };
    const figures = this.figures(base), id = `BP${++this.seq}`, at = this.now();
    this.packs.push({ id, ...base, from: `${o.period}-01`, to: bdMonthEnd(o.period), state: "draft", preparedBy: by, preparedAt: at, approvedBy: null, issuedAt: null, hash: null,
      figures, measures: this.measuresFor(figures), history: [{ state: "draft", by, at }] });
    if (this.packs.length > BD.pack.keep) { const old = this.packs.findIndex((p) => p.state !== "issued"); if (old >= 0 && old < this.packs.length - 1) this.packs.splice(old, 1); }
    this.note(by, "prepare", id, true); return { ok: true, id };
  }
  /** Reads every figure again, only while the pack is a draft and only by the person who prepared it. */
  refresh(id: string, by: string): BdRes {
    const p = this.pack(id); if (!p || p.state !== "draft") return { ok: false, why: "bd_why_state" };
    if (p.preparedBy !== by) return { ok: false, why: "bd_why_preparer" };
    p.figures = this.figures(p); p.measures = this.measuresFor(p.figures); p.preparedAt = this.now(); this.note(by, "refresh", id, true); return { ok: true };
  }
  private move(p: BdPack, to: BdState, by: string, reason?: string): void { p.state = to; p.history.push({ state: to, by, at: this.now(), ...(reason ? { reason } : {}) }); }
  submit(id: string, by: string): BdRes {
    const p = this.pack(id); if (!p || p.state !== "draft") return { ok: false, why: "bd_why_state" };
    if (p.preparedBy !== by) return { ok: false, why: "bd_why_preparer" };
    if (p.figures.some((f) => f.missing)) return { ok: false, why: "bd_why_missing" };
    this.move(p, "in_review", by); this.note(by, "submit", id, true); return { ok: true };
  }
  approve(id: string, by: string): BdRes {
    const p = this.pack(id); if (!p || p.state !== "in_review") return { ok: false, why: "bd_why_state" };
    if (!this.may(by, BD.pack.approve)) { this.note(by, "approve", id, false); return { ok: false, why: "bd_why_role" }; }
    if (p.preparedBy === by) { this.note(by, "approve", id, false); return { ok: false, why: "bd_why_own" }; }
    p.approvedBy = by; this.move(p, "approved", by); this.note(by, "approve", id, true); return { ok: true };
  }
  /** Back to draft with a reason (from review or after approval, never once issued). */
  sendBack(id: string, by: string, reason: string): BdRes {
    const p = this.pack(id); if (!p || (p.state !== "in_review" && p.state !== "approved")) return { ok: false, why: "bd_why_state" };
    if (!this.may(by, BD.pack.approve)) return { ok: false, why: "bd_why_role" };
    if (!reason.trim()) return { ok: false, why: "bd_why_reason" };
    p.approvedBy = null; this.move(p, "draft", by, reason.trim()); this.note(by, "send_back", id, true); return { ok: true };
  }
  issue(id: string, by: string): BdRes {
    const p = this.pack(id); if (!p || p.state !== "approved") return { ok: false, why: "bd_why_state" };
    if (!this.may(by, BD.pack.approve)) return { ok: false, why: "bd_why_role" };
    p.hash = bdHash(p); p.issuedAt = this.now(); this.move(p, "issued", by); this.note(by, "issue", id, true);
    deepFreeze(p); return { ok: true };
  }


  // ---- charts over the months (LynkStat's own visuals) -------------------------------------------------------------------------
  /** One figure over the months of issued packs the reader may see, in one currency: one point a month (the latest issued pack
   *  of that month), oldest first, at most the register's months. A draft is never charted; a typed figure is marked typed. */
  trend(metric: string, who: string, currency: string, months: number = BD.charts.months, log = true): BdPoint[] {
    if (!(BD_METRICS as string[]).includes(metric)) return [];
    const ok = this.may(who, BD.pack.read_issued);
    if (log || !ok) this.note(who, "trend", metric, ok);
    if (!ok) return [];
    const byMonth = new Map<string, BdPack>();
    for (const p of this.packs) if (p.state === "issued" && p.currency === currency) { const had = byMonth.get(p.period); if (!had || (had.issuedAt ?? "") <= (p.issuedAt ?? "")) byMonth.set(p.period, p); }
    return [...byMonth.values()].sort((a, b) => (a.period < b.period ? -1 : 1)).slice(-Math.max(1, Math.min(months, BD.charts.months))).map((p) => {
      const f = p.figures.find((x) => x.metric === metric);
      return { period: p.period, value: f?.value ?? null, pack: p.id, typed: !!f?.typed, estimate: !!f?.estimate };
    });
  }
  /** A saved layout: figures shown as bars or a table, in the order chosen; an owner or manager saves it, the same name replaces. */
  saveLayout(o: { name: string; items: readonly { metric: string; kind: string }[] }, by: string): BdRes {
    if (!this.may(by, BD.charts.set)) { this.note(by, "layout", o.name, false); return { ok: false, why: "bd_why_role" }; }
    const name = o.name.normalize("NFC").trim();
    if (!name || name.length > 60) return { ok: false, why: "bd_why_layout_name" };
    if (!o.items.length || o.items.length > BD.charts.max_items) return { ok: false, why: "bd_why_layout_items" };
    const items: BdLayout["items"] = [];
    for (const it of o.items) {
      if (!(BD_METRICS as string[]).includes(it.metric) || !(BD.charts.kinds as readonly string[]).includes(it.kind)) return { ok: false, why: "bd_why_layout_items" };
      if (items.some((x) => x.metric === it.metric)) return { ok: false, why: "bd_why_layout_twice" };
      items.push({ metric: it.metric as BdMetric, kind: it.kind as BdChartKind });
    }
    const old = this.layouts.findIndex((l) => l.name === name);
    if (old < 0 && this.layouts.length >= BD.charts.layouts_max) return { ok: false, why: "bd_why_layout_items" };
    const l: BdLayout = { name, items, by, at: this.now() };
    if (old >= 0) this.layouts[old] = l; else this.layouts.push(l);
    this.note(by, "layout", name, true); return { ok: true, id: name };
  }
  removeLayout(name: string, by: string): BdRes {
    if (!this.may(by, BD.charts.set)) return { ok: false, why: "bd_why_role" };
    const i = this.layouts.findIndex((l) => l.name === name); if (i < 0) return { ok: false, why: "bd_why_state" };
    this.layouts.splice(i, 1); this.note(by, "unlayout", name, true); return { ok: true };
  }

  // ---- sending issued packs on a schedule ---------------------------------------------------------------------------------------
  /** A schedule: on its day of each month (1 to 28) the board gets a link to last month's issued pack in this currency. Set by an
   *  owner or manager, only to people who may read issued packs (never staff). */
  setSchedule(o: { day: number; currency: string; to: readonly string[] }, by: string): BdRes {
    const S = BD.schedule;
    if (!this.may(by, S.set)) { this.note(by, "schedule", "", false); return { ok: false, why: "bd_why_role" }; }
    if (!Number.isInteger(o.day) || o.day < S.day_min || o.day > S.day_max) return { ok: false, why: "bd_why_day" };
    if (!/^[A-Z]{3}$/.test(o.currency)) return { ok: false, why: "bd_why_currency" };
    const to = [...new Set(o.to)];
    if (!to.length || to.some((id) => !(S.to_roles as readonly string[]).includes(this.role(id)))) return { ok: false, why: "bd_why_recipients" };
    const id = `BS${++this.sseq}`;
    this.schedules.push({ id, day: o.day, currency: o.currency, to, by, at: this.now(), active: true });
    this.note(by, "schedule", id, true); return { ok: true, id };
  }
  stopSchedule(id: string, by: string): BdRes {
    const s = this.schedules.find((x) => x.id === id); if (!s || !s.active) return { ok: false, why: "bd_why_state" };
    if (!this.may(by, BD.schedule.set)) return { ok: false, why: "bd_why_role" };
    s.active = false; this.note(by, "unschedule", id, true); return { ok: true };
  }
  /** Runs every schedule whose day has come this month (today is YYYY-MM-DD): each recipient gets one queued message with the link
   *  to last month's latest issued pack, once per month and person; with no issued pack nothing is sent and the person who set the
   *  schedule is told once. Never a draft, never the figures. Returns what was queued this run. */
  runSchedules(today: string): BdDelivery[] {
    const out: BdDelivery[] = [];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) return out;
    const day = Number(today.slice(8, 10)), d = new Date(`${today.slice(0, 7)}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 1);
    const period = d.toISOString().slice(0, 7);
    for (const s of this.schedules) {
      if (!s.active || day < s.day) continue;
      const pack = this.packs.filter((p) => p.state === "issued" && p.period === period && p.currency === s.currency).sort((a, b) => ((a.issuedAt ?? "") < (b.issuedAt ?? "") ? -1 : 1)).at(-1);
      if (!pack) {
        if (this.deliveries.some((x) => x.schedule === s.id && x.period === period && x.state === "waiting")) continue;
        const w: BdDelivery = { id: `BD${++this.dseq}`, schedule: s.id, period, pack: null, to: s.by, state: "waiting", at: this.now(), message: "board_pack_waiting" };
        this.deliveries.push(w); out.push(w); this.note(s.by, "waiting", s.id, true); continue;
      }
      for (const to of s.to) {
        if (this.deliveries.some((x) => x.schedule === s.id && x.period === period && x.to === to && x.state !== "waiting")) continue;
        const q: BdDelivery = { id: `BD${++this.dseq}`, schedule: s.id, period, pack: pack.id, to, state: "queued", at: this.now(), message: BD.schedule.message };
        this.deliveries.push(q); out.push(q);
      }
      this.note(s.by, "send", pack.id, true);
    }
    return out;
  }
  /** The message engine's answer about one delivery (sent, accepted, confirmed or failed): written by the cloud alone. */
  delivered(id: string, state: string, from: "cloud" | "device"): BdRes {
    const x = this.deliveries.find((d) => d.id === id);
    if (!x || x.state === "waiting") return { ok: false, why: "bd_why_state" };
    if (from !== "cloud" || !(BD.schedule.cloud_writes as readonly string[]).includes(state)) return { ok: false, why: "bd_why_cloud" };
    x.state = state as BdDeliveryState; return { ok: true };
  }

  // ---- reading a pack, running it again, asking ---------------------------------------------------------------------------------
  /** Whether a person may read a pack: owners and managers any, the board issued packs only, staff never; every look is logged. */
  view(id: string, who: string): BdPack | null {
    const p = this.pack(id), ok = !!p && this.may(who, p.state === "issued" ? BD.pack.read_issued : BD.pack.read_draft);
    this.note(who, "view", id, ok); return ok ? p! : null;
  }
  visible(who: string): BdPack[] { return this.packs.filter((p) => this.may(who, p.state === "issued" ? BD.pack.read_issued : BD.pack.read_draft)); }
  /** Runs an issued pack again with its own parameters: unchanged when the fingerprint is the same, else each figure that moved. */
  reproduce(id: string, by: string): { ok: boolean; why?: string; same?: boolean; hash?: string; rows?: { metric: BdMetric; issued: number | null; now: number | null; diff: number | null }[] } {
    const p = this.view(id, by); if (!p) return { ok: false, why: "bd_why_role" };
    if (p.state !== "issued") return { ok: false, why: "bd_why_state" };
    const figures = this.figures(p), again: BdPack = { ...p, figures, measures: p.measures.map((m) => ({ ...m, value: this.measureValue(m.formula, figures) })) }, hash = bdHash(again);
    const rows = p.figures.map((f) => { const n = figures.find((x) => x.metric === f.metric)?.value ?? null; return { metric: f.metric, issued: f.value, now: n, diff: f.value !== null && n !== null ? n - f.value : null }; })
      .filter((r) => r.issued !== r.now);
    this.note(by, "reproduce", id, true); return { ok: true, same: hash === p.hash, hash, rows };
  }
  /** Answers a question only from a pack's figures and measures: the longest name found in the question (in the reader's words or
   *  as the figure's own key), the month asked for (the pack's own when none), and the comparison; otherwise says what it holds. */
  ask(id: string, who: string, question: string, names: Record<string, string>): BdAnswer {
    const fail = (why: string, holds?: string[]): BdAnswer => { this.note(who, "ask", id, false); return { ok: false, why, ...(holds ? { holds } : {}) }; };
    if (!this.may(who, BD.questions.ask)) return fail("bd_why_role");
    let p = this.pack(id);
    if (!p || !this.may(who, p.state === "issued" ? BD.pack.read_issued : BD.pack.read_draft)) return fail("bd_why_role");
    const q = question.normalize("NFC").toLowerCase().trim();
    if (!q || q.length > BD.questions.max_length) return fail("bd_why_question");
    const month = /\b(\d{4}-(?:0[1-9]|1[0-2]))\b/.exec(q)?.[1];
    if (month && month !== p.period) {
      const other = this.visible(who).filter((x) => x.period === month && x.currency === p!.currency).sort((a, b) => (a.state === "issued" ? 1 : 0) - (b.state === "issued" ? 1 : 0)).at(-1);
      if (!other) return fail("bd_why_no_pack");
      p = other;
    }
    const keys = [...p.figures.map((f) => f.metric as string), ...p.measures.map((m) => m.name)];
    const found = keys.flatMap((k) => [k, names[k] ?? ""].filter(Boolean).map((label) => ({ k, label: label.normalize("NFC").toLowerCase() })))
      .filter((x) => q.includes(x.label)).sort((a, b) => b.label.length - a.label.length)[0];
    if (!found) return fail("bd_why_not_held", keys);
    this.note(who, "ask", p.id, true);
    const fig = p.figures.find((f) => f.metric === found.k);
    if (fig) return { ok: true, metric: fig.metric, period: p.period, value: fig.value, compare: fig.compare, change: fig.value !== null && fig.compare !== null ? fig.value - fig.compare : null,
      unit: BD_METRIC[fig.metric].unit, source: fig.source, estimate: fig.estimate, typed: !!fig.typed };
    const m = p.measures.find((x) => x.name === found.k)!;
    return { ok: true, metric: m.name, period: p.period, value: m.value, compare: null, change: null, unit: m.unit, source: "typed", estimate: false, typed: false };
  }
}

/** The fingerprint of a pack: its parameters, every figure with its check and parts, and its measures (never who read it or when). */
export function bdHash(p: Pick<BdPack, "period" | "compare" | "currency" | "sections" | "figures" | "measures">): string {
  const body = { period: p.period, compare: p.compare, currency: p.currency, sections: p.sections,
    figures: p.figures.map((f) => [f.metric, f.source, f.value, f.check, f.rows.map((r) => [r.group, r.value, !!r.hidden]), f.whole, f.other, f.compare, f.typed]), measures: p.measures.map((m) => [m.name, m.formula, m.unit, m.value]) };
  return shaHex(sha256(shaUtf8(JSON.stringify(body))));
}
function deepFreeze<T>(o: T): T { if (o && typeof o === "object" && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o as object)) deepFreeze(v); } return o; }

// ---- doors: each reads its own service's records and the service's own report ------------------------------------------------------
type Groups = "income" | "other_income" | "cost_of_sales" | "expense" | "cash";
const CREDIT_SIDE = new Set(["income", "other_income"]);
/** LynkAcc's door: movements and balances by statement group from the journals, and the same through LynkAcc's own profit and loss
 *  and balance sheet reports (the report is handed in: reportFigures from ts/src/glreport.ts). */
export function bdBooksDoor(B: LiveBooks, report: (B: LiveBooks, p: ReportParams) => ReportFigures | null): BdDoor {
  const before = (d: string): string => dayOf(dayNo(d) - 1);
  const group = (code: string): string => B.chart()[code]?.group ?? "";
  const contra = (code: string): boolean => !!B.chart()[code]?.contra;
  /** From the journals: each account's movement (or balance when from is empty) on its group's own side. */
  const fromJournals = (g: Groups, from: string, to: string): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const e of B.entries) {
      if (e.date > to || (from && e.date < from) || !B.inLedger(e) || (from && e.kind === "adj_year_end")) continue;
      for (const [a, dr, cr] of e.lines) if (group(a) === g) out[a] = (out[a] ?? 0) + (CREDIT_SIDE.has(g) ? cr - dr : dr - cr);
    }
    return out;
  };
  /** From LynkAcc's own report: the same, signed by each account's group and contra mark. */
  const fromReport = (g: Groups, from: string, to: string): number | null => {
    const f = from ? report(B, { report: "profit_and_loss", from, to, compare: "none", ledger: "", account: "" }) : report(B, { report: "balance_sheet", from: to, to, compare: "none", ledger: "", account: "" });
    return f ? f.rows.filter((r) => group(r.key) === g).reduce((s, r) => s + (contra(r.key) ? -r.amount : r.amount), 0) : null;
  };
  const sum = (o: Record<string, number>): number => Object.values(o).reduce((s, v) => s + v, 0);
  const rowsOf = (o: Record<string, number>) => Object.entries(o).filter(([, v]) => v).sort(([a], [b]) => a.localeCompare(b)).map(([group, value]) => ({ group, value }));
  return {
    source: "lynkacc",
    get currency() { return B.gl.entity.currency; },
    read(metric, from, to, currency) {
      const cur = B.gl.entity.currency, one = (value: number, check: number | null, rows: { group: string; value: number }[] = []): BdReading =>
        cur === currency ? { value, check, rows, whole: rows.length ? value : null, other: [] } : { value: null, check: null, rows: [], whole: null, other: [{ currency: cur, value }] };
      const flow = (g: Groups) => fromJournals(g, from, to), rep = (g: Groups) => fromReport(g, from, to);
      switch (metric) {
        case "revenue": { const j = flow("income"); return one(sum(j), rep("income"), rowsOf(j)); }
        case "cost_of_sales": { const j = flow("cost_of_sales"); return one(sum(j), rep("cost_of_sales"), rowsOf(j)); }
        case "operating_expenses": { const j = flow("expense"); return one(sum(j), rep("expense"), rowsOf(j)); }
        case "gross_margin": { const r = rep("income"), c = rep("cost_of_sales"); return one(sum(flow("income")) - sum(flow("cost_of_sales")), r === null || c === null ? null : r - c); }
        case "gross_margin_bp": {
          const rv = sum(flow("income")), gm = rv - sum(flow("cost_of_sales")), r = rep("income"), c = rep("cost_of_sales");
          if (!rv) return cur === currency ? { value: null, check: null, rows: [], whole: null, other: [] } : one(0, null);
          return cur === currency ? { value: mulDiv(gm, 10000, rv), check: r && c !== null ? mulDiv(r - c, 10000, r) : null, rows: [], whole: null, other: [] } : one(mulDiv(gm, 10000, rv), null);
        }
        case "net_profit": {
          const v = sum(flow("income")) + sum(flow("other_income")) - sum(flow("cost_of_sales")) - sum(flow("expense"));
          const parts = (["income", "other_income", "cost_of_sales", "expense"] as const).map(rep);
          return one(v, parts.some((x) => x === null) ? null : parts[0]! + parts[1]! - parts[2]! - parts[3]!);
        }
        case "cash": { const j = fromJournals("cash", "", to); return one(sum(j), fromReport("cash", "", to), rowsOf(j)); }
        case "cash_change": {
          const end = sum(fromJournals("cash", "", to)), start = sum(fromJournals("cash", "", before(from))), e2 = fromReport("cash", "", to), s2 = fromReport("cash", "", before(from));
          return one(end - start, e2 === null || s2 === null ? null : e2 - s2);
        }
        default: return null;
      }
    },
  };
}
/** LynkCRM's door: open deals from the deal list, and the same deals through LynkCRM's own forecast (what the person may see). */
export function bdCrmDoor(D: LiveDeals, who: string): BdDoor {
  return {
    source: "lynkcrm",
    read(metric, _from, _to, currency) {
      const open = D.deals.filter((d) => d.stage !== "won" && d.stage !== "lost" && D.maySee(who, d)), fc = D.forecast(who);
      const inCur = open.filter((d) => d.currency === currency), byN = new Map(D.deals.map((d) => [String(d.n), d]));
      const other = [...new Set(open.filter((d) => d.currency !== currency).map((d) => d.currency))].sort().map((c) => ({ currency: c, value: open.filter((d) => d.currency === c).reduce((s, d) => s + d.amount, 0) }));
      const byStage = (val: (d: (typeof open)[number]) => number) => { const m = new Map<string, number>(); for (const d of inCur) m.set(d.stage, (m.get(d.stage) ?? 0) + val(d)); return [...m.entries()].map(([group, value]) => ({ group, value })); };
      const weightOf = new Map(fc.deals.map((x) => [x.id, x.weighted]));
      switch (metric) {
        case "pipeline_open": { const v = inCur.reduce((s, d) => s + d.amount, 0); return { value: v, check: fc.deals.map((x) => byN.get(x.id)).filter((d) => d && d.currency === currency).reduce((s, d) => s + d!.amount, 0), rows: byStage((d) => d.amount), whole: v, other }; }
        case "pipeline_weighted": {
          const v = inCur.reduce((s, d) => s + (weightOf.get(String(d.n)) ?? 0), 0), otherW = fc.deals.filter((x) => byN.get(x.id)?.currency !== currency).reduce((s, x) => s + x.weighted, 0);
          return { value: v, check: fc.total - otherW, rows: byStage((d) => weightOf.get(String(d.n)) ?? 0), whole: v, other: [] };
        }
        case "deals_open": return { value: open.length, check: fc.deals.length, rows: (() => { const m = new Map<string, number>(); for (const d of open) m.set(d.stage, (m.get(d.stage) ?? 0) + 1); return [...m.entries()].map(([group, value]) => ({ group, value })); })(), whole: open.length, other: [] };
        default: return null;
      }
    },
  };
}
/** LynkHR's door: people placed on the last day, by unit, and the same through LynkHR's own scope of the reader. */
export function bdHrDoor(W: LiveWorkforce, who: string): BdDoor {
  return {
    source: "lynkhr",
    read(metric, _from, to) {
      if (metric !== "headcount") return null;
      const placed = [...W.placedOn(to).values()].filter((p) => !p.ended), name = (u: string): string => W.units.find((x) => x.id === u)?.name ?? u;
      const m = new Map<string, number>(); for (const p of placed) m.set(name(p.unit), (m.get(name(p.unit)) ?? 0) + 1);
      return { value: placed.length, check: W.scope(who, to).filter((p) => !p.ended).length, rows: [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([group, value]) => ({ group, value })), whole: placed.length, other: [] };
    },
  };
}
/** LynkCRM's service desk: cases open at the end of the last day by state, and reply targets, through its own report. */
export function bdServiceDoor(S: LiveService): BdDoor {
  const closed = new Set(["solved", "closed"]);
  return {
    source: "service",
    read(metric, _from, to) {
      const at = Math.floor(Date.parse(`${to}T23:59:00Z`) / 60000), rep = S.report(at), cases = S.cases.filter((c) => c.opened <= at);
      if (metric === "cases_open") {
        const open = cases.filter((c) => !closed.has(c.state)), m = new Map<string, number>(); for (const c of open) m.set(c.state, (m.get(c.state) ?? 0) + 1);
        return { value: open.length, check: Object.entries(rep.byState).filter(([s]) => !closed.has(s)).reduce((s, [, n]) => s + n, 0), rows: [...m.entries()].map(([group, value]) => ({ group, value })), whole: open.length, other: [] };
      }
      if (metric === "first_reply_met_bp") {
        let met = 0, missed = 0; for (const c of cases) { const s = S.sla(c.id, "first", at).state; if (s === "met") met++; else if (s === "missed") missed++; }
        const r = rep.first;
        return { value: met + missed ? mulDiv(met, 10000, met + missed) : null, check: r.met + r.missed ? mulDiv(r.met, 10000, r.met + r.missed) : null, rows: [], whole: null, other: [] };
      }
      return null;
    },
  };
}
/** Customer success: health of every active subscription on the last day, and renewals due within the window; the parts are checked
 *  against the subscription and renewal lists. */
export function bdSuccessDoor(C: LiveSuccess): BdDoor {
  return {
    source: "success",
    read(metric, _from, to, currency) {
      const live = C.subs.filter((s) => s.state === "active" || s.state === "renewing");
      if (metric === "accounts_at_risk") {
        const rag: Record<string, number> = { green: 0, amber: 0, red: 0 }; for (const s of live) rag[C.health(s.id, to).rag]! += 1;
        return { value: rag["red"]!, check: null, rows: Object.entries(rag).map(([group, value]) => ({ group, value })), whole: live.length, other: [] };
      }
      const last = dayOf(dayNo(to) + BD.renewal_window_days), due = C.renewals.filter((r) => r.state !== "approved" && r.end <= last && r.end >= `${to.slice(0, 7)}-01`);
      if (metric === "renewals_due") {
        const m = new Map<string, number>(); for (const r of due) m.set(r.state, (m.get(r.state) ?? 0) + r.current);
        const v = due.reduce((s, r) => s + r.current, 0);
        return { value: v, check: null, rows: [...m.entries()].map(([group, value]) => ({ group, value })), whole: live.filter((s) => due.some((r) => r.sub === s.id)).reduce((s, x) => s + x.seats * x.unit, 0), other: [] };
      }
      if (metric === "renewals_at_risk") {
        const m = new Map<string, number>(); for (const r of due) for (const k of r.risks) m.set(k.key, (m.get(k.key) ?? 0) + k.value);
        const v = due.reduce((s, r) => s + r.risks.reduce((a, k) => a + k.value, 0), 0);
        return { value: v, check: null, rows: [...m.entries()].map(([group, value]) => ({ group, value })), whole: v, other: [] };
      }
      void currency; return null;
    },
  };
}
