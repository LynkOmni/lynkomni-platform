/** LynkInv on screen (enterprise step 3d, Johnny's task INV-01): Money owed to you, Invoices (with each invoice's own page), New
 *  invoice, Payments and credit, Credit control and Recurring and use, all drawn from LynkInv's working engine (ts/src/invlive.ts),
 *  linked to LynkAcc's books. Pages start empty with a first step; "Load a sample" enters invented customers and invoices through
 *  the same actions, labelled Sample. The provider's answer on a payment or a refund is a sandbox button, labelled Sample. Words
 *  live in web/office (prefixes iv_ and of_). Pages return HTML; the host binds data-act (of:iv:...) and data-in (of:iv:...). */
import { LiveInvoices, INV_DECIMALS, IV_SOURCES } from "./invlive.js";
import type { Invoice, IvCustomer, IvRes, IvWay, Rate, Subscription } from "./invlive.js";
import type { LiveBooks } from "./acclive.js";
import { ACC_PEOPLE } from "./accview.js";
import { INVOICES } from "./invoices.generated.js";
import type { InvoicesRegister } from "./invoices.js";
import { noticeHtml } from "./errorbox.js";
import { uploadHtml } from "./placeholder.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { deliverOutput, outputsHtml, OUTPUT_KINDS, printPage } from "./outputs.js";
import { ivPaperHtml, ivPaperPrint, ivTaxes } from "./invdoc.js";
import type { IvMore, IvPaperKind } from "./invdoc.js";
import { ivdLine, ivdLineCols, ivdPaper, ivdPer, ivdPlain, ivdTaxText } from "./invdocview.js";
import type { TaxBook } from "./taxlive.js";
import type { OutDoc, OutputKind } from "./outputs.js";
import { sampleOther, sampleQuote } from "./samplefx.js";
import { sniffType } from "./drivers.js";

type Tf = (key: string, vars?: Record<string, string | number>) => string;
export interface InvCtx { t: Tf; icon: (id: string) => string; chip: (s: "queued" | "sent" | "accepted" | "confirmed" | "failed") => string; today: string; books: () => LiveBooks; /** The business's tax codes, for a tax typed by its code. */ codes?: () => TaxBook; lang?: () => string; wordsIn?: (lang: string) => Tf | null; /** The first day the buyer saw an invoice in the portal; empty when not yet. */ seen?: (no: string) => string; toCustomer?: (id: string) => void; /** What an amount is worth now at LynkExchange's rate, where it is joined; null without a fresh one. */ worth?: (n: number, from: string, to: string) => number | null }
export const INV_PAGES = ["inv_overview", "inv_list", "inv_new", "inv_paid", "inv_credit", "inv_recurring"] as const;
const IVR = INVOICES as unknown as InvoicesRegister;
const ivEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const IV_CURRENCIES = Object.keys(INV_DECIMALS).sort();
/** How often a repeating invoice goes out: the word, the unit and how many of it. */
const IV_RHYTHM = [["month", "month", 1], ["week", "week", 1], ["two_weeks", "week", 2], ["quarter", "month", 3], ["half", "month", 6], ["year", "month", 12], ["days", "day", 0]] as const;
const WAYS: readonly IvWay[] = ["cash", "bank", "card", "mobile"];
/** A whole minor amount shown with its currency's own decimals (never a float). */
export function ivMoney(minor: number, cur: string): string {
  const d = INV_DECIMALS[cur] ?? 2, per = 10 ** d, w = Math.trunc(minor / per), f = Math.abs(minor % per), sign = minor < 0 && w === 0 ? "-" : "";
  return `${sign}${(w || 0).toLocaleString("en").replace(/,/g, " ")}${d ? `.${String(f).padStart(d, "0")}` : ""} ${cur}`;
}
/** A typed rate "1 unit of cur = x base" as a fraction of minor units: base minor = cur minor x num / den. */
export function ivRate(text: string, cur: string, base: string, source: string): Rate | null {
  const t = text.trim(), m = /^(\d+)(?:\.(\d{1,9}))?$/.exec(t);
  if (!m) return null;
  const frac = m[2] ?? "", num = Number(m[1] + frac) * 10 ** (INV_DECIMALS[base] ?? 2), den = 10 ** frac.length * 10 ** (INV_DECIMALS[cur] ?? 2);
  return num > 0 && Number.isSafeInteger(num) ? { num, den, source } : null;
}
const IV_STATE_CHIP: Partial<Record<string, "queued" | "sent" | "accepted" | "confirmed" | "failed">> = { awaiting_approval: "queued", issued: "sent", viewed: "accepted", part_paid: "accepted", paid: "confirmed", overdue: "failed", disputed: "failed" };

