/** Staff expenses on screen (enterprise step 5c; catalog/expenses.v1.json; Johnny's ERP-12): claims with receipts typed or pasted
 *  several at once, mileage and per diem worked out by the organisation's own policy, company card lines matched to claims or marked
 *  personal, the manager's and finance's steps (never the claimant's), possible duplicates held until finance releases them, one
 *  journal per claim sent to LynkAcc, repayment through the payment partner, and spend by category, project, customer and cost
 *  centre. Pages are drawn only here from LynkAcc's expense engine (ts/src/explive.ts): in LynkAcc, in LynkHR (My expenses), in
 *  LynkProj (project expenses) and in LynkCRM (customer expenses and recharges, frozen copies). Words live in web/office (prefix
 *  ex_). The host binds data-act (of:ex:...) and data-in (of:ex:...). */
import { LiveExpenses, ExpList } from "./explive.js";
import { EXPENSES } from "./expenses.generated.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { dayNumber, fromDayNumber } from "./books.js";
/** The pages: LynkAcc's five, and the three doors (LynkHR, LynkProj, LynkCRM). */
export const EXP_PAGES = ["exp_claims", "exp_approvals", "exp_cards", "exp_policy", "exp_spend", "hr_expenses", "pj_expenses", "crm_expenses"];
const exEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const EXV = EXPENSES;
/** The sample organisation's people (labelled Sample): the owner, a finance controller and two staff. */
const EX_PEOPLE = [
    { id: "u-owner", role: "owner", name: "of_role_owner", manager: null, cc: "CC-OPS" },
    { id: "u-jean", role: "finance", name: "of_sample_staff_2", manager: "u-owner", cc: "CC-OPS" },
    { id: "u-amina", role: "staff", name: "of_sample_staff_1", manager: "u-jean", cc: "CC-SAL" },
    { id: "u-eric", role: "staff", name: "wk_sample_staff_2", manager: "u-jean", cc: "CC-SAL" },
];
/** A claim's state as one of the five user states. */
const EX_CHIP = { draft: "queued", submitted: "sent", returned: "failed", approved: "accepted", posted: "accepted", paid: "confirmed" };
export class ExpView {
    c;
    who = "u-amina";
    note = null;
    sampleOn = false;
    open = "";
    claimOpen = "";
    f = {};
    rp = [];
    cp = [];
    rg = new DataGrid("exr", [], 0);
    cg = new DataGrid("exc", [], 0);
    lg = new DataGrid("exl", [], 0);
    mg = new DataGrid("exm", [], 0);
    dg = new DataGrid("exd", [], 0);
    boundTo = null;
    E;
    constructor(c) {
        this.c = c;
    }
    t = (k, v) => this.c.t(k, v);
    m = (n) => exEsc(this.c.money(n));
    /** The engine follows LynkAcc's books: a new set of books (the sample) starts it again. */
    get X() {
        const b = this.c.books();
        if (b !== this.boundTo || !this.E) {
            this.boundTo = b;
            const list = new ExpList();
            list.list = EX_PEOPLE.map((p) => ({ id: p.id, name: p.name, manager: p.manager, cc: p.cc, payroll: p.role !== "owner" }));
            this.E = new LiveExpenses(list, () => this.c.today);
            this.E.users = EX_PEOPLE.filter((p) => p.role !== "staff").map((p) => ({ id: p.id, role: p.role }));
        }
        return this.E;
    }
    role(id) { return EX_PEOPLE.find((p) => p.id === id)?.role ?? "staff"; }
    finance(id = this.who) { return EXV.approvals.finance_roles.includes(this.role(id)); }
    nameOf(id) { const p = EX_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : id; }
    title(page) { return this.t(`ex_page_${page}`); }
    // ---- parts -----------------------------------------------------------------------------------------------------------------
    top(page, rule) {
        const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
        const who = `<label class="of-field acl-who" for="exWho"><span>${exEsc(this.t("acl_working_as"))}</span><select id="exWho" data-in="of:ex:who">${EX_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${exEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`ex_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
        return `<h1>${exEsc(this.title(page))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${exEsc(this.t("ex_sample_on"))}</span></p>` : ""}<div class="acl-form">${who}</div>${n}<p class="note">${exEsc(this.t(`ex_rule_${page}`))}</p>${rule ? `<p class="note">${exEsc(this.t(rule))}</p>` : ""}`;
    }
    btn(act, word, cls = "secondary", vars) { return `<button class="${cls}" data-act="of:ex:${exEsc(act)}">${exEsc(this.t(word, vars))}</button>`; }
    field(id, key, label, hint, mode = "text") {
        return `<label class="of-field" for="${id}"><span>${exEsc(this.t(label))}</span><input id="${id}" data-in="of:ex:f:${key}" inputmode="${mode}" autocomplete="off" value="${exEsc(this.f[key] ?? "")}" placeholder="${exEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
    }
    select(id, key, label, opts) {
        const v = this.f[key] ?? opts[0]?.[0] ?? "";
        return `<label class="of-field" for="${id}"><span>${exEsc(this.t(label))}</span><select id="${id}" data-in="of:ex:f:${key}">${opts.map(([a, b]) => `<option value="${exEsc(a)}"${a === v ? " selected" : ""}>${exEsc(b)}</option>`).join("")}</select></label>`;
    }
    table(head, rows, num = []) {
        const h = head.map((x) => this.t(x));
        return `<div class="dg-wrap"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${exEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${exEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    acts(list) { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
    why(word) { return `<span class="of-why">${exEsc(this.t(word))}</span>`; }
    section(title, body, rule) { return `<section class="of-form"><h2>${exEsc(this.t(title))}</h2>${rule ? `<p class="note">${exEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
    none() { return `<p class="note">${exEsc(this.t("ex_none"))}</p>`; }
    said(r, okWord, vars = {}) { this.note = r.ok ? { ok: true, text: this.t(r.held ? "ex_ok_held" : okWord, vars) } : { ok: false, text: this.t(r.why ?? "wf_why_state") }; return r.ok; }
    cat(c) { return exEsc(this.t(`ex_cat_${c}`)); }
    chip(c) { return c.state === "submitted" ? this.c.chip("sent") : `${this.c.chip(EX_CHIP[c.state] ?? "queued")} ${exEsc(this.t(`ex_st_${c.state}`))}`; } // the chip already says Sent
    policy() { return this.X.policyOn(this.c.today); }
    noPolicy(page) {
        return `${this.top(page, "")}<div class="of-empty"><p>${exEsc(this.t("ex_no_policy"))}</p><p class="note">${exEsc(this.t("ex_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}${this.finance() ? this.btn("go:exp_policy", "ex_page_exp_policy") : ""}</div></div>`;
    }
    split(l) {
        return l.parts.map((p) => [p.project, p.customer].filter(Boolean).join(" · ") ? `${exEsc([p.project, p.customer].filter(Boolean).join(" · "))} ${exEsc(`${p.bp / 100}%`)}${p.recharge ? ` · ${exEsc(this.t("ex_recharge"))}` : ""}` : exEsc(this.t("ex_no_split"))).join("<br>");
    }
    detail(l) {
        if (l.kind === "mileage")
            return exEsc(this.t("ex_detail_mileage", { km: (l.metres / 1000).toFixed(3).replace(/\.?0+$/, ""), vehicle: this.t(`ex_vh_${l.vehicle}`) }));
        if (l.kind === "per_diem" && l.days)
            return exEsc(this.t("ex_detail_per_diem", { dest: l.dest, from: l.days.from, to: l.days.to }));
        const orig = l.original ? ` · ${exEsc(`${l.original.currency} ${(l.original.amount / 100).toFixed(2)}`)}` : "";
        return `${exEsc(l.merchant)}${orig}${l.card ? ` · ${exEsc(this.t("ex_on_card"))}` : ""}`;
    }
    flags(l) {
        const out = l.flags.map((f) => exEsc(this.t(`ex_flag_${f}`)));
        if (l.held)
            out.push(exEsc(this.t("ex_held")));
        if (l.release)
            out.push(exEsc(this.t("ex_released", { why: l.release.reason })));
        return out.join("<br>") || "";
    }
    lineRows(c, editable) {
        return c.lines.map((l) => [`<span class="of-nowrap" dir="ltr">${exEsc(l.day)}</span>`, `${this.cat(l.category)}<br><span class="note">${exEsc(this.t(`ex_kind_${l.kind}`))}</span>`, this.detail(l), this.m(l.amount), this.split(l), this.flags(l),
            editable ? this.acts([this.btn(`rmline:${c.id}:${l.id}`, "ex_remove", "link")]) : ""]);
    }
    projects() { return [["", this.t("ex_no_project")], ...this.X.projects.map((p) => [p.code, `${p.code} · ${p.name}`])]; }
    customers() { return [["", this.t("ex_no_customer")], ...this.X.customers.map((p) => [p.code, `${p.code} · ${p.name}`])]; }
    // ---- grids: receipts typed or pasted several at once, card lines from a statement, and the policy's tables -------------------
    receiptGrid() {
        const cats = EXV.kind_categories.receipt.map((c) => [c, this.t(`ex_cat_${c}`)]);
        const cols = [{ key: "day", label: "wf_f_day", kind: "date", hint: "of_hint_date" }, { key: "cat", label: "ex_f_category", kind: "choice", options: cats },
            { key: "merchant", label: "ex_f_merchant", kind: "text", hint: "ex_hint_merchant" }, { key: "amount", label: "py_col_amount", kind: "amount", hint: "ex_hint_amount" },
            { key: "tax", label: "py_col_tax", kind: "amount", hint: "ex_hint_tax" }, { key: "rno", label: "ex_f_receipt_no", kind: "text", hint: "ex_hint_receipt_no" },
            { key: "cur", label: "py_f_currency", kind: "text", hint: "ex_hint_currency" }, { key: "rate", label: "ex_f_rate", kind: "amount", hint: "ex_hint_rate" },
            { key: "lost", label: "ex_f_lost", kind: "text", hint: "ex_hint_lost" },
            { key: "project", label: "py_f_project", kind: "choice", options: this.projects() }, { key: "customer", label: "ex_f_customer", kind: "choice", options: this.customers() },
            { key: "recharge", label: "ex_recharge", kind: "choice", options: [["no", this.t("wf_no")], ["yes", this.t("wf_yes")]] }];
        const g = new DataGrid("exr", cols, 0, { cat: "meals", recharge: "no" });
        g.rows = this.rg.rows.length ? this.rg.rows : [{ day: "", cat: "meals", merchant: "", amount: "", tax: "", rno: "", cur: "", rate: "", lost: "", project: "", customer: "", recharge: "no" }];
        this.rg = g;
        return g;
    }
    cardGrid() {
        const cols = [{ key: "card", label: "ex_f_card", kind: "choice", options: this.X.cards.map((c) => [c.id, `${c.label} · ${this.nameOf(c.holder)}`]) }, { key: "ref", label: "ex_f_line_ref", kind: "text", hint: "ex_hint_line_ref" },
            { key: "day", label: "wf_f_day", kind: "date", hint: "of_hint_date" }, { key: "merchant", label: "ex_f_merchant", kind: "text", hint: "ex_hint_merchant" }, { key: "amount", label: "py_col_amount", kind: "amount", hint: "ex_hint_amount" }];
        const first = this.X.cards[0]?.id ?? "";
        const g = new DataGrid("exc", cols, 0, { card: first });
        g.rows = this.cg.rows.length ? this.cg.rows : [{ card: first, ref: "", day: "", merchant: "", amount: "" }];
        this.cg = g;
        return g;
    }
    limitGrid() {
        const cats = Object.keys(EXV.categories).filter((c) => c !== "mileage" && c !== "per_diem").map((c) => [c, this.t(`ex_cat_${c}`)]);
        const g = new DataGrid("exl", [{ key: "cat", label: "ex_f_category", kind: "choice", options: cats }, { key: "amount", label: "ex_f_limit", kind: "amount", hint: "ex_hint_limit" }], 0, { cat: "meals" });
        g.rows = this.lg.rows.length ? this.lg.rows : [{ cat: "meals", amount: "" }];
        this.lg = g;
        return g;
    }
    mileGrid() {
        const vs = EXV.vehicles.map((v) => [v, this.t(`ex_vh_${v}`)]);
        const g = new DataGrid("exm", [{ key: "vehicle", label: "ex_f_vehicle", kind: "choice", options: vs }, { key: "rate", label: "ex_f_per_km", kind: "amount", hint: "ex_hint_per_km" }], 0, { vehicle: "car" });
        g.rows = this.mg.rows.length ? this.mg.rows : [{ vehicle: "car", rate: "" }];
        this.mg = g;
        return g;
    }
    diemGrid() {
        const g = new DataGrid("exd", [{ key: "dest", label: "ex_f_destination", kind: "text", hint: "ex_hint_destination" }, { key: "rate", label: "ex_f_daily", kind: "amount", hint: "ex_hint_daily" }], 0);
        g.rows = this.dg.rows.length ? this.dg.rows : [{ dest: "", rate: "" }];
        this.dg = g;
        return g;
    }
    // ---- pages -------------------------------------------------------------------------------------------------------------------
    draw(page) {
        switch (page) {
            case "exp_claims":
            case "hr_expenses": return this.claimsPage(page);
            case "exp_approvals": return this.approvalsPage();
            case "exp_cards": return this.cardsPage();
            case "exp_policy": return this.policyPage();
            case "exp_spend": return this.spendPage();
            case "pj_expenses": return this.projectPage();
            case "crm_expenses": return this.customerPage();
            default: return "";
        }
    }
    claimsPage(page) {
        const X = this.X;
        if (!this.policy())
            return this.noPolicy(page);
        const mine = X.claims.filter((c) => c.person === this.who || c.preparedBy === this.who).slice().reverse();
        const open = this.claimOpen ? X.claim(this.claimOpen) : undefined;
        const list = mine.length ? this.table(["ex_col_claim", "wf_col_state", "py_col_amount", "ex_col_owed", "of_col_action"], mine.map((c) => [
            `<strong>${exEsc(c.id)}</strong><br><span class="note">${exEsc(c.title)}</span>${c.returned ? `<br><span class="note">${exEsc(this.t("ex_returned_why", { why: c.returned }))}</span>` : ""}`, this.chip(c), this.m(X.total(c)), this.m(X.owed(c)),
            this.acts([this.btn(`open:${c.id}`, c.id === this.claimOpen ? "wf_hide" : "ex_open")])
        ]), [2, 3]) : this.none();
        const create = this.section("ex_new_claim", `<div class="acl-form">${this.field("exTitle", "title", "ex_f_title", "ex_hint_title")}</div><div class="acl-acts">${this.btn("new", "ex_new_claim", "primary")}</div>`);
        return `${this.top(page, "")}${open ? this.claimDetail(open) : ""}${create}${this.section("ex_my_claims", list)}`;
    }
    claimDetail(c) {
        const X = this.X, edit = (c.state === "draft" || c.state === "returned") && (c.person === this.who || c.preparedBy === this.who);
        const lines = c.lines.length ? this.table(["wf_f_day", "ex_f_category", "ex_col_detail", "py_col_amount", "ex_col_split", "ex_col_checks", "of_col_action"], this.lineRows(c, edit), [3]) : this.none();
        const fw = X.financeWhy(c);
        const sum = `<p class="note">${exEsc(this.t("ex_claim_sum", { total: this.c.money(X.total(c)), owed: this.c.money(X.owed(c)) }))}${fw.length ? `<br>${exEsc(this.t("ex_needs_finance", { why: fw.map((f) => this.t(`ex_flag_${f}`)).join(", ") }))}` : ""}</p>`;
        if (!edit)
            return this.section("ex_claim_title", `<p><strong>${exEsc(c.id)}</strong> · ${exEsc(c.title)} · ${this.chip(c)}</p>${lines}${sum}${this.steps(c)}`);
        const cards = X.cardLines.filter((l) => l.holder === c.person && !l.matched && !l.personal);
        const vehicles = Object.keys(this.policy()?.mileage ?? {}).map((v) => [v, this.t(`ex_vh_${v}`)]);
        const dests = Object.keys(this.policy()?.perDiem ?? {}).map((d) => [d, d]);
        const meals = EXV.meals.map((m) => [m, this.t(`ex_meal_${m}`)]);
        const receipts = this.section("ex_add_receipts", `${this.receiptGrid().html(this.c.t, exEsc, "of:ex:grid:r", this.rp)}<div class="acl-acts">${this.btn("addreceipts", "ex_add_lines", "primary")}</div>`, "ex_receipts_rule");
        const mileage = this.section("ex_add_mileage", `<div class="acl-form">${this.field("exMDay", "mday", "wf_f_day", "of_hint_date", "numeric")}${this.field("exKm", "km", "ex_f_km", "ex_hint_km", "decimal")}${this.select("exVh", "mvh", "ex_f_vehicle", vehicles)}${this.select("exMPj", "mpj", "py_f_project", this.projects())}${this.select("exMCu", "mcu", "ex_f_customer", this.customers())}</div><div class="acl-acts">${this.btn("addmileage", "ex_add_line", "primary")}</div>`);
        const diem = this.section("ex_add_per_diem", `<div class="acl-form">${this.select("exDst", "dest", "ex_f_destination", dests)}${this.field("exDFrom", "dfrom", "wf_f_from", "of_hint_date", "numeric")}${this.field("exDTo", "dto", "wf_f_to", "of_hint_date", "numeric")}${this.field("exMealDay", "mealday", "ex_f_meal_day", "of_hint_date", "numeric")}${this.select("exMeal", "meal", "ex_f_meal", [["", this.t("ex_no_meal")], ...meals])}${this.select("exDPj", "dpj", "py_f_project", this.projects())}</div><div class="acl-acts">${this.btn("adddiem", "ex_add_line", "primary")}</div>`, "ex_diem_rule");
        const card = cards.length ? this.section("ex_add_card", this.table(["wf_f_day", "ex_f_merchant", "py_col_amount", "ex_f_category", "of_col_action"], cards.map((l) => [`<span dir="ltr">${exEsc(l.day)}</span>`, exEsc(l.merchant), this.m(l.amount),
            `<select data-in="of:ex:f:cardcat:${exEsc(l.id)}" aria-label="${exEsc(this.t("ex_f_category"))}">${EXV.kind_categories.card.map((k) => `<option value="${k}"${(this.f[`cardcat:${l.id}`] ?? "taxi") === k ? " selected" : ""}>${this.cat(k)}</option>`).join("")}</select>`,
            this.acts([this.btn(`addcard:${c.id}:${l.id}`, "ex_match", "primary"), this.btn(`personal:${l.id}`, "ex_personal", "link")])]), [2]), "ex_card_rule") : "";
        return this.section("ex_claim_title", `<p><strong>${exEsc(c.id)}</strong> · ${exEsc(c.title)} · ${this.chip(c)}</p>${lines}${sum}<div class="acl-acts">${this.btn(`submit:${c.id}`, "ex_send", "primary")}</div>`) + receipts + mileage + diem + card;
    }
    steps(c) {
        if (!c.steps.length)
            return "";
        return `<p class="note">${c.steps.map((s) => exEsc(this.t(`ex_step_${s.step}`, { who: this.nameOf(s.by) }))).join("<br>")}</p>`;
    }
    approvalsPage() {
        const X = this.X;
        if (!this.policy())
            return this.noPolicy("exp_approvals");
        const waiting = X.claims.filter((c) => c.state === "submitted" && !(c.person === this.who || c.preparedBy === this.who));
        const rows = waiting.map((c) => {
            const may = X.mayApprove(c.id, this.who), fw = X.financeWhy(c);
            const a = may.step ? [this.btn(`approve:${c.id}`, may.step === "manager" ? "ex_approve_manager" : "ex_approve_finance", "primary"), this.btn(`retopen:${c.id}`, "ex_return", "link")] : [this.why(may.why ?? "wf_why_state")];
            return [`<strong>${exEsc(c.id)}</strong><br>${exEsc(this.nameOf(c.person))} · ${exEsc(c.title)}`, this.m(X.total(c)), exEsc(fw.map((f) => this.t(`ex_flag_${f}`)).join(", ") || this.t("ex_manager_only")), this.steps(c) || exEsc(this.t("ex_no_steps")), this.acts(a)];
        });
        const ret = this.open.startsWith("ret:") ? this.section("ex_return", `<div class="acl-form">${this.field("exRetWhy", "retwhy", "wf_f_reason", "ex_hint_return")}</div><div class="acl-acts">${this.btn(`doreturn:${this.open.slice(4)}`, "ex_return", "primary")}${this.btn("close", "crl_cancel")}</div>`) : "";
        const held = X.heldLines();
        const heldRows = held.map(({ claim, line }) => {
            const other = X.claims.flatMap((c) => c.lines.map((l) => ({ c, l }))).find((x) => x.l.id === line.dupOf);
            return [`<strong>${exEsc(claim.id)}</strong> · ${exEsc(this.nameOf(claim.person))}`, this.detail(line), this.m(line.amount), exEsc(other ? this.t("ex_like", { claim: other.c.id, day: other.l.day }) : ""),
                this.finance() && claim.person !== this.who ? `<div class="acl-form">${this.field(`exRel${line.id}`, `rel:${line.id}`, "wf_f_reason", "ex_hint_release")}</div>${this.acts([this.btn(`release:${claim.id}:${line.id}`, "ex_release")])}` : this.why("ex_why_finance_releases")];
        });
        return `${this.top("exp_approvals", "")}${ret}${this.section("ex_waiting", rows.length ? this.table(["ex_col_claim", "py_col_amount", "ex_col_needs", "ex_col_steps", "of_col_action"], rows, [1]) : this.none())}${this.section("ex_held_title", heldRows.length ? this.table(["ex_col_claim", "ex_col_detail", "py_col_amount", "ex_col_like", "of_col_action"], heldRows, [2]) : this.none(), "ex_held_rule")}`;
    }
    cardsPage() {
        const X = this.X;
        if (!this.policy())
            return this.noPolicy("exp_cards");
        const cards = X.cards.length ? this.table(["ex_f_card", "ex_col_holder"], X.cards.map((c) => [exEsc(c.label), exEsc(this.nameOf(c.holder))])) : this.none();
        const add = this.finance() ? `<div class="acl-form">${this.select("exCardHolder", "cholder", "ex_col_holder", EX_PEOPLE.map((p) => [p.id, this.t(p.name)]))}${this.field("exCardLabel", "clabel", "ex_f_card_label", "ex_hint_card_label")}</div><div class="acl-acts">${this.btn("newcard", "ex_add_card_btn", "primary")}</div>` : this.why("ex_why_finance_cards");
        const lines = X.cardLines.slice().reverse(), late = new Set(X.unexplained().map((l) => l.id));
        const rows = lines.map((l) => {
            const state = l.matched ? this.t("ex_cl_matched") : l.personal ? (l.repaid ? this.t("ex_cl_paid_back") : l.personalJournal ? this.t("ex_cl_owed_back") : this.t("ex_cl_personal")) : late.has(l.id) ? this.t("ex_cl_late") : this.t("ex_cl_open");
            const a = [];
            if (!l.matched && !l.personal && (l.holder === this.who || this.finance()))
                a.push(this.btn(`personal:${l.id}`, "ex_personal", "link"));
            if (l.personal && !l.personalJournal && this.finance() && l.holder !== this.who)
                a.push(this.btn(`sendpersonal:${l.id}`, "ex_send_books"));
            return [`<span dir="ltr">${exEsc(l.day)}</span>`, `${exEsc(l.merchant)}<br><span class="note">${exEsc(this.nameOf(l.holder))} · ${exEsc(this.t(`ex_src_${l.source}`))}</span>`, this.m(l.amount), exEsc(state), this.acts(a)];
        });
        const paste = this.finance() && X.cards.length ? this.section("ex_card_lines_in", `${this.cardGrid().html(this.c.t, exEsc, "of:ex:grid:c", this.cp)}<div class="acl-acts">${this.btn("addcardlines", "ex_add_lines", "primary")}</div>`, "ex_card_in_rule") : "";
        return `${this.top("exp_cards", "")}${this.section("ex_cards", cards + add)}${paste}${this.section("ex_card_lines", rows.length ? this.table(["wf_f_day", "ex_f_merchant", "py_col_amount", "wf_col_state", "of_col_action"], rows, [2]) : this.none(), "ex_card_rule")}`;
    }
    policyPage() {
        const X = this.X, p = this.policy();
        const now = p ? this.table(["ex_col_what", "ex_col_value"], [
            [exEsc(this.t("wf_f_from")), `<span dir="ltr">${exEsc(p.from)}</span>`], [exEsc(this.t("py_f_currency")), exEsc(p.currency)], [exEsc(this.t("ex_f_receipt_over")), this.m(p.receiptOver)], [exEsc(this.t("ex_f_finance_over")), this.m(p.financeOver)],
            [exEsc(this.t("ex_f_late_days")), exEsc(String(p.lateDays))], [exEsc(this.t("ex_f_travel_day")), exEsc(`${p.travelDayBp / 100}%`)],
            ...EXV.meals.map((ml) => [exEsc(this.t("ex_meal_off", { meal: this.t(`ex_meal_${ml}`) })), exEsc(`${p.mealBp[ml] / 100}%`)]),
            ...Object.entries(p.limits).map(([k, v]) => [exEsc(this.t("ex_limit_of", { cat: this.t(`ex_cat_${k}`) })), this.m(v)]),
            ...Object.entries(p.mileage).map(([k, v]) => [exEsc(this.t("ex_rate_of", { vehicle: this.t(`ex_vh_${k}`) })), this.m(v)]),
            ...Object.entries(p.perDiem).map(([k, v]) => [exEsc(this.t("ex_diem_of", { dest: k })), this.m(v)]),
        ]) : `<div class="of-empty"><p>${exEsc(this.t("ex_no_policy"))}</p><p class="note">${exEsc(this.t("ex_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>`;
        const form = this.finance() ? this.section("ex_set_policy", `<div class="acl-form">${this.field("exPFrom", "pfrom", "wf_f_from", "of_hint_date", "numeric")}${this.field("exPCur", "pcur", "py_f_currency", "py_hint_currency")}${this.field("exPRec", "prec", "ex_f_receipt_over", "ex_hint_receipt_over", "decimal")}${this.field("exPFin", "pfin", "ex_f_finance_over", "ex_hint_finance_over", "decimal")}${this.field("exPLate", "plate", "ex_f_late_days", "ex_hint_late_days", "numeric")}${this.field("exPTd", "ptd", "ex_f_travel_day", "ex_hint_travel_day", "decimal")}${EXV.meals.map((ml) => this.field(`exPM${ml}`, `pm:${ml}`, `ex_f_meal_${ml}`, "ex_hint_meal_pct", "decimal")).join("")}</div>
      <h3>${exEsc(this.t("ex_limits"))}</h3>${this.limitGrid().html(this.c.t, exEsc, "of:ex:grid:l")}<h3>${exEsc(this.t("ex_mileage_rates"))}</h3>${this.mileGrid().html(this.c.t, exEsc, "of:ex:grid:m")}<h3>${exEsc(this.t("ex_diem_rates"))}</h3>${this.diemGrid().html(this.c.t, exEsc, "of:ex:grid:d")}
      <div class="acl-acts">${this.btn("setpolicy", "ex_save_policy", "primary")}</div>`, "ex_policy_rule") : this.why("ex_why_finance_policy");
        const pj = this.finance() ? this.section("ex_projects_customers", `<div class="acl-form">${this.field("exPjC", "pjc", "ex_f_code", "py_hint_project_code")}${this.field("exPjN", "pjn", "wf_f_name", "py_hint_project")}</div><div class="acl-acts">${this.btn("addproject", "py_add_project")}${this.btn("addcustomer", "ex_add_customer")}</div>${X.projects.length || X.customers.length ? this.table(["ex_f_code", "wf_f_name", "ex_col_kind"], [...X.projects.map((x) => [exEsc(x.code), exEsc(x.name), exEsc(this.t("py_f_project"))]), ...X.customers.map((x) => [exEsc(x.code), exEsc(x.name), exEsc(this.t("ex_f_customer"))])]) : ""}`) : "";
        return `${this.top("exp_policy", "")}${this.section("ex_policy_now", now)}${form}${pj}`;
    }
    spendPage() {
        const X = this.X;
        if (!this.policy())
            return this.noPolicy("exp_spend");
        const approved = X.claims.filter((c) => c.state === "approved"), posted = X.claims.filter((c) => c.state === "posted" && !c.repay);
        const books = this.c.books(), inBooks = posted.filter((c) => books.gl.posted(`exp:${c.id}`));
        const toPost = approved.length ? this.table(["ex_col_claim", "py_col_amount", "of_col_action"], approved.map((c) => [`<strong>${exEsc(c.id)}</strong> · ${exEsc(this.nameOf(c.person))}`, this.m(X.total(c)), this.finance() ? this.acts([this.btn(`post:${c.id}`, "ex_send_books", "primary")]) : this.why("ex_why_finance_post")]), [1]) : this.none();
        const pay = posted.length ? `${this.table(["ex_col_claim", "ex_col_owed", "wf_col_state"], posted.map((c) => [`<strong>${exEsc(c.id)}</strong> · ${exEsc(this.nameOf(c.person))}`, this.m(X.owed(c)), exEsc(this.t(books.gl.posted(`exp:${c.id}`) ? "ex_in_books" : "ex_waiting_books"))]), [1])}${this.finance() && inBooks.length ? `<div class="acl-acts">${this.btn("payout", "ex_pay_out", "primary", { n: inBooks.length })}</div>` : ""}` : this.none();
        const runs = X.runs.length ? this.table(["ex_col_run", "py_col_amount", "wf_col_state", "of_col_action"], X.runs.slice().reverse().map((r) => [exEsc(r.ref), this.m(r.items.reduce((a, i) => a + i.owed - i.netted, 0)), `${this.c.chip(r.state === "confirmed" ? "confirmed" : "sent")} ${exEsc(this.t(`ex_run_${r.state}`))}`,
            r.state === "sent" ? this.acts([this.btn(`confirm:${r.ref}`, "py_partner_confirms")]) : ""]), [1]) : "";
        const by = (k, head) => {
            const s = X.spendBy(k), keys = Object.keys(s).sort();
            return keys.length ? this.table([head, "py_col_amount"], keys.map((x) => [exEsc(k === "category" ? this.t(`ex_cat_${x}`) : x || this.t("ex_none_set")), this.m(s[x])]), [1]) : this.none();
        };
        return `${this.top("exp_spend", "")}${this.section("ex_to_post", toPost, "ex_post_rule")}${this.section("ex_to_repay", pay + runs, "ex_repay_rule")}
      ${this.section("ex_by_category", by("category", "ex_f_category"))}${this.section("ex_by_project", by("project", "py_f_project"))}${this.section("ex_by_customer", by("customer", "ex_f_customer"))}${this.section("ex_by_cost_centre", by("cost_centre", "ex_col_cost_centre"))}`;
    }
    projectPage() {
        const X = this.X;
        if (!this.policy())
            return this.noPolicy("pj_expenses");
        const opts = X.projects.map((p) => [p.code, `${p.code} · ${p.name}`]);
        const code = this.f["dpj2"] ?? opts[0]?.[0] ?? "", rows = code ? X.forProject(code) : [];
        const body = rows.length ? `${this.table(["ex_col_claim", "wf_f_day", "ex_f_category", "py_col_amount"], rows.map((r) => [exEsc(r.claim), `<span dir="ltr">${exEsc(r.day)}</span>`, this.cat(r.category), this.m(r.amount)]), [3])}<p class="note">${exEsc(this.t("ex_total", { amount: this.c.money(rows.reduce((a, r) => a + r.amount, 0)) }))}</p>` : this.none();
        return `${this.top("pj_expenses", "")}${opts.length ? `<div class="acl-form">${this.select("exDoorPj", "dpj2", "py_f_project", opts)}</div>` : ""}${this.section("ex_project_costs", body)}`;
    }
    customerPage() {
        const X = this.X;
        if (!this.policy())
            return this.noPolicy("crm_expenses");
        const opts = X.customers.map((p) => [p.code, `${p.code} · ${p.name}`]);
        const code = this.f["dcu2"] ?? opts[0]?.[0] ?? "", rows = code ? X.forCustomer(code) : [];
        const body = rows.length ? `${this.table(["ex_col_claim", "wf_f_day", "ex_f_category", "py_col_amount", "ex_recharge"], rows.map((r) => [exEsc(r.claim), `<span dir="ltr">${exEsc(r.day)}</span>`, this.cat(r.category), this.m(r.amount),
            exEsc(r.recharge ? (r.billed ? this.t("ex_billed_on", { invoice: r.billed }) : this.t("ex_to_recharge")) : this.t("wf_no"))]), [3])}<p class="note">${exEsc(this.t("ex_total", { amount: this.c.money(rows.reduce((a, r) => a + r.amount, 0)) }))}</p>` : this.none();
        return `${this.top("crm_expenses", "")}${opts.length ? `<div class="acl-form">${this.select("exDoorCu", "dcu2", "ex_f_customer", opts)}</div>` : ""}${this.section("ex_customer_costs", body)}`;
    }
    // ---- the sample (labelled Sample) ------------------------------------------------------------------------------------------
    loadSample() {
        const X = this.X;
        if (X.policies.length) {
            this.sampleOn = true;
            return;
        }
        const day = this.c.today, cur = this.c.books().gl.entity.currency, back = (n) => fromDayNumber(dayNumber(day) - n);
        X.setPolicy({ from: back(90), currency: cur, receiptOver: 2500, limits: { meals: 6000, lodging: 25_000, taxi: 8000, entertainment: 15_000 }, mileage: { car: 30, motorbike: 20 }, perDiem: { A: 5600, B: 6000 }, travelDayBp: 7500, mealBp: { breakfast: 2000, lunch: 3000, dinner: 4000 }, financeOver: 100_000, lateDays: 60 }, "u-jean");
        X.addProject("P-1001", this.t("py_sample_project"), "u-jean");
        X.addCustomer("C-1001", this.t("of_sample_customer_1"), "u-jean");
        const card = X.addCard("u-amina", this.t("ex_sample_card"), "u-jean").id;
        X.cardIn([{ card, srcId: "S-1", day: back(6), merchant: this.t("ex_sample_taxi"), amount: 3200 }, { card, srcId: "S-2", day: back(5), merchant: this.t("ex_sample_cafe"), amount: 900 }], "issuer");
        const a = X.newClaim("u-amina", this.t("ex_sample_trip"), "u-amina").id;
        X.addLine(a, { kind: "mileage", day: back(7), metres: 84_500, vehicle: "car", split: [{ project: "P-1001", bp: 10000 }] }, "u-amina");
        X.addLine(a, { kind: "per_diem", day: back(7), dest: "A", days: { from: back(7), to: back(6), meals: { [back(6)]: ["lunch"] } } }, "u-amina");
        X.addLine(a, { kind: "receipt", category: "lodging", day: back(7), amount: 29_000, tax: 2636, merchant: this.t("ex_sample_hotel"), receiptNo: "H-311", split: [{ customer: "C-1001", bp: 10000, recharge: true }] }, "u-amina");
        X.addLine(a, { kind: "card", category: "taxi", day: back(6), amount: 3200, merchant: this.t("ex_sample_taxi"), receiptNo: "T-12", card: "CL-1001" }, "u-amina");
        X.submit(a, "u-amina");
        X.approve(a, "u-jean");
        const b = X.newClaim("u-eric", this.t("ex_sample_lunch"), "u-eric").id;
        X.addLine(b, { kind: "receipt", category: "meals", day: back(3), amount: 1800, merchant: this.t("ex_sample_cafe"), split: [{ project: "P-1001", bp: 10000 }] }, "u-eric");
        X.submit(b, "u-eric");
        X.approve(b, "u-jean");
        X.post(b, this.c.books(), "u-jean");
        this.claimOpen = "";
        this.sampleOn = true;
    }
    // ---- buttons and typing -----------------------------------------------------------------------------------------------------
    /** A page a button asks the host to open next (read once). */
    jump = null;
    takeJump() { const j = this.jump; this.jump = null; return j; }
    parts(project, customer, recharge) {
        return project && customer ? [{ project, bp: 5000 }, { customer, bp: 5000, recharge }] : project ? [{ project, bp: 10000 }] : customer ? [{ customer, bp: 10000, recharge }] : undefined;
    }
    act(a) {
        if (!a.startsWith("of:ex:"))
            return false;
        const parts = a.split(":"), k = parts[2] ?? "", v = parts[3] ?? "", x = parts[4] ?? "", X = this.X, who = this.who, f = this.f;
        if (k !== "grid")
            this.note = null;
        if (k === "sample")
            this.loadSample();
        else if (k === "go")
            this.jump = v;
        else if (k === "close")
            this.open = "";
        else if (k === "grid") {
            const g = v === "r" ? this.receiptGrid() : v === "c" ? this.cardGrid() : v === "l" ? this.limitGrid() : v === "m" ? this.mileGrid() : this.diemGrid();
            const n = g.act(parts.slice(4).join(":"));
            if (n > 0)
                this.note = { ok: true, text: this.t("of_grid_added", { n }) };
        }
        else if (k === "new") {
            const r = X.newClaim(who, f["title"] ?? "", who);
            if (this.said(r, "ex_ok_new")) {
                this.claimOpen = r.id;
                f["title"] = "";
            }
        }
        else if (k === "open")
            this.claimOpen = this.claimOpen === v ? "" : v;
        else if (k === "rmline")
            this.said(X.removeLine(v, x, who), "wf_ok_saved");
        else if (k === "addreceipts") {
            const g = this.receiptGrid(), rows = g.filled();
            let added = 0, held = 0;
            const keep = [], probs = [];
            let last;
            for (const r of rows) {
                const cur = (r["cur"] ?? "").trim().toUpperCase(), amt = parseAmount((r["amount"] ?? "").trim(), 2) ?? -1, rate = cur ? parseAmount((r["rate"] ?? "").trim(), 6) : null;
                const res = cur && (rate === null || rate <= 0) ? { ok: false, why: "ex_why_rate" } : X.addLine(this.claimOpen, {
                    kind: "receipt", category: (r["cat"] ?? "meals"), day: (r["day"] ?? "").trim(), merchant: r["merchant"] ?? "", receiptNo: r["rno"] ?? "", lostReceipt: r["lost"] ?? "",
                    ...(cur ? { original: { amount: amt, currency: cur, rate: [rate, 1_000_000] } } : { amount: amt, tax: parseAmount((r["tax"] ?? "").trim(), 2) ?? 0 }),
                    ...(this.parts(r["project"] ?? "", r["customer"] ?? "", r["recharge"] === "yes") ? { split: this.parts(r["project"] ?? "", r["customer"] ?? "", r["recharge"] === "yes") } : {})
                }, who);
                if (res.ok) {
                    added++;
                    if (res.held)
                        held++;
                }
                else {
                    keep.push(r);
                    probs.push(res.why ?? "wf_why_state");
                    last = res.why;
                }
            }
            g.rows = keep;
            this.rp = probs;
            if (!keep.length)
                g.reset(1);
            this.note = added || !keep.length ? { ok: true, text: this.t(held ? "ex_ok_lines_held" : "ex_ok_lines", { n: added, held }) } : { ok: false, text: this.t(last ?? "wf_why_state") };
        }
        else if (k === "addmileage") {
            const metres = parseAmount((f["km"] ?? "").trim(), 3) ?? -1;
            if (this.said(X.addLine(this.claimOpen, { kind: "mileage", day: (f["mday"] ?? "").trim(), metres, vehicle: (f["mvh"] ?? Object.keys(this.policy()?.mileage ?? {})[0] ?? "car"), ...(this.parts(f["mpj"] ?? "", f["mcu"] ?? "", false) ? { split: this.parts(f["mpj"] ?? "", f["mcu"] ?? "", false) } : {}) }, who), "ex_ok_line"))
                for (const q of ["mday", "km"])
                    f[q] = "";
        }
        else if (k === "adddiem") {
            const from = (f["dfrom"] ?? "").trim(), to = (f["dto"] ?? "").trim() || from, md = (f["mealday"] ?? "").trim(), meal = (f["meal"] ?? "");
            const r = X.addLine(this.claimOpen, { kind: "per_diem", day: from, dest: f["dest"] ?? Object.keys(this.policy()?.perDiem ?? {})[0] ?? "", days: { from, to, ...(meal && md ? { meals: { [md]: [meal] } } : {}) }, ...(this.parts(f["dpj"] ?? "", "", false) ? { split: this.parts(f["dpj"] ?? "", "", false) } : {}) }, who);
            if (this.said(r, "ex_ok_line"))
                for (const q of ["dfrom", "dto", "mealday"])
                    f[q] = "";
        }
        else if (k === "addcard") {
            const l = X.cardLines.find((y) => y.id === x);
            if (l)
                this.said(X.addLine(v, { kind: "card", category: (f[`cardcat:${x}`] ?? "taxi"), day: l.day, amount: l.amount, merchant: l.merchant, card: l.id, receiptNo: `${l.srcId}` }, who), "ex_ok_line");
        }
        else if (k === "personal")
            this.said(X.markPersonal(v, who), "ex_ok_personal");
        else if (k === "sendpersonal")
            this.said(X.sendPersonal(v, this.c.books(), who), "ex_ok_sent_books");
        else if (k === "submit") {
            if (this.said(X.submit(v, who), "ex_ok_sent"))
                this.claimOpen = "";
        }
        else if (k === "approve") {
            const r = X.approve(v, who);
            this.said(r, r.value ? "ex_ok_approved" : "ex_ok_to_finance");
        }
        else if (k === "retopen")
            this.open = `ret:${v}`;
        else if (k === "doreturn") {
            if (this.said(X.returnClaim(v, f["retwhy"] ?? "", who), "ex_ok_returned")) {
                this.open = "";
                f["retwhy"] = "";
            }
        }
        else if (k === "release") {
            if (this.said(X.release(v, x, f[`rel:${x}`] ?? "", who), "ex_ok_released"))
                f[`rel:${x}`] = "";
        }
        else if (k === "post")
            this.said(X.post(v, this.c.books(), who), "ex_ok_sent_books");
        else if (k === "payout") {
            const b = this.c.books(), ids = X.claims.filter((c) => c.state === "posted" && !c.repay && b.gl.posted(`exp:${c.id}`)).map((c) => c.id);
            this.said(X.sendPayout(ids, b, who), "ex_ok_payout");
        }
        else if (k === "confirm")
            this.said(X.payoutConfirmed(v, this.c.books(), this.c.today), "ex_ok_paid");
        else if (k === "newcard") {
            if (this.said(X.addCard(f["cholder"] ?? EX_PEOPLE[0].id, f["clabel"] ?? "", who), "wf_ok_saved"))
                f["clabel"] = "";
        }
        else if (k === "addcardlines") {
            const g = this.cardGrid(), rows = g.filled(), keep = [], probs = [];
            let added = 0;
            for (const r of rows) {
                const res = X.cardIn([{ card: r["card"] ?? "", srcId: (r["ref"] ?? "").trim(), day: (r["day"] ?? "").trim(), merchant: r["merchant"] ?? "", amount: parseAmount((r["amount"] ?? "").trim(), 2) ?? -1 }], "file");
                if (res.added)
                    added++;
                else {
                    keep.push(r);
                    probs.push(res.twice ? "ex_why_duplicate" : "ex_why_card_row");
                }
            }
            g.rows = keep;
            this.cp = probs;
            if (!keep.length)
                g.reset(1);
            this.note = !keep.length ? { ok: true, text: this.t("ex_ok_lines", { n: added, held: 0 }) } : { ok: false, text: this.t(probs[0]) };
        }
        else if (k === "addproject") {
            if (this.said(X.addProject((f["pjc"] ?? "").trim(), f["pjn"] ?? "", who), "wf_ok_saved")) {
                f["pjc"] = "";
                f["pjn"] = "";
            }
        }
        else if (k === "addcustomer") {
            if (this.said(X.addCustomer((f["pjc"] ?? "").trim(), f["pjn"] ?? "", who), "wf_ok_saved")) {
                f["pjc"] = "";
                f["pjn"] = "";
            }
        }
        else if (k === "setpolicy") {
            const money = (key) => parseAmount((f[key] ?? "").trim(), 2) ?? -1, pct = (key) => parseAmount((f[key] ?? "").trim(), 2) ?? -1;
            const limits = {}, mileage = {}, perDiem = {};
            for (const r of this.limitGrid().filled())
                limits[(r["cat"] ?? "meals")] = parseAmount((r["amount"] ?? "").trim(), 2) ?? -1;
            for (const r of this.mileGrid().filled())
                mileage[(r["vehicle"] ?? "car")] = parseAmount((r["rate"] ?? "").trim(), 2) ?? -1;
            for (const r of this.diemGrid().filled()) {
                const d = (r["dest"] ?? "").trim();
                if (d)
                    perDiem[d] = parseAmount((r["rate"] ?? "").trim(), 2) ?? -1;
            }
            const r = X.setPolicy({ from: (f["pfrom"] ?? "").trim(), currency: (f["pcur"] ?? "").trim().toUpperCase(), receiptOver: money("prec"), financeOver: money("pfin"), lateDays: Number.parseInt((f["plate"] ?? "").trim(), 10) || 0,
                travelDayBp: pct("ptd"), mealBp: { breakfast: pct("pm:breakfast"), lunch: pct("pm:lunch"), dinner: pct("pm:dinner") }, limits, mileage, perDiem }, who);
            if (this.said(r, "ex_ok_policy")) {
                this.lg.reset(1);
                this.mg.reset(1);
                this.dg.reset(1);
            }
        }
        return true;
    }
    input(key, value) {
        if (!key.startsWith("of:ex:"))
            return false;
        const rest = key.slice(6);
        if (rest === "who") {
            this.who = value;
            this.note = null;
            this.claimOpen = "";
        }
        else if (rest.startsWith("f:"))
            this.f[rest.slice(2)] = value;
        else if (rest.startsWith("grid:")) {
            const [, g = "", ...more] = rest.split(":");
            const grid = g === "r" ? this.receiptGrid() : g === "c" ? this.cardGrid() : g === "l" ? this.limitGrid() : g === "m" ? this.mileGrid() : this.diemGrid();
            grid.input(more.join(":"), value);
        }
        return true;
    }
}
