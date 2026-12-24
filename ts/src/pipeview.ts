/** LynkCRM's lead and deal pages (enterprise step 3c; tasks CRM-02 and CRM-03): leads typed or pasted several at once, routed by
 *  the business's own ordered rules (ts/src/leadlive.ts), tried without assigning, answered, converted or set aside with a reason;
 *  routing rules, the people who take leads and the score model; deals (ts/src/deallive.ts) with their pipelines, stage gates and
 *  playbooks, deal team, buying committee, mutual action plan, documents, slipped dates, win and loss reviews and competitors; and
 *  the pipeline board with its likely value (an estimate). Everything starts empty with a designed first step; "Load a sample"
 *  enters invented leads and deals through the same actions, labelled Sample. Words live in web/office (prefixes pl_, ld_, dl_).
 *  Pages return HTML; the host binds data-act (of:pl:...) and data-in (of:pl:...). */
import type { LiveCRM } from "./crmlive.js";
import { LiveLeads, LEAD_DQ, LEAD_PRIORITIES, LEAD_SOURCES, ROUTE_METHODS } from "./leadlive.js";
import type { Lead, RouteRule } from "./leadlive.js";
import { LiveDeals, DEAL_RULES, LOSS_REASONS, OPEN_STAGES, STAGES, WIN_REASONS } from "./deallive.js";
import type { Deal, DealPerson } from "./deallive.js";
import { ACC_PEOPLE } from "./accview.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { deliverOutput, outputsHtml, OUTPUT_KINDS } from "./outputs.js";
import type { OutDoc, OutputKind } from "./outputs.js";
import { CRM } from "./crm.generated.js";

type Tf = (key: string, vars?: Record<string, string | number>) => string;
export interface PipeCtx { t: Tf; icon: (id: string) => string; today: string; crm: () => LiveCRM; now?: () => string;
  /** The business's own currency (its books, else its country's): sample deals are in it. */
  currency: () => string;
  /** The deal room of ts/src/dealroomview.ts: notes, tasks, meetings and emails, drawn inside an open deal. */
  room?: (d: Deal) => string }
export const PIPE_PAGES = ["crm_leads", "crm_routing", "crm_deals", "crm_pipeline"] as const;
/** The people of the sample business, each in the one sales team (the owner sees everything). */
export const PIPE_PEOPLE: readonly DealPerson[] = ACC_PEOPLE.map((p) => ({ id: p.id, role: p.role, team: p.role === "owner" ? "" : "sales" }));
const SIGNALS = Object.keys((CRM as unknown as { lead_score: { signals: Record<string, number> } }).lead_score.signals);
const CHANNELS = (CRM as unknown as { consent: { channels: string[] } }).consent.channels;
const plEsc = (s: unknown): string => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const list = (s: string): string[] => s.split(/[,;]/).map((x) => x.trim()).filter(Boolean);
/** How many digits after the point a currency has (from the device's own currency data). */
const digitsOf = (cur: string): number => { try { return new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; } };
const majorText = (minor: number, cur: string): string => {
  const d = digitsOf(cur), per = 10 ** d, w = Math.trunc(minor / per), f = Math.abs(minor % per);
  return `${w.toLocaleString("en").replace(/,/g, " ")}${d ? `.${String(f).padStart(d, "0")}` : ""} ${cur}`;
};

export class PipeView {
  leads: LiveLeads; deals: LiveDeals; who = "u-owner"; f: Record<string, string> = {}; note: { ok: boolean; text: string; how?: string } | null = null;
  sampleOn = false; dealOpen = 0; jump: string | null = null; sim: string | null = null;
  gl = new DataGrid("gl", [], 0); gm = new DataGrid("gm", [], 0); gr = new DataGrid("gr", [], 0); glWhy: (string | null)[] = [];
  constructor(private c: PipeCtx) {
    const now = c.now ?? ((): string => new Date().toISOString().slice(0, 16) + "Z");
    this.leads = new LiveLeads(c.crm(), now); this.deals = new LiveDeals(c.crm(), PIPE_PEOPLE);
  }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  takeJump(): string | null { const j = this.jump; this.jump = null; return j; }
  private crm = (): LiveCRM => this.c.crm();

