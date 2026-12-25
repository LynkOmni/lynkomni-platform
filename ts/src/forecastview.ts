/** Territories, quotas and the forecast on screen (enterprise step 9; catalog/forecast.v1.json; Johnny's CRM-05): territory models
 *  prepared, simulated and put live from a day, controlled reassignments, quota plans with ramp, capacity, coverage and scenarios,
 *  and the forecast with categories, calls, overrides from above, the three-level roll-up, overlays, snapshots and accuracy. Doors:
 *  LynkStat's forecast report and LynkHR's quotas and ramp. Pages are drawn only here from LynkCRM's forecast engine
 *  (ts/src/forecastlive.ts). Words live in web/office (prefix fc_). The host binds data-act (of:fc:...) and data-in (of:fc:...). */
import { LiveForecast, FcStaffList, fcQuotaDoor, fcPartnersFrom, fcQuarterOf, fcQuarterStart, fcSubtree, FC_OPEN_CATEGORIES, FC_KINDS, FC_REASONS, FC_SCENARIOS } from "./forecastlive.js";
import { LiveTerrMap, tmPlace } from "./terrmap.js";
import { FleetMap, fmGroups } from "./fleetmap.js";
import type { FmMark } from "./fleetmap.js";
import { mwScene } from "./mapworld.js";
import type { FcStaff, FcRow, Territory, TerritoryModel } from "./forecastlive.js";
import { SALES_PLAN } from "./forecast.generated.js";
import type { LiveCRM } from "./crmlive.js";
import type { LiveDeals } from "./deallive.js";
import type { LiveWorkforce } from "./workforcelive.js";
import type { LiveCommission } from "./comlive.js";
import type { LivePartners } from "./partnerlive.js";
import { sampleQuote } from "./samplefx.js";
import { ACC_PEOPLE } from "./accview.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import type { GridRow } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { hintFor } from "./hints.js";
import type { HintKind } from "./hints.js";
import { normalise } from "./crm.js";
import { businessCurrency, glDecimals } from "./glcore.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface FcCtx { t: Tf; money: (minor: number) => string; icon: (id: string) => string; today: string;
  chip: (s: "queued" | "sent" | "accepted" | "confirmed" | "failed") => string;
  crm: () => LiveCRM; deals: () => LiveDeals;
  /** The business's own currency (LynkAcc's books when kept) and its country; the forecast is kept in that currency. */
  base?: () => string | null; country?: () => string;
  /** LynkHR's people (join dates for the ramp), when it is there. */
  workforce?: () => LiveWorkforce | null;
  /** LynkCRM's commission engine (approved quotas are written there once), when it is used. */
  commission?: () => LiveCommission | null;
  /** LynkCRM's partner channel, when it is used: partner deals show by partner in the forecast. */
  partners?: () => LivePartners | null }
/** LynkCRM's three pages and the doors in LynkStat and LynkHR. */
export const FC_PAGES = ["crm_territories", "crm_quotas", "crm_forecast", "stat_forecast", "hr_quotas"] as const;
const FCV = SALES_PLAN;
/** Words that already exist elsewhere in LynkOmni with the same meaning are reused, never written twice. */
const FC_SAME: Record<string, string> = {
  fc_col_account: "of_customer",
  fc_col_accuracy: "sd_qa_accuracy",
  fc_col_after: "cs_col_after",
  fc_col_amount: "of_col_amount",
  fc_col_answer: "cm_col_answer",
  fc_col_approved: "gl_col_approved_by",
  fc_col_before: "cs_col_before",
  fc_col_by: "ct_col_by",
  fc_col_category: "acl_f_category",
  fc_col_code: "tx_f_code",
  fc_col_countries: "pl_f_countries",
  fc_col_currency: "gl_f_currency",
  fc_col_day: "sc_f_day",
  fc_col_deal: "pl_f_deal",
  fc_col_diff: "of_col_difference",
  fc_col_estimate: "of_estimate",
  fc_col_fingerprint: "gl_col_fingerprint",
  fc_col_from: "acl_f_from",
  fc_col_kind: "acl_col_journal_kind",
  fc_col_lines: "of_page_crm_deals",
  fc_col_members: "of_field_members",
  fc_col_name: "crl_f_name",
  fc_col_owner: "of_role_owner",
  fc_col_partner: "dl_tr_partner",
  fc_col_person: "gl_col_person",
  fc_col_prepared: "iv_col_prepared",
  fc_col_quota: "cm_col_quota",
  fc_col_rate: "of_col_rate",
  fc_col_reason: "of_credit_reason",
  fc_col_source: "fa_col_source",
  fc_col_stage: "of_col_stage",
  fc_col_target: "cs_f_target",
  fc_col_territory: "crl_f_territory",
  fc_col_was: "bu_col_from",
  fc_col_won: "cs_won",
  fc_hint_amount: "co_hint_amount",
  fc_hint_day: "of_hint_date",
  fc_ok_allowed: "ex_ok_approved",
  fc_overlays: "cm_overlays",
  fc_refuse: "wh_n_refuse",
  fc_s_deal_4: "pl_hint_deal",
  fc_s_pipeline: "of_fig_sales",
  fc_save_plan: "cm_save_plan",
  fc_save_rates: "acl_save_rates",
  fc_show: "sc_show",
  fc_src_bank: "gl_f_bank",
  fc_src_central_bank: "gl_rs_central_bank",
  fc_why_day: "cm_why_day",
  fc_why_name: "crl_why_name",
  fc_why_reason: "acl_why_reason",
  fc_why_role: "cm_why_role"
};
const fcEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const fcPct = (bp: number): string => `${(bp / 100).toFixed(1)}%`;
const FC_MODEL_CHIP = { planning: "queued", active: "confirmed", archived: "accepted" } as const;
const FC_PLAN_CHIP = { draft: "queued", approved: "confirmed", replaced: "accepted" } as const;
const FC_MOVE_CHIP = { waiting: "sent", approved: "confirmed", refused: "failed" } as const;

/** LynkHR's join dates when LynkHR knows the person, else the page's typed list. */
class FcEither implements FcStaff {
  constructor(private wf: () => LiveWorkforce | null, public list: FcStaffList) {}
  exists(p: string): boolean { return !!this.wf()?.person(p) || this.list.exists(p); }
  joined(p: string): string | null { return this.wf()?.person(p)?.joined ?? this.list.joined(p); }
  onStaff(p: string, day: string): boolean { const w = this.wf(); return w?.person(p) ? !!w.placed(p, day) : this.list.onStaff(p, day); }
}

export class FcView {
  who = "u-jean"; note: { ok: boolean; text: string } | null = null; sampleOn = false;
  f: Record<string, string> = {}; probs: Record<string, (string | null)[]> = {}; model = ""; plan = ""; snap = "";
  private grids: Record<string, DataGrid> = {};
  /** The customer map: the engine, the customers chosen, and LynkMap's map part (made when the page is first shown). */
  private tm!: LiveTerrMap; picked: string[] = []; private fm: FleetMap | null = null; private fmLang = ""; /** The mark pressed last: zooming in goes there, and the keyboard stays on it. */ private last: string[] = []; private back = false;
  private boundTo: LiveDeals | null = null; private E!: LiveForecast; private list = new FcStaffList();
  constructor(private c: FcCtx) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(FC_SAME[k] ?? k, v);
  private m = (n: number): string => fcEsc(this.c.money(n));
  /** The engine follows LynkCRM's deals; LynkCRM's commission takes approved quotas. */
  get X(): LiveForecast {
    const d = this.c.deals();
    if (d !== this.boundTo || !this.E) {
      this.boundTo = d; this.E = new LiveForecast(this.c.crm(), d, new FcEither(() => this.c.workforce?.() ?? null, this.list), businessCurrency(this.c.base?.(), this.c.country?.()));
      this.tm = new LiveTerrMap(this.E); this.picked = [];
      this.sampleOn = false; this.model = ""; this.plan = ""; this.snap = "";
    }
    const com = this.c.commission?.() ?? null;
    this.E.quotaDoor = com ? fcQuotaDoor(com) : null;
    return this.E;
  }
  private role(id = this.who): string { return ACC_PEOPLE.find((p) => p.id === id)?.role ?? ""; }
  private can(right: string): boolean { return ((FCV.roles as Record<string, readonly string[]>)[this.role()] ?? []).includes(right); }
  private person(id: string): string { const p = ACC_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : (this.c.workforce?.()?.person(id)?.name ?? id); }
  title(page: string): string { return this.t(page.startsWith("hr_") ? `wk_page_${page}` : `of_page_${page}`); }
  private period(): string { return (this.f["period"] ?? "").trim() || fcQuarterOf(this.c.today); }

