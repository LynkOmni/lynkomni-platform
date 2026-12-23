/** One payment run across the companies of a group, on screen (enterprise step 10; catalog/p2p.v1.json group_run; Johnny's task
 *  ERP-02C). Drawn only here from ts/src/grouppaylive.ts, which works on each company's own payments (ts/src/aplive.ts); words live in
 *  web/office (prefix gp_, and bu_ where the ordinary payment run says the same). The companies are those of the group accounts page,
 *  each with its own books; the sample uses its own three companies and never touches them. The host binds data-act and data-in (of:gp:...). */
import { LiveGroupPay } from "./grouppaylive.js";
import type { GpCompany } from "./grouppaylive.js";
import { LiveAP } from "./aplive.js";
import type { PayRunX } from "./aplive.js";
import { LiveSuppliers, bankKey } from "./suplive.js";
import type { SupBank } from "./suplive.js";
import { LiveBooks } from "./acclive.js";
import { ACC_PEOPLE } from "./accview.js";
import { glAmount } from "./glview.js";
import { noticeHtml } from "./errorbox.js";
import { dayNumber, fromDayNumber } from "./books.js";

export interface GpCtx { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; chip: (s: "queued" | "sent" | "accepted" | "confirmed" | "failed") => string; today: string;
  now: () => string; companies: () => { id: string; name: string }[]; books: (id: string) => LiveBooks; keep: (id: string, b: LiveBooks) => void; engine: (id: string, books: () => LiveBooks) => LiveAP | null }
const gpEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const GP_CHIP: Record<string, "queued" | "sent" | "accepted" | "confirmed" | "failed"> = { prepared: "queued", sent: "sent", accepted: "accepted", confirmed: "confirmed", failed: "failed" };

