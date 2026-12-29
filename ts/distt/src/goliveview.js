/** Opening a new company, country or branch on screen (enterprise step 11; catalog/golive.v1.json; Johnny's PLT-01): moving records
 *  in with a rehearsal and control totals, the month beside the old system, the country's rules, who has access and until when, own
 *  fields and industry packs, outside apps, and the timed restore. Drawn only here from ts/src/golivelive.ts, trustlive.ts,
 *  shapelive.ts and hooklive.ts. Words live in web/office (prefix gv_). The host binds data-act (of:gv:...), data-in (of:gv:...) and
 *  data-file (of:gv:file). The labelled sample runs on its own books and records and never touches the business's own. */
import { copyFieldHtml } from "./copyfield.js";
import { LiveGoLive, LiveRestore, GV_REG, gvGuess, gvSumCols } from "./golivelive.js";
import { gvBooksDoor, gvCrmDoor, gvStockDoor } from "./golivedoors.js";
import { LiveTrust } from "./trustlive.js";
import { LiveShape } from "./shapelive.js";
import { LiveApps, hkCheck } from "./hooklive.js";
import { GOLIVE } from "./golive.generated.js";
import { LiveBooks } from "./acclive.js";
import { LiveCRM } from "./crmlive.js";
import { LiveLeads } from "./leadlive.js";
import { LiveDeals } from "./deallive.js";
import { LiveStock } from "./stocklive.js";
import { LiveInbox } from "./inboxlive.js";
import { LiveService, sampleCalendar } from "./servicelive.js";
import { ACC_PEOPLE } from "./accview.js";
import { splitCsv } from "./statements.js";
import { chPrint } from "./chainlog.js";
import { noticeHtml } from "./errorbox.js";
import { uploadHtml } from "./placeholder.js";
import { parseAmount } from "./enterprise.js";
import { glDecimals } from "./glcore.js";
export const GV_PAGES = ["go_plan", "go_country", "go_access", "go_shape", "go_apps", "go_restore", "crm_move_in", "crm_packs"];
/** Which kinds each page's own service moves; the plan page moves all of them. */
const GV_AREAS = { go_plan: ["acc", "stock", "crm"], crm_move_in: ["crm"] };
const GV_PEOPLE = [...ACC_PEOPLE.map((p) => ({ id: p.id, role: p.role === "staff" ? "accountant" : p.role, name: p.name, word: p.role === "staff" ? "of_role_accountant" : `of_role_${p.role}` })), { id: "u-law", role: "lawyer", name: "", word: "gv_r_lawyer" }, { id: "u-hr", role: "hr", name: "", word: "cm_role_hr" }];
const GV_WHY = { gv_why_role: "fa_why_role", gv_why_own: "so_why_own", gv_why_reason: "gr_why_reason", gv_why_name: "gr_why_name", gv_why_missing: "fc_why_missing", gv_why_state: "fa_why_state", gv_why_moved: "fa_why_state", gv_why_not_moved: "gv_why_approve", gv_why_kind: "tx_why_kind", gv_why_door: "fa_why_state",
    gv_why_assess: "gv_why_reviewer", gv_why_right: "fa_why_role", gv_why_person: "fc_why_person", gv_why_same: "fa_why_state", gv_why_listed: "gv_why_app_missing", gv_why_scope: "gv_why_agree", gv_why_many: "gw_why_account_many", gv_why_review_open: "fa_why_state", gv_why_signed_out: "gv_why_ended", gv_why_options: "gv_why_details", gv_why_link: "gv_why_details", gv_why_answer: "gv_why_details", gv_why_changed: "gv_why_approve", gv_why_key: "gv_why_details", gv_why_version: "gv_why_details", gv_why_version_ended: "gv_why_details", gv_why_slow: "gv_why_details", gv_why_keeps: "gv_why_details", gv_why_required: "gv_why_value", gv_why_minutes: "gv_why_details", gv_why_days: "gv_why_details", gv_why_reference: "gv_why_details", gv_why_personal: "gv_why_details", gv_why_factor: "gv_why_details", gv_why_twice: "gv_why_details", gv_why_law_late: "gv_why_gates" };
const GV_KIND = { chart: "crl_accounts", customers: "of_fig_customers", suppliers: "bu_supplier_list", open_invoices: "acl_open_invoices", open_bills: "acl_bills_owed", opening_balances: "acl_e_opening", stock_items: "of_page_st_items", opening_stock: "wh_stock_on_hand", accounts: "pa_col_companies", contacts: "crl_contacts", leads: "of_page_crm_leads", deals: "of_page_crm_deals", activities: "gv_k_activities", cases: "of_page_crm_cases", campaigns: "of_page_gr_campaigns", consents: "gw_col_consents" };
const GV_COL = { ref: "acl_f_ref", code: "gl_f_code", number: "so_col_no", name: "crl_f_name", type: "of_col_type", account: "acl_f_account", debit: "acl_f_debit", credit: "acl_f_credit", email: "of_field_email", phone: "of_field_phone", kind: "of_col_type", tags: "of_col_type", customer_ref: "of_customer", supplier_ref: "of_kind_supplier", issued_on: "iv_col_issued", received_on: "acl_col_received", due_on: "iv_col_due", amount: "of_col_amount",
    product_ref: "of_item", place: "wh_f_warehouse", quantity: "of_quantity", unit: "wh_f_unit", unit_cost: "gv_c_unit_cost", country: "crl_f_country", parent_ref: "crl_f_parent", industry: "crl_f_industry", account_ref: "crl_f_account", title: "crl_f_title", company: "acl_company", source: "fa_col_source", language: "crl_f_lang", stage: "of_col_stage", close_on: "pl_close_date", contact_ref: "of_kind_contact", date: "of_col_date", text: "sd_col_text", subject: "sd_col_title", opened_on: "of_col_date", state: "of_col_state", sent_on: "iv_col_issued", sent_to: "of_people", channel: "sd_col_channel", answer: "cm_col_answer", given_on: "of_col_date" };
