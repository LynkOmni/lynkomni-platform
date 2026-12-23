/** LynkAcc's tax returns on screen (enterprise step 11; catalog/gl.v1.json tax_returns; Johnny's ERP-12B): registering for a tax, the
 *  boxes of its return, coding the journals nothing could code by itself, the return with its boxes and its agreement with the tax
 *  accounts, review by a second person, filing and settling. Drawn only here from ts/src/taxreturnlive.ts. Words live in web/office
 *  (prefix vr_). The host binds data-act (of:vr:...) and data-in (of:vr:...). */
import { LiveTaxReturns, SandboxTaxFiling, trFromSales } from "./taxreturnlive.js";
import type { TrReg, TrReturn, TrBox, TrTotal } from "./taxreturnlive.js";
import { LiveBooks } from "./acclive.js";
import type { Posted } from "./acclive.js";
import { TaxBook } from "./taxlive.js";
import { ACC_PEOPLE } from "./accview.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
import { parseAmount } from "./enterprise.js";
import { GL } from "./gl.generated.js";
import { glDecimals, businessCurrency } from "./glcore.js";

type VrInvoice = { no: string; entry: string; lines: readonly { parts: readonly { code: string; net: number; tax: number }[] }[] };
export interface VrCtx { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; today: string; books: () => LiveBooks; tax: () => TaxBook;
  /** The sales engine's invoices, which hand their own tax parts over. */ invoices?: () => readonly VrInvoice[]; country?: () => string; lang?: () => string;
  /** A tax filing connection is signed in that country. */ signed?: (country: string) => boolean }
export const VR_PAGES = ["acc_returns"] as const;
/** The sample's senior accountant prepares; the finance controller and the owner review and file. */
const VR_PEOPLE = ACC_PEOPLE.map((p) => ({ id: p.id, role: p.role === "staff" ? "accountant" : p.role }));
const VR_STATE: Record<string, string> = { draft: "of_state_draft", in_review: "sd_kb_in_review", approved: "vr_st_approved", sent: "bu_run_sent", accepted: "bu_run_accepted", confirmed: "bu_run_confirmed", failed: "bu_run_failed", outside: "vr_st_outside" };
const VR_PERIOD: Record<string, string> = { month: "bu_every_month", quarter: "bu_every_quarter", year: "bu_every_year" };
const vrEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const vrList = (s: string): string[] => s.split(/[,\s]+/).map((x) => x.trim()).filter(Boolean);

