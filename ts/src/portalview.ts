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
import type { LiveSales } from "./saleslive.js";
import { ptBuyerHtml, ptMay } from "./portalbuyer.js";
import { PORTAL } from "./portal.generated.js";
import { noticeHtml } from "./errorbox.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface PaCtx { t: Tf; money: (minor: number) => string; icon: (id: string) => string; today: string; inv: () => LiveInvoices; sales: () => LiveSales | null }
export const PA_PAGES = ["iv_portal", "iv_portal_buyer"] as const;
const paEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The business's own people on these pages (the same team as LynkInv's other pages); a person's name is never translated. */
const PA_STAFF: readonly { id: string; name: string }[] = [{ id: "u-owner", name: "of_role_owner" }, { id: "u-jean", name: "of_sample_staff_2" }, { id: "u-amina", name: "of_sample_staff_1" }];
/** The sample buyer accounts (sample names, never translated). */
const PA_ACCOUNTS: Record<string, string> = { "acct-nadia": "Nadia", "acct-ben": "Ben", "acct-vic": "Vic" };

export class PaView {
  who = "u-owner"; buyer = ""; company = ""; note: { ok: boolean; text: string } | null = null; sampleOn = false;
  f: Record<string, string> = {}; bf: Record<string, string> = {};
  private E: LivePortal | null = null; private L: LiveInvoices | null = null;
  constructor(private c: PaCtx) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  /** The portal over LynkInv's records as they are now (a new engine only when LynkInv's list itself was replaced). */
  get X(): LivePortal { const L = this.c.inv(); if (!this.E || this.L !== L) { this.E = new LivePortal(L, this.c.sales()); this.L = L; } return this.E; }
  title(page: string): string { return this.t(`of_page_${page}`); }
  reset(): void { this.note = null; }
  private say(r: { ok: boolean; why?: string }, okWord: string, vars: Record<string, string | number> = {}): boolean {
    this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(r.why && /^(pt|iv|of|so|ct)_/.test(r.why) ? r.why : "pt_why_state") }; return r.ok;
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
    return page === "iv_portal_buyer" ? this.buyerPage() : this.adminPage();
  }
  private adminPage(): string {
    const X = this.X, L = this.c.inv();
    const people = X.people.map((p) => [`<strong>${paEsc(this.acct(p.account))}</strong>`, paEsc(p.customers.map((c) => this.cname(c)).join(", ")), paEsc(this.t(`pt_role_${p.role}`)), paEsc(this.t(`pa_state_${p.state}`)),
      p.state === "removed" ? "" : `<span class="acl-acts">${p.state === "invited" ? this.btn(`join:${p.id}`, "pa_join_sample") : ""}${this.btn(`remove:${p.id}`, "pa_remove")}</span>`]);
    const custs = L.customers.map((c) => [c.id, c.name] as [string, string]);
    const roles = (Object.keys(PORTAL.roles) as PtRole[]).map((r) => [r, this.t(`pt_role_${r}`)] as [string, string]);
    const invite = `<div class="acl-form">${this.field("paAcct", "acct", "pa_f_account", "nadia@northwind.example")}${this.select("paCust", "cust", "pa_f_company", custs)}${this.select("paRole", "role", "pa_f_role", roles)}</div><div class="acl-acts">${this.btn("invite", "pa_invite", "primary")}</div>`;
    const reqs = X.waitingForBusiness().map((r) => [paEsc(r.inv), paEsc(this.cname(r.customer)), paEsc(this.t(`pt_req_${r.kind}`)), paEsc(r.kind === "dispute" ? `${this.t(`pt_reason_${r.reason}`)}${r.note ? `: ${r.note}` : ""}` : this.t("pt_parts", { n: r.count })),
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
  private who2(id: string): string { const s = PA_STAFF.find((p) => p.id === id); if (s) return this.t(s.name); const p = this.X.person(id); return p ? this.acct(p.account) : id; }
  private buyerPage(): string {
    const X = this.X, act = X.people.filter((p) => p.state === "active");
    const pick = `<div class="acl-form"><label class="of-field acl-who" for="paBuyer"><span>${paEsc(this.t("pa_as_buyer"))}</span><select id="paBuyer" data-in="of:pa:buyer">${act.length ? act.map((p) => `<option value="${paEsc(p.id)}"${p.id === this.buyer ? " selected" : ""}>${paEsc(`${this.acct(p.account)} · ${this.t(`pt_role_${p.role}`)}`)}</option>`).join("") : `<option value="">${paEsc(this.t("pa_nobody_yet"))}</option>`}</select></label></div>`;
    const me = X.person(this.buyer)?.state === "active" ? X.person(this.buyer)! : act[0];
    if (!me) return `${this.top("iv_portal_buyer", "pa_rule_iv_portal_buyer")}${pick}${this.none()}`;
    this.buyer = me.id;
    const views = X.companies(me.id).map((c) => X.view(me.id, c)).filter((v): v is PtView => "invoices" in v);
    return `${this.top("iv_portal_buyer", "pa_rule_iv_portal_buyer")}${pick}${ptBuyerHtml(views, this.company || views[0]?.customer || "", { t: this.t, money: (n) => this.c.money(n), icon: this.c.icon, prefix: "of:pa:b:", role: me.role }, { ...this.bf, today: this.c.today })}`;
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
    else if (k === "confirm" || k === "fail") this.say(L.confirmReceipt(v, k === "confirm", "cloud"), k === "confirm" ? "pa_ok_confirmed" : "pa_ok_failed");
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
    else if (k === "download") { const d = X.download(me, v); this.say("ok" in d ? d : { ok: true }, "pt_ok_downloaded", { no: v }); }
    else if (k === "pay") {
      const i = this.c.inv().inv(v), amt = b["amount"]?.trim() ? minor(b["amount"]) : i ? this.c.inv().open(i) : 0;
      if (this.say(X.pay(me, i?.customer ?? "", [{ no: v, amount: amt }], way, b["ref"] ?? ""), "pt_ok_sent")) { b["amount"] = ""; b["ref"] = ""; }
    } else if (k === "payall") {
      const views = X.companies(me).map((c) => X.view(me, c)).filter((x): x is PtView => "invoices" in x), cur = views.find((x) => x.customer === (this.company || views[0]?.customer));
      const items = (cur?.invoices ?? []).filter((i) => i.kind === "invoice" && i.open > 0).map((i) => ({ no: i.no, amount: i.open }));
      this.say(X.pay(me, cur?.customer ?? "", items, way, b["ref"] ?? ""), "pt_ok_sent");
    } else if (k === "dispute") { if (this.say(X.dispute(me, v, (b["reason"] || "price") as PtReason, b["note"] ?? ""), "pt_ok_disputed")) b["note"] = ""; }
    else if (k === "promise") this.say(X.promise(me, v, (b["day"] ?? "").trim()), "pt_ok_promised");
    else if (k === "plan") this.say(X.askPlan(me, v, Number(b["parts"] || "0")), "pt_ok_plan_asked");
    else if (k === "accept" || k === "reject") this.say(ptMay(role, "accept") ? X.answerQuote(me, v, k === "accept" ? "accepted" : "rejected") : { ok: false, why: "pt_why_role" }, k === "accept" ? "pt_ok_accepted" : "pt_ok_turned_down");
    else return false;
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:pa:")) return false;
    const k = key.slice(6);
    if (k === "buyer") { this.buyer = value; this.company = ""; this.note = null; return true; }
    if (k.startsWith("b:f:")) { this.bf[k.slice(4)] = value; return k === "b:f:way" || k === "b:f:reason"; }
    if (k.startsWith("f:")) { this.f[k.slice(2)] = value; return k === "f:cust" || k === "f:role"; }
    return false;
  }
}
