/** Order to cash on screen (enterprise step 3, task ERP-03): LynkInv's Sales orders page (quotes, orders, credit holds, stock held,
 *  deliveries, invoices, returns and the one trail), its Credit and terms page, and LynkAcc's Tax codes page. Every figure comes from
 *  the working engines (ts/src/saleslive.ts, ts/src/stocklive.ts, ts/src/taxlive.ts and LynkAcc's books); the pages start empty with
 *  a first step, and "Load a sample" enters invented customers and items through the same actions, labelled Sample. Words live in
 *  web/office (prefixes so_, tx_ and of_). Pages return HTML; the host binds data-act (of:so:...) and data-in (of:so:...). */
import { LiveSales } from "./saleslive.js";
import type { Order, Quote } from "./saleslive.js";
import { LiveStock } from "./stocklive.js";
import { TaxBook } from "./taxlive.js";
import type { LiveBooks } from "./acclive.js";
import { ACC_PEOPLE } from "./accview.js";
import { O2C } from "./o2c.generated.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { outputsHtml, deliverOutput, OUTPUT_KINDS } from "./outputs.js";
import type { OutDoc, OutputKind } from "./outputs.js";

type Tf = (key: string, vars?: Record<string, string | number>) => string;
export interface SalesCtx { t: Tf; money: (minor: number) => string; icon: (id: string) => string; today: string; books: () => LiveBooks; country?: () => string }
export const SALES_PAGES = ["so_orders", "so_credit", "acc_taxcodes"] as const;
const soEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const soFrac = (n: number, per: number, digits: number): string => { const w = Math.trunc(n / per), f = Math.abs(n % per); return f === 0 ? String(w) : `${n < 0 && w === 0 ? "-" : ""}${w}.${String(f).padStart(digits, "0").replace(/0+$/, "")}`; };
const soQtyText = (q: number): string => soFrac(q, 1000, 3);
const soPct = (bp: number): string => soFrac(bp, 100, 2);

export class SalesView {
  stock = new LiveStock(); tax = new TaxBook(); sales: LiveSales; who = "u-owner"; sampleOn = false;
  note: { ok: boolean; text: string } | null = null; open = ""; releaseWhy = ""; orderDisc = "";
  ql = new DataGrid("ql", [], 0); pg = new DataGrid("pg", [], 0); tg = new DataGrid("tg", [], 0);
  qCustomer = ""; ret = { line: "0", qty: "1", condition: "good", reason: "not_needed" };
  constructor(private c: SalesCtx) { this.sales = new LiveSales(ACC_PEOPLE, c.books(), this.stock, this.tax, () => this.c.today); }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private money = (n: number): string => this.c.money(n);

