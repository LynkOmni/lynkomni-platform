/** LynkInv round the customer, on screen (claude/lynkomni-options-lynkinv.md pieces 2 and 3): one customer's page, the words and days of
 *  messages, costs to pass on, invoice reports and proposals. Rules: ts/src/invcare.ts and invlive.ts. Words ivc_ (web/office). Acts
 *  of:ivc:…, typing data-in of:ivc:…. Drawn only here. */
import { IV_OPEN, INV_DECIMALS } from "./invlive.js";
import type { IvCustomer, LiveInvoices } from "./invlive.js";
import { IV_BLANKS, IV_MAILS, LiveInvCare } from "./invcare.js";
import type { IvMail, IvMailKind, IvProposal } from "./invcare.js";
import { INVOICES } from "./invoices.generated.js";
import { IvPicture, ivdEsc, ivdPlain } from "./invdocview.js";
import type { LiveBooks } from "./acclive.js";
import type { LiveSales } from "./saleslive.js";
import { ivPaperPrint } from "./invdoc.js";
import { pictureHtml, printPictures } from "./placeholder.js";
import { printPage } from "./outputs.js";
import { DataGrid } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { noticeHtml } from "./errorbox.js";

type IcT = (k: string, v?: Record<string, string | number>) => string;
export const IVC_PAGES = ["inv_customer", "inv_words", "inv_costs", "inv_sales", "inv_proposals"] as const;
export interface IvcCtx { t: IcT; today: () => string; inv: () => LiveInvoices; books: () => LiveBooks; sales: () => LiveSales; money: (n: number, cur: string) => string; seller: () => string; who: () => string; people: () => string; langs: () => [string, string][]; wordsIn?: (lang: string) => IcT | null; acct: (code: string) => string; openInvoice: (id: string) => void; toList: (made: number) => void }
const ivcSteps = ["before", "friendly", "firm", "final"] as const;

