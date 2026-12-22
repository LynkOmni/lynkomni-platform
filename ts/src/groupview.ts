/** LynkAcc's group accounts in several currencies on screen (enterprise step 10; catalog/group.v1.json; Johnny's ERP-10): who owns what
 *  from which day with what was taken over and the rates, what group companies report about each other with disputes and stock profit,
 *  and each company's trial balance with the consolidated statements. Drawn only here from ts/src/grouplive.ts; nothing is written to
 *  a company's books. Words live in web/office (prefix gc_). The host binds data-act (of:gc:...) and data-in (of:gc:...). */
import { GROUP } from "./group.generated.js";
import { LiveGroup } from "./grouplive.js";
import type { GcFinding, GcItem, GcKind, GcMethod, GcRateKind, GcRun } from "./grouplive.js";
import type { LiveBooks } from "./acclive.js";
import { ACC_PEOPLE } from "./accview.js";
import type { Account } from "./books.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { GL_FALLBACK_CURRENCY, convert, glDecimals } from "./glcore.js";
import type { Rate } from "./glcore.js";
import { sampleQuote } from "./samplefx.js";

export interface GcCtx { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; today: string; books: () => LiveBooks }
export const GC_PAGES = ["gc_structure", "gc_between", "gc_accounts"] as const;
/** The accountant prepares, the owner or the manager approves (the sample's senior accountant keeps the group's figures). */
const GC_PEOPLE = ACC_PEOPLE.map((p) => ({ id: p.id, role: p.role === "staff" ? "accountant" : p.role }));
const gcEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** An amount in a currency's own minor units with its code, exactly. */
const gcText = (n: number, ccy: string): string => { const d = glDecimals(ccy) ?? 2, per = 10 ** d, a = Math.abs(n); return `${n < 0 ? "-" : ""}${ccy} ${Math.trunc(a / per).toLocaleString("en")}${d ? `.${String(a % per).padStart(d, "0")}` : ""}`; };
const gcPct = (bp: number): string => `${bp / 100}%`;
const GC_METHOD: Record<GcMethod, string> = { full: "gc_m_full", equity: "gc_m_equity", none: "gc_m_none" };
const GC_STATE: Record<string, string> = { missing: "acl_acq_missing", matched: "gr_col_matched", transit: "acl_f_in_transit", different: "of_col_difference", disputed: "of_state_disputed", held: "acl_bills_held", waiting: "sd_col_waiting", approved: "of_claim_approved", provisional: "gc_provisional" };
const GC_KIND: Record<GcKind, string> = { goods: "rv_kind_goods", service: "fa_mk_service", royalty: "gc_k_royalty", interest: "fa_col_interest", loan: "gc_k_loan" };
const GC_JOURNAL: Record<string, string> = { investment: "acl_gj_investment", minority: "acl_gj_nci", stock_profit: "acl_gj_unrealised", stock_profit_back: "gc_j_back", associate: "of_acct_1570", ...GC_KIND };

