/** LynkAcc's working screens (owner rule 2026-12-02): every page reads the business's own books (ts/src/acclive.ts LiveBooks), takes
 *  real entries through forms, applies the rules and shows what came out. Nothing on these pages is a typed figure. The books start
 *  empty, with a designed first step; "Load a sample business" enters a small business through the same actions so every sample
 *  figure is real output. Words live in web/office (prefixes of_ and acl_); amounts are read with enterprise.parseAmount, never as
 *  floats. Pages return HTML strings; the host binds data-act (of:acc:...) and data-in (of:acc:...). */
import { LiveBooks, ACC_PAY_WAYS, sampleBooks } from "./acclive.js";
import type { Person, Result, Way } from "./acclive.js";
import { BOOKS, CHART } from "./books.generated.js";
import { closeMissing } from "./books.js";
import type { Account, BooksRegister, Line } from "./books.js";
import { parseAmount } from "./enterprise.js";
import { noticeHtml } from "./errorbox.js";
import { saveBarHtml } from "./pagekit.js";

type Tf = (key: string, vars?: Record<string, string | number>) => string;
export interface AccCtx { t: Tf; money: (minor: number) => string; icon: (id: string) => string; chip: (s: "queued" | "sent" | "accepted" | "confirmed" | "failed") => string; today: string; taxBp: () => number }
export const ACC_PAGES = ["acc_overview", "acc_record", "acc_bills", "acc_claims", "acc_bank", "acc_journal", "acc_reports", "acc_close"] as const;
export const ACC_KINDS = ["sale", "received", "expense", "bill", "claim", "owner_in", "payout", "journal", "account"] as const;
type Kind = typeof ACC_KINDS[number];
/** The sample team: three people so a second person can always approve. */
export const ACC_PEOPLE: readonly (Person & { name: string })[] = [
  { id: "u-owner", role: "owner", name: "of_role_owner" }, { id: "u-jean", role: "manager", name: "of_sample_staff_2" }, { id: "u-amina", role: "staff", name: "of_sample_staff_1" }];
const aclEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ACL_CH = CHART as Record<string, Account>;