export class VrView {
  who = "u-amina"; note: { ok: boolean; text: string } | null = null; sampleOn = false; jump: string | null = null;
  private f: Record<string, string> = {}; private panel = ""; private E: LiveTaxReturns | null = null; private of: LiveBooks | null = null;
  private sample: { books: LiveBooks; tax: TaxBook; door: SandboxTaxFiling } | null = null; private door = new SandboxTaxFiling();
  private bx = new DataGrid("vrb", [], 0); private tt = new DataGrid("vrt", [], 0); private cd = new DataGrid("vrc", [], 0);
  constructor(private c: VrCtx) {}
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  private get books(): LiveBooks { return this.sample?.books ?? this.c.books(); }
  private get tax(): TaxBook { return this.sample?.tax ?? this.c.tax(); }
  /** The returns of the books open now; the labelled sample runs on its own books and its own sandbox connection. */
  get X(): LiveTaxReturns {
    const b = this.books;
    if (!this.E || this.of !== b) {
      this.of = b;
      this.E = this.sample ? new LiveTaxReturns(b, this.sample.tax, VR_PEOPLE, this.sample.door, () => this.c.today, (c) => this.sample!.door.countries.includes(c))
        : new LiveTaxReturns(b, this.c.tax(), VR_PEOPLE, this.door, () => this.c.today, (c) => !!this.c.signed?.(c));
    }
    return this.E;
  }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:vr:${vrEsc(act)}">${vrEsc(this.t(word))}</button>`; }
  private acts(list: string[]): string { return list.length ? `<div class="acl-acts">${list.join("")}</div>` : ""; }
  private field(id: string, key: string, label: string, hint: string, mode = "text"): string {
    return `<label class="of-field" for="${id}"><span>${vrEsc(this.t(label))}</span><input id="${id}" data-in="of:vr:f:${vrEsc(key)}" inputmode="${mode}" autocomplete="off" value="${vrEsc(this.f[key] ?? "")}" placeholder="${vrEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][], order = ""): string {
    const v = this.f[key] ?? opts[0]?.[0] ?? "";
    return `<label class="of-field" for="${id}"><span>${vrEsc(this.t(label))}</span><select id="${id}" data-in="of:vr:f:${vrEsc(key)}"${order}>${opts.map(([a, b]) => `<option value="${vrEsc(a)}"${a === v ? " selected" : ""}>${vrEsc(b)}</option>`).join("")}</select></label>`;
  }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    return `<div class="dg-wrap${head.length > 3 ? " acl-wide" : ""}"><table class="of-table of-stack"><thead><tr>${head.map((h, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${vrEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${vrEsc(this.t(head[i] ?? ""))}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private get ccy(): string { return businessCurrency(this.books.gl.entity?.currency, this.c.country?.()); }
  private money(n: number): string { const ccy = this.ccy, d = glDecimals(ccy) ?? 2, per = 10 ** d, a = Math.abs(n); return `<bdi class="of-nowrap">${vrEsc(`${n < 0 ? "-" : ""}${ccy} ${Math.trunc(a / per).toLocaleString("en")}${d ? `.${String(a % per).padStart(d, "0")}` : ""}`)}</bdi>`; }
  private amount(text: string): number | null { return parseAmount(text.trim(), glDecimals(this.ccy) ?? 2); }
  private code = (s: string): string => `<bdi class="of-nowrap">${vrEsc(s)}</bdi>`;
  private countryName(code: string): string { let n = ""; try { n = new Intl.DisplayNames([this.c.lang?.() ?? ((globalThis as { document?: { documentElement?: { lang?: string } } }).document?.documentElement?.lang || "en")], { type: "region" }).of(code) ?? ""; } catch { n = ""; } return n && n !== code ? `${n} (${code})` : code; }
  private accounts(types: readonly string[]): [string, string][] { return Object.entries(this.books.chart()).filter(([, a]) => types.includes(a.type)).map(([code, a]) => [code, `${code} ${code.includes(".") ? a.name : this.t(`of_acct_${code}`) || a.name}`] as [string, string]); }
  private acctName(code: string): string { const a = this.books.chart()[code]; return `${code} ${code.includes(".") ? a?.name ?? "" : this.t(`of_acct_${code}`) || (a?.name ?? "")}`.trim(); }
  private person(id: string): string { const p = ACC_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : id === "documents" ? this.t("of_col_document") : id; }
  private freeCodes(): string[] { return this.tax.codes.map((k) => k.code).filter((k) => !this.X.regs.some((g) => g.codes.includes(k))); }
  private gridOf(id: "bx" | "tt" | "cd", cols: GridCol[]): DataGrid {
    const old = this[id], g = new DataGrid(old.id, cols, 0);
    g.rows = old.rows.length ? old.rows : [Object.fromEntries(cols.map((c) => [c.key, ""]))]; this[id] = g; return g;
  }
  private boxGrid(): DataGrid {
    return this.gridOf("bx", [{ key: "id", label: "vr_f_box", kind: "text", hint: "tx_hint_box" }, { key: "name", label: "crl_f_name", kind: "text", hint: "vr_s_b1" },
      { key: "takes", label: "fc_col_takes", kind: "choice", options: [["tax", this.t("of_tax")], ["net", this.t("of_net")]] }, { key: "side", label: "vr_f_side", kind: "choice", options: [["sale", this.t("of_fig_sales")], ["purchase", this.t("vr_side_purchase")]] },
      { key: "codes", label: "of_page_acc_taxcodes", kind: "text", format: "code_short", example: this.tax.codes.slice(0, 2).map((k) => k.code).join(", ") || "A1" }]);
  }
  private totGrid(): DataGrid {
    return this.gridOf("tt", [{ key: "id", label: "vr_f_box", kind: "text", hint: "of_hint_percent" }, { key: "name", label: "crl_f_name", kind: "text", hint: "of_acct_2100" },
      { key: "plus", label: "vr_f_adds", kind: "text", hint: "vr_hint_adds" }, { key: "minus", label: "vr_f_less", kind: "text", hint: "vr_hint_less" }]);
  }
  private codeGrid(g: TrReg | undefined): DataGrid {
    return this.gridOf("cd", [{ key: "code", label: "tx_f_code", kind: "choice", options: (g?.codes ?? []).map((k) => [k, k] as [string, string]) }, { key: "net", label: "of_net", kind: "amount", hint: "of_hint_price" }]);
  }

  // ---- drawing ---------------------------------------------------------------------------------------------------------------
  draw(page: string): string {
    const X = this.X; X.scan(); if (!this.sample && this.c.invoices) trFromSales(X, this.c.invoices());
    for (const r of X.returns) if (r.state === "draft") X.refresh(r.id);
    const n = this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") }) : "";
    const top = `<h1>${vrEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${vrEsc(this.t("vr_sample_on"))}</span></p>` : ""}
      <label class="of-field acl-who" for="vrWho"><span>${vrEsc(this.t("acl_working_as"))}</span><select id="vrWho" data-in="of:vr:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${vrEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(p.title ?? `of_role_${p.role}`)}`)}</option>`).join("")}</select></label>${n}
      <p class="note">${vrEsc(this.t("vr_rule"))}</p>`;
    if (this.panel === "new") return `${top}${this.newForm()}`;
    if (!X.regs.length) return `${top}<div class="of-empty"><p>${vrEsc(this.t("vr_empty"))}</p>${this.acts([this.btn("sample", "bu_load_sample", "primary"), this.btn("new", "vr_register"), this.btn("go:acc_taxcodes", "of_page_acc_taxcodes")])}</div>`;
    const closed = X.returns.filter((r) => r.state === "confirmed" || r.state === "outside").reverse().map((r) => {
      const ref = r.state === "confirmed" ? this.code(r.receipt) : `${this.code(r.outsideRef)}<br><span class="note">${vrEsc(this.t("vr_outside_by", { who: this.person(r.filedBy ?? "") }))}</span>`;
      return [`${this.code(r.reg)}<br><bdi class="note">${vrEsc(r.from)} · ${vrEsc(r.to)}</bdi>`, vrEsc(this.t(VR_STATE[r.state]!)), this.money(r.totals[r.layout.due] ?? 0), ref, r.settled ? vrEsc(this.t(this.books.gl.posted(`tax:${r.id}`) ? "fa_col_settled" : "acl_pending")) : this.btn(`settle:${r.id}`, "ts_settle")];
    });
    return `${top}${X.regs.map((g) => this.regHtml(g)).join("")}
      ${closed.length ? `<h2>${vrEsc(this.t("vr_closed"))}</h2>${this.table(["gl_col_period", "of_col_state", "vr_col_owed", "acl_f_ref", "of_col_action"], closed, [2])}` : ""}
      ${this.acts([this.btn("new", "vr_register"), this.btn("go:acc_taxcodes", "of_page_acc_taxcodes"), ...(this.sampleOn ? [this.btn("leave", "vr_leave_sample")] : [])])}`;
  }
  private newForm(): string {
    const free = this.freeCodes(), home = (this.c.country?.() || this.books.gl.entity?.jurisdiction || "").toUpperCase();
    this.f["country"] ??= home; this.f["out"] ??= "2100"; this.f["inp"] ??= "1400"; this.f["codes"] ??= free.join(", ");
    const none: [string, string] = ["", this.t("gl_none")], opts = (acct: string[]): [string, string][] => [none, ...free.filter((k) => acct.includes(this.tax.code(k)?.account ?? "-")).map((k) => [k, k] as [string, string])];
    const owed = this.accounts(["liability"]).filter(([code]) => !vrList(this.f["out"]!).includes(code));
    return `<section class="of-form"><h2>${vrEsc(this.t("vr_register"))}</h2>
      ${free.length ? "" : `<p class="note">${vrEsc(this.t("tx_none"))}</p>`}
      <div class="acl-form">${this.field("vrRef", "id", "tx_f_code", "gl_hint_code")}
        ${this.select("vrCountry", "country", "gl_f_jurisdiction", [...(this.f["country"] ? [] : [["", this.t("gl_none")] as [string, string]]), ...(GL.countries as readonly string[]).map((k) => [k, this.countryName(k)] as [string, string])])}
        ${this.field("vrNumber", "number", "so_f_taxno", "so_hint_taxno")}
        ${this.select("vrPeriod", "period", "gl_col_period", GL.tax_returns.periods.map((p) => [p, this.t(VR_PERIOD[p]!)] as [string, string]))}
        ${this.field("vrStart", "start", "vr_f_first", "gl_hint_month", "numeric")}
        ${this.field("vrOut", "out", "vr_f_out", "tx_hint_account")}${this.field("vrInp", "inp", "vr_f_inp", "vr_hint_inp")}
        ${this.select("vrOwed", "owed", "vr_f_owed", owed)}
        <label class="of-field" for="vrCodes"><span>${vrEsc(this.t("of_page_acc_taxcodes"))}</span><input id="vrCodes" data-in="of:vr:f:codes" autocomplete="off" value="${vrEsc(this.f["codes"] ?? "")}" placeholder="${vrEsc(this.t("of_grid_eg", { x: (free.length ? free : this.tax.codes.map((k) => k.code)).slice(0, 2).join(", ") || this.t("tx_f_code") }))}"></label>
        ${this.select("vrPs", "plainSale", "vr_f_usual_sale", opts(vrList(this.f["out"]!)))}${this.select("vrPb", "plainBuy", "vr_f_usual_buy", opts(vrList(this.f["inp"]!)))}</div>
      ${this.acts([this.btn("register", "acl_save", "primary"), this.btn("close", "of_cancel"), this.btn("go:acc_taxcodes", "of_page_acc_taxcodes", "link")])}</section>`;
  }
  private layoutForm(g: TrReg): string {
    return `<section class="of-form"><h3>${vrEsc(this.t("vr_boxes"))}</h3><p class="note">${vrEsc(this.t("vr_boxes_rule"))}</p>
      ${this.boxGrid().html(this.c.t, vrEsc, "of:vr:grid")}
      <h3>${vrEsc(this.t("of_total"))}</h3>${this.totGrid().html(this.c.t, vrEsc, "of:vr:grid")}
      <div class="acl-form">${this.field("vrDue", "due", "vr_col_owed", "of_hint_percent")}</div>
      ${this.acts([this.btn(`layout:${g.id}`, "acl_save", "primary"), this.btn("close", "of_cancel")])}</section>`;
  }
  private regHtml(g: TrReg): string {
    const X = this.X, r = X.open(g.id), next = X.nextPeriod(g.id)!;
    const head = `<h2>${this.code(g.id)} · ${vrEsc(this.countryName(g.country))}</h2>
      <p class="note">${vrEsc(this.t("so_f_taxno"))} ${this.code(g.number)} · ${vrEsc(this.t(VR_PERIOD[g.period]!))}</p>`;
    if (this.panel === `layout:${g.id}`) return `${head}${this.layoutForm(g)}`;
    const edit = !r || r.state === "draft" ? [this.btn(`boxes:${g.id}`, "vr_boxes", g.boxes.length ? "link" : "primary")] : [];
    if (!g.boxes.length) return `${head}<div class="of-empty"><p>${vrEsc(this.t("vr_no_boxes"))}</p>${this.acts(edit)}</div>`;
    if (!r) {
      const ended = next.to < this.c.today;
      return `${head}<p>${vrEsc(this.t("vr_next", { from: next.from, to: next.to }))}</p>${ended ? "" : `<p class="note">${vrEsc(this.t("vr_why_not_ended"))}</p>`}${this.acts([...(ended ? [this.btn(`prepare:${g.id}`, "vr_prepare", "primary")] : []), ...edit])}`;
    }
    return `${head}${this.retHtml(g, r)}${this.acts(edit)}`;
  }
  private retHtml(g: TrReg, r: TrReturn): string {
    const X = this.X, sent = r.state === "sent" || r.state === "accepted";
    const boxes = [...r.layout.boxes.map((b) => [this.code(b.id), vrEsc(b.name), this.money(r.boxes[b.id] ?? 0)]), ...r.layout.totals.map((t) => [`<strong>${this.code(t.id)}</strong>`, `<strong>${vrEsc(t.name)}</strong>`, `<strong>${this.money(r.totals[t.id] ?? 0)}</strong>`])];
    const recon = r.recon.map((x) => [vrEsc(this.acctName(x.account)), this.money(x.ledger), this.money(x.lines), x.diff ? `<strong>${this.money(x.diff)}</strong>` : this.money(0)]);
    const a: string[] = [];
    let more = "";
    if (r.state === "draft") {
      const bad = X.problem(r.id);
      more = `${r.back ? noticeHtml(this.t, { level: "warning", text: this.t("vr_sent_back", { why: r.back }) }) : ""}${r.uncoded.length ? this.toCode(g, r) : ""}${bad && !r.uncoded.length ? `<p class="note">${vrEsc(this.t(bad))}</p>` : ""}`;
      if (!bad) a.push(this.btn(`send:${r.id}`, "sd_submit", "primary"));
    } else if (r.state === "in_review") {
      more = `<p class="note">${vrEsc(this.t("acl_prepared_by", { who: this.person(r.preparedBy) }))}</p><div class="acl-form">${this.field(`vrBack${r.id}`, `back:${r.id}`, "acl_f_reason", "bd_hint_reason")}</div>`;
      a.push(this.btn(`approve:${r.id}`, "of_do_approve", "primary"), this.btn(`back:${r.id}`, "bu_send_back"));
    } else if (r.state === "approved") {
      const on = X.available(g.country);
      more = on ? `<p class="note">${vrEsc(this.t("vr_file_rule"))}</p>` : `<p class="note">${vrEsc(this.t("vr_soon"))}</p><div class="acl-form">${this.field(`vrOut${r.id}`, `oref:${r.id}`, "vr_f_outside_ref", "vr_hint_outside_ref")}</div>`;
      a.push(on ? this.btn(`file:${r.id}`, "vr_file", "primary") : this.btn(`outside:${r.id}`, "vr_record_outside", "primary"));
    } else if (sent) {
      more = `<p class="note">${vrEsc(this.t("vr_waiting_authority", { ref: r.submission }))}</p>`;
      if (this.sampleOn) { const say = (st: string, word: string): string => `<button class="secondary" data-act="of:vr:say:${vrEsc(r.id)}:${st}">${vrEsc(`${this.t("vr_s_answer")}: ${this.t(word)}`)}</button>`; a.push(r.state === "sent" ? say("accepted", "bu_run_accepted") : say("confirmed", "bu_run_confirmed"), say("failed", "bu_run_failed")); }
    } else if (r.state === "failed") {
      more = `${noticeHtml(this.t, { level: "error", text: this.t("vr_failed", { why: r.failed || "-" }), how: this.t("vr_failed_how") })}<div class="acl-form">${this.field(`vrAgain${r.id}`, `again:${r.id}`, "acl_f_reason", "vr_hint_again")}</div>`;
      a.push(this.btn(`again:${r.id}`, "vr_prepare_again", "primary"));
    }
    return `<h3><bdi>${vrEsc(r.from)}</bdi> · <bdi>${vrEsc(r.to)}</bdi> · ${vrEsc(this.t(VR_STATE[r.state]!))}${r.version > 1 ? ` · ${vrEsc(this.t("gl_version_n", { n: r.version }))}` : ""}</h3>
      ${this.table(["vr_f_box", "crl_f_name", "of_col_amount"], boxes, [2])}
      <h3>${vrEsc(this.t("vr_agree"))}</h3>${this.table(["acl_f_account", "fa_in_books", "vr_col_return", "of_col_difference"], recon, [1, 2, 3])}
      ${r.late ? `<p class="note">${vrEsc(this.t("vr_late", { n: r.late }))}</p>` : ""}${more}${this.acts(a)}`;
  }
  /** The journals nothing could code by itself, and the form that codes one. */
  private toCode(g: TrReg, r: TrReturn): string {
    const X = this.X, B = this.books, es = r.uncoded.map((id) => B.entries.find((e) => e.id === id)).filter((e): e is Posted => !!e);
    const taxOn = (e: Posted): number => [...g.out.map((a) => [a, 1] as const), ...g.inp.map((a) => [a, -1] as const)].reduce((s, [a, sign]) => s + e.lines.reduce((x, [c, d, cr]) => (c === a ? x + sign * (cr - d) : x), 0), 0);
    const rows = es.map((e) => [`<bdi>${vrEsc(e.date)}</bdi>`, this.code(e.ref || `#${e.no}`), this.money(e.lines.reduce((s, [, d]) => s + d, 0)), this.money(Math.abs(taxOn(e)))]);
    const pick = this.f["entry"] && es.some((e) => e.id === this.f["entry"]) ? this.f["entry"]! : es[0]?.id ?? "", cur = es.find((e) => e.id === pick);
    this.f["entry"] = pick;
    const untaxed = !!cur && !X.regs.some((x) => cur.lines.some(([a]) => x.out.includes(a) || x.inp.includes(a)));
    return `<h3>${vrEsc(this.t("vr_to_code", { n: es.length }))}</h3><p class="note">${vrEsc(this.t("vr_to_code_rule"))}</p>
      ${this.table(["of_col_date", "of_col_document", "of_col_amount", "of_tax"], rows, [2, 3])}
      <section class="of-form"><div class="acl-form">${this.select("vrEntry", "entry", "acl_col_journal", es.map((e) => [e.id, `${e.date} ${e.ref || `#${e.no}`}`] as [string, string]))}
        ${this.select("vrSide", "side", "vr_f_side", [["sale", this.t("of_fig_sales")], ["purchase", this.t("vr_side_purchase")]])}
        ${g.inp.length && g.out.length ? this.select("vrSelf", "self", "vr_f_self", [["", this.t("acl_no")], [g.out[0]!, this.t("acl_yes")]]) : ""}</div>
        ${this.codeGrid(g).html(this.c.t, vrEsc, "of:vr:grid")}
        ${this.acts([this.btn(`code:${g.id}`, "vr_save_code", "primary")])}
        ${untaxed ? `<div class="acl-form">${this.field("vrSkip", "skip", "acl_f_reason", "vr_hint_outside_tax")}</div>${this.acts([this.btn("skip", "vr_outside_tax")])}` : ""}</section>`;
  }

  // ---- the sample ------------------------------------------------------------------------------------------------------------
  /** Sample books of their own: last month's sales and costs at made-up rates, one sale left for a person to code. */
  private loadSample(): void {
    const day = this.c.today, y = Number(day.slice(0, 4)), m = Number(day.slice(5, 7)), first = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10), d = (n: number): string => `${first.slice(0, 8)}${String(n).padStart(2, "0")}`;
    const b = new LiveBooks(ACC_PEOPLE.map((p) => ({ id: p.id, role: p.role }))), tax = new TaxBook(), door = new SandboxTaxFiling(), real = this.c.books(), home = (this.c.country?.() || real.gl.entity?.jurisdiction || "").toUpperCase();
    const country = (GL.countries as readonly string[]).includes(home) ? home : GL.countries[0]!;
    b.now = () => `${day} 09:00`; b.startIn(country); door.countries = [country];
    const owed = b.addAccount(this.t("vr_s_owed"), "2100").id ?? "2100.1", from = "2000-01-01";
    tax.setCode({ code: "S-STD", kind: "standard", rates: [{ from, rate_bp: 2000 }], compound: false, account: "2100", box: "1" }); tax.setCode({ code: "S-LOW", kind: "reduced", rates: [{ from, rate_bp: 1000 }], compound: false, account: "2100", box: "1" });
    tax.setCode({ code: "S-EXM", kind: "exempt", rates: [], compound: false, account: "", box: "" }); tax.setCode({ code: "S-RCS", kind: "reverse_charge", rates: [], compound: false, account: "", box: "" });
    tax.setCode({ code: "P-STD", kind: "standard", rates: [{ from, rate_bp: 2000 }], compound: false, account: "1400", box: "4" });
    this.sample = { books: b, tax, door }; this.sampleOn = true; this.E = null; this.f = {}; this.panel = "";
    const X = this.X, me = "u-amina", name = this.t("of_sample_customer_1");
    X.register({ id: "TAX-1", country, number: "SAMPLE-0001", period: "month", start: first, out: ["2100"], inp: ["1400"], owed, codes: ["S-STD", "S-LOW", "S-EXM", "S-RCS", "P-STD"], plainSale: "S-STD", plainBuy: "P-STD" }, me);
    const box = (id: string, word: string, takes: "net" | "tax", side: "sale" | "purchase", codes: string[]): TrBox => ({ id, name: this.t(word), takes, side, codes });
    const tot: TrTotal[] = [{ id: "5", name: this.t("of_acct_2100"), sum: [["1", 1], ["4", -1]] }];
    X.setLayout("TAX-1", [box("1", "vr_s_b1", "tax", "sale", ["S-STD", "S-LOW"]), box("2", "of_fig_sales", "net", "sale", ["S-STD", "S-LOW"]), box("3", "vr_s_b3", "net", "sale", ["S-EXM", "S-RCS"]), box("4", "of_acct_1400", "tax", "purchase", ["P-STD"])], tot, "5", me);
    b.sale({ date: d(3), net: 120_000, taxBp: 2000, way: "cash", ref: "S-1", by: me });
    b.sale({ date: d(9), net: 300_000, taxBp: 2000, way: "credit", ref: "S-2", by: me, customer: name, due: d(28) });
    const low = b.invoiceFromSales({ date: d(12), customer: name, due: d(28), no: "S-3", income: [["4000", 80_000]], taxes: [["2100", 8_000]], by: me });
    if (low.ok) X.code(low.id!, "sale", [{ code: "S-LOW", net: 80_000 }], me);
    b.invoiceFromSales({ date: d(15), customer: name, due: d(28), no: "S-4", income: [["4000", 50_000]], taxes: [], by: me });   // left for a person to code
    b.expense({ date: d(6), account: "6000", net: 90_000, taxBp: 2000, way: "bank", ref: "P-1", by: "u-jean" });
    X.prepare("TAX-1", me);
  }

  // ---- presses and typing ----------------------------------------------------------------------------------------------------
  private said(r: { ok: boolean; why?: string }, ok: string): boolean { this.note = r.ok ? { ok: true, text: this.t(ok) } : { ok: false, text: this.t(r.why ?? "fa_why_state") }; return r.ok; }
  private register(): void {
    const f = this.f, r = this.X.register({ id: (f["id"] ?? "").trim().toUpperCase(), country: f["country"] ?? "", number: f["number"] ?? "", period: f["period"] ?? "month", start: `${(f["start"] ?? "").trim()}-01`, out: vrList(f["out"] ?? ""), inp: vrList(f["inp"] ?? ""),
      owed: f["owed"] ?? this.accounts(["liability"]).find(([c]) => !vrList(f["out"] ?? "").includes(c))?.[0] ?? "", codes: vrList(f["codes"] ?? ""), plainSale: f["plainSale"] ?? "", plainBuy: f["plainBuy"] ?? "" }, this.who);
    if (this.said(r, "fw_ok_saved")) { this.f = {}; this.panel = ""; }
  }
  private saveLayout(reg: string): void {
    const boxes: TrBox[] = this.boxGrid().filled().map((r) => ({ id: (r["id"] ?? "").trim(), name: (r["name"] ?? "").trim(), takes: r["takes"] === "net" ? "net" : "tax", side: r["side"] === "purchase" ? "purchase" : "sale", codes: vrList(r["codes"] ?? "") }));
    const totals: TrTotal[] = this.totGrid().filled().map((r) => ({ id: (r["id"] ?? "").trim(), name: (r["name"] ?? "").trim(), sum: [...vrList(r["plus"] ?? "").map((i) => [i, 1] as [string, 1]), ...vrList(r["minus"] ?? "").map((i) => [i, -1] as [string, -1])] }));
    if (this.said(this.X.setLayout(reg, boxes, totals, (this.f["due"] ?? "").trim(), this.who), "fw_ok_saved")) { this.panel = ""; this.bx.rows = []; this.tt.rows = []; }
  }
  private openLayout(reg: string): void {
    const g = this.X.reg(reg); if (!g) return;
    this.panel = `layout:${reg}`; this.f["due"] = g.due;
    this.bx.rows = g.boxes.map((b) => ({ id: b.id, name: b.name, takes: b.takes, side: b.side, codes: b.codes.join(", ") }));
    this.tt.rows = g.totals.map((t) => ({ id: t.id, name: t.name, plus: t.sum.filter(([, s]) => s === 1).map(([i]) => i).join(", "), minus: t.sum.filter(([, s]) => s === -1).map(([i]) => i).join(", ") }));
  }
  private saveCode(reg: string): void {
    const g = this.X.reg(reg), rows = this.codeGrid(g).filled().map((r) => ({ code: r["code"] || g?.codes[0] || "", net: this.amount(r["net"] ?? "") }));
    if (!rows.length || rows.some((r) => r.net === null)) { this.note = { ok: false, text: this.t(rows.length ? "tx_why_code" : "fa_why_nothing") }; return; }
    const side = this.f["side"] === "purchase" ? "purchase" : "sale", self = side === "purchase" ? this.f["self"] ?? "" : "";
    if (this.said(this.X.code(this.f["entry"] ?? "", side, rows.map((r) => ({ code: r.code, net: r.net!, ...(self ? { self } : {}) })), this.who), "fw_ok_saved")) { this.cd.rows = []; delete this.f["entry"]; }
  }
  act(a: string): boolean {
    if (!a.startsWith("of:vr:")) return false;
    const [, , k = "", ...rest] = a.split(":"), v = rest.join(":"), X = this.X, who = this.who;
    if (k !== "grid") this.note = null;
    if (k === "sample") { if (!this.sampleOn && !X.regs.length) this.loadSample(); }
    else if (k === "leave") { this.sample = null; this.sampleOn = false; this.E = null; this.f = {}; this.panel = ""; }
    else if (k === "go") this.jump = v;
    else if (k === "new") { this.panel = "new"; this.f = {}; }
    else if (k === "close") this.panel = "";
    else if (k === "register") this.register();
    else if (k === "boxes") this.openLayout(v);
    else if (k === "layout") this.saveLayout(v);
    else if (k === "grid") { const g = v.startsWith("vrb") ? this.bx : v.startsWith("vrt") ? this.tt : this.cd, n = g.act(v); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; }
    else if (k === "prepare") this.said(X.prepare(v, who), "fw_ok_saved");
    else if (k === "code") this.saveCode(v);
    else if (k === "skip") { if (this.said(X.outside(this.f["entry"] ?? "", this.f["skip"] ?? "", who), "fw_ok_saved")) { delete this.f["skip"]; delete this.f["entry"]; } }
    else if (k === "send") this.said(X.sendForReview(v, who), "sd_ok_submitted");
    else if (k === "approve") this.said(X.review(v, true, who), "ex_ok_approved");
    else if (k === "back") { if (this.said(X.review(v, false, who, this.f[`back:${v}`] ?? ""), "fw_ok_back")) delete this.f[`back:${v}`]; }
    else if (k === "file") this.said(X.file(v, who), "bu_run_sent");
    else if (k === "outside") { if (this.said(X.recordOutside(v, this.f[`oref:${v}`] ?? "", who), "fw_ok_saved")) delete this.f[`oref:${v}`]; }
    else if (k === "say") { const [id = "", state = ""] = v.split(":"); if (this.sampleOn) X.answer(id, { state, receipt: "SAMPLE-RECEIPT", reason: this.t("vr_s_answer") }); }
    else if (k === "again") { if (this.said(X.again(v, this.f[`again:${v}`] ?? "", who), "fw_ok_saved")) delete this.f[`again:${v}`]; }
    else if (k === "settle") { const r = X.settle(v, who); this.said(r, "acl_pending"); if (r.ok && this.sample) this.books.approvePending(r.id!, VR_PEOPLE.find((p) => p.id !== who && p.role !== "accountant")!.id); }   // on the sample books the other sample person approves at once
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:vr:")) return false;
    const rest = key.slice(6);
    if (rest === "who") { if (ACC_PEOPLE.some((p) => p.id === value)) this.who = value; }
    else if (rest.startsWith("f:")) this.f[rest.slice(2)] = value;
    else if (rest.startsWith("grid:")) { const id = rest.split(":")[1]; (id === "vrb" ? this.bx : id === "vrt" ? this.tt : this.cd).input(rest.slice(5), value); }
    return true;
  }
}
