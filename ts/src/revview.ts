/** Revenue under contracts on screen (enterprise step 6a; catalog/revenue.v1.json; Johnny's ERP-04): contracts with their lines and
 *  selling prices, the price shared out, approval by a second person, changes (separate contract, prospective, cumulative catch-up,
 *  new variable estimate), the monthly recognition sent to LynkAcc and approved there by someone else, the reconciliation of contract
 *  assets and liabilities, revenue by kind and the remaining obligations. Doors: billing a contract in LynkInv, a customer's
 *  contracts in LynkCRM and accepting milestones in LynkProj. Pages are drawn only here from LynkAcc's revenue engine
 *  (ts/src/revlive.ts). Words live in web/office (prefix rv_). The host binds data-act (of:rv:...) and data-in (of:rv:...). */
import { LiveRevenue, monthEnd, rvNextMonth } from "./revlive.js";
import type { RvContract, RvKind, RvLineIn } from "./revlive.js";
import { REVENUE } from "./revenue.generated.js";
import type { LiveBooks } from "./acclive.js";
import type { LiveInvoices } from "./invlive.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import type { GridRow } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface RvCtx { t: Tf; money: (minor: number) => string; icon: (id: string) => string; today: string; books: () => LiveBooks; inv: () => LiveInvoices;
  chip: (s: "queued" | "sent" | "accepted" | "confirmed" | "failed") => string }
