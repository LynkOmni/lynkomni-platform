/** LynkAcc's enterprise core on screen (enterprise step 2a): the Company and ledgers page (the legal entity's jurisdiction,
 *  currency, fiscal year and time zone, its parallel ledgers, dimensions and the accounts that need them, the mapping to the group
 *  chart, and master records with their dated versions and quality score) and the Journal approvals page (journals written as
 *  drafts in any currency, with dimensions and a ledger, submitted, approved by someone else and posted; reversals and corrections
 *  with their reason and authority; archiving; statistical and memorandum journals; and the audit chain check). Every figure comes
 *  from LynkAcc's books (ts/src/acclive.ts) and its enterprise core (ts/src/glcore.ts). Words live in web/office (prefix gl_). */
import type { LiveBooks } from "./acclive.js";
import type { Line } from "./books.js";
import { ACC_PEOPLE } from "./accview.js";
import { GL } from "./gl.generated.js";
import { GL_EVERY, GL_RISKS, GL_SCHEDULE_KINDS, GL_SEGMENTS, addMonth, monthOf } from "./glclose.js";
import { GL_DIMENSIONS, GL_ENTITY_KINDS, GL_MASTER_KINDS, GL_PRINCIPLES, GL_RATE_SOURCES, glCountryDefaults, glDecimals, glDayOk } from "./glcore.js";
import type { GlState, Rate } from "./glcore.js";
import { noticeHtml } from "./errorbox.js";
import { uploadHtml } from "./placeholder.js";
import { GL_COMPARISONS, GL_REPORT_KINDS, dashboard, journalTrail } from "./glreport.js";
import type { ReportFigures, ReportParams } from "./glreport.js";
import { GL_BANK_PARENT, GL_TOLERANCE_MAX } from "./glbank.js";
import { OUTPUT_KINDS, deliverOutput, outputsHtml } from "./outputs.js";
import type { OutDoc, OutputKind } from "./outputs.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";

type Tf = (key: string, vars?: Record<string, string | number>) => string;
export interface GlCtx { /** LynkExchange's rate of a day, where it is joined: minor units of one for minor units of the other. */ rateOn?: (from: string, to: string, day: number) => { rate: readonly [number, number]; t: number; source: string } | null; t: Tf; money: (minor: number) => string; icon: (id: string) => string; today: string; books: () => LiveBooks; country?: () => string; lang?: () => string;
  /** The other companies of the group and their books, for a charge between group companies. */
  group?: { list: () => { id: string; name: string }[]; open: (id: string) => LiveBooks; keep: (id: string, b: LiveBooks) => void };
  /** Whether the device is online now, and how many changes wait to be sent. */
  online?: () => boolean; waiting?: () => number;
  /** Opens another LynkAcc page (a dashboard figure or a saved view). */
  go?: (page: string, filters: Record<string, string>) => void }
