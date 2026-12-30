/** LynkInv's customer portal on the business side (enterprise step 7, Johnny's ERP-03B; catalog/portal.v1.json): the buyer's people
 *  invited to the business's customer companies with their roles, the requests waiting for the business (disputes to settle by a
 *  credit note or a reason, plans to approve), the payments sent to the provider, and the log of every view and action, refusals
 *  included; and "As your buyer sees it", the very page the buyer has in their own account (ts/src/portalbuyer.ts). Pages are drawn
 *  only here, on the portal engine (ts/src/portallive.ts) over LynkInv's own records and its order engine, handed in, so what the
 *  buyer sees is what LynkInv and LynkAcc hold. Words live in web/office (prefix pa_) and web/portal (pt_). The host binds data-act
 *  (of:pa:...) and data-in (of:pa:...). */
import { LivePortal } from "./portallive.js";
import type { PtRole, PtView, PtReason } from "./portallive.js";
import type { LiveInvoices, IvWay } from "./invlive.js";
import { INV_DECIMALS } from "./invlive.js";
import { FORMAT_HINTS } from "./hints.js";
import type { LiveSales } from "./saleslive.js";
import { deliverOutput, OUTPUT_KINDS } from "./outputs.js";
import { ptBuyerHtml, ptLinkHtml, ptMay, ptStatementDoc, PT_CE } from "./portalbuyer.js";
import type { PtDirectory } from "./portallive.js";
import { PORTAL } from "./portal.generated.js";
import { noticeHtml } from "./errorbox.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface PaCtx { t: Tf; money: (minor: number) => string; icon: (id: string) => string; today: string; dark?: () => boolean; lang?: () => string; rtl?: () => boolean; inv: () => LiveInvoices; sales: () => LiveSales | null }
export const PA_PAGES = ["iv_portal", "iv_portal_buyer", "iv_portal_join", "iv_portal_collect"] as const;
const paEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The business's own people on these pages (the same team as LynkInv's other pages); a person's name is never translated. */
const PA_STAFF: readonly { id: string; name: string }[] = [{ id: "u-owner", name: "of_role_owner" }, { id: "u-jean", name: "of_sample_staff_2" }, { id: "u-amina", name: "of_sample_staff_1" }];
/** The sample buyer accounts (sample names, never translated). */
const PA_ACCOUNTS: Record<string, string> = { "acct-nadia": "Nadia", "acct-ben": "Ben", "acct-vic": "Vic", "acct-omar": "Omar", "lee@northwind.example": "Lee" };
/** The sample company directory (the staff_directory connector): it confirms only accounts on the sample domain. */
/** Words this page shares with others: written once, under the other key. */
const PA_SAME: Record<string, string> = {
  pa_accept: "cm_accept", pa_certificates: "sc_col_certificates", pa_col_cap: "sc_f_cap", pa_col_ends: "ct_col_ends", pa_col_line: "of_col_line", pa_col_qty: "of_quantity",
  pa_col_tax: "of_page_acc_tax", pa_col_text: "of_item", pa_col_unit: "acl_f_unit_price", pa_delivery: "of_sample_item_1", pa_link_ended: "ct_st_terminated", pa_link_open: "acl_dispute_open",
  pa_link_stopped: "ag_state_stopped", pa_ok_saved: "fb_ok_saved", pa_ok_stopped: "ag_ok_stopped", pa_stop: "ag_stop", pa_ch_email: "of_field_email", pa_join_asked: "sd_col_waiting",
  pa_join_joined: "fc_col_joined", pa_join_turned_down: "bu_r_rejected", pa_join_ended: "ct_st_terminated", pa_ap_on: "ag_state_on", pa_ap_stopped: "ag_state_stopped",
};
const PA_SAMPLE_DIRECTORY: PtDirectory = { confirms: (issuer, account) => issuer === "northwind-directory" && account.endsWith("@northwind.example") };

