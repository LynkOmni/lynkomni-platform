/** LynkProj's project portfolio on screen (enterprise step 6c; catalog/portfolio.v1.json; Johnny's PRJ-01): the portfolio with its
 *  roll-up and each project's health and reasons, the plan (work breakdown, tasks, links, the schedule and critical path), shared
 *  people with their overloads, the money (budgets with versions approved by a second person, commitments, costs and time waiting
 *  for approval, progress and earned value) and billing by time and materials, fixed price, milestone and percentage of completion.
 *  Pages are drawn only here from LynkProj's portfolio engine (ts/src/portlive.ts), which works on its own with its own people;
 *  LynkInv is a door the host may hand in. A team member never sees rates or margins. Words live in web/work (prefix po_). The host
 *  binds data-act (wk:po:...) and data-in (wk:po:...). */
import { LivePortfolio, PfList, PfCalendar } from "./portlive.js";
import { PORTFOLIO } from "./portfolio.generated.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
export const PORT_PAGES = ["pj_portfolio", "pj_plan", "pj_resources", "pj_money", "pj_billing"];
/** One engine, many doors: the same portfolio shown read-only in LynkAcc (money), LynkCRM (customers), LynkInv (bills) and LynkHR (people). */
export const PORT_DOORS = ["acc_projects", "crm_projects", "iv_projects", "hr_projects"];
const poEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Basis points as a percentage with two decimals, from whole numbers only (12345 as 123.45). */
const poBp = (n) => `${n < 0 ? "-" : ""}${Math.floor(Math.abs(n) / 100)}.${String(Math.abs(n) % 100).padStart(2, "0")}`;
/** Basis points shown as a ratio (11527 as 1.15) for CPI, SPI and TCPI, and as a percentage elsewhere. */
const poRatio = (n) => { if (n === null)
    return "–"; const h = Math.round(n / 100); return `${h < 0 ? "-" : ""}${Math.floor(Math.abs(h) / 100)}.${String(Math.abs(h) % 100).padStart(2, "0")}`; };
const poPct = (n) => (n === null ? "–" : `${poBp(n)}%`);
export const PO_PEOPLE = [["po-own", "Satya", "owner"], ["po-pfm", "Johnny", "portfolio_manager"], ["po-pm", "Priya", "project_manager"], ["po-pm2", "Lee", "project_manager"],
    ["po-fin", "Femi", "finance"], ["po-res", "Rosa", "resource_manager"], ["po-ana", "Ana", "team_member"], ["po-ben", "Ben", "team_member"]];
