/** LynkAcc's treasury on screen (enterprise step 9; catalog/treasury.v1.json instruments; Johnny's ERP-13): borrowings with their
 *  lenders, schedule at the effective rate and covenant tests; debt investments with their classification, schedule and expected credit
 *  loss; euro and other currency payables, hedge policies, forwards with their measurements and the currency exposure; the maturity
 *  ladder with its liquidity scenario. Pages are drawn only here from LynkAcc's treasury engine (ts/src/trslive.ts) on the host's
 *  books. Words live in web/office (prefix ts_). The host binds data-act (of:ts:...) and data-in (of:ts:...). */
import { LiveTreasury, tsRatePct } from "./trslive.js";
import { glDecimals } from "./glcore.js";
import { addMonths } from "./books.js";
import { noticeHtml } from "./errorbox.js";
import { parseAmount } from "./enterprise.js";
import { hintFor } from "./hints.js";
import { deliverOutput, outputsHtml, OUTPUT_KINDS } from "./outputs.js";
import { sampleOther, sampleQuote } from "./samplefx.js";
import { TREASURY } from "./treasury.generated.js";
const TI_FV = TREASURY.instruments.investment.fair_value;
/** LynkAcc's four treasury pages. */
export const TS_PAGES = ["acc_debt", "acc_investments", "acc_hedging", "acc_ladder"];
const TS_PEOPLE = [{ id: "u-owner", role: "owner", name: "of_role_owner" }, { id: "u-jean", role: "manager", name: "of_sample_staff_2" },
    { id: "u-amina", role: "accountant", name: "of_sample_staff_1" }, { id: "u-staff", role: "staff", name: "co_sample_staff" }];
