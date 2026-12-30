/** LynkProj's project portfolio on screen (enterprise step 6c; catalog/portfolio.v1.json; Johnny's PRJ-01): the portfolio with its
 *  roll-up and each project's health and reasons, the plan (work breakdown, tasks, links, the schedule and critical path), shared
 *  people with their overloads, the money (budgets with versions approved by a second person, commitments, costs and time waiting
 *  for approval, progress and earned value) and billing by time and materials, fixed price, milestone and percentage of completion.
 *  Pages are drawn only here from LynkProj's portfolio engine (ts/src/portlive.ts), which works on its own with its own people;
 *  LynkInv is a door the host may hand in. A team member never sees rates or margins. Words live in web/work (prefix po_). The host
 *  binds data-act (wk:po:...) and data-in (wk:po:...). */
import type { PlaceBook } from "./placebook.js";
import { WorkMap } from "./workmap.js";
import { LivePortfolio, PfList, PfCalendar } from "./portlive.js";
import type { BillKind, EacMethod, Method, PfRes, PfRole, PfInvoicer, Project } from "./portlive.js";
import { PORTFOLIO } from "./portfolio.generated.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface PortCtx { t: Tf; money: (minor: number) => string; icon: (id: string) => string; today: string; invoicer?: () => PfInvoicer | null; /** The place book every office page shares. */ places?: PlaceBook }
export const PORT_PAGES = ["pj_portfolio", "pj_plan", "pj_resources", "pj_money", "pj_billing"] as const;
/** One engine, many doors: the same portfolio shown read-only in LynkAcc (money), LynkCRM (customers), LynkInv (bills) and LynkHR (people). */
export const PORT_DOORS = ["acc_projects", "crm_projects", "iv_projects", "hr_projects"] as const;
const poEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Basis points as a percentage with two decimals, from whole numbers only (12345 as 123.45). */
const poBp = (n: number): string => `${n < 0 ? "-" : ""}${Math.floor(Math.abs(n) / 100)}.${String(Math.abs(n) % 100).padStart(2, "0")}`;
/** Basis points shown as a ratio (11527 as 1.15) for CPI, SPI and TCPI, and as a percentage elsewhere. */
const poRatio = (n: number | null): string => { if (n === null) return "–"; const h = Math.round(n / 100); return `${h < 0 ? "-" : ""}${Math.floor(Math.abs(h) / 100)}.${String(Math.abs(h) % 100).padStart(2, "0")}`; };
const poPct = (n: number | null): string => (n === null ? "–" : `${poBp(n)}%`);
export const PO_PEOPLE: [string, string, PfRole][] = [["po-own", "Satya", "owner"], ["po-pfm", "Johnny", "portfolio_manager"], ["po-pm", "Priya", "project_manager"], ["po-pm2", "Lee", "project_manager"],
  ["po-fin", "Femi", "finance"], ["po-res", "Rosa", "resource_manager"], ["po-ana", "Ana", "team_member"], ["po-ben", "Ben", "team_member"]];

export class PortView {
  note: { ok: boolean; text: string } | null = null; f: Record<string, string> = {}; sampleOn = false; who = "po-own"; pick = ""; status: string; statusTyped: string | null = null;
  P: LivePortfolio;
  wg = new DataGrid("pow", [], 0); tg = new DataGrid("pot", [], 0); bg = new DataGrid("pob", [], 0); mg = new DataGrid("pom", [], 0); qg = new DataGrid("poq", [], 0); open = "";
  /** Where each project's site is and how far it reaches, on LynkMap. */
  readonly sites: WorkMap;
  constructor(private c: PortCtx) { this.status = c.today; this.P = this.fresh(c.today); this.sites = new WorkMap({ t: c.t, ns: "wk:po", slot: "poMap", ...(c.places ? { places: c.places } : {}), kind: "pj", now: () => Math.floor(Date.now() / 1000), refs: () => this.P.projects.map((p) => ({ id: p.id, name: `${p.code} · ${p.name}`, n: 1, note: this.t(`po_st_${p.state}`) })) }); }
  private fresh(base: string): LivePortfolio { const people = new PfList(); people.list = PO_PEOPLE.map(([id, name]) => ({ id, name })); return new LivePortfolio({ today: this.c.today, people, base }); }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private m(n: number): string { return poEsc(this.c.money(n)); }
  private get money(): boolean { return this.P.seesMoney(this.who); }
  private get proj(): Project | undefined { return this.P.project(this.pick) ?? this.P.projects[0]; }
  name(p: string): string { return this.P.people.name(p); }
  /** Everybody with a role here: the business's own people, or the sample's. */
  folk(): [string, string, PfRole][] { return [...this.P.roles].map(([id, r]) => [id, this.P.people.name(id), r] as [string, string, PfRole]); }
  leads(): [string, string][] { return this.folk().filter((x) => x[2] === "project_manager" || (!this.sampleOn && x[2] === "owner")).map(([id, nm]) => [id, nm]); }
  /** The business's own first project: the person who starts is the owner, and one part of the work is there to begin with. */
  begin(project: string): PfRes {
    if (!project.trim()) return { ok: false, why: "name" };
    const P = this.fresh(this.c.today), list = (P.people as PfList).list; list.length = 0; list.push({ id: "po-own", name: this.t("po_role_owner") });
    P.setRole("po-own", "owner", "po-own"); P.addPortfolio(this.t("wk_page_pj_projects"), "po-own", "po-own");
    P.addResource({ name: this.t("po_role_owner"), kind: "person", capacity: 480, costRate: 0, billRate: 0, person: "po-own" }, "po-own");
    this.P = P; this.sampleOn = false; this.who = "po-own"; return this.plain(project, this.c.today, "po-own");
  }
  /** A project with its name and first day only: its code is the next free one and it has one part of the work. */
  plain(name: string, start: string, pm: string): PfRes {
    if (!name.trim()) return { ok: false, why: "name" };
    let n = this.P.projects.length + 1; while (this.P.project(`P-${String(n).padStart(2, "0")}`)) n++;
    const r = this.P.addProject({ code: `P-${String(n).padStart(2, "0")}`, name, portfolio: this.P.portfolios[0]!.id, pm, start }, this.who);
    if (r.ok) { this.P.addWbs(r.id!, "1", name.trim(), "percent", this.P.mayPlan(r.id!, this.who) ? this.who : pm); this.pick = r.id!; } return r;
  }
  /** Somebody joins the projects, with what they may do. */
  addPerson(name: string, role: PfRole): PfRes {
    const x = name.trim(); if (!x) return { ok: false, why: "name" }; const list = (this.P.people as PfList).list, id = `po-u${list.length + 1}`;
    if (list.some((y) => y.name.toLowerCase() === x.toLowerCase())) return { ok: false, why: "prp_name_already_used_here" };
    const r = this.P.setRole(id, role, this.who); if (!r.ok) return r; list.push({ id, name: x }); this.P.addResource({ name: x, kind: "person", capacity: 480, costRate: 0, billRate: 0, person: id }, this.who); return { ok: true, id };
  }

