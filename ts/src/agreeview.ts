/** LynkFiles' agreement help on screen (section 6 leader gaps; rules in catalog/files.v1.json agreements): the review against the
 *  business's own playbook with the summary of terms, search across agreements, templates and generated documents, and bulk send
 *  with forms. Pages are drawn only here from ts/src/agreelive.ts on the same contract book the Contracts page uses, so a contract
 *  added there is reviewed and found here at once. Reviews are labelled suggestions; the signer's and the form filler's sides are
 *  sandbox parts, labelled Sample. Words live in web/work (prefix ag_); the host binds data-act (wk:ag:...) and data-in (wk:ag:...). */
import { LiveAgreements, agFields } from "./agreelive.js";
import type { BatchItem } from "./agreelive.js";
import { LiveContracts } from "./contractlive.js";
import type { SignLevel } from "./signlive.js";
import { ACC_PEOPLE } from "./accview.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
/** The Contracts page's own book and sample (ts/src/contractview.ts), handed in by the host. */
export interface AgBook { k: LiveContracts; loadSample(): void }
export interface AgreeCtx { t: Tf; icon: (id: string) => string; today: string; book?: () => AgBook | null;
  /** The business's own currency (its books, else its country's): a sample agreement is in it. */
  currency: () => string }
/** A template field as a person reads it: the name as written in the template, its underscores shown as spaces. */
/** A blank of a contract that asks for a day is chosen from the calendar. */
const AG_DAY = /(?:^|_)(?:day|date)$/;
const agShown = (f: string): string => f.replace(/_/g, " ");
export const AGREE_PAGES = ["fl_review", "fl_search", "fl_templates", "fl_bulk"] as const;
const agrEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const agDigits = (cur: string): number => { try { return new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } };
/** Whole minor units as the amount with its currency code, from whole numbers only. */
const agMajor = (minor: number, cur: string): string => { const d = agDigits(cur), per = 10 ** d, w = Math.trunc(minor / per), f = Math.abs(minor % per); return `${w}${d ? `.${String(f).padStart(d, "0")}` : ""} ${cur}`; };
const AG_LEVELS: readonly SignLevel[] = ["simple", "identity_checked"] as unknown as readonly SignLevel[];
const AG_SIGNERS = ["ana@fabrikam.example", "ben@fabrikam.example", "chi@fabrikam.example"] as const;

export class AgreeView {
  note: { ok: boolean; text: string } | null = null; f: Record<string, string> = {}; who = "u-owner"; sampleOn = false; hits: ReturnType<LiveAgreements["search"]> | null = null;
  bg = new DataGrid("agb", [], 0); bgWhy: (string | null)[] = [];
  private A: LiveAgreements | null = null; private own: LiveContracts | null = null;
  constructor(private c: AgreeCtx) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private get K(): LiveContracts { return this.c.book?.()?.k ?? (this.own ??= new LiveContracts(ACC_PEOPLE.map((p) => ({ id: p.id, role: p.role })), () => this.c.today)); }
  /** One agreements book per contract book. */
  get Ag(): LiveAgreements { if (!this.A || this.A.K !== this.K) this.A = new LiveAgreements(this.K); return this.A; }