export class InvView {
  L: LiveInvoices; who = "u-owner"; f: Record<string, string> = {}; note: { ok: boolean; text: string } | null = null; sampleOn = false;
  open = ""; filter = "all"; ticked: { overdue: number; reminders: number } | null = null; gl = new DataGrid("gi", [], 0);
  constructor(private c: InvCtx) {
    this.L = new LiveInvoices(ACC_PEOPLE.map((p) => ({ id: p.id, role: p.role })), () => this.c.today);
    this.L.link(c.books());                                                       // LynkInv posts to LynkAcc's books (the same once linked)
  }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private name(id: string): string { const p = ACC_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : id; }
  private cust = (id: string): IvCustomer | undefined => this.L.customer(id);
  private top(page: string): string {
    return `<h1>${ivEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${ivEsc(this.t("iv_sample_on"))}</span></p>` : ""}${this.people()}${this.noteHtml()}`;
  }
  people(): string {
    return `<label class="of-field acl-who" for="ivWho"><span>${ivEsc(this.t("acl_working_as"))}</span><select id="ivWho" data-in="of:iv:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${ivEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
  }
  private noteHtml(): string { return this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") }) : ""; }
  private said(r: IvRes, done: string, vars?: Record<string, string | number>): void { this.note = r.ok ? { ok: true, text: this.t(done, vars) } : { ok: false, text: this.t(r.why ?? "iv_why_state") }; }
  private field(id: string, key: string, label: string, hint: string, mode = "text"): string {
    return `<label class="of-field" for="${id}"><span>${ivEsc(this.t(label))}</span><input id="${id}" data-in="of:iv:f:${key}" inputmode="${mode}" autocomplete="off" value="${ivEsc(this.f[key] ?? "")}" placeholder="${ivEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly (readonly [string, string])[]): string {
    const v = this.pick(key, opts);
    return `<label class="of-field" for="${id}"><span>${ivEsc(this.t(label))}</span><select id="${id}" data-in="of:iv:f:${key}">${opts.map(([a, b]) => `<option value="${ivEsc(a)}"${a === v ? " selected" : ""}>${ivEsc(b)}</option>`).join("")}</select></label>`;
  }
  private pick = (key: string, opts: readonly (readonly [string, string])[]): string => (opts.some(([a]) => a === this.f[key]) ? this.f[key]! : opts[0]?.[0] ?? "");
  private table(head: string[], rows: string[][]): string {
    return `<div class="dg-wrap"><table class="of-table of-stack"><thead><tr>${head.map((h) => `<th>${ivEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td data-label="${ivEsc(this.t(head[i]!))}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private custOpts = (): [string, string][] => this.L.customers.map((c) => [c.id, `${c.name} · ${c.currency}`]);
  private state(i: Invoice): string { const ch = IV_STATE_CHIP[i.state]; return `${ch ? `${this.c.chip(ch)} ` : ""}${ivEsc(this.t(`of_state_${i.state}`))}`; }
  private label(i: Invoice): string { return i.no ?? this.t("of_state_draft"); }
  private out(page: string): string { return outputsHtml((k) => this.t(k), ivEsc, `of:iv:out:${page}`); }
  private empty(): string {
    return `<div class="of-empty"><p>${ivEsc(this.t("iv_none"))}</p><p class="note">${ivEsc(this.t("iv_first"))}</p><div class="acl-acts"><button class="primary" data-act="of:iv:go:inv_new">${ivEsc(this.t("of_page_inv_new"))}</button><button class="secondary" data-act="of:iv:sample">${ivEsc(this.t("pl_load_sample"))}</button></div></div>`;
  }
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  private jump: string | null = null;

  draw(page: string): string {
    if (this.open && page === "inv_list") { const i = this.L.inv(this.open); if (i) return this.record(i); this.open = ""; }
    switch (page) {
      case "inv_overview": return this.overview();
      case "inv_list": return this.list();
      case "inv_new": return this.newPage();
      case "inv_paid": return this.paidPage();
      case "inv_credit": return this.creditPage();
      case "inv_recurring": return this.recurringPage();
      default: return "";
    }
  }

  // ---- Money owed to you ---------------------------------------------------------------------------------------------------------
  private currencies(): string[] { return [...new Set(this.L.invoices.map((i) => i.currency))].sort(); }
  private overview(): string {
    if (!this.L.invoices.length) return `${this.top("inv_overview")}${this.empty()}`;
    const curs = this.currencies(), cur = this.pick("cur", curs.map((x) => [x, x]));
    const owed = curs.map((x) => [x, this.L.customers.reduce((s, c) => s + this.L.owed(c.id, x), 0)] as const);
    const waiting = this.L.invoices.filter((i) => i.state === "awaiting_approval"), ag = this.L.ageing(cur);
    return `${this.top("inv_overview")}<div class="cards">${owed.map(([x, n]) => `<div class="card"><span>${ivEsc(this.t("of_owed_to_you"))}</span><strong class="of-nowrap">${ivEsc(ivMoney(n, x))}</strong></div>`).join("")}
      <div class="card"><span>${ivEsc(this.t("of_fig_invoices_open"))}</span><strong>${this.L.invoices.filter((i) => i.kind === "invoice" && this.L.open(i) > 0 && i.no && !["void", "written_off"].includes(i.state)).length}</strong></div></div>
      <h2>${ivEsc(this.t("of_ageing"))}</h2>${this.select("ivCur", "cur", "gl_f_currency", curs.map((x) => [x, x]))}
      ${this.table(["of_col_bucket", "of_col_amount"], IVR.ageing.buckets.map((b) => [ivEsc(this.t(`of_age_${b.id}`)), ivEsc(ivMoney(ag[b.id] ?? 0, cur))]))}
      <h2>${ivEsc(this.t("of_state_awaiting_approval"))}</h2>${waiting.length ? this.table(["of_doc_invoice", "of_customer", "of_total", "iv_col_prepared"], waiting.map((i) => [ivEsc(this.label(i)), ivEsc(this.cust(i.customer)?.name ?? ""), ivEsc(ivMoney(i.total, i.currency)),
        `${ivEsc(this.name(i.preparedBy))}<div class="acl-acts"><button class="secondary" data-act="of:iv:approve:${i.id}">${ivEsc(this.t("so_approve"))}</button></div>`])) : `<p class="note">${ivEsc(this.t("iv_none_waiting"))}</p>`}
      <div class="acl-acts"><button class="primary" data-act="of:iv:go:inv_new">${ivEsc(this.t("of_page_inv_new"))}</button></div>`;
  }

  // ---- Invoices ------------------------------------------------------------------------------------------------------------------
  private list(): string {
    const chips = ["all", "unpaid", "overdue", "paid"];
    const shown = this.L.invoices.filter((i) => this.filter === "all" || (this.filter === "paid" ? i.state === "paid" : this.filter === "overdue" ? i.state === "overdue" : i.kind === "invoice" && this.L.open(i) > 0 && !!i.no))
      .slice().reverse();
    const chipRow = `<div class="pk-chips" role="group" aria-label="${ivEsc(this.t("of_page_inv_list"))}">${chips.map((c) => `<button class="chip" aria-pressed="${c === this.filter}" data-act="of:iv:filter:${c}">${ivEsc(this.t(c === "paid" || c === "overdue" ? `of_state_${c}` : `of_filter_${c}`))}</button>`).join("")}</div>`;
    if (!this.L.invoices.length) return `${this.top("inv_list")}${this.empty()}`;
    const later = this.L.invoices.filter((i) => i.sendOn && !i.no), due = later.filter((i) => i.sendOn! <= this.c.today && i.state === "draft").length;
    const planned = later.length ? `<h2>${ivEsc(this.t("ivd_planned"))}</h2>${this.table(["of_customer", "of_total", "of_col_date"], later.map((i) => [`<button class="link" data-act="of:iv:open:${i.id}">${ivEsc(this.cust(i.customer)?.name ?? "")}</button>`, `<span class="of-nowrap">${ivEsc(ivMoney(i.total, i.currency))}</span>`, ivEsc(i.sendOn!)]))}${due ? `<div class="acl-acts"><button class="primary" data-act="of:iv:planned">${ivEsc(this.t("ivd_send_due", { n: due }))}</button></div>` : ""}` : "";
    return `${this.top("inv_list")}${planned}${chipRow}${shown.length ? this.table(["of_doc_invoice", "of_customer", "of_total", "of_still_owed", "of_col_state"], shown.map((i) => [
      `<button class="link" data-act="of:iv:open:${i.id}">${ivEsc(this.label(i))}</button><br><span class="note">${ivEsc(this.t(i.kind === "credit_note" ? "of_doc_credit_note" : `iv_src_${i.source}`))}${i.due ? ` · ${ivEsc(this.t("iv_due", { date: i.due }))}` : ""}</span>`,
      ivEsc(this.cust(i.customer)?.name ?? ""), `<span class="of-nowrap">${ivEsc(ivMoney(i.total, i.currency))}</span>`, i.kind === "invoice" && i.no ? `<span class="of-nowrap">${ivEsc(ivMoney(this.L.open(i), i.currency))}</span>` : "", this.state(i)])) + this.out("inv_list")
      : `<p class="note">${ivEsc(this.t("of_no_invoices"))}</p>`}`;
  }
  private record(i: Invoice): string {
    const c = this.cust(i.customer)!, cur = i.currency, openN = this.L.open(i), isOpen = i.kind === "invoice" && !!i.no && openN > 0 && !["written_off", "void", "credited", "paid"].includes(i.state);
    const facts: [string, string][] = [["of_customer", c.name], ...(i.address ? [["crl_f_address", i.address] as [string, string]] : []), ["crl_f_kind", this.t(i.kind === "credit_note" ? "of_doc_credit_note" : `iv_src_${i.source}`)], ["iv_col_issued", i.issued ?? ""], ["iv_col_due", i.due ?? ""],
      ...(i.rate ? [["iv_col_rate", this.t("iv_rate_line", { rate: `${i.rate.num}/${i.rate.den}`, source: i.rate.source, base: ivMoney(i.base.total, this.L.base) })] as [string, string]] : []), ...(i.of ? [["iv_col_of", i.of] as [string, string]] : [])];
    const lines = this.table(["of_item", "of_quantity", "of_price", "of_tax"], i.lines.map((l) => [ivEsc(l.text), ivEsc(`${ivdPlain(l.qty, 3)}${l.per ? ` ${ivdPer(this.c.t, l.per)}` : ""}`), `<span class="of-nowrap">${ivEsc(ivMoney(l.unit, cur))}</span>${l.off_bp ? ` −${ivdPlain(l.off_bp, 2)}%` : ""}`, ivEsc(l.taxes ? ivdTaxText(l) : `${ivdPlain(l.tax_bp, 2)}%`)]));
    const sums = this.table(["of_net", "of_tax", "of_total", "of_still_owed"], [[ivMoney(i.net, cur), ivMoney(i.tax, cur), ivMoney(i.total, cur), i.kind === "invoice" ? ivMoney(openN, cur) : ""].map((x) => `<span class="of-nowrap">${ivEsc(x)}</span>`)]);
    const acts: string[] = [];
    if (i.state === "draft") acts.push(`<button class="primary" data-act="of:iv:issue:${i.id}">${ivEsc(this.t("of_issue"))}</button><button class="secondary" data-act="of:iv:edit:${i.id}">${ivEsc(this.t("ivd_change"))}</button><button class="secondary" data-act="of:iv:drop:${i.id}">${ivEsc(this.t("iv_drop"))}</button>`);
    if (i.state === "awaiting_approval") acts.push(`<button class="primary" data-act="of:iv:approve:${i.id}">${ivEsc(this.t("so_approve"))}</button>`);
    if (i.kind === "invoice" && i.source !== "contract") acts.push(`<button class="secondary" data-act="of:iv:copy:${i.id}">${ivEsc(this.t("ivd_copy"))}</button>`);
    const forms = isOpen ? `<h2>${ivEsc(this.t("of_cash_received"))}</h2><p class="note">${ivEsc(this.t("of_cash_rule"))}</p><section class="of-form" aria-label="${ivEsc(this.t("of_cash_received"))}">${this.field("ivCash", "cash", "of_cash_amount", "iv_hint_amount", "decimal")}
        <div class="acl-acts"><button class="primary" data-act="of:iv:cash:${i.id}">${ivEsc(this.t("of_record_cash"))}</button></div></section>
      <h2>${ivEsc(this.t("of_credit_note"))}</h2><section class="of-form" aria-label="${ivEsc(this.t("of_credit_note"))}">${this.field("ivCnAmt", "cn_amount", "of_credit_amount", "iv_hint_amount", "decimal")}${this.field("ivCnWhy", "cn_reason", "of_credit_reason", "of_hint_reason")}
        <div class="acl-acts"><button class="secondary" data-act="of:iv:cn:${i.id}">${ivEsc(this.t("of_issue_credit_note"))}</button></div></section>
      <h2>${ivEsc(this.t("iv_collect"))}</h2><section class="of-form" aria-label="${ivEsc(this.t("iv_collect"))}">${this.field("ivPromise", "promise", "iv_f_promise", "of_hint_date", "numeric")}
        <div class="acl-acts"><button class="secondary" data-act="of:iv:promise:${i.id}">${ivEsc(this.t("iv_save_promise"))}</button><button class="secondary" data-act="of:iv:dispute:${i.id}">${ivEsc(this.t(i.disputed ? "iv_end_dispute" : "iv_dispute"))}</button></div>
        ${this.field("ivPlanN", "plan_n", "iv_f_parts", "ct_hint_every", "numeric")}${this.field("ivPlanStart", "plan_start", "iv_f_first", "of_hint_date", "numeric")}
        <div class="acl-acts"><button class="secondary" data-act="of:iv:plan:${i.id}">${ivEsc(this.t("iv_make_plan"))}</button>${["overdue", "disputed"].includes(i.state) ? `<button class="secondary" data-act="of:iv:writeoff:${i.id}">${ivEsc(this.t("iv_prepare_write_off"))}</button>` : ""}</div></section>` : "";
    const plan = i.plan ? `<h2>${ivEsc(this.t("iv_plan"))}</h2>${this.table(["of_col_date", "of_col_amount"], i.plan.map((p) => [ivEsc(p.date), `<span class="of-nowrap">${ivEsc(ivMoney(p.amount, cur))}</span>`]))}` : "";
    const told = i.no ? this.L.comms.filter((x) => x.inv === i.no) : [];
    const history = !i.no ? "" : `<h2>${ivEsc(this.t("iv_history"))}</h2>${told.length ? this.table(["of_col_date", "of_col_what", "iv_col_channel"], told.map((x) => [ivEsc(x.at), ivEsc(this.t(`iv_comm_${x.kind}`)), ivEsc(x.channel ? this.t(`crl_ch_${x.channel}`) : this.t("iv_no_channel"))])) : `<p class="note">${ivEsc(this.t("iv_none_told"))}</p>`}`;
    return `<div class="acl-acts"><button class="link" data-act="of:iv:back">${ivEsc(this.t("of_back_to_list"))}</button></div><h1>${ivEsc(this.label(i))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${ivEsc(this.t("iv_sample_on"))}</span></p>` : ""}${this.people()}${this.noteHtml()}
      <p>${this.state(i)}</p>${this.moreFacts(i)}${this.table(facts.map(([k]) => k), [facts.map(([, v]) => ivEsc(v))])}${lines}${sums}${i.no ? `<p class="note">${ivEsc(this.t("of_never_changes"))}</p>` : ""}${acts.length ? `<div class="acl-acts">${acts.join("")}</div>` : ""}${this.laterHtml(i)}${i.more?.files?.length ? `<h2>${ivEsc(this.t("ct_files"))}</h2><ul class="rows">${i.more.files.map((x) => `<li><bdi>${ivEsc(x.name)}</bdi></li>`).join("")}</ul>` : ""}${this.papers(i)}${forms}${plan}${history}${this.out("inv_record")}`;
  }

  /** The paper beside the record, and the papers that can be made from it. */
  private papers(i: Invoice): string {
    const kinds: IvPaperKind[] = i.kind === "credit_note" ? ["credit_note"] : i.no ? ["invoice", "delivery_note"] : ["pro_forma", "delivery_note"], paid = this.L.receipts.filter((r) => r.state === "confirmed" && i.no && r.alloc.some((a) => a.inv === i.no));
    return `<h2>${ivEsc(this.t("dv_papers"))}</h2><div class="acl-acts">${kinds.map((k) => `<button class="secondary" data-act="of:iv:paper:${k}:${i.id}">${ivEsc(this.t("ivd_print", { what: this.t(`of_doc_${k}`) }))}</button>`).join("")}${paid.map((r) => `<button class="secondary" data-act="of:iv:paper:receipt:${i.id}:${r.id}">${ivEsc(this.t("ivd_print_receipt", { date: r.date, amount: ivMoney(r.amount, r.currency) }))}</button>`).join("")}</div>
      <details class="ivd-paper"${this.f["paper_open"] ? " open" : ""}><summary>${ivEsc(this.t("ivd_as_customer"))}</summary>${ivPaperHtml(this.paper(i, i.kind === "credit_note" ? "credit_note" : "invoice"))}</details>`;
  }
  private paper(i: Invoice, kind: IvPaperKind, rec?: string): ReturnType<typeof ivdPaper> { return ivdPaper({ t: this.c.t, ...(this.c.wordsIn ? { wordsIn: this.c.wordsIn } : {}), money: ivMoney, inv: () => this.L, seller: () => this.seller() }, i, kind, this.L.receipts.find((r) => r.id === rec)); }
  seller(): string { return this.L.look.name || this.c.books().gl.entity.name || this.t("ivd_your_business"); }
  private printed(ps: ReturnType<typeof ivdPaper>[]): void { const root = typeof document !== "undefined" ? document.documentElement : null; if (root) printPage(ivPaperPrint(ps, root.lang || "en", root.dir === "rtl" ? "rtl" : "ltr")); }
  /** What is worth knowing beside the figures: seen by the buyer, cheaper when paid early, and whether reminders go out. */
  private moreFacts(i: Invoice): string {
    if (i.kind !== "invoice" || !i.no) return ""; const seen = this.c.seen?.(i.no) ?? "", e = this.L.early(i), open = this.L.open(i) > 0 && i.state !== "written_off";
    return `<p class="note">${ivEsc(seen ? this.t("ivc_seen", { date: seen }) : this.t("ivc_not_seen"))}</p>${e && open ? `<p class="note">${ivEsc(this.t("ivc_early_line", { amount: ivMoney(e.pay, i.currency), date: e.until }))}</p>` : ""}${open ? `<label class="of-check"><input type="checkbox" data-act="of:iv:quiet:${i.id}"${i.quiet ? " checked" : ""}><span>${ivEsc(this.t("ivc_quiet_one"))}</span></label>` : ""}<div class="acl-acts"><button class="link" data-act="of:iv:cust:${i.customer}">${ivEsc(this.t("of_page_inv_customer"))}</button></div>`;
  }
  /** A draft that waits for its day: which day, and how to stop it. */
  private laterHtml(i: Invoice): string {
    if (i.no || i.kind !== "invoice") return ""; if (i.sendOn) return `<p>${ivEsc(this.t("ivd_ok_later", { date: i.sendOn }))}</p><div class="acl-acts"><button class="secondary" data-act="of:iv:notlater:${i.id}">${ivEsc(this.t("ivd_not_later"))}</button></div>`;
    return i.state === "draft" ? `<section class="of-form" aria-label="${ivEsc(this.t("ivd_later"))}">${this.day("ivLater", "later", "ivd_later")}<div class="acl-acts"><button class="secondary" data-act="of:iv:later:${i.id}">${ivEsc(this.t("acl_save"))}</button></div></section>` : "";
  }

  // ---- New invoice -----------------------------------------------------------------------------------------------------------------
  private glCols(): GridCol[] { return ivdLineCols(this.c.t); }
  private grid(): DataGrid {
    const g = new DataGrid("gi", this.glCols(), 0);
    g.rows = this.gl.rows.length ? this.gl.rows : [{}, {}];
    (g as unknown as { pasted: string }).pasted = (this.gl as unknown as { pasted: string }).pasted ?? "";
    this.gl = g; return g;
  }
  private newPage(): string {
    const cs = this.custOpts(), cid = this.pick("customer", cs), c = this.cust(cid), foreign = !!c && c.currency !== this.L.base;
    const customer = `<h2>${ivEsc(this.t("iv_add_customer"))}</h2><section class="of-form" aria-label="${ivEsc(this.t("iv_add_customer"))}">${this.field("ivCName", "c_name", "of_customer", "of_hint_customer")}
      ${this.select("ivCCur", "c_cur", "gl_f_currency", IV_CURRENCIES.map((x) => [x, x]))}${this.select("ivCTerms", "c_terms", "iv_f_terms", Object.keys(IVR.terms.library).map((x) => [x, this.t(`iv_term_${x}`)]))}
      ${this.select("ivCCh", "c_channel", "iv_f_channel", [["email", this.t("crl_ch_email")], ["sms", this.t("crl_ch_sms")], ["none", this.t("iv_no_channel")]])}
      <div class="acl-acts"><button class="secondary" data-act="of:iv:addcust">${ivEsc(this.t("iv_add_customer"))}</button></div></section>`;
    if (!cs.length) return `${this.top("inv_new")}<p class="note">${ivEsc(this.t("iv_first"))}</p>${customer}<div class="acl-acts"><button class="secondary" data-act="of:iv:sample">${ivEsc(this.t("pl_load_sample"))}</button></div>`;
    const kept = this.L.items.filter((x) => x.currency === c!.currency), same = cs.filter(([id]) => id !== cid && this.cust(id)!.currency === c!.currency), ed = this.editing ? this.L.inv(this.editing) : undefined, codes = this.c.codes?.().codes ?? [], usual = [c!.off_bp ? `${this.t("so_f_disc")}: ${ivdPlain(c!.off_bp, 2)}` : "", c!.early ? `${this.t("ivc_f_early")}: ${ivdPlain(c!.early.bp, 2)} (${this.t("acl_terms_days", { n: c!.early.days })})` : "", c!.goods ? `${this.t("ivd_f_to")}: ${c!.goods.replace(/\n/g, ", ")}` : ""].filter(Boolean).join(" · ");
    return `${this.top("inv_new")}${ed ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${ivEsc(this.t("ivd_change"))}</span></p>` : ""}<section class="of-form" aria-label="${ivEsc(this.t("of_page_inv_new"))}">${this.select("ivCust", "customer", "of_customer", cs)}
      ${this.select("ivSrc", "source", "crl_f_kind", IV_SOURCES.filter((s) => s !== "subscription" && s !== "usage" && s !== "milestone").map((s) => [s, this.t(`iv_src_${s}`)]))}${this.field("ivRef", "ref", "acl_f_ref", "iv_hint_ref")}
      ${this.day("ivDate", "n_date", "acl_f_inv_date")}${this.day("ivDue", "n_due", "ivd_f_due")}
      ${foreign ? `${this.field("ivRate", "rate", "iv_f_rate", "iv_hint_rate", "decimal")}<p class="note">${ivEsc(this.t("iv_rate_how", { cur: c!.currency, base: this.L.base }))}</p>` : ""}</section>
      ${kept.length ? `<section class="of-form" aria-label="${ivEsc(this.t("of_page_inv_items"))}">${this.select("ivKept", "kept", "of_page_inv_items", kept.map((x) => [x.id, `${x.text} · ${ivMoney(x.price, x.currency)}`]))}<div class="acl-acts"><button class="secondary" data-act="of:iv:putin">${ivEsc(this.t("tc_pk_in"))}</button></div></section>` : ""}
      ${this.grid().html(this.c.t, ivEsc, "of:iv:grid", this.badRows)}<p class="note">${ivEsc(codes.length ? this.t("ivd_tax_codes", { codes: codes.map((x) => x.code).join(", ") }) : this.t("ivd_tax_how"))}</p>
      <section class="of-form" aria-label="${ivEsc(this.t("ivd_whole"))}">${this.field("ivOff", "n_off", "ivd_whole_off", "iv_hint_tax", "decimal")}${this.field("ivEarly", "n_early", "ivc_f_early", "of_hint_qty", "decimal")}${this.field("ivEarlyD", "n_early_d", "cd_f_days", "ct_hint_every", "numeric")}${usual ? `<p class="note">${ivEsc(usual)}</p>` : ""}<label class="of-check"><input type="checkbox" data-act="of:iv:incl"${this.f["n_incl"] ? " checked" : ""}><span>${ivEsc(this.t("ivd_included"))}</span></label></section>
      <details class="ivd-more"${this.moreOpen ? " open" : ""}><summary data-act="of:iv:more">${ivEsc(this.t("pp_more"))}</summary><section class="of-form" aria-label="${ivEsc(this.t("pp_more"))}">${this.area("n_note", "acl_f_note", this.L.look.note || this.t("ivd_eg_note"))}${this.area("n_foot", "ivd_f_foot", this.L.look.foot || this.t("ivd_eg_foot"))}${this.area("n_to", "ivd_f_to", this.t("crl_hint_address"))}
        <p class="note">${ivEsc(this.t("ivd_fields_how"))}</p>${this.fieldsGrid().html(this.c.t, ivEsc, "of:iv:grid")}
        <label class="of-field" for="ivFile"><span>${ivEsc(this.t("ct_files"))}</span><input id="ivFile" type="file" data-file="of:iv:file"></label>${this.files.length ? `<ul class="rows">${this.files.map((x, n) => `<li>${uploadHtml(x.name, 100, "queued", this.t)} <span class="note">${ivEsc(this.t("acl_doc_size", { n: Math.max(1, Math.round(x.size / 1024)) }))}</span> <button class="link" data-act="of:iv:unfile:${n}" aria-label="${ivEsc(`${this.t("of_grid_remove_short")}: ${x.name}`)}">${ivEsc(this.t("of_grid_remove_short"))}</button></li>`).join("")}</ul>` : ""}
        ${same.length && !ed ? `<fieldset class="ivd-also"><legend>${ivEsc(this.t("ivd_also"))}</legend><div class="ivd-ticks">${same.map(([id, name]) => `<label class="of-check"><input type="checkbox" data-act="of:iv:also:${id}"${this.also.has(id) ? " checked" : ""}><span>${ivEsc(name)}</span></label>`).join("")}</div></fieldset>` : ""}</section></details>
      <p class="note">${ivEsc(this.t("of_pay_link_note"))}</p>
      <div class="acl-acts"><button class="primary" data-act="of:iv:save:issue">${ivEsc(this.t("of_issue"))}</button><button class="secondary" data-act="of:iv:save:draft">${ivEsc(this.t(ed ? "acl_save" : "ct_save_draft"))}</button><button class="secondary" data-act="of:iv:see">${ivEsc(this.t("bo_open"))}</button><button class="secondary" data-act="of:iv:keepitems">${ivEsc(this.t("ivd_keep_lines"))}</button>${ed ? `<button class="link" data-act="of:iv:leave">${ivEsc(this.t("of_cancel"))}</button>` : ""}</div>
      ${this.seen ? `<h2>${ivEsc(this.t("ivd_as_customer"))}</h2>${ivPaperHtml(this.paper(this.seen, "invoice"))}` : ""}${ed ? "" : customer}`;
  }
  private editing = ""; private seen: Invoice | null = null; private badRows: (string | null)[] = []; private moreOpen = false; private also = new Set<string>(); private files: NonNullable<IvMore["files"]> = []; private gf: DataGrid | null = null;
  private fieldsGrid(): DataGrid { return this.gf ??= new DataGrid("gf", [{ key: "name", label: "crl_f_name", kind: "text", hint: "gl_dim_project" }, { key: "value", label: "of_col_value", kind: "text", hint: "ivd_eg_value" }], 1); }
  private day(id: string, key: string, label: string): string { return `<label class="of-field" for="${id}"><span>${ivEsc(this.t(label))}</span><input id="${id}" type="date" data-in="of:iv:f:${key}" value="${ivEsc(this.f[key] ?? "")}" placeholder="${ivEsc(this.t("of_grid_eg", { x: this.t("of_hint_date") }))}"></label>`; }
  private area(key: string, label: string, hint: string): string { return `<label class="of-field" for="iv_${key}"><span>${ivEsc(this.t(label))}</span><textarea id="iv_${key}" rows="2" maxlength="500" data-draft="inv-${key}" data-in="of:iv:f:${key}" placeholder="${ivEsc(this.t("of_grid_eg", { x: hint }))}">${ivEsc(this.f[key] ?? "")}</textarea></label>`; }
  /** The typed form as a draft's parts; each line with a problem says so on its row. */
  private typed(c: IvCustomer): Parameters<LiveInvoices["draft"]>[0] | null {
    const no = (k: string, v?: Record<string, string | number>): null => { this.note = { ok: false, text: this.t(k, v) }; return null; }, text = (k: string): string => (this.f[k] ?? "").trim();
    const g = this.grid(), rows = g.filled(), d = INV_DECIMALS[c.currency] ?? 2, L = rows.map((r) => ivdLine(r, d, this.c.codes?.() ?? null, text("n_date") || this.c.today)); if (rows.length) g.rows = rows;
    this.badRows = L.map((x) => (typeof x === "string" ? x : null)); const wrong = this.badRows.filter(Boolean).length; if (!rows.length) return no("ex_why_empty"); if (wrong) return no("ivd_why_rows", { n: wrong });
    const rate = c.currency === this.L.base ? null : ivRate(this.f["rate"] ?? "", c.currency, this.L.base, this.t("iv_rate_typed", { who: this.name(this.who), date: this.c.today })); if (c.currency !== this.L.base && !rate) return no("iv_why_rate");
    const off = text("n_off") ? parseAmount(text("n_off"), 2) : c.off_bp ?? 0; if (off === null) return no("ivd_why_off"); const eb = text("n_early") ? parseAmount(text("n_early"), 2) : c.early?.bp ?? 0, ed = text("n_early_d") ? Number(text("n_early_d")) : c.early?.days ?? 0; if (eb === null || eb < 0 || eb >= 10000 || (eb > 0 && (!Number.isInteger(ed) || ed < 1 || ed > 365))) return no("ivc_why_early"); const to = text("n_to") || c.goods || ""; const fields = this.fieldsGrid().filled().map((r) => ({ name: (r["name"] ?? "").trim(), value: (r["value"] ?? "").trim() })).filter((x) => x.name && x.value);
    const more: IvMore = { ...(text("n_date") ? { date: text("n_date") } : {}), ...(text("n_due") ? { due: text("n_due") } : {}), ...(off ? { off_bp: off } : {}), ...(this.f["n_incl"] ? { included: true } : {}), ...(text("n_note") ? { note: text("n_note") } : {}), ...(text("n_foot") ? { foot: text("n_foot") } : {}), ...(to ? { to } : {}), ...(eb ? { early: { bp: eb, days: ed } } : {}), ...(fields.length ? { fields } : {}), ...(this.files.length ? { files: this.files } : {}) };
    return { customer: c.id, lines: L as Exclude<(typeof L)[number], string>[], source: this.pick("source", IV_SOURCES.map((s) => [s, ""])) as (typeof IV_SOURCES)[number], ref: text("ref"), ...(rate ? { rate } : {}), ...(Object.keys(more).length ? { more } : {}) };
  }
  /** The form as it was before anything was typed. */
  private clearForm(): void { this.gl = new DataGrid("gi", [], 0); this.gf = null; this.files = []; this.also.clear(); this.seen = null; this.badRows = []; this.editing = ""; this.moreOpen = false; for (const k of ["ref", "n_date", "n_due", "n_off", "n_incl", "n_note", "n_foot", "n_to", "n_early", "n_early_d", "rate"]) delete this.f[k]; }
  /** An invoice's own lines and words in the form: to change a draft, or to start a new one like an earlier one. */
  private fill(i: Invoice, change: boolean): void {
    this.clearForm(); const m = i.more ?? {}, d = INV_DECIMALS[i.currency] ?? 2; this.f["customer"] = i.customer; this.f["source"] = i.source; this.editing = change ? i.id : "";
    this.gl.rows = i.lines.map((l) => ({ text: l.text, qty: ivdPlain(l.qty, 3), per: l.per ?? "", price: ivdPlain(l.unit, d), off: l.off_bp ? ivdPlain(l.off_bp, 2) : "", tax: ivdTaxText(l) }));
    if (m.off_bp) this.f["n_off"] = ivdPlain(m.off_bp, 2); if (m.included) this.f["n_incl"] = "1"; if (m.early) { this.f["n_early"] = ivdPlain(m.early.bp, 2); this.f["n_early_d"] = String(m.early.days); } if (m.note) this.f["n_note"] = m.note; if (m.foot) this.f["n_foot"] = m.foot; if (m.to) this.f["n_to"] = m.to; if (m.fields?.length) this.fieldsGrid().rows = m.fields.map((x) => ({ ...x }));
    if (change) { this.f["ref"] = i.ref; if (m.date) this.f["n_date"] = m.date; if (m.due) this.f["n_due"] = m.due; this.files = [...(m.files ?? [])]; } if (i.rate) this.f["rate"] = ivdPlain(Math.round((i.rate.num * 10 ** d * 1_000_000) / (i.rate.den * 10 ** (INV_DECIMALS[this.L.base] ?? 2))), 6);
    this.moreOpen = !!(m.note || m.foot || m.to || m.fields?.length || this.files.length); this.jump = "inv_new";
  }
  private saveNew(issue: boolean): void {
    const c = this.cust(this.pick("customer", this.custOpts())); if (!c) { this.note = { ok: false, text: this.t("iv_why_customer") }; return; }
    const o = this.typed(c); if (!o) return;
    const r = this.editing ? this.L.change(this.editing, o, this.who) : this.L.draft(o, this.who); if (!r.ok) { this.said(r, ""); return; }
    const ids = [r.id!]; if (!this.editing) for (const id of this.also) { const y = this.L.draft({ ...o, customer: id }, this.who); if (y.ok) ids.push(y.id!); }
    this.clearForm(); this.jump = "inv_list"; this.open = ids.length === 1 ? r.id! : "";
    if (!issue) { if (ids.length > 1) this.note = { ok: true, text: this.t("ivd_ok_many", { n: ids.length }) }; else this.said(r, "iv_saved_draft"); return; }
    const done = ids.map((id) => this.L.issue(id, this.who)), iss = done[0]!;
    if (ids.length > 1) this.note = { ok: done.every((x) => x.ok), text: this.t("iv_subs_billed", { n: done.filter((x) => x.ok).length }) }; else this.said(iss, iss.id === "awaiting_approval" ? "of_waits_for_approval" : "iv_issued", { no: iss.id ?? "" });
  }
  /** The invoice as it would go out now, worked beside the real list so nothing is kept. */
  private look(): void {
    const c = this.cust(this.pick("customer", this.custOpts())); this.seen = null; if (!c) return; const o = this.typed(c); if (!o) return;
    const S = new LiveInvoices([], () => this.c.today); S.base = this.L.base; S.customers = this.L.customers; S.look = this.L.look; const r = S.draft(o, this.who); if (r.ok) this.seen = S.inv(r.id!)!; else this.said(r, "");
  }
  /** A file that goes with the invoice: its type from its bytes, programs refused; LynkFiles keeps it. */
  fileIn(key: string, bytes: Uint8Array, name: string): boolean {
    if (key !== "of:iv:file") return false; const type = sniffType(bytes); this.note = null;
    if (type === "program" || bytes.length > 10_485_760) this.note = { ok: false, text: this.t("ivd_why_file") }; else this.files.push({ name, type, size: bytes.length }); this.moreOpen = true; return true;
  }

  // ---- Payments and credit -------------------------------------------------------------------------------------------------------
  private paidPage(): string {
    if (!this.L.customers.length) return `${this.top("inv_paid")}${this.empty()}`;
    const cs = this.custOpts(), c = this.cust(this.pick("p_customer", cs))!;
    const recv = `<h2>${ivEsc(this.t("iv_receive"))}</h2><section class="of-form" aria-label="${ivEsc(this.t("iv_receive"))}">${this.select("ivPCust", "p_customer", "of_customer", cs)}${this.field("ivPAmt", "p_amount", "of_col_amount", "iv_hint_amount", "decimal")}
      ${this.select("ivPWay", "p_way", "acl_f_way", WAYS.map((w) => [w, this.t(`acl_way_${w}`)]))}${this.field("ivPRef", "p_ref", "acl_f_ref", "iv_hint_pay_ref")}
      <p class="note">${ivEsc(this.t("iv_receive_rule"))}</p><div class="acl-acts"><button class="primary" data-act="of:iv:receive">${ivEsc(this.t("iv_record_payment"))}</button></div></section>`;
    const rs = this.L.receipts.slice().reverse();
    const receipts = `<h2>${ivEsc(this.t("iv_receipts"))}</h2>${rs.length ? this.table(["of_col_date", "of_customer", "of_col_amount", "iv_col_used", "of_col_state"], rs.map((r) => [ivEsc(r.date), ivEsc(this.cust(r.customer)?.name ?? ""), `<span class="of-nowrap">${ivEsc(ivMoney(r.amount, r.currency))}</span>`,
      ivEsc(r.alloc.map((a) => a.inv).join(", ") || (r.unapplied ? this.t("iv_on_account") : "")),
      r.state === "sent" ? `${this.c.chip("sent")} ${ivEsc(this.t("iv_waiting_provider"))}${this.arrivedHtml(r)}<div class="acl-acts"><button class="secondary" data-act="of:iv:confirm:${r.id}:yes">${ivEsc(this.t("iv_sample_yes"))}</button><button class="link" data-act="of:iv:confirm:${r.id}:no">${ivEsc(this.t("iv_sample_no"))}</button></div>`
        : `${this.c.chip(r.state === "confirmed" ? "confirmed" : "failed")} ${ivEsc(this.t(`iv_rs_${r.state}`))}${r.fx ? `<br><span class="of-sub">${ivEsc(`${this.t(r.fx > 0 ? "of_acct_4400" : "of_acct_6700")}: ${ivMoney(Math.abs(r.fx), this.L.base)}`)}</span>` : ""}`])) : `<p class="note">${ivEsc(this.t("iv_none_receipts"))}</p>`}`;
    const bal = this.L.customers.flatMap((x) => this.currencies().map((cur) => [x, cur, this.L.creditOf(x.id, cur)] as const)).filter(([, , n]) => n > 0);
    const credit = `<h2>${ivEsc(this.t("iv_credit_balances"))}</h2><p class="note">${ivEsc(this.t("iv_credit_rule"))}</p>${bal.length ? this.table(["of_customer", "of_col_amount", "iv_col_refund"], bal.map(([x, cur, n]) => [ivEsc(x.name), `<span class="of-nowrap">${ivEsc(ivMoney(n, cur))}</span>`,
      `<div class="acl-acts"><button class="secondary" data-act="of:iv:refund:${x.id}:${cur}">${ivEsc(this.t("iv_refund_all"))}</button></div>`])) : `<p class="note">${ivEsc(this.t("iv_none_credit"))}</p>`}`;
    const fs = this.L.refunds.slice().reverse();
    const refunds = fs.length ? `<h2>${ivEsc(this.t("of_fig_refunds"))}</h2>${this.table(["of_col_date", "of_customer", "of_col_amount", "of_col_state"], fs.map((f) => [ivEsc(f.date), ivEsc(this.cust(f.customer)?.name ?? ""), `<span class="of-nowrap">${ivEsc(ivMoney(f.amount, f.currency))}</span>`,
      f.state === "sent" ? `${this.c.chip("sent")} ${ivEsc(this.t("iv_waiting_provider"))}<div class="acl-acts"><button class="secondary" data-act="of:iv:refundok:${f.id}:yes">${ivEsc(this.t("iv_sample_yes"))}</button><button class="link" data-act="of:iv:refundok:${f.id}:no">${ivEsc(this.t("iv_sample_no"))}</button></div>`
        : `${this.c.chip(f.state === "confirmed" ? "confirmed" : "failed")} ${ivEsc(this.t(`iv_rs_${f.state}`))}`]))}` : "";
    const ws = this.L.writeOffs.filter((w) => w.state === "waiting");
    const wo = `<h2>${ivEsc(this.t("iv_write_offs"))}</h2><p class="note">${ivEsc(this.t("iv_write_off_rule"))}</p>${ws.length ? this.table(["of_doc_invoice", "of_col_amount", "iv_col_prepared"], ws.map((w) => { const i = this.L.inv(w.inv)!; return [ivEsc(w.inv), `<span class="of-nowrap">${ivEsc(ivMoney(w.amount, i.currency))}</span>`,
      `${ivEsc(this.name(w.by))}<div class="acl-acts"><button class="secondary" data-act="of:iv:woapprove:${w.id}">${ivEsc(this.t("so_approve"))}</button></div>`]; })) : `<p class="note">${ivEsc(this.t("iv_none_waiting"))}</p>`}`;
    void c;
    return `${this.top("inv_paid")}${recv}${receipts}${credit}${refunds}${wo}`;
  }

  // ---- Credit control --------------------------------------------------------------------------------------------------------------
  private creditPage(): string {
    if (!this.L.invoices.length) return `${this.top("inv_credit")}${this.empty()}`;
    const q = this.L.queue();
    const queue = `<h2>${ivEsc(this.t("iv_queue"))}</h2><p class="note">${ivEsc(this.t("of_credit_rule"))}</p><div class="acl-acts"><button class="primary" data-act="of:iv:tick">${ivEsc(this.t("iv_run_reminders"))}</button></div>
      ${this.ticked ? `<p role="status">${ivEsc(this.t("iv_ticked", { overdue: this.ticked.overdue, reminders: this.ticked.reminders }))}</p>` : ""}
      ${q.length ? this.table(["of_doc_invoice", "of_customer", "of_still_owed", "acl_col_days_late", "iv_col_owner"], q.map((x) => [`<button class="link" data-act="of:iv:openno:${x.no}">${ivEsc(x.no)}</button>${x.disputed ? `<br><span class="note">${ivEsc(this.t("of_state_disputed"))}</span>` : ""}${x.promise ? `<br><span class="note">${ivEsc(this.t("iv_promised", { date: x.promise }))}</span>` : ""}`,
        ivEsc(this.cust(x.customer)?.name ?? ""), `<span class="of-nowrap">${ivEsc(ivMoney(x.open, x.currency))}</span>`, String(x.days), ivEsc(x.owner ? this.name(x.owner) : "")])) : `<p class="note">${ivEsc(this.t("iv_none_late"))}</p>`}`;
    const cs = this.custOpts(), cid = this.pick("s_customer", cs), cust = this.cust(cid)!, curs = [...new Set([cust.currency, ...this.currencies()])], cur = this.pick("s_cur", curs.map((x) => [x, x]));
    const from = /^\d{4}-\d{2}-\d{2}$/.test(this.f["s_from"] ?? "") ? this.f["s_from"]! : `${this.c.today.slice(0, 4)}-01-01`, to = /^\d{4}-\d{2}-\d{2}$/.test(this.f["s_to"] ?? "") ? this.f["s_to"]! : this.c.today;
    const st = this.L.statement(cid, cur, from, to);
    const statement = `<h2>${ivEsc(this.t("of_doc_statement"))}</h2><section class="of-form" aria-label="${ivEsc(this.t("of_doc_statement"))}">${this.select("ivSCust", "s_customer", "of_customer", cs)}${this.select("ivSCur", "s_cur", "gl_f_currency", curs.map((x) => [x, x]))}
      ${this.field("ivSFrom", "s_from", "acl_f_from", "of_hint_date", "numeric")}${this.field("ivSTo", "s_to", "acl_f_to", "of_hint_date", "numeric")}</section>
      ${this.table(["of_col_date", "of_col_what", "acl_col_reference", "of_col_amount", "acl_col_balance"], [[ivEsc(from), ivEsc(this.t("iv_opening")), "", "", `<span class="of-nowrap">${ivEsc(ivMoney(st.opening, cur))}</span>`],
        ...st.rows.map((r) => [ivEsc(r.day), ivEsc(this.t(`iv_st_${r.what}`)), ivEsc(r.ref), `<span class="of-nowrap">${ivEsc(ivMoney(r.amount, cur))}</span>`, `<span class="of-nowrap">${ivEsc(ivMoney(r.balance, cur))}</span>`])])}${this.out("inv_statement")}`;
    return `${this.top("inv_credit")}${queue}${statement}`;
  }

  private gs: DataGrid | null = null;
  private subGrid(): DataGrid { return this.gs ??= new DataGrid("gs", ivdLineCols(this.c.t), 1); }
  /** How often, and until when, in words. */
  private rhythm(s: Subscription): string {
    const e = s.every ?? { unit: "month", n: 1 }, id = IV_RHYTHM.find(([, u, n]) => u === e.unit && n === e.n)?.[0];
    return [id ? this.t(`ivc_e_${id}`) : this.t("ivc_every_n", { n: e.unit === "week" ? e.n * 7 : e.n }), s.ends ? this.t("ivc_until", { date: s.ends }) : "", s.times ? this.t("ivc_of_times", { n: s.billed.length, all: s.times }) : "", s.more?.length ? this.t("ivc_and_items", { n: s.more.length }) : "", s.off && s.billed.length < s.off.times ? `−${ivdPlain(s.off.bp, 2)}%` : ""].filter(Boolean).join(" · ");
  }
  private addSub(c: IvCustomer): void {
    const w = (k: string): string => (this.f[k] ?? "").trim(), num = (k: string): number => (/^\d{1,4}$/.test(w(k)) ? Number(w(k)) : -1), id = this.pick("sub_every", IV_RHYTHM.map(([x]) => [x, ""])), R = IV_RHYTHM.find(([x]) => x === id)!, d = INV_DECIMALS[c.currency] ?? 2, taxes = ivTaxes(w("sub_tax"), this.c.codes?.() ?? null, this.c.today), rows = this.subGrid().filled().map((x) => ivdLine(x, d, this.c.codes?.() ?? null, this.c.today)), bad = rows.find((x) => typeof x === "string"), off = w("sub_off") ? parseAmount(w("sub_off"), 2) : 0;
    if (bad || !taxes || off === null) { this.note = { ok: false, text: this.t(!taxes ? "ivd_why_tax" : off === null ? "ivd_why_off" : bad as string) }; return; }
    const r = this.L.addSubscription({ customer: c.id, text: w("sub_text"), price: this.amount("sub_price", c.currency), tax_bp: taxes.reduce((s, x) => s + x.bp, 0), start: w("sub_start") || this.c.today, ...(id !== "month" ? { every: { unit: R[1], n: id === "days" ? num("sub_n") : R[2] } } : {}), ...(rows.length ? { more: rows as Exclude<(typeof rows)[number], string>[] } : {}), ...(w("sub_times") ? { times: num("sub_times") } : {}), ...(w("sub_ends") ? { ends: w("sub_ends") } : {}), ...(off ? { off: { bp: off, times: w("sub_off_n") ? num("sub_off_n") : 1 } } : {}) });
    this.said(r, "iv_sub_added"); if (r.ok) { this.gs = null; for (const k of ["sub_text", "sub_price", "sub_n", "sub_ends", "sub_times", "sub_off", "sub_off_n"]) delete this.f[k]; }
  }

  // ---- Recurring and use -----------------------------------------------------------------------------------------------------------
  private recurringPage(): string {
    if (!this.L.customers.length) return `${this.top("inv_recurring")}${this.empty()}`;
    const cs = this.custOpts();
    const subs = `<h2>${ivEsc(this.t("iv_subs"))}</h2><p class="note">${ivEsc(this.t("iv_subs_rule"))}</p>${this.L.subs.length ? this.table(["of_customer", "of_item", "of_price", "iv_col_next", "of_col_state"], this.L.subs.map((s) => { const cur = this.cust(s.customer)!.currency; return [ivEsc(this.cust(s.customer)!.name), ivEsc(s.text), `<span class="of-nowrap">${ivEsc(ivMoney(s.price, cur))}</span>`, ivEsc(s.next),
      `${ivEsc(this.t(`iv_sub_${s.state}`))}<br><span class="note">${ivEsc(this.rhythm(s))}</span><div class="acl-acts">${s.state === "active" ? `<button class="link" data-act="of:iv:pause:${s.id}:on">${ivEsc(this.t("iv_pause"))}</button><button class="link" data-act="of:iv:change:${s.id}">${ivEsc(this.t("iv_change_price"))}</button>` : s.state === "paused" ? `<button class="link" data-act="of:iv:pause:${s.id}:off">${ivEsc(this.t("iv_resume"))}</button>` : ""}${s.state === "active" || s.state === "paused" ? `<button class="link" data-act="of:iv:stop:${s.id}">${ivEsc(this.t("ivc_stop"))}</button>` : ""}</div>`]; })) : ""}
      <section class="of-form" aria-label="${ivEsc(this.t("iv_subs"))}">${this.select("ivSubC", "sub_customer", "of_customer", cs)}${this.field("ivSubT", "sub_text", "of_item", "iv_hint_sub")}${this.field("ivSubP", "sub_price", "of_price", "iv_hint_amount", "decimal")}
      ${this.field("ivSubTax", "sub_tax", "iv_f_tax", "iv_hint_tax")}${this.day("ivSubStart", "sub_start", "iv_f_first")}
      ${this.select("ivSubE", "sub_every", "gl_f_every", IV_RHYTHM.map(([id]) => [id, this.t(`ivc_e_${id}`)]))}${(this.f["sub_every"] ?? "month") === "days" ? this.field("ivSubN", "sub_n", "ivc_f_n", "ct_hint_every", "numeric") : ""}${this.day("ivSubEnd", "sub_ends", "ivc_f_ends")}${this.field("ivSubTimes", "sub_times", "bo_times", "ct_hint_every", "numeric")}
      ${this.field("ivSubOff", "sub_off", "ivc_f_first_off", "gl_hint_code", "decimal")}${this.field("ivSubOffN", "sub_off_n", "ivc_f_first_n", "ct_hint_every", "numeric")}<p class="note">${ivEsc(this.t("ivc_first_how"))}</p>
      <details class="ivd-more"><summary>${ivEsc(this.t("ivc_more_items"))}</summary>${this.subGrid().html(this.c.t, ivEsc, "of:iv:grid")}</details>
      <div class="acl-acts"><button class="secondary" data-act="of:iv:addsub">${ivEsc(this.t("iv_add_sub"))}</button><button class="primary" data-act="of:iv:runsubs">${ivEsc(this.t("iv_run_subs"))}</button></div></section>`;
    const use = `<h2>${ivEsc(this.t("iv_use"))}</h2><p class="note">${ivEsc(this.t("iv_use_rule"))}</p><section class="of-form" aria-label="${ivEsc(this.t("iv_use"))}">${this.select("ivUC", "u_customer", "of_customer", cs)}${this.field("ivUQ", "u_qty", "of_quantity", "of_hint_qty", "decimal")}
      <div class="acl-acts"><button class="secondary" data-act="of:iv:meter">${ivEsc(this.t("iv_add_reading"))}</button></div>
      ${this.field("ivUFrom", "u_from", "acl_f_from", "of_hint_date", "numeric")}${this.field("ivUTo", "u_to", "acl_f_to", "of_hint_date", "numeric")}${this.field("ivUBand", "u_band", "iv_f_band", "iv_hint_band", "decimal")}
      ${this.field("ivUP1", "u_p1", "iv_f_price_in", "iv_hint_amount", "decimal")}${this.field("ivUP2", "u_p2", "iv_f_price_over", "iv_hint_amount", "decimal")}${this.select("ivUMode", "u_mode", "iv_f_mode", (IVR as unknown as { usage: { modes: string[] } }).usage.modes.map((m) => [m, this.t(`iv_mode_${m}`)]))}
      <div class="acl-acts"><button class="primary" data-act="of:iv:billuse">${ivEsc(this.t("iv_bill_use"))}</button></div></section>`;
    const plans = [...this.L.stagePlans.entries()];
    const stagesHtml = `<h2>${ivEsc(this.t("iv_stages"))}</h2><p class="note">${ivEsc(this.t("iv_stages_rule"))}</p>${plans.length ? this.table(["of_customer", "gl_dim_project", "of_col_stage", "of_col_amount", "of_col_state"], plans.flatMap(([k, ps]) => { const [cid, proj] = k.split("|") as [string, string], cur = this.cust(cid)!.currency;
        return ps.map((p, n) => [ivEsc(this.cust(cid)!.name), ivEsc(proj), ivEsc(this.t("of_stage_n", { n: n + 1 })), `<span class="of-nowrap">${ivEsc(ivMoney(p.amount, cur))}</span>`, p.billed ? ivEsc(p.billed) : `<button class="secondary" data-act="of:iv:stage:${cid}:${encodeURIComponent(proj)}:${n + 1}">${ivEsc(this.t("iv_bill_stage"))}</button>`]); })) : ""}
      <section class="of-form" aria-label="${ivEsc(this.t("iv_stages"))}">${this.select("ivStC", "st_customer", "of_customer", cs)}${this.field("ivStP", "st_project", "gl_dim_project", "iv_hint_project")}${this.field("ivStT", "st_total", "of_total", "iv_hint_amount", "decimal")}${this.field("ivStS", "st_shares", "iv_f_shares", "iv_hint_shares")}
      <div class="acl-acts"><button class="secondary" data-act="of:iv:stages">${ivEsc(this.t("iv_plan_stages"))}</button></div></section>`;
    return `${this.top("inv_recurring")}${subs}${use}${stagesHtml}`;
  }

  // ---- files from the same figures ---------------------------------------------------------------------------------------------------
  docFor(page: string): OutDoc {
    const root = typeof document !== "undefined" ? document.documentElement : null;
    let title = this.t(`of_page_${page === "inv_statement" ? "inv_credit" : page === "inv_record" ? "inv_list" : page}`), sections: OutDoc["sections"];
    if (page === "inv_record") {
      const i = this.L.inv(this.open)!; title = this.label(i);
      sections = [{ heading: [this.cust(i.customer)?.name, i.address].filter(Boolean).join(" · "), table: { head: [this.t("of_item"), this.t("of_quantity"), this.t("of_price"), this.t("of_tax")], rows: i.lines.map((l) => [l.text, `${ivdPlain(l.qty, 3)}${l.per ? ` ${ivdPer(this.c.t, l.per)}` : ""}`, ivMoney(l.unit, i.currency), l.taxes ? ivdTaxText(l) : `${ivdPlain(l.tax_bp, 2)}%`]) } },
        { heading: this.t("of_total"), table: { head: [this.t("of_net"), this.t("of_tax"), this.t("of_total"), this.t("of_still_owed")], rows: [[ivMoney(i.net, i.currency), ivMoney(i.tax, i.currency), ivMoney(i.total, i.currency), ivMoney(this.L.open(i), i.currency)]] } }];
    } else if (page === "inv_statement") {
      const cid = this.pick("s_customer", this.custOpts()), cust = this.cust(cid)!, cur = this.pick("s_cur", [...new Set([cust.currency, ...this.currencies()])].map((x) => [x, x]));
      const from = this.f["s_from"] ?? `${this.c.today.slice(0, 4)}-01-01`, to = this.f["s_to"] ?? this.c.today, st = this.L.statement(cid, cur, from, to);
      title = `${this.t("of_doc_statement")} ${cust.name}`;
      sections = [{ heading: `${cust.name} · ${cur}`, table: { head: [this.t("of_col_date"), this.t("of_col_what"), this.t("acl_col_reference"), this.t("of_col_amount"), this.t("acl_col_balance")], rows: [[from, this.t("iv_opening"), "", "", ivMoney(st.opening, cur)], ...st.rows.map((r) => [r.day, this.t(`iv_st_${r.what}`), r.ref, ivMoney(r.amount, cur), ivMoney(r.balance, cur)])] } }];
    } else {
      sections = [{ heading: title, table: { head: [this.t("of_doc_invoice"), this.t("of_customer"), this.t("of_total"), this.t("of_still_owed"), this.t("of_col_state")],
        rows: this.L.invoices.map((i) => [this.label(i), this.cust(i.customer)?.name ?? "", ivMoney(i.total, i.currency), i.kind === "invoice" && i.no ? ivMoney(this.L.open(i), i.currency) : "", this.t(`of_state_${i.state}`)]) } }];
    }
    return { title, about: [this.t("of_out_made", { date: this.c.today })], sections, lang: root?.lang || "en", dir: root?.dir === "rtl" ? "rtl" : "ltr", file: `${title} ${this.c.today}` };
  }

  /** Invented customers and invoices for trying the pages, entered through the same actions and labelled Sample. */
  loadSample(): void {
    // The second customer buys in the sample's other currency at a rate from the placeholder table (samplefx.ts); where that
    // table knows no rate between the two currencies, the customer buys in the books' own currency instead, never at a guess.
    const L = this.L, other = sampleOther(L.base), q = sampleQuote(other, L.base);
    const by = "u-amina", eur: Rate | null = q === null ? null : { num: q, den: 10000, source: this.t("iv_sample_rate") };
    if (!L.customers.length) {
      L.addCustomer({ name: this.t("of_sample_customer_1"), currency: L.base, terms: "net_14", channels: ["email"], lang: this.c.lang?.() ?? "en", owner: "u-amina" });
      L.addCustomer({ name: this.t("of_sample_customer_2"), currency: eur ? other : L.base, terms: "net_30", channels: ["email"], lang: this.c.lang?.() ?? "en", owner: "u-jean" });
    }
    if (!L.invoices.length) {
      const [a, b] = L.customers as [IvCustomer, IvCustomer], fx = b.currency === L.base || !eur ? undefined : eur;
      L.issue(L.draft({ customer: a.id, lines: [{ text: this.t("of_sample_item_1"), qty: 5000, unit: 5000, tax_bp: 1800 }] }, by).id!, by);
      L.issue(L.draft({ customer: b.id, lines: [{ text: this.t("of_sample_item_2"), qty: 2000, unit: 160_000, tax_bp: 0 }], ...(fx ? { rate: fx } : {}) }, by).id!, by);
      L.addSubscription({ customer: a.id, text: this.t("of_sample_item_3"), price: 20_000, tax_bp: 1800, start: this.c.today });
      L.runSubscriptions(by);
      const first = L.invoices[0]!;
      L.receive({ customer: a.id, currency: a.currency, amount: Math.floor(first.total / 2), way: "cash", ref: this.t("iv_sample_cash") }, by);
      L.receive({ customer: a.id, currency: a.currency, amount: first.total, way: "bank", ref: this.t("iv_sample_bank") }, by);
      if (fx) L.receive({ customer: b.id, currency: b.currency, amount: 160_000, way: "bank", ref: this.t("iv_sample_bank") }, by);   // half of it comes from abroad and waits
    }
    this.sampleOn = true;
  }

  // ---- acting --------------------------------------------------------------------------------------------------------------------
  /** A payment from abroad: what really arrived, suggested at LynkExchange's rate of now. Left empty, the invoice's own rate counts. */
  private arrivedHtml(r: { id: string; amount: number; currency: string }): string {
    if (r.currency === this.L.base) return ""; const n = this.c.worth?.(r.amount, r.currency, this.L.base) ?? null, d = INV_DECIMALS[this.L.base] ?? 2, eg = n === null ? this.t("iv_hint_amount") : (n / 10 ** d).toFixed(d);
    return `<label class="of-field" for="ivArr${ivEsc(r.id)}"><span>${ivEsc(this.t("iv_f_arrived", { cur: this.L.base }))}</span><input id="ivArr${ivEsc(r.id)}" data-in="of:iv:f:arr_${ivEsc(r.id)}" inputmode="decimal" autocomplete="off" value="${ivEsc(this.f[`arr_${r.id}`] ?? "")}" placeholder="${ivEsc(this.t("of_grid_eg", { x: eg }))}"></label>`;
  }
  private arrivedOf(id: string): number | undefined { return (this.f[`arr_${id}`] ?? "").trim() ? this.amount(`arr_${id}`, this.L.base) : undefined; }
  private amount(key: string, cur: string): number { return parseAmount(this.f[key] ?? "", INV_DECIMALS[cur] ?? 2) ?? -1; }
  /** Handles "of:iv:..." acts; returns false for anything else. */
  act(a: string): boolean {
    if (!a.startsWith("of:iv:")) return false;
    const parts = a.split(":"), [, , k = "", v = "", w = "", x = ""] = parts, who = this.who;
    if (k !== "grid") this.note = null;
    if (k === "sample") { this.loadSample(); this.jump = "inv_list"; }
    else if (k === "go") this.jump = v;
    else if (k === "filter") this.filter = v;
    else if (k === "open") this.open = v;
    else if (k === "openno") { const i = this.L.inv(v); if (i) { this.open = i.id; this.jump = "inv_list"; } }
    else if (k === "back") this.open = "";
    else if (k === "grid") { const rest = parts.slice(3).join(":"), added = rest.startsWith("gf:") ? this.fieldsGrid().act(rest) : rest.startsWith("gs:") ? this.subGrid().act(rest) : this.grid().act(rest); if (added > 0) this.note = { ok: true, text: this.t("of_grid_added", { n: added }) }; }
    else if (k === "save") this.saveNew(v === "issue");
    else if (k === "see") this.look();
    else if (k === "quiet") { const i = this.L.inv(v); if (i) { if (i.quiet) delete i.quiet; else i.quiet = true; } }
    else if (k === "cust") { this.c.toCustomer?.(v); this.jump = "inv_customer"; }
    else if (k === "stop") this.said(this.L.cancel(v), "ag_ok_stopped");
    else if (k === "more") { this.moreOpen = !this.moreOpen; }
    else if (k === "incl") { if (this.f["n_incl"]) delete this.f["n_incl"]; else this.f["n_incl"] = "1"; }
    else if (k === "also") { if (!this.also.delete(v)) this.also.add(v); }
    else if (k === "unfile") this.files.splice(Number(v), 1);
    else if (k === "leave") { this.clearForm(); this.jump = "inv_list"; }
    else if (k === "edit" || k === "copy") { const i = this.L.inv(v); if (i) this.fill(i, k === "edit"); }
    else if (k === "putin") { const x = this.L.items.find((y) => y.id === this.pick("kept", this.L.items.map((y) => [y.id, ""]))); if (x) { const g = this.grid(), row = { text: x.text, qty: "1", per: x.per, price: ivdPlain(x.price, INV_DECIMALS[x.currency] ?? 2), off: "", tax: x.tax }, at = g.rows.findIndex((y) => !(y["text"] ?? "").trim() && !(y["price"] ?? "").trim()); if (at >= 0) g.rows[at] = row; else g.rows.push(row); } }
    else if (k === "keepitems") { const c = this.cust(this.pick("customer", this.custOpts())), rows = this.grid().filled(); let n = 0; for (const y of rows) { const price = parseAmount(y["price"] ?? "", INV_DECIMALS[c?.currency ?? ""] ?? 2); if (c && price !== null && this.L.keepItem({ text: y["text"] ?? "", price, currency: c.currency, per: y["per"] ?? "", tax: (y["tax"] ?? "").trim() }).ok) n++; } this.note = n ? { ok: true, text: this.t("ivd_ok_items", { n }) } : { ok: false, text: this.t("ex_why_empty") }; }
    else if (k === "later") { const x2 = this.L.sendLater(v, this.f["later"] ?? "", who); this.said(x2, x2.id === "awaiting_approval" ? "of_waits_for_approval" : "ivd_ok_later", { date: this.f["later"] ?? "" }); if (x2.ok) delete this.f["later"]; }
    else if (k === "notlater") this.said(this.L.notLater(v), "acl_ok_kept");
    else if (k === "planned") { const x2 = this.L.sendPlanned(); this.note = { ok: !x2.held.length, text: this.t("iv_subs_billed", { n: x2.sent.length }) }; }
    else if (k === "paper") { const i = this.L.inv(w); if (i) this.printed([this.paper(i, v as IvPaperKind, x)]); }
    else if (k === "issue") { const r = this.L.issue(v, who); this.said(r, r.id === "awaiting_approval" ? "of_waits_for_approval" : "iv_issued", { no: r.id ?? "" }); }
    else if (k === "approve") { const r = this.L.approve(v, who); this.said(r, r.id === "later" ? "ivd_ok_later" : "iv_issued", { no: r.id ?? "", date: this.L.inv(v)?.sendOn ?? "" }); }
    else if (k === "drop") { this.said(this.L.dropDraft(v), "iv_dropped"); this.open = ""; }
    else if (k === "addcust") {
      const ch = this.pick("c_channel", [["email", ""], ["sms", ""], ["none", ""]]);
      const r = this.L.addCustomer({ name: this.f["c_name"] ?? "", currency: this.pick("c_cur", IV_CURRENCIES.map((c) => [c, c])), terms: this.pick("c_terms", Object.keys(IVR.terms.library).map((t) => [t, t])), channels: ch === "none" ? [] : [ch], lang: this.c.lang?.() ?? "en", owner: who });
      this.said(r, "iv_customer_added"); if (r.ok) { delete this.f["c_name"]; this.f["customer"] = r.id!; }
    }
    else if (k === "cash") { const i = this.L.inv(v); if (i) { const r = this.L.receive({ customer: i.customer, currency: i.currency, amount: this.amount("cash", i.currency), way: "cash", ref: this.t("of_cash_received"), invoices: [i.no!] }, who); this.said(r, "of_cash_recorded", { amount: ivMoney(this.amount("cash", i.currency), i.currency) }); if (r.ok) delete this.f["cash"]; } }
    else if (k === "cn") { const i = this.L.inv(v); if (i) { const r = this.L.creditNote(i.no!, this.amount("cn_amount", i.currency), this.f["cn_reason"] ?? "", who); this.said(r, "of_credited_note", { amount: ivMoney(this.amount("cn_amount", i.currency), i.currency) }); if (r.ok) { delete this.f["cn_amount"]; delete this.f["cn_reason"]; } } }
    else if (k === "promise") { const i = this.L.inv(v); if (i) this.said(this.L.promise(i.no!, (this.f["promise"] ?? "").trim()), "iv_promise_saved"); }
    else if (k === "dispute") { const i = this.L.inv(v); if (i) this.said(this.L.dispute(i.no!, !i.disputed), "acl_ok_kept"); }
    else if (k === "plan") { const i = this.L.inv(v); if (i) { const n = Number((this.f["plan_n"] ?? "").trim()); this.said(this.L.plan(i.no!, Number.isInteger(n) ? n : 0, (this.f["plan_start"] ?? "").trim()), "iv_plan_saved"); } }
    else if (k === "writeoff") { const i = this.L.inv(v); if (i) this.said(this.L.prepareWriteOff(i.no!, who), "iv_write_off_waiting"); }
    else if (k === "woapprove") this.said(this.L.approveWriteOff(v, who), "iv_written_off");
    else if (k === "receive") {
      const c = this.cust(this.pick("p_customer", this.custOpts()));
      if (c) this.said(this.L.receive({ customer: c.id, currency: c.currency, amount: this.amount("p_amount", c.currency), way: this.pick("p_way", WAYS.map((y) => [y, ""])) as IvWay, ref: this.f["p_ref"] ?? "" }, who), "iv_payment_recorded");
      if (this.note?.ok) { delete this.f["p_amount"]; delete this.f["p_ref"]; }
    }
    else if (k === "confirm") this.said(this.L.confirmReceipt(v, w === "yes", who, w === "yes" ? this.arrivedOf(v) : undefined), w === "yes" ? "iv_payment_confirmed" : "iv_payment_failed");
    else if (k === "refund") this.said(this.L.refund(v, w, this.L.creditOf(v, w), "bank"), "iv_refund_sent");
    else if (k === "refundok") this.said(this.L.confirmRefund(v, w === "yes", who), w === "yes" ? "iv_refund_done" : "iv_payment_failed");
    else if (k === "tick") this.ticked = this.L.tick();
    else if (k === "addsub") {
      const c = this.cust(this.pick("sub_customer", this.custOpts()));
      if (c) this.addSub(c);
    }
    else if (k === "runsubs") { const made = this.L.runSubscriptions(who); this.note = { ok: true, text: this.t("iv_subs_billed", { n: made.length }) }; }
    else if (k === "pause") this.said(this.L.pause(v, w === "on"), "acl_ok_kept");
    else if (k === "change") { const s = this.L.subs.find((y) => y.id === v); if (s) { const cur = this.cust(s.customer)!.currency; this.said(this.L.changePlan(v, this.amount("sub_price", cur), who), "acl_ok_kept"); } }
    else if (k === "meter") { const c = this.cust(this.pick("u_customer", this.custOpts())); if (c) this.said(this.L.meter(c.id, parseAmount(this.f["u_qty"] ?? "", 3) ?? -1), "iv_reading_added"); }
    else if (k === "billuse") {
      const c = this.cust(this.pick("u_customer", this.custOpts()));
      if (c) {
        const band = parseAmount(this.f["u_band"] ?? "", 3), p1 = this.amount("u_p1", c.currency), p2 = this.amount("u_p2", c.currency);
        if (band === null || band <= 0 || p1 < 0 || p2 < 0) this.note = { ok: false, text: this.t("iv_why_bands") };
        else this.said(this.L.billUsage(c.id, (this.f["u_from"] ?? "").trim(), (this.f["u_to"] ?? "").trim(), [{ up_to: band, unit_minor: p1 }, { up_to: null, unit_minor: p2 }], this.pick("u_mode", (IVR as unknown as { usage: { modes: string[] } }).usage.modes.map((m) => [m, ""])), 0, who), "iv_issued", { no: "" });
      }
    }
    else if (k === "stages") {
      const c = this.cust(this.pick("st_customer", this.custOpts()));
      if (c) { const shares = (this.f["st_shares"] ?? "").split(/[,;]/).map((y) => parseAmount(y.trim(), 2) ?? -1); this.said(this.L.milestones(c.id, (this.f["st_project"] ?? "").trim() || "-", this.amount("st_total", c.currency), shares), "iv_stages_saved"); }
    }
    else if (k === "stage") this.said(this.L.billStage(v, decodeURIComponent(w), Number(x), 0, who), "iv_issued", { no: "" });
    else if (k === "out") { const kind = w as OutputKind; if (v === "inv_record" && (kind === "print" || kind === "pdf")) { const i = this.L.inv(this.open); if (i) this.printed([this.paper(i, i.kind === "credit_note" ? "credit_note" : "invoice")]); } else if ((OUTPUT_KINDS as readonly string[]).includes(kind)) deliverOutput(this.docFor(v), kind); }
    return true;
  }
  /** Typing in a LynkInv field; returns true when it was one. */
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:iv:")) return false;
    const rest = key.slice("of:iv:".length);
    if (rest === "who") { if (ACC_PEOPLE.some((p) => p.id === value)) this.who = value; return true; }
    if (rest.startsWith("grid:")) { const g = rest.slice(5); if (g.startsWith("gf:")) this.fieldsGrid().input(g, value); else if (g.startsWith("gs:")) this.subGrid().input(g, value); else this.grid().input(g, value); return true; }
    if (rest.startsWith("f:")) this.f[rest.slice(2)] = value;
    return true;
  }
}