export class GpView {
  who = "u-jean"; note: { ok: boolean; text: string } | null = null; sampleOn = false; open = ""; f: Record<string, string> = {}; skip = new Set<string>();
  X: LiveGroupPay; private real: LiveGroupPay; private ids = new Map<string, string>();   // company code to the group's own company id
  jump: string | null = null;
  constructor(private c: GpCtx) { this.real = new LiveGroupPay(() => c.today); this.X = this.real; }
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:gp:${gpEsc(act)}">${gpEsc(this.t(word))}</button>`; }
  private field(id: string, key: string, label: string, hint: string, mode = "text"): string {
    return `<label class="of-field" for="${id}"><span>${gpEsc(this.t(label))}</span><input id="${id}" data-in="of:gp:f:${key}" inputmode="${mode}" autocomplete="off" value="${gpEsc(this.f[key] ?? "")}" placeholder="${gpEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][]): string {
    const v = this.f[key] ?? opts[0]?.[0] ?? "";
    return `<label class="of-field" for="${id}"><span>${gpEsc(this.t(label))}</span><select id="${id}" data-in="of:gp:f:${key}">${opts.map(([a, b]) => `<option value="${gpEsc(a)}"${a === v ? " selected" : ""}>${gpEsc(b)}</option>`).join("")}</select></label>`;
  }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    return `<div class="dg-wrap${head.length > 5 ? " acl-wide" : ""}"><table class="of-table of-stack"><thead><tr>${head.map((h, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${gpEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${gpEsc(this.t(head[i]!))}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private why = (w: string): string => `<span class="of-why">${gpEsc(this.t(w))}</span>`;
  private person = (id: string): string => { const p = ACC_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : id; };
  private name = (code: string): string => this.X.company(code)?.name ?? code;
  private amt = (n: number, cur: string): string => `<bdi class="of-nowrap">${gpEsc(glAmount(n, cur))}</bdi>`;
  private said(r: { ok: boolean; why?: string | null }, ok: string): void { this.note = r.ok ? { ok: true, text: this.t(ok) } : { ok: false, text: this.t(r.why ?? "acl_why_state") }; }
  /** Every joined company reads its books as they are now (another page may have written there), and its suppliers with them. */
  private fresh(): void {
    if (this.sampleOn) return;
    for (const c of this.X.companies) { const id = this.ids.get(c.code)!, b = this.c.books(id); c.books = b; this.c.engine(id, () => b); }
  }
  private keepAll(): void { if (!this.sampleOn) for (const c of this.X.companies) this.c.keep(this.ids.get(c.code)!, c.books); }

  draw(): string {
    this.fresh();
    const X = this.X, n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") })) : "";
    const top = `<h1>${gpEsc(this.t("of_page_ap_group_runs"))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${gpEsc(this.t("bu_sample_on"))}</span></p>` : ""}
      <label class="of-field acl-who" for="gpWho"><span>${gpEsc(this.t("acl_working_as"))}</span><select id="gpWho" data-in="of:gp:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${gpEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`)}</option>`).join("")}</select></label>${n}`;
    const cos = this.sampleOn ? [] : this.c.companies();
    if (!this.sampleOn && cos.length < 2) return `${top}<div class="of-empty"><p>${gpEsc(this.t("gp_first"))}</p><div class="acl-acts">${this.btn("sample", "bu_load_sample", "primary")}${this.btn("go:acc_group", "acl_add_company")}</div></div>`;
    const agree = X.agree();
    const rows = X.companies.map((c, i) => {
      const w = X.changes.find((x) => x.code === c.code && x.state === "waiting"), k = bankKey(c.bank), a = agree[i]!;
      const acts = !w ? "" : w.by === this.who ? this.why("so_why_own") : `<span class="acl-acts">${this.btn(`bankok:${w.id}`, "of_do_approve", "primary")}${this.btn(`bankno:${w.id}`, "acl_reject", "link")}</span>`;
      return [`<strong>${gpEsc(c.name)}</strong> <span class="of-nowrap">${gpEsc(c.code)}</span>`, k ? `<bdi>…${gpEsc(k.slice(-4))}</bdi>` : gpEsc(this.t("bu_no_bank")), w ? `<bdi>…${gpEsc(bankKey(w.bank).slice(-4))}</bdi> · ${gpEsc(this.t("bu_s_pending"))}` : "—", this.amt(a.list, a.currency), gpEsc(a.agrees ? this.t("wh_agrees") : this.t("bu_ap_differs", { amount: glAmount(a.list, a.currency) })), acts];
    });
    const refuse = this.open.startsWith("bankno:") ? this.reasonForm(`dobankno:${this.open.slice(7)}`, "bu_reject_change", "acl_reject") : "";
    const table = rows.length ? this.table(["acl_f_company", "gp_col_account", "bu_col_to", "acl_bills_owed", "of_col_state", "of_col_action"], rows, [3]) : `<p class="note">${gpEsc(this.t("so_none"))}</p>`;
    const opts: [string, string][] = this.sampleOn ? X.companies.map((c) => [c.code, c.name]) : cos.map((c) => [c.id, c.name]);
    const pick = this.f["co"] ?? opts[0]?.[0] ?? "", joined = this.codeFor(pick);
    const setup = `<section class="of-form"><h2>${gpEsc(this.t("gp_setup"))}</h2><p class="note">${gpEsc(this.t("bu_change_rule"))}</p><div class="acl-form">${this.select("gpCo", "co", "acl_f_company", opts)}${joined ? "" : this.field("gpCode", "code", "gp_f_code", "gp_hint_code")}${this.field("gpIban", "iban", "bu_f_iban", "bu_hint_iban")}${this.field("gpAcct", "acct", "bu_f_account", "bu_hint_account")}${this.field("gpBank", "bank", "bu_f_bank_code", "bu_hint_bank_code")}${this.field("gpHolder", "holder", "bu_f_holder", "bu_hint_legal")}</div><div class="acl-acts">${this.btn("askbank", "bu_ask_change", "primary")}</div></section>`;
    return `${top}<p class="note">${gpEsc(this.t("gp_rule"))}</p><h2>${gpEsc(this.t("acl_companies"))}</h2>${table}${refuse}${this.twinsHtml()}${X.companies.length ? this.runsHtml() : ""}${setup}`;
  }
  private codeFor(pick: string): string { return this.sampleOn ? pick : [...this.ids].find(([, id]) => id === pick)?.[0] ?? ""; }
  private reasonForm(act: string, title: string, word: string): string {
    return `<section class="of-form"><h2>${gpEsc(this.t(title))}</h2>${this.field("gpWhy", "why", "acl_f_reason", "of_hint_reason")}<div class="acl-acts">${this.btn(act, word, "primary")}${this.btn("close", "crl_cancel")}</div></section>`;
  }
  private twinsHtml(): string {
    const tw = this.X.twins();
    if (!tw.length) return "";
    return `<h2>${gpEsc(this.t("gp_twins"))}</h2><p class="note">${gpEsc(this.t("gp_twin_rule"))}</p>${tw.map((x, i) => `<section class="of-form"><h3>${gpEsc(x.bills[0]!.supplier)} · ${gpEsc(x.number)} · ${this.amt(x.total, x.currency)}</h3><p class="note">${gpEsc(x.bills.map((b) => this.name(b.code)).join(", "))}</p>
      ${x.owner ? `<p>${gpEsc(this.t("gp_twin_owner", { name: this.name(x.owner), why: x.reason }))}</p>` : x.bills.some((b) => b.by === this.who) ? this.why("acl_why_own")
        : `<div class="acl-form">${this.select(`gpTw${i}`, `tw${i}`, "gp_f_owes", x.bills.map((b) => [b.code, this.name(b.code)]))}${this.field(`gpTwWhy${i}`, `tww${i}`, "acl_f_reason", "of_hint_reason")}</div><div class="acl-acts">${this.btn(`twin:${i}`, "acl_save")}</div>`}</section>`).join("")}`;
  }
  private runsHtml(): string {
    const X = this.X;
    const ticks = X.companies.map((c) => `<label class="of-check"><input type="checkbox" data-act="of:gp:pick:${gpEsc(c.code)}"${this.skip.has(c.code) ? "" : " checked"}><span>${gpEsc(c.name)}</span></label>`).join("");
    const runs = X.runs.slice().reverse().map((g) => {
      const parts = g.parts.map((p) => this.partHtml(g.id, p.code, p.why, X.company(p.code)!, X.part(g.id, p.code)!)).join("");
      const out = g.left.length ? `<h3>${gpEsc(this.t("bu_left_out", { n: g.left.length }))}</h3>${this.table(["acl_f_company", "acl_f_reason"], g.left.map((x) => [gpEsc(this.name(x.code)), gpEsc(this.t(x.why))]))}` : "";
      const totals = X.totals(g.id).map((x) => `<span class="of-nowrap">${gpEsc(this.t("gp_paid_of", { paid: glAmount(x.paid, x.currency), total: glAmount(x.total, x.currency) }))}</span>`).join(" · ");
      const ready = g.parts.some((p) => X.part(g.id, p.code)!.state === "approved");
      return `<section class="of-form"><h3>${gpEsc(g.id)} · ${gpEsc(this.t("bu_due_by", { date: g.dueBy }))}</h3><p class="note">${totals} · ${gpEsc(this.t("acl_prepared_by", { who: this.person(g.by) }))}</p>${ready ? `<div class="acl-acts">${this.btn(`send:${g.id}`, "bu_send_to_partner", "primary")}</div>` : ""}${parts}${out}</section>`;
    }).join("");
    return `<h2>${gpEsc(this.t("bu_runs"))}</h2><p class="note">${gpEsc(this.t("bu_run_rule"))}</p><div role="group" aria-label="${gpEsc(this.t("acl_companies"))}">${ticks}</div><div class="acl-form">${this.field("gpDue", "due", "acl_f_due_by", "of_hint_date", "numeric")}</div><div class="acl-acts">${this.btn("propose", "acl_run_propose", "primary")}</div>${runs ? `<p class="note">${gpEsc(this.t("bu_partner_note"))}</p>${runs}` : ""}`;
  }
  private partHtml(run: string, code: string, bad: string, c: GpCompany, r: PayRunX): string {
    const a: string[] = [], key = `${run}:${code}`;
    if (r.state === "prepared") a.push(r.by === this.who ? this.why("acl_why_own") : this.btn(`ok:${key}`, "of_do_approve", "primary"));
    if (["prepared", "approved"].includes(r.state)) a.push(this.btn(`back:${key}`, "acl_unmatch", "link"));
    const items = r.items.map((x) => {
      const ans = ["sent", "accepted"].includes(x.state) ? `<span class="acl-acts">${this.btn(`ans:${key}:${x.e2e}:confirmed`, "bu_partner_confirmed")}${this.btn(`ans:${key}:${x.e2e}:failed`, "bu_partner_failed", "link")}</span>` : x.state === "failed" ? gpEsc(x.why.includes("_") ? this.t(x.why) : x.why) : "";
      return [gpEsc(x.supplier), x.kind === "prepay" ? gpEsc(this.t("bu_in_advance")) : x.bills.map((n) => `<bdi class="of-nowrap">${gpEsc(n)}</bdi>`).join(", "), this.amt(x.amount, c.currency), this.c.chip(GP_CHIP[x.state] ?? "queued"), ans];
    });
    // bills left out sit in the same table, each with its reason, so nothing is hidden behind a fold
    for (const x of r.left) items.push([gpEsc(x.supplier), gpEsc(x.bill), "—", gpEsc(this.t("gp_left")), gpEsc(this.t(x.why))]);
    const file = r.file ? `<details><summary>${gpEsc(this.t("bu_bank_file"))}</summary><pre class="of-code" dir="ltr">${gpEsc(r.file.replace(/></g, ">\n<"))}</pre></details>` : "";
    const why = this.open === `back:${key}` ? `<div class="acl-form">${this.field("gpBackWhy", "why", "acl_f_reason", "of_hint_reason")}</div><div class="acl-acts">${this.btn(`doback:${key}`, "acl_unmatch", "primary")}${this.btn("close", "crl_cancel")}</div>` : r.withdrawn ? `<p class="note">${gpEsc(r.withdrawn.why)}</p>` : bad ? `<p class="note">${gpEsc(this.t(bad))}</p>` : "";
    return `<h3>${gpEsc(c.name)} · ${this.amt(r.total, c.currency)} · ${gpEsc(this.t(`bu_run_${r.state}`))}</h3>${this.table(["acl_f_supplier", "bu_col_bills", "of_col_amount", "of_col_state", "of_col_action"], items, [2])}${file}${why}${a.length ? `<div class="acl-acts">${a.join("")}</div>` : ""}`;
  }

  /** The sample: three invented companies with their own books, approved bills, one bill entered twice and one account still waiting. */
  private loadSample(): void {
    const day = this.c.today, X = new LiveGroupPay(() => day), due = fromDayNumber(dayNumber(day) + 14);
    const make = (code: string, name: string, currency: string, sups: [string, SupBank][], bills: [string, string, number, number][]): void => {
      const books = new LiveBooks(ACC_PEOPLE); books.gl.entity = { ...books.gl.entity, currency };
      const S = new LiveSuppliers(ACC_PEOPLE, books, () => day), A = new LiveAP(ACC_PEOPLE, books, S, () => day);
      for (const [n, bank] of sups) { const r = S.add({ name: n, legal_name: `${n} Ltd`, tax_id: "GB123456789", country: "GB", currency, terms: 14, bank }, "u-amina"); S.approve(r.id!, "u-jean"); }
      for (const [s, no, net, tax] of bills) { const r = A.enterBill({ supplier: s, number: no, date: day, due, account: "6000", net, taxBp: tax }, "u-amina"); if (r.ok) A.approveBill(r.id!, "u-jean"); }
      X.join({ code, name, books, ap: A }, "u-owner");
    };
    const contoso: SupBank = { iban: "GB82 WEST 1234 5698 7654 32", holder: "Contoso Ltd" }, fab: SupBank = { account: "000123456789", bankCode: "021000021", holder: "Fabrikam Ltd" }, ada: SupBank = { account: "5566778899", bankCode: "026009593", holder: "Adatum Ltd" };
    make("US01", "Northwind Inc", "USD", [["Contoso", contoso], ["Fabrikam", fab], ["Adatum", ada]], [["Contoso", "C-100", 1_000_000, 0], ["Fabrikam", "F-7", 240_000, 1000], ["Adatum", "A-55", 80_000, 0]]);
    make("IE01", "Northwind Ireland Ltd", "EUR", [["Contoso", contoso]], [["Contoso", "C-901", 400_000, 2300]]);
    make("US02", "Northwind Studios LLC", "USD", [["Fabrikam", fab], ["Adatum", ada]], [["Fabrikam", "F-9", 150_000, 0], ["Adatum", "A 055", 80_000, 0]]);
    for (const [code, bank] of [["US01", { account: "4400110022", bankCode: "021000021", holder: "Northwind Inc" }], ["IE01", { iban: "IE29 AIBK 9311 5212 3456 78", holder: "Northwind Ireland Ltd" }]] as [string, SupBank][]) { const r = X.askBank(code, bank, "u-jean"); X.decideBank(r.id!, true, "u-owner"); }
    X.askBank("US02", { account: "4400110099", bankCode: "021000021", holder: "Northwind Studios LLC" }, "u-jean");
    const g = X.propose(due, ["US01", "IE01", "US02"], "u-jean");
    X.approve(g.id!, "IE01", "u-owner"); X.send(g.id!, "u-owner");
    this.X = X; this.sampleOn = true; this.skip.clear(); delete this.f["co"];
  }

  act(a: string): boolean {
    if (!a.startsWith("of:gp:")) return false;
    const [, , k = "", v = "", w = "", x = "", y = ""] = a.split(":"), who = this.who;
    this.note = null; this.fresh();
    const X = this.X;
    if (k === "sample") this.loadSample();
    else if (k === "go") this.jump = v;
    else if (k === "close") this.open = "";
    else if (k === "pick") { if (this.skip.has(v)) this.skip.delete(v); else this.skip.add(v); }
    else if (k === "askbank") this.askBank();
    else if (k === "bankok") this.said(X.decideBank(v, true, who), "bu_ok_change_done");
    else if (k === "bankno" || k === "back") { this.open = k === "back" ? `back:${v}:${w}` : `bankno:${v}`; this.f["why"] = ""; }
    else if (k === "dobankno") { const r = X.decideBank(v, false, who, this.f["why"] ?? ""); this.said(r, "bu_ok_change_refused"); if (r.ok) this.open = ""; }
    else if (k === "twin") { const tw = X.twins()[Number(v)]; if (tw) this.said(X.settleTwin(tw.key, this.f[`tw${v}`] ?? tw.bills[0]!.code, this.f[`tww${v}`] ?? "", who), "acl_ok_kept"); }
    else if (k === "propose") this.said(X.propose((this.f["due"] ?? "").trim() || this.c.today, X.companies.map((c) => c.code).filter((c) => !this.skip.has(c)), who), "acl_ok_run");
    else if (k === "ok") this.said(X.approve(v, w, who), "of_state_approved");
    else if (k === "doback") { const r = X.withdraw(v, w, this.f["why"] ?? "", who); this.said(r, "acl_ok_kept"); if (r.ok) this.open = ""; }
    else if (k === "send") this.said(X.send(v, who), "bu_ok_sent");
    else if (k === "ans") this.said(X.answer(v, w, x, y === "confirmed" ? "confirmed" : "failed", y === "confirmed" ? "" : "bu_partner_refused"), y === "confirmed" ? "bu_ok_paid" : "bu_ok_failed");
    this.keepAll();
    return true;
  }
  /** Joins the chosen company on its first account, then asks for the account; everything typed stays until it is accepted. */
  private askBank(): void {
    const first = this.sampleOn ? this.X.companies[0]?.code : this.c.companies()[0]?.id, pick = this.f["co"] ?? first ?? "";
    let code = this.codeFor(pick);
    if (!code) {
      const books = this.c.books(pick), ap = this.c.engine(pick, () => books), name = this.c.companies().find((c) => c.id === pick)?.name ?? "";
      if (!ap) { this.said({ ok: false, why: "gp_why_no_suppliers" }, ""); return; }
      const j = this.X.join({ code: this.f["code"] ?? "", name, books, ap }, this.who);
      if (!j.ok) { this.said(j, ""); return; }
      code = j.id!; this.ids.set(code, pick);
    }
    const iban = (this.f["iban"] ?? "").trim(), holder = (this.f["holder"] ?? "").trim() || this.name(code);
    const r = this.X.askBank(code, iban ? { iban, holder } : { account: (this.f["acct"] ?? "").trim(), bankCode: (this.f["bank"] ?? "").trim(), holder }, this.who);
    this.said(r, "bu_ok_change_waits");
    if (r.ok) for (const key of ["code", "iban", "acct", "bank", "holder"]) this.f[key] = "";
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:gp:")) return false;
    const rest = key.slice(6);
    if (rest === "who") { if (ACC_PEOPLE.some((p) => p.id === value)) this.who = value; }
    else if (rest.startsWith("f:")) this.f[rest.slice(2)] = value;
    return true;
  }
}
