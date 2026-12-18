/** The board pack on screen (enterprise step 9; catalog/board.v1.json; Johnny's STA-01): packs prepared for a month, approved by
 *  someone else and issued, each figure with its definition, its source and whether it agrees to the source's own report, breakdowns
 *  with small groups of people hidden, own measures, typed figures where no service is joined, questions answered from the pack, and
 *  LynkCRM's door to its pipeline, service, health and renewal dashboards. Pages are drawn only here from LynkStat's board engine
 *  (ts/src/boardlive.ts). Words live in web/office (prefix bd_). The host binds data-act (of:bd:...) and data-in (of:bd:...). */
import { BOARD_PACK } from "./board.generated.js";
import { LiveBoard, bdBooksDoor, bdCrmDoor, bdHrDoor, bdServiceDoor, bdSuccessDoor, bdMonthOk, BD_METRIC, BD_METRICS, BD_COMPARE } from "./boardlive.js";
import type { BdChartKind, BdDelivery, BdFigure, BdMetric, BdPack, BdPoint, BdRow, BdSection, BdState, BdUnit } from "./boardlive.js";
import { reportFigures } from "./glreport.js";
import type { LiveBooks } from "./acclive.js";
import type { LiveDeals } from "./deallive.js";
import type { LiveWorkforce } from "./workforcelive.js";
import type { LiveService } from "./servicelive.js";
import type { LiveSuccess } from "./successlive.js";
import { ACC_PEOPLE } from "./accview.js";
import { businessCurrency } from "./glcore.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import type { GridRow } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { hintFor } from "./hints.js";
import { deliverOutput, outputsHtml, OUTPUT_KINDS } from "./outputs.js";
import type { DocCell, OutDoc, OutputKind } from "./outputs.js";
import type { HintKind } from "./hints.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
type Chip = "queued" | "sent" | "accepted" | "confirmed" | "failed";
export interface BdCtx { t: Tf; money: (minor: number) => string; icon: (id: string) => string; today: string; chip: (s: Chip) => string;
  /** Each service is joined when it is used and holds records; otherwise its figures are typed. */
  books?: () => LiveBooks | null; deals?: () => LiveDeals | null; workforce?: () => LiveWorkforce | null; service?: () => LiveService | null; success?: () => LiveSuccess | null }
/** LynkStat's three pages and LynkCRM's door. */
export const BD_PAGES = ["stat_board", "stat_model", "stat_ask", "stat_trends", "stat_delivery", "crm_dashboards"] as const;
/** The board member of the sample: reads issued packs only. */
const BD_PEOPLE = [...ACC_PEOPLE.map((p) => ({ id: p.id, role: p.role, name: p.name })), { id: "u-board", role: "board", name: "bd_board_member" }];
/** Words that already exist elsewhere in LynkOmni with the same meaning are reused, never written twice. */
const BD_SAME: Record<string, string> = {
  bd_allowed: "pa_allowed",
  bd_approve: "so_approve",
  bd_col_approved: "gl_col_approved_by",
  bd_col_by: "ct_col_by",
  bd_col_compare: "gl_f_compare",
  bd_col_currency: "gl_f_currency",
  bd_active: "rv_st_active",
  bd_col_day: "sc_f_day",
  bd_col_day_of_month: "gl_f_day",
  bd_ds_accepted: "bu_run_accepted",
  bd_ds_confirmed: "bu_run_confirmed",
  bd_ds_failed: "bu_run_failed",
  bd_ds_sent: "bu_run_sent",
  bd_col_diff: "of_col_difference",
  bd_col_evidence: "acl_f_evidence",
  bd_col_formula: "of_formula",
  bd_col_month: "rv_f_month",
  bd_col_name: "crl_f_name",
  bd_col_now: "fc_col_now",
  bd_col_pack: "of_page_stat_board",
  bd_col_prepared: "iv_col_prepared",
  bd_col_question: "fb_col_question",
  bd_col_reason: "pa_f_why",
  bd_col_result: "fa_col_result",
  bd_col_state: "of_col_state",
  bd_col_value: "of_col_value",
  bd_col_what: "pa_col_did",
  bd_col_who: "of_col_who",
  bd_did_issue: "bd_st_issued",
  bd_did_send_back: "fw_log_sent_back",
  bd_did_submit: "fw_log_submitted",
  bd_estimate: "of_estimate",
  bd_fingerprint: "gl_col_fingerprint",
  bd_hint_measure: "bd_s_per_head",
  bd_hint_month: "gl_hint_month",
  bd_history: "ct_history",
  bd_m_cases_open: "c3_cases_open",
  bd_m_cash: "bd_sec_cash",
  bd_m_cost_of_sales: "of_fig_cost_of_sales",
  bd_m_net_profit: "of_profit",
  bd_m_operating_expenses: "of_acct_6000",
  bd_m_revenue: "co_pl_revenue",
  bd_measures: "of_page_stat_measures",
  bd_none: "so_none",
  bd_ok_submitted: "fb_ok_submitted",
  bd_refresh: "bd_did_refresh",
  bd_refused: "pa_refused",
  bd_remove: "ex_remove",
  bd_run_again: "gl_run_again",
  bd_sec_pipeline: "of_page_crm_pipeline",
  bd_sec_renewals: "cs_renewals",
  bd_sec_revenue: "co_pl_revenue",
  bd_send_back: "bu_send_back",
  bd_src_lynkacc: "c3_src_lynkacc",
  bd_src_typed: "gl_src_typed",
  bd_st_approved: "so_q_approved",
  bd_stop: "ag_stop",
  bd_stopped: "ag_state_stopped",
  bd_st_draft: "gl_st_draft",
  bd_st_in_review: "of_state_awaiting_approval",
  bd_submit: "of_send_for_approval",
  bd_typed: "gl_src_typed",
  bd_unit_money: "of_col_amount",
  bd_why_role: "cs_why_role",
  bd_why_state: "rv_why_state"
};
const brdEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A month or code inside a sentence keeps its own left-to-right order in a right-to-left language. */
const bdIso = (x: string): string => `\u2066${x}\u2069`;
const bdPct = (bp: number): string => `${(bp / 100).toFixed(bp % 100 ? 2 : 0)}%`;
const BD_STATE_CHIP: Record<BdState, Chip> = { draft: "queued", in_review: "sent", approved: "accepted", issued: "confirmed" };
/** The sample's typed figures for four months (invented): July to September issued, October waiting for approval. */
const BD_SAMPLE: Record<string, Partial<Record<BdMetric, number>>> = {
  "2026-07": { pipeline_open: 74_000_000, pipeline_weighted: 27_800_000, deals_open: 12, revenue: 37_200_000, cost_of_sales: 15_300_000, gross_margin: 21_900_000, gross_margin_bp: 5887,
    operating_expenses: 11_900_000, net_profit: 10_000_000, cash: 88_400_000, cash_change: 2_600_000, headcount: 35, cases_open: 27, first_reply_met_bp: 8890, accounts_at_risk: 4, renewals_due: 15_500_000, renewals_at_risk: 2_900_000 },
  "2026-08": { pipeline_open: 78_500_000, pipeline_weighted: 29_900_000, deals_open: 13, revenue: 38_600_000, cost_of_sales: 15_800_000, gross_margin: 22_800_000, gross_margin_bp: 5907,
    operating_expenses: 12_100_000, net_profit: 10_700_000, cash: 91_900_000, cash_change: 3_500_000, headcount: 36, cases_open: 25, first_reply_met_bp: 9010, accounts_at_risk: 3, renewals_due: 16_800_000, renewals_at_risk: 2_600_000 },
  "2026-09": { pipeline_open: 82_000_000, pipeline_weighted: 31_500_000, deals_open: 14, revenue: 41_000_000, cost_of_sales: 16_400_000, gross_margin: 24_600_000, gross_margin_bp: 6000,
    operating_expenses: 12_300_000, net_profit: 12_300_000, cash: 96_000_000, cash_change: 4_100_000, headcount: 38, cases_open: 23, first_reply_met_bp: 9120, accounts_at_risk: 3, renewals_due: 18_000_000, renewals_at_risk: 2_400_000 },
  "2026-10": { pipeline_open: 91_500_000, pipeline_weighted: 35_200_000, deals_open: 16, revenue: 45_000_000, cost_of_sales: 17_100_000, gross_margin: 27_900_000, gross_margin_bp: 6200,
    operating_expenses: 12_600_000, net_profit: 15_300_000, cash: 104_500_000, cash_change: 8_500_000, headcount: 41, cases_open: 19, first_reply_met_bp: 9340, accounts_at_risk: 2, renewals_due: 21_500_000, renewals_at_risk: 1_900_000 },
};
const CRM_SECTIONS: readonly BdSection[] = ["pipeline", "service", "health", "renewals"];

