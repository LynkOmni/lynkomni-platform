/** The cash position and the 13-week cash forecast on screen (enterprise step 9; catalog/treasury.v1.json; Johnny's ERP-11B):
 *  every bank account in its own currency with its last approved reconciliation and the bank lines not yet in the books, the weeks
 *  ahead from open invoices, bills, payroll, recurring journals and typed lines, each line with where it comes from, scenarios that
 *  change only their own copy, a minimum cash balance per currency, and kept snapshots compared with what the banks actually did.
 *  LynkAcc's pages (acc_cash_position, acc_cash_forecast) and LynkStat's door (stat_cash) are drawn only here from LynkAcc's cash
 *  engine (ts/src/cashlive.ts) on the host's books. Words live in web/office (prefix cf_). The host binds data-act (of:cf:...) and
 *  data-in (of:cf:...). */
import { LiveCash, cfPayrollFrom, CF_WEEKS } from "./cashlive.js";
import type { CfForecast, CfKind, CfLine } from "./cashlive.js";
import type { LiveBooks } from "./acclive.js";
import { glDecimals } from "./glcore.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import type { GridRow } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { hintFor } from "./hints.js";
import type { HintKind } from "./hints.js";
import { deliverOutput, outputsHtml, OUTPUT_KINDS } from "./outputs.js";
import type { DocCell, OutDoc, OutputKind } from "./outputs.js";
import { sampleOther, sampleQuote } from "./samplefx.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
type Chip = "queued" | "sent" | "accepted" | "confirmed" | "failed";
export interface CfCtx { t: Tf; money: (minor: number) => string; icon: (id: string) => string; today: string; chip: (s: Chip) => string;
  books: () => LiveBooks;
  /** LynkAcc's treasury flows (ts/src/trslive.ts tsForecastFrom), when the treasury holds instruments. */
  treasury?: () => LiveCash["treasury"];
  /** LynkHR's payroll runs, when LynkHR is used: the forecast takes payroll from them instead of recurring salary journals. */
  payroll?: () => { runs: readonly { id: string; period: string; state: string; total: { net: number; tax: number; social: number; benefits: number } }[] } | null }
/** LynkAcc's two pages and LynkStat's door. */
export const CF_PAGES = ["acc_cash_position", "acc_cash_forecast", "stat_cash"] as const;
/** The people of the sample and their roles; the books' approvals happen under the same ids. */
const CF_PEOPLE = [{ id: "u-owner", role: "owner", name: "of_role_owner" }, { id: "u-jean", role: "manager", name: "of_sample_staff_2" },
  { id: "u-amina", role: "accountant", name: "of_sample_staff_1" }, { id: "u-staff", role: "staff", name: "co_sample_staff" }] as const;
/** Words that already exist elsewhere in LynkOmni with the same meaning are reused, never written twice. */
const CF_SAME: Record<string, string> = {
  cf_accounts: "of_page_acc_banks",
  cf_col_party: "acl_col_party",
  cf_col_ref: "acl_col_reference",
  cf_col_forecast: "co_ver_forecast",
  cf_kind_bank: "of_acct_1020",
  cf_kind_manual: "gl_src_typed",
  cf_kind_recurring: "gl_recurring",
  cf_ok_removed: "gl_ok_removed",
  cf_opening: "iv_opening",
  cf_overdue: "dl_overdue",
  cf_hint_scenario: "cf_s_slow",
  cf_s_bank: "gl_hint_bank",
  cf_s_grant: "cf_hint_reason",
  cf_show: "sc_show",
  cf_tr_journal_template: "gl_recurring",
  cf_tr_manual: "gl_src_typed",
  cf_why_reason: "ct_why_reason",
  cf_why_state: "sd_why_state",
  cf_actual: "of_col_actual",
  cf_allowed: "pa_allowed",
  cf_base: "fc_sc_base",
  cf_col_account: "acl_col_account",
  cf_col_action: "of_col_action",
  cf_col_amount: "of_col_amount",
  cf_col_balance: "acl_col_balance",
  cf_col_closing: "fa_col_closing",
  cf_col_currency: "gl_f_currency",
  cf_col_day: "sc_f_day",
  cf_col_diff: "of_col_difference",
  cf_col_from: "acl_f_from",
  cf_col_kind: "crl_f_kind",
  cf_col_name: "crl_f_name",
  cf_col_opening: "fa_col_opening",
  cf_col_reason: "acl_f_reason",
  cf_col_result: "fa_col_result",
  cf_col_scenario: "fc_col_scenario",
  cf_col_source: "fa_col_source",
  cf_col_to: "acl_f_to",
  cf_col_week: "bu_col_week",
  cf_col_what: "pa_col_did",
  cf_col_when: "gl_col_when",
  cf_col_who: "of_col_who",
  cf_estimate: "of_estimate",
  cf_fingerprint: "gl_col_fingerprint",
  cf_none: "so_none",
  cf_refused: "pa_refused",
  cf_remove: "ex_remove",
  cf_why_role: "cs_why_role",
};
const cashEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A day or code inside a sentence keeps its own left-to-right order in a right-to-left language. */
const cfIso = (x: string): string => `\u2066${x}\u2069`;
const cfDay = (x: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(`${x}T00:00:00Z`)) && new Date(`${x}T00:00:00Z`).toISOString().slice(0, 10) === x;