export class GcView {
  who = "u-owner"; note: { ok: boolean; text: string } | null = null; sampleOn = false; open = ""; f: Record<string, string> = {}; jump: string | null = null;
  co = new DataGrid("gcc", [], 0); ra = new DataGrid("gcr", [], 0); tb = new DataGrid("gct", [], 0);
  private E: LiveGroup | null = null;
  constructor(private c: GcCtx, private chart: Readonly<Record<string, Account>>) {}
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  /** The group reports in the currency of this company's own books. */
  get X(): LiveGroup {
    if (!this.E) { const e = this.c.books().gl.entity; this.E = new LiveGroup(GC_PEOPLE, this.chart, { code: "GROUP", name: e?.name || this.t("gc_parent"), ccy: e?.currency || GL_FALLBACK_CURRENCY }, () => this.c.today); }
    return this.E;
  }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private m = (n: number, ccy = this.X.top.ccy): string => `<bdi class="of-nowrap">${gcEsc(gcText(n, ccy))}</bdi>`;
  private btn(act: string, word: string, cls = "secondary"): string { return `<button class="${cls}" data-act="of:gc:${gcEsc(act)}">${gcEsc(this.t(word))}</button>`; }
  private field(key: string, label: string, hint: string, mode = "text"): string {
    return `<label class="of-field" for="gc-${key}"><span>${gcEsc(this.t(label))}</span><input id="gc-${key}" data-in="of:gc:f:${key}" inputmode="${mode}" autocomplete="off" value="${gcEsc(this.f[key] ?? "")}" placeholder="${gcEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
  }
  private select(key: string, label: string, opts: readonly (readonly [string, string])[]): string {
    const v = this.val(key, opts);
    return `<label class="of-field" for="gc-${key}"><span>${gcEsc(this.t(label))}</span><select id="gc-${key}" data-in="of:gc:f:${key}">${opts.map(([a, b]) => `<option value="${gcEsc(a)}"${a === v ? " selected" : ""}>${gcEsc(b)}</option>`).join("")}</select></label>`;
  }
  private val(key: string, opts: readonly (readonly [string, string])[]): string { const v = this.f[key]; return opts.some(([a]) => a === v) ? v! : opts[0]?.[0] ?? ""; }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    const h = (x: string): string => gcEsc(this.t(x));
    return `<div class="dg-wrap${head.length > 5 ? " acl-wide" : ""}"><table class="of-table of-stack"><thead><tr>${head.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${h(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${h(head[i]!)}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private acts(list: string[]): string { return list.length ? `<div class="acl-acts">${list.join("")}</div>` : ""; }
  private why = (w: string): string => `<span class="of-why">${gcEsc(this.t(w))}</span>`;
  private nm = (code: string): string => this.X.company(code)?.name ?? code;
  private person = (id: string): string => { const p = ACC_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : id; };
  private boss = (): boolean => (GROUP.roles.approve as readonly string[]).includes(GC_PEOPLE.find((p) => p.id === this.who)?.role ?? "");
  private okay(act: string, by: string): string { return by === this.who ? this.why("acl_why_own") : this.boss() ? this.btn(act, "of_do_approve", "primary") : this.why("so_why_role"); }
  private names(list: readonly string[]): string { return list.map((n) => { const [ccy = "", kind = "", day = ""] = n.split(" "); return day ? `${ccy} · ${this.t(`gc_r_${kind}`)} · ${day}` : this.X.company(n) ? this.nm(n) : n; }).join(", "); }
  private said(r: { ok: boolean; why?: string; names?: string[]; value?: number }, ok = "acl_ok_kept"): boolean {
    this.note = r.ok ? { ok: true, text: this.t(ok) } : { ok: false, text: this.t(r.why ?? "acl_why_state", { names: this.names(r.names ?? []) }) }; return r.ok;
  }
  private amount(key: string, ccy: string): number { const s = (this.f[key] ?? "").trim(); return s ? parseAmount(s, glDecimals(ccy) ?? 2) ?? -1 : 0; }
  private percent(key: string): number { return parseAmount((this.f[key] ?? "").trim(), 2) ?? -1; }
  private asOf = (): string => (this.f["asof"] ?? "").trim() || `${Number(this.c.today.slice(0, 4)) - 1}-12-31`;
  private cos = (): [string, string][] => this.X.companies.map((c) => [c.code, `${c.name} (${c.ccy})`]);
  private subs = (): [string, string][] => this.cos().filter(([c]) => c !== this.X.top.code);
  private section(word: string, body: string): string { return `<section class="of-form"><h2>${gcEsc(this.t(word))}</h2>${body}</section>`; }

  draw(page: string): string {
    const n = this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") }) : "";
    const top = `<h1>${gcEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${gcEsc(this.t("gc_sample_on"))}</span></p>` : ""}
      <label class="of-field acl-who" for="gcWho"><span>${gcEsc(this.t("acl_working_as"))}</span><select id="gcWho" data-in="of:gc:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${gcEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(p.title ?? `of_role_${p.role}`)}`)}</option>`).join("")}</select></label>${n}`;
    if (this.X.companies.length < 2 && page !== "gc_structure") return `${top}<div class="of-empty"><p>${gcEsc(this.t("acl_group_first"))}</p>${this.acts([this.btn("sample", "bu_load_sample", "primary"), this.btn("go:gc_structure", "acl_add_company")])}</div>`;
    return top + (page === "gc_structure" ? this.structurePage() : page === "gc_between" ? this.betweenPage() : this.accountsPage());
  }

  // ---- who owns what, takeovers and rates ----------------------------------------------------------------------------------------
  private grid(id: "co" | "ra" | "tb", cols: GridCol[]): DataGrid { const old = this[id], g = new DataGrid(old.id, cols, 0); g.rows = old.rows.length ? old.rows : [Object.fromEntries(cols.map((c) => [c.key, ""]))]; this[id] = g; return g; }
  private coGrid(): DataGrid { return this.grid("co", [{ key: "code", label: "wh_f_code", kind: "text", hint: "gc_hint_code" }, { key: "name", label: "crl_f_name", kind: "text", hint: "acl_hint_company" }, { key: "ccy", label: "bu_f_currency", kind: "text", hint: "bu_hint_currency" }]); }
  private raGrid(): DataGrid { return this.grid("ra", [{ key: "ccy", label: "bu_f_currency", kind: "text", hint: "bu_hint_currency" }, { key: "kind", label: "acl_col_journal_kind", kind: "choice", options: GROUP.rates.kinds.map((k) => [k, this.t(`gc_r_${k}`)] as [string, string]) }, { key: "day", label: "of_col_date", kind: "date", hint: "of_hint_date" }, { key: "rate", label: "gl_f_rate", kind: "amount", hint: "gc_hint_rate" }, { key: "source", label: "fa_col_source", kind: "text", hint: "gc_hint_source" }]); }
  private tbGrid(): DataGrid { return this.grid("tb", [{ key: "account", label: "acl_f_account", kind: "choice", options: Object.keys(this.chart).sort().map((k) => [k, `${k} ${this.t(`of_acct_${k}`)}`] as [string, string]) }, { key: "debit", label: "acl_f_debit", kind: "amount", hint: "of_hint_price" }, { key: "credit", label: "acl_f_credit", kind: "amount", hint: "of_hint_price" }]); }
  private structurePage(): string {
    const X = this.X, subs = this.subs(), rows = X.companies.map((c) => {
      const mine = X.holdings.filter((h) => h.company === c.code), now = X.holdingOn(c.code, this.c.today);
      return [gcEsc(`${c.name} (${c.ccy})`), now ? gcEsc(this.nm(now.owner)) : "—", now ? gcPct(now.bp) : "—", now ? gcEsc(this.t(GC_METHOD[now.method])) : c.code === X.top.code ? gcEsc(this.t("gc_parent")) : "—", mine.map((h) => `<bdi>${h.from}</bdi>: ${gcPct(h.bp)} ${h.approvedBy ? "" : this.okay(`own:${h.id}`, h.by)}`).join("<br>") || "—"];
    });
    const empty = X.companies.length < 2 ? this.acts([this.btn("sample", "bu_load_sample", "primary")]) : "";
    const yes: [string, string][] = [["yes", this.t("acl_yes")], ["no", this.t("acl_no")]], methods: [string, string][] = [["", this.t("gc_f_usual")], ...GROUP.structure.methods.map((m) => [m, this.t(GC_METHOD[m])] as [string, string])];
    const own = subs.length ? this.section("gc_new_holding", `<div class="acl-form">${this.select("hc", "acl_f_company", subs)}${this.select("ho", "gc_f_owner", this.cos())}${this.field("hp", "acl_f_ownership", "of_hint_percent", "decimal")}${this.select("hk", "gc_f_control", yes)}${this.field("hf", "acl_f_from", "of_hint_date", "numeric")}${this.select("hm", "of_col_method", methods)}${this.f["hm"] ? this.field("hw", "acl_f_reason", "of_hint_reason") : ""}</div>${this.acts([this.btn("hold", "acl_save", "primary")])}`) : "";
    const tk = this.val("tc", subs), tkC = X.company(tk), takes = X.takeovers.map((x) => [gcEsc(this.nm(x.company)), `<bdi>${x.day}</bdi>`, this.m(x.cost, X.company(X.holdingOn(x.company, x.day)?.owner ?? "")?.ccy), this.m(Object.values(x.equity).reduce((s, v) => s + v, 0) + x.fva, X.company(x.company)!.ccy)]);
    const take = subs.length && tkC ? this.section("acl_acq_records", `<p class="note">${gcEsc(this.t("acl_acq_how"))}</p>${takes.length ? this.table(["acl_f_company", "of_col_date", "acl_f_acq_cost", "gc_net_assets"], takes, [2, 3]) : ""}<div class="acl-form">${this.select("tc", "acl_f_company", subs)}${this.field("tk", "acl_f_acq_cost", "of_hint_price", "decimal")}${this.field("t3", "acl_f_acq_capital", "of_hint_price", "decimal")}${this.field("tr", "acl_f_acq_retained", "of_hint_price", "decimal")}${this.field("tv", "acl_f_acq_fva", "of_hint_price", "decimal")}${this.select("tn", "acl_f_nci_method", GROUP.goodwill.nci_methods.map((x) => [x, this.t(`acl_nci_${x}`)] as [string, string]))}${this.f["tn"] === "fair_value" ? this.field("tf", "acl_f_nci_fair", "of_hint_price", "decimal") : ""}</div>${this.acts([this.btn("take", "acl_save", "primary")])}`) : "";
    const past = subs.length ? this.section("gc_history", `<p class="note">${gcEsc(this.t("gc_history_how"))}</p>${X.history.length ? this.table(["acl_f_company", "of_col_date", "gl_col_foreign", "gc_f_translated", "fa_col_source"], X.history.map((h) => [gcEsc(this.nm(h.company)), `<bdi>${h.day}</bdi>`, this.m(h.local, X.company(h.company)!.ccy), this.m(h.group), gcEsc(h.source)]), [2, 3]) : ""}<div class="acl-form">${this.select("pc", "acl_f_company", subs)}${this.field("pd", "of_col_date", "of_hint_date", "numeric")}${this.field("pl", "gl_col_foreign", "of_hint_price", "decimal")}${this.field("pg", "gc_f_translated", "of_hint_price", "decimal")}${this.field("ps", "fa_col_source", "gc_hint_source")}</div>${this.acts([this.btn("past", "acl_save")])}`) : "";
    const rates = X.rates.slice().sort((a, b) => a.ccy < b.ccy ? -1 : a.ccy > b.ccy ? 1 : a.day < b.day ? 1 : -1).map((r) => [gcEsc(r.ccy), gcEsc(this.t(`gc_r_${r.kind}`)), `<bdi>${r.day}</bdi>`, `<bdi>${gcEsc(String(Number((r.num / r.den).toPrecision(8))))}</bdi>`, gcEsc(r.source)]);
    return `<p class="note">${gcEsc(this.t("gc_rule_structure"))}</p>${this.table(["acl_f_company", "gc_f_owner", "acl_f_ownership", "of_col_method", "acl_f_from"], rows, [2])}${empty}
      <section class="of-form"><h2>${gcEsc(this.t("acl_companies"))}</h2>${this.coGrid().html(this.c.t, gcEsc, "of:gc:grid")}${this.acts([this.btn("companies", "crl_check_add", "primary")])}</section>${own}${take}
      ${subs.length ? this.section("gc_rates", `${rates.length ? this.table(["gl_f_currency", "acl_col_journal_kind", "of_col_date", "of_col_rate", "fa_col_source"], rates, [3]) : ""}${this.raGrid().html(this.c.t, gcEsc, "of:gc:grid")}${this.acts([this.btn("rates", "crl_check_add", "primary")])}`) : ""}${past}`;
  }

  // ---- between group companies --------------------------------------------------------------------------------------------------------
  private betweenPage(): string {
    const X = this.X, cos = this.cos(), side = (it: GcItem, s: "earner" | "payer"): string => { const x = it.sides[s]; return x ? `${this.m(x.amount, it.ccy)}${x.open ? `<br><span class="note">${gcEsc(this.t("gc_f_open"))}: ${this.m(x.open, it.ccy)}</span>` : ""}` : "—"; };
    const rows = X.items.slice().reverse().map((it) => {
      const s = X.stateOf(it), ask = ["different", "missing", "transit"].includes(s);
      const form = this.open === it.id ? `<div class="acl-form">${this.field("dr", "acl_f_reason", "of_hint_reason")}${this.select("do", "co_col_owner", ACC_PEOPLE.map((p) => [p.id, this.t(p.name)] as [string, string]))}</div>${this.acts([this.btn(`dispute:${it.id}`, "acl_save", "primary"), this.btn("shut", "crl_cancel")])}` : ask ? this.acts([this.btn(`ask:${it.id}`, "acl_dispute")]) : "";
      const more = it.dispute ? `<p class="note">${gcEsc(it.dispute.reason)} · ${gcEsc(this.person(it.dispute.owner))}</p>` : it.sides.payer?.transit ? `<p class="note">${gcEsc(this.t("acl_f_in_transit"))}: ${this.m(it.sides.payer.transit, it.ccy)} · ${gcEsc(it.sides.payer.evidence || this.t("acl_evidence_no"))}</p>` : "";
      return `<section class="of-form"><h3>${gcEsc(this.t(GC_KIND[it.kind]))} · <bdi>${gcEsc(it.ref)}</bdi> · ${gcEsc(this.t(GC_STATE[s]!))}</h3>${this.table(["gc_f_earner", "acl_f_amount_plain", "gc_f_payer", "acl_f_amount_plain"], [[gcEsc(this.nm(it.earner)), side(it, "earner"), gcEsc(this.nm(it.payer)), side(it, "payer")]], [1, 3])}${more}${form}</section>`;
    }).join("");
    const e = this.val("be", cos), p = this.f["bp"] ?? cos[1]?.[0] ?? "", loan = this.f["bk"] === "loan", paid = this.f["bs"] === "payer";
    const form = this.section("gc_report", `<div class="acl-form">${this.select("bk", "acl_col_journal_kind", (Object.keys(GC_KIND) as GcKind[]).map((k) => [k, this.t(GC_KIND[k])] as [string, string]))}${this.field("br", "acl_f_ref", "of_hint_invoice")}${this.select("be", "gc_f_earner", cos)}${this.selectAt("bp", "gc_f_payer", cos, p)}${this.select("bs", "gc_f_side", [["earner", this.nm(e)], ["payer", this.nm(p)]])}${this.field("bc", "bu_f_currency", "bu_hint_currency")}${this.field("ba", "acl_f_amount_plain", "of_hint_price", "decimal")}${loan ? "" : this.field("bb", "gc_f_booked", "of_hint_price", "decimal")}${this.field("bo", "gc_f_open", "of_hint_price", "decimal")}${this.field("bl", "gc_f_open_booked", "of_hint_price", "decimal")}${paid ? `${this.field("bt", "acl_f_in_transit", "of_hint_price", "decimal")}${this.field("bv", "acl_f_evidence", "gc_hint_source")}` : ""}</div>${this.acts([this.btn("report", "acl_save", "primary")])}`);
    const stock = this.section("acl_urp", `<p class="note">${gcEsc(this.t("acl_urp_how"))}</p>${X.stockProfits.length ? this.table(["acl_f_seller", "acl_f_holder", "gc_f_stock", "gc_f_margin"], X.stockProfits.map((s) => [gcEsc(this.nm(s.seller)), gcEsc(this.nm(s.holder)), this.m(s.stock, X.company(s.holder)!.ccy), gcPct(s.marginBp)]), [2, 3]) : ""}<div class="acl-form">${this.select("ss", "acl_f_seller", cos)}${this.selectAt("sh", "acl_f_holder", cos, this.f["sh"] ?? cos[1]?.[0] ?? "")}${this.field("sv", "gc_f_stock", "of_hint_price", "decimal")}${this.field("sm", "gc_f_margin", "of_hint_percent", "decimal")}</div>${this.acts([this.btn("stock", "acl_save", "primary")])}`);
    return `<p class="note">${gcEsc(this.t("acl_ic_rec_how"))}</p>${rows || `<p class="note">${gcEsc(this.t("so_none"))}</p>`}${form}${stock}`;
  }
  private selectAt(key: string, label: string, opts: [string, string][], v: string): string { const had = this.f[key]; this.f[key] = v; const h = this.select(key, label, opts); if (had === undefined) delete this.f[key]; return h; }

  // ---- trial balances and the group's statements -----------------------------------------------------------------------------------------
  private finding(f: GcFinding): string {
    const v = { name: this.nm(f.company), ref: f.ref ?? "", amount: gcText(Math.abs(f.amount), f.kind === "history" || f.kind === "suspense" || f.kind === "investment" || f.kind === "between" ? this.X.company(f.company)?.ccy ?? this.X.top.ccy : this.X.top.ccy) };
    return noticeHtml(this.t, { level: "warning", text: this.t(f.kind === "no_acquisition" ? "acl_gx_acquisition_missing" : `gc_find_${f.kind}`, v), how: this.t(f.kind === "no_acquisition" ? "acl_gx_acquisition_missing_how" : f.kind === "history" ? "gc_history_how" : f.kind === "suspense" ? "acl_gx_unbalanced_how" : f.kind === "investment" ? "acl_gx_acquisition_missing_how" : "acl_gx_ic_difference_how") });
  }
  private accountsPage(): string {
    const X = this.X, day = this.asOf(), inIt = X.structure(day).filter((s) => s.method !== "none"), cos = inIt.map((s) => [s.company.code, `${s.company.name} (${s.company.ccy})`] as [string, string]);
    const packs = inIt.map((s) => {
      const p = X.pack(s.company.code, day), diff = p ? p.debits - p.credits : 0;
      return [gcEsc(s.company.name), p ? this.m(p.debits, s.company.ccy) : "—", p ? this.m(p.credits, s.company.ccy) : "—", p ? `${gcEsc(this.t(GC_STATE[p.state]!))}${diff ? `: ${this.m(Math.abs(diff), s.company.ccy)}` : ""}` : gcEsc(this.t("acl_acq_missing")), p?.state === "waiting" ? this.okay(`pack:${p.id}`, p.by) : p?.state === "held" ? this.why("acl_gx_unbalanced_how") : "—"];
    });
    const g = this.tbGrid(), who = this.val("pk", cos), send = cos.length ? this.section("acl_tb", `<p class="note">${gcEsc(this.t("acl_tb_in_how"))}</p><div class="acl-form">${this.select("pk", "acl_f_company", cos)}${this.field("pf", "acl_f_from", "of_hint_date", "numeric")}</div>${g.html(this.c.t, gcEsc, "of:gc:grid")}${this.acts([this.btn("send", "gc_send", "primary"), ...(who === X.top.code ? [this.btn("books", "acl_tb_drop")] : [])])}`) : "";
    const r = X.runs.filter((x) => x.asOf === day && x.state !== "replaced").at(-1);
    return `<p class="note">${gcEsc(this.t("gc_rule_accounts"))}</p><div class="acl-form">${this.field("asof", "acl_f_as_at", "of_hint_date", "numeric")}</div>
      ${this.table(["acl_f_company", "acl_f_debit", "acl_f_credit", "of_col_state", "of_col_action"], packs, [1, 2])}${r?.state === "approved" ? "" : this.acts([this.btn("run", "gc_run", "primary")])}${r ? this.runHtml(r) : ""}${send}`;
  }
  private runHtml(r: GcRun): string {
    const X = this.X, a: string[] = [];
    if (r.state === "waiting") a.push(this.okay(`okrun:${r.id}`, r.by));
    if (r.state === "approved" && !r.rolled && r.asOf.endsWith("-12-31")) a.push(this.btn(`roll:${r.id}`, "gc_roll"));
    const gw = r.goodwill.reduce((s, g) => s + g.closing, 0), sums: [string, number, boolean?][] = [["of_col_profit", r.profit, true], ["acl_profit_owners", r.profitOwners], ["acl_profit_nci", r.profitMinority], ["of_assets", r.assets, true], ["acl_goodwill", gw], ["of_acct_3080", r.translation], ["acl_equity_owners", r.equityOwners], ["acl_nci_total", r.minorityTotal]];
    const head = r.columns.filter((c) => c.method === "full"), adj: Record<string, number> = {}; for (const j of r.journals) for (const [k, v] of j.lines) adj[k] = (adj[k] ?? 0) + v;
    const pick: [string, string][] = [["", this.t("acl_companies")], ...head.map((c) => [c.company, this.nm(c.company)] as [string, string])], one = this.val("cv", pick);
    const accts = [...new Set([...head.flatMap((c) => Object.keys(c.tb)), ...Object.keys(adj)])].sort(), plain = (n: number | undefined): string => n ? `<bdi class="of-nowrap">${gcEsc(gcText(n, X.top.ccy).replace(`${X.top.ccy} `, ""))}</bdi>` : "—", side = (m: Record<string, number>): Record<string, number> => X.shown(m), cols = head.map((c) => side(c.tb)), adjusted = side(adj), whole = side(r.tb);
    return `<h2>${gcEsc(this.t("acl_group_statements"))} · <bdi>${r.asOf}</bdi> · ${gcEsc(this.t(GC_STATE[r.state]!))}</h2>${r.findings.map((f) => this.finding(f)).join("")}
      ${this.table(["of_col_what", "of_col_amount"], sums.map(([w, v, b]) => [b ? `<strong>${gcEsc(this.t(w))}</strong>` : gcEsc(this.t(w)), b ? `<strong>${this.m(v)}</strong>` : this.m(v)]), [1])}${this.acts(a)}
      <h3>${gcEsc(this.t("gc_translation"))}</h3>${this.table(["acl_f_company", "gl_f_currency", "of_col_profit", "gc_translation", "gc_proof"], r.columns.filter((c) => c.company !== X.top.code).map((c) => [gcEsc(this.nm(c.company)), gcEsc(c.ccy), this.m(c.profit), this.m(c.translation), this.m(c.proof)]), [2, 3, 4])}
      ${r.minority.length ? `<h3>${gcEsc(this.t("acl_nci_total"))}</h3>${this.table(["acl_f_company", "acl_nci_at_acq", "acl_nci_since", "acl_nci_profit", "acl_nci_closing"], r.minority.map((x) => [`${gcEsc(this.nm(x.company))} (${gcPct(x.bp)})`, this.m(x.start), this.m(x.since), this.m(x.profit), this.m(x.closing)]), [1, 2, 3, 4])}` : ""}
      <h3>${gcEsc(this.t("acl_gj_register"))}</h3>${this.table(["acl_col_journal_kind", "acl_col_sources", "acl_col_lines"], r.journals.map((j) => [gcEsc(this.t(GC_JOURNAL[j.key]!)), gcEsc(j.companies.map((c) => this.nm(c)).join(" · ")), j.lines.map(([k, v]) => `<span class="acl-line">${gcEsc(`${k} ${this.t(`of_acct_${k}`)}`)} <span class="of-num">${gcEsc(this.t(v > 0 ? "acl_dr" : "acl_cr", { amount: gcText(Math.abs(v), X.top.ccy) }))}</span></span>`).join("<br>")]))}
      <h3>${gcEsc(this.t("acl_tb"))} (${gcEsc(X.top.ccy)})</h3>${this.select("cv", "acl_f_company", pick)}${this.table(["acl_f_account", "acl_col_consolidated", one ? "acl_f_company" : "acl_companies", "acl_col_adjustments"], accts.map((k) => [gcEsc(`${k} ${this.t(`of_acct_${k}`)}`), plain(whole[k]), plain(cols.filter((_, i) => !one || head[i]!.company === one).reduce((n, c) => n + (c[k] ?? 0), 0)), plain(adjusted[k])]), [1, 2, 3])}`;
  }

  // ---- the sample -------------------------------------------------------------------------------------------------------------------------
  private loadSample(): void {
    const X = this.X, y = Number(this.c.today.slice(0, 4)) - 1, start = `${y}-01-01`, end = `${y}-12-31`, by = "u-amina", src = this.t("gc_hint_source"), home = X.top.ccy;
    // where the books' own currency has no sample rate, the sample companies share it and nothing is translated
    const [ca = home, cb = home] = ["EUR", "INR", "USD"].filter((c) => c !== home && sampleQuote(c, home));
    const unit = (v: number, ccy: string): number => v * 10 ** (glDecimals(ccy) ?? 2);
    // the sample rate of the day closes the year; the takeover day and the average sit a little below it
    const rate = (ccy: string, pct: number): Rate => ccy === home ? { num: 1, den: 1, source: src, date: end } : { num: sampleQuote(ccy, home, 1_000_000)! * pct, den: 100_000_000, source: src, date: end };
    for (const ccy of [ca, cb]) if (ccy !== home) for (const [kind, pct] of [["day", 96], ["average", 98], ["closing", 100]] as const) { const r = rate(ccy, pct); X.setRate({ ccy, kind, day: kind === "day" ? start : end, num: r.num, den: r.den, source: src }, by); }
    const tb = (company: string, m: Record<string, number>, ok = true): void => { const r = X.send({ company, asOf: end, from: start, lines: Object.entries(m).map(([a, v]) => [a, v > 0 ? v : 0, v < 0 ? -v : 0] as [string, number, number]) }, by); if (r.id && ok) X.approvePack(r.id, "u-jean"); };
    for (const [code, name, ccy, bp] of [["NORTH", this.t("gc_s_north"), ca, 8_000], ["EAST", this.t("gc_s_east"), cb, 10_000]] as const) { X.addCompany({ code, name, ccy }, by); X.approveHolding(X.hold({ company: code, owner: X.top.code, bp, control: true, from: start }, by).id!, "u-jean"); }
    const k = cb === "INR" ? 50_000 : 1_000, costN = Math.round(convert(unit(80_000, ca), ca, home, rate(ca, 96))! * 0.9), costE = convert(unit(100 * k, cb), cb, home, rate(cb, 96))!;
    X.takeover({ company: "NORTH", cost: costN, equity: { "3000": unit(80_000, ca) } }, by); X.takeover({ company: "EAST", cost: costE, equity: { "3000": unit(100 * k, cb) } }, by);
    // a royalty of 10,000 in the northern company's currency, booked there at the same amount
    const roy = unit(10_000, ca), earned = convert(roy, ca, home, rate(ca, 98))!, owed = convert(roy, ca, home, rate(ca, 100))!, H = (v: number): number => unit(v, home), N = (v: number): number => unit(v, ca), E = (v: number): number => unit(v * k, cb);
    tb(X.top.code, { "1020": H(60_000), "1550": costN + costE, "1600": owed, "2000": -H(48_000), "3000": -(H(60_000) + costN + costE - H(48_000) - H(28_000)), "4000": -H(160_000), "4060": -earned, "4400": -(owed - earned), "5000": H(90_000), "6000": H(42_000) });
    tb("NORTH", { "1020": N(60_000), "1200": N(45_000), "2000": -N(9_000), "2700": -N(10_000), "3000": -N(80_000), "4000": -N(70_000), "5000": N(40_000), "5050": N(10_000), "6000": N(14_000) });
    tb("EAST", { "1020": E(70), "1500": E(60), "2000": -E(22), "3000": -E(100), "4000": -E(60), "5000": E(35), "6000": E(15) }, false);
    const doc = { kind: "royalty" as const, ref: "ROY-1", earner: X.top.code, payer: "NORTH", ccy: ca, amount: roy, open: roy };
    X.report({ ...doc, side: "earner", booked: earned, openBooked: owed }, by); X.report({ ...doc, side: "payer", booked: roy, openBooked: roy }, by);
    this.f["asof"] = end; this.sampleOn = true;
  }
  /** Brings the held company's corrected figures in, so the statements can be looked at (used by the page's own sample button). */
  finishSample(): void {
    const X = this.X, end = this.asOf(), p = X.pack("EAST", end), miss = p ? p.debits - p.credits : 0; if (!p || !miss) return;
    const r = X.send({ company: "EAST", asOf: end, from: p.from, lines: Object.entries({ ...p.tb, "6000": (p.tb["6000"] ?? 0) - miss }).map(([a, v]) => [a, v > 0 ? v : 0, v < 0 ? -v : 0] as [string, number, number]) }, "u-amina"); X.approvePack(r.id!, "u-jean"); X.consolidate(end, "u-amina");
  }

  act(a: string): boolean {
    if (!a.startsWith("of:gc:")) return false;
    const [, , k = "", v = ""] = a.split(":"), who = this.who, X = this.X, f = this.f; if (k !== "grid") this.note = null;
    const clear = (...ks: string[]): void => { for (const x of ks) delete f[x]; };
    if (k === "sample") { if (X.companies.length < 2) this.loadSample(); }
    else if (k === "go") this.jump = v;
    else if (k === "shut") this.open = "";
    else if (k === "grid") { const g = v === "gcc" ? this.coGrid() : v === "gcr" ? this.raGrid() : v === "gct" ? this.tbGrid() : null, n = g?.act(a.split(":").slice(3).join(":")) ?? 0; if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; }
    else if (k === "companies") this.saveRows(this.coGrid(), (r) => X.addCompany({ code: (r["code"] ?? "").trim(), name: r["name"] ?? "", ccy: (r["ccy"] ?? "").trim() }, who));
    else if (k === "rates") this.saveRows(this.raGrid(), (r) => X.setRate({ ccy: (r["ccy"] ?? "").trim(), kind: (r["kind"] || GROUP.rates.kinds[0]) as GcRateKind, day: (r["day"] ?? "").trim(), num: parseAmount((r["rate"] ?? "").trim(), 8) ?? 0, den: 10 ** 8, source: r["source"] ?? "" }, who));
    else if (k === "hold") { const r = X.hold({ company: this.val("hc", this.subs()), owner: this.val("ho", this.cos()), bp: this.percent("hp"), control: f["hk"] !== "no", from: (f["hf"] ?? "").trim(), ...(f["hm"] ? { method: f["hm"] as GcMethod, why: f["hw"] ?? "" } : {}) }, who); if (this.said(r)) clear("hp", "hf", "hm", "hw"); }
    else if (k === "own") this.said(X.approveHolding(v, who), "of_claim_approved");
    else if (k === "take") { const c = this.val("tc", this.subs()), ccy = X.company(c)?.ccy ?? X.top.ccy, o = X.company(X.holdings.find((h) => h.company === c)?.owner ?? "")?.ccy ?? X.top.ccy;
      const r = X.takeover({ company: c, cost: this.amount("tk", o), equity: { "3000": this.amount("t3", ccy), "3100": this.amount("tr", ccy) }, fva: this.amount("tv", ccy), nciMethod: (f["tn"] ?? "proportionate") as "proportionate", nciFair: this.amount("tf", ccy) }, who); if (this.said(r)) clear("tk", "t3", "tr", "tv", "tf"); }
    else if (k === "past") { const c = this.val("pc", this.subs()), r = X.addHistory({ company: c, day: (f["pd"] ?? "").trim(), local: this.signed("pl", X.company(c)?.ccy ?? X.top.ccy), group: this.signed("pg", X.top.ccy), source: f["ps"] ?? "" }, who); if (this.said(r)) clear("pd", "pl", "pg", "ps"); }
    else if (k === "report") { const cos = this.cos(), e = this.val("be", cos), p = f["bp"] ?? cos[1]?.[0] ?? "", side = f["bs"] === "payer" ? "payer" : "earner", ccy = (f["bc"] ?? "").trim() || X.top.ccy, mine = X.company(side === "payer" ? p : e)?.ccy ?? X.top.ccy;
      const r = X.report({ kind: (f["bk"] ?? "goods") as GcKind, ref: f["br"] ?? "", earner: e, payer: p, ccy, side, amount: this.amount("ba", ccy), booked: this.amount("bb", mine), open: this.amount("bo", ccy), openBooked: this.amount("bl", mine), transit: this.amount("bt", ccy), evidence: f["bv"] ?? "" }, who); if (this.said(r)) clear("bb", "bl", "bt", "bv"); }
    else if (k === "ask") { this.open = v; clear("dr", "do"); }
    else if (k === "dispute") { if (this.said(X.dispute(v, { reason: f["dr"] ?? "", owner: f["do"] ?? ACC_PEOPLE[0]!.id }, who))) this.open = ""; }
    else if (k === "stock") { const cos = this.cos(), h = f["sh"] ?? cos[1]?.[0] ?? "", r = X.setStockProfit({ seller: this.val("ss", cos), holder: h, stock: this.amount("sv", X.company(h)?.ccy ?? X.top.ccy), marginBp: this.percent("sm") }, who); if (this.said(r)) clear("sv", "sm"); }
    else if (k === "pack") this.said(X.approvePack(v, who), "of_claim_approved");
    else if (k === "send") this.sendPack();
    else if (k === "books") { const g = this.tbGrid(), L = this.c.books(), d = glDecimals(X.top.ccy) ?? 2, rows = Object.keys(this.chart).sort().map((x) => { const c = this.chart[x]!, n = L.balance(x), dn = (c.type === "asset" || c.type === "expense") !== !!c.contra; return [x, dn ? n : -n] as [string, number]; }).filter(([, n]) => n);
      const show = (n: number): string => { const per = 10 ** d; return `${Math.trunc(n / per)}${d ? `.${String(n % per).padStart(d, "0")}` : ""}`; }; if (rows.length) g.rows = rows.map(([x, n]) => ({ account: x, debit: n > 0 ? show(n) : "", credit: n < 0 ? show(-n) : "" })); this.note = rows.length ? { ok: true, text: this.t("of_grid_added", { n: rows.length }) } : { ok: false, text: this.t("fa_why_nothing") }; }
    else if (k === "run") this.said(X.consolidate(this.asOf(), who));
    else if (k === "okrun") this.said(X.approveRun(v, who), "of_claim_approved");
    else if (k === "roll") this.said(X.rollYear(v, who));
    return true;
  }
  private signed(key: string, ccy: string): number { const s = (this.f[key] ?? "").trim(), neg = s.startsWith("-"), n = parseAmount(neg ? s.slice(1) : s, glDecimals(ccy) ?? 2) ?? 0; return neg ? -n : n; }
  private sendPack(): void {
    const X = this.X, day = this.asOf(), cos = X.structure(day).filter((s) => s.method !== "none").map((s) => [s.company.code, ""] as [string, string]), code = this.val("pk", cos), ccy = X.company(code)?.ccy ?? X.top.ccy, d = glDecimals(ccy) ?? 2, g = this.tbGrid(), first = g.cols[0]!.options?.[0]?.[0] ?? "";
    const n = (s: string | undefined): number => (s ?? "").trim() ? parseAmount(s!.trim(), d) ?? -1 : 0;
    const r = X.send({ company: code, asOf: day, from: (this.f["pf"] ?? "").trim() || `${day.slice(0, 4)}-01-01`, lines: g.filled().map((x) => [x["account"] || first, n(x["debit"]), n(x["credit"])] as [string, number, number]) }, this.who);
    this.said(r); if (r.ok || r.id) g.reset(1);
  }
  private saveRows(g: DataGrid, save: (r: Record<string, string>) => { ok: boolean; why?: string }): void {
    const keep: typeof g.rows = []; let n = 0, why = "";
    for (const r of g.filled()) { const x = save(r); if (x.ok) n++; else { keep.push(r); why ||= x.why ?? "acl_why_state"; } }
    g.rows = keep; if (!keep.length) g.reset(1);
    this.note = why ? { ok: false, text: this.t(why) } : n ? { ok: true, text: this.t("crl_added", { n }) } : { ok: false, text: this.t("fa_why_nothing") };
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:gc:")) return false;
    const rest = key.slice(6);
    if (rest === "who") { if (ACC_PEOPLE.some((p) => p.id === value)) this.who = value; }
    else if (rest.startsWith("f:")) this.f[rest.slice(2)] = value;
    else if (rest.startsWith("grid:")) { const id = rest.split(":")[1]; (id === "gcc" ? this.coGrid() : id === "gcr" ? this.raGrid() : id === "gct" ? this.tbGrid() : null)?.input(rest.slice(5), value); }
    return true;
  }
}