export class PortView {
    c;
    note = null;
    f = {};
    sampleOn = false;
    who = "po-own";
    pick = "";
    status;
    statusTyped = null;
    P;
    wg = new DataGrid("pow", [], 0);
    tg = new DataGrid("pot", [], 0);
    bg = new DataGrid("pob", [], 0);
    mg = new DataGrid("pom", [], 0);
    qg = new DataGrid("poq", [], 0);
    open = "";
    constructor(c) {
        this.c = c;
        this.status = c.today;
        this.P = this.fresh(c.today);
    }
    fresh(base) { const people = new PfList(); people.list = PO_PEOPLE.map(([id, name]) => ({ id, name })); return new LivePortfolio({ today: this.c.today, people, base }); }
    t = (k, v) => this.c.t(k, v);
    m(n) { return poEsc(this.c.money(n)); }
    get money() { return this.P.seesMoney(this.who); }
    get proj() { return this.P.project(this.pick) ?? this.P.projects[0]; }
    name(p) { return PO_PEOPLE.find((x) => x[0] === p)?.[1] ?? p; }
    // ---- parts -----------------------------------------------------------------------------------------------------------------
    top(page) {
        const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
        const who = PO_PEOPLE.map(([id, nm, r]) => [id, `${nm} · ${this.t(`po_role_${r}`)}`]);
        const projs = this.P.projects.map((p) => [p.id, `${p.code} · ${p.name}`]);
        return `<h1>${poEsc(this.t(`wk_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${poEsc(this.t("po_sample_on"))}</span></p>` : ""}
      <p class="note">${poEsc(this.t(`po_rule_${page}`))}</p>
      <div class="acl-form">${this.choose("poWho", "who", "wf_working_as", who, this.who)}${page !== "pj_portfolio" && page !== "pj_resources" && projs.length ? this.choose("poPick", "pick", "po_f_project", projs, this.proj?.id ?? "") : ""}
      ${page === "pj_portfolio" || page === "pj_money" ? `<label class="of-field" for="poStatus"><span>${poEsc(this.t("po_f_status"))}</span><input id="poStatus" data-in="wk:po:status" inputmode="numeric" autocomplete="off" value="${poEsc(this.statusTyped ?? this.status)}" placeholder="${poEsc(this.t("of_grid_eg", { x: this.t("of_hint_date") }))}"></label>` : ""}</div>${n}`;
    }
    choose(id, key, label, opts, v) {
        return `<label class="of-field" for="${id}"><span>${poEsc(this.t(label))}</span><select id="${id}" data-in="wk:po:${key}">${opts.map(([a, b]) => `<option value="${poEsc(a)}"${a === v ? " selected" : ""}>${poEsc(b)}</option>`).join("")}</select></label>`;
    }
    btn(act, word, cls = "secondary", vars) { return `<button class="${cls}" data-act="wk:po:${poEsc(act)}">${poEsc(this.t(word, vars))}</button>`; }
    field(id, key, label, hint, mode = "text") {
        return `<label class="of-field" for="${id}"><span>${poEsc(this.t(label))}</span><input id="${id}" data-in="wk:po:f:${key}" inputmode="${mode}" autocomplete="off" value="${poEsc(this.f[key] ?? "")}" placeholder="${poEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
    }
    select(id, key, label, opts) {
        const v = this.f[key] ?? opts[0]?.[0] ?? "";
        return `<label class="of-field" for="${id}"><span>${poEsc(this.t(label))}</span><select id="${id}" data-in="wk:po:f:${key}">${opts.map(([a, b]) => `<option value="${poEsc(a)}"${a === v ? " selected" : ""}>${poEsc(b)}</option>`).join("")}</select></label>`;
    }
    table(head, rows, num = []) {
        const h = head.map((x) => this.t(x));
        const wide = head.length > 4 ? " acl-wide" : ""; // the shared rule: a table with many columns turns into cards below 760 px of its own space
        return `<div class="dg-wrap acl-wrap${wide}"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${poEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${poEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    acts(list) { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
    why(word) { return `<span class="of-why">${poEsc(this.t(word))}</span>`; }
    section(title, body, rule) { return `<section class="of-form"><h2>${poEsc(this.t(title))}</h2>${rule ? `<p class="note">${poEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
    none() { return `<p class="note">${poEsc(this.t("wf_none"))}</p>`; }
    said(r, okWord, vars = {}) { this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(r.why?.includes("_why_") ? r.why : `po_why_${r.why ?? "state"}`) }; return r.ok; }
    amount(key) { return parseAmount((this.f[key] ?? "").trim(), 2) ?? -1; }
    hidden() { return `<p class="note">${this.c.icon("ui-info")} ${poEsc(this.t("po_money_hidden"))}</p>`; }
    empty(page) {
        return `${this.top(page)}<div class="of-empty"><p>${poEsc(this.t("po_empty"))}</p><p class="note">${poEsc(this.t("po_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>`;
    }
    leafOpts() { const p = this.proj; return p ? this.P.leaves(p.id).map((e) => [e.code, `${e.code} · ${e.name}`]) : []; }
    draw(page) {
        if (!this.P.projects.length)
            return this.empty(page);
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
    healthCell(id) {
        const h = this.P.health(id, this.status);
        const reasons = h.reasons.map((r) => this.t(`po_h_${r.key}`, { n: r.key === "cpi" || r.key === "spi" ? poRatio(Number(r.value)) : r.key === "budget_used" ? poPct(Number(r.value)) : String(r.value ?? "") })).join(" · ");
        return `<strong>${poEsc(this.t(`po_rag_${h.rag}`))}</strong><br><span class="note">${poEsc(reasons)}</span>`;
    }
    portfolioPage() {
        const P = this.P, r = P.rollup(null, this.status), money = this.money, f = (k) => this.f[k] ?? "";
        const figs = money ? this.table(["po_col_measure", "po_col_value"], [
            [poEsc(this.t("po_m_bac")), this.m(r.bac)], [poEsc(this.t("po_m_pv")), this.m(r.pv)], [poEsc(this.t("po_m_ev")), this.m(r.ev)], [poEsc(this.t("po_m_ac")), this.m(r.ac)],
            [poEsc(this.t("po_m_cpi")), poEsc(poRatio(r.cpi))], [poEsc(this.t("po_m_spi")), poEsc(poRatio(r.spi))], [poEsc(this.t("po_m_eac")), this.m(r.eac)], [poEsc(this.t("po_m_committed")), this.m(r.committed)],
            [poEsc(this.t("po_m_margin")), r.margin === null ? "–" : `${this.m(r.margin)} (${poEsc(poPct(r.marginBp))})`]
        ], [1]) : this.hidden();
        const counts = `<p>${poEsc(this.t("po_counts", { n: r.projects, red: r.red, amber: r.amber, green: r.green }))}</p>`;
        const rows = P.projects.map((p) => {
            const ev = P.ev(p.id, this.status), next = PORTFOLIO.moves[p.state].filter((s) => s === "approved" || s === "active"); // closing, holding and cancelling are never one tap
            const a = next.map((s) => this.btn(`move:${p.id}:${s}`, `po_go_${s}`, s === "approved" ? "primary" : "secondary"));
            const about = `${this.name(p.pm)} · ${this.t(p.capital ? "po_capital" : p.billing ? `po_b_${p.billing}` : "po_internal")}`;
            return [`<strong>${poEsc(p.code)}</strong> ${poEsc(p.name)}<br><span class="note">${poEsc(about)}</span>`, poEsc(this.t(`po_st_${p.state}`)),
                ...(money ? [poEsc(poRatio(ev.cpi)), poEsc(poRatio(ev.spi)), this.m(ev.eac)] : []), this.healthCell(p.id), this.acts(a)];
        });
        const head = ["po_col_project", "wf_col_state", ...(money ? ["po_m_cpi", "po_m_spi", "po_m_eac"] : []), "po_col_health", "of_col_action"];
        const kinds = [["", this.t("po_internal")], ...PORTFOLIO.billing.kinds.map((k) => [k, this.t(`po_b_${k}`)]), ["capital", this.t("po_capital")]];
        const pms = PO_PEOPLE.filter((x) => x[2] === "project_manager").map(([id, nm]) => [id, nm]);
        const form = this.section("po_add_project", `<div class="acl-form">${this.field("poPc", "pc", "po_f_code", "po_hint_code")}${this.field("poPn", "pn", "wf_f_name", "po_hint_name")}${this.select("poPm", "ppm", "po_col_pm", pms)}
      ${this.field("poPs", "ps", "po_f_start", "of_hint_date", "numeric")}${this.select("poPk", "pk", "po_col_billing", kinds)}${this.field("poPv", "pv", "po_f_contract", "po_hint_amount", "decimal")}${this.field("poCu", "pcu", "po_f_customer", "po_hint_customer")}</div>
      <div class="acl-acts">${this.btn("project", "po_add_project", "primary")}</div>`, "po_add_rule");
        // closing, holding and cancelling: chosen on purpose, with a reason
        const later = P.projects.filter((p) => PORTFOLIO.moves[p.state].some((s) => s !== "approved")), cp = later.find((p) => p.id === f("cp")) ?? later[0];
        const change = cp ? this.section("pt_change_state", `<div class="acl-form">${this.select("poCp", "cp", "po_f_project", later.map((p) => [p.id, `${p.code} · ${p.name}`]))}
      ${this.select("poCs2", "cst", "wf_col_state", ["on_hold", "active", "closed", "cancelled"].map((s) => [s, this.t(`po_st_${s}`)]))}${this.field("poCr", "cr", "wf_f_reason", "wf_hint_reason")}</div>
      <div class="acl-acts">${this.btn("state", "acl_save", "primary")}</div>`) : "";
        return `${this.top("pj_portfolio")}${this.section("po_rollup", counts + figs)}${this.section("po_projects", this.table(head, rows, money ? [2, 3, 4] : []))}${change}${form}`;
    }
    // ---- the plan: work breakdown, tasks, links, schedule (PRJ-001) ------------------------------------------------------------
    wbsGrid() {
        const cols = [{ key: "code", label: "po_f_wbs", kind: "text", hint: "po_hint_wbs" }, { key: "name", label: "wf_f_name", kind: "text", hint: "po_hint_wbs_name" },
            { key: "method", label: "po_f_method", kind: "choice", options: PORTFOLIO.progress.methods.map((m) => [m, this.t(`po_p_${m}`)]) }];
        const g = new DataGrid("pow", cols, 0, { method: "percent" });
        g.rows = this.wg.rows.length ? this.wg.rows : [{ code: "", name: "", method: "percent" }];
        this.wg = g;
        return g;
    }
    taskGrid() {
        const cols = [{ key: "wbs", label: "po_f_wbs", kind: "choice", options: this.leafOpts() }, { key: "name", label: "wf_f_name", kind: "text", hint: "po_hint_task" }, { key: "days", label: "po_f_days", kind: "amount", hint: "po_hint_days" }];
        const g = new DataGrid("pot", cols, 0, { wbs: this.leafOpts()[0]?.[0] ?? "" });
        g.rows = this.tg.rows.length ? this.tg.rows : [{ wbs: this.leafOpts()[0]?.[0] ?? "", name: "", days: "" }];
        this.tg = g;
        return g;
    }
    planPage() {
        const P = this.P, p = this.proj;
        const s = P.schedule();
        const wbs = P.wbs.filter((e) => e.project === p.id).map((e) => [`<span dir="ltr">${poEsc(e.code)}</span>`, poEsc(e.name), poEsc(this.t(`po_p_${e.method}`)), poEsc(this.t(e.closed ? "po_closed" : P.isLeaf(p.id, e.code) ? "po_leaf" : "po_parent"))]);
        const tasks = P.tasks.filter((t) => t.project === p.id).sort((a, b) => s.get(a.id).es - s.get(b.id).es).map((t) => {
            const x = s.get(t.id), waits = t.links.map((l) => `${P.task(l.from)?.name ?? ""} (${this.t(`po_l_${l.kind}`)}${l.lag ? `, ${l.lag > 0 ? "+" : ""}${l.lag}` : ""})`).join("; ");
            return [poEsc(t.name), `<span dir="ltr">${poEsc(t.wbs)}</span>`, poEsc(String(t.days)), poEsc(P.startDay(t.id)), poEsc(P.finishDay(t.id)), poEsc(String(x.float)), poEsc(this.t(x.critical ? "wf_yes" : "wf_no")), poEsc(waits || "–"),
                this.acts(t.done ? [poEsc(this.t("po_done"))] : [this.btn(`done:${t.id}`, "po_mark_done", "link")])];
        });
        const topts = P.tasks.map((t) => [t.id, `${P.project(t.project)?.code ?? ""} · ${t.name}`]);
        const mine = topts.filter(([id]) => P.task(id)?.project === p.id);
        const link = mine.length > 1 || (mine.length && topts.length > 1) ? this.section("po_add_link", `<div class="acl-form">${this.select("poLt", "lt", "po_f_task", mine)}${this.select("poLf", "lf", "po_f_waits_on", topts)}
      ${this.select("poLk", "lk", "po_f_link", PORTFOLIO.links.kinds.map((k) => [k, this.t(`po_l_${k}`)]))}${this.field("poLl", "ll", "po_f_lag", "po_hint_lag", "numeric")}</div>
      <div class="acl-acts">${this.btn("link", "po_add_link", "primary")}</div>`, "po_link_rule") : "";
        const linked = mine.flatMap(([id, label]) => P.task(id).links.map((l) => [poEsc(label), poEsc(P.task(l.from)?.name ?? ""), poEsc(this.t(`po_l_${l.kind}`)), this.acts([this.btn(`unlink:${id}:${l.from}`, "gl_remove", "link")])]));
        const change = mine.length ? this.section("po_change_task", `<div class="acl-form">${this.select("poDt", "dt", "po_f_task", mine)}${this.field("poDd", "dd", "po_f_days", "po_hint_days", "numeric")}</div><div class="acl-acts">${this.btn("days", "acl_save", "primary")}</div>
      ${linked.length ? this.table(["po_f_task", "po_f_waits_on", "po_f_link", "of_col_action"], linked) : ""}`) : "";
        const finish = P.projectFinish(p.id);
        return `${this.top("pj_plan")}${finish ? `<p>${poEsc(this.t("po_finish", { day: finish, n: P.critical(p.id).length }))}</p>` : ""}
      ${this.section("po_wbs", (wbs.length ? this.table(["po_f_wbs", "wf_f_name", "po_f_method", "po_col_level"], wbs) : this.none()) + `<h3>${poEsc(this.t("po_add_wbs"))}</h3>${this.wbsGrid().html(this.c.t, poEsc, "wk:po:grid")}<div class="acl-acts">${this.btn("wbs", "po_add_wbs", "primary")}</div>`, "po_wbs_rule")}
      ${this.section("po_tasks", (tasks.length ? this.table(["po_f_task", "po_f_wbs", "po_f_days", "po_col_start", "po_col_finish", "po_col_float", "po_col_critical", "po_f_waits_on", "of_col_action"], tasks, [2, 5]) : this.none())
            + (this.leafOpts().length ? `<h3>${poEsc(this.t("po_add_tasks"))}</h3>${this.taskGrid().html(this.c.t, poEsc, "wk:po:grid")}<div class="acl-acts">${this.btn("tasks", "po_add_tasks", "primary")}</div>` : ""), "po_calendar_rule")}${change}${link}`;
    }
    // ---- shared people and overloads ---------------------------------------------------------------------------------------------
    resourcesPage() {
        const P = this.P, money = this.money;
        this.f["hol"] ??= [...P.cal.holidays].sort().join(", "); // the whole list, so saving one day never drops the others
        const res = P.resources.map((r) => [poEsc(r.name), poEsc(this.t(`po_r_${r.kind}`)), poEsc(this.t("po_minutes_day", { n: r.capacity })), ...(money ? [this.m(r.costRate), this.m(r.billRate)] : []),
            poEsc(String(P.tasks.filter((t) => t.assign.some((a) => a.resource === r.id)).length))]);
        const over = P.overloads().map((o) => [poEsc(P.resource(o.resource)?.name ?? ""), poEsc(o.day), poEsc(this.t("po_minutes_day", { n: o.minutes })), poEsc(this.t("po_minutes_day", { n: o.capacity })), poEsc(o.projects.map((x) => P.project(x)?.code ?? "").join(", "))]);
        const topts = P.tasks.map((t) => [t.id, `${P.project(t.project)?.code ?? ""} · ${t.name}`]), ropts = P.resources.map((r) => [r.id, r.name]);
        const assign = topts.length && ropts.length ? this.section("po_assign", `<div class="acl-form">${this.select("poAt", "at", "po_f_task", topts)}${this.select("poAr", "ar", "po_col_resource", ropts)}${this.field("poAm", "am", "po_f_minutes", "po_hint_minutes", "numeric")}</div>
      <div class="acl-acts">${this.btn("assign", "po_assign", "primary")}</div>`, "po_assign_rule") : "";
        const add = this.section("po_add_resource", `<div class="acl-form">${this.field("poRn", "rn", "wf_f_name", "po_hint_resource")}${this.select("poRk", "rk", "wf_f_kind", PORTFOLIO.resources.kinds.map((k) => [k, this.t(`po_r_${k}`)]))}
      ${this.field("poRc", "rc", "po_f_capacity", "po_hint_minutes", "numeric")}${money ? this.field("poRcr", "rcr", "po_f_cost_rate", "po_hint_rate", "decimal") + this.field("poRbr", "rbr", "po_f_bill_rate", "po_hint_rate", "decimal") : ""}</div>
      <div class="acl-acts">${this.btn("resource", "po_add_resource", "primary")}</div>`);
        return `${this.top("pj_resources")}${this.section("po_resources", res.length ? this.table(["wf_f_name", "wf_f_kind", "po_f_capacity", ...(money ? ["po_f_cost_rate", "po_f_bill_rate"] : []), "po_col_tasks"], res, money ? [3, 4, 5] : [3]) : this.none())}
      ${this.section("po_overloads", over.length ? this.table(["po_col_resource", "po_col_day", "po_col_assigned", "po_f_capacity", "po_col_projects"], over) : `<p class="note">${poEsc(this.t("po_no_overloads"))}</p>`, "po_overload_rule")}${assign}${this.section("wf_f_holidays", `<div class="acl-form">${this.field("poHol", "hol", "wf_f_holidays", "wf_hint_holidays")}</div><div class="acl-acts">${this.btn("holidays", "acl_save", "primary")}</div>`, "po_calendar_rule")}${add}`;
    }
    // ---- money: budgets, commitments, costs, progress, earned value (PRJ-002) ----------------------------------------------------
    budgetGrid() {
        const cols = [{ key: "wbs", label: "po_f_wbs", kind: "choice", options: this.leafOpts() }, { key: "kind", label: "wf_f_kind", kind: "choice", options: PORTFOLIO.budgets.kinds.map((k) => [k, this.t(`po_k_${k}`)]) },
            { key: "amount", label: "po_f_amount", kind: "amount", hint: "po_hint_amount" }];
        const g = new DataGrid("pob", cols, 0, { wbs: this.leafOpts()[0]?.[0] ?? "", kind: "labour" });
        g.rows = this.bg.rows.length ? this.bg.rows : [{ wbs: this.leafOpts()[0]?.[0] ?? "", kind: "labour", amount: "" }];
        this.bg = g;
        return g;
    }
    moneyPage() {
        if (!this.money)
            return `${this.top("pj_money")}${this.hidden()}`;
        const P = this.P, p = this.proj, f = P.ev(p.id, this.status), who = this.who;
        const ev = this.table(["po_col_measure", "po_col_value"], [["po_m_bac", this.m(f.bac)], ["po_m_pv", this.m(f.pv)], ["po_m_ev", this.m(f.ev)], ["po_m_ac", this.m(f.ac)], ["po_m_cv", this.m(f.cv)], ["po_m_sv", this.m(f.sv)],
            ["po_m_cpi", poEsc(poRatio(f.cpi))], ["po_m_spi", poEsc(poRatio(f.spi))], ["po_m_eac", `${this.m(f.eac)} <span class="note">(${poEsc(this.t(`po_e_${p.eac}`))})</span>`], ["po_m_etc", this.m(f.etc)], ["po_m_vac", this.m(f.vac)],
            ["po_m_tcpi", poEsc(poRatio(f.tcpi))], ["po_m_committed", this.m(f.committed)], ["po_m_margin", f.margin === null ? "–" : `${this.m(f.margin)} (${poEsc(poPct(f.marginBp))})`]].map(([k, v]) => [poEsc(this.t(k)), v]), [1]);
        const eacPick = `<div class="acl-form">${this.select("poEm", "em", "po_f_eac", PORTFOLIO.earned_value.eac_methods.map((m) => [m, this.t(`po_e_${m}`)]))}${this.field("poEtc", "etc", "po_m_etc", "po_hint_amount", "decimal")}</div>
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
            + `<div class="acl-form">${this.select("poXw", "xw", "po_f_wbs", this.leafOpts())}${this.select("poXs", "xs", "po_col_source", ["expense", "supplier_bill", "material"].map((s) => [s, this.t(`po_src_${s}`)]))}
        ${this.field("poXd", "xd", "po_col_day", "of_hint_date", "numeric")}${this.field("poXt", "xt", "po_col_what", "po_hint_cost")}${this.field("poXa", "xa", "po_f_amount", "po_hint_amount", "decimal")}
        ${this.select("poXb", "xb", "po_f_billable", [["no", this.t("wf_no")], ["yes", this.t("wf_yes")]])}${this.field("poXm", "xm", "po_f_markup", "po_hint_markup", "decimal")}
        ${P.commitments.some((c) => c.project === p.id) ? this.select("poXc", "xc", "po_f_commitment", [["", this.t("gl_none")], ...P.commitments.filter((c) => c.project === p.id).map((c) => [c.id, `${c.wbs} · ${c.supplier}`])]) : ""}</div>
      <div class="acl-acts">${this.btn("cost", "po_add_cost", "primary")}</div>`, "po_cost_rule");
        // each lowest part takes its progress the one way it is measured
        const leaves = P.leaves(p.id), by = (m) => leaves.filter((e) => e.method === m).map((e) => [e.code, `${e.code} · ${e.name}`]);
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
    weightGrid() {
        const cols = [{ key: "name", label: "wf_f_name", kind: "text", hint: "po_hint_wbs_name" }, { key: "share", label: "sc_f_weight", kind: "amount", hint: "po_hint_progress" }];
        const g = new DataGrid("poq", cols, 0);
        g.rows = this.qg.rows.length ? this.qg.rows : [{ name: "", share: "" }];
        this.qg = g;
        return g;
    }
    refuseBox(act) { return `<div class="acl-form">${this.field("poNo", "no", "wf_f_reason", "wf_hint_reason")}</div><div class="acl-acts">${this.btn(act, "wf_reject", "primary")}${this.btn("closebox", "crl_cancel")}</div>`; }
    msGrid() {
        const cols = [{ key: "a", label: "po_col_when", kind: "text", hint: "po_hint_when" }, { key: "amount", label: "po_f_amount", kind: "amount", hint: "po_hint_amount" }];
        const g = new DataGrid("pom", cols, 0);
        g.rows = this.mg.rows.length ? this.mg.rows : [{ a: "", amount: "" }];
        this.mg = g;
        return g;
    }
    billingPage() {
        if (!this.money)
            return `${this.top("pj_billing")}${this.hidden()}`;
        const P = this.P, p = this.proj, who = this.who;
        if (p.capital || !p.billing)
            return `${this.top("pj_billing")}<p class="note">${poEsc(this.t(p.capital ? "po_capital_rule" : "po_internal_rule"))}</p>`;
        let setup = "";
        if (p.billing === "fixed") {
            const rows = P.fixed.filter((x) => x.project === p.id).map((x) => [poEsc(x.day), this.m(x.amount), poEsc(this.t(x.bill ? "po_on_bill" : "po_not_billed"))]);
            setup = this.section("po_schedule", (rows.length ? this.table(["po_col_day", "po_f_amount", "wf_col_state"], rows, [1]) : this.none()) + `${this.msGrid().html(this.c.t, poEsc, "wk:po:grid")}<div class="acl-acts">${this.btn("schedule", "po_set_schedule", "primary")}</div>`, "po_schedule_rule");
        }
        else if (p.billing === "milestone") {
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
    door(page, title) {
        const P = this.P, head = `<h1>${poEsc(title)}</h1><p class="note">${this.c.icon("ui-info")} ${poEsc(this.t("po_door_note"))}</p>`;
        if (!P.projects.length)
            return `${head}<div class="of-empty"><p>${poEsc(this.t("po_empty"))}</p></div>`;
        if (!this.money && page !== "hr_projects")
            return `${head}${this.hidden()}`;
        if (page === "acc_projects") {
            let tb = 0, ta = 0, tc = 0, te = 0, tbl = 0;
            const rows = P.projects.filter((p) => p.state !== "cancelled").map((p) => {
                const f = P.ev(p.id, this.status), billed = P.billedSoFar(p.id);
                tb += f.bac;
                ta += f.ac;
                tc += f.committed;
                te += f.eac;
                tbl += billed;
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
            const rows = P.bills.slice().reverse().map((b) => {
                const p = P.project(b.project);
                const where = b.invoice ? this.t("po_in_lynkinv") : b.outside ? this.t("po_outside_ref", { ref: b.outside }) : "–";
                return [poEsc(b.day), `<strong>${poEsc(p.code)}</strong> ${poEsc(p.name)}`, poEsc(this.t(`po_b_${b.kind}`)), this.m(b.total), poEsc(this.t(`po_bs_${b.state}`)), poEsc(where)];
            });
            return `${head}${this.section("po_bills", rows.length ? this.table(["po_col_day", "po_col_project", "po_col_billing", "po_f_amount", "wf_col_state", "po_col_where"], rows, [3]) : this.none(), "po_bill_rule")}`;
        }
        // hr_projects: who works on what, and the days with too much work
        const rows = P.resources.filter((r) => r.kind !== "equipment").map((r) => {
            const ts = P.tasks.filter((t) => t.assign.some((a) => a.resource === r.id));
            return [poEsc(r.name), poEsc(ts.map((t) => `${P.project(t.project)?.code ?? ""} · ${t.name} (${P.startDay(t.id)}–${P.finishDay(t.id)})`).join("; ") || "–"), poEsc(String(P.overloads().filter((o) => o.resource === r.id).length))];
        });
        return `${head}${this.section("po_resources", rows.length ? this.table(["wf_f_name", "po_tasks", "po_col_over_days"], rows, [2]) : this.none(), "po_overload_rule")}`;
    }
    // ---- sample ------------------------------------------------------------------------------------------------------------------
    loadSample() {
        // The sample starts 20 working days before today; add(k) is k working days from today.
        const today = this.c.today, tmp = new PfCalendar(today), start = tmp.day(tmp.index(today) - 20);
        const P = this.fresh(start);
        this.P = P;
        const add = (k) => P.cal.day(20 + k);
        P.setRole("po-own", "owner", "po-own");
        for (const [id, , r] of PO_PEOPLE)
            if (r !== "owner")
                P.setRole(id, r, "po-own");
        const pf = P.addPortfolio(this.t("po_s_portfolio"), "po-pfm", "po-pfm").id;
        const ana = P.addResource({ name: "Ana", kind: "person", capacity: 480, costRate: 6000, billRate: 12000, person: "po-ana" }, "po-res").id;
        const ben = P.addResource({ name: "Ben", kind: "person", capacity: 480, costRate: 4500, billRate: 9000, person: "po-ben" }, "po-res").id;
        P.addResource({ name: this.t("po_s_crane"), kind: "equipment", capacity: 480, costRate: 3000, billRate: 0 }, "po-res");
        // A time-and-materials project with a chain of tasks.
        const p1 = P.addProject({ code: "P-01", name: this.t("po_s_p1"), portfolio: pf, pm: "po-pm", start, billing: "time_materials", customer: "C-1" }, "po-pm").id;
        P.addWbs(p1, "1", this.t("po_s_design"), "percent", "po-pm");
        P.addWbs(p1, "2", this.t("po_s_build"), "percent", "po-pm");
        P.addWbs(p1, "3", this.t("po_s_test"), "fifty_fifty", "po-pm");
        const t1 = P.addTask({ project: p1, wbs: "1", name: this.t("po_s_design"), days: 5 }, "po-pm").id, t2 = P.addTask({ project: p1, wbs: "2", name: this.t("po_s_build"), days: 10 }, "po-pm").id;
        const t3 = P.addTask({ project: p1, wbs: "3", name: this.t("po_s_test"), days: 5 }, "po-pm").id, m1 = P.addTask({ project: p1, wbs: "3", name: this.t("po_s_golive"), days: 0 }, "po-pm").id;
        P.link(t2, t1, "finish_start", 0, "po-pm");
        P.link(t3, t2, "finish_start", 2, "po-pm");
        P.link(m1, t3, "finish_start", 0, "po-pm");
        P.assign(t1, ana, 480, "po-pm");
        P.assign(t2, ben, 480, "po-pm");
        P.assign(t3, ana, 300, "po-pm");
        P.prepareBudget(p1, [{ wbs: "1", kind: "labour", amount: 400_000 }, { wbs: "2", kind: "labour", amount: 1_000_000 }, { wbs: "2", kind: "material", amount: 200_000 }, { wbs: "3", kind: "labour", amount: 300_000 }], "po-pm");
        P.approveBudget(p1, "po-pfm");
        for (let k = 0; k < 5; k++) {
            const r = P.logTime({ task: t1, resource: ana, day: add(-20 + k), minutes: 480, billable: true }, "po-ana");
            P.approveActual(r.id, "po-pm");
        }
        for (let k = 5; k < 15; k++) {
            const r = P.logTime({ task: t2, resource: ben, day: add(-20 + k), minutes: 480, billable: true }, "po-ben");
            if (k < 14)
                P.approveActual(r.id, "po-pm");
        }
        const c1 = P.commit({ project: p1, wbs: "2", kind: "purchase_order", supplier: this.t("po_s_supplier"), amount: 800_000 }, "po-fin").id;
        const sb = P.addCost({ project: p1, wbs: "2", source: "supplier_bill", day: add(-10), amount: 650_000, text: this.t("po_s_servers"), commitment: c1 }, "po-fin");
        P.approveActual(sb.id, "po-own");
        P.setProgress(p1, "1", { percentBp: 10000 }, "po-pm");
        P.setProgress(p1, "2", { percentBp: 9500 }, "po-pm");
        P.setProgress(p1, "3", { started: true }, "po-pm");
        // A fixed-price project sharing Ben, so an overload shows.
        const p2 = P.addProject({ code: "P-02", name: this.t("po_s_p2"), portfolio: pf, pm: "po-pm2", start, billing: "fixed", contract: 3_000_000, customer: "C-2" }, "po-pm2").id;
        P.addWbs(p2, "1", this.t("po_s_build"), "percent", "po-pm2");
        const b2 = P.addTask({ project: p2, wbs: "1", name: this.t("po_s_build"), days: 10 }, "po-pm2").id;
        P.assign(b2, ben, 240, "po-pm2");
        P.prepareBudget(p2, [{ wbs: "1", kind: "labour", amount: 2_400_000 }], "po-pm2");
        P.approveBudget(p2, "po-fin");
        P.setProgress(p2, "1", { percentBp: 9500 }, "po-pm2");
        const m2 = P.addCost({ project: p2, wbs: "1", source: "material", day: add(-15), amount: 900_000, text: this.t("po_s_licences") }, "po-fin");
        P.approveActual(m2.id, "po-own");
        P.setSchedule(p2, [{ day: add(-10), amount: 1_000_000 }, { day: add(10), amount: 1_000_000 }, { day: add(30), amount: 1_000_000 }], "po-pm2");
        // A milestone project and a percentage-of-completion project.
        const p3 = P.addProject({ code: "P-03", name: this.t("po_s_p3"), portfolio: pf, pm: "po-pm", start, billing: "milestone", contract: 1_200_000, customer: "C-3" }, "po-pm").id;
        P.addWbs(p3, "1", this.t("po_s_p3"), "milestone_weights", "po-pm");
        P.addTask({ project: p3, wbs: "1", name: this.t("po_s_p3"), days: 25 }, "po-pm");
        P.setProgress(p3, "1", { weights: [{ name: this.t("po_s_design"), weightBp: 3000, done: true }, { name: this.t("po_s_build"), weightBp: 6000, done: true }, { name: this.t("po_s_golive"), weightBp: 1000, done: false }] }, "po-pm");
        P.prepareBudget(p3, [{ wbs: "1", kind: "labour", amount: 1_000_000 }], "po-pm");
        P.approveBudget(p3, "po-pfm");
        P.setMilestones(p3, [{ name: this.t("po_s_design"), amount: 300_000 }, { name: this.t("po_s_golive"), amount: 900_000 }], "po-pm");
        P.accept(P.milestones[0].id, add(-5), this.t("po_s_acceptance"), "po-pm");
        const p4 = P.addProject({ code: "P-04", name: this.t("po_s_p4"), portfolio: pf, pm: "po-pm", start, billing: "percent_complete", contract: 5_000_000, customer: "C-4", eac: "plan" }, "po-pm").id;
        P.addWbs(p4, "1", this.t("po_s_p4"), "percent", "po-pm");
        P.addTask({ project: p4, wbs: "1", name: this.t("po_s_p4"), days: 40 }, "po-pm");
        P.prepareBudget(p4, [{ wbs: "1", kind: "subcontract", amount: 4_000_000 }], "po-pm");
        P.approveBudget(p4, "po-pfm");
        const a4 = P.addCost({ project: p4, wbs: "1", source: "supplier_bill", day: add(-12), amount: 1_000_000, text: this.t("po_s_stage") }, "po-fin");
        P.approveActual(a4.id, "po-own");
        P.setProgress(p4, "1", { percentBp: 5000 }, "po-pm");
        // A capital project: its costs are assets being built in LynkAcc, never billed.
        const p5 = P.addProject({ code: "P-05", name: this.t("po_s_p5"), portfolio: pf, pm: "po-pm2", start, capital: true }, "po-pm2").id;
        P.addWbs(p5, "1", this.t("po_s_p5"), "percent", "po-pm2");
        for (const p of [p1, p2, p3, p4, p5])
            P.move(p, "approved", "po-pfm"), P.move(p, "active", "po-pfm");
        this.status = today;
        this.pick = p1;
        this.sampleOn = true;
        this.who = "po-own";
    }
    // ---- buttons and typing -----------------------------------------------------------------------------------------------------
    act(a) {
        if (!a.startsWith("wk:po:"))
            return false;
        const parts = a.split(":"), k = parts[2] ?? "", v = parts[3] ?? "", x = parts[4] ?? "", who = this.who, P = this.P, f = this.f, p = this.proj;
        if (k !== "grid")
            this.note = null;
        if (k === "sample")
            this.loadSample();
        else if (k === "grid") {
            const g = [this.wbsGrid(), this.taskGrid(), this.budgetGrid(), this.msGrid(), this.weightGrid()].find((y) => y.id === v);
            const n = g ? g.act(parts.slice(3).join(":")) : -1;
            if (n > 0)
                this.note = { ok: true, text: this.t("of_grid_added", { n }) };
        }
        else if (k === "move")
            this.said(P.move(v, x, who), "wf_ok_saved");
        else if (k === "project") {
            const kind = f["pk"] ?? "", r = P.addProject({ code: (f["pc"] ?? "").trim(), name: f["pn"] ?? "", portfolio: P.portfolios[0]?.id ?? "", pm: f["ppm"] ?? "po-pm", start: (f["ps"] ?? "").trim(),
                billing: kind && kind !== "capital" ? kind : null, capital: kind === "capital", contract: (f["pv"] ?? "").trim() ? this.amount("pv") : 0, customer: (f["pcu"] ?? "").trim() }, who);
            if (this.said(r, "po_ok_project")) {
                this.pick = r.id;
                for (const y of ["pc", "pn", "ps", "pv", "pcu"])
                    f[y] = "";
            }
        }
        else if (k === "wbs" && p) {
            this.saveRows(this.wbsGrid(), (r) => P.addWbs(p.id, (r["code"] ?? "").trim(), r["name"] ?? "", (r["method"] ?? "percent"), who));
        }
        else if (k === "tasks" && p) {
            this.saveRows(this.taskGrid(), (r) => { const d = (r["days"] ?? "").trim(); return P.addTask({ project: p.id, wbs: r["wbs"] ?? "", name: r["name"] ?? "", days: /^\d+$/.test(d) ? Number(d) : -1 }, who); });
        }
        else if (k === "link") {
            const l = (f["ll"] ?? "0").trim() || "0";
            if (this.said(P.link(f["lt"] ?? "", f["lf"] ?? "", (f["lk"] ?? "finish_start"), /^-?\d+$/.test(l) ? Number(l) : NaN, who), "wf_ok_saved"))
                f["ll"] = "";
        }
        else if (k === "done")
            this.said(P.markDone(v, who), "wf_ok_saved");
        else if (k === "resource") {
            const cap = (f["rc"] ?? "").trim(), r = P.addResource({ name: f["rn"] ?? "", kind: (f["rk"] ?? "person"), capacity: /^\d+$/.test(cap) ? Number(cap) : -1, costRate: (f["rcr"] ?? "").trim() ? this.amount("rcr") : 0, billRate: (f["rbr"] ?? "").trim() ? this.amount("rbr") : 0 }, who);
            if (this.said(r, "wf_ok_saved"))
                for (const y of ["rn", "rc", "rcr", "rbr"])
                    f[y] = "";
        }
        else if (k === "assign") {
            const mm = (f["am"] ?? "").trim();
            if (this.said(P.assign(f["at"] ?? P.tasks[0]?.id ?? "", f["ar"] ?? P.resources[0]?.id ?? "", /^\d+$/.test(mm) ? Number(mm) : -1, who), "wf_ok_saved"))
                f["am"] = "";
        }
        else if (k === "budget" && p) {
            const rows = this.budgetGrid().filled(), lines = rows.map((r) => ({ wbs: r["wbs"] ?? "", kind: (r["kind"] ?? "labour"), amount: parseAmount((r["amount"] ?? "").trim(), 2) ?? -1 }));
            if (this.said(P.prepareBudget(p.id, lines, who, f["br"] ?? ""), "po_ok_budget")) {
                this.bg.reset(1);
                f["br"] = "";
            }
        }
        else if (k === "state") {
            const id = f["cp"] ?? P.projects.find((y) => PORTFOLIO.moves[y.state].some((q) => q !== "approved"))?.id ?? "";
            if (this.said(P.move(id, (f["cst"] ?? "on_hold"), who, f["cr"] ?? ""), "wf_ok_saved")) {
                f["cr"] = "";
                delete f["cp"];
            }
        }
        else if (k === "days" && p) {
            const d = (f["dd"] ?? "").trim();
            if (this.said(P.setDays(f["dt"] ?? P.tasks.find((y) => y.project === p.id)?.id ?? "", /^\d+$/.test(d) ? Number(d) : -1, who), "wf_ok_saved"))
                f["dd"] = "";
        }
        else if (k === "unlink")
            this.said(P.unlink(v, x, who), "wf_ok_saved");
        else if (k === "holidays") {
            if (this.said(P.setHolidays((f["hol"] ?? "").split(",").map((y) => y.trim()).filter(Boolean), who), "wf_ok_saved"))
                delete f["hol"];
        }
        else if (k === "budgetno" || k === "actno") {
            this.open = k === "actno" ? `actno:${v}` : k;
            f["no"] = "";
        }
        else if (k === "closebox")
            this.open = "";
        else if (k === "nobudget" && p) {
            if (this.said(P.refuseBudget(p.id, who, f["no"] ?? ""), "wf_ok_saved"))
                this.open = "";
        }
        else if (k === "noact") {
            if (this.said(P.refuseActual(v, who, f["no"] ?? ""), "wf_ok_saved"))
                this.open = "";
        }
        else if (k === "mark" && p)
            this.said(P.setProgress(p.id, v, x === "done" ? { done: true } : x === "start" ? { started: true } : { milestone: P.el(p.id, v)?.weights[Number(x.slice(1))]?.name ?? "" }, who), "wf_ok_saved");
        else if (k === "units" && p) {
            const n = (y) => (/^\d+$/.test((f[y] ?? "").trim()) ? Number((f[y] ?? "").trim()) : -1);
            const code = f["uw"] ?? P.leaves(p.id).find((e) => e.method === "units")?.code ?? "";
            if (this.said(P.setProgress(p.id, code, { units: [n("ud"), n("up")] }, who), "wf_ok_saved")) {
                f["ud"] = "";
                f["up"] = "";
            }
        }
        else if (k === "weights" && p) {
            const code = f["ww"] ?? P.leaves(p.id).find((e) => e.method === "milestone_weights")?.code ?? "", was = P.el(p.id, code)?.weights ?? [];
            const list = this.weightGrid().filled().map((y) => ({ name: (y["name"] ?? "").trim(), weightBp: parseAmount((y["share"] ?? "").trim(), 2) ?? 0, done: was.some((q) => q.name === (y["name"] ?? "").trim() && q.done) }));
            if (this.said(P.setProgress(p.id, code, { weights: list }, who), "wf_ok_saved"))
                this.qg.reset(1);
        }
        else if (k === "budgetyes")
            this.said(P.approveBudget(v, who), "wf_ok_saved");
        else if (k === "commit" && p) {
            if (this.said(P.commit({ project: p.id, wbs: f["cw"] ?? this.leafOpts()[0]?.[0] ?? "", kind: "purchase_order", supplier: (f["cs"] ?? "").trim(), amount: this.amount("ca") }, who), "wf_ok_saved")) {
                f["cs"] = "";
                f["ca"] = "";
            }
        }
        else if (k === "cost" && p) {
            const mk = (f["xm"] ?? "").trim(), bp = mk ? parseAmount(mk, 2) : 0;
            const r = P.addCost({ project: p.id, wbs: P.commitments.find((c) => c.id === f["xc"])?.wbs ?? f["xw"] ?? this.leafOpts()[0]?.[0] ?? "", commitment: f["xc"] || null, source: (f["xs"] ?? "expense"), day: (f["xd"] ?? "").trim(), amount: this.amount("xa"), text: f["xt"] ?? "", billable: f["xb"] === "yes", markupBp: bp ?? -1 }, who);
            if (this.said(r, "po_ok_cost"))
                for (const y of ["xd", "xt", "xa", "xm"])
                    f[y] = "";
        }
        else if (k === "actyes")
            this.said(P.approveActual(v, who), "wf_ok_saved");
        else if (k === "progress" && p) {
            const bp = parseAmount((f["gv"] ?? "").trim(), 2);
            if (this.said(P.setProgress(p.id, f["gw"] ?? P.leaves(p.id).find((e) => e.method === "percent")?.code ?? "", { percentBp: bp ?? -1 }, who), "wf_ok_saved"))
                f["gv"] = "";
        }
        else if (k === "eac" && p) {
            const m = (f["em"] ?? "cpi"), etc = (f["etc"] ?? "").trim();
            const r = m === "bottom_up" && etc ? P.setEtc(p.id, this.amount("etc"), who) : P.setEacMethod(p.id, m, who);
            if (this.said(r, "wf_ok_saved"))
                f["etc"] = "";
        }
        else if ((k === "schedule" || k === "milestones") && p) {
            const rows = this.msGrid().filled().map((r) => ({ a: (r["a"] ?? "").trim(), amount: parseAmount((r["amount"] ?? "").trim(), 2) ?? -1 }));
            const r = k === "schedule" ? P.setSchedule(p.id, rows.map((y) => ({ day: y.a, amount: y.amount })), who) : P.setMilestones(p.id, rows.map((y) => ({ name: y.a, amount: y.amount })), who);
            if (this.said(r, "wf_ok_saved"))
                this.mg.reset(1);
        }
        else if (k === "accept") {
            if (this.said(P.accept(v, this.status, f["aref"] ?? "", who), "wf_ok_saved"))
                f["aref"] = "";
        }
        else if (k === "bill" && p) {
            P.invoicer = this.c.invoicer?.() ?? null;
            const r = P.prepareBill(p.id, this.status, who);
            this.said(r, "po_ok_bill", { amount: this.c.money(P.bills.find((b) => b.id === r.id)?.total ?? 0) });
        }
        else if (k === "billyes") {
            P.invoicer = this.c.invoicer?.() ?? null;
            this.said(P.approveBill(v, who), "wf_ok_saved");
        }
        else if (k === "billno") {
            if (this.said(P.cancelBill(v, who, f["bw"] ?? ""), "wf_ok_saved"))
                f["bw"] = "";
        }
        else if (k === "outside") {
            if (this.said(P.recordOutside(v, f["bo"] ?? "", who), "wf_ok_saved"))
                f["bo"] = "";
        }
        return true;
    }
    /** One Save adds every good row and keeps each problem row with its reason. */
    saveRows(g, add) {
        const rows = g.filled();
        if (!rows.length) {
            this.note = { ok: false, text: this.t("po_why_lines") };
            return;
        }
        const bad = [];
        let n = 0, why = "";
        for (const r of rows) {
            const res = add(r);
            if (res.ok)
                n++;
            else {
                bad.push(r);
                why ||= res.why ?? "state";
            }
        }
        g.rows = bad.length ? bad : [g.cols.reduce((o, c) => ({ ...o, [c.key]: "" }), {})];
        this.note = bad.length ? { ok: false, text: `${this.t("of_grid_added", { n })} ${this.t(`po_why_${why}`)}` } : { ok: true, text: this.t("of_grid_added", { n }) };
    }
    input(key, value) {
        if (!key.startsWith("wk:po:"))
            return false;
        const rest = key.slice(6);
        if (rest.startsWith("f:"))
            this.f[rest.slice(2)] = value;
        else if (rest === "who")
            this.who = value;
        else if (rest === "pick") {
            this.pick = value;
            this.wg.reset(0);
            this.tg.reset(0);
            this.bg.reset(0);
            this.qg.reset(0);
            this.open = "";
            for (const k of ["gw", "uw", "ww", "xw", "xc", "cw", "dt", "lt"])
                delete this.f[k];
        }
        else if (rest === "status") {
            this.statusTyped = value;
            if (/^\d{4}-\d{2}-\d{2}$/.test(value.trim()))
                this.status = value.trim();
        }
        else if (rest.startsWith("grid:")) {
            const id = rest.slice(5).split(":")[0];
            const g = [this.wg, this.tg, this.bg, this.mg, this.qg].find((y) => y.id === id);
            g?.input(rest.slice(5), value);
        }
        return true;
    }
}
