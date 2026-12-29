/** Sales commission on screen (enterprise step 5d; catalog/commission.v1.json; Johnny's CRM-10): plans with marginal tiers and
 *  quarterly quotas, credit from won deals split exactly with overlays, quarter statements with clawbacks, disputes and carried
 *  totals, the run prepared by sales operations and approved by finance, the accrual sent to LynkAcc and the statements taken into
 *  LynkHR's payroll. Pages are drawn only here from LynkCRM's commission engine (ts/src/comlive.ts): in LynkCRM (commission,
 *  plans and quotas, credits), in LynkAcc (accrual and reconciliation) and in LynkHR (my commission and payroll). Words live in
 *  web/office (prefix cm_). The host binds data-act (of:cm:...) and data-in (of:cm:...). */
import { LiveCommission, comPeopleFromWorkforce, quarterOf, quarterEnd } from "./comlive.js";
import { LiveWorkforce } from "./workforcelive.js";
import { LivePay } from "./paylive.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
/** The pages: LynkCRM's three, and the doors in LynkAcc and LynkHR. */
export const COM_PAGES = ["crm_commission", "crm_comp_plans", "crm_comp_credits", "acc_commission", "hr_commission"];
const cmEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** A run's state as one of the five user states. */
const CM_CHIP = { draft: "queued", calculated: "sent", approved: "accepted", posted: "accepted", paid: "confirmed" };
/** Who you can work as in the sample (labelled Sample): the commission roles, LynkHR's payroll person and three reps under Grace. */
const CM_SEATS = [
    { id: "u-owner", role: "owner", name: "of_role_owner" }, { id: "u-fin", role: "finance", name: "cm_role_finance" }, { id: "u-ops", role: "sales_ops", name: "cm_role_sales_ops" },
    { id: "u-hr", role: "hr", name: "cm_role_hr" }, { id: "grace", role: "manager", name: "of_sample_staff_1" },
    { id: "eric", role: "rep", name: "of_sample_staff_2" }, { id: "aline", role: "rep", name: "wk_sample_staff_3" }, { id: "patrick", role: "rep", name: "wk_sample_staff_4" },
];
const cmPct = (bp) => `${(bp / 100).toFixed(2).replace(/\.?0+$/, "")}%`;
const qPrev = (q) => { const y = Number(q.slice(0, 4)), n = Number(q.slice(6)); return n === 1 ? `${y - 1}-Q4` : `${y}-Q${n - 1}`; };
const qMid = (q) => { const y = q.slice(0, 4), n = Number(q.slice(6)); return `${y}-${String((n - 1) * 3 + 2).padStart(2, "0")}-15`; };
const qNextMonth = (q) => { const y = Number(q.slice(0, 4)), n = Number(q.slice(6)); return n === 4 ? `${y + 1}-01` : `${y}-${String(n * 3 + 1).padStart(2, "0")}`; };
export class ComView {
    c;
    who = "u-ops";
    note = null;
    sampleOn = false;
    open = "";
    f = {};
    tp = [];
    qp = [];
    sp = [];
    op = [];
    tg = new DataGrid("cmt", [], 0);
    qg = new DataGrid("cmq", [], 0);
    sg = new DataGrid("cms", [], 0);
    og = new DataGrid("cmo", [], 0);
    /** This page's seats: LynkHR gives the sample's people their own ids when they are hired. */
    seats = CM_SEATS.map((s) => ({ ...s }));
    boundTo = null;
    E;
    W;
    P;
    constructor(c) {
        this.c = c;
    }
    t = (k, v) => this.c.t(k, v);
    m = (n) => cmEsc(this.c.money(n));
    /** The engine follows LynkAcc's books: a new set of books (the sample) starts it again, with its own sample sales team in LynkHR. */
    get X() {
        const b = this.c.books();
        if (b !== this.boundTo || !this.E) {
            this.boundTo = b;
            this.W = new LiveWorkforce(() => this.c.today);
            this.W.users = [{ id: "u-owner", role: "owner" }, { id: "u-hr", role: "hr" }];
            this.P = new LivePay(this.W);
            this.E = new LiveCommission(comPeopleFromWorkforce(this.W), () => this.c.today);
            this.seats = CM_SEATS.map((x) => ({ ...x }));
            this.E.users = this.seats.filter((s) => s.role !== "hr").map((s) => ({ id: s.id, role: s.role }));
            this.sampleOn = false;
        }
        return this.E;
    }
    get pay() { void this.X; return this.P; }
    role(id = this.who) { return this.seats.find((p) => p.id === id)?.role ?? ""; }
    keeper() { return ["sales_ops", "owner"].includes(this.role()); }
    nameOf(id) { const s = this.seats.find((x) => x.id === id); return s ? this.t(s.name) : (this.W?.person(id)?.name ?? id); }
    reps() { return this.W ? this.W.staff.map((p) => p.id) : []; }
    title(page) { return this.t(`cm_page_${page}`); }
    quarter() { const runs = this.X.runs.map((r) => r.quarter); return this.f["q"] ?? (runs.length ? runs[runs.length - 1] : qPrev(quarterOf(this.c.today))); }
    // ---- parts -----------------------------------------------------------------------------------------------------------------
    top(page) {
        const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
        const who = `<label class="of-field acl-who" for="cmWho"><span>${cmEsc(this.t("acl_working_as"))}</span><select id="cmWho" data-in="of:cm:who">${this.seats.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${cmEsc(p.role === "owner" || p.name.startsWith("cm_role_") ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`cm_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
        return `<h1>${cmEsc(this.title(page))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${cmEsc(this.t("cm_sample_on"))}</span></p>` : ""}<div class="acl-form">${who}</div>${n}<p class="note">${cmEsc(this.t(`cm_rule_${page}`))}</p>`;
    }
    btn(act, word, cls = "secondary", vars) { return `<button class="${cls}" data-act="of:cm:${cmEsc(act)}">${cmEsc(this.t(word, vars))}</button>`; }
    field(id, key, label, hint, mode = "text") {
        return `<label class="of-field" for="${id}"><span>${cmEsc(this.t(label))}</span><input id="${id}" data-in="of:cm:f:${key}" inputmode="${mode}" autocomplete="off" value="${cmEsc(this.f[key] ?? "")}" placeholder="${cmEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
    }
    select(id, key, label, opts) {
        const v = this.f[key] ?? opts[0]?.[0] ?? "";
        return `<label class="of-field" for="${id}"><span>${cmEsc(this.t(label))}</span><select id="${id}" data-in="of:cm:f:${key}">${opts.map(([a, b]) => `<option value="${cmEsc(a)}"${a === v ? " selected" : ""}>${cmEsc(b)}</option>`).join("")}</select></label>`;
    }
    table(head, rows, num = []) {
        const h = head.map((x) => this.t(x));
        return `<div class="dg-wrap"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${cmEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${cmEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    acts(list) { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
    why(word) { return `<span class="of-why">${cmEsc(this.t(word))}</span>`; }
    section(title, body, rule) { return `<section class="of-form"><h2>${cmEsc(this.t(title))}</h2>${rule ? `<p class="note">${cmEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
    none() { return `<p class="note">${cmEsc(this.t("cm_none"))}</p>`; }
    said(r, okWord, vars = {}) { this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(r.why ?? "wf_why_state") }; return r.ok; }
    chip(r) { return `${this.c.chip(CM_CHIP[r.state] ?? "queued")} ${cmEsc(this.t(`cm_st_${r.state}`))}`; }
    empty(page) {
        return `${this.top(page)}<div class="of-empty"><p>${cmEsc(this.t("cm_no_plans"))}</p><p class="note">${cmEsc(this.t("cm_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}${this.keeper() ? this.btn("go:crm_comp_plans", "cm_page_crm_comp_plans") : ""}</div></div>`;
    }
    quarterPick() {
        const now = quarterOf(this.c.today), list = [...new Set([...this.X.runs.map((r) => r.quarter), qPrev(now), now])].sort();
        return `<div class="acl-form">${this.select("cmQ", "q", "cm_f_quarter", list.map((q) => [q, q]))}</div>`;
    }
    // ---- grids: tiers, quotas, splits and overlays, typed or pasted several at once ------------------------------------------
    tierGrid() {
        const g = new DataGrid("cmt", [{ key: "from", label: "cm_f_from_pct", kind: "amount", hint: "cm_hint_from_pct" }, { key: "rate", label: "cm_f_rate_pct", kind: "amount", hint: "cm_hint_rate_pct" }], 0);
        g.rows = this.tg.rows.length ? this.tg.rows : [{ from: "0", rate: "" }, { from: "", rate: "" }];
        this.tg = g;
        return g;
    }
    peopleOpts() { return this.reps().map((p) => [p, this.nameOf(p)]); }
    quotaGrid() {
        const first = this.reps()[0] ?? "";
        const g = new DataGrid("cmq", [{ key: "person", label: "cm_col_person", kind: "choice", options: this.peopleOpts() }, { key: "quarter", label: "cm_f_quarter", kind: "text", hint: "cm_hint_quarter" }, { key: "amount", label: "cm_col_quota", kind: "amount", hint: "cm_hint_quota" }], 0, { person: first });
        g.rows = this.qg.rows.length ? this.qg.rows : [{ person: first, quarter: "", amount: "" }];
        this.qg = g;
        return g;
    }
    shareGrid(which) {
        const first = this.reps()[0] ?? "", id = which === "s" ? "cms" : "cmo";
        const g = new DataGrid(id, [{ key: "person", label: "cm_col_person", kind: "choice", options: this.peopleOpts() }, { key: "pct", label: "cm_f_share_pct", kind: "amount", hint: "cm_hint_share_pct" }], 0, { person: first });
        const cur = which === "s" ? this.sg : this.og;
        g.rows = cur.rows.length ? cur.rows : [{ person: first, pct: "" }];
        if (which === "s")
            this.sg = g;
        else
            this.og = g;
        return g;
    }
    // ---- pages -------------------------------------------------------------------------------------------------------------------
    draw(page) {
        switch (page) {
            case "crm_commission": return this.runPage();
            case "crm_comp_plans": return this.plansPage();
            case "crm_comp_credits": return this.creditsPage();
            case "acc_commission": return this.accPage();
            case "hr_commission": return this.hrPage();
            default: return "";
        }
    }
    statementRow(s, run) {
        const open = this.open === `st:${s.person}`;
        const extra = open ? `<div class="note">${s.tiers.map((t) => cmEsc(this.t("cm_tier_line", { from: cmPct(t.fromBp), rate: cmPct(t.rateBp), base: this.c.money(t.base), amount: this.c.money(t.amount) }))).join("<br>")}${s.lines.map((l) => `<br>${cmEsc(this.t(l.kind === "overlay" ? "cm_line_overlay" : "cm_line_split", { deal: l.deal, day: l.day, amount: this.c.money(l.amount) }))}`).join("")}${s.clawbacks.map((c) => `<br>${cmEsc(this.t("cm_line_clawback", { deal: c.deal, amount: this.c.money(c.amount) }))}`).join("")}${s.adjustments.map((a) => `<br>${cmEsc(this.t("cm_line_adjustment", { amount: this.c.money(a.amount) }))}`).join("")}${s.capped ? `<br>${cmEsc(this.t("cm_line_capped", { amount: this.c.money(s.capped) }))}` : ""}</div>` : "";
        const a = [this.btn(`st:${s.person}`, open ? "wf_hide" : "cm_details", "link")];
        if (run.state === "calculated" && s.person === this.who)
            a.push(this.btn(`dispute:${run.id}`, "cm_raise", "link"));
        return [`<strong>${cmEsc(this.nameOf(s.person))}</strong><br><span class="note">${cmEsc(s.plan || this.t("cm_no_plan"))}</span>${extra}`, this.m(s.credited), cmEsc(s.quota ? cmPct(s.attainmentBp) : "—"), this.m(s.earned),
            this.m(s.adjustments.reduce((x, y) => x + y.amount, 0) - s.clawbacks.reduce((x, y) => x + y.amount, 0)), this.m(s.carriedIn), this.m(s.payable), this.m(s.carriedOut), this.acts(a)];
    }
    runPage() {
        const X = this.X;
        if (!X.plans.length)
            return this.empty("crm_commission");
        const q = this.quarter(), run = X.runs.find((r) => r.quarter === q);
        const head = run ? `<p><strong>${cmEsc(run.id)}</strong> · ${cmEsc(q)} · ${this.chip(run)} · ${cmEsc(this.t("cm_total", { amount: this.c.money(run.total) }))}</p>` : `<p class="note">${cmEsc(this.t("cm_no_run", { q }))}</p>`;
        const can = [];
        if (!run || run.state === "calculated")
            can.push(this.keeper() ? this.btn(`calc:${q}`, run ? "cm_recalc" : "cm_calc", "primary") : this.why("cm_why_ops_prepares"));
        if (run?.state === "calculated")
            can.push(["finance", "owner"].includes(this.role()) ? this.btn(`approve:${run.id}`, "cm_approve", "primary") : this.why("cm_why_finance_approves"));
        if (run?.state === "approved")
            can.push(["finance", "owner"].includes(this.role()) ? this.btn(`post:${run.id}`, "cm_send_books", "primary") : this.why("cm_why_finance_approves"));
        const sts = run ? X.statementsFor(run.id, this.who) : [];
        const table = sts.length ? this.table(["cm_col_person", "cm_col_credited", "cm_col_attainment", "cm_col_earned", "cm_col_changes", "cm_col_carried_in", "cm_col_payable", "cm_col_carried_out", "of_col_action"], sts.map((s) => this.statementRow(s, run)), [1, 2, 3, 4, 5, 6, 7]) : run ? `<p class="note">${cmEsc(this.t("cm_only_yours"))}</p>` : "";
        const raise = this.open.startsWith("dsp:") ? this.section("cm_raise", `<div class="acl-form">${this.field("cmDsp", "dsp", "wf_f_reason", "cm_hint_dispute")}</div><div class="acl-acts">${this.btn(`doraise:${this.open.slice(4)}`, "cm_raise", "primary")}${this.btn("close", "crl_cancel")}</div>`) : "";
        const ds = run ? X.disputes.filter((d) => d.run === run.id && X.maySee(this.who, d.person, quarterEnd(q))) : [];
        const dRows = ds.map((d) => {
            const a = [];
            if (d.state === "open" && d.person !== this.who && (["sales_ops", "owner"].includes(this.role()) || this.role() === "manager")) {
                a.push(`<div class="acl-form">${this.field(`cmAmt${d.id}`, `amt:${d.id}`, "cm_f_adjustment", "cm_hint_adjustment", "decimal")}${this.field(`cmAns${d.id}`, `ans:${d.id}`, "wf_f_reason", "cm_hint_answer")}</div>`, this.btn(`accept:${d.id}`, "cm_accept", "primary"), this.btn(`reject:${d.id}`, "cm_reject"));
            }
            else if (d.state === "open")
                a.push(this.why(d.person === this.who ? "cm_why_settle_own" : "cm_why_settlers"));
            return [`<strong>${cmEsc(this.nameOf(d.person))}</strong><br>${cmEsc(d.reason)}`, cmEsc(this.t(`cm_d_${d.state}`)), d.state === "accepted" ? this.m(d.amount) : "", cmEsc(d.answer), this.acts(a)];
        });
        return `${this.top("crm_commission")}${this.quarterPick()}${this.section("cm_run", `${head}<div class="acl-acts">${can.join("")}</div>${raise}${table}`, "cm_run_rule")}${this.section("cm_disputes", dRows.length ? this.table(["cm_col_person", "wf_col_state", "cm_f_adjustment", "cm_col_answer", "of_col_action"], dRows, [2]) : this.none(), "cm_dispute_rule")}`;
    }
    plansPage() {
        const X = this.X;
        const plans = X.plans.length ? this.table(["cm_col_plan", "cm_col_tiers", "cm_col_cap"], X.plans.map((p) => [`<strong>${cmEsc(p.id)}</strong><br>${cmEsc(p.name)}`, p.tiers.map((t) => cmEsc(this.t("cm_tier_short", { from: cmPct(t.fromBp), rate: cmPct(t.rateBp) }))).join("<br>"), p.cap == null ? cmEsc(this.t("cm_no_cap")) : this.m(p.cap)])) : `<div class="of-empty"><p>${cmEsc(this.t("cm_no_plans"))}</p><p class="note">${cmEsc(this.t("cm_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>`;
        if (!this.keeper())
            return `${this.top("crm_comp_plans")}${this.section("cm_plans", plans)}${this.why("cm_why_ops_keeps")}`;
        const form = this.section("cm_new_plan", `<div class="acl-form">${this.field("cmPid", "pid", "cm_f_plan_code", "cm_hint_plan_code")}${this.field("cmPname", "pname", "wf_f_name", "cm_hint_plan_name")}${this.field("cmPcap", "pcap", "cm_f_cap", "cm_hint_cap", "decimal")}</div>${this.tierGrid().html(this.c.t, cmEsc, "of:cm:grid:t", this.tp)}<div class="acl-acts">${this.btn("setplan", "cm_save_plan", "primary")}</div>`, "cm_tiers_rule");
        const assigned = this.reps().map((p) => [cmEsc(this.nameOf(p)), cmEsc(X.planOn(p, this.c.today)?.id ?? this.t("cm_no_plan"))]);
        const assign = X.plans.length && this.reps().length ? `<div class="acl-form">${this.select("cmAp", "aperson", "cm_col_person", this.peopleOpts())}${this.select("cmAplan", "aplan", "cm_col_plan", X.plans.map((p) => [p.id, `${p.id} · ${p.name}`]))}${this.field("cmAfrom", "afrom", "wf_f_from", "of_hint_date", "numeric")}</div><div class="acl-acts">${this.btn("assign", "cm_assign", "primary")}</div>` : "";
        const quotas = X.quotas.length ? this.table(["cm_col_person", "cm_f_quarter", "cm_col_quota"], X.quotas.slice().sort((a, b) => (a.quarter + a.person < b.quarter + b.person ? -1 : 1)).map((q) => [cmEsc(this.nameOf(q.person)), cmEsc(q.quarter), this.m(q.amount)]), [2]) : this.none();
        const qForm = this.reps().length ? `${this.quotaGrid().html(this.c.t, cmEsc, "of:cm:grid:q", this.qp)}<div class="acl-acts">${this.btn("quotas", "cm_save_quotas", "primary")}</div>` : "";
        return `${this.top("crm_comp_plans")}${this.section("cm_plans", plans)}${form}${this.section("cm_assignments", (assigned.length ? this.table(["cm_col_person", "cm_col_plan"], assigned) : this.none()) + assign)}${this.section("cm_quotas", quotas + qForm, "cm_quota_rule")}`;
    }
    creditsPage() {
        const X = this.X;
        if (!X.plans.length)
            return this.empty("crm_comp_credits");
        const rows = X.credits.slice().reverse().map((c) => {
            const state = c.cancelled ? this.t(c.cancelled.clawback ? "cm_cancel_inside" : "cm_cancel_outside", { day: c.cancelled.day }) : "";
            const a = !c.cancelled && this.keeper() ? [this.btn(`cancelopen:${c.deal}`, "cm_cancel_deal", "link")] : [];
            return [`<strong>${cmEsc(c.deal)}</strong><br><span class="note" dir="ltr">${cmEsc(c.day)}</span>`, this.m(c.value), c.parts.map((p) => `${cmEsc(this.nameOf(p.person))} ${cmEsc(cmPct(p.bp))}${p.kind === "overlay" ? ` · ${cmEsc(this.t("cm_overlay"))}` : ""} · ${this.m(p.amount)}`).join("<br>"), cmEsc(state), this.acts(a)];
        });
        const cancel = this.open.startsWith("cx:") ? this.section("cm_cancel_deal", `<p><strong>${cmEsc(this.open.slice(3))}</strong></p><div class="acl-form">${this.field("cmCxDay", "cxday", "cm_f_cancel_day", "of_hint_date", "numeric")}${this.field("cmCxWhy", "cxwhy", "wf_f_reason", "cm_hint_cancel")}</div><div class="acl-acts">${this.btn(`docancel:${this.open.slice(3)}`, "cm_cancel_deal", "primary")}${this.btn("close", "crl_cancel")}</div>`, "cm_clawback_rule") : "";
        const add = this.keeper() ? this.section("cm_add_credit", `<div class="acl-form">${this.field("cmDeal", "deal", "cm_f_deal", "cm_hint_deal")}${this.field("cmDday", "dday", "cm_f_closed", "of_hint_date", "numeric")}${this.field("cmDval", "dval", "cm_f_value", "cm_hint_value", "decimal")}</div>
      <h3>${cmEsc(this.t("cm_splits"))}</h3>${this.shareGrid("s").html(this.c.t, cmEsc, "of:cm:grid:s", this.sp)}<h3>${cmEsc(this.t("cm_overlays"))}</h3>${this.shareGrid("o").html(this.c.t, cmEsc, "of:cm:grid:o", this.op)}<div class="acl-acts">${this.btn("credit", "cm_add_credit", "primary")}</div>`, "cm_split_rule") : this.why("cm_why_ops_keeps");
        return `${this.top("crm_comp_credits")}${cancel}${add}${this.section("cm_credits", rows.length ? this.table(["cm_f_deal", "cm_f_value", "cm_col_credit", "wf_col_state", "of_col_action"], rows, [1]) : this.none())}`;
    }
    accPage() {
        const X = this.X;
        if (!X.plans.length)
            return this.empty("acc_commission");
        const b = this.c.books();
        const rows = X.runs.slice().reverse().map((r) => [`<strong>${cmEsc(r.id)}</strong> · ${cmEsc(r.quarter)}`, this.m(r.total), this.chip(r), cmEsc(r.state === "posted" || r.state === "paid" ? this.t(r.total === 0 ? "cm_nothing_to_book" : b.gl.posted(`com:${r.id}`) ? "cm_in_books" : "cm_waiting_books") : "")]);
        const open = X.payableOpen(), inBooks = b.balance("2450");
        const rec = this.table(["cm_col_what", "py_col_amount"], [[cmEsc(this.t("cm_rec_open")), this.m(open)], [cmEsc(this.t("cm_rec_books")), this.m(inBooks)], [cmEsc(this.t("cm_rec_difference")), this.m(open - inBooks)]], [1]);
        return `${this.top("acc_commission")}${this.section("cm_runs", rows.length ? this.table(["cm_run", "py_col_amount", "wf_col_state", "cm_col_books"], rows, [1]) : this.none(), "cm_post_rule")}${this.section("cm_reconcile", rec, "cm_rec_rule")}`;
    }
    hrPage() {
        const X = this.X;
        if (!X.plans.length)
            return this.empty("hr_commission");
        const mine = X.forPerson(this.who);
        const my = this.reps().includes(this.who) ? this.section("cm_my_commission", mine.length ? this.table(["cm_f_quarter", "wf_col_state", "cm_col_earned", "cm_col_payable", "cm_col_carried_out"], mine.map((x) => [cmEsc(x.quarter), `${this.c.chip(CM_CHIP[x.state] ?? "queued")} ${cmEsc(this.t(`cm_st_${x.state}`))}`, this.m(x.earned), this.m(x.payable), this.m(x.carriedOut)]), [2, 3, 4]) : this.none()) : "";
        const ready = X.runs.filter((r) => r.state === "posted" || r.state === "paid");
        const hr = this.role() === "hr" || this.role() === "owner";
        const rows = ready.map((r) => {
            const a = !r.payPeriod && r.total && hr ? [`<div class="acl-form">${this.field(`cmPer${r.id}`, `per:${r.id}`, "py_f_period", "py_hint_period", "numeric")}</div>`, this.btn(`topay:${r.id}`, "cm_take_payroll", "primary")] : !r.payPeriod && r.total ? [this.why("cm_why_hr_takes")] : [];
            return [`<strong>${cmEsc(r.id)}</strong> · ${cmEsc(r.quarter)}`, this.m(r.total), cmEsc(r.payPeriod ? this.t("cm_in_payroll", { month: r.payPeriod }) : r.total ? this.t("cm_ready_payroll") : this.t("cm_nothing_to_pay")), this.acts(a)];
        });
        const lines = this.P.commissions.length ? this.table(["cm_col_person", "py_f_period", "py_col_amount"], this.P.commissions.map((x) => [cmEsc(this.nameOf(x.person)), cmEsc(x.period), this.m(x.amount)]), [2]) : "";
        return `${this.top("hr_commission")}${my}${this.section("cm_to_payroll", (rows.length ? this.table(["cm_run", "py_col_amount", "wf_col_state", "of_col_action"], rows, [1]) : this.none()) + lines, "cm_pay_rule")}`;
    }
    // ---- the sample (labelled Sample) ------------------------------------------------------------------------------------------
    loadSample() {
        const X = this.X;
        if (X.plans.length) {
            this.sampleOn = true;
            return;
        }
        const W = this.W, q = qPrev(quarterOf(this.c.today)), now = quarterOf(this.c.today), y = Number(q.slice(0, 4)), start = `${y - 1}-12-01`;
        W.setPolicy({ id: "POL-S", country: "IE", week: ["mon", "tue", "wed", "thu", "fri"], holidays: [], kinds: { annual: { perYear: 40, accrual: "upfront", carryCap: 10, waitingMonths: 0 } } }, "u-owner");
        W.addUnit({ id: "SAL", name: this.t("cm_sample_team"), kind: "department", parent: null, costCentre: "CC-SAL" }, "u-owner");
        W.addPosition({ id: "LEAD", title: this.t("cm_role_manager"), unit: "SAL", reportsTo: null, budget: 10_000_000, currency: this.c.books().gl.entity.currency }, "u-owner");
        W.hire({ ref: "grace", name: this.t("of_sample_staff_1"), kind: "permanent", day: start, position: "LEAD", country: "IE", reason: this.t("cm_sample_on") }, "u-hr");
        for (const [ref, name] of [["eric", "of_sample_staff_2"], ["aline", "wk_sample_staff_3"], ["patrick", "wk_sample_staff_4"]]) {
            W.addPosition({ id: `P-${ref}`, title: this.t("cm_role_rep"), unit: "SAL", reportsTo: "LEAD", budget: 6_000_000, currency: this.c.books().gl.entity.currency }, "u-owner");
            W.hire({ ref, name: this.t(name), kind: "permanent", day: start, position: `P-${ref}`, country: "IE", reason: this.t("cm_sample_on") }, "u-hr");
        }
        // LynkHR gives its people its own ids; the sample's seats follow them.
        const idOf = (ref) => W.staff.find((p) => p.ref === ref)?.id ?? ref;
        for (const s of this.seats)
            s.id = idOf(s.id);
        X.users = this.seats.filter((s) => s.role !== "hr").map((s) => ({ id: s.id, role: s.role }));
        const [eric, aline, patrick] = [idOf("eric"), idOf("aline"), idOf("patrick")];
        X.setPlan({ id: "AE", name: this.t("cm_role_rep"), tiers: [{ fromBp: 0, rateBp: 1000 }, { fromBp: 10000, rateBp: 1500 }] }, "u-ops");
        for (const p of [eric, aline, patrick]) {
            X.assign(p, "AE", start, "u-ops");
            X.setQuota(p, q, 5_000_000, "u-ops");
            X.setQuota(p, now, 5_000_000, "u-ops");
        }
        X.credit({ deal: "D-2041", day: qMid(q), value: 6_000_000, splits: [{ person: eric, bp: 10000 }] }, "u-ops");
        X.credit({ deal: "D-2042", day: qMid(q), value: 4_000_000, splits: [{ person: aline, bp: 7500 }, { person: eric, bp: 2500 }] }, "u-ops");
        X.credit({ deal: "D-2043", day: qMid(q), value: 2_000_000, splits: [{ person: patrick, bp: 10000 }] }, "u-ops");
        const run = X.calculate(q, "u-ops");
        X.approve(run.id, "u-fin");
        X.post(run.id, this.c.books(), "u-fin");
        X.credit({ deal: "D-2051", day: qMid(now), value: 3_000_000, splits: [{ person: aline, bp: 10000 }] }, "u-ops");
        this.who = "u-ops";
        this.f["q"] = q;
        this.sampleOn = true;
    }
    // ---- buttons and typing -----------------------------------------------------------------------------------------------------
    jump = null;
    takeJump() { const j = this.jump; this.jump = null; return j; }
    shares(g) {
        const list = [];
        let bad = false;
        for (const r of g.filled()) {
            const bp = parseAmount((r["pct"] ?? "").trim(), 2);
            if (bp === null || bp <= 0)
                bad = true;
            else
                list.push({ person: r["person"] ?? "", bp });
        }
        return { list, bad };
    }
    act(a) {
        if (!a.startsWith("of:cm:"))
            return false;
        const parts = a.split(":"), k = parts[2] ?? "", v = parts[3] ?? "", X = this.X, who = this.who, f = this.f;
        if (k !== "grid")
            this.note = null;
        if (k === "sample")
            this.loadSample();
        else if (k === "go")
            this.jump = v;
        else if (k === "close")
            this.open = "";
        else if (k === "grid") {
            const g = v === "t" ? this.tierGrid() : v === "q" ? this.quotaGrid() : this.shareGrid(v === "s" ? "s" : "o");
            const n = g.act(parts.slice(4).join(":"));
            if (n > 0)
                this.note = { ok: true, text: this.t("of_grid_added", { n }) };
        }
        else if (k === "st")
            this.open = this.open === `st:${v}` ? "" : `st:${v}`;
        else if (k === "calc")
            this.said(X.calculate(v, who), "cm_ok_calc");
        else if (k === "approve")
            this.said(X.approve(v, who), "cm_ok_approved");
        else if (k === "post")
            this.said(X.post(v, this.c.books(), who), "cm_ok_sent_books");
        else if (k === "dispute")
            this.open = `dsp:${v}`;
        else if (k === "doraise") {
            if (this.said(X.raise(v, f["dsp"] ?? "", who), "cm_ok_raised")) {
                this.open = "";
                f["dsp"] = "";
            }
        }
        else if (k === "accept") {
            const amt = parseAmount((f[`amt:${v}`] ?? "").trim(), 2) ?? 0;
            this.said(X.settle(v, "accepted", amt, f[`ans:${v}`] ?? "", who), "cm_ok_settled");
        }
        else if (k === "reject")
            this.said(X.settle(v, "rejected", 0, f[`ans:${v}`] ?? "", who), "cm_ok_settled");
        else if (k === "setplan") {
            const g = this.tierGrid(), tiers = [], probs = [];
            for (const r of g.filled()) {
                const from = parseAmount((r["from"] ?? "").trim(), 2), rate = parseAmount((r["rate"] ?? "").trim(), 2);
                if (from === null || rate === null)
                    probs.push("cm_why_tiers");
                else {
                    tiers.push({ fromBp: from, rateBp: rate });
                    probs.push(null);
                }
            }
            this.tp = probs;
            const cap = (f["pcap"] ?? "").trim() ? parseAmount((f["pcap"] ?? "").trim(), 2) ?? -1 : null;
            const r = probs.some(Boolean) ? { ok: false, why: "cm_why_tiers" } : X.setPlan({ id: f["pid"] ?? "", name: f["pname"] ?? "", tiers, cap }, who);
            if (this.said(r, "cm_ok_plan")) {
                f["pid"] = "";
                f["pname"] = "";
                f["pcap"] = "";
                this.tg.reset(0);
                this.tp = [];
            }
        }
        else if (k === "assign")
            this.said(X.assign(f["aperson"] ?? this.reps()[0] ?? "", f["aplan"] ?? X.plans[0]?.id ?? "", (f["afrom"] ?? "").trim(), who), "wf_ok_saved");
        else if (k === "quotas") {
            const g = this.quotaGrid(), keep = [], probs = [];
            let n = 0;
            for (const r of g.filled()) {
                const res = X.setQuota(r["person"] ?? "", (r["quarter"] ?? "").trim().toUpperCase(), parseAmount((r["amount"] ?? "").trim(), 2) ?? -1, who);
                if (res.ok)
                    n++;
                else {
                    keep.push(r);
                    probs.push(res.why ?? "wf_why_state");
                }
            }
            g.rows = keep;
            this.qp = probs;
            if (!keep.length)
                g.reset(1);
            this.note = !keep.length ? { ok: true, text: this.t("cm_ok_quotas", { n }) } : { ok: false, text: this.t(probs[0]) };
        }
        else if (k === "credit") {
            const s = this.shares(this.shareGrid("s")), o = this.shares(this.shareGrid("o"));
            const r = s.bad ? { ok: false, why: "cm_why_split" } : o.bad ? { ok: false, why: "cm_why_overlay" } : X.credit({ deal: (f["deal"] ?? "").trim(), day: (f["dday"] ?? "").trim(), value: parseAmount((f["dval"] ?? "").trim(), 2) ?? -1, splits: s.list, overlays: o.list }, who);
            if (this.said(r, "cm_ok_credit")) {
                for (const q of ["deal", "dday", "dval"])
                    f[q] = "";
                this.sg.reset(0);
                this.og.reset(0);
            }
        }
        else if (k === "cancelopen")
            this.open = `cx:${v}`;
        else if (k === "docancel") {
            const r = X.cancel(v, (f["cxday"] ?? "").trim(), f["cxwhy"] ?? "", who);
            if (this.said(r, r.value ? "cm_ok_clawback" : "cm_ok_cancelled")) {
                this.open = "";
                f["cxday"] = "";
                f["cxwhy"] = "";
            }
        }
        else if (k === "topay") {
            const run = X.run(v);
            const per = (f[`per:${v}`] ?? "").trim() || (run ? qNextMonth(run.quarter) : "");
            this.said(X.toPayroll(v, this.P, per, who), "cm_ok_payroll", { month: per });
        }
        return true;
    }
    input(key, value) {
        if (!key.startsWith("of:cm:"))
            return false;
        const rest = key.slice(6);
        if (rest === "who") {
            this.who = value;
            this.note = null;
            this.open = "";
        }
        else if (rest.startsWith("f:"))
            this.f[rest.slice(2)] = value;
        else if (rest.startsWith("grid:")) {
            const [, g = "", ...more] = rest.split(":");
            const grid = g === "t" ? this.tierGrid() : g === "q" ? this.quotaGrid() : this.shareGrid(g === "s" ? "s" : "o");
            grid.input(more.join(":"), value);
        }
        return true;
    }
}