  // ---- parts -------------------------------------------------------------------------------------------------------------------
  private top(page: string): string {
    const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
    const who = `<label class="of-field acl-who" for="fcWho"><span>${fcEsc(this.t("acl_working_as"))}</span><select id="fcWho" data-in="of:fc:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${fcEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
    return `<h1>${fcEsc(this.title(page))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${fcEsc(this.t("fc_sample_on"))}</span></p>` : ""}<div class="acl-form">${who}</div>${n}<p class="note">${fcEsc(this.t(`fc_rule_${page}`))}</p>`;
  }
  private btn(act: string, word: string, cls = "secondary", vars?: Record<string, string | number>): string { return `<button class="${cls}" data-act="of:fc:${fcEsc(act)}">${fcEsc(this.t(word, vars))}</button>`; }
  private field(id: string, key: string, label: string, hint: string, mode = "text"): string {
    return `<label class="of-field" for="${id}"><span>${fcEsc(this.t(label))}</span><input id="${id}" data-in="of:fc:f:${key}" inputmode="${mode}" autocomplete="off" value="${fcEsc(this.f[key] ?? "")}" placeholder="${fcEsc(this.t("of_grid_eg", { x: hint.startsWith("fmt:") ? hintFor(hint.slice(4) as HintKind, this.c.t) : this.t(hint) }))}"></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][], fallback?: string): string {
    const v = this.f[key] ?? fallback ?? opts[0]?.[0] ?? "";
    return `<label class="of-field" for="${id}"><span>${fcEsc(this.t(label))}</span><select id="${id}" data-in="of:fc:f:${key}">${opts.map(([a, b]) => `<option value="${fcEsc(a)}"${a === v ? " selected" : ""}>${fcEsc(b)}</option>`).join("")}</select></label>`;
  }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    const h = head.map((x) => this.t(x));
    return `<div class="dg-wrap${h.length >= 4 ? " acl-wrap acl-wide" : ""}"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${fcEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${fcEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private acts(list: string[]): string { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
  private why(word: string): string { return `<span class="of-why">${fcEsc(this.t(word))}</span>`; }
  private section(title: string, body: string, rule?: string): string { return `<section class="of-form"><h2>${fcEsc(this.t(title))}</h2>${rule ? `<p class="note">${fcEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private none(word = "fc_none"): string { return `<p class="note">${fcEsc(this.t(word))}</p>`; }
  private said(r: { ok: boolean; why?: string }, okWord: string, vars: Record<string, string | number> = {}): boolean { this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(r.why ?? "acl_why_state") }; return r.ok; }
  private terrCell(ts: readonly Territory[], code: string): string { const t = ts.find((x) => x.code === code); return `<strong>${fcEsc(t?.name ?? code)}</strong><br><span class="note"><bdi class="of-nowrap">${fcEsc(code)}</bdi></span>`; }
  private live(): Territory[] { return this.X.modelOn(this.c.today)?.territories ?? []; }
  private accName(id: string): string { return this.c.crm().account(id)?.name ?? id; }
  private grid(id: string): DataGrid {
    const people = ACC_PEOPLE.map((p) => [p.id, this.t(p.name)] as [string, string]), geo = (): [string, string][] => this.X.geoTerritories(this.period()).map((t) => [t.code, `${t.code} · ${t.name}`]);
    const make = (): DataGrid => {
      if (id === "fcg_t") return new DataGrid(id, [
        { key: "code", label: "fc_col_code", kind: "text", format: "code_short" },
        { key: "name", label: "fc_col_name", kind: "text", hint: "fc_hint_territory" },
        { key: "kind", label: "fc_col_kind", kind: "choice", options: FC_KINDS.map((k) => [k, this.t(`fc_kind_${k}`)] as [string, string]) },
        { key: "parent", label: "fc_col_parent", kind: "text", format: "code_short" },
        { key: "countries", label: "fc_col_countries", kind: "text", format: "country" },
        { key: "industries", label: "fc_col_industries", kind: "text", hint: "fc_hint_industry" },
        { key: "accounts", label: "fc_col_accounts", kind: "text", hint: "fc_hint_accounts" },
        { key: "owner", label: "fc_col_owner", kind: "choice", options: people }], 2, { kind: "geography" });
      if (id === "fcg_m") return new DataGrid(id, [
        { key: "account", label: "fc_col_account", kind: "choice", options: this.c.crm().liveAccounts().map((a) => [a.id, a.name] as [string, string]) },
        { key: "place", label: "fcm_col_place", kind: "text", format: "code_short", example: "-1.9441, 30.0619", rest: true }], 2);
      if (id === "fcg_q") return new DataGrid(id, [
        { key: "territory", label: "fc_col_territory", kind: "choice", options: geo() },
        { key: "target", label: "fc_col_target", kind: "amount", format: "amount" }], 2);
      if (id === "fcg_r") return new DataGrid(id, [
        { key: "currency", label: "fc_col_currency", kind: "text", format: "code_short", example: "EUR" },
        { key: "from", label: "fc_col_from", kind: "date", hint: "of_hint_date" },
        { key: "rate", label: "fc_col_rate", kind: "text", format: "count", example: "1.08" },
        { key: "source", label: "fc_col_source", kind: "choice", options: (FCV.rates.sources as readonly string[]).map((x) => [x, this.t(`fc_src_${x}`)] as [string, string]) }], 2, { source: FCV.rates.sources[0]! });
      return new DataGrid(id, [
        { key: "person", label: "fc_col_person", kind: "choice", options: people },
        { key: "territory", label: "fc_col_territory", kind: "choice", options: geo() },
        { key: "full", label: "fc_col_full", kind: "amount", format: "amount" }], 2);
    };
    const fresh = make(), old = this.grids[id];
    if (old) fresh.rows = old.rows;
    this.grids[id] = fresh; return fresh;
  }
  /** A whole fraction as a decimal, exactly to six places (no floats): 108/100 is 1.08. */
  private rateText(num: number, den: number): string {
    const scaled = BigInt(num) * 1_000_000n, q = (scaled * 2n + BigInt(den)) / (2n * BigInt(den)), i = q / 1_000_000n, d = (q % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
    return d ? `${i}.${d}` : `${i}`;
  }
  /** An amount in its own currency's minor units, written with that currency's decimals and code. */
  private inCur(minor: number, cur: string): string {
    const dec = glDecimals(cur) ?? 2, a = Math.abs(minor), whole = Math.trunc(a / 10 ** dec), part = dec ? `.${String(a % 10 ** dec).padStart(dec, "0")}` : "";
    return `${minor < 0 ? "−" : ""}${whole.toLocaleString("en")}${part} ${cur}`;
  }
  /** A typed rate ("1.08") as a whole fraction, reduced: 108/100 becomes 27/25. */
  private rateOf(text: string): { num: number; den: number } | null {
    const m = /^(\d{1,12})(?:\.(\d{1,8}))?$/.exec(text.trim()); if (!m) return null;
    let num = BigInt(m[1]! + (m[2] ?? "")), den = 10n ** BigInt((m[2] ?? "").length);
    const g = (a: bigint, b: bigint): bigint => (b === 0n ? a : g(b, a % b)), k = g(num, den); num /= k; den /= k;
    return num > 0n && num <= BigInt(Number.MAX_SAFE_INTEGER) && den <= BigInt(Number.MAX_SAFE_INTEGER) ? { num: Number(num), den: Number(den) } : null;
  }
  private gridHtml(id: string): string { return this.grid(id).html(this.t, fcEsc, "of:fc:grid", this.probs[id] ?? []); }
  private listOf(text: string): string[] { return text.split(/[,;]+/).map((x) => x.trim()).filter(Boolean); }
  private empty(page: string): string {
    return `${this.top(page)}<div class="of-empty"><p>${fcEsc(this.t("fc_no_model"))}</p><p class="note">${fcEsc(this.t("fc_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}${page !== "crm_territories" && this.can("plan") ? this.btn("go:crm_territories", "of_page_crm_territories") : ""}</div></div>`;
  }

  // ---- pages ---------------------------------------------------------------------------------------------------------------------
  draw(page: string): string {
    const X = this.X;
    if (!X.models.length && page !== "crm_territories") return this.empty(page);
    switch (page) {
      case "crm_territories": return this.territoriesPage();
      case "crm_quotas": return this.quotasPage();
      case "crm_forecast": return this.forecastPage();
      case "stat_forecast": return this.statPage();
      case "hr_quotas": return this.hrPage();
      default: return "";
    }
  }
  private treeRows(ts: readonly Territory[], row: (t: Territory, depth: number) => string[]): string[][] {
    const out: string[][] = [], walk = (parent: string | null, depth: number): void => { for (const t of ts.filter((x) => x.parent === parent && x.kind !== "overlay")) { out.push(row(t, depth)); walk(t.code, depth + 1); } };
    // a reader who sees only part of the tree (a manager below the top) starts from each territory whose parent they cannot see
    const codes = new Set(ts.map((t) => t.code));
    for (const t of ts.filter((x) => x.kind !== "overlay" && (x.parent === null || !codes.has(x.parent)))) { out.push(row(t, 1)); walk(t.code, 2); }
    for (const t of ts.filter((x) => x.kind === "overlay")) out.push(row(t, 1));
    return out;
  }
  private territoriesPage(): string {
    const X = this.X;
    const models = X.models.slice().reverse().map((m) => {
      const a = [this.btn(`model:${m.id}`, this.model === m.id ? "wf_hide" : "cm_details", "link")];
      return [`<strong>${fcEsc(m.name)}</strong><br><span class="note"><bdi>${fcEsc(m.id)}</bdi></span>`, `${this.c.chip(FC_MODEL_CHIP[m.state as keyof typeof FC_MODEL_CHIP])} ${fcEsc(this.t(`fc_ms_${m.state}`))}`,
        fcEsc(m.from ? this.t("fc_dates", { from: m.from, to: m.to ?? "…" }) : "—"), fcEsc(this.person(m.preparedBy)), fcEsc(m.approvedBy ? this.person(m.approvedBy) : "—"), this.acts(a)];
    });
    const open = this.openModel();
    const tree = open ? this.treeRows(open.territories, (t, depth) => [`<span class="co-tree" data-depth="${Math.min(depth, 6)}">${this.terrCell(open.territories, t.code)}</span>`, fcEsc(this.t(`fc_kind_${t.kind}`)),
      fcEsc([...t.accounts.map((a) => this.accName(a)), ...t.countries, ...t.industries].join(", ") || this.t("fc_rest")), fcEsc(this.person(t.owner)), fcEsc(t.members.map((p) => this.person(p)).join(", "))]) : [];
    let plan = "";
    if (open?.state === "planning") {
      const sim = X.sims.find((s) => s.model === open.id), day = (this.f["sday"] ?? "").trim() || fcQuarterStart(fcQuarterOf(this.c.today));
      const simRows = sim ? sim.rows.map((r) => [fcEsc(this.accName(r.account)), `<bdi>${fcEsc(r.before ?? "—")}</bdi>`, `<bdi>${fcEsc(r.after ?? "—")}</bdi>`, this.m(r.open)]) : [];
      const live = !sim ? "" : open.preparedBy === this.who ? this.why("fc_why_own_model") : this.can("approve") ? this.btn(`activate:${open.id}`, "fc_activate", "primary", { day: sim.day }) : this.why("fc_why_manager_approves");
      plan = this.section("fc_planning", `${this.can("plan") ? `${this.gridHtml("fcg_t")}<div class="acl-acts">${this.btn("territories", "fc_save_territories", "primary")}</div>` : ""}
        <div class="acl-form">${this.field("fcSday", "sday", "fc_col_from", "fc_hint_day", "numeric")}</div><div class="acl-acts">${this.can("plan") ? this.btn(`simulate:${open.id}`, "fc_simulate", "secondary", { day }) : ""}</div>
        ${sim ? `<h3>${fcEsc(this.t("fc_sim_of", { day: sim.day, n: sim.rows.length }))}</h3>${simRows.length ? this.table(["fc_col_account", "fc_col_before", "fc_col_after", "fc_col_open"], simRows, [3]) : this.none("fc_sim_nothing")}<p class="note">${fcEsc(this.t("fc_fingerprint"))} <bdi class="of-nowrap">${fcEsc(sim.fingerprint.slice(0, 16))}</bdi></p><div class="acl-acts">${live}</div>` : ""}`, "fc_planning_rule");
    }
    const newModel = this.can("plan") && !X.models.some((m) => m.state === "planning") ? `<div class="acl-form">${this.field("fcMn", "mname", "fc_col_name", "fc_hint_model")}</div><div class="acl-acts">${this.btn("newmodel", "fc_new_model")}</div>` : "";
    const moves = X.moves.slice().reverse().map((mv) => [fcEsc(this.accName(mv.account)), `<bdi>${fcEsc(mv.to)}</bdi>`, fcEsc(mv.from), fcEsc(this.t(`fc_reason_${mv.reason}`)),
      `${this.c.chip(FC_MOVE_CHIP[mv.state])} ${fcEsc(this.t(`fc_mv_${mv.state}`))}${mv.answer ? `<br><span class="note">${fcEsc(mv.answer)}</span>` : ""}`]);
    const waiting = X.moves.filter((x) => x.state === "waiting" && x.askedBy !== this.who);
    const decide = waiting.length && this.can("approve") ? `<h3>${fcEsc(this.t("fc_decide_move"))}</h3><div class="acl-form">${this.select("fcMv", "mv", "fc_col_move", waiting.map((x) => [x.id, `${this.accName(x.account)} → ${x.to} · ${x.from}`] as [string, string]))}${this.field("fcMa", "manswer", "fc_col_answer", "fc_hint_answer")}</div><div class="acl-acts">${this.btn("mok", "fc_allow", "primary")}${this.btn("mno", "fc_refuse")}</div>` : "";
    const liveTs = this.live().filter((t) => t.kind !== "overlay");
    const ask = this.can("plan") && liveTs.length ? `<div class="acl-form">${this.select("fcMac", "macc", "fc_col_account", this.c.crm().liveAccounts().map((a) => [a.id, `${a.name} · ${X.territoryOf(a.id) ?? "—"}`] as [string, string]))}${this.select("fcMto", "mto", "fc_col_territory", liveTs.map((t) => [t.code, `${t.code} · ${t.name}`] as [string, string]))}${this.field("fcMf", "mfrom", "fc_col_from", "fc_hint_day", "numeric")}${this.select("fcMr", "mreason", "fc_col_reason", FC_REASONS.map((r) => [r, this.t(`fc_reason_${r}`)] as [string, string]))}</div><div class="acl-acts">${this.btn("askmove", "fc_ask_move")}</div>` : "";
    return `${this.top("crm_territories")}${this.section("fc_models", `${models.length ? this.table(["fc_col_model", "wf_col_state", "fc_col_dates", "fc_col_prepared", "fc_col_approved", "of_col_action"], models) : this.none("fc_no_model")}${newModel}`, "fc_models_rule")}
      ${open ? this.section("fc_tree_of", this.table(["fc_col_territory", "fc_col_kind", "fc_col_takes", "fc_col_owner", "fc_col_members"], tree)) : ""}${this.mapSection(open)}${plan}
      ${this.section("fc_moves", `${moves.length ? this.table(["fc_col_account", "fc_col_territory", "fc_col_from", "fc_col_reason", "wf_col_state"], moves) : this.none()}${decide}${ask}`, "fc_moves_rule")}`;
  }
  /** The customer map on LynkMap: each customer is a button with its territory's number; customers too close together are one mark. */
  private mapSection(open: TerritoryModel | undefined): string {
    const X = this.X, M = this.tm, dots = M.dots(open), missing = M.missing(), geo = (open?.territories ?? []).filter((t) => t.kind !== "overlay");
    const no = this.numbers(geo), say = (ids: readonly string[]): string => ids.map((a) => this.accName(a)).join(", "), chosen = this.chosenOn(dots);
    // The page is put on the screen right after this text is made, and before anything is painted: then the map takes its place.
    if (dots.length && typeof document !== "undefined") queueMicrotask(() => this.mapShow());
    const map = dots.length ? `<div class="fcm-map" id="fcmMap"></div><div class="acl-acts">${this.btn("view", "fcm_view")}${chosen.length ? this.btn("none", "acl_choose_none") : ""}</div>` : "";
    const pick = !dots.length ? "" : chosen.length ? `<p aria-live="polite"><strong>${fcEsc(this.t("fcm_chosen", { n: chosen.length }))}</strong> ${fcEsc(say(chosen))}</p>` : `<p class="note">${fcEsc(this.t("fcm_pick"))}</p>`;
    const give = !chosen.length || !this.can("plan") ? "" : open?.state === "planning" ? `<div class="acl-form">${this.select("fcMg", "mgive", "fc_col_territory", this.takers(geo).map((t) => [t.code, `${t.code} · ${t.name}`] as [string, string]))}</div><div class="acl-acts">${this.btn("give", "fcm_give", "primary")}</div>` : this.why("fcm_why_planning");
    const rows = open ? this.treeRows(geo, (t, depth) => { const b = M.balance(open).find((x) => x.territory === t.code)!; return [`<span class="co-tree" data-depth="${Math.min(depth, 6)}"><span class="fcm-n">${no.get(t.code)}</span> ${this.terrCell(geo, t.code)}</span>`, `${b.customers}${b.unplaced ? `<br><span class="note">${fcEsc(this.t("fcm_col_missing"))}: ${b.unplaced}</span>` : ""}`, b.across_m === null ? "—" : fcEsc(this.t("fcm_km", { n: Math.round(b.across_m / 1000).toLocaleString("en") }))]; }) : [];
    const known = this.c.crm().people.some((p) => p.id === this.who);
    return this.section("fcm_title", `${map}${pick}${give}${rows.length && dots.length ? this.table(["fc_col_territory", "of_fig_customers", "fcm_col_across"], rows, [1, 2]) : ""}
      ${missing.length ? `<p class="note">${fcEsc(this.t("fcm_missing", { n: missing.length }))} ${fcEsc(say(missing.slice(0, 5)))}${missing.length > 5 ? "…" : ""}</p>` : ""}
      ${known && X.crm.liveAccounts().length ? `<h3>${fcEsc(this.t("fcm_places"))}</h3><p class="note">${fcEsc(this.t("fcm_places_rule"))}</p>${this.gridHtml("fcg_m")}<div class="acl-acts">${this.btn("places", "fcm_save")}</div>` : ""}`, "fcm_rule");
  }
  private numbers(geo: readonly Territory[]): Map<string, number> { return new Map(this.treeRows(geo, (t) => [t.code]).map((r, i) => [r[0]!, i + 1])); }
  /** The map in its place on the page, with its marks put together for how near it is. Called after each drawing and each move. */
  private mapShow(): void {
    const slot = document.getElementById("fcmMap"); if (!slot) return;
    const lang = slot.closest<HTMLElement>("[lang]")?.lang || "en";
    if (!this.fm || this.fmLang !== lang) {
      this.fmLang = lang; let names: Intl.DisplayNames | null = null; try { names = new Intl.DisplayNames([lang, "en"], { type: "region" }); } catch { /* the country's code stays */ }
      this.fm = new FleetMap({ t: { in: () => this.t("fcm_in"), out: () => this.t("fcm_out"), all: () => this.t("of_show_all") }, dark: () => !!document.querySelector("#fcmMap")?.closest(".dark"), locale: () => lang, font: "Inter, sans-serif", still: () => matchMedia("(prefers-reduced-motion: reduce)").matches, world: () => mwScene((cc) => names?.of(cc) ?? cc), moved: () => this.mapShow() }, null);
    }
    const m = this.openModel(), dots = this.tm.dots(m), at = dots.map((d) => d.at), key = dots.map((d) => d.account + d.at.join()).join(";");
    if (!this.fm.ready(slot, key, at)) return;
    const no = this.numbers((m?.territories ?? []).filter((t) => t.kind !== "overlay")), num = (t: string | null): string => (t ? String(no.get(t) ?? "–") : "–");
    const marks = fmGroups(this.fm.spots(at)).map((g): FmMark => {
      const all = g.map((i) => dots[i]!), ids = all.map((d) => d.account), one = all.length === 1;
      return { id: `c${ids[0]}`, at: one ? all[0]!.at : [Math.round(all.reduce((n, d) => n + d.at[0], 0) / all.length), all[0]!.at[1]], text: one ? num(all[0]!.territory) : `×${all.length}`, look: one ? "moving" : "many",
        press: { act: `of:fc:cust:${ids.join("+")}`, name: `${ids.map((a) => this.accName(a)).join(", ")}${one && all[0]!.territory ? ` · ${all[0]!.territory}` : ""}`, on: ids.every((a) => this.picked.includes(a)) || (ids.some((a) => this.picked.includes(a)) ? "mixed" : false) } };
    });
    this.fm.show(slot, { key, label: this.t("fcm_title"), marks, fit: at, toward: dots.filter((d) => this.last.includes(d.account)).map((d) => d.at) });
    if (this.back) { this.back = false; [...slot.querySelectorAll<HTMLElement>("button.fm-mark")].find((b) => (b.dataset["act"] ?? "").split(":")[3]!.split("+").includes(this.last[0] ?? ""))?.focus({ preventScroll: true }); }
  }
  /** The territories that can take chosen customers: those with countries or a list of their own (terrmap.ts give). */
  private takers(ts: readonly Territory[]): Territory[] { return ts.filter((t) => t.kind !== "overlay" && (t.countries.length || t.accounts.length)); }
  private chosenOn(dots: readonly { account: string }[]): string[] { return dots.map((d) => d.account).filter((a) => this.picked.includes(a)); }
  private openModel(): TerritoryModel | undefined { const X = this.X; return X.model(this.model) ?? X.models.find((m) => m.state === "planning") ?? X.modelOn(this.c.today); }
  private quotasPage(): string {
    const X = this.X, period = this.period(), plans = X.plans.filter((p) => p.period === period), open = X.plan(this.plan) ?? plans.at(-1);
    const head = `<div class="acl-form">${this.field("fcPer", "period", "fc_col_period", "fmt:quarter", "text")}${this.select("fcSc", "scenario", "fc_col_scenario", FC_SCENARIOS.map((s) => [s, this.t(`fc_sc_${s}`)] as [string, string]))}</div><div class="acl-acts">${this.can("plan") ? this.btn("newplan", "fc_new_plan") : ""}</div>`;
    const list = plans.slice().reverse().map((p) => [`<strong>${fcEsc(this.t(`fc_sc_${p.scenario}`))}</strong><br><span class="note"><bdi>${fcEsc(p.id)}</bdi></span>`, `${this.c.chip(FC_PLAN_CHIP[p.state as keyof typeof FC_PLAN_CHIP])} ${fcEsc(this.t(`fc_ps_${p.state}`))}`,
      fcEsc(this.person(p.preparedBy)), fcEsc(p.approvedBy ? this.person(p.approvedBy) : "—"), this.acts([this.btn(`plan:${p.id}`, open?.id === p.id ? "fc_shown" : "fc_show", "link")])]);
    let body = "";
    if (open) {
      const rows = X.planView(open.id).map((r) => [`<span class="co-tree" data-depth="${Math.min(r.depth + 1, 6)}">${this.terrCell(this.live(), r.territory)}</span>`, this.m(r.target), this.m(r.capacity), this.m(r.gap), fcEsc(fcPct(r.coverBp)), this.m(r.open), fcEsc(fcPct(r.pipelineBp))]);
      const people = open.people.map((x) => [fcEsc(this.person(x.person)), `<bdi>${fcEsc(x.territory)}</bdi>`, fcEsc(X.staff.joined(x.person) ?? "—"), fcEsc(X.rampShares(x.person, period).map((s) => fcPct(s)).join(" · ")), this.m(x.full), this.m(X.ramped(x.person, x.full, period)),
        (() => { const h = open.handed.find((y) => y.person === x.person); return !h ? "—" : h.ok ? `${this.c.chip("confirmed")} ${fcEsc(this.t("fc_handed"))}` : `${this.c.chip("failed")} ${fcEsc(this.t(h.why === "cm_why_person" ? "fc_why_person" : h.why))}`; })()]);
      const edit = open.state === "draft" && this.can("plan") ? `<h3>${fcEsc(this.t("fc_targets"))}</h3>${this.gridHtml("fcg_q")}<h3>${fcEsc(this.t("fc_people"))}</h3>${this.gridHtml("fcg_p")}<div class="acl-acts">${this.btn("saveplan", "fc_save_plan", "primary")}</div>` : "";
      const approve = open.state === "draft" ? (open.preparedBy === this.who ? this.why("fc_why_own_plan") : this.can("approve") ? this.acts([this.btn(`approveplan:${open.id}`, "fc_approve_plan", "primary")]) : this.why("fc_why_manager_approves")) : "";
      body = this.section("fc_plan_of", `<p>${fcEsc(this.t("fc_plan_line", { scenario: this.t(`fc_sc_${open.scenario}`), period, state: this.t(`fc_ps_${open.state}`) }))}</p>
        ${this.table(["fc_col_territory", "fc_col_target", "fc_col_capacity", "fc_col_gap", "fc_col_covered", "fc_col_open", "fc_col_pipe_cover"], rows, [1, 2, 3, 4, 5, 6])}
        ${people.length ? this.table(["fc_col_person", "fc_col_territory", "fc_col_joined", "fc_col_ramp", "fc_col_full", "fc_col_quota", "fc_col_commission"], people, [4, 5]) : this.none("fc_no_people")}${edit}${approve}`, "fc_quota_rule");
    }
    const cmp = X.compare(period).map((r) => [fcEsc(this.t(`fc_sc_${r.scenario}`)), fcEsc(this.t(`fc_ps_${r.state}`)), this.m(r.target), this.m(r.capacity), this.m(r.target - r.capacity)]);
    return `${this.top("crm_quotas")}${this.section("fc_plans", `${head}${list.length ? this.table(["fc_col_scenario", "wf_col_state", "fc_col_prepared", "fc_col_approved", "of_col_action"], list) : this.none("fc_no_plan")}`)}${body}
      ${this.section("fc_compare", cmp.length ? this.table(["fc_col_scenario", "wf_col_state", "fc_col_target", "fc_col_capacity", "fc_col_gap"], cmp, [2, 3, 4]) : this.none("fc_no_plan"), "fc_compare_rule")}`;
  }
  private figuresTable(rows: readonly FcRow[], ts: readonly Territory[]): string {
    const out = this.treeRows(ts.filter((t) => rows.some((r) => r.territory === t.code)), (t) => {
      const r = rows.find((x) => x.territory === t.code)!, call = r.override ? `${this.m(r.override.commit)} / ${this.m(r.override.best_case)}<br><span class="note">${fcEsc(this.t("fc_overridden"))}</span>` : r.submitted ? `${this.m(r.submitted.commit)} / ${this.m(r.submitted.best_case)}` : fcEsc(this.t("fc_not_called"));
      return [`<span class="co-tree" data-depth="${Math.min(r.depth + 1, 6)}">${this.terrCell(ts, r.territory)}</span>`, this.m(r.computed.closed), this.m(r.computed.commit), this.m(r.computed.best_case), this.m(r.computed.pipeline), call, `<strong>${this.m(r.effective.commit)}</strong>`];
    });
    return this.table(["fc_col_territory", "fc_cat_closed", "fc_cat_commit", "fc_cat_best_case", "fc_cat_pipeline", "fc_col_call", "fc_col_effective"], out, [1, 2, 3, 4, 6]);
  }
  private forecastPage(): string {
    const X = this.X, period = this.period(), ts = this.live(), seen = X.visible(this.who), rows = X.rollup(period).filter((r) => seen.includes(r.territory)), { lines, other } = X.lines(period);
    const mine = lines.filter((l) => { const d = this.c.deals().byId(l.deal); return d && (d.owner === this.who || d.team.some((m) => m.who === this.who)); });
    const deals = mine.map((l) => [fcEsc(l.name), fcEsc(this.accName(l.account)), `<bdi>${fcEsc(l.territory)}</bdi>`, fcEsc(this.t(`of_stage_${l.stage}`)),
      this.m(l.amount) + (l.orig ? `<br><span class="note"><bdi>${fcEsc(this.inCur(l.orig.amount, l.orig.currency))}</bdi> · ${fcEsc(this.t("fc_at_rate", { r: this.rateText(l.orig.num, l.orig.den), d: l.orig.from }))}</span>` : ""),
      l.stage === "won" || l.stage === "lost" ? fcEsc(this.t(`fc_cat_${l.category}`)) : `<select id="fcCat${l.n}" class="fc-cat" aria-label="${fcEsc(this.t("fc_col_category"))}" data-in="of:fc:cat:${l.n}">${FC_OPEN_CATEGORIES.map((c) => `<option value="${c}"${c === l.category ? " selected" : ""}>${fcEsc(this.t(`fc_cat_${c}`))}</option>`).join("")}</select>`]);
    const owned = ts.filter((t) => t.owner === this.who && t.kind !== "overlay");
    const submit = owned.length ? `<h3>${fcEsc(this.t("fc_submit"))}</h3><div class="acl-form">${this.select("fcCt", "cterr", "fc_col_territory", owned.map((t) => [t.code, `${t.code} · ${t.name}`] as [string, string]))}${this.field("fcCc", "ccommit", "fc_cat_commit", "fc_hint_amount", "decimal")}${this.field("fcCb", "cbest", "fc_cat_best_case", "fc_hint_amount", "decimal")}</div><div class="acl-acts">${this.btn("submit", "fc_submit", "primary")}</div>` : "";
    const below = ts.filter((t) => t.kind !== "overlay" && t.owner !== this.who && (this.role() === "owner" || owned.some((o) => fcSubtree(ts, o.code).includes(t.code))));
    const over = below.length && this.can("override") ? `<h3>${fcEsc(this.t("fc_override"))}</h3><div class="acl-form">${this.select("fcOt", "oterr", "fc_col_territory", below.map((t) => [t.code, `${t.code} · ${t.name}`] as [string, string]))}${this.field("fcOc", "ocommit", "fc_cat_commit", "fc_hint_amount", "decimal")}${this.field("fcOb", "obest", "fc_cat_best_case", "fc_hint_amount", "decimal")}${this.field("fcOr", "oreason", "fc_col_reason", "fc_hint_override")}</div><div class="acl-acts">${this.btn("override", "fc_override")}</div>` : "";
    const history = X.overrides.filter((o) => o.period === period && seen.includes(o.territory)).slice().reverse().map((o) => [`<bdi>${fcEsc(o.territory)}</bdi>`, `${this.m(o.was.commit)} / ${this.m(o.was.best_case)}`, `${this.m(o.commit)} / ${this.m(o.best_case)}`, fcEsc(o.reason), fcEsc(`${this.person(o.by)} · ${o.at}`)]);
    const overlays = X.overlayFigures(period).map((o) => [this.terrCell(ts, o.territory), this.m(o.figures.closed), this.m(o.figures.commit), this.m(o.figures.best_case), this.m(o.figures.pipeline)]);
    const snaps = X.snapshots.filter((s) => s.period === period).slice().reverse().map((s) => [fcEsc(s.day), `<bdi>${fcEsc(s.id)}</bdi>`, String(s.lines.length), `<bdi class="of-nowrap">${fcEsc(s.fingerprint.slice(0, 12))}</bdi>`, this.acts([this.btn(`snap:${s.id}`, this.snap === s.id ? "wf_hide" : "fc_check", "link")])]);
    const open = X.snapshots.find((s) => s.id === this.snap);
    const check = open ? (() => { const r = X.recheck(open.id), acc = X.accuracy(open.id).filter((a) => seen.includes(a.territory));
      return `${noticeHtml(this.t, r.same ? { level: "success", text: this.t("fc_same", { fp: open.fingerprint.slice(0, 12) }) } : { level: "error", text: this.t("fc_not_same"), how: this.t("fc_not_same_how") })}
        ${this.table(["fc_col_territory", "fc_col_call", "fc_col_won", "fc_col_diff", "fc_col_accuracy"], acc.map((a) => [this.terrCell(open.territories, a.territory), this.m(a.call), this.m(a.won), this.m(a.diff), fcEsc(fcPct(a.accuracyBp))]), [1, 2, 3, 4])}`; })() : "";
    return `${this.top("crm_forecast")}<div class="acl-form">${this.field("fcPer", "period", "fc_col_period", "fmt:quarter")}</div>
      ${this.section("fc_rollup", rows.length ? this.figuresTable(rows, ts) : this.none("fc_none_seen"), "fc_rollup_rule")}
      ${this.section("fc_my_deals", `${deals.length ? this.table(["fc_col_deal", "fc_col_account", "fc_col_territory", "fc_col_stage", "fc_col_amount", "fc_col_category"], deals, [4]) : this.none("fc_no_deals")}${submit}`, "fc_categories_rule")}
      ${over || history.length ? this.section("fc_overrides", `${history.length ? this.table(["fc_col_territory", "fc_col_was", "fc_col_now", "fc_col_reason", "fc_col_by"], history) : this.none()}${over}`, "fc_override_rule") : ""}
      ${overlays.length ? this.section("fc_overlays", this.table(["fc_col_territory", "fc_cat_closed", "fc_cat_commit", "fc_cat_best_case", "fc_cat_pipeline"], overlays, [1, 2, 3, 4]), "fc_overlay_rule") : ""}
      ${other.length ? this.section("fc_other", this.table(["fc_col_deal", "fc_col_currency", "fc_col_amount"], other.map((l) => [fcEsc(l.name), `<bdi>${fcEsc(l.currency)}</bdi>`, `<bdi>${fcEsc(this.inCur(l.amount, l.currency))}</bdi>`]), [2]), "fc_other_rule") : ""}
      ${this.ratesPart()}${this.estimatePart(period)}${this.partnersPart(period)}
      ${this.section("fc_snapshots", `${snaps.length ? this.table(["fc_col_day", "fc_col_snapshot", "fc_col_lines", "fc_col_fingerprint", "of_col_action"], snaps, [2]) : this.none("fc_no_snapshot")}${this.can("plan") ? `<div class="acl-acts">${this.btn("snapshot", "fc_take_snapshot", "primary")}</div>` : ""}${check}`, "fc_snapshot_rule")}`;
  }
  /** The organisation's own dated rates: the list, and several typed at once by an owner or manager. */
  private ratesPart(): string {
    const X = this.X, rows = X.rates.slice().sort((a, b) => (a.currency + a.from < b.currency + b.from ? -1 : 1)).map((r) => [`<bdi>${fcEsc(r.currency)}</bdi>`, `<bdi>${fcEsc(r.from)}</bdi>`,
      `<bdi>${fcEsc(`1 ${r.currency} = ${this.rateText(r.num, r.den)} ${X.currency}`)}</bdi>`, fcEsc(this.t(`fc_src_${r.source}`)), fcEsc(this.person(r.by))]);
    const add = this.can("rates") ? `${this.gridHtml("fcg_r")}<div class="acl-acts">${this.btn("rates", "fc_save_rates", "primary")}</div>` : "";
    return this.section("fc_rates", `${rows.length ? this.table(["fc_col_currency", "fc_col_from", "fc_col_rate", "fc_col_source", "fc_col_by"], rows) : this.none("fc_no_rates")}${add}`, "fc_rates_rule");
  }
  /** The estimate from history: always labelled an estimate, never a call. */
  private estimatePart(period: string): string {
    const e = this.X.estimate(period), pct = (bp: number | null): string => (bp === null ? "—" : fcPct(bp));
    const rows = e.rows.map((r) => [fcEsc(this.t(`of_stage_${r.stage}`)), this.m(r.open), fcEsc(String(r.reached)), fcEsc(String(r.won)), fcEsc(pct(r.rateBp)), r.estimate === null ? fcEsc(this.t("fc_too_few")) : this.m(r.estimate)]);
    const sum = `<p class="note"><strong>${fcEsc(this.t("fc_estimate_total", { a: this.c.money(e.estimated) }))}</strong>${e.notEstimated ? ` · ${fcEsc(this.t("fc_not_estimated", { a: this.c.money(e.notEstimated) }))}` : ""} · ${fcEsc(this.t("fc_history_n", { n: e.history }))}</p>`;
    return this.section("fc_estimate", `<p class="of-sample">${this.c.icon("ui-info")}<span>${fcEsc(this.t("fc_estimate_label"))}</span></p>${this.table(["fc_col_stage", "fc_col_open", "fc_col_reached", "fc_col_won", "fc_col_rate_won", "fc_col_estimate"], rows, [1, 2, 3, 4, 5])}${sum}`, "fc_estimate_rule");
  }
  /** Partner deals by partner beside the direct ones, when the partner channel is used. */
  private partnersPart(period: string): string {
    const pt = this.c.partners?.() ?? null; if (!pt || !pt.partners.length) return "";
    this.X.partnerDoor = fcPartnersFrom(pt);
    const pf = this.X.partnerFigures(period);
    if (!pf.rows.some((r) => r.partner !== FCV.partners.direct)) return "";   // nothing to split until a partner deal is in this period
    const rows = pf.rows.map((r) => [fcEsc(r.partner === FCV.partners.direct ? this.t("fc_direct") : r.name), this.m(r.figures.closed), this.m(r.figures.commit), this.m(r.figures.best_case), this.m(r.figures.pipeline)]);
    rows.push([`<strong>${fcEsc(this.t("of_total"))}</strong>`, this.m(pf.total.closed), this.m(pf.total.commit), this.m(pf.total.best_case), this.m(pf.total.pipeline)]);
    return this.section("fc_partner_deals", this.table(["fc_col_partner", "fc_cat_closed", "fc_cat_commit", "fc_cat_best_case", "fc_cat_pipeline"], rows, [1, 2, 3, 4]), "fc_partner_deals_rule");
  }
  private statPage(): string {
    const X = this.X, period = this.period(), ts = this.live(), rows = X.statRows(period, this.who);
    const out = this.treeRows(ts.filter((t) => rows.some((r) => r.territory === t.code)), (t) => {
      const r = rows.find((x) => x.territory === t.code)!;
      return [`<span class="co-tree" data-depth="${Math.min(r.depth + 1, 6)}">${this.terrCell(ts, r.territory)}</span>`, this.m(r.quota), this.m(r.computed.closed), fcEsc(r.quota ? fcPct(Math.round((r.computed.closed * 10000) / r.quota)) : "—"), this.m(r.effective.commit), this.m(r.computed.pipeline)];
    });
    return `${this.top("stat_forecast")}<div class="acl-form">${this.field("fcPer", "period", "fc_col_period", "fmt:quarter")}</div>${this.section("fc_rollup", out.length ? this.table(["fc_col_territory", "fc_col_quota", "fc_cat_closed", "fc_col_attained", "fc_col_effective", "fc_cat_pipeline"], out, [1, 2, 3, 4, 5]) : this.none("fc_none_seen"))}<div class="acl-acts">${this.btn("go:crm_forecast", "fc_open_in_crm")}</div>`;
  }
  private hrPage(): string {
    const X = this.X, period = this.period(), rows = X.rampRows(period).map((r) => [fcEsc(this.person(r.person)), `<bdi>${fcEsc(r.territory)}</bdi>`, fcEsc(r.joined || "—"), fcEsc(r.shares.map((s) => fcPct(s)).join(" · ")), this.m(r.full), this.m(r.quota)]);
    return `${this.top("hr_quotas")}<div class="acl-form">${this.field("fcPer", "period", "fc_col_period", "fmt:quarter")}</div>${this.section("fc_people", rows.length ? this.table(["fc_col_person", "fc_col_territory", "fc_col_joined", "fc_col_ramp", "fc_col_full", "fc_col_quota"], rows, [4, 5]) : this.none("fc_no_approved"))}`;
  }

  // ---- the sample (labelled Sample) ----------------------------------------------------------------------------------------------------
  private loadSample(): void {
    const X = this.X; if (X.models.length) { this.sampleOn = true; return; }
    const crm = this.c.crm(), D = this.c.deals(), q = fcQuarterOf(this.c.today), qs = fcQuarterStart(q), J = "u-jean", O = "u-owner", A = "u-amina";
    if (!crm.liveAccounts().length) crm.loadSample(O);
    const back = (months: number): string => { const y = Number(qs.slice(0, 4)), mo = Number(qs.slice(5, 7)) - 1 - months, d = new Date(Date.UTC(y, mo, 12)); return d.toISOString().slice(0, 10); };
    this.list.list = [{ id: J, joined: back(40) }, { id: A, joined: back(2) }, { id: O, joined: back(60) }];
    const T = (code: string, name: string, parent: string | null, countries: string[], owner: string, kind = "geography", industries: string[] = []) =>
      ({ code, name: this.t(name), parent, kind, accounts: [], countries, industries, owner, members: [] });
    const m = X.newModel(this.t("fc_s_model"), J);
    if (!m.ok) return;
    for (const t of [T("GLOBAL", "fc_s_global", null, [], O), T("EMEA", "fc_s_emea", "GLOBAL", ["GB", "IE", "DE", "FR", "RW"], J), T("UK-I", "fc_s_uki", "EMEA", ["GB", "IE"], A), T("CONT", "fc_s_cont", "EMEA", ["DE", "FR"], A),
      T("AMER", "fc_s_amer", "GLOBAL", ["US", "CA", "BR", "MX"], J), T("NA", "fc_s_na", "AMER", ["US", "CA"], A), T("APAC", "fc_s_apac", "GLOBAL", ["IN", "JP", "SG"], J),
      T("OV-TRANS", "fc_s_transport", null, [], A, "overlay", ["Transport"])]) X.setTerritory(m.id!, t, J);
    X.simulate(m.id!, qs, J); X.activate(m.id!, O);
    if (!D.pipeline("FC")) D.savePipeline({ id: "FC", name: this.t("fc_s_pipeline"), chances: {}, exit: {}, playbook: {} }, O);
    const close = `${q.slice(0, 4)}-${String(Number(q.slice(6)) * 3).padStart(2, "0")}-${Number(q.slice(6)) === 1 || Number(q.slice(6)) === 4 ? "31" : "30"}`;
    const by = (name: string): string => crm.liveAccounts().find((a) => normalise(a.name) === normalise(name))?.id ?? "";
    const deal = (name: string, acc: string, amount: number, stages: string[]): number => {
      const r = D.open({ name: this.t(name), account: by(acc), pipeline: "FC", amount, currency: X.currency, close, owner: A }, A); if (!r.ok) return 0;
      const n = Number(r.id); for (const s of stages) D.move(n, s, A, s === "won" ? { reason: "price" } : undefined); return n;
    };
    const d1 = deal("fc_s_deal_1", "Halden Retail", 12_000_000, ["qualified", "proposal"]); deal("fc_s_deal_2", "Halden Devices", 3_000_000, ["qualified", "proposal", "won"]);
    deal("fc_s_deal_3", "Halden Logistics Ltd.", 8_000_000, ["qualified"]); const d4 = deal("fc_s_deal_4", "Halden France", 6_000_000, ["qualified", "proposal"]);
    deal("fc_s_deal_5", "Halden Cloud", 20_000_000, ["qualified", "proposal"]); deal("fc_s_deal_6", "Halden Labs", 5_000_000, ["qualified", "proposal", "won"]);
    deal("fc_s_deal_7", "Halden Services", 9_000_000, ["qualified"]);
    if (d1) X.setCategory(d1, "commit", A); if (d4) X.setCategory(d4, "commit", A);
    // History for the estimate: deals closed in the months before this quarter (four won, three lost at different stages).
    for (const [i, stages] of ([[1, ["qualified", "proposal", "won"]], [2, ["qualified", "proposal", "won"]], [3, ["qualified", "proposal", "won"]], [4, ["qualified", "won"]],
      [5, ["qualified", "proposal", "lost"]], [6, ["qualified", "lost"]], [7, ["lost"]]] as const)) {
      const r = D.open({ name: this.t("fc_s_past", { n: i }), account: by("Halden Retail"), pipeline: "FC", amount: 4_000_000, currency: X.currency, close: back(i), owner: A }, A);
      if (r.ok) for (const st of stages) D.move(Number(r.id), st, A, st === "won" ? { reason: "price" } : st === "lost" ? { reason: "timing" } : undefined);
    }
    // A deal in another currency, joined at a sample rate typed with its source (the sample rates table, labelled Sample).
    const fx = X.currency === "EUR" ? "USD" : "EUR", num = sampleQuote(fx, X.currency, 10000);
    const fr = D.open({ name: this.t("fc_s_deal_fx"), account: by("Halden France"), pipeline: "FC", amount: 5_000_000, currency: fx, close, owner: A }, A);
    if (fr.ok) D.move(Number(fr.id), "qualified", A);
    if (num) X.setRate({ currency: fx, from: qs, num, den: 10000, source: "agreed" }, J);
    const p = X.newPlan(q, "base", J);
    if (p.ok) {
      for (const [c, n] of [["GLOBAL", 60_000_000], ["EMEA", 30_000_000], ["AMER", 25_000_000], ["APAC", 5_000_000], ["UK-I", 15_000_000], ["CONT", 15_000_000], ["NA", 25_000_000]] as const) X.setTarget(p.id!, c, n, J);
      X.setPerson(p.id!, { person: A, territory: "UK-I", full: 30_000_000 }, J); X.setPerson(p.id!, { person: J, territory: "APAC", full: 6_000_000 }, J);
      X.approvePlan(p.id!, O);
    }
    X.submit(q, "UK-I", { commit: 15_000_000, best_case: 18_000_000 }, A);
    X.override(q, "CONT", { commit: 0, best_case: 6_000_000 }, this.t("fc_s_why_override"), J);
    X.snapshot(q, J);
    // Sample places: the middle of the sample customers' cities, typed like anyone would.
    for (const [name, at] of [["Halden Group", "47.6062, -122.3321"], ["Halden Cloud", "45.5152, -122.6784"], ["Halden Labs", "43.6532, -79.3832"], ["Halden Mexico", "19.4326, -99.1332"], ["Halden Brasil", "-23.5505, -46.6333"],
      ["Halden Devices", "53.3498, -6.2603"], ["Halden Retail", "51.5072, -0.1276"], ["Halden France", "48.8566, 2.3522"], ["Halden Logistics", "53.5511, 9.9937"], ["Halden Africa", "-1.9441, 30.0619"], ["Halden Software", "12.9716, 77.5946"], ["Halden Finance", "1.3521, 103.8198"]] as const) this.tm.set(by(name), tmPlace(at), J);
    const mv = crm.liveAccounts().find((a) => a.country === "RW");
    if (mv) X.askMove({ account: mv.id, to: "UK-I", from: this.c.today, reason: "workload" }, J);
    this.f["period"] = q; this.who = J; this.sampleOn = true;
  }

  reset(): void { this.note = null; this.snap = ""; }

  // ---- buttons and typing ---------------------------------------------------------------------------------------------------------------
  private jump: string | null = null;
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  private rowsSave(id: string, one: (r: GridRow) => { ok: boolean; why?: string }): number {
    const g = this.grid(id), probs: (string | null)[] = [], keep: GridRow[] = []; let n = 0;
    for (const r of g.filled()) { const x = one(r); probs.push(x.ok ? null : (x.why ?? "acl_why_state")); if (x.ok) n++; else keep.push(r); }
    if (keep.length) { g.rows = keep; this.probs[id] = probs.filter(Boolean); } else { g.reset(2); this.probs[id] = []; }
    this.note = n ? { ok: true, text: this.t("fc_ok_saved", { n }) } : { ok: false, text: this.t(probs.find(Boolean) ?? "fc_why_nothing") };
    return n;
  }
  private amount(key: string): number { return parseAmount((this.f[key] ?? "").trim(), 2) ?? -1; }
  act(a: string): boolean {
    if (!a.startsWith("of:fc:")) return false;
    const parts = a.split(":"), k = parts[2] ?? "", v = parts[3] ?? "", X = this.X, who = this.who, f = this.f, crm = this.c.crm();
    if (k !== "grid") this.note = null;
    if (k === "sample") this.loadSample();
    else if (k === "go") this.jump = v;
    else if (k === "grid") { const rest = parts.slice(3).join(":"); for (const id of ["fcg_t", "fcg_m", "fcg_q", "fcg_p", "fcg_r"]) { const n = this.grid(id).act(rest); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; if (n >= 0) break; } }
    else if (k === "model") this.model = this.model === v ? "" : v;
    else if (k === "newmodel") { const r = X.newModel(f["mname"] ?? "", who); if (this.said(r, "fc_ok_model")) { this.model = r.id!; f["mname"] = ""; } }
    else if (k === "territories") {
      const m = X.models.find((x) => x.state === "planning"); if (!m) { this.note = { ok: false, text: this.t("fc_why_state") }; return true; }
      const ids = (text: string): string[] => this.listOf(text).map((n) => crm.liveAccounts().find((x) => normalise(x.name) === normalise(n))?.id ?? `?${n}`);
      this.rowsSave("fcg_t", (r) => { const accounts = ids(r["accounts"] ?? ""); if (accounts.some((x) => x.startsWith("?"))) return { ok: false, why: "fc_why_account" };
        return X.setTerritory(m.id, { code: r["code"] ?? "", name: r["name"] ?? "", parent: (r["parent"] ?? "").trim() || null, kind: r["kind"] ?? "geography", accounts, countries: this.listOf((r["countries"] ?? "").toUpperCase()), industries: this.listOf(r["industries"] ?? ""), owner: r["owner"] ?? who, members: [] }, who); });
    }
    else if (k === "places") {
      const n = this.rowsSave("fcg_m", (r) => this.tm.set(r["account"] ?? "", tmPlace(r["place"] ?? ""), who));
      if (n && this.note?.ok !== false) this.note = { ok: true, text: this.t("fcm_ok_places", { n }) };
      this.picked = [];
    }
    else if (k === "cust") { const ids = v.split("+"); this.last = ids; this.back = true; const all = ids.every((a) => this.picked.includes(a)); this.picked = all ? this.picked.filter((a) => !ids.includes(a)) : [...new Set([...this.picked, ...ids])]; }
    else if (k === "view") { const d = this.tm.dots(this.openModel()), at = this.fm?.spots(d.map((x) => x.at)) ?? []; this.picked = [...new Set([...this.picked, ...d.filter((_, i) => at[i]).map((x) => x.account)])]; }
    else if (k === "none") { this.picked = []; this.last = []; }
    else if (k === "give") {
      const m = this.openModel(), code = f["mgive"] || (this.takers(m?.territories ?? [])[0]?.code ?? ""), r = this.tm.give(m?.id ?? "", code, this.chosenOn(this.tm.dots(m)), who);
      if (this.said(r, "fcm_ok_given", { n: r.value ?? 0, name: m?.territories.find((t) => t.code === code)?.name ?? code })) this.picked = [];
    }
    else if (k === "simulate") { const r = X.simulate(v, (f["sday"] ?? "").trim() || fcQuarterStart(fcQuarterOf(this.c.today)), who); this.said(r, "fc_ok_simulated", { n: r.sim?.rows.length ?? 0 }); }
    else if (k === "activate") this.said(X.activate(v, who), "fc_ok_active");
    else if (k === "askmove") { if (this.said(X.askMove({ account: f["macc"] ?? crm.liveAccounts()[0]?.id ?? "", to: f["mto"] ?? "", from: (f["mfrom"] ?? "").trim() || this.c.today, reason: f["mreason"] ?? FC_REASONS[0]! }, who), "fc_ok_asked")) f["mfrom"] = ""; }
    else if (k === "mok" || k === "mno") { const id = f["mv"] || X.moves.find((x) => x.state === "waiting" && x.askedBy !== who)?.id || ""; if (this.said(X.decideMove(id, k === "mok", f["manswer"] ?? "", who), k === "mok" ? "fc_ok_allowed" : "fc_ok_refused")) { f["manswer"] = ""; f["mv"] = ""; } }
    else if (k === "newplan") { const r = X.newPlan(this.period(), f["scenario"] ?? "base", who); if (this.said(r, "fc_ok_plan")) this.plan = r.id!; }
    else if (k === "plan") this.plan = v;
    else if (k === "saveplan") {
      const p = X.plan(this.plan) ?? X.plans.filter((x) => x.period === this.period()).at(-1); if (!p) { this.note = { ok: false, text: this.t("fc_why_missing") }; return true; }
      const a = this.grid("fcg_q").filled().length ? this.rowsSave("fcg_q", (r) => X.setTarget(p.id, r["territory"] ?? "", parseAmount((r["target"] ?? "").trim(), 2) ?? -1, who)) : 0;
      const b = this.grid("fcg_p").filled().length ? this.rowsSave("fcg_p", (r) => X.setPerson(p.id, { person: r["person"] ?? "", territory: r["territory"] ?? "", full: parseAmount((r["full"] ?? "").trim(), 2) ?? -1 }, who)) : 0;
      if (a + b && this.note?.ok) this.note = { ok: true, text: this.t("fc_ok_saved", { n: a + b }) };
    }
    else if (k === "rates") {
      const n = this.rowsSave("fcg_r", (r) => { const q = this.rateOf(r["rate"] ?? ""); if (!q) return { ok: false, why: "fc_why_rate" };
        return X.setRate({ currency: r["currency"] ?? "", from: (r["from"] ?? "").trim(), num: q.num, den: q.den, source: r["source"] ?? "" }, who); });
      if (n && this.note?.ok !== false) this.note = { ok: true, text: this.t("fc_ok_rates", { n }) };
    }
    else if (k === "approveplan") this.said(X.approvePlan(v, who), "fc_ok_plan_approved");
    else if (k === "submit") { if (this.said(X.submit(this.period(), f["cterr"] ?? X.modelOn(this.c.today)?.territories.find((t) => t.owner === who)?.code ?? "", { commit: this.amount("ccommit"), best_case: this.amount("cbest") }, who), "fc_ok_called")) { f["ccommit"] = ""; f["cbest"] = ""; } }
    else if (k === "override") { if (this.said(X.override(this.period(), f["oterr"] ?? "", { commit: this.amount("ocommit"), best_case: this.amount("obest") }, f["oreason"] ?? "", who), "fc_ok_overridden")) { f["ocommit"] = ""; f["obest"] = ""; f["oreason"] = ""; } }
    else if (k === "snapshot") { const r = X.snapshot(this.period(), who); if (this.said(r, "fc_ok_snapshot")) this.snap = r.id!; }
    else if (k === "snap") this.snap = this.snap === v ? "" : v;
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:fc:")) return false;
    const rest = key.slice(6);
    if (rest === "who") { this.who = value; this.note = null; }
    else if (rest.startsWith("cat:")) this.said(this.X.setCategory(Number(rest.slice(4)), value, this.who), "fc_ok_category");
    else if (rest.startsWith("f:")) this.f[rest.slice(2)] = value;
    else if (rest.startsWith("grid:")) { const more = rest.slice(5); for (const id of ["fcg_t", "fcg_m", "fcg_q", "fcg_p", "fcg_r"]) if (this.grid(id).input(more, value)) break; }
    return true;
  }
}
