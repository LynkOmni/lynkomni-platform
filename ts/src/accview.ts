/** LynkAcc's working screens (owner rule 2026-12-02): every page reads the business's own books (ts/src/acclive.ts LiveBooks), takes
 *  real entries through forms, applies the rules and shows what came out. Nothing on these pages is a typed figure. The books start
 *  empty, with a designed first step; "Load a sample business" enters a small business through the same actions so every sample
 *  figure is real output. Words live in web/office (prefixes of_ and acl_); amounts are read with enterprise.parseAmount, never as
 *  floats. Pages return HTML strings; the host binds data-act (of:acc:...) and data-in (of:acc:...). */
import { LiveBooks, ACC_ADJ, ACC_ASSET_METHODS, ACC_BANK_KINDS, ACC_PARTY_ACCOUNTS, ACC_PAY_WAYS, sampleBooks } from "./acclive.js";
import type { Adj, BankLine, Person, Result, Way } from "./acclive.js";
import { BOOKS, CHART } from "./books.generated.js";
import { closeMissing } from "./books.js";
import type { Account, BooksRegister, Line } from "./books.js";
import { parseAmount, parseDate } from "./enterprise.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { deliverOutput, outputsHtml, OUTPUT_KINDS } from "./outputs.js";
import { SEND_FILES, SendOut } from "./sendout.js";
import type { SendWay } from "./sendout.js";
import { emailFieldHtml } from "./emailfield.js";
import type { DocCell, DocSection, OutDoc, OutputKind } from "./outputs.js";
import { saveBarHtml } from "./pagekit.js";

type Tf = (key: string, vars?: Record<string, string | number>) => string;
export interface AccCtx { business?: () => string; online?: () => boolean; decimals?: number; t: Tf; money: (minor: number) => string; icon: (id: string) => string; chip: (s: "queued" | "sent" | "accepted" | "confirmed" | "failed") => string; today: string; taxBp: () => number }
export const ACC_PAGES = ["acc_overview", "acc_record", "acc_bills", "acc_claims", "acc_bank", "acc_journal", "acc_adjust", "acc_assets", "acc_reconcile", "acc_reports", "acc_close"] as const;
export const ACC_KINDS = ["sale", "received", "expense", "bill", "claim", "owner_in", "drawings", "payout", "journal", "opening", "account"] as const;
/** Adjustments a person chooses on the adjustments page (the year-end close has its own button on the close page). */
const ACC_ADJ_PICK = ACC_ADJ.filter((a) => a !== "year_end");
type Kind = typeof ACC_KINDS[number];
/** The sample team: three people so a second person can always approve. */
export const ACC_PEOPLE: readonly (Person & { name: string })[] = [
  { id: "u-owner", role: "owner", name: "of_role_owner" }, { id: "u-jean", role: "manager", name: "of_sample_staff_2" }, { id: "u-amina", role: "staff", name: "of_sample_staff_1" }];
/** A statement date in the layouts banks use: 2026-12-03, 03/12/2026 (day first), Dec 03 2026 or Dec 03 (this year). */
export function readStatementDate(text: string, today: string): string | null {
  const t = text.trim();
  if (!t) return today;
  const iso = parseDate(t, "iso") ?? parseDate(t, "day_first");
  if (iso) return iso;
  const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const m = /^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?(?:\s+(\d{4}))?$/.exec(t) ?? null, d = /^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?(?:\s+(\d{4}))?$/.exec(t);
  const mon = m ? m[1]! : d ? d[2]! : "", day = m ? m[2]! : d ? d[1]! : "", year = (m ? m[3] : d ? d[3] : undefined) ?? today.slice(0, 4), i = MONTHS.indexOf(mon.toUpperCase());
  return i < 0 ? null : parseDate(`${year}-${String(i + 1).padStart(2, "0")}-${day.padStart(2, "0")}`, "iso");
}
/** A statement amount: a currency sign and thousands commas are dropped; (8,500) or a trailing minus means money out. */
export function readStatementAmount(text: string): number | null {
  let t = text.trim().replace(/[\s\u00a0]/g, "").replace(/^[^\d(+-]+/, "").replace(/[^\d)\-.,]+$/, "");
  let neg = false;
  if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1).replace(/^[^\d]+/, ""); }
  if (t.endsWith("-")) { neg = true; t = t.slice(0, -1); }
  const n = parseAmount(t, 2);
  return n === null || n === 0 ? null : neg ? -Math.abs(n) : n;
}
const aclEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ACL_CH = CHART as Record<string, Account>;