const GV_STATE = { draft: "of_state_draft", rehearsed: "gv_st_rehearsed", approved: "of_state_approved", cut_over: "gv_col_arrived", live: "fb_state_live", replaced: "fw_log_superseded", off: "gv_st_off", in_review: "sd_kb_in_review", reviewed: "gr_dom_verified", on: "ag_state_on", noted: "sd_col_waiting", assessed: "of_to_do", done: "of_done", not_needed: "fw_out_skipped", asked: "sd_col_waiting", open: "acl_dispute_open", ended: "iv_sub_ended", refused: "sc_f_refused", listed: "of_state_approved", removed: "fw_log_superseded", waiting: "sd_col_waiting", sent: "of_state_issued", stopped: "iv_sub_ended" };
const GV_MEASURE = { income: "of_income", costs: "fa_col_costs", profit: "of_profit", bank: "of_acct_1020", receivables: "gl_tile_owed_by_customers", payables: "acl_bills_owed" };
const GV_AREA = { tax: "of_tax", invoicing: "gv_a_invoicing", banking: "of_acct_1020", payroll: "cf_kind_payroll", privacy: "gv_a_privacy", acc: "gv_a_books", inv: "gv_a_invoicing", crm: "of_fig_customers", stock: "wh_stock_on_hand", hr: "of_people", project: "gv_a_projects" };
const GV_GATE = { moved: "gv_g_moved", parallel: "gv_g_parallel", country: "gv_g_country", access: "gv_g_access", restore: "gv_g_restore" };
const GV_TYPE = { text: "sd_col_text", number: "of_ftype_number", date: "of_ftype_date", choice: "of_ftype_choice", yes_no: "gv_t_yes_no", money: "of_ftype_money", link: "gl_col_link" };
const GV_REC = { accounts: "pa_col_companies", contacts: "crl_contacts", deals: "of_page_crm_deals", products: "pl_f_products", projects: "gv_a_projects", customers: "of_fig_customers" };
const GV_SCOPE = { "accounts.read": "pa_col_companies", "deals.read": "of_page_crm_deals", "deals.write": "gv_s_deals_write", "invoices.read": "gv_a_invoicing", "stock.read": "wh_stock_on_hand", "cases.read": "of_page_crm_cases" };
const GV_PERM = { view: "gv_p_view", prepare: "gv_p_prepare", approve: "of_do_approve", post: "gv_p_post", export: "gv_p_export" };
const gvEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const GV_SUPPORT = "LynkSupport";
export class GvView {
    c;
    who = "u-amina";
    note = null;
    sampleOn = false;
    jump = null;
    f = {};
    mine = null;
    demo = null;
    later = 0;
    sheet = null;
    once = null;
    seen = new Set();
    copies = new Map();
    constructor(c) {
        this.c = c;
    }
    takeJump() { const j = this.jump; this.jump = null; return j; }
    reset() { this.note = null; this.once = null; }
    /** Minutes: the page's day with the clock's own time, and in the sample the half hours the person let pass. */
    now = () => Date.parse(`${this.c.today}T00:00:00Z`) / 60_000 + (Math.floor(Date.now() / 60_000) % 1440) + (this.sampleOn ? this.later : 0);
    random = () => { if (this.c.random)
        return this.c.random(); const b = new Uint8Array(24); globalThis.crypto.getRandomValues(b); return [...b].map((x) => x.toString(16).padStart(2, "0")).join(""); };
    /** A whole empty set of services: for a rehearsal, or for the sample. */
    empty() {
        const crm = new LiveCRM(GV_PEOPLE, () => this.c.today), books = new LiveBooks(GV_PEOPLE), deals = new LiveDeals(crm, ACC_PEOPLE), leads = new LiveLeads(crm, () => this.c.today), inbox = new LiveInbox(), service = new LiveService(inbox);
        leads.setRules([], "u-jean");
        deals.pipelines = [{ id: "main", name: this.t("of_page_crm_deals"), chances: {}, exit: {}, playbook: {} }];
        service.calendars = [sampleCalendar()];
        return { books, crm, leads, deals, stock: new LiveStock(), service };
    }
    casesOf(S) {
        return { has: (id) => !!S.case(id), open: (o) => {
                const cal = S.calendars[0]?.id ?? "", at = Date.parse(`${o.opened || this.c.today}T08:00:00Z`) / 60_000;
                if (!S.customers.some((c) => c.id === o.contact))
                    S.addCustomer({ id: o.contact, org: "", entitlement: "standard", calendar: cal });
                if (!S.categories.some((c) => c.id === "moved_in"))
                    S.addCategory({ id: "moved_in", skills: [], rootCause: false });
                const c = S.inbox.open("email", o.contact, "", this.c.lang?.() ?? "en", o.subject, at);
                return c.ok ? S.open({ conv: c.id, category: "moved_in", priority: "normal", severity: "sev4", at }) : { ok: false, why: "crl_why_missing" };
            } };
    }
    door(set, area, real, p) {
        let s = set().sv;
        if (!real) {
            const k = `${this.sampleOn}:${p.id}:${p.rehearsals.length}`;
            if (!this.copies.has(k)) {
                this.copies.clear();
                const e = this.empty();
                e.books.startIn(p.country);
                this.copies.set(k, e);
            }
            s = this.copies.get(k);
        }
        const o = { day: p.day, decimals: p.decimals };
        return area === "acc" ? gvBooksDoor(s.books, { ...o, second: () => p.approvedBy ?? "u-jean" }) : area === "stock" ? gvStockDoor(s.stock, { ...o, place: "MAIN" }) : gvCrmDoor(s.crm, s.leads, s.deals, this.casesOf(s.service), { currency: p.currency, decimals: p.decimals, pipeline: s.deals.pipelines[0]?.id ?? "", country: p.country, language: this.c.lang?.() ?? "en" });
    }
    make(sv, owner) {
        const parts = [{ id: "books", copy: () => sv.books.snapshot(), inside: (t) => LiveBooks.restore(sv.books.people, t).entries.map((e) => ({ id: e.id, print: chPrint([e.date, e.lines]) })) },
            { id: "crm", copy: () => JSON.stringify([sv.crm.accounts, sv.crm.contacts]), inside: (t) => JSON.parse(t).flat().map((x) => ({ id: x.id, print: chPrint(x) })) }];
        const read = (_m, practice, scope) => (practice ? [{ id: "SAMPLE-1" }] : scope.startsWith("deals") ? sv.deals.deals.map((d) => ({ id: d.id, stage: d.stage, amount: d.amount, currency: d.currency })) : scope === "accounts.read" ? sv.crm.liveAccounts().map((a) => ({ id: a.id, country: a.country })) : scope === "stock.read" ? sv.stock.stockList().map((x) => ({ item: x.sku, place: x.wh, quantity: x.onHand / 1000 })) : scope === "cases.read" ? sv.service.cases.map((x) => ({ id: x.ref, state: x.state })) : sv.books.openItems("customers").items.map((i) => ({ number: i.no, open: i.open })));
        let set;
        const go = new LiveGoLive(GV_PEOPLE, this.now, (a, real, p) => this.door(() => set, a, real, p));
        set = { sv, go, trust: new LiveTrust(this.now, { id: owner, name: "", entity: "HQ", country: this.c.country?.() ?? "", factors: ["passkey"] }, ["sup-1"]), shape: new LiveShape(GV_PEOPLE, this.now, (r) => (r === "accounts" ? sv.crm.liveAccounts().map((a) => a.id) : r === "contacts" ? sv.crm.liveContacts().map((a) => a.id) : r === "deals" ? sv.deals.deals.map((d) => d.id) : r === "products" ? sv.stock.items.map((i) => i.sku) : [])),
            apps: new LiveApps(this.now, this.random, read, ["rev-1"], (w) => w === "u-owner"), rs: new LiveRestore(parts, this.now), plan: "", taken: [] };
        // what a pack brings becomes the services' own: the pipelines' chances for each stage and the kinds of support case
        set.shape.onLive = (x) => {
            for (const p of sv.deals.pipelines.length ? sv.deals.pipelines : [{ id: "main", name: this.t("of_page_crm_deals"), chances: {}, exit: {}, playbook: {} }])
                sv.deals.savePipeline({ ...p, chances: { ...p.chances, ...x.stages } }, "u-owner");
            for (const c of x.cases)
                if (!sv.service.categories.some((y) => y.id === c))
                    sv.service.addCategory({ id: c, skills: [], rootCause: false });
        };
        return set;
    }
    get S() { if (this.sampleOn && this.demo)
        return this.demo; return (this.mine ??= this.make(this.c.own(), "u-owner")); }
    // ---- small parts ---------------------------------------------------------------------------------------------------------------------
    t = (k, v) => this.c.t(k, v);
    why = (w) => this.t(GV_WHY[w] ?? w);
    btn(act, word, cls = "secondary", v) { return `<button class="${cls}" data-act="of:gv:${gvEsc(act)}">${gvEsc(this.t(word, v))}</button>`; }
    acts(list) { return list.length ? `<div class="acl-acts">${list.join("")}</div>` : ""; }
    inl(list) { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
    field(key, label, hint, mode = "text") {
        return `<label class="of-field" for="gv-${gvEsc(key)}"><span>${gvEsc(this.t(label))}</span><input id="gv-${gvEsc(key)}" data-in="of:gv:f:${gvEsc(key)}" inputmode="${mode}" autocomplete="off" data-draft value="${gvEsc(this.f[key] ?? "")}" placeholder="${gvEsc(this.t("of_grid_eg", { x: hint }))}"></label>`;
    }
    select(key, label, opts, redraw = false) {
        const v = opts.some(([a]) => a === this.f[key]) ? this.f[key] : opts[0]?.[0] ?? "";
        return `<label class="of-field" for="gv-${gvEsc(key)}"><span>${gvEsc(this.t(label))}</span><select id="gv-${gvEsc(key)}" data-in="of:gv:${redraw ? "r" : "f"}:${gvEsc(key)}">${opts.map(([a, b]) => `<option value="${gvEsc(a)}"${a === v ? " selected" : ""}>${gvEsc(b)}</option>`).join("")}</select></label>`;
    }
    table(head, rows, num = []) {
        return `<div class="dg-wrap${head.length > 3 ? " acl-wide" : ""}"><table class="of-table of-stack"><thead><tr>${head.map((h, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${gvEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td data-label="${gvEsc(this.t(head[i]))}"${num.includes(i) ? ' class="of-num"' : ""}>${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    none() { return `<p class="note">${gvEsc(this.t("so_none"))}</p>`; }
    st = (s) => gvEsc(this.t(GV_STATE[s] ?? "of_state_draft"));
    pick = (key, first) => this.f[key] || first;
    person(id) { if (id === "sup-1")
        return GV_SUPPORT; const p = GV_PEOPLE.find((x) => x.id === id); return p ? gvEsc(p.name && p.role !== "owner" ? this.t(p.name) : this.t(p.word)) : gvEsc(id); }
    money(n, dec) { try {
        return new Intl.NumberFormat(undefined, { minimumFractionDigits: dec, maximumFractionDigits: dec }).format(n / 10 ** dec);
    }
    catch {
        return String(n);
    } }
    when(min) { return new Date(min * 60_000).toISOString().slice(0, 16).replace("T", " "); }
    total(kind, x, dec) { const c = gvSumCols(kind); return [String(x.count), ...c.filter((k) => k in x.sums).map((k) => (GOLIVE.migration.whole.includes(k) ? String(x.sums[k]) : this.money(x.sums[k], dec)))].join(" · "); }
    top(page, rule) {
        const n = this.note ? noticeHtml(this.t, this.note.ok ? { level: "success", text: this.note.text } : { level: "error", text: this.note.text, how: this.note.how ?? this.t("acl_fix_and_save") }) : "";
        const one = this.once ? noticeHtml(this.t, { level: "info", text: this.t("gv_once_how") }) + copyFieldHtml(this.t, { name: this.t("sv_copy"), value: this.once.text }) : "";
        return `<h1>${gvEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${gvEsc(this.t("gv_sample_on"))}</span></p>${this.acts([this.btn("own", "gv_back_own")])}` : ""}
      <label class="of-field acl-who" for="gvWho"><span>${gvEsc(this.t("acl_working_as"))}</span><select id="gvWho" data-in="of:gv:who">${GV_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${gvEsc(p.name && p.role !== "owner" ? `${this.t(p.name)} · ${this.t(p.word)}` : this.t(p.word))}</option>`).join("")}</select></label>${n}${one}<p class="note">${gvEsc(this.t(rule))}</p>`;
    }
    sampleBtn() { return this.sampleOn ? "" : `<div class="of-empty"><p>${gvEsc(this.t("gv_empty"))}</p>${this.acts([this.btn("sample", "so_load_sample", "primary")])}</div>`; }
    draw(page) {
        switch (page) {
            case "go_country": return this.countryPage(page);
            case "go_access": return this.accessPage(page);
            case "go_shape":
            case "crm_packs": return this.shapePage(page);
            case "go_apps": return this.appsPage(page);
            case "go_restore": return this.restorePage(page);
            default: return this.planPage(page);
        }
    }
    // ---- moving in ---------------------------------------------------------------------------------------------------------------------------
    kinds(page) { return (GV_AREAS[page] ?? GV_AREAS["go_plan"]).flatMap((a) => [...GOLIVE.migration.doors[a]]); }
    gatesOf(s) { return [{ id: "access", done: () => s.trust.reviewed() }, { id: "restore", done: () => s.rs.proven() }]; }
    planPage(page) {
        const s = this.S, p = s.go.plan(s.plan), top = this.top(page, "gv_rule_move");
        if (!p)
            return `${top}${this.sampleBtn()}<section class="of-form"><h2>${gvEsc(this.t("gv_open_plan"))}</h2><div class="acl-form">${this.field("name", "crl_f_name", "Kano Trading")}${this.field("country", "crl_f_country", this.c.country?.() ?? "NG")}${this.field("currency", "gl_f_currency", "EUR")}${this.field("day", "so_f_promo_from", "2027-01-01")}</div>${this.acts([this.btn("open", "gv_open_plan", "primary")])}</section>`;
        const mine = this.kinds(page), files = p.files.filter((f) => mine.includes(f.kind)), chk = s.go.check(p.id).filter((c) => mine.includes(c.kind)), last = p.cut ?? p.rehearsals[p.rehearsals.length - 1], moved = p.state === "cut_over" || p.state === "live";
        const head = `<p><strong>${gvEsc(p.name)}</strong> · ${p.country === "XX" ? "" : `${gvEsc(p.country)} · `}${gvEsc(p.currency)} · ${gvEsc(p.day)} · ${this.st(p.state)}</p>`;
        const gates = page === "go_plan" ? `<h2>${gvEsc(this.t("gv_before_live"))}</h2>${this.table(["of_col_check", "of_col_state"], s.go.gates(p.id, this.gatesOf(s)).map((g) => [gvEsc(this.t(GV_GATE[g.id])), gvEsc(this.t(g.ok ? "of_done" : "sd_col_waiting"))]))}${p.state === "cut_over" ? this.acts([this.btn("live", "cs_step_live", "primary")]) : ""}` : "";
        const problems = chk.flatMap((c) => c.errors.map((e) => [gvEsc(this.t(GV_KIND[c.kind])), e.row ? String(e.row) : "", e.column ? gvEsc(this.t(GV_COL[e.column] ?? "of_col_column")) : "", gvEsc(this.t(e.issue === "not_the_account" ? "gv_issue_account" : `of_issue_${e.issue}`))]));
        const list = files.length ? this.table(["of_col_what", "of_send_file", "gv_col_old", "gv_col_file", "of_col_check"], files.map((f) => { const c = chk.find((x) => x.kind === f.kind); return [gvEsc(this.t(GV_KIND[f.kind])), `<bdi>${gvEsc(f.name)}</bdi>`, gvEsc(this.total(f.kind, c.want, p.decimals)), gvEsc(this.total(f.kind, c.got, p.decimals)), gvEsc(this.t(c.errors.length ? "of_col_problem" : c.agrees ? "wh_agrees" : "wh_differs"))]; }), [2, 3]) : this.none();
        const lines = last ? `<h2>${gvEsc(this.t("gv_arrived"))}</h2>${this.table(["of_col_what", "gv_col_old", "gv_col_arrived", "of_col_check"], last.lines.filter((l) => mine.includes(l.kind)).map((l) => [gvEsc(this.t(GV_KIND[l.kind])), gvEsc(this.total(l.kind, l.want, p.decimals)), gvEsc(this.total(l.kind, l.got, p.decimals)), gvEsc(this.t(l.ok ? "wh_agrees" : "wh_differs"))]), [1, 2])}${last.refused.length ? this.table(["of_col_what", "of_col_row", "acl_f_reason"], last.refused.map((r) => [gvEsc(this.t(GV_KIND[r.kind])), r.row ? String(r.row) : "", gvEsc(this.why(r.why))])) : ""}` : "";
        const steps = moved ? "" : this.acts([this.btn("rehearse", "gv_rehearse", p.state === "draft" ? "primary" : "secondary"), ...(p.state === "rehearsed" ? [this.btn("approve", "of_do_approve", "primary")] : []), ...(p.state === "approved" ? [this.btn("move", "wh_move", "primary")] : [])]);
        return `${top}${head}${gates}<h2>${gvEsc(this.t("ct_files"))}</h2>${list}${problems.length ? `<h3>${gvEsc(this.t("of_col_problem"))}</h3>${this.table(["of_col_what", "of_col_row", "of_col_column", "of_col_problem"], problems)}` : ""}${files.length ? steps : ""}${lines}${moved ? "" : this.fileForm(page, p)}${moved && page === "go_plan" ? this.sideForm(p) : ""}`;
    }
    fileForm(page, p) {
        const kinds = this.kinds(page), kind = kinds.includes(this.f["kind"] ?? "") ? this.f["kind"] : kinds[0], sh = this.sheet, spec = GV_REG.move_in.kinds[kind], guess = sh ? gvGuess(kind, sh.header) : {};
        const cols = sh ? spec.columns.map((c) => this.select(`m:${kind}:${c}`, GV_COL[c] ?? "of_col_column", [...(guess[c] !== undefined ? [[guess[c], guess[c]]] : []), ["", this.t("gv_not_in_file")], ...sh.header.filter((h) => h !== guess[c]).map((h) => [h, h])])).join("") : "";
        const sums = gvSumCols(kind).map((c) => this.field(`s:${kind}:${c}`, GV_COL[c], GOLIVE.migration.whole.includes(c) ? "1200" : "125000.00", "decimal")).join("");
        return `<section class="of-form"><h2>${gvEsc(this.t("gv_add_file"))}</h2><p class="note">${gvEsc(this.t("gv_add_file_how"))}</p><div class="acl-form">${this.select("kind", "of_col_what", kinds.map((k) => [k, this.t(GV_KIND[k])]), true)}
      <label class="of-field" for="gvFile"><span>${gvEsc(this.t("gl_f_file"))}</span><input id="gvFile" type="file" data-file="of:gv:file" accept=".csv,.txt,.tsv"></label></div>
      ${sh ? `<p>${uploadHtml(sh.name, 100, "queued", this.t)}</p><p class="note">${gvEsc(this.t("gv_rows", { n: sh.rows.length }))}</p><h3>${gvEsc(this.t("of_col_column"))}</h3><div class="acl-form">${cols}${this.field(`v:${kind}`, "gv_words", "BK01 = 1020, AR01 = 1100")}</div><h3>${gvEsc(this.t("gv_col_old"))}</h3><p class="note">${gvEsc(this.t("gv_control_how", { currency: p.currency }))}</p><div class="acl-form">${this.field(`s:${kind}:count`, "gr_col_records", "120", "numeric")}${sums}</div>${this.acts([this.btn("addfile", "gv_add_file", "primary")])}` : ""}</section>`;
    }
    sideForm(p) {
        const s = this.S, rows = p.sides.map((x) => [gvEsc(x.month), gvEsc(this.t(GV_MEASURE[x.measure])), this.money(x.old, p.decimals), x.now === null ? "" : this.money(x.now, p.decimals), x.now === null ? "" : this.money(x.now - x.old, p.decimals), s.go.sideOk(x) ? gvEsc(this.t(x.now === x.old ? "wh_agrees" : "of_claim_approved")) + (x.reason ? `<br><span class="note">${gvEsc(x.reason)}</span>` : "") : this.inl([this.btn(`side:${x.month}:${x.measure}`, "of_do_approve")]) + `<br><span class="note">${gvEsc(x.reason)}</span>`]);
        return `<h2>${gvEsc(this.t("gv_g_parallel"))}</h2><p class="note">${gvEsc(this.t("gv_side_how"))}</p>${rows.length ? this.table(["gl_col_month", "of_col_what", "gv_col_old", "gv_a_books", "of_col_difference", "of_col_check"], rows, [2, 3, 4]) : ""}
      ${p.state === "live" ? "" : `<section class="of-form"><div class="acl-form">${this.field("sMonth", "gl_col_month", p.day.slice(0, 7))}${this.select("sWhat", "of_col_what", GOLIVE.migration.parallel.measures.map((m) => [m, this.t(GV_MEASURE[m])]))}${this.field("sOld", "gv_col_old", "125000.00", "decimal")}${this.field("sWhy", "acl_f_reason", this.t("gv_hint_note"))}</div>${this.acts([this.btn("addside", "acl_save", "primary")])}</section>`}`;
    }
    // ---- the country's rules --------------------------------------------------------------------------------------------------------------------
    countryPage(page) {
        const s = this.S, c = /^[A-Z]{2}$/.test(this.f["cc"] ?? "") ? this.f["cc"] : s.go.plan(s.plan)?.country ?? this.c.country?.() ?? "", top = this.top(page, "gv_rule_country"), areas = Object.keys(GOLIVE.country.areas), box = `<div class="acl-form">${this.field("cc", "crl_f_country", c || "NG")}</div>${this.acts([this.btn("cc", "gl_open_view")])}`;
        if (!c)
            return `${top}${this.sampleBtn()}${box}`;
        const x = s.go.country(c), role = (a) => { const r = GOLIVE.country.areas[a]; return this.t(r === "lawyer" ? "gv_r_lawyer" : r === "hr" ? "cm_role_hr" : "of_role_accountant"); };
        const laws = s.go.laws.filter((l) => l.country === c), late = s.go.late(c);
        return `${top}${this.sampleOn || x.state !== "off" ? "" : this.sampleBtn()}${box}<p><strong>${gvEsc(c)}</strong> · ${this.st(x.state)}</p>${this.table(["gv_col_area", "sd_col_reviewer", "gv_col_reference"], areas.map((a) => [gvEsc(this.t(GV_AREA[a])), x.areas[a] ? this.person(x.areas[a].by) : gvEsc(role(a)), x.areas[a] ? gvEsc(x.areas[a].ref) : gvEsc(this.t("sd_col_waiting"))]))}
      <section class="of-form"><div class="acl-form">${this.select("cArea", "gv_col_area", areas.map((a) => [a, this.t(GV_AREA[a])]))}${this.field("cRef", "gv_col_reference", this.t("gv_hint_ref"))}</div>${this.acts([this.btn(`review:${c}`, "gv_confirm_area", "primary"), ...(x.state === "reviewed" ? [this.btn(`on:${c}`, "gv_switch_on", "primary")] : [])])}</section>
      <h2>${gvEsc(this.t("gv_laws"))}</h2>${late.length ? noticeHtml(this.t, { level: "warning", text: this.t("gv_laws_late", { n: late.length }), how: this.t("gv_why_gates") }) : ""}${laws.length ? this.table(["sd_col_title", "gv_col_area", "gv_col_force", "of_col_state", "of_col_action"], laws.map((l) => [`${gvEsc(l.title)}<br><span class="note">${gvEsc(l.source)}${l.note ? ` · ${gvEsc(l.note)}` : ""}</span>`, gvEsc(this.t(GV_AREA[l.area])), gvEsc(l.from), this.st(l.state),
            this.inl(l.state === "noted" ? [this.btn(`need:${l.id}`, "of_to_do"), this.btn(`noneed:${l.id}`, "fw_out_skipped")] : l.state === "assessed" ? [this.btn(`lawdone:${l.id}`, "of_done", "primary")] : [])])) : this.none()}
      <section class="of-form"><h3>${gvEsc(this.t("gv_add_law"))}</h3><div class="acl-form">${this.field("lTitle", "sd_col_title", this.t("gv_hint_law"))}${this.field("lSource", "fa_col_source", this.t("gv_hint_ref"))}${this.field("lFrom", "gv_col_force", "2027-07-01")}${this.select("lArea", "gv_col_area", areas.map((a) => [a, this.t(GV_AREA[a])]))}${this.field("lNote", "acl_f_note", this.t("gv_hint_note"))}</div>${this.acts([this.btn(`addlaw:${c}`, "gv_add_law", "primary")])}</section>`;
    }
    // ---- access and support ------------------------------------------------------------------------------------------------------------------------
    pname(id) { const p = this.S.trust.person(id); return `<bdi>${p?.name ? gvEsc(p.name) : this.person(id)}</bdi>`; }
    accessPage(page) {
        const s = this.S, T = s.trust;
        T.tick();
        const rv = T.reviews.find((r) => r.closed === null), roles = ["owner", "manager", "accountant", "auditor", "staff"];
        const people = T.people.map((p) => { const g = T.grants.find((x) => x.who === p.id && T.live(x)), i = rv?.items.find((x) => x.grant === g?.id); return [this.pname(p.id), gvEsc(p.entity), p.active ? (g ? gvEsc(this.t(`ag_role_${g.role}`)) : gvEsc(this.t("so_none"))) : gvEsc(this.t("iv_sub_ended")), g ? (Number.isFinite(g.until) ? gvEsc(this.when(g.until).slice(0, 10)) : "") : "", this.inl(i && !i.answer ? [this.btn(`keep:${g.id}`, "gv_keep", "primary"), this.btn(`end:${g.id}`, "gl_remove")] : [])]; });
        const sup = T.support.map((x) => [gvEsc(x.note), x.areas.map((a) => gvEsc(this.t(GV_AREA[a]))).join(", "), gvEsc(this.t("gv_minutes", { n: x.minutes })), this.st(x.state) + (x.views.length ? `<br><span class="note">${gvEsc(this.t("gv_looks", { n: x.views.length }))}</span>` : ""), this.inl([...(x.state === "asked" ? [this.btn(`supyes:${x.id}`, "of_do_approve", "primary"), this.btn(`supno:${x.id}`, "wh_n_refuse")] : []), ...(x.state === "open" || x.state === "approved" ? [this.btn(`supstop:${x.id}`, "ag_stop")] : [])])]);
        const rules = T.rules.map((r) => [gvEsc(this.t(GV_AREA[r.area] ?? "gv_a_books")), gvEsc(this.t(GV_PERM[r.perm] ?? "gv_p_view")), r.attribute === "amount" ? gvEsc(this.t("gv_rule_amount", { n: this.money(r.most, 2) })) : gvEsc(this.t("gv_rule_own"))]);
        const broken = T.log.broken();
        return `${this.top(page, "gv_rule_access")}${this.sampleBtn()}<h2>${gvEsc(this.t("gv_own_sign_in"))}</h2><p>${gvEsc(this.t(T.sso.state === "live" ? (T.sso.required ? "gv_sso_required" : "gv_sso_live") : T.sso.state === "asked" ? "gv_sso_asked" : "gv_sso_off"))}</p>${this.acts([...(T.sso.state === "off" ? [this.btn("sso", "gv_sso_ask")] : []), ...(T.sso.state === "live" ? [this.btn("ssoreq", T.sso.required ? "ag_stop" : "gv_sso_require")] : [])])}
      <h2>${gvEsc(this.t("of_people"))}</h2>${this.table(["crl_f_name", "acl_company", "of_col_role", "gl_f_until", "of_col_action"], people)}${this.acts([this.btn("openreview", "gv_open_review", rv ? "secondary" : "primary")])}${rv ? `<p class="note">${gvEsc(this.t("gv_review_due", { date: this.when(rv.due).slice(0, 10) }))}</p>` : ""}
      ${T.people.length > 1 ? `<section class="of-form"><h3>${gvEsc(this.t("gv_give_access"))}</h3><div class="acl-form">${this.select("gWho", "of_col_who", T.people.filter((p) => p.active).map((p) => [p.id, p.name || this.t("of_role_owner")]))}${this.select("gRole", "of_col_role", roles.map((r) => [r, this.t(`ag_role_${r}`)]))}${this.field("gDays", "gv_days", "90", "numeric")}</div>${this.acts([this.btn("grant", "gv_give_access", "primary")])}</section>` : ""}
      <h2>${gvEsc(this.t("cpq_f_rules"))}</h2>${rules.length ? this.table(["gv_col_area", "of_col_what", "cpq_f_rules"], rules) : this.none()}<section class="of-form"><div class="acl-form">${this.select("rArea", "gv_col_area", GOLIVE.support.areas.map((a) => [a, this.t(GV_AREA[a])]))}${this.select("rPerm", "of_col_what", ["view", "prepare", "approve", "post", "export"].map((a) => [a, this.t(GV_PERM[a])]))}${this.select("rKind", "cpq_f_rules", [["own", this.t("gv_rule_own")], ["amount", this.t("of_col_amount")]])}${this.field("rMost", "of_col_amount", "5000.00", "decimal")}</div>${this.acts([this.btn("rule", "gv_add_rule", "primary")])}
        <h3>${gvEsc(this.t("gv_try_rule"))}</h3><div class="acl-form">${this.select("dWho", "of_col_who", T.people.map((p) => [p.id, p.name || this.t("of_role_owner")]))}${this.field("dAmount", "of_col_amount", "5000.00", "decimal")}${this.field("dEntity", "acl_company", "HQ")}</div>${this.acts([this.btn("decide", "gv_try_rule")])}</section>
      <h2>${gvEsc(GV_SUPPORT)}</h2><p class="note">${gvEsc(this.t("gv_sup_rule", { n: GOLIVE.support.longest_minutes }))}</p>${sup.length ? this.table(["acl_f_reason", "gv_col_area", "dr_f_time", "of_col_state", "of_col_action"], sup) : this.none()}${this.sampleOn ? this.acts([this.btn("later", "gv_later")]) : ""}
      <h2>${gvEsc(this.t("ag_log"))}</h2><p>${gvEsc(broken ? this.t("wh_differs") : this.t("gv_log_whole", { n: T.log.lines.length }))}</p>`;
    }
    /** The own fields a record holds, for its page in LynkCRM; the business's own settings only, never the sample's. */
    ownFields(rec, id) { const X = this.mine?.shape; return X ? (X.live.fields[rec] ?? []).filter((f) => !f.retired && X.values[rec]?.[id]?.[f.id]).map((f) => [this.flabel(f), X.values[rec][id][f.id]]) : []; }
    // ---- own fields and industry packs --------------------------------------------------------------------------------------------------------------
    flabel = (f) => (f.word ? this.t(f.word) : f.label);
    recWord(r) { return GV_REC[r] ? this.t(GV_REC[r]) : this.S.shape.test.objects.find((o) => o.id === r)?.label ?? r; }
    shapePage(page) {
        const X = this.S.shape, recs = [...GOLIVE.shape.records, ...X.test.objects.map((o) => o.id)].map((r) => [r, this.recWord(r)]), diff = X.diff();
        const fields = Object.entries(X.test.fields).flatMap(([rec, fs]) => fs.map((f) => { const on = X.live.fields[rec]?.find((x) => x.id === f.id); return [gvEsc(this.recWord(rec)), gvEsc(this.flabel(f)), gvEsc(this.t(GV_TYPE[f.type])) + (f.options ? `<br><span class="note">${f.options.map((o) => gvEsc(f.word ? this.t(`gvo_${o}`) : o)).join(", ")}</span>` : "") + (f.required ? `<br><span class="note">${gvEsc(this.t("gw_use_required"))}</span>` : ""), gvEsc(this.t(f.retired ? "fw_log_superseded" : on && !on.retired ? "fb_state_live" : "of_state_draft")), f.retired ? "" : this.inl([this.btn(`retire:${rec}:${f.id}`, "fw_retire")])]; }));
        const packs = Object.entries(GOLIVE.industry).map(([k, v]) => [gvEsc(this.t(`gvp_${k}`)), Object.values(v.fields).flat().map((f) => gvEsc(this.t(`gvf_${f.id}`))).join(", "), [...v.cases.map((x) => gvEsc(this.t(`gvc_${x}`))), ...v.pages.map((x) => gvEsc(this.t(`of_page_${x}`)))].join(", "), X.test.packs.includes(k) ? gvEsc(this.t(X.live.packs.includes(k) ? "fb_state_live" : "of_state_draft")) : this.inl([this.btn(`pack:${k}`, "ex_add_line")])]);
        const vs = X.versions.slice().reverse().map((v) => [String(v.n), gvEsc(v.why), this.st(v.state), v.tried && !v.tried.ok ? gvEsc(this.t("gv_tried_bad", { n: v.tried.problems.length })) : gvEsc(this.t("of_done")), this.inl([...(v.state === "draft" && v.tried?.ok ? [this.btn(`shok:${v.n}`, "of_do_approve", "primary")] : []), ...(v.state === "approved" ? [this.btn(`shmove:${v.n}`, "wh_move", "primary")] : []), ...(v.state === "replaced" && v.movedAt ? [this.btn(`shback:${v.n}`, "gw_put_back")] : [])])]);
        const live = Object.entries(X.live.fields).flatMap(([rec, fs]) => fs.filter((f) => !f.retired).map((f) => [`${rec}:${f.id}`, `${this.recWord(rec)} · ${this.flabel(f)}`])), vRec = this.pick("vField", live[0]?.[0] ?? "").split(":")[0], ids = X.ids(vRec), own = X.live.objects.filter((o) => !o.retired);
        const held = live.flatMap(([k, w]) => { const [r, f] = k.split(":"); return Object.entries(X.values[r] ?? {}).filter(([, v]) => v[f]).map(([id, v]) => [gvEsc(w), `<bdi>${gvEsc(this.recName(r, id))}</bdi>`, gvEsc(v[f])]); });
        return `${this.top(page, "gv_rule_shape")}${this.sampleBtn()}<h2>${gvEsc(this.t("of_page_crm_packs"))}</h2>${this.table(["crl_f_industry", "of_page_crm_fields", "of_col_what", "of_col_state"], packs)}
      <h2>${gvEsc(this.t("of_page_crm_fields"))}</h2>${fields.length ? this.table(["of_col_record", "crl_f_name", "of_col_type", "of_col_state", "of_col_action"], fields) : this.none()}
      <section class="of-form"><h3>${gvEsc(this.t("gv_add_field"))}</h3><div class="acl-form">${this.select("fRec", "of_col_record", recs)}${this.field("fName", "crl_f_name", this.t("gv_hint_field"))}${this.select("fType", "of_col_type", GOLIVE.shape.types.map((x) => [x, this.t(GV_TYPE[x])]), true)}${this.f["fType"] === "choice" ? this.field("fOpts", "of_ftype_choice", this.t("gv_hint_options")) : ""}${this.f["fType"] === "link" ? this.select("fTo", "gl_col_link", recs) : ""}${this.select("fReq", "gw_use_required", [["no", this.t("acl_no")], ["yes", this.t("acl_yes")]])}</div>${this.acts([this.btn("field", "gv_add_field", "primary")])}
        <h3>${gvEsc(this.t("gv_add_object"))}</h3><div class="acl-form">${this.field("oName", "crl_f_name", this.t("wh_hint_zone"))}</div>${this.acts([this.btn("object", "gv_add_object")])}</section>
      <h2>${gvEsc(this.t("gv_to_real"))}</h2><p>${gvEsc(diff.length ? this.t("gv_changes", { n: diff.length }) : this.t("so_none"))}</p>${diff.length ? `<section class="of-form"><div class="acl-form">${this.field("shWhy", "acl_f_reason", this.t("gv_hint_note"))}</div>${this.acts([this.btn("send", "of_send_for_approval", "primary")])}</section>` : ""}${vs.length ? this.table(["gl_col_version", "acl_f_reason", "of_col_state", "of_col_check", "of_col_action"], vs) : ""}
      ${live.length && vRec && (ids.length || own.length) ? `<h2>${gvEsc(this.t("gr_col_records"))}</h2>${held.length ? this.table(["of_col_field", "of_col_record", "of_col_value"], held) : ""}<section class="of-form"><div class="acl-form">${this.select("vField", "of_col_field", live, true)}${ids.length ? this.select("vId", "of_col_record", ids.map((i) => [i, this.recName(vRec, i)])) : ""}${this.field("vVal", "of_col_value", "12")}</div>${this.acts([...(ids.length ? [this.btn("value", "acl_save", "primary")] : []), ...(own.some((o) => o.id === vRec) ? [this.btn(`record:${vRec}`, "ex_add_line")] : [])])}</section>` : ""}`;
    }
    recName(rec, id) { const s = this.S.sv; return (rec === "accounts" ? s.crm.account(id)?.name : rec === "contacts" ? s.crm.contact(id)?.name : rec === "deals" ? s.deals.deals.find((d) => d.id === id)?.name : rec === "products" ? s.stock.item(id)?.name : `${this.recWord(rec)} ${id.slice(id.lastIndexOf("-") + 1)}`) ?? id; }
    // ---- outside apps ------------------------------------------------------------------------------------------------------------------------------------
    appsPage(page) {
        const A = this.S.apps, scopes = GOLIVE.apps.scopes.map((x) => [x, this.t(GV_SCOPE[x])]), a = A.apps[A.apps.length - 1];
        const list = A.apps.map((x) => { const miss = A.missing(x.id); return [`<bdi>${gvEsc(x.name)}</bdi>`, x.scopes.map((q) => gvEsc(this.t(GV_SCOPE[q]))).join(", "), this.st(x.state) + (x.state === "draft" && miss.length ? `<br><span class="note">${miss.map((m) => gvEsc(this.t(`gv_ck_${m}`))).join(", ")}</span>` : ""), this.inl([...(x.state === "draft" || x.state === "refused" ? [this.btn(`practice:${x.id}`, "gv_practice_call"), ...(miss.length ? [] : [this.btn(`submit:${x.id}`, "of_send_for_approval", "primary")])] : []), ...(x.state === "in_review" && this.sampleOn ? [this.btn(`list:${x.id}`, "of_do_approve", "primary"), this.btn(`nolist:${x.id}`, "wh_n_refuse")] : []), ...(x.state === "listed" ? (A.yeses.some((y) => y.app === x.id && y.ended === null) ? [this.btn(`call:${x.id}`, "gv_real_call"), this.btn(`withdraw:${x.id}`, "gv_withdraw")] : [this.btn(`agree:${x.id}`, "gv_agree", "primary")]) : [])])]; });
        const notes = A.notices.map((n) => { const p = A.places.find((q) => q.id === n.place); return [`<bdi>${gvEsc(n.id.split(".")[0])}</bdi>`, `<bdi>${gvEsc(p.url)}</bdi>`, String(n.tries.length), this.st(n.state) + (n.next !== null ? `<br><span class="note">${gvEsc(this.when(n.next))}</span>` : ""), this.inl(n.state === "stopped" ? [this.btn(`again:${n.id}`, "ei_send_again")] : [])]; });
        const yes = a?.state === "listed" && A.yeses.some((y) => y.app === a.id && y.ended === null);
        return `${this.top(page, "gv_rule_apps")}${this.sampleBtn()}<h2>${gvEsc(this.t("of_page_go_apps"))}</h2>${list.length ? this.table(["crl_f_name", "gv_col_area", "of_col_state", "of_col_action"], list) : this.none()}
      <section class="of-form"><h3>${gvEsc(this.t("gv_add_app"))}</h3><div class="acl-form">${this.field("aName", "crl_f_name", "Route planner")}${this.select("aScope", "gv_col_area", scopes)}${this.field("aWhy", "gv_ck_scopes_needed", this.t("gv_hint_note"))}${this.field("aPriv", "gv_ck_privacy_page", "https://example.com/privacy", "url")}${this.field("aMail", "gv_ck_support_contact", "help@example.com", "email")}</div>${this.acts([this.btn("app", "gv_add_app", "primary")])}</section>
      ${yes ? `<h2>${gvEsc(this.t("gv_notices"))}</h2><p class="note">${gvEsc(this.t("gv_notices_how"))}</p>${notes.length ? this.table(["acl_f_ref", "crl_f_address", "fb_col_tries", "of_col_state", "of_col_action"], notes, [2]) : this.none()}
        <section class="of-form"><div class="acl-form">${this.field("wUrl", "crl_f_address", "https://example.com/lynkomni", "url")}</div>${this.acts([this.btn(`place:${a.id}`, "gv_add_place", A.places.length ? "secondary" : "primary"), ...(A.places.some((p) => p.on) ? [this.btn("tell", "gv_send_notice", "primary")] : []), ...(this.sampleOn ? [this.btn("later", "gv_later")] : [])])}</section>` : ""}
      <h2>${gvEsc(this.t("gl_col_version"))}</h2>${this.table(["gl_col_version", "of_col_state"], A.versions.map((v) => [gvEsc(v.id), v.ends === null ? gvEsc(this.t("fb_state_live")) : gvEsc(this.t("gv_version_ends", { date: this.when(v.ends).slice(0, 10) }))]))}`;
    }
    // ---- restoring ----------------------------------------------------------------------------------------------------------------------------------------
    restorePage(page) {
        const R = this.S.rs, g = GOLIVE.restore, rows = R.drills.slice().reverse().map((d) => [gvEsc(this.when(d.failedAt)), d.lines.map((l) => `${gvEsc(this.t(l.part === "books" ? "gv_a_books" : "of_fig_customers"))}: ${gvEsc(this.t("gv_of", { a: l.after - l.doubled.length - l.changed.length, b: l.before }))}`).join("<br>"), gvEsc(this.t("gv_minutes", { n: Math.max(d.point, 0) })), gvEsc(this.t("gv_minutes", { n: Math.max(d.time, 0) })), gvEsc(this.t(d.ok ? "wh_agrees" : "wh_differs")), d.witness ? this.person(d.witness) : this.inl([this.btn(`witness:${d.id}`, "gv_saw_it", "primary")])]);
        return `${this.top(page, "gv_rule_restore")}${this.sampleBtn()}<p>${gvEsc(this.t("gv_targets", { a: g.point_minutes, b: g.time_minutes }))}</p><p>${gvEsc(R.copies.length ? this.t("gv_copies", { n: R.copies.length, when: this.when(R.copies[R.copies.length - 1].upTo) }) : this.t("so_none"))}</p>${this.acts([this.btn("copy", "gv_copy_now"), ...(R.copies.length ? [this.btn("drill", "gv_run_drill", "primary")] : [])])}
      ${rows.length ? this.table(["gv_col_failed", "gv_col_arrived", "gv_col_since", "gv_col_took", "of_col_check", "sc_f_witness"], rows) : this.none()}`;
    }
    // ---- what a person does ---------------------------------------------------------------------------------------------------------------------------------
    said(r, ok = "fw_ok_saved") { this.note = r.ok ? { ok: true, text: this.t(ok) } : { ok: false, text: this.why(r.why ?? "gv_why_state") }; return r.ok; }
    minor(text, dec) { return parseAmount(text, dec) ?? NaN; }
    /** A chosen file: read here on the device, its first row the column names. */
    fileIn(key, bytes, name) {
        if (key !== "of:gv:file")
            return false;
        const text = new TextDecoder().decode(bytes).replace(/^\uFEFF/, ""), rows = splitCsv(text).map((r) => r.map((x) => x.trim())).filter((r) => r.some(Boolean));
        if (/\u0000/.test(text) || rows.length < 2) {
            this.sheet = null;
            this.note = { ok: false, text: this.t("gv_why_rows") };
        }
        else {
            this.sheet = { name, header: rows[0], rows: rows.slice(1) };
            this.note = null;
        }
        return true;
    }
    addFile(page) {
        const s = this.S, p = s.go.plan(s.plan), sh = this.sheet;
        if (!p || !sh)
            return;
        const kinds = this.kinds(page), kind = kinds.includes(this.f["kind"] ?? "") ? this.f["kind"] : kinds[0], guess = gvGuess(kind, sh.header), map = {}, words = {};
        for (const c of GV_REG.move_in.kinds[kind].columns) {
            const h = this.f[`m:${kind}:${c}`] ?? guess[c] ?? "";
            if (h)
                map[c] = h;
        }
        for (const part of (this.f[`v:${kind}`] ?? "").split(/[,;\n]/)) {
            const i = part.indexOf("=");
            if (i > 0)
                words[part.slice(0, i).trim()] = part.slice(i + 1).trim();
        }
        // the changed words are for the columns with a fixed list: accounts, types, stages, channels and answers
        const values = Object.keys(words).length ? Object.fromEntries(["account", "type", "stage", "channel", "answer", "source", "unit", "place"].filter((c) => c in map).map((c) => [c, words])) : {};
        const sums = Object.fromEntries(gvSumCols(kind).filter((c) => map[c]).map((c) => [c, this.minor(this.f[`s:${kind}:${c}`] ?? "", GOLIVE.migration.whole.includes(c) ? 0 : p.decimals)]));
        if (this.said(s.go.addFile(p.id, { kind, name: sh.name, header: sh.header, rows: sh.rows, map, values, control: { count: Number(this.f[`s:${kind}:count`] || NaN), sums } }, this.who)))
            this.sheet = null;
    }
    act(a) {
        if (!a.startsWith("of:gv:"))
            return false;
        const [, , k = "", ...rest] = a.split(":"), v = rest.join(":"), f = this.f, who = this.who;
        this.note = null;
        this.once = null;
        if (k === "sample") {
            this.loadSample();
            return true;
        }
        if (k === "own") {
            this.sampleOn = false;
            this.sheet = null;
            return true;
        }
        const s = this.S, G = s.go, T = s.trust, X = s.shape, A = s.apps, R = s.rs, p = G.plan(s.plan);
        switch (k) {
            case "open": {
                const cur = (f["currency"] ?? "").trim().toUpperCase(), r = G.open({ name: f["name"] ?? "", country: (f["country"] ?? "").trim().toUpperCase(), currency: cur, decimals: glDecimals(cur) ?? 2, day: (f["day"] ?? "").trim() }, who);
                if (this.said(r))
                    s.plan = r.id;
                break;
            }
            case "addfile":
                this.addFile(this.page);
                break;
            case "rehearse":
                this.said(G.rehearse(s.plan, who));
                break;
            case "approve":
                this.said(G.approve(s.plan, who), "of_claim_approved");
                break;
            case "move":
                this.said(G.cutOver(s.plan, who));
                break;
            case "live":
                this.said(G.goLive(s.plan, who, this.gatesOf(s)));
                break;
            case "addside":
                if (this.said(G.side(s.plan, { month: (f["sMonth"] ?? "").trim(), measure: f["sWhat"] ?? GOLIVE.migration.parallel.measures[0], old: this.minor(f["sOld"] ?? "", p?.decimals ?? 2), reason: f["sWhy"] ?? "" }, who))) {
                    f["sOld"] = "";
                    f["sWhy"] = "";
                }
                break;
            case "side": {
                const [m = "", x = ""] = v.split(":");
                this.said(G.acceptSide(s.plan, m, x, who));
                break;
            }
            case "cc":
                f["cc"] = (f["cc"] ?? "").trim().toUpperCase();
                break;
            case "review":
                if (this.said(G.review(v, f["cArea"] ?? Object.keys(GOLIVE.country.areas)[0], f["cRef"] ?? "", who)))
                    f["cRef"] = "";
                break;
            case "on":
                this.said(G.switchOn(v, who));
                break;
            case "addlaw":
                if (this.said(G.addLaw({ country: v, area: f["lArea"] ?? Object.keys(GOLIVE.country.areas)[0], title: f["lTitle"] ?? "", source: f["lSource"] ?? "", from: (f["lFrom"] ?? "").trim() }, who)))
                    f["lTitle"] = "";
                break;
            case "need":
                this.said(G.assessLaw(v, true, f["lNote"] ?? "", who));
                break;
            case "noneed":
                this.said(G.assessLaw(v, false, f["lNote"] ?? "", who));
                break;
            case "lawdone":
                this.said(G.doneLaw(v, who));
                break;
            case "sso":
                this.said(T.askSso(who));
                if (this.sampleOn && T.sso.state === "asked")
                    T.ssoAnswer("live", "sample");
                break;
            case "ssoreq":
                this.said(T.requireSso(!T.sso.required, "u-owner", who));
                break;
            case "grant":
                this.said(T.grant(f["gWho"] ?? T.people.find((x) => x.active)?.id ?? "", f["gRole"] ?? "owner", Number(f["gDays"] || NaN), who));
                break;
            case "openreview":
                this.said(T.openReview(who));
                break;
            case "keep":
            case "end": {
                const r = T.reviews.find((x) => x.closed === null);
                this.said(T.answer(r?.id ?? "", v, k === "keep", who));
                break;
            }
            case "rule": {
                const own = (f["rKind"] ?? "own") === "own";
                this.said(T.addRule({ area: f["rArea"] ?? "acc", perm: f["rPerm"] ?? "view", attribute: own ? "entity" : "amount", allow: own ? ["own"] : [], most: own ? null : this.minor(f["rMost"] ?? "", 2) }, who));
                break;
            }
            case "decide": {
                const w = f["dWho"] ?? T.people[0].id;
                T.addFactor(w, "passkey");
                const si = T.signIn(w, { factor: "passkey", sso: T.sso.state === "live" && w !== "u-owner" }), am = this.minor(f["dAmount"] ?? "", 2);
                this.said(si.ok ? T.decide(w, f["rArea"] ?? "acc", f["rPerm"] ?? "view", { ...(Number.isNaN(am) ? {} : { amount: am }), ...(f["dEntity"] ? { entity: f["dEntity"] } : {}) }) : si, "of_role_fine");
                break;
            }
            case "supyes":
                if (this.said(T.answerSupport(v, true, T.support.find((x) => x.id === v)?.minutes ?? 0, who)) && this.sampleOn) {
                    T.openSupport(v, "security_key", "sup-1");
                    T.supportLook(v, "stock", s.sv.stock.items[0]?.sku ?? "RICE-50", "sup-1");
                }
                break; // in the sample, support then looks at one item
            case "supno":
                this.said(T.answerSupport(v, false, 0, who));
                break;
            case "supstop":
                this.said(T.stopSupport(v, who));
                break;
            case "later":
                this.later += 30;
                T.tick();
                this.deliver();
                break;
            case "pack":
                this.said(X.addPack(v, who));
                break;
            case "field":
                if (this.said(X.addField(f["fRec"] ?? GOLIVE.shape.records[0], { label: f["fName"] ?? "", type: f["fType"] ?? "text", options: (f["fOpts"] ?? "").split(","), required: f["fReq"] === "yes", to: f["fTo"] ?? GOLIVE.shape.records[0] }, who)))
                    f["fName"] = "";
                break;
            case "retire": {
                const [r = "", id = ""] = v.split(":");
                this.said(X.retireField(r, id, who));
                break;
            }
            case "object":
                if (this.said(X.addObject(f["oName"] ?? "", who)))
                    f["oName"] = "";
                break;
            case "send":
                if (this.said(X.send(f["shWhy"] ?? "", who)))
                    f["shWhy"] = "";
                break;
            case "shok":
                this.said(X.approve(Number(v), who), "of_claim_approved");
                break;
            case "shmove":
                this.said(X.move(Number(v), who));
                break;
            case "shback":
                this.said(X.putBack(Number(v), f["shWhy"] || this.t("gw_put_back"), who));
                break;
            case "value": {
                const [r = "", id = ""] = (f["vField"] || Object.entries(X.live.fields).flatMap(([q, fs]) => fs.filter((x) => !x.retired).map((x) => `${q}:${x.id}`))[0] || "").split(":");
                if (this.said(X.setValue(r, X.ids(r).includes(f["vId"] ?? "") ? f["vId"] : X.ids(r)[0] ?? "", id, f["vVal"] ?? "", who)))
                    f["vVal"] = "";
                break;
            }
            case "record": {
                const id = (f["vField"] ?? "").split(":")[1] ?? X.live.fields[v]?.[0]?.id ?? "";
                if (this.said(X.addRecord(v, { [id]: f["vVal"] ?? "" }, who)))
                    f["vVal"] = "";
                break;
            }
            case "app":
                if (this.said(A.create({ name: f["aName"] ?? "", scopes: [f["aScope"] ?? GOLIVE.apps.scopes[0]], reasons: { [f["aScope"] ?? GOLIVE.apps.scopes[0]]: f["aWhy"] ?? "" }, privacy: f["aPriv"] ?? "", contact: f["aMail"] ?? "" }, who)))
                    f["aName"] = "";
                break;
            case "practice":
            case "call": {
                const x = A.app(v), key = A.key(v, k === "practice", x.by), r = key.key ? A.call(key.key, A.versions[A.versions.length - 1].id, "own", x.scopes[0]) : key;
                if (this.said(r))
                    this.note = { ok: true, text: this.t("gv_ok_call", { n: Array.isArray(r.body) ? r.body.length : 0 }) };
                if (key.key)
                    this.once = { text: key.key };
                break;
            }
            case "submit":
                this.said(A.submit(v, A.app(v).by));
                break;
            case "list":
                this.said(A.decide(v, true, this.t("of_do_approve"), "rev-1"), "of_claim_approved");
                break;
            case "nolist":
                this.said(A.decide(v, false, this.t("wh_n_refuse"), "rev-1"));
                break;
            case "agree":
                this.said(A.agree(v, "own", A.app(v).scopes, who));
                break;
            case "withdraw":
                this.said(A.withdraw(v, "own", who));
                break;
            case "place": {
                const x = A.app(v), topics = Object.entries(GOLIVE.apps.topics).filter(([, q]) => x.scopes.includes(q)).map(([q]) => q), r = A.addPlace(v, "own", (f["wUrl"] ?? "").trim(), topics, x.by);
                if (this.said(r))
                    this.once = { text: r.secret };
                break;
            }
            case "tell": {
                const x = A.places.find((q) => q.on), d = s.sv.deals.deals[0];
                s.taken.push("");
                this.said(A.tell("own", x.topics[0], `N${s.taken.length}`, d ? { deal: d.id, to: d.stage } : { test: 1 }));
                this.deliver();
                break;
            }
            case "again":
                this.said(A.again(v, who));
                this.deliver();
                break;
            case "copy":
                R.keep();
                this.note = { ok: true, text: this.t("fw_ok_saved") };
                break;
            case "drill": {
                const id = R.start(this.now(), "automation");
                R.end(id);
                this.said({ ok: true }, R.drills[R.drills.length - 1].ok ? "wh_agrees" : "wh_differs");
                break;
            }
            case "witness":
                this.said(R.witness(v, who));
                break;
            default: break;
        }
        return true;
    }
    /** Notices go to a practice receiver on this page that checks each signature the way a real app does; nothing leaves the page. */
    deliver() { const A = this.S.apps; A.deliver((url, h, body) => { const p = A.places.find((x) => x.url === url), r = hkCheck(p.secret, h["LynkOmni-Notice"], h["LynkOmni-Signature"], body, Math.floor(this.now() * 60), this.seen); return r === "forged" || r === "old" ? 400 : 200; }); }
    /** The page open now, so a file joins the right service's list. */
    page = "go_plan";
    input(key, value) {
        if (!key.startsWith("of:gv:"))
            return false;
        const rest = key.slice(6);
        if (rest === "who") {
            if (GV_PEOPLE.some((p) => p.id === value))
                this.who = value;
            return true;
        }
        if (rest.startsWith("f:") || rest.startsWith("r:"))
            this.f[rest.slice(2)] = value;
        return true;
    }
    // ---- the labelled sample -----------------------------------------------------------------------------------------------------------------------------------
    /** A small sample branch, moved up to its rehearsal through the same steps as a real one. */
    loadSample() {
        this.sampleOn = true;
        this.later = 0;
        this.f = {};
        this.seen = new Set();
        this.sheet = null;
        const sv = this.empty(), s = (this.demo = this.make(sv, "u-owner")), G = s.go, by = "u-amina", y = this.c.today.slice(0, 4), day = `${y}-01-01`, cc = this.c.country?.() || "KE", cur = sv.books.startIn(cc) ? sv.books.gl.entity.currency : "USD", dec = glDecimals(cur) ?? 2, unit = 10 ** dec, n = (x) => (dec ? `${x}.${"0".repeat(dec)}` : String(x));
        const file = (kind, header, rows, sums = {}) => { G.addFile(s.plan, { kind, name: `${kind.replaceAll("_", "-")}.csv`, header, rows, map: gvGuess(kind, header), control: { count: rows.length, sums } }, by); };
        s.plan = G.open({ name: "Baobab Trading", country: cc, currency: cur, decimals: dec, day }, by).id;
        file("customers", ["ref", "name"], [["C1", "Savanna Foods"], ["C2", "Lakeside Clinics"]]);
        file("suppliers", ["ref", "name"], [["S1", "Rift Power"]]);
        file("open_invoices", ["number", "customer_ref", "issued_on", "due_on", "amount"], [["INV-101", "C1", `${Number(y) - 1}-12-02`, `${y}-01-01`, n(1800)], ["INV-102", "C2", `${Number(y) - 1}-12-20`, `${y}-01-19`, n(3000)]], { amount: 4800 * unit });
        file("open_bills", ["ref", "supplier_ref", "received_on", "due_on", "amount"], [["B-1", "S1", `${Number(y) - 1}-12-10`, `${y}-01-09`, n(3500)]], { amount: 3500 * unit });
        file("opening_balances", ["account", "debit", "credit"], [["1020", n(12500), ""], ["1100", n(4800), ""], ["1200", n(6200), ""], ["2000", "", n(3500)], ["3000", "", n(20000)]], { debit: 23500 * unit, credit: 23500 * unit });
        file("stock_items", ["ref", "name"], [["RICE-50", "Rice 50 kg"]]);
        file("opening_stock", ["product_ref", "place", "quantity", "unit_cost"], [["RICE-50", "MAIN", "310", n(20)]], { quantity: 310 });
        file("accounts", ["ref", "name", "country"], [["A1", "Savanna Foods", cc], ["A2", "Lakeside Clinics", cc]]);
        file("contacts", ["ref", "name", "account_ref", "email"], [["P1", "Dana Kip", "A1", "dana@savanna.example"], ["P2", "Riya Shah", "A2", "riya@lakeside.example"]]);
        file("deals", ["ref", "name", "account_ref", "amount", "stage", "close_on"], [["D1", "Cold store", "A1", n(15000), "proposal", `${y}-12-31`]], { amount: 15000 * unit });
        file("consents", ["contact_ref", "channel", "answer", "given_on"], [["P1", "email", "yes", `${Number(y) - 1}-04-01`], ["P2", "email", "no", `${Number(y) - 1}-05-02`]]);
        G.rehearse(s.plan, by);
        for (const [a, w] of [["tax", "u-amina"], ["invoicing", "u-amina"], ["banking", "u-amina"], ["payroll", "u-hr"]])
            G.review(cc, a, this.t("gv_hint_ref"), w);
        G.addLaw({ country: cc, area: "invoicing", title: this.t("gv_hint_law"), source: this.t("gv_hint_ref"), from: `${Number(y) + 1}-01-01` }, by);
        const T = s.trust;
        T.askSso("u-owner");
        T.ssoAnswer("live", "sample");
        T.directory([{ do: "add", id: "p-ada", name: "Ada Njeri", entity: "BR01", country: cc }, { do: "add", id: "u-jean", name: this.t("of_sample_staff_2"), entity: "HQ", country: cc }]);
        T.grant("u-jean", "manager", 120, "u-owner");
        T.grant("p-ada", "accountant", 90, "u-owner");
        T.addRule({ area: "acc", perm: "post", attribute: "amount", allow: [], most: 500_000 }, "u-owner");
        T.openReview("u-owner");
        T.askSupport({ reason: "fault", note: this.t("gv_hint_note"), areas: ["stock"], minutes: 60 }, "sup-1");
        s.shape.addPack("manufacturing", by);
        s.shape.send(this.t("gv_hint_note"), by);
        const A = s.apps, app = A.create({ name: "Route planner", scopes: ["deals.read"], reasons: { "deals.read": this.t("gv_hint_note") }, privacy: "https://example.com/privacy", contact: "help@example.com" }, by).id;
        const key = A.key(app, true, by).key;
        A.call(key, A.versions[0].id, "own", "deals.read");
        A.submit(app, by);
        s.rs.keep();
        this.note = null;
        this.once = null;
    }
    /** The sample taken further by the people it needs: moved, one month compared, fields live, an app allowed and a drill run. */
    finishSample() {
        const s = this.S, y = this.c.today.slice(0, 4), jean = "u-jean", own = "u-owner";
        s.go.approve(s.plan, jean);
        s.go.cutOver(s.plan, "u-amina");
        s.go.side(s.plan, { month: `${y}-01`, measure: "income", old: 0 }, "u-amina");
        s.go.side(s.plan, { month: `${y}-01`, measure: "costs", old: 5000, reason: this.t("gv_hint_note") }, "u-amina");
        s.shape.approve(1, jean);
        s.shape.move(1, "u-amina");
        const a = s.apps.apps[0];
        s.apps.decide(a.id, true, "ok", "rev-1");
        s.apps.agree(a.id, "own", a.scopes, own);
        s.apps.addPlace(a.id, "own", "https://example.com/lynkomni", ["deal.stage_changed"], a.by);
        this.act("of:gv:tell");
        s.rs.keep();
        this.act("of:gv:drill");
        this.note = null;
        this.once = null;
    }
}
