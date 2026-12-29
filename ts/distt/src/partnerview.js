/** The partner channel on screen (enterprise step 9; catalog/partners.v1.json; Johnny's CRM-06): the programme's tiers, partners
 *  onboarded step by step, deal registrations with their conflicts and decisions, channel conflicts on protected customers, monthly
 *  fee statements, the partner portal as a partner's person sees it, and LynkAcc's door to partner fees. Pages are drawn only here
 *  from LynkCRM's partner engine (ts/src/partnerlive.ts). Words live in web/office (prefix pt_). The host binds data-act (of:pt:...)
 *  and data-in (of:pt:...). */
import { LivePartners, PT_KINDS, PT_TIERS, PT_STEPS, PT_REASONS, PT_ROLES, PT_STATES, PT_DECLINE_REASONS, PT_PROOF_KINDS, PT_POST_KINDS, PT_REMOVE_REASONS } from "./partnerlive.js";
import { SandboxPayoutRail } from "./explive.js";
import { ACC_PEOPLE } from "./accview.js";
import { noticeHtml } from "./errorbox.js";
import { PARTNER_PROGRAMME } from "./partners.generated.js";
import { DataGrid } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { businessCurrency, glDecimals } from "./glcore.js";
import { hintFor } from "./hints.js";
/** LynkCRM's four pages and LynkAcc's door. */
export const PT_PAGES = ["crm_partners", "crm_registrations", "crm_partner_fees", "crm_partner_portal", "acc_partner_fees", "crm_partner_leads", "crm_partner_funds", "crm_partner_community"];
/** Words that already exist elsewhere in LynkOmni with the same meaning are reused, never written twice. */
const PT_SAME = {
    pt_accept: "cm_accept",
    pt_allowed: "pa_allowed",
    pt_approve_statement: "so_approve",
    pt_col_accepted: "so_q_accepted",
    pt_col_amount: "of_col_amount",
    pt_col_answer_in: "pt_answer_times",
    pt_col_budget: "of_col_budget",
    pt_col_by: "ct_col_by",
    pt_col_claim: "ex_col_claim",
    pt_col_country: "fb_kind_country",
    pt_col_currency: "gl_f_currency",
    pt_col_customer: "of_customer",
    pt_col_day: "sc_f_day",
    pt_col_deal: "pl_f_deal",
    pt_col_from: "fa_f_day",
    pt_col_industry: "crl_f_industry",
    pt_col_kind: "tx_f_kind",
    pt_col_left: "fa_col_left",
    pt_col_month: "rv_f_month",
    pt_col_now: "fc_col_now",
    pt_col_offered: "cc_col_offered",
    pt_col_partner: "dl_tr_partner",
    pt_col_product: "gl_dim_product",
    pt_col_proposed: "po_st_proposed",
    pt_col_quarter: "cm_f_quarter",
    pt_col_reason: "pa_f_why",
    pt_col_ref: "acl_f_ref",
    pt_col_result: "fa_col_result",
    pt_col_role: "pa_f_role",
    pt_col_state: "of_col_state",
    pt_col_statement: "pa_did_statement",
    pt_col_step: "fw_step",
    pt_col_steps: "cs_onboarding",
    pt_col_text: "sd_col_text",
    pt_col_tier: "gw_col_tier",
    pt_col_total: "of_total",
    pt_col_what: "pa_col_did",
    pt_col_who: "of_col_who",
    pt_col_won: "cs_won",
    pt_cs_approved: "of_state_approved",
    pt_cs_paid: "bu_p_paid",
    pt_cs_posted: "rv_in_books",
    pt_cs_rejected: "so_q_rejected",
    pt_cs_sent: "pt_fs_sent",
    pt_decline: "wk_decline",
    pt_dr_other: "so_ret_other",
    pt_fs_approved: "so_q_approved",
    pt_fs_draft: "bu_run_prepared",
    pt_fs_paid: "bu_p_paid",
    pt_fs_posted: "rv_in_books",
    pt_ls_accepted: "so_q_accepted",
    pt_ls_declined: "pt_col_declined",
    pt_n_days: "so_days",
    pt_none: "so_none",
    pt_nothing_held: "iv_none_waiting",
    pt_ok_sent: "bu_ok_sent",
    pt_onboarding: "cs_onboarding",
    pt_out_rejected: "so_q_rejected",
    pt_pk_invoice: "of_doc_invoice",
    pt_pk_report: "gl_f_report",
    pt_pkind_question: "fb_col_question",
    pt_post: "cs_to_books",
    pt_ps_active: "rv_st_active",
    pt_ps_invited: "pa_did_invite",
    pt_ps_waiting: "bu_s_pending",
    pt_pst_held: "pt_held",
    pt_pst_removed: "pt_ps_removed",
    pt_pst_shown: "fc_shown",
    pt_reason_other: "so_ret_other",
    pt_refused: "pa_refused",
    pt_reject_claim: "cm_reject",
    pt_remove_post: "gl_remove",
    pt_rr_other: "so_ret_other",
    pt_rs_rejected: "so_q_rejected",
    pt_s_product_1: "fc_s_deal_1",
    pt_show_post: "sc_show",
    pt_st_active: "rv_st_active",
    pt_st_applied: "cs_onboarding",
    pt_st_declined: "wf_lv_declined",
    pt_st_ended: "fa_ls_ended",
    pt_their_funds: "of_page_crm_partner_funds",
    pt_view_as: "pa_as_buyer",
    pt_why_role: "cs_why_role",
    pt_why_state: "rv_why_state"
};
const prtEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const prtPct = (bp) => `${(bp / 100).toFixed(bp % 100 ? 2 : 0)}%`;
const PT_STATE_CHIP = { applied: "queued", active: "confirmed", suspended: "sent", ended: "accepted", declined: "failed" };
const PT_REG_CHIP = { submitted: "queued", conflict: "sent", approved: "confirmed", converted: "confirmed", rejected: "failed", expired: "accepted" };
/** What a partner's person did, in words: the customer portal's words where they mean the same. */
const PT_DID = { apply: "pt_did_apply", see: "pa_did_view", registration: "pa_did_view", register: "pt_did_register", invite: "pa_did_invite", join: "pa_did_join", role: "pa_did_role",
    accept_lead: "pt_did_accept_lead", decline_lead: "pt_did_decline_lead", claim: "pt_did_claim", post: "pt_did_post", report: "pt_did_report", community: "pt_did_community", api_in: "pt_did_api_in", api_out: "pt_did_api_out" };
