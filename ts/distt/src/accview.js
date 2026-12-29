/** LynkAcc's working screens (owner rule 2026-12-02): every page reads the business's own books (ts/src/acclive.ts LiveBooks), takes
 *  real entries through forms, applies the rules and shows what came out. Nothing on these pages is a typed figure. The books start
 *  empty, with a designed first step; "Load a sample business" enters a small business through the same actions so every sample
 *  figure is real output. Words live in web/office (prefixes of_ and acl_); amounts are read with enterprise.parseAmount, never as
 *  floats. Pages return HTML strings; the host binds data-act (of:acc:...) and data-in (of:acc:...). */
import { LiveBooks, ACC_ADJ, ACC_ASSET_METHODS, ACC_ASSET_CONDITIONS, ACC_BANK_KINDS, ACC_IMPAIR_BASES, ACC_PARTY_ACCOUNTS, ACC_PAY_WAYS, ACC_RISKS, ACC_STAGES, sampleBooks } from "./acclive.js";
import { GL } from "./gl.generated.js";
import { fileHash, rowsHash } from "./glbank.js";
import { glDecimals } from "./glcore.js";
import { BOOKS, CHART } from "./books.generated.js";
import { closeMissing, consolidateGroup, dueAfter, tbSides } from "./books.js";
import { moveInCheck, parseAmount, parseDate } from "./enterprise.js";
import { ENTERPRISE } from "./enterprise.generated.js";
import { readStatement, readXlsx, fromTable, splitCsv } from "./statements.js";
import { sniffType } from "./drivers.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import { deliverOutput, outputsHtml, OUTPUT_KINDS } from "./outputs.js";
import { SEND_FILES, SendOut } from "./sendout.js";
import { emailFieldHtml } from "./emailfield.js";
import { saveBarHtml } from "./pagekit.js";
import { uploadHtml } from "./placeholder.js";
export const ACC_PAGES = ["acc_overview", "acc_record", "acc_receivables", "acc_bills", "acc_claims", "acc_bank", "acc_journal", "acc_adjust", "acc_assets", "acc_reconcile", "acc_reports", "acc_close", "acc_group"];
export const ACC_KINDS = ["sale", "received", "expense", "bill", "claim", "owner_in", "drawings", "payout", "journal", "opening", "account"];
/** Adjustments a person chooses on the adjustments page (the year-end close has its own button on the close page). */
const ACC_ADJ_PICK = ACC_ADJ.filter((a) => a !== "year_end");
/** The team when the host gives none: the owner and two staff with their job titles (the host passes the business's own people,
 *  each with the role that decides what they may prepare or approve; display names only, never a legal name). */
export const ACC_PEOPLE = [
    { id: "u-owner", role: "owner", name: "of_role_owner" }, { id: "u-jean", role: "manager", name: "of_sample_staff_2", title: "acl_title_finance_controller" }, { id: "u-amina", role: "staff", name: "of_sample_staff_1", title: "acl_title_senior_accountant" }
];
/** Where the books are kept on this device until the cloud has them (catalog/storage.v1.json item books). */
export const ACC_KEEP = "lynkomni.books.v1";
/** A statement date in the layouts banks use: 2026-12-03, 03/12/2026 (day first), Dec 03 2026 or Dec 03 (this year). */
export function readStatementDate(text, today) {
    const t = text.trim();
    if (!t)
        return today;
    const iso = parseDate(t, "iso") ?? parseDate(t, "day_first");
    if (iso)
        return iso;
    const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
    const m = /^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?(?:\s+(\d{4}))?$/.exec(t) ?? null, d = /^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?(?:\s+(\d{4}))?$/.exec(t);
    const mon = m ? m[1] : d ? d[2] : "", day = m ? m[2] : d ? d[1] : "", year = (m ? m[3] : d ? d[3] : undefined) ?? today.slice(0, 4), i = MONTHS.indexOf(mon.toUpperCase());
    return i < 0 ? null : parseDate(`${year}-${String(i + 1).padStart(2, "0")}-${day.padStart(2, "0")}`, "iso");
}
/** A statement amount: a currency sign and thousands commas are dropped; (8,500) or a trailing minus means money out. */
export function readStatementAmount(text, decimals = 2) {
    let t = text.trim().replace(/[\s\u00a0]/g, "").replace(/^[^\d(+-]+/, "").replace(/[^\d)\-.,]+$/, "");
    let neg = false;
    if (/^\(.*\)$/.test(t)) {
        neg = true;
        t = t.slice(1, -1).replace(/^[^\d]+/, "");
    }
    if (t.endsWith("-")) {
        neg = true;
        t = t.slice(0, -1);
    }
    const n = parseAmount(t, decimals);
    return n === null || n === 0 ? null : neg ? -Math.abs(n) : n;
}
/** A statement file's rows as statement lines for a bank account whose currency has these decimals (a yen account has none):
 *  dates and amounts read in the common bank layouts, exactly. The Bank page and every test read files through this. */