export class BdView {
  who = "u-jean"; note: { ok: boolean; text: string } | null = null; sampleOn = false;
  f: Record<string, string> = {}; probs: Record<string, (string | null)[]> = {}; open = ""; again: ReturnType<LiveBoard["reproduce"]> | null = null; answer: ReturnType<LiveBoard["ask"]> | null = null;
  private grids: Record<string, DataGrid> = {};
  /** The people ticked for a new schedule. */
  private to = new Set<string>();
  private E: LiveBoard | null = null;
  constructor(private c: BdCtx) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(BD_SAME[k] ?? k, v);
  /** The engine, with every service that holds records joined as a door at the moment of reading. */
  get X(): LiveBoard {
    if (!this.E) this.E = new LiveBoard(BD_PEOPLE, () => `${this.c.today}T09:00:00Z`);
    const E = this.E; E.doors = {};
    const books = this.c.books?.(), deals = this.c.deals?.(), wf = this.c.workforce?.(), sv = this.c.service?.(), cs = this.c.success?.();
    if (books?.entries.length) E.join(bdBooksDoor(books, reportFigures));
    if (deals?.deals.length) E.join(bdCrmDoor(deals, "u-owner"));
    if (wf?.staff.length) E.join(bdHrDoor(wf, "owner"));
    if (sv?.cases.length) E.join(bdServiceDoor(sv));
    if (cs?.subs.length) E.join(bdSuccessDoor(cs));
    return E;
  }
  private role(id = this.who): string { return BD_PEOPLE.find((p) => p.id === id)?.role ?? ""; }
  private boss(): boolean { return this.role() === "owner" || this.role() === "manager"; }
  private person(id: string): string { const p = BD_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : id; }
  title(page: string): string { return this.t(`of_page_${page}`); }
  private lastMonth(): string { const d = new Date(`${this.c.today.slice(0, 7)}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); }
  private currency(): string { return (this.f["cur"] ?? "").trim().toUpperCase() || businessCurrency(this.c.books?.()?.gl.entity.currency); }
  /** The reader's own word for each figure and measure: questions are matched against these. */
  private names(): Record<string, string> { const o: Record<string, string> = {}; for (const m of BD_METRICS) o[m] = this.t(`bd_m_${m}`); for (const m of this.E?.measures ?? []) o[m.name] = m.name; return o; }

  // ---- parts -------------------------------------------------------------------------------------------------------------------
  private top(page: string): string {
    const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
    const who = `<label class="of-field acl-who" for="bdWho"><span>${brdEsc(this.t("acl_working_as"))}</span><select id="bdWho" data-in="of:bd:who">${BD_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${brdEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(p.role === "board" ? "bd_role_board" : `of_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
    return `<h1>${brdEsc(this.title(page))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${brdEsc(this.t("bd_sample_on"))}</span></p>` : ""}<div class="acl-form">${who}</div>${n}<p class="note">${brdEsc(this.t(`bd_rule_${page}`))}</p>`;
  }
  private btn(act: string, word: string, cls = "secondary", vars?: Record<string, string | number>): string { return `<button class="${cls}" data-act="of:bd:${brdEsc(act)}">${brdEsc(this.t(word, vars))}</button>`; }
  private field(id: string, key: string, label: string, hint: string, mode = "text"): string {
    return `<label class="of-field" for="${id}"><span>${brdEsc(this.t(label))}</span><input id="${id}" data-in="of:bd:f:${key}" inputmode="${mode}" autocomplete="off" value="${brdEsc(this.f[key] ?? "")}" placeholder="${brdEsc(this.t("of_grid_eg", { x: hint.startsWith("fmt:") ? hintFor(hint.slice(4) as HintKind, this.c.t) : hint.startsWith("raw:") ? hint.slice(4) : this.t(hint) }))}"></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][], fallback?: string): string {
    const v = this.f[key] ?? fallback ?? opts[0]?.[0] ?? "";
    return `<label class="of-field" for="${id}"><span>${brdEsc(this.t(label))}</span><select id="${id}" data-in="of:bd:f:${key}">${opts.map(([a, b]) => `<option value="${brdEsc(a)}"${a === v ? " selected" : ""}>${brdEsc(b)}</option>`).join("")}</select></label>`;
  }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    const h = head.map((x) => (x ? this.t(x) : ""));
    return `<div class="dg-wrap${h.length >= 4 ? " acl-wrap acl-wide" : ""}"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${brdEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${brdEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private acts(list: string[]): string { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
  private section(title: string, body: string, rule?: string, raw = false): string { return `<section class="of-form"><h2>${brdEsc(raw ? title : this.t(title))}</h2>${rule ? `<p class="note">${brdEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private none(word = "bd_none"): string { return `<p class="note">${brdEsc(this.t(word))}</p>`; }
  private said(r: { ok: boolean; why?: string }, okWord: string, vars: Record<string, string | number> = {}): boolean { this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(r.why ?? "acl_why_state") }; return r.ok; }
  private state(s: BdState): string { return `${this.c.chip(BD_STATE_CHIP[s])} ${brdEsc(this.t(`bd_st_${s}`))}`; }
  /** A value in its unit: money in minor units, a count, or basis points as a percentage. */
  private fmt(v: number | null, unit: BdUnit): string { return v === null ? this.t("bd_nothing") : unit === "money" ? this.c.money(v) : unit === "bp" ? bdPct(v) : String(v); }
  private val(v: number | null, unit: BdUnit): string { return brdEsc(this.fmt(v, unit)); }
  /** A change: a percentage changes by percentage points, never by a percentage of itself. */
  private sfmt(v: number, unit: BdUnit): string { const a = Math.abs(v), sign = v > 0 ? "+" : v < 0 ? "−" : ""; return unit === "bp" ? this.t("bd_points", { n: `${sign}${(a / 100).toFixed(a % 100 ? 2 : 0)}` }) : `${sign}${this.fmt(a, unit)}`; }
  private signed(v: number, unit: BdUnit): string { return brdEsc(this.sfmt(v, unit)); }
  /** A breakdown group in words: a stage, an account, a state, a health colour or a risk; a unit's own name as it was typed. */
  private group(metric: BdMetric, g: string): string {
    const b = BD_METRIC[metric].breakdown;
    if (b === "stage") return this.t(`of_stage_${g}`);
    if (b === "account") return `${g} ${this.t(`of_acct_${g}`)}`;
    if (b === "state") return this.t(metric === "cases_open" ? `sd_state_${g}` : `cs_rs_${g}`);
    if (b === "rag") return this.t(`cs_rag_${g}`);
    if (b === "risk") return this.t(`bd_risk_${g}`);
    return g;
  }
  private grid(): DataGrid {
    const fresh = new DataGrid("bdg_typed", [
      { key: "metric", label: "bd_col_figure", kind: "choice", options: BD_METRICS.map((m) => [m, this.t(`bd_m_${m}`)] as [string, string]) },
      { key: "month", label: "bd_col_month", kind: "text", hint: "bd_hint_month" },
      { key: "value", label: "bd_col_value", kind: "text", format: "amount" },
      { key: "evidence", label: "bd_col_evidence", kind: "text", hint: "bd_hint_evidence" }], 3);
    const old = this.grids["bdg_typed"]; if (old) fresh.rows = old.rows;
    this.grids["bdg_typed"] = fresh; return fresh;
  }
  /** The layout being made: several figures at once, each as bars or a table, in the order typed. */
  private layoutGrid(): DataGrid {
    const fresh = new DataGrid("bdg_layout", [
      { key: "metric", label: "bd_col_figure", kind: "choice", options: BD_METRICS.map((m) => [m, this.t(`bd_m_${m}`)] as [string, string]) },
      { key: "kind", label: "bd_col_chart", kind: "choice", options: (BOARD_PACK.charts.kinds as readonly BdChartKind[]).map((k) => [k, this.t(`bd_kind_${k}`)] as [string, string]) }], 3);
    const old = this.grids["bdg_layout"]; if (old) fresh.rows = old.rows;
    this.grids["bdg_layout"] = fresh; return fresh;
  }
  private empty(page: string): string {
    return `${this.top(page)}<div class="of-empty"><p>${brdEsc(this.t("bd_no_pack"))}</p><p class="note">${brdEsc(this.t("bd_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}${page !== "stat_board" && this.boss() ? this.btn("go:stat_board", "of_page_stat_board") : ""}</div></div>`;
  }

  // ---- pages ---------------------------------------------------------------------------------------------------------------------
  draw(page: string): string {
    const X = this.X;
    if (!X.packs.length && (page === "stat_ask" || page === "crm_dashboards")) return this.empty(page);
    switch (page) {
      case "stat_board": return this.boardPage();
      case "stat_model": return this.modelPage();
      case "stat_ask": return this.askPage();
      case "stat_trends": return this.trendsPage();
      case "stat_delivery": return this.deliveryPage();
      case "crm_dashboards": return this.crmPage();
      default: return "";
    }
  }
  /** One figure: its value, the earlier month and the change, its source and whether it agrees, its parts and its definition. */
  private figureCard(f: BdFigure): string {
    const def = BD_METRIC[f.metric], u = def.unit;
    const change = f.value !== null && f.compare !== null ? `<span class="note">${brdEsc(this.t("bd_before", { v: this.fmt(f.compare, u) }))} · ${this.signed(f.value - f.compare, u)}</span>` : "";
    const src = f.typed ? brdEsc(this.t("bd_typed_by", { who: this.person(f.typed.by), e: f.typed.evidence }))
      : f.missing ? `${this.c.chip("failed")} ${brdEsc(this.t("bd_missing"))}`
      : f.agrees ? `${this.c.chip("confirmed")} ${brdEsc(this.t("bd_agrees", { s: this.t(`bd_src_${f.source}`), r: this.t(`bd_check_${def.check}`) }))}`
      : `${this.c.chip("failed")} ${brdEsc(this.t("bd_differs", { s: this.t(`bd_src_${f.source}`), d: f.diff === null ? this.t("bd_parts_differ") : this.sfmt(f.diff, u) }))}`;
    const other = f.other.length ? `<p class="note">${brdEsc(this.t("bd_other_currency", { list: f.other.map((o) => `${o.currency} ${(o.value / 100).toFixed(2)}`).join(", ") }))}</p>` : "";
    const rows = f.rows.length ? this.table(["bd_col_part", "bd_col_value"], f.rows.map((r: BdRow) => [brdEsc(this.group(f.metric, r.group)), r.hidden ? brdEsc(this.t("bd_fewer_than", { n: 5 })) : this.val(r.value, u)]), [1]) : "";
    return `<div class="card"><span>${brdEsc(this.t(`bd_m_${f.metric}`))}${f.estimate ? ` · ${brdEsc(this.t("bd_estimate"))}` : ""}</span><strong>${this.val(f.value, u)}</strong>${change}<span class="note">${src}</span>${other}<span class="note">${brdEsc(this.t(`bd_def_${f.metric}`))}</span>${rows}</div>`;
  }
  private packBody(p: BdPack, sections: readonly BdSection[] = p.sections): string {
    return sections.filter((s) => p.sections.includes(s)).map((s) => this.section(`bd_sec_${s}`, `<div class="cards">${p.figures.filter((f) => BD_METRIC[f.metric].section === s).map((f) => this.figureCard(f)).join("")}</div>`)).join("");
  }
  private boardPage(): string {
    const X = this.X;
    const prepare = this.boss() ? this.section("bd_prepare", `<div class="acl-form">${this.field("bdMonth", "month", "bd_col_month", "bd_hint_month")}${this.select("bdCmp", "cmp", "bd_col_compare", BD_COMPARE.map((c) => [c, this.t(`bd_cmp_${c}`)] as [string, string]))}${this.field("bdCur", "cur", "bd_col_currency", "pl_hint_currency")}</div><div class="acl-acts">${this.btn("prepare", "bd_prepare", "primary")}</div>`, "bd_prepare_rule") : "";
    const packs = X.visible(this.who);
    const list = packs.length ? this.table(["bd_col_month", "bd_col_state", "bd_col_prepared", "bd_col_approved", ""], packs.slice().reverse().map((p) => [`<bdi>${brdEsc(p.period)}</bdi> · <bdi>${brdEsc(p.currency)}</bdi>`, this.state(p.state), brdEsc(this.person(p.preparedBy)), brdEsc(p.approvedBy ? this.person(p.approvedBy) : "—"),
      this.acts([this.btn(`open:${p.id}`, this.open === p.id ? "wf_hide" : "bd_open", "link")])])) : this.none(this.role() === "staff" ? "bd_staff_never" : "bd_no_pack");
    if (!packs.length && !X.packs.length) return `${this.top("stat_board")}${prepare}${this.section("bd_packs", list)}<div class="acl-acts">${this.btn("sample", "wf_load_sample")}</div>`;
    const p = X.packs.find((x) => x.id === this.open && packs.includes(x));
    let detail = "";
    if (p) {
      const mine = p.preparedBy === this.who, acts: string[] = [];
      if (p.state === "draft" && mine) acts.push(this.btn("refresh", "bd_refresh"), this.btn("submit", "bd_submit", "primary"));
      if (p.state === "in_review" && this.boss() && !mine) acts.push(this.btn("approve", "bd_approve", "primary"));
      if (p.state === "approved" && this.boss()) acts.push(this.btn("issue", "bd_issue", "primary"));
      if (p.state === "issued") acts.push(this.btn("again", "bd_run_again"));
      const back = (p.state === "in_review" || p.state === "approved") && this.boss() ? `<div class="acl-form">${this.field("bdWhy", "why", "bd_col_reason", "bd_hint_reason")}</div><div class="acl-acts">${this.btn("back", "bd_send_back")}</div>` : "";
      const measures = p.measures.length ? this.section("bd_measures", this.table(["bd_col_name", "bd_col_formula", "bd_col_value"], p.measures.map((m) => [brdEsc(m.name), `<code>${brdEsc(m.formula)}</code>`, this.val(m.value, m.unit)]), [2])) : "";
      const fp = p.hash ? `<p class="note">${brdEsc(this.t("bd_fingerprint"))} <bdi><code>${brdEsc(p.hash.slice(0, 16))}</code></bdi> · ${brdEsc(this.t("bd_params", { m: bdIso(p.period), c: this.t(`bd_cmp_${p.compare}`), cur: bdIso(p.currency) }))}</p>` : "";
      const again = this.again && p.state === "issued" ? (this.again.same ? noticeHtml(this.t, { level: "success", text: this.t("bd_same") }) : `${noticeHtml(this.t, { level: "warning", text: this.t("bd_changed") })}${this.table(["bd_col_figure", "bd_col_issued", "bd_col_now", "bd_col_diff"], (this.again.rows ?? []).map((r) => { const u = BD_METRIC[r.metric].unit; return [brdEsc(this.t(`bd_m_${r.metric}`)), this.val(r.issued, u), this.val(r.now, u), r.diff === null ? "—" : this.signed(r.diff, u)]; }), [1, 2, 3])}`) : "";
      const history = this.table(["bd_col_state", "bd_col_who", "bd_col_day", "bd_col_reason"], p.history.map((h) => [this.state(h.state), brdEsc(this.person(h.by)), `<bdi>${brdEsc(h.at.slice(0, 10))}</bdi>`, brdEsc(h.reason ?? "—")]));
      detail = `${this.section(this.t("bd_pack_title", { m: bdIso(p.period) }), `<p>${this.state(p.state)}</p>${fp}${again}${this.acts(acts)}${back}${outputsHtml((k) => this.t(k), brdEsc, "of:bd:out")}`, undefined, true)}${this.packBody(p)}${measures}${this.section("bd_history", history)}`;
    }
    const log = this.boss() ? this.section("bd_log", X.log.length ? this.table(["bd_col_who", "bd_col_what", "bd_col_ref", "bd_col_result"], X.log.slice(-12).reverse().map((l) => [brdEsc(this.person(l.who)), brdEsc(this.t(`bd_did_${l.what}`)), `<bdi>${brdEsc(X.pack(l.ref)?.period ?? l.ref)}</bdi>`, `${this.c.chip(l.ok ? "confirmed" : "failed")} ${brdEsc(this.t(l.ok ? "bd_allowed" : "bd_refused"))}`])) : this.none(), "bd_log_rule") : "";
    return `${this.top("stat_board")}${prepare}${this.section("bd_packs", list)}${detail}${log}`;
  }
  private modelPage(): string {
    const X = this.X;
    const defs = this.table(["bd_col_figure", "bd_col_section", "bd_col_definition", "bd_col_source"], BD_METRICS.map((m) => { const d = BD_METRIC[m]; return [`<strong>${brdEsc(this.t(`bd_m_${m}`))}</strong>${d.estimate ? `<br><span class="note">${brdEsc(this.t("bd_estimate"))}</span>` : ""}`, brdEsc(this.t(`bd_sec_${d.section}`)), brdEsc(this.t(`bd_def_${m}`)), `${brdEsc(this.t(`bd_src_${d.source}`))}${X.doors[d.source] ? "" : `<br><span class="note">${brdEsc(this.t("bd_not_joined"))}</span>`}`]; }));
    const add = this.boss() ? `<div class="acl-form">${this.field("bdMName", "mname", "bd_col_name", "bd_hint_measure")}${this.field("bdMFormula", "mformula", "bd_col_formula", "raw:revenue / headcount")}${this.select("bdMUnit", "munit", "bd_col_unit", (["money", "count", "bp"] as const).map((u) => [u, this.t(`bd_unit_${u}`)] as [string, string]))}</div><div class="acl-acts">${this.btn("measure", "bd_add_measure", "primary")}</div>` : "";
    const measures = this.section("bd_measures", `${X.measures.length ? this.table(["bd_col_name", "bd_col_formula", "bd_col_unit", ""], X.measures.map((m) => [brdEsc(m.name), `<code>${brdEsc(m.formula)}</code>`, brdEsc(this.t(`bd_unit_${m.unit}`)), this.boss() ? this.acts([this.btn(`unmeasure:${m.name}`, "bd_remove", "link")]) : ""])) : this.none("bd_no_measures")}${add}`, "bd_measures_rule");
    const typed = this.section("bd_typed", `${X.typed.length ? this.table(["bd_col_figure", "bd_col_month", "bd_col_value", "bd_col_evidence", "bd_col_by"], X.typed.filter((t) => !t.replaced).slice(-10).reverse().map((t) => [brdEsc(this.t(`bd_m_${t.metric}`)), `<bdi>${brdEsc(t.period)}</bdi>`, this.val(t.value, BD_METRIC[t.metric].unit), brdEsc(t.evidence), brdEsc(this.person(t.by))]), [2]) : this.none("bd_no_typed")}${
      this.boss() ? `${this.grid().html(this.t, brdEsc, "of:bd:grid", this.probs["bdg_typed"] ?? [])}<div class="acl-acts">${this.btn("type", "bd_save_typed", "primary")}</div>` : ""}`, "bd_typed_rule");
    return `${this.top("stat_model")}${this.section("bd_definitions", defs)}${measures}${typed}`;
  }
  private askPage(): string {
    const X = this.X, packs = X.visible(this.who);
    if (!packs.length) return `${this.top("stat_ask")}${this.none(this.role() === "staff" ? "bd_staff_never" : "bd_no_pack")}`;
    const pick = this.select("bdAskPack", "askpack", "bd_col_pack", packs.slice().reverse().map((p) => [p.id, `${p.period} · ${this.t(`bd_st_${p.state}`)}`] as [string, string]), packs.at(-1)!.id);
    const a = this.answer;
    let out = "";
    if (a) {
      if (a.ok) {
        const u = a.unit ?? "count", name = BD_METRICS.includes(a.metric as BdMetric) ? this.t(`bd_m_${a.metric}`) : a.metric ?? "";
        const text = this.t("bd_answer", { what: name, m: bdIso(a.period ?? ""), v: this.fmt(a.value ?? null, u) });
        const more = [a.compare !== null && a.compare !== undefined ? this.t("bd_before", { v: this.fmt(a.compare, u) }) : "", a.change !== null && a.change !== undefined ? this.sfmt(a.change, u) : "",
          a.typed ? this.t("bd_typed") : a.source && a.source !== "typed" ? this.t("bd_from", { s: this.t(`bd_src_${a.source}`) }) : "", a.estimate ? this.t("bd_estimate") : ""].filter(Boolean).join(" · ");
        out = `${noticeHtml(this.t, { level: "info", text })}${more ? `<p class="note">${brdEsc(more)}</p>` : ""}${BD_METRICS.includes(a.metric as BdMetric) ? `<p class="note">${brdEsc(this.t(`bd_def_${a.metric}`))}</p>` : ""}`;
      } else out = noticeHtml(this.t, { level: "warning", text: this.t(a.why ?? "bd_why_not_held"), how: a.holds ? this.t("bd_holds", { list: a.holds.map((h) => (BD_METRICS as string[]).includes(h) ? this.t(`bd_m_${h}`) : h).join(", ") }) : this.t("wf_fix") });
    }
    return `${this.top("stat_ask")}${this.section("bd_ask_title", `<div class="acl-form">${pick}${this.field("bdQ", "q", "bd_col_question", "bd_hint_question")}</div><div class="acl-acts">${this.btn("ask", "bd_ask", "primary")}</div>${out}`, "bd_ask_rule")}`;
  }
  /** Each figure of a layout (or every figure of the pack) over the months of issued packs: bars whose length is the size of the
   *  value against the largest in the row, with the value written beside it, or a table with the change month to month. */
  private trendsPage(): string {
    const X = this.X, cur = this.currency();
    if (this.role() === "staff") return `${this.top("stat_trends")}${this.none("bd_staff_never")}`;
    const lay = X.layouts.find((l) => l.name === this.f["layout"]);
    const items: { metric: BdMetric; kind: BdChartKind }[] = lay ? lay.items : BD_METRICS.map((m) => ({ metric: m, kind: "bars" as BdChartKind }));
    const pick = `<div class="acl-form">${this.select("bdLayout", "layout", "bd_layout", [["", this.t("bd_every_figure")] as [string, string], ...X.layouts.map((l) => [l.name, l.name] as [string, string])], "")}${this.field("bdCurT", "cur", "bd_col_currency", "pl_hint_currency")}</div>`;
    const charts = items.map((it) => { const pts = this.trendOf(it.metric, cur); return this.section(`bd_m_${it.metric}`, pts.length ? (it.kind === "table" ? this.trendTable(it.metric, pts) : this.trendBars(it.metric, pts)) : this.none("bd_no_trend")); }).join("");
    const save = this.boss() ? this.section("bd_save_layout", `${this.layoutGrid().html(this.t, brdEsc, "of:bd:lgrid", this.probs["bdg_layout"] ?? [])}<div class="acl-form">${this.field("bdLName", "lname", "bd_col_name", "bd_hint_layout")}</div><div class="acl-acts">${this.btn("layout", "bd_save_layout", "primary")}${lay ? this.btn(`unlayout:${lay.name}`, "bd_remove") : ""}</div>`, "bd_layout_rule") : "";
    const out = X.packs.some((p) => p.state === "issued") ? outputsHtml((k) => this.t(k), brdEsc, "of:bd:tout") : "";
    const start = !X.packs.length ? `<div class="acl-acts">${this.btn("sample", "wf_load_sample")}</div>` : "";
    return `${this.top("stat_trends")}${pick}${out}${start}${charts}${save}`;
  }
  private trendBars(metric: BdMetric, pts: readonly BdPoint[]): string {
    const u = BD_METRIC[metric].unit, top = Math.max(1, ...pts.map((p) => Math.abs(p.value ?? 0)));
    return `<ul class="bd-bars" role="list">${pts.map((p) => { const v = p.value ?? 0, w = p.value === null ? 0 : Math.max(1, Math.round(Math.abs(v) * 100 / top));
      const marks = [p.typed ? this.t("bd_typed") : "", p.estimate ? this.t("bd_estimate") : ""].filter(Boolean).join(" · ");
      return `<li class="bd-bar${v < 0 ? " neg" : ""}"><span class="bd-l"><bdi>${brdEsc(p.period)}</bdi></span><span class="bd-track" aria-hidden="true"><span class="bd-fill" style="inline-size:${w}%"></span></span><span class="bd-v">${this.val(p.value, u)}${marks ? `<span class="note"> · ${brdEsc(marks)}</span>` : ""}</span></li>`; }).join("")}</ul>`;
  }
  private trendTable(metric: BdMetric, pts: readonly BdPoint[]): string {
    const u = BD_METRIC[metric].unit;
    return this.table(["bd_col_month", "bd_col_value", "bd_col_diff", ""], pts.map((p, i) => { const prev = i ? pts[i - 1]!.value : null;
      return [`<bdi>${brdEsc(p.period)}</bdi>`, this.val(p.value, u), p.value !== null && prev !== null ? this.signed(p.value - prev, u) : "—", brdEsc([p.typed ? this.t("bd_typed") : "", p.estimate ? this.t("bd_estimate") : ""].filter(Boolean).join(" · "))]; }), [1, 2]);
  }
  /** Schedules that send the board a link to last month's issued pack on their day, and what each sent. */
  private deliveryPage(): string {
    const X = this.X;
    if (!this.boss()) return `${this.top("stat_delivery")}${this.none(this.role() === "staff" ? "bd_staff_never" : "bd_schedule_boss")}`;
    const may = BD_PEOPLE.filter((p) => (BOARD_PACK.schedule.to_roles as readonly string[]).includes(p.role));
    const ticks = `<ul class="rows">${may.map((p) => `<li><label class="of-check"><input type="checkbox" data-act="of:bd:to:${p.id}"${this.to.has(p.id) ? " checked" : ""}><span>${brdEsc(p.role === "owner" ? this.person(p.id) : `${this.person(p.id)} · ${this.t(p.role === "board" ? "bd_role_board" : `of_role_${p.role}`)}`)}</span></label></li>`).join("")}</ul>`;
    const add = this.section("bd_add_schedule", `<div class="acl-form">${this.field("bdDay", "day", "bd_col_day_of_month", "bd_hint_day", "numeric")}${this.field("bdCurS", "cur", "bd_col_currency", "pl_hint_currency")}</div><p class="note">${brdEsc(this.t("bd_col_recipients"))}</p>${ticks}<div class="acl-acts">${this.btn("schedule", "bd_add_schedule", "primary")}</div>`, "bd_schedule_rule");
    const list = X.schedules.length ? this.table(["bd_col_day_of_month", "bd_col_currency", "bd_col_recipients", "bd_col_by", "bd_col_state", ""], X.schedules.map((x) => [String(x.day), `<bdi>${brdEsc(x.currency)}</bdi>`, brdEsc(x.to.map((id) => this.person(id)).join(", ")), brdEsc(this.person(x.by)),
      `${this.c.chip(x.active ? "confirmed" : "failed")} ${brdEsc(this.t(x.active ? "bd_active" : "bd_stopped"))}`, x.active ? this.acts([this.btn(`stop:${x.id}`, "bd_stop", "link")]) : ""])) : this.none("bd_no_schedules");
    const sent = X.deliveries.length ? this.table(["bd_col_month", "bd_col_who", "bd_col_state", ""], X.deliveries.slice(-20).reverse().map((d: BdDelivery) => [`<bdi>${brdEsc(d.period)}</bdi>`, brdEsc(this.person(d.to)),
      d.state === "waiting" ? `${this.c.chip("failed")} ${brdEsc(this.t("bd_waiting_note"))}` : `${this.c.chip(d.state)} ${brdEsc(this.t(`bd_ds_${d.state}`))}`,
      d.pack ? this.acts([this.btn(`go:stat_board`, "bd_open", "link")]) : ""])) : this.none("bd_no_deliveries");
    return `${this.top("stat_delivery")}${add}${this.section("bd_schedules", list)}${this.section("bd_deliveries", `${sent}<div class="acl-acts">${this.btn("run", "bd_run_schedules")}</div>`, "bd_deliveries_rule")}`;
  }
  private crmPage(): string {
    const X = this.X, packs = X.visible(this.who).filter((p) => p.sections.some((s) => CRM_SECTIONS.includes(s)));
    const p = packs.filter((x) => x.state === "issued").at(-1) ?? packs.at(-1);
    if (!p) return `${this.top("crm_dashboards")}${this.none(this.role() === "staff" ? "bd_staff_never" : "bd_no_pack")}`;
    this.looked(p.id);
    return `${this.top("crm_dashboards")}<p class="note">${this.state(p.state)} · <bdi>${brdEsc(p.period)}</bdi></p>${this.packBody(p, CRM_SECTIONS)}${this.boss() ? `<div class="acl-acts">${this.btn("go:stat_board", "of_page_stat_board")}</div>` : ""}`;
  }

  // ---- the pack as a file, from the same figures the page shows -----------------------------------------------------------------
  docFor(p: BdPack): OutDoc {
    const root = typeof document !== "undefined" ? document.documentElement : null;
    const cell = (v: number | null, u: BdUnit): DocCell => (v !== null && u === "money" ? { text: this.fmt(v, u), minor: v, decimals: 2 } : this.fmt(v, u));
    const sections = p.sections.map((sec) => ({ heading: this.t(`bd_sec_${sec}`), table: { head: [this.t("bd_col_figure"), this.t("bd_col_value"), this.t("cs_col_before"), this.t("bd_col_source"), this.t("bd_col_definition")], num: [1, 2],
      rows: p.figures.filter((f) => BD_METRIC[f.metric].section === sec).map((f) => { const u = BD_METRIC[f.metric].unit; return [this.t(`bd_m_${f.metric}`) + (f.estimate ? ` (${this.t("bd_estimate")})` : ""), cell(f.value, u), cell(f.compare, u),
        f.typed ? this.t("bd_typed_by", { who: this.person(f.typed.by), e: f.typed.evidence }) : this.t(`bd_src_${f.source}`), this.t(`bd_def_${f.metric}`)]; }) } }));
    const measures = p.measures.length ? [{ heading: this.t("bd_measures"), table: { head: [this.t("bd_col_name"), this.t("bd_col_formula"), this.t("bd_col_value")], num: [2], rows: p.measures.map((m) => [m.name, m.formula, cell(m.value, m.unit)]) } }] : [];
    const title = this.t("bd_pack_title", { m: p.period });
    return { title, about: [this.t(`bd_st_${p.state}`), this.t("bd_params", { m: bdIso(p.period), c: this.t(`bd_cmp_${p.compare}`), cur: bdIso(p.currency) }), ...(p.hash ? [`${this.t("bd_fingerprint")} ${p.hash}`] : []), this.t("of_out_made", { date: this.c.today })],
      sections: [...sections, ...measures], lang: root?.lang || "en", dir: root?.dir === "rtl" ? "rtl" : "ltr", file: `${title} ${p.state}` };
  }

  // ---- the sample ------------------------------------------------------------------------------------------------------------------
  /** Four months typed for every figure no service gives (invented), two measures, July to September issued, October waiting for approval. */
  loadSample(): void {
    const X = this.X, J = "u-jean", O = "u-owner", ev = this.t("bd_s_evidence");
    for (const [month, figs] of Object.entries(BD_SAMPLE)) for (const [m, v] of Object.entries(figs)) if (!X.doors[BD_METRIC[m as BdMetric].source]) X.typeFigure({ metric: m, period: month, value: v, evidence: ev }, J);
    if (!X.measures.length) { X.addMeasure({ name: this.t("bd_s_per_head"), formula: "revenue / headcount", unit: "money" }, J); X.addMeasure({ name: this.t("bd_s_cover"), formula: "pipeline_weighted * 10000 / renewals_due", unit: "bp" }, J); }
    const cur = this.currency();
    for (const month of ["2026-07", "2026-08", "2026-09"]) { const r = X.prepare({ period: month, compare: "previous_period", currency: cur }, J); if (r.id) { X.submit(r.id, J); X.approve(r.id, O); X.issue(r.id, O); } }
    const oct = X.prepare({ period: "2026-10", compare: "previous_period", currency: cur }, J);
    if (oct.id) { X.submit(oct.id, J); this.open = oct.id; }
    if (!X.layouts.length) X.saveLayout({ name: this.t("bd_s_layout"), items: [{ metric: "revenue", kind: "bars" }, { metric: "net_profit", kind: "bars" }, { metric: "cash", kind: "table" }, { metric: "headcount", kind: "table" }] }, O);
    if (!X.schedules.length) X.setSchedule({ day: 5, currency: cur, to: ["u-board"] }, O);
    this.who = O; this.sampleOn = true;
  }

  reset(): void { this.note = null; }
  /** Every look at a pack is logged once for each person and pack while the page is open (refusals included). */
  private seen = new Set<string>();
  /** A figure's months; the look is logged once for each person, figure and currency while the page is open. */
  private trendOf(m: BdMetric, cur: string): BdPoint[] { const k = `${this.who}|trend|${m}|${cur}`, first = !this.seen.has(k); this.seen.add(k); return this.X.trend(m, this.who, cur, undefined, first); }
  private looked(id: string): void { const k = `${this.who}|${id}`; if (!this.seen.has(k)) { this.seen.add(k); this.X.view(id, this.who); } }

  // ---- buttons and typing ---------------------------------------------------------------------------------------------------------------
  private jump: string | null = null;
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  /** Typed figures from the table: money as an amount, a percentage as basis points, a count as a whole number. */
  private typeRows(): void {
    const g = this.grid(), rows = g.filled() as GridRow[], probs: (string | null)[] = [], good: { metric: BdMetric; period: string; value: number; evidence: string }[] = [];
    for (const r of rows) {
      const m = (r["metric"] ?? "") as BdMetric, unit = BD_METRIC[m]?.unit, raw = (r["value"] ?? "").replace("%", "").trim();
      const value = unit === "count" ? (/^\d+$/.test(raw) ? Number(raw) : -1) : parseAmount(raw, 2) ?? Number.NaN;
      const why = !unit ? "bd_why_metric" : !bdMonthOk((r["month"] ?? "").trim()) ? "bd_why_period" : !Number.isSafeInteger(value) || (unit !== "money" && value < 0) ? "bd_why_value" : !(r["evidence"] ?? "").trim() ? "bd_why_evidence" : null;
      probs.push(why); if (!why) good.push({ metric: m, period: (r["month"] ?? "").trim(), value, evidence: r["evidence"] ?? "" });
    }
    let n = 0; for (const x of good) if (this.X.typeFigure(x, this.who).ok) n++;
    if (probs.some(Boolean)) { this.probs["bdg_typed"] = probs.filter(Boolean); g.rows = rows.filter((_, i) => probs[i]); this.note = { ok: false, text: this.t("bd_some_left", { n }) }; return; }
    this.probs["bdg_typed"] = []; delete this.grids["bdg_typed"];
    if (!rows.length) { this.note = { ok: false, text: this.t("bd_why_value") }; return; }
    this.note = { ok: true, text: this.t("bd_ok_typed", { n }) };
  }
  /** Saves the layout table: every row checked; the layout is saved only when every row is good, else each problem shows on its row. */
  private saveLayoutRows(): void {
    const g = this.layoutGrid(), rows = g.filled() as GridRow[], probs: (string | null)[] = [], seen = new Set<string>();
    for (const r of rows) { const m = r["metric"] ?? "", why = !(BD_METRICS as string[]).includes(m) ? "bd_why_metric" : seen.has(m) ? "bd_why_layout_twice" : null; seen.add(m); probs.push(why); }
    if (!rows.length || probs.some(Boolean)) { this.probs["bdg_layout"] = probs; this.note = { ok: false, text: this.t(rows.length ? "bd_why_layout_items" : "bd_why_layout_items") }; return; }
    const r = this.X.saveLayout({ name: this.f["lname"] ?? "", items: rows.map((x) => ({ metric: x["metric"] ?? "", kind: x["kind"] || "bars" })) }, this.who);
    if (this.said(r, "bd_ok_layout")) { this.probs["bdg_layout"] = []; delete this.grids["bdg_layout"]; this.f["layout"] = r.id!; this.f["lname"] = ""; }
  }
  /** The charts as a file: one table per figure, from the same points the page draws. */
  trendsDoc(): OutDoc {
    const root = typeof document !== "undefined" ? document.documentElement : null, X = this.X, cur = this.currency();
    const lay = X.layouts.find((l) => l.name === this.f["layout"]), metrics = lay ? lay.items.map((i) => i.metric) : BD_METRICS;
    const sections = metrics.map((m) => { const u = BD_METRIC[m].unit, pts = this.trendOf(m, cur);
      return { heading: this.t(`bd_m_${m}`), table: { head: [this.t("bd_col_month"), this.t("bd_col_value"), ""], num: [1], rows: pts.map((p) => [p.period, p.value !== null && u === "money" ? { text: this.fmt(p.value, u), minor: p.value, decimals: 2 } as DocCell : this.fmt(p.value, u), [p.typed ? this.t("bd_typed") : "", p.estimate ? this.t("bd_estimate") : ""].filter(Boolean).join(" · ")]) } }; });
    const title = this.t("of_page_stat_trends");
    return { title, about: [lay ? lay.name : this.t("bd_every_figure"), cur, this.t("of_out_made", { date: this.c.today })], sections, lang: root?.lang || "en", dir: root?.dir === "rtl" ? "rtl" : "ltr", file: `${title} ${this.c.today}` };
  }
  act(a: string): boolean {
    if (!a.startsWith("of:bd:")) return false;
    const parts = a.split(":"), k = parts[2] ?? "", v = parts.slice(3).join(":"), X = this.X, who = this.who, f = this.f;
    if (k !== "grid" && k !== "lgrid" && k !== "to") this.note = null;
    if (k === "sample") this.loadSample();
    else if (k === "go") this.jump = v;
    else if (k === "grid") { const n = this.grid().act(v); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; }
    else if (k === "type") this.typeRows();
    else if (k === "lgrid") { const n = this.layoutGrid().act(v); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; }
    else if (k === "layout") this.saveLayoutRows();
    else if (k === "unlayout") { if (this.said(X.removeLayout(v, who), "bd_ok_removed")) f["layout"] = ""; }
    else if (k === "to") { if (this.to.has(v)) this.to.delete(v); else this.to.add(v); }
    else if (k === "schedule") { const day = /^\d{1,2}$/.test((f["day"] ?? "").trim()) ? Number(f["day"]) : -1; if (this.said(X.setSchedule({ day, currency: this.currency(), to: [...this.to] }, who), "bd_ok_schedule")) { f["day"] = ""; this.to.clear(); } }
    else if (k === "stop") this.said(X.stopSchedule(v, who), "bd_ok_stopped");
    else if (k === "run") { const r = X.runSchedules(this.c.today), n = r.filter((d) => d.state === "queued").length; this.note = n || !r.length ? { ok: true, text: this.t("bd_ok_run", { n }) } : { ok: false, text: this.t("bd_waiting_note") }; }
    else if (k === "tout") { const kind = v as OutputKind; if ((OUTPUT_KINDS as readonly string[]).includes(kind)) deliverOutput(this.trendsDoc(), kind); }
    else if (k === "prepare") {
      const r = X.prepare({ period: (f["month"] ?? "").trim() || this.lastMonth(), compare: f["cmp"] ?? BD_COMPARE[0]!, currency: this.currency() }, who);
      if (this.said(r, "bd_ok_prepared")) { this.open = r.id!; this.again = null; f["month"] = ""; }
    }
    else if (k === "open") { this.open = this.open === v ? "" : v; this.again = null; if (this.open) this.looked(this.open); }
    else if (k === "refresh") this.said(X.refresh(this.open, who), "bd_ok_refreshed");
    else if (k === "submit") this.said(X.submit(this.open, who), "bd_ok_submitted");
    else if (k === "approve") this.said(X.approve(this.open, who), "bd_ok_approved");
    else if (k === "issue") this.said(X.issue(this.open, who), "bd_ok_issued");
    else if (k === "back") { if (this.said(X.sendBack(this.open, who, f["why"] ?? ""), "bd_ok_back")) f["why"] = ""; }
    else if (k === "again") { const r = X.reproduce(this.open, who); this.again = r.ok ? r : null; if (!r.ok) this.said(r, ""); }
    else if (k === "measure") { if (this.said(X.addMeasure({ name: f["mname"] ?? "", formula: f["mformula"] ?? "", unit: f["munit"] ?? "money" }, who), "bd_ok_measure")) { f["mname"] = ""; f["mformula"] = ""; } }
    else if (k === "unmeasure") this.said(X.removeMeasure(v, who), "bd_ok_removed");
    else if (k === "out") { const p = X.pack(this.open), kind = v as OutputKind; if (p && (OUTPUT_KINDS as readonly string[]).includes(kind)) deliverOutput(this.docFor(p), kind); }
    else if (k === "ask") { const id = f["askpack"] ?? X.visible(who).at(-1)?.id ?? ""; this.answer = X.ask(id, who, f["q"] ?? "", this.names()); }
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:bd:")) return false;
    const rest = key.slice(6);
    if (rest === "who") { this.who = value; this.note = null; this.answer = null; this.again = null; if (this.open) this.looked(this.open); }
    else if (rest.startsWith("f:")) this.f[rest.slice(2)] = value;
    else if (rest.startsWith("grid:")) this.grid().input(rest.slice(5), value);
    else if (rest.startsWith("lgrid:")) this.layoutGrid().input(rest.slice(6), value);
    return true;
  }
}