/** LynkAcc's two pages, and the doors in LynkInv, LynkCRM and LynkProj. */
export const RV_PAGES = ["acc_revenue", "acc_rev_schedule", "iv_contracts", "crm_revenue", "pj_revenue"] as const;
const rvEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const RV_CHIP: Record<string, "queued" | "sent" | "accepted" | "confirmed" | "failed"> = { draft: "queued", waiting: "sent", active: "accepted", completed: "confirmed", cancelled: "failed" };
const RV_SEATS: readonly { id: string; role: string; name: string }[] = [
  { id: "u-owner", role: "owner", name: "of_role_owner" }, { id: "u-amina", role: "accountant", name: "of_sample_staff_1" },
  { id: "u-jean", role: "finance", name: "of_sample_staff_2" }, { id: "u-pm", role: "project_manager", name: "wk_sample_staff_3" },
];
const RV_KINDS = Object.keys(REVENUE.kinds) as RvKind[];
const prevMonth = (m: string): string => { const y = Number(m.slice(0, 4)), mo = Number(m.slice(5, 7)); return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, "0")}`; };

export class RevView {
  who = "u-amina"; note: { ok: boolean; text: string } | null = null; sampleOn = false; open = "";
  f: Record<string, string> = {}; lp: (string | null)[] = [];
  lg = new DataGrid("rvl", [], 0);
  private boundTo: LiveBooks | null = null; private E!: LiveRevenue;
  constructor(private c: RvCtx) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private m = (n: number): string => rvEsc(this.c.money(n));
  /** The engine follows LynkAcc's books: a new set of books (the sample) starts it again. LynkInv bills through it. */
  get X(): LiveRevenue {
    const b = this.c.books();
    if (b !== this.boundTo || !this.E) {
      this.boundTo = b; this.E = new LiveRevenue(b.gl.entity.currency, () => this.c.today);
      this.E.users = RV_SEATS.map((s) => ({ id: s.id, role: s.role as never })); this.sampleOn = false;
    }
    this.c.inv().contracts = this.E;
    return this.E;
  }
  private role(id = this.who): string { return RV_SEATS.find((p) => p.id === id)?.role ?? ""; }
  private preparer(): boolean { return ["accountant", "owner"].includes(this.role()); }
  private approver(): boolean { return ["finance", "owner"].includes(this.role()); }
  title(page: string): string { return this.t(`rv_page_${page}`); }

  // ---- parts -----------------------------------------------------------------------------------------------------------------
  private top(page: string): string {
    const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
    const who = `<label class="of-field acl-who" for="rvWho"><span>${rvEsc(this.t("acl_working_as"))}</span><select id="rvWho" data-in="of:rv:who">${RV_SEATS.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${rvEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`rv_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
    return `<h1>${rvEsc(this.title(page))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${rvEsc(this.t("rv_sample_on"))}</span></p>` : ""}<div class="acl-form">${who}</div>${n}<p class="note">${rvEsc(this.t(`rv_rule_${page}`))}</p>`;
  }
  private btn(act: string, word: string, cls = "secondary", vars?: Record<string, string | number>): string { return `<button class="${cls}" data-act="of:rv:${rvEsc(act)}">${rvEsc(this.t(word, vars))}</button>`; }
  private field(id: string, key: string, label: string, hint: string, mode = "text", vars?: Record<string, string | number>): string {
    return `<label class="of-field" for="${id}"><span>${rvEsc(this.t(label, vars))}</span><input id="${id}" data-in="of:rv:f:${key}" inputmode="${mode}" autocomplete="off" value="${rvEsc(this.f[key] ?? "")}" placeholder="${rvEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][]): string {
    const v = this.f[key] ?? opts[0]?.[0] ?? "";
    return `<label class="of-field" for="${id}"><span>${rvEsc(this.t(label))}</span><select id="${id}" data-in="of:rv:f:${key}">${opts.map(([a, b]) => `<option value="${rvEsc(a)}"${a === v ? " selected" : ""}>${rvEsc(b)}</option>`).join("")}</select></label>`;
  }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    const h = head.map((x) => this.t(x));
    return `<div class="dg-wrap${h.length >= 5 ? " acl-wrap acl-wide" : ""}"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${rvEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${rvEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private acts(list: string[]): string { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
  private why(word: string): string { return `<span class="of-why">${rvEsc(this.t(word))}</span>`; }
  private section(title: string, body: string, rule?: string): string { return `<section class="of-form"><h2>${rvEsc(this.t(title))}</h2>${rule ? `<p class="note">${rvEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private none(): string { return `<p class="note">${rvEsc(this.t("rv_none"))}</p>`; }
  private said(r: { ok: boolean; why?: string }, okWord: string, vars: Record<string, string | number> = {}): boolean { this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(r.why ?? "wf_why_state") }; return r.ok; }
  private chip(c: RvContract): string { return `${this.c.chip(RV_CHIP[c.state] ?? "queued")} ${rvEsc(this.t(`rv_st_${c.state}`))}`; }
  private empty(page: string): string {
    return `${this.top(page)}<div class="of-empty"><p>${rvEsc(this.t("rv_no_contracts"))}</p><p class="note">${rvEsc(this.t("rv_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}${this.preparer() && page !== "acc_revenue" ? this.btn("go:acc_revenue", "rv_page_acc_revenue") : ""}</div></div>`;
  }
  private position(c: RvContract): string {
    const p = this.X.position(c);
    return p.liability ? rvEsc(this.t("rv_pos_liability", { amount: this.c.money(p.liability) })) : p.asset ? rvEsc(this.t("rv_pos_asset", { amount: this.c.money(p.asset) })) : rvEsc(this.t("rv_pos_even"));
  }
  private kindWord(k: string): string { return this.t(`rv_kind_${k}`); }

  // ---- the lines of a new contract, typed or pasted several at once -------------------------------------------------------------
  private lineGrid(): DataGrid {
    const g = new DataGrid("rvl", [
      { key: "kind", label: "rv_col_kind", kind: "choice", options: RV_KINDS.map((k) => [k, this.kindWord(k)] as [string, string]) },
      { key: "text", label: "rv_col_line", kind: "text", hint: "rv_hint_line" },
      { key: "ssp", label: "rv_col_ssp", kind: "amount", hint: "rv_hint_ssp" },
      { key: "from", label: "wf_f_from", kind: "date", hint: "of_hint_date" },
      { key: "to", label: "wf_f_to", kind: "date", hint: "of_hint_date" },
      { key: "ms", label: "rv_col_milestones", kind: "text", hint: "rv_hint_milestones" },
    ], 0, { kind: "licence" });
    g.rows = this.lg.rows.length ? this.lg.rows : [{ kind: "licence", text: "", ssp: "", from: "", to: "", ms: "" }, { kind: "subscription", text: "", ssp: "", from: "", to: "", ms: "" }]; this.lg = g; return g;
  }
  /** "Design 30, Build 70" → milestones in basis points. */
  private milestonesOf(text: string): { text: string; bp: number }[] | null {
    const out: { text: string; bp: number }[] = [];
    for (const part of text.split(",").map((x) => x.trim()).filter(Boolean)) {
      const m = part.match(/^(.*?)[\s:]+([\d.,]+)\s*%?$/); if (!m) return null;
      const bp = parseAmount(m[2]!, 2); if (bp === null || !m[1]!.trim()) return null;
      out.push({ text: m[1]!.trim(), bp });
    }
    return out.length ? out : null;
  }
  private lineFrom(r: GridRow): RvLineIn | string {
    const kind = (r["kind"] ?? "licence") as RvKind, pat = REVENUE.kinds[kind]?.pattern;
    const ssp = parseAmount((r["ssp"] ?? "").trim(), 2); if (ssp === null) return "rv_why_ssp";
    const l: RvLineIn = { kind, text: r["text"] ?? "", ssp };
    if (pat === "ratable") { l.start = (r["from"] ?? "").trim(); l.end = (r["to"] ?? "").trim(); }
    if (pat === "point" && (r["from"] ?? "").trim()) l.delivered = (r["from"] ?? "").trim();
    if (pat === "milestone") { const ms = this.milestonesOf(r["ms"] ?? ""); if (!ms) return "rv_why_milestones"; l.milestones = ms; }
    return l;
  }

  // ---- pages -------------------------------------------------------------------------------------------------------------------
  draw(page: string): string {
    switch (page) {
      case "acc_revenue": return this.contractsPage();
      case "acc_rev_schedule": return this.schedulePage();
      case "iv_contracts": return this.billingPage();
      case "crm_revenue": return this.crmPage();
      case "pj_revenue": return this.projectPage();
      default: return "";
    }
  }
  private contractRow(c: RvContract): string[] {
    const X = this.X, a: string[] = [this.btn(`open:${c.id}`, this.open === `c:${c.id}` ? "wf_hide" : "cm_details", "link")];
    if (c.state === "waiting") a.push(this.approver() && c.preparedBy !== this.who ? this.btn(`approve:${c.id}`, "rv_approve", "primary") : this.why(c.preparedBy === this.who ? "rv_why_own" : "rv_why_finance_approves"));
    return [`<strong>${rvEsc(c.customer)}</strong><br><span class="note"><bdi class="of-nowrap">${rvEsc(c.ref || c.id)}</bdi>${c.parent ? ` · ${rvEsc(this.t("rv_separate_of", { id: c.parent }))}` : ""}</span>`, this.m(X.priceOf(c)), this.m(c.billed), this.m(c.recognised), this.position(c), this.chip(c), this.acts(a)];
  }
  private details(c: RvContract): string {
    const X = this.X, lines = c.obligations.map((o) => {
      const when = o.pattern === "ratable" ? this.t("rv_when_ratable", { from: o.start, to: o.end }) : o.pattern === "point" ? (o.delivered ? this.t("rv_when_point", { day: o.delivered }) : this.t("rv_when_not_yet")) : o.milestones.map((m) => `${m.text} ${(m.bp / 100).toFixed(0)}%${m.accepted ? ` ✓ ${m.accepted}` : ""}`).join(", ");
      const a = o.pattern === "point" && !o.delivered && c.state === "active" && ["accountant", "project_manager", "owner"].includes(this.role()) ? [`<div class="acl-form">${this.field(`rvDel${o.id}`, `del:${o.id}`, "rv_f_delivered", "of_hint_date", "numeric")}</div>`, this.btn(`deliver:${c.id}:${o.id}`, "rv_deliver")] : [];
      return [`<strong>${rvEsc(o.text)}</strong><br><span class="note">${rvEsc(this.kindWord(o.kind))} · ${rvEsc(when)}</span>`, this.m(o.ssp), this.m(o.alloc), this.m(o.recognised), this.acts(a)];
    });
    const ch = X.changes.filter((x) => x.contract === c.id).map((x) => [rvEsc(this.t(`rv_ch_${x.kind}`)), `<span dir="ltr">${rvEsc(x.day)}</span>`, rvEsc(x.reason), x.state === "approved" ? rvEsc(this.t("rv_ch_approved")) : this.approver() && x.by !== this.who ? this.btn(`approvech:${x.id}`, "rv_approve", "primary") : this.why(x.by === this.who ? "rv_why_own" : "rv_why_finance_approves")]);
    const change = c.state === "active" && this.preparer() ? this.changeForm(c) : "";
    return `${this.table(["rv_col_line", "rv_col_ssp", "rv_col_allocated", "rv_col_recognised", "of_col_action"], lines, [1, 2, 3])}${ch.length ? this.table(["rv_col_change", "rv_f_day", "wf_f_reason", "wf_col_state"], ch) : ""}${change}`;
  }
  private changeForm(c: RvContract): string {
    const kinds: [string, string][] = (["prospective", "catch_up", "separate_contract", "estimate"] as const).map((k) => [k, this.t(`rv_ch_${k}`)]);
    const k = this.f["chk"] ?? "prospective";
    const sspFields = k === "prospective" ? c.obligations.filter((o) => o.recognised < o.alloc).map((o) => this.field(`rvSsp${o.id}`, `ssp:${o.id}`, "rv_f_ssp_from_line", "rv_hint_ssp", "decimal", { line: o.text })).join("") : "";
    const add = k === "prospective" || k === "separate_contract" ? `<h3>${rvEsc(this.t("rv_added_line"))}</h3><div class="acl-form">${this.select("rvAk", "akind", "rv_col_kind", RV_KINDS.map((x) => [x, this.kindWord(x)] as [string, string]))}${this.field("rvAt", "atext", "rv_col_line", "rv_hint_line")}${this.field("rvAs", "assp", "rv_col_ssp", "rv_hint_ssp", "decimal")}${this.field("rvAf", "afrom", "wf_f_from", "of_hint_date", "numeric")}${this.field("rvAto", "ato", "wf_f_to", "of_hint_date", "numeric")}</div>` : "";
    const variable = k === "estimate" ? `<div class="acl-form">${this.field("rvVa", "vamt", "rv_f_variable", "rv_hint_variable", "decimal")}${this.select("rvVm", "vmethod", "rv_f_method", REVENUE.variable.methods.map((x) => [x, this.t(`rv_m_${x}`)] as [string, string]))}${this.field("rvVr", "vwhy", "rv_f_constraint", "rv_hint_constraint")}</div>` : "";
    return this.section("rv_change", `<div class="acl-form">${this.select("rvChk", "chk", "rv_col_change", kinds)}${this.field("rvChd", "chd", "rv_f_day", "of_hint_date", "numeric")}${this.field("rvChr", "chr", "wf_f_reason", "rv_hint_reason")}${k !== "estimate" ? this.field("rvChp", "chp", "rv_f_price_change", "rv_hint_price_change", "decimal") : ""}</div>${variable}${sspFields ? `<div class="acl-form">${sspFields}</div>` : ""}${add}<div class="acl-acts">${this.btn(`change:${c.id}`, "rv_record_change", "primary")}</div>`, `rv_rule_ch_${k}`);
  }
  private contractsPage(): string {
    const X = this.X;
    const list = X.contracts.length ? this.table(["rv_col_customer", "rv_col_price", "rv_col_billed", "rv_col_recognised", "rv_col_position", "wf_col_state", "of_col_action"], X.contracts.map((c) => this.contractRow(c)), [1, 2, 3]) : "";
    const open = X.contracts.find((c) => this.open === `c:${c.id}`);
    const form = this.preparer() ? this.section("rv_new_contract", `<div class="acl-form">${this.field("rvCu", "cust", "rv_col_customer", "rv_hint_customer")}${this.field("rvRef", "ref", "rv_f_ref", "rv_hint_ref")}${this.field("rvDay", "day", "rv_f_signed", "of_hint_date", "numeric")}${this.field("rvPr", "price", "rv_col_price", "rv_hint_price", "decimal")}</div>
      <div class="acl-form">${this.field("rvVa0", "v0", "rv_f_variable", "rv_hint_variable", "decimal")}${this.select("rvVm0", "vm0", "rv_f_method", REVENUE.variable.methods.map((x) => [x, this.t(`rv_m_${x}`)] as [string, string]))}${this.field("rvVr0", "vr0", "rv_f_constraint", "rv_hint_constraint")}</div>
      ${this.lineGrid().html(this.c.t, rvEsc, "of:rv:grid:l", this.lp)}<div class="acl-acts">${this.btn("create", "rv_create", "primary")}</div>`, "rv_alloc_rule") : this.why("rv_why_accountant_sets_up");
    if (!X.contracts.length) return `${this.empty("acc_revenue")}${form}`;
    return `${this.top("acc_revenue")}${this.section("rv_contracts", list)}${open ? this.section("rv_lines", this.details(open), "rv_lines_rule") : ""}${form}`;
  }
  private schedulePage(): string {
    const X = this.X; if (!X.contracts.length) return this.empty("acc_rev_schedule");
    const b = this.c.books(), first = X.contracts.filter((c) => c.state !== "waiting").map((c) => c.day.slice(0, 7)).sort()[0] ?? this.c.today.slice(0, 7);
    const month = X.lastMonth() ? rvNextMonth(X.lastMonth()!) : first;
    const p = X.preview(month);
    const prev = p.perContract.flatMap((pc) => { const c = X.contract(pc.contract)!; return pc.lines.map((l) => [rvEsc(c.customer), rvEsc(c.obligations.find((o) => o.id === l.ob)?.text ?? ""), this.m(l.amount)]); });
    const due = monthEnd(month) <= this.c.today;
    const run = this.preparer() ? (due ? this.btn(`run:${month}`, "rv_run", "primary", { month }) : this.why("rv_why_month_not_over")) : this.why("rv_why_accountant_runs");
    const journal = p.lines.length ? this.table(["rv_col_account", "rv_col_debit", "rv_col_credit"], p.lines.map(([a, d, cr]) => [rvEsc(a), d ? this.m(d) : "", cr ? this.m(cr) : ""]), [1, 2]) : "";
    const runs = X.runs.slice().reverse().map((r) => {
      const inBooks = r.journal ? b.gl.posted(`rev:${r.month}`) : true;
      const a = r.journal && !inBooks ? (this.approver() && r.by !== this.who ? [this.btn(`books:${r.journal}`, "rv_approve_books", "primary")] : [this.why(r.by === this.who ? "rv_why_own" : "rv_why_finance_approves")]) : [];
      return [`<strong>${rvEsc(r.month)}</strong> · ${rvEsc(r.id)}`, this.m(r.amount), rvEsc(this.t(!r.journal ? "rv_nothing" : inBooks ? "rv_in_books" : "rv_waiting_books")), this.acts(a)];
    });
    const bal = X.balances(), books = { liability: b.balance(REVENUE.accounts.contract_liability), asset: b.balance(REVENUE.accounts.contract_asset) };
    const rec = this.table(["cm_col_what", "rv_col_engine", "rv_col_books", "cm_rec_difference"], [
      [rvEsc(this.t("rv_contract_liabilities")), this.m(bal.liability), this.m(books.liability), this.m(bal.liability - books.liability)],
      [rvEsc(this.t("rv_contract_assets")), this.m(bal.asset), this.m(books.asset), this.m(bal.asset - books.asset)]], [1, 2, 3]);
    const kinds = RV_KINDS.filter((k) => X.runs.some((r) => r.byKind[k]));
    const byKind = kinds.length ? this.table(["rv_f_month", ...kinds.map((k) => `rv_kind_${k}`)], X.runs.map((r) => [rvEsc(r.month), ...kinds.map((k) => this.m(r.byKind[k] ?? 0))]), kinds.map((_, i) => i + 1)) : this.none();
    const asOf = X.lastMonth() ? monthEnd(X.lastMonth()!) : this.c.today, rem = X.remaining(asOf);
    const remaining = rem.length ? this.table(["rv_col_customer", "rv_col_line", "rv_col_left", "rv_col_within12", "rv_col_later", "rv_col_unscheduled"], rem.map((r) => { const c = X.contract(r.contract)!; return [rvEsc(c.customer), rvEsc(c.obligations.find((o) => o.id === r.ob)?.text ?? ""), this.m(r.left), this.m(r.within12), this.m(r.later), this.m(r.unscheduled)]; }), [2, 3, 4, 5]) : this.none();
    return `${this.top("acc_rev_schedule")}${this.section("rv_next_month", `<p><strong>${rvEsc(this.t("rv_month_total", { month, amount: this.c.money(p.amount) }))}</strong></p>${prev.length ? this.table(["rv_col_customer", "rv_col_line", "rv_col_amount"], prev, [2]) : this.none()}${journal}<div class="acl-acts">${run}</div>`, "rv_run_rule")}
      ${this.section("rv_runs", runs.length ? this.table(["rv_f_month", "rv_col_amount", "wf_col_state", "of_col_action"], runs, [1]) : this.none(), "rv_books_rule")}${this.section("rv_reconcile", rec, "rv_rec_rule")}${this.section("rv_by_kind", byKind)}${this.section("rv_remaining", `<p class="note">${rvEsc(this.t("rv_as_of", { day: asOf }))}</p>${remaining}`, "rv_remaining_rule")}`;
  }
  private billingPage(): string {
    const X = this.X; if (!X.contracts.length) return this.empty("iv_contracts");
    const L = this.c.inv();
    const active = X.contracts.filter((c) => c.state === "active");
    const rows = active.map((c) => [`<strong>${rvEsc(c.customer)}</strong><br><span class="note"><bdi class="of-nowrap">${rvEsc(c.ref || c.id)}</bdi></span>`, this.m(X.priceOf(c)), this.m(c.billed), this.position(c), this.acts([`<div class="acl-form">${this.field(`rvBill${c.id}`, `bill:${c.id}`, "rv_f_bill", "rv_hint_bill", "decimal")}</div>`, this.btn(`bill:${c.id}`, "rv_bill", "primary")])]);
    const waiting = L.invoices.filter((i) => i.source === "contract" && i.state === "awaiting_approval").map((i) => [rvEsc(X.contract(i.ref)?.customer ?? i.ref), this.m(i.total),
      this.acts([this.approver() && i.preparedBy !== this.seatBooksId() ? this.btn(`invok:${i.id}`, "rv_approve", "primary") : this.why(i.preparedBy === this.seatBooksId() ? "rv_why_own" : "rv_why_finance_approves")])]);
    return `${this.top("iv_contracts")}${this.section("rv_bill_contracts", rows.length ? this.table(["rv_col_customer", "rv_col_price", "rv_col_billed", "rv_col_position", "of_col_action"], rows, [1, 2]) : this.none(), "rv_bill_rule")}${waiting.length ? this.section("rv_invoices_waiting", this.table(["rv_col_customer", "rv_col_amount", "of_col_action"], waiting, [1])) : ""}`;
  }
  /** LynkInv and LynkAcc know the same people under the books' ids: the accountant prepares, finance approves. */
  private seatBooksId(id = this.who): string { return ({ "u-amina": "u-amina", "u-jean": "u-jean", "u-owner": "u-owner", "u-pm": "u-amina" } as Record<string, string>)[id] ?? id; }
  private crmPage(): string {
    const X = this.X; if (!X.contracts.length) return this.empty("crm_revenue");
    const customers = [...new Set(X.contracts.map((c) => c.customer))];
    const rows = customers.flatMap((cu) => X.statusFor(cu).map((s) => [`<strong>${rvEsc(cu)}</strong><br><span class="note"><bdi class="of-nowrap">${rvEsc(s.ref || s.contract)}</bdi></span>`, this.m(s.price), this.m(s.billed), this.m(s.recognised), this.m(s.left), `${this.c.chip(RV_CHIP[s.state] ?? "queued")} ${rvEsc(this.t(`rv_st_${s.state}`))}`]));
    return `${this.top("crm_revenue")}${this.section("rv_customer_contracts", this.table(["rv_col_customer", "rv_col_price", "rv_col_billed", "rv_col_recognised", "rv_col_left", "wf_col_state"], rows, [1, 2, 3, 4]))}`;
  }
  private projectPage(): string {
    const X = this.X; if (!X.contracts.length) return this.empty("pj_revenue");
    const pm = ["project_manager", "owner"].includes(this.role());
    const rows = X.milestones().map((m) => [`<strong>${rvEsc(m.name)}</strong><br><span class="note">${rvEsc(m.customer)} · ${rvEsc(m.text)}</span>`, rvEsc(`${(m.bp / 100).toFixed(0)}%`), this.m(m.amount),
      m.accepted ? rvEsc(this.t("rv_accepted_on", { day: m.accepted })) : pm ? this.acts([`<div class="acl-form">${this.field(`rvAcc${m.id}`, `acc:${m.id}`, "rv_f_accepted", "of_hint_date", "numeric")}</div>`, this.btn(`accept:${m.contract}:${m.id}`, "rv_accept", "primary")]) : this.why("rv_why_pm_accepts")]);
    return `${this.top("pj_revenue")}${this.section("rv_milestones", rows.length ? this.table(["rv_col_milestone", "rv_col_share", "rv_col_amount", "of_col_action"], rows, [1, 2]) : this.none(), "rv_milestone_rule")}`;
  }

  // ---- the sample (labelled Sample) ------------------------------------------------------------------------------------------
  private loadSample(): void {
    const X = this.X; if (X.contracts.length) { this.sampleOn = true; return; }
    const now = this.c.today.slice(0, 7), last = prevMonth(now), start = `${last}-01`, y = Number(last.slice(0, 4)), end = `${y + 1}${start.slice(4)}`;
    const yearEnd = (d: string): string => { const n = new Date(`${end}T00:00:00Z`); n.setUTCDate(n.getUTCDate() - 1); return n.toISOString().slice(0, 10); };
    const to = yearEnd(start);
    const c1 = X.create({ customer: this.t("rv_sample_customer_1"), ref: "C-1001", day: start, currency: X.base, price: 9_000_000, lines: [
      { kind: "licence", text: this.t("rv_sample_licence"), ssp: 5_000_000, delivered: start },
      { kind: "subscription", text: this.t("rv_sample_subscription"), ssp: 3_000_000, start, end: to },
      { kind: "support", text: this.t("rv_sample_support"), ssp: 2_000_000, start, end: to }] }, "u-amina");
    const c2 = X.create({ customer: this.t("rv_sample_customer_2"), ref: "C-1002", day: start, currency: X.base, price: 1_200_000, lines: [{ kind: "support", text: this.t("rv_sample_support"), ssp: 1_200_000, start, end: to }] }, "u-amina");
    const c3 = X.create({ customer: this.t("rv_sample_customer_1"), ref: "C-1003", day: start, currency: X.base, price: 2_000_000, lines: [{ kind: "services", text: this.t("rv_sample_services"), ssp: 2_000_000, milestones: [{ text: this.t("rv_sample_ms_design"), bp: 3000 }, { text: this.t("rv_sample_ms_build"), bp: 4000 }, { text: this.t("rv_sample_ms_live"), bp: 3000 }] }] }, "u-amina");
    for (const c of [c1, c2, c3]) if (c.ok) X.approve(c.id!, "u-jean");
    const ms = X.milestones()[0]; if (ms) X.acceptMilestone(ms.contract, ms.id, `${last}-20`, "u-pm");
    // The first bills go out through LynkInv: a quarter of C-1001 and C-1002's year ahead.
    const L = this.c.inv(), cust = (name: string): string => L.customers.find((x) => x.name === name)?.id ?? L.addCustomer({ name, currency: L.base, terms: "net_30" }).id!;
    for (const [c, amt] of [[c1, 2_250_000], [c2, 1_200_000]] as const) {
      if (!c.ok) continue;
      const k = X.contract(c.id!)!, d = L.draft({ customer: cust(k.customer), lines: [{ text: k.ref, qty: 1000, unit: amt, tax_bp: 0 }], source: "contract", ref: k.id }, "u-amina");
      if (d.ok && L.issue(d.id!, "u-amina").id === "awaiting_approval") L.approve(d.id!, "u-jean");
    }
    const r = X.recognise(last, this.c.books(), "u-amina"); if (r.ok) { const run = X.runs[X.runs.length - 1]!; if (run.journal) this.c.books().approvePending(run.journal, "u-jean"); }
    this.who = "u-amina"; this.sampleOn = true;
  }

  // ---- buttons and typing -----------------------------------------------------------------------------------------------------
  private jump: string | null = null;
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  act(a: string): boolean {
    if (!a.startsWith("of:rv:")) return false;
    const parts = a.split(":"), k = parts[2] ?? "", v = parts[3] ?? "", X = this.X, who = this.who, f = this.f;
    if (k !== "grid") this.note = null;
    if (k === "sample") this.loadSample();
    else if (k === "go") this.jump = v;
    else if (k === "grid") { const n = this.lineGrid().act(parts.slice(4).join(":")); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; }
    else if (k === "open") this.open = this.open === `c:${v}` ? "" : `c:${v}`;
    else if (k === "approve") this.said(X.approve(v, who), "rv_ok_approved");
    else if (k === "approvech") this.said(X.approveChange(v, who), "rv_ok_change_approved");
    else if (k === "deliver") this.said(X.deliver(v, parts.slice(4).join(":"), (f[`del:${parts.slice(4).join(":")}`] ?? "").trim(), who), "rv_ok_delivered");
    else if (k === "accept") { const ms = parts.slice(4).join(":"); this.said(X.acceptMilestone(v, ms, (f[`acc:${ms}`] ?? "").trim(), who), "rv_ok_accepted"); }
    else if (k === "run") this.said(X.recognise(v, this.c.books(), who), "rv_ok_run", { month: v });
    else if (k === "books") { const r = this.c.books().approvePending(parts.slice(3).join(":"), this.seatBooksId()); this.said({ ok: r.ok, ...(r.why ? { why: r.why } : {}) }, "rv_ok_in_books"); }
    else if (k === "create") {
      const g = this.lineGrid(), lines: RvLineIn[] = [], probs: (string | null)[] = [];
      for (const r of g.filled()) { const l = this.lineFrom(r); if (typeof l === "string") probs.push(l); else { lines.push(l); probs.push(null); } }
      this.lp = probs;
      const price = parseAmount((f["price"] ?? "").trim(), 2), v0 = (f["v0"] ?? "").trim();
      const variable = v0 ? { amount: parseAmount(v0, 2) ?? Number.NaN, method: (f["vm0"] ?? "expected_value") as never, reason: f["vr0"] ?? "" } : null;
      const r = probs.find(Boolean) ? { ok: false, why: probs.find(Boolean)! } : X.create({ customer: f["cust"] ?? "", ref: f["ref"] ?? "", day: (f["day"] ?? "").trim(), currency: X.base, price: price ?? -1, variable, lines }, who);
      if (this.said(r, "rv_ok_created")) { for (const q of ["cust", "ref", "day", "price", "v0", "vr0"]) f[q] = ""; this.lg.reset(0); this.lp = []; this.open = `c:${r.id}`; }
    }
    else if (k === "change") {
      const c = X.contract(v); if (!c) return true;
      const kind = (f["chk"] ?? "prospective") as never, ssp: Record<string, number> = {};
      for (const o of c.obligations) { const s = (f[`ssp:${o.id}`] ?? "").trim(); if (s) ssp[o.id] = parseAmount(s, 2) ?? -1; }
      const add: RvLineIn[] = (f["atext"] ?? "").trim() ? [{ kind: (f["akind"] ?? "subscription") as RvKind, text: f["atext"] ?? "", ssp: parseAmount((f["assp"] ?? "").trim(), 2) ?? -1, start: (f["afrom"] ?? "").trim(), end: (f["ato"] ?? "").trim(), delivered: (f["afrom"] ?? "").trim() || null }] : [];
      const vamt = (f["vamt"] ?? "").trim();
      const r = X.change({ contract: v, kind, day: (f["chd"] ?? "").trim(), reason: f["chr"] ?? "", priceChange: (f["chp"] ?? "").trim() ? parseAmount((f["chp"] ?? "").trim(), 2) ?? Number.NaN : 0, ssp, add,
        variable: vamt ? { amount: parseAmount(vamt, 2) ?? Number.NaN, method: (f["vmethod"] ?? "expected_value") as never, reason: f["vwhy"] ?? "" } : null }, who);
      if (this.said(r, "rv_ok_change")) for (const q of ["chd", "chr", "chp", "atext", "assp", "afrom", "ato", "vamt", "vwhy"]) f[q] = "";
    }
    else if (k === "bill") {
      const c = X.contract(v); const amt = parseAmount((f[`bill:${v}`] ?? "").trim(), 2);
      if (!c || amt === null || amt <= 0) { this.said({ ok: false, why: "rv_why_amount" }, ""); return true; }
      const L = this.c.inv(), cid = L.customers.find((x) => x.name === c.customer)?.id ?? L.addCustomer({ name: c.customer, currency: L.base, terms: "net_30" }).id!;
      const d = L.draft({ customer: cid, lines: [{ text: c.ref || c.id, qty: 1000, unit: amt, tax_bp: 0 }], source: "contract", ref: c.id }, this.seatBooksId());
      const r = d.ok ? L.issue(d.id!, this.seatBooksId()) : d;
      if (this.said(r, r.id === "awaiting_approval" ? "rv_ok_bill_waiting" : "rv_ok_billed")) f[`bill:${v}`] = "";
    }
    else if (k === "invok") this.said(this.c.inv().approve(v, this.seatBooksId()), "rv_ok_billed");
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:rv:")) return false;
    const rest = key.slice(6);
    if (rest === "who") { this.who = value; this.note = null; }
    else if (rest.startsWith("f:")) this.f[rest.slice(2)] = value;
    else if (rest.startsWith("grid:")) { const [, , ...more] = rest.split(":"); this.lineGrid().input(more.join(":"), value); }
    return true;
  }
}