export function statementRows(header, rows, decimals, today) {
    const col = (r, k) => r[header.indexOf(k)] ?? "";
    return rows.map((r) => ({ date: readStatementDate(col(r, "date"), today) ?? col(r, "date"), amount: readStatementAmount(col(r, "amount"), decimals), ref: col(r, "reference"), desc: col(r, "description"), kind: col(r, "kind") || "other" }));
}
/** Minor units written back as a plain amount with a currency's decimals, exactly (for a field to edit). */
const aclMajorD = (n, d) => { const per = 10 ** d, w = Math.trunc(Math.abs(n) / per), f = Math.abs(n) % per; return `${n < 0 ? "-" : ""}${w}${d ? `.${String(f).padStart(d, "0")}` : ""}`; };
/** An amount in a currency's own minor units, shown with its code and decimals, exactly. */
const aclFxText = (n, code) => { const d = glDecimals(code) ?? 2, per = 10 ** d, w = Math.trunc(Math.abs(n) / per), f = Math.abs(n) % per; return `${n < 0 ? "-" : ""}${code} ${w.toLocaleString("en")}${d ? `.${String(f).padStart(d, "0")}` : ""}`; };
/** Whole minor units written back as a plain amount with two decimals, exactly (never through a float). */
const aclMajor = (n) => `${Math.trunc(n / 100)}.${String(n % 100).padStart(2, "0")}`;
const aclEsc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ACL_CH = CHART;
export class AccView {
    c;
    books;
    sampleOn = false;
    trailFind = "";
    docFor_ = "";
    workF = {};
    closed = [];
    who = "u-owner";
    kind = "sale";
    note = null;
    ledgerOf = "1020";
    /** A file brought in (a bank statement or a cashbook) and its check report: nothing joins while the report has an error. */
    file = null;
    monthFirst = false;
    adj = "accrual";
    from = "";
    to = "";
    f = {};
    chosen = new Set();
    pickL = new Set();
    pickE = new Set();
    remember = false;
    keptAgain = [];
    jl = new DataGrid("jl", [], 0);
    bl = new DataGrid("bl", [], 0);
    na = new DataGrid("na", [], 0);
    naWhy = [];
    jlWhy = [];
    blWhy = [];
    sends = new SendOut();
    sendFor = "";
    sendWay = "email";
    /** The people of this business (the host's, or the sample team). */
    team;
    constructor(c) {
        this.c = c;
        this.team = c.people?.length ? c.people : ACC_PEOPLE;
        this.books = LiveBooks.restore(this.team, c.keep?.get(ACC_KEEP) ?? null);
        this.books.startIn(c.country?.() ?? "");
        this.sampleOn = this.books.entries.length > 0 && c.keep?.get(`${ACC_KEEP}.sample`) === "1";
        this.clearForm();
    }
    /** Keeps the books after every change, so a reload or another visit finds them (the cloud copy is kept by services/accounting.py). */
    persist() { this.c.keep?.set(this.cur === "main" ? ACC_KEEP : `${ACC_KEEP}.e.${this.cur}`, this.books.entries.length || this.books.bank.length || this.books.bills.length || this.books.work.length || this.books.pending.length || this.books.assets.length ? this.books.snapshot() : null); if (this.cur === "main")
        this.c.keep?.set(`${ACC_KEEP}.sample`, this.sampleOn ? "1" : null); }
    t = (k, v) => this.c.t(k, v);
    clearForm() { this.f = { recfrom: "", recto: "", recopen: "", recclose: "", date: this.c.today, amount: "", tax: String(this.c.taxBp() / 100), way: "cash", account: "6000", supplier: "", customer: "", due: "", terms: "", number: "", ref: "", what: "", fee: "", name: "", parent: "6000", years: "", residual: "0", method: "straight_line", rate: "", proceeds: "0" }; }
    minor = (s) => parseAmount(s ?? "", 2);
    taxBp() { const n = parseAmount(this.f["tax"] ?? "0", 2); return n !== null && n >= 0 ? n : -1; }
    acctName(code) { const own = this.books.own.find((a) => a.code === code); return own ? own.name : this.t(`of_acct_${code}`); }
    acctOptions(sel, types, field, id) {
        const chart = this.books.chart(), codes = Object.keys(chart).filter((k) => types.includes(chart[k].type)).sort();
        return `<select id="${id}" data-in="of:acc:${field}">${codes.map((k) => `<option value="${aclEsc(k)}"${k === sel ? " selected" : ""}>${aclEsc(`${k} ${this.acctName(k)}`)}</option>`).join("")}</select>`;
    }
    field(id, key, label, mode = "text", hint = "") {
        return `<label class="of-field" for="${id}"><span>${aclEsc(this.t(label))}</span><input id="${id}" data-in="of:acc:${key}" inputmode="${mode}" autocomplete="off" value="${aclEsc(this.f[key] ?? "")}"${hint ? ` placeholder="${aclEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"` : ""}></label>`;
    }
    select(id, key, label, opts) {
        return `<label class="of-field" for="${id}"><span>${aclEsc(this.t(label))}</span><select id="${id}" data-in="of:acc:${key}">${opts.map(([v, l]) => `<option value="${aclEsc(v)}"${v === (this.f[key] ?? "") ? " selected" : ""}>${aclEsc(l)}</option>`).join("")}</select></label>`;
    }
    ways(credit) { return [...ACC_PAY_WAYS, ...(credit ? ["credit"] : [])].map((w) => [w, this.t(`acl_way_${w}`)]); }
    people() {
        return `<label class="of-field acl-who" for="aclWho"><span>${aclEsc(this.t("acl_working_as"))}</span><select id="aclWho" data-in="of:acc:who">${this.team.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${aclEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(p.title ?? `of_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
    }
    noteHtml() {
        if (!this.note)
            return "";
        if (this.note.warn)
            return noticeHtml(this.t, { level: "warning", text: this.note.text, how: this.note.how ?? this.t("acl_dup_how") });
        return this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") });
    }
    said(r, okKey) { this.note = r.ok ? { ok: true, text: this.t(okKey) } : { ok: false, text: this.t(r.why ?? "acl_why_state") }; }
    table(rows) {
        const money = this.fmt ?? this.c.money;
        return `<table class="of-table"><tbody>${rows.map(([k, v, strong]) => `<tr${strong ? ' class="of-total"' : ""}><td>${aclEsc(this.t(k))}</td><td class="of-num">${aclEsc(money(v))}</td></tr>`).join("")}</tbody></table>`;
    }
    /** While a bank page is drawn, its amounts are in the bank account's own currency (a euro or yen account shows euros or yen). */
    fmt = null;
    bankDec = () => glDecimals(this.books.bankCurrency()) ?? 2;
    bm = (n) => this.books.bankCurrency() === this.books.gl.entity.currency ? this.c.money(n) : aclFxText(n, this.books.bankCurrency());
    bankMinor = (s) => parseAmount(s ?? "", this.bankDec());
    inBankMoney(fn) { const was = this.fmt; this.fmt = this.bm; try {
        return fn();
    }
    finally {
        this.fmt = was;
    } }
    empty() {
        return `<div class="of-empty"><p>${aclEsc(this.t("acl_empty"))}</p><div class="acl-acts"><button class="primary" data-act="of:go:acc_record">${aclEsc(this.t("acl_first"))}</button><button class="secondary" data-act="of:acc:sample">${aclEsc(this.t("acl_load_sample"))}</button></div></div>`;
    }
    /** What one trail step says, in the reader's words. */
    stepText(s) {
        const vars = Object.fromEntries(Object.entries(s.vars).map(([k, v]) => [k, typeof v === "string" && v.startsWith("acl_") && k !== "why" ? this.t(v) : v]));
        return s.key === "acl_t_refused" ? this.t(String(s.vars["why"] || "acl_why_state")) : this.t(s.key, { ...vars, amount: typeof s.vars["amount"] === "number" ? this.c.money(s.vars["amount"]) : String(s.vars["amount"] ?? ""), extra: typeof s.vars["extra"] === "number" ? this.c.money(s.vars["extra"]) : String(s.vars["extra"] ?? ""), way: s.vars["way"] ? this.t(`acl_way_${s.vars["way"]}`) : "" });
    }
    /** The full audit trail: every step with who did it and when, searchable, and downloadable with the journal. */
    auditHtml() {
        const q = this.trailFind.trim().toLowerCase(), all = this.books.trail, rows = all.filter((x) => !q || `${this.stepText(x)} ${x.by ? this.nameOf(x.by) : ""} ${x.at ?? ""}`.toLowerCase().includes(q));
        if (!all.length)
            return "";
        const list = rows.slice(0, 200).map((x) => [aclEsc(String(x.n)), aclEsc(x.at ?? ""), aclEsc(x.by ? this.nameOf(x.by) : ""), `${this.c.chip(x.ok ? "confirmed" : "failed")} ${aclEsc(this.stepText(x))}`]);
        return `<h2>${aclEsc(this.t("acl_audit"))}</h2><label class="of-field" for="aclTrailFind"><span>${aclEsc(this.t("acl_audit_find"))}</span><input id="aclTrailFind" type="search" data-recents="audit" data-in="of:acc:trailfind" value="${aclEsc(this.trailFind)}" placeholder="${aclEsc(this.t("of_grid_eg", { x: this.t("acl_hint_audit") }))}"></label>
      ${list.length ? this.grid(["of_col_record", "of_col_date", "acl_col_who", "of_col_what"], list) : `<p class="note">${aclEsc(this.t("acl_audit_none"))}</p>`}`;
    }
    /** Supporting documents on an entry: choose the entry, attach a file, see what is attached. */
    docsHtml() {
        const es = this.books.entries;
        if (!es.length)
            return "";
        const target = this.docFor_ || es[es.length - 1].id, docs = this.books.docs[target] ?? [];
        const pick = `<label class="of-field" for="aclDocFor"><span>${aclEsc(this.t("acl_doc_entry"))}</span><select id="aclDocFor" data-in="of:acc:docfor">${es.slice().reverse().map((e) => `<option value="${e.id}"${e.id === target ? " selected" : ""}>${aclEsc(`${this.t("acl_entry_no", { n: e.no })} · ${e.date} · ${this.kindWord(e.kind)}${e.ref ? ` · ${e.ref}` : ""}`)}</option>`).join("")}</select></label>`;
        const box = `<label class="of-field" for="aclDocFile"><span>${aclEsc(this.t("acl_doc_attach"))}</span><input id="aclDocFile" type="file" data-file="of:acc:doc" accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.txt"></label>`;
        const list = docs.length ? `<ul class="rows">${docs.map((d) => `<li>${uploadHtml(d.name, 100, "queued", this.t)}<span class="note">${aclEsc(`${d.type.toUpperCase()} · ${this.t("acl_doc_size", { n: Math.max(1, Math.round(d.size / 1024)) })} · ${this.nameOf(d.by)} · ${d.at}`)}</span></li>`).join("")}</ul>` : `<p class="note">${aclEsc(this.t("acl_doc_none"))}</p>`;
        return `<h2>${aclEsc(this.t("acl_docs"))}</h2><p class="note">${aclEsc(this.t("acl_docs_how"))}</p><div class="acl-form">${pick}${box}</div>${list}`;
    }
    /** Assigned work: a manager assigns a reconciliation or a close to a person, it moves to done, and someone else approves it. */
    workHtml() {
        const me = this.team.find((p) => p.id === this.who), boss = me && ["owner", "manager"].includes(me.role), W = this.books.work;
        const rows = W.map((w) => {
            const acts = [];
            if (w.to === this.who && (w.step === "to_do" || w.step === "sent_back"))
                acts.push(`<button class="secondary" data-act="of:acc:work:${w.id}:start">${aclEsc(this.t("acl_w_start"))}</button>`);
            if (w.to === this.who && w.step === "in_progress")
                acts.push(`<button class="primary" data-act="of:acc:work:${w.id}:submit">${aclEsc(this.t("acl_w_submit"))}</button>`);
            if (w.step === "task_waiting" && boss && w.to !== this.who)
                acts.push(`<button class="primary" data-act="of:acc:work:${w.id}:approve">${aclEsc(this.t("of_do_approve"))}</button><button class="secondary" data-act="of:acc:work:${w.id}:send_back">${aclEsc(this.t("acl_w_send_back"))}</button>`);
            return `<li>${this.c.chip(w.state)}<span>${aclEsc(w.what)}</span><span>${aclEsc(this.nameOf(w.to))}</span><span class="note">${aclEsc([this.t(`acl_ws_${w.step}`), w.due ? this.t("of_due_on", { date: w.due }) : "", w.approvedBy ? this.t("acl_approved_by", { who: this.nameOf(w.approvedBy) }) : ""].filter(Boolean).join(" · "))}</span>${acts.join("")}</li>`;
        }).join("");
        const form = boss ? `<div class="acl-form">${`<label class="of-field" for="aclWorkWhat"><span>${aclEsc(this.t("acl_w_what"))}</span><input id="aclWorkWhat" data-in="of:acc:work_what" autocomplete="off" value="${aclEsc(this.workF["what"] ?? "")}" placeholder="${aclEsc(this.t("of_grid_eg", { x: this.t("acl_hint_work") }))}"></label>`}
      <label class="of-field" for="aclWorkTo"><span>${aclEsc(this.t("acl_w_to"))}</span><select id="aclWorkTo" data-in="of:acc:work_to">${this.team.filter((p) => p.role !== "owner").map((p) => `<option value="${p.id}"${(this.workF["to"] || this.team[this.team.length - 1].id) === p.id ? " selected" : ""}>${aclEsc(this.nameOf(p.id))}</option>`).join("")}</select></label>
      <label class="of-field" for="aclWorkDue"><span>${aclEsc(this.t("acl_f_due"))}</span><input id="aclWorkDue" data-in="of:acc:work_due" inputmode="numeric" autocomplete="off" value="${aclEsc(this.workF["due"] ?? "")}" placeholder="${aclEsc(this.t("of_grid_eg", { x: this.t("of_hint_date") }))}"></label></div>
      <div class="acl-acts"><button class="secondary" data-act="of:acc:assign">${aclEsc(this.t("acl_w_assign"))}</button></div>` : `<p class="note">${aclEsc(this.t("acl_w_who_assigns"))}</p>`;
        return `<h2>${aclEsc(this.t("acl_work"))}</h2>${rows ? `<ul class="rows">${rows}</ul>` : `<p class="note">${aclEsc(this.t("acl_work_none"))}</p>`}${form}`;
    }
    trail(n = 8) {
        const steps = this.books.trail.slice(0, n);
        if (!steps.length)
            return "";
        const line = (s) => {
            const vars = Object.fromEntries(Object.entries(s.vars).map(([k, v]) => [k, typeof v === "string" && v.startsWith("acl_") && k !== "why" ? this.t(v) : v]));
            const what = s.key === "acl_t_refused" ? this.t(String(s.vars["why"] || "acl_why_state")) : this.t(s.key, { ...vars, amount: typeof s.vars["amount"] === "number" ? this.c.money(s.vars["amount"]) : String(s.vars["amount"] ?? ""), way: s.vars["way"] ? this.t(`acl_way_${s.vars["way"]}`) : "" });
            return `<li>${this.c.chip(s.ok ? "confirmed" : "failed")}<span>${aclEsc(what)}</span>${s.by || s.at ? `<span class="note">${aclEsc([s.by ? this.nameOf(s.by) : "", s.at ?? ""].filter(Boolean).join(" · "))}</span>` : ""}${s.entry ? `<button class="link" data-act="of:acc:ledgerof:${aclEsc(s.entry)}">${aclEsc(this.t("acl_entry_no", { n: this.books.noOf(s.entry) }))}</button>` : ""}</li>`;
        };
        return `<h2>${aclEsc(this.t("acl_trail"))}</h2><ul class="rows acl-trail">${steps.map(line).join("")}</ul>`;
    }
    head(page) {
        const sample = this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${aclEsc(this.t("of_sample_note"))}</span><button class="link" data-act="of:acc:fresh">${aclEsc(this.t("acl_start_fresh"))}</button></p>` : "";
        this.grpLoad();
        return `<h1>${aclEsc(this.t(`of_page_${page}`))}</h1>${page === "acc_group" ? "" : this.switcher()}${sample}${this.people()}${this.noteHtml()}`;
    }
    /** The page last drawn: a message belongs to the page it was made on and is cleared when another page opens. */
    shown = "";
    draw(page) {
        this.books.startIn(this.c.country?.() ?? ""); // empty books follow the business's country until a person saves the profile
        if (page !== this.shown) {
            if (this.shown)
                this.note = null;
            this.shown = page;
        }
        if (this.c.online?.() ?? true)
            this.sends.online();
        switch (page) {
            case "acc_overview": return this.overview();
            case "acc_record": return this.record();
            case "acc_receivables": return this.receivables();
            case "acc_group": return this.group();
            case "acc_bills": return this.bills();
            case "acc_claims": return this.claims();
            case "acc_bank":
                for (const k of ACC_BANK_KINDS)
                    this.f[`win_${k}`] ??= String(this.books.windows[k]);
                return this.bank();
            case "acc_journal": return this.journal();
            case "acc_adjust": return this.adjust();
            case "acc_assets": return this.assetsPage();
            case "acc_reconcile": return this.reconcile();
            case "acc_reports": return this.reports();
            case "acc_close": return this.close();
            default: return "";
        }
    }
    overview() {
        if (!this.books.entries.length && !this.books.bills.length && !this.books.claims.length)
            return `${this.head("acc_overview")}${this.empty()}`;
        const s = this.books.summary(), r = this.books.report();
        const card = (k, v, go) => `<button class="acl-card" data-act="of:go:${go}"><span>${aclEsc(this.t(k))}</span><strong class="of-num">${aclEsc(this.c.money(v))}</strong></button>`;
        const count = (k, v, go) => `<button class="acl-card" data-act="of:go:${go}"><span>${aclEsc(this.t(k))}</span><strong class="of-num">${v}</strong></button>`;
        return `${this.head("acc_overview")}<div class="acl-cards">${card("acl_cash", s.cash, "acc_journal")}${card("acl_bank", s.bank, "acc_bank")}${card("acl_mobile", s.mobile, "acc_journal")}${card("acl_waiting", s.waiting_provider, "acc_record")}
      ${card("acl_owed_by", s.owed_by_customers, "acc_receivables")}${this.books.allowanceNow() ? card("acl_allowance_short", -this.books.allowanceNow(), "acc_receivables") + card("acl_net_receivables", s.owed_by_customers - this.books.allowanceNow(), "acc_receivables") : ""}${card("acl_owed_to", s.owed_to_suppliers, "acc_bills")}${card("acl_owed_staff", s.owed_to_staff, "acc_claims")}${card("acl_tax_due", s.tax_due, "acc_reports")}
      ${count("acl_to_approve", s.to_approve, "acc_journal")}${count("acl_bank_unmatched", s.bank_unmatched, "acc_bank")}</div>
      <h2>${aclEsc(this.t("of_profit_loss"))}</h2>${this.table(this.plRows(r))}
      <p class="note">${this.c.chip(r.balanced ? "confirmed" : "failed")} ${aclEsc(this.t(r.balanced ? "of_balanced" : "of_not_balanced"))}</p>${this.trail()}`;
    }
    record() {
        const k = this.kind, kinds = ACC_KINDS.map((x) => `<button class="pk-chip" aria-pressed="${x === k}" data-act="of:acc:kind:${x}">${aclEsc(this.t(`acl_k_${x}`))}</button>`).join("");
        const tax = this.field("aclTax", "tax", "acl_f_tax", "decimal", "of_hint_percent");
        const date = this.field("aclDate", "date", "acl_f_date", "numeric", "of_hint_date"), ref = this.field("aclRef", "ref", "acl_f_ref", "text", "of_hint_invoice");
        const amount = (label = "acl_f_amount") => this.field("aclAmount", "amount", label, "decimal", "of_hint_price");
        const acct = (types) => `<label class="of-field" for="aclAccount"><span>${aclEsc(this.t("acl_f_account"))}</span>${this.acctOptions(this.f["account"] ?? "6000", types, "account", "aclAccount")}</label>`;
        let body = "";
        const customer = this.field("aclCustomer", "customer", "acl_f_customer", "text", "of_hint_customer");
        if (k === "sale")
            body = `<p class="note">${aclEsc(this.t("acl_sales_how"))}</p>${this.salesGrid().html(this.c.t, aclEsc, "of:acc:grid", this.gWhy["sl"] ?? [])}`;
        else if (k === "received")
            body = `<p class="note">${aclEsc(this.t("acl_receipts_how"))}</p>${this.receiptsGrid().html(this.c.t, aclEsc, "of:acc:grid", this.gWhy["rc"] ?? [])}`;
        else if (k === "expense")
            body = date + acct(["expense"]) + amount() + tax + this.select("aclWay", "way", "acl_f_way", this.ways(false)) + ref;
        else if (k === "bill") {
            const sup = (this.f["supplier"] ?? "").trim(), terms = this.f["terms"] || String(this.books.supplierTerms(sup)), d = this.f["date"] ?? "", due = /^\d{4}-\d{2}-\d{2}$/.test(d) && /^\d+$/.test(terms) ? dueAfter(d, Number(terms)) : "";
            const A = this.ap(), names = A ? A.sups.suppliers.filter((x) => x.state === "approved").map((x) => x.name) : this.books.suppliers.map((x) => x.name);
            const list = `<datalist id="aclSuppliers">${names.map((x) => `<option value="${aclEsc(x)}"></option>`).join("")}</datalist>`;
            body = this.field("aclSupplier", "supplier", "acl_f_supplier", "text", "of_hint_supplier").replace('autocomplete="off"', 'autocomplete="off" list="aclSuppliers"') + list + this.field("aclNumber", "number", "acl_f_invoice_no", "text", "of_hint_invoice") + date
                + this.field("aclTerms", "terms", "acl_f_terms", "numeric", "of_hint_qty") + `<p class="note">${aclEsc(due ? this.t("acl_due_from_terms", { date: due, n: terms }) : this.t("acl_due_how"))}${sup && terms !== String(this.books.supplierTerms(sup)) ? ` ${aclEsc(this.t("acl_flag_terms", { n: this.books.supplierTerms(sup) }))}` : ""}</p>`
                + acct(["expense", "asset"]) + amount("acl_f_amount_or_lines") + tax + (A ? this.field("aclRetention", "retention", "bu_retention", "decimal", "of_hint_percent") : "") + `<h3>${aclEsc(this.t("acl_bill_lines"))}</h3><p class="note">${aclEsc(this.t("acl_bill_lines_how"))}</p>${this.billGrid().html(this.c.t, aclEsc, "of:acc:grid")}`;
        }
        else if (k === "claim")
            body = date + acct(["expense"]) + amount("acl_f_amount_plain") + this.field("aclWhat", "what", "acl_f_what", "text", "of_hint_reason");
        else if (k === "owner_in" || k === "drawings")
            body = date + amount("acl_f_amount_plain") + this.select("aclWay", "way", "acl_f_way", this.ways(false));
        else if (k === "payout")
            body = date + amount("acl_f_amount_plain") + this.field("aclFee", "fee", "acl_f_fee", "decimal", "of_hint_price");
        else if (k === "account")
            body = `<p class="note">${aclEsc(this.t("acl_accounts_how"))}</p>${this.gridOf("na").html(this.c.t, aclEsc, "of:acc:grid", this.naWhy)}${this.ownList()}`;
        else if (k === "opening")
            body = date + `<p class="note">${aclEsc(this.t("acl_opening_note"))}</p>` + this.journalLines();
        else
            body = date + this.field("aclRef", "ref", "acl_f_ref", "text", "of_hint_reason") + this.journalLines() + this.fileHtml("jl");
        const waits = ["bill", "claim", "journal", "opening"].includes(k);
        return `${this.head("acc_record")}<div class="pk-chips" role="group" aria-label="${aclEsc(this.t("acl_kind"))}">${kinds}</div><div class="acl-form">${body}</div>
      ${waits ? `<p class="note">${aclEsc(this.t("acl_needs_second"))}</p>` : ""}${saveBarHtml({ label: this.t("acl_save"), act: "of:acc:save" })}${this.trail(4)}`;
    }
    /** The journal lines as an editable table (account, debit, credit), or pasted from a spreadsheet; each row is checked on save. */
    jlCols() {
        const chart = this.books.chart(), opts = Object.keys(chart).sort().map((k) => [k, `${k} ${this.acctName(k)}`]);
        const many = this.kind === "journal" ? [{ key: "jno", label: "acl_f_jno", kind: "text", hint: "of_hint_qty" }, { key: "date", label: "acl_f_date", kind: "date", hint: "of_hint_date" }] : [];
        // opening balances name each old invoice or bill: its number, date and due date, so it ages from the first day
        const inv = this.kind === "opening" ? [{ key: "invno", label: "acl_f_invoice", kind: "text", hint: "of_hint_invoice" }, { key: "invdate", label: "acl_f_inv_date", kind: "date", hint: "of_hint_date" }, { key: "invdue", label: "acl_f_due", kind: "date", hint: "of_hint_date" }] : [];
        return [...many, { key: "account", label: "acl_f_account", kind: "choice", options: opts }, { key: "party", label: "acl_f_party", kind: "text", hint: "of_hint_customer" }, ...inv,
            { key: "debit", label: "acl_f_debit", kind: "amount", hint: "of_hint_price" }, { key: "credit", label: "acl_f_credit", kind: "amount", hint: "of_hint_price" }];
    }
    /** New accounts as a table: a name and the chart account it goes under (own accounts always sit under a chart account). */
    naCols() {
        const chart = this.books.chart(), opts = Object.keys(chart).filter((k) => !k.includes(".")).sort().map((k) => [k, `${k} ${this.acctName(k)}`]);
        return [{ key: "name", label: "acl_f_name", kind: "text", hint: "of_hint_item" }, { key: "parent", label: "acl_f_parent", kind: "choice", options: opts }];
    }
    /** The business's own accounts so far, under the account each goes under. */
    ownList() {
        const own = this.books.own;
        if (!own.length)
            return "";
        return `<h2>${aclEsc(this.t("acl_own_accounts"))}</h2><ul class="rows">${own.map((a) => `<li><span>${aclEsc(`${a.code} ${a.name}`)}</span><span class="note">${aclEsc(`${a.parent} ${this.acctName(a.parent)}`)}</span></li>`).join("")}</ul>`;
    }
    gridOf(id) {
        if (id === "na") {
            const old = this.na, g = new DataGrid("na", this.naCols(), 0, { parent: "6000" });
            g.rows = old.rows.length ? old.rows : [{ name: "", parent: "6000" }, { name: "", parent: "6000" }];
            g.pasted = old.pasted ?? "";
            this.na = g;
            return g;
        }
        const kinds = ACC_BANK_KINDS.map((k) => [k, this.t(`acl_bk_${k}`)]);
        const cols = id === "jl" ? this.jlCols() : [{ key: "date", label: "acl_f_date", kind: "date", hint: "of_hint_date" }, { key: "amount", label: "acl_money_in_out", kind: "amount", hint: "of_hint_price" },
            { key: "kind", label: "acl_f_bank_kind", kind: "choice", options: kinds }, { key: "ref", label: "acl_f_ref", kind: "text", hint: "of_hint_invoice" }, { key: "desc", label: "acl_f_desc", kind: "text", hint: "acl_hint_desc" }];
        const old = this[id], g = new DataGrid(id, cols, 0, id === "jl" ? { account: "6000", ...(this.kind === "journal" ? { jno: "1" } : {}) } : { kind: "transfer" });
        const jrow = (account) => ({ ...(this.kind === "journal" ? { jno: "1", date: "" } : {}), account, party: "", debit: "", credit: "" });
        g.rows = old.rows.length ? old.rows.map((r) => ({ ...jrow(r["account"] ?? "6000"), ...r })) : (id === "jl" ? [jrow("6000"), jrow("1000")] : [{ date: "", amount: "", kind: "transfer", ref: "", desc: "" }]);
        g.pasted = old.pasted ?? "";
        this[id] = g;
        return g;
    }
    /** Other typing tables of LynkAcc (bill lines, orders, goods received, many sales or receipts): kept across redraws. */
    grids = {};
    gridX(id, cols, blank, start = 1) {
        const old = this.grids[id], g = new DataGrid(id, cols, 0, blank);
        g.rows = old?.rows.length ? old.rows : Array.from({ length: start }, () => ({ ...Object.fromEntries(cols.map((c) => [c.key, ""])), ...blank }));
        if (old)
            g.pasted = old.pasted ?? "";
        this.grids[id] = g;
        return g;
    }
    accountChoices(types) { const ch = this.books.chart(); return Object.keys(ch).filter((k) => types.includes(ch[k].type)).sort().map((k) => [k, `${k} ${this.acctName(k)}`]); }
    billGrid() {
        return this.gridX("bln", [{ key: "item", label: "acl_f_item", kind: "text", hint: "of_hint_item" }, { key: "po", label: "acl_f_po", kind: "text", hint: "acl_hint_po" }, { key: "qty", label: "acl_f_qty", kind: "amount", hint: "of_hint_qty" },
            { key: "price", label: "acl_f_unit_price", kind: "amount", hint: "of_hint_price" }, { key: "account", label: "acl_f_account", kind: "choice", options: this.accountChoices(["expense", "asset"]) }], { account: this.f["account"] || "6000" });
    }
    /** Quantities are whole thousandths: "180" is 180000, "2.5" is 2500. */
    qty(s) { const n = parseAmount(s ?? "", 3); return n === null || n < 0 ? null : n; }
    journalLines() { const g = this.gridOf("jl"); return g.html(this.c.t, aclEsc, "of:acc:grid", this.jlWhy) + this.totalsLine(this.gridTotals(g)); }
    /** Why each typed journal line cannot post (or null): a real account, whole amounts, one side only. */
    jlProblems() {
        return this.jl.rows.map((r) => {
            const d = (r["debit"] ?? "").trim(), c = (r["credit"] ?? "").trim();
            if (!d && !c)
                return null;
            const dm = d ? this.minor(d) : 0, cm = c ? this.minor(c) : 0;
            if (dm === null || cm === null || dm < 0 || cm < 0)
                return "acl_why_amount";
            if (dm && cm)
                return "acl_why_one_side";
            if (!this.books.isAccount(r["account"] ?? ""))
                return "acl_why_account";
            const base = this.books.own.find((o) => o.code === r["account"])?.parent ?? r["account"] ?? "";
            return ACC_PARTY_ACCOUNTS.includes(base) && !(r["party"] ?? "").trim() ? "acl_why_party" : null;
        });
    }
    // ---- finished results as files and print (ts/src/outputs.ts) --------------------------------------------------------------
    cell(n) { return { text: this.c.money(n), minor: n, decimals: this.c.decimals ?? 2 }; }
    outRow(page) {
        return `${outputsHtml((k) => this.t(k), aclEsc, `of:acc:out:${page}`)}<div class="acl-acts"><button class="secondary" data-act="of:acc:sendopen:${page}" aria-expanded="${this.sendFor === page}">${aclEsc(this.t("of_send_open"))}</button></div>${this.sendFor === page ? this.sendPanel(page) : ""}${this.sentList(page)}`;
    }
    /** Send this result by email to anyone, or as a card in a chat with one of the business's customers (customer statements). */
    sendPanel(page) {
        if (page !== "acc_reconcile")
            this.sendWay = "email"; // a chat goes only to a customer: their statement, from the reconcile page
        const ways = (page === "acc_reconcile" ? ["email", "chat"] : ["email"]).map((w) => `<button class="pk-chip" aria-pressed="${w === this.sendWay}" data-act="of:acc:sendway:${w}">${aclEsc(this.t(`of_send_way_${w}`))}</button>`).join("");
        const file = this.select("aclSendFile", "sendfile", "of_send_file", SEND_FILES.map((k) => [k, this.t(`of_out_${k}`)]));
        const customers = this.books.aged("customers", this.c.today).map((r) => r.party);
        const to = this.sendWay === "email" ? emailFieldHtml({ t: this.c.t }, { id: "aclSendTo", label: this.t("of_send_to"), text: this.f["sendto"] ?? "", dataIn: "of:acc:sendto" })
            : customers.length ? this.select("aclSendCustomer", "sendcustomer", "acl_f_customer", [["", this.t("of_send_pick")], ...customers.map((c) => [c, c])])
                : `<p class="note">${aclEsc(this.t("of_send_no_customers"))}</p>`;
        const head = `<div class="of-form" role="group" aria-label="${aclEsc(this.t("of_send_open"))}"><div class="pk-chips" role="group" aria-label="${aclEsc(this.t("of_send_how"))}">${ways}</div>`;
        if (this.sendWay === "chat" && !customers.length)
            return `${head}${to}</div>`; // nobody to send to: no file or Send now, the By email choice above is the next step
        return `${head}
      ${to}${file}<p class="note">${aclEsc(this.t(this.sendWay === "email" ? "of_send_email_note" : "of_send_chat_note"))}</p>
      <div class="acl-acts"><button class="primary" data-act="of:acc:send:${page}">${aclEsc(this.t("of_send_now"))}</button></div></div>`;
    }
    sentList(page) {
        const items = this.sends.items.filter((i) => i.page === page);
        if (!items.length)
            return "";
        return `<ul class="rows acl-trail">${items.map((i) => `<li>${this.c.chip(i.state)}<span>${aclEsc(this.t(`of_send_line_${i.way}`, { to: i.to, file: this.t(`of_out_${i.file}`) }))}</span></li>`).join("")}</ul>`;
    }
    /** The page's figures as one document for Word, Excel, CSV, print and PDF: the same numbers the page shows, with whose books
     *  they are, the period, who prepared them and who approved them (display names only, never a legal name). */
    docFor(page) {
        const L = this.books, [from, to] = this.range(), t = (k, v) => this.t(k, v), m = (n) => this.cell(n);
        const two = (rows) => ({ head: [t("of_col_what"), t("of_col_amount")], rows: rows.map(([k, v]) => [t(k), m(v)]), num: [1] });
        const items = (rows) => ({ head: [t("of_col_date"), t("of_col_record"), t("of_col_what"), t("of_col_amount")], num: [3], rows: rows.map((x) => [x.date, x.no ? String(x.no) : "", x.ref, m(x.amount)]) });
        const sections = [];
        let period = [from, to], preparer = this.who, approver = null;
        if (page === "acc_reports") {
            const r = L.report(to), cf = L.cashFlowFor(from, to), eq = L.equityFor(from, to), tb = L.tb(to);
            sections.push({ heading: t("of_profit_loss"), table: two(this.plRows(r).map(([k, v]) => [k, v])) }, { heading: t("of_balance_sheet"), table: two([["of_assets", r.assets], ["of_liabilities", r.liabilities], ["of_equity_with_profit", r.equity_with_profit]]) }, { heading: t("acl_cash_flow"), table: two([["acl_cf_opening", cf.opening], ["acl_cf_operating", cf.operating], ["acl_cf_investing", cf.investing], ["acl_cf_financing", cf.financing], ["acl_cf_net", cf.net], ["acl_cf_closing", cf.closing]]) }, { heading: t("acl_equity_changes"), table: two([["acl_eq_opening", eq.opening], ["of_profit", eq.profit], ["acl_eq_put_in", eq.put_in], ["acl_eq_drawn", -eq.drawn], ["acl_eq_closing", eq.closing]]) }, { heading: t("acl_bs_detail"), table: two(this.bsDetail(to).map(([k, v]) => [k, v])) }, { heading: t("acl_tb"), table: (() => { void tb; const x = this.tbRows(to); return { head: [t("acl_f_account"), t("acl_f_debit"), t("acl_f_credit")], num: [1, 2], rows: [...x.rows.map((r) => [`${r.code} ${this.acctName(r.code)}`, r.dr ? m(r.dr) : "", r.cr ? m(r.cr) : ""]), [t("acl_col_total"), m(x.dr), m(x.cr)]] }; })() }, { heading: t("acl_etb"), table: { head: [t("acl_f_account"), t("acl_etb_before"), t("acl_etb_adjust"), t("acl_etb_final")], rows: L.etb(to).map((x) => [`${x.code} ${this.acctName(x.code)}`, m(x.before), m(x.adjust), m(x.final)]), num: [1, 2, 3] } }, { heading: t("acl_tax_due"), table: two([["acl_tax_charged", L.balance("2100")], ["acl_tax_reclaim", L.balance("1400")], ["acl_tax_due", L.summary().tax_due]]) });
        }
        else if (page === "acc_journal") {
            const inPeriod = L.entries.filter((e) => e.date >= from && e.date <= to);
            sections.push({ heading: t("acl_entries"), table: { head: [t("of_col_record"), t("of_col_date"), t("of_col_what"), t("acl_f_account"), t("acl_f_party"), t("acl_f_debit"), t("acl_f_credit")], num: [5, 6],
                    rows: inPeriod.flatMap((e) => e.lines.map(([a, d, c], i) => [String(e.no), e.date, `${this.kindWord(e.kind)}${e.ref ? ` · ${e.ref}` : ""}`, `${a} ${this.acctName(a)}`, e.lp?.[i] || e.party, d ? m(d) : "", c ? m(c) : ""])) } });
            const led = L.ledger(this.ledgerOf);
            sections.push({ heading: `${t("acl_ledger")} · ${this.ledgerOf} ${this.acctName(this.ledgerOf)}`, table: { head: [t("of_col_date"), t("of_col_record"), t("of_col_what"), t("of_col_amount"), t("acl_running")], num: [3, 4],
                    rows: led.map((x) => [x.date, L.noOf(x.id), `${this.kindWord(x.kind)}${x.ref ? ` · ${x.ref}` : ""}`, m(x.amount), m(x.balance)]) } });
            sections.push({ heading: t("acl_audit"), table: { head: [t("of_col_record"), t("of_col_date"), t("acl_col_who"), t("of_col_what"), t("of_col_state")], rows: L.trail.slice().reverse().map((x) => [String(x.n), x.at ?? "", x.by ? this.nameOf(x.by) : "", this.stepText(x), t(x.ok ? "acl_yes" : "acl_no")]) } });
            const ap = L.entries.filter((e) => e.approvedBy).pop();
            approver = ap?.approvedBy ?? null;
        }
        else if (page === "acc_reconcile" || page === "acc_bank") {
            const o = this.recInput(), saved = L.recs.find((r) => r.from === o.from && r.to === o.to);
            if (o.typed || saved) {
                const f = L.recFigures(saved ?? o);
                period = [f.from, f.to];
                if (saved) {
                    preparer = saved.by;
                    approver = saved.approvedBy;
                }
                sections.push({ heading: t("acl_bank_rec"), table: two([["acl_rec_opening", f.opening], ["acl_rec_lines", f.lines_total], ["acl_rec_statement", f.closing], ["acl_rec_lodgements", f.in_transit], ["acl_rec_unpresented", -f.unpresented], ["acl_rec_adjusted", f.adjusted_bank],
                        ["acl_rec_books", f.books], ["acl_rec_unrecorded", f.unrecorded], ["acl_rec_adjusted_books", f.adjusted_books], ["acl_rec_difference", f.difference]]) }, { heading: t("acl_rec_in_transit"), table: items(f.open.filter((x) => x.amount > 0)) }, { heading: t("acl_rec_unpresented_list"), table: items(f.open.filter((x) => x.amount < 0)) }, { heading: t("acl_rec_not_in_books"), table: items(f.notInBooks.map((l) => ({ date: l.date, ref: [l.ref, l.desc].filter(Boolean).join(" · "), amount: l.amount }))) }, { heading: t("acl_rec_completion"), table: { head: [t("of_col_what"), t("of_col_state")], rows: [[t("acl_rec_lines_check"), t(f.lines_agree ? "acl_yes" : "acl_no")], [t("acl_rec_difference"), this.c.money(f.difference)], [t("acl_rec_state"), t(saved?.approvedBy ? "acl_rec_state_approved" : saved ? "acl_rec_state_prepared" : "acl_rec_state_open")]] } });
            }
            if (page === "acc_bank") {
                const line = (l) => [l.date, this.t(`acl_bk_${l.kind}`), [l.ref, l.desc].filter(Boolean).join(" · "), m(l.amount), l.matched.map((e) => L.noOf(e)).join(", ")];
                const head = [t("of_col_date"), t("acl_f_bank_kind"), t("of_col_what"), t("of_col_amount"), t("of_col_record")];
                sections.push({ heading: t("acl_matched_lines"), table: { head, num: [3], rows: L.bank.filter((l) => L.onBank(l) && l.matched.length).map(line) } }, { heading: t("acl_exceptions"), table: { head, num: [3], rows: L.bank.filter((l) => L.onBank(l) && !l.matched.length && !l.reversedWith).map(line) } });
            }
            else {
                const heads = ["acl_age_current", "acl_age_1_30", "acl_age_31_60", "acl_age_61_90", "acl_age_over_90", "acl_col_total"].map((k) => t(k));
                for (const side of ["customers", "suppliers"])
                    sections.push({ heading: t(side === "customers" ? "acl_customers_owe" : "acl_we_owe_suppliers"), table: { head: [t(side === "customers" ? "acl_f_customer" : "acl_f_supplier"), ...heads], num: [1, 2, 3, 4, 5, 6], rows: L.aged(side, this.asOf()).map((r) => [r.party, ...r.buckets.map(m), m(r.total)]) } });
            }
        }
        else if (page === "acc_bills") {
            const head = [t("acl_f_supplier"), t("acl_f_invoice_no"), t("of_col_date"), t("acl_f_due"), t("of_col_amount"), t("acl_col_ok"), t("acl_col_held"), t("of_col_state"), t("acl_f_reason")];
            const row = (b) => [b.supplier, b.number, b.date, b.due, m(b.net + b.tax), m(b.approved), m(b.hold?.amount ?? 0), t(`acl_bs_${b.state}`), b.hold ? `${t(`acl_hold_${b.hold.reason}`)}${b.hold.note ? ` · ${b.hold.note}` : ""} · ${this.nameOf(b.hold.by)} · ${b.hold.at}` : ""];
            sections.push({ heading: t("acl_bills_register"), table: { head, num: [4, 5, 6], rows: L.bills.map(row) } }, { heading: t("acl_held_register"), table: { head, num: [4, 5, 6], rows: L.bills.filter((b) => b.hold).map(row) } });
            const mt = L.bills.flatMap((b) => L.billMatch(b).map((x) => [b.supplier, b.number, x.sku.split("|")[1] ?? x.sku, this.qtyText(x.ordered), this.qtyText(x.received), this.qtyText(x.billed), m(x.price), m(x.po_price), m(x.ok), m(x.held), x.issues.map((i) => t(`acl_hold_${i}`)).join(", ")]));
            if (mt.length)
                sections.push({ heading: t("acl_match_report"), table: { head: [t("acl_f_supplier"), t("acl_f_invoice_no"), t("acl_f_item"), t("acl_col_ordered"), t("acl_col_received"), t("acl_col_billed"), t("acl_f_unit_price"), t("acl_col_po_price"), t("acl_col_ok"), t("acl_col_held"), t("acl_col_check")], num: [6, 7, 8, 9], rows: mt } });
        }
        else if (page === "acc_assets") {
            sections.push({ heading: t("of_page_acc_assets"), table: { head: [t("acl_f_asset_code"), t("acl_f_asset"), t("acl_f_category"), t("acl_f_location"), t("acl_f_use_from"), t("acl_col_cost"), t("acl_col_so_far"), t("acl_col_impairment"), t("of_col_book_value"), t("acl_f_condition")], num: [5, 6, 7, 8],
                    rows: L.assets.map((x) => [x.code, x.name, x.category, x.location, x.useFrom, m(x.cost), m(x.so_far), m(x.imp), m(L.carrying(x)), t(`acl_cond_${x.condition}`)]) } });
            const mv = L.assetMovements(from, to), keys = ["cost_open", "cost_add", "cost_out", "cost_close", "dep_open", "dep_charge", "dep_out", "dep_close", "imp_open", "imp_charge", "imp_out", "imp_close", "value"];
            const heads = ["acl_mv_cost_open", "acl_mv_add", "acl_mv_out", "acl_mv_cost_close", "acl_mv_dep_open", "acl_mv_charge", "acl_mv_dep_out", "acl_mv_dep_close", "acl_mv_imp_open", "acl_mv_imp_charge", "acl_mv_imp_out", "acl_mv_imp_close", "of_col_book_value"];
            sections.push({ heading: t("acl_movement"), table: { head: [t("acl_f_asset"), t("acl_f_category"), ...heads.map((h) => t(h))], num: keys.map((_, i) => i + 2),
                    rows: [...mv.rows.map((r) => [`${r.asset.code} ${r.asset.name}`, r.asset.category, ...keys.map((k) => m(r[k]))]), [t("acl_col_total"), "", ...keys.map((k) => m(mv.totals[k] ?? 0))]] } }, { heading: t("acl_mv_check"), table: two([["acl_mv_ledger_cost", mv.ledger.cost], ["acl_mv_ledger_dep", mv.ledger.dep], ["acl_mv_ledger_imp", mv.ledger.imp]]) }, { heading: t("acl_impairment_tests"), table: { head: [t("acl_f_asset"), t("of_col_date"), t("acl_col_carrying"), t("acl_f_recoverable"), t("acl_f_basis"), t("acl_col_loss")], num: [2, 3, 5], rows: L.assets.flatMap((x) => x.tests.map((q) => [`${x.code} ${x.name}`, q.date, m(q.carrying), m(q.recoverable), t(`acl_basis_${q.basis}`), m(q.loss)])) } });
        }
        else if (page === "acc_receivables") {
            const asOf = this.asOf(), { items } = L.openItems("customers", asOf), e = L.ecl(asOf);
            period = [from, asOf];
            sections.push({ heading: t("acl_ageing_customer"), table: { head: [t("acl_f_customer"), ...["acl_age_current", "acl_age_1_30", "acl_age_31_60", "acl_age_61_90", "acl_age_over_90", "acl_col_disputed", "acl_col_total"].map((k) => t(k)), t("acl_col_risk")], num: [1, 2, 3, 4, 5, 6, 7],
                    rows: L.aged("customers", asOf).map((r) => [r.party, ...r.buckets.map(m), m(r.disputed), m(r.total), L.risks[r.party] ? `${t(`acl_risk_${L.risks[r.party].level}`)} · ${t(`acl_stage_${L.risks[r.party].stage}`)}` : ""]) } }, { heading: t("acl_open_invoices"), table: { head: [t("acl_f_customer"), t("acl_f_invoice"), t("acl_f_inv_date"), t("acl_f_due"), t("acl_col_days_late"), t("acl_col_open"), t("acl_col_disputed")], num: [4, 5, 6], rows: items.map((it) => [it.party, it.no, it.date, it.due, it.late > 0 ? String(it.late) : "", m(it.open), m(it.disputed)]) } }, { heading: t("acl_allocations"), table: { head: [t("of_col_date"), t("acl_f_customer"), t("acl_f_ref"), t("of_col_amount"), t("acl_col_settled"), t("acl_col_unallocated")], num: [3, 5], rows: L.allocations("customers").filter((a) => a.entry.date <= asOf).map((a) => [a.entry.date, a.party, a.entry.ref || String(a.entry.no), m(a.amount), a.items.map((x) => `${x.no} ${this.c.money(x.amount)}`).join(", "), m(a.unallocated)]) } }, { heading: t("acl_disputes"), table: { head: [t("acl_f_customer"), t("of_col_amount"), t("acl_f_reason"), t("of_col_state")], num: [1], rows: L.disputes.map((d) => [d.party, m(d.amount), d.reason, t(d.state === "open" ? "acl_dispute_open" : "acl_dispute_resolved")]) } }, { heading: t("acl_ecl"), table: { head: [t("acl_col_bucket"), t("acl_col_balance"), t("acl_col_rate"), t("acl_col_loss")], num: [1, 3], rows: e.buckets.map((b, i) => [t(["acl_age_current", "acl_age_1_30", "acl_age_31_60", "acl_age_61_90", "acl_age_over_90"][i]), m(b), `${e.rates[i] / 100}%`, m(e.by_bucket[i])]) } }, { heading: t("acl_ecl_total"), table: two([["acl_ecl_matrix", e.matrix], ["acl_ecl_overlay", e.overlay], ["acl_ecl_adjustments", e.adjustments], ["acl_ecl_disputed", e.disputed], ["acl_ecl_total", e.total], ["acl_bs_recv_gross", e.gross], ["acl_bs_allowance", -L.allowanceNow()], ["acl_bs_recv_net", e.gross - L.allowanceNow()]]) });
        }
        else if (page === "acc_group") {
            const res = this.groupResult(this.asOf());
            period = [from, this.asOf()];
            if (this.grp.prepared) {
                preparer = this.grp.prepared.by;
                approver = res.approved ? this.grp.approvedBy : null;
            }
            const accts = [...new Set([...res.ents.flatMap((x) => Object.keys(x.tb)), ...Object.keys(res.adjust), ...Object.keys(res.tb)])].sort();
            sections.push({ heading: t(res.provisional ? "acl_provisional" : "acl_final", { date: this.asOf() }), table: { head: [t("of_col_what"), t("of_col_state")], rows: res.exceptions.map((x) => [t(`acl_gx_${x.key}`, { name: this.coName(x.entity), amount: this.c.money(Math.abs(x.amount ?? 0)), side: t(`acl_side_${x.side ?? "credits"}`) }), t("acl_open_item")]) } }, { heading: t("acl_group_statements"), table: { head: [t("acl_f_account"), ...res.ents.map((x) => this.coName(x.id)), t("acl_col_adjustments"), t("acl_col_consolidated")], num: res.ents.map((_, i) => i + 1).concat([res.ents.length + 1, res.ents.length + 2]),
                    rows: accts.map((a) => [`${a} ${this.acctName(a)}`, ...res.ents.map((x) => m(x.tb[a] ?? 0)), m(res.adjust[a] ?? 0), m(res.tb[a] ?? 0)]) } }, { heading: t("of_profit_loss"), table: two([["of_profit", res.profit], ["acl_profit_owners", res.profit_owners], ["acl_profit_nci", res.profit_nci], ["acl_equity_owners", res.equity_owners], ["acl_nci_total", res.nci_total], ["acl_goodwill", res.goodwill]]) }, { heading: t("acl_gj_register"), table: { head: [t("of_col_record"), t("acl_col_journal_kind"), t("acl_col_sources"), t("acl_f_account"), t("acl_f_debit"), t("acl_f_credit")], num: [4, 5], rows: res.journals.flatMap((j, i) => j.lines.map(([a, d, c]) => [String(i + 1), t(`acl_gj_${j.key}`), j.sources.map((x) => this.coName(x)).join(" · "), `${a} ${this.acctName(a)}`, d ? m(d) : "", c ? m(c) : ""])) } });
        }
        const root = typeof document !== "undefined" ? document.documentElement : null, business = this.c.business?.() || t("of_sample_business");
        const about = [t("acl_doc_business", { name: business }), t("acl_period", { from: period[0], to: period[1] }), t("acl_prepared_by", { who: this.nameOf(preparer) }),
            approver ? t("acl_approved_by", { who: this.nameOf(approver) }) : t("acl_not_yet_approved"), t("of_out_made", { date: this.c.today })];
        return { title: `${t(`of_page_${page}`)} · ${business}`, about, sections, lang: root?.lang || "en", dir: root?.dir === "rtl" ? "rtl" : "ltr", file: `${business} ${t(`of_page_${page}`)} ${period[1]}` };
    }
    /** Bills to pay: each bill with its matching against orders and goods received, its holds and reasons, the held register,
     *  the payment run, suppliers and their terms, and the orders and goods received the bills are checked against. */
    bills() {
        const L = this.books, bs = L.bills, m = (n) => aclEsc(this.c.money(n)), owner = this.team.find((p) => p.id === this.who)?.role === "owner";
        const boss = ["owner", "manager"].includes(this.team.find((p) => p.id === this.who)?.role ?? "");
        const reasons = BOOKS.bills.hold.reasons;
        const rows = bs.filter((b) => this.billView === "all" || (this.billView === "held" ? !!b.hold && !["void", "rejected"].includes(b.state) : !["paid", "void", "rejected"].includes(b.state))).map((b) => {
            const total = b.net + b.tax, mt = L.billMatch(b), a = ["awaiting_approval", "held", "part_approved"].includes(b.state) ? L.approvable(b) : null;
            const why = b.state === "awaiting_approval" || (b.state === "part_approved" && b.hold) ? L.mayApproveBill(b, this.who) : null;
            const match = mt.length ? this.grid(["acl_f_item", "acl_col_ordered", "acl_col_received", "acl_col_billed", "acl_f_unit_price", "acl_col_po_price", "acl_col_diff", "acl_col_ok", "acl_col_held", "acl_col_check"], mt.map((x) => [aclEsc(x.sku.split("|")[1] ?? x.sku), aclEsc(this.qtyText(x.ordered)), aclEsc(this.qtyText(x.received)), aclEsc(this.qtyText(x.billed)), m(x.price), m(x.po_price), aclEsc(this.t("acl_pct", { n: (x.diff_bp / 100).toFixed(2) })), m(x.ok), m(x.held),
                x.issues.length ? `${this.c.chip("failed")} ${aclEsc(x.issues.map((i) => this.t(`acl_hold_${i}`)).join(", "))}` : `${this.c.chip("confirmed")} ${aclEsc(this.t("acl_match_ok"))}`]), [5, 7, 8]) : "";
            const acts = [];
            if (a && a.ok && (b.state !== "part_approved" || b.hold) && b.state !== "held")
                acts.push(why ? `<span class="of-why">${aclEsc(this.t(why))}</span>` : `<button class="primary" data-act="of:acc:approvebill:${b.id}">${aclEsc(this.t(a.held ? "acl_approve_part" : "of_do_approve", { amount: this.c.money(a.ok) }))}</button>`);
            if (b.hold && boss && b.by !== this.who && ["held", "part_approved"].includes(b.state))
                acts.push(`<button class="secondary" data-act="of:acc:releasebill:${b.id}">${aclEsc(this.t("acl_release"))}</button>`);
            if (["approved", "part_approved"].includes(b.state) && L.billOwed(b) > 0)
                acts.push(this.ap()?.metaOf(b.id) ? `<button class="secondary" data-act="of:acc:go:ap_paying">${aclEsc(this.t("of_page_ap_paying"))}</button>` : `<button class="secondary" data-act="of:acc:paybill:${b.id}">${aclEsc(this.t("acl_pay_from_bank"))}</button>`);
            if (!["paid", "void", "rejected", "scheduled"].includes(b.state))
                acts.push(`<button class="link" data-act="of:acc:holdopen:${b.id}">${aclEsc(this.t("acl_hold_dispute"))}</button>`);
            const holdForm = this.holdFor === b.id ? `<div class="acl-form">${this.select("aclHoldReason", "holdreason", "acl_f_reason", reasons.map((r) => [r, this.t(`acl_hold_${r}`)]))}${this.field("aclHoldNote", "holdnote", "acl_f_note", "text", "of_hint_reason")}</div>
        <div class="acl-acts"><button class="secondary" data-act="of:acc:holdbill:${b.id}:hold">${aclEsc(this.t("acl_hold"))}</button><button class="secondary" data-act="of:acc:holdbill:${b.id}:reject">${aclEsc(this.t("acl_reject"))}</button><button class="secondary" data-act="of:acc:holdbill:${b.id}:void">${aclEsc(this.t("acl_void"))}</button></div>` : "";
            const hold = b.hold ? `<p class="note">${this.c.chip(b.state === "void" || b.state === "rejected" ? "failed" : "queued")} ${aclEsc(this.t("acl_held_line", { amount: this.c.money(b.hold.amount), why: this.t(`acl_hold_${b.hold.reason}`), who: this.nameOf(b.hold.by), at: b.hold.at }))}${b.hold.note ? ` · ${aclEsc(b.hold.note)}` : ""}</p>` : "";
            const flags = b.flags.includes("terms") ? `<p class="note">${aclEsc(this.t("acl_flag_terms", { n: L.supplierTerms(b.supplier) }))}</p>` : "";
            return `<li class="acl-bill"><div class="acl-bill-head"><strong>${aclEsc(b.supplier)}</strong><span>${aclEsc(b.number)}</span><span class="of-num">${m(total)}</span><span>${aclEsc(this.t(`acl_bs_${b.state}`))}</span><span>${aclEsc(this.t("of_due_on", { date: b.due }))}</span></div>${hold}${flags}${match}<div class="acl-acts">${acts.join("")}</div>${holdForm}</li>`;
        }).join("");
        const views = ["open", "held", "all"].map((v) => `<button class="pk-chip" aria-pressed="${v === this.billView}" data-act="of:acc:billview:${v}">${aclEsc(this.t(`acl_bv_${v}`))}</button>`).join("");
        const run = L.runs.filter((r) => r.state !== "paid").map((r) => `<li>${this.c.chip(r.state === "approved" ? "accepted" : "queued")}<span>${aclEsc(this.t("acl_run_line", { n: r.bills.length, date: r.dueBy }))}</span><span class="of-num">${m(r.total)}</span><span>${aclEsc(this.t("acl_prepared_by", { who: this.nameOf(r.by) }))}</span>
      ${r.state === "prepared" ? (r.by === this.who ? `<span class="of-why">${aclEsc(this.t("acl_why_own"))}</span>` : `<button class="primary" data-act="of:acc:runok:${r.id}">${aclEsc(this.t("of_do_approve"))}</button>`) : `<button class="secondary" data-act="of:acc:runpaid:${r.id}">${aclEsc(this.t("acl_run_bank_confirmed"))}</button>`}</li>`).join("");
        const due = this.f["rundue"] || this.c.today, cand = bs.filter((b) => ["approved", "part_approved"].includes(b.state) && b.due <= due && L.billOwed(b) > 0);
        const runHtml = this.ap() ? `<h2>${aclEsc(this.t("acl_run"))}</h2><p class="note">${aclEsc(this.t("bu_run_rule"))}</p><div class="acl-acts"><button class="secondary" data-act="of:acc:go:ap_paying">${aclEsc(this.t("of_page_ap_paying"))}</button></div>` : `<h2>${aclEsc(this.t("acl_run"))}</h2><p class="note">${aclEsc(this.t("acl_run_how"))}</p><div class="acl-form">${this.field("aclRunDue", "rundue", "acl_f_due_by", "numeric", "of_hint_date")}</div>
      <p class="note">${aclEsc(this.t("acl_run_would", { n: cand.length, amount: this.c.money(cand.reduce((s, b) => s + L.billOwed(b), 0)) }))}</p><div class="acl-acts"><button class="secondary" data-act="of:acc:runpropose"${cand.length ? "" : ' disabled data-why="acl_why_nothing_due"'}>${aclEsc(this.t("acl_run_propose"))}</button></div>${run ? `<ul class="rows">${run}</ul>` : ""}`;
        const heldTotal = bs.filter((b) => b.hold && !["void", "rejected"].includes(b.state)).reduce((s, b) => s + b.hold.amount, 0);
        const sum = this.table([["acl_bills_owed", L.balance("2000")], ["acl_bills_held", heldTotal], ["acl_bills_grni", L.balance("2010")]]);
        const sup = this.ap() ? `<div class="acl-acts"><button class="link" data-act="of:acc:go:ap_suppliers">${aclEsc(this.t("of_page_ap_suppliers"))}</button><button class="link" data-act="of:acc:go:st_buying">${aclEsc(this.t("of_page_st_buying"))}</button></div>` : `<details><summary>${aclEsc(this.t("acl_suppliers"))}</summary><p class="note">${aclEsc(this.t("acl_suppliers_how", { n: L.standardTerms }))}</p>${L.suppliers.length ? `<ul class="rows">${L.suppliers.map((x) => `<li><span>${aclEsc(x.name)}</span><span>${aclEsc(this.t("acl_terms_days", { n: x.terms }))}</span></li>`).join("")}</ul>` : ""}
      <div class="acl-form">${this.field("aclSupName", "supname", "acl_f_supplier", "text", "of_hint_supplier")}${this.field("aclSupTerms", "supterms", "acl_f_terms", "numeric", "of_hint_qty")}</div><div class="acl-acts"><button class="secondary" data-act="of:acc:addsupplier">${aclEsc(this.t("acl_save"))}</button></div>
      <div class="acl-form">${this.field("aclTol", "tolerance", "acl_f_tolerance", "decimal", "of_hint_percent")}</div><div class="acl-acts"><button class="secondary" data-act="of:acc:tolerance"${owner ? "" : ' disabled data-why="acl_why_owner_only"'}>${aclEsc(this.t("acl_save"))}</button></div></details>`;
        const po = this.gridX("po", [{ key: "number", label: "acl_f_po", kind: "text", hint: "acl_hint_po" }, { key: "supplier", label: "acl_f_supplier", kind: "text", hint: "of_hint_supplier" }, { key: "item", label: "acl_f_item", kind: "text", hint: "of_hint_item" }, { key: "qty", label: "acl_f_qty", kind: "amount", hint: "of_hint_qty" }, { key: "price", label: "acl_f_unit_price", kind: "amount", hint: "of_hint_price" }], {});
        const grn = this.gridX("grn", [{ key: "number", label: "acl_f_grn", kind: "text", hint: "acl_hint_grn" }, { key: "order", label: "acl_f_po", kind: "text", hint: "acl_hint_po" }, { key: "item", label: "acl_f_item", kind: "text", hint: "of_hint_item" }, { key: "qty", label: "acl_f_qty", kind: "amount", hint: "of_hint_qty" }, { key: "date", label: "acl_f_date", kind: "date", hint: "of_hint_date" }], {});
        const orders = `<details${L.orders.length ? "" : " open"}><summary>${aclEsc(this.t("acl_orders_received", { n: L.orders.length, r: L.goodsIn.length }))}</summary><p class="note">${aclEsc(this.t("acl_orders_how"))}</p>
      ${L.orders.length ? this.grid(["acl_f_po", "acl_f_supplier", "acl_f_item", "acl_col_ordered", "acl_col_received", "acl_f_unit_price"], L.orders.map((o) => [aclEsc(o.number), aclEsc(o.supplier), aclEsc(o.item), aclEsc(this.qtyText(o.qty)), aclEsc(this.qtyText(L.goodsIn.filter((g) => g.order === o.number && g.item === o.item).reduce((s, g) => s + g.qty, 0))), m(o.price)]), [5]) : ""}
      <h3>${aclEsc(this.t("acl_add_orders"))}</h3>${po.html(this.c.t, aclEsc, "of:acc:grid")}<div class="acl-acts"><button class="secondary" data-act="of:acc:saveorders">${aclEsc(this.t("acl_save_lines"))}</button></div>
      <h3>${aclEsc(this.t("acl_add_received"))}</h3>${grn.html(this.c.t, aclEsc, "of:acc:grid")}<div class="acl-acts"><button class="secondary" data-act="of:acc:savereceived">${aclEsc(this.t("acl_save_lines"))}</button></div></details>`;
        const list = rows ? `<ul class="rows acl-bills">${rows}</ul>` : `<div class="of-empty"><p>${aclEsc(this.t(bs.length ? "acl_no_bills_here" : "of_no_bills"))}</p></div>`;
        return `${this.head("acc_bills")}${sum}<div class="pk-chips" role="group" aria-label="${aclEsc(this.t("acl_bills_show"))}">${views}</div>${list}
      <div class="acl-acts"><button class="secondary" data-act="of:acc:new:bill">${aclEsc(this.t("acl_k_bill"))}</button></div><p class="note">${aclEsc(this.t("acl_bill_rule"))}</p>${runHtml}${orders}${sup}${bs.length ? this.outRow("acc_bills") : ""}`;
    }
    billView = "open";
    holdFor = "";
    /** Paying suppliers (ts/src/aplive.ts) once the business keeps a supplier list: bills then go in through its checks (approved supplier,
     *  duplicates, retention) and are paid only in payment runs through the payment partner (page ap_paying). */
    ap = () => null;
    /** Saves the typed or pasted purchase order lines or goods received; a row with a problem stays with its reason. */
    saveStock(orders) {
        const g = this.grids[orders ? "po" : "grn"];
        if (!g)
            return;
        const keep = [];
        let n = 0, why = null;
        for (const r of g.filled()) {
            const q = this.qty(r["qty"]), res = orders ? (q === null || this.minor(r["price"]) === null ? { ok: false, why: "acl_why_amount", id: null } : this.books.addOrder({ number: r["number"] ?? "", supplier: r["supplier"] ?? "", item: r["item"] ?? "", qty: q, price: this.minor(r["price"]) }))
                : q === null ? { ok: false, why: "acl_why_amount", id: null } : this.books.addReceipt({ number: r["number"] ?? "", order: r["order"] ?? "", item: r["item"] ?? "", qty: q, date: readStatementDate(r["date"] ?? "", this.c.today) ?? "", by: this.who });
            if (res.ok)
                n++;
            else {
                keep.push(r);
                why = why ?? res.why;
            }
        }
        g.rows = keep.length ? keep : [Object.fromEntries(Object.keys(g.rows[0] ?? {}).map((k) => [k, ""]))];
        this.note = why ? { ok: false, text: this.t(why) } : { ok: true, text: this.t("acl_rows_saved", { n }) };
    }
    /** A quantity in whole thousandths as people write it (180, 2.5). */
    qtyText(q) { return q % 1000 ? (q / 1000).toFixed(3).replace(/0+$/, "") : String(q / 1000); }
    claims() {
        const cs = this.books.claims;
        if (!cs.length)
            return `${this.head("acc_claims")}<div class="of-empty"><p>${aclEsc(this.t("acl_no_claims"))}</p><button class="primary" data-act="of:acc:new:claim">${aclEsc(this.t("acl_k_claim"))}</button></div>`;
        const rows = cs.map((c) => {
            const act = c.state === "submitted" ? (c.by === this.who ? `<span class="of-why">${aclEsc(this.t("acl_why_own"))}</span>` : `<button class="primary" data-act="of:acc:approveclaim:${c.id}">${aclEsc(this.t("of_do_approve"))}</button>`)
                : c.state === "approved" ? `<button class="secondary" data-act="of:acc:repay:${c.id}">${aclEsc(this.t("acl_pay_from_bank"))}</button>` : this.c.chip("confirmed");
            return `<li><span>${aclEsc(c.what)}</span><span class="of-num">${aclEsc(this.c.money(c.amount))}</span><span>${aclEsc(this.t(`acl_claim_${c.state}`))}</span>${act}</li>`;
        }).join("");
        return `${this.head("acc_claims")}<ul class="rows">${rows}</ul><p class="note">${aclEsc(this.t("of_claims_rule"))}</p><button class="secondary" data-act="of:acc:new:claim">${aclEsc(this.t("acl_k_claim"))}</button>`;
    }
    /** Bringing in a file: the box, the check report and what to do next. */
    fileHtml(kind) {
        const f = this.file?.for === kind ? this.file : null, id = kind === "stmt" ? "aclStmtFile" : "aclJlFile";
        const box = `<div class="acl-file"><label class="of-field" for="${id}"><span>${aclEsc(this.t(kind === "stmt" ? "acl_import_statement" : "acl_import_journals"))}</span><input id="${id}" type="file" data-file="of:acc:${kind}file" accept="${kind === "stmt" ? ".csv,.txt,.tsv,.xlsx,.ofx,.qfx,.xml,.sta,.mt940" : ".csv,.txt,.tsv,.xlsx"}"></label>
      <p class="note">${aclEsc(this.t(kind === "stmt" ? "acl_import_how" : "acl_import_journals_how"))}</p><label class="of-check"><input type="checkbox" data-act="of:acc:monthfirst"${this.monthFirst ? " checked" : ""}><span>${aclEsc(this.t("acl_month_first"))}</span></label></div>`;
        if (!f)
            return box;
        const head = `<p class="note">${aclEsc(this.t("acl_file_read", { name: f.name, n: f.rows.length, format: f.format.toUpperCase() }))}</p>`;
        if (f.errors.length) {
            const rows = f.errors.slice(0, 50).map((e) => [aclEsc(e.row ? String(e.row) : ""), aclEsc(e.column ? this.t(`acl_col_${e.column}`) : ""), aclEsc(this.t(`of_issue_${e.issue}`))]);
            return `${box}${head}${noticeHtml(this.t, { level: "error", text: this.t("acl_file_problems", { n: f.errors.length }), how: this.t("acl_file_fix") })}${this.grid(["of_col_row", "of_col_column", "of_col_problem"], rows)}`;
        }
        const bal = f.opening !== null || f.closing !== null ? `<p class="note">${aclEsc(this.t("acl_file_balances", { open: f.opening ?? "", close: f.closing ?? "" }))}</p>` : "";
        return `${box}${head}${noticeHtml(this.t, { level: "success", text: this.t("acl_file_ok") })}${bal}<div class="acl-acts"><button class="primary" data-act="of:acc:fileuse">${aclEsc(this.t(kind === "stmt" ? "acl_add_file_lines" : "acl_file_to_table", { n: f.rows.length }))}</button><button class="secondary" data-act="of:acc:filedrop">${aclEsc(this.t("acl_file_drop"))}</button></div>`;
    }
    /** A file chosen in a file box: its type from its bytes (programs refused), read, then checked by the Move in rules. */
    /** A file meant for another LynkAcc page (bills received): that page takes it. */
    otherFiles = null;
    async fileIn(key, name, bytes) {
        if (await this.otherFiles?.(key, name, bytes))
            return true;
        if (key.startsWith("of:gl:ev:")) { // evidence for a bank adjustment (catalog/gl.v1.json reconciliation): kept with its line
            this.books.actor = this.who;
            this.said(this.books.attach(key.slice(9), { name, type: sniffType(bytes), size: bytes.length }, this.who), "acl_ok_doc");
            this.persist();
            return true;
        }
        if (key.startsWith("of:gl:doc:")) { // the document store (ts/src/glclose.ts): fingerprint, version, who opens it, kept for the register's years
            const record = key.slice(10), keep = `${String(Number(this.c.today.slice(0, 4)) + Number(GL.documents.keep_years)).padStart(4, "0")}${this.c.today.slice(4)}`;
            const r = record && this.books.entries.some((e) => e.id === record) ? this.books.ctl.store(record, { name, type: sniffType(bytes), bytes }, { roles: ["accountant", "manager"], keepUntil: keep, by: this.who }) : { ok: false, why: "gl_why_document", id: null };
            this.said(r, "gl_ok_document");
            this.persist();
            return true;
        }
        if (key === "of:acc:doc") { // a supporting document on the chosen entry: its type from its bytes; kept by LynkFiles
            const target = this.docFor_ || this.books.entries[this.books.entries.length - 1]?.id || "";
            this.books.actor = this.who;
            this.said(this.books.attach(target, { name, type: sniffType(bytes), size: bytes.length }, this.who), "acl_ok_doc");
            this.persist();
            return true;
        }
        if (key !== "of:acc:stmtfile" && key !== "of:acc:jlfile")
            return false;
        const kind = key === "of:acc:stmtfile" ? "stmt" : "jl", type = sniffType(bytes), year = Number(this.c.today.slice(0, 4));
        let table = null, text = null;
        if (type === "archive") {
            try {
                table = await readXlsx(bytes);
            }
            catch {
                table = null;
            }
        }
        else if (type !== "program") {
            try {
                text = new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^\ufeff/, "");
            }
            catch {
                text = null;
            }
        }
        if (table === null && text === null) {
            this.file = null;
            this.note = { ok: false, text: this.t("acl_file_refused") };
            return true;
        }
        const E = ENTERPRISE;
        if (kind === "stmt") {
            const r = table ? { ...fromTable(table, this.monthFirst, year), format: "xlsx" } : readStatement(text, this.monthFirst, year);
            const rep = r.missing.length ? { errors: r.missing.map((c) => ({ row: 0, column: c, issue: "missing_column" })) } : moveInCheck(E, "bank_statement", r.header, r.rows, this.c.decimals ?? 2, "iso");
            this.file = { for: "stmt", name, format: r.format, hash: fileHash(bytes), header: r.header, rows: r.rows, opening: r.opening, closing: r.closing, errors: rep.errors };
        }
        else {
            const rows = table ?? splitCsv(text), head = (rows[0] ?? []).map((h) => h.toUpperCase().replace(/[^0-9A-Z]/g, ""));
            const names = { journal: ["JOURNAL", "JNO", "ENTRY", "ENTRYNO", "VOUCHER", "NO"], date: ["DATE"], reference: ["REFERENCE", "REF"], account: ["ACCOUNT", "ACCOUNTCODE", "CODE", "GL"], party: ["PARTY", "CUSTOMER", "SUPPLIER", "CUSTOMERORSUPPLIER", "NAME"], debit: ["DEBIT", "DR"], credit: ["CREDIT", "CR"] };
            const idx = Object.fromEntries(Object.entries(names).map(([k, ws]) => [k, head.findIndex((h) => ws.includes(h))]));
            const header = Object.keys(names).filter((k) => idx[k] >= 0), body = rows.slice(1).filter((r) => r.some((c) => c.trim())).map((r) => header.map((k) => {
                const v = (r[idx[k]] ?? "").trim();
                return k === "date" ? readStatementDate(v, this.c.today) ?? v : (k === "debit" || k === "credit") && v ? (readStatementAmount(v) === null ? v : aclMajor(Math.abs(readStatementAmount(v)))) : v;
            }));
            const rep = moveInCheck(E, "journal_lines", header, body, 2, "iso", null, Object.keys(this.books.chart()));
            this.file = { for: "jl", name, format: table ? "xlsx" : "csv", header, rows: body, opening: null, closing: null, errors: rep.errors };
        }
        this.note = null;
        return true;
    }
    /** Uses a clean file: statement lines join (lines already in are kept out), or a cashbook goes into the journal table for review. */
    useFile() {
        this.books.actor = this.who;
        const f = this.file;
        if (!f || f.errors.length)
            return;
        const col = (r, k) => r[f.header.indexOf(k)] ?? "";
        if (f.for === "stmt") {
            this.keptAgain = [];
            // the whole file is one batch (catalog/gl.v1.json statement_imports): refused if already in, undone as one on the Bank accounts page
            const raw = f.rows.map((r) => ({ date: col(r, "date"), amount: col(r, "amount"), ref: col(r, "reference"), desc: col(r, "description"), kind: col(r, "kind") || "other" }));
            const dec = this.bankDec(), rows = statementRows(f.header, f.rows, dec, this.c.today);
            const dry = this.books.statementDryRun(rows);
            const res = this.books.importStatement({ name: f.name, format: f.format, hash: f.hash ?? rowsHash(f.rows), rows, by: this.who });
            if (!res.ok) {
                this.note = { ok: false, text: this.t(res.why ?? "acl_why_state") };
                this.persist();
                return;
            }
            const saved = res.added ?? 0;
            this.keptAgain = dry.already.map((i) => raw[i - 1]);
            if (f.opening !== null) {
                const o = readStatementAmount(f.opening, dec) ?? (parseAmount(f.opening, dec) === 0 ? 0 : null);
                if (o !== null)
                    this.f["recopen"] = aclMajorD(o, dec);
            }
            if (f.closing !== null) {
                const c = readStatementAmount(f.closing, dec) ?? (parseAmount(f.closing, dec) === 0 ? 0 : null);
                if (c !== null)
                    this.f["recclose"] = aclMajorD(c, dec);
            }
            const dates = f.rows.map((r) => col(r, "date")).filter(Boolean).sort();
            if (dates.length && !this.books.nextRec()) {
                this.f["recfrom"] = `${dates[0].slice(0, 8)}01`;
            }
            if (dates.length)
                this.f["recto"] = dates[dates.length - 1];
            const dup = this.t("acl_why_duplicate_lines", { n: this.keptAgain.length });
            this.note = this.keptAgain.length ? { ok: false, warn: true, text: `${this.t("acl_lines_saved", { n: saved })} ${dup}` } : { ok: true, text: this.t("acl_lines_saved", { n: saved }) };
        }
        else {
            this.kind = "journal";
            this.jl.rows = f.rows.map((r) => ({ jno: col(r, "journal"), date: col(r, "date"), account: col(r, "account"), party: col(r, "party"), debit: col(r, "debit"), credit: col(r, "credit") }));
            this.jlWhy = [];
            this.f["ref"] = this.f["ref"] || f.name.replace(/\.[a-z0-9]+$/i, "");
            this.note = { ok: true, text: this.t("acl_file_loaded", { n: f.rows.length }) };
        }
        this.file = null;
    }
    /** One bank line as people read it: date, amount, kind, reference and description. */
    lineText(l) { return [l.date, this.bm(l.amount), this.t(`acl_bk_${l.kind}`), l.ref, l.desc].filter(Boolean).join(" · "); }
    entryText(id) {
        const e = this.books.entries.find((x) => x.id === id);
        return e ? [this.t("acl_entry_no", { n: e.no }), e.date, this.bm(this.books.bankMove(e)), this.kindWord(e.kind), e.ref, e.party].filter(Boolean).join(" · ") : "";
    }
    bank() { return this.inBankMoney(() => this.bankBody()); }
    bankBody() {
        const L = this.books, s = L.suggestions(), byId = (id) => L.bank.find((l) => l.id === id), owner = this.team.find((p) => p.id === this.who)?.role === "owner";
        const pairs = s.pairs.map(([l, e]) => `<li><span>${aclEsc(this.lineText(byId(l)))}</span><span class="of-tag">${aclEsc(this.t("of_suggestion"))}</span><span>${aclEsc(this.entryText(e))}</span><span class="acl-acts"><button class="primary" data-act="of:acc:match:${l}:${e}">${aclEsc(this.t("of_confirm_match"))}</button>${byId(l).ref && L.entries.find((x) => x.id === e)?.ref && byId(l).ref !== L.entries.find((x) => x.id === e)?.ref ? `<button class="secondary" data-act="of:acc:matchkeep:${l}:${e}">${aclEsc(this.t("acl_match_remember"))}</button>` : ""}</span></li>`).join("");
        const groups = s.groups.map((g, i) => `<li><span>${g.lines.map((l) => aclEsc(this.lineText(byId(l)))).join("<br>")}</span><span class="of-tag">${aclEsc(this.t("acl_group_suggestion", { n: Math.max(g.lines.length, g.items.length) }))}</span><span>${g.items.map((e) => aclEsc(this.entryText(e))).join("<br>")}</span><button class="primary" data-act="of:acc:group:${i}">${aclEsc(this.t("of_confirm_match"))}</button></li>`).join("");
        const acctsFor = (id, l) => this.acctOptions(this.f[`ba_${id}`] ?? (l.amount < 0 ? "6110" : "4510"), ["income", "expense", "liability", "equity", "asset"], `ba_${id}`, `aclBa${id}`);
        const left = s.unmatched.map((id) => {
            const l = byId(id), acc = this.f[`ba_${id}`] ?? (l.amount < 0 ? "6110" : "4510"), needsParty = ACC_PARTY_ACCOUNTS.includes(acc), back = L.returnable(id);
            const ret = back.length ? `<label class="of-field" for="aclRt${id}"><span>${aclEsc(this.t("acl_returned_of"))}</span><select id="aclRt${id}" data-in="of:acc:rt_${id}">${back.map((e) => `<option value="${e.id}"${this.f[`rt_${id}`] === e.id ? " selected" : ""}>${aclEsc(this.entryText(e.id))}</option>`).join("")}</select></label><button class="secondary" data-act="of:acc:returned:${id}">${aclEsc(this.t("acl_returned_cheque"))}</button>` : "";
            return `<li class="acl-left"><span>${aclEsc(this.lineText(l))}</span><label class="of-field" for="aclBa${id}"><span>${aclEsc(this.t("acl_record_as"))}</span>${acctsFor(id, l)}</label>
        ${needsParty ? this.field(`aclBp${id}`, `bp_${id}`, "acl_f_party", "text", "of_hint_customer") : ""}<button class="secondary" data-act="of:acc:frombank:${id}">${aclEsc(this.t(L.recordDirect ? "acl_save" : "acl_prepare"))}</button>${ret}</li>`;
        }).join("");
        // Matching by hand: tick lines and entries; Match is offered only when they add up exactly.
        const openLines = L.bank.filter((l) => L.onBank(l) && L.lineOpen(l)), items = L.bankItems();
        const lt = openLines.filter((l) => this.pickL.has(l.id)).reduce((x, l) => x + l.amount, 0), et = items.filter((i) => this.pickE.has(i.id)).reduce((x, i) => x + i.amount, 0);
        const tick = (kind, id, on, text) => `<li><label class="of-check"><input type="checkbox" data-act="of:acc:${kind}:${id}"${on ? " checked" : ""}><span>${aclEsc(text)}</span></label></li>`;
        const many = this.pickL.size > 1 && this.pickE.size > 1, canMatch = this.pickL.size > 0 && this.pickE.size > 0 && lt === et && !many;
        const byHand = openLines.length && items.length ? `<details class="acl-hand"${this.pickL.size || this.pickE.size ? " open" : ""}><summary>${aclEsc(this.t("acl_match_by_hand"))}</summary><p class="note">${aclEsc(this.t("acl_match_by_hand_how"))}</p>
      <div class="acl-two"><div><h3>${aclEsc(this.t("acl_statement_lines"))}</h3><ul class="rows">${openLines.map((l) => tick("pickl", l.id, this.pickL.has(l.id), this.lineText(l))).join("")}</ul></div>
      <div><h3>${aclEsc(this.t("acl_book_entries"))}</h3><ul class="rows">${items.map((i) => tick("picke", i.id, this.pickE.has(i.id), this.entryText(i.id))).join("")}</ul></div></div>
      ${this.table([["acl_chosen_lines", lt], ["acl_chosen_entries", et], ["acl_rec_difference", lt - et, true]])}
      <div class="acl-acts"><button class="primary" data-act="of:acc:matchpicked"${canMatch ? "" : ` disabled data-why="${many ? "acl_why_many_many" : "acl_why_not_add_up"}"`}>${aclEsc(this.t("acl_match_chosen"))}</button></div></details>` : "";
        const done = L.bank.filter((l) => L.onBank(l) && l.matched.length);
        const matchedList = done.length ? `<details><summary>${aclEsc(this.t("acl_matched_count", { n: done.length }))}</summary><ul class="rows">${done.map((l) => `<li><span>${aclEsc(this.lineText(l))}</span><span>${l.matched.map((e) => aclEsc(this.entryText(e))).join("<br>")}</span><button class="link" data-act="of:acc:unmatch:${l.id}">${aclEsc(this.t("acl_unmatch"))}</button></li>`).join("")}</ul></details>` : "";
        const waits = L.pending.filter((p) => p.bankLine).length;
        const again = this.keptAgain.length ? `<div class="acl-acts"><button class="secondary" data-act="of:acc:bankagain">${aclEsc(this.t("acl_add_again", { n: this.keptAgain.length }))}</button></div>` : "";
        const windows = ACC_BANK_KINDS.map((k) => this.field(`aclWin${k}`, `win_${k}`, `acl_bk_${k}`, "numeric", "of_hint_qty")).join("");
        const settings = `<details><summary>${aclEsc(this.t("acl_bank_settings"))}</summary><p class="note">${aclEsc(this.t("acl_windows_how"))}</p><div class="acl-form">${windows}</div>
      <div class="acl-acts"><button class="secondary" data-act="of:acc:windows">${aclEsc(this.t("acl_save"))}</button></div>
      <label class="of-check"><input type="checkbox" data-act="of:acc:direct"${L.recordDirect ? " checked" : ""}${owner ? "" : ' disabled data-why="acl_why_owner_only"'}><span>${aclEsc(this.t("acl_record_direct"))}</span></label>
      ${L.links.length ? `<h3>${aclEsc(this.t("acl_links"))}</h3><ul class="rows">${L.links.map((k, i) => `<li><span>${aclEsc(`${k.bank} → ${k.book}`)}</span><button class="link" data-act="of:acc:unlink:${i}">${aclEsc(this.t("acl_unlink"))}</button></li>`).join("")}</ul>` : ""}</details>`;
        return `${this.head("acc_bank")}<p class="note">${aclEsc(this.t("of_bank_from_file"))}</p>
      ${this.fileHtml("stmt")}<h2>${aclEsc(this.t("acl_add_bank_line"))}</h2>${this.gridOf("bl").html(this.c.t, aclEsc, "of:acc:grid", this.blWhy)}
      <div class="acl-acts"><button class="primary" data-act="of:acc:banklines">${aclEsc(this.t("acl_save_lines"))}</button></div>${again}
      <h2>${aclEsc(this.t("of_matches"))}</h2>${pairs || groups ? `<ul class="rows">${pairs}${groups}</ul>` : `<p class="note">${aclEsc(this.t("of_nothing_to_match"))}</p>`}
      ${left ? `<h2>${aclEsc(this.t("of_unmatched"))}</h2><p class="note">${aclEsc(this.t(L.recordDirect ? "acl_record_direct_on" : "acl_record_waits"))}</p><ul class="rows">${left}</ul>` : ""}
      ${waits ? `<p class="note">${this.c.chip("queued")} ${aclEsc(this.t("acl_bank_waiting", { n: waits }))}</p>` : ""}${byHand}${matchedList}${settings}${L.bank.length ? this.outRow("acc_bank") : ""}`;
    }
    journal() {
        const label = (p) => p.kind === "reversal" ? this.t("acl_entry_no", { n: this.books.noOf(p.ref) }) : p.src ? `${this.t(p.src === "returned" ? "acl_returned_cheque" : "acl_from_bank")}${p.ref ? ` · ${p.ref}` : ""}${p.party ? ` · ${p.party}` : ""}` : p.adj || p.asset || p.kind === "opening_balance" ? `${this.t(this.books.adjWord(p))}${p.ref ? ` · ${p.ref}` : ""}${p.party ? ` · ${p.party}` : ""}` : p.ref || p.date;
        const mine = (p) => p.by === this.who;
        const lines = (p) => {
            const rows = p.lines.map(([acc, d, c], i) => `<tr><td>${aclEsc(`${acc} ${this.acctName(acc)}`)}${p.lp?.[i] ? ` · ${aclEsc(p.lp[i])}` : ""}</td><td class="of-num">${d ? aclEsc(this.c.money(d)) : ""}</td><td class="of-num">${c ? aclEsc(this.c.money(c)) : ""}</td></tr>`).join("");
            const extra = [...(p.working ?? []).map((w) => this.t(w.key, Object.fromEntries(Object.entries(w.vars).map(([k, v]) => [k, typeof v === "number" && k !== "rate" ? this.c.money(v) : typeof v === "string" && v.startsWith("acl_") ? this.t(v) : k === "rate" ? `${Number(v) / 100}%` : v])))),
                ...(p.gain !== undefined ? [this.t(p.gain >= 0 ? "acl_gain_of" : "acl_loss_of", { amount: this.c.money(Math.abs(p.gain)) })] : []), ...(p.review ? [this.t("acl_review_line", { n: p.review.years, amount: this.c.money(p.review.residual), why: p.review.reason })] : []),
                ...(p.assetsIn ? [this.t("acl_assets_in_line", { n: p.assetsIn.length })] : [])];
            return `<details class="acl-lines"><summary>${aclEsc(this.t("acl_see_lines"))}</summary>${rows ? `<table class="of-table"><thead><tr><th>${aclEsc(this.t("acl_f_account"))}</th><th class="of-num">${aclEsc(this.t("acl_f_debit"))}</th><th class="of-num">${aclEsc(this.t("acl_f_credit"))}</th></tr></thead><tbody>${rows}</tbody></table>` : ""}${extra.map((x) => `<p class="note">${aclEsc(x)}</p>`).join("")}</details>`;
        };
        const pend = this.books.pending.map((p) => `<li class="acl-pend">${mine(p) ? "" : `<label class="of-check"><input type="checkbox" data-act="of:acc:choose:${p.id}"${this.chosen.has(p.id) ? " checked" : ""} aria-label="${aclEsc(this.t("acl_choose_item", { what: label(p) }))}"><span class="sr-only">${aclEsc(label(p))}</span></label>`}<span>${aclEsc(this.t(`acl_pk_${p.kind}`))}</span><span>${aclEsc(label(p))}</span><span>${aclEsc(p.date)}</span><span class="of-num">${aclEsc(this.c.money(p.lines.reduce((x, [, d]) => x + d, 0)))}</span>${mine(p) ? `<span class="of-why">${aclEsc(this.t("acl_why_own"))}</span>` : `<button class="primary" data-act="of:acc:approve:${p.id}">${aclEsc(this.t("of_do_approve"))}</button><button class="secondary" data-act="of:acc:reject:${p.id}">${aclEsc(this.t("acl_reject"))}</button>`}${lines(p)}</li>`).join("");
        const others = this.books.pending.filter((p) => !mine(p)).length, picked = [...this.chosen].filter((id) => this.books.pending.some((p) => p.id === id && !mine(p))).length;
        const many = others > 1 ? `<div class="acl-acts"><button class="secondary" data-act="of:acc:chooseall">${aclEsc(this.t(picked === others ? "acl_choose_none" : "acl_choose_all"))}</button><button class="primary" data-act="of:acc:approvechosen"${picked ? "" : ' disabled data-why="acl_why_choose_first"'}>${aclEsc(this.t("acl_approve_chosen", { n: picked }))}</button></div>` : "";
        const rows = this.books.entries.slice().reverse().map((e) => {
            const total = e.lines.reduce((s, [, d]) => s + d, 0);
            return `<tr><td>${aclEsc(e.no)}</td><td>${aclEsc(e.date)}</td><td>${aclEsc(this.kindWord(e.kind))}${e.ref ? ` · ${aclEsc(e.ref)}` : ""}${e.party ? ` · ${aclEsc(e.party)}` : ""}</td><td class="of-num">${aclEsc(this.c.money(total))}</td><td>${e.reversedBy || e.reverses ? aclEsc(this.t("acl_reversed")) : `<button class="link" data-act="of:acc:reverse:${e.id}">${aclEsc(this.t("acl_reverse"))}</button>`}</td></tr>`;
        }).join("");
        const led = this.books.ledger(this.ledgerOf).map((x) => `<tr><td>${aclEsc(x.date)}</td><td>${aclEsc(this.books.noOf(x.id))}</td><td>${aclEsc(this.kindWord(x.kind))}</td><td class="of-num">${aclEsc(this.c.money(x.amount))}</td><td class="of-num">${aclEsc(this.c.money(x.balance))}</td></tr>`).join("");
        return `${this.head("acc_journal")}${pend ? `<h2>${aclEsc(this.t("acl_pending"))}</h2><ul class="rows">${pend}</ul>${many}` : ""}
      <h2>${aclEsc(this.t("acl_entries"))}</h2>${rows ? `<table class="of-table"><thead><tr><th>${aclEsc(this.t("of_col_record"))}</th><th>${aclEsc(this.t("of_col_date"))}</th><th>${aclEsc(this.t("of_col_what"))}</th><th class="of-num">${aclEsc(this.t("of_col_amount"))}</th><th>${aclEsc(this.t("of_col_action"))}</th></tr></thead><tbody>${rows}</tbody></table>` : this.empty()}
      <h2>${aclEsc(this.t("acl_ledger"))}</h2><label class="of-field" for="aclLedger"><span>${aclEsc(this.t("acl_f_account"))}</span>${this.acctOptions(this.ledgerOf, ["asset", "liability", "equity", "income", "expense"], "ledgerof", "aclLedger")}</label>
      ${this.books.entries.length ? this.outRow("acc_journal") : ""}
      ${led ? `<table class="of-table"><thead><tr><th>${aclEsc(this.t("of_col_date"))}</th><th>${aclEsc(this.t("of_col_record"))}</th><th>${aclEsc(this.t("of_col_what"))}</th><th class="of-num">${aclEsc(this.t("of_col_amount"))}</th><th class="of-num">${aclEsc(this.t("acl_running"))}</th></tr></thead><tbody>${led}</tbody></table>` : `<p class="note">${aclEsc(this.t("acl_no_moves"))}</p>`}${this.docsHtml()}${this.auditHtml()}`;
    }
    kindWord(kind) { return kind.startsWith("making_") ? this.t("acl_e_making") : kind.startsWith("care_") ? this.t("of_page_st_care") : kind.startsWith("adj_") ? this.t(kind === "adj_accrual_back" ? "acl_e_accrual_back" : `acl_adj_${kind.slice(4)}`) : this.t(`acl_e_${kind}`); }
    grid(head, rows, num = []) {
        const wide = head.length > 4 ? " acl-wide" : "";
        return `<div class="acl-wrap${wide}"><table class="of-table of-stack"><thead><tr>${head.map((h, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${aclEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${aclEsc(this.t(head[i] ?? ""))}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    agree(ok, yes, no) { return `<p class="note">${this.c.chip(ok ? "confirmed" : "failed")} ${aclEsc(this.t(ok ? yes : no))}</p>`; }
    /** Period-end adjustments: each worked out from the books, shown before it is prepared, and posted when a second person approves. */
    adjust() {
        const a = this.adj, chips = ACC_ADJ_PICK.map((x) => `<button class="pk-chip" aria-pressed="${x === a}" data-act="of:acc:adj:${x}">${aclEsc(this.t(`acl_adj_${x}`))}</button>`).join("");
        const date = this.field("aclAdjDate", "date", "acl_f_date", "numeric", "of_hint_date"), amount = (label) => this.field("aclAdjAmount", "amount", label, "decimal", "of_hint_price");
        const acct = (types, dflt) => `<label class="of-field" for="aclAdjAccount"><span>${aclEsc(this.t("acl_f_account"))}</span>${this.acctOptions(types.includes(this.books.chart()[this.f["account"] ?? ""]?.type ?? "") ? this.f["account"] : dflt, types, "account", "aclAdjAccount")}</label>`;
        let body = date;
        if (a === "accrual" || a === "prepayment" || a === "provision")
            body += acct(["expense"], "6000") + amount("acl_f_amount_plain");
        else if (a === "accrued_income" || a === "deferred_income")
            body += acct(["income"], "4000") + amount("acl_f_amount_plain");
        else if (a === "allowance")
            body += `<p class="note">${aclEsc(this.t("acl_allowance_now", { amount: this.c.money(this.books.allowanceNow()) }))}</p>` + amount("acl_f_allowance");
        else if (a === "bad_debt")
            body += this.field("aclAdjCustomer", "customer", "acl_f_customer", "text", "of_hint_customer") + amount("acl_f_amount_plain");
        else if (a === "closing_stock")
            body += `<p class="note">${aclEsc(this.t("acl_stock_now", { amount: this.c.money(this.books.balance("1200")) }))}</p>` + amount("acl_f_counted");
        const preview = this.previewAdj();
        return `${this.head("acc_adjust")}<p class="note">${aclEsc(this.t("acl_adjust_intro"))}</p><div class="pk-chips" role="group" aria-label="${aclEsc(this.t("acl_kind"))}">${chips}</div>
      <p class="note">${aclEsc(this.t(`acl_adjx_${a}`))}</p><div class="acl-form">${body}</div>${preview}
      ${saveBarHtml({ label: this.t("acl_prepare"), act: "of:acc:prepareadj" })}${this.trail(4)}`;
    }
    /** The lines an adjustment would post, shown before anything is prepared. */
    previewAdj() {
        const n = this.adj === "depreciation" ? 0 : this.minor(this.f["amount"]);
        if (n === null && this.adj !== "depreciation")
            return "";
        const { lines, why } = this.books.adjustmentLines(this.adj, { date: this.f["date"] ?? this.c.today, amount: n ?? 0, account: this.f["account"], customer: this.f["customer"] });
        if (why)
            return `<p class="note">${this.c.chip("failed")} ${aclEsc(this.t(why))}</p>`;
        return `<h2>${aclEsc(this.t("acl_will_post"))}</h2>${this.grid(["acl_f_account", "acl_f_debit", "acl_f_credit"], lines.map(([acc, d, c]) => [aclEsc(`${acc} ${this.acctName(acc)}`), d ? aclEsc(this.c.money(d)) : "", c ? aclEsc(this.c.money(c)) : ""]), [1, 2])}`;
    }
    /** The asset register: every asset by its ID with where it is, what it cost, its loss of value and impairment so far and what is
     *  left; buy (paid or on credit), bring in an existing register, charge a period's loss of value, test for impairment, review the
     *  life or value at the end, note its condition, sell or write off; the movement schedule checked against the ledger. */
    assetFor = "";
    assetAct = "";
    assetsPage() {
        const L = this.books, m = (n) => aclEsc(this.c.money(n)), [from, to] = this.range();
        const methods = ACC_ASSET_METHODS.map((x) => [x, this.t(`acl_method_${x}`)]);
        const acts = (x) => x.disposed ? aclEsc(this.t("acl_disposed_on", { date: x.disposedOn ?? "" })) : L.pending.some((p) => p.asset === x.id) ? aclEsc(this.t("acl_needs_second")) : ["dispose", "impair", "review", "condition"].map((k) => `<button class="link" data-act="of:acc:asset:${k}:${x.id}">${aclEsc(this.t(`acl_asset_${k}`))}</button>`).join("");
        const rows = L.assets.map((x) => [aclEsc(x.code), aclEsc(x.name), aclEsc(x.category), aclEsc(x.location), aclEsc(x.useFrom), m(x.cost), m(x.so_far), x.imp ? m(x.imp) : "", m(L.carrying(x)), aclEsc(this.t(`acl_cond_${x.condition}`)), acts(x)]);
        const list = rows.length ? this.flat(["acl_f_asset_code", "acl_f_asset", "acl_f_category", "acl_f_location", "acl_f_use_from", "acl_col_cost", "acl_col_so_far", "acl_col_impairment", "of_col_book_value", "acl_f_condition", "of_col_action"], rows, [5, 6, 7, 8]) : `<p class="note">${aclEsc(this.t("acl_no_assets"))}</p>`;
        const sel = L.assets.find((x) => x.id === this.assetFor);
        let form = "";
        if (sel && this.assetAct === "dispose") {
            const p = this.minor(this.f["proceeds"] || "0"), prev = p === null ? null : L.disposalLines(sel.id, { date: this.f["adate"] || to, proceeds: p, way: (this.f["way"] ?? "bank"), customer: this.f["acust"] ?? "" });
            form = `<div class="acl-form">${this.field("aclADate2", "adate", "acl_f_date", "numeric", "of_hint_date")}${this.field("aclProceeds", "proceeds", "acl_f_proceeds", "decimal", "of_hint_price")}${this.select("aclPWay", "way", "acl_f_way", this.ways(true))}${this.f["way"] === "credit" ? this.field("aclACust", "acust", "acl_f_customer", "text", "of_hint_customer") : ""}</div>
        ${prev && !prev.why ? `${this.grid(["acl_f_account", "acl_f_debit", "acl_f_credit"], prev.lines.map(([acc, d, c]) => [aclEsc(`${acc} ${this.acctName(acc)}`), d ? m(d) : "", c ? m(c) : ""]), [1, 2])}<p class="note">${aclEsc(this.t(prev.gain >= 0 ? "acl_gain_of" : "acl_loss_of", { amount: this.c.money(Math.abs(prev.gain)) }))}${prev.catchUp ? ` ${aclEsc(this.t("acl_catch_up", { amount: this.c.money(prev.catchUp) }))}` : ""}</p>` : prev?.why ? `<p class="note">${this.c.chip("failed")} ${aclEsc(this.t(prev.why))}</p>` : ""}`;
        }
        else if (sel && this.assetAct === "impair") {
            form = `<p class="note">${aclEsc(this.t("acl_carrying_now", { amount: this.c.money(L.carrying(sel)) }))}</p><div class="acl-form">${this.field("aclADate2", "adate", "acl_f_date", "numeric", "of_hint_date")}${this.field("aclRecov", "recoverable", "acl_f_recoverable", "decimal", "of_hint_price")}${this.select("aclBasis", "basis", "acl_f_basis", ACC_IMPAIR_BASES.map((b) => [b, this.t(`acl_basis_${b}`)]))}${this.field("aclANote", "anote", "acl_f_note", "text", "of_hint_reason")}</div>`;
        }
        else if (sel && this.assetAct === "review") {
            form = `<p class="note">${aclEsc(this.t("acl_review_now", { n: sel.years, amount: this.c.money(sel.residual) }))}</p><div class="acl-form">${this.field("aclADate2", "adate", "acl_f_date", "numeric", "of_hint_date")}${this.field("aclRYears", "ryears", "acl_f_years", "numeric", "of_hint_qty")}${this.field("aclRResidual", "rresidual", "acl_f_residual", "decimal", "of_hint_price")}${this.field("aclRReason", "rreason", "acl_f_reason", "text", "of_hint_reason")}</div>`;
        }
        else if (sel && this.assetAct === "condition") {
            form = `<div class="acl-form">${this.select("aclCond", "cond", "acl_f_condition", ACC_ASSET_CONDITIONS.map((c) => [c, this.t(`acl_cond_${c}`)]))}${this.field("aclANote", "anote", "acl_f_note", "text", "of_hint_reason")}</div>`;
        }
        const tests = L.assets.flatMap((x) => x.tests.map((t) => [aclEsc(`${x.code} ${x.name}`), aclEsc(t.date), m(t.carrying), m(t.recoverable), aclEsc(this.t(`acl_basis_${t.basis}`)), t.loss ? m(t.loss) : aclEsc(this.t("acl_no_impairment"))]));
        const formBox = sel && form ? `<h3>${aclEsc(this.t(`acl_asset_${this.assetAct}`))} · ${aclEsc(`${sel.code} ${sel.name}`)}</h3>${form}<div class="acl-acts"><button class="primary" data-act="of:acc:assetok">${aclEsc(this.t(this.assetAct === "condition" ? "acl_save" : "acl_prepare"))}</button><button class="secondary" data-act="of:acc:assetclose">${aclEsc(this.t("of_cancel"))}</button></div>` : "";
        const upto = this.day(this.f["depto"]) || to, due = L.depreciationDue(upto && upto !== "bad" ? upto : to);
        const dueRows = due.map((x) => [aclEsc(`${x.asset.code} ${x.asset.name}`), aclEsc(x.asset.useFrom), m(x.amount)]);
        const full = L.fullyDepreciated().map((x) => `<li><span>${aclEsc(`${x.code} ${x.name}`)}</span><span>${aclEsc(this.t(`acl_cond_${x.condition}`))}</span></li>`).join("");
        const mv = L.assetMovements(from, to), mt = mv.totals;
        const mvRows = mv.rows.filter((r) => r.cost_open || r.cost_add || r.cost_out).map((r) => [aclEsc(`${r.asset.code} ${r.asset.name}`), aclEsc(r.asset.category), m(r.cost_open), m(r.cost_add), m(r.cost_out), m(r.cost_close), m(r.dep_open), m(r.dep_charge), m(r.dep_out), m(r.dep_close), m(r.imp_close), m(r.value)]);
        mvRows.push([`<strong>${aclEsc(this.t("acl_col_total"))}</strong>`, "", ...["cost_open", "cost_add", "cost_out", "cost_close", "dep_open", "dep_charge", "dep_out", "dep_close", "imp_close", "value"].map((k) => `<strong>${m(mt[k] ?? 0)}</strong>`)]);
        return `${this.head("acc_assets")}${list}${formBox}
      ${tests.length ? `<h2>${aclEsc(this.t("acl_impairment_tests"))}</h2>${this.flat(["acl_f_asset", "of_col_date", "acl_col_carrying", "acl_f_recoverable", "acl_f_basis", "acl_col_loss"], tests, [2, 3, 5])}` : ""}
      <h2>${aclEsc(this.t("acl_period_depreciation"))}</h2><p class="note">${aclEsc(this.t("acl_convention_note"))}</p><div class="acl-form">${this.field("aclDepTo", "depto", "acl_f_dep_to", "numeric", "of_hint_date")}</div>
      ${dueRows.length ? this.flat(["acl_f_asset", "acl_f_use_from", "acl_col_charge"], dueRows, [2]) : `<p class="note">${aclEsc(this.t("acl_why_nothing_due"))}</p>`}
      <div class="acl-acts"><button class="secondary" data-act="of:acc:depnow"${due.length ? "" : ' disabled data-why="acl_why_nothing_due"'}>${aclEsc(this.t("acl_prepare_dep_period", { amount: this.c.money(due.reduce((s2, x) => s2 + x.amount, 0)) }))}</button></div>
      <h2>${aclEsc(this.t("acl_movement"))}</h2>${this.period()}${mv.rows.length ? this.flat(["acl_f_asset", "acl_f_category", "acl_mv_cost_open", "acl_mv_add", "acl_mv_out", "acl_mv_cost_close", "acl_mv_dep_open", "acl_mv_charge", "acl_mv_dep_out", "acl_mv_dep_close", "acl_col_impairment", "of_col_book_value"], mvRows, [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) : ""}
      ${mv.rows.length ? this.agree(mv.agrees, "acl_mv_agrees", "acl_mv_differs") : ""}${mv.rows.length ? this.outRow("acc_assets") : ""}
      ${full ? `<h2>${aclEsc(this.t("acl_fully_depreciated"))}</h2><ul class="rows">${full}</ul>` : ""}
      <h2>${aclEsc(this.t("acl_buy_asset"))}</h2><div class="acl-form">${this.field("aclACode", "acode", "acl_f_asset_code", "text", "acl_hint_asset_code")}${this.field("aclAName", "name", "acl_f_asset", "text", "acl_hint_asset")}${this.field("aclACat", "acat", "acl_f_category", "text", "acl_hint_category")}${this.field("aclALoc", "aloc", "acl_f_location", "text", "acl_hint_location")}
      ${this.field("aclADate", "date", "acl_f_date", "numeric", "of_hint_date")}${this.field("aclAUse", "ause", "acl_f_use_from", "numeric", "of_hint_date")}${this.field("aclACost", "amount", "acl_col_cost", "decimal", "of_hint_price")}
      ${this.field("aclAResidual", "residual", "acl_f_residual", "decimal", "of_hint_price")}${this.field("aclAYears", "years", "acl_f_years", "numeric", "of_hint_qty")}${this.select("aclAMethod", "method", "of_col_method", methods)}
      ${this.f["method"] === "reducing_balance" ? this.field("aclARate", "rate", "acl_f_rate", "decimal", "of_hint_percent") : ""}${this.select("aclAWay", "way", "acl_f_way", this.ways(true))}
      ${this.f["way"] === "credit" ? this.field("aclASup", "asup", "acl_f_supplier", "text", "of_hint_supplier") + this.field("aclAInv", "ainv", "acl_f_invoice_no", "text", "of_hint_invoice") : ""}</div>
      <div class="acl-acts"><button class="primary" data-act="of:acc:buyasset">${aclEsc(this.t("acl_save"))}</button></div>
      <h2>${aclEsc(this.t("acl_assets_in"))}</h2><p class="note">${aclEsc(this.t("acl_assets_in_how"))}</p><div class="acl-form">${this.field("aclAiDate", "aidate", "acl_f_opening_date", "numeric", "of_hint_date")}</div>${this.assetsInGrid().html(this.c.t, aclEsc, "of:acc:grid", this.gWhy["ai"] ?? [])}
      <div class="acl-acts"><button class="primary" data-act="of:acc:assetsin">${aclEsc(this.t("acl_prepare"))}</button></div><p class="note">${aclEsc(this.t("of_assets_rule"))}</p>${this.trail(4)}`;
    }
    assetsInGrid() {
        const methods = ACC_ASSET_METHODS.map((x) => [x, this.t(`acl_method_${x}`)]);
        return this.gridX("ai", [{ key: "code", label: "acl_f_asset_code", kind: "text", hint: "acl_hint_asset_code" }, { key: "name", label: "acl_f_asset", kind: "text", hint: "acl_hint_asset" }, { key: "category", label: "acl_f_category", kind: "text", hint: "acl_hint_category" },
            { key: "date", label: "acl_f_acquired", kind: "date", hint: "of_hint_date" }, { key: "use", label: "acl_f_use_from", kind: "date", hint: "of_hint_date" }, { key: "cost", label: "acl_col_cost", kind: "amount", hint: "of_hint_price" },
            { key: "residual", label: "acl_f_residual", kind: "amount", hint: "of_hint_price" }, { key: "years", label: "acl_f_years", kind: "amount", hint: "of_hint_qty" }, { key: "method", label: "of_col_method", kind: "choice", options: methods },
            { key: "sofar", label: "acl_col_so_far", kind: "amount", hint: "of_hint_price" }, { key: "imp", label: "acl_col_impairment", kind: "amount", hint: "of_hint_price" }, { key: "asat", label: "acl_f_so_far_at", kind: "date", hint: "of_hint_date" },
            { key: "location", label: "acl_f_location", kind: "text", hint: "acl_hint_location" }], { method: "straight_line" }, 1);
    }
    saveAssetsIn() {
        const g = this.assetsInGrid(), rows = g.filled(), date = this.day(this.f["aidate"]) || this.c.today;
        const parsed = rows.map((r) => {
            const cost = this.minor(r["cost"]), res = this.minor(r["residual"] || "0"), so = this.minor(r["sofar"] || "0"), imp = this.minor(r["imp"] || "0"), y = Number.parseInt(r["years"] ?? "", 10);
            return { code: r["code"] ?? "", name: r["name"] ?? "", category: r["category"] ?? "", location: r["location"] ?? "", date: this.day(r["date"]), useFrom: this.day(r["use"]) || undefined, cost: cost ?? -1, residual: res ?? -1, years: Number.isNaN(y) ? 0 : y, method: r["method"] || "straight_line", rateBp: 0, soFar: so ?? -1, imp: imp ?? -1, asAt: this.day(r["asat"]) || date };
        });
        const res = this.books.prepareAssetsIn(parsed.map((x) => ({ ...x, ...(x.useFrom ? {} : { useFrom: x.date }) })), { date, by: this.who });
        if (res.id) {
            g.rows = [];
            this.gWhy["ai"] = [];
            this.note = { ok: true, text: this.t("acl_ok_waits") };
        }
        else {
            const keep = rows.filter((_, i) => res.why[i]);
            g.rows = keep.length ? keep : rows;
            this.gWhy["ai"] = keep.length ? res.why.filter(Boolean) : res.why;
            this.note = { ok: false, text: this.t(res.why.find(Boolean) ?? "acl_why_nothing") };
        }
    }
    assetOk() {
        const L = this.books, a = L.assets.find((x) => x.id === this.assetFor), f = this.f, date = this.day(f["adate"]) || this.range()[1];
        if (!a)
            return;
        let r;
        if (this.assetAct === "dispose") {
            const p = this.minor(f["proceeds"] || "0");
            r = p === null ? { ok: false, why: "acl_why_amount", id: null } : L.prepareDisposal(a.id, { date, proceeds: p, way: (f["way"] ?? "bank"), by: this.who, customer: f["acust"] ?? "" });
        }
        else if (this.assetAct === "impair") {
            const n = this.minor(f["recoverable"]);
            r = n === null ? { ok: false, why: "acl_why_amount", id: null } : L.impairmentTest(a.id, { date, recoverable: n, basis: f["basis"] || ACC_IMPAIR_BASES[0], note: f["anote"] ?? "", by: this.who });
        }
        else if (this.assetAct === "review") {
            const y = Number.parseInt(f["ryears"] ?? "", 10), res = this.minor(f["rresidual"] || "0");
            r = res === null || Number.isNaN(y) ? { ok: false, why: "acl_why_amount", id: null } : L.prepareReview(a.id, { date, years: y, residual: res, reason: f["rreason"] ?? "", by: this.who });
        }
        else
            r = L.setCondition(a.id, f["cond"] || "in_use", f["anote"] ?? "");
        const tested = this.assetAct === "impair" && r.ok && !L.pending.some((p) => p.id === r.id);
        this.said(r, this.assetAct === "condition" ? "acl_ok_kept" : tested ? "acl_ok_tested" : "acl_ok_waits");
        if (r.ok) {
            this.assetFor = "";
            this.assetAct = "";
            f["anote"] = "";
            f["recoverable"] = "";
            f["proceeds"] = "";
            f["rreason"] = "";
        }
    }
    /** The statement period and balances being reconciled: the next period after the last approved one, or what the person typed. */
    recInput() {
        const n = this.books.nextRec(), f = this.f, from = f["recfrom"] || n?.from || `${this.c.today.slice(0, 8)}01`, to = f["recto"] || this.c.today;
        const opening = f["recopen"] ? this.bankMinor(f["recopen"]) : n ? n.opening : null, closing = f["recclose"] ? this.bankMinor(f["recclose"]) : null;
        return { from, to, opening: opening ?? 0, closing: closing ?? 0, typed: opening !== null && closing !== null };
    }
    /** The bank reconciliation section: the statement's own balances, the open items on each side and the true difference. */
    bankRecHtml() { return this.inBankMoney(() => this.bankRecBody()); }
    bankRecBody() {
        const L = this.books, o = this.recInput(), f = L.recFigures(o), m = (n) => aclEsc(this.bm(n));
        const inputs = `<div class="acl-form">${this.field("aclRecFrom", "recfrom", "acl_f_from", "numeric", "of_hint_date")}${this.field("aclRecTo", "recto", "acl_f_to", "numeric", "of_hint_date")}
      ${this.field("aclRecOpen", "recopen", "acl_f_statement_opening", "decimal", "of_hint_price")}${this.field("aclRecClose", "recclose", "acl_f_statement_closing", "decimal", "of_hint_price")}</div>`;
        const n = L.nextRec(), hint = n ? `<p class="note">${aclEsc(this.t("acl_rec_next", { date: n.from, amount: this.bm(n.opening) }))}</p>` : `<p class="note">${aclEsc(this.t("acl_rec_first"))}</p>`;
        if (!o.typed)
            return `${hint}${inputs}<p class="note">${aclEsc(this.t("acl_rec_type_balances"))}</p>`;
        const list = (head, rows) => rows.length ? `<h3>${aclEsc(this.t(head))}</h3>${this.grid(["of_col_date", "of_col_record", "of_col_what", "of_col_amount"], rows, [3])}` : "";
        const figs = this.table([["acl_rec_opening", o.opening], ["acl_rec_lines", f.lines_total], ["acl_rec_statement", o.closing, true]]) + this.agree(f.lines_agree, "acl_rec_lines_agree", "acl_rec_lines_off");
        const recTable = this.table([["acl_rec_statement", o.closing], ["acl_rec_lodgements", f.in_transit], ["acl_rec_unpresented", -f.unpresented], ["acl_rec_adjusted", f.adjusted_bank, true],
            ["acl_rec_books", f.books], ["acl_rec_unrecorded", f.unrecorded], ["acl_rec_adjusted_books", f.adjusted_books, true], ["acl_rec_difference", f.difference, true]]);
        const open = (sign) => f.open.filter((x) => sign * x.amount > 0).map((x) => [aclEsc(x.date), aclEsc(String(x.no)), aclEsc(x.ref), m(x.amount)]);
        const nib = f.notInBooks.map((l) => [aclEsc(l.date), "", aclEsc([l.ref, l.desc].filter(Boolean).join(" · ")), m(l.amount)]);
        const why = f.why ?? (!f.lines_agree ? "acl_why_rec_lines" : f.difference ? "acl_why_rec_difference" : L.recsHere().some((r) => !r.approvedBy) ? "acl_why_waiting_already" : null);
        const waiting = L.recsHere().filter((r) => !r.approvedBy).map((r) => `<li><span>${aclEsc(this.t("acl_rec_period", { from: r.from, to: r.to }))}</span><span>${aclEsc(this.t("acl_prepared_by", { who: this.nameOf(r.by) }))}</span>${r.by === this.who ? `<span class="of-why">${aclEsc(this.t("acl_why_own"))}</span>` : `<button class="primary" data-act="of:acc:recok:${r.id}">${aclEsc(this.t("of_do_approve"))}</button><button class="secondary" data-act="of:acc:recno:${r.id}">${aclEsc(this.t("acl_reject"))}</button>`}</li>`).join("");
        const done = L.recsHere().filter((r) => r.approvedBy).map((r) => `<li>${this.c.chip("confirmed")}<span>${aclEsc(this.t("acl_rec_period", { from: r.from, to: r.to }))}</span><span class="of-num">${m(r.closing)}</span><span>${aclEsc(this.t("acl_approved_by", { who: this.nameOf(r.approvedBy) }))}</span></li>`).join("");
        return `${hint}${inputs}${f.why ? noticeHtml(this.t, { level: "error", text: this.t(f.why), how: this.t("acl_fix_and_save") }) : ""}${figs}${recTable}
      <p class="note">${this.c.chip(f.agrees ? "confirmed" : "failed")} ${aclEsc(f.agrees ? this.t("acl_rec_agrees") : this.t("acl_rec_differs_by", { amount: this.bm(f.difference) }))}</p>
      ${list("acl_rec_in_transit", open(1))}${list("acl_rec_unpresented_list", open(-1))}${list("acl_rec_not_in_books", nib)}
      <div class="acl-acts"><button class="primary" data-act="of:acc:recsave"${why ? ` disabled data-why="${why}"` : ""}>${aclEsc(this.t("acl_rec_prepare"))}</button></div>
      ${waiting ? `<h3>${aclEsc(this.t("acl_pending"))}</h3><ul class="rows">${waiting}</ul>` : ""}${done ? `<h3>${aclEsc(this.t("acl_recs_done"))}</h3><ul class="rows">${done}</ul>` : ""}`;
    }
    /** A person's display name (never a legal name). */
    nameOf(id) { const p = this.team.find((x) => x.id === id); return p ? this.t(p.name) : id; }
    /** Reconciliations: customers and suppliers against their control accounts, the bank reconciliation statement and suspense. */
    reconcile() {
        const c = this.books.controls(), today = this.c.today, m = (n) => aclEsc(this.c.money(n));
        const aged = (side) => {
            const rows = this.books.aged(side, today).map((r) => [aclEsc(r.party), ...r.buckets.map((x) => (x ? m(x) : "")), m(r.total)]);
            return rows.length ? this.grid([side === "customers" ? "acl_f_customer" : "acl_f_supplier", "acl_age_current", "acl_age_1_30", "acl_age_31_60", "acl_age_61_90", "acl_age_over_90", "acl_col_total"], rows, [1, 2, 3, 4, 5, 6]) : `<p class="note">${aclEsc(this.t("acl_nobody_owes"))}</p>`;
        };
        const credits = [...new Set(this.books.entries.flatMap((e) => [e.party, ...(e.lp ?? [])]).filter(Boolean))].map((p) => [p, this.books.creditOf(p), this.books.owedBy(p)]).filter(([, cr]) => cr > 0);
        const creditList = credits.length ? `<h3>${aclEsc(this.t("acl_credit_balances"))}</h3><ul class="rows">${credits.map(([p, cr, owed]) => `<li><span>${aclEsc(p)}</span><span class="of-num">${m(cr)}</span>${owed > 0 ? `<button class="secondary" data-act="of:acc:usecredit:${encodeURIComponent(p)}">${aclEsc(this.t("acl_use_credit"))}</button>` : `<span class="note">${aclEsc(this.t("acl_credit_kept"))}</span>`}</li>`).join("")}</ul>` : "";
        return `${this.head("acc_reconcile")}
      <h2>${aclEsc(this.t("acl_bank_rec"))}</h2>${this.bankRecHtml()}
      <h2>${aclEsc(this.t("acl_customers_owe"))}</h2>${aged("customers")}${this.table([["acl_list_total", c.receivables_list], ["acl_control_account", c.receivables_control, true]])}${this.agree(c.receivables_agree, "acl_controls_agree", "acl_controls_differ")}${creditList}
      <h2>${aclEsc(this.t("acl_we_owe_suppliers"))}</h2>${aged("suppliers")}${this.table([["acl_list_total", c.payables_list], ["acl_control_account", c.payables_control, true]])}${this.agree(c.payables_agree, "acl_controls_agree", "acl_controls_differ")}
      <h2>${aclEsc(this.t("of_acct_1900"))}</h2>${this.agree(c.suspense === 0, "acl_suspense_empty", "acl_suspense_open")}${c.suspense ? this.table([["of_acct_1900", c.suspense, true]]) : ""}${this.outRow("acc_reconcile")}`;
    }
    /** The period every page, figure and file uses: the first and last day the person chose (default this year up to today). */
    range() {
        const y = this.c.today.slice(0, 4), ok = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d);
        return [ok(this.from) ? this.from : `${y}-01-01`, ok(this.to) ? this.to : this.c.today];
    }
    period() { const [from, to] = this.range(); return `<p class="note">${aclEsc(this.t("acl_period", { from, to }))}</p><div class="acl-form">${this.field("aclFrom", "from", "acl_f_from", "numeric", "of_hint_date")}${this.field("aclTo", "to", "acl_f_to", "numeric", "of_hint_date")}</div>`; }
    /** The profit and loss lines: every income and cost group has its own line, so the lines always add up to the profit. */
    plRows(r) {
        return [["of_income", r.income], ["of_fig_cost_of_sales", r.cost_of_sales], ["of_gross", r.gross, true], ["acl_other_income", r.other_income], ["of_fig_expenses", r.expenses], ["of_profit", r.profit, true]];
    }
    reports() {
        const [from, to] = this.range(), r = this.books.report(to), tb = this.books.tb(to), cf = this.books.cashFlowFor(from, to), eq = this.books.equityFor(from, to), etb = this.books.etb(to);
        void tb;
        const t2 = this.tbRows(to), tbRows = t2.rows.map((r) => `<tr><td>${aclEsc(`${r.code} ${this.acctName(r.code)}`)}</td><td class="of-num">${r.dr ? aclEsc(this.c.money(r.dr)) : ""}</td><td class="of-num">${r.cr ? aclEsc(this.c.money(r.cr)) : ""}</td></tr>`).join("")
            + `<tr class="acl-total"><td>${aclEsc(this.t("acl_col_total"))}</td><td class="of-num">${aclEsc(this.c.money(t2.dr))}</td><td class="of-num">${aclEsc(this.c.money(t2.cr))}</td></tr>`;
        return `${this.head("acc_reports")}${this.period()}<h2>${aclEsc(this.t("of_profit_loss"))}</h2>${this.table(this.plRows(r))}
      <h2>${aclEsc(this.t("of_balance_sheet"))}</h2>${this.table([["of_assets", r.assets, true], ["of_liabilities", r.liabilities], ["of_equity_with_profit", r.equity_with_profit]])}
      <p class="note">${this.c.chip(r.balanced ? "confirmed" : "failed")} ${aclEsc(this.t(r.balanced ? "of_balanced" : "of_not_balanced"))}</p>
      <h2>${aclEsc(this.t("acl_cash_flow"))}</h2>${this.table([["acl_cf_opening", cf.opening], ["acl_cf_operating", cf.operating], ["acl_cf_investing", cf.investing], ["acl_cf_financing", cf.financing], ["acl_cf_net", cf.net, true], ["acl_cf_closing", cf.closing, true]])}
      <h2>${aclEsc(this.t("acl_equity_changes"))}</h2>${this.table([["acl_eq_opening", eq.opening], ["of_profit", eq.profit], ["acl_eq_put_in", eq.put_in], ["acl_eq_drawn", -eq.drawn], ["acl_eq_closing", eq.closing, true]])}
      <h3>${aclEsc(this.t("acl_bs_detail"))}</h3>${this.table(this.bsDetail(to))}
      <h2>${aclEsc(this.t("acl_tb"))}</h2>${t2.rows.length ? `<div class="acl-wrap"><table class="of-table"><thead><tr><th>${aclEsc(this.t("acl_f_account"))}</th><th class="of-num">${aclEsc(this.t("acl_f_debit"))}</th><th class="of-num">${aclEsc(this.t("acl_f_credit"))}</th></tr></thead><tbody>${tbRows}</tbody></table></div>${this.agree(t2.dr === t2.cr, "acl_tb_agrees", "acl_tb_differs")}` : `<p class="note">${aclEsc(this.t("acl_no_moves"))}</p>`}
      <h2>${aclEsc(this.t("acl_etb"))}</h2>${etb.length ? this.grid(["acl_f_account", "acl_etb_before", "acl_etb_adjust", "acl_etb_final"], etb.map((r) => [aclEsc(`${r.code} ${this.acctName(r.code)}`), aclEsc(this.c.money(r.before)), aclEsc(this.c.money(r.adjust)), aclEsc(this.c.money(r.final))]), [1, 2, 3]) : `<p class="note">${aclEsc(this.t("acl_no_moves"))}</p>`}
      <h2>${aclEsc(this.t("acl_tax_due"))}</h2>${this.table([["acl_tax_charged", this.books.balance("2100")], ["acl_tax_reclaim", this.books.balance("1400")], ["acl_tax_due", this.books.summary().tax_due, true]])}
      ${this.outRow("acc_reports")}`;
    }
    close() {
        const B = BOOKS, s = this.books.summary();
        const ctl = this.books.controls(), posted = (k) => this.books.entries.some((e) => e.kind === k);
        const auto = { bank_matched: this.books.recs.some((r) => r.approvedBy) || (this.books.bank.length > 0 && s.bank_unmatched === 0), bills_entered: !this.books.bills.some((b) => b.state === "awaiting_approval") && this.books.bills.length > 0,
            controls_agreed: ctl.receivables_agree && ctl.payables_agree, suspense_cleared: ctl.suspense === 0, depreciation_posted: this.books.assets.every((x) => !this.books.nextDepreciation(x)) || posted("adj_depreciation"),
            adjustments_posted: this.books.entries.some((e) => e.kind.startsWith("adj_") && e.kind !== "adj_depreciation" && e.kind !== "adj_year_end") };
        const done = B.closing.checklist.filter((c) => auto[c] || this.closed.includes(c)), missing = closeMissing(B, done);
        const items = B.closing.checklist.map((c) => `<li><label class="of-check"><input type="checkbox" data-act="of:acc:closed:${c}"${done.includes(c) ? " checked" : ""}${c in auto ? ' disabled data-why="acl_auto_tick"' : ""}><span>${aclEsc(this.t(`of_close_${c}`))}</span></label></li>`).join("");
        return `${this.head("acc_close")}<p class="note">${aclEsc(this.t("of_lock_rule"))}</p><ul class="rows">${items}</ul>
      <p class="note">${aclEsc(missing.length ? this.t("of_still_missing", { n: missing.length }) : this.t("of_ready_to_close"))}</p>
      <p>${aclEsc(this.t("acl_lock_now", { date: this.books.lock ?? this.t("acl_none") }))}</p>
      <div class="acl-form">${this.field("aclLock", "lock", "of_lock_date", "numeric", "of_hint_date")}</div>${saveBarHtml({ label: this.t("acl_ask_lock"), act: "of:acc:lock", disabled: missing.length > 0 })}
      ${this.books.pending.some((p) => p.kind === "lock_date_change") ? `<p class="note">${this.c.chip("queued")} ${aclEsc(this.t("acl_needs_second"))}</p>` : ""}
      <h2>${aclEsc(this.t("acl_adj_year_end"))}</h2><p class="note">${aclEsc(this.t("acl_year_end_note"))}</p><div class="acl-form">${this.field("aclYe", "yearend", "acl_f_year_end", "numeric", "of_hint_date")}</div>
      ${this.workHtml()}
      <div class="acl-acts"><button class="secondary" data-act="of:acc:yearend"${missing.length ? " disabled" : ""}>${aclEsc(this.t("acl_prepare_year_end"))}</button></div>${this.trail(4)}`;
    }
    // ---- many sales and receipts at once (work faster: one Save for every good row; a problem stays on its row) ---------------
    gWhy = {};
    salesGrid() {
        return this.gridX("sl", [{ key: "date", label: "acl_f_date", kind: "date", hint: "of_hint_date" }, { key: "customer", label: "acl_f_customer", kind: "text", hint: "of_hint_customer" }, { key: "ref", label: "acl_f_invoice", kind: "text", hint: "of_hint_invoice" },
            { key: "net", label: "acl_f_amount", kind: "amount", hint: "of_hint_price" }, { key: "tax", label: "acl_f_tax", kind: "amount", hint: "of_hint_percent" }, { key: "due", label: "acl_f_due", kind: "date", hint: "of_hint_date" },
            { key: "way", label: "acl_f_way", kind: "choice", options: this.ways(true) }], { way: "credit", tax: this.f["tax"] ?? "0" }, 1);
    }
    receiptsGrid() {
        return this.gridX("rc", [{ key: "date", label: "acl_f_date", kind: "date", hint: "of_hint_date" }, { key: "customer", label: "acl_f_customer", kind: "text", hint: "of_hint_customer" }, { key: "amount", label: "acl_f_amount_plain", kind: "amount", hint: "of_hint_price" },
            { key: "invoices", label: "acl_f_invoices_paid", kind: "text", hint: "of_hint_invoice" }, { key: "ref", label: "acl_f_ref", kind: "text", hint: "of_hint_invoice" }, { key: "way", label: "acl_f_way", kind: "choice", options: this.ways(false) }], { way: "bank" }, 1);
    }
    /** Saves every filled row of a typing table through one action; rows with a problem stay with their reason. */
    saveRows(id, g, one) {
        const keep = [], why = [];
        let done = 0;
        for (const r of g.filled()) {
            const res = one(r);
            if (res.ok)
                done++;
            else {
                keep.push(r);
                why.push(res.why);
            }
        }
        g.rows = keep;
        this.gWhy[id] = why;
        const first = why.find(Boolean);
        if (!done && !first)
            return { ok: false, why: "acl_why_nothing", id: null };
        this.note = first ? { ok: false, text: done ? `${this.t("acl_rows_saved", { n: done })} ${this.t(first)}` : this.t(first) } : { ok: true, text: this.t("acl_rows_saved", { n: done }) };
        return { ok: !first, why: first ?? null, id: String(done) };
    }
    day(x) { const v = (x ?? "").trim(); return v ? readStatementDate(v, this.c.today) ?? "bad" : ""; }
    saveSales() {
        this.saveRows("sl", this.salesGrid(), (r) => {
            const net = this.minor(r["net"]), bp = parseAmount((r["tax"] ?? "").trim() || "0", 2), way = (r["way"] || "credit"), date = this.day(r["date"]) || this.c.today, due = this.day(r["due"]);
            if (net === null || net <= 0 || bp === null || bp < 0)
                return { ok: false, why: "acl_why_amount", id: null };
            return this.books.sale({ date, net, taxBp: bp, way, ref: r["ref"] ?? "", by: this.who, ...(way === "credit" ? { customer: r["customer"] ?? "", due: due || date } : {}) });
        });
    }
    saveReceipts() {
        this.saveRows("rc", this.receiptsGrid(), (r) => {
            const n = this.minor(r["amount"]), way = (r["way"] || "bank"), date = this.day(r["date"]) || this.c.today;
            if (n === null || n <= 0)
                return { ok: false, why: "acl_why_amount", id: null };
            return this.books.received({ date, amount: n, way, ref: r["ref"] ?? "", by: this.who, customer: r["customer"] ?? "", invoices: (r["invoices"] ?? "").split(/[,;]/).map((x) => x.trim()).filter(Boolean) });
        });
    }
    // ---- the trial balance with debits and credits, and the balance sheet in detail --------------------------------------------
    /** Every account on its own line (the business's own accounts too) with its debit or credit balance and the two totals. */
    tbRows(to) {
        const raw = this.books.rawTb(to), ch = this.books.chart(), rows = [];
        for (const code of Object.keys(raw).sort()) {
            const v = raw[code];
            if (!v)
                continue;
            const a = ch[code], debitNormal = (a.type === "asset" || a.type === "expense") !== !!a.contra;
            rows.push((v >= 0) === debitNormal ? { code, dr: Math.abs(v), cr: 0 } : { code, dr: 0, cr: Math.abs(v) });
        }
        return { rows, dr: rows.reduce((s, r) => s + r.dr, 0), cr: rows.reduce((s, r) => s + r.cr, 0) };
    }
    /** The balance sheet's lines: fixed assets at cost less loss of value and impairment, receivables gross, less the allowance, net. */
    bsDetail(to) {
        const tb = this.books.tb(to), g = (c) => tb[c] ?? 0;
        const fixed = g("1500") - g("1510") - g("1520"), recv = g("1100") - g("1105");
        return [["acl_bs_cost", g("1500")], ["acl_bs_dep", -g("1510")], ["acl_bs_imp", -g("1520")], ["acl_bs_fixed_net", fixed, true],
            ["acl_bs_recv_gross", g("1100")], ["acl_bs_allowance", -g("1105")], ["acl_bs_recv_net", recv, true], ["of_acct_1200", g("1200")]];
    }
    // ---- customers: open invoices as at a day, receipts allocated, credit notes, disputes, risk and the expected credit loss --------
    recvFor = "";
    recvAct = "";
    asOf() { const d = this.day(this.f["asof"]); return d && d !== "bad" ? d : this.c.today; }
    receivables() {
        const L = this.books, asOf = this.asOf(), m = (n) => aclEsc(this.c.money(n)), { items, unallocated, onAccount } = L.openItems("customers", asOf);
        const asOfField = `<div class="acl-form">${this.field("aclAsOf", "asof", "acl_f_as_at", "numeric", "of_hint_date")}</div><p class="note">${aclEsc(this.t("acl_as_at_note", { date: asOf }))}</p>`;
        if (!items.length && !L.allocations("customers").length)
            return `${this.head("acc_receivables")}${asOfField}<p class="note">${aclEsc(this.t("acl_nobody_owes"))}</p><div class="acl-acts"><button class="secondary" data-act="of:acc:new:sale">${aclEsc(this.t("acl_k_sale"))}</button><button class="secondary" data-act="of:acc:new:opening">${aclEsc(this.t("acl_k_opening"))}</button></div>`;
        const risk = (p) => { const r = L.risks[p]; return r ? `${this.t(`acl_risk_${r.level}`)} · ${this.t(`acl_stage_${r.stage}`)}` : ""; };
        const ageRows = L.aged("customers", asOf).map((r) => [aclEsc(r.party), ...r.buckets.map((x) => (x ? m(x) : "")), r.disputed ? m(r.disputed) : "", m(r.total), aclEsc(risk(r.party))]);
        const ageing = ageRows.length ? this.flat(["acl_f_customer", "acl_age_current", "acl_age_1_30", "acl_age_31_60", "acl_age_61_90", "acl_age_over_90", "acl_col_disputed", "acl_col_total", "acl_col_risk"], ageRows, [1, 2, 3, 4, 5, 6, 7]) : "";
        const act = (it) => `<button class="link" data-act="of:acc:recv:credit:${encodeURIComponent(it.item)}">${aclEsc(this.t("of_credit_note"))}</button><button class="link" data-act="of:acc:recv:dispute:${encodeURIComponent(it.item)}">${aclEsc(this.t("acl_dispute"))}</button>`;
        const invRows = items.map((it) => [aclEsc(it.party), aclEsc(it.no), m(it.open), act(it), aclEsc(it.date), aclEsc(it.due), it.late > 0 ? String(it.late) : "", it.disputed ? m(it.disputed) : ""]);
        const chosen = items.find((it) => it.item === this.recvFor);
        const form = chosen ? `<h3>${aclEsc(this.t(this.recvAct === "credit" ? "acl_credit_for" : "acl_dispute_for", { no: chosen.no, name: chosen.party }))}</h3><div class="acl-form">${this.field("aclRvAmount", "rvamount", this.recvAct === "credit" ? "acl_f_amount" : "acl_f_amount_plain", "decimal", "of_hint_price")}
      ${this.recvAct === "credit" ? this.field("aclRvTax", "rvtax", "acl_f_tax", "decimal", "of_hint_percent") : ""}${this.field("aclRvReason", "rvreason", "acl_f_reason", "text", "of_hint_reason")}${this.field("aclRvNote", "rvnote", this.recvAct === "credit" ? "acl_f_ref" : "acl_f_note", "text", "of_hint_reason")}</div>
      <div class="acl-acts"><button class="primary" data-act="of:acc:recvsave">${aclEsc(this.t("acl_save"))}</button><button class="secondary" data-act="of:acc:recvclose">${aclEsc(this.t("of_cancel"))}</button></div>` : "";
        const disputes = L.disputes.filter((d) => d.state === "open").map((d) => `<li><span>${aclEsc(d.party)}</span><span class="of-num">${m(d.amount)}</span><span>${aclEsc(d.reason)}</span><span>${aclEsc(this.t("acl_raised_by", { who: this.nameOf(d.by) }))}</span><button class="secondary" data-act="of:acc:resolve:${d.id}">${aclEsc(this.t("acl_resolve"))}</button></li>`).join("");
        const allocRows = L.allocations("customers").filter((a) => a.entry.date <= asOf).map((a) => [aclEsc(a.entry.date), aclEsc(a.party), aclEsc(a.entry.ref || String(a.entry.no)), m(a.amount), aclEsc(a.items.map((x) => `${x.no} ${this.c.money(x.amount)}`).join(", ")), a.unallocated ? `${this.c.chip("failed")} ${m(a.unallocated)}` : ""]);
        const flags = [...Object.entries(unallocated).map(([p, n]) => this.t("acl_unallocated_flag", { name: p, amount: this.c.money(n) })), ...Object.entries(onAccount).map(([p, n]) => this.t("acl_on_account_flag", { name: p, amount: this.c.money(n) }))];
        const parties = [...new Set([...items.map((i) => i.party), ...Object.keys(L.risks)])];
        const riskForm = parties.length ? `<div class="acl-form">${this.select("aclRkParty", "rkparty", "acl_f_customer", parties.map((p) => [p, p]))}${this.select("aclRkLevel", "rklevel", "acl_col_risk", ACC_RISKS.map((r) => [r, this.t(`acl_risk_${r}`)]))}${this.select("aclRkStage", "rkstage", "acl_f_stage", ACC_STAGES.map((r) => [r, this.t(`acl_stage_${r}`)]))}${this.field("aclRkNote", "rknote", "acl_f_note", "text", "of_hint_reason")}</div><div class="acl-acts"><button class="secondary" data-act="of:acc:risk">${aclEsc(this.t("acl_save"))}</button></div>` : "";
        const e = L.ecl(asOf);
        const eclRows = e.buckets.map((b, i) => [aclEsc(this.t(["acl_age_current", "acl_age_1_30", "acl_age_31_60", "acl_age_61_90", "acl_age_over_90"][i])), m(b), this.inputCell(`ecl${i}`, `${e.rates[i] / 100}`), m(e.by_bucket[i])]);
        const adjRows = L.eclAdj.map((x) => `<li><span>${aclEsc(x.party)}</span><span class="of-num">${m(x.amount)}</span><span>${aclEsc(x.reason)}</span></li>`).join("");
        return `${this.head("acc_receivables")}${asOfField}
      <h2>${aclEsc(this.t("acl_ageing_customer"))}</h2>${ageing}
      <h2>${aclEsc(this.t("acl_open_invoices"))}</h2>${invRows.length ? this.flat(["acl_f_customer", "acl_f_invoice", "acl_col_open", "of_col_action", "acl_f_inv_date", "acl_f_due", "acl_col_days_late", "acl_col_disputed"], invRows, [2, 6, 7]) : `<p class="note">${aclEsc(this.t("acl_nobody_owes"))}</p>`}${form}
      ${disputes ? `<h2>${aclEsc(this.t("acl_disputes"))}</h2><ul class="rows">${disputes}</ul>` : ""}
      <h2>${aclEsc(this.t("acl_allocations"))}</h2><p class="note">${aclEsc(this.t("acl_allocation_rule"))}</p>${allocRows.length ? this.flat(["of_col_date", "acl_f_customer", "acl_f_ref", "of_col_amount", "acl_col_settled", "acl_col_unallocated"], allocRows, [3]) : `<p class="note">${aclEsc(this.t("acl_no_receipts"))}</p>`}
      ${flags.map((x) => noticeHtml(this.t, { level: "warning", text: x, how: this.t("acl_unallocated_how") })).join("")}
      <h2>${aclEsc(this.t("acl_risk_title"))}</h2>${riskForm}
      <h2>${aclEsc(this.t("acl_ecl"))}</h2><p class="note">${aclEsc(this.t("acl_ecl_how"))}</p>${this.flat(["acl_col_bucket", "acl_col_balance", "acl_col_rate", "acl_col_loss"], eclRows, [1, 3])}
      <div class="acl-acts"><button class="secondary" data-act="of:acc:eclrates">${aclEsc(this.t("acl_save_rates"))}</button></div>
      ${adjRows ? `<ul class="rows">${adjRows}</ul>` : ""}<div class="acl-form">${this.select("aclEaParty", "eaparty", "acl_f_customer", parties.map((p) => [p, p]))}${this.field("aclEaAmount", "eaamount", "acl_f_adjustment", "decimal", "of_hint_price")}${this.field("aclEaReason", "eareason", "acl_f_reason", "text", "of_hint_reason")}</div>
      <div class="acl-acts"><button class="secondary" data-act="of:acc:ecladj"${parties.length ? "" : ' disabled data-why="acl_why_customer"'}>${aclEsc(this.t("acl_add_adjustment"))}</button></div>
      <h3>${aclEsc(this.t("acl_ecl_overlay"))}</h3><p class="note">${aclEsc(this.t("acl_ecl_overlay_how"))}</p>
      ${L.eclOverlay ? `<p>${aclEsc(this.t("acl_ecl_overlay_now", { rate: `${L.eclOverlay.bp / 100}%`, why: L.eclOverlay.reason, source: L.eclOverlay.source }))}</p>` : ""}
      <div class="acl-form">${this.field("aclOvRate", "ovrate", "acl_f_overlay", "decimal", "of_hint_percent")}${this.field("aclOvReason", "ovreason", "acl_f_reason", "text", "of_hint_reason")}${this.field("aclOvSource", "ovsource", "acl_f_overlay_source", "text", "acl_hint_overlay_source")}</div>
      <div class="acl-acts"><button class="secondary" data-act="of:acc:ecloverlay">${aclEsc(this.t("acl_save"))}</button></div>
      ${this.table([["acl_ecl_matrix", e.matrix], ["acl_ecl_overlay", e.overlay], ["acl_ecl_adjustments", e.adjustments], ["acl_ecl_disputed", e.disputed], ["acl_ecl_total", e.total, true], ["acl_allowance_now_short", L.allowanceNow()]])}
      <div class="acl-acts"><button class="primary" data-act="of:acc:eclprepare"${e.total === L.allowanceNow() ? ' disabled data-why="acl_why_no_change"' : ""}>${aclEsc(this.t("acl_ecl_prepare", { amount: this.c.money(e.total) }))}</button></div>
      ${this.table([["acl_bs_recv_gross", e.gross], ["acl_bs_allowance", -L.allowanceNow()], ["acl_bs_recv_net", e.gross - L.allowanceNow(), true]])}${this.outRow("acc_receivables")}${this.trail(4)}`;
    }
    /** A small typing box inside a table (a rate per bucket). */
    inputCell(key, dflt) { const v = this.f[key] ?? dflt; return `<input class="acl-cell" inputmode="decimal" aria-label="${aclEsc(this.t("acl_col_rate"))}" value="${aclEsc(v)}" placeholder="${aclEsc(this.t("of_grid_eg", { x: this.t("of_hint_percent") }))}" data-in="of:acc:${key}">`; }
    /** A table that stays as rows wherever it fits (ageing, registers); on a narrow screen it scrolls inside its own box. */
    flat(head, rows, num = []) {
        return `<div class="acl-scroll" role="region" tabindex="0" aria-label="${aclEsc(this.t(head[0] ?? ""))}"><table class="of-table acl-flat"><thead><tr>${head.map((h, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${aclEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""}>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    // ---- a group of companies: each with its own books, consolidated only by approved journals in the group's own ledger -------
    /** The group: the parent (these books) and its subsidiaries with ownership, control date and acquisition records; trade and
     *  balances between them, unrealised profit, trial balances brought in, and the consolidation journals prepared and approved. */
    grp = { cos: [], trade: [], ic: [], urp: [], tbs: {}, prepared: null, approvedBy: null };
    cur = "main";
    grpLoaded = false;
    grpLoad() {
        if (this.grpLoaded)
            return;
        this.grpLoaded = true;
        try {
            const d = JSON.parse(this.c.keep?.get(`${ACC_KEEP}.group`) ?? "null");
            if (d && Array.isArray(d.cos))
                this.grp = { ...this.grp, ...d };
        }
        catch { /* a damaged copy is ignored: the group starts empty */ }
        if (!this.grp.cos.some((c) => c.parent))
            this.grp.cos.unshift({ id: "main", name: this.c.business?.() || this.t("acl_this_company"), parent: true, own_bp: 10000, control: "", acq: null });
    }
    grpSave() { this.c.keep?.set(`${ACC_KEEP}.group`, this.grp.cos.length > 1 || this.grp.trade.length || Object.keys(this.grp.tbs).length ? JSON.stringify(this.grp) : null); }
    booksOf(id) { return id === this.cur ? this.books : LiveBooks.restore(this.team, this.c.keep?.get(id === "main" ? ACC_KEEP : `${ACC_KEEP}.e.${id}`) ?? null); }
    /** The other companies of the group, for a charge between group companies (ts/src/glview.ts). */
    otherCompanies() { return this.grp.cos.filter((c) => c.id !== this.cur).map((c) => ({ id: c.id, name: c.name })); }
    /** Every company of the group, this one included (ts/src/grouppayview.ts). */
    groupCompanies() { this.grpLoad(); return this.grp.cos.map((c) => ({ id: c.id, name: c.name })); }
    /** Another company's books, and keeping them after a change written there. */
    companyBooks(id) { return this.booksOf(id); }
    keepCompany(id, b) { if (id === this.cur)
        return; this.c.keep?.set(id === "main" ? ACC_KEEP : `${ACC_KEEP}.e.${id}`, b.snapshot()); }
    /** Moves to another company's books: these are kept first, then the other company's open. */
    switchTo(id) {
        if (id === this.cur || !this.grp.cos.some((c) => c.id === id))
            return;
        this.persist();
        this.cur = id;
        this.books = LiveBooks.restore(this.team, this.c.keep?.get(id === "main" ? ACC_KEEP : `${ACC_KEEP}.e.${id}`) ?? null);
        this.sampleOn = false;
        this.note = null;
        if (id === "main")
            this.books.startIn(this.c.country?.() ?? "");
        this.tbRowsFor(id);
    }
    /** The trial balance table always shows the company that is open: its kept trial balance as rows, or empty rows to type. */
    tbRowsFor(id) {
        const tb = this.grp.tbs[id], ch = this.books.chart(), blank = { account: "", debit: "", credit: "" };
        delete this.grids["tb"];
        this.gWhy["tb"] = [];
        if (!tb)
            return;
        const g = this.tbGrid();
        g.rows = Object.keys(tb).sort().filter((a) => tb[a]).map((a) => {
            const acc = ch[a], dn = !!acc && (acc.type === "asset" || acc.type === "expense") !== !!acc.contra, v = tb[a], debit = dn ? v > 0 : v < 0;
            return { ...blank, account: a, [debit ? "debit" : "credit"]: aclMajor(Math.abs(v)) };
        });
        if (!g.rows.length)
            g.rows = [{ ...blank }];
    }
    coName = (id) => this.grp.cos.find((c) => c.id === id)?.name ?? id;
    /** The company switch shown at the top of every LynkAcc page once there is more than one company. */
    switcher() {
        if (this.grp.cos.length < 2)
            return "";
        return `<div class="pk-chips" role="group" aria-label="${aclEsc(this.t("acl_company"))}">${this.grp.cos.map((c) => `<button class="pk-chip" aria-pressed="${c.id === this.cur}" data-act="of:acc:co:${c.id}">${aclEsc(c.name)}</button>`).join("")}</div>`;
    }
    /** Each company's trial balance for the group: the one brought in for it, or its own books as at the day. */
    tbOf(id, asOf) { return this.grp.tbs[id] ?? this.booksOf(id).tb(asOf); }
    groupResult(asOf) {
        this.grpLoad();
        const ents = this.grp.cos.map((c) => ({ id: c.id, tb: this.tbOf(c.id, asOf), parent: c.parent, own_bp: c.own_bp, acq: c.acq }));
        const icOk = this.grp.ic.filter((x) => x.receivable - x.transit === x.payable);
        const res = consolidateGroup(BOOKS, ACL_CH, ents, this.grp.trade.map((t) => ({ seller: t.seller, buyer: t.buyer, amount: t.amount, income: "4060", cost: "5050" })), icOk.map((x) => ({ owed_by: x.owed_by, owed_to: x.owed_to, amount: x.payable })), icOk.filter((x) => x.transit).map((x) => ({ from: x.owed_by, to: x.owed_to, amount: x.transit, verified: x.verified })), this.grp.urp);
        const extra = this.grp.ic.filter((x) => x.receivable - x.transit !== x.payable).map((x) => ({ key: "ic_difference", entity: x.owed_to, amount: x.receivable - x.transit - x.payable }));
        const approved = !!this.grp.approvedBy && JSON.stringify(this.grp.prepared?.journals) === JSON.stringify(res.journals);
        return { ...res, exceptions: [...res.exceptions, ...extra], provisional: res.provisional || extra.length > 0 || !approved, approved, ents };
    }
    group() {
        this.grpLoad();
        const m = (n) => aclEsc(this.c.money(n)), asOf = this.asOf(), g = this.grp, pct = (bp) => `${bp / 100}%`;
        const coRows = g.cos.map((c) => [aclEsc(c.name), aclEsc(this.t(c.parent ? "acl_parent" : "acl_subsidiary")), c.parent ? "" : aclEsc(pct(c.own_bp)), aclEsc(c.control), c.parent ? "" : aclEsc(this.t(c.acq ? "acl_acq_kept" : "acl_acq_missing")),
            `${c.id === this.cur ? aclEsc(this.t("acl_open_now")) : `<button class="link" data-act="of:acc:co:${c.id}">${aclEsc(this.t("acl_open_books"))}</button>`}${c.parent ? "" : `<button class="link" data-act="of:acc:acqfor:${c.id}">${aclEsc(this.t("acl_acq_records"))}</button>`}`]);
        const sub = g.cos.find((c) => c.id === this.f["acqfor"] && !c.parent);
        const acqForm = sub ? `<h3>${aclEsc(this.t("acl_acq_for", { name: sub.name }))}</h3><p class="note">${aclEsc(this.t("acl_acq_how"))}</p><div class="acl-form">${this.field("aclAqCost", "aqcost", "acl_f_acq_cost", "decimal", "of_hint_price")}${this.field("aclAqCap", "aqcap", "acl_f_acq_capital", "decimal", "of_hint_price")}${this.field("aclAqRet", "aqret", "acl_f_acq_retained", "decimal", "of_hint_price")}${this.field("aclAqFva", "aqfva", "acl_f_acq_fva", "decimal", "of_hint_price")}
      ${this.select("aclAqNci", "aqnci", "acl_f_nci_method", ["proportionate", "fair_value"].map((x) => [x, this.t(`acl_nci_${x}`)]))}${this.f["aqnci"] === "fair_value" ? this.field("aclAqNciFv", "aqncifv", "acl_f_nci_fair", "decimal", "of_hint_price") : ""}</div><div class="acl-acts"><button class="primary" data-act="of:acc:acqsave">${aclEsc(this.t("acl_save"))}</button></div>` : "";
        const addCo = `<div class="acl-form">${this.field("aclCoName", "coname", "acl_f_company", "text", "acl_hint_company")}${this.field("aclCoOwn", "coown", "acl_f_ownership", "decimal", "of_hint_percent")}${this.field("aclCoCtl", "coctl", "acl_f_control_date", "numeric", "of_hint_date")}</div><div class="acl-acts"><button class="secondary" data-act="of:acc:coadd">${aclEsc(this.t("acl_add_company"))}</button></div>`;
        const choices = g.cos.map((c) => [c.id, c.name]);
        // trial balances: the one brought in for the company open now, checked with its totals and the exact difference
        const tbg = this.tbGrid(), tot = this.gridTotals(tbg), tbFor = g.tbs[this.cur];
        const tbIn = `<h2>${aclEsc(this.t("acl_tb_in", { name: this.coName(this.cur) }))}</h2><p class="note">${aclEsc(this.t("acl_tb_in_how"))}</p>${tbg.html(this.c.t, aclEsc, "of:acc:grid", this.gWhy["tb"] ?? [])}${this.totalsLine(tot)}
      <div class="acl-acts"><button class="primary" data-act="of:acc:tbsave">${aclEsc(this.t("acl_tb_keep"))}</button>${tbFor ? `<button class="secondary" data-act="of:acc:tbdrop">${aclEsc(this.t("acl_tb_drop"))}</button>` : ""}</div>${tbFor ? `<p class="note">${aclEsc(this.t("acl_tb_kept", { n: Object.keys(tbFor).length }))}</p>` : ""}`;
        const tradeG = this.gridX("gt", [{ key: "seller", label: "acl_f_seller", kind: "choice", options: choices }, { key: "buyer", label: "acl_f_buyer", kind: "choice", options: choices }, { key: "ref", label: "acl_f_ref", kind: "text", hint: "of_hint_invoice" }, { key: "amount", label: "acl_f_amount_plain", kind: "amount", hint: "of_hint_price" }], { seller: choices[0]?.[0] ?? "", buyer: choices[1]?.[0] ?? "" }, 1);
        const icG = this.gridX("gi", [{ key: "owed_to", label: "acl_f_owed_to", kind: "choice", options: choices }, { key: "owed_by", label: "acl_f_owed_by", kind: "choice", options: choices }, { key: "receivable", label: "acl_f_in_their_books", kind: "amount", hint: "of_hint_price" },
            { key: "payable", label: "acl_f_in_other_books", kind: "amount", hint: "of_hint_price" }, { key: "transit", label: "acl_f_in_transit", kind: "amount", hint: "of_hint_price" },
            { key: "reason", label: "acl_f_reason", kind: "choice", options: (BOOKS.group.intercompany_reasons ?? []).map((r) => [r, this.t(`acl_icr_${r}`)]) }, { key: "verified", label: "acl_f_evidence", kind: "choice", options: [["no", this.t("acl_evidence_no")], ["yes", this.t("acl_evidence_yes")]] }], { owed_to: choices[0]?.[0] ?? "", owed_by: choices[1]?.[0] ?? "", reason: "in_transit", verified: "no" }, 1);
        const urpG = this.gridX("gu", [{ key: "seller", label: "acl_f_seller", kind: "choice", options: choices }, { key: "holder", label: "acl_f_holder", kind: "choice", options: choices }, { key: "amount", label: "acl_f_unrealised", kind: "amount", hint: "of_hint_price" }], { seller: choices[1]?.[0] ?? "", holder: choices[0]?.[0] ?? "" }, 1);
        const kept = (rows, head, num) => rows.length ? this.grid(head, rows, num) : "";
        const icRows = g.ic.map((x) => [aclEsc(this.coName(x.owed_to)), aclEsc(this.coName(x.owed_by)), m(x.receivable), m(x.payable), x.transit ? m(x.transit) : "", aclEsc(this.t(`acl_icr_${x.reason}`)), x.receivable - x.transit === x.payable ? `${this.c.chip("confirmed")} ${m(x.payable)}` : `${this.c.chip("failed")} ${m(x.receivable - x.transit - x.payable)}`]);
        let res = null;
        if (g.cos.length > 1)
            res = this.groupResult(asOf);
        const exc = res ? res.exceptions.map((e) => noticeHtml(this.t, { level: "warning", text: this.t(`acl_gx_${e.key}`, { name: this.coName(e.entity), amount: this.c.money(Math.abs(e.amount ?? 0)), side: this.t(`acl_side_${e.side ?? "credits"}`) }), how: this.t(`acl_gx_${e.key}_how`) })).join("") : "";
        const jRows = res ? res.journals.map((j, i) => [String(i + 1), aclEsc(this.t(`acl_gj_${j.key}`)), aclEsc(j.sources.map((x) => this.coName(x)).join(" · ")), j.lines.map(([a, d, c]) => `<span class="acl-line">${aclEsc(`${a} ${this.acctName(a)}`)} <span class="of-num">${aclEsc(d ? this.t("acl_dr", { amount: this.c.money(d) }) : this.t("acl_cr", { amount: this.c.money(c) }))}</span></span>`).join("")]) : [];
        const accts = res ? [...new Set([...res.ents.flatMap((e) => Object.keys(e.tb)), ...Object.keys(res.adjust), ...Object.keys(res.tb)])].sort().filter((a) => res.ents.some((e) => e.tb[a]) || res.adjust[a] || res.tb[a]) : [];
        const sRows = res ? accts.map((a) => [aclEsc(`${a} ${this.acctName(a)}`), ...res.ents.map((e) => e.tb[a] ? m(e.tb[a]) : ""), res.adjust[a] ? m(res.adjust[a]) : "", res.tb[a] ? m(res.tb[a]) : ""]) : [];
        const st = res ? this.table([["of_profit", res.profit, true], ["acl_profit_owners", res.profit_owners], ["acl_profit_nci", res.profit_nci], ["acl_equity_owners", res.equity_owners, true], ["acl_nci_total", res.nci_total], ["acl_goodwill", res.goodwill]]) : "";
        const nciRows = res ? res.nci.map((n) => [aclEsc(this.coName(n.entity)), aclEsc(pct(n.nci_bp)), m(n.at_acquisition), m(n.since), m(n.profit), m(n.closing)]) : [];
        const prep = g.prepared ? `<p class="note">${this.c.chip(res?.approved ? "confirmed" : "queued")} ${aclEsc(this.t(res?.approved ? "acl_gj_approved" : "acl_gj_prepared", { who: this.nameOf(g.prepared.by), at: g.prepared.at }))}</p>` : "";
        return `${this.head("acc_group")}${this.switcher()}<p class="note">${aclEsc(this.t("acl_group_rule"))}</p>
      <h2>${aclEsc(this.t("acl_companies"))}</h2>${this.grid(["acl_f_company", "acl_col_role", "acl_f_ownership", "acl_f_control_date", "acl_acq_records", "of_col_action"], coRows)}${acqForm}${addCo}${tbIn}
      ${g.cos.length > 1 ? `<h2>${aclEsc(this.t("acl_ic_trade"))}</h2><p class="note">${aclEsc(this.t("acl_ic_trade_how"))}</p>${kept(g.trade.map((x) => [aclEsc(this.coName(x.seller)), aclEsc(this.coName(x.buyer)), aclEsc(x.ref), m(x.amount)]), ["acl_f_seller", "acl_f_buyer", "acl_f_ref", "of_col_amount"], [3])}${tradeG.html(this.c.t, aclEsc, "of:acc:grid", this.gWhy["gt"] ?? [])}<div class="acl-acts"><button class="secondary" data-act="of:acc:gsave:gt">${aclEsc(this.t("acl_save"))}</button></div>
      <h2>${aclEsc(this.t("acl_ic_rec"))}</h2><p class="note">${aclEsc(this.t("acl_ic_rec_how"))}</p>${kept(icRows, ["acl_f_owed_to", "acl_f_owed_by", "acl_f_in_their_books", "acl_f_in_other_books", "acl_f_in_transit", "acl_f_reason", "acl_col_eliminated"], [2, 3, 4])}${icG.html(this.c.t, aclEsc, "of:acc:grid", this.gWhy["gi"] ?? [])}<div class="acl-acts"><button class="secondary" data-act="of:acc:gsave:gi">${aclEsc(this.t("acl_save"))}</button></div>
      <h2>${aclEsc(this.t("acl_urp"))}</h2><p class="note">${aclEsc(this.t("acl_urp_how"))}</p>${kept(g.urp.map((x) => [aclEsc(this.coName(x.seller)), aclEsc(this.coName(x.holder)), m(x.amount)]), ["acl_f_seller", "acl_f_holder", "acl_f_unrealised"], [2])}${urpG.html(this.c.t, aclEsc, "of:acc:grid", this.gWhy["gu"] ?? [])}<div class="acl-acts"><button class="secondary" data-act="of:acc:gsave:gu">${aclEsc(this.t("acl_save"))}</button>${g.trade.length || g.ic.length || g.urp.length ? `<button class="secondary" data-act="of:acc:gclear">${aclEsc(this.t("acl_clear_lists"))}</button>` : ""}</div>
      <h2>${aclEsc(this.t("acl_consolidation"))}</h2><div class="acl-form">${this.field("aclAsOf", "asof", "acl_f_as_at", "numeric", "of_hint_date")}</div>
      <p class="note">${this.c.chip(res.provisional ? "queued" : "confirmed")} ${aclEsc(this.t(res.provisional ? "acl_provisional" : "acl_final", { date: asOf }))}</p>${exc}
      ${jRows.length ? this.grid(["of_col_record", "acl_col_journal_kind", "acl_col_sources", "acl_col_lines"], jRows) : ""}${prep}
      <div class="acl-acts"><button class="secondary" data-act="of:acc:gprepare"${jRows.length ? "" : ' disabled data-why="acl_why_nothing_due"'}>${aclEsc(this.t("acl_gj_prepare"))}</button>${g.prepared && !res.approved && g.prepared.by !== this.who ? `<button class="primary" data-act="of:acc:gapprove">${aclEsc(this.t("of_do_approve"))}</button>` : g.prepared && !res.approved ? `<span class="of-why">${aclEsc(this.t("acl_why_own"))}</span>` : ""}</div>
      <h2>${aclEsc(this.t("acl_group_statements"))}</h2>${st}${nciRows.length ? this.grid(["acl_f_company", "acl_col_nci_share", "acl_nci_at_acq", "acl_nci_since", "acl_nci_profit", "acl_nci_closing"], nciRows, [2, 3, 4, 5]) : ""}
      ${this.grid(["acl_f_account", ...res.ents.map((e) => this.coName(e.id)), "acl_col_adjustments", "acl_col_consolidated"].map((h) => h), sRows, res.ents.map((_, i) => i + 1).concat([res.ents.length + 1, res.ents.length + 2]))}
      ${this.outRow("acc_group")}` : `<p class="note">${aclEsc(this.t("acl_group_first"))}</p>`}${this.trail(4)}`;
    }
    tbGrid() {
        const ch = this.books.chart(), opts = Object.keys(ch).sort().map((k) => [k, `${k} ${this.acctName(k)}`]);
        return this.gridX("tb", [{ key: "account", label: "acl_f_account", kind: "choice", options: opts }, { key: "debit", label: "acl_f_debit", kind: "amount", hint: "of_hint_price" }, { key: "credit", label: "acl_f_credit", kind: "amount", hint: "of_hint_price" }], { account: "1020" }, 2);
    }
    /** Debit and credit totals of a typing table as it is typed or pasted, with the exact difference. */
    gridTotals(g) {
        let dr = 0, cr = 0;
        for (const r of g.rows) {
            dr += this.minor(r["debit"] || "0") ?? 0;
            cr += this.minor(r["credit"] || "0") ?? 0;
        }
        return { dr, cr };
    }
    totalsLine(t) {
        if (!t.dr && !t.cr)
            return "";
        const d = t.dr - t.cr;
        return `<p class="note acl-totals">${aclEsc(this.t("acl_totals", { dr: this.c.money(t.dr), cr: this.c.money(t.cr) }))} ${d ? `${this.c.chip("failed")} ${aclEsc(this.t(d > 0 ? "acl_debits_exceed" : "acl_credits_exceed", { amount: this.c.money(Math.abs(d)) }))}` : `${this.c.chip("confirmed")} ${aclEsc(this.t("acl_sides_agree"))}`}</p>`;
    }
    grpAct(k, v) {
        const g = this.grp, who = this.who;
        if (k === "co") {
            this.grpLoad();
            this.switchTo(v);
            return true;
        }
        if (k === "coadd") {
            this.grpLoad();
            const name = (this.f["coname"] ?? "").trim(), own = parseAmount(this.f["coown"] ?? "", 2), ctl = this.day(this.f["coctl"]);
            if (!name || g.cos.some((c) => c.name.toLowerCase() === name.toLowerCase()))
                this.note = { ok: false, text: this.t("acl_why_company") };
            else if (own === null || own <= 5000 || own > 10000)
                this.note = { ok: false, text: this.t("acl_why_ownership") };
            else if (ctl === "bad")
                this.note = { ok: false, text: this.t("acl_why_date") };
            else {
                g.cos.push({ id: `c${g.cos.length}${Date.now() % 100000}`, name, parent: false, own_bp: own, control: ctl, acq: null });
                this.f["coname"] = "";
                this.f["coown"] = "";
                this.f["coctl"] = "";
                this.note = { ok: true, text: this.t("acl_ok_kept") };
            }
            this.grpSave();
            return true;
        }
        if (k === "acqfor") {
            this.f["acqfor"] = this.f["acqfor"] === v ? "" : v;
            const c = g.cos.find((x) => x.id === v);
            if (c?.acq) {
                this.f["aqcost"] = aclMajor(c.acq.cost);
                this.f["aqcap"] = aclMajor(c.acq.equity["3000"] ?? 0);
                this.f["aqret"] = aclMajor(c.acq.equity["3100"] ?? 0);
                this.f["aqfva"] = aclMajor(c.acq.fva ?? 0);
                this.f["aqnci"] = c.acq.nci_method ?? "proportionate";
            }
            return true;
        }
        if (k === "acqsave") {
            const c = g.cos.find((x) => x.id === this.f["acqfor"]), n = (x) => this.minor(this.f[x] || "0");
            const cost = n("aqcost"), cap = n("aqcap"), ret = n("aqret"), fva = n("aqfva"), fair = n("aqncifv");
            if (!c || cost === null || cap === null || ret === null || fva === null || fair === null || cost <= 0) {
                this.note = { ok: false, text: this.t("acl_why_amount") };
                return true;
            }
            c.acq = { cost, equity: { "3000": cap, "3100": ret }, fva, nci_method: this.f["aqnci"] === "fair_value" ? "fair_value" : "proportionate", ...(this.f["aqnci"] === "fair_value" ? { nci_fair: fair } : {}) };
            this.f["acqfor"] = "";
            this.note = { ok: true, text: this.t("acl_ok_kept") };
            this.grpSave();
            return true;
        }
        if (k === "tbsave") {
            const grid = this.tbGrid(), tb = {}, ch = this.books.chart(), why = [];
            for (const r of grid.filled()) {
                const d = this.minor(r["debit"] || "0"), c = this.minor(r["credit"] || "0"), a = r["account"] ?? "";
                if (d === null || c === null || (d && c)) {
                    why.push("acl_why_amount");
                    continue;
                }
                if (!ch[a]) {
                    why.push("acl_why_account");
                    continue;
                }
                const acc = ch[a], dn = (acc.type === "asset" || acc.type === "expense") !== !!acc.contra, base = this.books.own.find((o) => o.code === a)?.parent ?? a;
                tb[base] = (tb[base] ?? 0) + (dn ? d - c : c - d);
                why.push(null);
            }
            this.gWhy["tb"] = why;
            if (why.some(Boolean)) {
                this.note = { ok: false, text: this.t(why.find(Boolean)) };
                return true;
            }
            g.tbs[this.cur] = tb;
            const s = tbSides(ACL_CH, tb);
            this.note = s.difference ? { ok: false, warn: true, how: this.t("acl_gx_unbalanced_how"), text: this.t("acl_tb_kept_off", { side: this.t(s.difference > 0 ? "acl_side_debits" : "acl_side_credits"), amount: this.c.money(Math.abs(s.difference)) }) } : { ok: true, text: this.t("acl_tb_kept_ok") };
            this.grpSave();
            return true;
        }
        if (k === "tbdrop") {
            delete g.tbs[this.cur];
            this.grpSave();
            this.note = null;
            return true;
        }
        if (k === "gsave") {
            const grid = this.grids[v];
            if (!grid)
                return true;
            const why = [], keep = [];
            for (const r of grid.filled()) {
                const amt = (x) => this.minor(r[x] || "0");
                let bad = null;
                if (v === "gt") {
                    const a = amt("amount");
                    bad = !a || a < 0 ? "acl_why_amount" : r["seller"] === r["buyer"] ? "acl_why_same_company" : null;
                    if (!bad)
                        g.trade.push({ seller: r["seller"], buyer: r["buyer"], ref: (r["ref"] ?? "").trim(), amount: a });
                }
                else if (v === "gi") {
                    const a = amt("receivable"), b = amt("payable"), t = amt("transit");
                    bad = a === null || b === null || t === null || a < 0 || b < 0 || t < 0 ? "acl_why_amount" : r["owed_to"] === r["owed_by"] ? "acl_why_same_company" : null;
                    if (!bad)
                        g.ic.push({ owed_to: r["owed_to"], owed_by: r["owed_by"], receivable: a, payable: b, transit: t, reason: r["reason"] || "in_transit", verified: r["verified"] === "yes" });
                }
                else {
                    const a = amt("amount");
                    bad = !a || a < 0 ? "acl_why_amount" : r["seller"] === r["holder"] ? "acl_why_same_company" : null;
                    if (!bad)
                        g.urp.push({ seller: r["seller"], holder: r["holder"], amount: a });
                }
                if (bad) {
                    keep.push(r);
                    why.push(bad);
                }
            }
            grid.rows = keep;
            this.gWhy[v] = why;
            this.note = why.length ? { ok: false, text: this.t(why[0]) } : { ok: true, text: this.t("acl_ok_kept") };
            g.prepared = null;
            g.approvedBy = null;
            this.grpSave();
            return true;
        }
        if (k === "gclear") {
            g.trade = [];
            g.ic = [];
            g.urp = [];
            g.prepared = null;
            g.approvedBy = null;
            this.grpSave();
            this.note = null;
            return true;
        }
        if (k === "gprepare") {
            const r = this.groupResult(this.asOf());
            g.prepared = { by: who, at: this.books.now(), journals: r.journals };
            g.approvedBy = null;
            this.grpSave();
            this.note = { ok: true, text: this.t("acl_ok_waits") };
            return true;
        }
        if (k === "gapprove") {
            if (!g.prepared || g.prepared.by === who) {
                this.note = { ok: false, text: this.t("acl_why_own") };
                return true;
            }
            g.approvedBy = who;
            this.grpSave();
            this.note = { ok: true, text: this.t("acl_ok_approved") };
            return true;
        }
        return false;
    }
    /** A press on an of:acc: control; returns true when it was one. */
    act(a) {
        if (!a.startsWith("of:acc:"))
            return false;
        const [, , k = "", v = "", w = ""] = a.split(":"), L = this.books, who = this.who, today = this.c.today;
        L.actor = who;
        try {
            this.actOn(k, v, w, a, L, who, today);
        }
        finally {
            this.books.actor = who;
            this.persist();
        }
        return true;
    }
    actOn(k, v, w, a, L, who, today) {
        if (this.grpAct(k, v))
            return;
        if (k === "sample") {
            this.books = sampleBooks(this.team, this.c.taxBp());
            this.sampleOn = true;
            this.note = null;
        }
        else if (k === "fresh") {
            this.books = new LiveBooks(this.team);
            this.books.startIn(this.c.country?.() ?? "");
            this.sampleOn = false;
            this.note = null;
        }
        else if (k === "kind") {
            this.kind = ACC_KINDS.includes(v) ? v : "sale";
            this.note = null;
        }
        else if (k === "go")
            this.jump = v;
        else if (k === "new") {
            this.kind = ACC_KINDS.includes(v) ? v : "sale";
            this.note = null;
            this.jump = "acc_record";
        }
        else if (k === "grid") {
            const g = this.grids[v] ?? (v === "bl" ? this.gridOf("bl") : v === "na" ? this.gridOf("na") : this.gridOf("jl")), n = g.act(a.split(":").slice(3).join(":"));
            if (n > 0)
                this.note = { ok: true, text: this.t("of_grid_added", { n }) };
        }
        else if (k === "out") {
            const kind = w;
            if (OUTPUT_KINDS.includes(kind)) {
                deliverOutput(this.docFor(v), kind);
                this.note = kind === "pdf" ? { ok: true, text: this.t("of_out_pdf_how") } : null;
            }
        }
        else if (k === "banklines")
            this.saveBankLines();
        else if (k === "sendopen") {
            this.sendFor = this.sendFor === v ? "" : v;
            this.note = null;
            if (!this.f["sendfile"])
                this.f["sendfile"] = "pdf";
        }
        else if (k === "sendway") {
            this.sendWay = v === "chat" ? "chat" : "email";
        }
        else if (k === "send") {
            const card = "statement", to = this.sendWay === "email" ? this.f["sendto"] ?? "" : this.f["sendcustomer"] ?? "";
            const why = this.sends.ask({ page: v, file: this.f["sendfile"] || "pdf", way: this.sendWay, to, card, online: this.c.online?.() ?? true });
            this.note = why ? { ok: false, text: this.t(why) } : { ok: true, text: this.t(this.c.online?.() ?? true ? "of_send_sent" : "of_send_queued") };
            if (!why) {
                this.sendFor = "";
                this.f["sendto"] = "";
            }
        }
        else if (k === "save")
            this.save();
        else if (k === "recv") {
            this.recvAct = v === "dispute" ? "dispute" : "credit";
            this.recvFor = decodeURIComponent(w);
            this.note = null;
            for (const x of ["rvamount", "rvreason", "rvnote"])
                this.f[x] = "";
            this.f["rvtax"] ??= this.f["tax"] ?? "0";
        }
        else if (k === "recvclose") {
            this.recvFor = "";
            this.note = null;
        }
        else if (k === "recvsave") {
            const it = L.openItems("customers").items.find((x) => x.item === this.recvFor), n = this.minor(this.f["rvamount"]);
            if (!it || n === null)
                this.note = { ok: false, text: this.t(it ? "acl_why_amount" : "acl_why_state") };
            else if (this.recvAct === "credit") {
                const bp = parseAmount((this.f["rvtax"] ?? "").trim() || "0", 2);
                this.said(bp === null ? { ok: false, why: "acl_why_amount", id: null } : L.creditNote({ date: this.asOf(), customer: it.party, invoice: it.item, net: n, taxBp: bp, reason: this.f["rvreason"] ?? "", ref: this.f["rvnote"] ?? "", by: who }), "acl_ok_saved");
            }
            else
                this.said(L.dispute({ customer: it.party, invoice: it.item, amount: n, reason: this.f["rvreason"] ?? "", note: this.f["rvnote"] ?? "", by: who }), "acl_ok_kept");
            if (this.note?.ok)
                this.recvFor = "";
        }
        else if (k === "resolve")
            this.said(L.resolveDispute(v, "resolved", who), "acl_ok_kept");
        else if (k === "risk")
            this.said(L.setRisk(this.f["rkparty"] || L.openItems("customers").items[0]?.party || "", { level: this.f["rklevel"] || ACC_RISKS[0], stage: this.f["rkstage"] || ACC_STAGES[0], note: this.f["rknote"] ?? "", by: who }), "acl_ok_kept");
        else if (k === "eclrates") {
            const rates = L.eclRatesBp.map((d, i) => { const x = this.f[`ecl${i}`]; if (x === undefined)
                return d; const n = parseAmount(x, 2); return n === null || n < 0 || n > 10000 ? -1 : n; });
            if (rates.some((x) => x < 0))
                this.note = { ok: false, text: this.t("acl_why_rate") };
            else {
                L.eclRatesBp = rates;
                this.note = { ok: true, text: this.t("acl_ok_kept") };
            }
        }
        else if (k === "ecloverlay") {
            const raw = (this.f["ovrate"] ?? "").trim(), neg = raw.startsWith("-"), bp = parseAmount(neg ? raw.slice(1) : raw, 2);
            this.said(bp === null ? { ok: false, why: "acl_why_amount", id: null } : L.setEclOverlay({ bp: neg ? -bp : bp, reason: this.f["ovreason"] ?? "", source: this.f["ovsource"] ?? "", by: who }), "acl_ok_saved");
            if (this.note?.ok) {
                this.f["ovrate"] = "";
                this.f["ovreason"] = "";
                this.f["ovsource"] = "";
            }
        }
        else if (k === "ecladj") {
            const n = this.minor(this.f["eaamount"]);
            this.said(n === null ? { ok: false, why: "acl_why_amount", id: null } : L.addEclAdj({ party: this.f["eaparty"] || L.openItems("customers").items[0]?.party || "", amount: n, reason: this.f["eareason"] ?? "", by: who }), "acl_ok_saved");
            if (this.note?.ok) {
                this.f["eaamount"] = "";
                this.f["eareason"] = "";
            }
        }
        else if (k === "eclprepare")
            this.said(L.prepareAdjustment("allowance", { date: this.asOf(), amount: L.ecl(this.asOf()).total, by: who }), "acl_ok_waits");
        else if (k === "asset") {
            this.assetAct = v;
            this.assetFor = w;
            this.note = null;
            this.f["adate"] ||= this.range()[1];
            if (v === "condition") {
                const a = L.assets.find((x) => x.id === w);
                this.f["cond"] = a?.condition ?? "in_use";
                this.f["anote"] = a?.notes ?? "";
            }
        }
        else if (k === "assetclose") {
            this.assetFor = "";
            this.assetAct = "";
            this.note = null;
        }
        else if (k === "assetok")
            this.assetOk();
        else if (k === "assetsin")
            this.saveAssetsIn();
        else if (k === "depnow") {
            const d = this.day(this.f["depto"]) || this.range()[1];
            this.said(L.prepareAdjustment("depreciation", { date: d, amount: 0, by: who }), "acl_ok_waits");
        }
        else if (k === "fileuse")
            this.useFile();
        else if (k === "filedrop") {
            this.file = null;
            this.note = null;
        }
        else if (k === "monthfirst")
            this.monthFirst = !this.monthFirst;
        else if (k === "approvebill") {
            const A = this.ap();
            this.said(A?.metaOf(v) ? A.approveBill(v, who) : L.approveBill(v, who), "acl_ok_approved");
        }
        else if (k === "releasebill")
            this.said(L.releaseBill(v, who), "acl_ok_released");
        else if (k === "holdopen") {
            this.holdFor = this.holdFor === v ? "" : v;
            this.note = null;
        }
        else if (k === "holdbill") {
            const r = L.holdBill(v, w, this.f["holdreason"] || "other", this.f["holdnote"] ?? "", who);
            this.said(r, "acl_ok_held");
            if (r.ok) {
                this.holdFor = "";
                this.f["holdnote"] = "";
            }
        }
        else if (k === "billview")
            this.billView = v === "held" || v === "all" ? v : "open";
        else if (k === "runpropose")
            this.said(L.proposeRun(this.f["rundue"] || today, who), "acl_ok_run");
        else if (k === "runok")
            this.said(L.approveRun(v, who), "acl_ok_approved");
        else if (k === "runpaid")
            this.said(L.runPaid(v, { date: today, by: who }), "acl_ok_paid");
        else if (k === "addsupplier") {
            const t = Number.parseInt(this.f["supterms"] ?? "", 10);
            this.said(L.addSupplier(this.f["supname"] ?? "", Number.isNaN(t) ? L.standardTerms : t), "acl_ok_kept");
            if (this.note?.ok) {
                this.f["supname"] = "";
                this.f["supterms"] = "";
            }
        }
        else if (k === "tolerance") {
            const n = parseAmount(this.f["tolerance"] ?? "", 2);
            if (this.team.find((p) => p.id === who)?.role !== "owner")
                this.note = { ok: false, text: this.t("acl_why_owner_only") };
            else if (n === null || n < 0 || n > 10000)
                this.note = { ok: false, text: this.t("acl_why_amount") };
            else {
                L.toleranceBp = n;
                this.note = { ok: true, text: this.t("acl_ok_kept") };
            }
        }
        else if (k === "saveorders" || k === "savereceived")
            this.saveStock(k === "saveorders");
        else if (k === "paybill")
            this.said(L.payBill(v, { date: today, way: "bank", by: who }), "acl_ok_paid");
        else if (k === "approveclaim")
            this.said(L.approveClaim(v, who), "acl_ok_approved");
        else if (k === "repay")
            this.said(L.repayClaim(v, { date: today, way: "bank", by: who }), "acl_ok_paid");
        else if (k === "approve")
            this.said(L.approvePending(v, who), "acl_ok_approved");
        else if (k === "reject")
            this.said(L.rejectPending(v, who), "acl_ok_rejected");
        else if (k === "reverse")
            this.said(L.prepareReversal(v, { date: today, by: who }), "acl_ok_waits");
        else if (k === "match" || k === "matchkeep")
            this.said(L.confirmMatch(v, w, k === "matchkeep"), k === "matchkeep" ? "acl_ok_matched_kept" : "acl_ok_matched");
        else if (k === "group") {
            const g = L.suggestions().groups[Number(v)];
            this.said(g ? L.matchGroup(g.lines, g.items) : { ok: false, why: "acl_why_state", id: null }, "acl_ok_matched");
        }
        else if (k === "pickl" || k === "picke") {
            const set = k === "pickl" ? this.pickL : this.pickE;
            if (set.has(v))
                set.delete(v);
            else
                set.add(v);
            this.note = null;
        }
        else if (k === "matchpicked") {
            this.said(L.matchGroup([...this.pickL], [...this.pickE]), "acl_ok_matched");
            if (this.note?.ok) {
                this.pickL.clear();
                this.pickE.clear();
            }
        }
        else if (k === "unmatch")
            this.said(L.unmatch(v), "acl_ok_unmatched");
        else if (k === "frombank") {
            const line = L.bank.find((l) => l.id === v);
            this.said(L.recordFromBank(v, { account: this.f[`ba_${v}`] ?? ((line?.amount ?? 0) < 0 ? "6110" : "4510"), by: who, party: this.f[`bp_${v}`] ?? "" }), L.recordDirect ? "acl_ok_saved" : "acl_ok_waits");
        }
        else if (k === "returned") {
            const rec = this.f[`rt_${v}`] || L.returnable(v)[0]?.id || "";
            this.said(L.returnedCheque(v, { receipt: rec, by: who }), L.recordDirect ? "acl_ok_returned" : "acl_ok_waits");
        }
        else if (k === "bankagain") {
            let n = 0;
            for (const r of this.keptAgain)
                if (this.lineFromRow(r, true).ok)
                    n++;
            this.keptAgain = [];
            this.note = { ok: true, text: this.t("acl_lines_saved", { n }) };
        }
        else if (k === "windows") {
            const max = BOOKS.bank.window_max_days;
            let bad = false;
            for (const kind of ACC_BANK_KINDS) {
                const n = Number.parseInt(this.f[`win_${kind}`] ?? "", 10);
                if (Number.isInteger(n) && n >= 0 && n <= max)
                    L.windows[kind] = n;
                else
                    bad = true;
            }
            this.note = bad ? { ok: false, text: this.t("acl_why_window", { max }) } : { ok: true, text: this.t("acl_ok_kept") };
        }
        else if (k === "direct") {
            if (this.team.find((p) => p.id === who)?.role === "owner") {
                L.recordDirect = !L.recordDirect;
                this.note = null;
            }
            else
                this.note = { ok: false, text: this.t("acl_why_owner_only") };
        }
        else if (k === "unlink") {
            L.links.splice(Number(v), 1);
            this.note = null;
        }
        else if (k === "choose") {
            if (this.chosen.has(v))
                this.chosen.delete(v);
            else
                this.chosen.add(v);
        }
        else if (k === "chooseall") {
            const others = L.pending.filter((p) => p.by !== who).map((p) => p.id);
            if (others.every((id) => this.chosen.has(id)))
                this.chosen.clear();
            else
                others.forEach((id) => this.chosen.add(id));
        }
        else if (k === "approvechosen") {
            const res = L.approveMany([...this.chosen], who);
            this.chosen.clear();
            this.note = res.refused.length ? { ok: false, text: `${this.t("acl_approved_n", { n: res.done })} ${this.t("acl_refused_n", { n: res.refused.length })} ${this.t(res.refused[0].why)}` } : { ok: true, text: this.t("acl_approved_n", { n: res.done }) };
        }
        else if (k === "recsave") {
            const o = this.recInput();
            this.said(L.prepareRec({ from: o.from, to: o.to, opening: o.opening, closing: o.closing, by: who }), "acl_ok_rec_waits");
        }
        else if (k === "recok") {
            this.said(L.approveRec(v, who), "acl_ok_approved");
            if (this.note?.ok) {
                for (const x of ["recto", "recopen", "recclose"])
                    this.f[x] = "";
                const nx = L.nextRec();
                this.f["recfrom"] = nx?.from ?? "";
                this.f["recopen"] = nx ? aclMajorD(nx.opening, this.bankDec()) : "";
            }
        } // the next period starts where the approved one ended
        else if (k === "recno")
            this.said(L.rejectRec(v, who), "acl_ok_rejected");
        else if (k === "usecredit")
            this.said(L.applyCredit(decodeURIComponent(v), { date: today, by: who }), "acl_ok_saved");
        else if (k === "bankline") {
            const n = this.bankMinor(this.f["bamount"]);
            this.said(n === null ? { ok: false, why: "acl_why_amount", id: null } : L.addBankLine({ date: this.f["bdate"] || today, amount: n, ref: this.f["bref"] ?? "" }), "acl_ok_saved");
            if (this.note?.ok) {
                this.f["bamount"] = "";
                this.f["bref"] = "";
            }
        }
        else if (k === "adj") {
            this.adj = ACC_ADJ.includes(v) ? v : "accrual";
            this.note = null;
        }
        else if (k === "adjnow")
            this.said(L.prepareAdjustment(v, { date: today, amount: 0, by: who }), "acl_ok_waits");
        else if (k === "prepareadj") {
            const n = this.adj === "depreciation" ? 0 : this.minor(this.f["amount"]);
            this.said(n === null ? { ok: false, why: "acl_why_amount", id: null } : L.prepareAdjustment(this.adj, { date: this.f["date"] || today, amount: n, account: this.f["account"], customer: this.f["customer"], by: who }), "acl_ok_waits");
            if (this.note?.ok)
                this.f["amount"] = "";
        }
        else if (k === "buyasset")
            this.buyAsset();
        else if (k === "dispose") {
            this.f["dispose"] = v;
            this.note = null;
        }
        else if (k === "disposeok") {
            const p = this.minor(this.f["proceeds"] || "0");
            this.said(p === null ? { ok: false, why: "acl_why_amount", id: null } : L.prepareDisposal(this.f["dispose"] ?? "", { date: this.f["date"] || today, proceeds: p, way: (this.f["way"] ?? "bank"), by: who }), "acl_ok_waits");
            if (this.note?.ok)
                this.f["dispose"] = "";
        }
        else if (k === "yearend")
            this.said(L.prepareAdjustment("year_end", { date: this.f["yearend"] || today, amount: 0, by: who }), "acl_ok_waits");
        else if (k === "closed")
            this.closed = this.closed.includes(v) ? this.closed.filter((x) => x !== v) : [...this.closed, v];
        else if (k === "lock")
            this.said(L.prepareLock(this.f["lock"] ?? "", who), "acl_ok_waits");
        else if (k === "ledgerof") {
            const e = L.entries.find((x) => x.id === v);
            if (e)
                this.ledgerOf = e.lines[0][0];
        }
        else if (k === "assign") {
            const r = L.assign({ what: this.workF["what"] ?? "", to: this.workF["to"] || this.team[this.team.length - 1].id, due: this.workF["due"] ?? "", by: who });
            this.said(r, "acl_ok_assigned");
            if (r.ok)
                this.workF = {};
        }
        else if (k === "work")
            this.said(L.moveWork(v, w, who), "acl_ok_kept");
    }
    /** A page this view asks the host to open next (a New button opens Record with its kind chosen); read once with takeJump. */
    jump = null;
    takeJump() { const j = this.jump; this.jump = null; return j; }
    /** Every typed or pasted statement line at once; lines with a problem stay in the table with their reason. */
    /** One statement line from a table row; dates and amounts are read in the common bank layouts (Dec 03 2026, 03/12/2026,
     *  $15,000, (8,500) for money out). */
    lineFromRow(r, again = false) {
        const date = readStatementDate(r["date"] ?? "", this.c.today), n = readStatementAmount(r["amount"] ?? "", this.bankDec());
        if (!date)
            return { ok: false, why: "acl_why_date", id: null };
        if (n === null)
            return { ok: false, why: "acl_why_amount", id: null };
        return this.books.addBankLine({ date, amount: n, ref: r["ref"] ?? "", desc: r["desc"] ?? "", kind: r["kind"] ?? "other", again });
    }
    saveBankLines() {
        const g = this.gridOf("bl"), keep = [], why = [];
        let saved = 0;
        this.keptAgain = [];
        for (const r of g.filled()) {
            const res = this.lineFromRow(r);
            if (res.ok)
                saved++;
            else if (res.why === "acl_why_duplicate_line") {
                this.keptAgain.push(r);
            }
            else {
                keep.push(r);
                why.push(res.why);
            }
        }
        g.rows = keep.length ? keep : [{ date: "", amount: "", kind: "transfer", ref: "", desc: "" }];
        this.blWhy = why;
        const first = why.find(Boolean);
        const dup = this.t("acl_why_duplicate_lines", { n: this.keptAgain.length });
        this.note = first ? { ok: false, text: this.t(first) } : this.keptAgain.length ? { ok: false, warn: true, text: saved ? `${this.t("acl_lines_saved", { n: saved })} ${dup}` : dup } : { ok: true, text: this.t("acl_lines_saved", { n: saved }) };
    }
    buyAsset() {
        const f = this.f, cost = this.minor(f["amount"]), residual = this.minor(f["residual"] || "0"), years = Number.parseInt(f["years"] ?? "", 10), rate = f["method"] === "reducing_balance" ? parseAmount(f["rate"] ?? "", 2) : 0;
        const date = this.day(f["date"]) || this.c.today, use = this.day(f["ause"]);
        const r = cost === null || residual === null || rate === null ? { ok: false, why: "acl_why_amount", id: null } : this.books.buyAsset({ date, code: f["acode"] ?? "", name: f["name"] ?? "", category: f["acat"] ?? "", location: f["aloc"] ?? "", ...(use ? { useFrom: use } : {}),
            supplier: f["asup"] ?? "", invoice: f["ainv"] ?? "", cost, residual, years: Number.isNaN(years) ? 0 : years, method: f["method"] || "straight_line", rateBp: rate, way: (f["way"] ?? "bank"), taxBp: 0, by: this.who });
        this.said(r, "acl_ok_saved");
        if (r.ok) {
            for (const k of ["acode", "name", "amount", "years", "rate", "ainv", "ause"])
                f[k] = "";
            f["residual"] = "0";
        }
    }
    /** Every typed or pasted new account at once; a row with a problem stays in the table with its reason beside it. */
    saveAccounts() {
        const g = this.gridOf("na"), keep = [], why = [];
        let added = 0;
        for (const r of g.filled()) {
            const res = this.books.addAccount(r["name"] ?? "", r["parent"] ?? "");
            if (res.ok)
                added++;
            else {
                keep.push(r);
                why.push(res.why);
            }
        }
        g.rows = keep.length ? keep : [{ name: "", parent: "6000" }, { name: "", parent: "6000" }];
        this.naWhy = why;
        this.note = why.length ? { ok: false, text: this.t(why[0] ?? "acl_why_name") } : added ? { ok: true, text: added === 1 ? this.t("acl_ok_account") : this.t("acl_accounts_added", { n: added }) } : { ok: false, text: this.t("acl_why_name") };
    }
    save() {
        if (this.kind === "account") {
            this.saveAccounts();
            return;
        }
        if (this.kind === "sale") {
            this.saveSales();
            return;
        }
        if (this.kind === "received") {
            this.saveReceipts();
            return;
        }
        const L = this.books, f = this.f, by = this.who, n = this.minor(f["amount"]), bp = this.taxBp(), way = (f["way"] ?? "cash");
        const money = (x) => x !== null && x > 0;
        let r;
        switch (this.kind) {
            case "expense":
                r = !money(n) || bp < 0 ? { ok: false, why: "acl_why_amount", id: null } : L.expense({ date: f["date"] ?? "", account: f["account"] ?? "", net: n, taxBp: bp, way, ref: f["ref"] ?? "", by });
                break;
            case "bill": {
                const rows = this.billGrid().filled(), lines = rows.map((x) => ({ item: x["item"] ?? "", po: x["po"] ?? "", qty: this.qty(x["qty"]) ?? -1, price: this.minor(x["price"]) ?? -1, account: x["account"] ?? f["account"] ?? "6000" }));
                const terms = (f["terms"] ?? "").trim() ? Number.parseInt(f["terms"], 10) : undefined;
                r = (!rows.length && !money(n)) || bp < 0 || (terms !== undefined && Number.isNaN(terms)) ? { ok: false, why: "acl_why_amount", id: null }
                    : this.ap() ? this.ap().enterBill({ date: f["date"] ?? "", ...(f["due"] ? { due: f["due"] } : {}), supplier: f["supplier"] ?? "", number: f["number"] ?? "", account: f["account"] ?? "", ...(money(n) ? { net: n } : {}), taxBp: bp, ...(rows.length ? { lines } : {}), retentionBp: (f["retention"] ?? "").trim() ? parseAmount(f["retention"], 2) ?? -1 : 0 }, by)
                        : L.enterBill({ date: f["date"] ?? "", ...(f["due"] ? { due: f["due"] } : {}), supplier: f["supplier"] ?? "", number: f["number"] ?? "", account: f["account"] ?? "", ...(money(n) ? { net: n } : {}), taxBp: bp, by, lines, ...(terms !== undefined ? { terms } : {}) });
                if (r.ok)
                    this.billGrid().reset(1);
                break;
            }
            case "claim":
                r = !money(n) ? { ok: false, why: "acl_why_amount", id: null } : L.claim({ date: f["date"] ?? "", account: f["account"] ?? "", amount: n, what: f["what"] ?? "", by });
                break;
            case "owner_in":
                r = !money(n) ? { ok: false, why: "acl_why_amount", id: null } : L.ownerIn({ date: f["date"] ?? "", amount: n, way, by });
                break;
            case "drawings":
                r = !money(n) ? { ok: false, why: "acl_why_amount", id: null } : L.drawings({ date: f["date"] ?? "", amount: n, way, by });
                break;
            case "payout": {
                const fee = this.minor(f["fee"] || "0");
                r = !money(n) || fee === null ? { ok: false, why: "acl_why_amount", id: null } : L.payout({ date: f["date"] ?? "", amount: n, fee, by });
                break;
            }
            default: {
                this.jlWhy = this.jlProblems();
                if (this.jlWhy.some(Boolean)) {
                    r = { ok: false, why: this.jlWhy.find(Boolean) ?? "acl_why_amount", id: null };
                    break;
                }
                // One table may hold several journals: rows with the same journal number make one journal, each checked on its own.
                const groups = new Map();
                this.jl.rows.forEach((l, i) => {
                    const d = this.minor(l["debit"] || "0") ?? 0, c = this.minor(l["credit"] || "0") ?? 0;
                    if (!d && !c)
                        return;
                    const key = this.kind === "journal" ? (l["jno"] ?? "").trim() || "1" : "1", g = groups.get(key) ?? { lines: [], parties: [], rows: [], date: "" };
                    if (!g.date && (l["date"] ?? "").trim())
                        g.date = readStatementDate(l["date"] ?? "", this.c.today) ?? (l["date"] ?? "").trim();
                    g.lines.push([l["account"] ?? "", d, c]);
                    g.parties.push((l["party"] ?? "").trim());
                    g.rows.push(i);
                    groups.set(key, g);
                });
                if (!groups.size) {
                    r = { ok: false, why: "acl_why_two_lines", id: null };
                    break;
                }
                if (this.kind === "opening") {
                    const g = [...groups.values()][0], day = (x) => (x ?? "").trim() ? readStatementDate(x, this.c.today) ?? "bad" : "";
                    const invoices = g.rows.map((i) => { const l = this.jl.rows[i]; return (l["invno"] ?? "").trim() ? { no: l["invno"].trim(), date: day(l["invdate"] ?? ""), due: day(l["invdue"] ?? "") } : null; });
                    r = L.prepareOpening({ date: f["date"] ?? "", lines: g.lines, by, parties: g.parties, invoices });
                    break;
                }
                let made = 0;
                const keep = new Set(), why = this.jl.rows.map(() => null);
                let first = null;
                for (const [no, g] of groups) {
                    const one = L.sendJournal({ date: g.date || (f["date"] ?? ""), lines: g.lines, ref: [f["ref"] ?? "", groups.size > 1 ? no : ""].filter(Boolean).join(" "), by, parties: g.parties });
                    if (one.ok)
                        made++;
                    else {
                        first = first ?? one.why;
                        g.rows.forEach((i) => { keep.add(i); why[i] = one.why; });
                    }
                }
                const rows = this.jl.rows.filter((_, i) => keep.has(i));
                this.jlWhy = why.filter((_, i) => keep.has(i));
                this.jl.rows = rows;
                r = first ? { ok: false, why: first, id: null } : { ok: true, why: null, id: String(made) };
                if (made > 1 && !first) {
                    this.said(r, "acl_ok_waits");
                    this.note = { ok: true, text: this.t("acl_journals_waiting", { n: made }) };
                    this.clearForm();
                    return;
                }
                if (made && first) {
                    this.note = { ok: false, text: `${this.t("acl_journals_waiting", { n: made })} ${this.t(first)}` };
                    return;
                }
            }
        }
        const waits = ["bill", "claim", "journal", "opening"].includes(this.kind);
        this.said(r, waits ? "acl_ok_waits" : "acl_ok_saved");
        if (r.ok) {
            const keep = { date: f["date"] ?? this.c.today, due: f["due"] ?? "", terms: f["terms"] ?? "", way: f["way"] ?? "cash", account: f["account"] ?? "6000", tax: f["tax"] ?? "0" }; /* the dates and terms in use stay for the next one */
            this.clearForm();
            Object.assign(this.f, keep);
            if (this.kind === "journal" || this.kind === "opening") {
                this.jl.rows = [];
                this.jlWhy = [];
            }
        }
    }
    /** Typing in a LynkAcc field; returns true when it was one. */
    input(key, value) {
        if (!key.startsWith("of:acc:"))
            return false;
        const rest = key.slice(7);
        if (rest === "who") {
            this.who = this.team.some((p) => p.id === value) ? value : this.who;
            this.note = null;
            return true;
        }
        if (rest === "ledgerof") {
            this.ledgerOf = value;
            return true;
        }
        if (rest === "from") {
            this.from = value;
            this.f["from"] = value;
            return true;
        }
        if (rest === "to") {
            this.to = value;
            this.f["to"] = value;
            return true;
        }
        if (rest === "trailfind") {
            this.trailFind = value;
            return true;
        }
        if (rest === "docfor") {
            this.docFor_ = value;
            return true;
        }
        if (rest.startsWith("work_")) {
            this.workF[rest.slice(5)] = value;
            return true;
        } // the box is drawn from f, so the typing stays after each redraw
        if (rest.startsWith("grid:") && this.grids[rest.split(":")[1] ?? ""]) {
            this.grids[rest.split(":")[1]].input(rest.slice(5), value);
            return true;
        }
        if (rest.startsWith("grid:")) {
            const g = rest.startsWith("grid:bl:") ? this.gridOf("bl") : rest.startsWith("grid:na:") ? this.gridOf("na") : this.gridOf("jl");
            g.input(rest.slice(5), value);
            return true;
        }
        this.f[rest] = value;
        return true;
    }
    /** Accounts the page names (for the word packs): every chart account has its own words. */
    static accountCodes() { return Object.keys(ACL_CH); }
}