export const GL_PAGES = ["acc_setup", "acc_drafts", "acc_periods", "acc_recurring", "acc_approvals", "acc_dashboard", "acc_banks", "acc_runs"] as const;
const glEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const CURRENCIES = Object.keys(GL.decimals).sort();
const COUNTRY_CODES: readonly string[] = GL.countries;
/** The time zones this device knows (every IANA zone in a current browser), with the entity's own kept first if it is older. */
const zones = (keep: string): string[] => { let z: string[] = []; try { z = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone") ?? []; } catch { z = []; } return [...new Set([keep, "UTC", ...z].filter(Boolean))]; };
/** A rate typed as a decimal ("1.0825") read as a whole fraction (10825/10000), never through a float. */
export function readRate(text: string): { num: number; den: number } | null {
  const t = text.trim();
  if (!/^\d{1,9}(\.\d{1,9})?$/.test(t)) return null;
  const [w, f = ""] = t.split("."), den = 10 ** f.length, num = Number(w) * den + (f ? Number(f) : 0);
  return num > 0 && Number.isSafeInteger(num) ? { num, den } : null;
}
/** The last day of a month (YYYY-MM). */
const dayEnd = (m: string): string => { const [y, mo] = m.split("-").map(Number) as [number, number]; return `${m}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, "0")}`; };
/** Minor units of a currency shown with its own number of decimals, exactly. */
export function glAmount(n: number, code: string): string {
  const d = glDecimals(code) ?? 2, per = 10 ** d, w = Math.trunc(Math.abs(n) / per), f = Math.abs(n) % per;
  return `${n < 0 ? "-" : ""}${code} ${w.toLocaleString("en")}${d ? `.${String(f).padStart(d, "0")}` : ""}`;
}

/** Whole minor units as a plain number with the currency's decimals, exactly (for a field to edit). */
const glMajor = (n: number, d: number): string => { const per = 10 ** d, w = Math.trunc(Math.abs(n) / per), f = Math.abs(n) % per; return `${n < 0 ? "-" : ""}${w}${d ? `.${String(f).padStart(d, "0")}` : ""}`; };

export class GlView {
  who = "u-owner"; note: { ok: boolean; text: string } | null = null; open = ""; f: Record<string, string> = {}; private picked = new Set<string>();
  br = new DataGrid("br", [], 0); bg = new DataGrid("bg", [], 0); figures: ReportFigures | null = null; trailOf = ""; againNote: { id: string; same: boolean } | null = null; bulkPreview = false;
  tl = new DataGrid("tl", [], 0); at = new DataGrid("at", [], 0); rl = new DataGrid("rl", [], 0); month = ""; runNote: { day: string; template: string; version: number; made: boolean; why: string | null }[] = [];
  dg = new DataGrid("dg", [], 0); ar = new DataGrid("ar", [], 0); gm = new DataGrid("gm", [], 0); mr = new DataGrid("mr", [], 0); jg = new DataGrid("jg", [], 0); cg = new DataGrid("cg", [], 0);
  checked: number | null = null;
  constructor(private c: GlCtx) {}
  private get L(): LiveBooks { return this.c.books(); }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private kindWord = (k: string): string => this.t(k.startsWith("making_") ? "acl_e_making" : k.startsWith("care_") ? "of_page_st_care" : `acl_e_${k}`);

  // ---- parts -----------------------------------------------------------------------------------------------------------------
  private people(): string {
    return `<label class="of-field acl-who" for="glWho"><span>${glEsc(this.t("acl_working_as"))}</span><select id="glWho" data-in="of:gl:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${glEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
  }
  private noteHtml(): string {
    if (!this.note) return "";
    return this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") });
  }
  private top(page: string): string { return `<h1>${glEsc(this.t(`of_page_${page}`))}</h1>${this.people()}${this.noteHtml()}`; }
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:gl:${glEsc(act)}">${glEsc(this.t(word))}</button>`; }
  private said(r: { ok: boolean; why: string | null }, okWord: string, vars: Record<string, string | number> = {}): void { this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(r.why ?? "acl_why_state") }; }
  private field(id: string, key: string, label: string, hint: string, mode = "text"): string {
    return `<label class="of-field" for="${id}"><span>${glEsc(this.t(label))}</span><input id="${id}" data-in="of:gl:f:${key}" inputmode="${mode}" autocomplete="off" value="${glEsc(this.f[key] ?? "")}" placeholder="${glEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][], v: string): string {
    return `<label class="of-field" for="${id}"><span>${glEsc(this.t(label))}</span><select id="${id}" data-in="of:gl:f:${key}">${opts.map(([a, b]) => `<option value="${glEsc(a)}"${a === v ? " selected" : ""}>${glEsc(b)}</option>`).join("")}</select></label>`;
  }
  private table(head: string[], rows: string[][]): string {
    return `<div class="dg-wrap"><table class="of-table of-stack"><thead><tr>${head.map((h) => `<th>${glEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${glEsc(this.t(head[i]!))}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private grid(id: "dg" | "ar" | "gm" | "mr" | "jg" | "cg" | "tl" | "at" | "rl" | "br" | "bg", cols: GridCol[], fill: Record<string, string> = {}, start = 1): DataGrid {
    const old = this[id], g = new DataGrid(id, cols, 0, fill);
    g.rows = old.rows.length ? old.rows : Array.from({ length: start }, () => Object.fromEntries(cols.map((c) => [c.key, fill[c.key] ?? (c.kind === "choice" ? c.options?.[0]?.[0] ?? "" : "")])));
    this[id] = g;
    return g;
  }
  /** A country's name in the reader's language from the device, with its two-letter code. */
  private countryName(code: string): string { let n = ""; try { n = new Intl.DisplayNames([this.c.lang?.() ?? ((globalThis as { document?: { documentElement?: { lang?: string } } }).document?.documentElement?.lang || "en")], { type: "region" }).of(code) ?? ""; } catch { n = ""; } return n && n !== code ? `${n} (${code})` : code; }
  private accounts(): [string, string][] { return Object.entries(this.L.chart()).map(([code, a]) => [code, `${code} ${this.t(`of_acct_${code.split(".")[0]}`) || a.name}`] as [string, string]); }

  draw(page: string): string {
    if (page === "acc_setup") return this.setup();
    if (page === "acc_drafts") return this.drafts();
    if (page === "acc_periods") return this.periodsPage();
    if (page === "acc_recurring") return this.recurringPage();
    if (page === "acc_approvals") return this.approvalsPage();
    if (page === "acc_dashboard") return this.dashboardPage();
    if (page === "acc_banks") return this.banksPage();
    if (page === "acc_runs") return this.runsPage();
    return "";
  }

  // ---- Company, ledgers and dimensions -----------------------------------------------------------------------------------------
  private dgCols(): GridCol[] { return [{ key: "kind", label: "gl_f_dimension", kind: "choice", options: GL_DIMENSIONS.map((k) => [k, this.t(`gl_dim_${k}`)] as [string, string]) }, { key: "code", label: "gl_f_code", kind: "text", hint: "gl_hint_code" }, { key: "name", label: "gl_f_name", kind: "text", hint: "gl_hint_dim_name" }]; }
  private arCols(): GridCol[] { return [{ key: "account", label: "acl_f_account", kind: "choice", options: this.accounts() }, { key: "kind", label: "gl_f_dimension", kind: "choice", options: GL_DIMENSIONS.map((k) => [k, this.t(`gl_dim_${k}`)] as [string, string]) }]; }
  private gmCols(): GridCol[] { return [{ key: "account", label: "acl_f_account", kind: "choice", options: this.accounts() }, { key: "group", label: "gl_f_group_account", kind: "text", hint: "gl_hint_group_account" }]; }
  private mrCols(): GridCol[] {
    return [{ key: "kind", label: "gl_f_record_kind", kind: "choice", options: GL_MASTER_KINDS.map((k) => [k, this.t(`gl_mk_${k}`)] as [string, string]) }, { key: "code", label: "gl_f_code", kind: "text", hint: "gl_hint_code" },
      { key: "name", label: "gl_f_name", kind: "text", hint: "gl_hint_supplier" }, { key: "owner", label: "gl_f_owner", kind: "text", hint: "gl_hint_owner" }, { key: "from", label: "gl_f_from", kind: "date", hint: "of_hint_date" }];
  }
  private setup(): string {
    const g = this.L.gl, e = g.entity;
    const home = e.jurisdiction || (this.c.country?.() ?? "").toUpperCase(), d = e.jurisdiction ? null : glCountryDefaults(home);
    for (const [k, v] of Object.entries({ name: e.name, kind: e.kind, jurisdiction: home, currency: d?.currency ?? e.currency, fiscal_start: e.fiscal_start, time_zone: d?.time_zone ?? e.time_zone })) this.f[`e_${k}`] ??= v;
    if (g.startedOnly && !this.picked.has("e_jurisdiction")) for (const [k, v] of Object.entries({ jurisdiction: e.jurisdiction, currency: e.currency, time_zone: e.time_zone })) if (!this.picked.has(`e_${k}`)) this.f[`e_${k}`] = v;
    const company = `<section class="of-form"><h2>${glEsc(this.t("gl_company"))}</h2><p class="note">${glEsc(this.t("gl_company_rule"))}</p>
      ${this.field("glName", "e_name", "gl_f_name", "gl_hint_company")}${this.select("glKind", "e_kind", "gl_f_entity_kind", GL_ENTITY_KINDS.map((k) => [k, this.t(`gl_ek_${k}`)] as [string, string]), this.f["e_kind"] ?? "legal_entity")}
      ${this.select("glJur", "e_jurisdiction", "gl_f_jurisdiction", [...(this.f["e_jurisdiction"] ? [] : [["", this.t("gl_none")] as [string, string]]), ...COUNTRY_CODES.map((c) => [c, this.countryName(c)] as [string, string])], this.f["e_jurisdiction"] ?? "")}${this.select("glCur", "e_currency", "gl_f_currency", CURRENCIES.map((c) => [c, c] as [string, string]), this.f["e_currency"] ?? e.currency)}
      ${this.field("glFiscal", "e_fiscal_start", "gl_f_fiscal_start", "gl_hint_fiscal")}${this.select("glTz", "e_time_zone", "gl_f_time_zone", zones(this.f["e_time_zone"] ?? e.time_zone).map((z) => [z, z] as [string, string]), this.f["e_time_zone"] ?? e.time_zone)}
      <div class="acl-acts">${this.btn("entity", "acl_save", "primary")}</div></section>`;
    const ledgers = this.table(["gl_col_ledger", "gl_col_principle", "gl_col_leading"], g.ledgers.map((l) => [glEsc(l.id), glEsc(this.t(`gl_pr_${l.principle}`)), glEsc(this.t(l.leading ? "gl_leading" : "gl_parallel"))]));
    const free = GL_PRINCIPLES.filter((p) => !g.ledgers.some((l) => l.principle === p));
    const addLedger = free.length ? `${this.select("glPrin", "principle", "gl_f_principle", free.map((p) => [p, this.t(`gl_pr_${p}`)] as [string, string]), this.f["principle"] ?? free[0]!)}<div class="acl-acts">${this.btn("ledger", "gl_add_ledger")}</div>` : "";
    const values = Object.entries(g.dims).flatMap(([k, vs]) => vs.map((v) => [glEsc(this.t(`gl_dim_${k}`)), glEsc(v.code), glEsc(v.name), v.closedFrom ? glEsc(this.t("gl_closed_from", { date: v.closedFrom })) : this.btn(`closedim:${k}:${v.code}`, "gl_close_value", "link")]));
    const rules = Object.entries(g.needs).map(([a, ks]) => [glEsc(`${a}`), glEsc(ks.map((k) => this.t(`gl_dim_${k}`)).join(", "))]);
    const used = [...new Set(this.L.entries.flatMap((x) => x.lines.map(([a]) => a)))], unmapped = g.unmapped(used);
    const mapped = Object.entries(g.groupMap).map(([a, b]) => [glEsc(a), glEsc(b)]);
    const masters = g.masters.map((m) => {
      const v = m.versions[m.versions.length - 1]!, q = g.quality(m.kind, m.code);
      return [glEsc(this.t(`gl_mk_${m.kind}`)), glEsc(m.code), glEsc(v.data["name"] ?? ""), glEsc(v.from), glEsc(this.t(`gl_src_${v.source}`)), glEsc(this.t("gl_versions", { n: m.versions.length })),
        `${glEsc(this.t("gl_score", { n: q.score }))}${q.failed.length ? `<br><span class="note">${glEsc(q.failed.map((x) => this.t(`gl_q_${x}`)).join(", "))}</span>` : ""}`,
        m.closedFrom ? glEsc(this.t("gl_closed_from", { date: m.closedFrom })) : `${this.btn(`closemaster:${m.kind}:${m.code}`, "gl_close_record", "link")} ${this.btn(`delmaster:${m.kind}:${m.code}`, "gl_delete_record", "link")}`];
    });
    return `${this.top("acc_setup")}${company}
      <section class="of-form"><h2>${glEsc(this.t("gl_ledgers"))}</h2><p class="note">${glEsc(this.t("gl_ledgers_rule"))}</p>${ledgers}${addLedger}</section>
      <section class="of-form"><h2>${glEsc(this.t("gl_dimensions"))}</h2><p class="note">${glEsc(this.t("gl_dimensions_rule"))}</p>${this.grid("dg", this.dgCols()).html(this.t, glEsc, "of:gl:grid")}<div class="acl-acts">${this.btn("savedims", "crl_check_add", "primary")}</div>
        ${values.length ? this.table(["gl_f_dimension", "gl_f_code", "gl_f_name", "of_col_action"], values) : `<p class="note">${glEsc(this.t("gl_no_dimensions"))}</p>`}
        <h3>${glEsc(this.t("gl_needs"))}</h3>${this.grid("ar", this.arCols()).html(this.t, glEsc, "of:gl:grid")}<div class="acl-acts">${this.btn("saverules", "crl_check_add")}</div>${rules.length ? this.table(["acl_f_account", "gl_f_dimension"], rules) : ""}</section>
      <section class="of-form"><h2>${glEsc(this.t("gl_group_chart"))}</h2><p class="note">${glEsc(this.t("gl_group_rule"))}</p>${this.grid("gm", this.gmCols()).html(this.t, glEsc, "of:gl:grid")}<div class="acl-acts">${this.btn("savemap", "crl_check_add")}</div>
        ${mapped.length ? this.table(["acl_f_account", "gl_f_group_account"], mapped) : ""}<p class="note">${glEsc(unmapped.length ? this.t("gl_unmapped", { n: unmapped.length, list: unmapped.join(", ") }) : this.t("gl_all_mapped"))}</p></section>
      <section class="of-form"><h2>${glEsc(this.t("gl_masters"))}</h2><p class="note">${glEsc(this.t("gl_masters_rule"))}</p>${this.grid("mr", this.mrCols(), { from: this.c.today, kind: "supplier" }).html(this.t, glEsc, "of:gl:grid")}<div class="acl-acts">${this.btn("savemasters", "crl_check_add")}</div>
        ${masters.length ? this.table(["gl_f_record_kind", "gl_f_code", "gl_f_name", "gl_f_from", "gl_col_source", "gl_col_history", "gl_col_quality", "of_col_action"], masters) : `<p class="note">${glEsc(this.t("gl_no_masters"))}</p>`}</section>`;
  }

  // ---- Journal approvals ------------------------------------------------------------------------------------------------------
  private jgCols(): GridCol[] {
    const dims = GL_DIMENSIONS.filter((k) => this.L.gl.dims[k]?.length).map((k) => ({ key: `dim_${k}`, label: `gl_dim_${k}`, kind: "choice" as const, options: [["", this.t("gl_none")] as [string, string], ...(this.L.gl.dims[k] ?? []).filter((v) => !v.closedFrom).map((v) => [v.code, `${v.code} ${v.name}`] as [string, string])] }));
    return [{ key: "account", label: "acl_f_account", kind: "choice", options: this.accounts() }, { key: "debit", label: "acl_f_debit", kind: "amount", hint: "of_hint_price" }, { key: "credit", label: "acl_f_credit", kind: "amount", hint: "of_hint_price" }, { key: "party", label: "gl_f_party", kind: "text", hint: "of_hint_customer" }, ...dims];
  }
  private linesFrom(g: DataGrid, decimals: number): { lines: Line[]; parties: string[]; dims: Record<string, string>[] } | null {
    const lines: Line[] = [], parties: string[] = [], dims: Record<string, string>[] = [];
    for (const r of g.filled()) {
      const d = (r["debit"] ?? "").trim() ? parseAmount(r["debit"], decimals) : 0, c = (r["credit"] ?? "").trim() ? parseAmount(r["credit"], decimals) : 0;
      if (d === null || c === null) return null;
      if (!d && !c) continue;
      lines.push([r["account"] ?? "", d, c]); parties.push((r["party"] ?? "").trim());
      dims.push(Object.fromEntries(Object.entries(r).filter(([k, v]) => k.startsWith("dim_") && v).map(([k, v]) => [k.slice(4), v])));
    }
    return { lines, parties, dims };
  }
  private writeJournal(send: boolean): void {
    const L = this.L, cur = this.f["j_currency"] || L.gl.entity.currency, dec = glDecimals(cur) ?? 2, got = this.linesFrom(this.jg, dec);
    if (!got) { this.note = { ok: false, text: this.t("acl_why_amount") }; return; }
    let rate: Rate | undefined;
    if (cur !== L.gl.entity.currency) {
      const fr = readRate(this.f["j_rate"] ?? ""), day = (this.f["j_rate_date"] ?? "").trim() || (this.f["j_date"] ?? "");
      if (!fr || !glDayOk(day)) { this.note = { ok: false, text: this.t("gl_why_rate") }; return; }
      rate = { ...fr, source: this.f["j_source"] || "central_bank", date: day };
    }
    const led = this.f["j_ledger"] ?? "";
    const r = L.draftJournal({ date: (this.f["j_date"] ?? "").trim(), ...((this.f["j_doc"] ?? "").trim() ? { docDate: this.f["j_doc"]!.trim() } : {}), lines: got.lines, parties: got.parties, dims: got.dims, ref: (this.f["j_ref"] ?? "").trim(), by: this.who,
      ...(led ? { ledgers: [led] } : {}), ...(cur !== L.gl.entity.currency ? { currency: cur, rate } : {}) });
    if (!r.ok) { this.said(r, ""); return; }
    if (send) { const s = L.submitDraft(r.id!, this.who); if (!s.ok) { this.said(s, ""); return; } }
    this.note = { ok: true, text: this.t(send ? "gl_ok_sent" : "gl_ok_draft") };
    this.jg.rows = []; for (const k of ["j_ref", "j_doc", "j_rate"]) delete this.f[k];
  }
  private drafts(): string {
    const L = this.L, ent = L.gl.entity.currency;
    this.f["j_date"] ??= this.c.today; this.f["j_currency"] ??= ent;
    const cur = this.f["j_currency"]!, foreign = cur !== ent;
    const ledgers: [string, string][] = [["", this.t("gl_all_ledgers")], ...L.gl.ledgers.map((l) => [l.id, `${l.id} ${this.t(`gl_pr_${l.principle}`)}`] as [string, string])];
    const write = `<section class="of-form"><h2>${glEsc(this.t("gl_write"))}</h2><p class="note">${glEsc(this.t("gl_write_rule"))}</p>
      ${this.field("glJDate", "j_date", "acl_f_date", "of_hint_date", "numeric")}${this.field("glJDoc", "j_doc", "gl_f_doc_date", "of_hint_date", "numeric")}${this.field("glJRef", "j_ref", "acl_f_ref", "of_hint_reason")}
      ${this.select("glJCur", "j_currency", "gl_f_currency", CURRENCIES.map((c) => [c, c] as [string, string]), cur)}${this.select("glJLed", "j_ledger", "gl_f_ledger", ledgers, this.f["j_ledger"] ?? "")}
      ${foreign ? `${this.field("glJRate", "j_rate", "gl_f_rate", "gl_hint_rate", "decimal")}${this.select("glJSrc", "j_source", "gl_f_rate_source", GL_RATE_SOURCES.map((s) => [s, this.t(`gl_rs_${s}`)] as [string, string]), this.f["j_source"] ?? "central_bank")}${this.field("glJRDate", "j_rate_date", "gl_f_rate_date", "of_hint_date", "numeric")}<p class="note">${glEsc(this.t("gl_rate_rule", { from: cur, to: ent }))}</p>` : ""}
      ${this.grid("jg", this.jgCols(), { account: "6000" }, 2).html(this.t, glEsc, "of:gl:grid")}
      <div class="acl-acts">${this.btn("draft", "gl_save_draft")}${this.btn("send", "gl_save_send", "primary")}</div></section>`;
    const mine = (by: string): boolean => by === this.who;
    const drafts = L.drafts.filter((d) => d.state === "draft" || d.state === "submitted").map((d) => [glEsc(d.ref || d.date), glEsc(d.date), `<span class="of-tag">${glEsc(this.t(`gl_st_${d.state}`))}</span>`, glEsc(d.env.cur ? glAmount(d.env.cur.tx.reduce((s, [x]) => s + x, 0), d.env.cur.code) : this.c.money(d.lines.reduce((s, [, x]) => s + x, 0))),
      d.state === "draft" ? this.btn(`submit:${d.id}`, "gl_submit", "link") : `${mine(d.by) ? "" : this.btn(`approve:${d.pending}`, "of_do_approve", "link")} ${this.btn(`return:${d.id}`, "gl_return", "link")}`]);
    const st = (s: GlState | null): string => s ? `<span class="of-tag">${glEsc(this.t(`gl_st_${s}`))}</span>` : "";
    const posted = L.entries.slice().reverse().slice(0, 50).map((e) => {
      const s = L.stateOf(e.id), detail = [e.docDate ? this.t("gl_doc_on", { date: e.docDate }) : "", e.cur ? this.t("gl_fx_line", { amount: glAmount(e.cur.tx.reduce((x, [d]) => x + d, 0), e.cur.code), rate: `${e.cur.rate.num}/${e.cur.rate.den}`, source: this.t(`gl_rs_${e.cur.rate.source}`), date: e.cur.rate.date }) : "",
        e.ledgers?.length ? this.t("gl_only_ledgers", { list: e.ledgers.join(", ") }) : "", e.reason ? this.t("gl_reason_line", { why: e.reason, who: e.authority ?? "" }) : "", e.hist?.length ? e.hist.map((h) => `${this.t(`gl_st_${h.state}`)} · ${h.by} · ${h.at}`).join(" → ") : ""].filter(Boolean);
      const acts = s === "posted" && !e.reverses ? `${this.btn(`reverseopen:${e.id}`, "acl_reverse", "link")} ${this.btn(`correctopen:${e.id}`, "gl_correct", "link")} ${this.btn(`archive:${e.id}`, "gl_archive", "link")}` : s === "reversed" || s === "corrected" ? this.btn(`archive:${e.id}`, "gl_archive", "link") : "";
      return [glEsc(e.no), glEsc(e.date), `${glEsc(e.ref || this.kindWord(e.kind))}${detail.length ? `<br><span class="note">${detail.map(glEsc).join("<br>")}</span>` : ""}`, st(s), glEsc(this.c.money(e.lines.reduce((x, [, d]) => x + d, 0))), acts];
    });
    const form = this.open ? this.fixForm() : "";
    const memoForm = `<section class="of-form"><h2>${glEsc(this.t("gl_memos"))}</h2><p class="note">${glEsc(this.t("gl_memos_rule"))}</p>
      ${this.select("glMCls", "m_cls", "gl_f_class", [["statistical", this.t("gl_cls_statistical")], ["memorandum", this.t("gl_cls_memorandum")]], this.f["m_cls"] ?? "statistical")}${this.field("glMDate", "m_date", "acl_f_date", "of_hint_date", "numeric")}
      ${this.select("glMAcc", "m_account", "acl_f_account", this.accounts(), this.f["m_account"] ?? "6300")}${(this.f["m_cls"] ?? "statistical") === "statistical" ? `${this.field("glMMeasure", "m_measure", "gl_f_measure", "gl_hint_measure")}${this.field("glMQty", "m_qty", "so_f_qty", "of_hint_qty", "decimal")}` : this.field("glMAmount", "m_amount", "acl_f_amount_plain", "of_hint_price", "decimal")}
      ${this.field("glMRef", "m_ref", "acl_f_ref", "of_hint_reason")}<div class="acl-acts">${this.btn("memo", "acl_save", "primary")}</div>
      ${L.gl.memos.length ? this.table(["acl_f_date", "gl_f_class", "acl_f_account", "of_col_what", "of_col_amount"], L.gl.memos.map((m) => [glEsc(m.date), glEsc(this.t(`gl_cls_${m.cls}`)), glEsc(m.account), glEsc(m.ref || m.measure), glEsc(m.cls === "statistical" ? `${glMajor(m.qty, 3).replace(/\.?0+$/, "")} ${m.measure}` : this.c.money(m.amount))])) : ""}</section>`;
    const audit = `<section class="of-form"><h2>${glEsc(this.t("gl_audit"))}</h2><p class="note">${glEsc(this.t("gl_audit_rule", { n: L.gl.audit.length }))}</p><div class="acl-acts">${this.btn("verify", "gl_verify")}</div>
      ${this.checked === null ? "" : noticeHtml(this.t, this.checked < 0 ? { level: "success", text: this.t("gl_chain_whole", { n: L.gl.audit.length }) } : { level: "error", text: this.t("gl_chain_broken", { n: this.checked + 1 }), how: this.t("gl_chain_how") })}</section>`;
    return `${this.top("acc_drafts")}${write}${form}
      <h2>${glEsc(this.t("gl_in_progress"))}</h2>${drafts.length ? this.table(["acl_f_ref", "acl_f_date", "of_col_state", "of_col_amount", "of_col_action"], drafts) : `<p class="note">${glEsc(this.t("gl_no_drafts"))}</p>`}
      <h2>${glEsc(this.t("gl_posted"))}</h2>${posted.length ? this.table(["of_col_record", "acl_f_date", "of_col_what", "of_col_state", "of_col_amount", "of_col_action"], posted) : `<p class="note">${glEsc(this.t("gl_no_posted"))}</p>`}${memoForm}${audit}`;
  }
  /** The reverse or correct form of one posted journal: a reason and who authorised it, and for a correction the right lines. */
  private fixForm(): string {
    const [what, id] = this.open.split(":") as [string, string], e = this.L.entries.find((x) => x.id === id);
    if (!e) return "";
    const lines = what === "correct" ? this.grid("cg", this.jgCols().slice(0, 4), {}, 0) : null;
    if (lines && !lines.rows.length) lines.rows = e.lines.map(([a, d, c]) => ({ account: a, debit: d ? glMajor(d, glDecimals(this.L.gl.entity.currency) ?? 2) : "", credit: c ? glMajor(c, glDecimals(this.L.gl.entity.currency) ?? 2) : "", party: e.party }));
    return `<section class="of-form"><h2>${glEsc(this.t(what === "correct" ? "gl_correct_title" : "gl_reverse_title", { n: e.no }))}</h2><p class="note">${glEsc(this.t("gl_fix_rule"))}</p>
      ${this.field("glFDate", "x_date", "acl_f_date", "of_hint_date", "numeric")}${this.field("glFWhy", "x_reason", "acl_f_reason", "of_hint_reason")}${this.field("glFWho", "x_authority", "gl_f_authority", "gl_hint_authority")}
      ${lines ? lines.html(this.t, glEsc, "of:gl:grid") : ""}<div class="acl-acts">${this.btn(`${what}:${id}`, what === "correct" ? "gl_correct" : "acl_reverse", "primary")}${this.btn("close", "crl_cancel")}</div></section>`;
  }


  // ---- Periods and close (GL-007, GL-012, GL-014 suspense and control accounts) ---------------------------------------------
  private periodsPage(): string {
    const L = this.L, c = L.ctl, now = monthOf(this.c.today);
    this.month ||= addMonth(now, -1);
    const months = Array.from({ length: 6 }, (_, i) => addMonth(now, -i));
    const rows = months.map((m) => {
      const st = c.stateOf(m), ask = c.reopens.find((r) => r.month === m);
      const acts = st === "open" ? `${this.btn(`soft:${m}`, "gl_soft_close", "link")} ${this.btn(`hard:${m}`, "gl_hard_close", "link")}` : st === "soft_closed" ? `${this.btn(`hard:${m}`, "gl_hard_close", "link")} ${this.btn(`reopenopen:${m}`, "gl_ask_reopen", "link")}`
        : ask ? (ask.by === this.who ? glEsc(this.t("gl_reopen_waiting")) : this.btn(`reopen:${ask.id}`, "gl_approve_reopen", "link")) : this.btn(`reopenopen:${m}`, "gl_ask_reopen", "link");
      return [`<button class="link" data-act="of:gl:month:${glEsc(m)}">${glEsc(m)}</button>`, `<span class="of-tag">${glEsc(this.t(`gl_ps_${st}`))}</span>`, acts];
    });
    const reopenForm = this.open.startsWith("reopen:") ? `<section class="of-form"><h2>${glEsc(this.t("gl_ask_reopen_title", { month: this.open.slice(7) }))}</h2>${this.field("glRWhy", "r_reason", "acl_f_reason", "of_hint_reason")}<div class="acl-acts">${this.btn(`askreopen:${this.open.slice(7)}`, "gl_ask_reopen", "primary")}${this.btn("close", "crl_cancel")}</div></section>` : "";
    const tasks = c.calendar(this.month).map((t) => [glEsc(this.t(`gl_task_${t.id}`)), glEsc(t.due), `<select data-in="of:gl:owner:${glEsc(t.id)}" aria-label="${glEsc(this.t("gl_f_owner"))}">${[["", this.t("gl_anyone")], ...ACC_PEOPLE.map((p) => [p.id, this.t(p.name)])].map(([v, w]) => `<option value="${glEsc(v)}"${v === t.owner ? " selected" : ""}>${glEsc(w)}</option>`).join("")}</select>`,
      t.done ? `<span class="of-tag">${glEsc(this.t("gl_done_by", { who: this.t(ACC_PEOPLE.find((p) => p.id === t.by)?.name ?? "of_role_owner") }))}</span>` : this.btn(`done:${t.id}`, "gl_mark_done", "link")]);
    const sus = L.suspenseItems(), ctl = L.controls() as unknown as Record<string, unknown>, agree = Object.entries(ctl).filter(([k]) => k.endsWith("_agree")).every(([, v]) => v === true);
    const moved = L.entries.filter((e) => e.movedFrom || e.priorPeriod).slice(-20).reverse().map((e) => [glEsc(e.no), glEsc(e.movedFrom ?? ""), glEsc(e.date), glEsc(e.priorPeriod ? this.t("gl_prior_period", { month: e.priorPeriod }) : this.t("gl_moved_on"))]);
    return `${this.top("acc_periods")}<p class="note">${glEsc(this.t("gl_periods_rule"))}</p>${this.table(["gl_col_month", "of_col_state", "of_col_action"], rows)}${reopenForm}
      <section class="of-form"><h2>${glEsc(this.t("gl_calendar", { month: this.month }))}</h2><p class="note">${glEsc(this.t("gl_calendar_rule"))}</p>${this.table(["gl_col_task", "acl_f_due", "gl_f_owner", "of_col_action"], tasks)}</section>
      <section class="of-form"><h2>${glEsc(this.t("gl_checks"))}</h2>
        ${noticeHtml(this.t, sus.length ? { level: "warning", text: this.t("gl_suspense_open", { n: sus.length, amount: this.c.money(sus.reduce((x, y) => x + y.amount, 0)) }), how: this.t("gl_suspense_how") } : { level: "success", text: this.t("gl_suspense_empty") })}
        ${noticeHtml(this.t, agree ? { level: "success", text: this.t("gl_controls_agree") } : { level: "warning", text: this.t("gl_controls_differ"), how: this.t("gl_controls_how") })}</section>
      ${this.revalHtml()}
      ${moved.length ? `<h2>${glEsc(this.t("gl_moved"))}</h2>${this.table(["of_col_record", "gl_col_meant", "gl_col_posted", "of_col_what"], moved)}` : ""}`;
  }
  /** The rate a charge to a group company that keeps its books in another currency is written at, or nothing when both use one. */
  private icRateHtml(other: string): string {
    const there = this.c.group?.open(other)?.gl.entity.currency, here = this.L.gl.entity.currency;
    if (!there || there === here) return "";
    return `${this.field("glIRate", "i_rate", "gl_f_rate", "gl_hint_rate", "decimal")}${this.select("glISrc", "i_source", "gl_f_rate_source", GL_RATE_SOURCES.map((x) => [x, this.t(`gl_rs_${x}`)] as [string, string]), this.f["i_source"] ?? "central_bank")}<p class="note">${glEsc(this.t("gl_rate_rule", { from: here, to: there }))}</p>`;
  }
  /** The currencies other than the entity's that the books hold: those written in journals and those of bank accounts. */
  private otherCurrencies(): string[] {
    const L = this.L, home = L.gl.entity.currency;
    return [...new Set([...L.entries.flatMap((e) => (e.cur ? [e.cur.code] : [])), ...L.banks.codes().map((c) => L.bankCurrency(c))])].filter((c) => c !== home).sort();
  }
  /** The month-end revaluation of one other currency (GL-002, close task "revaluation"): the rate with its source and date, a
   *  preview of every account it moves worked out from the books, and Prepare, which a second person approves. */
  private revalHtml(): string {
    const L = this.L, list = this.otherCurrencies(), home = L.gl.entity.currency;
    if (!list.length) return `<section class="of-form"><h2>${glEsc(this.t("gl_reval"))}</h2><p class="note">${glEsc(this.t("gl_reval_none"))}</p></section>`;
    const cur = list.includes(this.f["v_currency"] ?? "") ? this.f["v_currency"]! : list[0]!, day = (this.f["v_date"] ?? "").trim() || dayEnd(this.month);
    const fr = readRate(this.f["v_rate"] ?? ""), rate: Rate | null = fr ? { ...fr, source: this.f["v_source"] || "central_bank", date: (this.f["v_rate_date"] ?? "").trim() || day } : null;
    const pre = rate ? L.revaluation(cur, rate, day) : null;
    const rows = pre && !pre.why ? pre.rows.map((r) => [glEsc(`${r.account}${r.party ? ` · ${r.party}` : ""}`), glEsc(glAmount(r.foreign, cur)), glEsc(this.c.money(r.booked)), glEsc(this.c.money(r.value)), glEsc(this.c.money(r.diff))]) : [];
    return `<section class="of-form"><h2>${glEsc(this.t("gl_reval"))}</h2><p class="note">${glEsc(this.t("gl_reval_rule"))}</p>
      ${this.select("glVCur", "v_currency", "gl_f_currency", list.map((c) => [c, c] as [string, string]), cur)}${this.field("glVDate", "v_date", "acl_f_date", "of_hint_date", "numeric")}
      ${this.field("glVRate", "v_rate", "gl_f_rate", "gl_hint_rate", "decimal")}${this.select("glVSrc", "v_source", "gl_f_rate_source", GL_RATE_SOURCES.map((x) => [x, this.t(`gl_rs_${x}`)] as [string, string]), this.f["v_source"] ?? "central_bank")}${this.field("glVRDate", "v_rate_date", "gl_f_rate_date", "of_hint_date", "numeric")}
      <p class="note">${glEsc(this.t("gl_rate_rule", { from: cur, to: home }))}</p>
      ${pre?.why ? noticeHtml(this.t, { level: "warning", text: this.t(pre.why), how: this.t("gl_reval_how") }) : ""}
      ${rows.length ? this.table(["acl_f_account", "gl_col_foreign", "gl_col_booked", "gl_col_at_rate", "gl_col_diff"], rows) : ""}
      <div class="acl-acts">${this.btn("reval", "gl_reval_prepare", "primary")}${this.c.rateOn ? this.btn("revalrate", "gl_reval_use") : ""}</div></section>`;
  }

  // ---- Recurring journals, schedules, allocations and group charges (GL-011, AUT-001, GL-014) --------------------------------
  private tlCols(): GridCol[] { return this.jgCols().slice(0, 3); }
  private atCols(): GridCol[] { return [{ key: "account", label: "acl_f_account", kind: "choice", options: this.accounts() }, { key: "share", label: "gl_f_share", kind: "amount", hint: "of_hint_percent" }, { key: "qty", label: "gl_f_driver_qty", kind: "amount", hint: "of_hint_qty" }]; }
  private recurringPage(): string {
    const L = this.L, c = L.ctl;
    const tpl = `<section class="of-form"><h2>${glEsc(this.t("gl_templates"))}</h2><p class="note">${glEsc(this.t("gl_templates_rule"))}</p>${this.field("glTName", "t_name", "gl_f_name", "gl_hint_template")}${this.grid("tl", this.tlCols(), { account: "6000" }, 2).html(this.t, glEsc, "of:gl:grid")}<div class="acl-acts">${this.btn("savetemplate", "gl_save_template", "primary")}</div>
      ${c.templates.length ? this.table(["gl_f_name", "gl_col_version", "of_col_amount"], c.templates.map((t) => [glEsc(t.name), glEsc(this.t("gl_version_n", { n: t.version })), glEsc(this.c.money(t.lines.reduce((x, [, d]) => x + d, 0)))])) : `<p class="note">${glEsc(this.t("gl_no_templates"))}</p>`}</section>`;
    const tOpts = c.templates.map((t) => [t.id, t.name] as [string, string]);
    const rec = `<section class="of-form"><h2>${glEsc(this.t("gl_recurring"))}</h2><p class="note">${glEsc(this.t("gl_recurring_rule"))}</p>
      ${tOpts.length ? `${this.select("glRT", "c_template", "gl_f_template", tOpts, this.f["c_template"] ?? tOpts[0]![0])}${this.select("glREv", "c_every", "gl_f_every", GL_EVERY.map((e) => [e, this.t(`gl_ev_${e}`)] as [string, string]), this.f["c_every"] ?? "month")}${this.field("glRDay", "c_day", "gl_f_day", "gl_hint_day", "numeric")}${this.field("glRFrom", "c_from", "gl_f_from", "of_hint_date", "numeric")}<div class="acl-acts">${this.btn("addrec", "gl_add_recurring", "primary")}</div>` : `<p class="note">${glEsc(this.t("gl_template_first"))}</p>`}
      ${c.recurrences.length ? `${this.table(["gl_f_template", "gl_f_every", "gl_col_made"], c.recurrences.map((r) => [glEsc(c.templates.find((t) => t.id === r.template)?.name ?? ""), glEsc(this.t(`gl_ev_${r.every}`)), glEsc(this.t("gl_made_n", { n: r.made.length }))]))}<div class="acl-acts">${this.btn("tryrun", "gl_try_run")}${this.btn("run", "gl_run_now", "primary")}</div>` : ""}
      ${this.runNote.length ? this.table(["acl_f_date", "gl_f_template", "gl_col_version", "of_col_state"], this.runNote.map((x) => [glEsc(x.day), glEsc(x.template), glEsc(this.t("gl_version_n", { n: x.version })), glEsc(this.t(x.made ? "gl_st_submitted" : x.why ? x.why : "gl_would_make"))])) : ""}</section>`;
    const sch = `<section class="of-form"><h2>${glEsc(this.t("gl_schedules"))}</h2><p class="note">${glEsc(this.t("gl_schedules_rule"))}</p>
      ${this.select("glSK", "s_kind", "gl_f_schedule_kind", GL_SCHEDULE_KINDS.map((k) => [k, this.t(`gl_sk_${k}`)] as [string, string]), this.f["s_kind"] ?? "prepayment")}${this.field("glSRef", "s_ref", "acl_f_ref", "gl_hint_schedule")}${this.field("glSTot", "s_total", "acl_f_amount_plain", "of_hint_price", "decimal")}${this.field("glSM", "s_months", "gl_f_months", "gl_hint_months", "numeric")}${this.field("glSStart", "s_start", "gl_f_start_month", "gl_hint_month", "numeric")}
      ${this.select("glSBal", "s_balance", "gl_f_balance_account", this.accounts(), this.f["s_balance"] ?? "1300")}${this.select("glSRes", "s_result", "gl_f_result_account", this.accounts(), this.f["s_result"] ?? "6000")}<div class="acl-acts">${this.btn("addschedule", "gl_add_schedule", "primary")}${c.schedules.length ? this.btn("runschedules", "gl_run_schedules") : ""}</div>
      ${c.schedules.length ? this.table(["acl_f_ref", "gl_f_schedule_kind", "acl_f_amount_plain", "gl_col_made"], c.schedules.map((x) => [glEsc(x.ref), glEsc(this.t(`gl_sk_${x.kind}`)), glEsc(this.c.money(x.total)), glEsc(this.t("gl_made_of", { n: x.made.length, of: x.months }))])) : ""}</section>`;
    const alloc = `<section class="of-form"><h2>${glEsc(this.t("gl_allocation"))}</h2><p class="note">${glEsc(this.t("gl_allocation_rule"))}</p>
      ${this.field("glADate", "a_date", "acl_f_date", "of_hint_date", "numeric")}${this.select("glAFrom", "a_from", "gl_f_from_account", this.accounts(), this.f["a_from"] ?? "6000")}${this.field("glAAmt", "a_amount", "acl_f_amount_plain", "of_hint_price", "decimal")}${this.field("glARef", "a_ref", "acl_f_ref", "gl_hint_allocation")}
      ${this.grid("at", this.atCols(), { account: "6000" }, 2).html(this.t, glEsc, "of:gl:grid")}<div class="acl-acts">${this.btn("allocate", "gl_allocate", "primary")}</div></section>`;
    const others = this.c.group?.list() ?? [];
    const ic = `<section class="of-form"><h2>${glEsc(this.t("gl_group_charge"))}</h2><p class="note">${glEsc(this.t("gl_group_charge_rule"))}</p>
      ${others.length ? `${this.select("glICo", "i_other", "gl_f_other_company", others.map((o) => [o.id, o.name] as [string, string]), this.f["i_other"] ?? others[0]!.id)}${this.field("glIDate", "i_date", "acl_f_date", "of_hint_date", "numeric")}${this.field("glIAmt", "i_amount", "acl_f_amount_plain", "of_hint_price", "decimal")}${this.field("glIRef", "i_ref", "acl_f_ref", "gl_hint_ic")}${this.icRateHtml(this.f["i_other"] ?? others[0]!.id)}<div class="acl-acts">${this.btn("charge", "gl_charge", "primary")}</div>` : `<p class="note">${glEsc(this.t("gl_no_group"))}</p>`}</section>`;
    const seg = `<section class="of-form"><h2>${glEsc(this.t("gl_splitting"))}</h2><p class="note">${glEsc(this.t("gl_splitting_rule"))}</p>${this.select("glSeg", "seg", "gl_f_segment", [["", this.t("gl_none")], ...GL_SEGMENTS.map((d) => [d, this.t(`gl_dim_${d}`)] as [string, string])], c.splitBy ?? "")}<div class="acl-acts">${this.btn("segment", "acl_save")}</div></section>`;
    return `${this.top("acc_recurring")}${tpl}${rec}${sch}${alloc}${ic}${seg}`;
  }

  // ---- Approval rules, delegation, conflicts and documents (SOD-001, DOC-001) -----------------------------------------------
  private rlCols(): GridCol[] {
    const roles: [string, string][] = [["", this.t("gl_none")], ...["accountant", "manager", "owner"].map((r) => [r, this.t(`of_role_${r}`)] as [string, string])];
    return [{ key: "kind", label: "gl_f_kind_of_entry", kind: "choice", options: ["manual_journal", "reversal", "correction", "opening_balance", "write_off", "*"].map((k) => [k, this.t(k === "*" ? "gl_any_kind" : `acl_pk_${k}`)] as [string, string]) },
      { key: "from", label: "gl_f_from_amount", kind: "amount", hint: "of_hint_price" }, { key: "to", label: "gl_f_to_amount", kind: "amount", hint: "of_hint_price" },
      { key: "risk", label: "gl_f_risk", kind: "choice", options: GL_RISKS.map((r) => [r, this.t(`gl_risk_${r}`)] as [string, string]) }, { key: "r1", label: "gl_f_step_1", kind: "choice", options: roles.slice(1) }, { key: "r2", label: "gl_f_step_2", kind: "choice", options: roles }];
  }
  private approvalsPage(): string {
    const L = this.L, c = L.ctl, name = (id: string): string => this.t(ACC_PEOPLE.find((p) => p.id === id)?.name ?? "of_role_owner");
    const rules = c.rules.map((r) => [glEsc(r.kind === "*" ? this.t("gl_any_kind") : this.t(`acl_pk_${r.kind}`)), glEsc(`${this.c.money(r.from)} – ${r.to === null ? this.t("gl_no_upper") : this.c.money(r.to)}`), glEsc(this.t(`gl_risk_${r.risk}`)), glEsc(r.roles.map((x) => this.t(`of_role_${x}`)).join(" → "))]);
    const people = ACC_PEOPLE.map((p) => [p.id, this.t(p.name)] as [string, string]);
    const conflicts = L.conflicts().map((x) => [glEsc(name(x.person)), glEsc(this.t(x.what))]);
    const docs = L.ctl.docs.filter((d) => !d.deleted).slice(-30).reverse().map((d) => [uploadHtml(d.name, 100, "queued", this.t), glEsc(this.t("gl_version_n", { n: d.version })), `<code>${glEsc(d.hash.slice(0, 12))}</code>`, glEsc(d.keepUntil), glEsc(d.roles.length ? d.roles.map((r) => this.t(`of_role_${r}`)).join(", ") : this.t("gl_everyone"))]);
    return `${this.top("acc_approvals")}
      <section class="of-form"><h2>${glEsc(this.t("gl_rules"))}</h2><p class="note">${glEsc(this.t("gl_rules_rule"))}</p>${this.grid("rl", this.rlCols(), { kind: "manual_journal", risk: "normal", r1: "manager" }).html(this.t, glEsc, "of:gl:grid")}<div class="acl-acts">${this.btn("saverules2", "crl_check_add", "primary")}</div>
        ${rules.length ? this.table(["gl_f_kind_of_entry", "of_col_amount", "gl_f_risk", "gl_col_steps"], rules) : `<p class="note">${glEsc(this.t("gl_no_rules"))}</p>`}${this.btn("escalate", "gl_escalate")}</section>
      <section class="of-form"><h2>${glEsc(this.t("gl_delegation"))}</h2><p class="note">${glEsc(this.t("gl_delegation_rule"))}</p>${this.select("glDFrom", "d_from", "gl_f_delegate_from", people, this.f["d_from"] ?? "u-jean")}${this.select("glDTo", "d_to", "gl_f_delegate_to", people, this.f["d_to"] ?? "u-amina")}${this.field("glDS", "d_start", "gl_f_from", "of_hint_date", "numeric")}${this.field("glDE", "d_end", "gl_f_until", "of_hint_date", "numeric")}<div class="acl-acts">${this.btn("delegate", "gl_delegate", "primary")}</div>
        ${c.delegations.length ? this.table(["gl_f_delegate_from", "gl_f_delegate_to", "gl_f_from", "gl_f_until"], c.delegations.map((d) => [glEsc(name(d.from)), glEsc(name(d.to)), glEsc(d.start), glEsc(d.end)])) : ""}</section>
      <section class="of-form"><h2>${glEsc(this.t("gl_conflicts"))}</h2>${conflicts.length ? this.table(["gl_col_person", "of_col_what"], conflicts) : `<p class="note">${glEsc(this.t("gl_no_conflicts"))}</p>`}</section>
      <section class="of-form"><h2>${glEsc(this.t("gl_documents"))}</h2><p class="note">${glEsc(this.t("gl_documents_rule"))}</p>
        ${L.entries.length ? `${this.select("glDocRec", "doc_record", "gl_f_record", L.entries.slice(-20).reverse().map((e) => [e.id, `${e.no} · ${e.ref || this.kindWord(e.kind)}`] as [string, string]), this.f["doc_record"] ?? (L.entries[L.entries.length - 1]?.id ?? ""))}<label class="of-field" for="glDocFile"><span>${glEsc(this.t("gl_f_file"))}</span><input id="glDocFile" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.txt" data-file="of:gl:doc:${glEsc(this.f["doc_record"] ?? (L.entries[L.entries.length - 1]?.id ?? ""))}"></label>` : `<p class="note">${glEsc(this.t("gl_documents_first"))}</p>`}
        ${docs.length ? this.table(["gl_f_name", "gl_col_version", "gl_col_fingerprint", "gl_col_keep_until", "gl_col_who_opens"], docs) : `<p class="note">${glEsc(this.t("gl_no_documents"))}</p>`}</section>`;
  }


  // ---- Dashboard and saved views (UX-001) ------------------------------------------------------------------------------------
  /** The plain line every LynkAcc page shows: online or offline, and how many changes wait to be sent. */
  statusLine(): string {
    const on = this.c.online?.() ?? true, n = this.c.waiting?.() ?? 0;
    return `<p class="gl-status" role="status" data-online="${on}">${this.c.icon(on ? "ui-sync" : "ui-offline")}<span>${glEsc(this.t(on ? (n ? "gl_online_waiting" : "gl_online") : "gl_offline_waiting", { n }))}</span></p>`;
  }
  private dashboardPage(): string {
    const L = this.L, person = ACC_PEOPLE.find((p) => p.id === this.who), role = person?.role ?? "owner";
    const tiles = dashboard(L, role, this.who, this.c.today).map((d) => `<button class="of-card gl-tile" data-act="of:gl:open:${glEsc(d.page)}"><span class="note">${glEsc(this.t(`gl_tile_${d.id}`))}</span><strong>${glEsc(d.money ? this.c.money(d.value) : String(d.value))}</strong></button>`).join("");
    const views = L.reps.viewsOf(this.who);
    const pageOpts: [string, string][] = ["acc_bank", "acc_reconcile", "acc_reports", "acc_runs", "acc_drafts", "acc_banks", "acc_periods"].map((p) => [p, this.t(`of_page_${p}`)]);
    return `${this.top("acc_dashboard")}${this.statusLine()}<p class="note">${glEsc(this.t("gl_dashboard_rule", { role: this.t(`of_role_${role}`) }))}</p><div class="gl-tiles">${tiles}</div>
      <section class="of-form"><h2>${glEsc(this.t("gl_saved_views"))}</h2><p class="note">${glEsc(this.t("gl_views_rule"))}</p>
        ${this.field("glVName", "v_name", "gl_f_name", "gl_hint_view")}${this.select("glVPage", "v_page", "gl_f_page", pageOpts, this.f["v_page"] ?? "acc_reconcile")}${this.field("glVFrom", "v_from", "acl_f_from", "of_hint_date", "numeric")}${this.field("glVTo", "v_to", "acl_f_to", "of_hint_date", "numeric")}
        <div class="acl-acts">${this.btn("saveview", "gl_save_view", "primary")}</div>
        ${views.length ? this.table(["gl_f_name", "gl_f_page", "of_col_action"], views.map((v) => [glEsc(v.name), glEsc(this.t(`of_page_${v.page}`)), `${this.btn(`openview:${v.id}`, "gl_open_view", "link")} ${this.btn(`dropview:${v.id}`, "gl_remove", "link")}`])) : `<p class="note">${glEsc(this.t("gl_no_views"))}</p>`}</section>`;
  }

  // ---- Bank accounts, statement files, matching and reconciliations (BNK-001, BNK-003, BNK-004, BNK-005) ---------------------
  private brCols(): GridCol[] { return [{ key: "text", label: "gl_f_rule_text", kind: "text", hint: "gl_hint_rule_text" }, { key: "min", label: "gl_f_from_amount", kind: "amount", hint: "of_hint_price" }, { key: "max", label: "gl_f_to_amount", kind: "amount", hint: "of_hint_price" }, { key: "account", label: "acl_f_account", kind: "choice", options: this.accounts().filter(([c]) => !this.L.banks.codes().includes(c)) }]; }
  private bankName(code: string): string { const a = this.L.banks.account(code, this.L.gl.entity.currency); return code === GL_BANK_PARENT && !a.name ? `${code} ${this.t("of_acct_1020")}` : `${code} ${a.name} · ${a.bank} · ${a.currency}`; }
  private banksPage(): string {
    const L = this.L, B = L.banks, code = L.bankCode, dec = glDecimals(L.bankCurrency()) ?? 2, amt = (n: number): string => glAmount(n, L.bankCurrency());
    const chooser = this.select("glBank", "bank", "gl_f_bank_account", B.all().map((c) => [c, this.bankName(c)] as [string, string]), code);
    const add = `<section class="of-form"><h2>${glEsc(this.t("gl_add_bank"))}</h2><p class="note">${glEsc(this.t("gl_banks_rule"))}</p>${this.field("glBName", "b_name", "gl_f_name", "gl_hint_bank_account")}${this.field("glBBank", "b_bank", "gl_f_bank", "gl_hint_bank")}${this.select("glBCur", "b_currency", "gl_f_currency", CURRENCIES.map((c) => [c, c] as [string, string]), this.f["b_currency"] ?? L.gl.entity.currency)}<div class="acl-acts">${this.btn("addbank", "gl_add_bank", "primary")}</div></section>`;
    const files = B.batches.filter((b) => b.acct === code).slice().reverse().map((b) => [uploadHtml(b.name, 100, "queued", this.t), glEsc(b.format.toUpperCase()), glEsc(this.t("gl_lines_n", { n: b.lines.length })), glEsc(b.at.slice(0, 10)), b.undone ? `<span class="of-tag">${glEsc(this.t("gl_undone"))}</span>` : this.btn(`undofile:${b.id}`, "gl_undo", "link")]);
    const items = L.bankItems(), open = L.bank.filter((l) => L.onBank(l) && L.lineOpen(l)), rules = L.ruleSuggestions();
    const itemOpts = items.map((i) => [i.id, `${L.entries.find((e) => e.id === i.id)?.no ?? ""} · ${i.ref || "-"} · ${amt(i.amount)}`] as [string, string]);
    const lineRows = open.map((l) => {
      const pick = this.f[`pick_${l.id}`] ?? itemOpts[0]?.[0] ?? "", opp = open.filter((o) => o.amount === -l.amount && o.id !== l.id), rule = rules.find((r) => r.line === l.id);
      const choose = itemOpts.length ? `<select data-in="of:gl:f:pick_${glEsc(l.id)}" aria-label="${glEsc(this.t("gl_f_entry"))}">${itemOpts.map(([v, w]) => `<option value="${glEsc(v)}"${v === pick ? " selected" : ""}>${glEsc(w)}</option>`).join("")}</select>` : "";
      const acts = [itemOpts.length ? `${this.btn(`partial:${l.id}`, "gl_match_partial", "link")} ${this.btn(`tolerance:${l.id}`, "gl_match_tolerance", "link")}` : "", opp.length ? this.btn(`reverse:${l.id}:${opp[0]!.id}`, "gl_reverse_pair", "link") : "",
        rule ? this.btn(`userule:${l.id}:${rule.account}`, "gl_record_rule", "link") : ""].filter(Boolean).join(" ");
      const what = [l.ref, l.desc].filter(Boolean).join(" · ");
      return [`${glEsc(l.date)}${what ? `<br><span class="note">${glEsc(what)}</span>` : ""}`, glEsc(amt(l.amount)), `${choose}${rule ? `<span class="note">${glEsc(this.t("gl_rule_says", { account: `${rule.account} ${this.t(`of_acct_${rule.account.split(".")[0]}`)}` }))}</span>` : ""}`, acts];
    });
    const waitingEvidence = L.pending.filter((p) => p.evidence && p.bankLine && L.bank.find((x) => x.id === p.bankLine && L.onBank(x))).map((p) => [glEsc(p.ref), glEsc(this.c.money(p.lines.reduce((x, [, d]) => x + d, 0))),
      L.docs[p.bankLine!]?.length ? `<span class="of-tag">${glEsc(this.t("gl_evidence_in"))}</span>` : `<label class="of-field" for="glEv${glEsc(p.id)}"><span>${glEsc(this.t("gl_f_evidence"))}</span><input id="glEv${glEsc(p.id)}" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.txt" data-file="of:gl:ev:${glEsc(p.bankLine!)}"></label>`]);
    const sug = L.suggestions().pairs, bulkLog = L.reps.bulk.filter((b) => b.kind === "bank_match").slice().reverse().slice(0, 10);
    const preview = this.bulkPreview && sug.length ? `${this.table(["gl_col_line", "gl_col_entry", "of_col_amount"], sug.map(([l, e]) => { const ln = L.bank.find((x) => x.id === l)!, en = L.entries.find((x) => x.id === e); return [glEsc(`${ln.date} ${ln.ref}`), glEsc(`${en?.no ?? ""} ${en?.ref ?? ""}`), glEsc(amt(ln.amount))]; }))}<div class="acl-acts">${this.btn("bulkmatch", "gl_bulk_confirm", "primary")}${this.btn("bulkcancel", "crl_cancel")}</div>` : "";
    const bulk = `<section class="of-form"><h2>${glEsc(this.t("gl_bulk"))}</h2><p class="note">${glEsc(this.t("gl_bulk_rule"))}</p>${sug.length ? (this.bulkPreview ? "" : `<div class="acl-acts">${this.btn("bulkpreview", "gl_bulk_preview")}</div>`) : `<p class="note">${glEsc(this.t("gl_bulk_none"))}</p>`}${preview}
      ${bulkLog.length ? this.table(["gl_col_when", "gl_col_made", "of_col_action"], bulkLog.map((b) => [glEsc(b.at.slice(0, 16)), glEsc(this.t("gl_matched_n", { n: b.items.length })), b.undone ? `<span class="of-tag">${glEsc(this.t("gl_undone"))}</span>` : this.btn(`undobulk:${b.id}`, "gl_undo", "link")])) : ""}</section>`;
    const recs = L.recsHere().filter((r) => r.approvedBy).slice().reverse().map((r, i) => [glEsc(`${r.from} – ${r.to}`), glEsc(this.t(ACC_PEOPLE.find((p) => p.id === r.approvedBy)?.name ?? "of_role_owner")), (L.docs[r.id] ?? []).map((d) => uploadHtml(d.name, 100, "queued", this.t)).join("") + `<label class="of-field" for="glSt${glEsc(r.id)}"><span>${glEsc(this.t("cq_stmt_paper"))}</span><input id="glSt${glEsc(r.id)}" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.txt" data-file="of:gl:ev:${glEsc(r.id)}"></label>`, i === 0 ? this.btn(`reopenrec:${r.id}`, "gl_reopen_rec", "link") : `<span class="of-tag">${glEsc(this.t("gl_locked"))}</span>`]);
    const reopenForm = this.open.startsWith("rec:") ? `<section class="of-form"><h2>${glEsc(this.t("gl_reopen_rec"))}</h2><p class="note">${glEsc(this.t("gl_reopen_rec_rule"))}</p>${this.field("glRRWhy", "rr_reason", "acl_f_reason", "of_hint_reason")}<div class="acl-acts">${this.btn(`dorecreopen:${this.open.slice(4)}`, "gl_reopen_rec", "primary")}${this.btn("close", "crl_cancel")}</div></section>` : "";
    const reopens = B.reopens.filter((r) => L.recs.find((x) => x.id === r.rec && (x.acct ?? GL_BANK_PARENT) === code)).map((r) => [glEsc(r.at.slice(0, 16)), glEsc(this.t(ACC_PEOPLE.find((p) => p.id === r.by)?.name ?? "of_role_owner")), glEsc(r.reason)]);
    this.f["tol"] ??= glMajor(L.bankTolerance, dec);
    return `${this.top("acc_banks")}${this.statusLine()}${chooser}${add}
      <section class="of-form"><h2>${glEsc(this.t("gl_statement_files"))}</h2><p class="note">${glEsc(this.t("gl_files_rule", { formats: "CSV, XLSX, OFX, QIF, MT940, CAMT.053" }))}</p>${files.length ? this.table(["gl_f_name", "gl_col_format", "gl_col_lines", "gl_col_when", "of_col_action"], files) : `<p class="note">${glEsc(this.t("gl_no_files"))}</p>`}</section>
      <section class="of-form"><h2>${glEsc(this.t("gl_matching"))}</h2><p class="note">${glEsc(this.t("gl_matching_rule"))}</p>
        ${this.field("glTol", "tol", "gl_f_tolerance", "gl_hint_tolerance", "decimal")}<div class="acl-acts">${this.btn("settol", "acl_save")}</div>
        ${lineRows.length ? this.table(["acl_f_date", "of_col_amount", "gl_f_entry", "of_col_action"], lineRows) : `<p class="note">${glEsc(this.t("gl_no_open_lines"))}</p>`}
        ${waitingEvidence.length ? `<h3>${glEsc(this.t("gl_waiting_evidence"))}</h3>${this.table(["acl_f_ref", "of_col_amount", "gl_f_evidence"], waitingEvidence)}` : ""}</section>
      ${bulk}
      <section class="of-form"><h2>${glEsc(this.t("gl_bank_rules"))}</h2><p class="note">${glEsc(this.t("gl_bank_rules_rule"))}</p>${this.grid("br", this.brCols(), { account: "6110" }).html(this.t, glEsc, "of:gl:grid")}<div class="acl-acts">${this.btn("saverules3", "crl_check_add", "primary")}</div>
        ${B.rules.filter((r) => r.acct === code).length ? this.table(["gl_f_rule_text", "of_col_amount", "acl_f_account", "of_col_action"], B.rules.filter((r) => r.acct === code).map((r) => [glEsc(r.text || "-"), glEsc(`${r.min === null ? "" : amt(r.min)} – ${r.max === null ? "" : amt(r.max)}`), glEsc(r.account), this.btn(`droprule:${r.id}`, "gl_remove", "link")])) : ""}</section>
      <section class="of-form"><h2>${glEsc(this.t("gl_reconciliations"))}</h2><p class="note">${glEsc(this.t("gl_recs_rule"))}</p>${recs.length ? this.table(["gl_col_period", "gl_col_approved_by", "cq_stmt_col", "of_col_action"], recs) : `<p class="note">${glEsc(this.t("gl_no_recs"))}</p>`}
        ${reopens.length ? `<h3>${glEsc(this.t("gl_reopenings"))}</h3>${this.table(["gl_col_when", "gl_col_person", "acl_f_reason"], reopens)}` : ""}</section>${reopenForm}`;
  }

  // ---- Report runs, comparison, budget and drill-through (GL-015, GL-016) ---------------------------------------------------
  private params(): ReportParams {
    const y = this.c.today.slice(0, 4);
    return { report: this.f["r_kind"] ?? "profit_and_loss", from: (this.f["r_from"] ?? "").trim() || `${y}-01-01`, to: (this.f["r_to"] ?? "").trim() || this.c.today, compare: this.f["r_compare"] ?? "none", ledger: this.f["r_ledger"] ?? "", account: this.f["r_account"] ?? "6000" };
  }
  private rowLabel(key: string, kind: string): string {
    if (key === "profit") return this.t("of_profit");
    if (kind === "ledger" || kind === "journals") { const e = this.L.entries.find((x) => x.id === key); return e ? `${e.no} · ${e.date} · ${e.ref || this.kindWord(e.kind)}` : key; }
    return `${key} ${this.t(`of_acct_${key.split(".")[0]}`)}`;
  }
  runDoc(): OutDoc | null {
    const f = this.figures; if (!f) return null;
    const p = this.params(), cell = (n: number) => ({ text: this.c.money(n), minor: n, decimals: glDecimals(this.L.gl.entity.currency) ?? 2 });
    const head = [this.t("of_col_what"), this.t("of_col_amount"), ...(f.compareTotal !== null ? [this.t(p.report === "budget_vs_actual" ? "gl_col_budget" : "gl_col_compare"), this.t("gl_col_difference")] : [])];
    const rows = f.rows.map((r) => [this.rowLabel(r.key, p.report), cell(r.amount), ...(r.compare !== null ? [cell(r.compare), cell(r.amount - r.compare)] : [])]);
    const root = typeof document !== "undefined" ? document.documentElement : null;
    return { title: this.t(`gl_rk_${p.report}`), about: [this.t("acl_period", { from: f.from, to: f.to }), ...(f.cFrom ? [this.t("gl_compared_with", { from: f.cFrom, to: f.cTo ?? "" })] : [])], sections: [{ heading: this.t(`gl_rk_${p.report}`), table: { head, rows, num: head.map((_, i) => i).slice(1) } }], lang: root?.lang || "en", dir: root?.dir === "rtl" ? "rtl" : "ltr", file: `${this.t(`gl_rk_${p.report}`)} ${f.to}` };
  }
  private bgCols(): GridCol[] { return [{ key: "account", label: "acl_f_account", kind: "choice", options: this.accounts().filter(([c]) => ["income", "expense"].includes(this.L.chart()[c]?.type ?? "")) }, { key: "amount", label: "gl_col_budget", kind: "amount", hint: "of_hint_price" }]; }
  private runsPage(): string {
    const L = this.L, p = this.params(), f = this.figures, ledgers: [string, string][] = [["", this.t("gl_all_ledgers")], ...L.gl.ledgers.map((l) => [l.id, `${l.id} ${this.t(`gl_pr_${l.principle}`)}`] as [string, string])];
    const form = `<section class="of-form"><h2>${glEsc(this.t("gl_run_report"))}</h2><p class="note">${glEsc(this.t("gl_runs_rule"))}</p>
      ${this.select("glRK", "r_kind", "gl_f_report", GL_REPORT_KINDS.map((k) => [k, this.t(`gl_rk_${k}`)] as [string, string]), p.report)}${this.field("glRF", "r_from", "acl_f_from", "of_hint_date", "numeric")}${this.field("glRT2", "r_to", "acl_f_to", "of_hint_date", "numeric")}
      ${p.report === "budget_vs_actual" ? "" : this.select("glRC", "r_compare", "gl_f_compare", GL_COMPARISONS.map((k) => [k, this.t(`gl_cmp_${k}`)] as [string, string]), p.compare)}${this.select("glRL", "r_ledger", "gl_f_ledger", ledgers, p.ledger)}
      ${p.report === "ledger" ? this.select("glRA", "r_account", "acl_f_account", this.accounts(), p.account) : ""}<div class="acl-acts">${this.btn("runreport", "gl_run", "primary")}</div></section>`;
    const drillable = (k: string): boolean => k !== "profit" && (p.report === "trial_balance" || p.report === "balance_sheet" || p.report === "profit_and_loss" || p.report === "budget_vs_actual");
    const rows = f ? f.rows.map((r) => [p.report === "ledger" || p.report === "journals" ? `<button class="link" data-act="of:gl:trail:${glEsc(r.key)}">${glEsc(this.rowLabel(r.key, p.report))}</button>` : drillable(r.key) ? `<button class="link" data-act="of:gl:drill:${glEsc(r.key)}">${glEsc(this.rowLabel(r.key, p.report))}</button>` : glEsc(this.rowLabel(r.key, p.report)),
      glEsc(this.c.money(r.amount)), ...(f.compareTotal !== null ? [glEsc(this.c.money(r.compare ?? 0)), glEsc(this.c.money(r.amount - (r.compare ?? 0)))] : [])]) : [];
    const head = ["of_col_what", "of_col_amount", ...(f && f.compareTotal !== null ? [p.report === "budget_vs_actual" ? "gl_col_budget" : "gl_col_compare", "gl_col_difference"] : [])];
    const result = f ? `<section class="of-form"><h2>${glEsc(this.t(`gl_rk_${p.report}`))}</h2><p class="note">${glEsc(this.t("acl_period", { from: f.from, to: f.to }))}${f.cFrom ? ` · ${glEsc(this.t("gl_compared_with", { from: f.cFrom, to: f.cTo ?? "" }))}` : ""}</p>
      ${rows.length ? this.table(head, [...rows, [`<strong>${glEsc(this.t("acl_col_total"))}</strong>`, `<strong>${glEsc(this.c.money(f.total))}</strong>`, ...(f.compareTotal !== null ? [glEsc(this.c.money(f.compareTotal)), glEsc(this.c.money(f.total - f.compareTotal))] : [])]]) : `<p class="note">${glEsc(this.t("gl_no_figures"))}</p>`}
      ${rows.length ? outputsHtml((k) => this.t(k), glEsc, "of:gl:out") : ""}</section>` : "";
    const tr = this.trailOf ? journalTrail(L, this.trailOf) : null;
    const trail = tr ? `<section class="of-form"><h2>${glEsc(this.t("gl_trail_title", { n: tr.entry.no }))}</h2><p class="note">${glEsc(`${tr.entry.date} · ${tr.entry.ref || this.kindWord(tr.entry.kind)}`)}</p>
      ${this.table(["acl_f_account", "acl_f_debit", "acl_f_credit"], tr.entry.lines.map(([a, d, c]) => [glEsc(`${a} ${this.t(`of_acct_${a.split(".")[0]}`)}`), d ? glEsc(this.c.money(d)) : "", c ? glEsc(this.c.money(c)) : ""]))}
      <h3>${glEsc(this.t("gl_documents"))}</h3>${tr.attached.length || tr.stored.length ? `<ul class="rows">${[...tr.attached.map((d) => d.name), ...tr.stored.map((d) => `${d.name} · ${this.t("gl_version_n", { n: d.version })}`)].map((n) => `<li>${uploadHtml(n, 100, "queued", this.t)}</li>`).join("")}</ul>` : `<p class="note">${glEsc(this.t("gl_no_documents"))}</p>`}
      <h3>${glEsc(this.t("gl_approval_steps"))}</h3>${tr.history.length ? this.table(["of_col_state", "gl_col_person", "gl_col_when"], tr.history.map((h) => [glEsc(this.t(`gl_st_${h.state}`)), glEsc(this.t(ACC_PEOPLE.find((x) => x.id === h.by)?.name ?? "of_role_owner")), glEsc(h.at)])) : `<p class="note">${glEsc(this.t("gl_posted_direct"))}</p>`}
      <h3>${glEsc(this.t("gl_audit"))}</h3>${tr.audit.length ? this.table(["gl_col_link", "gl_col_person", "gl_col_when", "gl_col_fingerprint"], tr.audit.map((a) => [glEsc(String(a.n)), glEsc(this.t(ACC_PEOPLE.find((x) => x.id === a.by)?.name ?? "of_role_owner")), glEsc(a.at), `<code>${glEsc(a.hash.slice(0, 12))}</code>`])) : ""}
      <div class="acl-acts">${this.btn("closetrail", "crl_cancel")}</div></section>` : "";
    const runs = L.reps.runs.slice().reverse().slice(0, 20).map((r) => [glEsc(r.at.slice(0, 16)), glEsc(this.t(`gl_rk_${r.params.report}`)), glEsc(`${r.params.from} – ${r.params.to}`), this.againNote?.id === r.id ? `<span class="of-tag">${glEsc(this.t(this.againNote.same ? "gl_same_figures" : "gl_figures_changed"))}</span>` : this.btn(`again:${r.id}`, "gl_run_again", "link")]);
    const year = (this.f["b_year"] ?? "").trim() || this.c.today.slice(0, 4), budget = Object.entries(L.reps.budgets[year] ?? {});
    return `${this.top("acc_runs")}${this.statusLine()}${form}${result}${trail}
      <section class="of-form"><h2>${glEsc(this.t("gl_kept_runs"))}</h2>${runs.length ? this.table(["gl_col_when", "gl_f_report", "gl_col_period", "of_col_action"], runs) : `<p class="note">${glEsc(this.t("gl_no_runs"))}</p>`}</section>
      <section class="of-form"><h2>${glEsc(this.t("gl_budget"))}</h2><p class="note">${glEsc(this.t("gl_budget_rule"))}</p>${this.field("glBY", "b_year", "gl_f_year", "gl_hint_year", "numeric")}${this.grid("bg", this.bgCols()).html(this.t, glEsc, "of:gl:grid")}<div class="acl-acts">${this.btn("savebudget", "crl_check_add", "primary")}</div>
        ${budget.length ? this.table(["acl_f_account", "gl_col_budget"], budget.map(([a, n]) => [glEsc(`${a} ${this.t(`of_acct_${a.split(".")[0]}`)}`), glEsc(this.c.money(n))])) : ""}</section>`;
  }

  // ---- acting -----------------------------------------------------------------------------------------------------------------
  private gridOf(id: string): DataGrid | null {
    return id === "dg" ? this.grid("dg", this.dgCols()) : id === "ar" ? this.grid("ar", this.arCols()) : id === "gm" ? this.grid("gm", this.gmCols()) : id === "mr" ? this.grid("mr", this.mrCols(), { from: this.c.today, kind: "supplier" })
      : id === "tl" ? this.grid("tl", this.tlCols(), { account: "6000" }, 2) : id === "at" ? this.grid("at", this.atCols(), { account: "6000" }, 2) : id === "rl" ? this.grid("rl", this.rlCols(), { kind: "manual_journal", risk: "normal", r1: "manager" })
      : id === "jg" ? this.grid("jg", this.jgCols(), { account: "6000" }, 2) : id === "cg" ? this.grid("cg", this.jgCols().slice(0, 4), {}, 0)
      : id === "br" ? this.grid("br", this.brCols(), { account: "6110" }) : id === "bg" ? this.grid("bg", this.bgCols()) : null;
  }
  /** Saves every good row of a table at once; a row with a problem stays with its reason (shared table rule). */
  private saveRows(id: "dg" | "ar" | "gm" | "mr" | "rl" | "br" | "bg", one: (r: Record<string, string>) => { ok: boolean; why: string | null }): void {
    const g = this.gridOf(id)!, keep: Record<string, string>[] = []; let n = 0, why = "";
    for (const r of g.filled()) { const res = one(r); if (res.ok) n++; else { keep.push(r); why ||= res.why ?? ""; } }
    g.rows = keep; if (!keep.length) g.reset(1);
    this.note = why ? { ok: false, text: this.t(why) } : { ok: true, text: this.t("crl_added", { n }) };
  }
  act(a: string): boolean {
    if (!a.startsWith("of:gl:")) return false;
    const [, , k = "", v = "", w = "", x = ""] = a.split(":"), L = this.L, g = L.gl, who = this.who;
    if (k !== "grid") this.note = null;
    void monthOf;
    if (k === "entity") {
      const r = g.setEntity({ name: this.f["e_name"] ?? "", kind: this.f["e_kind"] ?? "legal_entity", jurisdiction: (this.f["e_jurisdiction"] ?? "").trim().toUpperCase(), currency: this.f["e_currency"] ?? "", fiscal_start: (this.f["e_fiscal_start"] ?? "").trim(), time_zone: (this.f["e_time_zone"] ?? "").trim() }, who);
      this.said(r, "gl_ok_company");
    }
    else if (k === "ledger") this.said(g.addLedger(this.f["principle"] ?? "", who), "gl_ok_ledger");
    else if (k === "savedims") this.saveRows("dg", (r) => g.addDimValue(r["kind"] ?? "", r["code"] ?? "", r["name"] ?? "", who));
    else if (k === "saverules") {
      const by: Record<string, string[]> = {};
      for (const r of this.gridOf("ar")!.filled()) (by[r["account"] ?? ""] ??= [...(g.needs[r["account"] ?? ""] ?? [])]).push(r["kind"] ?? "");
      this.saveRows("ar", (r) => g.require(r["account"] ?? "", by[r["account"] ?? ""] ?? [r["kind"] ?? ""], who));
    }
    else if (k === "savemap") this.saveRows("gm", (r) => g.mapToGroup(r["account"] ?? "", r["group"] ?? "", who));
    else if (k === "savemasters") this.saveRows("mr", (r) => g.setMaster(r["kind"] ?? "", (r["code"] ?? "").trim(), { name: (r["name"] ?? "").trim(), owner: (r["owner"] ?? "").trim() }, { from: (r["from"] ?? "").trim(), source: "typed", by: who }));
    else if (k === "closedim") this.said(g.closeDimValue(v, w, this.c.today, who), "gl_ok_closed");
    else if (k === "closemaster") this.said(g.closeMaster(v, w, this.c.today, who), "gl_ok_closed");
    else if (k === "delmaster") { const used = L.entries.some((e) => e.party === w || e.lp?.includes(w) || e.lines.some(([acc]) => acc === w)) || L.suppliers.some((s) => s.name === (g.masterOn(v, w, "9999-12-31")?.data["name"] ?? "\u0000")); this.said(g.deleteMaster(v, w, used, who), "gl_ok_deleted"); }
    else if (k === "draft" || k === "send") this.writeJournal(k === "send");
    else if (k === "submit") this.said(L.submitDraft(v, who), "gl_ok_sent");
    else if (k === "return") this.said(L.returnDraft(v, who), "gl_ok_returned");
    else if (k === "approve") { if (L.pending.some((p) => p.id === v)) this.said(L.approvePending(v, who), "acl_ok_approved"); }
    else if (k === "reverseopen" || k === "correctopen") { if (L.entries.some((e) => e.id === v)) { this.open = `${k === "reverseopen" ? "reverse" : "correct"}:${v}`; this.f["x_date"] = this.c.today; this.f["x_reason"] = ""; this.f["x_authority"] = ""; this.cg.rows = []; } }
    else if (k === "close") this.open = "";
    else if (k === "reverse") { const r = L.reverseJournal(v, { date: (this.f["x_date"] ?? "").trim(), reason: this.f["x_reason"] ?? "", authority: this.f["x_authority"] ?? "", by: who }); this.said(r, "gl_ok_reversal"); if (r.ok) this.open = ""; }
    else if (k === "correct") {
      const got = this.linesFrom(this.gridOf("cg")!, glDecimals(g.entity.currency) ?? 2);
      const r = got ? L.correctJournal(v, { date: (this.f["x_date"] ?? "").trim(), lines: got.lines, reason: this.f["x_reason"] ?? "", authority: this.f["x_authority"] ?? "", by: who }) : { ok: false, why: "acl_why_amount", id: null };
      this.said(r, "gl_ok_correction"); if (r.ok) this.open = "";
    }
    else if (k === "archive") this.said(L.archiveJournal(v, who), "gl_ok_archived");
    else if (k === "memo") {
      const cls = (this.f["m_cls"] ?? "statistical") as "statistical" | "memorandum", qty = cls === "statistical" ? parseAmount(this.f["m_qty"] ?? "", 3) : 0, amount = cls === "memorandum" ? parseAmount(this.f["m_amount"] ?? "", glDecimals(g.entity.currency) ?? 2) : 0;
      const r = qty === null || amount === null ? { ok: false, why: "gl_why_whole", id: null } : g.recordMemo({ cls, date: (this.f["m_date"] ?? this.c.today).trim() || this.c.today, account: this.f["m_account"] ?? "6300", measure: this.f["m_measure"] ?? "", qty, amount, ref: this.f["m_ref"] ?? "", by: who });
      this.said(r, "gl_ok_memo"); if (r.ok) for (const f of ["m_qty", "m_amount", "m_ref", "m_measure"]) delete this.f[f];
    }
    else if (k === "month") { if (/^\d{4}-\d{2}$/.test(v)) this.month = v; }
    else if (k === "soft" || k === "hard") this.said(L.closePeriod(v, k === "soft" ? "soft_closed" : "hard_closed", who), k === "soft" ? "gl_ok_soft" : "gl_ok_hard");
    else if (k === "reopenopen") { if (/^\d{4}-\d{2}$/.test(v)) { this.open = `reopen:${v}`; this.f["r_reason"] = ""; } }
    else if (k === "askreopen") { const r = L.askReopen(v, this.f["r_reason"] ?? "", who); this.said(r, "gl_ok_reopen_asked"); if (r.ok) this.open = ""; }
    else if (k === "reopen") this.said(L.approveReopen(v, who), "gl_ok_reopened");
    else if (k === "done") this.said(L.ctl.markDone(this.month, v, who), "gl_ok_task");
    else if (k === "revalrate") {   // LynkExchange's own rate of that day, written out with nine digits after the point, its source and its day
      const list = this.otherCurrencies(), cur = list.includes(this.f["v_currency"] ?? "") ? this.f["v_currency"]! : list[0] ?? "", home = g.entity.currency, day = (this.f["v_date"] ?? "").trim() || dayEnd(this.month), x = glDayOk(day) ? this.c.rateOn?.(cur, home, Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000)) : null;
      if (!x) this.note = { ok: false, text: this.t("gl_why_no_rate") }; else { const n = BigInt(x.rate[0]) * 10n ** BigInt((glDecimals(cur) ?? 2) + 9), d = BigInt(x.rate[1]) * 10n ** BigInt(glDecimals(home) ?? 2), q = String((2n * n + d) / (2n * d)).padStart(10, "0"); this.f["v_rate"] = `${q.slice(0, -9)}.${q.slice(-9)}`.replace(/\.?0+$/, ""); this.f["v_source"] = "provider"; this.f["v_rate_date"] = new Date(x.t * 1000).toISOString().slice(0, 10); this.note = null; }
    }
    else if (k === "reval") {
      const list = this.otherCurrencies(), cur = list.includes(this.f["v_currency"] ?? "") ? this.f["v_currency"]! : list[0] ?? "", day = (this.f["v_date"] ?? "").trim() || dayEnd(this.month), fr = readRate(this.f["v_rate"] ?? "");
      const r = fr ? L.prepareRevaluation({ date: day, currency: cur, rate: { ...fr, source: this.f["v_source"] || "central_bank", date: (this.f["v_rate_date"] ?? "").trim() || day }, by: who }) : { ok: false, why: "gl_why_rate", id: null };
      this.said(r, "acl_ok_waits"); if (r.ok) delete this.f["v_rate"];
    }
    else if (k === "savetemplate") {
      const got = this.linesFrom(this.gridOf("tl")!, glDecimals(g.entity.currency) ?? 2);
      const r = got ? L.ctl.saveTemplate(this.f["t_name"] ?? "", got.lines, who) : { ok: false, why: "acl_why_amount", id: null };
      this.said(r, "gl_ok_template"); if (r.ok) { this.tl.rows = []; this.f["t_name"] = ""; }
    }
    else if (k === "addrec") this.said(L.ctl.addRecurrence({ template: this.f["c_template"] ?? L.ctl.templates[0]?.id ?? "", every: this.f["c_every"] ?? "month", day: Number.parseInt(this.f["c_day"] ?? "", 10), from: (this.f["c_from"] ?? "").trim(), owner: who }), "gl_ok_recurring");
    else if (k === "tryrun" || k === "run") { this.runNote = L.runRecurring(this.c.today, k === "tryrun"); this.note = { ok: true, text: this.t(k === "tryrun" ? "gl_ok_tried" : "gl_ok_run", { n: this.runNote.filter((x) => x.made).length }) }; }
    else if (k === "addschedule") {
      const total = parseAmount(this.f["s_total"] ?? "", glDecimals(g.entity.currency) ?? 2);
      this.said(total === null ? { ok: false, why: "gl_why_schedule", id: null } : L.ctl.addSchedule({ kind: this.f["s_kind"] ?? "prepayment", total, months: Number.parseInt(this.f["s_months"] ?? "", 10), start: (this.f["s_start"] ?? "").trim(), day: 28, balance: this.f["s_balance"] ?? "1300", result: this.f["s_result"] ?? "6000", owner: who, ref: (this.f["s_ref"] ?? "").trim() }), "gl_ok_schedule");
    }
    else if (k === "runschedules") this.note = { ok: true, text: this.t("gl_ok_run", { n: L.runSchedules(this.c.today) }) };
    else if (k === "allocate") {
      const amount = parseAmount(this.f["a_amount"] ?? "", glDecimals(g.entity.currency) ?? 2), rows = this.gridOf("at")!.filled();
      const shares = rows.every((r) => (r["share"] ?? "").trim()) ? rows.map((r) => parseAmount(r["share"] ?? "", 2)) : null;
      const targets = rows.map((r, i) => ({ account: r["account"] ?? "", ...(shares ? { bp: shares[i] ?? -1 } : { qty: parseAmount(r["qty"] ?? "", 3) ?? -1 }) }));
      const r = amount === null ? { ok: false, why: "acl_why_amount", id: null } : L.allocateCost({ date: (this.f["a_date"] ?? this.c.today).trim() || this.c.today, amount, from: this.f["a_from"] ?? "6000", targets, ref: (this.f["a_ref"] ?? "").trim(), by: who });
      this.said(r, "gl_ok_sent"); if (r.ok) this.at.rows = [];
    }
    else if (k === "charge") {
      const grp = this.c.group, other = this.f["i_other"] ?? grp?.list()[0]?.id ?? "", amount = parseAmount(this.f["i_amount"] ?? "", glDecimals(g.entity.currency) ?? 2);
      if (!grp || !other || amount === null) this.note = { ok: false, text: this.t("acl_why_amount") };
      else {
        const ob = grp.open(other), day = (this.f["i_date"] ?? this.c.today).trim() || this.c.today, fr = readRate(this.f["i_rate"] ?? "");
        const rate = ob.gl.entity.currency !== g.entity.currency && fr ? { rate: { ...fr, source: this.f["i_source"] || "central_bank", date: day } } : {};
        const r = L.chargeGroup(ob, { date: day, amount, income: "4060", cost: "5050", ref: (this.f["i_ref"] ?? "").trim() || `IC-${L.entries.length + 1}`, by: who, ...rate });
        if (r.ok) { grp.keep(other, ob); delete this.f["i_rate"]; } this.said(r, "gl_ok_charge");
      }
    }
    else if (k === "segment") { L.ctl.splitBy = (this.f["seg"] ?? "") || null; this.note = { ok: true, text: this.t("gl_ok_company") }; }
    else if (k === "saverules2") this.saveRows("rl", (r) => { const from = parseAmount(r["from"] || "0", 2), to = (r["to"] ?? "").trim() ? parseAmount(r["to"], 2) : null; return from === null || (to === null && (r["to"] ?? "").trim()) ? { ok: false, why: "gl_why_rule", id: null } : L.ctl.addRule({ kind: r["kind"] ?? "", from, to, risk: r["risk"] ?? "normal", roles: [r["r1"] ?? "", r["r2"] ?? ""].filter(Boolean) }); });
    else if (k === "escalate") this.note = { ok: true, text: this.t("gl_ok_escalated", { n: L.escalate(this.c.today) }) };
    else if (k === "delegate") this.said(L.ctl.delegate({ from: this.f["d_from"] ?? "", to: this.f["d_to"] ?? "", start: (this.f["d_start"] ?? "").trim(), end: (this.f["d_end"] ?? "").trim() }), "gl_ok_delegated");
    else if (k === "open") this.c.go?.(v, {});
    else if (k === "saveview") { const r = L.reps.saveView({ owner: who, name: this.f["v_name"] ?? "", page: this.f["v_page"] ?? "acc_reconcile", filters: Object.fromEntries([["from", (this.f["v_from"] ?? "").trim()], ["to", (this.f["v_to"] ?? "").trim()]].filter(([, x]) => x)) }); this.said(r, "gl_ok_view"); if (r.ok) this.f["v_name"] = ""; }
    else if (k === "openview") { const sv = L.reps.views.find((x) => x.id === v && x.owner === who); if (sv) this.c.go?.(sv.page, sv.filters); }
    else if (k === "dropview") this.said(L.reps.removeView(v, who), "gl_ok_removed");
    else if (k === "addbank") { const r = L.addBankAccount({ name: this.f["b_name"] ?? "", bank: this.f["b_bank"] ?? "", currency: this.f["b_currency"] ?? g.entity.currency, by: who, currencies: CURRENCIES }); this.said(r, "gl_ok_bank"); if (r.ok) { L.useBank(r.id!); this.f["b_name"] = ""; this.f["b_bank"] = ""; this.f["tol"] = glMajor(L.bankTolerance, glDecimals(L.bankCurrency()) ?? 2); } }
    else if (k === "tolerance") this.said(L.matchWithTolerance(v, this.f[`pick_${v}`] ?? L.bankItems()[0]?.id ?? "", who), "gl_ok_tolerance");
    else if (k === "settol") { const n = parseAmount(this.f["tol"] ?? "", glDecimals(L.bankCurrency()) ?? 2); this.said(n === null ? { ok: false, why: "gl_why_tolerance" } : L.setTolerance(n), "gl_ok_company"); }
    else if (k === "partial") this.said(L.matchPartial(v, this.f[`pick_${v}`] ?? L.bankItems()[0]?.id ?? ""), "gl_ok_partial");
    else if (k === "reverse") this.said(L.reverseLines(v, w), "gl_ok_reversal");
    else if (k === "userule") this.said(L.recordFromBank(v, { account: w, by: who }), "gl_ok_sent");
    else if (k === "undofile") this.said(L.undoStatement(v, who, this.c.today), "gl_ok_undone");
    else if (k === "bulkpreview") this.bulkPreview = true;
    else if (k === "bulkcancel") this.bulkPreview = false;
    else if (k === "bulkmatch") { const r = L.bulkMatch(L.suggestions().pairs, who); this.bulkPreview = false; this.note = r.ok ? { ok: true, text: this.t("gl_ok_bulk", { n: r.done ?? 0, skipped: r.skipped ?? 0 }) } : { ok: false, text: this.t(r.why ?? "acl_why_state") }; }
    else if (k === "undobulk") this.said(L.undoBulk(v, who, this.c.today), "gl_ok_undone");
    else if (k === "saverules3") this.saveRows("br", (r) => { const d = glDecimals(L.bankCurrency()) ?? 2, mn = (r["min"] ?? "").trim() ? parseAmount(r["min"], d) : null, mx = (r["max"] ?? "").trim() ? parseAmount(r["max"], d) : null; return ((r["min"] ?? "").trim() && mn === null) || ((r["max"] ?? "").trim() && mx === null) ? { ok: false, why: "acl_why_amount", id: null } : L.banks.addRule({ acct: L.bankCode, text: r["text"] ?? "", min: mn, max: mx, account: r["account"] ?? "", by: who }); });
    else if (k === "droprule") this.said(L.banks.removeRule(v), "gl_ok_removed");
    else if (k === "reopenrec") { this.open = `rec:${v}`; this.f["rr_reason"] = ""; }
    else if (k === "dorecreopen") { const r = L.reopenRec(v, who, this.f["rr_reason"] ?? ""); this.said(r, "gl_ok_rec_reopened"); if (r.ok) this.open = ""; }
    else if (k === "runreport") { const r = L.reps.run(L, this.params(), who); this.figures = r?.figures ?? null; this.trailOf = ""; this.againNote = null; if (!r) this.note = { ok: false, text: this.t("acl_why_date") }; }
    else if (k === "drill") { this.f["r_kind"] = "ledger"; this.f["r_account"] = v; this.f["r_compare"] = "none"; const r = L.reps.run(L, this.params(), who); this.figures = r?.figures ?? null; this.trailOf = ""; }
    else if (k === "trail") this.trailOf = v;
    else if (k === "closetrail") this.trailOf = "";
    else if (k === "again") { const r = L.reps.again(L, v); if (r) { this.againNote = { id: v, same: r.same }; this.figures = r.figures; for (const [a, b] of Object.entries({ r_kind: r.run.params.report, r_from: r.run.params.from, r_to: r.run.params.to, r_compare: r.run.params.compare, r_ledger: r.run.params.ledger, r_account: r.run.params.account })) this.f[a] = b; } }
    else if (k === "out") { const doc = this.runDoc(), kind = v as OutputKind; if (doc && (OUTPUT_KINDS as readonly string[]).includes(kind)) { deliverOutput(doc, kind); this.note = kind === "pdf" ? { ok: true, text: this.t("of_out_pdf_how") } : null; } }
    else if (k === "savebudget") { const yr = (this.f["b_year"] ?? "").trim() || this.c.today.slice(0, 4); this.saveRows("bg", (r) => { const n = parseAmount(r["amount"] ?? "", glDecimals(g.entity.currency) ?? 2); return n === null ? { ok: false, why: "acl_why_amount", id: null } : L.reps.setBudget(yr, r["account"] ?? "", n); }); }
    else if (k === "verify") this.checked = g.verify();
    else if (k === "grid") { const grid = this.gridOf(v); if (grid) { const n = grid.act(a.split(":").slice(3).join(":")); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; } }
    void x;
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:gl:")) return false;
    const rest = key.slice(6);
    if (rest === "who") { if (ACC_PEOPLE.some((p) => p.id === value)) this.who = value; }
    else if (rest === "f:bank") { if (this.L.useBank(value).ok) { this.f["bank"] = value; this.f["tol"] = glMajor(this.L.bankTolerance, glDecimals(this.L.bankCurrency()) ?? 2); } }
    else if (rest.startsWith("owner:")) this.L.ctl.setOwner(this.month, rest.slice(6), value);
    else if (rest === "f:e_jurisdiction") {
      // choosing the country also chooses its currency and time zone, unless the person already picked those themselves
      this.f["e_jurisdiction"] = value; this.picked.add("e_jurisdiction"); const d = glCountryDefaults(value);
      if (d && !this.picked.has("e_currency")) this.f["e_currency"] = d.currency;
      if (d && !this.picked.has("e_time_zone")) this.f["e_time_zone"] = d.time_zone;
    }
    else if (rest.startsWith("f:")) { const k = rest.slice(2); this.f[k] = value; if (k === "e_currency" || k === "e_time_zone") this.picked.add(k); }
    else if (rest.startsWith("grid:")) { const id = rest.split(":")[1] ?? "", g = this.gridOf(id); g?.input(rest.slice(5), value); }
    return true;
  }
}