export class CfView {
  who = "u-amina"; note: { ok: boolean; text: string } | null = null; sampleOn = false;
  f: Record<string, string> = {}; probs: Record<string, (string | null)[]> = {}; showLines = false; open = "";
  private grids: Record<string, DataGrid> = {};
  private E: LiveCash | null = null; private Eb: LiveBooks | null = null;
  constructor(private c: CfCtx) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(CF_SAME[k] ?? k, v);
  /** LynkAcc's cash engine on the host's books, with LynkHR's payroll joined when it has runs. */
  get X(): LiveCash {
    const b = this.c.books();
    if (!this.E || this.Eb !== b) { this.E = new LiveCash(b, CF_PEOPLE, () => `${this.c.today}T09:00:00Z`); this.Eb = b; }
    const pay = this.c.payroll?.();
    this.E.payroll = pay?.runs.length ? cfPayrollFrom(pay, b.gl.entity.currency) : null;
    this.E.treasury = this.c.treasury?.() ?? null;
    return this.E;
  }
  private role(id = this.who): string { return CF_PEOPLE.find((p) => p.id === id)?.role ?? ""; }
  private reader(): boolean { return ["owner", "manager", "accountant"].includes(this.role()); }
  private boss(): boolean { return this.role() === "owner" || this.role() === "manager"; }
  private person(id: string): string { const p = CF_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : id; }
  title(page: string): string { return this.t(`of_page_${page}`); }
  private day(): string { const d = (this.f["day"] ?? "").trim(); return cfDay(d) ? d : this.c.today; }
  /** Money in a currency: the base currency as the host shows it; another in its own decimals, never converted. */
  money(minor: number, cur: string): string {
    if (cur === this.c.books().gl.entity.currency) return this.c.money(minor);
    const d = glDecimals(cur) ?? 2, per = 10 ** d, a = Math.abs(minor), major = `${minor < 0 ? "-" : ""}${Math.trunc(a / per)}${d ? `.${String(a % per).padStart(d, "0")}` : ""}`;
    const lang = typeof document !== "undefined" ? document.documentElement.lang || "en" : "en";
    try { return new Intl.NumberFormat(lang, { style: "currency", currency: cur, minimumFractionDigits: d, maximumFractionDigits: d }).format(major as unknown as number); } catch { return `${cur} ${major}`; }
  }

