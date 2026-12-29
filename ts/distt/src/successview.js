/** Customer success on screen (enterprise step 6d; catalog/success.v1.json; Johnny's CRM-09): subscriptions with their health score
 *  and every reason, onboarding plans and success goals, renewals opened 90 days out with contraction and churn risk, outcomes with
 *  notice and evidence approved by a second person, expansions co-termed to the subscription, and the check that contracted value
 *  agrees with deferred revenue. Pages are drawn only here from LynkCRM's success engine (ts/src/successlive.ts): in LynkCRM
 *  (success, renewals), in LynkInv (subscription billing), in LynkAcc (contracted value against deferred revenue) and in LynkProj
 *  (onboarding). LynkAcc's revenue engine, LynkInv and LynkProj's portfolio are doors the host hands in. Words live in web/office
 *  (prefix cs_). The host binds data-act (of:cs:...) and data-in (of:cs:...). */
import { LiveSuccess, csRevenueFor, csBillerFor, csProjectsFor } from "./successlive.js";
import { SUCCESS } from "./success.generated.js";
import { dayNumber, fromDayNumber } from "./books.js";
import { noticeHtml } from "./errorbox.js";
import { parseAmount } from "./enterprise.js";
/** LynkCRM's two pages and the doors in LynkInv, LynkAcc and LynkProj. */
export const CS_PAGES = ["crm_success", "crm_renewals", "iv_subscriptions", "acc_subscriptions", "pj_onboarding"];
const csEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Who you can work as (the sample is labelled Sample). The finance seat is LynkAcc's preparer, so it may send to the books. */
const CS_SEATS = [
    { id: "u-owner", role: "owner", name: "of_role_owner" }, { id: "u-csm", role: "csm", name: "of_sample_staff_1" }, { id: "u-lead", role: "cs_manager", name: "of_sample_staff_2" },
    { id: "u-sales", role: "sales", name: "wk_sample_staff_3" }, { id: "u-amina", role: "finance", name: "wk_sample_staff_4" },
];
const REN_CHIP = { open: "queued", recorded: "sent", approved: "confirmed" };
const csPlus = (d, n) => fromDayNumber(dayNumber(d) + n);
export class CsView {
    c;
    who = "u-csm";
    note = null;
    sampleOn = false;
    open = "";
    pick = "";
    f = {};
    boundTo = null;
    E;
    constructor(c) {
        this.c = c;
    }
    t = (k, v) => this.c.t(k, v);
    m = (n) => csEsc(this.c.money(n));
    /** The engine follows LynkAcc's books: a new set of books (the sample) starts it again, with LynkAcc's revenue engine and LynkInv as doors. */
    get X() {
        const b = this.c.books();
        if (b !== this.boundTo || !this.E) {
            this.boundTo = b;
            this.E = new LiveSuccess(() => this.c.today);
            this.E.users = CS_SEATS.map((s) => ({ id: s.id, role: s.role }));
            this.sampleOn = false;
        }
        this.E.revenue = csRevenueFor(this.c.revenue());
        this.E.biller = csBillerFor(this.c.inv());
        return this.E;
    }
    role(id = this.who) { return CS_SEATS.find((p) => p.id === id)?.role ?? ""; }
    may(list) { return list.includes(this.role()); }
    title(page) { return this.t(`cs_page_${page}`); }
    sub() { const X = this.X; return X.sub(this.pick) ?? X.subs.find((s) => s.state !== "churned"); }
    // ---- parts -----------------------------------------------------------------------------------------------------------------
    top(page) {
        const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
        const who = `<label class="of-field acl-who" for="csWho"><span>${csEsc(this.t("acl_working_as"))}</span><select id="csWho" data-in="of:cs:who">${CS_SEATS.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${csEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`cs_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
        return `<h1>${csEsc(this.title(page))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${csEsc(this.t("cs_sample_on"))}</span></p>` : ""}<div class="acl-form">${who}</div>${n}<p class="note">${csEsc(this.t(`cs_rule_${page}`))}</p>`;
    }
    btn(act, word, cls = "secondary", vars) { return `<button class="${cls}" data-act="of:cs:${csEsc(act)}">${csEsc(this.t(word, vars))}</button>`; }
    field(id, key, label, hint, mode = "text") {
        return `<label class="of-field" for="${id}"><span>${csEsc(this.t(label))}</span><input id="${id}" data-in="of:cs:f:${key}" inputmode="${mode}" autocomplete="off" value="${csEsc(this.f[key] ?? "")}" placeholder="${csEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
    }
    select(id, key, label, opts, value) {
        const v = value ?? this.f[key.replace(/^f:/, "")] ?? opts[0]?.[0] ?? "";
        return `<label class="of-field" for="${id}"><span>${csEsc(this.t(label))}</span><select id="${id}" data-in="of:cs:${key}">${opts.map(([a, b]) => `<option value="${csEsc(a)}"${a === v ? " selected" : ""}>${csEsc(b)}</option>`).join("")}</select></label>`;
    }
    table(head, rows, num = []) {
        const h = head.map((x) => this.t(x));
        return `<div class="dg-wrap${h.length >= 4 ? " acl-wrap acl-wide" : ""}"><table class="of-table${h.length >= 4 ? " of-stack" : ""}"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${csEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${csEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    acts(list) { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
    why(word) { return `<span class="of-why">${csEsc(this.t(word))}</span>`; }
    section(title, body, rule) { return `<section class="of-form"><h2>${csEsc(this.t(title))}</h2>${rule ? `<p class="note">${csEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
    none() { return `<p class="note">${csEsc(this.t("cs_none"))}</p>`; }
    said(r, okWord, vars = {}) { this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(r.why ?? "wf_why_state") }; return r.ok; }
    empty(page) {
        return `${this.top(page)}<div class="of-empty"><p>${csEsc(this.t("cs_no_subs"))}</p><p class="note">${csEsc(this.t("cs_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}${page !== "crm_success" && this.may(SUCCESS.approval.record) ? this.btn("go:crm_success", "cs_page_crm_success") : ""}</div></div>`;
    }
    subPick() {
        const list = this.X.subs.map((s) => [s.id, `${s.account} · ${s.start} – ${s.end}`]);
        return list.length > 1 ? `<div class="acl-form">${this.select("csPick", "pick", "cs_f_subscription", list, this.sub()?.id ?? "")}</div>` : "";
    }
    /** Health in words and its score, never a colour or a state chip alone (the reasons sit beside it). */
    healthChip(h) { return `<strong>${csEsc(this.t(`cs_rag_${h.rag}`))} · ${h.score}</strong>`; }
    /** Every factor that lost points, how many and why: health is never a colour alone. */
    reasons(h) {
        if (!h.reasons.length)
            return `<span class="note">${csEsc(this.t("cs_all_full"))}</span>`;
        return h.reasons.map((r) => csEsc(this.t(`cs_reason_${r.factor}`, { value: r.factor === "usage" ? `${Math.floor((r.value ?? 0) / 100)}%` : String(r.value ?? 0), lost: r.lost }))).join("<br>");
    }
    // ---- pages -------------------------------------------------------------------------------------------------------------------
    draw(page) {
        switch (page) {
            case "crm_success": return this.successPage();
            case "crm_renewals": return this.renewalsPage();
            case "iv_subscriptions": return this.billingPage();
            case "acc_subscriptions": return this.booksPage();
            case "pj_onboarding": return this.onboardingPage();
            default: return "";
        }
    }
    successPage() {
        const X = this.X;
        if (!X.subs.length && !this.may(SUCCESS.approval.record))
            return this.empty("crm_success");
        const T = this.c.today;
        const rows = X.subs.filter((s) => s.state !== "churned" && s.state !== "renewed").map((s) => {
            const h = X.health(s.id, T), plan = X.onboarding.find((o) => o.sub === s.id), done = plan ? plan.steps.filter((x) => x.done).length : 0;
            const ob = plan ? csEsc(this.t("cs_steps_done", { done, all: plan.steps.length })) + (X.lateSteps(s.id, T).length ? ` · ${csEsc(this.t("cs_late", { n: X.lateSteps(s.id, T).length }))}` : "") : csEsc(this.t("cs_no_onboarding"));
            return [`<strong>${csEsc(s.account)}</strong><br><span class="note" dir="ltr">${csEsc(s.id)} · ${csEsc(s.start)} – ${csEsc(s.end)}</span>`, this.healthChip(h), this.reasons(h), ob,
                `${csEsc(String(s.seats))} × ${this.m(s.unit)}<br><strong>${this.m(X.contracted(s.id))}</strong>`, this.acts([this.btn(`pick:${s.id}`, "cs_open", "link")])];
        });
        const list = rows.length ? this.table(["cs_col_account", "cs_col_health", "cs_col_reasons", "cs_col_onboarding", "cs_col_value", "of_col_action"], rows, [4]) : this.none();
        const s = this.sub();
        let detail = "";
        if (s) {
            const keep = this.may(SUCCESS.approval.record);
            const inputs = keep ? `<div class="acl-form">${this.field("csSeats", "seats", "cs_f_active", "cs_hint_active", "numeric")}${this.field("csCases", "cases", "cs_f_cases", "cs_hint_cases", "numeric")}${this.field("csOver", "over", "cs_f_overdue", "cs_hint_overdue", "numeric")}${this.field("csTouch", "touch", "cs_f_touch", "of_hint_date", "numeric")}</div><div class="acl-acts">${this.btn("inputs", "cs_save_inputs", "primary")}</div>` : this.why("cs_why_csm_keeps");
            const factors = this.table(["cs_col_factor", "cs_col_measure", "cs_col_weight", "cs_col_points"], X.health(s.id, this.c.today).factors.map((x) => [csEsc(this.t(`cs_factor_${x.factor}`)), csEsc(x.value === null ? this.t("cs_no_input") : x.factor === "usage" ? `${Math.floor(x.value / 100)}%` : String(x.value)), csEsc(`${x.weightBp / 100}%`), csEsc(String(x.points))]), [2, 3]);
            const goals = X.goals.filter((g) => g.sub === s.id);
            const gRows = goals.map((g) => {
                const st = X.goalState(g, this.c.today);
                return [`<strong>${csEsc(g.text)}</strong><br><span class="note">${csEsc(g.measure)}: ${csEsc(g.target)}</span>`, `<span dir="ltr">${csEsc(g.due)}</span>`, csEsc(this.t(`cs_goal_${st}`)) + (g.evidence ? `<br><span class="note">${csEsc(g.evidence)}</span>` : ""),
                    this.acts(st === "open" && keep ? [`<div class="acl-form">${this.field(`csEv${g.id}`, `ev:${g.id}`, "cs_f_evidence", "cs_hint_evidence")}</div>`, this.btn(`achieve:${g.id}`, "cs_achieved", "primary")] : [])];
            });
            const gForm = keep ? `<div class="acl-form">${this.field("csGt", "gtext", "cs_f_goal", "cs_hint_goal")}${this.field("csGm", "gmeasure", "cs_f_measure", "cs_hint_measure")}${this.field("csGg", "gtarget", "cs_f_target", "cs_hint_target")}${this.field("csGd", "gdue", "cs_f_due", "of_hint_date", "numeric")}</div><div class="acl-acts">${this.btn("goal", "cs_add_goal", "primary")}</div>` : "";
            const ob = X.onboarding.find((o) => o.sub === s.id);
            const obPart = ob ? this.onboardingTable(s.id) : keep ? `<div class="acl-form">${this.field("csObs", "obstart", "cs_f_start", "of_hint_date", "numeric")}</div><div class="acl-acts">${this.btn(`onboard:${s.id}`, "cs_start_onboarding", "primary")}</div>${this.c.portfolio?.() ? `<p class="note">${csEsc(this.t("cs_onboarding_project"))}</p>` : ""}` : this.none();
            detail = `${this.subPick()}${this.section("cs_health", `<p>${this.healthChip(X.health(s.id, this.c.today))}</p>${factors}${inputs}`, "cs_health_rule")}${this.section("cs_onboarding", obPart, "cs_onboarding_rule")}${this.section("cs_success_plan", (gRows.length ? this.table(["cs_f_goal", "cs_f_due", "wf_col_state", "of_col_action"], gRows) : this.none()) + gForm, "cs_goal_rule")}`;
        }
        const add = this.may(SUCCESS.approval.record) ? this.section("cs_add_sub", `<div class="acl-form">${this.field("csAcc", "account", "cs_f_account", "cs_hint_account")}${this.field("csStart", "start", "cs_f_start", "of_hint_date", "numeric")}${this.select("csTerm", "f:months", "cs_f_term", SUCCESS.subscription.term_months.map((n) => [String(n), this.t("cs_months", { n })]))}${this.field("csSeatsN", "nseats", "cs_f_seats", "cs_hint_seats", "numeric")}${this.field("csUnit", "unit", "cs_f_unit", "cs_hint_unit", "decimal")}${this.field("csNotice", "notice", "cs_f_notice", "cs_hint_notice", "numeric")}</div><div class="acl-acts">${this.btn("addsub", "cs_add_sub", "primary")}</div>`, "cs_sub_rule") : "";
        const sample = !X.subs.length ? `<div class="of-empty"><p>${csEsc(this.t("cs_no_subs"))}</p><p class="note">${csEsc(this.t("cs_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>` : "";
        return `${this.top("crm_success")}${sample}${X.subs.length ? this.section("cs_accounts", list) : ""}${detail}${add}`;
    }
    onboardingTable(sub) {
        const X = this.X, ob = X.onboarding.find((o) => o.sub === sub), T = this.c.today, keep = this.may(SUCCESS.approval.record);
        const next = ob.steps.find((x) => !x.done);
        return this.table(["cs_col_step", "cs_col_target", "wf_col_state", "of_col_action"], ob.steps.map((st) => {
            const late = !st.done && st.target < T;
            return [`<strong>${csEsc(this.t(`cs_step_${st.id}`))}</strong>${st.task ? `<br><span class="note" dir="ltr">${csEsc(st.task)}</span>` : ""}`, `<span dir="ltr">${csEsc(st.target)}</span>`,
                st.done ? csEsc(this.t("cs_done_on", { day: st.done })) : late ? `<strong>${csEsc(this.t("cs_step_late"))}</strong>` : csEsc(this.t("cs_step_waiting")),
                this.acts(next === st && keep ? [this.btn(`step:${sub}:${st.id}`, "cs_mark_done", "primary")] : [])];
        })) + (ob.project ? `<p class="note">${csEsc(this.t("cs_in_project", { id: ob.project }))}</p>` : "");
    }
    renewalsPage() {
        const X = this.X;
        if (!X.subs.length)
            return this.empty("crm_renewals");
        const keep = this.may(SUCCESS.approval.record), approver = this.may(SUCCESS.approval.approve_outcome);
        const run = keep ? `<div class="acl-acts">${this.btn("run", "cs_run_today", "primary")}</div>` : "";
        const rows = X.renewals.slice().reverse().map((r) => {
            const s = X.sub(r.sub), a = [];
            if (r.state !== "approved" && keep)
                a.push(this.btn(`record:${r.id}`, r.state === "open" ? "cs_record" : "cs_change", r.state === "open" ? "primary" : "secondary"));
            if (r.state === "recorded")
                a.push(approver && r.recordedBy !== this.who ? this.btn(`approve:${r.id}`, "cs_approve", "primary") : this.why(r.recordedBy === this.who ? "cs_why_own" : "cs_why_approver"));
            const risks = r.risks.length ? r.risks.map((k) => csEsc(this.t(`cs_risk_${k.key}`, { amount: this.c.money(k.value) }))).join("<br>") : csEsc(this.t("cs_no_risk"));
            const out = r.outcome ? `<br>${csEsc(this.t(`cs_out_${r.outcome}`))} · ${this.m(r.seats * r.unit)}${r.reason ? `<br><span class="note">${csEsc(r.reason)}</span>` : ""}` : "";
            return [`<strong>${csEsc(s.account)}</strong><br><span class="note" dir="ltr">${csEsc(r.id)} · ${csEsc(this.t("cs_opened", { day: r.created }))}</span>`, `<span dir="ltr">${csEsc(r.end)}</span><br><span class="note">${csEsc(this.t("cs_notice_by", { day: r.noticeBy }))}</span>`,
                `${this.m(r.current)}<br><span class="note">${csEsc(this.t("cs_proposed", { seats: r.proposedSeats, amount: this.c.money(r.proposed) }))}</span>`, risks, `${this.c.chip(REN_CHIP[r.state])} ${csEsc(this.t(`cs_rs_${r.state}`))}${out}`, this.acts(a)];
        });
        const form = this.open.startsWith("rec:") ? (() => {
            const r = X.renewal(this.open.slice(4)), s = X.sub(r.sub);
            return this.section("cs_record", `<p><strong>${csEsc(s.account)}</strong> · ${csEsc(this.t("cs_notice_by", { day: r.noticeBy }))}</p><div class="acl-form">${this.select("csOut", "f:outcome", "cs_f_outcome", SUCCESS.renewal.outcomes.map((o) => [o, this.t(`cs_out_${o}`)]))}${this.field("csRs", "rseats", "cs_f_seats", "cs_hint_seats", "numeric")}${this.field("csRu", "runit", "cs_f_unit", "cs_hint_unit", "decimal")}${this.field("csRn", "rnotice", "cs_f_notice_day", "of_hint_date", "numeric")}${this.field("csRw", "rwhy", "wf_f_reason", "cs_hint_reason")}${this.field("csRe", "rev", "cs_f_evidence", "cs_hint_evidence")}</div><div class="acl-acts">${this.btn(`dorecord:${r.id}`, "cs_record", "primary")}${this.btn("close", "crl_cancel")}</div>`, "cs_outcome_rule");
        })() : "";
        const mv = X.movement();
        const movement = mv.length ? this.table(["cs_col_account", "cs_f_outcome", "cs_col_before", "cs_col_after", "cs_col_change", "cs_f_evidence"], mv.map((x) => [csEsc(x.account), csEsc(this.t(`cs_out_${x.outcome}`)), this.m(x.before), this.m(x.after), this.m(x.change), csEsc(x.evidence || x.reason)]), [2, 3, 4]) : this.none();
        const exRows = X.expansions.slice().reverse().map((e) => {
            const s = X.sub(e.sub), a = [];
            if (e.state === "open") {
                a.push(approver && e.by !== this.who ? this.btn(`win:${e.id}`, "cs_won", "primary") : this.why(e.by === this.who ? "cs_why_own" : "cs_why_approver"));
                if (keep)
                    a.push(this.btn(`lose:${e.id}`, "cs_lost"));
            }
            return [`<strong>${csEsc(s.account)}</strong><br><span class="note" dir="ltr">${csEsc(e.id)}</span>`, csEsc(this.t("cs_more_seats", { n: e.seats, day: e.from })), this.m(e.amount), csEsc(this.t(`cs_es_${e.state}`)) + (e.reason ? `<br><span class="note">${csEsc(e.reason)}</span>` : ""), this.acts(a)];
        });
        const live = X.subs.filter((s) => s.state === "active" || s.state === "renewing").map((s) => [s.id, s.account]);
        const exForm = keep && live.length ? `<div class="acl-form">${this.select("csXs", "f:xsub", "cs_f_subscription", live)}${this.field("csXn", "xseats", "cs_f_seats", "cs_hint_more", "numeric")}${this.field("csXd", "xfrom", "cs_f_from", "of_hint_date", "numeric")}${this.field("csXw", "xwhy", "wf_f_reason", "cs_hint_expansion")}</div><div class="acl-acts">${this.btn("expand", "cs_add_expansion", "primary")}</div>` : "";
        return `${this.top("crm_renewals")}${this.section("cs_renewals", `${run}${form}${rows.length ? this.table(["cs_col_account", "cs_col_end", "cs_col_value", "cs_col_risks", "wf_col_state", "of_col_action"], rows, [2]) : this.none()}`, "cs_renewal_rule")}${this.section("cs_expansions", (exRows.length ? this.table(["cs_col_account", "cs_col_what", "cs_col_value", "wf_col_state", "of_col_action"], exRows, [2]) : this.none()) + exForm, "cs_expansion_rule")}${this.section("cs_movement", movement, "cs_movement_rule")}`;
    }
    billingPage() {
        const X = this.X;
        if (!X.subs.length)
            return this.empty("iv_subscriptions");
        const fin = this.may(SUCCESS.approval.send_to_books), L = this.c.inv();
        const rows = X.subs.filter((s) => s.contract || s.state !== "renewed").map((s) => {
            const a = [];
            if (fin && !s.contract)
                a.push(this.btn(`books:${s.id}`, "cs_to_books", "primary"));
            else if (fin && X.contracted(s.id) - X.expansions.filter((e) => e.sub === s.id && e.state === "won").reduce((x, e) => x + e.amount, 0) > s.billed)
                a.push(this.btn(`bill:${s.id}`, "cs_bill", "primary"));
            if (!fin)
                a.push(this.why("cs_why_finance"));
            const bills = s.bills.map((id) => { const i = L.invoices.find((x) => x.id === id); return i ? `${csEsc(i.no ?? this.t("cs_bill_draft"))} · ${this.m(i.total)}` : csEsc(id); }).join("<br>");
            return [`<strong>${csEsc(s.account)}</strong><br><span class="note" dir="ltr">${csEsc(s.id)}</span>`, s.contract ? `<span dir="ltr">${csEsc(s.contract)}</span>` : csEsc(this.t("cs_not_in_books")), this.m(s.billed), bills || this.none(), this.acts(a)];
        });
        const exRows = X.expansions.filter((e) => e.state === "won").map((e) => {
            const a = [];
            if (fin && !e.change)
                a.push(this.btn(`xbooks:${e.id}`, "cs_to_books", "primary"));
            else if (fin && e.billed < e.amount)
                a.push(this.btn(`xbill:${e.id}`, "cs_bill", "primary"));
            return [`<strong>${csEsc(X.sub(e.sub).account)}</strong><br><span class="note" dir="ltr">${csEsc(e.id)}</span>`, csEsc(this.t("cs_more_seats", { n: e.seats, day: e.from })), this.m(e.amount), this.m(e.billed), this.acts(a)];
        });
        const waiting = L.invoices.filter((i) => i.state === "awaiting_approval" && X.subs.some((s) => s.bills.includes(i.id)) || i.state === "awaiting_approval" && X.expansions.some((e) => e.contract && i.ref === e.contract));
        const wRows = waiting.map((i) => [csEsc(i.id), this.m(i.total), this.acts([this.who !== "u-amina" && ["owner", "cs_manager"].includes(this.role()) ? this.btn(`invok:${i.id}`, "cs_approve", "primary") : this.why("cs_why_inv_approver")])]);
        return `${this.top("iv_subscriptions")}${this.section("cs_subscriptions", this.table(["cs_col_account", "cs_col_contract", "cs_col_billed", "cs_col_bills", "of_col_action"], rows, [2]), "cs_billing_rule")}${this.section("cs_expansions", exRows.length ? this.table(["cs_col_account", "cs_col_what", "cs_col_value", "cs_col_billed", "of_col_action"], exRows, [2, 3]) : this.none())}${wRows.length ? this.section("cs_waiting", this.table(["cs_col_bills", "cs_col_value", "of_col_action"], wRows, [1]), "cs_waiting_rule") : ""}`;
    }
    booksPage() {
        const X = this.X;
        if (!X.subs.length)
            return this.empty("acc_subscriptions");
        const rows = X.ledger().map((r) => [`<strong>${csEsc(r.account)}</strong><br><span class="note" dir="ltr">${csEsc(r.sub)}</span>`, this.m(r.contracted), this.m(r.inBooks), this.m(r.billed), this.m(r.recognised), this.m(r.deferred),
            r.agrees ? csEsc(this.t("cs_agrees")) : `<strong>${csEsc(this.t("cs_differs"))}</strong>`]);
        const total = X.ledger().reduce((a, r) => a + r.deferred, 0), inBooks = this.c.books().balance("2520");
        const rec = this.table(["cs_col_what", "cs_col_value"], [[csEsc(this.t("cs_rec_engine")), this.m(total)], [csEsc(this.t("cs_rec_books")), this.m(inBooks)], [csEsc(this.t("cs_rec_other")), this.m(inBooks - total)]], [1]);
        return `${this.top("acc_subscriptions")}${this.section("cs_contracted", rows.length ? this.table(["cs_col_account", "cs_col_contracted", "cs_col_in_books", "cs_col_billed", "cs_col_earned", "cs_col_deferred", "wf_col_state"], rows, [1, 2, 3, 4, 5]) : this.none(), "cs_agree_rule")}${this.section("cs_deferred", rec, "cs_rec_rule")}`;
    }
    onboardingPage() {
        const X = this.X;
        if (!X.onboarding.length)
            return this.empty("pj_onboarding");
        return `${this.top("pj_onboarding")}${X.onboarding.map((o) => this.section("cs_onboarding", `<p><strong>${csEsc(X.sub(o.sub).account)}</strong></p>${this.onboardingTable(o.sub)}`)).join("")}`;
    }
    // ---- the sample (labelled Sample) ------------------------------------------------------------------------------------------
    loadSample() {
        const X = this.X;
        if (X.subs.length) {
            this.sampleOn = true;
            return;
        }
        const T = this.c.today, L = this.c.inv(), rev = this.c.revenue();
        const P = this.c.portfolio?.() ?? null;
        if (P) {
            P.roles.set("u-owner", "owner");
            P.roles.set("u-csm", "project_manager");
            const pf = P.portfolios[0]?.id ?? P.addPortfolio(this.t("cs_sample_portfolio"), "u-owner", "u-owner").id;
            X.projects = csProjectsFor(P, pf, "u-csm");
        }
        const cust = (name) => L.customers.find((x) => x.name === name)?.id ?? L.addCustomer({ name, currency: L.base, terms: "net_30" }).id;
        // Contoso: a year ending 90 days from today, 120 seats, 90 active: the renewal opens today with contraction risk.
        const endA = csPlus(T, 90), a = X.addSubscription({ account: this.t("of_sample_customer_1"), billTo: cust(this.t("of_sample_customer_1")), start: csPlus(endA, -364), months: 12, seats: 100, unit: 36_000 }, "u-csm").id;
        const ex = X.addExpansion({ sub: a, seats: 20, from: csPlus(T, -60), reason: this.t("cs_sample_expansion") }, "u-sales");
        if (ex.ok)
            X.win(ex.id, "u-lead");
        X.startOnboarding(a, X.sub(a).start, "u-csm");
        for (const st of X.onboarding[0].steps)
            X.markStep(a, st.id, st.target, "u-csm");
        X.setInputs(a, { activeSeats: 90, urgentCases: 1, overdueDays: 0, lastTouch: csPlus(T, -43) }, "u-csm");
        // Fabrikam: started a month ago, onboarding behind by one step.
        const b = X.addSubscription({ account: this.t("of_sample_customer_2"), billTo: cust(this.t("of_sample_customer_2")), start: csPlus(T, -30), months: 12, seats: 40, unit: 48_000 }, "u-csm").id;
        X.startOnboarding(b, csPlus(T, -30), "u-csm");
        const ob = X.onboarding[1];
        X.markStep(b, "kickoff", ob.steps[0].target, "u-csm");
        X.markStep(b, "setup", ob.steps[1].target, "u-csm");
        X.setInputs(b, { activeSeats: 30, urgentCases: 0, overdueDays: 0, lastTouch: csPlus(T, -5) }, "u-csm");
        X.addGoal({ sub: b, text: this.t("cs_sample_goal"), measure: this.t("cs_sample_measure"), target: "12", due: csPlus(T, 60) }, "u-csm");
        // Northwind: a year ending in 60 days, little use, cases open and an invoice overdue: red, so the renewal shows churn risk.
        const endC = csPlus(T, 60), c = X.addSubscription({ account: this.t("of_sample_customer_3"), billTo: cust(this.t("of_sample_customer_3")), start: csPlus(endC, -364), months: 12, seats: 25, unit: 30_000, autoRenew: false }, "u-csm").id;
        X.setInputs(c, { activeSeats: 8, urgentCases: 3, overdueDays: 45, lastTouch: csPlus(T, -80) }, "u-csm");
        // Finance sends each term to LynkAcc (approved there by a second person) and bills it through LynkInv.
        for (const s of [a, b, c]) {
            const r = X.sendToBooks(s, "u-amina");
            if (r.ok)
                rev.approve(r.id, "u-jean");
            const bl = X.bill(s, "u-amina");
            if (bl.ok && L.issue(bl.id, "u-amina").id === "awaiting_approval")
                L.approve(bl.id, "u-jean");
        }
        if (ex.ok) {
            const ch = X.sendExpansion(ex.id, "u-amina");
            if (ch.ok) {
                rev.approveChange(ch.id, "u-jean");
                const bl = X.billExpansion(ex.id, "u-amina");
                if (bl.ok && L.issue(bl.id, "u-amina").id === "awaiting_approval")
                    L.approve(bl.id, "u-jean");
            }
        }
        X.run(T);
        this.who = "u-csm";
        this.pick = a;
        this.sampleOn = true;
    }
    // ---- buttons and typing -----------------------------------------------------------------------------------------------------
    jump = null;
    takeJump() { const j = this.jump; this.jump = null; return j; }
    whole(key) { const v = (this.f[key] ?? "").trim(); return /^\d+$/.test(v) ? Number(v) : Number.NaN; }
    act(a) {
        if (!a.startsWith("of:cs:"))
            return false;
        const parts = a.split(":"), k = parts[2] ?? "", v = parts[3] ?? "", X = this.X, who = this.who, f = this.f;
        this.note = null;
        if (k === "sample")
            this.loadSample();
        else if (k === "go")
            this.jump = v;
        else if (k === "close")
            this.open = "";
        else if (k === "pick")
            this.pick = v;
        else if (k === "addsub") {
            const unit = parseAmount((f["unit"] ?? "").trim(), 2), notice = (f["notice"] ?? "").trim() ? this.whole("notice") : undefined;
            const r = X.addSubscription({ account: f["account"] ?? "", billTo: "", start: (f["start"] ?? "").trim(), months: Number(f["months"] ?? SUCCESS.subscription.term_months[0]), seats: this.whole("nseats"), unit: unit ?? Number.NaN, ...(notice === undefined ? {} : { notice }) }, who);
            if (this.said(r, "cs_ok_sub")) {
                const s = X.sub(r.id), L = this.c.inv();
                s.billTo = L.customers.find((x) => x.name === s.account)?.id ?? L.addCustomer({ name: s.account, currency: L.base, terms: "net_30" }).id;
                this.pick = r.id;
                for (const q of ["account", "start", "nseats", "unit", "notice"])
                    f[q] = "";
            }
        }
        else if (k === "inputs") {
            const s = this.sub();
            if (!s)
                return true;
            const o = {};
            for (const [key, name] of [["seats", "activeSeats"], ["cases", "urgentCases"], ["over", "overdueDays"]])
                if ((f[key] ?? "").trim())
                    o[name] = this.whole(key);
            if ((f["touch"] ?? "").trim())
                o["lastTouch"] = (f["touch"] ?? "").trim();
            if (this.said(X.setInputs(s.id, o, who), "cs_ok_inputs"))
                for (const q of ["seats", "cases", "over", "touch"])
                    f[q] = "";
        }
        else if (k === "onboard") {
            if (this.c.portfolio?.() && !X.projects) {
                const P = this.c.portfolio();
                P.roles.set(who, "owner");
                X.projects = csProjectsFor(P, P.portfolios[0]?.id ?? P.addPortfolio(this.t("cs_sample_portfolio"), who, who).id, who);
            }
            if (this.said(X.startOnboarding(v, (f["obstart"] ?? "").trim() || this.c.today, who, Object.fromEntries(SUCCESS.onboarding.template.map((s) => [s.id, this.t(`cs_step_${s.id}`)]))), "cs_ok_onboarding"))
                f["obstart"] = "";
        }
        else if (k === "step")
            this.said(X.markStep(v, (parts[4] ?? ""), this.c.today, who), "cs_ok_step");
        else if (k === "goal") {
            const s = this.sub();
            if (s && this.said(X.addGoal({ sub: s.id, text: f["gtext"] ?? "", measure: f["gmeasure"] ?? "", target: f["gtarget"] ?? "", due: (f["gdue"] ?? "").trim() }, who), "cs_ok_goal"))
                for (const q of ["gtext", "gmeasure", "gtarget", "gdue"])
                    f[q] = "";
        }
        else if (k === "achieve")
            this.said(X.achieve(v, f[`ev:${v}`] ?? "", who), "cs_ok_goal_done");
        else if (k === "run") {
            const made = X.run(this.c.today);
            this.note = { ok: true, text: this.t("cs_ok_run", { n: made.length }) };
        }
        else if (k === "record")
            this.open = `rec:${v}`;
        else if (k === "dorecord") {
            const out = (f["outcome"] ?? SUCCESS.renewal.outcomes[0]);
            const seats = (f["rseats"] ?? "").trim() ? this.whole("rseats") : undefined, unit = (f["runit"] ?? "").trim() ? parseAmount((f["runit"] ?? "").trim(), 2) ?? Number.NaN : undefined;
            const r = X.record(v, { outcome: out, ...(seats === undefined ? {} : { seats }), ...(unit === undefined ? {} : { unit }), reason: f["rwhy"] ?? "", evidence: f["rev"] ?? "", ...((f["rnotice"] ?? "").trim() ? { noticeDay: (f["rnotice"] ?? "").trim() } : {}) }, who);
            if (this.said(r, "cs_ok_recorded")) {
                this.open = "";
                for (const q of ["rseats", "runit", "rwhy", "rev", "rnotice"])
                    f[q] = "";
            }
        }
        else if (k === "approve")
            this.said(X.approve(v, who), "cs_ok_approved");
        else if (k === "expand") {
            const r = X.addExpansion({ sub: f["xsub"] ?? X.subs.find((s) => s.state === "active" || s.state === "renewing")?.id ?? "", seats: this.whole("xseats"), from: (f["xfrom"] ?? "").trim(), reason: f["xwhy"] ?? "" }, who);
            if (this.said(r, "cs_ok_expansion", { amount: this.c.money(r.value ?? 0) }))
                for (const q of ["xseats", "xfrom", "xwhy"])
                    f[q] = "";
        }
        else if (k === "win")
            this.said(X.win(v, who), "cs_ok_won");
        else if (k === "lose")
            this.said(X.lose(v, f["xwhy"] || this.t("cs_lost"), who), "cs_ok_lost");
        else if (k === "books")
            this.said(X.sendToBooks(v, who), "cs_ok_books");
        else if (k === "xbooks")
            this.said(X.sendExpansion(v, who), "cs_ok_books");
        else if (k === "bill" || k === "xbill") {
            const r = k === "bill" ? X.bill(v, who) : X.billExpansion(v, who);
            if (r.ok) {
                const res = this.c.inv().issue(r.id, who);
                this.said(res, res.id === "awaiting_approval" ? "cs_ok_bill_waiting" : "cs_ok_billed");
            }
            else
                this.said(r, "");
        }
        else if (k === "invok")
            this.said(this.c.inv().approve(v, who === "u-lead" ? "u-jean" : who), "cs_ok_billed");
        return true;
    }
    input(key, value) {
        if (!key.startsWith("of:cs:"))
            return false;
        const rest = key.slice(6);
        if (rest === "who") {
            this.who = value;
            this.note = null;
            this.open = "";
        }
        else if (rest === "pick") {
            this.pick = value;
            this.note = null;
        }
        else if (rest.startsWith("f:"))
            this.f[rest.slice(2)] = value;
        return true;
    }
}