export class IvcView {
  C: LiveInvCare; note: { ok: boolean; text: string } | null = null; private f: Record<string, string> = {}; private shown = ""; private jump: string | null = null;
  private who = ""; private gp: DataGrid | null = null; private kind: IvMailKind = "issued"; private ticked = new Set<string>(); private by: "customer" | "item" | "month" = "customer"; private edit = ""; private open = ""; private pics: Record<number, string> = {}; private at = 0; private qs = new Set<string>(); private parts = 2;
  private pic = new IvPicture("product_photo", 900, (src) => { this.pics[this.at] = src; });
  constructor(private c: IvcCtx) { this.C = new LiveInvCare(c.inv(), c.today); }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  private said(r: { ok: boolean; why?: string }, done: string, v?: Record<string, string | number>): boolean { this.note = r.ok ? { ok: true, text: this.t(done, v) } : { ok: false, text: this.t(r.why ?? "iv_why_state") }; return r.ok; }
  private btn(act: string, word: string, cls = "secondary", v?: Record<string, string | number>): string { return `<button class="${cls}" data-act="of:ivc:${ivdEsc(act)}">${ivdEsc(this.t(word, v))}</button>`; }
  private field(key: string, label: string, hint: string, value = "", mode = "text", type = "text"): string { return `<label class="of-field" for="ivc_${key}"><span>${ivdEsc(this.t(label))}</span><input id="ivc_${key}" type="${type}" data-in="of:ivc:f:${key}" inputmode="${mode}" autocomplete="off" value="${ivdEsc(this.f[key] ?? value)}" placeholder="${ivdEsc(this.t("of_grid_eg", { x: hint }))}"></label>`; }
  private area(key: string, label: string, hint: string, value = "", rows = 3): string { return `<label class="of-field" for="ivc_${key}"><span>${ivdEsc(this.t(label))}</span><textarea id="ivc_${key}" rows="${rows}" maxlength="2000" data-draft="inv-care-${key}" data-in="of:ivc:f:${key}" placeholder="${ivdEsc(this.t("of_grid_eg", { x: hint }))}">${ivdEsc(this.f[key] ?? value)}</textarea></label>`; }
  private select(key: string, label: string, value: string, opts: readonly (readonly [string, string])[]): string { return `<label class="of-field" for="ivc_${key}"><span>${ivdEsc(this.t(label))}</span><select id="ivc_${key}" data-in="of:ivc:s:${key}">${opts.map(([v, w]) => `<option value="${ivdEsc(v)}"${v === value ? " selected" : ""}>${ivdEsc(w)}</option>`).join("")}</select></label>`; }
  private table(head: string[], rows: string[][], num: number[] = []): string { return `<div class="dg-wrap"><table class="of-table of-stack"><thead><tr>${head.map((h, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${ivdEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${ivdEsc(this.t(head[i]!))}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; }
  private $ = (n: number, cur: string): string => `<span class="of-nowrap">${ivdEsc(this.c.money(n, cur))}</span>`;
  draw(page: string): string {
    if (page !== this.shown) { if (this.shown) this.note = null; this.shown = page; }
    const n = this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") }) : "", top = `<h1>${ivdEsc(this.t(`of_page_${page}`))}</h1>${this.c.people()}${n}`;
    if (!this.c.inv().customers.length) return `${top}<div class="of-empty"><p>${ivdEsc(this.t("iv_first"))}</p><div class="acl-acts"><button class="primary" data-act="of:iv:go:inv_new">${ivdEsc(this.t("of_page_inv_new"))}</button><button class="secondary" data-act="of:iv:sample">${ivdEsc(this.t("pl_load_sample"))}</button></div></div>`;
    return `${top}${page === "inv_customer" ? this.customer() : page === "inv_words" ? this.words() : page === "inv_costs" ? this.costs() : page === "inv_sales" ? this.reports() : this.props()}`;
  }
  private custs = (): [string, string][] => this.c.inv().customers.map((x) => [x.id, `${x.name} · ${x.currency}`]);
  private cust(): IvCustomer { const L = this.c.inv(); return L.customer(this.who) ?? L.customers[0]!; }

  // ---- one customer --------------------------------------------------------------------------------------------------------------------
  /** From another page: this customer. */
  show(id: string): void { this.pickCustomer(id); }
  private pickCustomer(id: string): void { this.who = id; this.gp = null; for (const k of Object.keys(this.f)) if (k.startsWith("c_")) delete this.f[k]; }
  private grid(): DataGrid { return this.gp ??= (() => { const g = new DataGrid("ivcp", [{ key: "name", label: "crl_f_name", kind: "text", hint: "fa_sample_staff_4" }, { key: "job", label: "ivc_f_job", kind: "text", hint: "acl_f_buyer" }, { key: "email", label: "of_field_email", kind: "text", eg: "ama@example.com" }, { key: "phone", label: "crl_f_phone", kind: "text", format: "phone" }, { key: "gets", label: "ivc_f_gets", kind: "choice", options: [["yes", this.t("acl_yes")], ["no", this.t("acl_no")]] }], 1), P = this.cust().people ?? []; if (P.length) g.rows = P.map((x) => ({ name: x.name, job: x.job, email: x.email, phone: x.phone ?? "", gets: x.gets ? "yes" : "no" })); return g; })(); }
  private customer(): string {
    const L = this.c.inv(), c = this.cust(), cur = c.currency, I = L.invoices.filter((i) => i.customer === c.id), open = I.filter((i) => i.kind === "invoice" && i.no && IV_OPEN.includes(i.state) && L.open(i) > 0), late = open.filter((i) => i.due! < this.c.today()), year = this.c.today().slice(0, 4), sold = this.C.sold("customer", `${year}-01-01`, this.c.today(), cur).find((x) => x.key === c.id)?.amount ?? 0, days = this.C.daysToPay("0000-01-01", this.c.today()).find((x) => x.customer === c.id), credit = L.creditOf(c.id, cur), sum = (a: typeof open): number => a.reduce((s, i) => s + L.open(i), 0);
    const card = (w: string, v: string): string => `<div class="card"><span>${ivdEsc(this.t(w))}</span><strong>${v}</strong></div>`;
    const lists = `<h2>${ivdEsc(this.t("of_page_inv_list"))}</h2>${I.length ? this.table(["of_doc_invoice", "of_col_date", "of_total", "of_still_owed", "of_col_state"], I.slice(-20).reverse().map((i) => [`<button class="link" data-act="of:ivc:inv:${i.id}">${ivdEsc(i.no ?? this.t("of_state_draft"))}</button>`, ivdEsc(i.issued ?? ""), this.$(i.total, i.currency), i.kind === "invoice" && i.no ? this.$(L.open(i), i.currency) : "", ivdEsc(this.t(`of_state_${i.state}`))]), [2, 3]) : `<p class="note">${ivdEsc(this.t("of_no_invoices"))}</p>`}`;
    const told = L.comms.filter((x) => x.customer === c.id).slice(-10).reverse();
    return `${this.select("who", "of_customer", c.id, this.custs())}<div class="cards">${card("of_still_owed", this.$(sum(open), cur))}${card("of_case_late", this.$(sum(late), cur))}${card("ivc_sold_year", this.$(sold, cur))}${credit ? card("prp_paid_ahead", this.$(credit, cur)) : ""}${days ? card("ak_pays_after", ivdEsc(this.t("acl_terms_days", { n: days.days }))) : ""}</div>
      ${lists}<h2>${ivdEsc(this.t("ivc_details"))}</h2><section class="of-form ivc-grid" aria-label="${ivdEsc(this.t("ivc_details"))}">${this.field("c_name", "of_customer", this.t("of_hint_customer"), c.name)}${this.select("lang", "ivc_f_lang", this.f["c_lang"] ?? c.lang, this.c.langs())}${this.select("terms", "iv_f_terms", this.f["c_terms"] ?? c.terms, Object.keys((INVOICES as unknown as { terms: { library: Record<string, unknown> } }).terms.library).map((x) => [x, this.t(`iv_term_${x}`)]))}
        ${this.select("channel", "iv_f_channel", this.f["c_channel"] ?? c.channels[0] ?? "none", [["email", this.t("crl_ch_email")], ["sms", this.t("crl_ch_sms")], ["none", this.t("iv_no_channel")]])}${this.field("c_tax", "so_f_taxno", "123456789", c.taxNo ?? "")}${this.area("c_address", "crl_f_address", this.t("crl_hint_address"), c.address ?? "", 2)}${this.area("c_goods", "ivd_f_to", this.t("crl_hint_address"), c.goods ?? "", 2)}
        ${this.field("c_off", "so_f_disc", "5", c.off_bp ? ivdPlain(c.off_bp, 2) : "", "decimal")}${this.field("c_early", "ivc_f_early", "2", c.early ? ivdPlain(c.early.bp, 2) : "", "decimal")}${this.field("c_early_days", "cd_f_days", "10", c.early ? String(c.early.days) : "", "numeric")}
        <label class="of-check"><input type="checkbox" data-act="of:ivc:quiet"${c.quiet ? " checked" : ""}><span>${ivdEsc(this.t("ivc_quiet"))}</span></label></section>
      <h2>${ivdEsc(this.t("ivc_people"))}</h2><p class="note">${ivdEsc(this.t("ivc_people_how"))}</p>${this.grid().html(this.t, ivdEsc, "of:ivc:grid")}<div class="acl-acts">${this.btn("save", "acl_save", "primary")}</div>
      <h2>${ivdEsc(this.t("iv_history"))}</h2>${told.length ? this.table(["of_col_date", "of_col_what", "of_doc_invoice"], told.map((x) => [ivdEsc(x.at), ivdEsc(this.t(`iv_comm_${x.kind}`)), ivdEsc(x.inv ?? "–")])) : `<p class="note">${ivdEsc(this.t("iv_none_told"))}</p>`}`;
  }
  private save(): void {
    const c = this.cust(), g = this.grid(), v = (k: string, now: string): string => (this.f[`c_${k}`] ?? now).trim(), off = parseAmount(v("off", c.off_bp ? ivdPlain(c.off_bp, 2) : "") || "0", 2), early = parseAmount(v("early", c.early ? ivdPlain(c.early.bp, 2) : "") || "0", 2), days = v("early_days", c.early ? String(c.early.days) : ""), ch = v("channel", c.channels[0] ?? "none");
    const people = g.filled().map((r) => ({ name: (r["name"] ?? "").trim(), job: (r["job"] ?? "").trim(), email: (r["email"] ?? "").trim(), phone: (r["phone"] ?? "").trim(), gets: r["gets"] !== "no" }));
    if (this.said(this.c.inv().changeCustomer(c.id, { name: v("name", c.name), lang: v("lang", c.lang), terms: v("terms", c.terms), channels: ch === "none" ? [] : [ch], taxNo: v("tax", c.taxNo ?? ""), address: v("address", c.address ?? ""), goods: v("goods", c.goods ?? ""), off_bp: off ?? -1, early: { bp: early ?? -1, days: early ? (/^\d{1,3}$/.test(days) ? Number(days) : -1) : 0 }, people }), "acl_ok_kept")) this.pickCustomer(c.id);
  }

  // ---- words and days ------------------------------------------------------------------------------------------------------------------
  private ours(k: IvMailKind, t: IcT = this.t): IvMail { return { subject: t(`ivc_m_${k}_s`), text: `${t("ivc_m_hello")}\n${t(`ivc_m_${k}_t`)}\n{business}` }; }
  private words(): string {
    const L = this.c.inv(), k = this.kind, now = this.C.mails[k] ?? this.ours(k), cur = L.base, typed = { subject: this.f["m_s"] ?? now.subject, text: this.f["m_t"] ?? now.text }, inv = L.invoices.filter((i) => i.kind === "invoice" && i.no).at(-1), c = inv ? L.customer(inv.customer)! : this.cust(), was = this.C.mails[k], own = !!was || this.f["m_s"] !== undefined || this.f["m_t"] !== undefined, told = own ? typed : this.ours(k, this.c.wordsIn?.(c.lang) ?? this.t), see = (() => { this.C.mails[k] = told; const m = this.C.mail(k, told, { name: c.name, no: inv?.no ?? L.peek("INV"), amount: this.c.money(inv ? L.open(inv) || inv.total : 10 ** (INV_DECIMALS[cur] ?? 2) * 100, inv?.currency ?? cur), date: inv?.due ?? this.c.today(), business: this.c.seller() }); if (was) this.C.mails[k] = was; else delete this.C.mails[k]; return m; })(), to = this.C.to(c), R = L.reminders.reminders, day = (s: (typeof ivcSteps)[number]): number => (s === "before" ? R.before_due_days : R.steps.find((x) => x.step === s)!.after_due_days);
    return `<h2>${ivdEsc(this.t("ivc_days_h"))}</h2><p class="note">${ivdEsc(this.t("ivc_days_how"))}</p><section class="of-form ivc-grid" aria-label="${ivdEsc(this.t("ivc_days_h"))}">${ivcSteps.map((s) => this.field(`d_${s}`, `ivc_k_reminder_${s}`, String(day(s)), String(day(s)), "numeric").replace("</span>", ` · ${ivdEsc(this.t(s === "before" ? "ivc_f_n" : "acl_col_days_late"))}</span>`)).join("")}<div class="acl-acts">${this.btn("days", "acl_save", "primary")}</div></section>
      <h2>${ivdEsc(this.t("of_messages"))}</h2>${this.select("kind", "gw_fld_message", k, IV_MAILS.map((x) => [x, this.t(`ivc_k_${x}`)]))}<section class="of-form ivc-grid" aria-label="${ivdEsc(this.t("of_messages"))}">${this.field("m_s", "ca_f_title", this.ours(k).subject, now.subject)}${this.area("m_t", "sd_col_text", this.ours(k).text, now.text, 6)}<p class="note">${ivdEsc(this.t("ivc_blanks", { list: IV_BLANKS.map((b) => `{${b}}`).join(" ") }))}</p><div class="acl-acts">${this.btn("mail", "acl_save", "primary")}${was ? this.btn("unmail", "ivc_ours_again") : ""}</div></section>
      <h2>${ivdEsc(this.t("ivd_as_customer"))}</h2><div class="card ivc-mail"><p class="note">${ivdEsc(this.t("ivc_goes_to", { list: to.length ? to.join(", ") : c.name }))}</p><p><strong><bdi>${ivdEsc(see.subject)}</bdi></strong></p>${see.text.split("\n").map((x) => `<p><bdi>${ivdEsc(x)}</bdi></p>`).join("")}</div>`;
  }

  // ---- costs to pass on ----------------------------------------------------------------------------------------------------------------
  private costs(): string {
    const L = this.C.costs(this.c.books()), cur = this.c.inv().base;
    if (!L.length) return `<div class="of-empty"><p>${ivdEsc(this.t("ivc_costs_none"))}</p><div class="acl-acts"><button class="secondary" data-act="of:go:acc_record">${ivdEsc(this.t("acl_first"))}</button></div></div>`;
    const ids = new Set(L.map((x) => x.id)); for (const x of this.ticked) if (!ids.has(x)) this.ticked.delete(x);
    return `<p class="note">${ivdEsc(this.t("ivc_costs_how"))}</p>${this.table(["of_col_what", "of_col_date", "of_col_amount"], L.map((x) => [`<label class="of-check"><input type="checkbox" data-act="of:ivc:tick:${ivdEsc(x.id)}"${this.ticked.has(x.id) ? " checked" : ""}><span>${ivdEsc(this.c.acct(x.account))}${x.what ? ` · <bdi>${ivdEsc(x.what)}</bdi>` : ""}</span></label>`, ivdEsc(x.date), this.$(x.amount, cur)]), [2])}
      <section class="of-form ivc-grid" aria-label="${ivdEsc(this.t("of_page_inv_costs"))}">${this.select("who", "of_customer", this.cust().id, this.custs())}${this.field("k_add", "ivc_f_add", "10", "", "decimal")}${this.field("k_tax", "iv_f_tax", "18", "", "decimal")}<div class="acl-acts">${this.btn("pass", "ivc_pass", "primary", { n: this.ticked.size })}</div></section>`;
  }

  // ---- reports ---------------------------------------------------------------------------------------------------------------------------
  private reports(): string {
    const L = this.c.inv(), curs = [...new Set([L.base, ...L.invoices.map((i) => i.currency)])], cur = curs.includes(this.f["r_cur"] ?? "") ? this.f["r_cur"]! : curs[0]!, day = (k: string, d: string): string => (/^\d{4}-\d{2}-\d{2}$/.test(this.f[k] ?? "") ? this.f[k]! : d), from = day("r_from", `${this.c.today().slice(0, 4)}-01-01`), to = day("r_to", this.c.today()), S = this.C.sold(this.by, from, to, cur), T = this.C.tax(from, to, cur), D = this.C.daysToPay(from, to), Q = this.C.quotes(this.c.sales(), from, to), W = this.C.coming(8, cur), all = S.reduce((s, x) => s + x.amount, 0);
    return `<section class="of-form ivc-grid" aria-label="${ivdEsc(this.t("of_page_inv_sales"))}">${this.field("r_from", "acl_f_from", this.t("of_hint_date"), from, "numeric", "date")}${this.field("r_to", "acl_f_to", this.t("of_hint_date"), to, "numeric", "date")}${curs.length > 1 ? this.select("r_cur", "gl_f_currency", cur, curs.map((x) => [x, x])) : ""}</section>
      <h2>${ivdEsc(this.t("ivc_sold"))}</h2><div class="pk-chips" role="group" aria-label="${ivdEsc(this.t("ivc_sold"))}">${(["customer", "item", "month"] as const).map((x) => `<button class="pk-chip" aria-pressed="${x === this.by}" data-act="of:ivc:by:${x}">${ivdEsc(this.t(`ivc_by_${x}`))}</button>`).join("")}</div>${S.length ? this.table([this.by === "customer" ? "of_customer" : this.by === "item" ? "of_item" : "of_col_month", "ho_how_many", "of_net"], [...S.map((x) => [`<bdi>${ivdEsc(x.name || this.t("ak_notes_c"))}</bdi>`, String(x.n), this.$(x.amount, cur)]), [`<strong>${ivdEsc(this.t("of_total"))}</strong>`, "", `<strong>${this.$(all, cur)}</strong>`]], [1, 2]) : `<p class="note">${ivdEsc(this.t("ivc_nothing"))}</p>`}
      <h2>${ivdEsc(this.t("ivc_tax"))}</h2>${T.length ? this.table(["of_tax", "of_net", "of_tax"], T.map((x) => [ivdEsc(x.name), this.$(x.net, cur), this.$(x.tax, cur)]), [1, 2]) : `<p class="note">${ivdEsc(this.t("ivc_nothing"))}</p>`}
      <h2>${ivdEsc(this.t("ivc_topay"))}</h2>${D.length ? this.table(["of_customer", "acl_f_invoices_paid", "so_f_terms", "ivc_col_late"], D.map((x) => [ivdEsc(x.name), String(x.n), String(x.days), String(x.late)]), [1, 2, 3]) : `<p class="note">${ivdEsc(this.t("ivc_nothing"))}</p>`}
      <h2>${ivdEsc(this.t("so_quotes"))}</h2>${this.table(["so_quotes", "ho_how_many", "of_net"], (["won", "lost", "open"] as const).map((k) => [ivdEsc(this.t(`ivc_q_${k}`)), String(Q[k].n), this.$(Q[k].amount, L.base)]), [1, 2])}
      <h2>${ivdEsc(this.t("ivc_coming"))}</h2><p class="note">${ivdEsc(this.t("ivc_coming_how"))}</p>${this.table(["bu_col_week", "of_still_owed", "ivc_col_repeats"], W.map((x) => [`<bdi>${ivdEsc(`${x.from} – ${x.to}`)}</bdi>`, this.$(x.owed, cur), this.$(x.repeats, cur)]), [1, 2])}`;
  }

  // ---- proposals --------------------------------------------------------------------------------------------------------------------------
  private paper(p: IvProposal): string {
    const S = this.c.sales(), K = this.c.inv().look, one = p.quotes.length === 1;
    return `<article class="ivp ivp-${K.layout}" data-names="off"><header class="ivp-top"><div class="ivp-seller">${K.logo ? pictureHtml(K.logo, this.c.seller(), "3 / 1") : ""}<span class="ivp-first"><bdi>${ivdEsc(this.c.seller())}</bdi></span></div><div class="ivp-title"><strong><bdi>${ivdEsc(p.title)}</bdi></strong><span><bdi>${ivdEsc(p.customer)}</bdi></span></div></header>
      ${p.parts.map((x) => `<section class="ivc-part">${x.heading ? `<h3><bdi>${ivdEsc(x.heading)}</bdi></h3>` : ""}${x.picture ? pictureHtml(x.picture, x.heading || p.title) : ""}${x.text ? x.text.split("\n").map((y) => `<p><bdi>${ivdEsc(y)}</bdi></p>`).join("") : ""}</section>`).join("")}
      ${p.quotes.map((n, k) => { const q = S.quotes.find((x) => x.no === n)!; return `<section class="ivc-part"><h3>${ivdEsc(one ? n : this.t("ivc_option", { n: k + 1 }))}</h3><table class="ivp-lines"><thead><tr><th>${ivdEsc(this.t("of_item"))}</th><th class="n">${ivdEsc(this.t("of_quantity"))}</th><th class="n">${ivdEsc(this.t("of_net"))}</th></tr></thead><tbody>${q.lines.map((l) => `<tr><td><bdi>${ivdEsc(l.sku)}</bdi></td><td class="n">${ivdEsc(ivdPlain(l.qty, 3))}</td><td class="n">${ivdEsc(this.c.money(S.lineNet(l, q.orderDiscBp), this.c.inv().base))}</td></tr>`).join("")}</tbody></table><dl class="ivp-sums"><div class="ivp-last"><dt>${ivdEsc(this.t("of_net"))}</dt><dd>${ivdEsc(this.c.money(this.C.net(S, q), this.c.inv().base))}</dd></div></dl>${p.chosen === n ? `<p class="ivp-draft">${ivdEsc(this.t("ivc_p_chosen"))}</p>` : ""}</section>`; }).join("")}</article>`;
  }
  private props(): string {
    const S = this.c.sales(), names = [...new Set(S.quotes.filter((q) => !["revised", "converted"].includes(q.state)).map((q) => q.customer))], P = this.C.proposals, one = P.find((p) => p.id === this.open);
    if (one) return `<div class="acl-acts">${this.btn("back", "of_back_to_list", "link")}</div><p>${ivdEsc(this.t(`ivc_p_${one.state}`))}</p><div class="acl-acts">${one.state === "draft" ? `${this.btn("send", "sd_send_answer", "primary")}${this.btn("change", "ivd_change")}` : ""}${one.state === "sent" ? `${one.quotes.map((n, k) => `<button class="secondary" data-act="of:ivc:take:${ivdEsc(n)}">${ivdEsc(this.t("ivc_take") + (one.quotes.length > 1 ? " · " + this.t("ivc_option", { n: k + 1 }) : ""))}</button>`).join("")}${this.btn("take:", "ivc_take_none")}` : ""}${this.btn("print", "ivc_print")}</div>${this.paper(one)}`;
    const list = P.length ? this.table(["ct_f_title", "of_customer", "of_col_state"], P.slice().reverse().map((p) => [`<button class="link" data-act="of:ivc:open:${p.id}"><bdi>${ivdEsc(p.title)}</bdi></button>`, ivdEsc(p.customer), ivdEsc(this.t(`ivc_p_${p.state}`))])) : `<p class="note">${ivdEsc(this.t("ivc_p_none"))}</p>`;
    if (!names.length) return `<p class="note">${ivdEsc(this.t("ivc_p_how"))}</p>${list}<div class="of-empty"><p>${ivdEsc(this.t("ivc_p_first"))}</p><div class="acl-acts"><button class="primary" data-act="of:go:so_orders">${ivdEsc(this.t("of_page_so_orders"))}</button></div></div>`;
    const name = names.includes(this.f["p_cust"] ?? "") ? this.f["p_cust"]! : names[0]!, Q = S.quotes.filter((q) => q.customer === name && !["revised", "converted", "rejected", "expired"].includes(q.state));
    return `<p class="note">${ivdEsc(this.t("ivc_p_how"))}</p>${list}<h2>${ivdEsc(this.t(this.edit ? "ivd_change" : "ivc_p_new"))}</h2><section class="of-form ivc-grid" aria-label="${ivdEsc(this.t("ivc_p_new"))}">${this.select("p_cust", "of_customer", name, names.map((x) => [x, x]))}${this.field("p_title", "ct_f_title", this.t("prp_new_roof"))}<fieldset class="ivd-also"><legend>${ivdEsc(this.t("ivc_p_pick"))}</legend><div class="ivd-ticks">${Q.map((q) => `<label class="of-check"><input type="checkbox" data-act="of:ivc:q:${ivdEsc(q.no)}"${this.qs.has(q.no) ? " checked" : ""}><span>${ivdEsc(q.no)} · ${ivdEsc(this.c.money(this.C.net(S, q), this.c.inv().base))}</span></label>`).join("")}</div></fieldset></section>
      ${Array.from({ length: this.parts }, (_, k) => `<section class="of-form ivc-grid" aria-label="${ivdEsc(this.t("ivc_part", { n: k + 1 }))}"><h3>${ivdEsc(this.t("ivc_part", { n: k + 1 }))}</h3>${this.field(`p_h${k}`, "gw_b_heading", this.t("ivc_eg_heading"))}${this.area(`p_x${k}`, "fb_f_text", this.t("ivc_eg_heading"))}<label class="of-field" for="ivcPic${k}"><span>${ivdEsc(this.t("ivc_f_picture"))}</span><input id="ivcPic${k}" type="file" accept="image/png,image/jpeg,image/webp" data-file="of:ivc:pic:${k}"></label>${this.at === k ? this.pic.html(this.t, "of:ivc:mend", `ivcPic${k}`) : ""}${this.pics[k] ? `<div class="ivc-thumb">${pictureHtml(this.pics[k], this.t("ivc_f_picture"), "4 / 3")}</div><div class="acl-acts">${this.btn(`nopic:${k}`, "of_grid_remove_short", "link")}</div>` : ""}</section>`).join("")}
      <div class="acl-acts">${this.parts < 12 ? this.btn("part", "ivc_add_part") : ""}${this.btn("propose", "acl_save", "primary")}</div>`;
  }
  private propose(): void {
    const names = this.c.sales().quotes.map((q) => q.customer), name = names.includes(this.f["p_cust"] ?? "") ? this.f["p_cust"]! : [...new Set(this.c.sales().quotes.filter((q) => !["revised", "converted"].includes(q.state)).map((q) => q.customer))][0] ?? "";
    const r = this.C.propose({ customer: name, title: this.f["p_title"] ?? "", parts: Array.from({ length: this.parts }, (_, k) => ({ heading: this.f[`p_h${k}`] ?? "", text: this.f[`p_x${k}`] ?? "", picture: this.pics[k] ?? null })), quotes: [...this.qs] }, this.c.sales(), this.edit);
    if (this.said(r, "acl_ok_kept")) { this.open = r.id!; this.clear(); }
  }
  private clear(): void { this.edit = ""; this.parts = 2; this.pics = {}; this.qs.clear(); this.pic.probs = null; for (const k of Object.keys(this.f)) if (k.startsWith("p_")) delete this.f[k]; }

  // ---- acting ------------------------------------------------------------------------------------------------------------------------------
  act(a: string): boolean {
    if (!a.startsWith("of:ivc:")) return false; const p = a.split(":"), k = p[2] ?? "", v = p.slice(3).join(":"), L = this.c.inv(), one = this.C.proposals.find((x) => x.id === this.open); if (k !== "grid") this.note = null;
    if (k === "grid") this.grid().act(v);
    else if (k === "save") this.save();
    else if (k === "quiet") { const c = this.cust(); L.changeCustomer(c.id, { quiet: !c.quiet }); }
    else if (k === "inv") { this.c.openInvoice(v); this.jump = "inv_list"; }
    else if (k === "days") { const n = (s: string): number => { const x = (this.f[`d_${s}`] ?? "").trim(), R = L.reminders.reminders; return x === "" ? (s === "before" ? R.before_due_days : R.steps.find((y) => y.step === s)!.after_due_days) : /^\d{1,3}$/.test(x) ? Number(x) : -1; }; if (this.said(L.setReminders({ before: n("before"), friendly: n("friendly"), firm: n("firm"), final: n("final") }), "acl_ok_kept")) for (const s of ivcSteps) delete this.f[`d_${s}`]; }
    else if (k === "mail") { const now = this.C.mails[this.kind] ?? this.ours(this.kind); if (this.said(this.C.setMail(this.kind, { subject: this.f["m_s"] ?? now.subject, text: this.f["m_t"] ?? now.text }), "acl_ok_kept")) { delete this.f["m_s"]; delete this.f["m_t"]; } }
    else if (k === "unmail") { delete this.C.mails[this.kind]; delete this.f["m_s"]; delete this.f["m_t"]; }
    else if (k === "tick") { if (!this.ticked.delete(v)) this.ticked.add(v); }
    else if (k === "pass") { const add = parseAmount((this.f["k_add"] ?? "").trim() || "0", 2), tax = parseAmount((this.f["k_tax"] ?? "").trim() || "0", 2), all = this.C.costs(this.c.books()).filter((x) => this.ticked.has(x.id)), r = add === null || tax === null || tax > 10000 ? { ok: false, why: "ivc_why_add" } : this.C.passOn({ customer: this.cust().id, costs: all.map((x) => ({ id: x.id, amount: x.amount, text: [this.c.acct(x.account), x.date].join(" · ") })), addBp: add, taxBp: tax }, this.c.who()); if (this.said(r, "ivd_ok_many", { n: 1 })) { this.ticked.clear(); this.c.toList(1); this.jump = "inv_list"; } }
    else if (k === "by") this.by = v === "item" || v === "month" ? v : "customer";
    else if (k === "open") this.open = v; else if (k === "back") this.open = "";
    else if (k === "part") this.parts = Math.min(12, this.parts + 1);
    else if (k === "q") { if (!this.qs.delete(v)) this.qs.add(v); }
    else if (k === "nopic") delete this.pics[Number(v)];
    else if (k === "mend") { if (this.pic.mend(v)) this.note = { ok: true, text: this.t("bd_asked") }; }
    else if (k === "propose") this.propose();
    else if (one && k === "send") this.said(this.C.sendProposal(one.id, this.c.sales()), "ivc_p_sent");
    else if (one && k === "take") this.said(this.C.choose(one.id, v || null, this.c.sales()), "acl_ok_kept");
    else if (one && k === "change") { this.clear(); this.edit = one.id; this.f["p_cust"] = one.customer; this.f["p_title"] = one.title; this.parts = Math.max(2, one.parts.length); one.parts.forEach((x, n) => { this.f[`p_h${n}`] = x.heading; this.f[`p_x${n}`] = x.text; if (x.picture) this.pics[n] = x.picture; }); this.qs = new Set(one.quotes); this.open = ""; }
    else if (one && k === "print") { const root = typeof document !== "undefined" ? document.documentElement : null; if (root) printPage(ivPaperPrint([], root.lang || "en", root.dir === "rtl" ? "rtl" : "ltr").replace("<title></title>", `<title>${ivdEsc(one.title)}</title>`).replace("</body>", `${printPictures(this.paper(one))}</body>`)); }
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:ivc:")) return false; const rest = key.slice(7);
    if (rest.startsWith("grid:")) this.grid().input(rest.slice(5), value);
    else if (rest === "s:who") this.pickCustomer(value);
    else if (rest === "s:kind") { this.kind = (IV_MAILS as readonly string[]).includes(value) ? value as IvMailKind : "issued"; delete this.f["m_s"]; delete this.f["m_t"]; }
    else if (["s:lang", "s:terms", "s:channel"].includes(rest)) this.f[`c_${rest.slice(2)}`] = value;
    else if (rest === "s:p_cust") { this.f["p_cust"] = value; this.qs.clear(); }
    else if (rest.startsWith("s:") || rest.startsWith("f:")) this.f[rest.slice(2)] = value;
    return true;
  }
  /** A picture for a part of a proposal. */
  async fileIn(key: string, bytes: Uint8Array): Promise<boolean> { if (!key.startsWith("of:ivc:pic:")) return false; this.at = Number(key.slice(11)); this.note = null; await this.pic.take(bytes); return true; }
}