  // ---- parts -----------------------------------------------------------------------------------------------------------------
  private people(): string {
    return `<label class="of-field acl-who" for="soWho"><span>${soEsc(this.t("acl_working_as"))}</span><select id="soWho" data-in="of:so:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${soEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
  }
  private noteHtml(): string {
    if (!this.note) return "";
    return this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") });
  }
  private sampleLine(): string { return this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${soEsc(this.t("so_sample_on"))}</span></p>` : ""; }
  private top(page: string): string { return `<h1>${soEsc(this.t(`of_page_${page}`))}</h1>${this.sampleLine()}${this.people()}${this.noteHtml()}`; }
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:so:${soEsc(act)}">${soEsc(this.t(word))}</button>`; }
  private said(r: { ok: boolean; why?: string }, okWord: string, vars: Record<string, string | number> = {}): void { this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(r.why ?? "so_why_state") }; }
  private table(head: string[], rows: string[][]): string {
    return `<div class="dg-wrap"><table class="of-table"><thead><tr>${head.map((h) => `<th>${soEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${soEsc(this.t(head[i]!))}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }

  draw(page: string): string {
    switch (page) {
      case "so_orders": return this.orders();
      case "so_credit": return this.credit();
      case "acc_taxcodes": return this.taxCodes();
      default: return "";
    }
  }

  // ---- Sales orders ----------------------------------------------------------------------------------------------------------
  private qlCols(): GridCol[] {
    const skus = this.sales.prices.map((p) => [p.sku, `${p.sku} ${this.stock.items.find((i) => i.sku === p.sku)?.name ?? ""}`] as [string, string]);
    return [{ key: "sku", label: "so_f_item", kind: "choice", options: skus }, { key: "qty", label: "so_f_qty", kind: "amount", hint: "of_hint_qty" }, { key: "disc", label: "so_f_disc", kind: "amount", hint: "of_hint_percent" }];
  }
  private grid(id: "ql" | "pg" | "tg", cols: GridCol[], fill: Record<string, string> = {}): DataGrid {
    const old = this[id], g = new DataGrid(id, cols, 0, fill);
    g.rows = old.rows.length ? old.rows : [Object.fromEntries(cols.map((c) => [c.key, fill[c.key] ?? (c.kind === "choice" ? c.options?.[0]?.[0] ?? "" : "")]))];
    (g as unknown as { pasted: string }).pasted = (old as unknown as { pasted: string }).pasted ?? "";
    this[id] = g; return g;
  }
  private quoteActs(q: Quote): string {
    const a: string[] = [];
    if (q.state === "draft") a.push(this.btn(`submit:${q.no}`, "so_submit"));
    if (q.state === "in_review") a.push(this.btn(`approve:${q.no}`, "so_approve"));
    if (q.state === "approved") a.push(this.btn(`issue:${q.no}`, "so_issue"));
    if (q.state === "issued" || q.state === "viewed") a.push(this.btn(`accept:${q.no}`, "so_accepted"), this.btn(`reject:${q.no}`, "so_rejected", "link"));
    if (q.state === "accepted") a.push(this.btn(`convert:${q.no}`, "so_make_order", "primary"));
    a.push(this.btn(`trail:${q.no}`, "so_trail", "link"));
    return `<span class="acl-acts">${a.join("")}</span>`;
  }
  private orderActs(o: Order): string {
    const a: string[] = [];
    if (o.state === "credit_hold") a.push(this.btn(`releaseopen:${o.no}`, "so_release"));
    if (["confirmed", "released", "partly_delivered", "delivered", "partly_invoiced"].includes(o.state) && o.lines.some((l) => (this.stock.holds.find((h) => h.id === l.holdId)?.held ?? 0) > 0)) a.push(this.btn(`deliver:${o.no}`, "so_deliver"));
    if (o.lines.some((l) => l.delivered > l.invoiced)) a.push(this.btn(`invoice:${o.no}`, "so_invoice", "primary"));
    if (o.lines.every((l) => l.delivered === 0) && o.state !== "cancelled") a.push(this.btn(`cancel:${o.no}`, "so_cancel", "link"));
    a.push(this.btn(`trail:${o.no}`, "so_trail", "link"));
    return `<span class="acl-acts">${a.join("")}</span>`;
  }
  private orders(): string {
    const S = this.sales;
    if (!S.prices.length) {
      return `${this.top("so_orders")}<div class="of-empty"><p>${soEsc(this.t("so_empty"))}</p><p class="note">${soEsc(this.t("so_first"))}</p>
        <div class="acl-acts">${this.btn("sample", "so_load_sample", "primary")}${this.btn("go:acc_taxcodes", "so_set_tax")}${this.btn("go:so_credit", "so_set_customers")}</div></div>`;
    }
    const customers = S.profiles.map((p) => p.name);
    if (!this.qCustomer || !customers.includes(this.qCustomer)) this.qCustomer = customers[0] ?? "";
    const form = `<section class="of-form" aria-label="${soEsc(this.t("so_new_quote"))}"><h2>${soEsc(this.t("so_new_quote"))}</h2>
      <label class="of-field" for="soCust"><span>${soEsc(this.t("so_f_customer"))}</span><select id="soCust" data-in="of:so:qcustomer">${customers.map((n) => `<option value="${soEsc(n)}"${n === this.qCustomer ? " selected" : ""}>${soEsc(n)}</option>`).join("")}</select></label>
      ${this.grid("ql", this.qlCols()).html(this.c.t, soEsc, "of:so:grid")}
      <label class="of-field" for="soOrderDisc"><span>${soEsc(this.t("so_f_order_disc"))}</span><input id="soOrderDisc" data-in="of:so:orderdisc" inputmode="decimal" autocomplete="off" value="${soEsc(this.orderDisc)}" placeholder="${soEsc(this.t("of_grid_eg", { x: this.t("of_hint_percent") }))}"></label>
      <p class="note">${soEsc(this.t("so_disc_rule"))}</p><div class="acl-acts">${this.btn("savequote", "so_save_quote", "primary")}</div></section>`;
    const quotes = S.quotes.slice().reverse().map((q) => [soEsc(q.no), soEsc(q.customer), soEsc(this.money(S.quoteNet(q))), soEsc(soPct(S.deepest(q))), soEsc(this.t(`so_q_${q.state}`)) + (q.state === "in_review" ? ` · ${soEsc(this.t("so_approvals", { n: q.approvals.length, of: S.needs(q) }))}` : ""), this.quoteActs(q)]);
    const orders = S.orders.slice().reverse().map((o) => [soEsc(o.no), soEsc(o.customer), soEsc(this.t(`so_o_${o.state}`)) + (o.holdWhy.length && o.state === "credit_hold" ? ` · ${soEsc(o.holdWhy.map((h) => this.t(`so_hold_${h}`)).join(", "))}` : ""), soEsc(String(soQtyText(S.backorders(o)))), this.orderActs(o)]);
    const invoices = S.invoices.slice().reverse().map((iv) => { const it = this.c.books().findItem("1100", S.profile(iv.customer)?.payer ?? iv.customer, iv.no); return [soEsc(iv.no), soEsc(iv.customer), soEsc(this.money(iv.total)), soEsc(iv.due), soEsc(this.money(it?.open ?? 0)), `<span class="acl-acts">${this.btn(`retopen:${iv.no}`, "so_return", "link")}${this.btn(`trail:${iv.no}`, "so_trail", "link")}</span>`]; });
    const release = this.open.startsWith("release:") ? `<section class="of-form"><h2>${soEsc(this.t("so_release_title", { no: this.open.slice(8) }))}</h2><label class="of-field" for="soRelWhy"><span>${soEsc(this.t("so_f_reason"))}</span><input id="soRelWhy" data-in="of:so:releasewhy" autocomplete="off" value="${soEsc(this.releaseWhy)}" placeholder="${soEsc(this.t("of_grid_eg", { x: this.t("so_hint_release") }))}"></label><p class="note">${soEsc(this.t("so_release_rule"))}</p><div class="acl-acts">${this.btn(`release:${this.open.slice(8)}`, "so_release", "primary")}${this.btn("close", "crl_cancel")}</div></section>` : "";
    const retForm = this.open.startsWith("return:") ? this.returnForm(this.open.slice(7)) : "";
    const trail = this.open.startsWith("trail:") ? this.trailHtml(this.open.slice(6)) : "";
    return `${this.top("so_orders")}${release}${retForm}${trail}${form}
      <h2>${soEsc(this.t("so_quotes"))}</h2>${quotes.length ? this.table(["so_col_no", "so_f_customer", "of_net", "so_f_disc", "of_col_state", "of_col_action"], quotes) : `<p class="note">${soEsc(this.t("so_none"))}</p>`}
      <h2>${soEsc(this.t("so_orders_h"))}</h2>${orders.length ? this.table(["so_col_no", "so_f_customer", "of_col_state", "so_col_backorder", "of_col_action"], orders) : `<p class="note">${soEsc(this.t("so_none"))}</p>`}
      <h2>${soEsc(this.t("so_invoices_h"))}</h2>${invoices.length ? `${this.table(["so_col_no", "so_f_customer", "of_total", "acl_f_due", "so_col_open", "of_col_action"], invoices)}${outputsHtml((k) => this.t(k), soEsc, "of:so:out:so_orders")}` : `<p class="note">${soEsc(this.t("so_none"))}</p>`}`;
  }
  private returnForm(invNo: string): string {
    const iv = this.sales.inv(invNo);
    if (!iv) return "";
    const lineOpts = iv.lines.map((l) => [String(l.line), `${l.sku} · ${soQtyText(l.qty - this.sales.returnedQty(invNo, l.line))}`] as [string, string]);
    const sel = (id: string, key: string, label: string, opts: [string, string][], v: string): string => `<label class="of-field" for="${id}"><span>${soEsc(this.t(label))}</span><select id="${id}" data-in="of:so:ret:${key}">${opts.map(([a, b]) => `<option value="${soEsc(a)}"${a === v ? " selected" : ""}>${soEsc(b)}</option>`).join("")}</select></label>`;
    return `<section class="of-form"><h2>${soEsc(this.t("so_return_title", { no: invNo }))}</h2>
      ${sel("soRetLine", "line", "so_f_item", lineOpts, this.ret.line)}
      <label class="of-field" for="soRetQty"><span>${soEsc(this.t("so_f_qty"))}</span><input id="soRetQty" data-in="of:so:ret:qty" inputmode="decimal" autocomplete="off" value="${soEsc(this.ret.qty)}" placeholder="${soEsc(this.t("of_grid_eg", { x: this.t("of_hint_qty") }))}"></label>
      ${sel("soRetCond", "condition", "so_f_condition", O2C.stock.conditions.map((c) => [c, this.t(`so_cond_${c}`)] as [string, string]), this.ret.condition)}
      ${sel("soRetWhy", "reason", "so_f_reason", O2C.returns.reasons.map((r) => [r, this.t(`so_ret_${r}`)] as [string, string]), this.ret.reason)}
      <p class="note">${soEsc(this.t("so_return_rule"))}</p><div class="acl-acts">${this.btn(`return:${invNo}`, "so_give_credit", "primary")}${this.btn("close", "crl_cancel")}</div></section>`;
  }
  private trailHtml(start: string): string {
    const steps = this.sales.chain(start);
    return `<section class="of-form"><h2>${soEsc(this.t("so_trail_title", { no: start }))}</h2><ol class="rows acl-trail">${steps.map((s) => `<li><span>${soEsc(`${this.t(`so_k_${s.kind}`)} ${s.no}`)}${s.from ? ` · ${soEsc(this.t("so_from", { no: s.from }))}` : ""}</span><span class="note">${soEsc(s.day)}</span></li>`).join("")}</ol>${this.btn("close", "of_back_to_list", "link")}</section>`;
  }

  // ---- Credit and terms ------------------------------------------------------------------------------------------------------
  private pgCols(): GridCol[] {
    return [{ key: "name", label: "so_f_customer", kind: "text", hint: "crl_hint_company" }, { key: "limit", label: "so_f_limit", kind: "amount", hint: "of_hint_price" },
      { key: "terms", label: "so_f_terms", kind: "amount", hint: "so_hint_terms" }, { key: "payer", label: "so_f_payer", kind: "text", hint: "crl_hint_group" },
      { key: "country", label: "crl_f_country", kind: "text", format: "country", example: this.sales.seller.country }, { key: "taxno", label: "so_f_taxno", kind: "text", hint: "so_hint_taxno" }];
  }
  private credit(): string {
    const S = this.sales, b = this.c.books();
    const rows = S.profiles.map((p) => { const late = b.openItems("customers", this.c.today).items.some((it) => it.party === p.payer && it.late > O2C.credit.overdue_days);
      return [soEsc(p.name), soEsc(p.limit ? this.money(p.limit) : this.t("so_no_limit")), soEsc(this.t("so_days", { n: p.terms })), soEsc(p.payer), soEsc(this.money(S.exposure(p.name))), soEsc(this.t(p.hold ? "so_hold_manual_hold" : late ? "so_hold_overdue" : "so_ok")),
        `<span class="acl-acts">${this.btn(`hold:${p.name}`, p.hold ? "so_lift_hold" : "so_put_hold", "link")}</span>`]; });
    return `${this.top("so_credit")}<p class="note">${soEsc(this.t("so_credit_rule", { days: O2C.credit.overdue_days }))}</p>
      <h2>${soEsc(this.t("so_add_customers"))}</h2>${this.grid("pg", this.pgCols(), { terms: "30" }).html(this.c.t, soEsc, "of:so:grid")}<div class="acl-acts">${this.btn("saveprofiles", "crl_check_add", "primary")}</div>
      ${rows.length ? this.table(["so_f_customer", "so_f_limit", "so_f_terms", "so_f_payer", "so_col_exposure", "of_col_state", "of_col_action"], rows) : ""}`;
  }

  // ---- Tax codes -------------------------------------------------------------------------------------------------------------
  private tgCols(): GridCol[] {
    return [{ key: "code", label: "tx_f_code", kind: "text", format: "code_short" }, { key: "kind", label: "tx_f_kind", kind: "choice", options: O2C.tax.kinds.map((k) => [k, this.t(`tx_k_${k}`)] as [string, string]) },
      { key: "rate", label: "tx_f_rate", kind: "amount", hint: "of_hint_percent" }, { key: "from", label: "tx_f_from", kind: "date", hint: "of_hint_date" },
      { key: "account", label: "tx_f_account", kind: "text", hint: "tx_hint_account" }, { key: "box", label: "tx_f_box", kind: "text", hint: "tx_hint_box" }];
  }
  private taxCodes(): string {
    const rows = this.tax.codes.map((c) => [soEsc(c.code), soEsc(this.t(`tx_k_${c.kind}`)), soEsc(c.rates.map((r) => `${soPct(r.rate_bp)}% · ${r.from}`).join("; ") || "0%"), soEsc(c.compound ? this.t("tx_compound") : ""), soEsc(c.account), soEsc(c.box)]);
    return `${this.top("acc_taxcodes")}<p class="note">${soEsc(this.t("tx_rule"))}</p>
      <h2>${soEsc(this.t("tx_add"))}</h2>${this.grid("tg", this.tgCols(), { kind: "standard", account: "2100" }).html(this.c.t, soEsc, "of:so:grid")}<div class="acl-acts">${this.btn("savetax", "crl_check_add", "primary")}</div>
      ${rows.length ? this.table(["tx_f_code", "tx_f_kind", "tx_f_rate", "tx_f_compound", "tx_f_account", "tx_f_box"], rows) : `<p class="note">${soEsc(this.t("tx_none"))}</p>`}`;
  }

  // ---- outputs ---------------------------------------------------------------------------------------------------------------
  docFor(): OutDoc {
    const root = typeof document !== "undefined" ? document.documentElement : null, S = this.sales;
    return { title: this.t("so_invoices_h"), about: [this.t("of_out_made", { date: this.c.today })], lang: root?.lang || "en", dir: root?.dir === "rtl" ? "rtl" : "ltr", file: `${this.t("so_invoices_h")} ${this.c.today}`,
      sections: [{ heading: this.t("so_invoices_h"), table: { head: [this.t("so_col_no"), this.t("so_f_customer"), this.t("of_net"), this.t("tx_f_tax"), this.t("of_total"), this.t("acl_f_due")], num: [2, 3, 4],
        rows: S.invoices.map((iv) => [iv.no, iv.customer, { text: this.money(iv.net), minor: iv.net, decimals: 2 }, { text: this.money(iv.tax), minor: iv.tax, decimals: 2 }, { text: this.money(iv.total), minor: iv.total, decimals: 2 }, iv.due]) } }] };
  }

  // ---- a sample, entered through the same actions ----------------------------------------------------------------------------
  loadSample(): void {
    const day = this.c.today, b = this.c.books(), by = this.who;
    const home = this.c.country?.() ?? ""; this.sales.seller = { country: home, business: true };
    this.tax.setCode({ code: "STD", kind: "standard", rates: [{ from: "2026-01-01", rate_bp: 1800 }], compound: false, account: "2100", box: "1" });
    this.tax.setCode({ code: "ZERO", kind: "zero", rates: [], compound: false, account: "2100", box: "2" });
    this.tax.setCode({ code: "RC", kind: "reverse_charge", rates: [], compound: false, account: "2100", box: "3" });
    this.stock.addItem("LAP-15", this.t("so_sample_item_1")); this.stock.addItem("DOCK-1", this.t("so_sample_item_2"));
    this.stock.receive({ sku: "LAP-15", wh: "MAIN", qty: 40_000, unitCost: 90_000, ref: "GRN-1", day }); b.stockIn({ date: day, ref: "GRN-1", amount: 3_600_000, way: "bank", by });
    this.stock.receive({ sku: "DOCK-1", wh: "MAIN", qty: 5_000, unitCost: 12_000, ref: "GRN-2", day }); b.stockIn({ date: day, ref: "GRN-2", amount: 60_000, way: "bank", by });
    this.sales.setPrice({ sku: "LAP-15", price: 120_000, taxCode: "STD", goods: true, wh: "MAIN" });
    this.sales.setPrice({ sku: "DOCK-1", price: 18_000, taxCode: "STD", goods: true, wh: "MAIN" });
    this.sales.setProfile({ name: this.t("of_sample_customer_1"), limit: 5_000_000, terms: 30, country: home });
    this.sales.setProfile({ name: this.t("of_sample_customer_3"), limit: 0, terms: 14, country: home });
    const q = this.sales.quote({ customer: this.t("of_sample_customer_1"), lines: [{ sku: "LAP-15", qty: 20_000, discBp: 500 }, { sku: "DOCK-1", qty: 8_000 }], orderDiscBp: 300, by });
    this.sales.submit(q.id!); this.sales.respond(q.id!, "accepted"); this.sales.convert(q.id!, by);
    this.sampleOn = true;
  }

  // ---- acting ----------------------------------------------------------------------------------------------------------------
  private gridOf(id: string): DataGrid | null { return id === "ql" ? this.grid("ql", this.qlCols()) : id === "pg" ? this.grid("pg", this.pgCols(), { terms: "30" }) : id === "tg" ? this.grid("tg", this.tgCols(), { kind: "standard", account: "2100" }) : null; }
  private bp(s: string | undefined): number | null { const n = parseAmount((s ?? "").trim() || "0", 2); return n === null || n < 0 || n > 10000 ? null : n; }
  private saveQuote(): void {
    const g = this.grid("ql", this.qlCols()), rows = g.filled(), od = this.bp(this.orderDisc);
    const lines = rows.map((r) => ({ sku: r["sku"] ?? "", qty: parseAmount(r["qty"] ?? "", 3) ?? -1, discBp: this.bp(r["disc"]) ?? -1 }));
    if (od === null || lines.some((l) => l.discBp < 0)) { this.note = { ok: false, text: this.t("so_why_discount") }; return; }
    const r = this.sales.quote({ customer: this.qCustomer, lines, orderDiscBp: od, by: this.who });
    this.said(r, "so_ok_quote", { no: r.id ?? "" });
    if (r.ok) { g.reset(1); this.orderDisc = ""; }
  }
  private saveProfiles(): void {
    const g = this.grid("pg", this.pgCols(), { terms: "30" }), keep: typeof g.rows = []; let n = 0; let why = "";
    for (const r of g.filled()) {
      const limit = parseAmount(r["limit"] || "0", 2), terms = Number.parseInt(r["terms"] || "30", 10);
      const res = limit === null ? { ok: false, why: "so_why_amount" } : this.sales.setProfile({ name: r["name"] ?? "", limit, terms, payer: (r["payer"] ?? "").trim() || (r["name"] ?? "").trim(), country: (r["country"] ?? "").trim().toUpperCase(), taxNumber: (r["taxno"] ?? "").trim() });
      if (res.ok) n++; else { keep.push(r); why ||= res.why ?? ""; }
    }
    g.rows = keep.length ? keep : []; if (!keep.length) g.reset(1);
    this.note = why ? { ok: false, text: this.t(why) } : { ok: true, text: this.t("crl_added", { n }) };
  }
  private saveTax(): void {
    const g = this.grid("tg", this.tgCols(), { kind: "standard", account: "2100" }), keep: typeof g.rows = []; let n = 0; let why = "";
    for (const r of g.filled()) {
      const rate = this.bp(r["rate"]);
      const res = rate === null ? { ok: false, why: "tx_why_rate" } : this.tax.setCode({ code: (r["code"] ?? "").trim().toUpperCase(), kind: (r["kind"] ?? "standard") as never, rates: ["standard", "reduced"].includes(r["kind"] ?? "") ? [{ from: (r["from"] ?? "").trim(), rate_bp: rate }] : [], compound: false, account: (r["account"] ?? "").trim(), box: (r["box"] ?? "").trim() });
      if (res.ok) n++; else { keep.push(r); why ||= res.why ?? ""; }
    }
    g.rows = keep; if (!keep.length) g.reset(1);
    this.note = why ? { ok: false, text: this.t(why) } : { ok: true, text: this.t("crl_added", { n }) };
  }
  /** Handles "of:so:..." acts; returns false for anything else. */
  act(a: string): boolean {
    if (!a.startsWith("of:so:")) return false;
    const [, , k = "", v = "", w = ""] = a.split(":"), S = this.sales, who = this.who;
    if (k !== "grid") this.note = null;
    if (k === "sample") { if (!S.prices.length) this.loadSample(); }
    else if (k === "go") this.jump = v;
    else if (k === "grid") { const g = this.gridOf(v); if (g) { const n = g.act(a.split(":").slice(3).join(":")); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; } }
    else if (k === "savequote") this.saveQuote();
    else if (k === "saveprofiles") this.saveProfiles();
    else if (k === "savetax") this.saveTax();
    else if (k === "submit") this.said(S.submit(v), "so_ok_submitted", { no: v });
    else if (k === "approve") this.said(S.approve(v, who), "so_ok_approved", { no: v });
    else if (k === "issue") this.said(S.issue(v), "so_ok_issued", { no: v });
    else if (k === "accept") this.said(S.respond(v, "accepted"), "so_ok_accepted", { no: v });
    else if (k === "reject") this.said(S.respond(v, "rejected"), "so_ok_rejected", { no: v });
    else if (k === "convert") { const r = S.convert(v, who); this.said(r, S.so(r.id ?? "")?.state === "credit_hold" ? "so_ok_order_held" : "so_ok_order", { no: r.id ?? "" }); }
    else if (k === "releaseopen") { if (!S.so(v)) return true; this.open = `release:${v}`; this.releaseWhy = ""; }
    else if (k === "release") { const r = S.releaseHold(v, who, this.releaseWhy); this.said(r, "so_ok_released", { no: v }); if (r.ok) this.open = ""; }
    else if (k === "deliver") { const r = S.deliver(v, who); this.said(r, "so_ok_delivered", { no: r.id ?? "" }); }
    else if (k === "invoice") { const r = S.invoice(v, who); this.said(r, "so_ok_invoiced", { no: r.id ?? "" }); }
    else if (k === "cancel") this.said(S.cancel(v), "so_ok_cancelled", { no: v });
    else if (k === "retopen") { if (!S.inv(v)) return true; this.open = `return:${v}`; this.ret = { line: "0", qty: "1", condition: "good", reason: "not_needed" }; }
    else if (k === "return") {
      const qty = parseAmount(this.ret.qty, 3) ?? -1;
      const r = S.returnGoods(v, [{ line: Number(this.ret.line), qty, condition: this.ret.condition === "damaged" ? "damaged" : "good", reason: this.ret.reason }], who);
      this.said(r, "so_ok_credit", { no: r.id ?? "" }); if (r.ok) this.open = "";
    }
    else if (k === "trail") { if (S.trail.some((x) => x.no === v)) this.open = `trail:${v}`; }
    else if (k === "close") this.open = "";
    else if (k === "hold") { const p = S.profile(v); if (p) { S.setProfile({ name: p.name, hold: !p.hold }); this.note = { ok: true, text: this.t(p.hold ? "so_ok_hold_on" : "so_ok_hold_off", { name: p.name }) }; } }
    else if (k === "out") { const kind = w as OutputKind; if ((OUTPUT_KINDS as readonly string[]).includes(kind)) deliverOutput(this.docFor(), kind); }
    return true;
  }
  jump: string | null = null;
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:so:")) return false;
    const rest = key.slice(6);
    if (rest === "who") { if (ACC_PEOPLE.some((p) => p.id === value)) this.who = value; }
    else if (rest === "qcustomer") this.qCustomer = value;
    else if (rest === "orderdisc") this.orderDisc = value;
    else if (rest === "releasewhy") this.releaseWhy = value;
    else if (rest.startsWith("ret:")) (this.ret as Record<string, string>)[rest.slice(4)] = value;
    else if (rest.startsWith("grid:")) { const id = rest.split(":")[1] ?? "", g = this.gridOf(id); g?.input(rest.slice(5), value); }
    return true;
  }
}
