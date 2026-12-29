/** Fixed assets and leases on screen (enterprise step 6b; catalog/fixed.v1.json; Johnny's ERP-08): construction in progress with its
 *  costs and settlement into components, the register's groups and components with transfers, group impairment, revaluation, method
 *  changes and the schedule ahead, the register against the ledger, physical counts with evidence, insurance and maintenance links,
 *  and leases with their schedule, the monthly run and remeasurement. Doors: a project's construction in LynkProj and the assets at
 *  each place in LynkStock. Pages are drawn only here from LynkAcc's engine (ts/src/fixlive.ts on LiveBooks). Words live in
 *  web/office (prefix fa_). The host binds data-act (of:fa:...) and data-in (of:fa:...). */
import { LiveFixed, fxMonthEnd, fxNextMonth } from "./fixlive.js";
import { FIXED } from "./fixed.generated.js";
import { ACC_IMPAIR_BASES } from "./acclive.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
/** LynkAcc's four pages, and the doors in LynkProj and LynkStock. */
export const FA_PAGES = ["fa_cip", "fa_register", "fa_care", "acc_leases", "pj_capital", "st_assets"];
const faEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const FA_SEATS = [
    { id: "u-owner", role: "owner", name: "of_role_owner" }, { id: "u-amina", role: "accountant", name: "of_sample_staff_1" },
    { id: "u-jean", role: "finance", name: "of_sample_staff_2" }, { id: "u-pm", role: "project_manager", name: "wk_sample_staff_3" },
    { id: "u-kofi", role: "asset_manager", name: "fa_sample_staff_4" },
];
const faPrevMonth = (m) => { const y = Number(m.slice(0, 4)), mo = Number(m.slice(5, 7)); return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, "0")}`; };
const backMonths = (m, n) => { let x = m; for (let i = 0; i < n; i++)
    x = faPrevMonth(x); return x; };
export class FixView {
    c;
    who = "u-amina";
    note = null;
    sampleOn = false;
    open = "";
    f = {};
    sp = [];
    sg = new DataGrid("fas", [], 0);
    boundTo = null;
    E;
    constructor(c) {
        this.c = c;
    }
    t = (k, v) => this.c.t(k, v);
    m = (n) => faEsc(this.c.money(n));
    /** The engine follows LynkAcc's books: a new set of books (the sample) starts it again. */
    get X() {
        const b = this.c.books();
        if (b !== this.boundTo || !this.E) {
            this.boundTo = b;
            this.E = new LiveFixed(b, () => this.c.today);
            this.E.users = FA_SEATS.map((s) => ({ id: s.id, role: s.role }));
            this.sampleOn = false;
        }
        return this.E;
    }
    role(id = this.who) { return FA_SEATS.find((p) => p.id === id)?.role ?? ""; }
    preparer() { return ["accountant", "owner"].includes(this.role()); }
    approver() { return ["finance", "owner"].includes(this.role()); }
    keeper() { return ["asset_manager", "accountant", "owner"].includes(this.role()); }
    title(page) { return this.t(`fa_page_${page}`); }
    // ---- parts -----------------------------------------------------------------------------------------------------------------
    top(page) {
        const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
        const who = `<label class="of-field acl-who" for="faWho"><span>${faEsc(this.t("acl_working_as"))}</span><select id="faWho" data-in="of:fa:who">${FA_SEATS.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${faEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`fa_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
        return `<h1>${faEsc(this.title(page))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${faEsc(this.t("fa_sample_on"))}</span></p>` : ""}<div class="acl-form">${who}</div>${n}<p class="note">${faEsc(this.t(`fa_rule_${page}`))}</p>`;
    }
    btn(act, word, cls = "secondary", vars) { return `<button class="${cls}" data-act="of:fa:${faEsc(act)}">${faEsc(this.t(word, vars))}</button>`; }
    field(id, key, label, hint, mode = "text", vars) {
        return `<label class="of-field" for="${id}"><span>${faEsc(this.t(label, vars))}</span><input id="${id}" data-in="of:fa:f:${key}" inputmode="${mode}" autocomplete="off" value="${faEsc(this.f[key] ?? "")}" placeholder="${faEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
    }
    select(id, key, label, opts) {
        const v = this.f[key] ?? opts[0]?.[0] ?? "";
        return `<label class="of-field" for="${id}"><span>${faEsc(this.t(label))}</span><select id="${id}" data-in="of:fa:f:${key}">${opts.map(([a, b]) => `<option value="${faEsc(a)}"${a === v ? " selected" : ""}>${faEsc(b)}</option>`).join("")}</select></label>`;
    }
    table(head, rows, num = []) {
        const h = head.map((x) => this.t(x));
        return `<div class="dg-wrap"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${faEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${faEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    acts(list) { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
    why(word) { return `<span class="of-why">${faEsc(this.t(word))}</span>`; }
    section(title, body, rule) { return `<section class="of-form"><h2>${faEsc(this.t(title))}</h2>${rule ? `<p class="note">${faEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
    none() { return `<p class="note">${faEsc(this.t("fa_none"))}</p>`; }
    said(r, okWord, vars = {}) { this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(r.why ?? "wf_why_state") }; return r.ok; }
    /** A sentence with an amount in it, the amount kept on one line. */
    withAmount(word, minor) { return faEsc(this.t(word, { amount: "\u0000" })).replace("\u0000", `<bdi class="of-nowrap">${faEsc(this.c.money(minor))}</bdi>`); }
    code(s) { return `<bdi class="of-nowrap">${faEsc(s)}</bdi>`; }
    assetCell(a) { return `<strong>${faEsc(a.name)}</strong><br><span class="note">${this.code(a.code)}</span>`; }
    empty(page) {
        return `${this.top(page)}<div class="of-empty"><p>${faEsc(this.t(`fa_empty_${page}`))}</p><p class="note">${faEsc(this.t("fa_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>`;
    }
    /** What waits in LynkAcc from this page, with Approve for someone who did not prepare it. */
    waiting(filter) {
        const rows = this.c.books().pending.filter(filter).map((p) => [faEsc(p.ref || this.t("fa_journal")), this.m(p.lines.reduce((s, l) => s + l[1], 0)),
            this.acts([this.approver() && p.by !== this.who ? this.btn(`books:${p.id}`, "fa_approve_books", "primary") : this.why(p.by === this.who ? "fa_why_own" : "fa_why_finance_approves")])]);
        return rows.length ? this.section("fa_waiting_books", this.table(["fa_col_what", "fa_col_amount", "of_col_action"], rows, [1]), "fa_books_rule") : "";
    }
    // ---- pages -------------------------------------------------------------------------------------------------------------------
    draw(page) {
        switch (page) {
            case "fa_cip": return this.cipPage();
            case "fa_register": return this.registerPage();
            case "fa_care": return this.carePage();
            case "acc_leases": return this.leasesPage();
            case "pj_capital": return this.projectPage();
            case "st_assets": return this.stockPage();
            default: return "";
        }
    }
    hasData() { const X = this.X; return X.cips.length > 0 || X.leases.length > 0 || this.c.books().assets.length > 0; }
    // construction in progress
    settleGrid() {
        const g = new DataGrid("fas", [
            { key: "code", label: "fa_col_code", kind: "text", hint: "fa_hint_code" },
            { key: "name", label: "fa_col_component", kind: "text", hint: "fa_hint_component" },
            { key: "cost", label: "fa_col_cost", kind: "amount", hint: "fa_hint_cost" },
            { key: "years", label: "fa_col_years", kind: "text", hint: "fa_hint_years", format: "count" },
            { key: "method", label: "fa_col_method", kind: "choice", options: [["straight_line", this.t("fa_m_straight_line")], ["reducing_balance", this.t("fa_m_reducing_balance")]] },
        ], 0, { method: "straight_line" });
        g.rows = this.sg.rows.length ? this.sg.rows : [{ code: "", name: "", cost: "", years: "", method: "straight_line" }, { code: "", name: "", cost: "", years: "", method: "straight_line" }];
        this.sg = g;
        return g;
    }
    cipRow(c) {
        const t = this.X.cipTotals(c), st = this.X.cipState(c);
        return [`<strong>${faEsc(c.name)}</strong><br><span class="note">${this.code(c.code)}${c.project ? ` · ${faEsc(this.t("fa_for_project", { project: c.project }))}` : ""}</span>`, this.m(t.costs), this.m(t.settled + t.settling), this.m(t.left),
            `${this.c.chip(st === "settled" ? "confirmed" : "accepted")} ${faEsc(this.t(`fa_cip_${st}`))}`, this.btn(`open:${c.id}`, this.open === c.id ? "wf_hide" : "cm_details", "link")];
    }
    cipDetails(c) {
        const X = this.X, b = this.c.books();
        const costs = c.costs.map((k) => [faEsc(this.t(`fa_src_${k.source}`)), `<span dir="ltr">${faEsc(k.date)}</span>`, faEsc(k.source === "supplier_bill" ? (b.bills.find((x) => x.id === k.ref)?.number ?? k.ref) : k.ref), this.m(k.amount)]);
        const taken = new Set(X.cips.flatMap((x) => x.costs.filter((k) => k.source === "supplier_bill").map((k) => k.ref)));
        const bills = b.bills.filter((x) => x.account === FIXED.cip.account && x.approved > 0 && !taken.has(x.id));
        const take = this.preparer() && bills.length ? `<div class="acl-form">${this.select("faBill", "bill", "fa_f_bill", bills.map((x) => [x.id, `${x.supplier} · ${x.number} · ${this.c.money(x.approved)}`]))}</div><div class="acl-acts">${this.btn(`take:${c.id}`, "fa_take_bill", "primary")}</div>` : this.preparer() ? `<p class="note">${faEsc(this.t("fa_no_bills"))}</p>` : "";
        const own = this.preparer() ? `<div class="acl-form">${this.field("faOwD", "owd", "fa_f_date", "of_hint_date", "numeric")}${this.field("faOwA", "owa", "fa_col_amount", "fa_hint_cost", "decimal")}${this.field("faOwN", "own", "fa_f_note", "fa_hint_own_work")}</div><div class="acl-acts">${this.btn(`own:${c.id}`, "fa_add_own_work")}</div>` : "";
        const settle = this.preparer() && X.cipTotals(c).left > 0 ? this.section("fa_settle", `<p><strong>${faEsc(this.t("fa_left_to_settle", { amount: this.c.money(X.cipTotals(c).left) }))}</strong></p><div class="acl-form">${this.field("faStD", "std", "fa_f_date", "of_hint_date", "numeric")}${this.field("faStU", "stu", "fa_f_use_from", "of_hint_date", "numeric")}${this.field("faStL", "stl", "fa_col_location", "fa_hint_location")}</div>${this.settleGrid().html(this.c.t, faEsc, "of:fa:grid:s", this.sp)}<div class="acl-acts">${this.btn(`settle:${c.id}`, "fa_settle_now", "primary")}</div>`, "fa_settle_rule") : "";
        return `${this.table(["fa_col_source", "fa_f_date", "fa_col_ref", "fa_col_amount"], costs, [3])}${take}${own}${settle}`;
    }
    cipPage() {
        const X = this.X;
        if (!this.hasData())
            return this.empty("fa_cip");
        const open = X.cips.find((c) => c.id === this.open);
        const list = X.cips.length ? this.table(["fa_col_project", "fa_col_costs", "fa_col_settled", "fa_col_left", "wf_col_state", "of_col_action"], X.cips.map((c) => this.cipRow(c)), [1, 2, 3]) : this.none();
        const form = this.preparer() ? this.section("fa_new_cip", `<div class="acl-form">${this.field("faCc", "cc", "fa_col_code", "fa_hint_cip_code")}${this.field("faCn", "cn", "fa_col_name", "fa_hint_cip_name")}${this.field("faCp", "cp", "fa_col_project_ref", "fa_hint_project")}${this.field("faCg", "cg", "fa_col_group", "fa_hint_group")}</div><div class="acl-acts">${this.btn("newcip", "fa_open_cip", "primary")}</div>`) : "";
        return `${this.top("fa_cip")}${this.section("fa_cips", list)}${open ? this.section("fa_cip_costs", this.cipDetails(open), "fa_cip_rule") : ""}${this.waiting((p) => p.src === "settle" || p.env?.src === "cip")}${form}`;
    }
    // the register: groups, components, transfers, revaluation, method change, schedule ahead, ledger check
    registerPage() {
        const X = this.X, b = this.c.books();
        if (!this.hasData())
            return this.empty("fa_register");
        const groups = X.groups().map((g) => { const x = X.group(g); return [`<strong>${this.code(g)}</strong>`, String(x.parts.length), this.m(x.cost), this.m(x.dep), this.m(x.imp), this.m(x.carrying)]; });
        const gImp = this.preparer() && X.groups().length ? `<div class="acl-form">${this.select("faGi", "gi", "fa_col_group", X.groups().map((g) => [g, g]))}${this.field("faGiD", "gid", "fa_f_date", "of_hint_date", "numeric")}${this.field("faGiR", "gir", "fa_f_recoverable", "fa_hint_cost", "decimal")}${this.select("faGiB", "gib", "fa_f_basis", FB_BASES.map((x) => [x, this.t(`acl_basis_${x}`)]))}${this.field("faGiN", "gin", "fa_f_note", "fa_hint_impair_note")}</div><div class="acl-acts">${this.btn("gimp", "fa_test_group", "primary")}</div>` : "";
        const live = b.assets.filter((a) => !a.disposed);
        const rows = live.map((a) => [`${this.assetCell(a)}<br><span class="note">${faEsc(a.location)}</span>`, faEsc(a.parent ?? ""), `${faEsc(a.custodian ?? "")}${a.costCentre ? `<br><span class="note">${this.code(a.costCentre)}</span>` : ""}`, faEsc(this.t(`fa_m_${a.method}`)), this.m(b.carrying(a)), this.btn(`open:${a.id}`, this.open === a.id ? "wf_hide" : "cm_details", "link")]);
        const a = live.find((x) => x.id === this.open);
        const checks = X.ledgerCheck(this.c.today).map((c) => [faEsc(`${c.key} · ${this.t(`of_acct_${c.key}`)}`), this.m(c.register), this.m(c.ledger), c.register === c.ledger ? faEsc(this.t("fa_agrees")) : `<strong>${this.m(c.register - c.ledger)}</strong>`]);
        return `${this.top("fa_register")}${this.section("fa_groups", groups.length ? this.table(["fa_col_group", "fa_col_parts", "fa_col_cost", "fa_col_dep", "fa_col_imp", "fa_col_carrying"], groups, [1, 2, 3, 4, 5]) : this.none(), "fa_group_rule")}${gImp}
      ${this.section("fa_components", rows.length ? this.table(["fa_col_asset", "fa_col_group", "fa_col_custodian", "fa_col_method", "fa_col_carrying", "of_col_action"], rows, [4]) : this.none())}
      ${a ? this.assetDetails(a) : ""}${this.waiting((p) => ["impairment", "asset_reval", "asset_review"].includes(p.kind))}${this.section("fa_ledger_check", this.table(["fa_col_account", "fa_col_register", "fa_col_ledger", "fa_col_difference"], checks, [1, 2, 3]), "fa_ledger_rule")}`;
    }
    assetDetails(a) {
        const X = this.X, ahead = X.scheduleAhead(a.id, this.c.today);
        const moves = X.moves.filter((m) => m.asset === a.id).map((m) => [`<span dir="ltr">${faEsc(m.date)}</span>`, faEsc(this.t(`fa_field_${m.field}`)), faEsc(m.from), faEsc(m.to)]);
        const move = this.keeper() ? `<div class="acl-form">${this.field("faMvD", "mvd", "fa_f_date", "of_hint_date", "numeric")}${this.field("faMvL", "mvl", "fa_col_location", "fa_hint_location")}${this.field("faMvC", "mvc", "fa_col_custodian", "fa_hint_custodian")}${this.field("faMvK", "mvk", "fa_col_cost_centre", "fa_hint_cost_centre")}</div><div class="acl-acts">${this.btn(`move:${a.id}`, "fa_move")}</div>` : "";
        const reval = this.preparer() ? `<h3>${faEsc(this.t("fa_revalue"))}</h3><p class="note">${faEsc(this.t("fa_revalue_rule"))}</p><div class="acl-form">${this.field("faRvD", "rvd", "fa_f_date", "of_hint_date", "numeric")}${this.field("faRvF", "rvf", "fa_f_fair", "fa_hint_cost", "decimal")}${this.select("faRvB", "rvb", "fa_f_basis", FB_BASES.map((x) => [x, this.t(`acl_basis_${x}`)]))}${this.field("faRvN", "rvn", "fa_f_note", "fa_hint_valuer")}</div><div class="acl-acts">${this.btn(`reval:${a.id}`, "fa_revalue")}</div>` : "";
        const method = this.preparer() ? `<h3>${faEsc(this.t("fa_change_method"))}</h3><p class="note">${faEsc(this.t("fa_method_rule"))}</p><div class="acl-form">${this.field("faMeD", "med", "fa_f_date", "of_hint_date", "numeric")}${this.select("faMeM", "mem", "fa_col_method", [["straight_line", this.t("fa_m_straight_line")], ["reducing_balance", this.t("fa_m_reducing_balance")]])}${this.field("faMeR", "mer", "fa_f_rate", "fa_hint_rate", "decimal")}${this.field("faMeY", "mey", "fa_col_years", "fa_hint_years", "numeric")}${this.field("faMeW", "mew", "wf_f_reason", "fa_hint_method_reason")}</div><div class="acl-acts">${this.btn(`method:${a.id}`, "fa_change_method")}</div>` : "";
        const next = ahead.slice(0, 12).map((x) => [`<span dir="ltr">${faEsc(x.month)}</span>`, this.m(x.amount), this.m(x.left)]);
        const reviews = a.reviews.filter((r) => r.method).map((r) => [`<span dir="ltr">${faEsc(r.date)}</span>`, faEsc(this.t(`fa_m_${r.method}`)), faEsc(r.reason)]);
        return this.section("fa_asset_details", `<p><strong>${faEsc(a.name)}</strong> ${this.code(a.code)}</p>${this.section("fa_schedule_ahead", next.length ? `${this.table(["fa_col_month", "fa_col_charge", "fa_col_left"], next, [1, 2])}<p class="note">${faEsc(this.t("fa_ahead_total", { n: ahead.length, amount: this.c.money(ahead.reduce((s, x) => s + x.amount, 0)) }))}</p>` : this.none(), "fa_schedule_rule")}
      ${this.section("fa_transfers", `${moves.length ? this.table(["fa_f_date", "fa_col_field", "cs_col_before", "cs_col_after"], moves) : this.none()}${move}`, "fa_transfer_rule")}${reviews.length ? this.table(["fa_f_date", "fa_col_method", "wf_f_reason"], reviews) : ""}${reval}${method}`);
    }
    // counts, insurance, maintenance
    carePage() {
        const X = this.X, b = this.c.books();
        if (!this.hasData())
            return this.empty("fa_care");
        const locations = [...new Set(b.assets.filter((a) => !a.disposed && a.location).map((a) => a.location))].sort();
        const start = FIXED.approval.count.includes(this.role()) && locations.length ? `<div class="acl-form">${this.select("faCtL", "ctl", "fa_col_location", locations.map((l) => [l, l]))}${this.field("faCtD", "ctd", "fa_f_date", "of_hint_date", "numeric")}</div><div class="acl-acts">${this.btn("count", "fa_start_count", "primary")}</div>` : "";
        const counts = X.counts.slice().reverse().map((c) => {
            const a = [this.btn(`open:${c.id}`, this.open === c.id ? "wf_hide" : "cm_details", "link")];
            if (c.state === "counted")
                a.push(c.by !== this.who && FIXED.approval.approve_count.includes(this.role()) ? this.btn(`approvecount:${c.id}`, "fa_approve_count", "primary") : this.why(c.by === this.who ? "fa_why_own" : "fa_why_finance_approves"));
            return [`<strong>${faEsc(c.location)}</strong><br><span class="note" dir="ltr">${faEsc(c.date)}</span>`, String(c.lines.filter((l) => l.result).length) + " / " + String(c.lines.length), `${this.c.chip(c.state === "approved" ? "confirmed" : c.state === "counted" ? "sent" : "queued")} ${faEsc(this.t(`fa_count_${c.state}`))}`, this.acts(a)];
        });
        const open = X.counts.find((c) => c.id === this.open);
        const lines = open ? open.lines.map((l) => {
            const a = b.assets.find((x) => x.id === l.asset);
            const res = l.result ? `${faEsc(this.t(`fa_res_${l.result}`))}${l.evidence ? ` · ${this.code(l.evidence)}` : ""}${l.found ? ` · ${faEsc(l.found)}` : ""}${l.note ? `<br><span class="note">${faEsc(l.note)}</span>` : ""}` : "";
            const form = open.state === "open" && open.by === this.who ? this.acts([`<div class="acl-form">${this.select(`faR${l.asset}`, `res:${l.asset}`, "fa_col_result", FIXED.verification.results.map((x) => [x, this.t(`fa_res_${x}`)]))}${this.field(`faE${l.asset}`, `ev:${l.asset}`, "fa_f_evidence", "fa_hint_evidence")}${this.field(`faN${l.asset}`, `nt:${l.asset}`, "fa_f_note", "fa_hint_count_note")}${(this.f[`res:${l.asset}`] ?? "found") === "moved" ? this.field(`faW${l.asset}`, `wh:${l.asset}`, "fa_f_found_at", "fa_hint_location") : ""}</div>`, this.btn(`line:${open.id}:${l.asset}`, "fa_record")]) : "";
            return [this.assetCell(a), res, form];
        }) : [];
        const finish = open && open.state === "open" && open.by === this.who ? `<div class="acl-acts">${this.btn(`finish:${open.id}`, "fa_finish_count", "primary")}</div>` : "";
        const missing = X.missing().map((x) => [this.assetCell(x.asset), `<span dir="ltr">${faEsc(x.count.date)}</span>`, this.m(b.carrying(x.asset)), this.preparer() ? this.btn(`writeoff:${x.asset.id}`, "fa_write_off") : this.why("fa_why_accountant")]);
        const ins = X.insurance(this.c.today);
        const pol = X.policies.map((p) => [`<strong>${faEsc(p.insurer)}</strong><br><span class="note">${this.code(p.number)}</span>`, `<span dir="ltr">${faEsc(p.from)} – ${faEsc(p.to)}</span>`, this.m(p.sum), p.assets.map((id) => this.code(b.assets.find((a) => a.id === id)?.code ?? id)).join(", "),
            faEsc(this.t(ins.expired.includes(p) ? "fa_ins_expired" : ins.under.some((u) => u.policy === p) ? "fa_ins_under" : p.to < this.c.today ? "fa_ins_ended" : "fa_ins_ok"))]);
        const addPol = this.keeper() ? `<div class="acl-form">${this.field("faPi", "pi", "fa_f_insurer", "fa_hint_insurer")}${this.field("faPn", "pn", "fa_f_policy", "fa_hint_policy")}${this.field("faPf", "pf", "wf_f_from", "of_hint_date", "numeric")}${this.field("faPt", "pt", "wf_f_to", "of_hint_date", "numeric")}${this.field("faPs", "ps", "fa_f_sum", "fa_hint_cost", "decimal")}${this.field("faPa", "pa", "fa_f_assets", "fa_hint_assets")}</div><div class="acl-acts">${this.btn("policy", "fa_add_policy")}</div>` : "";
        const due = X.maintenanceDue(this.c.today).map((m) => [this.assetCell(b.assets.find((a) => a.id === m.asset)), faEsc(this.t(`fa_mk_${m.kind}`)), this.code(m.ref), `<span dir="ltr">${faEsc(m.next)}</span>`]);
        const links = X.maint.slice().reverse().map((m) => [this.assetCell(b.assets.find((a) => a.id === m.asset)), `<span dir="ltr">${faEsc(m.date)}</span>`, faEsc(this.t(`fa_mk_${m.kind}`)), this.code(m.ref), this.m(m.cost), `<span dir="ltr">${faEsc(m.next)}</span>`]);
        const live = b.assets.filter((a) => !a.disposed);
        const addLink = this.keeper() && live.length ? `<div class="acl-form">${this.select("faMa", "ma", "fa_col_asset", live.map((a) => [a.id, `${a.code} ${a.name}`]))}${this.select("faMk", "mk", "fa_col_kind", FIXED.maintenance.kinds.map((x) => [x, this.t(`fa_mk_${x}`)]))}${this.field("faMd", "md", "fa_f_date", "of_hint_date", "numeric")}${this.field("faMr", "mr", "fa_col_ref", "fa_hint_work_order")}${this.field("faMc", "mc", "fa_col_amount", "fa_hint_cost", "decimal")}${this.field("faMn", "mn", "fa_f_next", "of_hint_date", "numeric")}</div><div class="acl-acts">${this.btn("maint", "fa_link_maintenance")}</div>` : "";
        return `${this.top("fa_care")}${this.section("fa_counts", `${counts.length ? this.table(["fa_col_location", "fa_col_counted", "wf_col_state", "of_col_action"], counts) : this.none()}${start}`, "fa_count_rule")}
      ${open ? this.section("fa_count_lines", `${this.table(["fa_col_asset", "fa_col_result", "of_col_action"], lines)}${finish}`) : ""}
      ${missing.length ? this.section("fa_missing", this.table(["fa_col_asset", "fa_f_date", "fa_col_carrying", "of_col_action"], missing, [2]), "fa_missing_rule") : ""}${this.waiting((p) => p.kind === "write_off" && !!p.asset)}
      ${this.section("fa_insurance", `${pol.length ? this.table(["fa_f_insurer", "fa_col_period", "fa_f_sum", "fa_f_assets", "wf_col_state"], pol, [2]) : this.none()}${ins.uninsured.length ? `<p class="note">${faEsc(this.t("fa_uninsured", { list: ins.uninsured.map((a) => a.code).join(", ") }))}</p>` : ""}${addPol}`, "fa_insurance_rule")}
      ${this.section("fa_maintenance", `${due.length ? `<h3>${faEsc(this.t("fa_maint_due"))}</h3>${this.table(["fa_col_asset", "fa_col_kind", "fa_col_ref", "fa_f_next"], due)}` : ""}${links.length ? this.table(["fa_col_asset", "fa_f_date", "fa_col_kind", "fa_col_ref", "fa_col_amount", "fa_f_next"], links, [4]) : this.none()}${addLink}`, "fa_maint_rule")}`;
    }
    // leases
    leaseRow(l) {
        const X = this.X, a = [this.btn(`open:${l.id}`, this.open === l.id ? "wf_hide" : "cm_details", "link")];
        if (l.state === "waiting")
            a.push(this.approver() && l.by !== this.who ? this.btn(`approvelease:${l.id}`, "fa_approve", "primary") : this.why(l.by === this.who ? "fa_why_own" : "fa_why_finance_approves"));
        return [`<strong>${faEsc(l.asset)}</strong><br><span class="note">${this.code(l.code)}<br>${faEsc(l.lessor)}</span>`, `${faEsc(this.t("fa_term_months", { n: l.term }))}<br><span class="note">${this.withAmount("fa_a_month", l.pay)}</span>`,
            l.exempt === "none" ? this.m(l.liability) : faEsc(this.t(`fa_ex_${l.exempt}`)), l.exempt === "none" ? this.m(l.rouCost - l.rouDep) : "", `${this.c.chip(l.state === "active" ? "accepted" : l.state === "ended" ? "confirmed" : "sent")} ${faEsc(this.t(`fa_ls_${l.state}`))}`, this.acts(a)];
    }
    leaseDetails(l) {
        const X = this.X;
        const rows = l.rows.filter((r) => r.idx > l.doneIdx - 1).slice(0, 12).map((r) => [`<span dir="ltr">${faEsc(r.month)}</span>`, this.m(r.opening), this.m(r.interest), this.m(r.payment), this.m(r.closing)]);
        const ch = X.changes.filter((c) => c.lease === l.id).map((c) => [`<span dir="ltr">${faEsc(c.day)}</span>`, faEsc(c.reason), faEsc(this.t("fa_term_months", { n: c.months })), this.m(c.pay), c.state === "approved" ? this.m(c.delta) : this.approver() && c.by !== this.who ? this.btn(`approvechange:${c.id}`, "fa_approve", "primary") : this.why(c.by === this.who ? "fa_why_own" : "fa_why_finance_approves")]);
        const form = l.state === "active" && l.exempt === "none" && this.preparer() ? this.section("fa_change_lease", `<div class="acl-form">${this.field("faLcD", "lcd", "fa_f_day", "of_hint_date", "numeric")}${this.field("faLcM", "lcm", "fa_f_months_left", "fa_hint_months", "numeric")}${this.field("faLcP", "lcp", "fa_f_payment", "fa_hint_payment", "decimal")}${this.field("faLcR", "lcr", "fa_f_rate", "fa_hint_rate", "decimal")}${this.field("faLcW", "lcw", "wf_f_reason", "fa_hint_lease_reason")}</div><div class="acl-acts">${this.btn(`changelease:${l.id}`, "fa_record_change", "primary")}</div>`, "fa_remeasure_rule") : "";
        const s = X.split(l), split = l.exempt === "none" ? `<p><strong>${this.withAmount("fa_within_year", s.current)}</strong> · ${this.withAmount("fa_after_year", s.nonCurrent)}</p>` : "";
        return `${split}${l.exempt === "none" ? this.section("fa_lease_schedule", rows.length ? this.table(["fa_col_month", "fa_col_opening", "fa_col_interest", "fa_col_payment", "fa_col_closing"], rows, [1, 2, 3, 4]) : this.none(), "fa_schedule_lease_rule") : `<p class="note">${faEsc(this.t("fa_exempt_rule"))}</p>`}${ch.length ? this.table(["fa_f_day", "wf_f_reason", "fa_col_term", "fa_f_payment", "fa_col_change"], ch, [3, 4]) : ""}${form}`;
    }
    leasesPage() {
        const X = this.X, b = this.c.books();
        if (!this.hasData())
            return this.empty("acc_leases");
        const list = X.leases.length ? this.table(["fa_col_lease", "fa_col_term", "fa_col_liability", "fa_col_rou", "wf_col_state", "of_col_action"], X.leases.map((l) => this.leaseRow(l)), [2, 3]) : this.none();
        const open = X.leases.find((l) => l.id === this.open);
        const first = X.leases.filter((l) => l.state !== "waiting").map((l) => l.start.slice(0, 7)).sort()[0];
        const month = X.lastRun() ? fxNextMonth(X.lastRun()) : first;
        const run = month ? (() => {
            const p = X.preview(month), over = fxMonthEnd(month) <= this.c.today;
            const lines = p.lines.length ? this.table(["fa_col_account", "acl_col_debit", "acl_col_credit"], p.lines.map(([a, d, c]) => [faEsc(`${a} · ${this.t(`of_acct_${a}`)}`), d ? this.m(d) : "", c ? this.m(c) : ""]), [1, 2]) : this.none();
            const act = this.preparer() ? (over ? this.btn(`run:${month}`, "fa_run", "primary", { month }) : this.why("fa_why_month_not_over")) : this.why("fa_why_accountant");
            return this.section("fa_next_run", `<p><strong>${faEsc(this.t("fa_run_month", { month }))}</strong></p>${lines}<div class="acl-acts">${act}</div>`, "fa_run_rule");
        })() : "";
        const runs = X.runs.slice().reverse().map((r) => [`<span dir="ltr">${faEsc(r.month)}</span>`, this.m(r.interest), this.m(r.payments + r.exempt), this.m(r.rou), faEsc(this.t(!r.journal ? "fa_nothing" : b.gl.posted(`lease:${r.month}`) ? "fa_in_books" : "fa_waiting_in_books"))]);
        const form = this.preparer() ? this.section("fa_new_lease", `<div class="acl-form">${this.field("faLc", "lc", "fa_col_code", "fa_hint_lease_code")}${this.field("faLl", "ll", "fa_f_lessor", "fa_hint_lessor")}${this.field("faLa", "la", "fa_f_leased", "fa_hint_leased")}${this.field("faLs", "ls", "fa_f_start", "of_hint_date", "numeric")}${this.field("faLm", "lm", "fa_f_months", "fa_hint_months", "numeric")}${this.field("faLp", "lp", "fa_f_payment", "fa_hint_payment", "decimal")}
      ${this.select("faLt", "lt", "fa_f_timing", FIXED.leases.timings.map((x) => [x, this.t(`fa_tm_${x}`)]))}${this.field("faLr", "lr", "fa_f_rate", "fa_hint_rate", "decimal")}${this.select("faLx", "lx", "fa_f_exempt", FIXED.leases.exemptions.map((x) => [x, this.t(`fa_ex_${x}`)]))}${this.field("faLo", "lo", "fa_f_extend", "fa_hint_months", "numeric")}${this.select("faLoc", "loc", "fa_f_certain", [["no", this.t("fa_no")], ["yes", this.t("fa_yes")]])}</div><div class="acl-acts">${this.btn("newlease", "fa_add_lease", "primary")}</div>`, "fa_term_rule") : "";
        return `${this.top("acc_leases")}${this.section("fa_leases", list, "fa_measure_rule")}${open ? this.leaseDetails(open) : ""}${run}${runs.length ? this.section("fa_runs", this.table(["fa_col_month", "fa_col_interest", "fa_col_payments", "fa_col_rou_charge", "wf_col_state"], runs, [1, 2, 3])) : ""}${this.waiting((p) => p.env?.src === "lease")}${form}`;
    }
    // doors
    projectPage() {
        const X = this.X;
        if (!X.cips.length)
            return this.empty("pj_capital");
        const rows = X.projectCopies().map((c) => [`<strong>${faEsc(c.name)}</strong><br><span class="note">${this.code(c.code)}</span>`, faEsc(c.project), this.m(c.costs), this.m(c.settled), this.m(c.left), faEsc(this.t(`fa_cip_${c.state}`))]);
        return `${this.top("pj_capital")}${this.section("fa_cips", this.table(["fa_col_project", "fa_col_project_ref", "fa_col_costs", "fa_col_settled", "fa_col_left", "wf_col_state"], rows, [2, 3, 4]))}`;
    }
    stockPage() {
        const X = this.X;
        if (!this.c.books().assets.length)
            return this.empty("st_assets");
        const rows = X.locationCopies(this.c.today).map((a) => [faEsc(a.location), `<strong>${faEsc(a.name)}</strong><br><span class="note">${this.code(a.code)}</span>`, faEsc(this.t(`acl_cond_${a.condition}`)), faEsc(a.custodian), `<span dir="ltr">${faEsc(a.counted)}</span>`, `<span dir="ltr">${faEsc(a.due)}</span>`]);
        return `${this.top("st_assets")}${this.section("fa_by_location", this.table(["fa_col_location", "fa_col_asset", "fa_col_condition", "fa_col_custodian", "fa_col_last_count", "fa_col_maint_due"], rows))}`;
    }
    // ---- the sample (labelled Sample) ------------------------------------------------------------------------------------------
    loadSample() {
        const X = this.X, b = this.c.books();
        if (X.leases.length || X.cips.length) {
            this.sampleOn = true;
            return;
        }
        const now = this.c.today.slice(0, 7), s = backMonths(now, 6), last = faPrevMonth(now), d1 = `${s}-01`;
        // the office lease and a short-term storage unit
        const l = X.addLease({ code: "L-1001", lessor: this.t("fa_sample_lessor"), asset: this.t("fa_sample_office"), location: this.t("fa_sample_place"), start: d1, months: 36, pay: 5_000_000, timing: "arrears", rateBp: 600, options: [{ kind: "extend", months: 24, certain: false }] }, "u-amina");
        if (l.ok && X.approveLease(l.id, "u-jean").ok) {
            const lj = X.lease(l.id).journal;
            if (lj)
                b.approvePending(lj, "u-jean");
        }
        const st = X.addLease({ code: "L-1002", lessor: this.t("fa_sample_lessor"), asset: this.t("fa_sample_storage"), start: d1, months: 6, pay: 200_000, timing: "arrears", rateBp: 0, exempt: "short_term" }, "u-amina");
        if (st.ok)
            X.approveLease(st.id, "u-jean");
        // the data centre built as a project and settled into four components
        const cip = X.openCip({ code: "CIP-100", name: this.t("fa_sample_dc"), project: "P-100", parent: "DC-1" }, "u-amina");
        const bill = (no, amount) => { const r = b.enterBill({ date: d1, supplier: this.t("fa_sample_builder"), number: no, account: FIXED.cip.account, net: amount, taxBp: 0, by: "u-amina" }); if (r.ok && b.approveBill(r.id, "u-owner").ok && cip.ok)
            X.takeBill(cip.id, r.id, "u-amina"); };
        bill("B-1001", 15_000_000);
        bill("B-1002", 6_000_000);
        if (cip.ok) {
            const ow = X.ownWork(cip.id, { date: fxMonthEnd(s), amount: 1_200_000, note: this.t("fa_sample_engineers") }, "u-amina");
            const op = b.pending.find((p) => p.env?.key === X.cip(cip.id).costs.find((k) => k.id === ow.id)?.key);
            if (op)
                b.approvePending(op.id, "u-jean");
            const use = `${fxNextMonth(s)}-01`, part = (code, name, cost, years) => ({ code, name, category: this.t("fa_sample_dc"), location: this.t("fa_sample_place"), useFrom: use, cost, residual: 0, years, method: "straight_line", rateBp: 0, custodian: this.t("of_sample_staff_1"), costCentre: "CC-100" });
            const r = X.settle(cip.id, [part("DC1-BLD", this.t("fa_sample_building"), 12_600_000, 30), part("DC1-COOL", this.t("fa_sample_cooling"), 3_300_000, 15), part("DC1-PWR", this.t("fa_sample_power"), 4_800_000, 10), part("DC1-RACK", this.t("fa_sample_racks"), 1_500_000, 5)], fxMonthEnd(s), "u-amina");
            if (r.ok)
                b.approvePending(X.cip(cip.id).settlements[0].pending, "u-jean");
        }
        b.buyAsset({ date: `${fxNextMonth(s)}-01`, code: "UPS-07", name: this.t("fa_sample_ups"), category: this.t("fa_sample_dc"), location: this.t("fa_sample_place"), cost: 200_000, residual: 0, years: 5, method: "straight_line", rateBp: 0, way: "bank", by: "u-amina" });
        // the lease months so far, each approved in LynkAcc
        for (let m = s; m <= last; m = fxNextMonth(m)) {
            const r = X.run(m, "u-amina");
            if (!r.ok)
                break;
            const run = X.runs[X.runs.length - 1];
            if (run.journal)
                b.approvePending(run.journal, "u-jean");
        }
        // depreciation to the end of last month, approved
        if (b.prepareAdjustment("depreciation", { date: fxMonthEnd(last), amount: 0, by: "u-amina" }).ok)
            b.approvePending(b.pending[b.pending.length - 1].id, "u-jean");
        const ids = b.assets.filter((a) => a.parent === "DC-1").map((a) => a.id);
        X.addPolicy({ insurer: this.t("fa_sample_insurer"), number: "POL-100", from: d1, to: `${Number(d1.slice(0, 4)) + 1}${d1.slice(4)}`, sum: 21_000_000, assets: ids }, "u-kofi");
        const cool = b.assets.find((a) => a.code === "DC1-COOL");
        if (cool)
            X.linkMaintenance(cool.id, { date: `${last}-10`, kind: "service", ref: "WO-0042", cost: 85_000, next: this.c.today, note: this.t("fa_sample_service") }, "u-kofi");
        const cnt = X.startCount(this.t("fa_sample_place"), fxMonthEnd(last), "u-kofi");
        if (cnt.ok) {
            for (const a of b.assets.filter((x) => !x.disposed))
                X.countLine(cnt.id, a.id, a.code === "UPS-07" ? { result: "missing", evidence: "", note: this.t("fa_sample_missing") } : { result: "found", evidence: `FILE-${a.code}`, note: "" }, "u-kofi");
            if (X.finishCount(cnt.id, "u-kofi").ok)
                X.approveCount(cnt.id, "u-jean");
        }
        this.who = "u-amina";
        this.sampleOn = true;
    }
    // ---- buttons and typing -----------------------------------------------------------------------------------------------------
    jump = null;
    takeJump() { const j = this.jump; this.jump = null; return j; }
    amt(key) { const v = parseAmount((this.f[key] ?? "").trim(), 2); return v === null ? Number.NaN : v; }
    bp(key) { const v = parseAmount((this.f[key] ?? "").trim(), 2); return v === null ? Number.NaN : v; }
    act(a) {
        if (!a.startsWith("of:fa:"))
            return false;
        const parts = a.split(":"), k = parts[2] ?? "", v = parts[3] ?? "", X = this.X, b = this.c.books(), who = this.who, f = this.f;
        if (k !== "grid")
            this.note = null;
        if (k === "sample")
            this.loadSample();
        else if (k === "go")
            this.jump = v;
        else if (k === "grid") {
            const n = this.settleGrid().act(parts.slice(4).join(":"));
            if (n > 0)
                this.note = { ok: true, text: this.t("of_grid_added", { n }) };
        }
        else if (k === "open")
            this.open = this.open === v ? "" : v;
        else if (k === "books") {
            const r = b.approvePending(parts.slice(3).join(":"), who);
            this.said({ ok: r.ok, why: r.why }, "fa_ok_in_books");
        }
        else if (k === "newcip") {
            if (this.said(X.openCip({ code: f["cc"] ?? "", name: f["cn"] ?? "", project: f["cp"] ?? "", parent: f["cg"] ?? "" }, who), "fa_ok_cip")) {
                this.open = X.cips[X.cips.length - 1].id;
                for (const q of ["cc", "cn", "cp", "cg"])
                    f[q] = "";
            }
        }
        else if (k === "take")
            this.said(X.takeBill(v, f["bill"] ?? b.bills.find((x) => x.account === FIXED.cip.account)?.id ?? "", who), "fa_ok_taken");
        else if (k === "own") {
            if (this.said(X.ownWork(v, { date: (f["owd"] ?? "").trim(), amount: this.amt("owa"), note: f["own"] ?? "" }, who), "fa_ok_own_work"))
                for (const q of ["owd", "owa", "own"])
                    f[q] = "";
        }
        else if (k === "settle") {
            const rows = this.settleGrid().filled(), probs = [];
            const ready = rows.map((r) => {
                const cost = parseAmount((r["cost"] ?? "").trim(), 2), years = Number((r["years"] ?? "").trim());
                probs.push(cost === null ? "fa_why_amount" : Number.isInteger(years) && years > 0 ? null : "acl_why_years");
                return { code: r["code"] ?? "", name: r["name"] ?? "", location: f["stl"] ?? "", useFrom: (f["stu"] ?? "").trim(), cost: cost ?? -1, residual: 0, years, method: r["method"] ?? "straight_line", rateBp: r["method"] === "reducing_balance" ? 2000 : 0 };
            });
            this.sp = probs;
            const r = probs.find(Boolean) ? { ok: false, why: probs.find(Boolean) } : X.settle(v, ready, (f["std"] ?? "").trim(), who);
            if (this.said(r, "fa_ok_settled")) {
                this.sg.reset(0);
                this.sp = [];
            }
        }
        else if (k === "gimp")
            this.said(X.impairGroup(f["gi"] ?? X.groups()[0] ?? "", { date: (f["gid"] ?? "").trim(), recoverable: this.amt("gir"), basis: f["gib"] ?? FB_BASES[0], note: f["gin"] ?? "" }, who), "fa_ok_impair");
        else if (k === "move") {
            if (this.said(X.move(v, { date: (f["mvd"] ?? "").trim(), ...((f["mvl"] ?? "").trim() ? { location: f["mvl"] } : {}), ...((f["mvc"] ?? "").trim() ? { custodian: f["mvc"] } : {}), ...((f["mvk"] ?? "").trim() ? { costCentre: f["mvk"] } : {}) }, who), "fa_ok_moved"))
                for (const q of ["mvd", "mvl", "mvc", "mvk"])
                    f[q] = "";
        }
        else if (k === "reval") {
            const r = this.preparer() ? b.prepareAssetRevaluation(v, { date: (f["rvd"] ?? "").trim(), fair: this.amt("rvf"), basis: f["rvb"] ?? FB_BASES[0], note: f["rvn"] ?? "", by: who }) : { ok: false, why: "fa_why_role" };
            this.said(r, "fa_ok_revalue");
        }
        else if (k === "method") {
            const a = b.assets.find((x) => x.id === v), method = f["mem"] ?? "straight_line";
            const r = !a || !this.preparer() ? { ok: false, why: "fa_why_role" } : b.prepareReview(v, { date: (f["med"] ?? "").trim(), years: (f["mey"] ?? "").trim() ? Number(f["mey"]) : a.years, residual: a.residual, reason: f["mew"] ?? "", by: who, method, rateBp: method === "reducing_balance" ? this.bp("mer") : 0 });
            this.said(r, "fa_ok_method");
        }
        else if (k === "count") {
            const r = X.startCount(f["ctl"] ?? "", (f["ctd"] ?? "").trim(), who);
            if (this.said(r, "fa_ok_count"))
                this.open = r.id;
        }
        else if (k === "line") {
            const asset = parts[4] ?? "";
            this.said(X.countLine(v, asset, { result: (f[`res:${asset}`] ?? "found"), evidence: f[`ev:${asset}`] ?? "", note: f[`nt:${asset}`] ?? "", found: f[`wh:${asset}`] ?? "" }, who), "fa_ok_line");
        }
        else if (k === "finish")
            this.said(X.finishCount(v, who), "fa_ok_counted");
        else if (k === "approvecount")
            this.said(X.approveCount(v, who), "fa_ok_count_approved");
        else if (k === "writeoff")
            this.said(this.preparer() ? b.prepareDisposal(v, { date: this.c.today, proceeds: 0, way: "bank", by: who }) : { ok: false, why: "fa_why_role" }, "fa_ok_write_off");
        else if (k === "policy") {
            if (this.said(X.addPolicy({ insurer: f["pi"] ?? "", number: f["pn"] ?? "", from: (f["pf"] ?? "").trim(), to: (f["pt"] ?? "").trim(), sum: this.amt("ps"), assets: (f["pa"] ?? "").split(",").map((x) => x.trim()).filter(Boolean) }, who), "fa_ok_policy"))
                for (const q of ["pi", "pn", "pf", "pt", "ps", "pa"])
                    f[q] = "";
        }
        else if (k === "maint") {
            if (this.said(X.linkMaintenance(f["ma"] ?? b.assets[0]?.id ?? "", { date: (f["md"] ?? "").trim(), kind: (f["mk"] ?? "service"), ref: f["mr"] ?? "", cost: (f["mc"] ?? "").trim() ? this.amt("mc") : 0, next: (f["mn"] ?? "").trim(), note: "" }, who), "fa_ok_maint"))
                for (const q of ["md", "mr", "mc", "mn"])
                    f[q] = "";
        }
        else if (k === "newlease") {
            const ext = Number((f["lo"] ?? "").trim() || "0");
            const r = X.addLease({ code: f["lc"] ?? "", lessor: f["ll"] ?? "", asset: f["la"] ?? "", start: (f["ls"] ?? "").trim(), months: Number((f["lm"] ?? "").trim()), pay: this.amt("lp"), timing: (f["lt"] ?? "arrears"), rateBp: (f["lx"] ?? "none") === "none" ? this.bp("lr") : 0, exempt: (f["lx"] ?? "none"), options: ext ? [{ kind: "extend", months: ext, certain: f["loc"] === "yes" }] : [] }, who);
            if (this.said(r, "fa_ok_lease")) {
                this.open = r.id;
                for (const q of ["lc", "ll", "la", "ls", "lm", "lp", "lr", "lo"])
                    f[q] = "";
            }
        }
        else if (k === "approvelease")
            this.said(X.approveLease(v, who), "fa_ok_lease_approved");
        else if (k === "run")
            this.said(X.run(v, who), "fa_ok_run", { month: v });
        else if (k === "changelease") {
            if (this.said(X.changeLease(v, { day: (f["lcd"] ?? "").trim(), months: Number((f["lcm"] ?? "").trim()), pay: this.amt("lcp"), rateBp: this.bp("lcr"), reason: f["lcw"] ?? "" }, who), "fa_ok_change"))
                for (const q of ["lcd", "lcm", "lcp", "lcr", "lcw"])
                    f[q] = "";
        }
        else if (k === "approvechange")
            this.said(X.approveChange(v, who), "fa_ok_change_approved");
        return true;
    }
    input(key, value) {
        if (!key.startsWith("of:fa:"))
            return false;
        const rest = key.slice(6);
        if (rest === "who") {
            this.who = value;
            this.note = null;
        }
        else if (rest.startsWith("f:"))
            this.f[rest.slice(2)] = value;
        else if (rest.startsWith("grid:")) {
            const [, , ...more] = rest.split(":");
            this.settleGrid().input(more.join(":"), value);
        }
        return true;
    }
}
const FB_BASES = ACC_IMPAIR_BASES;
