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
import { GL_DIMENSIONS, GL_ENTITY_KINDS, GL_MASTER_KINDS, GL_PRINCIPLES, GL_RATE_SOURCES, glDecimals, glDayOk } from "./glcore.js";
import type { GlState, Rate } from "./glcore.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";

type Tf = (key: string, vars?: Record<string, string | number>) => string;
export interface GlCtx { t: Tf; money: (minor: number) => string; icon: (id: string) => string; today: string; books: () => LiveBooks; country?: () => string; lang?: () => string }
export const GL_PAGES = ["acc_setup", "acc_drafts"] as const;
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
/** Minor units of a currency shown with its own number of decimals, exactly. */
export function glAmount(n: number, code: string): string {
  const d = glDecimals(code) ?? 2, per = 10 ** d, w = Math.trunc(Math.abs(n) / per), f = Math.abs(n) % per;
  return `${n < 0 ? "-" : ""}${code} ${w.toLocaleString("en")}${d ? `.${String(f).padStart(d, "0")}` : ""}`;
}

/** Whole minor units as a plain number with the currency's decimals, exactly (for a field to edit). */
const glMajor = (n: number, d: number): string => { const per = 10 ** d, w = Math.trunc(Math.abs(n) / per), f = Math.abs(n) % per; return `${n < 0 ? "-" : ""}${w}${d ? `.${String(f).padStart(d, "0")}` : ""}`; };

export class GlView {
  who = "u-owner"; note: { ok: boolean; text: string } | null = null; open = ""; f: Record<string, string> = {};
  dg = new DataGrid("dg", [], 0); ar = new DataGrid("ar", [], 0); gm = new DataGrid("gm", [], 0); mr = new DataGrid("mr", [], 0); jg = new DataGrid("jg", [], 0); cg = new DataGrid("cg", [], 0);
  checked: number | null = null;
  constructor(private c: GlCtx) {}
  private get L(): LiveBooks { return this.c.books(); }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);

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
    return `<div class="dg-wrap"><table class="of-table"><thead><tr>${head.map((h) => `<th>${glEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${glEsc(this.t(head[i]!))}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private grid(id: "dg" | "ar" | "gm" | "mr" | "jg" | "cg", cols: GridCol[], fill: Record<string, string> = {}, start = 1): DataGrid {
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
    for (const [k, v] of Object.entries({ name: e.name, kind: e.kind, jurisdiction: e.jurisdiction || (this.c.country?.() ?? "").toUpperCase(), currency: e.currency, fiscal_start: e.fiscal_start, time_zone: e.time_zone })) this.f[`e_${k}`] ??= v;
    const company = `<section class="of-form"><h2>${glEsc(this.t("gl_company"))}</h2><p class="note">${glEsc(this.t("gl_company_rule"))}</p>
      ${this.field("glName", "e_name", "gl_f_name", "gl_hint_company")}${this.select("glKind", "e_kind", "gl_f_entity_kind", GL_ENTITY_KINDS.map((k) => [k, this.t(`gl_ek_${k}`)] as [string, string]), this.f["e_kind"] ?? "legal_entity")}
      ${this.select("glJur", "e_jurisdiction", "gl_f_jurisdiction", [...(this.f["e_jurisdiction"] ? [] : [["", this.t("gl_none")] as [string, string]]), ...COUNTRY_CODES.map((c) => [c, this.countryName(c)] as [string, string])], this.f["e_jurisdiction"] ?? "")}${this.select("glCur", "e_currency", "gl_f_currency", CURRENCIES.map((c) => [c, c] as [string, string]), this.f["e_currency"] ?? "USD")}
      ${this.field("glFiscal", "e_fiscal_start", "gl_f_fiscal_start", "gl_hint_fiscal")}${this.select("glTz", "e_time_zone", "gl_f_time_zone", zones(this.f["e_time_zone"] ?? "UTC").map((z) => [z, z] as [string, string]), this.f["e_time_zone"] ?? "UTC")}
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
      return [glEsc(e.no), glEsc(e.date), `${glEsc(e.ref || this.t(`acl_e_${e.kind}`))}${detail.length ? `<br><span class="note">${detail.map(glEsc).join("<br>")}</span>` : ""}`, st(s), glEsc(this.c.money(e.lines.reduce((x, [, d]) => x + d, 0))), acts];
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

  // ---- acting -----------------------------------------------------------------------------------------------------------------
  private gridOf(id: string): DataGrid | null {
    return id === "dg" ? this.grid("dg", this.dgCols()) : id === "ar" ? this.grid("ar", this.arCols()) : id === "gm" ? this.grid("gm", this.gmCols()) : id === "mr" ? this.grid("mr", this.mrCols(), { from: this.c.today, kind: "supplier" })
      : id === "jg" ? this.grid("jg", this.jgCols(), { account: "6000" }, 2) : id === "cg" ? this.grid("cg", this.jgCols().slice(0, 4), {}, 0) : null;
  }
  /** Saves every good row of a table at once; a row with a problem stays with its reason (shared table rule). */
  private saveRows(id: "dg" | "ar" | "gm" | "mr", one: (r: Record<string, string>) => { ok: boolean; why: string | null }): void {
    const g = this.gridOf(id)!, keep: Record<string, string>[] = []; let n = 0, why = "";
    for (const r of g.filled()) { const res = one(r); if (res.ok) n++; else { keep.push(r); why ||= res.why ?? ""; } }
    g.rows = keep; if (!keep.length) g.reset(1);
    this.note = why ? { ok: false, text: this.t(why) } : { ok: true, text: this.t("crl_added", { n }) };
  }
  act(a: string): boolean {
    if (!a.startsWith("of:gl:")) return false;
    const [, , k = "", v = "", w = "", x = ""] = a.split(":"), L = this.L, g = L.gl, who = this.who;
    if (k !== "grid") this.note = null;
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
    else if (k === "verify") this.checked = g.verify();
    else if (k === "grid") { const grid = this.gridOf(v); if (grid) { const n = grid.act(a.split(":").slice(3).join(":")); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; } }
    void x;
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:gl:")) return false;
    const rest = key.slice(6);
    if (rest === "who") { if (ACC_PEOPLE.some((p) => p.id === value)) this.who = value; }
    else if (rest.startsWith("f:")) this.f[rest.slice(2)] = value;
    else if (rest.startsWith("grid:")) { const id = rest.split(":")[1] ?? "", g = this.gridOf(id); g?.input(rest.slice(5), value); }
    return true;
  }
}