  // ---- parts -------------------------------------------------------------------------------------------------------------------
  private top(page: string): string {
    const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
    const who = `<label class="of-field acl-who" for="cfWho"><span>${cashEsc(this.t("acl_working_as"))}</span><select id="cfWho" data-in="of:cf:who">${CF_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${cashEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
    return `<h1>${cashEsc(this.title(page))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${cashEsc(this.t("cf_sample_on"))}</span></p>` : ""}<div class="acl-form">${who}${this.field("cfDay", "day", "cf_col_as_of", "of_hint_date", "numeric")}</div>${n}<p class="note">${cashEsc(this.t(`cf_rule_${page}`))}</p>`;
  }
  private btn(act: string, word: string, cls = "secondary", vars?: Record<string, string | number>): string { return `<button class="${cls}" data-act="of:cf:${cashEsc(act)}">${cashEsc(this.t(word, vars))}</button>`; }
  private field(id: string, key: string, label: string, hint: string, mode = "text"): string {
    return `<label class="of-field" for="${id}"><span>${cashEsc(this.t(label))}</span><input id="${id}" data-in="of:cf:f:${key}" inputmode="${mode}" autocomplete="off" value="${cashEsc(this.f[key] ?? "")}" placeholder="${cashEsc(this.t("of_grid_eg", { x: hint.startsWith("fmt:") ? hintFor(hint.slice(4) as HintKind, this.c.t) : hint.startsWith("raw:") ? hint.slice(4) : this.t(hint) }))}"></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][], fallback?: string): string {
    const v = this.f[key] ?? fallback ?? opts[0]?.[0] ?? "";
    return `<label class="of-field" for="${id}"><span>${cashEsc(this.t(label))}</span><select id="${id}" data-in="of:cf:f:${key}">${opts.map(([a, b]) => `<option value="${cashEsc(a)}"${a === v ? " selected" : ""}>${cashEsc(b)}</option>`).join("")}</select></label>`;
  }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    const h = head.map((x) => (x ? this.t(x) : ""));
    return `<div class="dg-wrap${h.length >= 4 ? " acl-wrap acl-wide" : ""}"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${cashEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${cashEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private acts(list: string[]): string { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
  private section(title: string, body: string, rule?: string): string { return `<section class="of-form"><h2>${cashEsc(this.t(title))}</h2>${rule ? `<p class="note">${cashEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private none(word = "cf_none"): string { return `<p class="note">${cashEsc(this.t(word))}</p>`; }
  private said(r: { ok: boolean; why?: string }, okWord: string, vars: Record<string, string | number> = {}): boolean { this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(r.why ?? "acl_why_state") }; return r.ok; }
  private grid(id: string): DataGrid {
    const b = this.c.books(), curs = [...new Set([b.gl.entity.currency, ...b.banks.codes().map((x) => b.bankCurrency(x))])];
    const cols = [{ key: "week", label: "cf_col_week", kind: "choice" as const, options: Array.from({ length: CF_WEEKS }, (_, i) => [String(i + 1), this.t("cf_week_n", { n: i + 1 })] as [string, string]) },
      { key: "currency", label: "cf_col_currency", kind: "choice" as const, options: curs.map((x) => [x, x] as [string, string]) },
      { key: "amount", label: "cf_col_amount", kind: "amount" as const, format: "amount" as const, example: "1500.00" }, { key: "reason", label: "cf_col_reason", kind: "text" as const, hint: "cf_hint_reason" }];
    const fresh = new DataGrid(id, cols, 2); const old = this.grids[id]; if (old) fresh.rows = old.rows;
    this.grids[id] = fresh; return fresh;
  }
  private refused(page: string): string { return `${this.top(page)}${noticeHtml(this.t, { level: "warning", text: this.t("cf_staff_never"), how: this.t("cf_staff_how") })}`; }
  private empty(page: string): string {
    return `${this.top(page)}<div class="of-empty"><p>${cashEsc(this.t("cf_no_banks"))}</p><p class="note">${cashEsc(this.t("cf_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}${page !== "acc_cash_position" ? this.btn("go:acc_banks", "of_page_acc_banks") : ""}</div></div>`;
  }

  // ---- pages ---------------------------------------------------------------------------------------------------------------------
  /** Every look is logged once for each person, page and day while the page is open (refusals included). */
  private seen = new Set<string>();
  private looked(page: string): boolean { const k = `${this.who}|${page}|${this.day()}`, ok = this.reader(); if (!this.seen.has(k)) { this.seen.add(k); this.X.view(this.who, page); } return ok; }
  draw(page: string): string {
    if (!this.looked(page)) return this.refused(page);
    const b = this.c.books();
    if (!b.entries.length && !b.bank.length && !this.sampleOn) return this.empty(page);
    switch (page) {
      case "acc_cash_position": return this.positionPage();
      case "acc_cash_forecast": return this.forecastPage();
      case "stat_cash": return this.statPage();
      default: return "";
    }
  }
  private positionPage(): string {
    const X = this.X, day = this.day(), pos = X.position(day);
    const stale = pos.filter((a) => a.stale);
    const warn = stale.length ? noticeHtml(this.t, { level: "warning", text: this.t("cf_stale", { list: stale.map((a) => this.acctName(a)).join(", "), n: 7 }), how: this.t("cf_stale_how") }) : "";
    const rows = pos.map((a) => [`<bdi>${cashEsc(a.code)}</bdi> ${cashEsc(this.acctName(a))}`, `<bdi>${cashEsc(a.currency)}</bdi>`, cashEsc(this.money(a.balance, a.currency)), cashEsc(this.c.money(a.baseValue)),
      a.rec ? `${a.stale ? "" : `${this.c.chip("confirmed")} `}${cashEsc(this.t("cf_rec_to", { d: cfIso(a.rec.to), v: this.money(a.rec.closing, a.currency) }))}` : cashEsc(this.t("cf_never_rec")),
      a.notInBooks.length ? cashEsc(this.money(a.notInBooks.reduce((t, l) => t + l.amount, 0), a.currency)) : "—"]);
    const byCur = new Map<string, number>(); for (const a of pos) byCur.set(a.currency, (byCur.get(a.currency) ?? 0) + a.balance);
    const cards = `<div class="cards">${[...byCur].map(([cur, v]) => `<div class="card"><span>${cashEsc(this.t("cf_cash_in", { c: cfIso(cur) }))}</span><strong>${cashEsc(this.money(v, cur))}</strong></div>`).join("")}<div class="card"><span>${cashEsc(this.t("cf_cash_base"))}</span><strong>${cashEsc(this.c.money(pos.reduce((t, a) => t + a.baseValue, 0)))}</strong><span class="note">${cashEsc(this.t("cf_base_rule"))}</span></div></div>`;
    const lines = pos.flatMap((a) => a.notInBooks.map((l) => [`<bdi>${cashEsc(l.date)}</bdi>`, `<bdi>${cashEsc(a.code)}</bdi> ${cashEsc(this.acctName(a))}`, cashEsc(l.ref), cashEsc(this.money(l.amount, a.currency))]));
    return `${this.top("acc_cash_position")}${cards}${warn}${this.section("cf_accounts", this.table(["cf_col_account", "cf_col_currency", "cf_col_balance", "cf_col_in_base", "cf_col_reconciled", "cf_col_not_in_books"], rows, [2, 3]))}${
      this.section("cf_not_in_books", lines.length ? this.table(["cf_col_day", "cf_col_account", "cf_col_ref", "cf_col_amount"], lines, [3]) : this.none("cf_all_in_books"), "cf_not_in_books_rule")}${outputsHtml((k) => this.t(k), cashEsc, "of:cf:out:position")}<div class="acl-acts">${this.btn("go:acc_cash_forecast", "of_page_acc_cash_forecast", "primary")}${this.btn("go:acc_banks", "of_page_acc_banks")}</div>`;
  }
  /** The main bank account has no name of its own; it is shown by the chart's word. */
  private acctName(a: { code: string; name: string }): string { return a.name && a.name !== a.code ? a.name : this.t(`of_acct_${a.code}`); }
  private kind(k: CfKind): string { return this.t(`cf_kind_${k}`); }
  /** Where a line comes from, in words; its own number or name is in the line's name, never an internal key. */
  private trace(l: CfLine): string { return cashEsc(this.t(`cf_tr_${l.trace.type}`)); }
  /** Week by week in four columns that fit a phone: the week with its dates, money in, money out and the closing balance with any
   *  shortfall under it (the opening is the closing of the week before). */
  private weeksTable(f: CfForecast, cur: string): string {
    const c = f.currencies.find((x) => x.currency === cur); if (!c) return this.none();
    const h = [this.t("cf_col_week"), this.t("cf_col_closing")];
    const rows = c.weeks.map((w) => `<tr${w.shortfall !== null ? ' class="cf-below"' : ""}><td data-label="${cashEsc(h[0]!)}"><strong>${cashEsc(this.t("cf_week_n", { n: w.week }))}</strong><br><span class="note"><bdi>${cashEsc(w.from)}</bdi> – <bdi>${cashEsc(w.to)}</bdi></span>`
      + `<br><span class="note">${cashEsc(this.t("cf_col_in"))} <bdi>${cashEsc(this.money(w.inflow, cur))}</bdi> · ${cashEsc(this.t("cf_col_out"))} <bdi>${cashEsc(this.money(w.outflow, cur))}</bdi></span></td>`
      + `<td class="of-num" data-label="${cashEsc(h[1]!)}"><strong>${cashEsc(this.money(w.closing, cur))}</strong>${w.shortfall === null ? "" : `<br><span class="note">${this.c.icon("ui-warning")} ${cashEsc(this.t("cf_short_by", { v: this.money(w.shortfall, cur) }))}</span>`}</td></tr>`).join("");
    return `<p class="note">${cashEsc(this.t("cf_opening"))}: <strong>${cashEsc(this.money(c.opening, cur))}</strong></p><div class="dg-wrap"><table class="of-table cf-weeks"><thead><tr><th>${cashEsc(h[0]!)}</th><th class="of-num">${cashEsc(h[1]!)}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  private currencyPick(f: CfForecast): string { return this.select("cfCur", "cur", "cf_col_currency", f.currencies.map((c) => [c.currency, c.currency] as [string, string]), f.base); }
  private cur(f: CfForecast): string { const v = this.f["cur"]; return f.currencies.some((c) => c.currency === v) ? v! : f.base; }
  private forecastPage(): string {
    const X = this.X, day = this.day(), sid = X.scenarios.some((s) => s.id === this.f["scen"]) ? this.f["scen"] : undefined, f = X.forecast(day, sid)!, cur = this.cur(f), c = f.currencies.find((x) => x.currency === cur)!;
    const picks = `<div class="acl-form">${this.currencyPick(f)}${this.select("cfScen", "scen", "cf_col_scenario", [["", this.t("cf_base")], ...X.scenarios.map((s) => [s.id, s.name] as [string, string])], "")}</div>`;
    const min = X.minimum[cur];
    const cards = `<div class="cards"><div class="card"><span>${cashEsc(this.t("cf_opening"))}</span><strong>${cashEsc(this.money(c.opening, cur))}</strong></div><div class="card"><span>${cashEsc(this.t("cf_lowest"))}</span><strong>${cashEsc(this.money(c.lowest, cur))}</strong>${c.below.length ? `<span class="note">${cashEsc(this.t("cf_below_weeks", { first: c.below[0]! }))}</span>` : ""}</div>`
      + `<div class="card"><span>${cashEsc(this.t("cf_week_13"))}</span><strong>${cashEsc(this.money(c.weeks[CF_WEEKS - 1]!.closing, cur))}</strong></div><div class="card"><span>${cashEsc(this.t("cf_minimum"))}</span><strong>${min === undefined ? cashEsc(this.t("cf_no_minimum")) : cashEsc(this.money(min, cur))}</strong></div>${c.later ? `<div class="card"><span>${cashEsc(this.t("cf_later"))}</span><strong>${cashEsc(this.money(c.later, cur))}</strong></div>` : ""}</div>`;
    const sc = sid ? noticeHtml(this.t, { level: "info", text: this.t("cf_scenario_on", { s: X.scenarios.find((s) => s.id === sid)!.name }) }) : "";
    const held = f.held.length ? this.section("cf_held", this.table(["cf_col_party", "cf_col_ref", "cf_col_amount"], f.held.map((h) => [cashEsc(h.party), `<bdi>${cashEsc(h.no)}</bdi>`, cashEsc(this.c.money(h.amount))]), [2]), "cf_held_rule") : "";
    const unpriced = f.unpriced.length ? this.section("cf_unpriced", this.table(["cf_col_day", "cf_col_name", "cf_col_account", "cf_col_amount"], f.unpriced.map((u) => [`<bdi>${cashEsc(u.day)}</bdi>`, cashEsc(u.label), `<bdi>${cashEsc(u.account)}</bdi>`, cashEsc(this.c.money(u.amount))]), [3]), "cf_unpriced_rule") : "";
    const mine = f.lines.filter((l) => l.currency === cur && l.week > 0).sort((a, b) => a.week - b.week || a.day.localeCompare(b.day));
    const lines = this.section("cf_lines", `${this.acts([this.btn("lines", this.showLines ? "wf_hide" : "cf_show_lines", "link", { n: mine.length })])}${this.showLines ? (mine.length ? this.table(["cf_col_week", "cf_col_day", "cf_col_kind", "cf_col_name", "cf_col_source", "cf_col_amount"], mine.map((l) => [String(l.week), `<bdi>${cashEsc(l.day)}</bdi>`,
      `${cashEsc(this.kind(l.kind))}${l.overdue ? ` · ${cashEsc(this.t("cf_overdue"))}` : ""}${l.estimate ? ` · ${cashEsc(this.t("cf_estimate"))}` : ""}`, cashEsc(this.label(l)), this.trace(l), cashEsc(this.money(l.amount, cur))]), [5]) : this.none()) : ""}`, "cf_lines_rule");
    // Typed lines: several at once from one table; removing is allowed, never editing.
    const manual = this.section("cf_manual", `${X.manual.length ? this.table(["cf_col_week", "cf_col_currency", "cf_col_amount", "cf_col_reason", "cf_col_who", ""], X.manual.map((m) => [String(m.week), `<bdi>${cashEsc(m.currency)}</bdi>`, cashEsc(this.money(m.amount, m.currency)), cashEsc(m.reason), cashEsc(this.person(m.by)), this.acts([this.btn(`unmanual:${m.id}`, "cf_remove", "link")])]), [2]) : this.none("cf_no_manual")}${
      this.grid("cfg_manual").html(this.t, cashEsc, "of:cf:grid", this.probs["cfg_manual"] ?? [])}<div class="acl-acts">${this.btn("manual", "cf_save_manual", "primary")}</div>`, "cf_manual_rule");
    const minimum = this.boss() ? `<div class="acl-form">${this.field("cfMin", "min", "cf_minimum_for", "raw:100000.00")}</div><div class="acl-acts">${this.btn("minimum", "cf_set_minimum", "primary", { c: cur })}${min !== undefined ? this.btn("nominimum", "cf_clear_minimum") : ""}</div>` : `<p class="note">${cashEsc(this.t("cf_minimum_who"))}</p>`;
    return `${this.top("acc_cash_forecast")}${picks}${sc}${cards}${this.section("cf_weeks", this.weeksTable(f, cur), "cf_weeks_rule")}${held}${unpriced}${lines}${this.scenarioPart(day, cur)}${this.section("cf_minimum", minimum, "cf_minimum_rule")}${manual}${this.snapshotPart(day)}${outputsHtml((k) => this.t(k), cashEsc, "of:cf:out:forecast")}`;
  }
  private label(l: CfLine): string { return l.kind === "payroll" && /^(net|dues):/.test(l.label) ? this.t(`cf_pay_${l.label.split(":")[0]}`, { m: cfIso(l.label.split(":")[1] ?? "") }) : l.kind === "bank" ? this.t("cf_bank_line", { r: l.label }) : l.label; }
  private scenarioPart(day: string, cur: string): string {
    const X = this.X, base = X.forecast(day)!.currencies.find((c) => c.currency === cur)!;
    const rows = [[`<strong>${cashEsc(this.t("cf_base"))}</strong>`, "—", cashEsc(this.money(base.lowest, cur)), cashEsc(this.money(base.weeks[CF_WEEKS - 1]!.closing, cur)), base.below.length ? cashEsc(this.t("cf_from_week", { n: base.below[0]! })) : "—", ""]];
    for (const s of X.scenarios) {
      const c = X.forecast(day, s.id)!.currencies.find((x) => x.currency === cur)!;
      const what = [s.receipts_delay_days ? this.t("cf_s_rdelay", { n: s.receipts_delay_days }) : "", s.receipts_bp !== 10000 ? this.t("cf_s_rshare", { n: (s.receipts_bp / 100).toFixed(s.receipts_bp % 100 ? 2 : 0) }) : "",
        s.payments_delay_days ? this.t("cf_s_pdelay", { n: s.payments_delay_days }) : "", s.payments_bp !== 10000 ? this.t("cf_s_pshare", { n: (s.payments_bp / 100).toFixed(s.payments_bp % 100 ? 2 : 0) }) : "",
        ...s.extra.map((x) => this.t("cf_s_extra", { v: this.money(x.amount, x.currency), n: x.week, r: x.reason }))].filter(Boolean).join(" · ");
      rows.push([cashEsc(s.name), cashEsc(what || "—"), cashEsc(this.money(c.lowest, cur)), cashEsc(this.money(c.weeks[CF_WEEKS - 1]!.closing, cur)), c.below.length ? cashEsc(this.t("cf_from_week", { n: c.below[0]! })) : "—",
        this.acts([this.btn(`scen:${s.id}`, "cf_show", "link"), ...(this.reader() ? [this.btn(`unscen:${s.id}`, "cf_remove", "link")] : [])])]);
    }
    const add = `<div class="acl-form">${this.field("cfSName", "sname", "cf_col_name", "cf_hint_scenario")}${this.field("cfRDelay", "rdelay", "cf_f_rdelay", "raw:30", "numeric")}${this.field("cfRShare", "rshare", "cf_f_rshare", "raw:80", "decimal")}${this.field("cfPDelay", "pdelay", "cf_f_pdelay", "raw:0", "numeric")}${this.field("cfPShare", "pshare", "cf_f_pshare", "raw:100", "decimal")}</div>`
      + `<div class="acl-form">${this.field("cfXAmt", "xamt", "cf_f_extra", "raw:-10000.00", "decimal")}${this.field("cfXWeek", "xweek", "cf_col_week", "raw:2", "numeric")}${this.field("cfXWhy", "xwhy", "cf_col_reason", "cf_hint_reason")}</div><div class="acl-acts">${this.btn("scenario", "cf_add_scenario", "primary")}</div>`;
    return this.section("cf_scenarios", `${this.table(["cf_col_scenario", "cf_col_changes", "cf_lowest", "cf_week_13", "cf_col_below", ""], rows, [2, 3])}${add}`, "cf_scenarios_rule");
  }
  private snapshotPart(day: string): string {
    const X = this.X;
    const list = X.snapshots.length ? this.table(["cf_col_day", "cf_col_who", "cf_fingerprint", ""], X.snapshots.slice().reverse().map((s) => [`<bdi>${cashEsc(s.day)}</bdi>`, cashEsc(this.person(s.by)), `<bdi><code>${cashEsc(s.hash.slice(0, 16))}</code></bdi>`, this.acts([this.btn(`snap:${s.id}`, this.open === s.id ? "wf_hide" : "cf_accuracy", "link")])])) : this.none("cf_no_snapshots");
    const s = X.snapshots.find((x) => x.id === this.open);
    let acc = "";
    if (s) {
      const rows = X.accuracy(s.id, this.c.today);
      acc = rows.length ? this.table(["cf_col_currency", "cf_col_week", "cf_col_forecast", "cf_actual", "cf_col_diff"], rows.map((r) => [`<bdi>${cashEsc(r.currency)}</bdi>`, String(r.week), cashEsc(this.money(r.forecast, r.currency)), cashEsc(this.money(r.actual, r.currency)), cashEsc(this.money(r.difference, r.currency))]), [2, 3, 4]) : this.none("cf_no_week_ended");
    }
    return this.section("cf_snapshots", `${list}${acc}<div class="acl-acts">${this.btn("keep", "cf_keep", "primary", { d: cfIso(day) })}</div>`, "cf_snapshots_rule");
  }
  /** LynkStat's door: the same forecast read only, every currency at a glance. */
  private statPage(): string {
    const X = this.X, day = this.day(), f = X.forecast(day)!;
    const rows = f.currencies.map((c) => [`<bdi>${cashEsc(c.currency)}</bdi>`, cashEsc(this.money(c.opening, c.currency)), cashEsc(this.money(c.lowest, c.currency)), cashEsc(this.money(c.weeks[CF_WEEKS - 1]!.closing, c.currency)), c.below.length ? cashEsc(this.t("cf_from_week", { n: c.below[0]! })) : "—"]);
    const scen = X.scenarios.map((s) => { const c = X.forecast(day, s.id)!.currencies.find((x) => x.currency === f.base)!; return [cashEsc(s.name), cashEsc(this.money(c.lowest, f.base)), cashEsc(this.money(c.weeks[CF_WEEKS - 1]!.closing, f.base)), c.below.length ? cashEsc(this.t("cf_from_week", { n: c.below[0]! })) : "—"]; });
    return `${this.top("stat_cash")}${this.section("cf_by_currency", this.table(["cf_col_currency", "cf_opening", "cf_lowest", "cf_week_13", "cf_col_below"], rows, [1, 2, 3]))}${this.section("cf_weeks", this.weeksTable(f, this.cur(f)), "cf_weeks_rule")}${
      scen.length ? this.section("cf_scenarios", this.table(["cf_col_scenario", "cf_lowest", "cf_week_13", "cf_col_below"], scen, [1, 2])) : ""}<div class="acl-acts">${this.btn("go:acc_cash_forecast", "of_page_acc_cash_forecast", "primary")}</div>`;
  }

  // ---- the forecast as a file, from the same figures the page shows -----------------------------------------------------------------
  docFor(kind: "position" | "forecast"): OutDoc {
    const root = typeof document !== "undefined" ? document.documentElement : null, X = this.X, day = this.day();
    const mc = (v: number, cur: string): DocCell => ({ text: this.money(v, cur), minor: v, decimals: glDecimals(cur) ?? 2 });
    let sections: OutDoc["sections"][number][];
    if (kind === "position") {
      sections = [{ heading: this.t("cf_accounts"), table: { head: [this.t("cf_col_account"), this.t("cf_col_currency"), this.t("cf_col_balance"), this.t("cf_col_in_base"), this.t("cf_col_reconciled")], num: [2, 3],
        rows: X.position(day).map((a) => [`${a.code} ${this.acctName(a)}`, a.currency, mc(a.balance, a.currency), mc(a.baseValue, this.c.books().gl.entity.currency), a.rec ? a.rec.to : this.t("cf_never_rec")]) } }];
    } else {
      const sid = X.scenarios.some((s) => s.id === this.f["scen"]) ? this.f["scen"] : undefined, f = X.forecast(day, sid)!;
      sections = f.currencies.map((c) => ({ heading: `${this.t("cf_weeks")} · ${c.currency}`, table: { head: [this.t("cf_col_week"), this.t("cf_col_from"), this.t("cf_col_to"), this.t("cf_col_opening"), this.t("cf_col_in"), this.t("cf_col_out"), this.t("cf_col_closing")], num: [3, 4, 5, 6],
        rows: c.weeks.map((w) => [String(w.week), w.from, w.to, mc(w.opening, c.currency), mc(w.inflow, c.currency), mc(w.outflow, c.currency), mc(w.closing, c.currency)]) } }));
      sections.push({ heading: this.t("cf_lines"), table: { head: [this.t("cf_col_week"), this.t("cf_col_day"), this.t("cf_col_kind"), this.t("cf_col_name"), this.t("cf_col_source"), this.t("cf_col_currency"), this.t("cf_col_amount")], num: [6],
        rows: f.lines.filter((l) => l.week > 0).map((l) => [String(l.week), l.day, this.kind(l.kind), this.label(l), this.t(`cf_tr_${l.trace.type}`), l.currency, mc(l.amount, l.currency)]) } });
    }
    const title = this.t(kind === "position" ? "of_page_acc_cash_position" : "of_page_acc_cash_forecast");
    return { title, about: [this.t("cf_as_of", { d: day }), this.t("of_out_made", { date: this.c.today })], sections, lang: root?.lang || "en", dir: root?.dir === "rtl" ? "rtl" : "ltr", file: `${title} ${day}` };
  }

  // ---- the sample ------------------------------------------------------------------------------------------------------------------
  /** A second bank account in euros, November reconciled, invoices and bills falling due, rent and salaries repeating, a typed grant,
   *  two scenarios and a minimum (all invented, labelled Sample). */
  loadSample(): void {
    const b = this.c.books(), X = this.X, A = "u-amina", J = "u-jean", O = "u-owner", base = b.gl.entity.currency, today = this.c.today;
    const plus = (d: number): string => { const x = new Date(`${today}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + d); return x.toISOString().slice(0, 10); };
    if (!b.entries.length) {
      const cap = b.ownerIn({ date: plus(-30), amount: 8_000_000, way: "bank", by: O });
      // The second account is in the sample's other currency; its first receipt is posted only when the placeholder table knows
      // a rate between that currency and the books' own (samplefx.ts), never at a guessed one.
      const other = sampleOther(base), q = sampleQuote(other, base);
      const eurOk = b.addBankAccount({ name: this.t("cf_s_euro"), bank: this.t("cf_s_bank"), currency: other, by: O, currencies: [base, other] });
      if (eurOk.ok && q !== null) {
        const d = b.draftJournal({ date: plus(-25), lines: [[eurOk.id!, 1_200_000, 0], ["4000", 0, 1_200_000]], ref: "INV-EU-9", by: A, currency: other, rate: { num: q, den: 10000, source: "central_bank", date: plus(-25) } });
        if (d.ok && b.submitDraft(d.id!, A).ok) { const p = b.pending.at(-1); if (p) b.approvePending(p.id, J); }
      }
      if (cap.ok) {
        // November's statement: the capital, matched and reconciled by the accountant, approved by the manager; interest after it.
        b.useBank("1020");
        const l = b.addBankLine({ date: plus(-30), amount: 8_000_000, ref: "CAP-1" });
        if (l.ok && b.confirmMatch(l.id!, cap.id!).ok) { const r = b.prepareRec({ from: plus(-31), to: plus(-2), opening: 0, closing: 8_000_000, by: A }); if (r.ok) b.approveRec(r.id!, J); }
        b.addBankLine({ date: plus(-1), amount: 18_000, ref: this.t("cf_s_interest") });
      }
      const sale = (cu: string, net: number, ref: string, due: number) => b.sale({ date: plus(-20), net, taxBp: 0, way: "credit", ref, by: A, customer: this.t(cu), due: plus(due) });
      sale("cf_s_cust_1", 450_000, "INV-1041", -3); sale("cf_s_cust_2", 900_000, "INV-1042", 18); sale("cf_s_cust_3", 350_000, "INV-1043", 40); sale("cf_s_cust_4", 200_000, "INV-1044", 120);
      b.dispute({ customer: this.t("cf_s_cust_3"), invoice: "INV-1043", amount: 100_000, reason: this.t("cf_s_dispute"), note: "", by: A });
      const bill = (su: string, net: number, no: string, due: number) => { const r = b.enterBill({ date: plus(-15), due: plus(due), supplier: this.t(su), account: "6000", net, taxBp: 0, by: A, number: no }); if (r.ok) b.approveBill(r.id!, J); };
      bill("cf_s_sup_1", 600_000, "B-77", 8); bill("cf_s_sup_2", 250_000, "B-12", -2);
      const tpl = (name: string, lines: [string, number, number][], day: number) => { const r = b.ctl.saveTemplate(this.t(name), lines, A); if (r.ok) b.ctl.addRecurrence({ template: r.id!, every: "month", day, from: `${today.slice(0, 7)}-01`, owner: A }); };
      tpl("cf_s_rent", [["6000", 300_000, 0], ["1020", 0, 300_000]], 1); tpl("cf_s_salaries", [["6300", 2_100_000, 0], ["1020", 0, 2_100_000]], 25);
    }
    if (!X.manual.length) X.addManual({ currency: base, week: 6, amount: 1_500_000, reason: this.t("cf_s_grant") }, A);
    if (!X.scenarios.length) { X.addScenario({ name: this.t("cf_s_slow"), receipts_delay_days: 30, receipts_bp: 8000 }, A); X.addScenario({ name: this.t("cf_s_squeeze"), extra: [{ currency: base, week: 2, amount: -1_000_000, reason: this.t("cf_s_deposit") }] }, J); }
    if (X.minimum[base] === undefined) X.setMinimum(base, 3_000_000, J);
    this.who = A; this.sampleOn = true;
  }

  reset(): void { this.note = null; }

  // ---- buttons and typing ---------------------------------------------------------------------------------------------------------------
  private jump: string | null = null;
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  private manualRows(): void {
    const g = this.grid("cfg_manual"), rows = g.filled() as GridRow[], probs: (string | null)[] = [], keep: GridRow[] = []; let n = 0;
    for (const r of rows) {
      const cur = (r["currency"] ?? "").trim().toUpperCase(), amount = parseAmount((r["amount"] ?? "").trim(), glDecimals(cur) ?? 2), week = /^\d+$/.test((r["week"] ?? "").trim()) ? Number(r["week"]) : -1;
      const x = glDecimals(cur) === null ? { ok: false, why: "cf_why_currency" } : amount === null ? { ok: false, why: "cf_why_amount" } : this.X.addManual({ currency: cur, week, amount, reason: r["reason"] ?? "" }, this.who);
      probs.push(x.ok ? null : (x.why ?? "acl_why_state")); if (x.ok) n++; else keep.push(r);
    }
    if (!rows.length) { this.note = { ok: false, text: this.t("cf_why_amount") }; return; }
    if (keep.length) { g.rows = keep; this.probs["cfg_manual"] = probs.filter(Boolean); this.note = { ok: false, text: this.t("cf_some_left", { n }) }; return; }
    this.probs["cfg_manual"] = []; delete this.grids["cfg_manual"]; this.note = { ok: true, text: this.t("cf_ok_manual", { n }) };
  }
  private addScenario(): void {
    const f = this.f, num = (k: string, d: number): number => { const v = (f[k] ?? "").trim(); return v === "" ? d : /^\d+$/.test(v) ? Number(v) : -1; };
    const share = (k: string): number => { const v = (f[k] ?? "").trim(); if (v === "") return 10000; const p = parseAmount(v, 2); return p === null ? -1 : p; };
    const base = this.c.books().gl.entity.currency, xa = (f["xamt"] ?? "").trim(), extra = xa ? [{ currency: base, week: num("xweek", 0), amount: parseAmount(xa, glDecimals(base) ?? 2) ?? 0, reason: f["xwhy"] ?? "" }] : [];
    const r = this.X.addScenario({ name: f["sname"] ?? "", receipts_delay_days: num("rdelay", 0), receipts_bp: share("rshare"), payments_delay_days: num("pdelay", 0), payments_bp: share("pshare"), extra }, this.who);
    if (this.said(r, "cf_ok_scenario")) { for (const k of ["sname", "rdelay", "rshare", "pdelay", "pshare", "xamt", "xweek", "xwhy"]) f[k] = ""; f["scen"] = r.id!; }
  }
  act(a: string): boolean {
    if (!a.startsWith("of:cf:")) return false;
    const parts = a.split(":"), k = parts[2] ?? "", v = parts.slice(3).join(":"), X = this.X, who = this.who, f = this.f;
    if (k !== "grid") this.note = null;
    if (k === "sample") this.loadSample();
    else if (k === "go") this.jump = v;
    else if (k === "grid") { const n = this.grid("cfg_manual").act(parts.slice(3).join(":")); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; }
    else if (k === "lines") this.showLines = !this.showLines;
    else if (k === "manual") this.manualRows();
    else if (k === "unmanual") this.said(X.removeManual(v, who), "cf_ok_removed");
    else if (k === "scenario") this.addScenario();
    else if (k === "scen") f["scen"] = f["scen"] === v ? "" : v;
    else if (k === "unscen") { if (this.said(X.removeScenario(v, who), "cf_ok_removed") && f["scen"] === v) f["scen"] = ""; }
    else if (k === "minimum") { const cur = f["cur"] || this.c.books().gl.entity.currency, n = parseAmount((f["min"] ?? "").trim(), glDecimals(cur) ?? 2); if (this.said(n === null ? { ok: false, why: "cf_why_amount" } : X.setMinimum(cur, n, who), "cf_ok_minimum", { c: cur })) f["min"] = ""; }
    else if (k === "nominimum") this.said(X.setMinimum(f["cur"] || this.c.books().gl.entity.currency, null, who), "cf_ok_removed");
    else if (k === "keep") { const r = X.keep(this.day(), who); if (this.said(r, "cf_ok_kept")) this.open = r.id!; }
    else if (k === "snap") this.open = this.open === v ? "" : v;
    else if (k === "out") { const [what, kind] = v.split(":") as [string, string]; if ((what === "position" || what === "forecast") && (OUTPUT_KINDS as readonly string[]).includes(kind)) deliverOutput(this.docFor(what), kind as OutputKind); }
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:cf:")) return false;
    const rest = key.slice(6);
    if (rest === "who") { this.who = value; this.note = null; }
    else if (rest.startsWith("f:")) this.f[rest.slice(2)] = value;
    else if (rest.startsWith("grid:")) this.grid("cfg_manual").input(rest.slice(5), value);
    return true;
  }
}