  // ---- parts -------------------------------------------------------------------------------------------------------------------
  private top(page: string): string {
    const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
    const who = ACC_PEOPLE.map((p) => [p.id, this.t(p.name)] as [string, string]);
    return `<h1>${agrEsc(this.t(`wk_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${agrEsc(this.t("ct_sample_on"))}</span></p>` : ""}
      <p class="note">${agrEsc(this.t(`agr_rule_${page}`))}</p><div class="acl-form">${this.choose("agWho", "who", "acl_working_as", who, this.who)}</div>${n}`;
  }
  private choose(id: string, key: string, label: string, opts: readonly [string, string][], v: string): string {
    return `<label class="of-field" for="${id}"><span>${agrEsc(this.t(label))}</span><select id="${id}" data-in="wk:ag:${key}">${opts.map(([a, b]) => `<option value="${agrEsc(a)}"${a === v ? " selected" : ""}>${agrEsc(b)}</option>`).join("")}</select></label>`;
  }
  private pick(key: string, opts: readonly [string, string][]): string { return opts.some(([a]) => a === this.f[key]) ? this.f[key]! : opts[0]?.[0] ?? ""; }
  private select(id: string, key: string, label: string, opts: readonly [string, string][]): string {
    const v = this.pick(key, opts);
    return `<label class="of-field" for="${id}"><span>${agrEsc(this.t(label))}</span><select id="${id}" data-in="wk:ag:f:${key}">${opts.map(([a, b]) => `<option value="${agrEsc(a)}"${a === v ? " selected" : ""}>${agrEsc(b)}</option>`).join("")}</select></label>`;
  }
  /** A typing box; rawLabel is a person's own field name from their template, shown as they wrote it. */
  private field(id: string, key: string, label: string, hint: string, mode = "text", rawLabel = false, rawHint = rawLabel): string {
    return `<label class="of-field" for="${id}"><span>${agrEsc(rawLabel ? label : this.t(label))}</span><input id="${id}" data-in="wk:ag:f:${key}" inputmode="${mode}" autocomplete="off" value="${agrEsc(this.f[key] ?? "")}" placeholder="${agrEsc(this.t("of_grid_eg", { x: rawHint ? hint : this.t(hint) }))}"></label>`;
  }
  private btn(act: string, word: string, cls = "secondary", vars?: Record<string, string | number>): string { return `<button class="${cls}" data-act="wk:ag:${agrEsc(act)}">${agrEsc(this.t(word, vars))}</button>`; }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    const h = head.map((x) => this.t(x)), wide = head.length > 4 ? " acl-wide" : "";
    return `<div class="dg-wrap acl-wrap${wide}"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${agrEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${agrEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private acts(list: string[]): string { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
  private section(title: string, body: string, rule?: string): string { return `<section class="of-form"><h2>${agrEsc(this.t(title))}</h2>${rule ? `<p class="note">${agrEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private none(word = "wf_none"): string { return `<p class="note">${agrEsc(this.t(word))}</p>`; }
  private label(word: string): string { return `<p class="of-sample">${this.c.icon("ui-info")}<span>${agrEsc(this.t(word))}</span></p>`; }
  private said(r: { ok: boolean; why?: string; missing?: string[] }, okWord: string, vars: Record<string, string | number> = {}): boolean {
    this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: r.why === "agr_why_missing" || r.why === "agr_why_field_name" ? this.t(r.why, { list: (r.missing ?? []).join(", ") }) : this.t(r.why ?? "agr_why_form") };
    return r.ok;
  }
  private contractOpts(): [string, string][] { return this.K.contracts.map((c) => [String(c.n), `${c.n} · ${c.title}`] as [string, string]); }
  private templateOpts(): [string, string][] { return this.Ag.templates.map((t) => [t.id, t.title] as [string, string]); }
  private empty(page: string): string {
    return `${this.top(page)}<div class="of-empty"><p>${agrEsc(this.t("agr_empty"))}</p><div class="acl-acts">${this.btn("sample", "pl_load_sample", "primary")}</div></div>`;
  }
  private tallyWords(items: readonly BatchItem[]): string { return Object.entries(this.Ag.tally(items)).map(([s, n]) => `${this.t(`sg_s_${s}`)}: ${n}`).join(" · "); }
  private itemsTable(items: readonly BatchItem[]): string {
    const rows = items.map((it) => { const r = this.K.signer.req(it.sign), st = r ? this.K.signer.state(r) : "cancelled";
      return [`<span dir="ltr">${agrEsc(it.signer)}</span>`, agrEsc(this.t(`sg_s_${st}`)), this.acts(st === "sent" ? [this.btn(`signas:${it.sign}`, "sg_sign_as", "link", { name: it.signer })] : [])]; });
    return this.table(["ct_f_signer", "of_col_state", "of_col_action"], rows);
  }

  draw(page: string): string {
    if (page !== "fl_templates" && page !== "fl_bulk" && !this.K.contracts.length) return this.empty(page);
    if ((page === "fl_templates" || page === "fl_bulk") && !this.Ag.templates.length && !this.K.contracts.length) return this.empty(page);
    switch (page) {
      case "fl_review": return this.reviewPage();
      case "fl_search": return this.searchPage();
      case "fl_templates": return this.templatePage();
      case "fl_bulk": return this.bulkPage();
      default: return "";
    }
  }

  // ---- review --------------------------------------------------------------------------------------------------------------------
  private reviewPage(): string {
    const A = this.Ag, opts = this.contractOpts(), n = Number(this.pick("rc", opts)), c = this.K.contract(n)!, s = A.summary(n)!, found = A.review(n);
    const terms = this.table(["agr_col_term", "agr_col_value"], [
      ["agr_s_party", agrEsc(s.account)], ["wf_f_kind", agrEsc(this.t(`ct_kind_${s.kind}`))], ["of_col_state", agrEsc(this.t(`ct_st_${s.state}`))], ["ct_f_start", agrEsc(s.start)], ["ct_f_end", agrEsc(s.end)],
      ["agr_s_value", `<span dir="ltr">${agrEsc(agMajor(s.value, s.currency))}</span>`], ["ct_f_renewal", agrEsc(this.t(`ct_ren_${s.renewal}`))], ["agr_s_notice_by", agrEsc(s.notice_by ?? "–")],
      ["agr_s_parts", agrEsc(this.t("agr_s_parts_n", { n: s.clauses, m: s.obligations }))]].map(([k, v]) => [agrEsc(this.t(k!)), v!]));
    const list = found.length ? this.table(["agr_col_level", "agr_col_finding"], found.map((x) => [`<strong>${agrEsc(this.t(`agr_lv_${x.level}`))}</strong>`, agrEsc(this.t(x.key, x.vars))])) : this.none("agr_none_found");
    const req = A.playbook.required[c.kind] ?? [];
    const clauses = this.K.clauses.map((x) => [agrEsc(x.title), agrEsc(this.t(req.includes(x.id) ? "agr_req_yes" : "agr_req_no")), this.acts([this.btn(`req:${c.kind}:${x.id}`, req.includes(x.id) ? "agr_req_drop" : "agr_req_add", "link")])]);
    const book = `${this.table(["agr_col_clause", "agr_col_required", "of_col_action"], clauses)}<div class="acl-form">${this.field("agMt", "mt", "agr_f_max_term", "agr_hint_months", "numeric")}${this.field("agMn", "mn", "agr_f_min_notice", "agr_hint_days", "numeric")}</div>
      <p class="note">${agrEsc(this.t("agr_playbook_now", { months: A.playbook.max_term_months, days: A.playbook.min_notice_days }))}</p><div class="acl-acts">${this.btn("playbook", "agr_save_playbook", "primary")}</div>`;
    return `${this.top("fl_review")}<div class="acl-form">${this.select("agRc", "rc", "agr_f_agreement", opts)}</div>${this.section("agr_summary", terms, "agr_summary_rule")}
      ${this.section("agr_findings", this.label("agr_review_label") + list)}${this.section("agr_playbook", book, "agr_playbook_rule")}`;
  }

  // ---- search --------------------------------------------------------------------------------------------------------------------
  private searchPage(): string {
    const form = `<div class="acl-form">${this.field("agQ", "q", "agr_f_search", "agr_hint_search")}</div><div class="acl-acts">${this.btn("search", "agr_search_do", "primary")}</div><p class="note">${agrEsc(this.t("agr_search_note"))}</p>`;
    const rows = (this.hits ?? []).map((h) => { const c = this.K.contract(h.n)!; return [`<strong>${h.n}</strong> ${agrEsc(h.title)}`, `${agrEsc(this.t(`agr_w_${h.where}`))}: ${agrEsc(h.label)}`, agrEsc(this.t(`ct_st_${c.state}`)), agrEsc(this.K.current(c).terms.end)]; });
    const res = this.hits === null ? "" : this.section("agr_results", rows.length ? this.table(["agr_f_agreement", "agr_col_found", "of_col_state", "ct_col_ends"], rows) : this.none("agr_no_hits"));
    return `${this.top("fl_search")}${this.section("agr_search_do", form)}${res}`;
  }

  // ---- templates and generated documents ---------------------------------------------------------------------------------------------
  private templatePage(): string {
    const A = this.Ag, tops = this.templateOpts();
    const list = A.templates.map((t) => [agrEsc(t.title), agrEsc(String(t.versions.at(-1)!.v)), `<code dir="ltr">${agrEsc(agFields(t.versions.at(-1)!.body).join(", ") || "–")}</code>`]);
    const add = `<div class="acl-form">${this.select("agTc", "tc", "agr_f_change", [["", this.t("agr_new_template")], ...tops])}${this.field("agTt", "tt", "ct_f_title", "agr_hint_title")}</div>
      <label class="of-field sv-field" for="agTb"><span>${agrEsc(this.t("agr_f_body"))}</span><textarea id="agTb" rows="4" data-draft data-in="wk:ag:f:tb" placeholder="${agrEsc(this.t("of_grid_eg", { x: this.t("agr_hint_body") }))}">${agrEsc(this.f["tb"] ?? "")}</textarea></label>
      <div class="acl-acts">${this.btn("template", "agr_save_template", "primary")}</div>`;
    let gen = "";
    if (tops.length) {
      const tid = this.pick("gt", tops), fields = agFields(A.template(tid)!.versions.at(-1)!.body), cops = this.contractOpts();
      gen = this.section("agr_generate", `<div class="acl-form">${this.select("agGt", "gt", "agr_f_template", tops)}${cops.length ? this.select("agGc", "gc", "agr_f_agreement", cops) : ""}</div>
        ${cops.length ? `<div class="acl-acts">${this.btn("fill", "agr_fill_from")}</div>` : ""}<div class="acl-form">${fields.map((f, i) => this.field(`agV${i}`, `v_${f}`, agShown(f), AG_DAY.test(f) ? "2027-12-31" : agShown(f), "text", true)).join("")}</div>
        <div class="acl-acts">${this.btn("generate", "agr_generate_do", "primary")}</div>`, "agr_generate_rule");
    }
    const docs = A.docs.slice(-5).reverse().map((d) => [agrEsc(d.title), agrEsc(String(d.v)), agrEsc(d.at), `<span dir="ltr">${agrEsc(d.hash.slice(0, 12))}</span>`]);
    const last = A.docs.at(-1);
    const made = A.docs.length ? this.section("agr_docs", this.table(["ct_f_title", "agr_col_version", "agr_col_made", "agr_col_print"], docs) + (last ? `<div class="ag-doc"><p>${agrEsc(last.text)}</p></div>` : "")) : "";
    return `${this.top("fl_templates")}${this.section("agr_templates", (list.length ? this.table(["ct_f_title", "agr_col_version", "agr_col_fields"], list) : this.none()) + add, "agr_template_rule")}${gen}${made}`;
  }

  // ---- bulk send and forms -------------------------------------------------------------------------------------------------------------
  private bulkGrid(fields: readonly string[]): DataGrid {
    const cols: GridCol[] = [{ key: "signer", label: "ct_f_signer", kind: "text", format: "email" }, ...fields.map((f) => ({ key: `v_${f}`, label: `field:${f}`, kind: AG_DAY.test(f) ? "date" as const : "text" as const }))];
    const same = this.bg.cols.length === cols.length && this.bg.cols.every((c, i) => c.key === cols[i]!.key);
    if (!same) { const g = new DataGrid("agb", cols, 2); this.bg = g; this.bgWhy = []; }
    return this.bg;
  }
  /** A template's own field names are the person's words: shown as written, never looked up as word names. */
  private gridT = (k: string, v?: Record<string, string | number>): string => (k.startsWith("field:") ? agShown(k.slice(6)) : this.t(k, v));
  private bulkPage(): string {
    const A = this.Ag, tops = this.templateOpts();
    if (!tops.length) return `${this.top("fl_bulk")}${this.section("agr_bulk", this.none("agr_no_templates"))}`;
    const tid = this.pick("bt", tops), fields = agFields(A.template(tid)!.versions.at(-1)!.body), levels = AG_LEVELS.map((l) => [l, this.t(`sg_l_${l}`)] as [string, string]);
    const send = `<div class="acl-form">${this.select("agBt", "bt", "agr_f_template", tops)}${this.select("agBl", "bl", "sg_f_level", levels)}</div>${this.bulkGrid(fields).html(this.gridT, agrEsc, "wk:ag:grid", this.bgWhy)}
      <div class="acl-acts">${this.btn("bulk", "agr_bulk_do", "primary")}</div>`;
    const batches = A.batches.map((b) => [agrEsc(A.template(b.template)?.title ?? ""), agrEsc(b.at), agrEsc(String(b.items.length)), agrEsc(this.tallyWords(b.items) || "–"), agrEsc(String(b.problems.length))]);
    const lastB = A.batches.at(-1);
    const sent = A.batches.length ? this.section("agr_batches", this.table(["agr_f_template", "agr_col_made", "agr_col_sent", "of_col_state", "agr_col_problems"], batches, [2, 4])
      + (lastB?.items.length ? `<h3>${agrEsc(this.t("ct_signer_side"))}</h3>${this.label("agr_sample_side")}${this.itemsTable(lastB.items)}` : "")) : "";
    const forms = A.forms.map((f) => [agrEsc(f.title), agrEsc(A.template(f.template)?.title ?? ""), agrEsc(f.until), agrEsc(this.t(A.formOpen(f) ? "agr_form_open" : "agr_form_closed")), agrEsc(String(f.items.length)), this.acts(f.open ? [this.btn(`closeform:${f.id}`, "agr_close_form", "link")] : [])]);
    const openOnes = A.forms.filter((f) => A.formOpen(f)).map((f) => [f.id, f.title] as [string, string]);
    let fill = "";
    if (openOnes.length) {
      const fid = this.pick("ff", openOnes), ff = A.forms.find((x) => x.id === fid)!, ffields = agFields(A.template(ff.template)!.versions.at(-1)!.body);
      fill = `<h3>${agrEsc(this.t("agr_fill_form"))}</h3>${this.label("agr_sample_side")}<div class="acl-form">${this.select("agFf", "ff", "agr_f_form", openOnes)}${this.field("agFs", "fs", "ct_f_signer", AG_SIGNERS[0], "email", false, true)}
        ${ffields.map((f, i) => this.field(`agFv${i}`, `w_${f}`, agShown(f), agShown(f), "text", true)).join("")}</div><div class="acl-acts">${this.btn("submit", "agr_submit_form", "primary")}</div>`;
    }
    const formPart = this.section("agr_forms", (forms.length ? this.table(["ct_f_title", "agr_f_template", "agr_col_until", "of_col_state", "agr_col_filled", "of_col_action"], forms, [4]) : this.none())
      + `<div class="acl-form">${this.field("agFt", "ft", "ct_f_title", "agr_hint_form")}${this.field("agFu", "fu", "agr_col_until", "of_hint_date", "numeric")}</div><div class="acl-acts">${this.btn("openform", "agr_open_form", "primary")}</div>${fill}`, "agr_form_rule");
    return `${this.top("fl_bulk")}${this.section("agr_bulk", send, "agr_bulk_rule")}${sent}${formPart}`;
  }

  // ---- sample ------------------------------------------------------------------------------------------------------------------------
  private loadSample(): void {
    const host = this.c.book?.();
    if (host) host.loadSample();
    else if (!this.K.contracts.length) {
      const K = this.K, y = Number(this.c.today.slice(0, 4));
      K.saveClause("c1", this.t("ct_s_scope"), this.t("ct_s_scope_text")); K.saveClause("c2", this.t("ct_hint_clause_title"), this.t("ct_hint_clause_text")); K.saveClause("c3", this.t("ct_s_law"), this.t("ct_s_law_text"));
      K.draft({ kind: "master", title: this.t("ct_hint_title"), account: this.t("crl_hint_company"), clauses: ["c1", "c2"], terms: { start: `${y}-01-01`, end: `${y}-12-31`, value: 120_000_000, currency: this.c.currency(), renewal: "auto", notice_days: 60, term_months: 12 } }, "u-owner");
    }
    const A = this.Ag, ids = this.K.clauses.map((x) => x.id);
    A.setPlaybook({ required: { master: ids.slice(0, 3), amendment: [] }, max_term_months: 24, min_notice_days: 90 }, "u-owner");
    if (!A.templates.length) {
      A.saveTemplate("renewal-letter", this.t("agr_s_t1"), this.t("agr_s_t1_body"), "u-owner");
      A.saveTemplate("policy", this.t("agr_s_t2"), this.t("agr_s_t2_body"), "u-owner");
      const yr = this.c.today.slice(0, 4);
      A.bulk("policy", AG_SIGNERS.map((s) => ({ signer: s, data: { name: s.split("@")[0]!, year: yr } })), "simple", "u-owner");
      const b = A.batches[0]; if (b?.items[0]) A.signAs(b.items[0]);
      const until = new Date(Date.parse(`${this.c.today}T00:00:00Z`) + 30 * 864e5).toISOString().slice(0, 10);
      A.openForm("policy", { title: this.t("agr_s_form"), until, level: "simple" }, "u-owner");
      const first = this.K.contracts[0]; if (first) A.generate("renewal-letter", A.dataFrom(first.n), "u-owner");
    }
    this.sampleOn = true; this.hits = null;
  }

  // ---- buttons and typing --------------------------------------------------------------------------------------------------------------
  act(a: string): boolean {
    if (!a.startsWith("wk:ag:")) return false;
    const parts = a.split(":"), k = parts[2] ?? "", v = parts[3] ?? "", x = parts[4] ?? "", A = this.Ag, f = this.f, who = this.who;
    if (k !== "grid") this.note = null;
    const whole = (key: string): number => { const s = (f[key] ?? "").trim(); return s === "" ? -2 : /^\d+$/.test(s) ? Number(s) : -1; };
    if (k === "sample") this.loadSample();
    else if (k === "req") { const p = A.playbook, cur = p.required[v] ?? [], next = cur.includes(x) ? cur.filter((y) => y !== x) : [...cur, x]; this.said(A.setPlaybook({ ...p, required: { ...p.required, [v]: next } }, who), "wf_ok_saved"); }
    else if (k === "playbook") { const mt = whole("mt"), mn = whole("mn"), p = A.playbook; if (this.said(A.setPlaybook({ ...p, max_term_months: mt === -2 ? p.max_term_months : mt, min_notice_days: mn === -2 ? p.min_notice_days : mn }, who), "wf_ok_saved")) { f["mt"] = ""; f["mn"] = ""; } }
    else if (k === "search") { const q = (f["q"] ?? "").trim(); if (!q) this.said({ ok: false, why: "agr_why_search" }, ""); else this.hits = A.search(q); }
    else if (k === "template") {
      const old = A.template(f["tc"] ?? ""); let id = old?.id ?? ""; for (let i = A.templates.length + 1; !id; i++) if (!A.template(`t${i}`)) id = `t${i}`;   // people never type the internal key
      if (this.said(A.saveTemplate(id, (f["tt"] ?? "").trim() || (old?.title ?? ""), f["tb"] ?? "", who), "wf_ok_saved")) { f["gt"] = id; for (const y of ["tc", "tt", "tb"]) f[y] = ""; }
    }
    else if (k === "fill") { const n = Number(this.pick("gc", this.contractOpts())), d = A.dataFrom(n); for (const [key, val] of Object.entries(d)) f[`v_${key}`] = val; }
    else if (k === "generate") {
      const tid = this.pick("gt", this.templateOpts()), t = A.template(tid), data: Record<string, string> = {};
      for (const fl of t ? agFields(t.versions.at(-1)!.body) : []) data[fl] = f[`v_${fl}`] ?? "";
      const r = A.generate(tid, data, who); if (this.said(r, "agr_ok_generated", { v: A.doc(r.id ?? "")?.v ?? 0 })) for (const key of Object.keys(f)) if (key.startsWith("v_")) f[key] = "";
    }
    else if (k === "grid") { const n = this.bg.act(parts.slice(3).join(":")); this.bgWhy = []; if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; }
    else if (k === "bulk") {
      const tid = this.pick("bt", this.templateOpts()), rows = this.bg.filled();
      const r = A.bulk(tid, rows.map((row) => ({ signer: row["signer"] ?? "", data: Object.fromEntries(Object.entries(row).filter(([key]) => key.startsWith("v_")).map(([key, val]) => [key.slice(2), val])) })), this.pick("bl", AG_LEVELS.map((l) => [l, l] as [string, string])) as SignLevel, who);
      if (!r.ok) this.said(r, "");
      else {
        const b = A.batches.at(-1)!, bad = b.problems.map((p) => rows[p.row - 1]!);
        this.bgWhy = b.problems.map((p) => (p.why === "agr_why_missing" ? "agr_why_row_missing" : p.why));
        if (bad.length) this.bg.rows = bad; else this.bg.reset(2);
        this.note = { ok: bad.length === 0 || (r.sent ?? 0) > 0, text: this.t("agr_ok_bulk", { n: r.sent ?? 0, m: bad.length }) };
      }
    }
    else if (k === "signas") { const it = [...A.batches.flatMap((b) => b.items), ...A.forms.flatMap((fm) => fm.items)].find((i) => i.sign === v); if (it) this.said(A.signAs(it), "sg_ok_signed", { name: it.signer }); }
    else if (k === "openform") { if (this.said(A.openForm(this.pick("bt", this.templateOpts()), { title: f["ft"] ?? "", until: (f["fu"] ?? "").trim(), level: this.pick("bl", AG_LEVELS.map((l) => [l, l] as [string, string])) as SignLevel }, who), "wf_ok_saved")) { f["ft"] = ""; f["fu"] = ""; } }
    else if (k === "closeform") this.said(A.closeForm(v, who), "wf_ok_saved");
    else if (k === "submit") {
      const open = A.forms.filter((fm) => A.formOpen(fm)).map((fm) => [fm.id, fm.title] as [string, string]), fid = this.pick("ff", open), fm = A.forms.find((y) => y.id === fid), data: Record<string, string> = {};
      for (const fl of fm ? agFields(A.template(fm.template)!.versions.at(-1)!.body) : []) data[fl] = f[`w_${fl}`] ?? "";
      if (this.said(A.submit(fid, f["fs"] ?? "", data), "agr_ok_submitted")) for (const key of Object.keys(f)) if (key.startsWith("w_") || key === "fs") f[key] = "";
    }
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("wk:ag:")) return false;
    const rest = key.slice(6);
    if (rest.startsWith("f:")) this.f[rest.slice(2)] = value;
    else if (rest === "who") this.who = value;
    else if (rest.startsWith("grid:")) { this.bg.input(rest.slice(5), value); }
    return true;
  }
}