export class AccView {
  books = new LiveBooks(ACC_PEOPLE); sampleOn = false; closed: string[] = []; who = "u-owner"; kind: Kind = "sale"; note: { ok: boolean; text: string; warn?: boolean } | null = null; ledgerOf = "1020";
  adj: Adj = "accrual"; from = ""; to = ""; f: Record<string, string> = {}; chosen = new Set<string>(); pickL = new Set<string>(); pickE = new Set<string>(); remember = false; keptAgain: Record<string, string>[] = []; jl = new DataGrid("jl", [], 0); bl = new DataGrid("bl", [], 0); na = new DataGrid("na", [], 0); naWhy: (string | null)[] = []; jlWhy: (string | null)[] = []; blWhy: (string | null)[] = []; sends = new SendOut(); sendFor = ""; sendWay: SendWay = "email";
  constructor(private c: AccCtx) { this.clearForm(); }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private clearForm(): void { this.f = { recfrom: "", recto: "", recopen: "", recclose: "", date: this.c.today, amount: "", tax: String(this.c.taxBp() / 100), way: "cash", account: "6000", supplier: "", customer: "", due: this.c.today, ref: "", what: "", fee: "", name: "", parent: "6000", years: "", residual: "0", method: "straight_line", rate: "", proceeds: "0" }; }
  private minor = (s: string | undefined): number | null => parseAmount(s ?? "", 2);
  private taxBp(): number { const n = parseAmount(this.f["tax"] ?? "0", 2); return n !== null && n >= 0 ? n : -1; }
  private acctName(code: string): string { const own = this.books.own.find((a) => a.code === code); return own ? own.name : this.t(`of_acct_${code}`); }
  private acctOptions(sel: string, types: readonly string[], field: string, id: string): string {
    const chart = this.books.chart(), codes = Object.keys(chart).filter((k) => types.includes(chart[k]!.type)).sort();
    return `<select id="${id}" data-in="of:acc:${field}">${codes.map((k) => `<option value="${aclEsc(k)}"${k === sel ? " selected" : ""}>${aclEsc(`${k} ${this.acctName(k)}`)}</option>`).join("")}</select>`;
  }
  private field(id: string, key: string, label: string, mode = "text", hint = ""): string {
    return `<label class="of-field" for="${id}"><span>${aclEsc(this.t(label))}</span><input id="${id}" data-in="of:acc:${key}" inputmode="${mode}" autocomplete="off" value="${aclEsc(this.f[key] ?? "")}"${hint ? ` placeholder="${aclEsc(this.t(hint))}"` : ""}></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][]): string {
    return `<label class="of-field" for="${id}"><span>${aclEsc(this.t(label))}</span><select id="${id}" data-in="of:acc:${key}">${opts.map(([v, l]) => `<option value="${aclEsc(v)}"${v === (this.f[key] ?? "") ? " selected" : ""}>${aclEsc(l)}</option>`).join("")}</select></label>`;
  }
  private ways(credit: boolean): [string, string][] { return [...ACC_PAY_WAYS, ...(credit ? ["credit" as Way] : [])].map((w) => [w, this.t(`acl_way_${w}`)]); }
  private people(): string {
    return `<label class="of-field acl-who" for="aclWho"><span>${aclEsc(this.t("acl_working_as"))}</span><select id="aclWho" data-in="of:acc:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${aclEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
  }
  private noteHtml(): string {
    if (!this.note) return "";
    if (this.note.warn) return noticeHtml(this.t, { level: "warning", text: this.note.text, how: this.t("acl_dup_how") });
    return this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") });
  }
  private said(r: Result, okKey: string): void { this.note = r.ok ? { ok: true, text: this.t(okKey) } : { ok: false, text: this.t(r.why ?? "acl_why_state") }; }
  private table(rows: [string, number, boolean?][]): string {
    return `<table class="of-table"><tbody>${rows.map(([k, v, strong]) => `<tr${strong ? ' class="of-total"' : ""}><td>${aclEsc(this.t(k))}</td><td class="of-num">${aclEsc(this.c.money(v))}</td></tr>`).join("")}</tbody></table>`;
  }
  private empty(): string {
    return `<div class="of-empty"><p>${aclEsc(this.t("acl_empty"))}</p><div class="acl-acts"><button class="primary" data-act="of:go:acc_record">${aclEsc(this.t("acl_first"))}</button><button class="secondary" data-act="of:acc:sample">${aclEsc(this.t("acl_load_sample"))}</button></div></div>`;
  }
  private trail(n = 8): string {
    const steps = this.books.trail.slice(0, n);
    if (!steps.length) return "";
    const line = (s: typeof steps[number]): string => {
      const vars = Object.fromEntries(Object.entries(s.vars).map(([k, v]) => [k, typeof v === "string" && v.startsWith("acl_") && k !== "why" ? this.t(v) : v]));
      const what = s.key === "acl_t_refused" ? this.t(String(s.vars["why"] || "acl_why_state")) : this.t(s.key, { ...vars, amount: typeof s.vars["amount"] === "number" ? this.c.money(s.vars["amount"]) : String(s.vars["amount"] ?? ""), way: s.vars["way"] ? this.t(`acl_way_${s.vars["way"]}`) : "" });
      return `<li>${this.c.chip(s.ok ? "confirmed" : "failed")}<span>${aclEsc(what)}</span>${s.entry ? `<button class="link" data-act="of:acc:ledgerof:${aclEsc(s.entry)}">${aclEsc(this.t("acl_entry_no", { n: this.books.noOf(s.entry) }))}</button>` : ""}</li>`;
    };
    return `<h2>${aclEsc(this.t("acl_trail"))}</h2><ul class="rows acl-trail">${steps.map(line).join("")}</ul>`;
  }
  private head(page: string): string {
    const sample = this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${aclEsc(this.t("of_sample_note"))}</span><button class="link" data-act="of:acc:fresh">${aclEsc(this.t("acl_start_fresh"))}</button></p>` : "";
    return `<h1>${aclEsc(this.t(`of_page_${page}`))}</h1>${sample}${this.people()}${this.noteHtml()}`;
  }

  /** The page last drawn: a message belongs to the page it was made on and is cleared when another page opens. */
  private shown = "";
  draw(page: string): string {
    if (page !== this.shown) { if (this.shown) this.note = null; this.shown = page; }
    if (this.c.online?.() ?? true) this.sends.online();
    switch (page) {
      case "acc_overview": return this.overview();
      case "acc_record": return this.record();
      case "acc_bills": return this.bills();
      case "acc_claims": return this.claims();
      case "acc_bank": for (const k of ACC_BANK_KINDS) this.f[`win_${k}`] ??= String(this.books.windows[k]); return this.bank();
      case "acc_journal": return this.journal();
      case "acc_adjust": return this.adjust();
      case "acc_assets": return this.assetsPage();
      case "acc_reconcile": return this.reconcile();
      case "acc_reports": return this.reports();
      case "acc_close": return this.close();
      default: return "";
    }
  }
  private overview(): string {
    if (!this.books.entries.length && !this.books.bills.length && !this.books.claims.length) return `${this.head("acc_overview")}${this.empty()}`;
    const s = this.books.summary(), r = this.books.report();
    const card = (k: string, v: number, go: string): string => `<button class="acl-card" data-act="of:go:${go}"><span>${aclEsc(this.t(k))}</span><strong class="of-num">${aclEsc(this.c.money(v))}</strong></button>`;
    const count = (k: string, v: number, go: string): string => `<button class="acl-card" data-act="of:go:${go}"><span>${aclEsc(this.t(k))}</span><strong class="of-num">${v}</strong></button>`;
    return `${this.head("acc_overview")}<div class="acl-cards">${card("acl_cash", s.cash, "acc_journal")}${card("acl_bank", s.bank, "acc_bank")}${card("acl_mobile", s.mobile, "acc_journal")}${card("acl_waiting", s.waiting_provider, "acc_record")}
      ${card("acl_owed_by", s.owed_by_customers, "acc_record")}${card("acl_owed_to", s.owed_to_suppliers, "acc_bills")}${card("acl_owed_staff", s.owed_to_staff, "acc_claims")}${card("acl_tax_due", s.tax_due, "acc_reports")}
      ${count("acl_to_approve", s.to_approve, "acc_journal")}${count("acl_bank_unmatched", s.bank_unmatched, "acc_bank")}</div>
      <h2>${aclEsc(this.t("of_profit_loss"))}</h2>${this.table(this.plRows(r))}
      <p class="note">${this.c.chip(r.balanced ? "confirmed" : "failed")} ${aclEsc(this.t(r.balanced ? "of_balanced" : "of_not_balanced"))}</p>${this.trail()}`;
  }
  private record(): string {
    const k = this.kind, kinds = ACC_KINDS.map((x) => `<button class="pk-chip" aria-pressed="${x === k}" data-act="of:acc:kind:${x}">${aclEsc(this.t(`acl_k_${x}`))}</button>`).join("");
    const tax = this.field("aclTax", "tax", "acl_f_tax", "decimal", "of_hint_percent");
    const date = this.field("aclDate", "date", "acl_f_date", "numeric", "of_hint_date"), ref = this.field("aclRef", "ref", "acl_f_ref", "text", "of_hint_invoice");
    const amount = (label = "acl_f_amount"): string => this.field("aclAmount", "amount", label, "decimal", "of_hint_price");
    const acct = (types: readonly string[]): string => `<label class="of-field" for="aclAccount"><span>${aclEsc(this.t("acl_f_account"))}</span>${this.acctOptions(this.f["account"] ?? "6000", types, "account", "aclAccount")}</label>`;
    let body = "";
    const customer = this.field("aclCustomer", "customer", "acl_f_customer", "text", "of_hint_customer");
    if (k === "sale") body = date + amount() + tax + this.select("aclWay", "way", "acl_f_way", this.ways(true)) + (this.f["way"] === "credit" ? customer + this.field("aclDue", "due", "acl_f_due", "numeric", "of_hint_date") : "") + ref;
    else if (k === "received") body = customer + date + amount("acl_f_amount_plain") + this.select("aclWay", "way", "acl_f_way", this.ways(false)) + ref;
    else if (k === "expense") body = date + acct(["expense"]) + amount() + tax + this.select("aclWay", "way", "acl_f_way", this.ways(false)) + ref;
    else if (k === "bill") body = this.field("aclSupplier", "supplier", "acl_f_supplier", "text", "of_hint_supplier") + date + this.field("aclDue", "due", "acl_f_due", "numeric", "of_hint_date") + acct(["expense", "asset"]) + amount() + tax;
    else if (k === "claim") body = date + acct(["expense"]) + amount("acl_f_amount_plain") + this.field("aclWhat", "what", "acl_f_what", "text", "of_hint_reason");
    else if (k === "owner_in" || k === "drawings") body = date + amount("acl_f_amount_plain") + this.select("aclWay", "way", "acl_f_way", this.ways(false));
    else if (k === "payout") body = date + amount("acl_f_amount_plain") + this.field("aclFee", "fee", "acl_f_fee", "decimal", "of_hint_price");
    else if (k === "account") body = `<p class="note">${aclEsc(this.t("acl_accounts_how"))}</p>${this.gridOf("na").html(this.c.t, aclEsc, "of:acc:grid", this.naWhy)}${this.ownList()}`;
    else if (k === "opening") body = date + `<p class="note">${aclEsc(this.t("acl_opening_note"))}</p>` + this.journalLines();
    else body = date + this.field("aclRef", "ref", "acl_f_ref", "text", "of_hint_reason") + this.journalLines();
    const waits = ["bill", "claim", "journal", "opening"].includes(k);
    return `${this.head("acc_record")}<div class="pk-chips" role="group" aria-label="${aclEsc(this.t("acl_kind"))}">${kinds}</div><div class="acl-form">${body}</div>
      ${waits ? `<p class="note">${aclEsc(this.t("acl_needs_second"))}</p>` : ""}${saveBarHtml({ label: this.t("acl_save"), act: "of:acc:save" })}${this.trail(4)}`;
  }
  /** The journal lines as an editable table (account, debit, credit), or pasted from a spreadsheet; each row is checked on save. */
  private jlCols(): GridCol[] {
    const chart = this.books.chart(), opts = Object.keys(chart).sort().map((k) => [k, `${k} ${this.acctName(k)}`] as [string, string]);
    const many = this.kind === "journal" ? [{ key: "jno", label: "acl_f_jno", kind: "text", hint: "of_hint_qty" }, { key: "date", label: "acl_f_date", kind: "date", hint: "of_hint_date" }] as GridCol[] : [];
    return [...many, { key: "account", label: "acl_f_account", kind: "choice", options: opts }, { key: "party", label: "acl_f_party", kind: "text", hint: "of_hint_customer" },
      { key: "debit", label: "acl_f_debit", kind: "amount", hint: "of_hint_price" }, { key: "credit", label: "acl_f_credit", kind: "amount", hint: "of_hint_price" }];
  }
  /** New accounts as a table: a name and the chart account it goes under (own accounts always sit under a chart account). */
  private naCols(): GridCol[] {
    const chart = this.books.chart(), opts = Object.keys(chart).filter((k) => !k.includes(".")).sort().map((k) => [k, `${k} ${this.acctName(k)}`] as [string, string]);
    return [{ key: "name", label: "acl_f_name", kind: "text", hint: "of_hint_item" }, { key: "parent", label: "acl_f_parent", kind: "choice", options: opts }];
  }
  /** The business's own accounts so far, under the account each goes under. */
  private ownList(): string {
    const own = this.books.own;
    if (!own.length) return "";
    return `<h2>${aclEsc(this.t("acl_own_accounts"))}</h2><ul class="rows">${own.map((a) => `<li><span>${aclEsc(`${a.code} ${a.name}`)}</span><span class="note">${aclEsc(`${a.parent} ${this.acctName(a.parent)}`)}</span></li>`).join("")}</ul>`;
  }
  private gridOf(id: "jl" | "bl" | "na"): DataGrid {
    if (id === "na") {
      const old = this.na, g = new DataGrid("na", this.naCols(), 0, { parent: "6000" });
      g.rows = old.rows.length ? old.rows : [{ name: "", parent: "6000" }, { name: "", parent: "6000" }];
      (g as unknown as { pasted: string }).pasted = (old as unknown as { pasted: string }).pasted ?? "";
      this.na = g; return g;
    }
    const kinds = ACC_BANK_KINDS.map((k) => [k, this.t(`acl_bk_${k}`)] as [string, string]);
    const cols = id === "jl" ? this.jlCols() : [{ key: "date", label: "acl_f_date", kind: "date", hint: "of_hint_date" }, { key: "amount", label: "acl_money_in_out", kind: "amount", hint: "of_hint_price" },
      { key: "kind", label: "acl_f_bank_kind", kind: "choice", options: kinds }, { key: "ref", label: "acl_f_ref", kind: "text", hint: "of_hint_invoice" }, { key: "desc", label: "acl_f_desc", kind: "text", hint: "acl_hint_desc" }] as GridCol[];
    const old = this[id], g = new DataGrid(id, cols, 0, id === "jl" ? { account: "6000", ...(this.kind === "journal" ? { jno: "1" } : {}) } : { kind: "transfer" });
    const jrow = (account: string) => ({ ...(this.kind === "journal" ? { jno: "1", date: "" } : {}), account, party: "", debit: "", credit: "" });
    g.rows = old.rows.length ? old.rows.map((r) => ({ ...jrow(r["account"] ?? "6000"), ...r })) : (id === "jl" ? [jrow("6000"), jrow("1000")] : [{ date: "", amount: "", kind: "transfer", ref: "", desc: "" }]);
    (g as unknown as { pasted: string }).pasted = (old as unknown as { pasted: string }).pasted ?? "";
    this[id] = g; return g;
  }
  private journalLines(): string { return this.gridOf("jl").html(this.c.t, aclEsc, "of:acc:grid", this.jlWhy); }
  /** Why each typed journal line cannot post (or null): a real account, whole amounts, one side only. */
  private jlProblems(): (string | null)[] {
    return this.jl.rows.map((r) => {
      const d = (r["debit"] ?? "").trim(), c = (r["credit"] ?? "").trim();
      if (!d && !c) return null;
      const dm = d ? this.minor(d) : 0, cm = c ? this.minor(c) : 0;
      if (dm === null || cm === null || dm < 0 || cm < 0) return "acl_why_amount";
      if (dm && cm) return "acl_why_one_side";
      if (!this.books.isAccount(r["account"] ?? "")) return "acl_why_account";
      const base = this.books.own.find((o) => o.code === r["account"])?.parent ?? r["account"] ?? "";
      return ACC_PARTY_ACCOUNTS.includes(base) && !(r["party"] ?? "").trim() ? "acl_why_party" : null;
    });
  }
  // ---- finished results as files and print (ts/src/outputs.ts) --------------------------------------------------------------
  private cell(n: number): DocCell { return { text: this.c.money(n), minor: n, decimals: this.c.decimals ?? 2 }; }
  private outRow(page: string): string {
    return `${outputsHtml((k) => this.t(k), aclEsc, `of:acc:out:${page}`)}<div class="acl-acts"><button class="secondary" data-act="of:acc:sendopen:${page}" aria-expanded="${this.sendFor === page}">${aclEsc(this.t("of_send_open"))}</button></div>${this.sendFor === page ? this.sendPanel(page) : ""}${this.sentList(page)}`;
  }
  /** Send this result by email to anyone, or as a card in a chat with one of the business's customers (customer statements). */
  private sendPanel(page: string): string {
    if (page !== "acc_reconcile") this.sendWay = "email";   // a chat goes only to a customer: their statement, from the reconcile page
    const ways = (page === "acc_reconcile" ? (["email", "chat"] as const) : (["email"] as const)).map((w) => `<button class="pk-chip" aria-pressed="${w === this.sendWay}" data-act="of:acc:sendway:${w}">${aclEsc(this.t(`of_send_way_${w}`))}</button>`).join("");
    const file = this.select("aclSendFile", "sendfile", "of_send_file", SEND_FILES.map((k) => [k, this.t(`of_out_${k}`)]));
    const customers = this.books.aged("customers", this.c.today).map((r) => r.party);
    const to = this.sendWay === "email" ? emailFieldHtml({ t: this.c.t }, { id: "aclSendTo", label: this.t("of_send_to"), text: this.f["sendto"] ?? "", dataIn: "of:acc:sendto" })
      : customers.length ? this.select("aclSendCustomer", "sendcustomer", "acl_f_customer", [["", this.t("of_send_pick")], ...customers.map((c) => [c, c] as [string, string])])
      : `<p class="note">${aclEsc(this.t("of_send_no_customers"))}</p>`;
    const head = `<div class="of-form" role="group" aria-label="${aclEsc(this.t("of_send_open"))}"><div class="pk-chips" role="group" aria-label="${aclEsc(this.t("of_send_how"))}">${ways}</div>`;
    if (this.sendWay === "chat" && !customers.length) return `${head}${to}</div>`;   // nobody to send to: no file or Send now, the By email choice above is the next step
    return `${head}
      ${to}${file}<p class="note">${aclEsc(this.t(this.sendWay === "email" ? "of_send_email_note" : "of_send_chat_note"))}</p>
      <div class="acl-acts"><button class="primary" data-act="of:acc:send:${page}">${aclEsc(this.t("of_send_now"))}</button></div></div>`;
  }
  private sentList(page: string): string {
    const items = this.sends.items.filter((i) => i.page === page);
    if (!items.length) return "";
    return `<ul class="rows acl-trail">${items.map((i) => `<li>${this.c.chip(i.state)}<span>${aclEsc(this.t(`of_send_line_${i.way}`, { to: i.to, file: this.t(`of_out_${i.file}`) }))}</span></li>`).join("")}</ul>`;
  }
  /** The page's figures as one document for Word, Excel, CSV, print and PDF: the same numbers the page shows, with whose books
   *  they are, the period, who prepared them and who approved them (display names only, never a legal name). */
  docFor(page: string): OutDoc {
    const L = this.books, [from, to] = this.range(), t = (k: string, v?: Record<string, string | number>) => this.t(k, v), m = (n: number) => this.cell(n);
    const two = (rows: [string, number][]): DocSection["table"] => ({ head: [t("of_col_what"), t("of_col_amount")], rows: rows.map(([k, v]) => [t(k), m(v)]), num: [1] });
    const items = (rows: { date: string; no?: number; ref: string; amount: number }[]): DocSection["table"] => ({ head: [t("of_col_date"), t("of_col_record"), t("of_col_what"), t("of_col_amount")], num: [3], rows: rows.map((x) => [x.date, x.no ? String(x.no) : "", x.ref, m(x.amount)]) });
    const sections: DocSection[] = [];
    let period = [from, to], preparer = this.who, approver: string | null = null;
    if (page === "acc_reports") {
      const r = L.report(to), cf = L.cashFlowFor(from, to), eq = L.equityFor(from, to), tb = L.tb(to);
      sections.push({ heading: t("of_profit_loss"), table: two(this.plRows(r).map(([k, v]) => [k, v])) },
        { heading: t("of_balance_sheet"), table: two([["of_assets", r.assets], ["of_liabilities", r.liabilities], ["of_equity_with_profit", r.equity_with_profit]]) },
        { heading: t("acl_cash_flow"), table: two([["acl_cf_opening", cf.opening], ["acl_cf_operating", cf.operating], ["acl_cf_investing", cf.investing], ["acl_cf_financing", cf.financing], ["acl_cf_net", cf.net], ["acl_cf_closing", cf.closing]]) },
        { heading: t("acl_equity_changes"), table: two([["acl_eq_opening", eq.opening], ["of_profit", eq.profit], ["acl_eq_put_in", eq.put_in], ["acl_eq_drawn", -eq.drawn], ["acl_eq_closing", eq.closing]]) },
        { heading: t("acl_tb"), table: { head: [t("acl_f_account"), t("acl_running")], rows: Object.keys(tb).sort().filter((k) => tb[k]).map((k) => [`${k} ${this.acctName(k)}`, m(tb[k]!)]), num: [1] } },
        { heading: t("acl_etb"), table: { head: [t("acl_f_account"), t("acl_etb_before"), t("acl_etb_adjust"), t("acl_etb_final")], rows: L.etb(to).map((x) => [`${x.code} ${this.acctName(x.code)}`, m(x.before), m(x.adjust), m(x.final)]), num: [1, 2, 3] } },
        { heading: t("acl_tax_due"), table: two([["acl_tax_charged", L.balance("2100")], ["acl_tax_reclaim", L.balance("1400")], ["acl_tax_due", L.summary().tax_due]]) });
    } else if (page === "acc_journal") {
      const inPeriod = L.entries.filter((e) => e.date >= from && e.date <= to);
      sections.push({ heading: t("acl_entries"), table: { head: [t("of_col_record"), t("of_col_date"), t("of_col_what"), t("acl_f_account"), t("acl_f_party"), t("acl_f_debit"), t("acl_f_credit")], num: [5, 6],
        rows: inPeriod.flatMap((e) => e.lines.map(([a, d, c], i) => [String(e.no), e.date, `${this.kindWord(e.kind)}${e.ref ? ` · ${e.ref}` : ""}`, `${a} ${this.acctName(a)}`, e.lp?.[i] || e.party, d ? m(d) : "", c ? m(c) : ""])) } });
      const led = L.ledger(this.ledgerOf);
      sections.push({ heading: `${t("acl_ledger")} · ${this.ledgerOf} ${this.acctName(this.ledgerOf)}`, table: { head: [t("of_col_date"), t("of_col_record"), t("of_col_what"), t("of_col_amount"), t("acl_running")], num: [3, 4],
        rows: led.map((x) => [x.date, L.noOf(x.id), `${this.kindWord(x.kind)}${x.ref ? ` · ${x.ref}` : ""}`, m(x.amount), m(x.balance)]) } });
      const ap = L.entries.filter((e) => e.approvedBy).pop(); approver = ap?.approvedBy ?? null;
    } else if (page === "acc_reconcile" || page === "acc_bank") {
      const o = this.recInput(), saved = L.recs.find((r) => r.from === o.from && r.to === o.to);
      if (o.typed || saved) {
        const f = L.recFigures(saved ?? o); period = [f.from, f.to];
        if (saved) { preparer = saved.by; approver = saved.approvedBy; }
        sections.push({ heading: t("acl_bank_rec"), table: two([["acl_rec_opening", f.opening], ["acl_rec_lines", f.lines_total], ["acl_rec_statement", f.closing], ["acl_rec_lodgements", f.in_transit], ["acl_rec_unpresented", -f.unpresented], ["acl_rec_adjusted", f.adjusted_bank],
          ["acl_rec_books", f.books], ["acl_rec_unrecorded", f.unrecorded], ["acl_rec_adjusted_books", f.adjusted_books], ["acl_rec_difference", f.difference]]) },
          { heading: t("acl_rec_in_transit"), table: items(f.open.filter((x) => x.amount > 0)) }, { heading: t("acl_rec_unpresented_list"), table: items(f.open.filter((x) => x.amount < 0)) },
          { heading: t("acl_rec_not_in_books"), table: items(f.notInBooks.map((l) => ({ date: l.date, ref: [l.ref, l.desc].filter(Boolean).join(" · "), amount: l.amount }))) },
          { heading: t("acl_rec_completion"), table: { head: [t("of_col_what"), t("of_col_state")], rows: [[t("acl_rec_lines_check"), t(f.lines_agree ? "acl_yes" : "acl_no")], [t("acl_rec_difference"), this.c.money(f.difference)], [t("acl_rec_state"), t(saved?.approvedBy ? "acl_rec_state_approved" : saved ? "acl_rec_state_prepared" : "acl_rec_state_open")]] } });
      }
      if (page === "acc_bank") {
        const line = (l: BankLine) => [l.date, this.t(`acl_bk_${l.kind}`), [l.ref, l.desc].filter(Boolean).join(" · "), m(l.amount), l.matched.map((e) => L.noOf(e)).join(", ")];
        const head = [t("of_col_date"), t("acl_f_bank_kind"), t("of_col_what"), t("of_col_amount"), t("of_col_record")];
        sections.push({ heading: t("acl_matched_lines"), table: { head, num: [3], rows: L.bank.filter((l) => l.matched.length).map(line) } },
          { heading: t("acl_exceptions"), table: { head, num: [3], rows: L.bank.filter((l) => !l.matched.length).map(line) } });
      } else {
        const heads = ["acl_age_current", "acl_age_1_30", "acl_age_31_60", "acl_age_61_90", "acl_age_over_90", "acl_col_total"].map((k) => t(k));
        for (const side of ["customers", "suppliers"] as const) sections.push({ heading: t(side === "customers" ? "acl_customers_owe" : "acl_we_owe_suppliers"), table: { head: [t(side === "customers" ? "acl_f_customer" : "acl_f_supplier"), ...heads], num: [1, 2, 3, 4, 5, 6], rows: L.aged(side, this.c.today).map((r) => [r.party, ...r.buckets.map(m), m(r.total)]) } });
      }
    } else if (page === "acc_assets") {
      sections.push({ heading: t("of_page_acc_assets"), table: { head: [t("acl_f_asset"), t("acl_f_date"), t("acl_col_cost"), t("acl_col_so_far"), t("of_col_book_value")], num: [2, 3, 4], rows: L.assets.map((x) => [x.name, x.date, m(x.cost), m(x.so_far), m(x.cost - x.so_far)]) } });
    }
    const root = typeof document !== "undefined" ? document.documentElement : null, business = this.c.business?.() || t("of_sample_business");
    const about = [t("acl_doc_business", { name: business }), t("acl_period", { from: period[0]!, to: period[1]! }), t("acl_prepared_by", { who: this.nameOf(preparer) }),
      approver ? t("acl_approved_by", { who: this.nameOf(approver) }) : t("acl_not_yet_approved"), t("of_out_made", { date: this.c.today })];
    return { title: `${t(`of_page_${page}`)} · ${business}`, about, sections, lang: root?.lang || "en", dir: root?.dir === "rtl" ? "rtl" : "ltr", file: `${business} ${t(`of_page_${page}`)} ${period[1]}` };
  }
  private bills(): string {
    const bs = this.books.bills;
    if (!bs.length) return `${this.head("acc_bills")}<div class="of-empty"><p>${aclEsc(this.t("of_no_bills"))}</p><button class="primary" data-act="of:acc:new:bill">${aclEsc(this.t("acl_k_bill"))}</button></div>`;
    const rows = bs.map((b) => {
      const total = b.net + b.tax, why = b.state === "awaiting_approval" ? this.books.mayApproveBill(b, this.who) : null;
      const act = b.state === "awaiting_approval" ? (why ? `<span class="of-why">${aclEsc(this.t(why))}</span>` : `<button class="primary" data-act="of:acc:approvebill:${b.id}">${aclEsc(this.t("of_do_approve"))}</button>`)
        : b.state === "approved" ? `<button class="secondary" data-act="of:acc:paybill:${b.id}">${aclEsc(this.t("acl_pay_from_bank"))}</button>` : this.c.chip("confirmed");
      return `<li><span>${aclEsc(b.supplier)}</span><span class="of-num">${aclEsc(this.c.money(total))}</span><span>${aclEsc(this.t(`of_state_${b.state}`))}</span><span>${aclEsc(this.t("of_due_on", { date: b.due }))}</span>${act}</li>`;
    }).join("");
    return `${this.head("acc_bills")}<ul class="rows">${rows}</ul><p class="note">${aclEsc(this.t("acl_bill_rule"))}</p><button class="secondary" data-act="of:acc:new:bill">${aclEsc(this.t("acl_k_bill"))}</button>`;
  }
  private claims(): string {
    const cs = this.books.claims;
    if (!cs.length) return `${this.head("acc_claims")}<div class="of-empty"><p>${aclEsc(this.t("acl_no_claims"))}</p><button class="primary" data-act="of:acc:new:claim">${aclEsc(this.t("acl_k_claim"))}</button></div>`;
    const rows = cs.map((c) => {
      const act = c.state === "submitted" ? (c.by === this.who ? `<span class="of-why">${aclEsc(this.t("acl_why_own"))}</span>` : `<button class="primary" data-act="of:acc:approveclaim:${c.id}">${aclEsc(this.t("of_do_approve"))}</button>`)
        : c.state === "approved" ? `<button class="secondary" data-act="of:acc:repay:${c.id}">${aclEsc(this.t("acl_pay_from_bank"))}</button>` : this.c.chip("confirmed");
      return `<li><span>${aclEsc(c.what)}</span><span class="of-num">${aclEsc(this.c.money(c.amount))}</span><span>${aclEsc(this.t(`acl_claim_${c.state}`))}</span>${act}</li>`;
    }).join("");
    return `${this.head("acc_claims")}<ul class="rows">${rows}</ul><p class="note">${aclEsc(this.t("of_claims_rule"))}</p><button class="secondary" data-act="of:acc:new:claim">${aclEsc(this.t("acl_k_claim"))}</button>`;
  }
  /** One bank line as people read it: date, amount, kind, reference and description. */
  private lineText(l: BankLine): string { return [l.date, this.c.money(l.amount), this.t(`acl_bk_${l.kind}`), l.ref, l.desc].filter(Boolean).join(" · "); }
  private entryText(id: string): string {
    const e = this.books.entries.find((x) => x.id === id);
    return e ? [this.t("acl_entry_no", { n: e.no }), e.date, this.c.money(this.books.bankMove(e)), this.kindWord(e.kind), e.ref, e.party].filter(Boolean).join(" · ") : "";
  }
  private bank(): string {
    const L = this.books, s = L.suggestions(), byId = (id: string) => L.bank.find((l) => l.id === id)!, owner = ACC_PEOPLE.find((p) => p.id === this.who)?.role === "owner";
    const pairs = s.pairs.map(([l, e]) => `<li><span>${aclEsc(this.lineText(byId(l)))}</span><span class="of-tag">${aclEsc(this.t("of_suggestion"))}</span><span>${aclEsc(this.entryText(e))}</span><span class="acl-acts"><button class="primary" data-act="of:acc:match:${l}:${e}">${aclEsc(this.t("of_confirm_match"))}</button>${byId(l).ref && L.entries.find((x) => x.id === e)?.ref && byId(l).ref !== L.entries.find((x) => x.id === e)?.ref ? `<button class="secondary" data-act="of:acc:matchkeep:${l}:${e}">${aclEsc(this.t("acl_match_remember"))}</button>` : ""}</span></li>`).join("");
    const groups = s.groups.map((g, i) => `<li><span>${g.lines.map((l) => aclEsc(this.lineText(byId(l)))).join("<br>")}</span><span class="of-tag">${aclEsc(this.t("acl_group_suggestion", { n: Math.max(g.lines.length, g.items.length) }))}</span><span>${g.items.map((e) => aclEsc(this.entryText(e))).join("<br>")}</span><button class="primary" data-act="of:acc:group:${i}">${aclEsc(this.t("of_confirm_match"))}</button></li>`).join("");
    const acctsFor = (id: string, l: BankLine) => this.acctOptions(this.f[`ba_${id}`] ?? (l.amount < 0 ? "6110" : "4510"), ["income", "expense", "liability", "equity", "asset"], `ba_${id}`, `aclBa${id}`);
    const left = s.unmatched.map((id) => {
      const l = byId(id), acc = this.f[`ba_${id}`] ?? (l.amount < 0 ? "6110" : "4510"), needsParty = ACC_PARTY_ACCOUNTS.includes(acc), back = L.returnable(id);
      const ret = back.length ? `<label class="of-field" for="aclRt${id}"><span>${aclEsc(this.t("acl_returned_of"))}</span><select id="aclRt${id}" data-in="of:acc:rt_${id}">${back.map((e) => `<option value="${e.id}"${this.f[`rt_${id}`] === e.id ? " selected" : ""}>${aclEsc(this.entryText(e.id))}</option>`).join("")}</select></label><button class="secondary" data-act="of:acc:returned:${id}">${aclEsc(this.t("acl_returned_cheque"))}</button>` : "";
      return `<li class="acl-left"><span>${aclEsc(this.lineText(l))}</span><label class="of-field" for="aclBa${id}"><span>${aclEsc(this.t("acl_record_as"))}</span>${acctsFor(id, l)}</label>
        ${needsParty ? this.field(`aclBp${id}`, `bp_${id}`, "acl_f_party", "text", "of_hint_customer") : ""}<button class="secondary" data-act="of:acc:frombank:${id}">${aclEsc(this.t(L.recordDirect ? "acl_save" : "acl_prepare"))}</button>${ret}</li>`;
    }).join("");
    // Matching by hand: tick lines and entries; Match is offered only when they add up exactly.
    const openLines = L.bank.filter(L.lineOpen), items = L.bankItems();
    const lt = openLines.filter((l) => this.pickL.has(l.id)).reduce((x, l) => x + l.amount, 0), et = items.filter((i) => this.pickE.has(i.id)).reduce((x, i) => x + i.amount, 0);
    const tick = (kind: "pickl" | "picke", id: string, on: boolean, text: string) => `<li><label class="of-check"><input type="checkbox" data-act="of:acc:${kind}:${id}"${on ? " checked" : ""}><span>${aclEsc(text)}</span></label></li>`;
    const many = this.pickL.size > 1 && this.pickE.size > 1, canMatch = this.pickL.size > 0 && this.pickE.size > 0 && lt === et && !many;
    const byHand = openLines.length && items.length ? `<details class="acl-hand"${this.pickL.size || this.pickE.size ? " open" : ""}><summary>${aclEsc(this.t("acl_match_by_hand"))}</summary><p class="note">${aclEsc(this.t("acl_match_by_hand_how"))}</p>
      <div class="acl-two"><div><h3>${aclEsc(this.t("acl_statement_lines"))}</h3><ul class="rows">${openLines.map((l) => tick("pickl", l.id, this.pickL.has(l.id), this.lineText(l))).join("")}</ul></div>
      <div><h3>${aclEsc(this.t("acl_book_entries"))}</h3><ul class="rows">${items.map((i) => tick("picke", i.id, this.pickE.has(i.id), this.entryText(i.id))).join("")}</ul></div></div>
      ${this.table([["acl_chosen_lines", lt], ["acl_chosen_entries", et], ["acl_rec_difference", lt - et, true]])}
      <div class="acl-acts"><button class="primary" data-act="of:acc:matchpicked"${canMatch ? "" : ` disabled data-why="${many ? "acl_why_many_many" : "acl_why_not_add_up"}"`}>${aclEsc(this.t("acl_match_chosen"))}</button></div></details>` : "";
    const done = L.bank.filter((l) => l.matched.length);
    const matchedList = done.length ? `<details><summary>${aclEsc(this.t("acl_matched_count", { n: done.length }))}</summary><ul class="rows">${done.map((l) => `<li><span>${aclEsc(this.lineText(l))}</span><span>${l.matched.map((e) => aclEsc(this.entryText(e))).join("<br>")}</span><button class="link" data-act="of:acc:unmatch:${l.id}">${aclEsc(this.t("acl_unmatch"))}</button></li>`).join("")}</ul></details>` : "";
    const waits = L.pending.filter((p) => p.bankLine).length;
    const again = this.keptAgain.length ? `<div class="acl-acts"><button class="secondary" data-act="of:acc:bankagain">${aclEsc(this.t("acl_add_again", { n: this.keptAgain.length }))}</button></div>` : "";
    const windows = ACC_BANK_KINDS.map((k) => this.field(`aclWin${k}`, `win_${k}`, `acl_bk_${k}`, "numeric", "of_hint_qty")).join("");
    const settings = `<details><summary>${aclEsc(this.t("acl_bank_settings"))}</summary><p class="note">${aclEsc(this.t("acl_windows_how"))}</p><div class="acl-form">${windows}</div>
      <div class="acl-acts"><button class="secondary" data-act="of:acc:windows">${aclEsc(this.t("acl_save"))}</button></div>
      <label class="of-check"><input type="checkbox" data-act="of:acc:direct"${L.recordDirect ? " checked" : ""}${owner ? "" : ' disabled data-why="acl_why_owner_only"'}><span>${aclEsc(this.t("acl_record_direct"))}</span></label>
      ${L.links.length ? `<h3>${aclEsc(this.t("acl_links"))}</h3><ul class="rows">${L.links.map((k, i) => `<li><span>${aclEsc(`${k.bank} → ${k.book}`)}</span><button class="link" data-act="of:acc:unlink:${i}">${aclEsc(this.t("acl_unlink"))}</button></li>`).join("")}</ul>` : ""}</details>`;
    return `${this.head("acc_bank")}<p class="note">${aclEsc(this.t("of_bank_from_file"))}</p>
      <h2>${aclEsc(this.t("acl_add_bank_line"))}</h2>${this.gridOf("bl").html(this.c.t, aclEsc, "of:acc:grid", this.blWhy)}
      <div class="acl-acts"><button class="primary" data-act="of:acc:banklines">${aclEsc(this.t("acl_save_lines"))}</button></div>${again}
      <h2>${aclEsc(this.t("of_matches"))}</h2>${pairs || groups ? `<ul class="rows">${pairs}${groups}</ul>` : `<p class="note">${aclEsc(this.t("of_nothing_to_match"))}</p>`}
      ${left ? `<h2>${aclEsc(this.t("of_unmatched"))}</h2><p class="note">${aclEsc(this.t(L.recordDirect ? "acl_record_direct_on" : "acl_record_waits"))}</p><ul class="rows">${left}</ul>` : ""}
      ${waits ? `<p class="note">${this.c.chip("queued")} ${aclEsc(this.t("acl_bank_waiting", { n: waits }))}</p>` : ""}${byHand}${matchedList}${settings}${L.bank.length ? this.outRow("acc_bank") : ""}`;
  }
  private journal(): string {
    const label = (p: typeof this.books.pending[number]): string => p.kind === "reversal" ? this.t("acl_entry_no", { n: this.books.noOf(p.ref) }) : p.src ? `${this.t(p.src === "returned" ? "acl_returned_cheque" : "acl_from_bank")}${p.ref ? ` · ${p.ref}` : ""}${p.party ? ` · ${p.party}` : ""}` : p.adj || p.asset || p.kind === "opening_balance" ? `${this.t(this.books.adjWord(p))}${p.ref ? ` · ${p.ref}` : ""}${p.party ? ` · ${p.party}` : ""}` : p.ref || p.date;
    const mine = (p: { by: string }) => p.by === this.who;
    const pend = this.books.pending.map((p) => `<li>${mine(p) ? "" : `<label class="of-check"><input type="checkbox" data-act="of:acc:choose:${p.id}"${this.chosen.has(p.id) ? " checked" : ""} aria-label="${aclEsc(this.t("acl_choose_item", { what: label(p) }))}"><span class="sr-only">${aclEsc(label(p))}</span></label>`}<span>${aclEsc(this.t(`acl_pk_${p.kind}`))}</span><span>${aclEsc(label(p))}</span><span>${aclEsc(p.date)}</span><span class="of-num">${aclEsc(this.c.money(p.lines.reduce((x, [, d]) => x + d, 0)))}</span>${mine(p) ? `<span class="of-why">${aclEsc(this.t("acl_why_own"))}</span>` : `<button class="primary" data-act="of:acc:approve:${p.id}">${aclEsc(this.t("of_do_approve"))}</button><button class="secondary" data-act="of:acc:reject:${p.id}">${aclEsc(this.t("acl_reject"))}</button>`}</li>`).join("");
    const others = this.books.pending.filter((p) => !mine(p)).length, picked = [...this.chosen].filter((id) => this.books.pending.some((p) => p.id === id && !mine(p))).length;
    const many = others > 1 ? `<div class="acl-acts"><button class="secondary" data-act="of:acc:chooseall">${aclEsc(this.t(picked === others ? "acl_choose_none" : "acl_choose_all"))}</button><button class="primary" data-act="of:acc:approvechosen"${picked ? "" : ' disabled data-why="acl_why_choose_first"'}>${aclEsc(this.t("acl_approve_chosen", { n: picked }))}</button></div>` : "";
    const rows = this.books.entries.slice().reverse().map((e) => {
      const total = e.lines.reduce((s, [, d]) => s + d, 0);
      return `<tr><td>${aclEsc(e.no)}</td><td>${aclEsc(e.date)}</td><td>${aclEsc(this.kindWord(e.kind))}${e.ref ? ` · ${aclEsc(e.ref)}` : ""}${e.party ? ` · ${aclEsc(e.party)}` : ""}</td><td class="of-num">${aclEsc(this.c.money(total))}</td><td>${e.reversedBy || e.reverses ? aclEsc(this.t("acl_reversed")) : `<button class="link" data-act="of:acc:reverse:${e.id}">${aclEsc(this.t("acl_reverse"))}</button>`}</td></tr>`;
    }).join("");
    const led = this.books.ledger(this.ledgerOf).map((x) => `<tr><td>${aclEsc(x.date)}</td><td>${aclEsc(this.books.noOf(x.id))}</td><td>${aclEsc(this.kindWord(x.kind))}</td><td class="of-num">${aclEsc(this.c.money(x.amount))}</td><td class="of-num">${aclEsc(this.c.money(x.balance))}</td></tr>`).join("");
    return `${this.head("acc_journal")}${pend ? `<h2>${aclEsc(this.t("acl_pending"))}</h2><ul class="rows">${pend}</ul>${many}` : ""}
      <h2>${aclEsc(this.t("acl_entries"))}</h2>${rows ? `<table class="of-table"><thead><tr><th>${aclEsc(this.t("of_col_record"))}</th><th>${aclEsc(this.t("of_col_date"))}</th><th>${aclEsc(this.t("of_col_what"))}</th><th class="of-num">${aclEsc(this.t("of_col_amount"))}</th><th>${aclEsc(this.t("of_col_action"))}</th></tr></thead><tbody>${rows}</tbody></table>` : this.empty()}
      <h2>${aclEsc(this.t("acl_ledger"))}</h2><label class="of-field" for="aclLedger"><span>${aclEsc(this.t("acl_f_account"))}</span>${this.acctOptions(this.ledgerOf, ["asset", "liability", "equity", "income", "expense"], "ledgerof", "aclLedger")}</label>
      ${this.books.entries.length ? this.outRow("acc_journal") : ""}
      ${led ? `<table class="of-table"><thead><tr><th>${aclEsc(this.t("of_col_date"))}</th><th>${aclEsc(this.t("of_col_record"))}</th><th>${aclEsc(this.t("of_col_what"))}</th><th class="of-num">${aclEsc(this.t("of_col_amount"))}</th><th class="of-num">${aclEsc(this.t("acl_running"))}</th></tr></thead><tbody>${led}</tbody></table>` : `<p class="note">${aclEsc(this.t("acl_no_moves"))}</p>`}`;
  }
  private kindWord(kind: string): string { return kind.startsWith("adj_") ? this.t(kind === "adj_accrual_back" ? "acl_e_accrual_back" : `acl_adj_${kind.slice(4)}`) : this.t(`acl_e_${kind}`); }
  private grid(head: readonly string[], rows: string[][], num: readonly number[] = []): string {
    const wide = head.length > 4 ? " acl-wide" : "";
    return `<div class="acl-wrap${wide}"><table class="of-table of-stack"><thead><tr>${head.map((h, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${aclEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${aclEsc(this.t(head[i] ?? ""))}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private agree(ok: boolean, yes: string, no: string): string { return `<p class="note">${this.c.chip(ok ? "confirmed" : "failed")} ${aclEsc(this.t(ok ? yes : no))}</p>`; }
  /** Period-end adjustments: each worked out from the books, shown before it is prepared, and posted when a second person approves. */
  private adjust(): string {
    const a = this.adj, chips = ACC_ADJ_PICK.map((x) => `<button class="pk-chip" aria-pressed="${x === a}" data-act="of:acc:adj:${x}">${aclEsc(this.t(`acl_adj_${x}`))}</button>`).join("");
    const date = this.field("aclAdjDate", "date", "acl_f_date", "numeric", "of_hint_date"), amount = (label: string) => this.field("aclAdjAmount", "amount", label, "decimal", "of_hint_price");
    const acct = (types: readonly string[], dflt: string) => `<label class="of-field" for="aclAdjAccount"><span>${aclEsc(this.t("acl_f_account"))}</span>${this.acctOptions(types.includes(this.books.chart()[this.f["account"] ?? ""]?.type ?? "") ? this.f["account"]! : dflt, types, "account", "aclAdjAccount")}</label>`;
    let body = date;
    if (a === "accrual" || a === "prepayment" || a === "provision") body += acct(["expense"], "6000") + amount("acl_f_amount_plain");
    else if (a === "accrued_income" || a === "deferred_income") body += acct(["income"], "4000") + amount("acl_f_amount_plain");
    else if (a === "allowance") body += `<p class="note">${aclEsc(this.t("acl_allowance_now", { amount: this.c.money(this.books.allowanceNow()) }))}</p>` + amount("acl_f_allowance");
    else if (a === "bad_debt") body += this.field("aclAdjCustomer", "customer", "acl_f_customer", "text", "of_hint_customer") + amount("acl_f_amount_plain");
    else if (a === "closing_stock") body += `<p class="note">${aclEsc(this.t("acl_stock_now", { amount: this.c.money(this.books.balance("1200")) }))}</p>` + amount("acl_f_counted");
    const preview = this.previewAdj();
    return `${this.head("acc_adjust")}<p class="note">${aclEsc(this.t("acl_adjust_intro"))}</p><div class="pk-chips" role="group" aria-label="${aclEsc(this.t("acl_kind"))}">${chips}</div>
      <p class="note">${aclEsc(this.t(`acl_adjx_${a}`))}</p><div class="acl-form">${body}</div>${preview}
      ${saveBarHtml({ label: this.t("acl_prepare"), act: "of:acc:prepareadj" })}${this.trail(4)}`;
  }
  /** The lines an adjustment would post, shown before anything is prepared. */
  private previewAdj(): string {
    const n = this.adj === "depreciation" ? 0 : this.minor(this.f["amount"]);
    if (n === null && this.adj !== "depreciation") return "";
    const { lines, why } = this.books.adjustmentLines(this.adj, { date: this.f["date"] ?? this.c.today, amount: n ?? 0, account: this.f["account"], customer: this.f["customer"] });
    if (why) return `<p class="note">${this.c.chip("failed")} ${aclEsc(this.t(why))}</p>`;
    return `<h2>${aclEsc(this.t("acl_will_post"))}</h2>${this.grid(["acl_f_account", "acl_f_debit", "acl_f_credit"], lines.map(([acc, d, c]) => [aclEsc(`${acc} ${this.acctName(acc)}`), d ? aclEsc(this.c.money(d)) : "", c ? aclEsc(this.c.money(c)) : ""]), [1, 2])}`;
  }
  /** The asset register: what was bought, its loss of value each year and what is left; buy, depreciate, sell or write off. */
  private assetsPage(): string {
    const methods: [string, string][] = ACC_ASSET_METHODS.map((m) => [m, this.t(`acl_method_${m}`)]);
    const rows = this.books.assets.map((x) => [aclEsc(x.name), aclEsc(x.date), aclEsc(this.c.money(x.cost)), aclEsc(this.c.money(x.so_far)), aclEsc(this.c.money(x.cost - x.so_far)),
      x.disposed ? aclEsc(this.t("acl_disposed")) : `${aclEsc(this.c.money(this.books.nextDepreciation(x)))}`,
      x.disposed || this.books.pending.some((p) => p.asset === x.id) ? "" : `<button class="link" data-act="of:acc:dispose:${x.id}">${aclEsc(this.t("acl_dispose"))}</button>`]);
    const list = rows.length ? this.grid(["acl_f_asset", "acl_f_date", "acl_col_cost", "acl_col_so_far", "of_col_book_value", "acl_col_next_year", "of_col_action"], rows, [2, 3, 4, 5]) : `<p class="note">${aclEsc(this.t("acl_no_assets"))}</p>`;
    const due = this.books.assets.reduce((s, x) => s + this.books.nextDepreciation(x), 0);
    const sell = this.f["dispose"] ? `<h2>${aclEsc(this.t("acl_dispose"))}</h2><div class="acl-form">${this.field("aclProceeds", "proceeds", "acl_f_proceeds", "decimal", "of_hint_price")}${this.select("aclPWay", "way", "acl_f_way", this.ways(false))}</div><div class="acl-acts"><button class="primary" data-act="of:acc:disposeok">${aclEsc(this.t("acl_prepare"))}</button></div>` : "";
    return `${this.head("acc_assets")}${list}${rows.length ? this.outRow("acc_assets") : ""}${sell}
      <p class="note">${aclEsc(this.t("acl_depreciation_due", { amount: this.c.money(due) }))}</p><div class="acl-acts"><button class="secondary" data-act="of:acc:adjnow:depreciation"${due ? "" : " disabled"}>${aclEsc(this.t("acl_prepare_depreciation"))}</button></div>
      <h2>${aclEsc(this.t("acl_buy_asset"))}</h2><div class="acl-form">${this.field("aclAName", "name", "acl_f_asset", "text", "acl_hint_asset")}${this.field("aclADate", "date", "acl_f_date", "numeric", "of_hint_date")}${this.field("aclACost", "amount", "acl_col_cost", "decimal", "of_hint_price")}
      ${this.field("aclAResidual", "residual", "acl_f_residual", "decimal", "of_hint_price")}${this.field("aclAYears", "years", "acl_f_years", "numeric", "of_hint_qty")}${this.select("aclAMethod", "method", "of_col_method", methods)}
      ${this.f["method"] === "reducing_balance" ? this.field("aclARate", "rate", "acl_f_rate", "decimal", "of_hint_percent") : ""}${this.select("aclAWay", "way", "acl_f_way", this.ways(false))}</div>
      ${saveBarHtml({ label: this.t("acl_save"), act: "of:acc:buyasset" })}<p class="note">${aclEsc(this.t("of_assets_rule"))}</p>${this.trail(4)}`;
  }
  /** The statement period and balances being reconciled: the next period after the last approved one, or what the person typed. */
  recInput(): { from: string; to: string; opening: number; closing: number; typed: boolean } {
    const n = this.books.nextRec(), f = this.f, from = f["recfrom"] || n?.from || `${this.c.today.slice(0, 8)}01`, to = f["recto"] || this.c.today;
    const opening = f["recopen"] ? this.minor(f["recopen"]) : n ? n.opening : null, closing = f["recclose"] ? this.minor(f["recclose"]) : null;
    return { from, to, opening: opening ?? 0, closing: closing ?? 0, typed: opening !== null && closing !== null };
  }
  /** The bank reconciliation section: the statement's own balances, the open items on each side and the true difference. */
  private bankRecHtml(): string {
    const L = this.books, o = this.recInput(), f = L.recFigures(o), m = (n: number) => aclEsc(this.c.money(n));
    const inputs = `<div class="acl-form">${this.field("aclRecFrom", "recfrom", "acl_f_from", "numeric", "of_hint_date")}${this.field("aclRecTo", "recto", "acl_f_to", "numeric", "of_hint_date")}
      ${this.field("aclRecOpen", "recopen", "acl_f_statement_opening", "decimal", "of_hint_price")}${this.field("aclRecClose", "recclose", "acl_f_statement_closing", "decimal", "of_hint_price")}</div>`;
    const n = L.nextRec(), hint = n ? `<p class="note">${aclEsc(this.t("acl_rec_next", { date: n.from, amount: this.c.money(n.opening) }))}</p>` : `<p class="note">${aclEsc(this.t("acl_rec_first"))}</p>`;
    if (!o.typed) return `${hint}${inputs}<p class="note">${aclEsc(this.t("acl_rec_type_balances"))}</p>`;
    const list = (head: string, rows: string[][]) => rows.length ? `<h3>${aclEsc(this.t(head))}</h3>${this.grid(["of_col_date", "of_col_record", "of_col_what", "of_col_amount"], rows, [3])}` : "";
    const figs = this.table([["acl_rec_opening", o.opening], ["acl_rec_lines", f.lines_total], ["acl_rec_statement", o.closing, true]]) + this.agree(f.lines_agree, "acl_rec_lines_agree", "acl_rec_lines_off");
    const recTable = this.table([["acl_rec_statement", o.closing], ["acl_rec_lodgements", f.in_transit], ["acl_rec_unpresented", -f.unpresented], ["acl_rec_adjusted", f.adjusted_bank, true],
      ["acl_rec_books", f.books], ["acl_rec_unrecorded", f.unrecorded], ["acl_rec_adjusted_books", f.adjusted_books, true], ["acl_rec_difference", f.difference, true]]);
    const open = (sign: 1 | -1) => f.open.filter((x) => sign * x.amount > 0).map((x) => [aclEsc(x.date), aclEsc(String(x.no)), aclEsc(x.ref), m(x.amount)]);
    const nib = f.notInBooks.map((l) => [aclEsc(l.date), "", aclEsc([l.ref, l.desc].filter(Boolean).join(" · ")), m(l.amount)]);
    const why = f.why ?? (!f.lines_agree ? "acl_why_rec_lines" : f.difference ? "acl_why_rec_difference" : L.recs.some((r) => !r.approvedBy) ? "acl_why_waiting_already" : null);
    const waiting = L.recs.filter((r) => !r.approvedBy).map((r) => `<li><span>${aclEsc(this.t("acl_rec_period", { from: r.from, to: r.to }))}</span><span>${aclEsc(this.t("acl_prepared_by", { who: this.nameOf(r.by) }))}</span>${r.by === this.who ? `<span class="of-why">${aclEsc(this.t("acl_why_own"))}</span>` : `<button class="primary" data-act="of:acc:recok:${r.id}">${aclEsc(this.t("of_do_approve"))}</button><button class="secondary" data-act="of:acc:recno:${r.id}">${aclEsc(this.t("acl_reject"))}</button>`}</li>`).join("");
    const done = L.recs.filter((r) => r.approvedBy).map((r) => `<li>${this.c.chip("confirmed")}<span>${aclEsc(this.t("acl_rec_period", { from: r.from, to: r.to }))}</span><span class="of-num">${m(r.closing)}</span><span>${aclEsc(this.t("acl_approved_by", { who: this.nameOf(r.approvedBy!) }))}</span></li>`).join("");
    return `${hint}${inputs}${f.why ? noticeHtml(this.t, { level: "error", text: this.t(f.why), how: this.t("acl_fix_and_save") }) : ""}${figs}${recTable}
      <p class="note">${this.c.chip(f.agrees ? "confirmed" : "failed")} ${aclEsc(f.agrees ? this.t("acl_rec_agrees") : this.t("acl_rec_differs_by", { amount: this.c.money(f.difference) }))}</p>
      ${list("acl_rec_in_transit", open(1))}${list("acl_rec_unpresented_list", open(-1))}${list("acl_rec_not_in_books", nib)}
      <div class="acl-acts"><button class="primary" data-act="of:acc:recsave"${why ? ` disabled data-why="${why}"` : ""}>${aclEsc(this.t("acl_rec_prepare"))}</button></div>
      ${waiting ? `<h3>${aclEsc(this.t("acl_pending"))}</h3><ul class="rows">${waiting}</ul>` : ""}${done ? `<h3>${aclEsc(this.t("acl_recs_done"))}</h3><ul class="rows">${done}</ul>` : ""}`;
  }
  /** A person's display name (never a legal name). */
  private nameOf(id: string): string { const p = ACC_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : id; }
  /** Reconciliations: customers and suppliers against their control accounts, the bank reconciliation statement and suspense. */
  private reconcile(): string {
    const c = this.books.controls(), today = this.c.today, m = (n: number) => aclEsc(this.c.money(n));
    const aged = (side: "customers" | "suppliers") => {
      const rows = this.books.aged(side, today).map((r) => [aclEsc(r.party), ...r.buckets.map((x) => (x ? m(x) : "")), m(r.total)]);
      return rows.length ? this.grid([side === "customers" ? "acl_f_customer" : "acl_f_supplier", "acl_age_current", "acl_age_1_30", "acl_age_31_60", "acl_age_61_90", "acl_age_over_90", "acl_col_total"], rows, [1, 2, 3, 4, 5, 6]) : `<p class="note">${aclEsc(this.t("acl_nobody_owes"))}</p>`;
    };
    const credits = [...new Set(this.books.entries.flatMap((e) => [e.party, ...(e.lp ?? [])]).filter(Boolean))].map((p) => [p, this.books.creditOf(p), this.books.owedBy(p)] as const).filter(([, cr]) => cr > 0);
    const creditList = credits.length ? `<h3>${aclEsc(this.t("acl_credit_balances"))}</h3><ul class="rows">${credits.map(([p, cr, owed]) => `<li><span>${aclEsc(p)}</span><span class="of-num">${m(cr)}</span>${owed > 0 ? `<button class="secondary" data-act="of:acc:usecredit:${encodeURIComponent(p)}">${aclEsc(this.t("acl_use_credit"))}</button>` : `<span class="note">${aclEsc(this.t("acl_credit_kept"))}</span>`}</li>`).join("")}</ul>` : "";
    return `${this.head("acc_reconcile")}
      <h2>${aclEsc(this.t("acl_bank_rec"))}</h2>${this.bankRecHtml()}
      <h2>${aclEsc(this.t("acl_customers_owe"))}</h2>${aged("customers")}${this.table([["acl_list_total", c.receivables_list], ["acl_control_account", c.receivables_control, true]])}${this.agree(c.receivables_agree, "acl_controls_agree", "acl_controls_differ")}${creditList}
      <h2>${aclEsc(this.t("acl_we_owe_suppliers"))}</h2>${aged("suppliers")}${this.table([["acl_list_total", c.payables_list], ["acl_control_account", c.payables_control, true]])}${this.agree(c.payables_agree, "acl_controls_agree", "acl_controls_differ")}
      <h2>${aclEsc(this.t("of_acct_1900"))}</h2>${this.agree(c.suspense === 0, "acl_suspense_empty", "acl_suspense_open")}${c.suspense ? this.table([["of_acct_1900", c.suspense, true]]) : ""}${this.outRow("acc_reconcile")}`;
  }
  /** The period every page, figure and file uses: the first and last day the person chose (default this year up to today). */
  private range(): [string, string] {
    const y = this.c.today.slice(0, 4), ok = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
    return [ok(this.from) ? this.from : `${y}-01-01`, ok(this.to) ? this.to : this.c.today];
  }
  private period(): string { const [from, to] = this.range(); return `<p class="note">${aclEsc(this.t("acl_period", { from, to }))}</p><div class="acl-form">${this.field("aclFrom", "from", "acl_f_from", "numeric", "of_hint_date")}${this.field("aclTo", "to", "acl_f_to", "numeric", "of_hint_date")}</div>`; }
  /** The profit and loss lines: every income and cost group has its own line, so the lines always add up to the profit. */
  private plRows(r: ReturnType<LiveBooks["report"]>): [string, number, boolean?][] {
    return [["of_income", r.income], ["of_fig_cost_of_sales", r.cost_of_sales], ["of_gross", r.gross, true], ["acl_other_income", r.other_income], ["of_fig_expenses", r.expenses], ["of_profit", r.profit, true]];
  }
  private reports(): string {
    const [from, to] = this.range(), r = this.books.report(to), tb = this.books.tb(to), cf = this.books.cashFlowFor(from, to), eq = this.books.equityFor(from, to), etb = this.books.etb(to);
    const tbRows = Object.keys(tb).sort().filter((k) => tb[k]).map((k) => `<tr><td>${aclEsc(`${k} ${this.acctName(k)}`)}</td><td class="of-num">${aclEsc(this.c.money(tb[k]!))}</td></tr>`).join("");
    return `${this.head("acc_reports")}${this.period()}<h2>${aclEsc(this.t("of_profit_loss"))}</h2>${this.table(this.plRows(r))}
      <h2>${aclEsc(this.t("of_balance_sheet"))}</h2>${this.table([["of_assets", r.assets, true], ["of_liabilities", r.liabilities], ["of_equity_with_profit", r.equity_with_profit]])}
      <p class="note">${this.c.chip(r.balanced ? "confirmed" : "failed")} ${aclEsc(this.t(r.balanced ? "of_balanced" : "of_not_balanced"))}</p>
      <h2>${aclEsc(this.t("acl_cash_flow"))}</h2>${this.table([["acl_cf_opening", cf.opening], ["acl_cf_operating", cf.operating], ["acl_cf_investing", cf.investing], ["acl_cf_financing", cf.financing], ["acl_cf_net", cf.net, true], ["acl_cf_closing", cf.closing, true]])}
      <h2>${aclEsc(this.t("acl_equity_changes"))}</h2>${this.table([["acl_eq_opening", eq.opening], ["of_profit", eq.profit], ["acl_eq_put_in", eq.put_in], ["acl_eq_drawn", -eq.drawn], ["acl_eq_closing", eq.closing, true]])}
      <h2>${aclEsc(this.t("acl_tb"))}</h2>${tbRows ? `<table class="of-table"><tbody>${tbRows}</tbody></table>` : `<p class="note">${aclEsc(this.t("acl_no_moves"))}</p>`}
      <h2>${aclEsc(this.t("acl_etb"))}</h2>${etb.length ? this.grid(["acl_f_account", "acl_etb_before", "acl_etb_adjust", "acl_etb_final"], etb.map((r) => [aclEsc(`${r.code} ${this.acctName(r.code)}`), aclEsc(this.c.money(r.before)), aclEsc(this.c.money(r.adjust)), aclEsc(this.c.money(r.final))]), [1, 2, 3]) : `<p class="note">${aclEsc(this.t("acl_no_moves"))}</p>`}
      <h2>${aclEsc(this.t("acl_tax_due"))}</h2>${this.table([["acl_tax_charged", this.books.balance("2100")], ["acl_tax_reclaim", this.books.balance("1400")], ["acl_tax_due", this.books.summary().tax_due, true]])}
      ${this.outRow("acc_reports")}`;
  }
  private close(): string {
    const B = BOOKS as unknown as BooksRegister, s = this.books.summary();
    const ctl = this.books.controls(), posted = (k: string) => this.books.entries.some((e) => e.kind === k);
    const auto: Record<string, boolean> = { bank_matched: this.books.recs.some((r) => r.approvedBy) || (this.books.bank.length > 0 && s.bank_unmatched === 0), bills_entered: !this.books.bills.some((b) => b.state === "awaiting_approval") && this.books.bills.length > 0,
      controls_agreed: ctl.receivables_agree && ctl.payables_agree, suspense_cleared: ctl.suspense === 0, depreciation_posted: this.books.assets.every((x) => !this.books.nextDepreciation(x)) || posted("adj_depreciation"),
      adjustments_posted: this.books.entries.some((e) => e.kind.startsWith("adj_") && e.kind !== "adj_depreciation" && e.kind !== "adj_year_end") };
    const done = B.closing.checklist.filter((c) => auto[c] || this.closed.includes(c)), missing = closeMissing(B, done);
    const items = B.closing.checklist.map((c) => `<li><label class="of-check"><input type="checkbox" data-act="of:acc:closed:${c}"${done.includes(c) ? " checked" : ""}${c in auto ? ' disabled data-why="acl_auto_tick"' : ""}><span>${aclEsc(this.t(`of_close_${c}`))}</span></label></li>`).join("");
    return `${this.head("acc_close")}<p class="note">${aclEsc(this.t("of_lock_rule"))}</p><ul class="rows">${items}</ul>
      <p class="note">${aclEsc(missing.length ? this.t("of_still_missing", { n: missing.length }) : this.t("of_ready_to_close"))}</p>
      <p>${aclEsc(this.t("acl_lock_now", { date: this.books.lock ?? this.t("acl_none") }))}</p>
      <div class="acl-form">${this.field("aclLock", "lock", "of_lock_date", "numeric", "of_hint_date")}</div>${saveBarHtml({ label: this.t("acl_ask_lock"), act: "of:acc:lock", disabled: missing.length > 0 })}
      ${this.books.pending.some((p) => p.kind === "lock_date_change") ? `<p class="note">${this.c.chip("queued")} ${aclEsc(this.t("acl_needs_second"))}</p>` : ""}
      <h2>${aclEsc(this.t("acl_adj_year_end"))}</h2><p class="note">${aclEsc(this.t("acl_year_end_note"))}</p><div class="acl-form">${this.field("aclYe", "yearend", "acl_f_year_end", "numeric", "of_hint_date")}</div>
      <div class="acl-acts"><button class="secondary" data-act="of:acc:yearend"${missing.length ? " disabled" : ""}>${aclEsc(this.t("acl_prepare_year_end"))}</button></div>${this.trail(4)}`;
  }

  /** A press on an of:acc: control; returns true when it was one. */
  act(a: string): boolean {
    if (!a.startsWith("of:acc:")) return false;
    const [, , k = "", v = "", w = ""] = a.split(":"), L = this.books, who = this.who, today = this.c.today;
    if (k === "sample") { this.books = sampleBooks(ACC_PEOPLE, this.c.taxBp()); this.sampleOn = true; this.note = null; }
    else if (k === "fresh") { this.books = new LiveBooks(ACC_PEOPLE); this.sampleOn = false; this.note = null; }
    else if (k === "kind") { this.kind = (ACC_KINDS as readonly string[]).includes(v) ? v as Kind : "sale"; this.note = null; }
    else if (k === "new") { this.kind = (ACC_KINDS as readonly string[]).includes(v) ? v as Kind : "sale"; this.note = null; this.jump = "acc_record"; }
    else if (k === "grid") { const g = v === "bl" ? this.gridOf("bl") : v === "na" ? this.gridOf("na") : this.gridOf("jl"), n = g.act(a.split(":").slice(3).join(":")); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; }
    else if (k === "out") { const kind = w as OutputKind; if ((OUTPUT_KINDS as readonly string[]).includes(kind)) { deliverOutput(this.docFor(v), kind); this.note = kind === "pdf" ? { ok: true, text: this.t("of_out_pdf_how") } : null; } }
    else if (k === "banklines") this.saveBankLines();
    else if (k === "sendopen") { this.sendFor = this.sendFor === v ? "" : v; this.note = null; if (!this.f["sendfile"]) this.f["sendfile"] = "pdf"; }
    else if (k === "sendway") { this.sendWay = v === "chat" ? "chat" : "email"; }
    else if (k === "send") {
      const card = "statement", to = this.sendWay === "email" ? this.f["sendto"] ?? "" : this.f["sendcustomer"] ?? "";
      const why = this.sends.ask({ page: v, file: this.f["sendfile"] || "pdf", way: this.sendWay, to, card, online: this.c.online?.() ?? true });
      this.note = why ? { ok: false, text: this.t(why) } : { ok: true, text: this.t(this.c.online?.() ?? true ? "of_send_sent" : "of_send_queued") };
      if (!why) { this.sendFor = ""; this.f["sendto"] = ""; }
    }
    else if (k === "save") this.save();
    else if (k === "approvebill") this.said(L.approveBill(v, who), "acl_ok_approved");
    else if (k === "paybill") this.said(L.payBill(v, { date: today, way: "bank", by: who }), "acl_ok_paid");
    else if (k === "approveclaim") this.said(L.approveClaim(v, who), "acl_ok_approved");
    else if (k === "repay") this.said(L.repayClaim(v, { date: today, way: "bank", by: who }), "acl_ok_paid");
    else if (k === "approve") this.said(L.approvePending(v, who), "acl_ok_approved");
    else if (k === "reject") this.said(L.rejectPending(v, who), "acl_ok_rejected");
    else if (k === "reverse") this.said(L.prepareReversal(v, { date: today, by: who }), "acl_ok_waits");
    else if (k === "match" || k === "matchkeep") this.said(L.confirmMatch(v, w, k === "matchkeep"), k === "matchkeep" ? "acl_ok_matched_kept" : "acl_ok_matched");
    else if (k === "group") { const g = L.suggestions().groups[Number(v)]; this.said(g ? L.matchGroup(g.lines, g.items) : { ok: false, why: "acl_why_state", id: null }, "acl_ok_matched"); }
    else if (k === "pickl" || k === "picke") { const set = k === "pickl" ? this.pickL : this.pickE; if (set.has(v)) set.delete(v); else set.add(v); this.note = null; }
    else if (k === "matchpicked") { this.said(L.matchGroup([...this.pickL], [...this.pickE]), "acl_ok_matched"); if (this.note?.ok) { this.pickL.clear(); this.pickE.clear(); } }
    else if (k === "unmatch") this.said(L.unmatch(v), "acl_ok_unmatched");
    else if (k === "frombank") { const line = L.bank.find((l) => l.id === v); this.said(L.recordFromBank(v, { account: this.f[`ba_${v}`] ?? ((line?.amount ?? 0) < 0 ? "6110" : "4510"), by: who, party: this.f[`bp_${v}`] ?? "" }), L.recordDirect ? "acl_ok_saved" : "acl_ok_waits"); }
    else if (k === "returned") { const rec = this.f[`rt_${v}`] || L.returnable(v)[0]?.id || ""; this.said(L.returnedCheque(v, { receipt: rec, by: who }), L.recordDirect ? "acl_ok_returned" : "acl_ok_waits"); }
    else if (k === "bankagain") { let n = 0; for (const r of this.keptAgain) if (this.lineFromRow(r, true).ok) n++; this.keptAgain = []; this.note = { ok: true, text: this.t("acl_lines_saved", { n }) }; }
    else if (k === "windows") {
      const max = (BOOKS as unknown as { bank: { window_max_days: number } }).bank.window_max_days; let bad = false;
      for (const kind of ACC_BANK_KINDS) { const n = Number.parseInt(this.f[`win_${kind}`] ?? "", 10); if (Number.isInteger(n) && n >= 0 && n <= max) L.windows[kind] = n; else bad = true; }
      this.note = bad ? { ok: false, text: this.t("acl_why_window", { max }) } : { ok: true, text: this.t("acl_ok_saved") };
    }
    else if (k === "direct") { if (ACC_PEOPLE.find((p) => p.id === who)?.role === "owner") { L.recordDirect = !L.recordDirect; this.note = null; } else this.note = { ok: false, text: this.t("acl_why_owner_only") }; }
    else if (k === "unlink") { L.links.splice(Number(v), 1); this.note = null; }
    else if (k === "choose") { if (this.chosen.has(v)) this.chosen.delete(v); else this.chosen.add(v); }
    else if (k === "chooseall") { const others = L.pending.filter((p) => p.by !== who).map((p) => p.id); if (others.every((id) => this.chosen.has(id))) this.chosen.clear(); else others.forEach((id) => this.chosen.add(id)); }
    else if (k === "approvechosen") {
      const res = L.approveMany([...this.chosen], who); this.chosen.clear();
      this.note = res.refused.length ? { ok: false, text: `${this.t("acl_approved_n", { n: res.done })} ${this.t("acl_refused_n", { n: res.refused.length })} ${this.t(res.refused[0]!.why)}` } : { ok: true, text: this.t("acl_approved_n", { n: res.done }) };
    }
    else if (k === "recsave") { const o = this.recInput(); this.said(L.prepareRec({ from: o.from, to: o.to, opening: o.opening, closing: o.closing, by: who }), "acl_ok_rec_waits"); }
    else if (k === "recok") this.said(L.approveRec(v, who), "acl_ok_approved");
    else if (k === "recno") this.said(L.rejectRec(v, who), "acl_ok_rejected");
    else if (k === "usecredit") this.said(L.applyCredit(decodeURIComponent(v), { date: today, by: who }), "acl_ok_saved");
    else if (k === "bankline") { const n = parseAmount(this.f["bamount"] ?? "", 2); this.said(n === null ? { ok: false, why: "acl_why_amount", id: null } : L.addBankLine({ date: this.f["bdate"] || today, amount: n, ref: this.f["bref"] ?? "" }), "acl_ok_saved"); if (this.note?.ok) { this.f["bamount"] = ""; this.f["bref"] = ""; } }
    else if (k === "adj") { this.adj = (ACC_ADJ as readonly string[]).includes(v) ? v as Adj : "accrual"; this.note = null; }
    else if (k === "adjnow") this.said(L.prepareAdjustment(v as Adj, { date: today, amount: 0, by: who }), "acl_ok_waits");
    else if (k === "prepareadj") { const n = this.adj === "depreciation" ? 0 : this.minor(this.f["amount"]); this.said(n === null ? { ok: false, why: "acl_why_amount", id: null } : L.prepareAdjustment(this.adj, { date: this.f["date"] || today, amount: n, account: this.f["account"], customer: this.f["customer"], by: who }), "acl_ok_waits"); if (this.note?.ok) this.f["amount"] = ""; }
    else if (k === "buyasset") this.buyAsset();
    else if (k === "dispose") { this.f["dispose"] = v; this.note = null; }
    else if (k === "disposeok") { const p = this.minor(this.f["proceeds"] || "0"); this.said(p === null ? { ok: false, why: "acl_why_amount", id: null } : L.prepareDisposal(this.f["dispose"] ?? "", { date: this.f["date"] || today, proceeds: p, way: (this.f["way"] ?? "bank") as Way, by: who }), "acl_ok_waits"); if (this.note?.ok) this.f["dispose"] = ""; }
    else if (k === "yearend") this.said(L.prepareAdjustment("year_end", { date: this.f["yearend"] || today, amount: 0, by: who }), "acl_ok_waits");
    else if (k === "closed") this.closed = this.closed.includes(v) ? this.closed.filter((x) => x !== v) : [...this.closed, v];
    else if (k === "lock") this.said(L.prepareLock(this.f["lock"] ?? "", who), "acl_ok_waits");
    else if (k === "ledgerof") { const e = L.entries.find((x) => x.id === v); if (e) this.ledgerOf = e.lines[0]![0]; }
    return true;
  }
  /** A page this view asks the host to open next (a New button opens Record with its kind chosen); read once with takeJump. */
  jump: string | null = null;
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  /** Every typed or pasted statement line at once; lines with a problem stay in the table with their reason. */
  /** One statement line from a table row; dates and amounts are read in the common bank layouts (Dec 03 2026, 03/12/2026,
   *  $15,000, (8,500) for money out). */
  private lineFromRow(r: Record<string, string>, again = false): Result {
    const date = readStatementDate(r["date"] ?? "", this.c.today), n = readStatementAmount(r["amount"] ?? "");
    if (!date) return { ok: false, why: "acl_why_date", id: null };
    if (n === null) return { ok: false, why: "acl_why_amount", id: null };
    return this.books.addBankLine({ date, amount: n, ref: r["ref"] ?? "", desc: r["desc"] ?? "", kind: r["kind"] ?? "other", again });
  }
  private saveBankLines(): void {
    const g = this.gridOf("bl"), keep: typeof g.rows = [], why: (string | null)[] = []; let saved = 0;
    this.keptAgain = [];
    for (const r of g.filled()) {
      const res = this.lineFromRow(r);
      if (res.ok) saved++; else if (res.why === "acl_why_duplicate_line") { this.keptAgain.push(r); } else { keep.push(r); why.push(res.why); }
    }
    g.rows = keep.length ? keep : [{ date: "", amount: "", kind: "transfer", ref: "", desc: "" }];
    this.blWhy = why;
    const first = why.find(Boolean);
    const dup = this.t("acl_why_duplicate_lines", { n: this.keptAgain.length });
    this.note = first ? { ok: false, text: this.t(first) } : this.keptAgain.length ? { ok: false, warn: true, text: saved ? `${this.t("acl_lines_saved", { n: saved })} ${dup}` : dup } : { ok: true, text: this.t("acl_lines_saved", { n: saved }) };
  }
  private buyAsset(): void {
    const f = this.f, cost = this.minor(f["amount"]), residual = this.minor(f["residual"] || "0"), years = Number.parseInt(f["years"] ?? "", 10), rate = f["method"] === "reducing_balance" ? parseAmount(f["rate"] ?? "", 2) : 0;
    const r = cost === null || residual === null || rate === null ? { ok: false, why: "acl_why_amount", id: null } : this.books.buyAsset({ date: f["date"] ?? "", name: f["name"] ?? "", cost, residual, years: Number.isNaN(years) ? 0 : years, method: f["method"] ?? "", rateBp: rate, way: (f["way"] ?? "bank") as Way, by: this.who });
    this.said(r, "acl_ok_saved");
    if (r.ok) { f["name"] = ""; f["amount"] = ""; f["residual"] = "0"; f["years"] = ""; f["rate"] = ""; }
  }
  /** Every typed or pasted new account at once; a row with a problem stays in the table with its reason beside it. */
  private saveAccounts(): void {
    const g = this.gridOf("na"), keep: typeof g.rows = [], why: (string | null)[] = []; let added = 0;
    for (const r of g.filled()) {
      const res = this.books.addAccount(r["name"] ?? "", r["parent"] ?? "");
      if (res.ok) added++; else { keep.push(r); why.push(res.why); }
    }
    g.rows = keep.length ? keep : [{ name: "", parent: "6000" }, { name: "", parent: "6000" }];
    this.naWhy = why;
    this.note = why.length ? { ok: false, text: this.t(why[0] ?? "acl_why_name") } : added ? { ok: true, text: added === 1 ? this.t("acl_ok_account") : this.t("acl_accounts_added", { n: added }) } : { ok: false, text: this.t("acl_why_name") };
  }
  private save(): void {
    if (this.kind === "account") { this.saveAccounts(); return; }
    const L = this.books, f = this.f, by = this.who, n = this.minor(f["amount"]), bp = this.taxBp(), way = (f["way"] ?? "cash") as Way;
    const money = (x: number | null): x is number => x !== null && x > 0;
    let r: Result;
    switch (this.kind) {
      case "sale": r = !money(n) || bp < 0 ? { ok: false, why: "acl_why_amount", id: null } : L.sale({ date: f["date"] ?? "", net: n, taxBp: bp, way, ref: f["ref"] ?? "", by, ...(way === "credit" ? { customer: f["customer"] ?? "", due: f["due"] ?? "" } : {}) }); break;
      case "received": r = !money(n) ? { ok: false, why: "acl_why_amount", id: null } : L.received({ date: f["date"] ?? "", amount: n, way, ref: f["ref"] ?? "", by, customer: f["customer"] ?? "" }); break;
      case "expense": r = !money(n) || bp < 0 ? { ok: false, why: "acl_why_amount", id: null } : L.expense({ date: f["date"] ?? "", account: f["account"] ?? "", net: n, taxBp: bp, way, ref: f["ref"] ?? "", by }); break;
      case "bill": r = !money(n) || bp < 0 ? { ok: false, why: "acl_why_amount", id: null } : L.enterBill({ date: f["date"] ?? "", due: f["due"] ?? "", supplier: f["supplier"] ?? "", account: f["account"] ?? "", net: n, taxBp: bp, by }); break;
      case "claim": r = !money(n) ? { ok: false, why: "acl_why_amount", id: null } : L.claim({ date: f["date"] ?? "", account: f["account"] ?? "", amount: n, what: f["what"] ?? "", by }); break;
      case "owner_in": r = !money(n) ? { ok: false, why: "acl_why_amount", id: null } : L.ownerIn({ date: f["date"] ?? "", amount: n, way, by }); break;
      case "drawings": r = !money(n) ? { ok: false, why: "acl_why_amount", id: null } : L.drawings({ date: f["date"] ?? "", amount: n, way, by }); break;
      case "payout": { const fee = this.minor(f["fee"] || "0"); r = !money(n) || fee === null ? { ok: false, why: "acl_why_amount", id: null } : L.payout({ date: f["date"] ?? "", amount: n, fee, by }); break; }
      default: {
        this.jlWhy = this.jlProblems();
        if (this.jlWhy.some(Boolean)) { r = { ok: false, why: this.jlWhy.find(Boolean) ?? "acl_why_amount", id: null }; break; }
        // One table may hold several journals: rows with the same journal number make one journal, each checked on its own.
        const groups = new Map<string, { lines: Line[]; parties: string[]; rows: number[]; date: string }>();
        this.jl.rows.forEach((l, i) => {
          const d = this.minor(l["debit"] || "0") ?? 0, c = this.minor(l["credit"] || "0") ?? 0;
          if (!d && !c) return;
          const key = this.kind === "journal" ? (l["jno"] ?? "").trim() || "1" : "1", g = groups.get(key) ?? { lines: [], parties: [], rows: [], date: "" };
          if (!g.date && (l["date"] ?? "").trim()) g.date = readStatementDate(l["date"] ?? "", this.c.today) ?? (l["date"] ?? "").trim();
          g.lines.push([l["account"] ?? "", d, c]); g.parties.push((l["party"] ?? "").trim()); g.rows.push(i); groups.set(key, g);
        });
        if (!groups.size) { r = { ok: false, why: "acl_why_two_lines", id: null }; break; }
        if (this.kind === "opening") { const g = [...groups.values()][0]!; r = L.prepareOpening({ date: f["date"] ?? "", lines: g.lines, by, parties: g.parties }); break; }
        let made = 0; const keep = new Set<number>(), why: (string | null)[] = this.jl.rows.map(() => null); let first: string | null = null;
        for (const [no, g] of groups) {
          const one = L.prepareJournal({ date: g.date || (f["date"] ?? ""), lines: g.lines, ref: [f["ref"] ?? "", groups.size > 1 ? no : ""].filter(Boolean).join(" "), by, parties: g.parties });
          if (one.ok) made++; else { first = first ?? one.why; g.rows.forEach((i) => { keep.add(i); why[i] = one.why; }); }
        }
        const rows = this.jl.rows.filter((_, i) => keep.has(i));
        this.jlWhy = why.filter((_, i) => keep.has(i));
        this.jl.rows = rows;
        r = first ? { ok: false, why: first, id: null } : { ok: true, why: null, id: String(made) };
        if (made > 1 && !first) { this.said(r, "acl_ok_waits"); this.note = { ok: true, text: this.t("acl_journals_waiting", { n: made }) }; this.clearForm(); return; }
        if (made && first) { this.note = { ok: false, text: `${this.t("acl_journals_waiting", { n: made })} ${this.t(first)}` }; return; }
      }
    }
    const waits = ["bill", "claim", "journal", "opening"].includes(this.kind);
    this.said(r, waits ? "acl_ok_waits" : "acl_ok_saved");
    if (r.ok) { const keep = { date: f["date"] ?? this.c.today, way: f["way"] ?? "cash", account: f["account"] ?? "6000", tax: f["tax"] ?? "0" }; this.clearForm(); Object.assign(this.f, keep); if (this.kind === "journal" || this.kind === "opening") { this.jl.rows = []; this.jlWhy = []; } }
  }
  /** Typing in a LynkAcc field; returns true when it was one. */
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:acc:")) return false;
    const rest = key.slice(7);
    if (rest === "who") { this.who = ACC_PEOPLE.some((p) => p.id === value) ? value : this.who; this.note = null; return true; }
    if (rest === "ledgerof") { this.ledgerOf = value; return true; }
    if (rest === "from") { this.from = value; this.f["from"] = value; return true; }
    if (rest === "to") { this.to = value; this.f["to"] = value; return true; }   // the box is drawn from f, so the typing stays after each redraw
    if (rest.startsWith("grid:")) { const g = rest.startsWith("grid:bl:") ? this.gridOf("bl") : rest.startsWith("grid:na:") ? this.gridOf("na") : this.gridOf("jl"); g.input(rest.slice(5), value); return true; }
    this.f[rest] = value;
    return true;
  }
  /** Accounts the page names (for the word packs): every chart account has its own words. */
  static accountCodes(): string[] { return Object.keys(ACL_CH); }
}