  // ---- small parts -----------------------------------------------------------------------------------------------------------
  private name(id: string): string { const p = ACC_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : id; }
  private people(): string {
    return `<label class="of-field acl-who" for="plWho"><span>${plEsc(this.t("acl_working_as"))}</span><select id="plWho" data-in="of:pl:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${plEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
  }
  private noteHtml(): string {
    if (!this.note) return "";
    return this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.note.how ?? this.t("acl_fix_and_save") });
  }
  private sampleLine(): string { return this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${plEsc(this.t("pl_sample_on"))}</span></p>` : ""; }
  private top(page: string): string { return `<h1>${plEsc(this.t(`of_page_${page}`))}</h1>${this.sampleLine()}${this.people()}${this.noteHtml()}`; }
  private field(id: string, key: string, label: string, hint: string, mode = "text"): string {
    return `<label class="of-field" for="${id}"><span>${plEsc(this.t(label))}</span><input id="${id}" data-in="of:pl:f:${key}" inputmode="${mode}" autocomplete="off" value="${plEsc(this.f[key] ?? "")}" placeholder="${plEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
  }
  private area(id: string, key: string, label: string, hint: string): string {
    return `<label class="of-field" for="${id}"><span>${plEsc(this.t(label))}</span><textarea id="${id}" data-in="of:pl:f:${key}" data-draft="pl:${key}" rows="3" autocomplete="off" placeholder="${plEsc(this.t("of_grid_eg", { x: this.t(hint) }))}">${plEsc(this.f[key] ?? "")}</textarea></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly (readonly [string, string])[], fallback = ""): string {
    const v = this.f[key] ?? fallback ?? opts[0]?.[0] ?? "";
    return `<label class="of-field" for="${id}"><span>${plEsc(this.t(label))}</span><select id="${id}" data-in="of:pl:f:${key}">${opts.map(([a, b]) => `<option value="${plEsc(a)}"${a === v ? " selected" : ""}>${plEsc(b)}</option>`).join("")}</select></label>`;
  }
  private pick = (key: string, opts: readonly (readonly [string, string])[]): string => this.f[key] ?? opts[0]?.[0] ?? "";
  private table(head: string[], rows: string[][]): string {
    return `<div class="dg-wrap"><table class="of-table of-stack"><thead><tr>${head.map((h) => `<th>${plEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${plEsc(this.t(head[i]!))}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private why(r: { ok: boolean; why?: string; missing?: string[] }, done: string): void {
    this.note = r.ok ? { ok: true, text: this.t(done) } : { ok: false, text: this.t(r.why ?? "crl_why_missing"), ...(r.missing?.length ? { how: this.t("dl_gate_how", { list: r.missing.join(", ") }) } : {}) };
  }
  private personOpts = (): [string, string][] => ACC_PEOPLE.map((p) => [p.id, this.t(p.name)]);
  private words = (prefix: string, codes: readonly string[]): [string, string][] => codes.map((c) => [c, this.t(`${prefix}${c}`)]);
  private time = (iso: string | null): string => (iso ? iso.replace("T", " ").replace(/Z$/, "") : "");
  private out(page: string): string { return outputsHtml((k) => this.t(k), plEsc, `of:pl:out:${page}`); }

  draw(page: string): string {
    if (this.dealOpen && (page === "crm_deals" || page === "crm_pipeline")) { const d = this.deals.deal(this.dealOpen); if (d && this.deals.maySee(this.who, d)) return this.room(d); this.dealOpen = 0; }
    switch (page) {
      case "crm_leads": return this.leadsPage();
      case "crm_routing": return this.routingPage();
      case "crm_deals": return this.dealsPage();
      case "crm_pipeline": return this.board();
      default: return "";
    }
  }
  private emptyFirst(word: string): string {
    return `<div class="of-empty"><p>${plEsc(this.t(word))}</p><p class="note">${plEsc(this.t("pl_first"))}</p>
      <div class="acl-acts"><button class="primary" data-act="of:pl:go:crm_routing">${plEsc(this.t("pl_set_routing"))}</button><button class="secondary" data-act="of:pl:sample">${plEsc(this.t("pl_load_sample"))}</button></div></div>`;
  }

  // ---- leads -------------------------------------------------------------------------------------------------------------------
  private glCols(): GridCol[] {
    return [{ key: "name", label: "crl_f_name", kind: "text", hint: "crl_hint_person" }, { key: "company", label: "crl_f_account", kind: "text", hint: "crl_hint_company" },
      { key: "email", label: "crl_f_email", kind: "text", format: "email" }, { key: "phone", label: "crl_f_phone", kind: "text", format: "phone" },
      { key: "country", label: "crl_f_country", kind: "text", format: "country" }, { key: "language", label: "crl_f_lang", kind: "text", hint: "pl_hint_language" },
      { key: "product", label: "gl_dim_product", kind: "text", hint: "pl_hint_product" }, { key: "source", label: "pl_f_source", kind: "choice", options: this.words("ld_src_", LEAD_SOURCES) },
      { key: "campaign", label: "pl_f_campaign", kind: "text", hint: "pl_hint_campaign" }, { key: "priority", label: "pl_f_priority", kind: "choice", options: this.words("ld_pr_", ["normal", ...LEAD_PRIORITIES.filter((p) => p !== "normal")]) },
      { key: "consent", label: "pl_f_consent", kind: "choice", options: [["", this.t("pl_consent_none")], ...CHANNELS.map((ch) => [ch, this.t(`crl_ch_${ch}`)] as [string, string])] }];
  }
  private grid(id: "gl" | "gm" | "gr"): DataGrid {
    const old = this[id], cols = id === "gl" ? this.glCols() : id === "gm" ? this.gmCols() : this.grCols(), g = new DataGrid(id, cols, 0);
    g.rows = old.rows.length ? old.rows : [Object.fromEntries(cols.map((c) => [c.key, ""])), Object.fromEntries(cols.map((c) => [c.key, ""]))];
    (g as unknown as { pasted: string }).pasted = (old as unknown as { pasted: string }).pasted ?? "";
    this[id] = g; return g;
  }
  private dueHtml(l: Lead): string {
    if (l.state === "converted") return plEsc(this.t("ld_st_converted"));
    if (l.state === "disqualified") return plEsc(`${this.t("ld_st_disqualified")} · ${this.t(`ld_dq_${l.dq}`)}`);
    if (l.late) return `<strong>${plEsc(this.t("ld_late", { n: l.late.minutes }))}</strong>`;
    if (l.answered) return plEsc(this.t("ld_answered_at", { time: this.time(l.answered) }));
    return plEsc(this.t("ld_due_at", { time: this.time(l.due) }));
  }
  private scoreHtml(l: Lead): string {
    const s = l.scores.at(-1);
    if (!s) return `<button class="link" data-act="of:pl:score:${l.n}">${plEsc(this.t("pl_work_score"))}</button>`;
    const working = s.working.map((w) => `${this.t(`ld_sig_${w.signal}`)} ${w.points > 0 ? "+" : ""}${w.points}`).join(", ") || this.t("pl_no_signals");
    return `<span><strong>${s.score}</strong> · ${plEsc(this.t("pl_suggestion", { v: s.version }))}</span><br><span class="note">${plEsc(working)}</span>`;
  }
  private leadActs(l: Lead): string {
    if (l.state === "converted" || l.state === "disqualified") return "";
    const mine = l.owner === this.who, boss = ["owner", "manager"].includes(PIPE_PEOPLE.find((p) => p.id === this.who)?.role ?? "");
    return `<div class="acl-acts pl-acts">${mine && !l.answered ? `<button class="secondary" data-act="of:pl:answer:${l.n}">${plEsc(this.t("pl_answer"))}</button>` : ""}${mine || boss ? `<button class="secondary" data-act="of:pl:convert:${l.n}">${plEsc(this.t("pl_convert"))}</button><button class="link" data-act="of:pl:dq:${l.n}">${plEsc(this.t("pl_set_aside"))}</button>` : ""}</div>`;
  }
  private leadsPage(): string {
    this.leads.tick();
    const rules = this.leads.rules.length, all = this.leads.leads;
    if (!rules && !all.length) return `${this.top("crm_leads")}${this.emptyFirst("pl_leads_empty")}`;
    const rows = all.slice().reverse().map((l) => [
      `<strong>${plEsc(l.name || l.company)}</strong><br><span class="note">${plEsc([l.id, l.name ? l.company : ""].filter(Boolean).join(" · "))}</span>`,
      `${plEsc(l.touches.map((t) => [this.t(`ld_src_${t.source}`), t.campaign || t.partner].filter(Boolean).join(" · ")).join(" + "))}<br><span class="note">${plEsc(`${l.country} · ${l.language}`)}</span>`,
      `${plEsc(l.owner ? this.name(l.owner) : "")}<br><span class="note">${plEsc(l.rule ? this.leads.rules.find((r) => r.id === l.rule)?.name ?? "" : this.t("pl_fallback"))}</span><br>${this.dueHtml(l)}`,
      `<div class="pl-score">${this.scoreHtml(l)}</div>${this.leadActs(l)}`]);
    const dq = this.select("plDq", "dq", "pl_f_dq_reason", this.words("ld_dq_", LEAD_DQ));
    return `${this.top("crm_leads")}<p class="note">${plEsc(this.t("pl_leads_how"))}</p>
      ${rules ? "" : noticeHtml(this.t, { level: "info", text: this.t("pl_no_rules"), fix: { label: this.t("pl_set_routing"), act: "of:pl:go:crm_routing" } })}
      <h2>${plEsc(this.t("pl_add_leads"))}</h2>${this.grid("gl").html(this.c.t, plEsc, "of:pl:grid", this.glWhy)}
      <div class="acl-acts"><button class="primary" data-act="of:pl:saveleads">${plEsc(this.t("crl_check_add"))}</button>${all.length ? "" : `<button class="secondary" data-act="of:pl:sample">${plEsc(this.t("pl_load_sample"))}</button>`}</div>
      <section class="of-form" aria-label="${plEsc(this.t("pl_try"))}"><h2>${plEsc(this.t("pl_try"))}</h2><p class="note">${plEsc(this.t("pl_try_how"))}</p>
      ${this.field("plSimC", "sim_country", "crl_f_country", "pl_hint_country")}${this.field("plSimL", "sim_lang", "crl_f_lang", "pl_hint_language")}${this.field("plSimP", "sim_product", "gl_dim_product", "pl_hint_product")}
      <div class="acl-acts"><button class="secondary" data-act="of:pl:simulate">${plEsc(this.t("pl_try_go"))}</button></div>${this.sim ? `<p role="status">${plEsc(this.sim)}</p>` : ""}</section>
      <h2>${plEsc(this.t("pl_leads"))}</h2>${all.length ? `${dq}${this.table(["pl_col_lead", "pl_col_from", "gl_f_owner", "pl_col_score"], rows)}${this.out("crm_leads")}` : `<p class="note">${plEsc(this.t("pl_leads_none"))}</p>`}
      <p class="note">${plEsc(this.t("pl_score_rule"))}</p>`;
  }

  // ---- routing -----------------------------------------------------------------------------------------------------------------
  private gmCols(): GridCol[] {
    return [{ key: "who", label: "pl_f_person", kind: "choice", options: this.personOpts() }, { key: "langs", label: "pl_f_langs", kind: "text", hint: "pl_hint_langs" },
      { key: "products", label: "pl_f_products", kind: "text", hint: "pl_hint_products" }, { key: "capacity", label: "pl_f_capacity", kind: "text", hint: "pl_hint_capacity" }];
  }
  private grCols(): GridCol[] {
    return [{ key: "name", label: "pl_f_rule", kind: "text", hint: "pl_hint_rule" }, { key: "country", label: "pl_f_countries", kind: "text", hint: "pl_hint_countries" },
      { key: "language", label: "pl_f_langs", kind: "text", hint: "pl_hint_langs" }, { key: "product", label: "pl_f_products", kind: "text", hint: "pl_hint_products" },
      { key: "method", label: "pl_f_method", kind: "choice", options: this.words("pl_m_", ROUTE_METHODS) }, { key: "members", label: "pl_f_members", kind: "text", hint: "pl_hint_members" },
      { key: "manager", label: "pl_f_manager", kind: "choice", options: this.personOpts() }];
  }
  private fillRouting(): void {
    if (this.gm.rows.length || !this.leads.members.length) return;
    const gm = this.grid("gm"), gr = this.grid("gr");
    gm.rows = this.leads.members.map((m) => ({ who: m.id, langs: m.langs.join(", "), products: m.products.join(", "), capacity: String(m.capacity) }));
    gr.rows = this.leads.rules.map((r) => ({ name: r.name, country: (r.when.country ?? []).join(", "), language: (r.when.language ?? []).join(", "), product: (r.when.product ?? []).join(", "),
      method: r.method, members: r.members.map((m) => this.name(m)).join(", "), manager: r.manager }));
  }
  private routingPage(): string {
    this.fillRouting();
    const m = this.leads.model();
    return `${this.top("crm_routing")}<p class="note">${plEsc(this.t("pl_routing_how"))}</p>
      <h2>${plEsc(this.t("pl_takers"))}</h2>${this.grid("gm").html(this.c.t, plEsc, "of:pl:grid")}
      <h2>${plEsc(this.t("pl_rules"))}</h2><p class="note">${plEsc(this.t("pl_rules_order"))}</p>${this.grid("gr").html(this.c.t, plEsc, "of:pl:grid")}
      ${this.select("plFall", "fallback", "pl_f_fallback", this.personOpts(), this.leads.fallback || "u-jean")}
      <div class="acl-acts"><button class="primary" data-act="of:pl:saverouting">${plEsc(this.t("pl_save_routing"))}</button>${this.leads.rules.length ? "" : `<button class="secondary" data-act="of:pl:sample">${plEsc(this.t("pl_load_sample"))}</button>`}</div>
      <h2>${plEsc(this.t("pl_model", { v: m.version }))}</h2>${this.table(["pl_col_signal", "pl_col_points"], SIGNALS.map((s) => [plEsc(this.t(`ld_sig_${s}`)), String(m.signals[s] ?? 0)]))}
      <p class="note">${plEsc(this.t("pl_score_rule"))}</p>`;
  }
  private saveRouting(): void {
    const members = this.grid("gm").filled().map((r) => ({ id: r["who"] ?? "", langs: list(r["langs"] ?? ""), products: list(r["products"] ?? ""), capacity: Number(r["capacity"] ?? "") }));
    if (members.some((x) => !Number.isInteger(x.capacity) || x.capacity < 1)) { this.note = { ok: false, text: this.t("pl_why_capacity") }; return; }
    const byName = (s: string): string | undefined => ACC_PEOPLE.find((p) => this.t(p.name).toLowerCase() === s.toLowerCase() || p.id === s)?.id;
    const rules: RouteRule[] = [];
    for (const [i, r] of this.grid("gr").filled().entries()) {
      const names = list(r["members"] ?? ""), ids = names.map(byName);
      if (ids.some((x) => !x)) { this.note = { ok: false, text: this.t("ld_why_members"), how: this.t("pl_members_how") }; return; }
      const when: RouteRule["when"] = {};
      for (const k of ["country", "language", "product"] as const) { const v = list(r[k] ?? ""); if (v.length) when[k] = k === "country" ? v.map((x) => x.toUpperCase()) : v; }
      rules.push({ id: `R${i + 1}`, name: r["name"] ?? "", when, method: r["method"] ?? "round_robin", members: ids as string[], manager: r["manager"] ?? "" });
    }
    this.leads.setMembers(members);
    const res = this.leads.setRules(rules, this.pick("fallback", [[this.leads.fallback || "u-jean", ""]]));
    this.why(res, "acl_ok_kept");
  }

  // ---- deals -------------------------------------------------------------------------------------------------------------------
  private dealRow(d: Deal): string[] {
    const slipped = d.slips.reduce((s, x) => s + x.days, 0);
    return [`<button class="link" data-act="of:pl:deal:${d.id}">${plEsc(d.name)}</button><br><span class="note">${plEsc(`${d.id} · ${this.crm().account(d.account)?.name ?? ""}`)}</span>`, plEsc(this.t(`of_stage_${d.stage}`)),
      `<span class="of-nowrap">${plEsc(majorText(d.amount, d.currency))}</span>`, `<span class="of-nowrap">${plEsc(d.close)}</span>${slipped ? `<br><span class="note">${plEsc(this.t("dl_slipped_days", { n: slipped }))}</span>` : ""}`];
  }
  private dealsPage(): string {
    const seen = this.deals.visible(this.who), accounts = this.crm().liveAccounts();
    const pipes = this.deals.pipelines.map((p) => [p.id, p.name] as [string, string]);
    const newDeal = pipes.length && accounts.length ? `<section class="of-form" aria-label="${plEsc(this.t("pl_new_deal"))}"><h2>${plEsc(this.t("pl_new_deal"))}</h2>
      ${this.field("plDName", "d_name", "pl_f_deal", "pl_hint_deal")}${this.select("plDAcc", "d_account", "crl_f_account", accounts.map((a) => [a.id, a.name] as [string, string]))}
      ${this.select("plDPipe", "d_pipeline", "pl_f_pipeline", pipes)}${this.field("plDAmt", "d_amount", "acl_f_amount_plain", "of_hint_price", "decimal")}
      ${this.field("plDCur", "d_currency", "gl_f_currency", "pl_hint_currency")}${this.field("plDClose", "d_close", "pl_f_close", "of_hint_date", "numeric")}
      <div class="acl-acts"><button class="primary" data-act="of:pl:opendeal">${plEsc(this.t("pl_open_deal"))}</button></div></section>` : "";
    const comp = this.deals.competitors(this.who);
    const pipeRows = this.deals.pipelines.map((p) => [plEsc(p.name), plEsc(OPEN_STAGES.map((s) => `${this.t(`of_stage_${s}`)} ${Math.floor((p.chances[s] ?? (CRM as unknown as { pipelines: { default_chance_bp: Record<string, number> } }).pipelines.default_chance_bp[s]!) / 100)}%`).join(" · ")),
      plEsc(OPEN_STAGES.map((s) => (p.exit[s] ?? []).length).reduce((a, b) => a + b, 0).toString())]);
    if (!seen.length && !this.deals.pipelines.length) return `${this.top("crm_deals")}<p class="note">${plEsc(this.t("pl_deals_how"))}</p>${this.pipeForm()}<div class="of-empty"><p>${plEsc(this.t("pl_deals_empty"))}</p><div class="acl-acts"><button class="secondary" data-act="of:pl:sample">${plEsc(this.t("pl_load_sample"))}</button></div></div>`;
    return `${this.top("crm_deals")}<p class="note">${plEsc(this.t("pl_deals_how"))}</p>
      <h2>${plEsc(this.t("pl_deals"))}</h2>${seen.length ? this.table(["pl_f_deal", "of_col_stage", "acl_f_amount_plain", "pl_f_close"], seen.map((d) => this.dealRow(d))) + this.out("crm_deals") : `<p class="note">${plEsc(this.t("pl_deals_none"))}</p>`}
      ${newDeal}
      <h2>${plEsc(this.t("pl_competitors"))}</h2>${comp.length ? this.table(["pl_col_competitor", "pl_col_open", "pl_col_won", "pl_col_lost"], comp.map((x) => [plEsc(x.name), String(x.open), String(x.won), String(x.lost)])) : `<p class="note">${plEsc(this.t("pl_competitors_none"))}</p>`}
      <h2>${plEsc(this.t("pl_pipelines"))}</h2>${pipeRows.length ? this.table(["pl_f_pipeline", "pl_col_chances", "pl_col_questions"], pipeRows) : ""}${this.pipeForm()}`;
  }
  private pipeForm(): string {
    return `<details class="of-form"><summary>${plEsc(this.t("pl_new_pipeline"))}</summary>${this.field("plPName", "p_name", "pl_f_pipeline", "pl_hint_pipeline")}
      ${OPEN_STAGES.map((s) => `<h3>${plEsc(this.t(`of_stage_${s}`))}</h3>${this.field(`plPC${s}`, `p_chance_${s}`, "pl_f_chance", "of_hint_percent", "decimal")}${this.area(`plPE${s}`, `p_exit_${s}`, "pl_f_exit", "pl_hint_exit")}${this.area(`plPB${s}`, `p_book_${s}`, "pl_f_playbook", "pl_hint_playbook")}`).join("")}
      <div class="acl-acts"><button class="primary" data-act="of:pl:savepipe">${plEsc(this.t("pl_save_pipeline"))}</button></div></details>`;
  }
  private board(): string {
    const seen = this.deals.visible(this.who), f = this.deals.forecast(this.who);
    if (!seen.length) return `${this.top("crm_pipeline")}<div class="of-empty"><p>${plEsc(this.t("pl_deals_empty"))}</p><div class="acl-acts"><button class="secondary" data-act="of:pl:go:crm_deals">${plEsc(this.t("pl_new_deal"))}</button></div></div>`;
    const cols = STAGES.map((st) => `<section class="of-col"><h2>${plEsc(this.t(`of_stage_${st}`))}</h2>${seen.filter((d) => d.stage === st).map((d) => `<div class="card"><button class="link" data-act="of:pl:deal:${d.id}">${plEsc(d.name)}</button><span class="note">${plEsc(this.crm().account(d.account)?.name ?? "")}</span><strong class="of-nowrap">${plEsc(majorText(d.amount, d.currency))}</strong></div>`).join("")}</section>`).join("");
    const byCur = new Map<string, number>();
    for (const row of f.deals) { const d = this.deals.deal(Number(row.id))!; byCur.set(d.currency, (byCur.get(d.currency) ?? 0) + row.weighted); }
    const likely = [...byCur.entries()].map(([cur, v]) => majorText(v, cur)).join(" + ") || majorText(0, seen[0]!.currency);
    return `${this.top("crm_pipeline")}<p class="note">${plEsc(this.t("of_forecast", { amount: likely }))} · ${plEsc(this.t("of_estimate"))}</p><div class="of-board">${cols}</div>`;
  }

  // ---- the deal room ---------------------------------------------------------------------------------------------------------
  private room(d: Deal): string {
    const D = this.deals, p = D.pipeline(d.pipeline)!, g = D.guide(d), contacts = this.crm().contactsAt(d.account), cname = (id: string): string => this.crm().contact(id)?.name ?? "";
    const facts: [string, string][] = [["crl_f_account", this.crm().account(d.account)?.name ?? ""], ["pl_f_pipeline", p.name], ["of_col_stage", this.t(`of_stage_${d.stage}`)], ["acl_f_amount_plain", majorText(d.amount, d.currency)],
      ["pl_f_close", d.close], ["gl_f_owner", this.name(d.owner)]];
    const exits = OPEN_STAGES.flatMap((s) => (p.exit[s] ?? []).map((q) => [plEsc(this.t(`of_stage_${s}`)), plEsc(q), d.answers[q] ? plEsc(this.t("dl_answered_by", { who: this.name(d.answers[q]!.by), date: d.answers[q]!.at }))
      : `<button class="secondary" data-act="of:pl:ask:${encodeURIComponent(q)}">${plEsc(this.t("pl_mark_answered"))}</button>`]));
    const moves = (C_MOVES[d.stage] ?? []).filter((to) => to !== "won" && to !== "lost");
    const closing = d.stage === "won" ? "" : `<section class="of-form" aria-label="${plEsc(this.t("pl_close_deal"))}"><h3>${plEsc(this.t("pl_close_deal"))}</h3>
      ${this.select("plOut", "c_outcome", "pl_f_outcome", [["won", this.t("of_stage_won")], ["lost", this.t("of_stage_lost")]])}
      ${this.select("plReason", "c_reason", "acl_f_reason", this.words("dl_r_", [...new Set([...(this.pick("c_outcome", [["won", ""]]) === "won" ? WIN_REASONS : LOSS_REASONS)])]))}
      ${this.field("plComp", "c_competitor", "pl_col_competitor", "pl_hint_competitor")}${this.field("plCNote", "c_note", "pl_f_review", "pl_hint_review")}
      <div class="acl-acts"><button class="primary" data-act="of:pl:close">${plEsc(this.t("pl_close_deal"))}</button></div></section>`;
    const map = D.committeeMap(d.n)!, sh = (id: string) => d.committee.find((x) => x.contact === id)!;
    const committee = map.tree.length ? `<ul class="rows">${map.tree.map((x) => { const s = sh(x.contact); return `<li class="crl-row" style="padding-inline-start:${x.depth * 1.25}rem"><span><strong>${plEsc(cname(x.contact))}</strong> · ${plEsc(this.t(`dl_sr_${s.role}`))}</span><span class="note">${plEsc(`${this.t(`dl_st_${s.stance}`)} · ${this.t("dl_influence", { n: s.influence })}`)}</span></li>`; }).join("")}</ul>
      <p class="note">${plEsc(this.t("dl_stance_count", { s: map.stance["supporter"] ?? 0, n: map.stance["neutral"] ?? 0, a: map.stance["against"] ?? 0 }))}${map.missing.length ? ` · ${plEsc(this.t("dl_missing_roles", { list: map.missing.map((r) => this.t(`dl_sr_${r}`)).join(", ") }))}` : ""}</p>` : `<p class="note">${plEsc(this.t("pl_committee_none"))}</p>`;
    const committeeForm = contacts.length ? `<section class="of-form" aria-label="${plEsc(this.t("pl_add_person"))}"><h3>${plEsc(this.t("pl_add_person"))}</h3>
      ${this.select("plSC", "s_contact", "crl_contacts", contacts.map((c) => [c.id, c.name] as [string, string]))}${this.select("plSR", "s_role", "of_col_role", this.words("dl_sr_", DEAL_RULES.stakeholder_roles))}
      ${this.select("plSI", "s_influence", "pl_f_influence", [["3", this.t("dl_influence", { n: 3 })], ["2", this.t("dl_influence", { n: 2 })], ["1", this.t("dl_influence", { n: 1 })]])}
      ${this.select("plSS", "s_stance", "pl_f_stance", this.words("dl_st_", DEAL_RULES.sentiment))}${this.select("plSTo", "s_reports", "pl_f_reports", [["", this.t("gl_none")], ...d.committee.map((x) => [x.contact, cname(x.contact)] as [string, string])])}
      <div class="acl-acts"><button class="secondary" data-act="of:pl:stake">${plEsc(this.t("pl_add_person"))}</button></div></section>` : `<p class="note">${plEsc(this.t("crl_no_contacts"))}</p>`;
    const late = new Set(D.overdue(d).map((s) => s.n));
    const plan = d.plan.length ? this.table(["pl_f_side", "pl_f_step", "pl_f_due", "of_col_state"], d.plan.map((s) => [plEsc(this.t(`dl_side_${s.side}`)), plEsc(s.text), `<span class="of-nowrap">${plEsc(s.due)}</span>`,
      s.done ? plEsc(this.t("dl_done_on", { date: s.done })) : `${late.has(s.n) ? `<strong>${plEsc(this.t("dl_overdue"))}</strong> ` : ""}<button class="secondary" data-act="of:pl:stepdone:${s.n}">${plEsc(this.t("pl_mark_done"))}</button>`])) : `<p class="note">${plEsc(this.t("pl_plan_none"))}</p>`;
    const team = `<ul class="rows">${d.team.map((m) => `<li class="crl-row"><span>${plEsc(this.name(m.who))}</span><span class="note">${plEsc(this.t(`dl_tr_${m.role}`))}</span></li>`).join("")}</ul>
      <div class="acl-acts">${this.select("plTW", "t_who", "pl_f_person", this.personOpts().filter(([id]) => !d.team.some((m) => m.who === id)))}${this.select("plTR", "t_role", "of_col_role", this.words("dl_tr_", DEAL_RULES.team_roles.filter((r) => r !== "owner")))}<button class="secondary" data-act="of:pl:member">${plEsc(this.t("pl_add_member"))}</button></div>`;
    return `<p><button class="link" data-act="of:pl:back">${plEsc(this.t("of_back_to_list"))}</button></p><h1>${plEsc(d.name)}</h1><p class="note">${plEsc(d.id)}</p>${this.sampleLine()}${this.people()}${this.noteHtml()}
      <table class="of-table"><tbody>${facts.map(([k, v]) => `<tr><th scope="row">${plEsc(this.t(k))}</th><td>${plEsc(v)}</td></tr>`).join("")}</tbody></table>
      ${d.stage === "won" || d.stage === "lost" ? "" : `<h2>${plEsc(this.t("pl_next"))}</h2>${g.steps.length ? `<ul class="rows">${g.steps.map((s) => `<li>${plEsc(s)}</li>`).join("")}</ul>` : `<p class="note">${plEsc(this.t("pl_no_playbook"))}</p>`}`}
      <h2>${plEsc(this.t("pl_gate"))}</h2><p class="note">${plEsc(this.t("pl_gate_how"))}</p>${exits.length ? this.table(["of_col_stage", "pl_col_question", "of_col_state"], exits) : `<p class="note">${plEsc(this.t("pl_no_questions"))}</p>`}
      ${moves.length ? `<div class="acl-acts">${moves.map((to) => `<button class="secondary" data-act="of:pl:move:${to}">${plEsc(this.t("of_move_to", { stage: this.t(`of_stage_${to}`) }))}</button>`).join("")}</div>` : ""}${closing}
      ${d.reviews.length ? `<h2>${plEsc(this.t("pl_reviews"))}</h2><ul class="rows">${d.reviews.map((r) => `<li><span>${plEsc([this.t(`of_stage_${r.outcome}`), this.t(`dl_r_${r.reason}`), r.competitor, r.note].filter(Boolean).join(" · "))}</span><span class="note">${plEsc(`${this.name(r.by)} · ${r.at}`)}</span></li>`).join("")}</ul>` : ""}
      <h2>${plEsc(this.t("pl_team"))}</h2><p class="note">${plEsc(this.t("pl_team_how"))}</p>${team}
      ${this.c.room?.(d) ?? ""}
      <h2>${plEsc(this.t("pl_committee"))}</h2>${committee}${committeeForm}
      <h2>${plEsc(this.t("pl_plan"))}</h2><p class="note">${plEsc(this.t("pl_plan_how"))}</p>${plan}
      <section class="of-form" aria-label="${plEsc(this.t("pl_add_step"))}">${this.select("plPS", "ps_side", "pl_f_side", this.words("dl_side_", DEAL_RULES.plan_sides))}${this.field("plPT", "ps_text", "pl_f_step", "pl_hint_step")}${this.field("plPD", "ps_due", "pl_f_due", "of_hint_date", "numeric")}
      <div class="acl-acts"><button class="secondary" data-act="of:pl:addstep">${plEsc(this.t("pl_add_step"))}</button></div></section>
      <h2>${plEsc(this.t("pl_docs"))}</h2>${d.docs.length ? `<ul class="rows">${d.docs.map((x) => `<li>${plEsc(x)}</li>`).join("")}</ul>` : `<p class="note">${plEsc(this.t("pl_docs_none"))}</p>`}
      <div class="acl-acts">${this.field("plDoc", "doc", "pl_f_doc", "pl_hint_doc")}<button class="secondary" data-act="of:pl:attach">${plEsc(this.t("pl_attach"))}</button></div>
      <h2>${plEsc(this.t("pl_close_date"))}</h2>${d.slips.length ? `<ul class="rows">${d.slips.map((s) => `<li><span>${plEsc(this.t("dl_slip_line", { from: s.from, to: s.to, n: s.days, reason: this.t(`dl_sl_${s.reason}`) }))}</span><span class="note">${plEsc(`${this.name(s.by)} · ${s.at}`)}</span></li>`).join("")}</ul>` : ""}
      <section class="of-form" aria-label="${plEsc(this.t("pl_change_close"))}">${this.field("plNC", "nc_date", "pl_f_close", "of_hint_date", "numeric")}${this.select("plNR", "nc_reason", "pl_f_slip", [["", this.t("pl_slip_earlier")], ...this.words("dl_sl_", DEAL_RULES.slip_reasons)])}
      <div class="acl-acts"><button class="secondary" data-act="of:pl:setclose">${plEsc(this.t("pl_change_close"))}</button></div></section>
      <h2>${plEsc(this.t("pl_competitors"))}</h2>${d.competitors.length ? `<ul class="rows">${d.competitors.map((x) => `<li>${plEsc(x)}</li>`).join("")}</ul>` : `<p class="note">${plEsc(this.t("pl_competitors_none"))}</p>`}
      <div class="acl-acts">${this.field("plCo", "co", "pl_col_competitor", "pl_hint_competitor")}<button class="secondary" data-act="of:pl:addcomp">${plEsc(this.t("pl_add_competitor"))}</button></div>`;
  }

  // ---- a sample, entered through the same actions ------------------------------------------------------------------------------
  loadSample(): void {
    const crm = this.crm(), owner = "u-owner";
    if (!crm.liveAccounts().length) crm.loadSample(owner);
    if (!this.leads.rules.length) {
      this.leads.setMembers([{ id: "u-amina", langs: ["en", "fr"], products: ["cloud", "devices"], capacity: 3 }, { id: "u-jean", langs: ["en", "de"], products: ["devices"], capacity: 2 }]);
      this.leads.setRules([{ id: "R1", name: "French", when: { language: ["fr"] }, method: "round_robin", members: ["u-amina"], manager: "u-jean" },
        { id: "R2", name: "Devices", when: { product: ["devices"] }, method: "least_loaded", members: ["u-jean", "u-amina"], manager: "u-jean" },
        { id: "R3", name: "Everyone else", when: {}, method: "round_robin", members: ["u-amina", "u-jean"], manager: "u-jean" }], "u-jean");
      this.gm = new DataGrid("gm", [], 0); this.gr = new DataGrid("gr", [], 0);
    }
    if (!this.leads.leads.length) {
      for (const l of [{ name: "Claire Martin", company: "Lumière Studio", email: "claire@lumiere.example", country: "FR", language: "fr", product: "cloud", source: "form", campaign: "Winter webinar", consents: ["email"], signals: ["replied"] },
        { name: "Tom Becker", company: "Becker Werkzeug", email: "tom@becker.example", country: "DE", language: "de", product: "devices", source: "partner", partner: "Partner network", priority: "hot", signals: ["booked_meeting", "visited_twice"] },
        { name: "Nia Okafor", company: "Okafor Foods", phone: "+234 1 555 0199", country: "NG", language: "en", product: "cloud", source: "event_list", campaign: "Trade fair", priority: "low" }]) this.leads.capture(l, "u-amina");
    }
    if (!this.deals.pipelines.length) {
      this.deals.savePipeline({ id: "P1", name: "Enterprise", chances: { new: 500, qualified: 2500, proposal: 6000 }, exit: { new: ["Pain confirmed", "Budget owner named"], qualified: ["Decision process mapped", "Technical win"], proposal: ["Legal review done"] },
        playbook: { new: ["Discovery call", "Map the committee"], qualified: ["Run the demo", "Agree the mutual plan"], proposal: ["Send the quote", "Negotiate terms"] } }, owner);
    }
    if (!this.deals.deals.length) {
      const acc = crm.liveAccounts().find((a) => !a.parent)!, cs = crm.contactsAt(acc.id);
      this.deals.open({ name: `${acc.name} rollout`, account: acc.id, pipeline: "P1", amount: 48000000, currency: this.c.currency(), close: this.c.today.slice(0, 4) + "-12-31", owner: "u-amina" }, owner);
      this.deals.addMember(1, "u-jean", "manager", owner);
      if (cs[0]) this.deals.setStakeholder(1, { contact: cs[0].id, role: "economic_buyer", influence: 3, stance: "neutral", reports_to: null }, owner);
      this.deals.answer(1, "Pain confirmed", "u-amina");
      this.deals.addPlanStep(1, { side: "seller", text: "Send the security pack", due: this.c.today }, "u-amina");
      this.deals.addCompetitor(1, "Northwind Systems", "u-amina");
    }
    this.sampleOn = true;
  }

  // ---- files from the same records the page shows ----------------------------------------------------------------------------
  docFor(page: string): OutDoc {
    const root = typeof document !== "undefined" ? document.documentElement : null;
    const sections = page === "crm_leads"
      ? [{ heading: this.t("pl_leads"), table: { head: [this.t("pl_col_lead"), this.t("crl_f_name"), this.t("crl_f_account"), this.t("crl_f_country"), this.t("gl_f_owner"), this.t("of_col_state")],
          rows: this.leads.leads.map((l) => [l.id, l.name, l.company, l.country, l.owner ? this.name(l.owner) : "", this.t(`ld_st_${l.state}`)]) } }]
      : [{ heading: this.t("pl_deals"), table: { head: [this.t("pl_f_deal"), this.t("crl_f_account"), this.t("of_col_stage"), this.t("acl_f_amount_plain"), this.t("pl_f_close")],
          rows: this.deals.visible(this.who).map((d) => [`${d.name} (${d.id})`, this.crm().account(d.account)?.name ?? "", this.t(`of_stage_${d.stage}`), majorText(d.amount, d.currency), d.close]) } }];
    return { title: this.t(`of_page_${page}`), about: [this.t("of_out_made", { date: this.c.today })], sections, lang: root?.lang || "en", dir: root?.dir === "rtl" ? "rtl" : "ltr", file: `${this.t(`of_page_${page}`)} ${this.c.today}` };
  }

  // ---- acting ----------------------------------------------------------------------------------------------------------------
  private saveLeads(): void {
    const g = this.grid("gl"), rows = g.filled(), keep: Record<string, string>[] = [], why: string[] = [];
    if (!rows.length) { this.note = { ok: false, text: this.t("ld_why_name") }; return; }
    let good = 0;
    for (const r of rows) {
      const src = r["source"] ?? "", input = { name: r["name"] ?? "", company: r["company"] ?? "", email: r["email"] ?? "", phone: r["phone"] ?? "", country: r["country"] ?? "", language: r["language"] ?? "",
        product: r["product"] ?? "", source: src, priority: r["priority"] || "normal", ...(src === "partner" ? { partner: r["campaign"] ?? "" } : { campaign: r["campaign"] ?? "" }), consents: r["consent"] ? [r["consent"]] : [] };
      const res = this.leads.capture(input, this.who);
      if (res.ok) good++; else { keep.push(r); why.push(res.why ?? "crl_why_missing"); }
    }
    g.rows = keep; if (!keep.length) g.reset(2); this.glWhy = why;
    this.note = why.length ? { ok: false, text: `${good ? `${this.t("crl_added", { n: good })} ` : ""}${this.t("crl_rows_to_fix", { n: why.length })}` } : { ok: true, text: this.t("crl_added", { n: good }) };
  }
  private openDeal(): void {
    const cur = (this.f["d_currency"] ?? "").trim().toUpperCase() || this.c.currency(), amount = parseAmount(this.f["d_amount"] ?? "", digitsOf(cur));
    const accounts = this.crm().liveAccounts(), pipes = this.deals.pipelines;
    const r = this.deals.open({ name: this.f["d_name"] ?? "", account: this.f["d_account"] ?? accounts[0]?.id ?? "", pipeline: this.f["d_pipeline"] ?? pipes[0]?.id ?? "", amount: amount ?? -1, currency: cur, close: (this.f["d_close"] ?? "").trim(), owner: this.who }, this.who);
    this.why(r, "pl_deal_opened");
    if (r.ok) { for (const k of ["d_name", "d_amount", "d_close"]) delete this.f[k]; this.dealOpen = Number(r.id); }
  }
  private savePipe(): void {
    const bp = (s: string): number | undefined => { const v = parseAmount(s, 2); return v === null ? undefined : v; };
    const chances: Record<string, number> = {}, exit: Record<string, string[]> = {}, playbook: Record<string, string[]> = {};
    for (const s of OPEN_STAGES) {
      const c = (this.f[`p_chance_${s}`] ?? "").trim(); if (c) { const v = bp(c); chances[s] = v ?? -1; }
      exit[s] = (this.f[`p_exit_${s}`] ?? "").split("\n"); playbook[s] = (this.f[`p_book_${s}`] ?? "").split("\n");
    }
    const id = `P${this.deals.pipelines.length + 1}`, r = this.deals.savePipeline({ id, name: this.f["p_name"] ?? "", chances, exit, playbook }, this.who);
    this.why(r, "acl_ok_kept");
    if (r.ok) for (const k of Object.keys(this.f)) if (k.startsWith("p_")) delete this.f[k];
  }
  /** Handles "of:pl:..." acts; returns false for anything else. */
  act(a: string): boolean {
    if (!a.startsWith("of:pl:")) return false;
    const [, , k = "", v = "", w = ""] = a.split(":"), n = this.dealOpen, who = this.who;
    if (k !== "grid") this.note = null;
    if (k === "sample") { this.loadSample(); this.jump = "crm_leads"; }
    else if (k === "go") this.jump = v;
    else if (k === "grid") { const g = this.grid(v === "gm" ? "gm" : v === "gr" ? "gr" : "gl"), added = g.act(a.split(":").slice(3).join(":")); if (added > 0) this.note = { ok: true, text: this.t("of_grid_added", { n: added }) }; }
    else if (k === "saveleads") this.saveLeads();
    else if (k === "saverouting") this.saveRouting();
    else if (k === "simulate") {
      const sc = (this.f["sim_country"] ?? "").trim(), sl = (this.f["sim_lang"] ?? "").trim(), sp = (this.f["sim_product"] ?? "").trim();
      const bad = !/^[A-Za-z]{2}$/.test(sc) ? "crl_why_country" : !sl ? "ld_why_language" : !sp ? "pl_why_product" : null;
      if (bad) { this.sim = null; this.note = { ok: false, text: this.t(bad), how: this.t("pl_try_how") }; return true; }
      const p = this.leads.simulate({ country: sc, language: sl, product: sp });
      this.sim = p.fallback ? this.t(p.rule ? "pl_sim_nobody" : "pl_sim_no_rule", { who: this.name(p.person) }) : this.t("pl_sim_to", { rule: this.leads.rules.find((r) => r.id === p.rule)?.name ?? "", who: this.name(p.person) });
    }
    else if (k === "answer") this.why(this.leads.answer(Number(v), who), "acl_ok_kept");
    else if (k === "convert") this.why(this.leads.convert(Number(v), who), "pl_converted");
    else if (k === "dq") this.why(this.leads.disqualify(Number(v), this.pick("dq", [[LEAD_DQ[0]!, ""]]), who), "acl_ok_kept");
    else if (k === "score") this.leads.score(Number(v));
    else if (k === "deal") this.dealOpen = this.deals.byId(v)?.n ?? 0;   // a deal opens by its address (LODEAL-)
    else if (k === "back") this.dealOpen = 0;
    else if (k === "opendeal") this.openDeal();
    else if (k === "savepipe") this.savePipe();
    else if (k === "ask") this.why(this.deals.answer(n, decodeURIComponent(a.split(":").slice(3).join(":")), who), "acl_ok_kept");
    else if (k === "move") this.why(this.deals.move(n, v, who), "acl_ok_kept");
    else if (k === "close") {
      const outcome = this.pick("c_outcome", [["won", ""]]), reasons = outcome === "won" ? WIN_REASONS : LOSS_REASONS, reason = reasons.includes(this.f["c_reason"] ?? "") ? this.f["c_reason"]! : reasons[0]!;
      this.why(this.deals.move(n, outcome, who, { reason, competitor: this.f["c_competitor"] ?? "", note: this.f["c_note"] ?? "" }), "acl_ok_kept");
    }
    else if (k === "member") {
      const d = this.deals.deal(n), free = this.personOpts().filter(([id]) => !d?.team.some((m) => m.who === id));
      this.why(this.deals.addMember(n, this.pick("t_who", free), this.pick("t_role", this.words("dl_tr_", DEAL_RULES.team_roles.filter((r) => r !== "owner"))), who), "acl_ok_kept"); delete this.f["t_who"];
    }
    else if (k === "stake") {
      const cs = this.crm().contactsAt(this.deals.deal(n)?.account ?? "");
      this.why(this.deals.setStakeholder(n, { contact: this.f["s_contact"] ?? cs[0]?.id ?? "", role: this.pick("s_role", this.words("dl_sr_", DEAL_RULES.stakeholder_roles)), influence: Number(this.f["s_influence"] ?? "3"),
        stance: this.pick("s_stance", this.words("dl_st_", DEAL_RULES.sentiment)), reports_to: this.f["s_reports"] || null }, who), "acl_ok_kept");
    }
    else if (k === "addstep") { const r = this.deals.addPlanStep(n, { side: this.pick("ps_side", this.words("dl_side_", DEAL_RULES.plan_sides)), text: this.f["ps_text"] ?? "", due: (this.f["ps_due"] ?? "").trim() }, who); this.why(r, "acl_ok_kept"); if (r.ok) { delete this.f["ps_text"]; delete this.f["ps_due"]; } }
    else if (k === "stepdone") this.why(this.deals.stepDone(n, Number(v), who), "acl_ok_kept");
    else if (k === "attach") { const r = this.deals.attach(n, this.f["doc"] ?? "", who); this.why(r, "acl_ok_kept"); if (r.ok) delete this.f["doc"]; }
    else if (k === "setclose") { const r = this.deals.setClose(n, (this.f["nc_date"] ?? "").trim(), who, this.f["nc_reason"] ?? ""); this.why(r, "acl_ok_kept"); if (r.ok) delete this.f["nc_date"]; }
    else if (k === "addcomp") { const r = this.deals.addCompetitor(n, this.f["co"] ?? "", who); this.why(r, "acl_ok_kept"); if (r.ok) delete this.f["co"]; }
    else if (k === "out") { const kind = w as OutputKind; if ((OUTPUT_KINDS as readonly string[]).includes(kind)) deliverOutput(this.docFor(v), kind); }
    return true;
  }
  /** Typing in a lead or deal field; returns true when it was one. */
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:pl:")) return false;
    const rest = key.slice("of:pl:".length);
    if (rest === "who") { if (ACC_PEOPLE.some((p) => p.id === value)) { this.who = value; this.dealOpen = this.dealOpen && this.deals.deal(this.dealOpen) && this.deals.maySee(value, this.deals.deal(this.dealOpen)!) ? this.dealOpen : 0; } return true; }
    if (rest.startsWith("grid:")) { const id = rest.slice(5, 7) as "gl" | "gm" | "gr"; this.grid(id).input(rest.slice(5), value); return true; }
    if (rest.startsWith("f:")) this.f[rest.slice(2)] = value;
    return true;
  }
}
const C_MOVES = (CRM as unknown as { pipelines: { moves: Record<string, string[]> } }).pipelines.moves;
