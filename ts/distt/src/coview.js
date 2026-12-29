/** Controlling on screen (enterprise step 9; catalog/controlling.v1.json; Johnny's ERP-09): centres in their hierarchy with key
 *  figures and internal orders, cycles simulated, run, approved in LynkAcc and reversed, budgets with versions, availability,
 *  moves and exceptions, and profitability with three margins agreeing to the ledger. Doors: LynkStat's controlling report, a
 *  customer's profitability in LynkCRM, internal orders in LynkProj and head count by cost centre in LynkHR. Pages are drawn only
 *  here from LynkAcc's controlling engine (ts/src/colive.ts). Words live in web/office (prefix co_). The host binds data-act
 *  (of:co:...) and data-in (of:co:...). */
import { LiveControlling, coCommitmentsFrom, coHeadcountFrom, coProcureGate, coTakeHeadcount } from "./colive.js";
import { CONTROLLING } from "./controlling.generated.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { hintFor } from "./hints.js";
/** LynkAcc's four pages and the doors in LynkStat, LynkCRM, LynkProj and LynkHR. */
export const CO_PAGES = ["acc_centres", "acc_cycles", "acc_budgets", "acc_profit", "acc_costing", "stat_controlling", "crm_profit", "pj_orders", "hr_centres"];
const COV = CONTROLLING;
/** Words that already exist elsewhere in LynkOmni with the same meaning are reused, never written twice. */
const CO_SAME = {
    co_col_plan: "co_ver_plan",
    co_col_difference: "of_col_difference",
    co_au_hour: "co_unit_hours",
    co_au_unit: "co_unit_units",
    co_col_activity: "pt_col_activity",
    co_col_cost: "fa_col_cost",
    co_col_price: "of_price",
    co_release: "acl_release",
    co_ces_draft: "of_state_draft",
    co_ces_released: "so_o_released",
    co_ces_replaced: "fc_ps_replaced",
    co_lk_overhead: "co_okind_overhead",
    co_col_line: "of_col_line",
    co_col_source: "fa_col_source",
    co_col_product: "gl_dim_product",
    co_hint_source: "co_s_mat_source",
    co_hint_line: "co_s_mat_1",
    co_lk_activity: "pt_col_activity",
    co_why_amount: "acl_why_amount",
    co_ms_waiting: "co_es_waiting",
    co_segments: "co_col_segments",
    co_pl_allocated: "co_group_assessed",
    co_col_order: "gl_dim_internal_order",
    co_hint_figure: "co_s_floor",
    co_cs_draft: "gl_st_draft",
    co_cs_approved: "of_state_approved",
    co_cs_retired: "gw_state_retired",
    co_es_refused: "pa_refused",
    co_ms_refused: "pa_refused",
    co_es_allowed: "pa_allowed",
    co_ms_approved: "of_state_approved",
    co_vs_draft: "gl_st_draft",
    co_vs_approved: "of_state_approved",
    co_role_accountant: "of_role_accountant",
    co_role_finance: "ex_role_finance",
    co_role_manager: "of_role_manager",
    co_role_staff: "of_role_staff",
    co_rs_posted: "rv_in_books",
    co_rs_reversed: "gl_st_reversed",
    co_rs_waiting: "of_state_awaiting_approval",
    co_os_released: "so_o_released",
    co_os_closed: "sc_e_closed",
    co_os_created: "fw_log_created",
    co_om_released: "so_release",
    co_om_closed: "gr_close",
    co_pl_cost_of_sales: "of_fig_cost_of_sales",
    co_unit_people: "of_people",
    co_unit_visits: "of_fig_visits",
    co_kind_cost: "gl_dim_cost_centre",
    co_kind_profit: "gl_dim_profit_centre",
    co_col_profit: "gl_dim_profit_centre",
    co_approve: "so_approve",
    co_availability: "gl_rk_budget_vs_actual",
    co_budget_entry: "gl_budget",
    co_col_account: "acl_col_account",
    co_col_actual: "of_col_actual",
    co_col_amount: "acl_col_amount",
    co_col_balance: "acl_col_balance",
    co_col_budget: "gl_col_budget",
    co_col_code: "gl_f_code",
    co_col_fingerprint: "gl_col_fingerprint",
    co_col_from: "wh_f_from",
    co_col_left: "fa_col_left",
    co_col_month: "gl_col_month",
    co_col_name: "gl_f_name",
    co_col_qty: "so_f_qty",
    co_col_to: "wh_f_to",
    co_col_total: "acl_col_total",
    co_col_value: "of_col_value",
    co_col_version: "gl_col_version",
    co_col_year: "gl_f_year",
    co_col_answer: "cm_col_answer",
    co_col_basis: "fa_f_basis",
    co_col_parent: "crl_f_parent",
    co_col_used: "sc_col_used",
    co_col_unit: "wh_f_unit",
    co_col_kind: "crl_f_kind",
    co_col_people: "of_people",
    co_why_kind: "gl_why_kind",
    co_why_name: "crl_why_name",
    co_why_role: "rv_why_role",
    co_why_not_approved: "gw_why_not_approved",
    co_none: "so_none",
    co_no_rules: "ex_none_set",
    co_open: "gl_ps_open",
    co_profit: "of_profit",
    co_retire: "fw_retire",
    co_run: "fa_run",
    co_runs: "cm_runs",
    co_total: "acl_col_total",
    co_version: "gl_version_n",
    co_hint_rate: "ex_hint_receipt_over",
    co_s_heads: "gl_hint_measure",
    co_s_hq: "fa_sample_office",
};
const coEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The people of the sample and their controlling roles; books approvals happen under the same ids. */
const CO_SEATS = [
    { id: "u-amina", role: "accountant", name: "of_sample_staff_1" }, { id: "u-jean", role: "finance", name: "of_sample_staff_2" },
    { id: "u-owner", role: "owner", name: "of_role_owner" }, { id: "u-mgr", role: "manager", name: "wk_sample_staff_3" }, { id: "u-staff", role: "staff", name: "co_sample_staff" },
];
const CO_LVL_CHIP = { ok: "confirmed", warn: "sent", over: "failed", none: "queued" };
const CO_RUN_CHIP = { waiting: "sent", posted: "confirmed", reversing: "sent", reversed: "failed" };
const CO_GROUPS = Object.keys(COV.budgets.groups);
const coPct = (bp) => `${(bp / 100).toFixed(1)}%`;
const coQty = (q) => (q % 1000 === 0 ? String(q / 1000) : (q / 1000).toFixed(3).replace(/0+$/, ""));
const coPrevMonth = (m) => { const y = Number(m.slice(0, 4)), mo = Number(m.slice(5, 7)); return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, "0")}`; };
export class CoView {
    c;
    who = "u-amina";
    note = null;
    sampleOn = false;
    open = "";
    by = "profit_centre";
    f = {};
    probs = {};
    grids = {};
    boundTo = null;
    E;
    sim = null;
    /** The lot whose variances are shown (typed in the actuals table, or the sample's). */
    lotActual = null;
    constructor(c) {
        this.c = c;
    }
    t = (k, v) => this.c.t(CO_SAME[k] ?? k, v);
    m = (n) => coEsc(this.c.money(n));
    /** The engine follows LynkAcc's books (the sample starts it again); LynkStock's purchases feed its commitments and gate. */
    get X() {
        const b = this.c.books();
        if (b !== this.boundTo || !this.E) {
            this.boundTo = b;
            this.E = new LiveControlling(b, () => this.c.today);
            this.E.users = CO_SEATS.map((s) => ({ id: s.id, role: s.role }));
            this.sampleOn = false;
            this.sim = null;
        }
        const p = this.c.procure?.() ?? null;
        if (p) {
            this.E.commitments = coCommitmentsFrom(p);
            p.gate = coProcureGate(this.E);
        }
        return this.E;
    }
    role(id = this.who) { return CO_SEATS.find((p) => p.id === id)?.role ?? ""; }
    can(right) { const r = this.role(); return !!r && COV.roles[r].includes(right); }
    title(page) { return this.t(page.startsWith("pj_") || page.startsWith("hr_") ? `wk_page_${page}` : `of_page_${page}`); }
    year() { return (this.f["year"] ?? "").trim() || this.c.today.slice(0, 4); }
    // ---- parts -------------------------------------------------------------------------------------------------------------------
    top(page) {
        const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
        const who = `<label class="of-field acl-who" for="coWho"><span>${coEsc(this.t("acl_working_as"))}</span><select id="coWho" data-in="of:co:who">${CO_SEATS.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${coEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`co_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
        return `<h1>${coEsc(this.title(page))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${coEsc(this.t("co_sample_on"))}</span></p>` : ""}<div class="acl-form">${who}</div>${n}<p class="note">${coEsc(this.t(`co_rule_${page}`))}</p>`;
    }
    btn(act, word, cls = "secondary", vars) { return `<button class="${cls}" data-act="of:co:${coEsc(act)}">${coEsc(this.t(word, vars))}</button>`; }
    field(id, key, label, hint, mode = "text", vars) {
        return `<label class="of-field" for="${id}"><span>${coEsc(this.t(label, vars))}</span><input id="${id}" data-in="of:co:f:${key}" inputmode="${mode}" autocomplete="off" value="${coEsc(this.f[key] ?? "")}" placeholder="${coEsc(this.t("of_grid_eg", { x: hint.startsWith("fmt:") ? hintFor(hint.slice(4), this.c.t) : this.t(hint) }))}"></label>`;
    }
    select(id, key, label, opts, fallback) {
        const v = this.f[key] ?? fallback ?? opts[0]?.[0] ?? "";
        return `<label class="of-field" for="${id}"><span>${coEsc(this.t(label))}</span><select id="${id}" data-in="of:co:f:${key}">${opts.map(([a, b]) => `<option value="${coEsc(a)}"${a === v ? " selected" : ""}>${coEsc(b)}</option>`).join("")}</select></label>`;
    }
    table(head, rows, num = []) {
        const h = head.map((x) => this.t(x));
        return `<div class="dg-wrap${h.length >= 4 ? " acl-wrap acl-wide" : ""}"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${coEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${coEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    acts(list) { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
    why(word) { return `<span class="of-why">${coEsc(this.t(word))}</span>`; }
    section(title, body, rule) { return `<section class="of-form"><h2>${coEsc(this.t(title))}</h2>${rule ? `<p class="note">${coEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
    none(word = "co_none") { return `<p class="note">${coEsc(this.t(word))}</p>`; }
    said(r, okWord, vars = {}) { this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(r.why ?? "acl_why_state") }; return r.ok; }
    empty(page) {
        return `${this.top(page)}<div class="of-empty"><p>${coEsc(this.t("co_no_centres"))}</p><p class="note">${coEsc(this.t("co_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}${page !== "acc_centres" && this.can("setup") ? this.btn("go:acc_centres", "of_page_acc_centres") : ""}</div></div>`;
    }
    name(code) { return this.X.centre(code)?.name ?? code; }
    centreCell(code) { return `<strong>${coEsc(this.name(code))}</strong><br><span class="note"><bdi class="of-nowrap">${coEsc(code)}</bdi></span>`; }
    level(l) { return `${this.c.chip(CO_LVL_CHIP[l])} ${coEsc(this.t(`co_lvl_${l}`))}`; }
    grid(id) {
        const X = this.X, centres = (kinds) => X.centres.filter((c) => kinds.includes(c.kind) && !c.closed).map((c) => [c.code, `${c.code} · ${c.name}`]);
        const make = () => {
            if (id === "cog_c")
                return new DataGrid(id, [
                    { key: "code", label: "co_col_code", kind: "text", format: "code_short" },
                    { key: "name", label: "co_col_name", kind: "text", hint: "co_hint_centre" },
                    { key: "kind", label: "co_col_kind", kind: "choice", options: COV.centres.kinds.map((k) => [k, this.t(`co_kind_${k}`)]) },
                    { key: "parent", label: "co_col_parent", kind: "text", format: "code_short" },
                    { key: "profit", label: "co_col_profit", kind: "text", format: "code_short" },
                    { key: "owner", label: "co_col_owner", kind: "text", hint: "co_hint_owner" }
                ], 2, { kind: "cost" });
            if (id === "cog_f")
                return new DataGrid(id, [
                    { key: "figure", label: "co_col_figure", kind: "choice", options: X.figures.map((x) => [x.id, x.name]) },
                    { key: "centre", label: "co_col_centre", kind: "text", format: "code_short" },
                    { key: "month", label: "co_col_month", kind: "text", hint: "co_hint_month" },
                    { key: "qty", label: "co_col_qty", kind: "amount", format: "count" }
                ], 2);
            if (id === "cog_s")
                return new DataGrid(id, [
                    { key: "sender", label: "co_col_sender", kind: "text", format: "code_short" },
                    { key: "accounts", label: "co_col_accounts", kind: "text", hint: "co_hint_accounts" },
                    { key: "basis", label: "co_col_basis", kind: "choice", options: COV.cycles.bases.map((b) => [b, this.t(`co_basis_${b}`)]) },
                    { key: "by", label: "co_col_by", kind: "text", hint: "co_hint_by" },
                    { key: "dim", label: "co_col_dim", kind: "choice", options: COV.cycles.receiver_dimensions.map((d) => [d, this.t(`gl_dim_${d}`)]) },
                    { key: "receivers", label: "co_col_receivers", kind: "text", format: "code_short" }
                ], 1, { basis: "key_figure", dim: "cost_centre" });
            if (id === "cog_a")
                return new DataGrid(id, [
                    { key: "id", label: "co_col_activity", kind: "text", format: "code_short", example: "MACH" },
                    { key: "centre", label: "co_col_centre", kind: "choice", options: centres(["cost"]) },
                    { key: "unit", label: "co_col_unit", kind: "choice", options: COV.costing.activity_units.map((u) => [u, this.t(`co_au_${u}`)]) },
                    { key: "qty", label: "co_col_qty", kind: "amount", format: "count" },
                    { key: "cost", label: "co_col_cost", kind: "amount", format: "amount" }
                ], 2, { unit: "hour" });
            if (id === "cog_e" || id === "cog_v")
                return new DataGrid(id, [
                    { key: "kind", label: "co_col_kind", kind: "choice", options: [["material", this.t("co_lk_material")], ["activity", this.t("co_lk_activity")]] },
                    { key: "line", label: "co_col_line", kind: "text", hint: "co_hint_line" },
                    { key: "qty", label: "co_col_qty", kind: "amount", format: "count" },
                    { key: id === "cog_e" ? "price" : "amount", label: id === "cog_e" ? "co_col_price" : "co_col_amount", kind: "amount", format: "amount" },
                    ...(id === "cog_e" ? [{ key: "source", label: "co_col_source", kind: "text", hint: "co_hint_source" }] : [])
                ], 2, { kind: "material" });
            return new DataGrid(id, [
                { key: "centre", label: "co_col_centre", kind: "choice", options: centres(["cost"]) },
                { key: "group", label: "co_col_group", kind: "choice", options: CO_GROUPS.map((g) => [g, this.t(`co_group_${g}`)]) },
                { key: "month", label: "co_col_month", kind: "text", hint: "co_hint_month" },
                { key: "amount", label: "co_col_budget", kind: "amount", format: "amount" }
            ], 2);
        };
        const fresh = make(), old = this.grids[id];
        if (old)
            fresh.rows = old.rows;
        this.grids[id] = fresh;
        return fresh;
    }
    gridHtml(id) { return this.grid(id).html(this.t, coEsc, "of:co:grid", this.probs[id] ?? []); }
    list(text) { return text.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean); }
    // ---- pages ---------------------------------------------------------------------------------------------------------------------
    draw(page) {
        const X = this.X;
        if (!X.centres.length && page !== "hr_centres")
            return `${this.empty(page)}${page === "acc_centres" && this.can("setup") ? this.section("co_add_centres", `${this.gridHtml("cog_c")}<div class="acl-acts">${this.btn("centres", "co_save_centres", "primary")}</div>`, "co_centres_rule") : ""}`;
        switch (page) {
            case "acc_centres": return this.centresPage();
            case "acc_cycles": return this.cyclesPage();
            case "acc_budgets": return this.budgetsPage();
            case "acc_profit": return this.profitPage("acc_profit");
            case "acc_costing": return this.costingPage();
            case "stat_controlling": return this.statPage();
            case "crm_profit": return this.profitPage("crm_profit");
            case "pj_orders": return this.ordersDoor();
            case "hr_centres": return this.hrPage();
            default: return "";
        }
    }
    centresPage() {
        const X = this.X, rows = [];
        const walk = (parent, depth) => {
            for (const c of X.centres.filter((x) => x.parent === parent)) {
                const a = this.can("setup") && !c.closed ? [this.btn(`close:${c.code}`, "co_close")] : [];
                rows.push([`<span class="co-tree" data-depth="${Math.min(depth, 6)}">${this.centreCell(c.code)}</span>`, coEsc(this.t(`co_kind_${c.kind}`)), c.profit ? `<bdi>${coEsc(c.profit)}</bdi>` : "", coEsc(c.owner), c.closed ? coEsc(this.t("co_closed_from", { day: c.closed })) : coEsc(this.t("co_open")), this.acts(a)]);
                walk(c.code, depth + 1);
            }
        };
        walk(null, 1);
        const figs = X.figures.map((x) => [`<strong>${coEsc(x.name)}</strong><br><span class="note"><bdi>${coEsc(x.id)}</bdi></span>`, coEsc(this.t(`co_unit_${x.unit}`)), coEsc(this.t(`co_fk_${x.kind}`)),
            coEsc(X.values.filter((v) => v.figure === x.id).map((v) => `${v.centre} ${coQty(v.qty)} (${v.month})`).slice(-6).join(" · "))]);
        const month = this.c.today.slice(0, 7);
        const hr = this.c.workforce?.() && this.can("prepare") && X.figures.length ? this.acts([this.btn("heads", "co_take_heads", "secondary", { month })]) : "";
        const figForm = this.can("setup") ? `<div class="acl-form">${this.field("coFn", "fname", "co_col_name", "co_hint_figure")}${this.select("coFu", "funit", "co_col_unit", COV.key_figures.units.map((u) => [u, this.t(`co_unit_${u}`)]))}${this.select("coFk", "fkind", "co_col_kind", COV.key_figures.kinds.map((k) => [k, this.t(`co_fk_${k}`)]))}</div><div class="acl-acts">${this.btn("figure", "co_add_figure")}</div>` : "";
        const values = X.figures.length && this.can("prepare") ? `${this.gridHtml("cog_f")}<div class="acl-acts">${this.btn("values", "co_save_values", "primary")}</div>` : "";
        return `${this.top("acc_centres")}${this.section("co_centres", this.table(["co_col_centre", "co_col_kind", "co_col_profit", "co_col_owner", "wf_col_state", "of_col_action"], rows), "co_centres_rule")}
      ${this.can("setup") ? this.section("co_add_centres", `${this.gridHtml("cog_c")}<div class="acl-acts">${this.btn("centres", "co_save_centres", "primary")}</div>`) : ""}
      ${this.section("co_figures", `${figs.length ? this.table(["co_col_figure", "co_col_unit", "co_col_kind", "co_col_values"], figs) : this.none()}${figForm}${values}${hr}`, "co_figures_rule")}
      ${this.ordersSection(true)}`;
    }
    ordersSection(edit) {
        const X = this.X, month = coPrevMonth(this.c.today.slice(0, 7));
        const rows = X.orders.map((o) => {
            const a = [];
            if (edit && this.can("setup"))
                for (const to of COV.orders.moves[o.state])
                    a.push(this.btn(`omove:${o.code}:${to}`, `co_om_${to}`));
            if (edit && this.can("prepare") && o.state === "released")
                a.push(this.btn(`settle:${o.code}`, "co_settle", "primary", { month }));
            return [`<strong>${coEsc(o.text)}</strong><br><span class="note"><bdi>${coEsc(o.code)}</bdi> · ${coEsc(this.t(`co_okind_${o.kind}`))}</span>`, this.centreCell(o.centre), coEsc(this.t(`co_os_${o.state}`)),
                coEsc(o.rules.map((r) => `${r.centre} ${coPct(r.bp)}`).join(" · ") || this.t("co_no_rules")), this.m(X.orderBalance(o.code, "9999-12")), this.acts(a)];
        });
        const rules = edit && this.can("setup") && X.orders.some((o) => o.state !== "closed") ? `<div class="acl-form">${this.select("coOr", "rorder", "co_col_order", X.orders.filter((o) => o.state !== "closed").map((o) => [o.code, `${o.code} · ${o.text}`]))}${this.field("coRr", "rules", "co_col_rules", "fmt:shares")}</div><div class="acl-acts">${this.btn("rules", "co_save_rules")}</div>` : "";
        const add = edit && this.can("setup") ? `<div class="acl-form">${this.field("coOc", "ocode", "co_col_code", "fmt:code_short")}${this.field("coOt", "otext", "co_col_name", "co_hint_order_text")}${this.select("coOk", "okind", "co_col_kind", COV.orders.kinds.map((k) => [k, this.t(`co_okind_${k}`)]))}${this.select("coOcc", "ocentre", "co_col_centre", X.centres.filter((c) => c.kind === "cost" && !c.closed).map((c) => [c.code, `${c.code} · ${c.name}`]))}</div><div class="acl-acts">${this.btn("order", "co_add_order")}</div>` : "";
        return this.section("co_orders", `${rows.length ? this.table(["co_col_order", "co_col_centre", "wf_col_state", "co_col_rules", "co_col_balance", "of_col_action"], rows, [4]) : this.none()}${rules}${add}`, "co_orders_rule");
    }
    cyclesPage() {
        const X = this.X, b = this.c.books();
        const rows = X.cycles.map((c) => {
            const a = [this.btn(`open:${c.id}`, this.open === c.id ? "wf_hide" : "cm_details", "link")];
            if (c.state === "draft")
                a.push(c.preparedBy !== this.who && COV.cycles.approve.includes(this.role()) ? this.btn(`approve:${c.id}`, "co_approve", "primary") : this.why(c.preparedBy === this.who ? "co_why_own" : "co_why_finance_approves"));
            if (c.state !== "retired" && this.can("approve"))
                a.push(this.btn(`retire:${c.id}`, "co_retire"));
            return [`<strong>${coEsc(c.text)}</strong><br><span class="note"><bdi>${coEsc(c.id)}</bdi> · ${coEsc(this.t("co_version", { n: c.version }))}</span>`, coEsc(this.t(`co_ck_${c.kind}`)), String(c.segments.length), coEsc(this.t(`co_cs_${c.state}`)), this.acts(a)];
        });
        const open = X.cycle(this.open);
        const month = (this.f["month"] ?? "").trim() || coPrevMonth(this.c.today.slice(0, 7));
        const detail = open ? this.section("co_segments", `${this.table(["co_col_sender", "co_col_accounts", "co_col_basis", "co_col_dim", "co_col_receivers"], open.segments.map((s) => [this.centreCell(s.sender), coEsc(s.accounts.join(", ") || "—"),
            coEsc(`${this.t(`co_basis_${s.basis}`)}${s.figure ? ` · ${s.figure}` : ""}${s.shares ? ` · ${s.shares.map((x) => coPct(x)).join(" / ")}` : ""}${s.rate ? ` · ${this.c.money(s.rate)}` : ""}`), coEsc(this.t(`gl_dim_${s.dim}`)), `<bdi>${coEsc(s.receivers.join(", "))}</bdi>`]))}
      <div class="acl-form">${this.field("coMonth", "month", "co_col_month", "co_hint_month", "numeric")}</div><div class="acl-acts">${this.can("prepare") ? this.btn(`simulate:${open.id}`, "co_simulate", "primary", { month }) : this.why("co_why_accountant_runs")}</div>${this.simHtml(open.id, open.kind)}${this.planHtml(open.id, month)}`, "co_sim_rule") : "";
        const runs = X.runs.slice().reverse().map((r) => {
            const st = X.runState(r), a = [];
            if (st === "waiting")
                a.push(this.can("approve") && r.by !== this.who ? this.btn(`books:${r.pending}`, "co_approve_books", "primary") : this.why(r.by === this.who ? "co_why_own" : "co_why_finance_approves"));
            const rev = r.reversal && b.pending.some((p) => p.id === r.reversal) && this.can("approve") && r.by !== this.who ? [this.btn(`books:${r.reversal}`, "co_approve_reversal", "primary")] : [];
            return [`<strong>${coEsc(X.cycle(r.cycle)?.text ?? r.cycle)}</strong><br><span class="note">${coEsc(r.month)} · <bdi>${coEsc(r.id)}</bdi></span>`, this.m(r.total), `${this.c.chip(CO_RUN_CHIP[st])} ${coEsc(this.t(`co_rs_${st}`))}`, `<bdi class="of-nowrap">${coEsc(r.fingerprint.slice(0, 12))}</bdi>`, this.acts([...a, ...rev])];
        });
        const posted = X.runs.filter((r) => X.runState(r) === "posted");
        const reverse = posted.length && this.can("prepare") ? `<h3>${coEsc(this.t("co_reverse"))}</h3><div class="acl-form">${this.select("coRr", "rrun", "co_col_cycle", posted.map((r) => [r.id, `${X.cycle(r.cycle)?.text ?? r.cycle} · ${r.month}`]))}${this.field("coRw", "rw", "wf_f_reason", "co_hint_reason")}</div><div class="acl-acts">${this.btn("reverse", "co_reverse")}</div>` : "";
        const form = this.can("prepare") ? this.section("co_new_cycle", `<div class="acl-form">${this.field("coCt", "ctext", "co_col_name", "co_hint_cycle")}${this.select("coCk", "ckind", "co_col_kind", COV.cycles.kinds.map((k) => [k, this.t(`co_ck_${k}`)]))}${this.field("coRate", "rate", "co_col_rate", "co_hint_rate", "decimal")}</div>${this.gridHtml("cog_s")}<div class="acl-acts">${this.btn("cycle", "co_add_cycle", "primary")}</div>`, "co_cycle_rule") : "";
        return `${this.top("acc_cycles")}${this.section("co_cycles", rows.length ? this.table(["co_col_cycle", "co_col_kind", "co_col_segments", "wf_col_state", "of_col_action"], rows, [2]) : this.none())}${detail}${this.section("co_runs", `${runs.length ? this.table(["co_col_cycle", "co_col_total", "wf_col_state", "co_col_fingerprint", "of_col_action"], runs, [1]) : this.none()}${reverse}`, "co_runs_rule")}${form}`;
    }
    simHtml(id, kind) {
        const s = this.sim;
        if (!s || s.cycle !== id)
            return "";
        const moves = s.moves.map((mv) => [String(mv.segment + 1), `<bdi>${coEsc(mv.sender)}</bdi>`, `<bdi>${coEsc(mv.receiver)}</bdi>`, `<bdi>${coEsc(mv.account)}</bdi>`, this.m(mv.amount)]);
        const live = this.X.liveRun(id, s.month);
        const run = live ? this.why("co_why_ran") : this.can("prepare") ? this.btn(`run:${id}:${s.month}`, "co_run", "primary", { month: s.month }) : "";
        return `<h3>${coEsc(this.t("co_sim_of", { month: s.month }))}</h3>${moves.length ? this.table(["co_col_segment", "co_col_sender", "co_col_receiver", "co_col_account", "co_col_amount"], moves, [0, 4]) : this.none("co_sim_nothing")}
      <p><strong>${coEsc(this.t("co_sim_total", { amount: this.c.money(s.total) }))}</strong>${kind === "absorption" ? ` · ${coEsc(this.t("co_under", { amount: this.c.money(s.under) }))}` : ""}</p>${s.skipped.length ? `<p class="note">${coEsc(this.t("co_skipped", { list: s.skipped.map((x) => x + 1).join(", ") }))}</p>` : ""}
      <p class="note">${coEsc(this.t("co_fingerprint"))} <bdi class="of-nowrap">${coEsc(s.fingerprint.slice(0, 16))}</bdi></p><div class="acl-acts">${run}</div>`;
    }
    /** An approved cycle run on a budget version (never posted), and plan beside actual by receiver. */
    planHtml(id, month) {
        const X = this.X, c = X.cycle(id);
        if (!c || c.state !== "approved")
            return "";
        const ver = (this.f["pver"] ?? "plan"), p = X.planRuns.find((x) => x.cycle === id && x.version === ver && x.month === month);
        const rows = p ? X.planVsActual(id, ver, month).map((r) => [this.centreCell(r.receiver), this.m(r.plan), this.m(r.actual), this.m(r.difference)]) : [];
        return `<h3>${coEsc(this.t("co_plan_run"))}</h3><p class="note">${coEsc(this.t("co_plan_rule"))}</p><div class="acl-form">${this.select("coPv", "pver", "co_col_version", COV.budgets.versions.map((v) => [v, this.t(`co_ver_${v}`)]))}</div>
      <div class="acl-acts">${this.can("prepare") ? this.btn(`plan:${id}`, "co_run_plan") : this.why("co_why_accountant_runs")}</div>${p ? `${this.table(["co_col_receiver", "co_col_plan", "co_col_actual", "co_col_difference"], rows, [1, 2, 3])}<p class="note">${coEsc(this.t("co_fingerprint"))} <bdi class="of-nowrap">${coEsc(p.fingerprint.slice(0, 16))}</bdi></p>` : ""}`;
    }
    /** Product costing: activity types with their prices, cost estimates released as standards, and the variances of a lot. */
    costingPage() {
        const X = this.X, y = this.year();
        const acts = X.activities.filter((a) => a.year === y).map((a) => [`<bdi>${coEsc(a.id)}</bdi>`, this.centreCell(a.centre), coEsc(this.t(`co_au_${a.unit}`)), coEsc(String(a.qty / 1000)), this.m(a.cost), this.m(X.activityAmount(a.id, y, 1000) ?? 0)]);
        const actForm = this.can("setup") ? `${this.gridHtml("cog_a")}<div class="acl-acts">${this.btn("acts", "co_save_activities", "primary")}</div>` : "";
        const ests = X.estimates.map((e) => {
            const a = [];
            if (e.state === "draft")
                a.push(e.by !== this.who && COV.costing.release.includes(this.role()) ? this.btn(`release:${e.id}`, "co_release", "primary") : this.why(e.by === this.who ? "co_why_own" : "co_why_finance_approves"));
            return [`<strong>${coEsc(e.product)}</strong><br><span class="note"><bdi>${coEsc(e.id)}</bdi></span>`, coEsc(String(e.lot / 1000)), this.m(e.total), this.m(e.unit), coEsc(this.t(`co_ces_${e.state}`)), this.acts(a)];
        });
        const open = X.estimates.find((e) => e.id === this.open) ?? X.estimates.find((e) => e.state === "released") ?? X.estimates[0];
        const lines = open ? [...open.materials.map((m) => [coEsc(this.t("co_lk_material")), coEsc(m.item), coEsc(String(m.qty / 1000)), this.m(m.price), this.m(m.amount)]),
            ...open.activities.map((a) => [coEsc(this.t("co_lk_activity")), `<bdi>${coEsc(a.activity)}</bdi>`, coEsc(String(a.qty / 1000)), "", this.m(a.amount)]),
            [coEsc(this.t("co_lk_overhead")), coEsc(coPct(open.overheadBp)), "", "", this.m(open.overhead)]] : [];
        const estForm = this.can("prepare") ? `<h3>${coEsc(this.t("co_new_estimate"))}</h3><div class="acl-form">${this.field("coEp", "eprod", "co_col_product", "co_hint_product")}${this.field("coEl", "elot", "co_col_lot", "fmt:count", "decimal")}${this.field("coEo", "eoh", "co_col_overhead", "fmt:count", "decimal")}</div>${this.gridHtml("cog_e")}<div class="acl-acts">${this.btn("estimate", "co_add_estimate", "primary")}</div>` : "";
        const v = this.lotActual ? X.variances(this.lotActual.product, this.lotActual) : null;
        const vrows = v ? v.rows.map((r) => [coEsc(r.kind === "overhead" ? this.t("co_lk_overhead") : r.line), coEsc(this.t(`co_lk_${r.kind}`)), this.m(r.standard), this.m(r.actual), this.m(r.price), this.m(r.quantity)]) : [];
        const varForm = X.estimates.some((e) => e.state === "released") ? `<h3>${coEsc(this.t("co_actual_lot"))}</h3><div class="acl-form">${this.select("coVp", "vprod", "co_col_product", X.estimates.filter((e) => e.state === "released").map((e) => [e.product, e.product]))}${this.field("coVl", "vlot", "co_col_lot", "fmt:count", "decimal")}${this.field("coVo", "voh", "co_col_overhead_actual", "fmt:amount", "decimal")}</div>${this.gridHtml("cog_v")}<div class="acl-acts">${this.btn("variances", "co_work_variances", "primary")}</div>` : "";
        return `${this.top("acc_costing")}
      ${this.section("co_activities", (acts.length ? this.table(["co_col_activity", "co_col_centre", "co_col_unit", "co_col_qty", "co_col_cost", "co_col_price"], acts, [3, 4, 5]) : this.none()) + actForm, "co_activities_rule")}
      ${this.section("co_estimates", `${ests.length ? this.table(["co_col_product", "co_col_lot", "co_col_total", "co_col_unit_cost", "wf_col_state", "of_col_action"], ests, [1, 2, 3]) : this.none()}${open ? `<h3>${coEsc(this.t("co_estimate_of", { product: open.product }))}</h3>${this.table(["co_col_kind", "co_col_line", "co_col_qty", "co_col_price", "co_col_amount"], lines, [2, 3, 4])}` : ""}${estForm}`, "co_estimates_rule")}
      ${this.section("co_variances", `${v ? `${this.table(["co_col_line", "co_col_kind", "co_col_standard", "co_col_actual", "co_col_price_var", "co_col_qty_var"], vrows, [2, 3, 4, 5])}<p><strong>${coEsc(this.t("co_variance_total", { amount: this.c.money(v.total) }))}</strong></p>` : this.none()}${varForm}`, "co_variances_rule")}`;
    }
    budgetsPage() {
        const X = this.X, y = this.year(), ver = (this.f["ver"] ?? "plan"), vs = X.versionState(ver, y);
        const head = `<div class="acl-form">${this.field("coYear", "year", "co_col_year", "co_hint_year", "numeric")}${this.select("coVer", "ver", "co_col_version", COV.budgets.versions.map((v) => [v, this.t(`co_ver_${v}`)]))}</div>
      <p>${coEsc(this.t("co_version_state", { version: this.t(`co_ver_${ver}`), year: y, state: this.t(`co_vs_${vs.state}`) }))}</p>`;
        const approve = vs.state === "draft" ? (this.can("approve") ? this.acts([this.btn(`bapprove:${ver}:${y}`, "co_approve_budget", "primary", { year: y })]) : this.why("co_why_finance_approves")) : "";
        const entry = vs.state === "draft" && this.can("prepare") ? `${this.gridHtml("cog_b")}<div class="acl-acts">${this.btn("budget", "co_save_budget", "primary")}</div>` : vs.state === "approved" ? this.none("co_use_moves") : "";
        const rep = X.budgetReport(`${y}-01`, `${y}-12`).map((r) => [this.centreCell(r.centre), coEsc(this.t(`co_group_${r.group}`)), this.m(r.budget), this.m(r.actual), this.m(r.committed), this.m(r.left), coEsc(coPct(r.usedBp)), this.level(r.level)]);
        const versions = X.centres.filter((c) => c.kind === "cost").map((c) => [this.centreCell(c.code), ...COV.budgets.versions.map((v) => this.m(X.versionTotal(v, c.code, null, `${y}-01`, `${y}-12`))), this.m(X.actual(c.code, null, `${y}-01-01`, `${y}-12-31`))]);
        const centreOpts = X.centres.filter((c) => c.kind === "cost" && !c.closed).map((c) => [c.code, `${c.code} · ${c.name}`]);
        const moveForm = this.can("prepare") || this.can("request") ? `<div class="acl-form">${this.select("coMf", "mfrom", "co_col_from", [["", this.t("co_supplement")], ...centreOpts])}${this.select("coMt", "mto", "co_col_to", centreOpts)}${this.select("coMg", "mgroup", "co_col_group", CO_GROUPS.map((g) => [g, this.t(`co_group_${g}`)]))}${this.field("coMm", "mmonth", "co_col_month", "co_hint_month", "numeric")}${this.field("coMa", "mamount", "co_col_amount", "co_hint_amount", "decimal")}${this.field("coMr", "mreason", "wf_f_reason", "co_hint_reason")}</div><div class="acl-acts">${this.btn("move", "co_ask_move")}</div>` : "";
        const moves = X.moves.slice().reverse().map((mv) => [`${mv.from ? this.centreCell(mv.from) : coEsc(this.t("co_supplement"))} → ${this.centreCell(mv.to)}`, coEsc(this.t(`co_group_${mv.group}`)), coEsc(mv.month), this.m(mv.amount), coEsc(mv.reason),
            mv.state === "waiting" ? this.acts(mv.by !== this.who && COV.budgets.transfer_approve.includes(this.role()) ? [this.btn(`mok:${mv.id}`, "co_allow", "primary"), this.btn(`mno:${mv.id}`, "co_refuse")] : [this.why(mv.by === this.who ? "co_why_own" : "co_why_manager_allows")]) : coEsc(this.t(`co_ms_${mv.state}`))]);
        const exc = X.exceptions.slice().reverse().map((e) => [`<bdi>${coEsc(e.ref)}</bdi>`, this.centreCell(e.centre), coEsc(this.t(`co_group_${e.group}`)), this.m(e.amount), coEsc(e.reason),
            e.state === "waiting" ? (e.by !== this.who && COV.budgets.exception_approve.includes(this.role()) ? coEsc(this.t("co_es_waiting")) : this.why(e.by === this.who ? "co_why_own" : "co_why_manager_allows")) : `${coEsc(this.t(`co_es_${e.state}`))}<br><span class="note">${coEsc(e.answer)}</span>`]);
        const mine = X.exceptions.filter((e) => e.state === "waiting" && e.by !== this.who);
        const decide = mine.length && COV.budgets.exception_approve.includes(this.role()) ? `<h3>${coEsc(this.t("co_decide"))}</h3><div class="acl-form">${this.select("coEx", "exc", "co_col_ref", mine.map((e) => [e.id, `${e.ref} · ${e.centre} · ${this.c.money(e.amount)}`]))}${this.field("coEa", "eanswer", "co_col_answer", "co_hint_answer")}</div><div class="acl-acts">${this.btn("eok", "co_allow", "primary")}${this.btn("eno", "co_refuse")}</div>` : "";
        const askForm = `<div class="acl-form">${this.field("coEr", "eref", "co_col_ref", "fmt:code_short")}${this.select("coEc", "ecentre", "co_col_centre", centreOpts)}${this.select("coEg", "egroup", "co_col_group", CO_GROUPS.map((g) => [g, this.t(`co_group_${g}`)]))}${this.field("coEm", "emonth", "co_col_month", "co_hint_month", "numeric")}${this.field("coEamt", "eamount", "co_col_amount", "co_hint_amount", "decimal")}${this.field("coEw", "ereason", "wf_f_reason", "co_hint_reason")}</div><div class="acl-acts">${this.btn("ask", "co_ask_exception")}</div>`;
        return `${this.top("acc_budgets")}${this.section("co_budget_entry", `${head}${approve}${entry}`, "co_budget_rule")}
      ${this.section("co_availability", rep.length ? this.table(["co_col_centre", "co_col_group", "co_col_budget", "co_col_actual", "co_col_committed", "co_col_left", "co_col_used", "co_col_level"], rep, [2, 3, 4, 5, 6]) : this.none(), "co_avail_rule")}
      ${this.section("co_versions", this.table(["co_col_centre", ...COV.budgets.versions.map((v) => `co_ver_${v}`), "co_col_actual"], versions, [1, 2, 3, 4]))}
      ${this.section("co_moves", `${moves.length ? this.table(["co_col_move", "co_col_group", "co_col_month", "co_col_amount", "wf_f_reason", "of_col_action"], moves, [3]) : this.none()}${moveForm}`, "co_moves_rule")}
      ${this.section("co_exceptions", `${exc.length ? this.table(["co_col_ref", "co_col_centre", "co_col_group", "co_col_amount", "wf_f_reason", "wf_col_state"], exc, [3]) : this.none()}${decide}${askForm}`, "co_exceptions_rule")}`;
    }
    profitTable(rows, un, total, by) {
        const cell = (r, label) => [label, this.m(r.revenue), this.m(r.cost_of_sales), this.m(r.margin_1), this.m(r.direct_costs), this.m(r.margin_2), this.m(r.allocated), `<strong>${this.m(r.margin_3)}</strong>`];
        const label = (v) => (by === "cost_centre" || by === "profit_centre") && this.X.centre(v) ? this.centreCell(v) : `<bdi>${coEsc(this.c.books().gl.dims[by]?.find((x) => x.code === v)?.name ?? v)}</bdi>`;
        return this.table(["co_col_value", ...COV.profit.levels.map((l) => `co_pl_${l}`)], [...rows.map((r) => cell(r, label(r.value))), cell(un, coEsc(this.t("co_unassigned"))), cell(total, `<strong>${coEsc(this.t("co_total"))}</strong>`)], [1, 2, 3, 4, 5, 6, 7]);
    }
    /** Management figures against the ledger's own profit: success when they agree, an error with how to fix when they do not. */
    agreement(ledger, difference) {
        return difference === 0 ? noticeHtml(this.t, { level: "success", text: this.t("co_agrees", { amount: this.c.money(ledger) }) })
            : noticeHtml(this.t, { level: "error", text: this.t("co_differs", { amount: this.c.money(difference) }), how: this.t("co_differs_how") });
    }
    profitPage(page) {
        const X = this.X, y = this.year(), from = (this.f["pfrom"] ?? "").trim() || `${y}-01-01`, to = (this.f["pto"] ?? "").trim() || `${y}-12-31`;
        const by = page === "crm_profit" ? "customer" : this.by;
        const p = X.profit(by, from, to);
        const agree = this.agreement(p.ledger, p.difference);
        const sel = page === "acc_profit" ? this.select("coBy", "by", "co_col_by_dim", COV.profit.by.map((k) => [k, this.t(`gl_dim_${k}`)]), this.by) : "";
        return `${this.top(page)}<div class="acl-form">${sel}${this.field("coPf", "pfrom", "wf_f_from", "of_hint_date", "numeric")}${this.field("coPt", "pto", "wf_f_to", "of_hint_date", "numeric")}</div>
      ${this.section(page === "crm_profit" ? "co_customer_profit" : "co_profit", `${this.profitTable(p.rows, p.unassigned, p.total, by)}${agree}`, "co_profit_levels_rule")}`;
    }
    statPage() {
        const X = this.X, y = this.year(), p = X.profit("profit_centre", `${y}-01-01`, `${y}-12-31`);
        const rep = X.budgetReport(`${y}-01`, `${y}-12`).map((r) => [this.centreCell(r.centre), coEsc(this.t(`co_group_${r.group}`)), this.m(r.budget), this.m(r.actual + r.committed), coEsc(coPct(r.usedBp)), this.level(r.level)]);
        const agree = this.agreement(p.ledger, p.difference);
        return `${this.top("stat_controlling")}${this.section("co_profit", `${this.profitTable(p.rows, p.unassigned, p.total, "profit_centre")}${agree}`)}
      ${this.section("co_availability", rep.length ? this.table(["co_col_centre", "co_col_group", "co_col_budget", "co_col_used_amount", "co_col_used", "co_col_level"], rep, [2, 3, 4]) : this.none())}<div class="acl-acts">${this.btn("go:acc_budgets", "co_open_in_acc")}</div>`;
    }
    ordersDoor() {
        const X = this.X;
        const detail = X.orders.map((o) => {
            const accs = Object.entries(X.orderAccounts(o.code, "9999-12"));
            const body = `${accs.length ? this.table(["co_col_account", "co_col_balance"], accs.map(([a, n]) => [`<bdi>${coEsc(a)}</bdi> ${coEsc(this.t(`of_acct_${a}`))}`, this.m(n)]), [1]) : this.none("co_order_settled")}${o.settled.length ? this.table(["co_col_month", "co_col_amount"], o.settled.map((x) => [coEsc(x.month), this.m(x.amount)]), [1]) : ""}`;
            return `<section class="of-form"><h2>${coEsc(this.t("co_order_of_named", { order: `${o.code} · ${o.text}` }))}</h2>${body}</section>`;
        }).join("");
        return `${this.top("pj_orders")}${this.ordersSection(false)}${detail}`;
    }
    hrPage() {
        const X = this.X, wf = this.c.workforce?.() ?? null, month = this.c.today.slice(0, 7);
        if (!wf)
            return `${this.top("hr_centres")}${this.none("co_hr_none")}`;
        const heads = coHeadcountFrom(wf, this.c.today), fig = X.figures.find((x) => x.unit === "people");
        const rows = Object.entries(heads).map(([cc, q]) => [X.centre(cc) ? this.centreCell(cc) : `<bdi>${coEsc(cc)}</bdi>`, coEsc(coQty(q)), fig ? coEsc(coQty(X.figureOf(fig.id, cc, month))) : "—", X.centre(cc) ? "" : this.why("co_why_unknown_centre")]);
        const take = !rows.length ? "" : fig && this.can("prepare") ? this.acts([this.btn("heads", "co_take_heads", "primary", { month })]) : this.why(fig ? "co_why_accountant_runs" : "co_why_no_people_figure");
        return `${this.top("hr_centres")}${this.section("co_heads", rows.length ? this.table(["co_col_centre", "co_col_people", "co_col_in_controlling", "of_col_action"], rows, [1, 2]) : this.none("co_hr_no_centres"), "co_heads_rule")}${take}`;
    }
    // ---- the sample (labelled Sample) ----------------------------------------------------------------------------------------------------
    loadSample() {
        const X = this.X;
        if (X.centres.length) {
            this.sampleOn = true;
            return;
        }
        const b = this.c.books(), month = coPrevMonth(this.c.today.slice(0, 7)), day = `${month}-28`, y = month.slice(0, 4), A = "u-amina", F = "u-jean";
        const C = (code, name, kind, parent, profit = null) => X.addCentre({ code, name: this.t(name), kind, parent, owner: this.t("of_sample_staff_2"), profit, from: `${y}-01-01` }, A);
        C("HQ", "co_s_hq", "responsibility", null);
        C("PC-NORTH", "co_s_north", "profit", "HQ");
        C("PC-SOUTH", "co_s_south", "profit", "HQ");
        C("OPS", "co_s_ops", "responsibility", "HQ");
        C("CC-FAC", "co_s_fac", "cost", "OPS");
        C("CC-IT", "co_s_it", "cost", "OPS");
        C("CC-SN", "co_s_sales_north", "cost", "PC-NORTH", "PC-NORTH");
        C("CC-SS", "co_s_sales_south", "cost", "PC-SOUTH", "PC-SOUTH");
        for (const [k, v, n] of [["customer", "CU-1", "co_s_customer_1"], ["customer", "CU-2", "co_s_customer_2"], ["product", "P-1", "co_s_product_1"], ["product", "P-2", "co_s_product_2"]])
            if (!b.gl.dims[k]?.some((x) => x.code === v))
                b.gl.addDimValue(k, v, this.t(n), A);
        const post = (lines, dims, ref) => { const s = b.sendKeyed({ date: day, lines, dims, ref, by: A }); if (s.ok)
            b.approvePending(s.id, F); };
        const cc = (c) => ({ cost_centre: c });
        post([["6000", 400_000, 0], ["6300", 600_000, 0], ["6100", 150_000, 0], ["1020", 0, 1_150_000]], [cc("CC-FAC"), cc("CC-IT"), cc("CC-IT"), {}], this.t("co_s_ref_costs"));
        post([["6300", 900_000, 0], ["6300", 1_100_000, 0], ["1020", 0, 2_000_000]], [cc("CC-SN"), cc("CC-SS"), {}], this.t("co_s_ref_wages"));
        const sale = (cu, p, pc, rev, cos) => { const d = { customer: cu, product: p, profit_centre: pc }; post([["1020", rev, 0], ["4000", 0, rev], ["5000", cos, 0], ["1200", 0, cos]], [{}, d, d, {}], this.t("co_s_ref_sales")); };
        sale("CU-1", "P-1", "PC-NORTH", 5_000_000, 2_000_000);
        sale("CU-2", "P-2", "PC-SOUTH", 4_000_000, 1_500_000);
        X.addFigure({ id: "floor", name: this.t("co_s_floor"), unit: "square_metres", kind: "fixed" }, A);
        X.addFigure({ id: "heads", name: this.t("co_s_heads"), unit: "people", kind: "fixed" }, A);
        for (const [c, f, h] of [["CC-IT", 100, 0], ["CC-SN", 150, 4], ["CC-SS", 250, 6]]) {
            X.setFigure("floor", c, month, f * 1000, A);
            if (h)
                X.setFigure("heads", c, month, h * 1000, A);
        }
        const cy = X.addCycle({ text: this.t("co_s_cycle"), kind: "assessment", segments: [
                { name: "FAC", sender: "CC-FAC", accounts: ["6000"], basis: "key_figure", figure: "floor", dim: "cost_centre", receivers: ["CC-IT", "CC-SN", "CC-SS"] },
                { name: "IT", sender: "CC-IT", accounts: ["6300", "6100", "6950"], basis: "key_figure", figure: "heads", dim: "cost_centre", receivers: ["CC-SN", "CC-SS"] }
            ] }, A);
        if (cy.ok) {
            X.approveCycle(cy.id, F);
            const s = X.simulate(cy.id, month, A), r = X.run(cy.id, month, s.fingerprint, A);
            if (r.ok) {
                const run = X.runs.find((x) => x.id === r.id);
                b.approvePending(run.pending, F);
            }
        }
        X.addCycle({ text: this.t("co_s_cycle_2"), kind: "assessment", segments: [{ name: "S", sender: "CC-SS", accounts: ["6300", "6950"], basis: "shares", shares: [10000], dim: "customer", receivers: ["CU-2"] }] }, A);
        for (const [c, g, n] of [["CC-IT", "staff", 650_000], ["CC-IT", "services", 160_000], ["CC-SN", "staff", 1_000_000], ["CC-SS", "staff", 1_000_000], ["CC-FAC", "premises", 450_000]])
            X.setBudget({ version: "plan", centre: c, group: g, month, amount: n }, A);
        X.setBudget({ version: "forecast", centre: "CC-IT", group: "services", month, amount: 200_000 }, A);
        X.approveBudget("plan", y, F);
        X.addOrder({ code: "IO-1", text: this.t("co_s_order"), kind: "overhead", centre: "CC-SN" }, A);
        X.moveOrder("IO-1", "released", A);
        X.setOrderRules("IO-1", [{ centre: "CC-SN", bp: 6000 }, { centre: "CC-SS", bp: 4000 }], A);
        X.askException({ ref: "PR-1001", centre: "CC-SS", group: "staff", month, amount: 250_000, reason: this.t("co_s_reason") }, "u-staff");
        X.moveBudget({ from: "CC-SN", to: "CC-SS", group: "staff", month, amount: 50_000, reason: this.t("co_s_move_reason") }, A);
        // support centres that serve each other (facilities and IT), shared out together; run on the plan budget
        const rc = X.addCycle({ text: this.t("co_s_cycle_3"), kind: "reciprocal", segments: [
                { name: "FAC", sender: "CC-FAC", accounts: ["6000"], basis: "shares", shares: [2000, 3000, 5000], dim: "cost_centre", receivers: ["CC-IT", "CC-SN", "CC-SS"] },
                { name: "IT", sender: "CC-IT", accounts: ["6300", "6100"], basis: "shares", shares: [1000, 4000, 5000], dim: "cost_centre", receivers: ["CC-FAC", "CC-SN", "CC-SS"] }
            ] }, A);
        if (rc.ok) {
            X.approveCycle(rc.id, F);
            X.planRun(rc.id, "plan", month, A);
        }
        // product costing: machine hours on facilities, a cost estimate released as the standard, and one lot's actuals
        X.setActivity({ id: "MACH", centre: "CC-FAC", unit: "machine_hour", year: y, qty: 2_000_000, cost: 4_000_000 }, A);
        const est = X.addEstimate({ product: this.t("co_hint_product"), year: y, lot: 100_000, overheadBp: 1000, materials: [{ item: this.t("co_s_mat_1"), qty: 50_000, price: 400, source: this.t("co_s_mat_source") }, { item: this.t("co_s_mat_2"), qty: 100_000, price: 250, source: this.t("co_s_mat_source") }], activities: [{ activity: "MACH", qty: 30_000 }] }, A);
        if (est.ok)
            X.releaseEstimate(est.id, F, `${y}-01-01`);
        this.lotActual = { product: this.t("co_hint_product"), lot: 100_000, overhead: 4_800, materials: [{ item: this.t("co_s_mat_1"), qty: 55_000, amount: 20_900 }, { item: this.t("co_s_mat_2"), qty: 100_000, amount: 25_000 }], activities: [{ activity: "MACH", qty: 32_000, amount: 67_200 }] };
        this.f["month"] = month;
        this.f["year"] = y;
        this.who = "u-amina";
        this.sampleOn = true;
    }
    reset() { this.open = ""; this.note = null; this.sim = null; }
    // ---- buttons and typing ---------------------------------------------------------------------------------------------------------------
    jump = null;
    takeJump() { const j = this.jump; this.jump = null; return j; }
    rowsSave(id, one) {
        const g = this.grid(id), probs = [], keep = [];
        let n = 0;
        for (const r of g.filled()) {
            const x = one(r);
            probs.push(x.ok ? null : (x.why ?? "acl_why_state"));
            if (x.ok)
                n++;
            else
                keep.push(r);
        }
        if (keep.length) {
            g.rows = keep;
            this.probs[id] = probs.filter(Boolean);
        }
        else {
            g.reset(id === "cog_s" ? 1 : 2);
            this.probs[id] = [];
        }
        this.note = n ? { ok: true, text: this.t("co_ok_saved", { n }) } : { ok: false, text: this.t(probs.find(Boolean) ?? "co_why_nothing") };
    }
    act(a) {
        if (!a.startsWith("of:co:"))
            return false;
        const parts = a.split(":"), k = parts[2] ?? "", v = parts[3] ?? "", X = this.X, who = this.who, f = this.f;
        if (k !== "grid")
            this.note = null;
        if (k === "sample")
            this.loadSample();
        else if (k === "go")
            this.jump = v;
        else if (k === "grid") {
            const rest = parts.slice(3).join(":");
            for (const id of ["cog_c", "cog_f", "cog_s", "cog_b", "cog_a", "cog_e", "cog_v"]) {
                const n = this.grid(id).act(rest);
                if (n > 0)
                    this.note = { ok: true, text: this.t("of_grid_added", { n }) };
                if (n >= 0)
                    break;
            }
        }
        else if (k === "open") {
            this.open = this.open === v ? "" : v;
            this.sim = null;
        }
        else if (k === "centres")
            this.rowsSave("cog_c", (r) => X.addCentre({ code: r["code"] ?? "", name: r["name"] ?? "", kind: (r["kind"] ?? "cost"), parent: (r["parent"] ?? "").trim().toUpperCase() || null, profit: (r["profit"] ?? "").trim().toUpperCase() || null, owner: r["owner"] ?? "", from: this.c.today }, who));
        else if (k === "close")
            this.said(X.closeCentre(v, this.c.today, who), "co_ok_closed");
        else if (k === "figure") {
            const name = (f["fname"] ?? "").trim(), id = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || `figure_${X.figures.length + 1}`;
            if (this.said(X.addFigure({ id: /^[a-z]/.test(id) ? id : `f_${id}`, name, unit: (f["funit"] ?? "people"), kind: (f["fkind"] ?? "fixed") }, who), "co_ok_figure"))
                f["fname"] = "";
        }
        else if (k === "values")
            this.rowsSave("cog_f", (r) => X.setFigure(r["figure"] ?? "", (r["centre"] ?? "").trim().toUpperCase(), (r["month"] ?? "").trim(), parseAmount((r["qty"] ?? "").trim(), 3) ?? -1, who));
        else if (k === "heads") {
            const wf = this.c.workforce?.(), fig = X.figures.find((x) => x.unit === "people");
            const n = wf && fig ? coTakeHeadcount(X, wf, fig.id, v || this.c.today.slice(0, 7), who) : 0;
            this.note = n ? { ok: true, text: this.t("co_ok_heads", { n }) } : { ok: false, text: this.t("co_why_no_heads") };
        }
        else if (k === "order") {
            if (this.said(X.addOrder({ code: f["ocode"] ?? "", text: f["otext"] ?? "", kind: (f["okind"] ?? "overhead"), centre: f["ocentre"] ?? X.centres.find((c) => c.kind === "cost")?.code ?? "" }, who), "co_ok_order")) {
                f["ocode"] = "";
                f["otext"] = "";
            }
        }
        else if (k === "omove")
            this.said(X.moveOrder(v, (parts[4] ?? ""), who), "co_ok_order_moved");
        else if (k === "rules") {
            const rules = (f["rules"] ?? "").split(",").map((x) => x.trim()).filter(Boolean).map((x) => { const m = x.match(/^(\S+)\s+([\d.,]+)\s*%?$/); return m ? { centre: m[1].toUpperCase(), bp: parseAmount(m[2], 2) ?? -1 } : { centre: "", bp: -1 }; });
            if (this.said(X.setOrderRules(f["rorder"] ?? X.orders[0]?.code ?? "", rules, who), "co_ok_rules"))
                f["rules"] = "";
        }
        else if (k === "settle") {
            const r = X.settleOrder(v, coPrevMonth(this.c.today.slice(0, 7)), who);
            this.said(r, "co_ok_settled", { amount: this.c.money(r.value ?? 0) });
        }
        else if (k === "approve")
            this.said(X.approveCycle(v, who), "co_ok_approved");
        else if (k === "retire")
            this.said(X.retireCycle(v, who), "co_ok_retired");
        else if (k === "simulate") {
            const s = X.simulate(v, (f["month"] ?? "").trim() || coPrevMonth(this.c.today.slice(0, 7)), who);
            if ("fingerprint" in s) {
                this.sim = s;
                this.note = { ok: true, text: this.t("co_ok_simulated") };
            }
            else
                this.said(s, "");
        }
        else if (k === "run") {
            const s = this.sim;
            this.said(s ? X.run(v, parts[4] ?? "", s.fingerprint, who) : { ok: false, why: "co_why_simulate" }, "co_ok_run");
        }
        else if (k === "books") {
            const r = this.c.books().approvePending(parts.slice(3).join(":"), who);
            this.said({ ok: r.ok, ...(r.why ? { why: r.why } : {}) }, "co_ok_in_books");
        }
        else if (k === "reverse") {
            const run = f["rrun"] || X.runs.filter((r) => X.runState(r) === "posted")[0]?.id || "";
            if (this.said(X.reverse(run, f["rw"] ?? "", who), "co_ok_reversing"))
                f["rw"] = "";
        }
        else if (k === "cycle") {
            const kind = (f["ckind"] ?? "assessment"), rate = (f["rate"] ?? "").trim() ? parseAmount((f["rate"] ?? "").trim(), 2) ?? -1 : undefined;
            const g = this.grid("cog_s"), segs = g.filled().map((r, i) => {
                const basis = (r["basis"] ?? "key_figure"), by = (r["by"] ?? "").trim(), receivers = this.list((r["receivers"] ?? "").toUpperCase());
                const s = { name: String(i + 1), sender: (r["sender"] ?? "").trim().toUpperCase(), accounts: this.list(r["accounts"] ?? ""), basis, dim: (r["dim"] ?? "cost_centre"), receivers };
                if (basis === "shares")
                    s.shares = this.list(by).map((x) => parseAmount(x, 2) ?? -1);
                if (basis === "key_figure")
                    s.figure = X.figures.find((x) => x.id === by || x.name === by)?.id ?? by;
                if (basis === "posted")
                    s.posted = this.list(by);
                if (kind === "absorption" && rate !== undefined)
                    s.rate = rate;
                return s;
            });
            const r = X.addCycle({ text: f["ctext"] ?? "", kind, segments: segs }, who);
            if (this.said(r, "co_ok_cycle")) {
                f["ctext"] = "";
                f["rate"] = "";
                g.reset(1);
                this.open = r.id;
            }
        }
        else if (k === "plan") {
            const r = X.planRun(v, (f["pver"] ?? "plan"), (f["month"] ?? "").trim() || coPrevMonth(this.c.today.slice(0, 7)), who);
            this.said("fingerprint" in r ? { ok: true } : r, "co_ok_plan");
        }
        else if (k === "acts")
            this.rowsSave("cog_a", (r) => X.setActivity({ id: r["id"] ?? "", centre: r["centre"] ?? "", unit: r["unit"] ?? "hour", year: this.year(), qty: parseAmount((r["qty"] ?? "").trim(), 3) ?? -1, cost: parseAmount((r["cost"] ?? "").trim(), 2) ?? -1 }, who));
        else if (k === "estimate") {
            const g = this.grid("cog_e"), rows = g.filled(), num = (x, d) => parseAmount((x ?? "").trim(), d) ?? -1;
            const r = X.addEstimate({ product: f["eprod"] ?? "", year: this.year(), lot: num(f["elot"], 3), overheadBp: (f["eoh"] ?? "").trim() ? num(f["eoh"], 2) : 0,
                materials: rows.filter((x) => (x["kind"] ?? "material") === "material").map((x) => ({ item: x["line"] ?? "", qty: num(x["qty"], 3), price: num(x["price"], 2), source: x["source"] ?? "" })),
                activities: rows.filter((x) => x["kind"] === "activity").map((x) => ({ activity: (x["line"] ?? "").trim().toUpperCase(), qty: num(x["qty"], 3) })) }, who);
            if (this.said(r, "co_ok_estimate")) {
                f["eprod"] = "";
                f["elot"] = "";
                f["eoh"] = "";
                g.reset(2);
                this.open = r.id;
            }
        }
        else if (k === "release")
            this.said(X.releaseEstimate(v, who, this.c.today), "co_ok_released");
        else if (k === "variances") {
            const g = this.grid("cog_v"), rows = g.filled(), num = (x, d) => parseAmount((x ?? "").trim(), d) ?? -1;
            const product = f["vprod"] || X.estimates.find((e) => e.state === "released")?.product || "", lot = num(f["vlot"], 3);
            const a = { product, lot, overhead: (f["voh"] ?? "").trim() ? num(f["voh"], 2) : 0, materials: rows.filter((x) => (x["kind"] ?? "material") === "material").map((x) => ({ item: x["line"] ?? "", qty: num(x["qty"], 3), amount: num(x["amount"], 2) })),
                activities: rows.filter((x) => x["kind"] === "activity").map((x) => ({ activity: (x["line"] ?? "").trim().toUpperCase(), qty: num(x["qty"], 3), amount: num(x["amount"], 2) })) };
            const bad = lot <= 0 || a.overhead < 0 || [...a.materials, ...a.activities].some((x) => x.qty < 0 || x.amount < 0);
            if (bad || !X.variances(product, a))
                this.said({ ok: false, why: "co_why_lot" }, "");
            else {
                this.lotActual = a;
                this.note = { ok: true, text: this.t("co_ok_variances") };
            }
        }
        else if (k === "budget")
            this.rowsSave("cog_b", (r) => X.setBudget({ version: (f["ver"] ?? "plan"), centre: r["centre"] ?? "", group: (r["group"] ?? "staff"), month: (r["month"] ?? "").trim(), amount: parseAmount((r["amount"] ?? "").trim(), 2) ?? -1 }, who));
        else if (k === "bapprove")
            this.said(X.approveBudget(v, parts[4] ?? this.year(), who), "co_ok_budget_approved");
        else if (k === "move") {
            if (this.said(X.moveBudget({ from: (f["mfrom"] ?? "") || null, to: f["mto"] ?? X.centres.find((c) => c.kind === "cost")?.code ?? "", group: (f["mgroup"] ?? "staff"), month: (f["mmonth"] ?? "").trim(), amount: parseAmount((f["mamount"] ?? "").trim(), 2) ?? -1, reason: f["mreason"] ?? "" }, who), "co_ok_move")) {
                f["mamount"] = "";
                f["mreason"] = "";
            }
        }
        else if (k === "mok" || k === "mno")
            this.said(X.decideMove(v, who, k === "mok"), k === "mok" ? "co_ok_allowed" : "co_ok_refused");
        else if (k === "ask") {
            if (this.said(X.askException({ ref: f["eref"] ?? "", centre: f["ecentre"] ?? X.centres.find((c) => c.kind === "cost")?.code ?? "", group: (f["egroup"] ?? "staff"), month: (f["emonth"] ?? "").trim(), amount: parseAmount((f["eamount"] ?? "").trim(), 2) ?? -1, reason: f["ereason"] ?? "" }, who), "co_ok_asked")) {
                f["eamount"] = "";
                f["ereason"] = "";
            }
        }
        else if (k === "eok" || k === "eno") {
            const id = f["exc"] || X.exceptions.find((e) => e.state === "waiting" && e.by !== who)?.id || "";
            if (this.said(X.decideException(id, who, k === "eok", f["eanswer"] ?? ""), k === "eok" ? "co_ok_allowed" : "co_ok_refused")) {
                f["eanswer"] = "";
                f["exc"] = "";
            }
        }
        return true;
    }
    input(key, value) {
        if (!key.startsWith("of:co:"))
            return false;
        const rest = key.slice(6);
        if (rest === "who") {
            this.who = value;
            this.note = null;
        }
        else if (rest === "f:by") {
            this.by = value;
            this.f["by"] = value;
        }
        else if (rest.startsWith("f:"))
            this.f[rest.slice(2)] = value;
        else if (rest.startsWith("grid:")) {
            const more = rest.slice(5);
            for (const id of ["cog_c", "cog_f", "cog_s", "cog_b", "cog_a", "cog_e", "cog_v"])
                if (this.grid(id).input(more, value))
                    break;
        }
        return true;
    }
}
