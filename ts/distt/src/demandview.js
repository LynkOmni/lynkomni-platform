/** LynkProj's demand, scenarios, sprints in the plan and the risk forecast on screen (section 6 leader gaps; rules in
 *  catalog/portfolio.v1.json demand, scenarios, sprints and risk). Pages are drawn only here from ts/src/demandlive.ts on the same
 *  portfolio engine the portfolio pages use (PortView's LivePortfolio, so a project approved here appears there at once).
 *  Suggestions and forecasts are labelled; the status summary is a draft a person checks. Words live in web/work (prefix dm_);
 *  the host binds data-act (wk:dm:...) and data-in (wk:dm:...). */
import { LiveDemand, DM_CRITERIA, DM_SCALE, SP_POINTS } from "./demandlive.js";
import { PO_PEOPLE } from "./portview.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
export const DEMAND_PAGES = ["pj_intake", "pj_scenarios", "pj_sprints", "pj_risk"];
const dmEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Basis points as a percentage with two decimals, from whole numbers only. */
const dmBp = (n) => `${Math.floor(n / 100)}.${String(n % 100).padStart(2, "0")}`;
/** The engine's plain reasons that have no word of their own read as "this can no longer be done". */
const DM_PLAIN = new Set(["request", "scenario", "item"]);
export class DemandView {
    c;
    note = null;
    f = {};
    picks = [];
    suggested = false;
    el = "";
    D = null;
    bound = null;
    ig = new DataGrid("dmi", [], 0);
    constructor(c) {
        this.c = c;
    }
    t = (k, v) => this.c.t(k, v);
    get port() { return this.c.port(); }
    get P() { return this.port.P; }
    /** One demand book per portfolio engine: loading the sample makes a new engine, and the demand follows it. */
    get Dm() { if (!this.D || this.bound !== this.P) {
        this.D = new LiveDemand(this.P);
        this.bound = this.P;
        this.picks = [];
        this.el = "";
    } return this.D; }
    get who() { return this.port.who; }
    m(n) { return dmEsc(this.c.money(n)); }
    name(p) { return PO_PEOPLE.find((x) => x[0] === p)?.[1] ?? p; }
    // ---- parts -------------------------------------------------------------------------------------------------------------------
    top(page) {
        const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
        const who = PO_PEOPLE.map(([id, nm, r]) => [id, `${nm} · ${this.t(`po_role_${r}`)}`]);
        return `<h1>${dmEsc(this.t(`wk_page_${page}`))}</h1>${this.port.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${dmEsc(this.t("po_sample_on"))}</span></p>` : ""}
      <p class="note">${dmEsc(this.t(`dm_rule_${page}`))}</p><div class="acl-form">${this.choose("dmWho", "who", "wf_working_as", who, this.who)}</div>${n}`;
    }
    choose(id, key, label, opts, v) {
        return `<label class="of-field" for="${id}"><span>${dmEsc(this.t(label))}</span><select id="${id}" data-in="wk:dm:${key}">${opts.map(([a, b]) => `<option value="${dmEsc(a)}"${a === v ? " selected" : ""}>${dmEsc(b)}</option>`).join("")}</select></label>`;
    }
    select(id, key, label, opts) {
        const v = this.f[key] ?? opts[0]?.[0] ?? "";
        return `<label class="of-field" for="${id}"><span>${dmEsc(this.t(label))}</span><select id="${id}" data-in="wk:dm:f:${key}">${opts.map(([a, b]) => `<option value="${dmEsc(a)}"${a === v ? " selected" : ""}>${dmEsc(b)}</option>`).join("")}</select></label>`;
    }
    field(id, key, label, hint, mode = "text") {
        return `<label class="of-field" for="${id}"><span>${dmEsc(this.t(label))}</span><input id="${id}" data-in="wk:dm:f:${key}" inputmode="${mode}" autocomplete="off" value="${dmEsc(this.f[key] ?? "")}" placeholder="${dmEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
    }
    btn(act, word, cls = "secondary", vars) { return `<button class="${cls}" data-act="wk:dm:${dmEsc(act)}">${dmEsc(this.t(word, vars))}</button>`; }
    table(head, rows, num = []) {
        const h = head.map((x) => this.t(x)), wide = head.length > 4 ? " acl-wide" : "";
        return `<div class="dg-wrap acl-wrap${wide}"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${dmEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${dmEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    acts(list) { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
    section(title, body, rule) { return `<section class="of-form"><h2>${dmEsc(this.t(title))}</h2>${rule ? `<p class="note">${dmEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
    none() { return `<p class="note">${dmEsc(this.t("wf_none"))}</p>`; }
    label(word) { return `<p class="of-sample">${this.c.icon("ui-info")}<span>${dmEsc(this.t(word))}</span></p>`; }
    said(r, okWord, vars = {}) {
        const w = r.why ?? "state", key = w.includes("_why_") ? w : `po_why_${DM_PLAIN.has(w) ? "state" : w}`;
        this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(key) };
        return r.ok;
    }
    whole(key) { const v = (this.f[key] ?? "").trim(); return /^\d+$/.test(v) ? Number(v) : -1; }
    amount(key) { return parseAmount((this.f[key] ?? "").trim(), 2) ?? -1; }
    score(r) { const s = this.Dm.score(r); return s === null ? dmEsc(this.t("dm_not_scored")) : dmEsc(dmBp(s)); }
    empty(page) {
        return `${this.top(page)}<div class="of-empty"><p>${dmEsc(this.t("po_empty"))}</p><p class="note">${dmEsc(this.t("po_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>`;
    }
    draw(page) {
        if (!this.P.portfolios.length)
            return this.empty(page);
        switch (page) {
            case "pj_intake": return this.intakePage();
            case "pj_scenarios": return this.scenarioPage();
            case "pj_sprints": return this.sprintPage();
            case "pj_risk": return this.riskPage();
            default: return "";
        }
    }
    // ---- demand ----------------------------------------------------------------------------------------------------------------------
    intakePage() {
        const D = this.Dm, who = this.who, open = D.ranked();
        const pms = PO_PEOPLE.filter((x) => x[2] === "project_manager").map(([id, nm]) => [id, nm]);
        const rows = open.map((r) => {
            const mine = r.by === who;
            const a = mine ? [this.btn(`withdraw:${r.id}`, "dm_withdraw", "link")] : [this.btn(`approve:${r.id}`, "wf_approve", "primary"), this.btn(`reject:${r.id}`, "wf_reject")];
            return [`<strong>${dmEsc(r.code)}</strong> ${dmEsc(r.title)}<br><span class="note">${dmEsc(this.t("dm_asked_by", { name: this.name(r.by) }))}</span>`, this.m(r.cost), dmEsc(String(r.days)),
                this.score(r), dmEsc(this.t("dm_scorers", { n: r.scores.size })), this.acts(a)];
        });
        const crit = DM_CRITERIA.map((c) => this.select(`dmS${c}`, `s_${c}`, `dm_c_${c}`, Array.from({ length: DM_SCALE + 1 }, (_, i) => [String(i), String(i)])));
        const scoreForm = open.length ? this.section("dm_score", `<div class="acl-form">${this.select("dmSr", "sr", "dm_f_request", open.map((r) => [r.id, `${r.code} · ${r.title}`]))}${crit.join("")}</div>
      <div class="acl-acts">${this.btn("score", "dm_score", "primary")}</div>`, "dm_score_rule") : "";
        const decide = open.length ? `<div class="acl-form">${this.select("dmPm", "pm", "po_col_pm", pms)}${this.field("dmSt", "st", "po_f_start", "of_hint_date", "numeric")}${this.field("dmWhy", "why", "wf_f_reason", "wf_hint_reason")}</div>` : "";
        const done = D.requests.filter((r) => r.state !== "submitted" && r.state !== "scored").map((r) => [`<strong>${dmEsc(r.code)}</strong> ${dmEsc(r.title)}`, dmEsc(this.t(`dm_st_${r.state}`)), this.score(r),
            dmEsc(r.decidedBy ? this.name(r.decidedBy) : "–"), dmEsc(r.reason || "–")]);
        const ask = this.section("dm_ask", `<div class="acl-form">${this.field("dmCode", "code", "po_f_code", "po_hint_code")}${this.field("dmTitle", "title", "wf_f_name", "dm_hint_title")}
      ${this.field("dmCost", "cost", "dm_f_cost", "po_hint_amount", "decimal")}${this.field("dmDays", "days", "po_f_days", "po_hint_days", "numeric")}</div><div class="acl-acts">${this.btn("ask", "dm_ask", "primary")}</div>`, "dm_ask_rule");
        return `${this.top("pj_intake")}${this.section("dm_open", (rows.length ? this.table(["po_col_project", "dm_f_cost", "po_f_days", "dm_col_score", "dm_col_scorers", "of_col_action"], rows, [1, 2, 3]) : this.none()) + decide)}
      ${scoreForm}${ask}${done.length ? this.section("dm_decided", this.table(["po_col_project", "wf_col_state", "dm_col_score", "dm_col_decided_by", "wf_f_reason"], done, [2])) : ""}`;
    }
    // ---- scenarios -------------------------------------------------------------------------------------------------------------------
    scenarioPage() {
        const D = this.Dm, open = D.ranked().filter((r) => D.score(r) !== null);
        this.picks = this.picks.filter((p) => open.some((r) => r.id === p));
        const rows = open.map((r) => {
            const inIt = this.picks.includes(r.id);
            return [`<strong>${dmEsc(r.code)}</strong> ${dmEsc(r.title)}`, this.m(r.cost), dmEsc(String(r.days)), this.score(r), dmEsc(this.t(inIt ? "wf_yes" : "wf_no")),
                this.acts([this.btn(`pick:${r.id}`, inIt ? "dm_take_out" : "dm_put_in", "link")])];
        });
        const budget = this.amount("budget"), days = this.whole("sdays");
        let sum = 0, sd = 0, ss = 0;
        for (const p of this.picks) {
            const r = D.request(p);
            sum += r.cost;
            sd += r.days;
            ss += D.score(r) ?? 0;
        }
        const live = budget > 0 ? `<p>${dmEsc(this.t(sum <= budget && (days <= 0 || sd <= days) ? "dm_fits" : "dm_not_fit", { cost: this.c.money(sum), days: sd, score: dmBp(ss) }))}</p>` : "";
        const form = `<div class="acl-form">${this.field("dmSn", "sname", "wf_f_name", "dm_hint_scenario")}${this.field("dmSb", "budget", "dm_f_budget", "po_hint_amount", "decimal")}${this.field("dmSd", "sdays", "dm_f_days_free", "po_hint_days", "numeric")}</div>
      ${this.suggested ? this.label("dm_suggestion_label") : ""}${live}<div class="acl-acts">${this.btn("suggest", "dm_suggest")}${this.btn("save", "dm_save_scenario", "primary")}</div>`;
        const pms = PO_PEOPLE.filter((x) => x[2] === "project_manager").map(([id, nm]) => [id, nm]);
        const sc = D.scenarios.map((s) => {
            const tt = D.totals(s);
            return [dmEsc(s.name), dmEsc(String(s.picks.length)), this.m(tt.cost), this.m(s.budget), dmEsc(String(tt.days)), dmEsc(dmBp(tt.score)),
                dmEsc(this.t(s.applied ? "dm_applied" : tt.fits ? "dm_fits_short" : "dm_over", { amount: this.c.money(tt.over), days: tt.overDays })), this.acts(s.applied ? [] : [this.btn(`apply:${s.id}`, "dm_apply", "primary")])];
        });
        return `${this.top("pj_scenarios")}${this.section("dm_candidates", (rows.length ? this.table(["po_col_project", "dm_f_cost", "po_f_days", "dm_col_score", "dm_col_in", "of_col_action"], rows, [1, 2, 3]) : this.none()) + form, "dm_scenario_rule")}
      ${this.section("dm_scenarios", sc.length ? this.table(["wf_f_name", "dm_col_projects", "dm_f_cost", "dm_f_budget", "po_f_days", "dm_col_score", "wf_col_state", "of_col_action"], sc, [1, 2, 3, 4, 5]) + `<div class="acl-form">${this.select("dmApm", "apm", "po_col_pm", pms)}${this.field("dmAst", "ast", "po_f_start", "of_hint_date", "numeric")}</div>` : this.none(), "dm_apply_rule")}`;
    }
    // ---- sprints -----------------------------------------------------------------------------------------------------------------------
    elements() {
        const P = this.P;
        const out = [];
        for (const p of P.projects)
            for (const e of P.leaves(p.id))
                if (e.method === "units")
                    out.push([`${p.id}|${e.code}`, `${p.code} · ${e.code} ${e.name}`]);
        return out;
    }
    itemGrid() {
        const cols = [{ key: "title", label: "dm_f_item", kind: "text", hint: "dm_hint_item" }, { key: "points", label: "dm_f_points", kind: "choice", options: SP_POINTS.map((n) => [String(n), String(n)]) }];
        const g = new DataGrid("dmi", cols, 0, { points: "3" });
        g.rows = this.ig.rows.length ? this.ig.rows : [{ title: "", points: "3" }];
        this.ig = g;
        return g;
    }
    sprintPage() {
        const D = this.Dm, els = this.elements();
        if (!els.length)
            return `${this.top("pj_sprints")}${this.section("dm_sprints", `<p class="note">${dmEsc(this.t("dm_no_units"))}</p>`)}`;
        if (!els.some(([k]) => k === this.el))
            this.el = els[0][0];
        const [pj, wbs] = this.el.split("|");
        const sprints = D.sprints.filter((s) => s.project === pj && s.wbs === wbs), openOnes = sprints.filter((s) => s.state !== "closed");
        const items = D.items.filter((i) => i.project === pj && i.wbs === wbs);
        const rows = items.map((i) => {
            const s = i.sprint ? D.sprint(i.sprint) : undefined;
            const a = [];
            if (!i.done && s?.state === "open")
                a.push(this.btn(`finish:${i.id}`, "po_mark_done", "link"));
            if (!i.done && (!s || s.state === "planned"))
                for (const o of openOnes.filter((x) => x.state === "planned" && x.id !== s?.id))
                    a.push(this.btn(`plan:${i.id}:${o.id}`, "dm_into", "link", { name: o.name }));
            if (!i.done && s?.state === "planned")
                a.push(this.btn(`plan:${i.id}:-`, "dm_to_backlog", "link"));
            return [dmEsc(i.title), dmEsc(String(i.points)), dmEsc(s ? s.name : this.t("dm_backlog")), dmEsc(this.t(i.done ? "po_done" : "dm_not_done")), this.acts(a)];
        });
        const sp = sprints.map((s) => {
            const b = D.burndown(s.id), a = s.state === "planned" ? [this.btn(`start:${s.id}`, "dm_start", "primary")] : s.state === "open" ? [this.btn(`close:${s.id}`, "dm_close", "primary")] : [];
            return [dmEsc(s.name), dmEsc(s.start), dmEsc(String(s.days)), dmEsc(this.t(`dm_sp_${s.state}`)), dmEsc(s.state === "closed" ? this.t("dm_points_of", { done: s.done, n: s.total }) : this.t("dm_points_left", { n: b.left, plan: b.planned[Math.floor(s.days / 2)] ?? 0 })), this.acts(a)];
        });
        const v = D.velocity(pj, wbs), el = this.P.el(pj, wbs);
        const head = `<div class="acl-form">${this.choose("dmEl", "el", "po_f_wbs", els, this.el)}</div><p>${dmEsc(this.t("dm_progress", { pct: dmBp(this.P.progressBp(el)) }))}${v.length ? ` · ${dmEsc(this.t("dm_velocity", { list: v.join(", ") }))}` : ""}</p>`;
        const addSprint = `<div class="acl-form">${this.field("dmSpn", "spn", "wf_f_name", "dm_hint_sprint")}${this.field("dmSps", "sps", "po_f_start", "of_hint_date", "numeric")}${this.field("dmSpd", "spd", "po_f_days", "po_hint_days", "numeric")}</div><div class="acl-acts">${this.btn("sprint", "dm_add_sprint", "primary")}</div>`;
        return `${this.top("pj_sprints")}${head}${this.section("dm_sprints", (sp.length ? this.table(["wf_f_name", "po_f_start", "po_f_days", "wf_col_state", "dm_col_points", "of_col_action"], sp, [2]) : this.none()) + addSprint, "dm_sprint_rule")}
      ${this.section("dm_backlog", (rows.length ? this.table(["dm_f_item", "dm_f_points", "dm_col_sprint", "wf_col_state", "of_col_action"], rows, [1]) : this.none()) + `<h3>${dmEsc(this.t("dm_add_items"))}</h3>${this.itemGrid().html(this.c.t, dmEsc, "wk:dm:grid")}<div class="acl-acts">${this.btn("items", "dm_add_items", "primary")}</div>`)}`;
    }
    // ---- risk forecast and status summary --------------------------------------------------------------------------------------------
    riskPage() {
        const D = this.Dm, P = this.P, status = this.port.status;
        if (!P.projects.length)
            return `${this.top("pj_risk")}${this.none()}`;
        const rows = P.projects.filter((p) => p.state !== "cancelled" && p.state !== "closed").map((p) => {
            const r = D.risk(p.id, status);
            const why = r.reasons.length ? r.reasons.map((x) => this.t(`dm_r_${x.key}`, { n: x.key === "cpi" || x.key === "spi" ? dmBp(Math.round(Number(x.value) / 100)) : x.key === "over_budget" || x.key === "commitments_over" ? this.c.money(Number(x.value)) : String(x.value ?? ""), points: x.points })).join(" · ") : this.t("dm_r_none");
            return [`<strong>${dmEsc(p.code)}</strong> ${dmEsc(p.name)}`, `<strong>${dmEsc(this.t(`dm_level_${r.level}`))}</strong>`, dmEsc(String(r.points)), `<span class="note">${dmEsc(why)}</span>`,
                dmEsc(r.finish ?? "–"), dmEsc(r.forecast ?? "–"), this.acts([this.btn(`sum:${p.id}`, "dm_draft_summary", "link")])];
        });
        const sid = this.f["sum"] && P.project(this.f["sum"]) ? this.f["sum"] : "";
        const sum = sid ? this.section("dm_summary", `${this.label("dm_draft_label")}<div class="dm-draftbox">${D.summary(sid, status).map((l) => `<p>${dmEsc(this.t(l.key, l.vars))}</p>`).join("")}</div>`) : "";
        return `${this.top("pj_risk")}${this.label("dm_forecast_label")}${this.section("dm_risks", this.table(["po_col_project", "dm_col_level", "dm_col_points", "dm_col_reasons", "po_col_finish", "dm_col_forecast", "of_col_action"], rows, [2]))}${sum}`;
    }
    // ---- sample ------------------------------------------------------------------------------------------------------------------------
    loadSample() {
        this.port.act("wk:po:sample");
        const D = this.Dm, P = this.P, pf = P.portfolios[0].id, today = this.c.today;
        const a = D.ask({ code: "P-06", title: this.t("dm_s_r1"), portfolio: pf, cost: 4_500_000, days: 30 }, "po-pm").id;
        const b = D.ask({ code: "P-07", title: this.t("dm_s_r2"), portfolio: pf, cost: 2_000_000, days: 15 }, "po-pm2").id;
        const c = D.ask({ code: "P-08", title: this.t("dm_s_r3"), portfolio: pf, cost: 3_000_000, days: 25 }, "po-ana").id;
        D.ask({ code: "P-09", title: this.t("dm_s_r4"), portfolio: pf, cost: 1_000_000, days: 10 }, "po-ben");
        D.scoreIt(a, { value: 5, fit: 4, urgency: 3, risk: 2 }, "po-fin");
        D.scoreIt(a, { value: 4, fit: 4, urgency: 4, risk: 2 }, "po-pfm");
        D.scoreIt(b, { value: 3, fit: 4, urgency: 4, risk: 1 }, "po-fin");
        D.scoreIt(c, { value: 4, fit: 3, urgency: 2, risk: 3 }, "po-pfm");
        D.addScenario({ name: this.t("dm_s_scenario"), budget: 6_000_000, days: 60, picks: D.suggest(6_000_000, 60) }, "po-pfm");
        const p1 = P.projects[0].id;
        P.addWbs(p1, "4", this.t("dm_s_app"), "units", "po-pm");
        const ids = [["dm_s_i1", 5], ["dm_s_i2", 3], ["dm_s_i3", 8], ["dm_s_i4", 2]].map(([k, n]) => D.addItem({ project: p1, wbs: "4", title: this.t(k), points: n }, "po-pm").id);
        const s1 = D.addSprint({ project: p1, wbs: "4", name: this.t("dm_s_sprint", { n: 1 }), start: P.cal.day(P.cal.index(today) - 10), days: 10 }, "po-pm").id;
        D.plan(ids[0], s1, "po-pm");
        D.plan(ids[1], s1, "po-pm");
        D.start(s1, "po-pm");
        D.finishItem(ids[0], "po-ana");
        D.close(s1, "po-pm");
        const s2 = D.addSprint({ project: p1, wbs: "4", name: this.t("dm_s_sprint", { n: 2 }), start: today, days: 10 }, "po-pm").id;
        D.plan(ids[1], s2, "po-pm");
        D.plan(ids[2], s2, "po-pm");
        D.start(s2, "po-pm");
        this.el = `${p1}|4`;
        this.picks = [];
        this.suggested = false;
    }
    // ---- buttons and typing ------------------------------------------------------------------------------------------------------------
    act(a) {
        if (!a.startsWith("wk:dm:"))
            return false;
        const parts = a.split(":"), k = parts[2] ?? "", v = parts[3] ?? "", x = parts[4] ?? "", D = this.Dm, who = this.who, f = this.f;
        if (k !== "grid")
            this.note = null;
        if (k === "sample")
            this.loadSample();
        else if (k === "ask") {
            const r = D.ask({ code: f["code"] ?? "", title: f["title"] ?? "", portfolio: this.P.portfolios[0]?.id ?? "", cost: this.amount("cost"), days: this.whole("days") }, who);
            if (this.said(r, "dm_ok_asked"))
                for (const y of ["code", "title", "cost", "days"])
                    f[y] = "";
        }
        else if (k === "score") {
            const s = {};
            for (const c of DM_CRITERIA)
                s[c] = Number(f[`s_${c}`] ?? "0");
            const id = f["sr"] ?? D.ranked()[0]?.id ?? "";
            const r = D.scoreIt(id, s, who);
            this.said(r, "dm_ok_scored", { score: dmBp(r.value ?? 0) });
        }
        else if (k === "approve")
            this.said(D.approve(v, { pm: f["pm"] ?? "po-pm", start: (f["st"] ?? "").trim() || this.c.today }, who), "dm_ok_approved");
        else if (k === "reject") {
            if (this.said(D.reject(v, f["why"] ?? "", who), "wf_ok_saved"))
                f["why"] = "";
        }
        else if (k === "withdraw")
            this.said(D.withdraw(v, who), "wf_ok_saved");
        else if (k === "pick") {
            this.picks = this.picks.includes(v) ? this.picks.filter((p) => p !== v) : [...this.picks, v];
            this.suggested = false;
        }
        else if (k === "suggest") {
            const b = this.amount("budget");
            if (b <= 0)
                this.said({ ok: false, why: "amount" }, "");
            else {
                this.picks = D.suggest(b, Math.max(0, this.whole("sdays")));
                this.suggested = true;
            }
        }
        else if (k === "save") {
            const r = D.addScenario({ name: f["sname"] ?? "", budget: this.amount("budget"), days: Math.max(0, this.whole("sdays")), picks: this.picks }, who);
            if (this.said(r, "wf_ok_saved")) {
                f["sname"] = "";
                this.suggested = false;
            }
        }
        else if (k === "apply") {
            const r = D.apply(v, { pm: f["apm"] ?? "po-pm", start: (f["ast"] ?? "").trim() || this.c.today }, who);
            this.said(r, "dm_ok_applied", { n: r.done?.length ?? 0, m: r.failed?.length ?? 0 });
        }
        else if (k === "grid") {
            const n = this.itemGrid().act(parts.slice(3).join(":"));
            if (n > 0)
                this.note = { ok: true, text: this.t("of_grid_added", { n }) };
        }
        else if (k === "items") {
            const [pj, wbs] = this.el.split("|");
            const g = this.itemGrid();
            let added = 0;
            const bad = [];
            for (const r of g.filled()) {
                const res = D.addItem({ project: pj, wbs, title: r["title"] ?? "", points: Number(r["points"] ?? "0") }, who);
                if (res.ok)
                    added++;
                else
                    bad.push(res.why ?? "state");
            }
            if (bad.length)
                this.said({ ok: false, why: bad[0] }, "");
            else if (added) {
                this.note = { ok: true, text: this.t("of_grid_added", { n: added }) };
                g.reset(1);
            }
        }
        else if (k === "sprint") {
            const [pj, wbs] = this.el.split("|");
            if (this.said(D.addSprint({ project: pj, wbs, name: f["spn"] ?? "", start: (f["sps"] ?? "").trim(), days: this.whole("spd") }, who), "wf_ok_saved"))
                for (const y of ["spn", "sps", "spd"])
                    f[y] = "";
        }
        else if (k === "plan")
            this.said(D.plan(v, x === "-" ? null : x, who), "wf_ok_saved");
        else if (k === "start")
            this.said(D.start(v, who), "wf_ok_saved");
        else if (k === "finish")
            this.said(D.finishItem(v, who), "wf_ok_saved");
        else if (k === "close") {
            const r = D.close(v, who);
            this.said(r, "dm_ok_closed", { n: r.value ?? 0 });
        }
        else if (k === "sum")
            f["sum"] = v;
        return true;
    }
    input(key, value) {
        if (!key.startsWith("wk:dm:"))
            return false;
        const rest = key.slice(6);
        if (rest.startsWith("f:"))
            this.f[rest.slice(2)] = value;
        else if (rest === "who")
            this.port.who = value;
        else if (rest === "el") {
            this.el = value;
            this.ig.reset(0);
        }
        else if (rest.startsWith("grid:"))
            this.ig.input(rest.slice(5), value);
        return true;
    }
}