  // ---- parts -----------------------------------------------------------------------------------------------------------------
  private top(page: string): string {
    const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
    const who = this.folk().map(([id, nm, r]) => [id, `${nm} · ${this.t(`po_role_${r}`)}`] as [string, string]);
    const projs = this.P.projects.map((p) => [p.id, `${p.code} · ${p.name}`] as [string, string]);
    return `<h1>${poEsc(this.t(`wk_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${poEsc(this.t("po_sample_on"))}</span></p>` : ""}
      <p class="note">${poEsc(this.t(`po_rule_${page}`))}</p>
      <div class="acl-form">${this.choose("poWho", "who", "wf_working_as", who, this.who)}${page !== "pj_portfolio" && page !== "pj_resources" && projs.length ? this.choose("poPick", "pick", "po_f_project", projs, this.proj?.id ?? "") : ""}
      ${page === "pj_portfolio" || page === "pj_money" ? `<label class="of-field" for="poStatus"><span>${poEsc(this.t("po_f_status"))}</span><input id="poStatus" data-in="wk:po:status" inputmode="numeric" autocomplete="off" value="${poEsc(this.statusTyped ?? this.status)}" placeholder="${poEsc(this.t("of_grid_eg", { x: this.t("of_hint_date") }))}"></label>` : ""}</div>${n}`;
  }
  private choose(id: string, key: string, label: string, opts: readonly [string, string][], v: string): string {
    return `<label class="of-field" for="${id}"><span>${poEsc(this.t(label))}</span><select id="${id}" data-in="wk:po:${key}">${opts.map(([a, b]) => `<option value="${poEsc(a)}"${a === v ? " selected" : ""}>${poEsc(b)}</option>`).join("")}</select></label>`;
  }
  private btn(act: string, word: string, cls = "secondary", vars?: Record<string, string | number>): string { return `<button class="${cls}" data-act="wk:po:${poEsc(act)}">${poEsc(this.t(word, vars))}</button>`; }
  private field(id: string, key: string, label: string, hint: string, mode = "text"): string {
    return `<label class="of-field" for="${id}"><span>${poEsc(this.t(label))}</span><input id="${id}" data-in="wk:po:f:${key}" inputmode="${mode}" autocomplete="off" value="${poEsc(this.f[key] ?? "")}" placeholder="${poEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
  }
  private select(id: string, key: string, label: string, opts: readonly [string, string][]): string {
    const v = this.f[key] ?? opts[0]?.[0] ?? "";
    return `<label class="of-field" for="${id}"><span>${poEsc(this.t(label))}</span><select id="${id}" data-in="wk:po:f:${key}">${opts.map(([a, b]) => `<option value="${poEsc(a)}"${a === v ? " selected" : ""}>${poEsc(b)}</option>`).join("")}</select></label>`;
  }
  private table(head: string[], rows: string[][], num: number[] = []): string {
    const h = head.map((x) => this.t(x));
    const wide = head.length > 4 ? " acl-wide" : "";   // the shared rule: a table with many columns turns into cards below 760 px of its own space
    return `<div class="dg-wrap acl-wrap${wide}"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${poEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${poEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private acts(list: string[]): string { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
  private why(word: string): string { return `<span class="of-why">${poEsc(this.t(word))}</span>`; }
  private section(title: string, body: string, rule?: string): string { return `<section class="of-form"><h2>${poEsc(this.t(title))}</h2>${rule ? `<p class="note">${poEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private none(): string { return `<p class="note">${poEsc(this.t("wf_none"))}</p>`; }
  private said(r: { ok: boolean; why?: string }, okWord: string, vars: Record<string, string | number> = {}): boolean { this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(r.why?.includes("_why_") ? r.why : `po_why_${r.why ?? "state"}`) }; return r.ok; }
  private amount(key: string): number { return parseAmount((this.f[key] ?? "").trim(), 2) ?? -1; }
  private hidden(): string { return `<p class="note">${this.c.icon("ui-info")} ${poEsc(this.t("po_money_hidden"))}</p>`; }
  private empty(page: string): string {
    return `${this.top(page)}<div class="of-empty"><p>${poEsc(this.t("po_empty"))}</p><p class="note">${poEsc(this.t("po_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>`;
  }
  private leafOpts(): [string, string][] { const p = this.proj; return p ? this.P.leaves(p.id).map((e) => [e.code, `${e.code} · ${e.name}`] as [string, string]) : []; }

  draw(page: string): string {
    if (!this.P.projects.length) return this.empty(page);
    switch (page) {
      case "pj_portfolio": return this.portfolioPage();
      case "pj_plan": return this.planPage();
      case "pj_resources": return this.resourcesPage();
      case "pj_money": return this.moneyPage();
      case "pj_billing": return this.billingPage();
      default: return "";
    }
  }

  // ---- the portfolio (PRJ-001) -----------------------------------------------------------------------------------------------
  private healthCell(id: string): string {
    const h = this.P.health(id, this.status);
    const reasons = h.reasons.map((r) => this.t(`po_h_${r.key}`, { n: r.key === "cpi" || r.key === "spi" ? poRatio(Number(r.value)) : r.key === "budget_used" ? poPct(Number(r.value)) : String(r.value ?? "") })).join(" · ");
    return `<strong>${poEsc(this.t(`po_rag_${h.rag}`))}</strong><br><span class="note">${poEsc(reasons)}</span>`;
  }
  private portfolioPage(): string {
    const P = this.P, r = P.rollup(null, this.status), money = this.money, f = (k: string): string => this.f[k] ?? "";
    const figs = money ? this.table(["po_col_measure", "po_col_value"], [
      [poEsc(this.t("po_m_bac")), this.m(r.bac)], [poEsc(this.t("po_m_pv")), this.m(r.pv)], [poEsc(this.t("po_m_ev")), this.m(r.ev)], [poEsc(this.t("po_m_ac")), this.m(r.ac)],
      [poEsc(this.t("po_m_cpi")), poEsc(poRatio(r.cpi))], [poEsc(this.t("po_m_spi")), poEsc(poRatio(r.spi))], [poEsc(this.t("po_m_eac")), this.m(r.eac)], [poEsc(this.t("po_m_committed")), this.m(r.committed)],
      [poEsc(this.t("po_m_margin")), r.margin === null ? "–" : `${this.m(r.margin)} (${poEsc(poPct(r.marginBp))})`]], [1]) : this.hidden();
    const counts = `<p>${poEsc(this.t("po_counts", { n: r.projects, red: r.red, amber: r.amber, green: r.green }))}</p>`;
    const rows = P.projects.map((p) => {
      const ev = P.ev(p.id, this.status), next = (PORTFOLIO.moves[p.state] as readonly string[]).filter((s) => s === "approved" || s === "active");   // closing, holding and cancelling are never one tap
      const a = next.map((s) => this.btn(`move:${p.id}:${s}`, `po_go_${s}`, s === "approved" ? "primary" : "secondary"));
      const about = `${this.name(p.pm)} · ${this.t(p.capital ? "po_capital" : p.billing ? `po_b_${p.billing}` : "po_internal")}`;
      return [`<strong>${poEsc(p.code)}</strong> ${poEsc(p.name)}<br><span class="note">${poEsc(about)}</span>`, poEsc(this.t(`po_st_${p.state}`)),
        ...(money ? [poEsc(poRatio(ev.cpi)), poEsc(poRatio(ev.spi)), this.m(ev.eac)] : []), this.healthCell(p.id), this.acts(a)];
    });
    const head = ["po_col_project", "wf_col_state", ...(money ? ["po_m_cpi", "po_m_spi", "po_m_eac"] : []), "po_col_health", "of_col_action"];
    const kinds: [string, string][] = [["", this.t("po_internal")], ...PORTFOLIO.billing.kinds.map((k) => [k, this.t(`po_b_${k}`)] as [string, string]), ["capital", this.t("po_capital")]];
    const pms = this.leads();
    const form = this.section("po_add_project", `<div class="acl-form">${this.field("poPc", "pc", "po_f_code", "po_hint_code")}${this.field("poPn", "pn", "wf_f_name", "po_hint_name")}${this.select("poPm", "ppm", "po_col_pm", pms)}
      ${this.field("poPs", "ps", "po_f_start", "of_hint_date", "numeric")}${this.select("poPk", "pk", "po_col_billing", kinds)}${this.field("poPv", "pv", "po_f_contract", "po_hint_amount", "decimal")}${this.field("poCu", "pcu", "po_f_customer", "po_hint_customer")}</div>
      <div class="acl-acts">${this.btn("project", "po_add_project", "primary")}</div>`, "po_add_rule");
    // closing, holding and cancelling: chosen on purpose, with a reason
    const later = P.projects.filter((p) => (PORTFOLIO.moves[p.state] as readonly string[]).some((s) => s !== "approved")), cp = later.find((p) => p.id === f("cp")) ?? later[0];
    const change = cp ? this.section("pt_change_state", `<div class="acl-form">${this.select("poCp", "cp", "po_f_project", later.map((p) => [p.id, `${p.code} · ${p.name}`] as [string, string]))}
      ${this.select("poCs2", "cst", "wf_col_state", (["on_hold", "active", "closed", "cancelled"] as const).map((s) => [s, this.t(`po_st_${s}`)] as [string, string]))}${this.field("poCr", "cr", "wf_f_reason", "wf_hint_reason")}</div>
      <div class="acl-acts">${this.btn("state", "acl_save", "primary")}</div>`) : "";
    return `${this.top("pj_portfolio")}${this.section("po_rollup", counts + figs)}${this.section("po_projects", this.table(head, rows, money ? [2, 3, 4] : []))}${this.sites.html()}${change}${form}`;
  }

  // ---- the plan: work breakdown, tasks, links, schedule (PRJ-001) ------------------------------------------------------------
  private wbsGrid(): DataGrid {
    const cols: GridCol[] = [{ key: "code", label: "po_f_wbs", kind: "text", hint: "po_hint_wbs" }, { key: "name", label: "wf_f_name", kind: "text", hint: "po_hint_wbs_name" },
      { key: "method", label: "po_f_method", kind: "choice", options: PORTFOLIO.progress.methods.map((m) => [m, this.t(`po_p_${m}`)] as [string, string]) }];
    const g = new DataGrid("pow", cols, 0, { method: "percent" }); g.rows = this.wg.rows.length ? this.wg.rows : [{ code: "", name: "", method: "percent" }]; this.wg = g; return g;
  }
  private taskGrid(): DataGrid {
    const cols: GridCol[] = [{ key: "wbs", label: "po_f_wbs", kind: "choice", options: this.leafOpts() }, { key: "name", label: "wf_f_name", kind: "text", hint: "po_hint_task" }, { key: "days", label: "po_f_days", kind: "amount", hint: "po_hint_days" }];
    const g = new DataGrid("pot", cols, 0, { wbs: this.leafOpts()[0]?.[0] ?? "" }); g.rows = this.tg.rows.length ? this.tg.rows : [{ wbs: this.leafOpts()[0]?.[0] ?? "", name: "", days: "" }]; this.tg = g; return g;
  }
  private planPage(): string {
    const P = this.P, p = this.proj!; const s = P.schedule();
    const wbs = P.wbs.filter((e) => e.project === p.id).map((e) => [`<span dir="ltr">${poEsc(e.code)}</span>`, poEsc(e.name), poEsc(this.t(`po_p_${e.method}`)), poEsc(this.t(e.closed ? "po_closed" : P.isLeaf(p.id, e.code) ? "po_leaf" : "po_parent"))]);
    const tasks = P.tasks.filter((t) => t.project === p.id).sort((a, b) => s.get(a.id)!.es - s.get(b.id)!.es).map((t) => {
      const x = s.get(t.id)!, waits = t.links.map((l) => `${P.task(l.from)?.name ?? ""} (${this.t(`po_l_${l.kind}`)}${l.lag ? `, ${l.lag > 0 ? "+" : ""}${l.lag}` : ""})`).join("; ");
      return [poEsc(t.name), `<span dir="ltr">${poEsc(t.wbs)}</span>`, poEsc(String(t.days)), poEsc(P.startDay(t.id)), poEsc(P.finishDay(t.id)), poEsc(String(x.float)), poEsc(this.t(x.critical ? "wf_yes" : "wf_no")), poEsc(waits || "–"),
        this.acts(t.done ? [poEsc(this.t("po_done"))] : [this.btn(`done:${t.id}`, "po_mark_done", "link")])];
    });
    const topts = P.tasks.map((t) => [t.id, `${P.project(t.project)?.code ?? ""} · ${t.name}`] as [string, string]);
    const mine = topts.filter(([id]) => P.task(id)?.project === p.id);
    const link = mine.length > 1 || (mine.length && topts.length > 1) ? this.section("po_add_link", `<div class="acl-form">${this.select("poLt", "lt", "po_f_task", mine)}${this.select("poLf", "lf", "po_f_waits_on", topts)}
      ${this.select("poLk", "lk", "po_f_link", PORTFOLIO.links.kinds.map((k) => [k, this.t(`po_l_${k}`)] as [string, string]))}${this.field("poLl", "ll", "po_f_lag", "po_hint_lag", "numeric")}</div>
      <div class="acl-acts">${this.btn("link", "po_add_link", "primary")}</div>`, "po_link_rule") : "";
    const linked = mine.flatMap(([id, label]) => P.task(id)!.links.map((l) => [poEsc(label), poEsc(P.task(l.from)?.name ?? ""), poEsc(this.t(`po_l_${l.kind}`)), this.acts([this.btn(`unlink:${id}:${l.from}`, "gl_remove", "link")])]));
    const change = mine.length ? this.section("po_change_task", `<div class="acl-form">${this.select("poDt", "dt", "po_f_task", mine)}${this.field("poDd", "dd", "po_f_days", "po_hint_days", "numeric")}</div><div class="acl-acts">${this.btn("days", "acl_save", "primary")}</div>
      ${linked.length ? this.table(["po_f_task", "po_f_waits_on", "po_f_link", "of_col_action"], linked) : ""}`) : "";
    const finish = P.projectFinish(p.id);
    return `${this.top("pj_plan")}${finish ? `<p>${poEsc(this.t("po_finish", { day: finish, n: P.critical(p.id).length }))}</p>` : ""}
      ${this.section("po_wbs", (wbs.length ? this.table(["po_f_wbs", "wf_f_name", "po_f_method", "po_col_level"], wbs) : this.none()) + `<h3>${poEsc(this.t("po_add_wbs"))}</h3>${this.wbsGrid().html(this.c.t, poEsc, "wk:po:grid")}<div class="acl-acts">${this.btn("wbs", "po_add_wbs", "primary")}</div>`, "po_wbs_rule")}
      ${this.section("po_tasks", (tasks.length ? this.table(["po_f_task", "po_f_wbs", "po_f_days", "po_col_start", "po_col_finish", "po_col_float", "po_col_critical", "po_f_waits_on", "of_col_action"], tasks, [2, 5]) : this.none())
        + (this.leafOpts().length ? `<h3>${poEsc(this.t("po_add_tasks"))}</h3>${this.taskGrid().html(this.c.t, poEsc, "wk:po:grid")}<div class="acl-acts">${this.btn("tasks", "po_add_tasks", "primary")}</div>` : ""), "po_calendar_rule")}${change}${link}`;
  }

  // ---- shared people and overloads ---------------------------------------------------------------------------------------------
  private resourcesPage(): string {
    const P = this.P, money = this.money; this.f["hol"] ??= [...P.cal.holidays].sort().join(", ");   // the whole list, so saving one day never drops the others
    const res = P.resources.map((r) => [poEsc(r.name), poEsc(this.t(`po_r_${r.kind}`)), poEsc(this.t("po_minutes_day", { n: r.capacity })), ...(money ? [this.m(r.costRate), this.m(r.billRate)] : []),
      poEsc(String(P.tasks.filter((t) => t.assign.some((a) => a.resource === r.id)).length))]);
    const over = P.overloads().map((o) => [poEsc(P.resource(o.resource)?.name ?? ""), poEsc(o.day), poEsc(this.t("po_minutes_day", { n: o.minutes })), poEsc(this.t("po_minutes_day", { n: o.capacity })), poEsc(o.projects.map((x) => P.project(x)?.code ?? "").join(", "))]);
    const topts = P.tasks.map((t) => [t.id, `${P.project(t.project)?.code ?? ""} · ${t.name}`] as [string, string]), ropts = P.resources.map((r) => [r.id, r.name] as [string, string]);
    const assign = topts.length && ropts.length ? this.section("po_assign", `<div class="acl-form">${this.select("poAt", "at", "po_f_task", topts)}${this.select("poAr", "ar", "po_col_resource", ropts)}${this.field("poAm", "am", "po_f_minutes", "po_hint_minutes", "numeric")}</div>
      <div class="acl-acts">${this.btn("assign", "po_assign", "primary")}</div>`, "po_assign_rule") : "";
    const add = this.section("po_add_resource", `<div class="acl-form">${this.field("poRn", "rn", "wf_f_name", "po_hint_resource")}${this.select("poRk", "rk", "wf_f_kind", PORTFOLIO.resources.kinds.map((k) => [k, this.t(`po_r_${k}`)] as [string, string]))}
      ${this.field("poRc", "rc", "po_f_capacity", "po_hint_minutes", "numeric")}${money ? this.field("poRcr", "rcr", "po_f_cost_rate", "po_hint_rate", "decimal") + this.field("poRbr", "rbr", "po_f_bill_rate", "po_hint_rate", "decimal") : ""}</div>
      <div class="acl-acts">${this.btn("resource", "po_add_resource", "primary")}</div>`);
    return `${this.top("pj_resources")}${this.section("po_resources", res.length ? this.table(["wf_f_name", "wf_f_kind", "po_f_capacity", ...(money ? ["po_f_cost_rate", "po_f_bill_rate"] : []), "po_col_tasks"], res, money ? [3, 4, 5] : [3]) : this.none())}
      ${this.section("po_overloads", over.length ? this.table(["po_col_resource", "po_col_day", "po_col_assigned", "po_f_capacity", "po_col_projects"], over) : `<p class="note">${poEsc(this.t("po_no_overloads"))}</p>`, "po_overload_rule")}${assign}${this.section("wf_f_holidays", `<div class="acl-form">${this.field("poHol", "hol", "wf_f_holidays", "wf_hint_holidays")}</div><div class="acl-acts">${this.btn("holidays", "acl_save", "primary")}</div>`, "po_calendar_rule")}${add}`;
  }

  // ---- money: budgets, commitments, costs, progress, earned value (PRJ-002) ----------------------------------------------------
  private budgetGrid(): DataGrid {
    const cols: GridCol[] = [{ key: "wbs", label: "po_f_wbs", kind: "choice", options: this.leafOpts() }, { key: "kind", label: "wf_f_kind", kind: "choice", options: PORTFOLIO.budgets.kinds.map((k) => [k, this.t(`po_k_${k}`)] as [string, string]) },
      { key: "amount", label: "po_f_amount", kind: "amount", hint: "po_hint_amount" }];
    const g = new DataGrid("pob", cols, 0, { wbs: this.leafOpts()[0]?.[0] ?? "", kind: "labour" }); g.rows = this.bg.rows.length ? this.bg.rows : [{ wbs: this.leafOpts()[0]?.[0] ?? "", kind: "labour", amount: "" }]; this.bg = g; return g;
  }
  private moneyPage(): string {
    if (!this.money) return `${this.top("pj_money")}${this.hidden()}`;
    const P = this.P, p = this.proj!, f = P.ev(p.id, this.status), who = this.who;
    const ev = this.table(["po_col_measure", "po_col_value"], [["po_m_bac", this.m(f.bac)], ["po_m_pv", this.m(f.pv)], ["po_m_ev", this.m(f.ev)], ["po_m_ac", this.m(f.ac)], ["po_m_cv", this.m(f.cv)], ["po_m_sv", this.m(f.sv)],
      ["po_m_cpi", poEsc(poRatio(f.cpi))], ["po_m_spi", poEsc(poRatio(f.spi))], ["po_m_eac", `${this.m(f.eac)} <span class="note">(${poEsc(this.t(`po_e_${p.eac}`))})</span>`], ["po_m_etc", this.m(f.etc)], ["po_m_vac", this.m(f.vac)],
      ["po_m_tcpi", poEsc(poRatio(f.tcpi))], ["po_m_committed", this.m(f.committed)], ["po_m_margin", f.margin === null ? "–" : `${this.m(f.margin)} (${poEsc(poPct(f.marginBp))})`]].map(([k, v]) => [poEsc(this.t(k!)), v!]), [1]);
    const eacPick = `<div class="acl-form">${this.select("poEm", "em", "po_f_eac", PORTFOLIO.earned_value.eac_methods.map((m) => [m, this.t(`po_e_${m}`)] as [string, string]))}${this.field("poEtc", "etc", "po_m_etc", "po_hint_amount", "decimal")}</div>
      <div class="acl-acts">${this.btn("eac", "po_set_eac")}</div>`;
    const vs = P.versions(p.id).map((v) => [poEsc(String(v.n)), poEsc(this.t(`po_v_${v.kind}`)), this.m(v.lines.reduce((s, l) => s + l.amount, 0)), poEsc(v.reason || "–"), poEsc(this.name(v.by)),
      v.refusedBy ? `${poEsc(this.t("py_rs_refused"))}<br><span class="note">${poEsc(v.refusal ?? "")}</span>` : v.approvedBy ? poEsc(this.t("po_approved_by", { name: this.name(v.approvedBy) })) : this.acts(v.by === who ? [this.why("wf_why_own"), this.btn(`budgetno:${p.id}`, "py_withdraw", "link")] : [this.btn(`budgetyes:${p.id}`, "wf_approve", "primary"), this.btn(`budgetno:${p.id}`, "wf_reject", "link")])]);
    const budget = this.section("po_budgets", (vs.length ? this.table(["po_col_version", "wf_f_kind", "po_f_amount", "wf_f_reason", "po_col_by", "wf_col_state"], vs, [2]) : this.none()) + (this.open === "budgetno" ? this.refuseBox("nobudget") : "")
      + `<h3>${poEsc(this.t(P.baseline(p.id) ? "po_revise_budget" : "po_prepare_budget"))}</h3>${this.budgetGrid().html(this.c.t, poEsc, "wk:po:grid")}${P.baseline(p.id) ? this.field("poBr", "br", "wf_f_reason", "wf_hint_reason") : ""}
        <div class="acl-acts">${this.btn("budget", P.baseline(p.id) ? "po_revise_budget" : "po_prepare_budget", "primary")}</div>`, "po_budget_rule");
    const cms = P.commitments.filter((c) => c.project === p.id).map((c) => [poEsc(c.supplier), `<span dir="ltr">${poEsc(c.wbs)}</span>`, this.m(c.amount), this.m(c.billed), this.m(P.open(c))]);
    const commit = this.section("po_commitments", (cms.length ? this.table(["po_f_supplier", "po_f_wbs", "po_f_amount", "po_col_billed", "po_col_open"], cms, [2, 3, 4]) : this.none())
      + `<div class="acl-form">${this.select("poCw", "cw", "po_f_wbs", this.leafOpts())}${this.field("poCs", "cs", "po_f_supplier", "po_hint_supplier")}${this.field("poCa", "ca", "po_f_amount", "po_hint_amount", "decimal")}</div>
      <div class="acl-acts">${this.btn("commit", "po_add_commitment", "primary")}</div>`, "po_commit_rule");
    const waiting = P.waiting(p.id).map((a) => {
      const own = a.by === who || (a.resource !== null && P.resource(a.resource)?.person === who);
      return [poEsc(a.day), poEsc(this.t(`po_src_${a.source}`)), poEsc(a.text), a.source === "time" ? poEsc(this.t("po_minutes", { n: a.minutes })) : "–", this.m(a.amount), this.acts(own ? [this.why("wf_why_own"), this.btn(`actno:${a.id}`, "py_withdraw", "link")] : [this.btn(`actyes:${a.id}`, "wf_approve", "primary"), this.btn(`actno:${a.id}`, "wf_reject", "link")])];
    });
    const costs = this.section("po_costs", `<p>${poEsc(this.t("po_ac_line", { n: P.actuals.filter((a) => a.project === p.id && a.approvedBy).length }))}</p>`
      + (waiting.length ? this.table(["po_col_day", "po_col_source", "po_col_what", "po_col_time", "po_f_amount", "of_col_action"], waiting, [4]) : `<p class="note">${poEsc(this.t("po_none_waiting"))}</p>`) + (this.open.startsWith("actno:") ? this.refuseBox(`noact:${this.open.slice(6)}`) : "")
      + `<div class="acl-form">${this.select("poXw", "xw", "po_f_wbs", this.leafOpts())}${this.select("poXs", "xs", "po_col_source", (["expense", "supplier_bill", "material"] as const).map((s) => [s, this.t(`po_src_${s}`)] as [string, string]))}
        ${this.field("poXd", "xd", "po_col_day", "of_hint_date", "numeric")}${this.field("poXt", "xt", "po_col_what", "po_hint_cost")}${this.field("poXa", "xa", "po_f_amount", "po_hint_amount", "decimal")}
        ${this.select("poXb", "xb", "po_f_billable", [["no", this.t("wf_no")], ["yes", this.t("wf_yes")]])}${this.field("poXm", "xm", "po_f_markup", "po_hint_markup", "decimal")}
        ${P.commitments.some((c) => c.project === p.id) ? this.select("poXc", "xc", "po_f_commitment", [["", this.t("gl_none")], ...P.commitments.filter((c) => c.project === p.id).map((c) => [c.id, `${c.wbs} · ${c.supplier}`] as [string, string])]) : ""}</div>
      <div class="acl-acts">${this.btn("cost", "po_add_cost", "primary")}</div>`, "po_cost_rule");
    // each lowest part takes its progress the one way it is measured
    const leaves = P.leaves(p.id), by = (m: Method): [string, string][] => leaves.filter((e) => e.method === m).map((e) => [e.code, `${e.code} · ${e.name}`] as [string, string]);
    const prog = leaves.map((e) => {
      const mark = e.method === "zero_hundred" && !e.done ? [this.btn(`mark:${e.code}:done`, "po_mark_done", "link")] : e.method === "fifty_fifty" && !e.done ? [...(e.started ? [] : [this.btn(`mark:${e.code}:start`, "po_go_active", "link")]), this.btn(`mark:${e.code}:done`, "po_mark_done", "link")] : [];
      const w = e.method === "milestone_weights" ? e.weights.map((x, i) => `<br><span class="note">${poEsc(`${x.name} ${poPct(x.weightBp)}`)}${x.done ? ` · ${poEsc(this.t("po_done"))}` : ""}</span>${x.done ? "" : ` ${this.btn(`mark:${e.code}:w${i}`, "po_mark_done", "link")}`}`).join("") : "";
      return [`<span dir="ltr">${poEsc(e.code)}</span>`, `${poEsc(e.name)}${w}`, poEsc(this.t(`po_p_${e.method}`)), poEsc(poPct(P.progressBp(e))), this.m(P.bacOf(p.id, e.code)), this.acts(mark)];
    });
    const pct = by("percent"), uns = by("units"), wts = by("milestone_weights");
    const progress = this.section("po_progress", (prog.length ? this.table(["po_f_wbs", "wf_f_name", "po_f_method", "po_col_progress", "po_m_bac", "of_col_action"], prog, [3, 4]) : this.none())
      + (pct.length ? `<div class="acl-form">${this.select("poGw", "gw", "po_f_wbs", pct)}${this.field("poGv", "gv", "po_f_progress", "po_hint_progress", "decimal")}</div><div class="acl-acts">${this.btn("progress", "po_set_progress", "primary")}</div>` : "")
      + (uns.length ? `<h3>${poEsc(this.t("po_p_units"))}</h3><div class="acl-form">${this.select("poUw", "uw", "po_f_wbs", uns)}${this.field("poUd", "ud", "po_f_units_done", "po_hint_days", "numeric")}${this.field("poUp", "up", "po_f_units_planned", "po_hint_progress", "numeric")}</div><div class="acl-acts">${this.btn("units", "po_set_progress", "primary")}</div>` : "")
      + (wts.length ? `<h3>${poEsc(this.t("po_p_milestone_weights"))}</h3><div class="acl-form">${this.select("poWw", "ww", "po_f_wbs", wts)}</div>${this.weightGrid().html(this.c.t, poEsc, "wk:po:grid")}<div class="acl-acts">${this.btn("weights", "acl_save", "primary")}</div>` : ""), "po_progress_rule");
    return `${this.top("pj_money")}${this.section("po_ev", ev + eacPick, "po_ev_rule")}<p>${this.healthCell(p.id)}</p>${budget}${commit}${costs}${progress}`;
  }

  // ---- billing (PRJ-003) ---------------------------------------------------------------------------------------------------------
  private weightGrid(): DataGrid {
    const cols: GridCol[] = [{ key: "name", label: "wf_f_name", kind: "text", hint: "po_hint_wbs_name" }, { key: "share", label: "sc_f_weight", kind: "amount", hint: "po_hint_progress" }];
    const g = new DataGrid("poq", cols, 0); g.rows = this.qg.rows.length ? this.qg.rows : [{ name: "", share: "" }]; this.qg = g; return g;
  }
  private refuseBox(act: string): string { return `<div class="acl-form">${this.field("poNo", "no", "wf_f_reason", "wf_hint_reason")}</div><div class="acl-acts">${this.btn(act, "wf_reject", "primary")}${this.btn("closebox", "crl_cancel")}</div>`; }
  private msGrid(): DataGrid {
    const cols: GridCol[] = [{ key: "a", label: "po_col_when", kind: "text", hint: "po_hint_when" }, { key: "amount", label: "po_f_amount", kind: "amount", hint: "po_hint_amount" }];
    const g = new DataGrid("pom", cols, 0); g.rows = this.mg.rows.length ? this.mg.rows : [{ a: "", amount: "" }]; this.mg = g; return g;
  }
  private billingPage(): string {
    if (!this.money) return `${this.top("pj_billing")}${this.hidden()}`;
    const P = this.P, p = this.proj!, who = this.who;
    if (p.capital || !p.billing) return `${this.top("pj_billing")}<p class="note">${poEsc(this.t(p.capital ? "po_capital_rule" : "po_internal_rule"))}</p>`;
    let setup = "";
    if (p.billing === "fixed") {
      const rows = P.fixed.filter((x) => x.project === p.id).map((x) => [poEsc(x.day), this.m(x.amount), poEsc(this.t(x.bill ? "po_on_bill" : "po_not_billed"))]);
      setup = this.section("po_schedule", (rows.length ? this.table(["po_col_day", "po_f_amount", "wf_col_state"], rows, [1]) : this.none()) + `${this.msGrid().html(this.c.t, poEsc, "wk:po:grid")}<div class="acl-acts">${this.btn("schedule", "po_set_schedule", "primary")}</div>`, "po_schedule_rule");
    } else if (p.billing === "milestone") {
      const rows = P.milestones.filter((x) => x.project === p.id).map((x) => [poEsc(x.name), this.m(x.amount), x.accepted ? poEsc(this.t("po_accepted_on", { day: x.accepted.day, ref: x.accepted.ref })) : this.acts([this.btn(`accept:${x.id}`, "po_accept", "secondary")]), poEsc(this.t(x.bill ? "po_on_bill" : "po_not_billed"))]);
      setup = this.section("po_milestones", (rows.length ? this.table(["wf_f_name", "po_f_amount", "po_col_accepted", "wf_col_state"], rows, [1]) : this.none())
        + `${this.field("poAref", "aref", "po_f_acceptance", "po_hint_acceptance")}${this.msGrid().html(this.c.t, poEsc, "wk:po:grid")}<div class="acl-acts">${this.btn("milestones", "po_set_milestones", "primary")}</div>`, "po_milestone_rule");
    }
    const due = P.due(p.id, this.status);
    const preview = this.section("po_due", (due.length ? this.table(["po_col_what", "po_f_amount"], due.map((l) => [poEsc(l.text), this.m(l.amount)]), [1]) + `<p><strong>${poEsc(this.t("po_due_total", { amount: this.c.money(due.reduce((s, l) => s + l.amount, 0)) }))}</strong></p>` : `<p class="note">${poEsc(this.t("po_nothing_due"))}</p>`)
      + `<div class="acl-acts">${this.btn("bill", "po_prepare_bill", "primary")}</div>`, `po_due_${p.billing}`);
    const bills = P.bills.filter((b) => b.project === p.id).slice().reverse().map((b) => {
      const a = b.state === "prepared" ? (b.preparedBy === who ? [this.why("wf_why_own"), this.btn(`billno:${b.id}`, "po_cancel_bill", "link")] : [this.btn(`billyes:${b.id}`, "wf_approve", "primary"), this.btn(`billno:${b.id}`, "po_cancel_bill", "link")])
        : b.state === "approved" && !b.invoice && !b.outside ? [this.btn(`outside:${b.id}`, "po_record_outside", "secondary")] : [];
      const where = b.invoice ? this.t("po_in_lynkinv") : b.outside ? this.t("po_outside_ref", { ref: b.outside }) : "";
      return [poEsc(b.day), poEsc(String(b.lines.length)), this.m(b.total), poEsc(this.t(`po_bs_${b.state}`)) + (where ? `<br><span class="note">${poEsc(where)}</span>` : ""), this.acts(a)];
    });
    const reasons = this.field("poBw", "bw", "wf_f_reason", "wf_hint_reason") + this.field("poBo", "bo", "po_f_outside", "po_hint_outside");
    return `${this.top("pj_billing")}<p>${poEsc(p.contract > 0 ? this.t("po_billing_is", { kind: this.t(`po_b_${p.billing}`), amount: this.c.money(p.contract), billed: this.c.money(P.billedSoFar(p.id)) }) : `${this.t(`po_b_${p.billing}`)} · ${this.t("po_col_billed_out")}: ${this.c.money(P.billedSoFar(p.id))}`)}</p>
      ${setup}${preview}${this.section("po_bills", (bills.length ? this.table(["po_col_day", "po_col_lines", "po_f_amount", "wf_col_state", "of_col_action"], bills, [1, 2]) : this.none()) + `<div class="acl-form">${reasons}</div>`, "po_bill_rule")}`;
  }

  // ---- doors: the same engine, read-only, in LynkAcc, LynkCRM, LynkInv and LynkHR --------------------------------------------------
  /** A door page: what that service needs from the portfolio, never changed there (changes are made in LynkProj). */
  door(page: string, title: string): string {
    const P = this.P, head = `<h1>${poEsc(title)}</h1><p class="note">${this.c.icon("ui-info")} ${poEsc(this.t("po_door_note"))}</p>`;
    if (!P.projects.length) return `${head}<div class="of-empty"><p>${poEsc(this.t("po_empty"))}</p></div>`;
    if (!this.money && page !== "hr_projects") return `${head}${this.hidden()}`;
    if (page === "acc_projects") {
      let tb = 0, ta = 0, tc = 0, te = 0, tbl = 0;
      const rows = P.projects.filter((p) => p.state !== "cancelled").map((p) => {
        const f = P.ev(p.id, this.status), billed = P.billedSoFar(p.id); tb += f.bac; ta += f.ac; tc += f.committed; te += f.eac; tbl += billed;
        return [`<strong>${poEsc(p.code)}</strong> ${poEsc(p.name)}`, this.m(f.bac), this.m(f.ac), this.m(f.committed), this.m(f.eac), p.capital ? `${this.m(P.capitalCost(p.id, this.status))} <span class="note">${poEsc(this.t("po_capital"))}</span>` : this.m(billed)];
      });
      rows.push([`<strong>${poEsc(this.t("po_total"))}</strong>`, this.m(tb), this.m(ta), this.m(tc), this.m(te), this.m(tbl)].map((x, i) => i ? `<strong>${x}</strong>` : x));
      return `${head}${this.section("po_projects", this.table(["po_col_project", "po_m_bac", "po_m_ac", "po_m_committed", "po_m_eac", "po_col_billed_out"], rows, [1, 2, 3, 4, 5]), "po_acc_rule")}`;
    }
    if (page === "crm_projects") {
      const rows = P.projects.filter((p) => p.billing).map((p) => [poEsc(p.customer || "–"), `<strong>${poEsc(p.code)}</strong> ${poEsc(p.name)}`, poEsc(this.t(`po_b_${p.billing}`)), p.contract ? this.m(p.contract) : "–", this.m(P.billedSoFar(p.id)), this.healthCell(p.id)]);
      return `${head}${this.section("po_projects", rows.length ? this.table(["po_f_customer", "po_col_project", "po_col_billing", "po_f_contract", "po_col_billed_out", "po_col_health"], rows, [3, 4]) : this.none())}`;
    }
    if (page === "iv_projects") {
      const rows = P.bills.slice().reverse().map((b) => { const p = P.project(b.project)!; const where = b.invoice ? this.t("po_in_lynkinv") : b.outside ? this.t("po_outside_ref", { ref: b.outside }) : "–";
        return [poEsc(b.day), `<strong>${poEsc(p.code)}</strong> ${poEsc(p.name)}`, poEsc(this.t(`po_b_${b.kind}`)), this.m(b.total), poEsc(this.t(`po_bs_${b.state}`)), poEsc(where)]; });
      return `${head}${this.section("po_bills", rows.length ? this.table(["po_col_day", "po_col_project", "po_col_billing", "po_f_amount", "wf_col_state", "po_col_where"], rows, [3]) : this.none(), "po_bill_rule")}`;
    }
    // hr_projects: who works on what, and the days with too much work
    const rows = P.resources.filter((r) => r.kind !== "equipment").map((r) => { const ts = P.tasks.filter((t) => t.assign.some((a) => a.resource === r.id));
      return [poEsc(r.name), poEsc(ts.map((t) => `${P.project(t.project)?.code ?? ""} · ${t.name} (${P.startDay(t.id)}–${P.finishDay(t.id)})`).join("; ") || "–"), poEsc(String(P.overloads().filter((o) => o.resource === r.id).length))]; });
    return `${head}${this.section("po_resources", rows.length ? this.table(["wf_f_name", "po_tasks", "po_col_over_days"], rows, [2]) : this.none(), "po_overload_rule")}`;
  }

  // ---- sample ------------------------------------------------------------------------------------------------------------------
  loadSample(): void {
    // The sample starts 20 working days before today; add(k) is k working days from today.
    const today = this.c.today, tmp = new PfCalendar(today), start = tmp.day(tmp.index(today) - 20);
    const P = this.fresh(start); this.P = P; const add = (k: number): string => P.cal.day(20 + k);
    P.setRole("po-own", "owner", "po-own"); for (const [id, , r] of PO_PEOPLE) if (r !== "owner") P.setRole(id, r, "po-own");
    const pf = P.addPortfolio(this.t("po_s_portfolio"), "po-pfm", "po-pfm").id!;
    const ana = P.addResource({ name: "Ana", kind: "person", capacity: 480, costRate: 6000, billRate: 12000, person: "po-ana" }, "po-res").id!;
    const ben = P.addResource({ name: "Ben", kind: "person", capacity: 480, costRate: 4500, billRate: 9000, person: "po-ben" }, "po-res").id!;
    P.addResource({ name: this.t("po_s_crane"), kind: "equipment", capacity: 480, costRate: 3000, billRate: 0 }, "po-res");
    // A time-and-materials project with a chain of tasks.
    const p1 = P.addProject({ code: "P-01", name: this.t("po_s_p1"), portfolio: pf, pm: "po-pm", start, billing: "time_materials", customer: "C-1" }, "po-pm").id!;
    P.addWbs(p1, "1", this.t("po_s_design"), "percent", "po-pm"); P.addWbs(p1, "2", this.t("po_s_build"), "percent", "po-pm"); P.addWbs(p1, "3", this.t("po_s_test"), "fifty_fifty", "po-pm");
    const t1 = P.addTask({ project: p1, wbs: "1", name: this.t("po_s_design"), days: 5 }, "po-pm").id!, t2 = P.addTask({ project: p1, wbs: "2", name: this.t("po_s_build"), days: 10 }, "po-pm").id!;
    const t3 = P.addTask({ project: p1, wbs: "3", name: this.t("po_s_test"), days: 5 }, "po-pm").id!, m1 = P.addTask({ project: p1, wbs: "3", name: this.t("po_s_golive"), days: 0 }, "po-pm").id!;
    P.link(t2, t1, "finish_start", 0, "po-pm"); P.link(t3, t2, "finish_start", 2, "po-pm"); P.link(m1, t3, "finish_start", 0, "po-pm");
    P.assign(t1, ana, 480, "po-pm"); P.assign(t2, ben, 480, "po-pm"); P.assign(t3, ana, 300, "po-pm");
    P.prepareBudget(p1, [{ wbs: "1", kind: "labour", amount: 400_000 }, { wbs: "2", kind: "labour", amount: 1_000_000 }, { wbs: "2", kind: "material", amount: 200_000 }, { wbs: "3", kind: "labour", amount: 300_000 }], "po-pm");
    P.approveBudget(p1, "po-pfm");
    for (let k = 0; k < 5; k++) { const r = P.logTime({ task: t1, resource: ana, day: add(-20 + k), minutes: 480, billable: true }, "po-ana"); P.approveActual(r.id!, "po-pm"); }
    for (let k = 5; k < 15; k++) { const r = P.logTime({ task: t2, resource: ben, day: add(-20 + k), minutes: 480, billable: true }, "po-ben"); if (k < 14) P.approveActual(r.id!, "po-pm"); }
    const c1 = P.commit({ project: p1, wbs: "2", kind: "purchase_order", supplier: this.t("po_s_supplier"), amount: 800_000 }, "po-fin").id!;
    const sb = P.addCost({ project: p1, wbs: "2", source: "supplier_bill", day: add(-10), amount: 650_000, text: this.t("po_s_servers"), commitment: c1 }, "po-fin"); P.approveActual(sb.id!, "po-own");
    P.setProgress(p1, "1", { percentBp: 10000 }, "po-pm"); P.setProgress(p1, "2", { percentBp: 9500 }, "po-pm"); P.setProgress(p1, "3", { started: true }, "po-pm");
    // A fixed-price project sharing Ben, so an overload shows.
    const p2 = P.addProject({ code: "P-02", name: this.t("po_s_p2"), portfolio: pf, pm: "po-pm2", start, billing: "fixed", contract: 3_000_000, customer: "C-2" }, "po-pm2").id!;
    P.addWbs(p2, "1", this.t("po_s_build"), "percent", "po-pm2");
    const b2 = P.addTask({ project: p2, wbs: "1", name: this.t("po_s_build"), days: 10 }, "po-pm2").id!; P.assign(b2, ben, 240, "po-pm2");
    P.prepareBudget(p2, [{ wbs: "1", kind: "labour", amount: 2_400_000 }], "po-pm2"); P.approveBudget(p2, "po-fin");
    P.setProgress(p2, "1", { percentBp: 9500 }, "po-pm2");
    const m2 = P.addCost({ project: p2, wbs: "1", source: "material", day: add(-15), amount: 900_000, text: this.t("po_s_licences") }, "po-fin"); P.approveActual(m2.id!, "po-own");
    P.setSchedule(p2, [{ day: add(-10), amount: 1_000_000 }, { day: add(10), amount: 1_000_000 }, { day: add(30), amount: 1_000_000 }], "po-pm2");
    // A milestone project and a percentage-of-completion project.
    const p3 = P.addProject({ code: "P-03", name: this.t("po_s_p3"), portfolio: pf, pm: "po-pm", start, billing: "milestone", contract: 1_200_000, customer: "C-3" }, "po-pm").id!;
    P.addWbs(p3, "1", this.t("po_s_p3"), "milestone_weights", "po-pm");
    P.addTask({ project: p3, wbs: "1", name: this.t("po_s_p3"), days: 25 }, "po-pm");
    P.setProgress(p3, "1", { weights: [{ name: this.t("po_s_design"), weightBp: 3000, done: true }, { name: this.t("po_s_build"), weightBp: 6000, done: true }, { name: this.t("po_s_golive"), weightBp: 1000, done: false }] }, "po-pm");
    P.prepareBudget(p3, [{ wbs: "1", kind: "labour", amount: 1_000_000 }], "po-pm"); P.approveBudget(p3, "po-pfm");
    P.setMilestones(p3, [{ name: this.t("po_s_design"), amount: 300_000 }, { name: this.t("po_s_golive"), amount: 900_000 }], "po-pm");
    P.accept(P.milestones[0]!.id, add(-5), this.t("po_s_acceptance"), "po-pm");
    const p4 = P.addProject({ code: "P-04", name: this.t("po_s_p4"), portfolio: pf, pm: "po-pm", start, billing: "percent_complete", contract: 5_000_000, customer: "C-4", eac: "plan" }, "po-pm").id!;
    P.addWbs(p4, "1", this.t("po_s_p4"), "percent", "po-pm"); P.addTask({ project: p4, wbs: "1", name: this.t("po_s_p4"), days: 40 }, "po-pm");
    P.prepareBudget(p4, [{ wbs: "1", kind: "subcontract", amount: 4_000_000 }], "po-pm"); P.approveBudget(p4, "po-pfm");
    const a4 = P.addCost({ project: p4, wbs: "1", source: "supplier_bill", day: add(-12), amount: 1_000_000, text: this.t("po_s_stage") }, "po-fin"); P.approveActual(a4.id!, "po-own");
    P.setProgress(p4, "1", { percentBp: 5000 }, "po-pm");
    // A capital project: its costs are assets being built in LynkAcc, never billed.
    const p5 = P.addProject({ code: "P-05", name: this.t("po_s_p5"), portfolio: pf, pm: "po-pm2", start, capital: true }, "po-pm2").id!;
    this.sites.sample([[p1, "Riverside", [-1_303_200, 36_848_600], 300], [p2, "Northgate", [-1_283_600, 36_823_000], 800]], "po-pm");
    P.addWbs(p5, "1", this.t("po_s_p5"), "percent", "po-pm2");
    for (const p of [p1, p2, p3, p4, p5]) P.move(p, "approved", "po-pfm"), P.move(p, "active", "po-pfm");
    this.status = today; this.pick = p1; this.sampleOn = true; this.who = "po-own";
  }

  // ---- buttons and typing -----------------------------------------------------------------------------------------------------
  act(a: string): boolean {
    if (!a.startsWith("wk:po:")) return false;
    const parts = a.split(":"), k = parts[2] ?? "", v = parts[3] ?? "", x = parts[4] ?? "", who = this.who, P = this.P, f = this.f, p = this.proj;
    if (k !== "grid") this.note = null;
    const map = this.sites.act(a, who); if (map) { this.note = map.note; return true; }
    if (k === "sample") this.loadSample();
    else if (k === "grid") { const g = [this.wbsGrid(), this.taskGrid(), this.budgetGrid(), this.msGrid(), this.weightGrid()].find((y) => y.id === v); const n = g ? g.act(parts.slice(3).join(":")) : -1; if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; }
    else if (k === "move") this.said(P.move(v, x as never, who), "wf_ok_saved");
    else if (k === "project") {
      const kind = f["pk"] ?? "", r = P.addProject({ code: (f["pc"] ?? "").trim(), name: f["pn"] ?? "", portfolio: P.portfolios[0]?.id ?? "", pm: f["ppm"] ?? "po-pm", start: (f["ps"] ?? "").trim(),
        billing: kind && kind !== "capital" ? kind as BillKind : null, capital: kind === "capital", contract: (f["pv"] ?? "").trim() ? this.amount("pv") : 0, customer: (f["pcu"] ?? "").trim() }, who);
      if (this.said(r, "po_ok_project")) { this.pick = r.id!; for (const y of ["pc", "pn", "ps", "pv", "pcu"]) f[y] = ""; }
    }
    else if (k === "wbs" && p) { this.saveRows(this.wbsGrid(), (r) => P.addWbs(p.id, (r["code"] ?? "").trim(), r["name"] ?? "", (r["method"] ?? "percent") as Method, who)); }
    else if (k === "tasks" && p) { this.saveRows(this.taskGrid(), (r) => { const d = (r["days"] ?? "").trim(); return P.addTask({ project: p.id, wbs: r["wbs"] ?? "", name: r["name"] ?? "", days: /^\d+$/.test(d) ? Number(d) : -1 }, who); }); }
    else if (k === "link") { const l = (f["ll"] ?? "0").trim() || "0"; if (this.said(P.link(f["lt"] ?? "", f["lf"] ?? "", (f["lk"] ?? "finish_start") as never, /^-?\d+$/.test(l) ? Number(l) : NaN, who), "wf_ok_saved")) f["ll"] = ""; }
    else if (k === "done") this.said(P.markDone(v, who), "wf_ok_saved");
    else if (k === "resource") {
      const cap = (f["rc"] ?? "").trim(), r = P.addResource({ name: f["rn"] ?? "", kind: (f["rk"] ?? "person") as never, capacity: /^\d+$/.test(cap) ? Number(cap) : -1, costRate: (f["rcr"] ?? "").trim() ? this.amount("rcr") : 0, billRate: (f["rbr"] ?? "").trim() ? this.amount("rbr") : 0 }, who);
      if (this.said(r, "wf_ok_saved")) for (const y of ["rn", "rc", "rcr", "rbr"]) f[y] = "";
    }
    else if (k === "assign") { const mm = (f["am"] ?? "").trim(); if (this.said(P.assign(f["at"] ?? P.tasks[0]?.id ?? "", f["ar"] ?? P.resources[0]?.id ?? "", /^\d+$/.test(mm) ? Number(mm) : -1, who), "wf_ok_saved")) f["am"] = ""; }
    else if (k === "budget" && p) {
      const rows = this.budgetGrid().filled(), lines = rows.map((r) => ({ wbs: r["wbs"] ?? "", kind: (r["kind"] ?? "labour") as never, amount: parseAmount((r["amount"] ?? "").trim(), 2) ?? -1 }));
      if (this.said(P.prepareBudget(p.id, lines, who, f["br"] ?? ""), "po_ok_budget")) { this.bg.reset(1); f["br"] = ""; }
    }
    else if (k === "state") {
      const id = f["cp"] ?? P.projects.find((y) => (PORTFOLIO.moves[y.state] as readonly string[]).some((q) => q !== "approved"))?.id ?? "";
      if (this.said(P.move(id, (f["cst"] ?? "on_hold") as never, who, f["cr"] ?? ""), "wf_ok_saved")) { f["cr"] = ""; delete f["cp"]; }
    }
    else if (k === "days" && p) { const d = (f["dd"] ?? "").trim(); if (this.said(P.setDays(f["dt"] ?? P.tasks.find((y) => y.project === p.id)?.id ?? "", /^\d+$/.test(d) ? Number(d) : -1, who), "wf_ok_saved")) f["dd"] = ""; }
    else if (k === "unlink") this.said(P.unlink(v, x, who), "wf_ok_saved");
    else if (k === "holidays") { if (this.said(P.setHolidays((f["hol"] ?? "").split(",").map((y) => y.trim()).filter(Boolean), who), "wf_ok_saved")) delete f["hol"]; }
    else if (k === "budgetno" || k === "actno") { this.open = k === "actno" ? `actno:${v}` : k; f["no"] = ""; }
    else if (k === "closebox") this.open = "";
    else if (k === "nobudget" && p) { if (this.said(P.refuseBudget(p.id, who, f["no"] ?? ""), "wf_ok_saved")) this.open = ""; }
    else if (k === "noact") { if (this.said(P.refuseActual(v, who, f["no"] ?? ""), "wf_ok_saved")) this.open = ""; }
    else if (k === "mark" && p) this.said(P.setProgress(p.id, v, x === "done" ? { done: true } : x === "start" ? { started: true } : { milestone: P.el(p.id, v)?.weights[Number(x.slice(1))]?.name ?? "" }, who), "wf_ok_saved");
    else if (k === "units" && p) { const n = (y: string): number => (/^\d+$/.test((f[y] ?? "").trim()) ? Number((f[y] ?? "").trim()) : -1); const code = f["uw"] ?? P.leaves(p.id).find((e) => e.method === "units")?.code ?? ""; if (this.said(P.setProgress(p.id, code, { units: [n("ud"), n("up")] }, who), "wf_ok_saved")) { f["ud"] = ""; f["up"] = ""; } }
    else if (k === "weights" && p) {
      const code = f["ww"] ?? P.leaves(p.id).find((e) => e.method === "milestone_weights")?.code ?? "", was = P.el(p.id, code)?.weights ?? [];
      const list = this.weightGrid().filled().map((y) => ({ name: (y["name"] ?? "").trim(), weightBp: parseAmount((y["share"] ?? "").trim(), 2) ?? 0, done: was.some((q) => q.name === (y["name"] ?? "").trim() && q.done) }));
      if (this.said(P.setProgress(p.id, code, { weights: list }, who), "wf_ok_saved")) this.qg.reset(1);
    }
    else if (k === "budgetyes") this.said(P.approveBudget(v, who), "wf_ok_saved");
    else if (k === "commit" && p) { if (this.said(P.commit({ project: p.id, wbs: f["cw"] ?? this.leafOpts()[0]?.[0] ?? "", kind: "purchase_order", supplier: (f["cs"] ?? "").trim(), amount: this.amount("ca") }, who), "wf_ok_saved")) { f["cs"] = ""; f["ca"] = ""; } }
    else if (k === "cost" && p) {
      const mk = (f["xm"] ?? "").trim(), bp = mk ? parseAmount(mk, 2) : 0;
      const r = P.addCost({ project: p.id, wbs: P.commitments.find((c) => c.id === f["xc"])?.wbs ?? f["xw"] ?? this.leafOpts()[0]?.[0] ?? "", commitment: f["xc"] || null, source: (f["xs"] ?? "expense") as never, day: (f["xd"] ?? "").trim(), amount: this.amount("xa"), text: f["xt"] ?? "", billable: f["xb"] === "yes", markupBp: bp ?? -1 }, who);
      if (this.said(r, "po_ok_cost")) for (const y of ["xd", "xt", "xa", "xm"]) f[y] = "";
    }
    else if (k === "actyes") this.said(P.approveActual(v, who), "wf_ok_saved");
    else if (k === "progress" && p) { const bp = parseAmount((f["gv"] ?? "").trim(), 2); if (this.said(P.setProgress(p.id, f["gw"] ?? P.leaves(p.id).find((e) => e.method === "percent")?.code ?? "", { percentBp: bp ?? -1 }, who), "wf_ok_saved")) f["gv"] = ""; }
    else if (k === "eac" && p) {
      const m = (f["em"] ?? "cpi") as EacMethod, etc = (f["etc"] ?? "").trim();
      const r = m === "bottom_up" && etc ? P.setEtc(p.id, this.amount("etc"), who) : P.setEacMethod(p.id, m, who);
      if (this.said(r, "wf_ok_saved")) f["etc"] = "";
    }
    else if ((k === "schedule" || k === "milestones") && p) {
      const rows = this.msGrid().filled().map((r) => ({ a: (r["a"] ?? "").trim(), amount: parseAmount((r["amount"] ?? "").trim(), 2) ?? -1 }));
      const r = k === "schedule" ? P.setSchedule(p.id, rows.map((y) => ({ day: y.a, amount: y.amount })), who) : P.setMilestones(p.id, rows.map((y) => ({ name: y.a, amount: y.amount })), who);
      if (this.said(r, "wf_ok_saved")) this.mg.reset(1);
    }
    else if (k === "accept") { if (this.said(P.accept(v, this.status, f["aref"] ?? "", who), "wf_ok_saved")) f["aref"] = ""; }
    else if (k === "bill" && p) { P.invoicer = this.c.invoicer?.() ?? null; const r = P.prepareBill(p.id, this.status, who); this.said(r, "po_ok_bill", { amount: this.c.money(P.bills.find((b) => b.id === r.id)?.total ?? 0) }); }
    else if (k === "billyes") { P.invoicer = this.c.invoicer?.() ?? null; this.said(P.approveBill(v, who), "wf_ok_saved"); }
    else if (k === "billno") { if (this.said(P.cancelBill(v, who, f["bw"] ?? ""), "wf_ok_saved")) f["bw"] = ""; }
    else if (k === "outside") { if (this.said(P.recordOutside(v, f["bo"] ?? "", who), "wf_ok_saved")) f["bo"] = ""; }
    return true;
  }
  /** One Save adds every good row and keeps each problem row with its reason. */
  private saveRows(g: DataGrid, add: (r: Record<string, string>) => { ok: boolean; why?: string }): void {
    const rows = g.filled(); if (!rows.length) { this.note = { ok: false, text: this.t("po_why_lines") }; return; }
    const bad: Record<string, string>[] = []; let n = 0, why = "";
    for (const r of rows) { const res = add(r); if (res.ok) n++; else { bad.push(r); why ||= res.why ?? "state"; } }
    g.rows = bad.length ? bad : [g.cols.reduce((o, c) => ({ ...o, [c.key]: "" }), {} as Record<string, string>)];
    this.note = bad.length ? { ok: false, text: `${this.t("of_grid_added", { n })} ${this.t(`po_why_${why}`)}` } : { ok: true, text: this.t("of_grid_added", { n }) };
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("wk:po:")) return false; if (this.sites.input(key, value)) return true;
    const rest = key.slice(6);
    if (rest.startsWith("f:")) this.f[rest.slice(2)] = value;
    else if (rest === "who") this.who = value;
    else if (rest === "pick") { this.pick = value; this.wg.reset(0); this.tg.reset(0); this.bg.reset(0); this.qg.reset(0); this.open = ""; for (const k of ["gw", "uw", "ww", "xw", "xc", "cw", "dt", "lt"]) delete this.f[k]; }
    else if (rest === "status") { this.statusTyped = value; if (/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) this.status = value.trim(); }
    else if (rest.startsWith("grid:")) { const id = rest.slice(5).split(":")[0]; const g = [this.wg, this.tg, this.bg, this.mg, this.qg].find((y) => y.id === id); g?.input(rest.slice(5), value); }
    return true;
  }
}