/** Words that already exist elsewhere in LynkOmni with the same meaning are reused, never written twice. */
const TS_SAME = {
    ts_col_day: "rv_f_day",
    ts_col_level: "co_col_level",
    ts_carrying: "fa_col_carrying",
    ts_fair_value: "fa_f_fair",
    ts_fv_adjustment: "acl_f_acq_fva",
    ts_col_forwards: "ts_forwards",
    ts_borrowings: "of_acct_2600",
    ts_col_bank: "of_acct_1020",
    ts_col_fair_value: "acl_nci_fair_value",
    ts_cov_kind_min_liquidity: "cf_minimum",
    ts_cov_pass: "sd_sla_met",
    ts_credit_loss: "acl_ecl",
    ts_model_other: "acl_bk_other",
    ts_no: "acl_no",
    ts_none: "so_none",
    ts_ok_approved: "ex_ok_approved",
    ts_ok_saved: "fb_ok_saved",
    ts_s_issuer: "cf_s_sup_1",
    ts_waiting_approval: "of_claim_submitted",
    ts_why_kind: "tx_why_kind",
    ts_why_name: "cpq_why_name",
    ts_yes: "acl_yes",
    ts_approve: "so_approve",
    ts_col_amount: "of_col_amount",
    ts_col_approved: "gl_col_approved_by",
    ts_col_closing: "fa_col_closing",
    ts_col_currency: "gl_f_currency",
    ts_col_due: "iv_col_due",
    ts_col_evidence: "acl_f_evidence",
    ts_col_from: "acl_f_from",
    ts_col_interest: "fa_col_interest",
    ts_col_kind: "crl_f_kind",
    ts_col_limit: "ex_f_limit",
    ts_col_name: "crl_f_name",
    ts_col_opening: "fa_col_opening",
    ts_col_price: "of_price",
    ts_col_rate: "of_col_rate",
    ts_col_ref: "acl_col_reference",
    ts_col_result: "fa_col_result",
    ts_col_share: "sc_col_share",
    ts_col_source: "fa_col_source",
    ts_col_stage: "of_col_stage",
    ts_col_state: "of_col_state",
    ts_col_to: "acl_f_to",
    ts_col_value: "of_col_value",
    ts_col_who: "of_col_who",
    ts_col_what: "pa_col_did",
    ts_col_when: "gl_col_when",
    ts_col_every: "bu_f_every",
    ts_hide: "sc_hide",
    ts_later: "bu_later",
    ts_posted: "gl_st_posted",
    ts_scenario: "fc_col_scenario",
    ts_settled: "fa_col_settled",
    ts_show: "sc_show",
    ts_why_role: "cs_why_role",
    ts_why_state: "sd_why_state",
    ts_why_own: "acl_why_own",
    ts_allowed: "pa_allowed",
    ts_refused: "pa_refused",
};
/** Framework and day-count names are standard names, shown as they are in every language (never translated words). */
const TS_FW = { ifrs9: "IFRS 9", us_gaap: "US GAAP" };
const tsDc = (k, t) => (k === "30_360" ? "30/360" : t(`ts_dc_${k}`));
const tsEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const tsIso = (x) => `\u2066${x}\u2069`;
const tsBp = (bp) => `${(bp / 100).toFixed(2)}%`;
const tsX = (bp) => `${(bp / 10000).toFixed(2)}x`;
export class TsView {
    c;
    who = "u-amina";
    note = null;
    sampleOn = false;
    f = {};
    open = "";
    stress = false;
    E = null;
    Eb = null;
    constructor(c) {
        this.c = c;
    }
    t = (k, v) => this.c.t(TS_SAME[k] ?? k, v);
    get X() {
        const b = this.c.books();
        if (!this.E || this.Eb !== b) {
            this.E = new LiveTreasury(b, TS_PEOPLE, () => `${this.c.today}T09:00:00Z`);
            this.Eb = b;
        }
        return this.E;
    }
    role(id = this.who) { return TS_PEOPLE.find((p) => p.id === id)?.role ?? ""; }
    reader() { return ["owner", "manager", "accountant"].includes(this.role()); }
    boss() { return this.role() === "owner" || this.role() === "manager"; }
    person(id) { if (!id)
        return "—"; const p = TS_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : id; }
    title(page) { return this.t(`of_page_${page}`); }
    money(minor, cur) {
        if (cur === this.c.books().gl.entity.currency)
            return this.c.money(minor);
        const d = glDecimals(cur) ?? 2, per = 10 ** d, a = Math.abs(minor), major = `${minor < 0 ? "-" : ""}${Math.trunc(a / per)}${d ? `.${String(a % per).padStart(d, "0")}` : ""}`;
        const lang = typeof document !== "undefined" ? document.documentElement.lang || "en" : "en";
        try {
            return new Intl.NumberFormat(lang, { style: "currency", currency: cur, minimumFractionDigits: d, maximumFractionDigits: d }).format(major);
        }
        catch {
            return `${cur} ${major}`;
        }
    }
    // ---- parts -------------------------------------------------------------------------------------------------------------------
    top(page) {
        const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("wf_fix") })) : "";
        const who = `<label class="of-field acl-who" for="tsWho"><span>${tsEsc(this.t("acl_working_as"))}</span><select id="tsWho" data-in="of:ts:who">${TS_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${tsEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
        return `<h1>${tsEsc(this.title(page))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${tsEsc(this.t("ts_sample_on"))}</span></p>` : ""}<div class="acl-form">${who}</div>${n}<p class="note">${tsEsc(this.t(`ts_rule_${page}`))}</p>`;
    }
    btn(act, word, cls = "secondary", vars) { return `<button class="${cls}" data-act="of:ts:${tsEsc(act)}">${tsEsc(this.t(word, vars))}</button>`; }
    field(id, key, label, hint, mode = "text") {
        return `<label class="of-field" for="${id}"><span>${tsEsc(this.t(label))}</span><input id="${id}" data-in="of:ts:f:${key}" inputmode="${mode}" autocomplete="off" value="${tsEsc(this.f[key] ?? "")}" placeholder="${tsEsc(this.t("of_grid_eg", { x: hint.startsWith("fmt:") ? hintFor(hint.slice(4), this.c.t) : hint.startsWith("raw:") ? hint.slice(4) : this.t(hint) }))}"></label>`;
    }
    select(id, key, label, opts) {
        const v = this.f[key] ?? opts[0]?.[0] ?? "";
        return `<label class="of-field" for="${id}"><span>${tsEsc(this.t(label))}</span><select id="${id}" data-in="of:ts:f:${key}">${opts.map(([a, b]) => `<option value="${tsEsc(a)}"${a === v ? " selected" : ""}>${tsEsc(b)}</option>`).join("")}</select></label>`;
    }
    table(head, rows, num = []) {
        const h = head.map((x) => (x ? this.t(x) : ""));
        return `<div class="dg-wrap${h.length >= 4 ? " acl-wrap acl-wide" : ""}"><table class="of-table of-stack"><thead><tr>${h.map((x, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${tsEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${tsEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    acts(list) { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
    section(title, body, rule, raw = false) { return `<section class="of-form"><h2>${tsEsc(raw ? title : this.t(title))}</h2>${rule ? `<p class="note">${tsEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
    none(word = "ts_none") { return `<p class="note">${tsEsc(this.t(word))}</p>`; }
    said(r, okWord, vars = {}) { this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(r.why ?? "ts_why_state") }; return r.ok; }
    approvedCell(x) { return x.approvedBy ? `${this.c.chip("confirmed")} ${tsEsc(this.person(x.approvedBy))}` : `${this.c.chip("sent")} ${tsEsc(this.t("ts_waiting_approval"))}`; }
    scheduleTable(rows, cur, rate) {
        return `<p class="note">${tsEsc(this.t("ts_effective_rate", { r: tsRatePct(rate) }))}</p>${this.table(["ts_col_to", "ts_col_opening", "ts_col_interest", "ts_col_coupon", "ts_col_principal", "ts_col_closing", "ts_col_state"], rows.map((r) => [
            `<bdi>${tsEsc(r.to)}</bdi>`, tsEsc(this.money(r.opening, cur)), tsEsc(this.money(r.interest, cur)), tsEsc(this.money(r.coupon, cur)), tsEsc(this.money(r.principal, cur)), tsEsc(this.money(r.closing, cur)),
            r.posted ? `${this.c.chip("confirmed")} ${tsEsc(this.t("ts_posted"))}` : tsEsc(this.t("ts_to_post"))
        ]), [1, 2, 3, 4, 5])}`;
    }
    refused(page) { return `${this.top(page)}${noticeHtml(this.t, { level: "warning", text: this.t("ts_staff_never"), how: this.t("cf_staff_how") })}`; }
    empty(page) {
        return `${this.top(page)}<div class="of-empty"><p>${tsEsc(this.t("ts_no_instruments"))}</p><p class="note">${tsEsc(this.t("ts_first"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>`;
    }
    // ---- pages ---------------------------------------------------------------------------------------------------------------------
    seen = new Set();
    looked(page) { const k = `${this.who}|${page}`, ok = this.reader(); if (!this.seen.has(k)) {
        this.seen.add(k);
        this.X.view(this.who);
    } return ok; }
    draw(page) {
        if (!this.looked(page))
            return this.refused(page);
        const X = this.X, any = X.borrowings.length + X.investments.length + X.forwards.length + X.exposures.length;
        if (!any && page !== "acc_debt" && page !== "acc_investments" && page !== "acc_hedging")
            return this.empty(page);
        switch (page) {
            case "acc_debt": return this.debtPage();
            case "acc_investments": return this.investPage();
            case "acc_hedging": return this.hedgePage();
            case "acc_ladder": return this.ladderPage();
            default: return "";
        }
    }
    debtPage() {
        const X = this.X, base = X.base;
        const list = X.borrowings.length ? this.table(["ts_col_name", "ts_col_principal", "ts_col_rate", "ts_col_maturity", "ts_col_approved", ""], X.borrowings.map((b) => [
            `<strong>${tsEsc(b.name)}</strong><br><span class="note">${tsEsc(this.t(`ts_kind_${b.kind}`))}</span>`, tsEsc(this.money(b.principal, b.currency)), tsEsc(tsBp(b.rateBp)), `<bdi>${tsEsc(b.maturity)}</bdi>`, this.approvedCell(b),
            this.acts([this.btn(`open:${b.id}`, this.open === b.id ? "ts_hide" : "ts_show", "link")])
        ]), [1, 2]) : this.none("ts_no_borrowings");
        const b = X.borrowings.find((x) => x.id === this.open);
        const detail = b ? this.borrowingDetail(b) : "";
        const add = this.reader() ? this.section("ts_add_borrowing", `<div class="acl-form">${this.field("tsBName", "bname", "ts_col_name", "ts_hint_loan")}${this.select("tsBKind", "bkind", "ts_col_kind", ["syndicated_loan", "term_loan"].map((k) => [k, this.t(`ts_kind_${k}`)]))}${this.field("tsBLenders", "blenders", "ts_f_lenders", "ts_hint_lenders")}${this.field("tsBPrin", "bprin", "ts_col_principal", "raw:10000000.00", "decimal")}${this.field("tsBFees", "bfees", "ts_col_fees", "raw:150000.00", "decimal")}${this.field("tsBRate", "brate", "ts_f_rate_pct", "raw:6.00", "decimal")}</div>`
            + `<div class="acl-form">${this.field("tsBStart", "bstart", "ts_col_start", "of_hint_date", "numeric")}${this.field("tsBMat", "bmat", "ts_col_maturity", "of_hint_date", "numeric")}${this.select("tsBEvery", "bevery", "ts_col_every", [12, 6, 3, 1].map((m) => [String(m), this.t("ts_every_months", { n: m })]))}${this.select("tsBDc", "bdc", "ts_col_day_count", ["30_360", "act_360", "act_365"].map((k) => [k, tsDc(k, this.t)]))}${this.select("tsBRep", "brep", "ts_col_repayment", ["bullet", "equal_principal"].map((k) => [k, this.t(`ts_rep_${k}`)]))}</div>`
            + `<div class="acl-form">${this.field("tsBNd", "bnd", "ts_f_cov_nd", "raw:3.00", "decimal")}${this.field("tsBIc", "bic", "ts_f_cov_ic", "raw:4.00", "decimal")}</div><div class="acl-acts">${this.btn("addloan", "ts_add_borrowing", "primary")}</div>`, "ts_add_borrowing_rule") : "";
        return `${this.top("acc_debt")}${this.section("ts_borrowings", list)}${detail}${add}${outputsHtml((k) => this.t(k), tsEsc, "of:ts:out:debt")}`;
    }
    borrowingDetail(b) {
        const X = this.X, s = X.schedule(b), next = b.posted.length + 1, acts = [];
        if (!b.approvedBy && this.boss() && b.by !== this.who)
            acts.push(this.btn(`approveb:${b.id}`, "ts_approve", "primary"));
        if (b.approvedBy && !b.drawn && this.reader())
            acts.push(this.btn(`draw:${b.id}`, "ts_draw", "primary"));
        if (b.drawn && next <= s.rows.length && s.rows[next - 1].to <= this.c.today && this.reader())
            acts.push(this.btn(`periodb:${b.id}`, "ts_post_period", "primary", { d: tsIso(s.rows[next - 1].to) }));
        const lenders = this.table(["ts_col_lender", "ts_col_share", "ts_col_amount"], X.shares(b.id).map((l, i) => [tsEsc(l.name), tsEsc(tsBp(b.lenders[i].bp)), tsEsc(this.money(l.amount, b.currency))]), [1, 2]);
        const test = X.lastTest(b.id);
        const cov = b.covenants.length ? `${this.table(["ts_col_covenant", "ts_col_limit", "ts_col_value", "ts_col_result"], b.covenants.map((c) => {
            const r = test?.rows.find((x) => x.id === c.id), fmt = (v) => (c.kind === "min_liquidity" ? this.money(v, b.currency) : tsX(v));
            const st = !r ? "—" : `${r.state === "breach" ? this.c.icon("ui-warning") + " " : ""}${tsEsc(this.t(`ts_cov_${r.state}`))}`;
            return [tsEsc(this.t(`ts_cov_kind_${c.kind}`)), tsEsc(`${this.t(`ts_cov_${(c.kind === "net_debt_to_ebitda" ? "max" : "min")}`)} ${fmt(c.limit)}`), r && r.value !== null ? tsEsc(fmt(r.value)) : "—", st];
        }), [1, 2])}${test ? `<p class="note">${tsEsc(this.t("ts_cov_figures", { d: tsIso(test.day), e: this.money(test.ebitda, b.currency), n: this.money(test.netDebt, b.currency), i: this.money(test.interest, b.currency) }))}${test.typed ? ` · ${tsEsc(this.t("ts_cov_typed", { e: test.typed }))}` : ""}</p>${test.rows.some((r) => r.state === "breach") ? noticeHtml(this.t, { level: "error", text: this.t("ts_breach_note"), how: this.t("ts_breach_how") }) : test.rows.some((r) => r.state === "warn") ? noticeHtml(this.t, { level: "warning", text: this.t("ts_warn_note"), how: this.t("ts_warn_how") }) : ""}` : ""}`
            + (this.reader() ? `<div class="acl-form">${this.field("tsCDay", "cday", "ts_col_day_tested", "of_hint_date", "numeric")}${this.field("tsCEb", "ceb", "ts_f_typed_ebitda", "raw:2500000.00", "decimal")}${this.field("tsCEv", "cev", "ts_col_evidence", "ts_hint_evidence")}</div><div class="acl-acts">${this.btn(`test:${b.id}`, "ts_test_covenants", "primary")}</div>` : "") : this.none("ts_no_covenants");
        return `${this.section(b.name, `<p>${this.approvedCell(b)} · ${tsEsc(this.t("ts_col_drawn"))}: ${tsEsc(this.t(b.drawn ? "ts_yes" : "ts_no"))}</p>${this.acts(acts)}`, undefined, true)}${this.section("ts_lenders", lenders)}${this.section("ts_schedule", this.scheduleTable(s.rows, b.currency, s.rate), "ts_schedule_rule")}${this.section("ts_covenants", cov, "ts_covenants_rule")}`;
    }
    investPage() {
        const X = this.X;
        const list = X.investments.length ? this.table(["ts_col_name", "ts_col_face", "ts_col_price", "ts_col_class", "ts_col_approved", ""], X.investments.map((v) => [
            `<strong>${tsEsc(v.name)}</strong><br><span class="note">${tsEsc(v.issuer)}</span>`, tsEsc(this.money(v.face, v.currency)), tsEsc(this.money(v.price, v.currency)), `${tsEsc(this.t(`ts_class_${v.cls}`))}<br><span class="note">${tsEsc(TS_FW[v.framework])}</span>`, this.approvedCell(v),
            this.acts([this.btn(`open:${v.id}`, this.open === v.id ? "ts_hide" : "ts_show", "link")])
        ]), [1, 2]) : this.none("ts_no_investments");
        const v = X.investments.find((x) => x.id === this.open);
        const add = this.reader() ? this.section("ts_add_investment", `<div class="acl-form">${this.field("tsIName", "iname", "ts_col_name", "raw:Fabrikam 4% 2030")}${this.field("tsIIss", "iiss", "ts_col_issuer", "raw:Fabrikam")}${this.field("tsIFace", "iface", "ts_col_face", "raw:1000000.00", "decimal")}${this.field("tsIPrice", "iprice", "ts_col_price", "raw:973000.00", "decimal")}${this.field("tsICoup", "icoup", "ts_f_coupon_pct", "raw:4.00", "decimal")}</div>`
            + `<div class="acl-form">${this.field("tsIStart", "istart", "ts_col_start", "of_hint_date", "numeric")}${this.field("tsIMat", "imat", "ts_col_maturity", "of_hint_date", "numeric")}${this.select("tsIFw", "ifw", "ts_col_framework", ["ifrs9", "us_gaap"].map((k) => [k, TS_FW[k]]))}${this.select("tsIModel", "imodel", "ts_col_model", ["hold_to_collect", "hold_to_collect_and_sell", "other"].map((k) => [k, this.t(`ts_model_${k}`)]))}${this.select("tsISppi", "isppi", "ts_col_sppi", [["yes", this.t("ts_yes")], ["no", this.t("ts_no")]])}${this.select("tsIIntent", "iintent", "ts_col_intent", ["held_to_maturity", "available_for_sale", "trading"].map((k) => [k, this.t(`ts_class_${k}`)]))}</div><div class="acl-acts">${this.btn("addbond", "ts_add_investment", "primary")}</div>`, "ts_add_investment_rule") : "";
        return `${this.top("acc_investments")}${this.section("ts_investments", list)}${v ? this.investDetail(v) : ""}${add}${outputsHtml((k) => this.t(k), tsEsc, "of:ts:out:investments")}`;
    }
    investDetail(v) {
        const X = this.X, s = X.invSchedule(v), next = v.posted.length + 1, acts = [], amort = ["amortised_cost", "held_to_maturity"].includes(v.cls);
        if (!v.approvedBy && this.boss() && v.by !== this.who)
            acts.push(this.btn(`approvei:${v.id}`, "ts_approve", "primary"));
        if (v.approvedBy && !v.bought && this.reader())
            acts.push(this.btn(`buy:${v.id}`, "ts_buy", "primary"));
        if (v.bought && next <= s.rows.length && s.rows[next - 1].to <= this.c.today && this.reader())
            acts.push(this.btn(`periodi:${v.id}`, "ts_post_period", "primary", { d: tsIso(s.rows[next - 1].to) }));
        const why = amort ? "" : noticeHtml(this.t, { level: "info", text: this.t(X.investments.some((x) => x.id === v.id && ["fvoci", "available_for_sale"].includes(x.cls)) ? "ts_fv_oci_note" : "ts_fv_pl_note") });
        const fv = amort ? "" : this.section("ts_fair_value", `${v.fair.length ? this.table(["ts_col_day", "ts_col_fair_value", "ts_col_source", "ts_col_level"], v.fair.map((x) => [`<bdi>${tsEsc(tsIso(x.day))}</bdi>`, tsEsc(this.money(x.value, v.currency)), tsEsc(this.t(`ts_fvs_${x.source}`)), tsEsc(String(x.level))]), [1, 3]) : this.none("ts_no_fair_value")}`
            + `<div class="cards"><div class="card"><span>${tsEsc(this.t("ts_carrying"))}</span><strong>${tsEsc(this.money(X.carrying(v.id), v.currency))}</strong></div><div class="card"><span>${tsEsc(this.t("ts_fv_adjustment"))}</span><strong>${tsEsc(this.money(v.fvAdj, v.currency))}</strong></div></div>`
            + (v.sold ? `<p>${this.c.chip("confirmed")} ${tsEsc(this.t("ts_sold_on", { d: tsIso(v.sold) }))}</p>` : v.bought && this.reader() ? `<div class="acl-form">${this.field("tsFDay", "fvday", "ts_col_day", "of_hint_date", "numeric")}${this.field("tsFVal", "fvval", "ts_col_fair_value", "raw:981000.00", "decimal")}${this.select("tsFSrc", "fvsrc", "ts_col_source", TI_FV.sources.map((k) => [k, this.t(`ts_fvs_${k}`)]))}${this.select("tsFLvl", "fvlvl", "ts_col_level", TI_FV.levels.map((k) => [String(k), this.t(`ts_fvl_${k}`)]))}</div><div class="acl-acts">${this.btn(`remeasure:${v.id}`, "ts_remeasure", "primary")}</div>`
                + `<div class="acl-form">${this.field("tsSDay", "sday", "ts_col_day", "of_hint_date", "numeric")}${this.field("tsSPro", "spro", "ts_col_proceeds", "raw:990000.00", "decimal")}</div><div class="acl-acts">${this.btn(`sell:${v.id}`, "ts_sell")}</div>` : ""), "ts_fair_value_rule");
        const stages = (v.framework === "us_gaap" ? ["lifetime"] : ["1", "2", "3"]).map((k) => [k, this.t(`ts_stage_${k}`)]);
        const risk = `<p>${tsEsc(this.t("ts_risk_now", { s: this.t(`ts_stage_${v.stage}`), p12: tsBp(v.pd12Bp), pl: tsBp(v.pdLifeBp), l: tsBp(v.lgdBp) }))}</p>${v.riskSource ? `<p class="note">${tsEsc(this.t("ts_risk_source", { s: v.riskSource }))}</p>` : ""}`
            + `<div class="cards"><div class="card"><span>${tsEsc(this.t("ts_ecl_now"))}</span><strong>${tsEsc(this.money(v.riskSource ? X.expectedLoss(v.id) : 0, v.currency))}</strong></div><div class="card"><span>${tsEsc(this.t("ts_allowance_booked"))}</span><strong>${tsEsc(this.money(v.allowance, v.currency))}</strong></div><div class="card"><span>${tsEsc(this.t("ts_gross"))}</span><strong>${tsEsc(this.money(X.gross(v), v.currency))}</strong></div></div>`
            + (this.reader() ? `<div class="acl-form">${this.select("tsRStage", "rstage", "ts_col_stage", stages)}${this.field("tsRP12", "rp12", "ts_f_pd12", "raw:0.50", "decimal")}${this.field("tsRPl", "rpl", "ts_f_pdlife", "raw:3.00", "decimal")}${this.field("tsRLgd", "rlgd", "ts_f_lgd", "raw:45.00", "decimal")}${this.field("tsRSrc", "rsrc", "ts_col_source", "ts_hint_source")}</div><div class="acl-acts">${this.btn(`risk:${v.id}`, "ts_save_risk")}${v.bought && v.riskSource ? this.btn(`ecl:${v.id}`, "ts_post_ecl", "primary") : ""}</div>` : "");
        return `${this.section(v.name, `<p>${this.approvedCell(v)} · ${tsEsc(this.t(`ts_class_${v.cls}`))}</p>${why}${this.acts(acts)}`, undefined, true)}${fv}${this.section("ts_schedule", this.scheduleTable(s.rows, v.currency, s.rate), "ts_schedule_rule")}${this.section("ts_credit_loss", risk, "ts_credit_loss_rule")}`;
    }
    hedgePage() {
        const X = this.X, day = this.c.today;
        const exp = X.exposures.length ? this.table(["ts_col_ref", "ts_col_kind", "ts_col_amount", "ts_col_due", ""], X.exposures.map((x) => [tsEsc(x.ref), tsEsc(this.t(`ts_exp_${x.kind}`)), tsEsc(this.money(x.amount, x.currency)), `<bdi>${tsEsc(x.due)}</bdi>`,
            x.settled ? `${this.c.chip("confirmed")} ${tsEsc(this.t("ts_paid_on", { d: tsIso(x.settled) }))}` : this.reader() ? this.acts([this.btn(`paid:${x.id}`, "ts_mark_paid", "link")]) : ""]), [2]) : this.none("ts_no_exposures");
        const addExp = this.reader() ? `<div class="acl-form">${this.field("tsERef", "eref", "ts_col_ref", "ts_hint_ref")}${this.field("tsECur", "ecur", "ts_col_currency", `raw:${this.otherCur()}`)}${this.field("tsEAmt", "eamt", "ts_col_amount", "raw:490000.00", "decimal")}${this.field("tsEDue", "edue", "ts_col_due", "of_hint_date", "numeric")}</div><div class="acl-acts">${this.btn("addexp", "ts_add_exposure")}</div>` : "";
        const pol = X.policies.length ? this.table(["ts_col_objective", "ts_col_method", "ts_col_who", "ts_col_validated"], X.policies.map((p) => [tsEsc(p.objective), tsEsc(`${this.t(`ts_method_${p.method}`)} · ${tsBp(p.ratio_bp)}`), tsEsc(this.person(p.by)),
            p.validatedBy ? `${this.c.chip("confirmed")} ${tsEsc(this.person(p.validatedBy))}` : this.boss() && p.by !== this.who ? this.acts([this.btn(`validate:${p.id}`, "ts_validate", "primary")]) : `${this.c.chip("sent")} ${tsEsc(this.t("ts_waiting_validation"))}`])) : this.none("ts_no_policies");
        const addPol = this.reader() ? `<div class="acl-form">${this.field("tsPObj", "pobj", "ts_col_objective", "ts_hint_objective")}${this.field("tsPStr", "pstr", "ts_f_strategy", "ts_hint_strategy")}${this.field("tsPRisk", "prisk", "ts_f_hedged_risk", `raw:${this.otherCur()}/${this.X.base}`)}</div><div class="acl-acts">${this.btn("addpol", "ts_add_policy")}</div>` : "";
        const fwd = X.forwards.length ? this.table(["ts_col_name", "ts_col_notional", "ts_col_rate", "ts_col_maturity", "ts_col_fair_value", ""], X.forwards.map((f) => [
            `<strong>${tsEsc(f.name)}</strong><br><span class="note">${tsEsc(this.hedgeWords(f))}</span>`, tsEsc(this.money(f.notional, f.buy)), tsEsc(`${(f.rate.num / f.rate.den).toFixed(4)}`), `<bdi>${tsEsc(f.maturity)}</bdi>`, tsEsc(this.money(f.marks.at(-1)?.fv ?? 0, f.sell)),
            this.acts([this.btn(`open:${f.id}`, this.open === f.id ? "ts_hide" : "ts_show", "link")])
        ]), [1, 2, 4]) : this.none("ts_no_forwards");
        const f = X.forwards.find((x) => x.id === this.open);
        const addFwd = this.reader() ? `<div class="acl-form">${this.field("tsFName", "fname", "ts_col_name", "ts_hint_forward")}${this.field("tsFCur", "fcur", "ts_f_buy_currency", `raw:${this.otherCur()}`)}${this.field("tsFAmt", "famt", "ts_col_notional", "raw:500000.00", "decimal")}${this.field("tsFRate", "frate", "ts_col_rate", this.quoteHint(110), "decimal")}${this.field("tsFSrc", "fsrc", "ts_col_source", "ts_hint_quote")}${this.field("tsFMat", "fmat", "ts_col_maturity", "of_hint_date", "numeric")}</div><div class="acl-acts">${this.btn("addfwd", "ts_add_forward")}</div>` : "";
        const ex = X.exposure(day);
        const expo = ex.length ? this.table(["ts_col_currency", "ts_col_bank", "ts_col_items", "ts_col_forwards", "ts_col_net"], ex.map((r) => [`<bdi>${tsEsc(r.currency)}</bdi>`, tsEsc(this.money(r.bank, r.currency)), tsEsc(this.money(r.items, r.currency)), tsEsc(this.money(r.forwards, r.currency)), `<strong>${tsEsc(this.money(r.net, r.currency))}</strong>`]), [1, 2, 3, 4]) : this.none();
        return `${this.top("acc_hedging")}${this.section("ts_exposure", expo, "ts_exposure_rule")}${this.section("ts_exposures", `${exp}${addExp}`)}${this.section("ts_policies", `${pol}${addPol}`, "ts_policies_rule")}${this.section("ts_forwards", fwd, "ts_forwards_rule")}${f ? this.forwardDetail(f) : ""}${addFwd ? this.section("ts_add_forward", addFwd) : ""}`;
    }
    hedgeWords(f) {
        if (!f.hedge)
            return this.t("ts_no_hedge");
        const x = this.X.exposures.find((e) => e.id === f.hedge.exposure);
        return f.hedge.ended ? this.t("ts_hedge_ended", { d: tsIso(f.hedge.ended) }) : this.t("ts_hedge_of", { r: x?.ref ?? "" });
    }
    forwardDetail(f) {
        const X = this.X, acts = [];
        if (!f.approvedBy && this.boss() && f.by !== this.who)
            acts.push(this.btn(`approvef:${f.id}`, "ts_approve", "primary"));
        const marks = f.marks.length ? this.table(["ts_col_when", "ts_col_rate", "ts_col_fair_value", "ts_col_offset", "ts_col_reserve"], f.marks.map((m) => [`<bdi>${tsEsc(m.date)}</bdi>`, `${tsEsc((m.rate.num / m.rate.den).toFixed(4))}<br><span class="note">${tsEsc(m.rate.source)}</span>`, tsEsc(this.money(m.fv, f.sell)), m.offsetBp === null ? "—" : tsEsc(tsBp(m.offsetBp)), tsEsc(this.money(m.reserve, f.sell))]), [2, 3, 4]) : this.none("ts_no_marks");
        const valid = X.policies.filter((p) => p.validatedBy), open = X.exposures.filter((x) => !x.settled && x.currency === f.buy && x.kind === "payable");
        const designate = f.approvedBy && !f.hedge && !f.settled && this.reader() ? (valid.length ? `<div class="acl-form">${this.select("tsDPol", "dpol", "ts_policies", valid.map((p) => [p.id, p.objective]))}${this.select("tsDExp", "dexp", "ts_exposures", open.map((x) => [x.id, x.ref]))}</div><div class="acl-acts">${this.btn(`designate:${f.id}`, "ts_designate", "primary")}</div>` : noticeHtml(this.t, { level: "info", text: this.t("ts_why_policy"), how: this.t("ts_policy_how") })) : "";
        const mark = f.approvedBy && !f.settled && this.reader() ? `<div class="acl-form">${this.field("tsMDay", "mday", "ts_col_when", "of_hint_date", "numeric")}${this.field("tsMRate", "mrate", "ts_col_rate", this.quoteHint(112), "decimal")}${this.field("tsMSrc", "msrc", "ts_col_source", "ts_hint_quote")}</div><div class="acl-acts">${this.btn(`mark:${f.id}`, "ts_measure", "primary")}</div>` : "";
        const settle = f.marks.at(-1)?.date === f.maturity && !f.settled && this.reader() ? `<div class="acl-form">${this.field("tsSRef", "sref", "ts_f_bank_ref", "raw:FX-778")}</div><div class="acl-acts">${this.btn(`settle:${f.id}`, "ts_settle", "primary")}</div>` : f.settled ? `<p>${this.c.chip("confirmed")} ${tsEsc(this.t("ts_settled_on", { d: tsIso(f.settled.date), r: f.settled.bankRef }))}</p>` : "";
        return `${this.section(f.name, `<p>${this.approvedCell(f)} · ${tsEsc(this.hedgeWords(f))}</p>${this.acts(acts)}${designate}`, undefined, true)}${this.section("ts_marks", `${marks}${mark}${settle}`, "ts_marks_rule")}`;
    }
    ladderPage() {
        const X = this.X, day = this.c.today, L = this.stress ? X.ladder(day, { accelerate: X.borrowings.filter((b) => b.drawn && X.lastTest(b.id)?.rows.some((r) => r.state === "breach")).map((b) => b.id), sell: X.investments.filter((v) => v.bought).map((v) => ({ id: v.id, haircutBp: 500 })) }) : X.ladder(day);
        if (!L)
            return this.top("acc_ladder");
        // One small table per currency (period, flows, running total) so the ladder reads on a phone as well as a computer.
        const label = (b) => this.t(b === "later" ? "ts_later" : `ts_b_${b}`);
        const perCur = L.currencies.map((c) => `<h3><bdi>${tsEsc(c.currency)}</bdi></h3><div class="dg-wrap"><table class="of-table cf-weeks"><thead><tr><th>${tsEsc(this.t("ts_col_period"))}</th><th class="of-num">${tsEsc(this.t("ts_running"))}</th></tr></thead><tbody>`
            + `<tr><td>${tsEsc(this.t("ts_col_opening"))}</td><td class="of-num"><strong>${tsEsc(this.money(c.opening, c.currency))}</strong></td></tr>`
            + c.cells.map((v, i) => `<tr${c.running[i] < 0 ? ' class="cf-below"' : ""}><td><strong>${tsEsc(label(L.buckets[i]))}</strong><br><span class="note">${tsEsc(this.t("ts_col_flows"))} <bdi>${tsEsc(this.money(v, c.currency))}</bdi></span></td><td class="of-num"><strong>${tsEsc(this.money(c.running[i], c.currency))}</strong>${c.running[i] < 0 ? `<br><span class="note">${this.c.icon("ui-warning")} ${tsEsc(this.t("ts_short"))}</span>` : ""}</td></tr>`).join("") + "</tbody></table></div>").join("");
        const low = L.currencies.map((c) => `<div class="card"><span>${tsEsc(this.t("ts_lowest_in", { c: tsIso(c.currency) }))}</span><strong>${tsEsc(this.money(c.lowest, c.currency))}</strong></div>`).join("");
        const flows = X.flows(day).slice(0, 40);
        return `${this.top("acc_ladder")}<div class="acl-acts">${this.btn("stress", this.stress ? "ts_stress_off" : "ts_stress_on", this.stress ? "primary" : "secondary")}</div>${this.stress ? noticeHtml(this.t, { level: "info", text: this.t("ts_stress_note") }) : ""}<div class="cards">${low}</div>${this.section("ts_ladder", perCur, "ts_ladder_rule")}${this.section("ts_flows", flows.length ? this.table(["ts_col_when", "ts_col_currency", "ts_col_amount", "ts_col_what"], flows.map((f) => [`<bdi>${tsEsc(f.day)}</bdi>`, `<bdi>${tsEsc(f.currency)}</bdi>`, tsEsc(this.money(f.amount, f.currency)), tsEsc(f.label)]), [2]) : this.none())}${outputsHtml((k) => this.t(k), tsEsc, "of:ts:out:ladder")}`;
    }
    // ---- files from the same figures --------------------------------------------------------------------------------------------------
    docFor(kind) {
        const X = this.X, root = typeof document !== "undefined" ? document.documentElement : null, mc = (v, cur) => ({ text: this.money(v, cur), minor: v, decimals: glDecimals(cur) ?? 2 });
        const rowsOf = (rows, cur) => ({ head: [this.t("ts_col_to"), this.t("ts_col_opening"), this.t("ts_col_interest"), this.t("ts_col_coupon"), this.t("ts_col_principal"), this.t("ts_col_closing")], num: [1, 2, 3, 4, 5], rows: rows.map((r) => [r.to, mc(r.opening, cur), mc(r.interest, cur), mc(r.coupon, cur), mc(r.principal, cur), mc(r.closing, cur)]) });
        let sections = [];
        if (kind === "debt")
            sections = X.borrowings.map((b) => { const s = X.schedule(b); return { heading: `${b.name} · ${this.t("ts_effective_rate", { r: tsRatePct(s.rate) })}`, table: rowsOf(s.rows, b.currency) }; });
        else if (kind === "investments")
            sections = X.investments.map((v) => { const s = X.invSchedule(v); return { heading: `${v.name} · ${this.t(`ts_class_${v.cls}`)} · ${this.t("ts_effective_rate", { r: tsRatePct(s.rate) })}`, table: rowsOf(s.rows, v.currency) }; });
        else {
            const L = X.ladder(this.c.today);
            sections = L.currencies.map((c) => ({ heading: c.currency, table: { head: [this.t("ts_col_opening"), ...L.buckets.map((b) => this.t(b === "later" ? "ts_later" : `ts_b_${b}`))], num: L.buckets.map((_, i) => i + 1).concat([0]), rows: [[mc(c.opening, c.currency), ...c.cells.map((v) => mc(v, c.currency))], [mc(c.opening, c.currency), ...c.running.map((v) => mc(v, c.currency))]] } }));
        }
        const title = this.t(`of_page_acc_${kind === "ladder" ? "ladder" : kind}`);
        return { title, about: [this.t("of_out_made", { date: this.c.today })], sections, lang: root?.lang || "en", dir: root?.dir === "rtl" ? "rtl" : "ltr", file: `${title} ${this.c.today}` };
    }
    // ---- the sample ------------------------------------------------------------------------------------------------------------------
    /** A syndicated loan with covenants, a bond at amortised cost, two foreign-currency payables, a validated policy and a hedged forward (invented). */
    loadSample() {
        const X = this.X, b = this.c.books(), A = "u-amina", J = "u-jean", O = "u-owner", today = this.c.today;
        if (X.borrowings.length) {
            this.sampleOn = true;
            return;
        }
        const ok = (r) => { if (r.ok && r.id)
            b.approvePending(r.id, J); };
        if (!b.entries.some((e) => e.lines.some(([a]) => a === "1020")))
            b.ownerIn({ date: addMonths(today, -13), amount: 50_000_000, way: "bank", by: O });
        const start = addMonths(today, -12), mat = addMonths(start, 36);
        const L = X.addBorrowing({ name: this.t("ts_s_loan"), kind: "syndicated_loan", lenders: [{ name: this.t("ts_s_bank_a"), bp: 5000 }, { name: this.t("ts_s_bank_b"), bp: 3000 }, { name: this.t("ts_s_bank_c"), bp: 2000 }], principal: 100_000_000, fees: 1_500_000, rateBp: 600, dayCount: "30_360", every: 12, start, maturity: mat, repayment: "bullet", covenants: [{ kind: "net_debt_to_ebitda", limit: 30000 }, { kind: "interest_cover", limit: 40000 }] }, A);
        if (L.ok) {
            X.approveBorrowing(L.id, J);
            ok(X.draw(L.id, A));
            ok(X.postBorrowingPeriod(L.id, 1, A));
            X.testCovenants(L.id, today, A, { ebitda: 25_000_000, evidence: this.t("ts_s_evidence") });
        }
        const V = X.addInvestment({ name: this.t("ts_s_bond"), issuer: this.t("ts_s_issuer"), face: 10_000_000, price: 9_730_000, couponBp: 400, dayCount: "30_360", every: 12, start, maturity: mat, model: "hold_to_collect", sppi: true, framework: "ifrs9" }, A);
        if (V.ok) {
            X.approveInvestment(V.id, J);
            ok(X.buy(V.id, A));
            X.setRisk(V.id, { stage: 1, pd12Bp: 50, pdLifeBp: 300, lgdBp: 4500, source: this.t("ts_s_rating") }, A);
            ok(X.postCreditLoss(V.id, start, A));
            ok(X.postInvestmentPeriod(V.id, 1, A));
        }
        const W = X.addInvestment({ name: this.t("ts_s_bond_2"), issuer: this.t("ts_s_issuer"), face: 5_000_000, price: 5_000_000, couponBp: 500, dayCount: "30_360", every: 12, start, maturity: mat, model: "hold_to_collect_and_sell", sppi: true, framework: "ifrs9" }, A);
        if (W.ok) {
            X.approveInvestment(W.id, J);
            ok(X.buy(W.id, A));
            X.setRisk(W.id, { stage: 1, pd12Bp: 50, pdLifeBp: 300, lgdBp: 4500, source: this.t("ts_s_rating") }, A);
            ok(X.remeasure(W.id, { day: addMonths(start, 6), value: 5_080_000, source: "dealer_quote", level: 2 }, A));
        }
        const due = addMonths(today, 2), trade = addMonths(today, -1);
        // The hedged payable is in a currency other than the books' own: euros, or US dollars when the books are in euros.
        const fx = this.otherCur();
        const P = X.addExposure({ kind: "payable", currency: fx, amount: 4_900_000, due, ref: this.t("ts_s_payable") }, A);
        const pol = X.addPolicy({ objective: this.t("ts_s_objective"), strategy: this.t("ts_s_strategy"), hedged_risk: `${fx}/${X.base}`, instrument: "fx_forward", ratio_bp: 10000, method: "dollar_offset" }, A);
        if (pol.ok)
            X.validatePolicy(pol.id, O);
        // The quote comes from the placeholder rate table, so it fits the books' own currency; where either currency has no rate
        // there, the sample has no forward to hedge with (never a guessed rate). The mark moves the quote by 112/110, as a sample.
        const q = sampleQuote(fx, X.base);
        const F = q === null ? null : X.addForward({ name: this.t("ts_s_forward"), buy: fx, notional: 5_000_000, rate: { num: q, den: 10000, source: this.t("ts_s_quote") }, trade, maturity: due }, A);
        if (q !== null && F?.ok && P.ok && pol.ok) {
            X.approveForward(F.id, J);
            X.designate(F.id, { policy: pol.id, exposure: P.id, from: trade }, A);
            ok(X.mark(F.id, { date: today, rate: { num: Math.round(q * 112 / 110), den: 10000, source: this.t("ts_s_quote") } }, A));
        }
        this.who = A;
        this.sampleOn = true;
        this.open = L.id ?? "";
    }
    reset() { this.note = null; }
    /** The other currency of the sample and the hints: euros, or US dollars when the books are in euros. */
    otherCur() { return sampleOther(this.X.base); }
    /** A rate hint from the placeholder table (moved by per/110), or the plain number hint when no rate is known. */
    quoteHint(per) {
        const q = sampleQuote(this.otherCur(), this.X.base);
        if (q === null)
            return "fmt:amount";
        const n = Math.round(q * per / 110), whole = Math.floor(n / 10000), frac = String(n % 10000).padStart(4, "0");
        return `raw:${whole}.${frac}`;
    }
    // ---- buttons and typing ---------------------------------------------------------------------------------------------------------------
    jump = null;
    takeJump() { const j = this.jump; this.jump = null; return j; }
    amt(k, cur = this.X.base) { return parseAmount((this.f[k] ?? "").trim(), glDecimals(cur) ?? 2); }
    bp(k) { const v = (this.f[k] ?? "").trim(); return v ? parseAmount(v, 2) : null; }
    clear(keys) { for (const k of keys)
        this.f[k] = ""; }
    act(a) {
        if (!a.startsWith("of:ts:"))
            return false;
        const parts = a.split(":"), k = parts[2] ?? "", v = parts.slice(3).join(":"), X = this.X, who = this.who, f = this.f;
        this.note = null;
        if (k === "sample")
            this.loadSample();
        else if (k === "go")
            this.jump = v;
        else if (k === "open")
            this.open = this.open === v ? "" : v;
        else if (k === "stress")
            this.stress = !this.stress;
        else if (k === "approveb")
            this.said(X.approveBorrowing(v, who), "ts_ok_approved");
        else if (k === "approvei")
            this.said(X.approveInvestment(v, who), "ts_ok_approved");
        else if (k === "approvef")
            this.said(X.approveForward(v, who), "ts_ok_approved");
        else if (k === "draw")
            this.said(X.draw(v, who), "ts_ok_sent");
        else if (k === "buy")
            this.said(X.buy(v, who), "ts_ok_sent");
        else if (k === "periodb") {
            const b = X.borrowings.find((x) => x.id === v);
            if (b)
                this.said(X.postBorrowingPeriod(v, b.posted.length + 1, who), "ts_ok_sent");
        }
        else if (k === "periodi") {
            const i = X.investments.find((x) => x.id === v);
            if (i)
                this.said(X.postInvestmentPeriod(v, i.posted.length + 1, who), "ts_ok_sent");
        }
        else if (k === "test") {
            const eb = (f["ceb"] ?? "").trim() ? this.amt("ceb") : undefined;
            if (eb === null)
                this.said({ ok: false, why: "ts_why_amount" }, "");
            else
                this.said(X.testCovenants(v, (f["cday"] ?? "").trim() || this.c.today, who, eb !== undefined ? { ebitda: eb, evidence: f["cev"] ?? "" } : undefined), "ts_ok_tested");
        }
        else if (k === "risk") {
            const st = f["rstage"] ?? (X.investments.find((x) => x.id === v)?.framework === "us_gaap" ? "lifetime" : "1");
            this.said(X.setRisk(v, { stage: st === "lifetime" ? "lifetime" : Number(st), pd12Bp: this.bp("rp12") ?? -1, pdLifeBp: this.bp("rpl") ?? -1, lgdBp: this.bp("rlgd") ?? -1, source: f["rsrc"] ?? "" }, who), "ts_ok_saved");
        }
        else if (k === "remeasure") {
            const cur = X.investments.find((x) => x.id === v)?.currency ?? X.base;
            if (this.said(X.remeasure(v, { day: (f["fvday"] ?? "").trim() || this.c.today, value: this.amt("fvval", cur) ?? -1, source: f["fvsrc"] ?? TI_FV.sources[0], level: Number(f["fvlvl"] ?? TI_FV.levels[0]) }, who), "ts_ok_sent"))
                this.clear(["fvday", "fvval"]);
        }
        else if (k === "sell") {
            const cur = X.investments.find((x) => x.id === v)?.currency ?? X.base;
            if (this.said(X.sell(v, { day: (f["sday"] ?? "").trim() || this.c.today, proceeds: this.amt("spro", cur) ?? -1 }, who), "ts_ok_sent"))
                this.clear(["sday", "spro"]);
        }
        else if (k === "ecl")
            this.said(X.postCreditLoss(v, this.c.today, who), "ts_ok_sent");
        else if (k === "validate")
            this.said(X.validatePolicy(v, who), "ts_ok_validated");
        else if (k === "designate") {
            const pol = f["dpol"] ?? X.policies.find((p) => p.validatedBy)?.id ?? "", ex = f["dexp"] ?? X.exposures.find((x) => !x.settled)?.id ?? "";
            this.said(X.designate(v, { policy: pol, exposure: ex, from: this.c.today }, who), "ts_ok_designated");
        }
        else if (k === "mark") {
            const r = parseAmount((f["mrate"] ?? "").trim(), 4);
            if (this.said(r === null ? { ok: false, why: "ts_why_rate" } : X.mark(v, { date: (f["mday"] ?? "").trim() || this.c.today, rate: { num: r, den: 10000, source: f["msrc"] ?? "" } }, who), "ts_ok_sent"))
                this.clear(["mday", "mrate", "msrc"]);
        }
        else if (k === "settle")
            this.said(X.settle(v, { date: this.c.today, bankRef: f["sref"] ?? "" }, who), "ts_ok_sent");
        else if (k === "paid")
            this.said(X.paid(v, this.c.today, who), "ts_ok_sent");
        else if (k === "addloan") {
            const lenders = (f["blenders"] ?? "").split(",").map((s) => s.trim()).filter(Boolean).map((s) => { const m = /^(.*?)\s+(\d+(?:\.\d+)?)%?$/.exec(s); return { name: m ? m[1] : s, bp: m ? parseAmount(m[2], 2) ?? 0 : 10000 }; });
            const cov = [["net_debt_to_ebitda", this.amt("bnd")], ["interest_cover", this.amt("bic")]].filter(([, x]) => x !== null && x > 0).map(([kind, x]) => ({ kind: kind, limit: x * 100 }));
            const r = X.addBorrowing({ name: f["bname"] ?? "", kind: f["bkind"] ?? "syndicated_loan", lenders, principal: this.amt("bprin") ?? 0, fees: this.amt("bfees") ?? 0, rateBp: this.bp("brate") ?? -1, dayCount: (f["bdc"] ?? "30_360"), every: Number(f["bevery"] ?? 12), start: (f["bstart"] ?? "").trim(), maturity: (f["bmat"] ?? "").trim(), repayment: f["brep"] ?? "bullet", covenants: cov }, who);
            if (this.said(r, "ts_ok_added")) {
                this.open = r.id;
                this.clear(["bname", "blenders", "bprin", "bfees", "brate", "bstart", "bmat", "bnd", "bic"]);
            }
        }
        else if (k === "addbond") {
            const fw = (f["ifw"] ?? "ifrs9");
            const r = X.addInvestment({ name: f["iname"] ?? "", issuer: f["iiss"] ?? "", face: this.amt("iface") ?? 0, price: this.amt("iprice") ?? 0, couponBp: this.bp("icoup") ?? -1, dayCount: "30_360", every: 12, start: (f["istart"] ?? "").trim(), maturity: (f["imat"] ?? "").trim(), model: f["imodel"] ?? "hold_to_collect", sppi: (f["isppi"] ?? "yes") === "yes", ...(fw === "us_gaap" ? { intent: f["iintent"] ?? "held_to_maturity" } : {}), framework: fw }, who);
            if (this.said(r, "ts_ok_added")) {
                this.open = r.id;
                this.clear(["iname", "iiss", "iface", "iprice", "icoup", "istart", "imat"]);
            }
        }
        else if (k === "addexp") {
            const cur = (f["ecur"] ?? "").trim().toUpperCase();
            if (this.said(X.addExposure({ kind: "payable", currency: cur, amount: this.amt("eamt", cur) ?? 0, due: (f["edue"] ?? "").trim(), ref: f["eref"] ?? "" }, who), "ts_ok_added"))
                this.clear(["eref", "ecur", "eamt", "edue"]);
        }
        else if (k === "addpol") {
            if (this.said(X.addPolicy({ objective: f["pobj"] ?? "", strategy: f["pstr"] ?? "", hedged_risk: f["prisk"] ?? "", instrument: "fx_forward", ratio_bp: 10000, method: "dollar_offset" }, who), "ts_ok_added"))
                this.clear(["pobj", "pstr", "prisk"]);
        }
        else if (k === "addfwd") {
            const cur = (f["fcur"] ?? "").trim().toUpperCase(), r = parseAmount((f["frate"] ?? "").trim(), 4);
            const res = r === null ? { ok: false, why: "ts_why_rate" } : X.addForward({ name: f["fname"] ?? "", buy: cur, notional: this.amt("famt", cur) ?? 0, rate: { num: r, den: 10000, source: f["fsrc"] ?? "" }, trade: this.c.today, maturity: (f["fmat"] ?? "").trim() }, who);
            if (this.said(res, "ts_ok_added")) {
                this.open = res.id ?? "";
                this.clear(["fname", "fcur", "famt", "frate", "fsrc", "fmat"]);
            }
        }
        else if (k === "out") {
            const [what, kind] = v.split(":");
            if (OUTPUT_KINDS.includes(kind))
                deliverOutput(this.docFor(what), kind);
        }
        return true;
    }
    input(key, value) {
        if (!key.startsWith("of:ts:"))
            return false;
        const rest = key.slice(6);
        if (rest === "who") {
            this.who = value;
            this.note = null;
        }
        else if (rest.startsWith("f:"))
            this.f[rest.slice(2)] = value;
        return true;
    }
}