export class AccView {
  books = new LiveBooks(ACC_PEOPLE); sampleOn = false; closed: string[] = []; who = "u-owner"; kind: Kind = "sale"; note: { ok: boolean; text: string } | null = null; ledgerOf = "1020";
  f: Record<string, string> = {}; jl: { account: string; debit: string; credit: string }[] = [{ account: "6000", debit: "", credit: "" }, { account: "1000", debit: "", credit: "" }];
  constructor(private c: AccCtx) { this.clearForm(); }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private clearForm(): void { this.f = { date: this.c.today, amount: "", tax: String(this.c.taxBp() / 100), way: "cash", account: "6000", supplier: "", due: this.c.today, ref: "", what: "", fee: "", name: "", parent: "6000" }; }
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
      const what = s.key === "acl_t_refused" ? this.t(String(s.vars["why"] || "acl_why_state")) : this.t(s.key, { ...s.vars, amount: typeof s.vars["amount"] === "number" ? this.c.money(s.vars["amount"]) : String(s.vars["amount"] ?? ""), way: s.vars["way"] ? this.t(`acl_way_${s.vars["way"]}`) : "" });
      return `<li>${this.c.chip(s.ok ? "confirmed" : "failed")}<span>${aclEsc(what)}</span>${s.entry ? `<button class="link" data-act="of:acc:ledgerof:${aclEsc(s.entry)}">${aclEsc(this.t("acl_entry_no", { n: this.books.noOf(s.entry) }))}</button>` : ""}</li>`;
    };
    return `<h2>${aclEsc(this.t("acl_trail"))}</h2><ul class="rows acl-trail">${steps.map(line).join("")}</ul>`;
  }
  private head(page: string): string {
    const sample = this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${aclEsc(this.t("of_sample_note"))}</span><button class="link" data-act="of:acc:fresh">${aclEsc(this.t("acl_start_fresh"))}</button></p>` : "";
    return `<h1>${aclEsc(this.t(`of_page_${page}`))}</h1>${sample}${this.people()}${this.noteHtml()}`;
  }

  draw(page: string): string {
    switch (page) {
      case "acc_overview": return this.overview();
      case "acc_record": return this.record();
      case "acc_bills": return this.bills();
      case "acc_claims": return this.claims();
      case "acc_bank": return this.bank();
      case "acc_journal": return this.journal();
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
      <h2>${aclEsc(this.t("of_profit_loss"))}</h2>${this.table([["of_income", r.income], ["of_fig_cost_of_sales", r.cost_of_sales], ["of_gross", r.gross, true], ["of_fig_expenses", r.expenses], ["of_profit", r.profit, true]])}
      <p class="note">${this.c.chip(r.balanced ? "confirmed" : "failed")} ${aclEsc(this.t(r.balanced ? "of_balanced" : "of_not_balanced"))}</p>${this.trail()}`;
  }
  private record(): string {
    const k = this.kind, kinds = ACC_KINDS.map((x) => `<button class="pk-chip" aria-pressed="${x === k}" data-act="of:acc:kind:${x}">${aclEsc(this.t(`acl_k_${x}`))}</button>`).join("");
    const tax = this.field("aclTax", "tax", "acl_f_tax", "decimal", "of_hint_percent");
    const date = this.field("aclDate", "date", "acl_f_date", "numeric", "of_hint_date"), ref = this.field("aclRef", "ref", "acl_f_ref", "text", "of_hint_invoice");
    const amount = (label = "acl_f_amount"): string => this.field("aclAmount", "amount", label, "decimal", "of_hint_price");
    const acct = (types: readonly string[]): string => `<label class="of-field" for="aclAccount"><span>${aclEsc(this.t("acl_f_account"))}</span>${this.acctOptions(this.f["account"] ?? "6000", types, "account", "aclAccount")}</label>`;
    let body = "";
    if (k === "sale") body = date + amount() + tax + this.select("aclWay", "way", "acl_f_way", this.ways(true)) + ref;
    else if (k === "received") body = date + amount("acl_f_amount_plain") + this.select("aclWay", "way", "acl_f_way", this.ways(false)) + ref;
    else if (k === "expense") body = date + acct(["expense"]) + amount() + tax + this.select("aclWay", "way", "acl_f_way", this.ways(false)) + ref;
    else if (k === "bill") body = this.field("aclSupplier", "supplier", "acl_f_supplier", "text", "of_hint_supplier") + date + this.field("aclDue", "due", "acl_f_due", "numeric", "of_hint_date") + acct(["expense", "asset"]) + amount() + tax;
    else if (k === "claim") body = date + acct(["expense"]) + amount("acl_f_amount_plain") + this.field("aclWhat", "what", "acl_f_what", "text", "of_hint_reason");
    else if (k === "owner_in") body = date + amount("acl_f_amount_plain") + this.select("aclWay", "way", "acl_f_way", this.ways(false));
    else if (k === "payout") body = date + amount("acl_f_amount_plain") + this.field("aclFee", "fee", "acl_f_fee", "decimal", "of_hint_price");
    else if (k === "account") body = this.field("aclName", "name", "acl_f_name", "text", "of_hint_item") + `<label class="of-field" for="aclParent"><span>${aclEsc(this.t("acl_f_parent"))}</span>${this.acctOptions(this.f["parent"] ?? "6000", ["asset", "liability", "equity", "income", "expense"], "parent", "aclParent")}</label>`;
    else body = date + this.field("aclRef", "ref", "acl_f_ref", "text", "of_hint_reason") + this.journalLines();
    const waits = ["bill", "claim", "journal"].includes(k);
    return `${this.head("acc_record")}<div class="pk-chips" role="group" aria-label="${aclEsc(this.t("acl_kind"))}">${kinds}</div><div class="acl-form">${body}</div>
      ${waits ? `<p class="note">${aclEsc(this.t("acl_needs_second"))}</p>` : ""}${saveBarHtml({ label: this.t("acl_save"), act: "of:acc:save" })}${this.trail(4)}`;
  }
  private journalLines(): string {
    const rows = this.jl.map((l, i) => `<div class="acl-jl">${`<label class="of-field" for="aclJa${i}"><span>${aclEsc(this.t("acl_f_account"))}</span>${this.acctOptions(l.account, ["asset", "liability", "equity", "income", "expense"], `jl:${i}:account`, `aclJa${i}`)}</label>`}
      <label class="of-field" for="aclJd${i}"><span>${aclEsc(this.t("acl_f_debit"))}</span><input id="aclJd${i}" data-in="of:acc:jl:${i}:debit" inputmode="decimal" autocomplete="off" value="${aclEsc(l.debit)}" placeholder="${aclEsc(this.t("of_hint_price"))}"></label>
      <label class="of-field" for="aclJc${i}"><span>${aclEsc(this.t("acl_f_credit"))}</span><input id="aclJc${i}" data-in="of:acc:jl:${i}:credit" inputmode="decimal" autocomplete="off" value="${aclEsc(l.credit)}" placeholder="${aclEsc(this.t("of_hint_price"))}"></label></div>`).join("");
    return `${rows}<div class="acl-acts"><button class="secondary" data-act="of:acc:addline">${aclEsc(this.t("of_add_a_line"))}</button></div>`;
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
  private bank(): string {
    const s = this.books.suggestions(), byId = (id: string) => this.books.bank.find((l) => l.id === id)!;
    const pairs = s.pairs.map(([l, e]) => `<li><span class="of-num">${aclEsc(this.c.money(byId(l).amount))}</span><span>${aclEsc(byId(l).date)}</span><span class="of-tag">${aclEsc(this.t("of_suggestion"))}</span><span>${aclEsc(this.t("acl_entry_no", { n: this.books.noOf(e) }))}</span><button class="primary" data-act="of:acc:match:${l}:${e}">${aclEsc(this.t("of_confirm_match"))}</button></li>`).join("");
    const left = s.unmatched.map((id) => { const l = byId(id); return `<li><span class="of-num">${aclEsc(this.c.money(l.amount))}</span><span>${aclEsc(l.date)}</span><label class="of-field" for="aclBa${id}"><span>${aclEsc(this.t("acl_record_as"))}</span>${this.acctOptions(this.f[`ba_${id}`] ?? (l.amount < 0 ? "6100" : "4200"), ["income", "expense", "liability", "equity", "asset"], `ba_${id}`, `aclBa${id}`)}</label><button class="secondary" data-act="of:acc:frombank:${id}">${aclEsc(this.t("acl_save"))}</button></li>`; }).join("");
    const done = this.books.bank.filter((l) => l.matched).length;
    return `${this.head("acc_bank")}<p class="note">${aclEsc(this.t("of_bank_from_file"))}</p>
      <h2>${aclEsc(this.t("acl_add_bank_line"))}</h2><div class="acl-form">${this.field("aclBd", "bdate", "acl_f_date", "numeric", "of_hint_date")}${this.field("aclBm", "bamount", "acl_money_in_out", "decimal", "of_hint_price")}${this.field("aclBr", "bref", "acl_f_ref", "text", "of_hint_invoice")}</div>
      <div class="acl-acts"><button class="secondary" data-act="of:acc:bankline">${aclEsc(this.t("acl_add_bank_line"))}</button></div>
      <h2>${aclEsc(this.t("of_matches"))}</h2>${pairs ? `<ul class="rows">${pairs}</ul>` : `<p class="note">${aclEsc(this.t("of_nothing_to_match"))}</p>`}
      ${left ? `<h2>${aclEsc(this.t("of_unmatched"))}</h2><ul class="rows">${left}</ul>` : ""}<p class="note">${aclEsc(this.t("acl_matched_count", { n: done }))}</p>`;
  }
  private journal(): string {
    const pend = this.books.pending.map((p) => `<li><span>${aclEsc(this.t(`acl_pk_${p.kind}`))}</span><span>${aclEsc(p.kind === "reversal" ? this.t("acl_entry_no", { n: this.books.noOf(p.ref) }) : p.ref || p.date)}</span>${p.by === this.who ? `<span class="of-why">${aclEsc(this.t("acl_why_own"))}</span>` : `<button class="primary" data-act="of:acc:approve:${p.id}">${aclEsc(this.t("of_do_approve"))}</button><button class="secondary" data-act="of:acc:reject:${p.id}">${aclEsc(this.t("acl_reject"))}</button>`}</li>`).join("");
    const rows = this.books.entries.slice().reverse().map((e) => {
      const total = e.lines.reduce((s, [, d]) => s + d, 0);
      return `<tr><td>${aclEsc(e.no)}</td><td>${aclEsc(e.date)}</td><td>${aclEsc(this.t(`acl_e_${e.kind}`))}${e.ref ? ` · ${aclEsc(e.ref)}` : ""}</td><td class="of-num">${aclEsc(this.c.money(total))}</td><td>${e.reversedBy || e.reverses ? aclEsc(this.t("acl_reversed")) : `<button class="link" data-act="of:acc:reverse:${e.id}">${aclEsc(this.t("acl_reverse"))}</button>`}</td></tr>`;
    }).join("");
    const led = this.books.ledger(this.ledgerOf).map((x) => `<tr><td>${aclEsc(x.date)}</td><td>${aclEsc(this.books.noOf(x.id))}</td><td>${aclEsc(this.t(`acl_e_${x.kind}`))}</td><td class="of-num">${aclEsc(this.c.money(x.amount))}</td><td class="of-num">${aclEsc(this.c.money(x.balance))}</td></tr>`).join("");
    return `${this.head("acc_journal")}${pend ? `<h2>${aclEsc(this.t("acl_pending"))}</h2><ul class="rows">${pend}</ul>` : ""}
      <h2>${aclEsc(this.t("acl_entries"))}</h2>${rows ? `<table class="of-table"><thead><tr><th>${aclEsc(this.t("of_col_record"))}</th><th>${aclEsc(this.t("of_col_date"))}</th><th>${aclEsc(this.t("of_col_what"))}</th><th class="of-num">${aclEsc(this.t("of_col_amount"))}</th><th>${aclEsc(this.t("of_col_action"))}</th></tr></thead><tbody>${rows}</tbody></table>` : this.empty()}
      <h2>${aclEsc(this.t("acl_ledger"))}</h2><label class="of-field" for="aclLedger"><span>${aclEsc(this.t("acl_f_account"))}</span>${this.acctOptions(this.ledgerOf, ["asset", "liability", "equity", "income", "expense"], "ledgerof", "aclLedger")}</label>
      ${led ? `<table class="of-table"><thead><tr><th>${aclEsc(this.t("of_col_date"))}</th><th>${aclEsc(this.t("of_col_record"))}</th><th>${aclEsc(this.t("of_col_what"))}</th><th class="of-num">${aclEsc(this.t("of_col_amount"))}</th><th class="of-num">${aclEsc(this.t("acl_running"))}</th></tr></thead><tbody>${led}</tbody></table>` : `<p class="note">${aclEsc(this.t("acl_no_moves"))}</p>`}`;
  }
  private reports(): string {
    const r = this.books.report(), tb = this.books.tb();
    const tbRows = Object.keys(tb).sort().filter((k) => tb[k]).map((k) => `<tr><td>${aclEsc(`${k} ${this.acctName(k)}`)}</td><td class="of-num">${aclEsc(this.c.money(tb[k]!))}</td></tr>`).join("");
    const csv = (s: string): string => `data:text/csv;charset=utf-8,${encodeURIComponent(s)}`;
    return `${this.head("acc_reports")}<h2>${aclEsc(this.t("of_profit_loss"))}</h2>${this.table([["of_income", r.income], ["of_fig_cost_of_sales", r.cost_of_sales], ["of_gross", r.gross, true], ["of_fig_expenses", r.expenses], ["of_profit", r.profit, true]])}
      <h2>${aclEsc(this.t("of_balance_sheet"))}</h2>${this.table([["of_assets", r.assets, true], ["of_liabilities", r.liabilities], ["of_equity_with_profit", r.equity_with_profit]])}
      <p class="note">${this.c.chip(r.balanced ? "confirmed" : "failed")} ${aclEsc(this.t(r.balanced ? "of_balanced" : "of_not_balanced"))}</p>
      <h2>${aclEsc(this.t("acl_tb"))}</h2>${tbRows ? `<table class="of-table"><tbody>${tbRows}</tbody></table>` : `<p class="note">${aclEsc(this.t("acl_no_moves"))}</p>`}
      <h2>${aclEsc(this.t("acl_tax_due"))}</h2>${this.table([["acl_tax_charged", this.books.balance("2100")], ["acl_tax_reclaim", this.books.balance("1400")], ["acl_tax_due", this.books.summary().tax_due, true]])}
      <div class="acl-acts"><a class="button secondary" download="journal.csv" href="${csv(this.books.journalCsv())}">${aclEsc(this.t("acl_download_journal"))}</a><a class="button secondary" download="trial-balance.csv" href="${csv(this.books.tbCsv())}">${aclEsc(this.t("acl_download_tb"))}</a></div>`;
  }
  private close(): string {
    const B = BOOKS as unknown as BooksRegister, s = this.books.summary();
    const auto: Record<string, boolean> = { bank_matched: this.books.bank.length > 0 && s.bank_unmatched === 0, bills_entered: !this.books.bills.some((b) => b.state === "awaiting_approval") && this.books.bills.length > 0 };
    const done = B.closing.checklist.filter((c) => auto[c] || this.closed.includes(c)), missing = closeMissing(B, done);
    const items = B.closing.checklist.map((c) => `<li><label class="of-check"><input type="checkbox" data-act="of:acc:closed:${c}"${done.includes(c) ? " checked" : ""}${c in auto ? " disabled" : ""}><span>${aclEsc(this.t(`of_close_${c}`))}</span></label></li>`).join("");
    return `${this.head("acc_close")}<p class="note">${aclEsc(this.t("of_lock_rule"))}</p><ul class="rows">${items}</ul>
      <p class="note">${aclEsc(missing.length ? this.t("of_still_missing", { n: missing.length }) : this.t("of_ready_to_close"))}</p>
      <p>${aclEsc(this.t("acl_lock_now", { date: this.books.lock ?? this.t("acl_none") }))}</p>
      <div class="acl-form">${this.field("aclLock", "lock", "of_lock_date", "numeric", "of_hint_date")}</div>${saveBarHtml({ label: this.t("acl_ask_lock"), act: "of:acc:lock", disabled: missing.length > 0 })}
      ${this.books.pending.some((p) => p.kind === "lock_date_change") ? `<p class="note">${this.c.chip("queued")} ${aclEsc(this.t("acl_needs_second"))}</p>` : ""}${this.trail(4)}`;
  }

  /** A press on an of:acc: control; returns true when it was one. */
  act(a: string): boolean {
    if (!a.startsWith("of:acc:")) return false;
    const [, , k = "", v = "", w = ""] = a.split(":"), L = this.books, who = this.who, today = this.c.today;
    if (k === "sample") { this.books = sampleBooks(ACC_PEOPLE, this.c.taxBp()); this.sampleOn = true; this.note = null; }
    else if (k === "fresh") { this.books = new LiveBooks(ACC_PEOPLE); this.sampleOn = false; this.note = null; }
    else if (k === "kind") { this.kind = (ACC_KINDS as readonly string[]).includes(v) ? v as Kind : "sale"; this.note = null; }
    else if (k === "new") { this.kind = (ACC_KINDS as readonly string[]).includes(v) ? v as Kind : "sale"; this.note = null; this.jump = "acc_record"; }
    else if (k === "addline") this.jl.push({ account: "6000", debit: "", credit: "" });
    else if (k === "save") this.save();
    else if (k === "approvebill") this.said(L.approveBill(v, who), "acl_ok_approved");
    else if (k === "paybill") this.said(L.payBill(v, { date: today, way: "bank", by: who }), "acl_ok_paid");
    else if (k === "approveclaim") this.said(L.approveClaim(v, who), "acl_ok_approved");
    else if (k === "repay") this.said(L.repayClaim(v, { date: today, way: "bank", by: who }), "acl_ok_paid");
    else if (k === "approve") this.said(L.approvePending(v, who), "acl_ok_approved");
    else if (k === "reject") this.said(L.rejectPending(v, who), "acl_ok_rejected");
    else if (k === "reverse") this.said(L.prepareReversal(v, { date: today, by: who }), "acl_ok_waits");
    else if (k === "match") this.said(L.confirmMatch(v, w), "acl_ok_matched");
    else if (k === "frombank") { const line = L.bank.find((l) => l.id === v); this.said(L.recordFromBank(v, { account: this.f[`ba_${v}`] ?? ((line?.amount ?? 0) < 0 ? "6100" : "4200"), by: who }), "acl_ok_saved"); }
    else if (k === "bankline") { const n = parseAmount(this.f["bamount"] ?? "", 2); this.said(n === null ? { ok: false, why: "acl_why_amount", id: null } : L.addBankLine({ date: this.f["bdate"] || today, amount: n, ref: this.f["bref"] ?? "" }), "acl_ok_saved"); if (this.note?.ok) { this.f["bamount"] = ""; this.f["bref"] = ""; } }
    else if (k === "closed") this.closed = this.closed.includes(v) ? this.closed.filter((x) => x !== v) : [...this.closed, v];
    else if (k === "lock") this.said(L.prepareLock(this.f["lock"] ?? "", who), "acl_ok_waits");
    else if (k === "ledgerof") { const e = L.entries.find((x) => x.id === v); if (e) this.ledgerOf = e.lines[0]![0]; }
    return true;
  }
  /** A page this view asks the host to open next (a New button opens Record with its kind chosen); read once with takeJump. */
  jump: string | null = null;
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  private save(): void {
    const L = this.books, f = this.f, by = this.who, n = this.minor(f["amount"]), bp = this.taxBp(), way = (f["way"] ?? "cash") as Way;
    const money = (x: number | null): x is number => x !== null && x > 0;
    let r: Result;
    switch (this.kind) {
      case "sale": r = !money(n) || bp < 0 ? { ok: false, why: "acl_why_amount", id: null } : L.sale({ date: f["date"] ?? "", net: n, taxBp: bp, way, ref: f["ref"] ?? "", by }); break;
      case "received": r = !money(n) ? { ok: false, why: "acl_why_amount", id: null } : L.received({ date: f["date"] ?? "", amount: n, way, ref: f["ref"] ?? "", by }); break;
      case "expense": r = !money(n) || bp < 0 ? { ok: false, why: "acl_why_amount", id: null } : L.expense({ date: f["date"] ?? "", account: f["account"] ?? "", net: n, taxBp: bp, way, ref: f["ref"] ?? "", by }); break;
      case "bill": r = !money(n) || bp < 0 ? { ok: false, why: "acl_why_amount", id: null } : L.enterBill({ date: f["date"] ?? "", due: f["due"] ?? "", supplier: f["supplier"] ?? "", account: f["account"] ?? "", net: n, taxBp: bp, by }); break;
      case "claim": r = !money(n) ? { ok: false, why: "acl_why_amount", id: null } : L.claim({ date: f["date"] ?? "", account: f["account"] ?? "", amount: n, what: f["what"] ?? "", by }); break;
      case "owner_in": r = !money(n) ? { ok: false, why: "acl_why_amount", id: null } : L.ownerIn({ date: f["date"] ?? "", amount: n, way, by }); break;
      case "payout": { const fee = this.minor(f["fee"] || "0"); r = !money(n) || fee === null ? { ok: false, why: "acl_why_amount", id: null } : L.payout({ date: f["date"] ?? "", amount: n, fee, by }); break; }
      case "account": r = L.addAccount(f["name"] ?? "", f["parent"] ?? ""); break;
      default: {
        const lines: Line[] = []; let bad = false;
        for (const l of this.jl) { const d = this.minor(l.debit || "0"), c = this.minor(l.credit || "0"); if (d === null || c === null) bad = true; else if (d || c) lines.push([l.account, d, c]); }
        r = bad ? { ok: false, why: "acl_why_amount", id: null } : L.prepareJournal({ date: f["date"] ?? "", lines, ref: f["ref"] ?? "", by });
      }
    }
    const waits = ["bill", "claim", "journal"].includes(this.kind);
    this.said(r, waits ? "acl_ok_waits" : this.kind === "account" ? "acl_ok_account" : "acl_ok_saved");
    if (r.ok) { const keep = { date: f["date"] ?? this.c.today, way: f["way"] ?? "cash", account: f["account"] ?? "6000", tax: f["tax"] ?? "0" }; this.clearForm(); Object.assign(this.f, keep); if (this.kind === "journal") this.jl = [{ account: "6000", debit: "", credit: "" }, { account: "1000", debit: "", credit: "" }]; }
  }
  /** Typing in a LynkAcc field; returns true when it was one. */
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:acc:")) return false;
    const rest = key.slice(7);
    if (rest === "who") { this.who = ACC_PEOPLE.some((p) => p.id === value) ? value : this.who; this.note = null; return true; }
    if (rest === "ledgerof") { this.ledgerOf = value; return true; }
    const jl = /^jl:(\d+):(account|debit|credit)$/.exec(rest);
    if (jl) { const row = this.jl[Number(jl[1])]; if (row) row[jl[2] as "account"] = value; return true; }
    this.f[rest] = value;
    return true;
  }
  /** Accounts the page names (for the word packs): every chart account has its own words. */
  static accountCodes(): string[] { return Object.keys(ACL_CH); }
}