export class PaView {
  who = "u-owner"; buyer = ""; company = ""; note: { ok: boolean; text: string } | null = null; sampleOn = false;
  /** The last pay link made on this page, shown once as the link holder sees it (the key itself is never kept by the portal). */
  lastLink = ""; card = "";
  f: Record<string, string> = {}; bf: Record<string, string> = {};
  private E: LivePortal | null = null; private L: LiveInvoices | null = null;
  constructor(private c: PaCtx) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(PA_SAME[k] ?? k, v);
  /** The portal over LynkInv's records as they are now (a new engine only when LynkInv's list itself was replaced). */
  /** The first day a buyer saw this invoice in the portal, from the portal's own log; empty when nobody has. */
  seen(no: string): string { const i = this.c.inv().inv(no); return !i || !this.E || this.L !== this.c.inv() ? "" : this.E.log.find((x) => x.ok && x.customer === i.customer && ((x.what === "download" && x.ref === no) || (x.what === "view" && !!i.issued && x.day >= i.issued)))?.day ?? ""; }
  get X(): LivePortal { const L = this.c.inv(); if (!this.E || this.L !== L) { this.E = new LivePortal(L, this.c.sales()); this.L = L; } return this.E; }
  title(page: string): string { return this.t(`of_page_${page}`); }
  reset(): void { this.note = null; }
  private say(r: { ok: boolean; why?: string }, okWord: string, vars: Record<string, string | number> = {}): boolean {
    this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(r.why && /^(pt|iv|of|so|ct)_/.test(r.why) ? r.why : "pt_why_state", r.why === "pt_why_columns" ? { a: PORTAL.remittance.columns[0], b: PORTAL.remittance.columns[1] } : undefined) }; return r.ok;
  }
  private top(page: string, rule: string): string {
    const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
    return `<h1>${paEsc(this.title(page))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${paEsc(this.t("pa_sample_on"))}</span></p>` : ""}${n}<p class="note">${paEsc(this.t(rule))}</p>`;
  }
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:pa:${paEsc(act)}">${paEsc(this.t(word))}</button>`; }
  private field(id: string, key: string, label: string, eg: string, mode = "text"): string {
    return `<label class="of-field" for="${id}"><span>${paEsc(this.t(label))}</span><input id="${id}" data-in="of:pa:f:${key}" inputmode="${mode}" autocomplete="off" value="${paEsc(this.f[key] ?? "")}" placeholder="${paEsc(this.t("pt_eg", { x: eg }))}"></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][]): string {
    const v = this.f[key] ?? opts[0]?.[0] ?? "";
    return `<label class="of-field" for="${id}"><span>${paEsc(this.t(label))}</span><select id="${id}" data-in="of:pa:f:${key}">${opts.map(([a, b]) => `<option value="${paEsc(a)}"${a === v ? " selected" : ""}>${paEsc(b)}</option>`).join("")}</select></label>`;
  }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    const h = head.map((x) => this.t(x));
    return `<div class="dg-wrap acl-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${paEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${paEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private section(title: string, body: string, rule?: string): string { return `<section class="of-form"><h2>${paEsc(this.t(title))}</h2>${rule ? `<p class="note">${paEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private none(): string { return `<p class="note">${paEsc(this.t("pt_none"))}</p>`; }
  private cname(id: string): string { return this.c.inv().customer(id)?.name ?? id; }
  private acct(a: string): string { return PA_ACCOUNTS[a] ?? a; }

  // ---- pages -------------------------------------------------------------------------------------------------------------------
  draw(page: string): string {
    const L = this.c.inv();
    if (!L.customers.length) return `${this.top(page, `pa_rule_${page}`)}<div class="of-empty"><p>${paEsc(this.t("pa_no_customers"))}</p><p class="note">${paEsc(this.t("pa_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>`;
    return page === "iv_portal_buyer" ? this.buyerPage() : page === "iv_portal_join" ? this.joinPage() : page === "iv_portal_collect" ? this.collectPage() : this.adminPage();
  }
  private adminPage(): string {
    const X = this.X, L = this.c.inv();
    const people = X.people.map((p) => [`<strong>${paEsc(this.acct(p.account))}</strong>`, paEsc(p.customers.map((c) => this.cname(c)).join(", ")), paEsc(this.t(`pt_role_${p.role}`)), paEsc(this.t(`pa_state_${p.state}`)),
      p.state === "removed" ? "" : `<span class="acl-acts">${p.state === "invited" ? this.btn(`join:${p.id}`, "pa_join_sample") : ""}${this.btn(`remove:${p.id}`, "pa_remove")}</span>`]);
    const custs = L.customers.map((c) => [c.id, c.name] as [string, string]);
    const roles = (Object.keys(PORTAL.roles) as PtRole[]).map((r) => [r, this.t(`pt_role_${r}`)] as [string, string]);
    const invite = `<div class="acl-form">${this.field("paAcct", "acct", "pa_f_account", "nadia@northwind.example")}${this.select("paCust", "cust", "pa_f_company", custs)}${this.select("paRole", "role", "pa_f_role", roles)}</div><div class="acl-acts">${this.btn("invite", "pa_invite", "primary")}</div>`;
    const reqs = X.waitingForBusiness().map((r) => [paEsc(r.inv), paEsc(this.cname(r.customer)), paEsc(this.t(`pt_req_${r.kind}`)), paEsc(r.kind === "dispute" ? `${this.t(`pt_reason_${r.reason}`)}${r.line ? ` · ${r.line}` : ""}${r.note ? `: ${r.note}` : ""}` : this.t("pt_parts", { n: r.count })),
      `<span class="acl-acts">${r.kind === "dispute" ? `${this.btn(`credit:${r.id}`, "pa_credit")}${this.btn(`turndown:${r.id}`, "pa_turn_down")}` : `${this.btn(`approve:${r.id}`, "pa_approve", "primary")}${this.btn(`turndown:${r.id}`, "pa_turn_down")}`}</span>`]);
    const answer = reqs.length ? `<div class="acl-form">${this.field("paAmt", "amount", "pa_f_credit", "50.00", "decimal")}${this.field("paStart", "start", "pa_f_start", "2026-12-15", "numeric")}${this.field("paWhy", "why", "pa_f_why", this.t("pa_hint_why"))}</div>` : "";
    const sent = L.receipts.filter((r) => r.state === "sent").map((r) => [paEsc(r.date), paEsc(this.cname(r.customer)), paEsc(this.c.money(r.amount)), paEsc(r.named.join(", ")), `<span class="acl-acts">${this.btn(`confirm:${r.id}`, "pa_provider_yes")}${this.btn(`fail:${r.id}`, "pa_provider_no")}</span>`]);
    const log = [...X.log].reverse().slice(0, 20).map((l) => [paEsc(l.day), paEsc(this.who2(l.person)), paEsc(l.customer ? this.cname(l.customer) : ""), paEsc(this.t(`pa_did_${l.what}`)), paEsc(this.acct(l.ref)), `<strong>${paEsc(this.t(l.ok ? "pa_allowed" : "pa_refused"))}</strong>`]);
    return `${this.top("iv_portal", "pa_rule_iv_portal")}
      ${this.section("pa_people", (people.length ? this.table(["pa_col_account", "pa_col_companies", "pa_col_role", "pa_col_state", "pt_col_action"], people) : this.none()) + invite, "pa_people_rule")}
      ${this.section("pa_waiting", (reqs.length ? this.table(["pt_col_no", "pa_col_company", "pt_col_kind", "pt_col_what", "pt_col_action"], reqs) : this.none()) + answer, "pa_waiting_rule")}
      ${this.section("pa_sent", sent.length ? this.table(["pt_col_day", "pa_col_company", "pt_col_amount", "pt_col_covers", "pt_col_action"], sent, [2]) : this.none(), "pa_sent_rule")}
      ${this.section("pa_log", log.length ? this.table(["pt_col_day", "pa_col_who", "pa_col_company", "pa_col_did", "pa_col_ref", "pa_col_result"], log) : this.none(), "pa_log_rule")}`;
  }
  private custs(): [string, string][] { return this.c.inv().customers.map((c) => [c.id, c.name]); }
  private openInvoices(): [string, string][] { const L = this.c.inv(); return L.invoices.filter((i) => i.kind === "invoice" && i.no && L.open(i) > 0).map((i) => [i.no!, `${i.no} · ${this.cname(i.customer)} · ${this.c.money(L.open(i))}`]); }
  /** Joining by a work email domain, the company's own sign-in, and the requests to join waiting for a yes or no. */
  private joinPage(): string {
    const X = this.X, custs = this.custs();
    const doms = custs.map(([id, n]) => [paEsc(n), paEsc((X.domains.get(id) ?? []).join(", ") || "—"), paEsc(X.signIn.get(id) ?? "—")]);
    const setDom = `<div class="acl-form">${this.select("paDc", "dcust", "pa_f_company", custs)}${this.field("paDom", "domains", "pa_f_domains", "northwind.example")}${this.field("paIss", "issuer", "pa_f_issuer", "northwind-directory")}</div><div class="acl-acts">${this.btn("domains", "pa_save_domains", "primary")}${this.btn("signin", "pa_save_sign_in")}</div>`;
    const asks = X.joins.map((j) => [`<strong>${paEsc(this.acct(j.account))}</strong>`, paEsc(this.cname(j.customer)), `<bdi>${paEsc(j.domain)}</bdi>`, paEsc(j.day), paEsc(this.t(`pa_join_${j.state}`)), j.state === "asked" ? `<span class="acl-acts">${this.btn(`jyes:${j.id}`, "pa_let_in", "primary")}${this.btn(`jno:${j.id}`, "pa_turn_down")}</span>` : ""]);
    const tries = `<div class="acl-acts">${this.btn("sask", "pa_sample_ask")}${this.btn("ssso", "pa_sample_sign_in")}</div>`;
    return `${this.top("iv_portal_join", "pa_rule_iv_portal_join")}
      ${this.section("pa_domains", (doms.length ? this.table(["pa_col_company", "pa_col_domains", "pa_col_sign_in"], doms) : this.none()) + setDom, "pa_domains_rule")}
      ${this.section("pa_joins", (asks.length ? this.table(["pa_col_account", "pa_col_company", "pa_col_domain", "pt_col_day", "pa_col_state", "pt_col_action"], asks) : this.none()) + tries, "pa_joins_rule")}`;
  }
  /** Collecting through the portal: pay links, paying automatically, remittance advice, certificates, delivery and card surcharges. */
  private collectPage(): string {
    const X = this.X, L = this.c.inv(), opens = this.openInvoices(), custs = this.custs(), today = this.c.today;
    const links = X.links.map((l) => [paEsc(l.no), paEsc(l.until), paEsc(this.t(l.stopped ? "pa_link_stopped" : l.until < today ? "pa_link_ended" : "pa_link_open")), l.stopped || l.until < today ? "" : `<span class="acl-acts">${this.btn(`lstop:${l.no}`, "pa_stop")}</span>`]);
    const makeLink = opens.length ? `<div class="acl-form">${this.select("paLi", "linv", "pt_col_no", opens)}${this.field("paLd", "ldays", "pa_f_days", String(PORTAL.links.days_default), "numeric")}</div><div class="acl-acts">${this.btn("link", "pa_make_link", "primary")}</div>` : "";
    const lv = this.lastLink ? X.linkView(this.lastLink) : null;
    const holder = lv && "no" in lv ? `<h3>${paEsc(this.t("pa_as_link_holder"))}</h3>${ptLinkHtml(lv, { t: this.t, money: (n) => this.c.money(n), icon: this.c.icon, prefix: "of:pa:h:", role: "viewer", look: X.look, mode: this.c.dark?.() ? "dark" : "light" }, this.bf)}` : "";
    const aps = X.autopays.map((a) => [paEsc(this.cname(a.customer)), paEsc(this.t(`pt_way_${a.way}`)), paEsc(this.c.money(a.cap)), paEsc(a.since), paEsc(this.t(`pa_ap_${a.state}`))]);
    const notes = [...X.notices].reverse().slice(0, 10).map((n) => [paEsc(n.day), paEsc(this.cname(n.customer)), paEsc(this.t(`pt_n_${n.kind}`, { no: n.ref, amount: this.c.money(n.amount) }))]);
    const remits = X.remittances.map((r) => [paEsc(this.cname(r.customer)), paEsc(r.day), `<bdi>${paEsc(r.ref)}</bdi>`, paEsc(String(r.rows.length)), paEsc(this.c.money(r.rows.reduce((t, x) => t + x.paid, 0))), r.state === "waiting" ? `<span class="acl-acts">${this.btn(`radv:${r.id}`, "pa_record_payment", "primary")}</span>` : paEsc(this.t("pt_ra_used"))]);
    const certs = X.certificates.map((c) => [paEsc(this.cname(c.customer)), paEsc(this.t(`pt_cert_${c.kind}`)), `<bdi>${paEsc(c.number)}</bdi>`, paEsc(c.until), c.state === "waiting" ? `<span class="acl-acts">${this.btn(`cyes:${c.id}`, "pa_accept", "primary")}${this.btn(`cno:${c.id}`, "pa_turn_down")}</span>` : paEsc(this.t(PT_CE[c.state] ?? "pt_ra_waiting"))]);
    const certWhy = X.certificates.some((c) => c.state === "waiting") ? `<div class="acl-form">${this.field("paCw", "cwhy", "pa_f_why", this.t("pa_hint_why"))}</div>` : "";
    const chans = (PORTAL.delivery.channels as readonly string[]).map((c) => [c, this.t(`pa_ch_${c}`)] as [string, string]);
    const setDel = `<div class="acl-form">${this.select("paDlc", "dlcust", "pa_f_company", custs)}${this.select("paDlch", "dlch", "pa_col_channel", chans)}${this.field("paDla", "dladdr", "pa_f_address", "northwind-accounts")}</div><div class="acl-acts">${this.btn("delivery", "pa_save_delivery", "primary")}${opens.length ? this.btn("deliver", "pa_deliver_now") : ""}</div>`;
    const dels = [...X.deliveries].reverse().slice(0, 12).map((d) => [paEsc(d.no), paEsc(this.cname(d.customer)), paEsc(this.t(`pa_ch_${d.channel}`)), `<strong>${paEsc(this.t(`st_${d.state}`))}</strong>${d.why ? `<br><span class="note">${paEsc(d.why)}</span>` : ""}`,
      d.state === "sent" || d.state === "accepted" ? `<span class="acl-acts">${d.state === "sent" ? this.btn(`dacc:${d.id}`, "pa_net_accepted") : ""}${this.btn(`dok:${d.id}`, "pa_net_confirmed")}${this.btn(`dfail:${d.id}`, "pa_net_failed")}</span>` : ""]);
    const rule = X.surcharge ? X.surchargeRule(X.surcharge.country) : null;
    const sur = X.surcharge && rule ? `<p>${paEsc(this.t("pa_surcharge_on", { bp: X.surcharge.bp }))}</p>` : `<p class="note">${paEsc(this.t("pa_surcharge_off"))}</p>`;
    const cardInv = this.card || opens[0]?.[0] || "";
    const card = X.cardDetail(cardInv).map((l) => [paEsc(String(l.line)), paEsc(l.text), paEsc(String(l.qty / 1000)), paEsc(this.c.money(l.unit_price)), paEsc(this.c.money(l.tax)), paEsc(this.c.money(l.total))]);
    const cardPick = opens.length ? `<div class="acl-form"><label class="of-field" for="paCard"><span>${paEsc(this.t("pt_col_no"))}</span><select id="paCard" data-in="of:pa:card">${opens.map(([a, b]) => `<option value="${paEsc(a)}"${a === cardInv ? " selected" : ""}>${paEsc(b)}</option>`).join("")}</select></label></div>` : "";
    return `${this.top("iv_portal_collect", "pa_rule_iv_portal_collect")}
      ${this.section("pa_links", (links.length ? this.table(["pt_col_no", "pa_col_ends", "pa_col_state", "pt_col_action"], links) : this.none()) + makeLink + holder, "pa_links_rule")}
      ${this.section("pa_autopay", (aps.length ? this.table(["pa_col_company", "pt_col_way", "pa_col_cap", "pa_col_since", "pa_col_state"], aps, [2]) : this.none()) + `<div class="acl-acts">${this.btn("aprun", "pa_run_autopay")}</div>` + (notes.length ? this.table(["pt_col_day", "pa_col_company", "pt_col_what"], notes) : ""), "pa_autopay_rule")}
      ${this.section("pa_remittances", remits.length ? this.table(["pa_col_company", "pt_col_day", "pt_col_ref", "pt_col_rows", "pt_col_amount", "pt_col_action"], remits, [4]) : this.none(), "pa_remittances_rule")}
      ${this.section("pa_certificates", (certs.length ? this.table(["pa_col_company", "pt_col_kind", "pt_col_no", "pt_col_until", "pt_col_action"], certs) : this.none()) + certWhy, "pa_certificates_rule")}
      ${this.section("pa_delivery", (dels.length ? this.table(["pt_col_no", "pa_col_company", "pa_col_channel", "pa_col_state", "pt_col_action"], dels) : this.none()) + setDel, "pa_delivery_rule")}
      ${this.section("pa_surcharge", sur, "pa_surcharge_rule")}
      ${this.section("pa_card_lines", cardPick + (card.length ? this.table(["pa_col_line", "pa_col_text", "pa_col_qty", "pa_col_unit", "pa_col_tax", "pt_col_total"], card, [2, 3, 4, 5]) : this.none()), "pa_card_lines_rule")}`;
  }
  /** The actions of the join and collect pages. */
  private moreAct(k: string, v: string): boolean {
    const X = this.X, L = this.c.inv(), f = this.f, first = L.customers[0]?.id ?? "";
    if (k === "domains") this.say(X.setDomains(this.who, f["dcust"] || first, (f["domains"] ?? "").split(/[ ,]+/)), "pa_ok_saved");
    else if (k === "signin") this.say(X.setSignIn(this.who, f["dcust"] || first, f["issuer"] ?? ""), "pa_ok_saved");
    else if (k === "jyes" || k === "jno") this.say(X.decideJoin(this.who, v, k === "jyes"), k === "jyes" ? "pa_ok_let_in" : "pa_ok_turned_down");
    else if (k === "sask") { const c = L.customers.find((x) => (X.domains.get(x.id) ?? []).length); this.say(c ? X.askToJoin("acct-omar", c.id, `omar@${X.domains.get(c.id)![0]}`) : { ok: false, why: "pt_why_domain_not" }, "pa_ok_asked"); }
    else if (k === "ssso") { X.directory = PA_SAMPLE_DIRECTORY; const c = L.customers.find((x) => X.signIn.has(x.id)); this.say(c ? X.signInWithCompany("lee@northwind.example", c.id) : { ok: false, why: "pt_why_no_sign_in" }, "pa_ok_signed_in"); }
    else if (k === "link") { const r = X.makeLink(this.who, f["linv"] || this.openInvoices()[0]?.[0] || "", Number(f["ldays"] || PORTAL.links.days_default)); if (this.say(r, "pa_ok_link")) this.lastLink = r.key ?? ""; }
    else if (k === "lstop") this.say(X.stopLink(this.who, v), "pa_ok_stopped");
    else if (k === "aprun") { const r = X.runAutopay(); this.note = { ok: true, text: this.t("pa_ok_autopay_run", { told: r.told, sent: r.sent.length, over: r.over }) }; }
    else if (k === "radv") this.say(X.receiveAdvice(this.who, v), "pa_ok_recorded");
    else if (k === "cyes" || k === "cno") this.say(X.decideCertificate(this.who, v, k === "cyes", f["cwhy"] ?? ""), k === "cyes" ? "pa_ok_accepted" : "pa_ok_turned_down");
    else if (k === "delivery") this.say(X.setDelivery(this.who, f["dlcust"] || first, f["dlch"] || "email", f["dladdr"] ?? ""), "pa_ok_saved");
    else if (k === "deliver") this.say(X.deliver(f["linv"] || this.openInvoices()[0]?.[0] || ""), "pa_ok_delivered");
    else if (k === "dacc" || k === "dok" || k === "dfail") this.say(X.deliveryAnswer(v, k === "dacc" ? "accepted" : k === "dok" ? "confirmed" : "failed", k === "dfail" ? this.t("pa_sample_failed_why") : ""), "pa_ok_saved");
    else if (k === "h") return this.holderAct();
    else return false;
    return true;
  }
  /** What the link holder does on the preview: pays through the link exactly as on the real pay link page. */
  private holderAct(): boolean {
    const X = this.X, v = this.lastLink ? X.linkView(this.lastLink) : null;
    if (!v || !("no" in v)) return this.say({ ok: false, why: "pt_why_link" }, "pt_ok_sent"), true;
    const m = /^(\d+)(?:[.,](\d{1,2}))?$/.exec((this.bf["lamount"] ?? "").trim()), amt = m ? Number(m[1]) * 100 + Number((m[2] ?? "0").padEnd(2, "0")) : v.open;
    if (this.say(X.payByLink(this.lastLink, amt, (this.bf["lway"] || "card") as IvWay), "pt_ok_sent")) this.bf["lamount"] = "";
    return true;
  }
  private who2(id: string): string { const s = PA_STAFF.find((p) => p.id === id); if (s) return this.t(s.name); const p = this.X.person(id); return p ? this.acct(p.account) : id; }
  private buyerPage(): string {
    const X = this.X, act = X.people.filter((p) => p.state === "active");
    const pick = `<div class="acl-form"><label class="of-field acl-who" for="paBuyer"><span>${paEsc(this.t("pa_as_buyer"))}</span><select id="paBuyer" data-in="of:pa:buyer">${act.length ? act.map((p) => `<option value="${paEsc(p.id)}"${p.id === this.buyer ? " selected" : ""}>${paEsc(`${this.acct(p.account)} · ${this.t(`pt_role_${p.role}`)}`)}</option>`).join("") : `<option value="">${paEsc(this.t("pa_nobody_yet"))}</option>`}</select></label></div>`;
    const me = X.person(this.buyer)?.state === "active" ? X.person(this.buyer)! : act[0];
    if (!me) return `${this.top("iv_portal_buyer", "pa_rule_iv_portal_buyer")}${pick}${this.none()}`;
    this.buyer = me.id;
    const views = X.companies(me.id).map((c) => X.view(me.id, c)).filter((v): v is PtView => "invoices" in v);
    return `${this.top("iv_portal_buyer", "pa_rule_iv_portal_buyer")}${pick}${ptBuyerHtml(views, this.company || views[0]?.customer || "", { t: this.t, money: (n) => this.c.money(n), icon: this.c.icon, prefix: "of:pa:b:", role: me.role, look: X.look, mode: this.c.dark?.() ? "dark" : "light" }, { ...this.bf, today: this.c.today })}`;
  }

  // ---- the sample: Northwind's two companies and Contoso in LynkInv, with their people ------------------------------------------------
  private loadSample(): void {
    const L = this.c.inv(), by = "u-owner";
    const add = (name: string): string => L.customers.find((c) => c.name === name)?.id ?? L.addCustomer({ name, currency: L.base, terms: "net_30" }).id!;
    const traders = add("Northwind Traders"), retail = add("Northwind Retail"); add("Contoso");
    const bill = (c: string, text: string, unit: number): void => { const d = L.draft({ customer: c, lines: [{ text, qty: 1000, unit, tax_bp: 0 }] }, by).id!; L.issue(d, by); };
    bill(traders, this.t("pa_sample_line_1"), 120_000); bill(traders, this.t("pa_sample_line_2"), 45_000); bill(retail, this.t("pa_sample_line_3"), 30_000);
    const X = this.X;
    const nadia = X.invite(by, "acct-nadia", [traders, retail], "buyer_admin").id, ben = X.invite(by, "acct-ben", [retail], "buyer").id;
    if (nadia) X.join(nadia, "acct-nadia"); if (ben) X.join(ben, "acct-ben");
    X.invite(by, "acct-vic", [traders], "viewer");
    // the sample business's look (its name and the sample colour); a real business's comes from its Brand look settings
    X.look = { name: this.t("pa_sample_business"), colour: FORMAT_HINTS.colour ?? null };
    X.setDomains(by, traders, ["northwind.example"]);
    this.buyer = nadia ?? ""; this.sampleOn = true;
  }

  // ---- actions -----------------------------------------------------------------------------------------------------------------
  act(a: string): boolean {
    if (!a.startsWith("of:pa:")) return false;
    const parts = a.split(":"), k = parts[2] ?? "", v = parts[3] ?? "", X = this.X, L = this.c.inv(), f = this.f;
    this.note = null;
    const minor = (s: string): number => { const m = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(s.trim()); return m ? Number(m[1]) * 100 + Number((m[2] ?? "0").padEnd(2, "0")) : NaN; };
    if (k === "sample") this.loadSample();
    else if (k === "invite") { if (this.say(X.invite(this.who, (f["acct"] ?? "").trim(), [f["cust"] || L.customers[0]!.id], (f["role"] || "buyer") as PtRole), "pa_ok_invited")) f["acct"] = ""; }
    else if (k === "join") { const p = X.person(v); this.say(p ? X.join(v, p.account) : { ok: false }, "pa_ok_joined"); }
    else if (k === "remove") this.say(X.setRole(this.who, v, "removed"), "pa_ok_removed");
    else if (k === "credit") this.say(X.settle(this.who, v, { credit: minor(f["amount"] ?? "") }), "pa_ok_settled");
    else if (k === "turndown") { const r = X.requests.find((x) => x.id === v); this.say(r?.kind === "plan" ? X.decidePlan(this.who, v, { turnDown: f["why"] ?? "" }) : X.settle(this.who, v, { turnDown: f["why"] ?? "" }), "pa_ok_turned_down"); }
    else if (k === "approve") this.say(X.decidePlan(this.who, v, { start: (f["start"] ?? "").trim() }), "pa_ok_plan");
    else if (k === "confirm" || k === "fail") this.say(X.confirm(v, k === "confirm", "cloud"), k === "confirm" ? "pa_ok_confirmed" : "pa_ok_failed");
    else if (this.moreAct(k, v)) return true;
    else if (k === "b") return this.buyerAct(parts.slice(3));
    else return false;
    return true;
  }
  /** What the buyer does on the preview, through the portal engine exactly as on their own account. */
  private buyerAct(p: string[]): boolean {
    const [k = "", v = ""] = p, X = this.X, me = this.buyer, b = this.bf;
    const minor = (s: string): number => { const m = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(s.trim()); return m ? Number(m[1]) * 100 + Number((m[2] ?? "0").padEnd(2, "0")) : NaN; };
    const way = (b["way"] || "card") as IvWay, role = X.person(me)?.role ?? "viewer";
    if (k === "company") this.company = v;
    else if (k === "stmt") {
      const all = X.companies(me).map((c) => X.view(me, c)).filter((x): x is PtView => "invoices" in x), cur = all.find((x) => x.customer === this.company) ?? all[0], kind = OUTPUT_KINDS.find((x) => x === v);
      if (cur && kind) deliverOutput(ptStatementDoc(cur, this.t, (n) => this.c.money(n), this.c.today, this.c.lang?.() ?? "en", this.c.rtl?.() ? "rtl" : "ltr"), kind);
    }
    else if (k === "download") { const d = X.download(me, v); this.say("ok" in d ? d : { ok: true }, "pt_ok_downloaded", { no: v }); }
    else if (k === "pay") {
      const i = this.c.inv().inv(v), amt = b["amount"]?.trim() ? minor(b["amount"]) : i ? this.c.inv().open(i) : 0;
      if (this.say(X.pay(me, i?.customer ?? "", [{ no: v, amount: amt }], way, b["ref"] ?? ""), "pt_ok_sent")) { b["amount"] = ""; b["ref"] = ""; }
    } else if (k === "payall") {
      const views = X.companies(me).map((c) => X.view(me, c)).filter((x): x is PtView => "invoices" in x), cur = views.find((x) => x.customer === (this.company || views[0]?.customer));
      const items = (cur?.invoices ?? []).filter((i) => i.kind === "invoice" && i.open > 0).map((i) => ({ no: i.no, amount: i.open }));
      this.say(X.pay(me, cur?.customer ?? "", items, way, b["ref"] ?? ""), "pt_ok_sent");
    } else if (k === "dispute") { const [no = "", line] = v.split("~"); if (this.say(X.dispute(me, no, (b["reason"] || "price") as PtReason, b["note"] ?? "", line === undefined ? null : Number(line)), "pt_ok_disputed")) b["note"] = ""; }
    else if (k === "promise") this.say(X.promise(me, v, (b["day"] ?? "").trim()), "pt_ok_promised");
    else if (k === "plan") this.say(X.askPlan(me, v, Number(b["parts"] || "0")), "pt_ok_plan_asked");
    else if (k === "apset") {
      const c = this.company || X.companies(me)[0] || "";
      // the provider holds the instruction and answers with its reference; the preview's answer is labelled a sample
      if (this.say(X.setAutopay(me, c, (b["apway"] || "card") as IvWay, minor(b["apcap"] ?? ""), "SAMPLE-PRV-1"), "pt_ok_autopay")) b["apcap"] = "";
    } else if (k === "apstop") this.say(X.stopAutopay(me, v), "pt_ok_autopay_stopped");
    else if (k === "remit") {
      const c = this.company || X.companies(me)[0] || "", L = this.c.inv(), d = INV_DECIMALS[L.customer(c)?.currency ?? ""] ?? 2, dec = 10 ** d;
      const amt = (n: number): string => (d ? `${Math.floor(n / dec)}.${String(n % dec).padStart(d, "0")}` : String(n));
      const rows = L.invoices.filter((i) => i.customer === c && i.kind === "invoice" && i.no && L.open(i) > 0 && !i.disputed).map((i) => `${i.no},${amt(L.open(i))},,`);
      this.say(rows.length ? X.uploadRemittance(me, c, new TextEncoder().encode(`invoice,paid,deducted,reason\n${rows.join("\n")}\n`), "SAMPLE-BANK-1") : { ok: false, why: "pt_why_rows" }, "pt_ok_remit");
    } else if (k === "cert") {
      const c = this.company || X.companies(me)[0] || "", until = new Date(Date.parse(`${this.c.today}T00:00:00Z`) + 365 * 864e5).toISOString().slice(0, 10);
      this.say(X.sendCertificate(me, c, "tax_exemption", this.t("pa_sample_cert_no"), until, new TextEncoder().encode("%PDF-1.4 sample")), "pt_ok_cert");
    }
    else if (k === "accept" || k === "reject") this.say(ptMay(role, "accept") ? X.answerQuote(me, v, k === "accept" ? "accepted" : "rejected") : { ok: false, why: "pt_why_role" }, k === "accept" ? "pt_ok_accepted" : "pt_ok_turned_down");
    else return false;
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:pa:")) return false;
    const k = key.slice(6);
    if (k === "buyer") { this.buyer = value; this.company = ""; this.note = null; return true; }
    if (k === "card") { this.card = value; return true; }
    if (k.startsWith("h:f:")) { this.bf[k.slice(4)] = value; return k === "h:f:lway"; }
    if (k.startsWith("b:f:")) { this.bf[k.slice(4)] = value; return k === "b:f:way" || k === "b:f:reason" || k === "b:f:apway"; }
    if (k.startsWith("f:")) { this.f[k.slice(2)] = value; return ["f:cust", "f:role", "f:dcust", "f:dlcust", "f:dlch", "f:linv"].includes(k); }
    return false;
  }
}
