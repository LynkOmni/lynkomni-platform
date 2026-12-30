/** LynkProj's everyday pages (EVERY OPTION, catalog/project.v1.json work): projects, tasks as a list, a board, a calendar and a
 *  timeline, my work with what is new, time, change requests and guests, all on one list of tasks (ts/src/tasklive.ts) over the
 *  project portfolio of ts/src/portview.ts, with the same people. Every view shows the same records; a task opens with everything
 *  about it. Money is hidden from team members. Words live in web/work (prefix tv_). The host binds data-act and data-in (wk:tv:...). */
import type { PortView } from "./portview.js";
import type { PfRole, Project } from "./portlive.js";
import { LiveTasks, TK_PRIOS, TK_REPEATS, TK_STATES, TK_TYPES } from "./tasklive.js";
import type { TkCard, TkColumn, TkField, TkFilter, TkPatch, TkTemplate } from "./tasklive.js";
import { PROJECT } from "./project.generated.js";
import { PORTFOLIO } from "./portfolio.generated.js";
import { dayNumber, fromDayNumber } from "./books.js";
import { parseAmount } from "./enterprise.js";
import { noticeHtml } from "./errorbox.js";
import { alertTagHtml } from "./alertcard.js";
import { emailFieldHtml } from "./emailfield.js";
import { DataGrid } from "./datagrid.js";
import type { GridCol } from "./datagrid.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface TaskCtx { t: Tf; money: (minor: number) => string; icon: (id: string) => string; today: string; port: () => PortView; now?: () => number }
export const TASK_PAGES = ["pj_projects", "pj_tasks", "pj_board", "pj_calendar", "pj_timeline", "pj_mywork", "pj_time", "pj_changes", "pj_guests"] as const;
const tkvEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const TKV_PRIO: Record<string, string> = { low: "of_prio_low", normal: "of_prio_normal", high: "of_prio_high", urgent: "of_prio_urgent" };
const TKV_REPEAT: Record<string, string> = { daily: "fw_often_day", weekly: "fw_often_week", monthly: "fw_often_month" };
const TKV_STATE: Record<string, string> = { todo: "wk_task_todo", doing: "wk_task_doing", waiting: "wk_task_waiting", done: "wk_task_done", cancelled: "so_o_cancelled" };
const TKV_TYPE: Record<string, string> = { task: "wk_col_task", bug: "tv_bug", request: "dm_f_request", risk: "dm_c_risk", decision: "lr_decision" };
const TKV_WHAT: Record<string, string> = { added: "acl_mv_add", owner: "tv_assignee", state: "wk_col_state", title: "wf_f_name", text: "acl_f_desc", type: "of_col_type", priority: "of_col_priority", start: "po_col_start", due: "tv_due", estimate: "of_estimate", parent: "crl_f_parent", guests: "tv_for_guests", repeat: "tv_repeat", wbs: "po_f_wbs", tags: "tv_tags", helpers: "tv_helpers", waits: "tv_blocked", time: "tv_time", project: "po_f_project" };
const TKV_FIELD: Record<string, string> = { text: "sd_col_text", number: "of_ftype_number", date: "po_col_day", yesno: "gv_t_yes_no", choice: "of_ftype_choice" };
const TKV_NEWS = { given: "tv_news_given", mentioned: "tv_news_note", note: "tv_news_note", ready: "tv_news_ready" } as const;
const TKV_DAYS = ["wf_day_mon", "wf_day_tue", "wf_day_wed", "wf_day_thu", "wf_day_fri", "wf_day_sat", "wf_day_sun"];
const TKV_TAB: Record<string, string> = { about: "cm_details", steps: "wf_col_checklist", notes: "fb_comments", time: "wk_col_time", past: "wf_history" };
/** The word of a ready template and of a task in it; a few are the words other pages already use. */
export const tkvTpl = (k: string): string => (k === "shop_refit" ? "wk_sample_project" : `tv_tpl_${k}`);
export const tkvTask = (k: string): string => (["design", "build", "test", "golive"].includes(k) ? `po_s_${k}` : `tv_tt_${k}`);
const TKV_FILTER = ["fq", "fall", "fs", "fo", "fw", "fp", "fk", "fg"] as const;
const TKV_TABS = ["about", "steps", "notes", "time", "past"] as const;
/** A reason of the engine as its word: its own, one shared with another page, or the portfolio's. */
const tkvWhy = (w = "state"): string => (w.includes("_why_") || w === "prp_name_already_used_here" ? w : `po_why_${w}`);
/** The Monday of a day's week. */
const tkvMonday = (d: string): string => { const n = dayNumber(d); return fromDayNumber(n - ((n + 3) % 7 + 7) % 7); };

export class TaskView {
  note: { ok: boolean; text: string } | null = null; f: Record<string, string> = {}; open = ""; tab: (typeof TKV_TABS)[number] = "about"; picks = new Set<string>(); month: string; week: string; guest = "";
  g = new DataGrid("tvg", [], 0);
  private K: LiveTasks | null = null; private as = ""; private noteAt = "";
  constructor(private c: TaskCtx) { this.month = c.today.slice(0, 7); this.week = tkvMonday(c.today); }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private get port(): PortView { return this.c.port(); }
  private get who(): string { return this.port.who; }
  private get P(): PortView["P"] { return this.port.P; }
  /** One task list per portfolio engine; the sample's projects bring their own sample tasks. */
  get T(): LiveTasks {
    if (!this.K || this.K.P !== this.P) { this.K = new LiveTasks(this.P); this.f = {}; this.open = ""; this.picks.clear(); if (this.port.sampleOn) this.sample(this.K); }
    this.K.sync(); return this.K;
  }
  private name(p: string | null): string { return p ? this.port.name(p) : this.t("tv_unassigned"); }
  private pname(id: string): string { return id ? this.P.project(id)!.name : this.t("tv_private"); }
  private now(): number { return this.c.now?.() ?? Math.floor(Date.now() / 60000); }