const PT_FEE_CHIP = { draft: "queued", approved: "accepted", posted: "accepted", sent: "sent", paid: "confirmed" };
const PT_LEAD_CHIP = { offered: "sent", accepted: "confirmed", declined: "failed", expired: "accepted" };
const PT_CLAIM_CHIP = { submitted: "queued", approved: "accepted", rejected: "failed", posted: "accepted", sent: "sent", paid: "confirmed" };
const PT_POST_CHIP = { held: "queued", shown: "confirmed", removed: "failed" };
export class PtView {
    c;
    who = "u-jean";
    note = null;
    sampleOn = false;
    f = {};
    probs = {};
    open = "";
    reg = "";
    stmt = "";
    portalAs = "";
    grids = {};
    boundTo = null;
    E;
    constructor(c) {
        this.c = c;
    }
    t = (k, v) => this.c.t(PT_SAME[k] ?? k, v);
    m = (n) => prtEsc(this.c.money(n));
    /** The engine follows LynkCRM's deals; the payment partner is its sandbox until a partner is signed. */
    get X() {
        const d = this.c.deals();
        if (d !== this.boundTo || !this.E) {
            this.boundTo = d;
            this.E = new LivePartners(this.c.crm(), d);
            this.E.rail = new SandboxPayoutRail();
            this.sampleOn = false;
            this.open = "";
            this.reg = "";
            this.stmt = "";
            this.portalAs = "";
        }
        return this.E;
    }
    books() { return this.c.books?.() ?? null; }
    role(id = this.who) { return ACC_PEOPLE.find((p) => p.id === id)?.role ?? ""; }
    boss() { return this.role() === "owner" || this.role() === "manager"; }
    person(id) { const p = ACC_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : id.startsWith("portal:") ? id.slice(7) : (this.X.person(id)?.account ?? id); }
    title(page) { return this.t(`of_page_${page}`); }
    month() { return (this.f["month"] ?? "").trim() || this.lastMonth(); }
    lastMonth() { const d = new Date(`${this.c.today.slice(0, 7)}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); }
    // ---- parts -------------------------------------------------------------------------------------------------------------------
    top(page) {
        const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
        const who = `<label class="of-field acl-who" for="ptWho"><span>${prtEsc(this.t("acl_working_as"))}</span><select id="ptWho" data-in="of:pt:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${prtEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
        return `<h1>${prtEsc(this.title(page))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${prtEsc(this.t("pt_sample_on"))}</span></p>` : ""}<div class="acl-form">${who}</div>${n}<p class="note">${prtEsc(this.t(`pt_rule_${page}`))}</p>`;
    }
    btn(act, word, cls = "secondary", vars) { return `<button class="${cls}" data-act="of:pt:${prtEsc(act)}">${prtEsc(this.t(word, vars))}</button>`; }
    field(id, key, label, hint, mode = "text") {
        return `<label class="of-field" for="${id}"><span>${prtEsc(this.t(label))}</span><input id="${id}" data-in="of:pt:f:${key}" inputmode="${mode}" autocomplete="off" value="${prtEsc(this.f[key] ?? "")}" placeholder="${prtEsc(this.t("of_grid_eg", { x: hint.startsWith("fmt:") ? hintFor(hint.slice(4), this.c.t) : this.t(hint) }))}"></label>`;
    }
    select(id, key, label, opts, fallback) {
        const v = this.f[key] ?? fallback ?? opts[0]?.[0] ?? "";
        return `<label class="of-field" for="${id}"><span>${prtEsc(this.t(label))}</span><select id="${id}" data-in="of:pt:f:${key}">${opts.map(([a, b]) => `<option value="${prtEsc(a)}"${a === v ? " selected" : ""}>${prtEsc(b)}</option>`).join("")}</select></label>`;
    }
    table(head, rows, num = []) {
        const h = head.map((x) => this.t(x));
        return `<div class="dg-wrap${h.length >= 4 ? " acl-wrap acl-wide" : ""}"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${prtEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${prtEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    acts(list) { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
    section(title, body, rule) { return `<section class="of-form"><h2>${prtEsc(this.t(title))}</h2>${rule ? `<p class="note">${prtEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
    none(word = "pt_none") { return `<p class="note">${prtEsc(this.t(word))}</p>`; }
    said(r, okWord, vars = {}) { this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(r.why ?? "acl_why_state") }; return r.ok; }
    state(chip, word) { return `${this.c.chip(chip)} ${prtEsc(this.t(word))}`; }
    partnerName(id) { return this.X.partner(id)?.name ?? id; }
    partnerOpts(active = true) { return this.X.partners.filter((p) => !active || p.state === "active").map((p) => [p.id, p.name]); }
    grid() {
        const fresh = new DataGrid("ptg_tiers", [
            { key: "tier", label: "pt_col_tier", kind: "choice", options: PT_TIERS.map((x) => [x, this.t(`pt_tier_${x}`)]) },
            { key: "min_won", label: "pt_col_min_won", kind: "amount", format: "amount" },
            { key: "days", label: "pt_col_days", kind: "text", hint: "ex_hint_late_days" },
            { key: "fee", label: "pt_col_fee", kind: "text", hint: "of_hint_percent" },
            { key: "discount", label: "pt_col_discount", kind: "text", hint: "of_hint_percent" }
        ], 4);
        const old = this.grids["ptg_tiers"];
        if (old)
            fresh.rows = old.rows;
        else
            fresh.rows = this.tierRows(); // one row per tier, with today's values to change in place
        this.grids["ptg_tiers"] = fresh;
        return fresh;
    }
    /** The four tiers as rows of the tiers table: today's values when the programme exists, else only the tier names. */
    tierRows() {
        const P = this.X.programme, dec = (n) => `${Math.trunc(n / 100)}.${String(n % 100).padStart(2, "0")}`;
        return PT_TIERS.map((t) => { const b = P?.tiers[t]; return b ? { tier: t, min_won: dec(b.min_won), days: String(b.protection_days), fee: dec(b.fee_bp), discount: dec(b.discount_bp) } : { tier: t, min_won: "", days: "", fee: "", discount: "" }; });
    }
    empty(page) {
        return `${this.top(page)}<div class="of-empty"><p>${prtEsc(this.t("pt_no_programme"))}</p><p class="note">${prtEsc(this.t("pt_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}${page !== "crm_partners" && this.boss() ? this.btn("go:crm_partners", "of_page_crm_partners") : ""}</div></div>`;
    }
    // ---- pages ---------------------------------------------------------------------------------------------------------------------
    draw(page) {
        if (!this.X.programme && page !== "crm_partners")
            return this.empty(page);
        switch (page) {
            case "crm_partners": return this.partnersPage();
            case "crm_registrations": return this.registrationsPage();
            case "crm_partner_fees": return this.feesPage();
            case "crm_partner_portal": return this.portalPage();
            case "acc_partner_fees": return this.accPage();
            case "crm_partner_leads": return this.leadsPage();
            case "crm_partner_funds": return this.fundsPage();
            case "crm_partner_community": return this.communityPage();
            default: return "";
        }
    }
    tierTable() {
        const P = this.X.programme;
        if (!P)
            return this.none("pt_no_programme");
        return this.table(["pt_col_tier", "pt_col_min_won", "pt_col_days", "pt_col_fee", "pt_col_discount"], PT_TIERS.map((x) => { const b = P.tiers[x]; return [prtEsc(this.t(`pt_tier_${x}`)), this.m(b.min_won), prtEsc(String(b.protection_days)), prtEsc(prtPct(b.fee_bp)), prtEsc(prtPct(b.discount_bp))]; }), [1, 2, 3, 4]);
    }
    partnersPage() {
        const X = this.X, P = X.programme;
        const setup = this.boss() ? `<div class="acl-form">${this.field("ptCur", "currency", "pt_col_currency", "pl_hint_currency")}</div>${this.grid().html(this.t, prtEsc, "of:pt:grid", this.probs["ptg_tiers"] ?? [])}<div class="acl-acts">${this.btn("programme", "pt_save_programme", "primary")}</div>` : "";
        const programme = this.section("pt_programme", `${P ? `<p class="note">${prtEsc(this.t("pt_currency_is", { c: P.currency }))}</p>` : ""}${this.tierTable()}${setup}`, "pt_programme_rule");
        if (!P)
            return `${this.top("crm_partners")}${programme}<div class="acl-acts">${this.btn("sample", "wf_load_sample")}</div>`;
        const list = X.partners.map((p) => [`<strong>${prtEsc(p.name)}</strong><br><span class="note"><bdi>${prtEsc(p.id)}</bdi> · ${prtEsc(this.t(`pt_kind_${p.kind}`))} · <bdi>${prtEsc(p.country)}</bdi></span>`, this.state(PT_STATE_CHIP[p.state], `pt_st_${p.state}`), prtEsc(this.t(`pt_tier_${p.tier}`)),
            prtEsc(this.t("pt_steps_done", { n: PT_STEPS.length - X.missingSteps(p).length, of: PT_STEPS.length })), this.acts([this.btn(`open:${p.id}`, this.open === p.id ? "wf_hide" : "cm_details", "link")])]);
        const add = this.boss() ? `<h3>${prtEsc(this.t("pt_add"))}</h3><div class="acl-form">${this.field("ptName", "pname", "pt_col_partner", "pt_hint_partner")}${this.select("ptKind", "pkind", "pt_col_kind", PT_KINDS.map((k) => [k, this.t(`pt_kind_${k}`)]))}${this.field("ptCountry", "pcountry", "pt_col_country", "pl_hint_country")}</div><div class="acl-acts">${this.btn("add", "pt_add", "primary")}</div>` : "";
        const open = X.partner(this.open);
        let detail = "";
        if (open) {
            const steps = this.table(["pt_col_step", "pt_col_ref", "pt_col_by"], PT_STEPS.map((s) => { const d = open.steps[s]; return [prtEsc(this.t(`pt_step_${s}`)), d ? prtEsc(d.ref) : prtEsc(this.t("pt_not_yet")), d ? `${prtEsc(this.person(d.by))}<br><span class="note"><bdi>${prtEsc(d.at)}</bdi></span>` : "—"]; }));
            const record = open.state === "applied" && this.boss() ? `<div class="acl-form">${this.select("ptStep", "step", "pt_col_step", PT_STEPS.map((s) => [s, this.t(`pt_step_${s}`)]), X.missingSteps(open)[0])}${this.field("ptRef", "ref", "pt_col_ref", "pt_hint_ref")}</div><div class="acl-acts">${this.btn("step", "pt_record_step")}${this.btn("approve", "pt_approve", "primary")}</div><div class="acl-form">${this.field("ptDecline", "decline", "pt_col_reason", "pt_hint_reason")}</div><div class="acl-acts">${this.btn("decline", "pt_decline")}</div>` : "";
            const moves = (({ active: ["suspended", "ended"], suspended: ["active", "ended"] })[open.state] ?? []);
            const change = moves.length && this.boss() ? `<div class="acl-form">${this.select("ptTo", "to", "pt_col_state", moves.map((s) => [s, this.t(`pt_st_${s}`)]))}${this.field("ptWhy", "why", "pt_col_reason", "pt_hint_reason")}</div><div class="acl-acts">${this.btn("state", "pt_change_state")}</div>` : "";
            const ppl = X.people.filter((p) => p.partner === open.id && p.state !== "removed");
            const people = `${ppl.length ? this.table(["pt_col_account", "pt_col_role", "pt_col_state"], ppl.map((p) => [`<bdi>${prtEsc(p.account)}</bdi>`, prtEsc(this.t(`pt_role_${p.role}`)), prtEsc(this.t(`pt_ps_${p.state}`))])) : this.none("pt_no_people")}${open.state === "active" && this.boss() ? `<div class="acl-form">${this.field("ptAcct", "acct", "pt_col_account", "fmt:username")}${this.select("ptRole", "role", "pt_col_role", PT_ROLES.map((r) => [r, this.t(`pt_role_${r}`)]))}</div><div class="acl-acts">${this.btn("invite", "pt_invite")}</div>` : ""}`;
            const history = open.tiers.length ? this.table(["pt_col_tier", "pt_col_from", "pt_col_by", "pt_col_reason"], open.tiers.map((x) => [prtEsc(this.t(`pt_tier_${x.tier}`)), `<bdi>${prtEsc(x.from)}</bdi>`, prtEsc(this.person(x.by)), prtEsc(x.reason || "—")])) : "";
            detail = this.section("pt_onboarding", `<p><strong>${prtEsc(open.name)}</strong></p>${open.reason ? `<p class="note">${prtEsc(open.reason)}</p>` : ""}${steps}${record}${change}<h3>${prtEsc(this.t("pt_people"))}</h3>${people}${history}`, "pt_onboarding_rule");
        }
        const review = X.tierReview();
        const tiers = this.section("pt_tier_review", `${review.length ? this.table(["pt_col_partner", "pt_col_won", "pt_col_now", "pt_col_proposed"], review.map((r) => [prtEsc(this.partnerName(r.partner)), this.m(r.won), prtEsc(this.t(`pt_tier_${r.now}`)), prtEsc(this.t(`pt_tier_${r.proposed}`))]), [1]) : this.none("pt_no_active")}${review.length && this.boss() ? `<div class="acl-form">${this.select("ptTp", "tp", "pt_col_partner", this.partnerOpts())}${this.select("ptTt", "tt", "pt_col_tier", PT_TIERS.map((x) => [x, this.t(`pt_tier_${x}`)]))}${this.field("ptTr", "tr", "pt_col_reason", "pt_hint_reason")}</div><div class="acl-acts">${this.btn("tier", "pt_set_tier")}</div>` : ""}`, "pt_tier_rule");
        return `${this.top("crm_partners")}${programme}${this.section("pt_partners", `${list.length ? this.table(["pt_col_partner", "pt_col_state", "pt_col_tier", "pt_col_steps", "of_col_action"], list) : this.none("pt_no_partners")}${add}`)}${detail}${tiers}`;
    }
    regRow(r) {
        return [`<strong><bdi>${prtEsc(r.id)}</bdi></strong> · ${prtEsc(this.partnerName(r.partner))}`, `${prtEsc(r.customer.name)}<br><span class="note"><bdi>${prtEsc(r.customer.country)}</bdi> · ${prtEsc(r.product)}</span>`,
            prtEsc(this.c.money(r.amount)) + (r.currency !== this.X.programme?.currency ? ` <bdi>${prtEsc(r.currency)}</bdi>` : ""), this.state(PT_REG_CHIP[r.state], `pt_rs_${r.state}`),
            r.expires ? `<bdi>${prtEsc(r.expires)}</bdi>` : "—", this.acts([this.btn(`reg:${r.id}`, this.reg === r.id ? "wf_hide" : "cm_details", "link")])];
    }
    registrationsPage() {
        const X = this.X, active = this.partnerOpts();
        const form = active.length ? `<div class="acl-form">${this.select("ptRp", "rp", "pt_col_partner", active)}${this.field("ptRc", "rcust", "pt_col_customer", "rv_hint_customer")}${this.field("ptRco", "rcountry", "pt_col_country", "pl_hint_country")}${this.field("ptRi", "rind", "pt_col_industry", "crl_hint_industry")}${this.field("ptRpr", "rprod", "pt_col_product", "pl_hint_product")}${this.field("ptRa", "ramount", "pt_col_amount", "co_hint_amount", "decimal")}${this.field("ptRcur", "rcur", "pt_col_currency", "pl_hint_currency")}${this.field("ptRd", "rclose", "pt_col_close", "of_hint_date")}</div><div class="acl-acts">${this.btn("register", "pt_register", "primary")}</div>` : this.none("pt_no_active");
        const list = X.regs.slice().reverse().map((r) => this.regRow(r));
        const r = X.reg(this.reg);
        let detail = "";
        if (r) {
            const conf = r.conflicts.length ? this.table(["pt_col_with", "pt_col_what"], r.conflicts.map((c) => c.kind === "deal" ? [prtEsc(this.t("pt_own_deal")), prtEsc(this.X.deals.deal(Number(c.ref))?.name ?? c.ref)] : [prtEsc(this.t("pt_other_reg")), `<bdi>${prtEsc(c.ref)}</bdi> · ${prtEsc(this.partnerName(X.reg(c.ref)?.partner ?? ""))}`])) : this.none("pt_no_conflicts");
            const facts = this.table(["pt_col_by", "pt_col_fee", "pt_col_discount", "pt_col_share", "pt_col_outcome"], [[prtEsc(this.person(r.by)), prtEsc(prtPct(r.fee_bp)), prtEsc(prtPct(r.discount_bp)), prtEsc(prtPct(r.share_bp)), prtEsc(r.outcome ? this.t(`pt_out_${r.outcome}`) : "—") + (r.reason ? `<br><span class="note">${prtEsc(PT_REASONS.includes(r.reason) ? this.t(`pt_reason_${r.reason}`) : r.reason)}</span>` : "")]], [1, 2, 3]);
            const dealConf = r.conflicts.filter((c) => c.kind === "deal");
            const decide = ["submitted", "conflict"].includes(r.state) && this.boss() ? `<h3>${prtEsc(this.t("pt_decide"))}</h3><div class="acl-form">${this.select("ptOut", "out", "pt_col_outcome", ["partner", "co_sell", "direct", "rejected"].map((o) => [o, this.t(`pt_out_${o}`)]))}${this.select("ptRr", "rreason", "pt_col_reason", [["", this.t("pt_reason_written")], ...PT_REASONS.map((x) => [x, this.t(`pt_reason_${x}`)])])}${this.field("ptRw", "rwhy", "pt_col_note", "pt_hint_reason")}${this.field("ptSh", "share", "pt_col_share", "of_hint_percent", "decimal")}${dealConf.length ? this.select("ptDl", "rdeal", "pt_col_deal", dealConf.map((c) => [c.ref, this.X.deals.deal(Number(c.ref))?.name ?? c.ref])) : ""}</div><div class="acl-acts">${this.btn("decide", "pt_decide", "primary")}</div>` : "";
            const after = r.state === "approved" && this.boss() ? `<div class="acl-form">${this.field("ptEx", "exwhy", "pt_col_reason", "pt_hint_reason")}</div><div class="acl-acts">${this.btn("extend", "pt_extend")}${this.btn("convert", "pt_convert", "primary")}</div>` : "";
            detail = this.section("pt_registration", `<p><strong><bdi>${prtEsc(r.id)}</bdi></strong> · ${prtEsc(r.customer.name)}</p>${facts}<h3>${prtEsc(this.t("pt_conflicts"))}</h3>${conf}${decide}${after}`, "pt_decide_rule");
        }
        const cc = X.conflicts.slice().reverse().map((c) => {
            const g = X.reg(c.reg), d = X.deals.deal(c.deal);
            return [`<bdi>${prtEsc(c.id)}</bdi>`, `${prtEsc(this.partnerName(g?.partner ?? ""))}<br><span class="note"><bdi>${prtEsc(c.reg)}</bdi></span>`, `${prtEsc(d?.name ?? String(c.deal))}<br><span class="note">${prtEsc(this.person(d?.owner ?? ""))} · ${prtEsc(this.t(`of_stage_${d?.stage ?? "new"}`))}</span>`,
                c.state === "open" ? this.state("sent", "pt_cc_open") : `${this.state("confirmed", `pt_out_${c.outcome}`)}<br><span class="note">${prtEsc(c.reason)}</span>`];
        });
        const open = X.conflicts.filter((c) => c.state === "open");
        const settle = open.length && this.boss() ? `<div class="acl-form">${this.select("ptCc", "cc", "pt_col_conflict", open.map((c) => [c.id, `${c.id} · ${X.deals.deal(c.deal)?.name ?? c.deal}`]))}${this.select("ptCo", "cout", "pt_col_outcome", ["partner", "co_sell", "direct"].map((o) => [o, this.t(`pt_out_${o}`)]))}${this.field("ptCs", "cshare", "pt_col_share", "of_hint_percent", "decimal")}${this.field("ptCw", "cwhy", "pt_col_reason", "pt_hint_reason")}</div><div class="acl-acts">${this.btn("settle", "pt_settle", "primary")}</div>` : "";
        const conflicts = this.section("pt_channel_conflicts", `${cc.length ? this.table(["pt_col_conflict", "pt_col_partner", "pt_col_deal", "pt_col_state"], cc) : this.none("pt_no_conflicts")}${settle}<div class="acl-acts">${this.btn("sweep", "pt_sweep")}</div>`, "pt_conflict_rule");
        return `${this.top("crm_registrations")}${this.section("pt_new_registration", form, "pt_register_rule")}${this.section("pt_registrations", list.length ? this.table(["pt_col_registration", "pt_col_customer", "pt_col_amount", "pt_col_state", "pt_col_protected", "of_col_action"], list, [2]) : this.none("pt_no_regs"))}${detail}${conflicts}`;
    }
    feesPage() {
        const X = this.X, month = this.month(), books = this.books();
        const prep = this.boss() && X.partners.length ? `<div class="acl-form">${this.field("ptMo", "month", "pt_col_month", "co_hint_month")}${this.select("ptFp", "fp", "pt_col_partner", this.partnerOpts(false))}</div><div class="acl-acts">${this.btn("prepare", "pt_prepare", "primary")}</div>` : "";
        const soon = X.partners.filter((p) => p.state === "active").flatMap((p) => X.earned(p.id, this.c.today.slice(0, 7)).lines.map((l) => [prtEsc(p.name), `<bdi>${prtEsc(l.reg)}</bdi>`, this.m(l.amount), prtEsc(prtPct(l.fee_bp)), prtEsc(prtPct(l.share_bp)), this.m(l.fee) + (l.protected ? `<br><span class="note">${prtEsc(this.t("pt_protected_fee"))}</span>` : "")]));
        const list = X.statements.slice().reverse().map((s) => {
            const a = [this.btn(`stmt:${s.id}`, this.stmt === s.id ? "wf_hide" : "cm_details", "link")];
            if (this.boss()) {
                if (s.state === "draft")
                    a.push(this.btn(`approve_s:${s.id}`, "pt_approve_statement", "primary"));
                if (s.state === "approved" && books)
                    a.push(this.btn(`post:${s.id}`, "pt_post", "primary"));
                if ((s.state === "approved" && !books) || (s.state === "posted" && books))
                    a.push(this.btn(`pay:${s.id}`, "pt_pay"));
                if (s.state === "sent")
                    a.push(this.btn(`confirm:${s.payRef}`, "py_partner_confirms"));
            }
            return [`<bdi>${prtEsc(s.id)}</bdi> · ${prtEsc(this.partnerName(s.partner))}`, `<bdi>${prtEsc(s.month)}</bdi>`, this.m(s.total), this.state(PT_FEE_CHIP[s.state], `pt_fs_${s.state}`), this.acts(a)];
        });
        const s = X.statement(this.stmt);
        const lines = s ? this.section("pt_statement", `${this.table(["pt_col_registration", "pt_col_won", "pt_col_amount", "pt_col_fee", "pt_col_share", "pt_col_earned"], s.lines.map((l) => [`<bdi>${prtEsc(l.reg)}</bdi>${l.protected ? `<br><span class="note">${prtEsc(this.t("pt_protected_fee"))}</span>` : ""}`, `<bdi>${prtEsc(l.won)}</bdi>`, this.m(l.amount), prtEsc(prtPct(l.fee_bp)), prtEsc(prtPct(l.share_bp)), this.m(l.fee)]), [2, 3, 4, 5])}${s.apart.length ? `<h3>${prtEsc(this.t("pt_apart"))}</h3><p class="note">${prtEsc(this.t("pt_apart_rule"))}</p>${this.table(["pt_col_registration", "pt_col_amount"], s.apart.map((x) => [`<bdi>${prtEsc(x.reg)}</bdi>`, `${prtEsc(this.c.money(x.amount))} <bdi>${prtEsc(x.currency)}</bdi>`]), [1])}` : ""}<p class="note">${prtEsc(this.t("pt_prepared_by", { a: this.person(s.preparedBy), b: s.approvedBy ? this.person(s.approvedBy) : "—" }))}</p>`) : "";
        return `${this.top("crm_partner_fees")}${this.section("pt_earning", soon.length ? this.table(["pt_col_partner", "pt_col_registration", "pt_col_amount", "pt_col_fee", "pt_col_share", "pt_col_earned"], soon, [2, 3, 4, 5]) : this.none("pt_nothing_yet"), "pt_earning_rule")}${this.section("pt_statements", `${prep}${list.length ? this.table(["pt_col_statement", "pt_col_month", "pt_col_total", "pt_col_state", "of_col_action"], list, [2]) : this.none("pt_no_statements")}`, "pt_fees_rule")}${lines}`;
    }
    portalPage() {
        const X = this.X, ppl = X.people.filter((p) => p.state === "active");
        if (!ppl.length)
            return `${this.top("crm_partner_portal")}${this.none("pt_no_people")}`;
        const as = X.person(this.portalAs)?.state === "active" ? this.portalAs : ppl[0].id;
        const pick = `<div class="acl-form"><label class="of-field" for="ptAs"><span>${prtEsc(this.t("pt_view_as"))}</span><select id="ptAs" data-in="of:pt:as">${ppl.map((p) => `<option value="${prtEsc(p.id)}"${p.id === as ? " selected" : ""}>${prtEsc(`${p.account} · ${this.partnerName(p.partner)}`)}</option>`).join("")}</select></label></div>`;
        const v = X.portal(as);
        if (!v.ok)
            return `${this.top("crm_partner_portal")}${pick}${noticeHtml(this.t, { level: "error", text: this.t(v.why), how: this.t("wf_fix") })}`;
        const w = v.view;
        const head = `<p><strong>${prtEsc(w.name)}</strong></p>${this.table(["pt_col_tier", "pt_col_days", "pt_col_fee", "pt_col_discount"], [[prtEsc(this.t(`pt_tier_${w.tier}`)), prtEsc(String(w.benefits?.protection_days ?? "—")), prtEsc(w.benefits ? prtPct(w.benefits.fee_bp) : "—"), prtEsc(w.benefits ? prtPct(w.benefits.discount_bp) : "—")]], [1, 2, 3])}`;
        const regs = w.registrations.length ? this.table(["pt_col_registration", "pt_col_customer", "pt_col_amount", "pt_col_state", "pt_col_protected"], w.registrations.map((r) => [`<bdi>${prtEsc(r.id)}</bdi>`, `${prtEsc(r.customer)}<br><span class="note"><bdi>${prtEsc(r.country)}</bdi> · ${prtEsc(r.product)}</span>`, this.m(r.amount),
            `${this.state(PT_REG_CHIP[r.state], `pt_rs_${r.state}`)}${r.reason ? `<br><span class="note">${prtEsc(this.t(`pt_reason_${r.reason}`))}</span>` : ""}`, r.expires ? `<bdi>${prtEsc(r.expires)}</bdi>` : "—"]), [2]) : this.none("pt_no_regs");
        const role = X.person(as).role, canReg = ["partner_admin", "partner_sales"].includes(role);
        const form = canReg ? `<h3>${prtEsc(this.t("pt_register"))}</h3><div class="acl-form">${this.field("ptPc", "pcust", "pt_col_customer", "rv_hint_customer")}${this.field("ptPco", "pcco", "pt_col_country", "pl_hint_country")}${this.field("ptPpr", "pprod", "pt_col_product", "pl_hint_product")}${this.field("ptPa", "pamount", "pt_col_amount", "co_hint_amount", "decimal")}${this.field("ptPd", "pclose", "pt_col_close", "of_hint_date")}</div><div class="acl-acts">${this.btn("pregister", "pt_register", "primary")}</div>` : `<p class="note">${prtEsc(this.t("pt_view_only_note"))}</p>`;
        const st = w.statements.length ? this.table(["pt_col_month", "pt_col_total", "pt_col_state"], w.statements.map((s) => [`<bdi>${prtEsc(s.month)}</bdi>`, this.m(s.total), this.state(PT_FEE_CHIP[s.state], `pt_fs_${s.state}`)]), [1]) : this.none("pt_no_statements");
        // only the partner's own people, each action in plain words
        const log = X.log.filter((l) => l.partner === w.partner && (!!X.person(l.who) || l.who.startsWith("portal:")) && PT_DID[l.what]).slice(-12).reverse();
        const audit = this.section("pt_log", log.length ? this.table(["pt_col_day", "pt_col_who", "pt_col_what", "pt_col_result"], log.map((l) => [`<bdi>${prtEsc(l.at)}</bdi>`, `<bdi>${prtEsc(this.person(l.who))}</bdi>`, prtEsc(this.t(PT_DID[l.what])), l.ok ? this.state("confirmed", "pt_allowed") : this.state("failed", "pt_refused")])) : this.none(), "pt_log_rule");
        return `${this.top("crm_partner_portal")}${pick}${this.section("pt_their_programme", head)}${this.section("pt_their_registrations", `${regs}${form}`)}${this.section("pt_their_statements", st)}${this.portalMore(as)}${audit}`;
    }
    quarter() { return (this.f["fq"] ?? "").trim() || `${this.c.today.slice(0, 4)}-Q${Math.floor((Number(this.c.today.slice(5, 7)) - 1) / 3) + 1}`; }
    choices(prefix, list) { return list.map((x) => [x, this.t(`${prefix}${x}`)]); }
    leadsPage() {
        const X = this.X;
        X.sweepLeads();
        const active = this.partnerOpts(), days = Array.from({ length: X.programme ? 7 : 0 }, (_, i) => [String(i + 1), this.t("pt_n_days", { n: i + 1 })]);
        const offer = this.boss() && active.length ? `<div class="acl-form">${this.select("ptLp", "lp", "pt_col_partner", active)}${this.field("ptLc", "lcust", "pt_col_customer", "rv_hint_customer")}${this.field("ptLco", "lcountry", "pt_col_country", "pl_hint_country")}${this.field("ptLpr", "lprod", "pt_col_product", "pl_hint_product")}${this.field("ptLa", "lamount", "pt_col_amount", "fmt:amount", "decimal")}${this.field("ptLcl", "lclose", "pt_col_close", "of_hint_date")}${this.select("ptLd", "ldays", "pt_col_answer_in", days, "2")}</div><div class="acl-acts">${this.btn("offer", "pt_offer", "primary")}</div>` : "";
        const rows = X.offers.slice().reverse().map((o) => [`${prtEsc(o.customer.name)}<br><span class="note"><bdi>${prtEsc(o.customer.country)}</bdi> · ${prtEsc(o.product)}</span>`, prtEsc(this.partnerName(o.partner)), this.m(o.amount),
            `<bdi>${prtEsc(o.offered)}</bdi>`, `<bdi>${prtEsc(o.due)}</bdi>`, `${this.state(PT_LEAD_CHIP[o.state], `pt_ls_${o.state}`)}${o.reason ? `<br><span class="note">${prtEsc(this.t(`pt_dr_${o.reason}`))}</span>` : ""}${o.reg ? `<br><span class="note"><bdi>${prtEsc(o.reg)}</bdi></span>` : ""}`]);
        const times = X.responseTimes().map((r) => [prtEsc(this.partnerName(r.partner)), prtEsc(String(r.offered)), prtEsc(String(r.accepted)), prtEsc(String(r.declined)), prtEsc(String(r.expired)), prtEsc(r.avgTenths === null ? "—" : this.t("pt_days_avg", { d: (r.avgTenths / 10).toFixed(1) }))]);
        return `${this.top("crm_partner_leads")}${this.section("pt_offer_lead", offer || this.none("pt_no_partners"), "pt_offer_rule")}${this.section("pt_offers", rows.length ? this.table(["pt_col_customer", "pt_col_partner", "pt_col_amount", "pt_col_offered", "pt_col_due", "pt_col_state"], rows, [2]) : this.none("pt_no_offers"))}${this.section("pt_answer_times", times.length ? this.table(["pt_col_partner", "pt_col_offers", "pt_col_accepted", "pt_col_declined", "pt_col_expired", "pt_col_avg"], times, [1, 2, 3, 4, 5]) : this.none("pt_no_offers"), "pt_answer_times_rule")}`;
    }
    claimRows(list, actions) {
        const books = this.books();
        return list.slice().reverse().map((c) => {
            const a = [];
            if (actions && this.boss()) {
                if (c.state === "submitted")
                    a.push(this.btn(`capprove:${c.id}`, "pt_approve_claim", "primary"), this.btn(`creject:${c.id}`, "pt_reject_claim"));
                if (c.state === "approved" && books)
                    a.push(this.btn(`cpost:${c.id}`, "pt_post", "primary"));
                if ((c.state === "approved" && !books) || (c.state === "posted" && books))
                    a.push(this.btn(`cpay:${c.id}`, "pt_pay"));
                if (c.state === "sent")
                    a.push(this.btn(`cconfirm:${c.payRef}`, "py_partner_confirms"));
            }
            return [`<bdi>${prtEsc(c.id)}</bdi> · ${prtEsc(this.partnerName(c.partner))}`, `${prtEsc(c.activity)}<br><span class="note"><bdi>${prtEsc(c.day)}</bdi></span>`, this.m(c.amount),
                prtEsc(c.proofs.map((x) => `${this.t(`pt_pk_${x.kind}`)} ${x.ref}`).join(" · ")), `${this.state(PT_CLAIM_CHIP[c.state], `pt_cs_${c.state}`)}${c.reason ? `<br><span class="note">${prtEsc(c.reason)}</span>` : ""}`, this.acts(a)];
        });
    }
    fundsPage() {
        const X = this.X, q = this.quarter(), active = this.partnerOpts();
        const funds = X.funds.filter((f) => f.quarter === q).map((f) => [prtEsc(this.partnerName(f.partner)), `<bdi>${prtEsc(f.quarter)}</bdi>`, this.m(f.amount), this.m(X.fundUsed(f.partner, f.quarter)), this.m(X.fundLeft(f.partner, f.quarter))]);
        const budget = this.boss() && active.length ? `<div class="acl-form">${this.select("ptFbp", "fbp", "pt_col_partner", active)}${this.field("ptFba", "fba", "pt_col_budget", "fmt:amount", "decimal")}</div><div class="acl-acts">${this.btn("fund", "pt_save_fund", "primary")}</div>` : "";
        const claim = (this.boss() || this.role() === "staff") && active.length ? `<h3>${prtEsc(this.t("pt_claim_for"))}</h3>${this.claimForm(active)}` : "";
        const reject = X.claims.some((c) => c.state === "submitted") && this.boss() ? `<div class="acl-form">${this.field("ptCr", "creason", "pt_col_reason", "pt_hint_reason")}</div>` : "";
        const rows = this.claimRows(X.claims.filter((c) => c.quarter === q), true);
        return `${this.top("crm_partner_funds")}<div class="acl-form">${this.field("ptFq", "fq", "pt_col_quarter", "fmt:quarter")}</div>${this.section("pt_funds", `${funds.length ? this.table(["pt_col_partner", "pt_col_quarter", "pt_col_budget", "pt_col_used", "pt_col_left"], funds, [2, 3, 4]) : this.none("pt_no_funds")}${budget}`, "pt_funds_rule")}${this.section("pt_claims", `${rows.length ? this.table(["pt_col_claim", "pt_col_activity", "pt_col_amount", "pt_col_proof", "pt_col_state", "of_col_action"], rows, [2]) : this.none("pt_no_claims")}${reject}${claim}`, "pt_claims_rule")}`;
    }
    claimForm(partners) {
        return `<div class="acl-form">${partners ? this.select("ptCp", "cp", "pt_col_partner", partners) : ""}${this.field("ptCa", "cact", "pt_col_activity", "pt_hint_activity")}${this.field("ptCd", "cday", "pt_col_day", "of_hint_date")}${this.field("ptCm", "camount", "pt_col_amount", "fmt:amount", "decimal")}${this.select("ptCk", "ckind", "pt_col_proof_kind", this.choices(`pt_pk_`, PT_PROOF_KINDS))}${this.field("ptCf", "cref", "pt_col_proof", "pt_hint_proof")}</div><div class="acl-acts">${this.btn(partners ? "claim" : "pclaim", "pt_send_claim", "primary")}</div>`;
    }
    postRow(x, actions, reporter = "") {
        const a = [];
        if (actions && this.boss()) {
            if (x.state === "held")
                a.push(this.btn(`show:${x.id}`, "pt_show_post", "primary"));
            if (x.state !== "removed")
                a.push(this.btn(`remove:${x.id}`, "pt_remove_post"));
        }
        if (reporter && x.state === "shown")
            a.push(this.btn(`report:${x.id}`, "pt_report_post", "link"));
        return [`${prtEsc(x.partner ? this.partnerName(x.partner) : this.t("pt_from_us"))}<br><span class="note">${prtEsc(this.t(`pt_pkind_${x.kind}`))}${x.tier ? ` · ${prtEsc(this.t("pt_for_tier", { t: this.t(`pt_tier_${x.tier}`) }))}` : ""}${x.parent ? ` · ${prtEsc(this.t("pt_reply"))}` : ""}</span>`,
            `<span class="pt-text">${prtEsc(x.text)}</span>`, `${this.state(PT_POST_CHIP[x.state], `pt_pst_${x.state}`)}${x.reason ? `<br><span class="note">${prtEsc(this.t(`pt_rr_${x.reason}`))}</span>` : ""}${x.reports ? `<br><span class="note">${prtEsc(this.t("pt_reports_n", { n: x.reports }))}</span>` : ""}`, this.acts(a)];
    }
    postForm(act) {
        return `<div class="acl-form">${this.select("ptPk", "pkind2", "pt_col_kind", this.choices(`pt_pkind_`, PT_POST_KINDS))}${this.select("ptPa", "paud", "pt_col_audience", this.choices(`pt_aud_`, ["all", "tier"]))}<label class="of-field" for="ptPt"><span>${prtEsc(this.t("pt_col_text"))}</span><textarea id="ptPt" rows="3" data-in="of:pt:f:ptext" data-draft placeholder="${prtEsc(this.t("of_grid_eg", { x: this.t("pt_hint_post") }))}">${prtEsc(this.f["ptext"] ?? "")}</textarea></label></div><div class="acl-acts">${this.btn(act, "pt_send_post", "primary")}</div>`;
    }
    communityPage() {
        const X = this.X, held = X.posts.filter((p) => p.state === "held"), shown = X.posts.filter((p) => p.state === "shown"), removed = X.posts.filter((p) => p.state === "removed");
        const reason = held.length || shown.length ? (this.boss() ? `<div class="acl-form">${this.select("ptRr", "rr", "pt_col_reason", this.choices(`pt_rr_`, PT_REMOVE_REASONS))}</div>` : "") : "";
        const table = (list) => this.table(["pt_col_from", "pt_col_text", "pt_col_state", "of_col_action"], list.map((x) => this.postRow(x, true)));
        return `${this.top("crm_partner_community")}${this.section("pt_held", `${held.length ? table(held) : this.none("pt_nothing_held")}${reason}`, "pt_held_rule")}${this.section("pt_shown", shown.length ? table(shown) : this.none("pt_no_posts"))}${removed.length ? this.section("pt_removed", table(removed)) : ""}${this.boss() ? this.section("pt_write_post", this.postForm("bpost"), "pt_write_rule") : ""}`;
    }
    /** The partner's person: offers to answer, funds and claims, the community and what their own CRM sent through the open API. */
    portalMore(as) {
        const X = this.X, p = X.person(as), rights = ({ partner_admin: ["leads", "funds", "community"], partner_sales: ["leads", "community"], view_only: [] })[p.role] ?? [];
        const offers = X.offers.filter((o) => o.partner === p.partner && o.state === "offered");
        const oRows = offers.map((o) => [`${prtEsc(o.customer.name)}<br><span class="note"><bdi>${prtEsc(o.customer.country)}</bdi> · ${prtEsc(o.product)}</span>`, this.m(o.amount), `<bdi>${prtEsc(o.due)}</bdi>`,
            this.acts(rights.includes("leads") ? [this.btn(`laccept:${o.id}`, "pt_accept", "primary"), this.btn(`ldecline:${o.id}`, "pt_decline")] : [])]);
        const decl = offers.length && rights.includes("leads") ? `<div class="acl-form">${this.select("ptDr", "dr", "pt_col_reason", this.choices(`pt_dr_`, PT_DECLINE_REASONS))}</div>` : "";
        const q = this.quarter(), fund = X.funds.find((f) => f.partner === p.partner && f.quarter === q);
        const funds = `${fund ? `<p class="note">${prtEsc(this.t("pt_fund_left", { a: this.c.money(X.fundLeft(p.partner, q)), b: this.c.money(fund.amount), q }))}</p>` : this.none("pt_no_funds")}${this.claimRows(X.claims.filter((c) => c.partner === p.partner), false).length ? this.table(["pt_col_claim", "pt_col_activity", "pt_col_amount", "pt_col_proof", "pt_col_state", "of_col_action"], this.claimRows(X.claims.filter((c) => c.partner === p.partner), false), [2]) : ""}${fund && rights.includes("funds") ? this.claimForm(null) : ""}`;
        const feed = X.feed(as), posts = feed.ok ? feed.posts : [];
        const comm = `${posts.length ? this.table(["pt_col_from", "pt_col_text", "pt_col_state", "of_col_action"], posts.map((x) => this.postRow(x, false, as))) : this.none("pt_no_posts")}${rights.includes("community") ? this.postForm("ppost") : ""}`;
        const refs = X.refs.filter((r) => r.partner === p.partner).map((r) => [`<bdi>${prtEsc(r.ref)}</bdi>`, `<bdi>${prtEsc(r.reg)}</bdi>`, this.state(PT_REG_CHIP[X.reg(r.reg).state], `pt_rs_${X.reg(r.reg).state}`)]);
        return `${this.section("pt_their_offers", `${oRows.length ? this.table(["pt_col_customer", "pt_col_amount", "pt_col_due", "of_col_action"], oRows, [1]) : this.none("pt_no_offers")}${decl}`, "pt_their_offers_rule")}${this.section("pt_their_funds", funds, "pt_claims_rule")}${this.section("pt_community", comm, "pt_held_rule")}${this.section("pt_own_crm", refs.length ? this.table(["pt_col_their_ref", "pt_col_registration", "pt_col_state"], refs) : this.none("pt_no_api"), "pt_own_crm_rule")}`;
    }
    accPage() {
        const X = this.X, books = this.books(), rows = X.accRows();
        const owed = books ? books.balance("2460") : null;
        const agree = owed === null ? "" : `<p class="note">${prtEsc(this.t(owed === X.payableOpen() ? "pt_books_agree" : "pt_books_differ", { a: this.c.money(owed), b: this.c.money(X.payableOpen()) }))}</p>`;
        return `${this.top("acc_partner_fees")}${this.section("pt_statements", `${rows.length ? this.table(["pt_col_statement", "pt_col_month", "pt_col_total", "pt_col_state"], rows.map((r) => [`<bdi>${prtEsc(r.id)}</bdi> · ${prtEsc(r.partner)}`, `<bdi>${prtEsc(r.month)}</bdi>`, this.m(r.total), this.state(PT_FEE_CHIP[r.state], `pt_fs_${r.state}`)]), [2]) : this.none("pt_no_statements")}${agree}`, "pt_acc_rule")}${X.claims.some((c) => c.state !== "submitted" && c.state !== "rejected") ? this.section("pt_claims", this.table(["pt_col_claim", "pt_col_activity", "pt_col_amount", "pt_col_proof", "pt_col_state", "of_col_action"], this.claimRows(X.claims.filter((c) => c.state !== "submitted" && c.state !== "rejected"), false), [2]), "pt_claims_acc_rule") : ""}<div class="acl-acts">${this.btn("go:crm_partner_fees", "pt_open_in_crm")}</div>`;
    }
    // ---- the sample (labelled Sample) ----------------------------------------------------------------------------------------------------
    loadSample() {
        const X = this.X;
        if (X.programme) {
            this.sampleOn = true;
            return;
        }
        const crm = this.c.crm(), D = this.c.deals(), J = "u-jean", O = "u-owner", A = "u-amina";
        if (!crm.liveAccounts().length)
            crm.loadSample(O);
        // Sample amounts are whole units of the business's own currency (its books, else its country's), never typed dollars.
        const cur = businessCurrency(this.c.books?.()?.gl.entity.currency), usd = (n) => n * 10 ** (glDecimals(cur) ?? 2);
        X.setProgramme({ currency: cur, tiers: {
                registered: { min_won: 0, protection_days: 60, fee_bp: 500, discount_bp: 1000 }, silver: { min_won: usd(100_000), protection_days: 90, fee_bp: 800, discount_bp: 1500 },
                gold: { min_won: usd(500_000), protection_days: 90, fee_bp: 1000, discount_bp: 2000 }, platinum: { min_won: usd(1_000_000), protection_days: 120, fee_bp: 1200, discount_bp: 2500 }
            } }, J);
        const ref = X.apply({ name: this.t("pt_s_referral"), kind: "referral", country: "GB" }, "portal:grace.halden");
        const res = X.apply({ name: this.t("pt_s_reseller"), kind: "reseller", country: "DE" }, J);
        const svc = X.apply({ name: this.t("pt_s_services"), kind: "services", country: "KE" }, J);
        for (const id of [ref.id, res.id])
            if (id)
                for (const s of PT_STEPS)
                    X.recordStep(id, s, this.t(`pt_s_ref_${s}`), J);
        if (svc.id)
            X.recordStep(svc.id, "agreement", this.t("pt_s_ref_agreement"), J);
        if (ref.id)
            X.decidePartner(ref.id, true, O);
        if (res.id)
            X.decidePartner(res.id, true, O);
        if (!D.pipeline("PT"))
            D.savePipeline({ id: "PT", name: this.t("pt_s_pipeline"), chances: {}, exit: {}, playbook: {} }, O);
        const accs = crm.liveAccounts().filter((a) => a.lifecycle !== "partner");
        // the sample deals close on the last day of this quarter, so they show in this quarter's forecast beside the direct deals
        const ty = Number(this.c.today.slice(0, 4)), qm = Math.floor((Number(this.c.today.slice(5, 7)) - 1) / 3) * 3 + 3;
        const close = new Date(Date.UTC(ty, qm, 0)).toISOString().slice(0, 10);
        const grace = X.people.find((p) => p.partner === ref.id)?.id ?? "";
        const a0 = accs[0], a1 = accs[1], a2 = accs[2];
        if (ref.id && a0) {
            const r = X.register(ref.id, { customer: { name: a0.name, country: a0.country, industry: a0.industry }, product: this.t("pt_s_product_1"), amount: usd(48_000), currency: cur, close }, grace);
            if (r.id)
                X.decide(r.id, "partner", J);
        }
        if (res.id && a1) {
            const own = D.open({ name: this.t("pt_s_own_deal"), account: a1.id, pipeline: "PT", amount: usd(30_000), currency: cur, close, owner: A }, A);
            const r = X.register(res.id, { customer: { name: a1.name, country: a1.country, industry: a1.industry }, product: this.t("pt_s_product_2"), amount: usd(30_000), currency: cur, close }, A);
            void own;
            if (r.id)
                this.reg = r.id;
        }
        if (ref.id && a2) {
            const r = X.register(ref.id, { customer: { name: a2.name, country: a2.country, industry: a2.industry }, product: this.t("pt_s_product_3"), amount: usd(12_500), currency: cur, close }, grace);
            if (r.id && X.decide(r.id, "partner", J).ok) {
                const d = X.convert(r.id, { pipeline: "PT", owner: A }, J);
                if (d.id) {
                    const n = Number(d.id);
                    for (const s of ["qualified", "proposal"])
                        D.move(n, s, A);
                    D.move(n, "won", A, { reason: "price" });
                }
            }
        }
        if (a0)
            D.open({ name: this.t("pt_s_direct_deal"), account: a0.id, pipeline: "PT", amount: usd(9_000), currency: cur, close, owner: A }, A);
        X.sweep();
        // Lead offers, marketing funds, the community and a registration from the reseller's own CRM (all labelled Sample).
        const q = this.quarter(), a3 = accs[3], seller = res.id ? X.invite(J, "lena.okafor", res.id, "partner_admin").id : undefined;
        if (seller)
            X.join(seller);
        if (ref.id && a3)
            X.offerLead({ lead: `${a3.name}|${a3.country}`, customer: { name: a3.name, country: a3.country, industry: a3.industry }, product: this.t("pt_s_product_2"), amount: usd(22_000), currency: cur, close }, ref.id, 3, J);
        if (ref.id) {
            X.setFund(ref.id, q, usd(15_000), J);
            X.claim(ref.id, { quarter: q, activity: this.t("pt_s_activity"), day: this.c.today, amount: usd(4_500), proofs: [{ kind: "invoice", ref: "2026-118" }] }, grace);
        }
        if (res.id)
            X.setFund(res.id, q, usd(10_000), J);
        const tip = X.writePost(grace, { kind: "tip", text: this.t("pt_s_post_tip"), audience: "all" });
        if (tip.id)
            X.moderate(tip.id, true, O);
        X.writePost(J, { kind: "news", text: this.t("pt_s_post_news"), audience: "all" });
        if (seller)
            X.writePost(seller, { kind: "question", text: this.t("pt_s_post_question"), audience: "all" });
        const a4 = accs[4];
        if (seller && a4)
            X.importRegistration(seller, { format: PARTNER_PROGRAMME.exchange.formats.in, partner_ref: "CRM-1042", customer: { name: a4.name, country: a4.country, industry: a4.industry }, product: this.t("pt_s_product_3"), amount: usd(18_000), currency: cur, close });
        this.who = J;
        this.open = ref.id ?? "";
        this.portalAs = grace;
        this.sampleOn = true;
        delete this.grids["ptg_tiers"];
    }
    reset() { this.note = null; }
    // ---- buttons and typing ---------------------------------------------------------------------------------------------------------------
    jump = null;
    takeJump() { const j = this.jump; this.jump = null; return j; }
    amount(key) { return parseAmount((this.f[key] ?? "").trim(), 2) ?? -1; }
    bp(key) { return parseAmount((this.f[key] ?? "").trim(), 2) ?? -1; }
    programme() {
        const g = this.grid(), rows = g.filled(), cur = (this.f["currency"] ?? this.X.programme?.currency ?? "").trim().toUpperCase();
        const tiers = {}, probs = [];
        for (const r of rows) {
            const tier = (r["tier"] ?? ""), b = { min_won: parseAmount((r["min_won"] ?? "").trim(), 2) ?? -1, protection_days: Number((r["days"] ?? "").trim()), fee_bp: parseAmount((r["fee"] ?? "").replace("%", "").trim(), 2) ?? -1, discount_bp: parseAmount((r["discount"] ?? "").replace("%", "").trim(), 2) ?? -1 };
            probs.push(PT_TIERS.includes(tier) ? null : "pt_why_tier");
            if (PT_TIERS.includes(tier))
                tiers[tier] = b;
        }
        if (probs.some(Boolean)) {
            this.probs["ptg_tiers"] = probs;
            this.note = { ok: false, text: this.t("pt_why_tier") };
            return;
        }
        const r = this.X.setProgramme({ currency: cur, tiers }, this.who);
        if (this.said(r, "pt_ok_programme")) {
            g.rows = this.tierRows();
            this.probs["ptg_tiers"] = [];
        }
    }
    pipeline() {
        const D = this.c.deals();
        if (D.pipeline("PT"))
            return "PT";
        return D.pipelines[0]?.id ?? (D.savePipeline({ id: "PT", name: this.t("pt_s_pipeline"), chances: {}, exit: {}, playbook: {} }, this.who).ok ? "PT" : "");
    }
    act(a) {
        if (!a.startsWith("of:pt:"))
            return false;
        const parts = a.split(":"), k = parts[2] ?? "", v = parts.slice(3).join(":"), X = this.X, who = this.who, f = this.f;
        if (k !== "grid")
            this.note = null;
        if (k === "sample")
            this.loadSample();
        else if (k === "go")
            this.jump = v;
        else if (k === "grid") {
            const n = this.grid().act(v);
            if (n > 0)
                this.note = { ok: true, text: this.t("of_grid_added", { n }) };
        }
        else if (k === "programme")
            this.programme();
        else if (k === "open")
            this.open = this.open === v ? "" : v;
        else if (k === "add") {
            const r = X.apply({ name: f["pname"] ?? "", kind: (f["pkind"] ?? PT_KINDS[0]), country: (f["pcountry"] ?? "").trim().toUpperCase() }, who);
            if (this.said(r, "pt_ok_added")) {
                this.open = r.id;
                f["pname"] = "";
                f["pcountry"] = "";
            }
        }
        else if (k === "step") {
            if (this.said(X.recordStep(this.open, (f["step"] ?? X.missingSteps(X.partner(this.open))[0] ?? PT_STEPS[0]), f["ref"] ?? "", who), "pt_ok_step")) {
                f["ref"] = "";
                delete f["step"];
            }
        }
        else if (k === "approve")
            this.said(X.decidePartner(this.open, true, who), "pt_ok_approved");
        else if (k === "decline") {
            if (this.said(X.decidePartner(this.open, false, who, f["decline"] ?? ""), "pt_ok_declined"))
                f["decline"] = "";
        }
        else if (k === "state") {
            const p = X.partner(this.open);
            const to = (f["to"] ?? (p?.state === "active" ? "suspended" : "active"));
            if (this.said(X.setPartnerState(this.open, PT_STATES.includes(to) ? to : "suspended", who, f["why"] ?? ""), "pt_ok_state")) {
                f["why"] = "";
                delete f["to"];
            }
        }
        else if (k === "invite") {
            if (this.said(X.invite(who, f["acct"] ?? "", this.open, (f["role"] ?? PT_ROLES[0])), "pt_ok_invited"))
                f["acct"] = "";
        }
        else if (k === "tier") {
            if (this.said(X.setTier(f["tp"] ?? this.partnerOpts()[0]?.[0] ?? "", (f["tt"] ?? PT_TIERS[0]), who, f["tr"] ?? ""), "pt_ok_tier"))
                f["tr"] = "";
        }
        else if (k === "register") {
            const r = X.register(f["rp"] ?? this.partnerOpts()[0]?.[0] ?? "", { customer: { name: f["rcust"] ?? "", country: f["rcountry"] ?? "", industry: f["rind"] ?? "" }, product: f["rprod"] ?? "", amount: this.amount("ramount"), currency: ((f["rcur"] ?? "").trim() || X.programme?.currency || "").toUpperCase(), close: (f["rclose"] ?? "").trim() }, who);
            if (this.said(r, r.ok && X.reg(r.id)?.state === "conflict" ? "pt_ok_conflict" : "pt_ok_registered")) {
                this.reg = r.id;
                for (const x of ["rcust", "rcountry", "rind", "rprod", "ramount", "rclose"])
                    f[x] = "";
            }
        }
        else if (k === "reg")
            this.reg = this.reg === v ? "" : v;
        else if (k === "decide") {
            const out = (f["out"] ?? "partner"), code = f["rreason"] ?? "", note = (f["rwhy"] ?? "").trim();
            const reason = out === "rejected" || out === "direct" ? code : note || (code ? this.t(`pt_reason_${code}`) : "");
            const share = this.bp("share"), deal = f["rdeal"] ? Number(f["rdeal"]) : undefined;
            if (this.said(X.decide(this.reg, out, who, { reason, ...(out === "co_sell" ? { share_bp: share } : {}), ...(deal !== undefined ? { deal } : {}) }), "pt_ok_decided")) {
                f["rwhy"] = "";
                f["share"] = "";
            }
        }
        else if (k === "extend") {
            if (this.said(X.extend(this.reg, who, f["exwhy"] ?? ""), "pt_ok_extended"))
                f["exwhy"] = "";
        }
        else if (k === "convert") {
            const r = X.convert(this.reg, { pipeline: this.pipeline(), owner: who }, who);
            this.said(r, "pt_ok_converted");
        }
        else if (k === "sweep") {
            const r = X.sweep();
            this.note = { ok: true, text: this.t("pt_ok_swept", { a: r.expired, b: r.found }) };
        }
        else if (k === "settle") {
            const out = (f["cout"] ?? "partner");
            if (this.said(X.settle(f["cc"] ?? X.conflicts.find((c) => c.state === "open")?.id ?? "", out, who, f["cwhy"] ?? "", out === "co_sell" ? this.bp("cshare") : 0), "pt_ok_settled")) {
                f["cwhy"] = "";
                f["cshare"] = "";
                delete f["cc"];
            }
        }
        else if (k === "prepare") {
            const r = X.prepareStatement(f["fp"] ?? X.partners[0]?.id ?? "", this.month(), who);
            if (this.said(r, "pt_ok_prepared", { n: this.c.money(r.value ?? 0) }))
                this.stmt = r.id;
        }
        else if (k === "stmt")
            this.stmt = this.stmt === v ? "" : v;
        else if (k === "approve_s")
            this.said(X.approveStatement(v, who), "pt_ok_statement_approved");
        else if (k === "post") {
            const b = this.books();
            this.said(b ? X.post(v, b, who) : { ok: false, why: "pt_why_no_books" }, "pt_ok_posted");
        }
        else if (k === "pay")
            this.said(X.pay(v, who, this.books()), "pt_ok_sent");
        else if (k === "confirm")
            this.said(X.paidConfirmed(v, this.c.today, this.books()), "pt_ok_paid");
        else if (k === "offer") {
            const name = (f["lcust"] ?? "").trim(), country = (f["lcountry"] ?? "").trim().toUpperCase();
            const r = X.offerLead({ lead: `${name}|${country}`, customer: { name, country, industry: "" }, product: f["lprod"] ?? "", amount: this.amount("lamount"), currency: X.programme?.currency ?? "", close: (f["lclose"] ?? "").trim() }, f["lp"] ?? this.partnerOpts()[0]?.[0] ?? "", Number(f["ldays"] ?? "2"), who);
            if (this.said(r, "pt_ok_offered"))
                for (const x of ["lcust", "lcountry", "lprod", "lamount", "lclose"])
                    f[x] = "";
        }
        else if (k === "laccept")
            this.said(X.answerLead(v, true, this.portalAs), "pt_ok_accepted");
        else if (k === "ldecline")
            this.said(X.answerLead(v, false, this.portalAs, f["dr"] ?? PT_DECLINE_REASONS[0]), "pt_ok_declined_lead");
        else if (k === "fund") {
            if (this.said(X.setFund(f["fbp"] ?? this.partnerOpts()[0]?.[0] ?? "", this.quarter(), this.amount("fba"), who), "pt_ok_fund"))
                f["fba"] = "";
        }
        else if (k === "claim" || k === "pclaim") {
            const partner = k === "claim" ? f["cp"] ?? this.partnerOpts()[0]?.[0] ?? "" : X.person(this.portalAs)?.partner ?? "", by = k === "claim" ? who : this.portalAs;
            const day = (f["cday"] ?? "").trim(), q = /^\d{4}-\d{2}/.test(day) ? `${day.slice(0, 4)}-Q${Math.floor((Number(day.slice(5, 7)) - 1) / 3) + 1}` : this.quarter();
            const r = X.claim(partner, { quarter: q, activity: f["cact"] ?? "", day, amount: this.amount("camount"), proofs: (f["cref"] ?? "").trim() ? [{ kind: f["ckind"] ?? PT_PROOF_KINDS[0], ref: f["cref"] ?? "" }] : [] }, by);
            if (this.said(r, "pt_ok_claimed"))
                for (const x of ["cact", "cday", "camount", "cref"])
                    f[x] = "";
        }
        else if (k === "capprove")
            this.said(X.decideClaim(v, true, who), "pt_ok_claim_approved");
        else if (k === "creject") {
            if (this.said(X.decideClaim(v, false, who, f["creason"] ?? ""), "pt_ok_claim_rejected"))
                f["creason"] = "";
        }
        else if (k === "cpost") {
            const b = this.books();
            this.said(b ? X.postClaim(v, b, who) : { ok: false, why: "pt_why_no_books" }, "pt_ok_posted");
        }
        else if (k === "cpay")
            this.said(X.payClaim(v, who, this.books()), "pt_ok_sent");
        else if (k === "cconfirm")
            this.said(X.claimPaid(v, this.c.today, this.books()), "pt_ok_paid");
        else if (k === "bpost" || k === "ppost") {
            const r = X.writePost(k === "bpost" ? who : this.portalAs, { kind: (f["pkind2"] ?? PT_POST_KINDS[0]), text: f["ptext"] ?? "", audience: f["paud"] === "tier" ? "tier" : "all" });
            if (this.said(r, k === "bpost" ? "pt_ok_post_shown" : "pt_ok_post_held"))
                f["ptext"] = "";
        }
        else if (k === "show")
            this.said(X.moderate(v, true, who), "pt_ok_post_shown");
        else if (k === "remove")
            this.said(X.moderate(v, false, who, f["rr"] ?? PT_REMOVE_REASONS[0]), "pt_ok_post_removed");
        else if (k === "report")
            this.said(X.report(v, this.portalAs), "pt_ok_reported");
        else if (k === "pregister") {
            const p = X.person(this.portalAs || X.people.find((x) => x.state === "active")?.id || "");
            if (!p) {
                this.note = { ok: false, text: this.t("pt_why_not_in") };
                return true;
            }
            const r = X.register(p.partner, { customer: { name: f["pcust"] ?? "", country: f["pcco"] ?? "", industry: "" }, product: f["pprod"] ?? "", amount: this.amount("pamount"), currency: X.programme?.currency ?? "", close: (f["pclose"] ?? "").trim() }, p.id);
            if (this.said(r, r.ok && X.reg(r.id)?.state === "conflict" ? "pt_ok_conflict" : "pt_ok_registered"))
                for (const x of ["pcust", "pcco", "pprod", "pamount", "pclose"])
                    f[x] = "";
        }
        return true;
    }
    input(key, value) {
        if (!key.startsWith("of:pt:"))
            return false;
        const rest = key.slice(6);
        if (rest === "who") {
            this.who = value;
            this.note = null;
        }
        else if (rest === "as") {
            this.portalAs = value;
            this.note = null;
        }
        else if (rest.startsWith("f:"))
            this.f[rest.slice(2)] = value;
        else if (rest.startsWith("grid:"))
            this.grid().input(rest.slice(5), value);
        return true;
    }
}
