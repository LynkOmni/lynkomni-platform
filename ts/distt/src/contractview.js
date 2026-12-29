/** LynkFiles' contract pages (enterprise step 3d; task FIL-01), shown in LynkFiles and, through the same engine, in LynkCRM and
 *  LynkInv (catalog/requirements.v1.json CPQ-003 doors). The clause library is typed or pasted several at once; a contract is built
 *  from it, kept in versions with their fingerprints, sent for signature through LynkFiles' signing engine, amended, given repeating
 *  obligations, renewal alerts and a legal hold (ts/src/contractlive.ts). Everything starts empty with a designed first step; "Load a
 *  sample" enters invented contracts through the same actions, labelled Sample. The signer's side and the identity partner's answer
 *  are sandbox buttons, labelled Sample. Words live in web/office (prefix ct_). Pages return HTML; the host binds data-act (of:ct:...)
 *  and data-in (of:ct:...). */
import { LiveContracts, CT } from "./contractlive.js";
import { ACC_PEOPLE } from "./accview.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import { hintFor } from "./hints.js";
import { parseAmount } from "./enterprise.js";
import { deliverOutput, outputsHtml, OUTPUT_KINDS } from "./outputs.js";
export const CONTRACT_PAGES = ["fl_contracts"];
const ctEsc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ctDigits = (cur) => { try {
    return new Intl.NumberFormat("en", { style: "currency", currency: cur }).resolvedOptions().maximumFractionDigits ?? 2;
}
catch {
    return 2;
} };
const ctMajor = (minor, cur) => {
    const d = ctDigits(cur), per = 10 ** d, w = Math.trunc(minor / per), f = Math.abs(minor % per);
    return `${w.toLocaleString("en").replace(/,/g, " ")}${d ? `.${String(f).padStart(d, "0")}` : ""} ${cur}`;
};
const LEVELS = ["simple", "identity_checked"];
const ORDERS = ["in_order", "together"], CT_SIGNER = "buyer@fabrikam.example";
/** Only the signing steps carry a state chip (sent while out, confirmed once signed in full); draft, expired and ended are plain words. */
const STATE_CHIP = { out_for_signature: "sent", active: "confirmed" };
export class ContractView {
    c;
    k;
    who = "u-owner";
    f = {};
    note = null;
    sampleOn = false;
    open = 0;
    picked = [];
    revPicked = null;
    gc = new DataGrid("gc", [], 0);
    gcWhy = [];
    constructor(c) {
        this.c = c;
        this.k = new LiveContracts(ACC_PEOPLE.map((p) => ({ id: p.id, role: p.role })), () => this.c.today);
    }
    t = (k, v) => this.c.t(k, v);
    // ---- small parts -------------------------------------------------------------------------------------------------------------
    name(id) { const p = ACC_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : id; }
    people() {
        return `<label class="of-field acl-who" for="ctWho"><span>${ctEsc(this.t("acl_working_as"))}</span><select id="ctWho" data-in="of:ct:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${ctEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
    }
    noteHtml() {
        if (!this.note)
            return "";
        return this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.note.how ?? this.t("acl_fix_and_save") });
    }
    top() { return `<h1>${ctEsc(this.t("of_page_fl_contracts"))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${ctEsc(this.t("ct_sample_on"))}</span></p>` : ""}${this.people()}${this.noteHtml()}`; }
    field(id, key, label, hint, mode = "text") {
        return `<label class="of-field" for="${id}"><span>${ctEsc(this.t(label))}</span><input id="${id}" data-in="of:ct:f:${key}" inputmode="${mode}" autocomplete="off" value="${ctEsc(this.f[key] ?? "")}" placeholder="${ctEsc(this.t("of_grid_eg", { x: hint ? this.t(hint) : hintFor("email", this.t) }))}"></label>`;
    }
    select(id, key, label, opts) {
        const v = this.pick(key, opts);
        return `<label class="of-field" for="${id}"><span>${ctEsc(this.t(label))}</span><select id="${id}" data-in="of:ct:f:${key}">${opts.map(([a, b]) => `<option value="${ctEsc(a)}"${a === v ? " selected" : ""}>${ctEsc(b)}</option>`).join("")}</select></label>`;
    }
    pick = (key, opts) => (opts.some(([a]) => a === this.f[key]) ? this.f[key] : opts[0]?.[0] ?? "");
    table(head, rows) {
        return `<div class="dg-wrap"><table class="of-table of-stack"><thead><tr>${head.map((h) => `<th>${ctEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${ctEsc(this.t(head[i]))}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    why(r, done) { this.note = r.ok ? { ok: true, text: this.t(done) } : { ok: false, text: this.t(r.why ?? "ct_why_missing") }; }
    words = (prefix, codes) => codes.map((c) => [c, this.t(`${prefix}${c}`)]);
    boss = () => CT.hold_roles.includes(ACC_PEOPLE.find((p) => p.id === this.who)?.role ?? "");
    stateHtml(c) { const chip = STATE_CHIP[c.state]; return `${chip ? `${this.c.chip(chip)} ` : ""}${ctEsc(this.t(`ct_st_${c.state}`))}${this.k.held(c) ? ` · <strong>${ctEsc(this.t("ct_held"))}</strong>` : ""}`; }
    out(page) { return outputsHtml((k) => this.t(k), ctEsc, `of:ct:out:${page}`); }
    clausePicker(act, chosen) {
        if (!this.k.clauses.length)
            return `<p class="note">${ctEsc(this.t("ct_no_clauses"))}</p>`;
        return `<fieldset class="of-field"><legend>${ctEsc(this.t("ct_f_clauses"))}</legend><div class="acl-acts">${this.k.clauses.map((x) => `<button class="${chosen.includes(x.id) ? "primary" : "secondary"}" aria-pressed="${chosen.includes(x.id)}" data-act="of:ct:${act}:${x.id}">${ctEsc(x.title)}</button>`).join("")}</div></fieldset>`;
    }
    draw(page) {
        void page;
        this.k.tick();
        if (this.open) {
            const c = this.k.contract(this.open);
            if (c)
                return this.room(c);
            this.open = 0;
        }
        return this.list();
    }
    // ---- the list, a new contract and the clause library -----------------------------------------------------------------------
    gcCols() { return [{ key: "title", label: "ct_f_clause_title", kind: "text", hint: "ct_hint_clause_title" }, { key: "text", label: "ct_f_clause_text", kind: "text", hint: "ct_hint_clause_text" }]; }
    grid() {
        const g = new DataGrid("gc", this.gcCols(), 0);
        g.rows = this.gc.rows.length ? this.gc.rows : [{ title: "", text: "" }, { title: "", text: "" }];
        g.pasted = this.gc.pasted ?? "";
        this.gc = g;
        return g;
    }
    row(c) {
        const t = c.kind === "master" ? this.k.inForce(c.n) ?? this.k.current(c).terms : this.k.current(c).terms, by = c.kind === "master" ? this.k.noticeBy(c.n) : null, al = c.kind === "master" ? this.k.alert(c.n) : null;
        return [`<strong>${c.n}</strong> · ${ctEsc(c.title)}<br><span class="note">${ctEsc(this.t(`ct_kind_${c.kind}`))}${c.parent ? ` · ${ctEsc(this.t("ct_of_master", { n: c.parent }))}` : ""}</span>`,
            ctEsc(c.account), this.stateHtml(c), `${ctEsc(t.end)}${by && c.state === "active" ? `<br><span class="note">${ctEsc(this.t("ct_notice_by", { date: by }))}</span>` : ""}${al ? `<br><strong>${ctEsc(this.t("ct_alert", { n: al }))}</strong>` : ""}`,
            `${ctEsc(ctMajor(t.value, t.currency))}<div class="acl-acts"><button class="secondary" data-act="of:ct:open:${c.n}">${ctEsc(this.t("acl_open_item"))}</button></div>`];
    }
    list() {
        const cs = this.k.contracts, masters = cs.filter((c) => c.kind === "master" && c.state === "active");
        const kinds = this.words("ct_kind_", CT.kinds), kind = this.pick("kind", kinds);
        const listPart = cs.length ? `${this.table(["gl_dim_contract", "acl_f_customer", "of_col_state", "ct_col_ends", "of_col_value"], cs.map((c) => this.row(c)))}${this.out("fl_contracts")}`
            : `<div class="of-empty"><p>${ctEsc(this.t("ct_none"))}</p><p class="note">${ctEsc(this.t("ct_first"))}</p><div class="acl-acts"><button class="secondary" data-act="of:ct:sample">${ctEsc(this.t("pl_load_sample"))}</button></div></div>`;
        const parent = kind === "master" ? "" : masters.length ? this.select("ctPar", "parent", "ct_f_parent", masters.map((m) => [String(m.n), `${m.n} · ${m.title}`])) : `<p class="note">${ctEsc(this.t("ct_why_master_active"))}</p>`;
        return `${this.top()}<p class="note">${ctEsc(this.t("ct_rule"))}</p>${listPart}
      <h2>${ctEsc(this.t("ct_new"))}</h2><section class="of-form" aria-label="${ctEsc(this.t("ct_new"))}">
      ${this.select("ctKind", "kind", "crl_f_kind", kinds)}${parent}${this.field("ctTitle", "title", "ct_f_title", "ct_hint_title")}${this.field("ctAcc", "account", "acl_f_customer", "crl_hint_company")}
      ${this.field("ctStart", "start", "ct_f_start", "of_hint_date", "numeric")}${this.field("ctEnd", "end", "ct_f_end", "of_hint_date", "numeric")}
      ${this.field("ctVal", "value", "of_col_value", "ct_hint_value", "decimal")}${this.field("ctCur", "currency", "gl_f_currency", "pl_hint_currency")}
      ${this.select("ctRen", "renewal", "ct_f_renewal", this.words("ct_ren_", CT.renewal_modes))}${this.field("ctNot", "notice", "ct_f_notice", "ct_hint_notice", "numeric")}${this.field("ctTerm", "term", "ct_f_term", "gl_hint_months", "numeric")}
      ${this.clausePicker("pick", this.picked)}
      <div class="acl-acts"><button class="primary" data-act="of:ct:draft">${ctEsc(this.t("ct_save_draft"))}</button></div></section>
      <h2>${ctEsc(this.t("ct_library"))}</h2><p class="note">${ctEsc(this.t("ct_library_rule"))}</p>
      ${this.k.clauses.length ? this.table(["ct_f_clause_title", "gl_col_version", "ct_f_clause_text"], this.k.clauses.map((x) => [ctEsc(x.title), String(x.versions.length), ctEsc(x.versions.at(-1).text)])) : ""}
      ${this.grid().html(this.c.t, ctEsc, "of:ct:grid", this.gcWhy)}<div class="acl-acts"><button class="primary" data-act="of:ct:saveclauses">${ctEsc(this.t("ct_save_clauses"))}</button></div>`;
    }
    terms() {
        const cur = (this.f["currency"] ?? "").trim().toUpperCase() || this.c.currency(), value = parseAmount(this.f["value"] ?? "", ctDigits(cur));
        const num = (k) => { const s = (this.f[k] ?? "").trim(); return /^\d+$/.test(s) ? Number(s) : -1; };
        if (value === null)
            return "ct_why_value";
        return { start: (this.f["start"] ?? "").trim(), end: (this.f["end"] ?? "").trim(), value, currency: cur, renewal: this.pick("renewal", this.words("ct_ren_", CT.renewal_modes)), notice_days: num("notice"), term_months: num("term") };
    }
    /** The signer a button stands for: the one in its row, or whoever is next. */
    signerAt(r, v) { return (v !== "" ? r.signers[Number(v)] : this.k.signer.next(r)[0]) ?? ""; }
    draftNew() {
        const terms = this.terms();
        if (typeof terms === "string") {
            this.note = { ok: false, text: this.t(terms) };
            return;
        }
        const kind = this.pick("kind", this.words("ct_kind_", CT.kinds)), masters = this.k.contracts.filter((c) => c.kind === "master" && c.state === "active");
        const r = this.k.draft({ kind, parent: kind === "master" ? null : Number(this.pick("parent", masters.map((m) => [String(m.n), ""]))) || -1, title: this.f["title"] ?? "", account: this.f["account"] ?? "", clauses: this.picked, terms }, this.who);
        this.why(r, "ct_drafted");
        if (r.ok) {
            for (const key of ["title", "start", "end", "value"])
                delete this.f[key];
            this.picked = [];
            this.open = Number(r.id);
        }
    }
    saveClauses() {
        const g = this.grid(), rows = g.filled(), keep = [], why = [];
        if (!rows.length) {
            this.note = { ok: false, text: this.t("ct_why_clause") };
            return;
        }
        let good = 0;
        for (const r of rows) {
            const title = (r["title"] ?? "").trim(), had = this.k.clauses.find((x) => x.title.toLowerCase() === title.toLowerCase());
            const res = this.k.saveClause(had?.id ?? `c${this.k.clauses.length + 1}`, title, r["text"] ?? "");
            if (res.ok)
                good++;
            else {
                keep.push(r);
                why.push(res.why ?? "ct_why_clause");
            }
        }
        g.rows = keep;
        if (!keep.length)
            g.reset(2);
        this.gcWhy = why;
        this.note = why.length ? { ok: false, text: `${good ? `${this.t("ct_clauses_kept", { n: good })} ` : ""}${this.t("crl_rows_to_fix", { n: why.length })}` } : { ok: true, text: this.t("ct_clauses_kept", { n: good }) };
    }
    // ---- one contract ------------------------------------------------------------------------------------------------------------
    room(c) {
        const held = this.k.held(c), cur = this.k.current(c), master = c.kind === "master", force = master ? this.k.inForce(c.n) : null, t = force ?? cur.terms;
        const r = c.sign ? this.k.signer.req(c.sign) : undefined, next = r ? this.k.signer.next(r) : [];
        const signer = next[0] ?? "", waiting = r?.waiting[0] ?? "";
        const facts = this.table(["acl_f_customer", "crl_f_kind", "ct_f_start", "ct_col_ends", "of_col_value", "ct_f_renewal"], [[ctEsc(c.account), ctEsc(this.t(`ct_kind_${c.kind}`)), ctEsc(t.start), ctEsc(t.end), ctEsc(ctMajor(t.value, t.currency)),
                ctEsc(this.t(`ct_ren_${t.renewal}`))]]);
        const versions = this.table(["gl_col_version", "acl_col_date", "ct_col_by", "gl_col_fingerprint", "ct_f_clauses"], c.versions.map((v) => [`${v.v}${c.signedVersion === v.v ? ` · ${ctEsc(this.t("ct_signed_version"))}` : ""}`, ctEsc(v.at), ctEsc(this.name(v.by)), `<code>${ctEsc(v.hash.slice(0, 12))}</code>`, ctEsc(v.clauses.map((x) => x.title).join(", "))]));
        const old = this.k.oldClauses(c.n), editable = !held && ["draft", "out_for_signature"].includes(c.state);
        const sendPart = !held && c.state === "draft" ? `<h2>${ctEsc(this.t("sg_send"))}</h2><section class="of-form" aria-label="${ctEsc(this.t("sg_send"))}"><label class="of-field sv-field" for="ctSigner"><span>${ctEsc(this.t("sg_f_signers"))}</span><textarea id="ctSigner" rows="3" data-draft inputmode="email" autocomplete="off" data-in="of:ct:f:signer" placeholder="${ctEsc(this.t("of_grid_eg", { x: CT_SIGNER }))}">${ctEsc(this.f["signer"] ?? "")}</textarea></label>${this.select("ctOrd", "order", "ct_f_order", this.words("ct_o_", ORDERS))}${this.select("ctLvl", "level", "sg_f_level", this.words("sg_l_", LEVELS))}
      <div class="acl-acts"><button class="primary" data-act="of:ct:send">${ctEsc(this.t("sg_send"))}</button></div></section>` : "";
        const signPart = c.state === "out_for_signature" && r ? `<h2>${ctEsc(this.t("ct_signer_side"))}</h2><p class="of-sample">${this.c.icon("ui-info")}<span>${ctEsc(this.t("ct_signer_sample"))}</span></p>
      <p>${ctEsc(this.t("ct_out_to", { who: r.signers.join(", "), v: r.version }))}</p>${this.table(["ct_f_signer", "of_col_state", "of_col_action"], r.signers.map((s, i) => [`<span dir="ltr">${ctEsc(s)}</span>`,
            ctEsc(this.t(r.signed.includes(s) ? "sg_s_completed" : r.waiting.includes(s) ? "ct_waits_partner" : "ct_waits_sign")), next.includes(s) ? `<div class="acl-acts"><button class="secondary" data-act="of:ct:see:${i}">${ctEsc(this.t("ct_as_signer_open"))}</button><button class="${s === signer ? "primary" : "secondary"}" data-act="of:ct:sign:${i}">${ctEsc(this.t("ct_as_signer_sign"))}</button><button class="link" data-act="of:ct:refuse:${i}">${ctEsc(this.t("ct_as_signer_refuse"))}</button></div>` : ""]))}<div class="acl-acts">
      ${waiting ? `<button class="primary" data-act="of:ct:partner:yes">${ctEsc(this.t("ct_partner_yes"))}</button><button class="secondary" data-act="of:ct:partner:no">${ctEsc(this.t("ct_partner_no"))}</button>` : ""}</div>` : "";
        const revise = editable ? `<h2>${ctEsc(this.t("ct_revise"))}</h2><p class="note">${ctEsc(this.t(c.state === "out_for_signature" ? "ct_revise_out" : "ct_revise_rule"))}</p><section class="of-form" aria-label="${ctEsc(this.t("ct_revise"))}">
      ${old.length ? `<p class="note">${ctEsc(this.t("ct_old_wording", { list: old.map((id) => this.k.clauses.find((x) => x.id === id)?.title ?? "").join(", ") }))}</p><div class="acl-acts"><button class="secondary" data-act="of:ct:newest">${ctEsc(this.t("ct_take_new"))}</button></div>` : ""}
      ${this.clausePicker("rpick", this.revPicked ?? cur.clauses.map((x) => x.id))}${this.field("ctRVal", "r_value", "of_col_value", "ct_hint_value", "decimal")}${this.field("ctREnd", "r_end", "ct_f_end", "of_hint_date", "numeric")}
      <div class="acl-acts"><button class="secondary" data-act="of:ct:revise">${ctEsc(this.t("ct_save_version"))}</button></div></section>` : "";
        const amends = master ? this.k.contracts.filter((x) => x.parent === c.n) : [];
        const amendPart = master ? `<h2>${ctEsc(this.t("ct_amendments"))}</h2>${amends.length ? this.table(["gl_dim_contract", "of_col_state", "of_col_value"], amends.map((a) => [`${a.n} · ${ctEsc(a.title)}<div class="acl-acts"><button class="link" data-act="of:ct:open:${a.n}">${ctEsc(this.t("acl_open_item"))}</button></div>`, this.stateHtml(a), ctEsc(ctMajor(this.k.current(a).terms.value, this.k.current(a).terms.currency))]))
            : `<p class="note">${ctEsc(this.t("ct_no_amendments"))}</p>`}${c.state === "active" && !held ? `<div class="acl-acts"><button class="secondary" data-act="of:ct:amend">${ctEsc(this.t("ct_new_amendment"))}</button></div>` : ""}` : "";
        const overdue = this.k.overdue(c.n);
        const obl = `<h2>${ctEsc(this.t("ct_obligations"))}</h2>${c.obligations.length ? this.table(["ct_f_ob", "ct_f_party", "ct_col_next", "ct_f_owner"], c.obligations.map((o) => {
            const late = overdue.filter((x) => x.obligation === o.n), up = this.k.dates(c, o, t.end).find((d) => !o.done.includes(d)) ?? "";
            const due = late[0]?.due ?? up;
            return [ctEsc(o.text), ctEsc(this.t(`ct_party_${o.party}`)), `${late.length ? `<strong>${ctEsc(this.t("ct_late", { date: late[0].due }))}</strong>` : ctEsc(up || this.t("ct_all_done"))}${due && !held ? `<div class="acl-acts"><button class="link" data-act="of:ct:done:${o.n}:${due}">${ctEsc(this.t("pl_mark_done"))}</button></div>` : ""}`, ctEsc(this.name(o.owner))];
        })) : `<p class="note">${ctEsc(this.t("ct_no_obligations"))}</p>`}${held || ["expired", "terminated"].includes(c.state) ? "" : `<section class="of-form" aria-label="${ctEsc(this.t("ct_add_ob"))}">${this.select("ctOP", "o_party", "ct_f_party", this.words("ct_party_", CT.obligation_parties))}${this.field("ctOT", "o_text", "ct_f_ob", "ct_hint_ob")}
      ${this.field("ctOF", "o_first", "ct_f_first", "of_hint_date", "numeric")}${this.field("ctOE", "o_every", "ct_f_every", "ct_hint_every", "numeric")}${this.select("ctOO", "o_owner", "ct_f_owner", ACC_PEOPLE.map((p) => [p.id, this.t(p.name)]))}
      <div class="acl-acts"><button class="secondary" data-act="of:ct:addob">${ctEsc(this.t("ct_add_ob"))}</button></div></section>`}`;
        const by = master ? this.k.noticeBy(c.n) : null, al = master ? this.k.alert(c.n) : null;
        const renew = master && c.state === "active" ? `<h2>${ctEsc(this.t("ct_renewal"))}</h2><p>${ctEsc(this.t(t.renewal === "auto" ? "ct_renews_auto" : "ct_renews_manual", { date: t.end, n: t.term_months }))}</p>
      ${by ? `<p>${ctEsc(this.t("ct_notice_by", { date: by }))}${c.notice_given ? ` · ${ctEsc(this.t("ct_notice_given", { date: c.notice_given }))}` : ""}</p>` : ""}${al ? noticeHtml(this.t, { level: "warning", text: this.t("ct_alert", { n: al }), how: this.t("ct_alert_how") }) : ""}
      ${held || c.notice_given ? "" : `<div class="acl-acts"><button class="secondary" data-act="of:ct:notice">${ctEsc(this.t("ct_give_notice"))}</button></div>`}` : "";
        const end = c.state === "active" && !held ? `<section class="of-form" aria-label="${ctEsc(this.t("ct_terminate"))}">${this.field("ctTR", "t_reason", "acl_f_reason", "ct_hint_reason")}<div class="acl-acts"><button class="secondary" data-act="of:ct:terminate">${ctEsc(this.t("ct_terminate"))}</button></div></section>` : "";
        const files = `<h2>${ctEsc(this.t("ct_files"))}</h2>${c.files.length ? `<ul>${c.files.map((x) => `<li>${ctEsc(x)}</li>`).join("")}</ul>` : `<p class="note">${ctEsc(this.t("ct_no_files"))}</p>`}${held ? "" : `<div class="acl-acts">${this.field("ctDoc", "doc", "pl_f_doc", "pl_hint_doc")}<button class="secondary" data-act="of:ct:attach">${ctEsc(this.t("pl_attach"))}</button></div>`}`;
        const hold = `<h2>${ctEsc(this.t("ct_hold"))}</h2><p class="note">${ctEsc(this.t("ct_hold_rule"))}</p>${c.hold ? `<p>${ctEsc(this.t("ct_hold_by", { who: this.name(c.hold.by), date: c.hold.at, why: c.hold.reason }))}</p>` : ""}
      ${this.boss() ? `<section class="of-form" aria-label="${ctEsc(this.t("ct_hold"))}">${this.field("ctHR", "h_reason", "acl_f_reason", "ct_hint_hold")}<div class="acl-acts"><button class="secondary" data-act="of:ct:${c.hold ? "lift" : "hold"}">${ctEsc(this.t(c.hold ? "ct_lift_hold" : "ct_set_hold"))}</button></div></section>` : `<p class="note">${ctEsc(this.t("ct_why_hold_role"))}</p>`}`;
        const history = `<h2>${ctEsc(this.t("ct_history"))}</h2>${this.table(["acl_col_date", "ct_col_by", "ct_col_what"], c.history.map((h) => [ctEsc(h.at), ctEsc(h.who === "system" ? this.t("ct_by_system") : this.name(h.who)), ctEsc(`${this.t(`ct_h_${h.what}`)}${h.note ? ` · ${["sent", "signed", "version"].includes(h.what) ? `${this.t("gl_col_version")} ${h.note}` : h.note}` : ""}`)]))}`;
        return `<div class="acl-acts"><button class="link" data-act="of:ct:back">${ctEsc(this.t("ct_back"))}</button></div><h1>${c.n} · ${ctEsc(c.title)}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${ctEsc(this.t("ct_sample_on"))}</span></p>` : ""}${this.people()}${this.noteHtml()}
      <p>${this.stateHtml(c)}</p>${held ? noticeHtml(this.t, { level: "warning", text: this.t("ct_held_note"), how: this.t("ct_held_how") }) : ""}${facts}
      <h2>${ctEsc(this.t("gl_col_history"))}</h2>${versions}${sendPart}${signPart}${revise}${amendPart}${obl}${renew}${end}${files}${hold}${history}${this.out("fl_contract")}`;
    }
    // ---- files from the same records the page shows ----------------------------------------------------------------------------
    docFor(page) {
        const root = typeof document !== "undefined" ? document.documentElement : null, c = page === "fl_contract" ? this.k.contract(this.open) : undefined;
        const sections = c
            ? [{ heading: this.t("gl_col_history"), table: { head: [this.t("gl_col_version"), this.t("acl_col_date"), this.t("gl_col_fingerprint"), this.t("ct_f_clauses")], rows: c.versions.map((v) => [String(v.v), v.at, v.hash, v.clauses.map((x) => `${x.title}: ${x.text}`).join(" | ")]) } },
                { heading: this.t("ct_obligations"), table: { head: [this.t("ct_f_ob"), this.t("ct_f_party"), this.t("ct_f_first"), this.t("ct_f_every")], rows: c.obligations.map((o) => [o.text, this.t(`ct_party_${o.party}`), o.first, String(o.every_months)]) } }]
            : [{ heading: this.t("of_page_fl_contracts"), table: { head: [this.t("gl_dim_contract"), this.t("acl_f_customer"), this.t("of_col_state"), this.t("ct_col_ends"), this.t("of_col_value")],
                        rows: this.k.contracts.map((x) => { const t = (x.kind === "master" ? this.k.inForce(x.n) : null) ?? this.k.current(x).terms; return [`${x.n} ${x.title}`, x.account, this.t(`ct_st_${x.state}`), t.end, ctMajor(t.value, t.currency)]; }) } }];
        const title = c ? `${c.n} ${c.title}` : this.t("of_page_fl_contracts");
        return { title, about: [this.t("of_out_made", { date: this.c.today })], sections, lang: root?.lang || "en", dir: root?.dir === "rtl" ? "rtl" : "ltr", file: `${title} ${this.c.today}` };
    }
    /** Invented clauses and contracts for trying the pages, entered through the same actions and labelled Sample. */
    loadSample() {
        const k = this.k, day = this.c.today, y = Number(day.slice(0, 4));
        if (!k.clauses.length) {
            k.saveClause("c1", this.t("ct_s_scope"), this.t("ct_s_scope_text"));
            k.saveClause("c2", this.t("ct_hint_clause_title"), this.t("ct_hint_clause_text"));
            k.saveClause("c3", this.t("ct_s_law"), this.t("ct_s_law_text"));
        }
        if (!k.contracts.length) {
            const terms = { start: `${y}-01-01`, end: `${y}-12-31`, value: 120_000_000, currency: this.c.currency(), renewal: "auto", notice_days: 60, term_months: 12 };
            const n = Number(k.draft({ kind: "master", title: this.t("ct_hint_title"), account: this.t("crl_hint_company"), clauses: ["c1", "c2", "c3"], terms }, "u-owner").id);
            k.send(n, ["buyer@fabrikam.example"], "simple", "u-owner");
            const r = k.contract(n).sign, h = k.current(k.contract(n)).hash;
            k.signer.see(r, "buyer@fabrikam.example", h);
            k.signer.sign(r, "buyer@fabrikam.example", h);
            k.settle(n);
            k.addObligation(n, { party: "them", text: this.t("ct_hint_ob"), first: `${y}-03-31`, every_months: 3, owner: "u-amina" }, "u-owner");
            k.draft({ kind: "amendment", parent: n, title: this.t("ct_s_amend"), account: this.t("crl_hint_company"), clauses: ["c2"], terms: { ...terms, value: 150_000_000 } }, "u-amina");
        }
        this.sampleOn = true;
    }
    /** Handles "of:ct:..." acts; returns false for anything else. */
    act(a) {
        if (!a.startsWith("of:ct:"))
            return false;
        const [, , key = "", v = "", w = ""] = a.split(":"), n = this.open, who = this.who, c = this.k.contract(n);
        if (key !== "grid")
            this.note = null;
        if (key === "sample")
            this.loadSample();
        else if (key === "open") {
            this.open = Number(v);
            this.revPicked = null;
        }
        else if (key === "back") {
            this.open = 0;
            this.revPicked = null;
        }
        else if (key === "pick")
            this.picked = this.picked.includes(v) ? this.picked.filter((x) => x !== v) : [...this.picked, v];
        else if (key === "rpick" && c) {
            const base = this.revPicked ?? this.k.current(c).clauses.map((x) => x.id);
            this.revPicked = base.includes(v) ? base.filter((x) => x !== v) : [...base, v];
        }
        else if (key === "grid") {
            const added = this.grid().act(a.split(":").slice(3).join(":"));
            if (added > 0)
                this.note = { ok: true, text: this.t("of_grid_added", { n: added }) };
        }
        else if (key === "saveclauses")
            this.saveClauses();
        else if (key === "draft")
            this.draftNew();
        else if (key === "send") {
            const r = this.k.send(n, (this.f["signer"] ?? "").split(/[\n,;]/), this.pick("level", this.words("sg_l_", LEVELS)), who, this.pick("order", this.words("ct_o_", ORDERS)));
            this.why(r, "ct_sent");
            if (r.ok)
                delete this.f["signer"];
        }
        else if (key === "see" && c?.sign) {
            const r = this.k.signer.req(c.sign);
            this.why(this.k.signer.see(c.sign, this.signerAt(r, v), this.k.current(c).hash), "ct_seen");
        }
        else if (key === "sign" && c?.sign) {
            const r = this.k.signer.req(c.sign);
            this.why(this.k.signer.sign(c.sign, this.signerAt(r, v), this.k.current(c).hash), "ct_signed_now");
            this.k.settle(n);
        }
        else if (key === "refuse" && c?.sign) {
            const r = this.k.signer.req(c.sign);
            this.why(this.k.signer.decline(c.sign, this.signerAt(r, v)), "ct_h_declined");
            this.k.settle(n);
        }
        else if (key === "newest" && c) {
            const r = this.k.revise(n, { clauses: this.k.current(c).clauses.map((x) => x.id) }, who);
            this.why(r, "ct_version_saved");
            if (r.ok)
                this.revPicked = null;
        }
        else if (key === "partner" && c?.sign) {
            const r = this.k.signer.req(c.sign);
            this.why(this.k.signer.partnerAnswer(c.sign, r.waiting[0] ?? "", v === "yes"), "acl_ok_kept");
            this.k.settle(n);
        }
        else if (key === "revise" && c) {
            const cur = this.k.current(c).terms, rv = (this.f["r_value"] ?? "").trim(), re = (this.f["r_end"] ?? "").trim(), terms = {};
            if (rv) {
                const x = parseAmount(rv, ctDigits(cur.currency));
                terms.value = x ?? -1;
            }
            if (re)
                terms.end = re;
            const r = this.k.revise(n, { ...(this.revPicked ? { clauses: this.revPicked } : {}), terms }, who);
            this.why(r, "ct_version_saved");
            if (r.ok) {
                delete this.f["r_value"];
                delete this.f["r_end"];
                this.revPicked = null;
            }
        }
        else if (key === "amend" && c) {
            this.open = 0;
            this.f["kind"] = "amendment";
            this.f["parent"] = String(c.n);
            this.f["account"] = c.account;
            this.note = { ok: true, text: this.t("ct_amend_how") };
        }
        else if (key === "addob") {
            const every = (this.f["o_every"] ?? "").trim(), r = this.k.addObligation(n, { party: this.pick("o_party", this.words("ct_party_", CT.obligation_parties)), text: this.f["o_text"] ?? "", first: (this.f["o_first"] ?? "").trim(),
                every_months: /^\d+$/.test(every) ? Number(every) : -1, owner: this.pick("o_owner", ACC_PEOPLE.map((p) => [p.id, ""])) }, who);
            this.why(r, "acl_ok_kept");
            if (r.ok) {
                delete this.f["o_text"];
                delete this.f["o_first"];
            }
        }
        else if (key === "done")
            this.why(this.k.markDone(n, Number(v), w, who), "acl_ok_kept");
        else if (key === "notice")
            this.why(this.k.giveNotice(n, who), "ct_notice_done");
        else if (key === "terminate") {
            const r = this.k.terminate(n, who, this.f["t_reason"] ?? "");
            this.why(r, "acl_ok_kept");
            if (r.ok)
                delete this.f["t_reason"];
        }
        else if (key === "attach") {
            const r = this.k.attach(n, this.f["doc"] ?? "", who);
            this.why(r, "acl_ok_kept");
            if (r.ok)
                delete this.f["doc"];
        }
        else if (key === "hold" || key === "lift") {
            const r = key === "hold" ? this.k.setHold(n, who, this.f["h_reason"] ?? "") : this.k.liftHold(n, who, this.f["h_reason"] ?? "");
            this.why(r, "acl_ok_kept");
            if (r.ok)
                delete this.f["h_reason"];
        }
        else if (key === "out") {
            const kind = w;
            if (OUTPUT_KINDS.includes(kind))
                deliverOutput(this.docFor(v), kind);
        }
        return true;
    }
    /** Typing in a contract field; returns true when it was one. */
    input(key, value) {
        if (!key.startsWith("of:ct:"))
            return false;
        const rest = key.slice("of:ct:".length);
        if (rest === "who") {
            if (ACC_PEOPLE.some((p) => p.id === value))
                this.who = value;
            return true;
        }
        if (rest.startsWith("grid:")) {
            this.grid().input(rest.slice(5), value);
            return true;
        }
        if (rest.startsWith("f:"))
            this.f[rest.slice(2)] = value;
        return true;
    }
}