  // ---- parts -------------------------------------------------------------------------------------------------------------------
  private btn(act: string, word: string, cls = "secondary", v?: Record<string, string | number>): string { return `<button class="${cls}" data-act="wk:tv:${tkvEsc(act)}">${tkvEsc(this.t(word, v))}</button>`; }
  private field(id: string, key: string, label: string, hint: string, o: { mode?: string; type?: string } = {}): string {
    return `<label class="of-field" for="${id}"><span>${tkvEsc(this.t(label))}</span><input id="${id}" data-in="wk:tv:f:${key}"${o.type ? ` type="${o.type}"` : ` inputmode="${o.mode ?? "text"}"`} autocomplete="off" value="${tkvEsc(this.f[key] ?? "")}" placeholder="${tkvEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
  }
  private area(id: string, key: string, label: string, hint: string): string { return `<label class="of-field" for="${id}"><span>${tkvEsc(this.t(label))}</span><textarea id="${id}" class="of-note" rows="3" maxlength="4000" data-draft="${id}" data-in="wk:tv:f:${key}" placeholder="${tkvEsc(this.t("of_grid_eg", { x: this.t(hint) }))}">${tkvEsc(this.f[key] ?? "")}</textarea></label>`; }
  private val(key: string, opts: readonly [string, string][]): string { const v = this.f[key]; return v !== undefined && opts.some(([a]) => a === v) ? v : opts[0]?.[0] ?? ""; }
  private select(id: string, key: string, label: string, opts: readonly [string, string][]): string {
    const v = this.val(key, opts); return `<label class="of-field" for="${id}"><span>${tkvEsc(this.t(label))}</span><select id="${id}" data-in="wk:tv:f:${key}">${opts.map(([a, b]) => `<option value="${tkvEsc(a)}"${a === v ? " selected" : ""}>${tkvEsc(b)}</option>`).join("")}</select></label>`;
  }
  private table(head: string[], rows: string[][]): string {
    const h = head.map((x) => (x ? this.t(x) : "")), wide = head.length > 4 ? " acl-wide" : "";
    return `<div class="dg-wrap acl-wrap${wide}"><table class="of-table of-stack"><thead><tr>${h.map((x) => `<th>${tkvEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${tkvEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  private section(title: string, body: string, rule?: string, v?: Record<string, string | number>): string { return `<section class="of-form"><h2>${tkvEsc(this.t(title, v))}</h2>${rule ? `<p class="note">${tkvEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private none(word = "wk_nothing_here"): string { return `<p class="note">${tkvEsc(this.t(word))}</p>`; }
  private acts(list: string[]): string { const l = list.filter(Boolean); return l.length ? `<span class="acl-acts">${l.join("")}</span>` : ""; }
  private bar(list: string[]): string { return `<div class="acl-acts">${list.filter(Boolean).join("")}</div>`; }
  private day(v: string | null): string { return v ? `<span dir="ltr">${tkvEsc(v)}</span>` : "–"; }
  private said(r: { ok: boolean; why?: string; value?: number }, word = "wf_ok_saved", v: Record<string, string | number> = {}): boolean {
    this.noteAt = ""; this.note = r.ok ? { ok: true, text: this.t(word, v) } : { ok: false, text: this.t(tkvWhy(r.why)) }; return r.ok;
  }
  private top(page: string, pick = true): string {
    if (this.as && this.as !== this.who) { this.f = {}; this.open = ""; this.picks.clear(); this.note = null; this.guest = ""; } this.as = this.who;
    if (this.note && this.noteAt && this.noteAt !== page) this.note = null; this.noteAt = this.note ? page : "";
    const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
    const who = this.port.folk().map(([id, nm, r]) => `<option value="${tkvEsc(id)}"${id === this.who ? " selected" : ""}>${tkvEsc(nm === this.t(`po_role_${r}`) ? nm : `${nm} · ${this.t(`po_role_${r}`)}`)}</option>`).join("");
    const ps = this.projects(), cur = this.proj?.id;
    return `<h1>${tkvEsc(this.t(`wk_page_${page}`))}</h1>${this.port.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${tkvEsc(this.t("po_sample_on"))}</span></p>` : ""}
      <div class="acl-form"><label class="of-field" for="tvWho"><span>${tkvEsc(this.t("wf_working_as"))}</span><select id="tvWho" data-in="wk:tv:who">${who}</select></label>
      ${pick && ps.length ? `<label class="of-field" for="tvPick"><span>${tkvEsc(this.t("po_f_project"))}</span><select id="tvPick" data-in="wk:tv:pick">${ps.map((p) => `<option value="${tkvEsc(p.id)}"${p.id === cur ? " selected" : ""}>${tkvEsc(`${p.code} · ${p.name}`)}</option>`).join("")}</select></label>` : ""}</div>${n}`;
  }
  /** Projects this person sees; closed ones stay readable on the Projects page. */
  private projects(): Project[] { return this.P.projects.filter((p) => this.T.sees(p.id, this.who) && !this.P.ended(p)); }
  private get proj(): Project | undefined { const l = this.projects(); return l.find((p) => p.id === this.port.pick) ?? l[0]; }
  private folkOf(project: string): [string, string][] { const team = this.T.team(project), all = this.port.folk(); return [...all.filter((x) => team.includes(x[0])), ...(this.P.mayPlan(project, this.who) ? all.filter((x) => !team.includes(x[0])) : [])].map(([id, nm]) => [id, nm]); }
  private flags(c: TkCard, late: Set<string>, risk: Set<string>): string { return late.has(c.id) ? ` ${alertTagHtml(this.t, "overdue")}` : risk.has(c.id) ? ` <span class="tv-risk">${tkvEsc(this.t("wk_at_risk"))}</span>` : ""; }
  private opener(c: TkCard): string { return `<button class="link" data-act="wk:tv:open:${tkvEsc(c.id)}">${tkvEsc(c.title)}</button>`; }
  private empty(page: string): string {
    const n = this.note && !this.note.ok ? noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") }) : "";
    return `<h1>${tkvEsc(this.t(`wk_page_${page}`))}</h1>${n}<div class="of-empty"><p>${tkvEsc(this.t("po_empty"))}</p></div><section class="of-form"><h2>${tkvEsc(this.t("po_add_project"))}</h2><div class="acl-form">${this.field("tvPn", "pn", "wf_f_name", "po_hint_name")}</div>${this.bar([this.btn("begin", "po_add_project", "primary"), this.btn("sample", "wf_load_sample")])}</section>`;
  }

  draw(page: string): string {
    if (!this.P.projects.length) return this.empty(page);
    if (page === "pj_projects" && this.open.startsWith("p:") && this.T.sees(this.open.slice(2), this.who)) return this.projectPage(this.P.project(this.open.slice(2))!);
    if (this.open && this.T.card(this.open) && this.T.seesCard(this.T.card(this.open)!, this.who) && page !== "pj_projects" && page !== "pj_guests" && page !== "pj_changes") return this.cardPage(page, this.T.card(this.open)!);
    switch (page) {
      case "pj_projects": return this.projectsPage();
      case "pj_tasks": return this.tasksPage();
      case "pj_board": return this.boardPage();
      case "pj_calendar": return this.calendarPage();
      case "pj_timeline": return this.timelinePage();
      case "pj_mywork": return this.myPage();
      case "pj_time": return this.timePage();
      case "pj_changes": return this.changesPage();
      case "pj_guests": return this.guestsPage();
      default: return "";
    }
  }

  // ---- projects ------------------------------------------------------------------------------------------------------------------
  private projectsPage(): string {
    const T = this.T, P = this.P, money = P.seesMoney(this.who), all = P.projects.filter((p) => T.sees(p.id, this.who)), late = T.late();
    const rows = all.map((p) => {
      const s = T.share(p.id), spent = P.acOf(p.id, this.c.today), bac = P.bacOf(p.id), u = T.lastUpdate(p.id), n = T.cards.filter((c) => c.project === p.id && late.has(c.id)).length;
      return [`<strong>${tkvEsc(p.name)}</strong><br><span class="note">${tkvEsc(`${p.code} · ${this.name(p.pm)} · ${this.t(`po_st_${p.state}`)}`)}</span>`,
        `${tkvEsc(this.t("wk_tasks_count", { done: s.done, n: s.all }))}${n ? ` ${alertTagHtml(this.t, "overdue")}` : ""}<svg class="tv-share" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true"><rect class="tv-all" width="100" height="6"/><rect class="tv-done" width="${s.all ? Math.floor(s.done * 100 / s.all) : 0}" height="6"/></svg>`,
        ...(money ? [tkvEsc(this.c.money(spent)), bac ? tkvEsc(this.c.money(bac - spent)) : "–", tkvEsc(this.c.money(P.billedSoFar(p.id) - spent))] : []),
        u ? `<strong>${tkvEsc(this.t(`po_rag_${u.colour}`))}</strong> ${tkvEsc(u.text)}<br><span class="note">${tkvEsc(this.name(u.by))} · ${this.day(u.day)}</span>` : "–", this.acts([this.btn(`page:${p.id}`, "gl_open_view", "link"), this.btn(`see:${p.id}`, "po_tasks", "link")])];
    });
    const plan = all.filter((p) => P.mayPlan(p.id, this.who) && !P.ended(p)), leads = this.port.leads(), mayAdd = ["owner", "portfolio_manager", "project_manager"].includes(P.role(this.who) ?? "");
    const say = plan.length ? this.section("tv_update", `<div class="acl-form">${this.select("tvUp", "up", "po_f_project", plan.map((p) => [p.id, `${p.code} · ${p.name}`]))}${this.select("tvUc", "uc", "pp_colour", ["green", "amber", "red"].map((x) => [x, this.t(`po_rag_${x}`)] as [string, string]))}</div>${this.area("tvUt", "ut", "tv_update", "tv_hint_update")}${this.bar([this.btn("update", "acl_save", "primary")])}`) : "";
    const add = mayAdd ? this.section("po_add_project", `<div class="acl-form">${this.field("tvPn", "pn", "wf_f_name", "po_hint_name")}${this.field("tvPs", "ps", "po_f_start", "of_hint_date", { type: "date" })}${this.select("tvPm", "pm", "po_col_pm", leads)}${this.select("tvPt", "ptm", "gl_f_template", this.templateOpts())}</div>${this.bar([this.btn("project", "po_add_project", "primary")])}`) : "";
    const roles = Object.keys(PORTFOLIO.roles) as PfRole[];
    const folk = P.role(this.who) === "owner" ? this.section("of_people", `${this.table(["wf_f_name", "of_col_role"], this.port.folk().map(([, nm, r]) => [tkvEsc(nm), tkvEsc(this.t(`po_role_${r}`))]))}<div class="acl-form">${this.field("tvFn", "fn", "wf_f_name", "po_hint_resource")}${this.select("tvFr", "fr", "of_col_role", ["team_member", ...roles.filter((r) => r !== "team_member")].map((r) => [r, this.t(`po_role_${r}`)] as [string, string]))}</div>${this.bar([this.btn("person", "pl_add_person", "primary")])}`) : "";
    return `${this.top("pj_projects", false)}${rows.length ? this.table(["wk_col_project", "wk_col_tasks", ...(money ? ["wk_col_spent", "wk_col_left", "wk_col_profit"] : []), "tv_update", ""], rows) : this.none()}${say}${add}${folk}`;
  }

  /** Where a new project's tasks come from: nothing, a ready template, an own one, or another project. */
  private templateOpts(): [string, string][] {
    return [["", "–"], ...Object.keys(PROJECT.work.template_tasks).map((k) => [`r:${k}`, this.t(tkvTpl(k))] as [string, string]), ...this.T.templates.map((x) => [`o:${x.id}`, x.name] as [string, string]), ...this.projects().map((p) => [`c:${p.id}`, `${this.t("tv_duplicate")}: ${p.name}`] as [string, string])];
  }
  private templateTasks(v: string): TkTemplate["tasks"] {
    const [k, id = ""] = [v.slice(0, 1), v.slice(2)], T = this.T;
    if (k === "r") return (PROJECT.work.template_tasks[id] ?? []).map(([w, from, days], i) => ({ title: this.t(tkvTask(w)), from, days, estimate: 0, priority: "normal", type: "task", tags: [], steps: [], waits: i ? [i - 1] : [], parent: null }));
    if (k === "o") return T.templates.find((x) => x.id === id)?.tasks ?? [];
    if (k !== "c") return []; const n = T.templates.length, r = T.toTemplate(id, `${id} ${n}`, this.P.mayPlan(id, this.who) ? this.who : this.P.project(id)?.pm ?? ""); return r.ok ? T.templates.splice(n, 1)[0]!.tasks : [];
  }
  private bars(title: string, l: [string, number][]): string {
    const max = Math.max(1, ...l.map((x) => x[1])); return `<h3>${tkvEsc(this.t(title))}</h3><ul class="tv-bars">${l.map(([k, n]) => `<li><span>${tkvEsc(k)}</span><svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><rect class="tv-all" width="100" height="8"/><rect class="tv-bar" width="${Math.max(1, Math.floor(n * 100 / max))}" height="8"/></svg><strong>${n}</strong></li>`).join("")}</ul>`;
  }
  private projectPage(p: Project): string {
    const T = this.T, P = this.P, may = P.mayPlan(p.id, this.who) && !P.ended(p), money = P.seesMoney(this.who), s = T.share(p.id), l = T.cards.filter((c) => c.project === p.id && c.state !== "cancelled"), late = T.late(), b = T.burn(p.id, 14), top = Math.max(1, ...b.map((x) => x.open)), bac = P.bacOf(p.id), fin = P.projectFinish(p.id), goal = T.goals.get(p.id) ?? "";
    if (this.f["gid"] !== p.id) { this.f["gid"] = p.id; this.f["goal"] = goal; }
    const facts: string[][] = [["po_col_pm", tkvEsc(this.name(p.pm))], ["wk_col_state", tkvEsc(this.t(`po_st_${p.state}`))], ["po_f_start", this.day(p.start)], ["po_col_finish", this.day(fin)], ["of_people", tkvEsc(T.team(p.id).map((x) => this.name(x)).join(", "))], ["wk_col_tasks", tkvEsc(this.t("wk_tasks_count", { done: s.done, n: s.all }))], ["of_case_late", String(l.filter((c) => late.has(c.id)).length)],
      ...(money ? [["wk_part_budget", bac ? tkvEsc(this.c.money(bac)) : "–"], ["wk_col_spent", tkvEsc(this.c.money(P.acOf(p.id, this.c.today)))]] : [])].map(([k, v]) => [tkvEsc(this.t(k!)), v!]);
    const line = `<svg class="tv-burn" viewBox="0 0 130 60" preserveAspectRatio="none" role="img" aria-label="${tkvEsc(`${this.t("tv_burn")}: ${b.map((x) => x.open).join(", ")}`)}"><rect class="tv-all" width="130" height="60"/><polyline points="${b.map((x, i) => `${i * 10},${58 - Math.floor(x.open * 54 / top)}`).join(" ")}"/></svg><p class="note">${this.day(b[0]!.day)}: ${b[0]!.open} · ${this.day(b[13]!.day)}: ${b[13]!.open}</p>`;
    const fields = T.fields.get(p.id) ?? [], cols = T.columnsOf(p.id), kinds = PROJECT.work.field_kinds.map((k) => [k, this.t(TKV_FIELD[k]!)] as [string, string]);
    const setup = may ? `${this.section("of_page_crm_fields", `${fields.length ? this.table(["wf_f_name", "of_col_type", ""], fields.map((f) => [`${tkvEsc(f.name)}${f.options.length ? `<br><span class="note">${tkvEsc(f.options.join(", "))}</span>` : ""}`, tkvEsc(this.t(TKV_FIELD[f.kind]!)), this.btn(`nofield:${f.id}`, "acl_unlink", "link")])) : ""}<div class="acl-form">${this.field("tvNf", "nf", "wf_f_name", "sch_room")}${this.select("tvNk", "nk", "of_col_type", kinds)}${this.val("nk", kinds) === "choice" ? this.field("tvNo2", "nopt", "cpq_f_options", "tv_hint_tags") : ""}</div>${this.bar([this.btn("newfield", "ex_add_line", "primary")])}`)}
      ${this.section("of_col_column", `${this.table(["wf_f_name", "wk_col_state", "ex_f_limit", ""], cols.map((x) => [tkvEsc(this.colName(x)), tkvEsc(this.t(TKV_STATE[x.state]!)), x.limit ? String(x.limit) : "–", cols.filter((y) => y.state === x.state).length > 1 ? this.btn(`nocol:${x.id}`, "acl_unlink", "link") : ""]))}<div class="acl-form">${this.field("tvCn", "cn", "wf_f_name", "tv_hint_change")}${this.select("tvCs2", "cst", "wk_col_state", this.stateOpts().filter(([k]) => k !== "cancelled"))}${this.field("tvCl", "cl", "ex_f_limit", "po_hint_days", { mode: "numeric" })}</div>${this.bar([this.btn("newcol", "ex_add_line", "primary")])}
        <div class="acl-form">${this.select("tvLc", "lc", "of_col_column", cols.map((x) => [x.id, this.colName(x)]))}${this.field("tvLl", "ll", "ex_f_limit", "po_hint_days", { mode: "numeric" })}</div>${this.bar([this.btn("limit", "acl_save")])}`)}
      ${this.section("tv_save_template", `<div class="acl-form">${this.field("tvTn", "tn", "wf_f_name", "po_hint_name")}</div>${this.bar([this.btn("template", "acl_save", "primary")])}`)}` : "";
    return `${this.top("pj_projects", false)}${this.bar([this.btn("shut", "pp_go_back"), this.btn(`see:${p.id}`, "po_tasks")])}<h2>${tkvEsc(p.name)}</h2>${may ? `${this.area("tvGoal", "goal", "cs_f_goal", "tv_hint_goal")}${this.bar([this.btn("goal", "acl_save", "primary")])}` : goal ? `<p>${tkvEsc(goal)}</p>` : ""}${this.table(["wk_col_part", "wk_col_value"], facts)}
      ${this.section("view_chart", `${this.bars("wk_col_state", T.count(l, "state").map(([k, n]) => [this.t(TKV_STATE[k]!), n]))}${this.bars("tv_assignee", T.count(l, "owner").map(([k, n]) => [this.name(k || null), n]))}${this.bars("of_col_priority", T.count(l, "priority").map(([k, n]) => [this.t(TKV_PRIO[k]!), n]))}<h3>${tkvEsc(this.t("tv_burn"))}</h3>${line}`)}${setup}`;
  }
  private colName(x: TkColumn): string { return x.name || this.t(TKV_STATE[x.state]!); }

  // ---- the list -------------------------------------------------------------------------------------------------------------------
  private filter(): TkFilter {
    const f = this.f; return { project: f["fall"] === "all" ? "" : this.proj?.id ?? "", text: f["fq"] ?? "", owner: f["fo"] ?? "", state: f["fs"] === "open" ? "" : f["fs"] ?? "", open: f["fs"] === "open" || f["fs"] === undefined, when: (f["fw"] ?? "") as "", priority: f["fp"] ?? "", type: f["fk"] ?? "", tag: f["fg"] ?? "" };
  }
  private stateOpts(): [string, string][] { return TK_STATES.map((s) => [s, this.t(TKV_STATE[s]!)]); }
  private prioOpts(): [string, string][] { return ["normal", ...TK_PRIOS.filter((p) => p !== "normal")].map((p) => [p, this.t(TKV_PRIO[p]!)]); }
  private filterBar(): string {
    const all: [string, string] = ["", this.t("of_filter_all")], tags = [...new Set(this.T.cards.filter((c) => this.T.seesCard(c, this.who)).flatMap((c) => c.tags))].sort(), mine = this.T.saved.filter((x) => x.who === this.who);
    return `<details class="of-more"${this.f["fopen"] === "1" ? " open" : ""}><summary>${tkvEsc(this.t("tv_filter"))}</summary><div class="acl-form">${this.field("tvFq", "fq", "action_search", "po_hint_task")}
      ${this.select("tvFa", "fall", "wk_col_project", [["one", this.proj?.name ?? "–"], ["all", this.t("of_filter_all")]])}${this.select("tvFs", "fs", "wk_col_state", [["open", this.t("acl_col_open")], all, ...this.stateOpts()])}
      ${this.select("tvFo", "fo", "tv_assignee", [all, ["-", this.t("tv_unassigned")], ...this.port.folk().map(([id, nm]) => [id, nm] as [string, string])])}
      ${this.select("tvFw", "fw", "tv_due", [all, ["late", this.t("of_case_late")], ["risk", this.t("wk_at_risk")], ["week", this.t("wk_bucket_this_week")], ["none", this.t("wk_bucket_no_date")]])}
      ${this.select("tvFp", "fp", "of_col_priority", [all, ...TK_PRIOS.map((p) => [p, this.t(TKV_PRIO[p]!)] as [string, string])])}${this.select("tvFk", "fk", "of_col_type", [all, ...TK_TYPES.map((p) => [p, this.t(TKV_TYPE[p]!)] as [string, string])])}
      ${tags.length ? this.select("tvFg", "fg", "tv_tags", [all, ...tags.map((x) => [x, x] as [string, string])]) : ""}</div>${this.bar([this.btn("clear", "pin_clear")])}<div class="acl-form">${this.field("tvSn", "sn", "wf_f_name", "wk_page_pj_mywork")}</div>${this.bar([this.btn("savef", "acl_save")])}${mine.length ? `<ul class="rows lr-rows">${mine.map((x) => `<li><div><button class="link" data-act="wk:tv:usef:${x.id}">${tkvEsc(x.name)}</button></div>${this.btn(`nof:${x.id}`, "acl_unlink", "link")}</li>`).join("")}</ul>` : ""}</details>`;
  }
  private grid(): DataGrid {
    const p = this.proj!, cols: GridCol[] = [{ key: "title", label: "wk_col_task", kind: "text", hint: "po_hint_task" }, { key: "owner", label: "tv_assignee", kind: "choice", options: [["", this.t("tv_unassigned")], ...this.folkOf(p.id)] },
      { key: "due", label: "tv_due", kind: "date", hint: "of_hint_date" }, { key: "priority", label: "of_col_priority", kind: "choice", options: this.prioOpts() }];
    const g = new DataGrid("tvg", cols, 0, { owner: "", priority: "normal" }); g.rows = this.g.rows.length ? this.g.rows : [{ title: "", owner: "", due: "", priority: "normal" }]; this.g = g; return g;
  }
  private addForm(): string { const p = this.proj; return p && (this.P.mayPlan(p.id, this.who) || this.T.team(p.id).includes(this.who)) ? this.section("po_add_tasks", `${this.grid().html(this.c.t, tkvEsc, "wk:tv:grid")}${this.bar([this.btn("add", "po_add_tasks", "primary")])}`) : ""; }
  private tasksPage(): string {
    const T = this.T, late = T.late(), risk = T.atRisk(), sorts: [string, string][] = [["due", this.t("tv_due")], ["priority", this.t("of_col_priority")], ["state", this.t("wk_col_state")], ["owner", this.t("tv_assignee")], ["title", this.t("wf_f_name")]];
    const by = this.val("fsort", sorts), group = this.f["fgroup"] ?? "", list = T.sort(T.find(this.filter(), this.who), by), many = this.f["fall"] === "all";
    const key = (c: TkCard): string => group === "state" ? this.t(TKV_STATE[c.state]!) : group === "owner" ? this.name(c.owner) : group === "priority" ? this.t(TKV_PRIO[c.priority]!) : group === "project" ? this.pname(c.project) : "";
    const row = (c: TkCard): string[] => [`<div class="tv-pick"><label class="of-check"><input type="checkbox" data-act="wk:tv:tick:${tkvEsc(c.id)}"${this.picks.has(c.id) ? " checked" : ""} aria-label="${tkvEsc(this.t("rd_choose"))}: ${tkvEsc(c.title)}"></label>${this.opener(c)}</div>${this.flags(c, late, risk)}${this.small(c, many)}`, tkvEsc(this.name(c.owner)), this.day(c.due), tkvEsc(this.t(TKV_PRIO[c.priority]!)), tkvEsc(this.t(TKV_STATE[c.state]!))];
    const head = ["wk_col_task", "tv_assignee", "tv_due", "of_col_priority", "wk_col_state"], groups = new Map<string, TkCard[]>(); for (const c of list) groups.set(key(c), [...(groups.get(key(c)) ?? []), c]);
    const body = [...groups].map(([k, l]) => `${group ? `<h2>${tkvEsc(k)} (${l.length})</h2>` : ""}${this.table(head, l.map(row))}`).join("");
    const all: [string, string] = ["", "–"];
    const bulk = this.picks.size ? this.section("dp_chosen", `<div class="acl-form">${this.select("tvBs", "bs", "wk_col_state", [all, ...this.stateOpts()])}${this.select("tvBo", "bo", "tv_assignee", [all, ...this.port.folk().map(([id, nm]) => [id, nm] as [string, string])])}${this.select("tvBp", "bp", "of_col_priority", [all, ...TK_PRIOS.map((p) => [p, this.t(TKV_PRIO[p]!)] as [string, string])])}${this.field("tvBd", "bd", "tv_due", "of_hint_date", { type: "date" })}</div>${this.bar([this.btn("bulk", "bu_change", "primary"), this.btn("untick", "acl_choose_none")])}`, undefined, { n: this.picks.size }) : "";
    return `${this.top("pj_tasks")}${this.filterBar()}<div class="acl-form">${this.select("tvSo", "fsort", "hb_sort", sorts)}${this.select("tvGr", "fgroup", "tv_group", [["", "–"], ["state", this.t("wk_col_state")], ["owner", this.t("tv_assignee")], ["priority", this.t("of_col_priority")], ["project", this.t("wk_col_project")]])}</div>
      ${bulk}${list.length ? body + (this.picks.size ? "" : this.bar([this.btn("tickall", "acl_choose_all")])) : this.none("wk_nothing_here")}${this.addForm()}${this.binHtml()}`;
  }
  private binHtml(): string {
    const T = this.T, l = T.bin.filter((x) => T.seesCard(x.card, this.who) && (x.by === this.who || this.P.mayPlan(x.card.project, this.who))); if (!l.length) return "";
    return this.section("pt_ps_removed", `<ul class="rows lr-rows">${l.map((x) => `<li><div>${tkvEsc(x.card.title)} <span class="note">${tkvEsc(this.name(x.by))} · ${this.day(x.day)}</span></div>${this.btn(`restore:${x.card.id}`, "tv_restore")}</li>`).join("")}</ul>`);
  }
  private small(c: TkCard, project = false): string {
    const k = this.T.children(c.id), bits = [project ? this.pname(c.project) : "", c.type !== "task" ? this.t(TKV_TYPE[c.type]!) : "", c.parent ? `${this.t("crl_f_parent")}: ${this.T.card(c.parent)?.title ?? ""}` : "", c.steps.length ? this.t("wk_tasks_count", { done: c.steps.filter((s) => s.done).length, n: c.steps.length }) : "", k.length ? `${this.t("tv_tasks_below")}: ${k.length}` : "", ...c.tags];
    const b = this.T.blockers(c); if (b.length) bits.push(`${this.t("tv_blocked")}: ${b.map((x) => x.title).join(", ")}`);
    const x = bits.filter(Boolean); return x.length ? `<br><span class="note">${tkvEsc(x.join(" · "))}</span>` : "";
  }

  // ---- the board, the calendar and the timeline ------------------------------------------------------------------------------------
  private boardPage(): string {
    const T = this.T, p = this.proj; if (!p) return `${this.top("pj_board")}${this.none()}`;
    const late = T.late(), risk = T.atRisk(), f = { ...this.filter(), project: p.id, state: "", open: false }, list = T.sort(T.find(f, this.who), "own");
    const card = (c: TkCard, ids: string[]): string => { const may = T.mayChange(c, this.who), go = this.next(c);
      return `<div class="card"${may ? ` draggable="true" data-drag="${tkvEsc(c.id)}"` : ""}><strong>${this.opener(c)}</strong>${this.flags(c, late, risk)}<span class="note">${tkvEsc(this.name(c.owner))}${c.due ? ` · ${this.day(c.due)}${c.time ? ` ${c.time}` : ""}` : ""}${c.priority !== "normal" ? ` · ${tkvEsc(this.t(TKV_PRIO[c.priority]!))}` : ""}</span>${this.small(c)}
        ${may && T.columnsOf(p.id).some((x) => x.name) ? this.colSelect(c) : ""}${may ? go.map(([s, w], i) => this.btn(`go:${c.id}:${s}`, w, i ? "secondary" : "primary")).join("") : ""}${may && ids.length > 1 && ids[0] !== c.id ? this.btn(`up:${c.id}`, "fw_move_up", "link") : ""}</div>`; };
    const cols = T.columnsOf(p.id).map((x) => { const l = list.filter((c) => T.colOf(c) === x.id && c.state !== "cancelled"), ids = l.map((c) => c.id), over = !!x.limit && l.length > x.limit; return `<div class="of-col" data-drop="wk:tv:drop:${tkvEsc(x.id)}"><h2>${tkvEsc(this.colName(x))} (${l.length}${x.limit ? `/${x.limit}` : ""})${over ? ` <span class="tv-risk">${tkvEsc(this.t("ex_flag_over_limit"))}</span>` : ""}</h2>${l.map((c) => card(c, ids)).join("") || this.none()}</div>`; }).join("");
    return `${this.top("pj_board")}${this.filterBar()}<div class="of-board">${cols}</div>${this.addForm()}`;
  }
  /** Own columns: choosing one by hand does what dragging does. */
  private colSelect(c: TkCard): string { const l = this.T.columnsOf(c.project), v = this.T.colOf(c); return `<label class="of-field" for="tvcol-${c.id}"><span>${tkvEsc(this.t("of_col_column"))}</span><select id="tvcol-${c.id}" data-in="wk:tv:col:${c.id}">${l.map((x) => `<option value="${tkvEsc(x.id)}"${x.id === v ? " selected" : ""}>${tkvEsc(this.colName(x))}</option>`).join("")}</select></label>`; }
  /** The moves offered on a card: the usual next one first. */
  private next(c: TkCard): [string, string][] {
    const free = !this.T.blockers(c).length && !this.T.children(c.id).some((k) => k.state !== "done" && k.state !== "cancelled");
    const all: Record<string, [string, string][]> = { todo: [["doing", "wk_start"]], doing: [...(free ? [["done", "po_mark_done"] as [string, string]] : []), ["waiting", "wk_task_waiting"]], waiting: [["doing", "wk_start"]], done: [["doing", "cc_to_open"]], cancelled: [["todo", "cc_to_open"]] };
    return all[c.state] ?? [];
  }
  private calendarPage(): string {
    const wk = this.f["cv"] === "week", T = this.T, y = Number(this.month.slice(0, 4)), m = Number(this.month.slice(5)), first = `${this.month}-01`, next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`, end = dayNumber(`${next}-01`);
    const list = T.find({ ...this.filter(), state: "", open: false, when: "" }, this.who).filter((c) => c.due && c.state !== "cancelled"), late = T.late(), from = dayNumber(wk ? this.week : tkvMonday(first)), cells: string[] = [];
    for (let d = from; wk ? d < from + 7 : d < end || (d - from) % 7; d++) {
      const iso = fromDayNumber(d), l = list.filter((c) => c.due === iso), out = !wk && iso.slice(0, 7) !== this.month;
      cells.push(`<td class="tv-day${l.length ? "" : " tv-empty"}${out ? " tv-out" : ""}${iso === this.c.today ? " tv-today" : ""}"><span class="tv-num"><span class="tv-short">${Number(iso.slice(8))}</span><span class="tv-long">${tkvEsc(this.t(TKV_DAYS[(d - from) % 7]!))} <span dir="ltr">${iso}</span></span></span>${l.map((c) => `${this.opener(c)}${late.has(c.id) ? alertTagHtml(this.t, "overdue") : ""}${c.state === "done" ? `<span class="note">${tkvEsc(this.t("wk_task_done"))}</span>` : ""}`).join("")}</td>`);
    }
    const any = list.some((c) => (wk ? c.due! >= this.week && dayNumber(c.due!) < from + 7 : c.due!.slice(0, 7) === this.month));
    return `${this.top("pj_calendar")}${this.filterBar()}<div class="tv-cal"><div class="acl-form">${this.select("tvCv", "cv", "chart_view", [["month", this.t("gl_col_month")], ["week", this.t("bu_col_week")]])}</div><h2 dir="ltr">${tkvEsc(wk ? this.week : this.month)}</h2>${this.bar([this.btn(`${wk ? "week" : "month"}:-1`, "bo_before"), this.btn(`${wk ? "week" : "month"}:0`, "dp_today"), this.btn(`${wk ? "week" : "month"}:1`, "bo_after")])}
      <table class="tv-grid"><thead><tr>${TKV_DAYS.map((w) => `<th scope="col">${tkvEsc(this.t(w))}</th>`).join("")}</tr></thead><tbody>${cells.map((x, i) => `${i % 7 ? "" : "<tr>"}${x}${i % 7 === 6 ? "</tr>" : ""}`).join("")}</tbody></table>${any ? "" : this.none("wk_nothing_here")}</div>${this.addForm()}`;
  }
  private timelinePage(): string {
    const T = this.T, p = this.proj; if (!p) return `${this.top("pj_timeline")}${this.none()}`;
    const list = T.sort(T.cards.filter((c) => c.project === p.id && c.state !== "cancelled" && c.due), "due"), crit = new Set(this.P.critical(p.id).map((t) => t.id)), may = this.P.mayPlan(p.id, this.who), kept = T.hasPlan(p.id);
    if (!list.length) return `${this.top("pj_timeline")}${this.none("wk_nothing_here")}${this.addForm()}`;
    const days = list.flatMap((c) => [dayNumber(c.start ?? c.due!), dayNumber(c.due!)]), a = Math.min(...days, dayNumber(this.c.today)), n = Math.max(...days, dayNumber(this.c.today)) - a + 1, now = dayNumber(this.c.today) - a;
    const rows = list.map((c) => { const s = dayNumber(c.start ?? c.due!) - a, e = dayNumber(c.due!) - a + 1, mv = T.moved(c), cls = c.state === "done" ? "tv-done" : crit.has(c.id) ? "tv-crit" : "tv-bar";
      return [`<span class="note">${list.indexOf(c) + 1}</span> ${this.opener(c)}${crit.has(c.id) ? `<br><strong class="note">${tkvEsc(this.t("wk_critical"))}</strong>` : ""}${this.small(c)}`, this.day(c.start ?? c.due), this.day(c.due), `<svg class="tv-line" viewBox="0 0 ${n} 10" preserveAspectRatio="none" aria-hidden="true"><rect class="tv-all" width="${n}" height="10"/><rect class="${cls}" x="${s}" y="2" width="${e - s}" height="6"/><rect class="tv-now" x="${now}" width="${Math.max(0.15, n / 300)}" height="10"/></svg>`,
        ...(kept ? [mv === null ? "–" : mv > 0 ? tkvEsc(this.t("dl_slipped_days", { n: mv })) : mv < 0 ? tkvEsc(this.t("tv_earlier", { n: -mv })) : "0"] : [])]; });
    const crit2 = this.P.projectFinish(p.id), move = list.filter((c) => !c.plan && T.mayChange(c, this.who));
    return `${this.top("pj_timeline")}${crit2 ? `<p>${tkvEsc(this.t("po_finish", { day: crit2, n: crit.size }))}</p>` : ""}${this.gantt(list, crit, a, n)}${this.table(["wk_col_task", "po_col_start", "po_col_finish", "wk_col_dates", ...(kept ? ["tv_against"] : [])], rows)}
      ${may ? this.bar([this.btn("keep", "tv_keep")]) : ""}
      ${move.length ? this.section("tv_slide", `<div class="acl-form">${this.select("tvSt", "slt", "wk_col_task", move.map((c) => [c.id, c.title]))}${this.field("tvSd", "sld", "wk_col_days", "po_hint_lag", { mode: "numeric" })}</div>${this.bar([this.btn("slide", "acl_save", "primary")])}`, "tv_slide_rule") : ""}${this.addForm()}`;
  }

  /** All bars in one picture with a line from each task to what waits on it; the numbers are the rows of the table below. */
  private gantt(l: TkCard[], crit: Set<string>, a: number, n: number): string {
    const h = 20, X = (d: number): number => 24 + Math.floor((d - a) * 330 / n), end = (c: TkCard): number => X(dayNumber(c.due!) + 1), beg = (c: TkCard): number => X(dayNumber(c.start ?? c.due!)), at = new Map(l.map((c, i) => [c.id, i])), H = l.length * h;
    const lines = l.flatMap((c, i) => c.waits.filter((w) => at.has(w)).map((w) => { const j = at.get(w)!, x1 = end(l[j]!), y1 = j * h + 10, x2 = beg(c), y2 = i * h + 10, m = Math.max(x1 + 3, Math.min(x2 - 3, x1 + 6)); return `<path class="tv-link" d="M${x1} ${y1}H${m}V${y2}H${x2}"/>`; })).join("");
    return `<svg class="tv-gantt" dir="ltr" viewBox="0 0 360 ${H}" role="img" aria-label="${tkvEsc(this.t("wk_page_pj_timeline"))}"><rect class="tv-all" x="24" width="330" height="${H}"/><rect class="tv-now" x="${X(dayNumber(this.c.today))}" width="1" height="${H}"/>${l.map((c, i) => `<text x="2" y="${i * h + 14}">${i + 1}</text><rect class="${c.state === "done" ? "tv-done" : crit.has(c.id) ? "tv-crit" : "tv-bar"}" x="${beg(c)}" y="${i * h + 5}" width="${Math.max(3, end(c) - beg(c))}" height="10" rx="2"/>`).join("")}${lines}</svg>`;
  }

  // ---- my work ---------------------------------------------------------------------------------------------------------------------
  private myPage(): string {
    const T = this.T, mine = T.mine(this.who), risk = T.atRisk(), news = T.news(this.who), run = T.timers.get(this.who), load = T.load(this.week, this.who), mayAll = this.P.role(this.who) !== "team_member";
    const li = (c: TkCard): string => `<li><div>${this.opener(c)}${c.due ? ` · ${this.day(c.due)}` : ""}${risk.has(c.id) ? ` <span class="tv-risk">${tkvEsc(this.t("wk_at_risk"))}</span>` : ""}<br><span class="note">${tkvEsc(this.pname(c.project))}</span></div>${this.acts([...this.next(c).slice(0, 1).map(([s, w]) => this.btn(`go:${c.id}:${s}`, w, "primary")), run || !c.project ? "" : this.btn(`timer:${c.id}`, "tv_timer")])}</li>`;
    const newsHtml = news.length ? this.section("ld_st_new", `<ul class="rows lr-rows">${news.slice(0, 20).map((x) => `<li><div>${tkvEsc(this.t(TKV_NEWS[x.what], { name: this.name(x.by) }))} ${this.opener(T.card(x.card)!)} <span class="note">${this.day(x.day)}</span></div></li>`).join("")}</ul>${this.bar([this.btn("read", "ntf_mark_all")])}`) : "";
    const parts = Object.entries(mine).filter(([, l]) => l.length).map(([b, l]) => `<h2>${tkvEsc(this.t(`wk_bucket_${b}`))} (${l.length})</h2><ul class="rows lr-rows">${l.map(li).join("")}</ul>`).join("");
    const loads = load.filter((x) => mayAll || x.person === this.who);
    return `${this.top("pj_mywork", false)}${this.timerHtml()}${newsHtml}${parts || this.none("wk_nothing_here")}${this.section("tv_private", `<div class="acl-form">${this.field("tvPv", "pv", "wk_col_task", "tv_hint_private")}${this.field("tvPd", "pd", "tv_due", "of_hint_date", { type: "date" })}</div>${this.bar([this.btn("private", "ex_add_line", "primary")])}`)}${this.section("wk_workload", `${this.weekBar()}${loads.length ? this.table(["wk_col_person", "wk_col_tasks", "wk_col_planned", "po_f_capacity", "wk_col_over"], loads.map((x) => [tkvEsc(this.name(x.person)), String(x.cards), this.h(x.planned), this.h(x.can), x.over ? `<strong>${this.h(x.over)}</strong>` : "0"])) : this.none()}`)}`;
  }
  private h(min: number): string { return tkvEsc(min % 60 ? `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}` : this.t("wk_hours", { n: min / 60 })); }
  private weekBar(): string { return `<p>${tkvEsc(this.t("bu_col_week"))} ${this.day(this.week)}</p>${this.bar([this.btn("week:-1", "bo_before"), this.btn("week:0", "wk_bucket_this_week"), this.btn("week:1", "bo_after")])}`; }
  private timerHtml(): string { const r = this.T.timers.get(this.who); return r ? this.section("wk_col_time", `<p>${tkvEsc(this.T.card(r.card)?.title ?? "")} · ${tkvEsc(this.t("wk_minutes", { n: Math.max(0, this.now() - r.from) }))}</p><div class="acl-form">${this.select("tvTb", "tb", "wk_col_billable", [["1", this.t("wk_billable")], ["0", this.t("wk_not_billable")]])}</div>${this.bar([this.btn("stop", "ag_stop", "primary"), this.btn("notimer", "tv_drop", "link")])}`) : ""; }

  // ---- time --------------------------------------------------------------------------------------------------------------------------
  private logForm(cards: TkCard[], one = false): string {
    return `<div class="acl-form">${one ? "" : this.select("tvLt", "lt", "wk_col_task", cards.map((c) => [c.id, `${this.P.project(c.project)!.code} · ${c.title}`]))}${this.field("tvLd", "ld", "po_col_day", "of_hint_date", { type: "date" })}${this.field("tvLm", "lm", "sn_f_minutes", "po_hint_minutes", { mode: "numeric" })}${this.select("tvLb", "lb", "wk_col_billable", [["1", this.t("wk_billable")], ["0", this.t("wk_not_billable")]])}</div>${this.bar([this.btn("log", "tv_log", "primary")])}`;
  }
  private timePage(): string {
    const T = this.T, P = this.P, p = this.proj, mine = T.cards.filter((c) => T.sees(c.project, this.who) && c.project && !P.ended(P.project(c.project)!) && c.state !== "cancelled" && T.team(c.project).includes(this.who)), res = P.resources.some((r) => r.person === this.who), s = T.sheet(this.who, this.week), money = P.seesMoney(this.who);
    const wait = P.actuals.filter((a) => a.source === "time" && !a.approvedBy && !a.refusedBy && T.sees(a.project, this.who) && P.mayPlan(a.project, this.who)), own = (a: { resource: string | null; by: string }): boolean => a.by === this.who || P.resource(a.resource!)?.person === this.who;
    const sheet = res ? this.section("wk_col_time", `${this.weekBar()}${s.rows.length ? this.table(["wk_col_task", ...TKV_DAYS, "of_total"], [...s.rows.map((r) => [tkvEsc(r.title), ...r.days.map((m) => (m ? this.h(m) : "–")), `<strong>${this.h(r.total)}</strong>`]), [`<strong>${tkvEsc(this.t("of_total"))}</strong>`, ...s.days.map((m) => (m ? this.h(m) : "–")), `<strong>${this.h(s.total)}</strong>`]]) : this.none()}${s.waiting ? `<p class="note">${tkvEsc(this.t("wk_waiting_approval"))}: ${s.waiting}</p>` : ""}`) : "";
    const rows = wait.map((a) => [`${tkvEsc(P.resource(a.resource!)?.name ?? "")}<br><span class="note">${tkvEsc(P.project(a.project)!.name)}</span>`, tkvEsc(a.text), this.day(a.day), this.h(a.minutes), tkvEsc(this.t(a.billable ? "wk_billable" : "wk_not_billable")),
      own(a) ? tkvEsc(this.t("wk_waiting")) : this.open === `no:${a.id}` ? "" : this.acts([this.btn(`yes:${a.id}`, "wk_approve", "primary"), this.btn(`no:${a.id}`, "wk_refuse")])]);
    const no = wait.find((a) => this.open === `no:${a.id}`);
    const due = p && money && p.billing === "time_materials" ? P.due(p.id, this.c.today) : [], sum = due.reduce((n, l) => n + l.amount, 0);
    return `${this.top("pj_time")}${this.timerHtml()}${res && mine.length ? this.section("tv_log", this.logForm(mine)) : ""}${sheet}
      ${wait.length ? this.section("wk_waiting_approval", `${this.table(["wk_col_person", "wk_col_task", "po_col_day", "wk_col_time", "wk_col_billable", ""], rows)}${no ? `<div class="acl-form">${this.field("tvNo", "no", "of_credit_reason", "wf_hint_reason")}</div>${this.bar([this.btn(`noyes:${no.id}`, "wk_refuse", "primary"), this.btn("shut", "po_cancel_bill")])}` : ""}`) : ""}
      ${sum ? this.section("po_due", `<p>${tkvEsc(this.t("po_due_total", { amount: this.c.money(sum) }))}</p>${P.mayPlan(p!.id, this.who) ? this.bar([this.btn("bill", "po_prepare_bill", "primary")]) : ""}`) : ""}`;
  }

  // ---- one task ------------------------------------------------------------------------------------------------------------------------
  private load(c: TkCard): void {
    const f = this.f; if (f["cid"] === c.id) return;
    Object.assign(f, { cid: c.id, ct: c.title, cx: c.text, ck: c.type, cp: c.priority, co: c.owner ?? "", cs: c.start ?? "", cd: c.due ?? "", ce: c.estimate ? String(c.estimate) : "", cu: c.parent ?? "", cg: c.guests ? "1" : "0", cr: c.repeat, cw: c.wbs, ca: c.tags.join(", "), ci: c.time ?? "", mv: "", ...Object.fromEntries((this.T.fields.get(c.project) ?? []).map((x) => [`o:${x.id}`, c.fields[x.id] ?? ""])), st: "", sub: "", nt: "", nm: "", ng: "0", won: "", ld: "", lm: "" });
  }
  private cardPage(page: string, c: TkCard): string {
    this.load(c); const T = this.T, may = T.mayChange(c, this.who), p = this.P.project(c.project), late = T.late(), risk = T.atRisk(), folk = p ? this.folkOf(p.id) : [], blk = T.blockers(c), kids = T.children(c.id), none: [string, string] = ["", "–"];
    const count: Record<string, number> = { steps: c.steps.length + kids.length, notes: T.notes.filter((n) => n.card === c.id && !n.back).length };
    const tabs = `<div class="acl-acts" role="group" aria-label="${tkvEsc(c.title)}">${TKV_TABS.filter((k) => p || k !== "time").map((k) => `<button class="${k === this.tab ? "primary" : "secondary"}" aria-pressed="${k === this.tab}" data-act="wk:tv:tab:${k}">${tkvEsc(this.t(TKV_TAB[k]!))}${count[k] ? ` (${count[k]})` : ""}</button>`).join("")}</div>`;
    const go = may ? this.acts([...this.next(c).map(([s, w], i) => this.btn(`go:${c.id}:${s}`, w, i ? "secondary" : "primary")), !c.plan && (c.state === "todo" || c.state === "doing" || c.state === "waiting") ? this.btn(`go:${c.id}:cancelled`, "po_cancel_bill") : ""]) : "";
    let body = "";
    if (this.tab === "about") {
      const parents = T.cards.filter((x) => x.project === c.project && x.id !== c.id && x.state !== "cancelled").map((x) => [x.id, x.title] as [string, string]);
      body = may ? `<div class="acl-form">${this.field("tvCt", "ct", "wf_f_name", "po_hint_task")}${p ? this.select("tvCo", "co", "tv_assignee", [["", this.t("tv_unassigned")], ...folk]) : ""}${this.select("tvCp", "cp", "of_col_priority", TK_PRIOS.map((x) => [x, this.t(TKV_PRIO[x]!)] as [string, string]))}${this.select("tvCk", "ck", "of_col_type", TK_TYPES.map((x) => [x, this.t(TKV_TYPE[x]!)] as [string, string]))}
          ${c.plan ? "" : this.field("tvCs", "cs", "po_f_start", "of_hint_date", { type: "date" }) + this.field("tvCd", "cd", "tv_due", "of_hint_date", { type: "date" })}${this.field("tvCe", "ce", "tv_estimate_min", "po_hint_minutes", { mode: "numeric" })}${c.plan ? "" : this.select("tvCr", "cr", "tv_repeat", TK_REPEATS.map((x) => [x, x ? this.t(TKV_REPEAT[x]!) : "–"] as [string, string]))}
          ${this.field("tvCi", "ci", "tv_time", "dr_hint_time", { type: "time" })}${(T.fields.get(c.project) ?? []).map((x) => this.ownField(x)).join("")}${this.select("tvCu", "cu", "crl_f_parent", [none, ...parents])}${c.plan || !p ? "" : this.select("tvCw", "cw", "po_f_wbs", this.P.leaves(p.id).map((e) => [e.code, `${e.code} · ${e.name}`] as [string, string]))}${this.field("tvCa", "ca", "tv_tags", "tv_hint_tags")}${p ? this.select("tvCg", "cg", "tv_for_guests", [["0", this.t("fb_no")], ["1", this.t("fb_yes")]]) : ""}</div>
          ${folk.length ? `<fieldset class="tv-who"><legend>${tkvEsc(this.t("tv_helpers"))}</legend>${folk.filter(([id]) => id !== c.owner).map(([id, nm]) => `<label class="of-check"><input type="checkbox" data-act="wk:tv:helper:${tkvEsc(id)}"${c.helpers.includes(id) ? " checked" : ""}><span>${tkvEsc(nm)}</span></label>`).join("")}</fieldset>` : ""}
          ${this.area("tvCx", "cx", "acl_f_desc", "tv_hint_update")}${c.plan ? `<p class="note">${tkvEsc(this.t("tv_why_plan_days"))} ${this.day(c.start)} – ${this.day(c.due)}</p>` : ""}${this.bar([this.btn("save", "acl_save", "primary"), this.btn(`copy:${c.id}`, "tv_duplicate"), c.plan ? "" : this.open2("rm", "acl_unlink", `rm:${c.id}`)])}
          ${this.section("tv_blocked", `${c.waits.length ? `<ul class="rows lr-rows">${c.waits.map((w) => T.card(w)).filter(Boolean).map((w) => `<li><div>${this.opener(w!)} · ${tkvEsc(this.t(TKV_STATE[w!.state]!))}</div>${this.btn(`unwait:${c.id}:${w!.id}`, "acl_unlink", "link")}</li>`).join("")}</ul>` : this.none()}<div class="acl-form">${this.select("tvWo", "won", "wk_col_task", [none, ...parents.filter(([id]) => !c.waits.includes(id))])}</div>${this.bar([this.btn("wait", "po_add_link")])}`)}${c.plan ? "" : this.section("tv_move_project", `<div class="acl-form">${this.select("tvMv", "mv", "po_f_project", [none, ...this.projects().filter((x) => x.id !== c.project).map((x) => [x.id, `${x.code} · ${x.name}`] as [string, string])])}</div>${this.bar([this.btn("moveto", "wh_move", "primary")])}`)}`
        : `<p>${tkvEsc(c.text)}</p>${this.table(["wk_col_part", "wk_col_value"], [[tkvEsc(this.t("tv_assignee")), tkvEsc(this.name(c.owner))], [tkvEsc(this.t("tv_due")), this.day(c.due)], [tkvEsc(this.t("of_col_priority")), tkvEsc(this.t(TKV_PRIO[c.priority]!))], [tkvEsc(this.t("of_col_type")), tkvEsc(this.t(TKV_TYPE[c.type]!))]])}`;
    } else if (this.tab === "steps") {
      const st = c.steps.map((s, i) => `<li><label class="of-check"><input type="checkbox" data-act="wk:tv:step:${i}"${s.done ? " checked" : ""}${may ? "" : ` disabled data-why="po_why_role"`}><span>${tkvEsc(s.text)}</span></label>${may ? this.acts([this.btn(`steptask:${i}`, "tv_step_task", "link"), this.btn(`stepno:${i}`, "acl_unlink", "link")]) : ""}</li>`).join("");
      body = `${this.section("wf_col_checklist", `${st ? `<ul class="rows lr-rows">${st}</ul>` : this.none()}${may ? `<div class="acl-form">${this.field("tvSs", "st", "of_item", "po_hint_task")}</div>${this.bar([this.btn("stepadd", "ex_add_line", "primary")])}` : ""}`)}
        ${this.section("tv_tasks_below", `${kids.length ? `<ul class="rows lr-rows">${kids.map((k) => `<li><div>${this.opener(k)} · ${tkvEsc(this.name(k.owner))} · ${tkvEsc(this.t(TKV_STATE[k.state]!))}</div></li>`).join("")}</ul>` : this.none()}${may ? `<div class="acl-form">${this.field("tvSb", "sub", "wk_col_task", "po_hint_task")}</div>${this.bar([this.btn("subadd", "ex_add_line", "primary")])}` : ""}`)}`;
    } else if (this.tab === "notes") {
      const l = T.notes.filter((n) => n.card === c.id);
      body = `${l.length ? `<ul class="rows lr-rows">${l.map((n) => `<li><div><strong>${tkvEsc(this.name(n.by))}</strong> <span class="note">${this.day(n.day)}${n.guests ? ` · ${tkvEsc(this.t("tv_for_guests"))}` : ""}${n.mentions.length ? ` · ${tkvEsc(n.mentions.map((m) => this.name(m)).join(", "))}` : ""}</span><p>${n.back ? `<span class="note">${tkvEsc(this.t("tv_note_gone"))}</span>` : tkvEsc(n.text)}</p></div>${n.by === this.who && !n.back ? this.btn(`back:${n.id}`, "gl_delete_record", "link") : ""}</li>`).join("")}</ul>` : this.none()}
        ${this.area("tvNt", "nt", "tv_comment", "tv_hint_update")}<div class="acl-form">${this.select("tvNm", "nm", "tv_mention", [none, ...folk.filter(([id]) => id !== this.who)])}${c.guests ? this.select("tvNg", "ng", "tv_for_guests", [["0", this.t("fb_no")], ["1", this.t("fb_yes")]]) : ""}</div>${this.bar([this.btn("note", "of_send_open", "primary")])}`;
    } else if (this.tab === "time") {
      const l = T.timeOf(c.id), run = T.timers.get(this.who), res = this.P.resources.some((r) => r.person === this.who);
      body = `<p>${tkvEsc(this.t("tv_spent"))}: <strong>${this.h(T.spent(c.id))}</strong>${c.estimate ? ` · ${tkvEsc(this.t("of_estimate"))}: ${this.h(c.estimate)}` : ""}</p>${this.timerHtml()}${!run && res && c.state !== "done" && c.state !== "cancelled" ? this.bar([this.btn(`timer:${c.id}`, "tv_timer")]) : ""}
        ${l.length ? this.table(["wk_col_person", "po_col_day", "wk_col_time", "wk_col_state"], l.map((a) => [tkvEsc(this.P.resource(a.resource!)?.name ?? ""), this.day(a.day), this.h(a.minutes), tkvEsc(this.t(a.refusedBy ? "wk_state_refused" : a.bill ? "wk_billed" : a.approvedBy ? "wk_approved" : "wk_waiting_approval"))])) : ""}${res && T.team(c.project).includes(this.who) ? this.section("tv_log", this.logForm([c], true)) : ""}`;
    } else {
      const l = T.changes.filter((x) => x.card === c.id).reverse(), show = (what: string, v: string): string => !v ? "–" : what === "owner" || what === "helpers" ? v.split(", ").map((x) => this.name(x)).join(", ") : what === "state" ? this.t(TKV_STATE[v] ?? "wk_col_state") : what === "priority" ? this.t(TKV_PRIO[v] ?? "of_col_priority") : what === "type" ? this.t(TKV_TYPE[v] ?? "of_col_type") : what === "repeat" ? this.t(TKV_REPEAT[v] ?? "tv_repeat") : what === "guests" ? this.t(v === "true" ? "fb_yes" : "fb_no") : what === "parent" ? T.card(v)?.title ?? "–" : v;
      body = l.length ? this.table(["po_col_day", "wk_col_person", "po_col_what", "acl_f_from", "bu_col_to"], l.map((x) => [this.day(x.day), tkvEsc(this.name(x.by)), tkvEsc(x.what.startsWith("field:") ? (T.fields.get(c.project) ?? []).find((y) => `field:${y.id}` === x.what)?.name ?? "–" : this.t(TKV_WHAT[x.what] ?? "bu_change")), tkvEsc(show(x.what, x.was)), tkvEsc(show(x.what, x.now))])) : this.none();
    }
    return `${this.top(page, false)}${this.bar([this.btn("shut", "pp_go_back")])}<h2>${tkvEsc(c.title)}</h2><p>${tkvEsc(this.pname(c.project))} · ${tkvEsc(this.t(TKV_STATE[c.state]!))}${c.due ? ` · ${this.day(c.due)}${c.time ? ` ${c.time}` : ""}` : ""}${this.flags(c, late, risk)}</p>${blk.length ? `<p class="note">${tkvEsc(this.t("tv_blocked"))}: ${tkvEsc(blk.map((x) => x.title).join(", "))}</p>` : ""}${go}${tabs}${body}`;
  }
  private ownField(x: TkField): string {
    const id = `tvo-${x.id}`, key = `o:${x.id}`, label = `<label class="of-field" for="${id}"><span>${tkvEsc(x.name)}</span>`, v = this.f[key] ?? "";
    if (x.kind === "choice" || x.kind === "yesno") { const o: [string, string][] = [["", "–"], ...(x.kind === "choice" ? x.options.map((y) => [y, y] as [string, string]) : [["1", this.t("fb_yes")], ["0", this.t("fb_no")]] as [string, string][])]; return `${label}<select id="${id}" data-in="wk:tv:f:${key}">${o.map(([a, b]) => `<option value="${tkvEsc(a)}"${a === v ? " selected" : ""}>${tkvEsc(b)}</option>`).join("")}</select></label>`; }
    return `${label}<input id="${id}" data-in="wk:tv:f:${key}"${x.kind === "date" ? ' type="date"' : ` inputmode="${x.kind === "number" ? "decimal" : "text"}"`} autocomplete="off" value="${tkvEsc(v)}" placeholder="${tkvEsc(this.t("of_grid_eg", { x: this.t(x.kind === "number" ? "po_hint_days" : x.kind === "date" ? "of_hint_date" : "tv_hint_update") }))}"></label>`;
  }
  /** A button that asks once more before it does something that cannot be taken back. */
  private open2(key: string, word: string, act: string): string { return this.f["sure"] === key ? `<span class="acl-acts">${this.btn(act, "looks_right", "primary")}</span>` : this.btn(`sure:${key}`, word); }

  // ---- change requests and guests --------------------------------------------------------------------------------------------------------
  private changesPage(): string {
    const T = this.T, P = this.P, p = this.proj; if (!p) return `${this.top("pj_changes")}${this.none()}`;
    const l = T.asks.filter((a) => a.project === p.id), money = P.seesMoney(this.who), plan = P.tasks.filter((t) => t.project === p.id && !t.done);
    const rows = l.map((a) => [`<strong>${tkvEsc(a.title)}</strong><br>${tkvEsc(a.why)}<br><span class="note">${tkvEsc(this.name(a.by))} · ${this.day(a.day)}</span>`, money ? tkvEsc(this.c.money(a.cost)) : "–", a.days ? `${a.days}<br><span class="note">${tkvEsc(P.task(a.task!)?.name ?? "")}</span>` : "0",
      a.state === "raised" ? (P.mayPlan(p.id, this.who) && a.by !== this.who ? (this.open === `an:${a.id}` ? "" : this.acts([this.btn(`cyes:${a.id}`, "wk_accept", "primary"), this.btn(`cno:${a.id}`, "wk_refuse")])) : tkvEsc(this.t("wk_waiting"))) : `${tkvEsc(this.t(`wk_state_${a.state}`))} · ${tkvEsc(this.name(a.answeredBy))}${a.answer ? `<br><span class="note">${tkvEsc(a.answer)}</span>` : ""}${a.version ? `<br><span class="note">${tkvEsc(`${this.t("po_col_version")} ${a.version}`)}</span>` : ""}`]);
    const no = l.find((a) => this.open === `an:${a.id}`);
    return `${this.top("pj_changes")}${rows.length ? this.table(["bu_change", "wk_col_cost", "wk_col_days", "wk_col_state"], rows) : this.none()}${no ? this.section("wk_refuse", `<p>${tkvEsc(no.title)}</p><div class="acl-form">${this.field("tvAn", "an", "of_credit_reason", "wf_hint_reason")}</div>${this.bar([this.btn(`cnoyes:${no.id}`, "wk_refuse", "primary"), this.btn("shut", "po_cancel_bill")])}`) : ""}
      ${this.section("tv_ask_change", `<div class="acl-form">${this.field("tvAt", "at", "wf_f_name", "tv_hint_change")}${this.field("tvAy", "ay", "of_credit_reason", "tv_hint_change_why")}${this.select("tvAw", "aw", "po_f_wbs", P.leaves(p.id).map((e) => [e.code, `${e.code} · ${e.name}`]))}${this.field("tvAc", "ac", "wk_col_cost", "po_hint_amount", { mode: "decimal" })}
      ${plan.length ? this.field("tvAd", "ad", "tv_more_days", "po_hint_lag", { mode: "numeric" }) + this.select("tvAk", "ak", "wk_col_task", plan.map((t) => [t.id, t.name])) : ""}</div>${this.bar([this.btn("ask", "of_send_open", "primary")])}`)}`;
  }
  private guestsPage(): string {
    const T = this.T, p = this.proj; if (!p) return `${this.top("pj_guests")}${this.none()}`;
    const may = this.P.mayPlan(p.id, this.who), l = T.guests.filter((g) => g.project === p.id), n = T.cards.filter((c) => c.project === p.id && c.guests).length, v = this.guest ? T.guestView(this.guest) : null;
    const rows = l.map((g) => [`<strong>${tkvEsc(g.name)}</strong><br><span class="note" dir="ltr">${tkvEsc(may ? g.email : "")}</span>`, this.day(g.until), tkvEsc(this.t(T.guestOn(g) ? "gl_ps_open" : g.stopped ? "ag_state_stopped" : "ct_st_terminated")), T.guestOn(g) && may ? this.acts([this.btn(`view:${g.id}`, "tv_what_sees"), this.btn(`gstop:${g.id}`, "ag_stop")]) : ""]);
    const seen = v ? this.section("tv_what_sees", `<p><strong>${tkvEsc(v.name)}</strong> · ${tkvEsc(this.t("wk_tasks_count", { done: v.done, n: v.all }))}</p>${v.tasks.length ? this.table(["wk_col_task", "tv_due", "wk_col_state"], v.tasks.map((x) => [`${tkvEsc(x.title)}${x.notes.map((q) => `<br><span class="note">${tkvEsc(this.name(q.by))}: ${tkvEsc(q.text)}</span>`).join("")}`, this.day(x.due), tkvEsc(this.t(TKV_STATE[x.state]!))])) : this.none("wk_nothing_here")}${v.milestones.length ? `<h3>${tkvEsc(this.t("wk_part_milestones"))}</h3>${this.table(["wf_f_name", "po_col_day", "wk_col_state"], v.milestones.map((x) => [tkvEsc(x.title), this.day(x.day), tkvEsc(this.t(x.done ? "wk_task_done" : "wk_not_yet"))]))}` : ""}${this.bar([this.btn("view:", "pp_go_back")])}`) : "";
    return `${this.top("pj_guests")}<p>${tkvEsc(this.t("tv_for_guests"))}: ${n}${""}</p>${rows.length ? this.table(["wf_f_name", "gl_f_until", "wk_col_state", ""], rows) : this.none()}${seen}
      ${may ? this.section("sc_invite", `<div class="acl-form">${this.field("tvGn", "gn", "wf_f_name", "po_hint_resource")}${emailFieldHtml({ t: this.t }, { id: "tvGe", label: this.t("of_field_email"), text: this.f["ge"] ?? "", dataIn: "wk:tv:f:ge" })}${this.field("tvGu", "gu", "gl_f_until", "of_hint_date", { type: "date" })}</div>${this.bar([this.btn("invite", "sc_invite", "primary")])}`) : ""}`;
  }

  // ---- the sample -----------------------------------------------------------------------------------------------------------------------
  private sample(T: LiveTasks): void {
    const P = this.P, at = (n: number): string => fromDayNumber(dayNumber(this.c.today) + n), w = P.project("P-05"), a = P.project("P-01"); if (!w || !a) return; T.sync();
    const one = (n: number, o: Partial<TkPatch>): string => T.add({ project: w.id, title: this.t(`wk_sample_task_${n}`), ...o }, "po-pm2").id!;
    const x1 = one(1, { owner: "po-ana", start: at(-6), due: at(-4), estimate: 240 }), x2 = one(2, { owner: "po-ana", due: at(-1), priority: "high", estimate: 120, guests: true }), x3 = one(3, { owner: "po-ben", start: at(1), due: at(4), estimate: 960, helpers: ["po-ana"], guests: true }), x4 = one(4, { owner: "po-pm2", due: at(6) });
    T.wait(x2, x1, "po-pm2"); T.wait(x3, x2, "po-pm2"); T.wait(x4, x3, "po-pm2"); T.move(x1, "done", "po-ana"); T.move(x2, "doing", "po-ana"); T.step(x2, { add: this.t("po_s_servers") }, "po-ana"); T.step(x2, { add: this.t("po_s_licences") }, "po-ana"); T.step(x2, { turn: 0 }, "po-ana");
    T.ask({ project: a.id, wbs: "2", title: this.t("tv_hint_change"), why: this.t("tv_hint_change_why"), cost: 50_000, days: 3, task: P.tasks.find((t) => t.project === a.id && t.wbs === "2")!.id }, "po-ben");
    T.update(a.id, "green", this.t("tv_hint_update"), "po-pm");
  }

  // ---- what a button does ------------------------------------------------------------------------------------------------------------------
  private int(key: string): number { const v = (this.f[key] ?? "").trim(); return /^-?\d+$/.test(v) ? Number(v) : NaN; }
  act(a: string): boolean {
    if (!a.startsWith("wk:tv:")) return false;
    const [, , k = "", v = "", x = ""] = a.split(":"), f = this.f, who = this.who;
    if (k === "sample") { this.port.act("wk:po:sample"); this.note = null; void this.T; return true; }
    if (k === "begin") { if (this.said(this.port.begin(f["pn"] ?? ""), "wf_ok_saved")) f["pn"] = ""; return true; }
    if (k === "grid") { const g = this.grid(), n = g.act(a.split(":").slice(3).join(":")); if (n > 0) this.note = { ok: true, text: this.t("of_grid_pasted", { n }) }; return true; }
    const T = this.T, P = this.P, p = this.proj, c = T.card(this.open), sure = f["sure"]; delete f["sure"];
    if (k === "sure") f["sure"] = v;
    else if (k === "open") { this.open = v; this.tab = "about"; delete f["cid"]; T.read(who, v); this.note = null; }
    else if (k === "shut") { this.open = ""; this.note = null; }
    else if (k === "tab") { this.tab = v as "about"; this.note = null; }
    else if (k === "page") { this.open = `p:${v}`; this.port.pick = v; this.note = null; }
    else if (k === "goal" && this.open.startsWith("p:")) this.said(T.setGoal(this.open.slice(2), f["goal"] ?? "", who));
    else if (k === "newfield" && p) { if (this.said(T.addField(p.id, f["nf"] ?? "", f["nk"] || "text", (f["nopt"] ?? "").split(","), who))) { f["nf"] = ""; f["nopt"] = ""; } }
    else if (k === "nofield" && p) this.said(T.dropField(p.id, v, who));
    else if (k === "newcol" && p) { if (this.said(T.addColumn(p.id, f["cn"] ?? "", (f["cst"] || "todo") as "todo", (f["cl"] ?? "").trim() ? this.int("cl") : 0, who))) { f["cn"] = ""; f["cl"] = ""; } }
    else if (k === "nocol" && p) this.said(T.dropColumn(p.id, v, who));
    else if (k === "limit" && p) { if (this.said(T.setLimit(p.id, f["lc"] || T.columnsOf(p.id)[0]!.id, (f["ll"] ?? "").trim() ? this.int("ll") : 0, who))) f["ll"] = ""; }
    else if (k === "template" && p) { if (this.said(T.toTemplate(p.id, f["tn"] ?? "", who))) f["tn"] = ""; }
    else if (k === "savef") { if (this.said(T.save(f["sn"] ?? "", Object.fromEntries(TKV_FILTER.filter((y) => f[y] !== undefined).map((y) => [y, f[y]!])), who))) f["sn"] = ""; }
    else if (k === "usef") { const z = T.saved.find((y) => y.id === v && y.who === who); if (z) { for (const y of TKV_FILTER) delete f[y]; Object.assign(f, z.f); } }
    else if (k === "nof") T.unsave(v, who);
    else if (k === "restore") this.said(T.restore(v, who));
    else if (k === "drop") this.said(T.putIn(x, v, who));
    else if (k === "moveto" && c) { if (this.said(T.moveTo(c.id, f["mv"] ?? "", who))) delete f["cid"]; }
    else if (k === "helper" && c) this.said(T.edit(c.id, { helpers: c.helpers.includes(v) ? c.helpers.filter((y) => y !== v) : [...c.helpers, v] }, who));
    else if (k === "private") { if (this.said(T.add({ project: "", title: f["pv"] ?? "", due: f["pd"] || null }, who))) { f["pv"] = ""; f["pd"] = ""; } }
    else if (k === "see") { this.open = ""; this.port.pick = v; this.jump = "pj_tasks"; }
    else if (k === "go") { const r = T.move(v, x, who); this.said(r, r.id ? "tv_ok_next" : "wf_ok_saved"); }
    else if (k === "up") { const m = T.card(v); if (m) { const ids = T.sort(T.cards.filter((y) => y.project === m.project && y.state === m.state), "own").map((y) => y.id); this.said(T.shift(v, true, ids, who)); } }
    else if (k === "add" && p) this.addRows(p.id);
    else if (k === "tick") { if (this.picks.has(v)) this.picks.delete(v); else this.picks.add(v); }
    else if (k === "tickall") for (const y of T.find(this.filter(), who)) this.picks.add(y.id);
    else if (k === "untick") this.picks.clear();
    else if (k === "bulk") this.bulk(T);
    else if (k === "clear") for (const y of TKV_FILTER) delete f[y];
    else if (k === "month") { if (v === "0") this.month = this.c.today.slice(0, 7); else { const n = Number(this.month.slice(0, 4)) * 12 + Number(this.month.slice(5)) - 1 + Number(v); this.month = `${Math.floor(n / 12)}-${String(n % 12 + 1).padStart(2, "0")}`; } }
    else if (k === "week") this.week = v === "0" ? tkvMonday(this.c.today) : fromDayNumber(dayNumber(this.week) + 7 * Number(v));
    else if (k === "read") T.read(who);
    else if (k === "save" && c) this.save(T, c);
    else if (k === "copy") { const r = T.copy(v, who); if (this.said(r, "wf_ok_saved")) { this.open = r.id!; this.tab = "about"; } }
    else if (k === "rm" && sure === "rm") { if (this.said(T.remove(v, who))) this.open = ""; }
    else if (k === "wait" && c) { if (this.said(T.wait(c.id, f["won"] ?? "", who))) f["won"] = ""; }
    else if (k === "unwait") this.said(T.unwait(v, x, who));
    else if (k === "step" && c) T.step(c.id, { turn: Number(v) }, who);
    else if (k === "stepno" && c) this.said(T.step(c.id, { drop: Number(v) }, who));
    else if (k === "stepadd" && c) { if (this.said(T.step(c.id, { add: f["st"] ?? "" }, who))) f["st"] = ""; }
    else if (k === "steptask" && c) this.said(T.stepToTask(c.id, Number(v), who));
    else if (k === "subadd" && c) { if (this.said(T.add({ project: c.project, title: f["sub"] ?? "", parent: c.id, wbs: c.wbs }, who))) f["sub"] = ""; }
    else if (k === "note" && c) { if (this.said(T.note(c.id, f["nt"] ?? "", f["nm"] ? [f["nm"]] : [], f["ng"] === "1", who))) { f["nt"] = ""; f["nm"] = ""; f["ng"] = "0"; } }
    else if (k === "back") this.said(T.takeBack(v, who));
    else if (k === "timer") this.said(T.start(v, this.now(), who), "wf_ok_saved");
    else if (k === "stop") this.said(T.stop(this.now(), f["tb"] !== "0", who), "wf_ok_saved");
    else if (k === "notimer") T.dropTimer(who);
    else if (k === "log") { const card = c?.id ?? this.val("lt", T.cards.filter((y) => T.sees(y.project, who) && y.project && !P.ended(P.project(y.project)!) && y.state !== "cancelled" && T.team(y.project).includes(who)).map((y) => [y.id, ""])); if (this.said(T.log({ card, day: f["ld"] || this.c.today, minutes: this.int("lm"), billable: f["lb"] !== "0" }, who), "wf_ok_saved")) f["lm"] = ""; }
    else if (k === "yes") this.said(P.approveActual(v, who));
    else if (k === "no" || k === "cno") { this.open = `${k === "no" ? "no" : "an"}:${v}`; f["no"] = ""; f["an"] = ""; }
    else if (k === "noyes") { if (this.said(P.refuseActual(v, who, f["no"] ?? ""))) this.open = ""; }
    else if (k === "bill" && p) { const r = P.prepareBill(p.id, this.c.today, who); this.said(r, "po_ok_bill", { amount: this.c.money(P.bills.find((b) => b.id === r.id)?.total ?? 0) }); }
    else if (k === "cyes") this.said(T.answer(v, true, "", who), "tv_ok_change");
    else if (k === "cnoyes") { if (this.said(T.answer(v, false, f["an"] ?? "", who))) this.open = ""; }
    else if (k === "ask" && p) {
      const cost = (f["ac"] ?? "").trim() ? parseAmount((f["ac"] ?? "").trim(), 2) ?? -1 : 0, days = (f["ad"] ?? "").trim() ? this.int("ad") : 0, plan = P.tasks.filter((t) => t.project === p.id && !t.done);
      if (this.said(T.ask({ project: p.id, wbs: f["aw"] || P.leaves(p.id)[0]?.code || "", title: f["at"] ?? "", why: f["ay"] ?? "", cost, days, task: f["ak"] || plan[0]?.id || null }, who), "wf_ok_saved")) for (const y of ["at", "ay", "ac", "ad"]) f[y] = "";
    }
    else if (k === "invite" && p) { if (this.said(T.invite({ project: p.id, name: f["gn"] ?? "", email: f["ge"] ?? "", until: f["gu"] ?? "" }, who), "wf_ok_saved")) for (const y of ["gn", "ge", "gu"]) f[y] = ""; }
    else if (k === "gstop") { if (this.said(T.stopGuest(v, who)) && this.guest === v) this.guest = ""; }
    else if (k === "view") this.guest = v;
    else if (k === "keep" && p) this.said(T.keepPlan(p.id, who));
    else if (k === "slide" && p) { const l = T.sort(T.cards.filter((y) => y.project === p.id && y.state !== "cancelled" && y.due && !y.plan && T.mayChange(y, who)), "due"), r = T.slide(this.val("slt", l.map((y) => [y.id, ""])), this.int("sld"), who); if (this.said(r, "tv_ok_changed", { n: r.value ?? 0 })) f["sld"] = ""; }
    else if (k === "update") { if (this.said(T.update(f["up"] || P.projects.find((y) => P.mayPlan(y.id, who) && !P.ended(y))?.id || "", f["uc"] ?? "green", f["ut"] ?? "", who))) f["ut"] = ""; }
    else if (k === "project") { if (this.said(this.port.plain(f["pn"] ?? "", f["ps"] || this.c.today, f["pm"] || this.port.leads()[0]?.[0] || who), "po_ok_project")) { const np = this.P.projects.at(-1)!, tt = this.templateTasks(f["ptm"] ?? ""); if (tt.length) { const r = T.fill(np.id, tt, np.start, P.mayPlan(np.id, who) ? who : np.pm); if (!r.ok) this.said(r); } f["ptm"] = ""; f["pn"] = ""; f["ps"] = ""; } }
    else if (k === "person") { if (this.said(this.port.addPerson(f["fn"] ?? "", (f["fr"] ?? "team_member") as PfRole))) f["fn"] = ""; }
    return true;
  }
  private addRows(project: string): void {
    const g = this.grid(), left: Record<string, string>[] = []; let n = 0, why = "";
    for (const r of g.filled()) { const o: TkPatch = { owner: r["owner"] || null, due: (r["due"] ?? "").trim() || null, priority: r["priority"] || "normal" }, z = this.T.add({ project, title: r["title"] ?? "", ...o }, this.who); if (z.ok) n++; else { left.push(r); why = why || z.why!; } }
    if (!n && !left.length) { this.said({ ok: false, why: "lines" }); return; }
    g.rows = left; if (why) this.said({ ok: false, why }); else this.said({ ok: true }, "tv_ok_changed", { n });
  }
  private bulk(T: LiveTasks): void {
    const f = this.f, ids = [...this.picks], patch: TkPatch = {}; if (f["bo"]) patch.owner = f["bo"]; if (f["bp"]) patch.priority = f["bp"]; if (f["bd"]) patch.due = f["bd"];
    let r = Object.keys(patch).length ? T.many(ids, { patch }, this.who) : null; if (f["bs"] && r?.ok !== false) { const m = T.many(ids, { to: f["bs"] }, this.who); r = m; }
    if (!r) { this.said({ ok: false, why: "acl_why_choose_first" }); return; }
    if (this.said(r, "tv_ok_changed", { n: r.value ?? 0 })) { this.picks.clear(); for (const y of ["bs", "bo", "bp", "bd"]) delete f[y]; if (r.why) this.note = { ok: false, text: `${this.t("tv_ok_changed", { n: r.value ?? 0 })} ${this.t(tkvWhy(r.why))}` }; }
  }
  private save(T: LiveTasks, c: TkCard): void {
    const f = this.f, e = (f["ce"] ?? "").trim();
    const o: TkPatch = { title: f["ct"] ?? "", text: f["cx"] ?? "", type: f["ck"] ?? c.type, priority: f["cp"] ?? c.priority, owner: f["co"] || null, estimate: e ? this.int("ce") : 0, parent: f["cu"] || null, guests: f["cg"] === "1", tags: (f["ca"] ?? "").split(","), time: f["ci"] || null, fields: Object.fromEntries((T.fields.get(c.project) ?? []).map((x) => [x.id, (f[`o:${x.id}`] ?? "").trim()])),
      ...(c.plan ? {} : { start: f["cs"] || null, due: f["cd"] || null, repeat: f["cr"] ?? "", ...(f["cw"] && c.project ? { wbs: f["cw"] } : {}) }) };
    if (this.said(T.edit(c.id, o, this.who))) delete f["cid"];
  }
  private jump = "";
  /** The page a button opened, once. */
  takeJump(): string { const j = this.jump; this.jump = ""; return j; }
  input(key: string, value: string): boolean {
    if (!key.startsWith("wk:tv:")) return false; const rest = key.slice(6);
    if (rest === "who") { this.port.input("wk:po:who", value); } else if (rest === "pick") { this.port.input("wk:po:pick", value); this.open = ""; this.picks.clear(); }
    else if (rest.startsWith("col:")) this.said(this.T.putIn(rest.slice(4), value, this.who)); else if (rest.startsWith("f:")) this.f[rest.slice(2)] = value; else if (rest.startsWith("grid:")) this.g.input(rest.slice(5), value);
    return true;
  }
}
