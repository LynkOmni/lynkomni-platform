/** LynkStock's sourcing on screen (enterprise step 4c; catalog/sourcing.v1.json; Johnny's STK-01): supplier registration with its
 *  checks, screening and certificates; sourcing events with sealed bids, opening by two people, evaluation and the award; purchase
 *  agreements with release orders, change orders, the catalogue and renewal alerts; spend, concentration and scorecards. Pages are
 *  drawn only here from LynkStock's sourcing engine (ts/src/sourcelive.ts), which joins LynkAcc's supplier list when the business
 *  keeps one. Words live in web/office (prefix sc_). The host binds data-act (of:sc:...) and data-in (of:sc:...). */
import { glCountryDefaults } from "./glcore.js";
import { LiveSourcing } from "./sourcelive.js";
import { SOURCING } from "./sourcing.generated.js";
import { ACC_PEOPLE } from "./accview.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { dayNumber, fromDayNumber } from "./books.js";
export const SOURCE_PAGES = ["st_registration", "st_sourcing", "st_agreements", "st_spend"];
const scEsc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const scQty = (q) => { const a = Math.abs(q), w = Math.trunc(a / 1000), f = a % 1000; return `${q < 0 ? "-" : ""}${f ? `${w}.${String(f).padStart(3, "0").replace(/0+$/, "")}` : w}`; };
const scBp = (bp) => `${Math.trunc(bp / 100)}${bp % 100 ? `.${String(bp % 100).padStart(2, "0").replace(/0+$/, "")}` : ""}%`;
export class SourceView {
    c;
    who = "u-owner";
    note = null;
    sampleOn = false;
    open = "";
    f = {};
    ce = new DataGrid("sce", [], 0);
    cl = new DataGrid("scl", [], 0);
    ag = new DataGrid("sca", [], 0);
    rl = new DataGrid("scr", [], 0);
    cr = new DataGrid("scc", [], 0);
    jump = null;
    /** The engine's day: the page's day, moved back only while the sample is being made. */
    day;
    S;
    constructor(c) {
        this.c = c;
        this.day = c.today;
        this.S = new LiveSourcing(() => this.day);
        this.S.people = ACC_PEOPLE;
    }
    t = (k, v) => this.c.t(k, v);
    m = (n) => scEsc(this.c.money(n));
    get E() { this.S.sups = this.c.sups(); return this.S; }
    /** The engine with LynkAcc's supplier list joined, for the supplier portal (ts/src/supplierview.ts). */
    get engine() { return this.E; }
    takeJump() { const j = this.jump; this.jump = null; return j; }
    // ---- parts -----------------------------------------------------------------------------------------------------------------
    top(page, rule) {
        const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") })) : "";
        const who = `<label class="of-field acl-who" for="scWho"><span>${scEsc(this.t("acl_working_as"))}</span><select id="scWho" data-in="of:sc:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${scEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
        return `<h1>${scEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${scEsc(this.t("sc_sample_on"))}</span></p>` : ""}${who}${n}<p class="note">${scEsc(this.t(rule))}</p>`;
    }
    btn(act, word, cls = "secondary", vars) { return `<button class="${cls}" data-act="of:sc:${scEsc(act)}">${scEsc(this.t(word, vars))}</button>`; }
    field(id, key, label, hint, mode = "text", labelVars) {
        return `<label class="of-field" for="${id}"><span>${scEsc(this.t(label, labelVars))}</span><input id="${id}" data-in="of:sc:f:${key}" inputmode="${mode}" autocomplete="off" value="${scEsc(this.f[key] ?? "")}" placeholder="${scEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
    }
    select(id, key, label, opts) {
        const v = this.f[key] ?? opts[0]?.[0] ?? "";
        return `<label class="of-field" for="${id}"><span>${scEsc(this.t(label))}</span><select id="${id}" data-in="of:sc:f:${key}">${opts.map(([a, b]) => `<option value="${scEsc(a)}"${a === v ? " selected" : ""}>${scEsc(b)}</option>`).join("")}</select></label>`;
    }
    val = (key, opts) => this.f[key] ?? opts[0]?.[0] ?? "";
    table(head, rows, num = []) { return this.tableWords(head.map((h) => this.t(h)), rows, num); }
    /** A table whose headings are already words (a criterion's own name, say). */
    tableWords(head, rows, num = []) {
        return `<div class="dg-wrap${head.length > 4 ? " acl-wide" : ""}"><table class="of-table of-stack"><thead><tr>${head.map((h, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${scEsc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${scEsc(head[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    acts(list) { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
    why(word) { return `<span class="of-why">${scEsc(this.t(word))}</span>`; }
    said(r, okWord, vars = {}) { this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(r.why ?? "acl_why_state") }; }
    money = (s) => parseAmount((s ?? "").trim(), 2);
    qty = (s) => parseAmount((s ?? "").trim(), 3);
    nameOf = (id) => { const p = ACC_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : id === "partner" ? this.t("sc_partner") : id; };
    regName = (id) => this.S.reg(id)?.name ?? id;
    regOpts(eligibleOnly) { return this.S.regs.filter((r) => !eligibleOnly || this.S.eligible(r.id)).map((r) => [r.id, r.name]); }
    empty(page, rule) {
        return `${this.top(page, rule)}<div class="of-empty"><p>${scEsc(this.t("sc_empty"))}</p><p class="note">${scEsc(this.t("sc_first"))}</p><div class="acl-acts">${this.btn("sample", "bu_load_sample", "primary")}${page === "st_registration" ? "" : this.btn("go:st_registration", "sc_register")}</div></div>`;
    }
    grid(id, cols) {
        const old = this[id], g = new DataGrid(old.id, cols, 0);
        g.rows = old.rows.length ? old.rows : [Object.fromEntries(cols.map((c) => [c.key, ""]))];
        this[id] = g;
        return g;
    }
    gridById(id) {
        return id === "sce" ? this.grid("ce", this.ceCols()) : id === "scl" ? this.grid("cl", this.clCols()) : id === "sca" ? this.grid("ag", this.agCols()) : id === "scr" ? this.grid("rl", this.rlCols()) : id === "scc" ? this.grid("cr", this.crCols()) : null;
    }
    draw(page) {
        const E = this.E;
        switch (page) {
            case "st_registration": return this.regPage();
            case "st_sourcing": return E.regs.length ? this.eventsPage() : this.empty(page, "sc_events_rule");
            case "st_agreements": return E.regs.length ? this.agreementsPage() : this.empty(page, "sc_agreements_rule");
            case "st_spend": return E.releases.length ? this.spendPage() : this.empty(page, "sc_spend_rule");
            default: return "";
        }
    }
    // ---- registration, checks, screening and certificates (PRC-001) --------------------------------------------------------------
    ceCols() {
        return [{ key: "reg", label: "sc_f_supplier", kind: "choice", options: this.regOpts(false) }, { key: "kind", label: "sc_f_cert_kind", kind: "choice", options: SOURCING.certificates.kinds.map((k) => [k, this.t(`sc_cert_${k}`)]) },
            { key: "number", label: "sc_f_cert_number", kind: "text", hint: "sc_hint_cert_number" }, { key: "expires", label: "sc_f_expires", kind: "date", hint: "of_hint_date" }];
    }
    standingWord(r) { return this.t(`sc_st_${this.S.standing(r, this.day)}`); }
    regPage() {
        const E = this.S, day = this.day;
        const rows = E.regs.map((r) => {
            const done = SOURCING.registration.checks.filter((k) => r.checks[k]), a = [];
            if (r.state === "pending") {
                a.push(this.btn(`tickopen:${r.id}`, "sc_tick", "link"));
                if (r.screening === "not_asked" || r.screening === "pending")
                    a.push(this.btn(`screen:${r.id}`, r.screening === "pending" ? "sc_screen_again" : "sc_screen", "link"));
                if (r.screening === "possible_match")
                    a.push(this.btn(`reviewopen:${r.id}`, "sc_review", "link"));
                a.push(r.by === this.who ? this.why("so_why_own") : this.btn(`approve:${r.id}`, "sc_approve", "primary"));
            }
            else if (r.state === "approved")
                a.push(this.btn(`revalidate:${r.id}`, "sc_revalidate", "link"));
            const certs = r.certs.map((c) => scEsc(`${this.t(`sc_cert_${c.kind}`)} ${c.number} · ${c.expires}${c.expires < day ? ` · ${this.t("sc_expired")}` : E.expiringCerts(r, day).includes(c) ? ` · ${this.t("sc_expires_soon")}` : ""}`)).join("<br>");
            const scr = this.t(`sc_scr_${r.screening}`);
            return [`<strong>${scEsc(r.name)}</strong><br><span class="note">${scEsc(r.legal_name)} · ${scEsc(r.country)}${r.categories.length ? ` · ${scEsc(r.categories.join(", "))}` : ""}</span>`,
                scEsc(this.t("sc_checks_done", { n: done.length, of: SOURCING.registration.checks.length })) + `<br><span class="note">${scEsc(done.map((k) => this.t(`sc_ck_${k}`)).join(", ") || "—")}</span>`,
                scEsc(scr) + (r.review ? `<br><span class="note">${scEsc(this.t("sc_reviewed_by", { who: this.nameOf(r.review.by), why: r.review.reason }))}</span>` : ""),
                certs || "—", `${scEsc(this.standingWord(r))}${r.validUntil ? `<br><span class="note">${scEsc(this.t("sc_valid_until", { date: r.validUntil }))}</span>` : ""}`, this.acts(a)];
        });
        const id = this.open.split(":")[1] ?? "", r = E.reg(id);
        const tick = this.open.startsWith("tickopen:") && r ? `<section class="of-form"><h2>${scEsc(this.t("sc_tick_for", { name: r.name }))}</h2><p class="note">${scEsc(this.t("sc_tick_rule"))}</p><div class="acl-form">${this.select("scCheck", "check", "sc_f_check", SOURCING.registration.checks.filter((k) => k !== "screening").map((k) => [k, this.t(`sc_ck_${k}`)]))}${this.field("scRef", "ref", "sc_f_evidence", "sc_hint_evidence")}</div><div class="acl-acts">${this.btn(`tick:${r.id}`, "acl_save", "primary")}${this.btn("close", "crl_cancel")}</div></section>` : "";
        const review = this.open.startsWith("reviewopen:") && r ? `<section class="of-form"><h2>${scEsc(this.t("sc_review_for", { name: r.name }))}</h2><p class="note">${scEsc(this.t("sc_review_rule"))}</p>${this.field("scRvWhy", "rvwhy", "so_f_reason", "sc_hint_review")}<div class="acl-acts">${this.btn(`reviewclear:${r.id}`, "sc_review_clear", "primary")}${this.btn(`reviewno:${r.id}`, "sc_review_refuse")}${this.btn("close", "crl_cancel")}</div></section>` : "";
        const pending = E.regs.filter((x) => x.screening === "pending");
        const partner = pending.length ? `<section class="of-form"><h2>${scEsc(this.t("sc_partner_answers"))}</h2><p class="note">${scEsc(this.t("sc_partner_note"))}</p>${this.table(["sc_f_supplier", "of_col_action"], pending.map((x) => [scEsc(x.name), this.acts([this.btn(`answer:${x.screeningTicket}:clear`, "sc_scr_clear", "link"), this.btn(`answer:${x.screeningTicket}:possible_match`, "sc_scr_possible_match", "link")])]))}</section>` : "";
        const form = `<section class="of-form"><h2>${scEsc(this.t("sc_register"))}</h2><p class="note">${scEsc(this.t("sc_register_rule"))}</p><div class="acl-form">
      ${this.field("scName", "name", "crl_f_name", "bu_hint_supplier")}${this.field("scLegal", "legal", "bu_f_legal_name", "bu_hint_legal")}${this.field("scTax", "tax", "bu_f_tax_id", "bu_hint_tax_id")}
      ${this.field("scCountry", "country", "bu_f_country", "bu_hint_country")}${this.field("scCurrency", "currency", "bu_f_currency", "bu_hint_currency")}${this.field("scTerms", "terms", "bu_field_terms", "bu_hint_terms", "numeric")}
      ${this.field("scIban", "iban", "bu_f_iban", "bu_hint_iban")}${this.field("scHolder", "holder", "bu_f_holder", "bu_hint_legal")}${this.field("scCats", "cats", "sc_f_categories", "sc_hint_categories")}</div>
      <div class="acl-acts">${this.btn("register", "acl_save", "primary")}${E.regs.length ? "" : this.btn("sample", "bu_load_sample")}</div></section>`;
        return `${this.top("st_registration", "sc_reg_rule")}${tick}${review}
      ${rows.length ? this.table(["sc_f_supplier", "sc_col_checks", "sc_col_screening", "sc_col_certificates", "sc_col_standing", "of_col_action"], rows) : ""}
      ${partner}${E.regs.length ? `<section class="of-form"><h2>${scEsc(this.t("sc_add_certs"))}</h2><p class="note">${scEsc(this.t("sc_cert_rule"))}</p>${this.grid("ce", this.ceCols()).html(this.c.t, scEsc, "of:sc:grid")}<div class="acl-acts">${this.btn("savecerts", "crl_check_add", "primary")}</div></section>` : ""}${form}`;
    }
    // ---- sourcing events, sealed bids, evaluation and award (PRC-002) --------------------------------------------------------------
    clCols() { return [{ key: "sku", label: "so_f_item", kind: "text", hint: "sc_hint_sku" }, { key: "qty", label: "so_f_qty", kind: "amount", hint: "of_hint_qty" }, { key: "unit", label: "wh_f_unit", kind: "choice", options: ["each", "kg", "l", "m", "box", "pack", "hour"].map((u) => [u, this.t(`wh_u_${u}`)]) }]; }
    crCols() { return [{ key: "key", label: "sc_f_criterion", kind: "text", hint: "sc_hint_criterion" }, { key: "weight", label: "sc_f_weight", kind: "amount", hint: "sc_hint_weight" }]; }
    eventsPage() {
        const E = this.S;
        const list = E.events.slice().reverse().map((e) => [`<strong>${scEsc(e.id)}</strong><br><span class="note">${scEsc(e.title)}</span>`, scEsc(this.t(`sc_k_${e.kind}`)), scEsc(e.closes), scEsc(this.t(`sc_e_${e.state}`)), scEsc(String(E.received(e.id).length)), this.acts([this.btn(`evopen:${e.id}`, this.open === `evopen:${e.id}` ? "sc_hide" : "acl_open_item", "link")])]);
        const id = this.open.startsWith("evopen:") ? this.open.slice(7) : "", ev = E.event(id);
        const form = `<section class="of-form"><h2>${scEsc(this.t("sc_new_event"))}</h2><div class="acl-form">${this.field("scTitle", "title", "sc_f_title", "sc_hint_title")}${this.select("scKind", "kind", "wh_f_kind", SOURCING.events.kinds.filter((k) => k !== "auction").map((k) => [k, this.t(`sc_k_${k}`)]))}${this.field("scCloses", "closes", "sc_f_closes", "of_hint_date")}${this.field("scPw", "pw", "sc_f_price_weight", "sc_hint_price_weight", "decimal")}</div>
      <h3>${scEsc(this.t("sc_what_wanted"))}</h3>${this.grid("cl", this.clCols()).html(this.c.t, scEsc, "of:sc:grid")}<h3>${scEsc(this.t("sc_criteria"))}</h3><p class="note">${scEsc(this.t("sc_weights_rule"))}</p>${this.grid("cr", this.crCols()).html(this.c.t, scEsc, "of:sc:grid")}
      <div class="acl-acts">${this.btn("newevent", "acl_save", "primary")}</div></section>`;
        return `${this.top("st_sourcing", "sc_events_rule")}${list.length ? this.table(["sc_col_event", "wh_f_kind", "sc_f_closes", "sc_col_state", "sc_col_bids", "of_col_action"], list, [4]) : `<p class="note">${scEsc(this.t("so_none"))}</p>`}${ev ? this.eventDetail(ev) : ""}${form}`;
    }
    eventDetail(e) {
        const E = this.S, parts = [], who = this.who;
        parts.push(`<h2>${scEsc(e.id)} · ${scEsc(e.title)}</h2><p class="note">${scEsc(this.t("sc_weights_line", { price: scBp(e.priceWeight), rest: e.criteria.map((c) => `${c.key} ${scBp(c.weight)}`).join(", ") || "—" }))}</p>`);
        parts.push(this.table(["so_f_item", "so_f_qty", "wh_f_unit"], e.lines.map((l) => [scEsc(l.sku), scEsc(scQty(l.qty)), scEsc(this.t(`wh_u_${l.unit}`))]), [1]));
        if (e.state === "draft") {
            const opts = this.regOpts(true).filter(([r]) => !e.invited.includes(r));
            parts.push(`<p>${scEsc(this.t("sc_invited", { names: e.invited.map(this.regName).join(", ") || "—" }))}</p>${opts.length ? `<div class="acl-form">${this.select("scInvite", "invite", "sc_f_supplier", opts)}</div>` : ""}<div class="acl-acts">${opts.length ? this.btn(`invite:${e.id}`, "sc_invite") : ""}${this.btn(`publish:${e.id}`, "sc_publish", "primary")}${this.btn(`cancelopen:${e.id}`, "sc_cancel_event", "link")}</div>`);
        }
        else
            parts.push(`<p>${scEsc(this.t("sc_invited", { names: e.invited.map(this.regName).join(", ") }))}</p>`);
        const rec = E.received(e.id);
        if (["open", "closed"].includes(e.state)) {
            parts.push(`<h3>${scEsc(this.t("sc_sealed"))}</h3><p class="note">${scEsc(this.t("sc_sealed_rule"))}</p>${rec.length ? this.table(["sc_f_supplier", "sc_col_received", "sc_col_version", "sc_col_fingerprint"], rec.map((x) => [scEsc(this.regName(x.reg)), scEsc(x.at), scEsc(String(x.version)), `<code>${scEsc(x.fingerprint)}</code>`])) : `<p class="note">${scEsc(this.t("sc_no_bids"))}</p>`}`);
            const sup = e.invited.map((r) => [r, this.regName(r)]);
            parts.push(`<section class="of-form"><h3>${scEsc(this.t("sc_supplier_side"))}</h3><p class="note">${scEsc(this.t("sc_supplier_side_note"))}</p><div class="acl-form">${this.select("scBidder", "bidder", "sc_f_supplier", sup)}${e.lines.map((l, i) => this.field(`scBid${i}`, `bid${i}`, "sc_f_unit_price_for", "sc_hint_price", "decimal", { item: l.sku })).join("")}</div><div class="acl-acts">${this.btn(`bid:${e.id}`, "sc_send_bid", "primary")}</div></section>`);
            const others = ACC_PEOPLE.filter((p) => p.id !== who).map((p) => [p.id, this.t(p.name)]);
            parts.push(`<section class="of-form"><h3>${scEsc(this.t("sc_opening"))}</h3><p class="note">${scEsc(this.t("sc_opening_rule"))}</p><div class="acl-form">${this.select("scWitness", "witness", "sc_f_witness", others)}</div><div class="acl-acts">${this.btn(`open:${e.id}`, "sc_open_bids", "primary")}${this.btn(`cancelopen:${e.id}`, "sc_cancel_event", "link")}</div></section>`);
        }
        if (["opened", "awarded"].includes(e.state)) {
            parts.push(`<p class="note">${scEsc(this.t("sc_opened_by", { who: this.nameOf(e.opener ?? ""), witness: this.nameOf(e.witness ?? ""), date: e.openedAt ?? "" }))}</p>`);
            const bids = E.bids(e.id) ?? [];
            parts.push(this.tableWords([this.t("sc_f_supplier"), ...e.lines.map((l) => this.t("sc_col_price_of", { item: l.sku })), this.t("sc_col_total")], bids.map((b) => [scEsc(this.regName(b.reg)), ...b.lines.map((l) => this.m(l.price)), this.m(b.total)]), [...e.lines.map((_, i) => i + 1), e.lines.length + 1]));
            if (e.state === "opened") {
                const declared = who in e.conflicts;
                const conflict = declared ? `<p class="note">${scEsc(this.t("sc_declared", { names: e.conflicts[who].map(this.regName).join(", ") || this.t("sc_no_conflict") }))}</p>`
                    : `<section class="of-form"><h3>${scEsc(this.t("sc_declare"))}</h3><p class="note">${scEsc(this.t("sc_declare_rule"))}</p><div class="acl-form">${this.select("scConflict", "conflict", "sc_f_conflict", [["", this.t("sc_no_conflict")], ...bids.map((b) => [b.reg, this.regName(b.reg)])])}</div><div class="acl-acts">${this.btn(`declare:${e.id}`, "sc_declare_save", "primary")}</div></section>`;
                parts.push(conflict);
                if (declared && e.criteria.length) {
                    const scale = Array.from({ length: SOURCING.evaluation.score_max + 1 }, (_, i) => [String(i), String(i)]);
                    const rows = bids.filter((b) => !e.conflicts[who].includes(b.reg)).map((b) => [scEsc(this.regName(b.reg)), ...e.criteria.map((c) => {
                            const k = `s:${b.reg}:${c.key}`, have = e.scores.find((s) => s.evaluator === who && s.reg === b.reg && s.key === c.key);
                            this.f[k] ??= have ? String(have.score) : "";
                            return `<select aria-label="${scEsc(`${this.regName(b.reg)} · ${c.key}`)}" data-in="of:sc:f:${scEsc(k)}"><option value="">—</option>${scale.map(([v]) => `<option value="${v}"${this.f[k] === v ? " selected" : ""}>${v}</option>`).join("")}</select>`;
                        })]);
                    parts.push(`<section class="of-form"><h3>${scEsc(this.t("sc_your_scores"))}</h3><p class="note">${scEsc(this.t("sc_scores_rule", { max: SOURCING.evaluation.score_max }))}</p>${this.tableWords([this.t("sc_f_supplier"), ...e.criteria.map((c) => c.key)], rows)}<div class="acl-acts">${this.btn(`score:${e.id}`, "acl_save", "primary")}</div></section>`);
                }
            }
            const rk = E.rank(e.id);
            parts.push(`<h3>${scEsc(this.t("sc_ranking"))}</h3><p class="note">${scEsc(this.t("sc_ranking_rule"))}</p>${this.tableWords([this.t("sc_col_rank"), this.t("sc_f_supplier"), this.t("sc_col_total"), this.t("sc_col_price_points"), ...e.criteria.map((c) => c.key), this.t("sc_col_points")], rk.map((r, i) => [String(i + 1), scEsc(this.regName(r.reg)), this.m(r.total), scEsc(String(r.pricePoints)), ...e.criteria.map((c) => scEsc(String(r.criteriaPoints[c.key] ?? 0))), `<strong>${scEsc(String(r.points))}</strong>`]), [0, 2, 3, ...e.criteria.map((_, i) => i + 4), e.criteria.length + 4])}`);
            if (e.state === "opened") {
                const recd = e.recommended ? `<p>${scEsc(this.t("sc_recommended", { name: this.regName(e.recommended.reg), who: this.nameOf(e.recommended.by) }))}${e.recommended.reason ? ` · ${scEsc(e.recommended.reason)}` : ""}</p>` : "";
                parts.push(`<section class="of-form"><h3>${scEsc(this.t("sc_recommend"))}</h3>${recd}<div class="acl-form">${this.select("scRec", "rec", "sc_f_supplier", rk.map((r) => [r.reg, this.regName(r.reg)]))}${this.field("scRecWhy", "recwhy", "so_f_reason", "sc_hint_rec_reason")}</div><div class="acl-acts">${this.btn(`recommend:${e.id}`, "sc_recommend", "primary")}</div></section>`);
                if (e.recommended) {
                    const kinds = SOURCING.agreements.kinds.map((k) => [k, this.t(`sc_a_${k}`)]);
                    parts.push(`<section class="of-form"><h3>${scEsc(this.t("sc_award"))}</h3><p class="note">${scEsc(this.t("sc_award_rule"))}</p><div class="acl-form">${this.select("scAwKind", "awkind", "wh_f_kind", kinds)}${this.field("scAwFrom", "awfrom", "sc_f_from", "of_hint_date")}${this.field("scAwTo", "awto", "sc_f_to", "of_hint_date")}${this.field("scAwCap", "awcap", "sc_f_cap", "sc_hint_cap", "decimal")}</div><div class="acl-acts">${e.recommended.by === this.who ? this.why("so_why_own") : this.btn(`award:${e.id}`, "sc_approve_award", "primary")}</div></section>`);
                }
            }
            else
                parts.push(`<p>${scEsc(this.t("sc_awarded", { name: this.regName(e.recommended?.reg ?? ""), who: this.nameOf(e.awardedBy ?? ""), no: e.agreement ?? "" }))}</p>`);
        }
        if (e.state === "cancelled")
            parts.push(`<p>${scEsc(this.t("sc_cancelled_why", { why: e.cancelWhy }))}</p>`);
        if (this.open === `evopen:${e.id}` && this.f["cancelfor"] === e.id)
            parts.push(`<section class="of-form"><h3>${scEsc(this.t("sc_cancel_event"))}</h3>${this.field("scCancelWhy", "cancelwhy", "so_f_reason", "sc_hint_cancel")}<div class="acl-acts">${this.btn(`cancel:${e.id}`, "sc_cancel_event", "primary")}${this.btn(`cancelno:${e.id}`, "crl_cancel")}</div></section>`);
        return `<section class="of-panel">${parts.join("")}</section>`;
    }
    // ---- agreements, release orders, change orders and the catalogue (PRC-003) ----------------------------------------------------
    agCols() { return [{ key: "sku", label: "so_f_item", kind: "text", hint: "sc_hint_sku" }, { key: "price", label: "sc_col_unit_price", kind: "amount", hint: "sc_hint_price" }, { key: "unit", label: "wh_f_unit", kind: "choice", options: ["each", "kg", "l", "m", "box", "pack", "hour"].map((u) => [u, this.t(`wh_u_${u}`)]) }]; }
    rlCols() {
        const a = this.S.agreement(this.val("relagr", this.agrOpts()));
        return [{ key: "sku", label: "so_f_item", kind: "choice", options: (a?.lines ?? []).map((l) => [l.sku, `${l.sku} · ${this.c.money(l.price)}`]) }, { key: "qty", label: "so_f_qty", kind: "amount", hint: "of_hint_qty" }];
    }
    agrOpts() { return this.S.agreements.map((a) => [a.id, `${a.id} · ${this.regName(a.reg)}`]); }
    agreementsPage() {
        const E = this.S, day = this.day, renew = E.renewals(day).map((a) => a.id);
        const ags = E.agreements.map((a) => [`<strong>${scEsc(a.id)}</strong>${a.event ? `<br><span class="note">${scEsc(this.t("sc_from_event", { no: a.event }))}</span>` : ""}`, scEsc(this.regName(a.reg)), scEsc(this.t(`sc_a_${a.kind}`)),
            `${scEsc(a.from)} – ${scEsc(a.to)}${renew.includes(a.id) ? `<br>${this.why("sc_renew_soon")}` : !E.inForce(a, day) ? `<br><span class="note">${scEsc(this.t("sc_not_in_force"))}</span>` : ""}`,
            a.cap === null ? "—" : this.m(a.cap), this.m(a.used), scEsc(String(a.version))]);
        const rels = E.releases.slice().reverse().map((r) => {
            const got = r.received.reduce((s, x) => s + x.good + x.bad, 0), all = r.lines.reduce((s, l) => s + l.qty, 0);
            return [`<strong>${scEsc(r.id)}</strong><br><span class="note">${scEsc(r.agreement)} · v${r.version}</span>`, scEsc(r.lines.map((l) => `${l.sku} × ${scQty(l.qty)} @ ${this.c.money(l.price)}`).join(", ")), this.m(r.value), scEsc(r.day), scEsc(r.due),
                scEsc(this.t("sc_got_of", { got: scQty(got), of: scQty(all) })), got < all ? this.acts([this.btn(`rcvopen:${r.id}`, "bu_receive", "link")]) : ""];
        });
        const rcv = this.open.startsWith("rcvopen:") ? this.open.slice(8) : "";
        const rcvForm = rcv ? `<section class="of-form"><h2>${scEsc(this.t("bu_receive_title", { no: rcv }))}</h2><div class="acl-form">${this.field("scRcDay", "rcday", "sc_f_day", "of_hint_date")}${this.field("scRcGood", "rcgood", "sc_f_accepted", "of_hint_qty", "decimal")}${this.field("scRcBad", "rcbad", "sc_f_refused", "of_hint_qty", "decimal")}</div><div class="acl-acts">${this.btn(`receive:${rcv}`, "acl_save", "primary")}${this.btn("close", "crl_cancel")}</div></section>` : "";
        const waiting = E.changes.filter((c) => c.state === "waiting").map((c) => [scEsc(c.id), scEsc(c.agreement), scEsc(`${this.t(`sc_cf_${c.field}`)}${c.sku ? ` · ${c.sku}` : ""}: ${c.field === "price" || c.field === "cap" ? (c.value === null ? "—" : this.c.money(c.value)) : String(c.value)}`), scEsc(c.reason), scEsc(this.nameOf(c.by)),
            this.acts(c.by === this.who ? [this.why("so_why_own")] : [this.btn(`chgok:${c.id}`, "sc_approve", "primary"), this.btn(`chgno:${c.id}`, "sc_turn_down", "link")])]);
        const field = this.val("chfield", [["price", ""]]), agOpts = this.agrOpts();
        const chg = agOpts.length ? `<section class="of-form"><h2>${scEsc(this.t("sc_change_orders"))}</h2><p class="note">${scEsc(this.t("sc_change_rule"))}</p>${waiting.length ? this.table(["sc_col_change", "sc_col_agreement", "sc_col_what", "so_f_reason", "bu_col_asked_by", "of_col_action"], waiting) : ""}
      <div class="acl-form">${this.select("scChAgr", "chagr", "sc_col_agreement", agOpts)}${this.select("scChField", "chfield", "bu_f_field", ["price", "to", "cap"].map((k) => [k, this.t(`sc_cf_${k}`)]))}${field === "price" ? this.field("scChSku", "chsku", "so_f_item", "sc_hint_sku") : ""}${this.field("scChVal", "chval", "sc_f_new_value", field === "to" ? "of_hint_date" : "sc_hint_price", field === "to" ? "text" : "decimal")}${this.field("scChWhy", "chwhy", "so_f_reason", "sc_hint_change_reason")}</div><div class="acl-acts">${this.btn("askchange", "bu_ask_change", "primary")}</div></section>` : "";
        const rel = agOpts.length ? `<section class="of-form"><h2>${scEsc(this.t("sc_new_release"))}</h2><p class="note">${scEsc(this.t("sc_release_rule"))}</p><div class="acl-form">${this.select("scRelAgr", "relagr", "sc_col_agreement", agOpts)}${this.field("scRelDue", "reldue", "sc_f_due", "of_hint_date")}</div>${this.grid("rl", this.rlCols()).html(this.c.t, scEsc, "of:sc:grid")}<div class="acl-acts">${this.btn("release", "sc_make_release", "primary")}</div></section>` : "";
        const regs = this.regOpts(true);
        const direct = regs.length ? `<section class="of-form"><h2>${scEsc(this.t("sc_new_agreement"))}</h2><p class="note">${scEsc(this.t("sc_direct_rule"))}</p><div class="acl-form">${this.select("scAgReg", "agreg", "sc_f_supplier", regs)}${this.select("scAgKind", "agkind", "wh_f_kind", SOURCING.agreements.kinds.map((k) => [k, this.t(`sc_a_${k}`)]))}${this.field("scAgFrom", "agfrom", "sc_f_from", "of_hint_date")}${this.field("scAgTo", "agto", "sc_f_to", "of_hint_date")}${this.field("scAgCap", "agcap", "sc_f_cap", "sc_hint_cap", "decimal")}${this.select("scAgOk", "agok", "sc_f_approver", ACC_PEOPLE.filter((p) => p.id !== this.who).map((p) => [p.id, this.t(p.name)]))}</div>${this.grid("ag", this.agCols()).html(this.c.t, scEsc, "of:sc:grid")}<div class="acl-acts">${this.btn("direct", "acl_save", "primary")}</div></section>` : "";
        const cat = E.catalogue(day).map((l) => [scEsc(l.sku), this.m(l.price), scEsc(this.t(`wh_u_${l.unit}`)), scEsc(this.regName(l.reg)), scEsc(l.agreement)]);
        return `${this.top("st_agreements", "sc_agreements_rule")}${ags.length ? this.table(["sc_col_agreement", "sc_f_supplier", "wh_f_kind", "sc_col_dates", "sc_f_cap", "sc_col_used", "sc_col_version"], ags, [4, 5, 6]) : `<p class="note">${scEsc(this.t("so_none"))}</p>`}
      <h2>${scEsc(this.t("sc_catalogue"))}</h2><p class="note">${scEsc(this.t("sc_catalogue_rule"))}</p>${cat.length ? this.table(["so_f_item", "sc_col_unit_price", "wh_f_unit", "sc_f_supplier", "sc_col_agreement"], cat, [1]) : `<p class="note">${scEsc(this.t("so_none"))}</p>`}
      ${rel}${rcvForm}${rels.length ? `<h2>${scEsc(this.t("sc_releases"))}</h2>${this.table(["sc_col_release", "bu_col_lines", "of_col_amount", "sc_f_day", "sc_f_due", "sc_col_in", "of_col_action"], rels, [2])}` : ""}${chg}${direct}`;
    }
    // ---- spend, concentration and scorecards (PRC-005) ---------------------------------------------------------------------------------
    spendPage() {
        const E = this.S, y = this.day.slice(0, 4), from = this.f["spfrom"] || `${y}-01-01`, to = this.f["spto"] || `${y}-12-31`, sp = E.spend(from, to);
        const sup = sp.bySupplier.map((x) => [scEsc(this.regName(x.reg)), this.m(x.value), scEsc(scBp(x.share)), x.flagged ? this.why("sc_concentrated") : ""]);
        const item = sp.byItem.map((x) => [scEsc(x.sku), this.m(x.value), scEsc(String(x.suppliers)), x.singleSource ? this.why("sc_single_source") : ""]);
        const cards = E.regs.filter((r) => r.state === "approved").map((r) => { const s = E.scorecard(r.id); return [scEsc(r.name), scEsc(scBp(s.on_time)), scEsc(scBp(s.quality)), scEsc(scBp(s.response)), `<strong>${scEsc(scBp(s.overall))}</strong>`, scEsc(String(s.deliveries))]; });
        const w = SOURCING.spend.scorecard;
        return `${this.top("st_spend", "sc_spend_rule")}<div class="acl-form">${this.field("scSpFrom", "spfrom", "sc_f_from", "of_hint_date")}${this.field("scSpTo", "spto", "sc_f_to", "of_hint_date")}</div><div class="acl-acts">${this.btn("spend", "sc_show")}</div>
      <p><strong>${scEsc(this.t("sc_spend_total", { amount: this.c.money(sp.total), from, to }))}</strong></p>
      <h2>${scEsc(this.t("sc_by_supplier"))}</h2><p class="note">${scEsc(this.t("sc_concentration_rule", { share: scBp(SOURCING.spend.concentration_bps) }))}</p>${sup.length ? this.table(["sc_f_supplier", "of_col_amount", "sc_col_share", "bu_col_flags"], sup, [1, 2]) : `<p class="note">${scEsc(this.t("so_none"))}</p>`}
      <h2>${scEsc(this.t("sc_by_item"))}</h2>${item.length ? this.table(["so_f_item", "of_col_amount", "sc_col_suppliers", "bu_col_flags"], item, [1, 2]) : `<p class="note">${scEsc(this.t("so_none"))}</p>`}
      <h2>${scEsc(this.t("sc_scorecards"))}</h2><p class="note">${scEsc(this.t("sc_scorecard_rule", { a: scBp(w.on_time), b: scBp(w.quality), c: scBp(w.response) }))}</p>${cards.length ? this.table(["sc_f_supplier", "sc_col_on_time", "sc_col_quality", "sc_col_response", "sc_col_overall", "sc_col_deliveries"], cards, [1, 2, 3, 4, 5]) : ""}`;
    }
    // ---- the sample ------------------------------------------------------------------------------------------------------------
    loadSample() {
        const E = this.E, real = this.c.today, back = (n) => fromDayNumber(dayNumber(real) - n), ahead = (n) => fromDayNumber(dayNumber(real) + n);
        const IBAN = "GB33 BUKB 2020 1555 5555 55", names = ["sc_sample_s1", "sc_sample_s2", "sc_sample_s3", "sc_sample_s4", "sc_sample_s5"];
        this.day = back(60);
        names.forEach((n, i) => {
            const name = this.t(n);
            E.register({ name, legal_name: `${name} Ltd`, tax_id: `GB10000${i}1`, country: "GB", currency: glCountryDefaults("GB")?.currency ?? "", terms: 30, bank: { iban: IBAN, holder: `${name} Ltd` }, categories: [this.t("sc_sample_category")] }, "u-amina");
            E.tick(name, "tax_registration", `LODOC-${1001 + i}`, "u-amina");
            E.tick(name, "bank_letter", `LODOC-${1101 + i}`, "u-amina");
            const s = E.screen(name);
            if (s.ok)
                E.screeningAnswer(s.id, "clear");
            E.addCertificate(name, { kind: "quality", number: `Q-${100 + i}`, expires: i === 2 ? ahead(20) : ahead(400) });
            E.approve(name, "u-jean");
        });
        const late = this.t("sc_sample_s6");
        E.register({ name: late, legal_name: `${late} Ltd`, tax_id: "GB1000061", country: "GB", currency: glCountryDefaults("GB")?.currency ?? "", terms: 30, bank: null, categories: [] }, "u-amina");
        const sc = E.screen(late);
        if (sc.ok)
            E.screeningAnswer(sc.id, "possible_match");
        const [s1, s2, s3, s4] = names.map((n) => E.reg(this.t(n)).id);
        const ev = E.createEvent({ title: this.t("sc_sample_event"), kind: "rfq", lines: [{ sku: "DOCK-1", qty: 200_000, unit: "each" }], closes: back(50), priceWeight: 7000, criteria: [{ key: this.t("sc_sample_quality"), weight: 3000 }] }, "u-amina");
        for (const r of [s1, s2, s3, s4])
            E.invite(ev.id, r);
        E.publish(ev.id, "u-amina");
        E.bid(ev.id, s1, [{ price: 12_000 }]);
        E.bid(ev.id, s2, [{ price: 11_500 }]);
        E.bid(ev.id, s3, [{ price: 11_800 }]);
        this.day = back(49);
        E.open(ev.id, "u-amina", "u-jean");
        E.declare(ev.id, "u-amina", []);
        E.declare(ev.id, "u-jean", []);
        const q = this.t("sc_sample_quality");
        [[s1, 8, 9], [s2, 6, 7], [s3, 9, 8]].forEach(([r, a, b]) => { E.score(ev.id, "u-amina", r, q, a); E.score(ev.id, "u-jean", r, q, b); });
        E.recommend(ev.id, E.rank(ev.id)[0].reg, "u-amina");
        E.award(ev.id, "u-jean", { kind: "framework", from: back(45), to: ahead(300), cap: 5_000_000 });
        const direct = E.directAgreement({ kind: "contract", reg: s4, lines: [{ sku: "CABLE-1M", price: 480, unit: "each" }], from: back(45), to: ahead(40), cap: null }, "u-amina", "u-jean");
        this.day = back(40);
        const r1 = E.release("AGR-1001", [{ sku: "DOCK-1", qty: 50_000 }], back(30), "u-amina");
        this.day = back(35);
        const r2 = direct.ok ? E.release(direct.id, [{ sku: "CABLE-1M", qty: 200_000 }], back(25), "u-amina") : { ok: false };
        if (r1.ok)
            E.receiveRelease(r1.id, back(31), 49_000, 1_000);
        if (r2.ok && "id" in r2)
            E.receiveRelease(r2.id, back(22), 200_000, 0);
        const ev2 = E.createEvent({ title: this.t("sc_sample_event2"), kind: "rfp", lines: [{ sku: "DESK-1", qty: 40_000, unit: "each" }], closes: ahead(10), priceWeight: 6000, criteria: [{ key: q, weight: 4000 }] }, "u-amina");
        this.day = real;
        if (ev2.ok) {
            for (const r of [s1, s2, s3])
                E.invite(ev2.id, r);
            E.publish(ev2.id, "u-amina");
            E.bid(ev2.id, s1, [{ price: 25_000 }]);
            E.bid(ev2.id, s3, [{ price: 24_000 }]);
        }
        E.askChange("AGR-1001", "price", 11_200, "u-amina", this.t("sc_sample_change"), "DOCK-1");
        this.sampleOn = true;
    }
    // ---- acting ----------------------------------------------------------------------------------------------------------------
    act(a) {
        if (!a.startsWith("of:sc:"))
            return false;
        const parts = a.split(":"), k = parts[2] ?? "", v = parts[3] ?? "", who = this.who, E = this.E;
        this.day = this.c.today;
        if (k !== "grid")
            this.note = null;
        if (k === "sample") {
            if (!E.regs.length)
                this.loadSample();
        }
        else if (k === "go")
            this.jump = v;
        else if (k === "close")
            this.open = "";
        else if (k === "grid") {
            const g = this.gridById(v);
            if (g) {
                const n = g.act(parts.slice(3).join(":"));
                if (n > 0)
                    this.note = { ok: true, text: this.t("of_grid_added", { n }) };
            }
        }
        else if (k === "register") {
            const iban = (this.f["iban"] ?? "").trim(), terms = Number.parseInt(this.f["terms"] ?? "", 10);
            const r = E.register({ name: this.f["name"] ?? "", legal_name: this.f["legal"] ?? "", tax_id: this.f["tax"] ?? "", country: (this.f["country"] ?? "").trim().toUpperCase(), currency: (this.f["currency"] ?? "").trim().toUpperCase() || (glCountryDefaults((this.f["country"] ?? "").trim())?.currency ?? ""), terms: Number.isNaN(terms) ? -1 : terms,
                bank: iban ? { iban, holder: this.f["holder"] ?? "" } : null, categories: (this.f["cats"] ?? "").split(",") }, who);
            this.said(r, "sc_ok_registered", { no: r.id ?? "" });
            if (r.ok)
                for (const x of ["name", "legal", "tax", "country", "currency", "terms", "iban", "holder", "cats"])
                    this.f[x] = "";
        }
        else if (k === "tickopen" || k === "reviewopen")
            this.open = `${k}:${v}`;
        else if (k === "tick") {
            const r = E.tick(v, (this.f["check"] ?? "tax_registration"), this.f["ref"] ?? "", who);
            this.said(r, "acl_ok_kept");
            if (r.ok) {
                this.open = "";
                this.f["ref"] = "";
            }
        }
        else if (k === "screen")
            this.said(E.screen(v), "sc_ok_screening");
        else if (k === "answer")
            this.said(E.screeningAnswer(v, (parts[4] ?? "clear")), "acl_ok_kept");
        else if (k === "reviewclear" || k === "reviewno") {
            const r = E.reviewMatch(v, k === "reviewclear", this.f["rvwhy"] ?? "", who);
            this.said(r, "acl_ok_kept");
            if (r.ok) {
                this.open = "";
                this.f["rvwhy"] = "";
            }
        }
        else if (k === "approve")
            this.said(E.approve(v, who), "bu_ok_supplier_approved");
        else if (k === "revalidate")
            this.said(E.revalidate(v, who), "sc_ok_revalidated");
        else if (k === "savecerts") {
            const g = this.grid("ce", this.ceCols()), keep = [];
            let n = 0, why = "";
            for (const r of g.filled()) {
                const res = E.addCertificate(r["reg"] || E.regs[0]?.id || "", { kind: (r["kind"] || "quality"), number: r["number"] ?? "", expires: (r["expires"] ?? "").trim() });
                if (res.ok)
                    n++;
                else {
                    keep.push(r);
                    why ||= res.why ?? "";
                }
            }
            g.rows = keep;
            if (!keep.length)
                g.reset(1);
            this.note = why ? { ok: false, text: this.t(why) } : { ok: true, text: this.t("crl_added", { n }) };
        }
        else if (k === "newevent") {
            const pw = parseAmount((this.f["pw"] ?? "").trim(), 2), lines = this.grid("cl", this.clCols()).filled().map((r) => ({ sku: (r["sku"] ?? "").trim(), qty: this.qty(r["qty"]) ?? -1, unit: r["unit"] || "each" }));
            const criteria = this.grid("cr", this.crCols()).filled().map((r) => ({ key: (r["key"] ?? "").trim(), weight: parseAmount((r["weight"] ?? "").trim(), 2) ?? -1 }));
            const r = E.createEvent({ title: this.f["title"] ?? "", kind: (this.f["kind"] ?? "rfq"), lines, closes: (this.f["closes"] ?? "").trim(), priceWeight: pw ?? -1, criteria }, who);
            this.said(r, "sc_ok_event", { no: r.id ?? "" });
            if (r.ok) {
                this.open = `evopen:${r.id}`;
                this.cl.reset(1);
                this.cr.reset(1);
                this.f["title"] = "";
                this.f["closes"] = "";
                this.f["pw"] = "";
            }
        }
        else if (k === "evopen")
            this.open = this.open === `evopen:${v}` ? "" : `evopen:${v}`;
        else if (k === "invite")
            this.said(E.invite(v, this.f["invite"] ?? this.regOpts(true)[0]?.[0] ?? ""), "acl_ok_kept");
        else if (k === "publish")
            this.said(E.publish(v, who), "sc_ok_published");
        else if (k === "bid") {
            const e = E.event(v), lines = (e?.lines ?? []).map((_, i) => ({ price: this.money(this.f[`bid${i}`]) ?? -1 }));
            const r = E.bid(v, this.f["bidder"] ?? e?.invited[0] ?? "", lines);
            this.said(r, "sc_ok_bid", { fp: r.id ?? "" });
            if (r.ok)
                (e?.lines ?? []).forEach((_, i) => { this.f[`bid${i}`] = ""; });
        }
        else if (k === "open")
            this.said(E.open(v, who, this.f["witness"] ?? ACC_PEOPLE.find((p) => p.id !== who)?.id ?? ""), "sc_ok_opened");
        else if (k === "declare")
            this.said(E.declare(v, who, this.f["conflict"] ? [this.f["conflict"]] : []), "acl_ok_kept");
        else if (k === "score") {
            const e = E.event(v);
            let why = "", n = 0;
            for (const [key, val] of Object.entries(this.f)) {
                if (!key.startsWith("s:") || val === "")
                    continue;
                const [, reg, crit] = key.split(":");
                if (!e?.criteria.some((c) => c.key === crit) || !E.received(v).some((x) => x.reg === reg))
                    continue;
                const r = E.score(v, who, reg, crit, Number(val));
                if (r.ok)
                    n++;
                else
                    why ||= r.why ?? "";
            }
            this.note = why ? { ok: false, text: this.t(why) } : { ok: true, text: this.t("sc_ok_scored", { n }) };
        }
        else if (k === "recommend") {
            const rk = E.rank(v);
            this.said(E.recommend(v, this.f["rec"] ?? rk[0]?.reg ?? "", who, this.f["recwhy"] ?? ""), "acl_ok_kept");
        }
        else if (k === "award") {
            const cap = (this.f["awcap"] ?? "").trim() ? this.money(this.f["awcap"]) : null;
            const r = E.award(v, who, { kind: (this.f["awkind"] ?? "contract"), from: (this.f["awfrom"] ?? "").trim(), to: (this.f["awto"] ?? "").trim(), cap: (this.f["awcap"] ?? "").trim() && cap === null ? -1 : cap });
            this.said(r, "sc_ok_awarded", { no: r.id ?? "" });
        }
        else if (k === "cancelopen") {
            this.open = `evopen:${v}`;
            this.f["cancelfor"] = v;
        }
        else if (k === "cancelno")
            this.f["cancelfor"] = "";
        else if (k === "cancel") {
            const r = E.cancel(v, who, this.f["cancelwhy"] ?? "");
            this.said(r, "sc_ok_cancelled");
            if (r.ok) {
                this.f["cancelfor"] = "";
                this.f["cancelwhy"] = "";
            }
        }
        else if (k === "direct") {
            const g = this.grid("ag", this.agCols()), lines = g.filled().map((r) => ({ sku: (r["sku"] ?? "").trim(), price: this.money(r["price"]) ?? -1, unit: r["unit"] || "each" }));
            const cap = (this.f["agcap"] ?? "").trim() ? (this.money(this.f["agcap"]) ?? -1) : null, regs = this.regOpts(true);
            const r = E.directAgreement({ kind: (this.f["agkind"] ?? "contract"), reg: this.f["agreg"] ?? regs[0]?.[0] ?? "", lines, from: (this.f["agfrom"] ?? "").trim(), to: (this.f["agto"] ?? "").trim(), cap }, who, this.f["agok"] ?? ACC_PEOPLE.find((p) => p.id !== who)?.id ?? "");
            this.said(r, "sc_ok_agreement", { no: r.id ?? "" });
            if (r.ok)
                g.reset(1);
        }
        else if (k === "release") {
            const g = this.grid("rl", this.rlCols()), first = this.rlCols()[0].options?.[0]?.[0] ?? "";
            const r = E.release(this.val("relagr", this.agrOpts()), g.filled().map((x) => ({ sku: x["sku"] || first, qty: this.qty(x["qty"]) ?? -1 })), (this.f["reldue"] ?? "").trim(), who);
            this.said(r, "sc_ok_release", { no: r.id ?? "", amount: this.c.money(r.value ?? 0) });
            if (r.ok)
                g.reset(1);
        }
        else if (k === "rcvopen") {
            this.open = `rcvopen:${v}`;
            this.f["rcday"] = this.day;
            this.f["rcgood"] = "";
            this.f["rcbad"] = "0";
        }
        else if (k === "receive") {
            const g = this.qty(this.f["rcgood"]) ?? -1, b = this.qty(this.f["rcbad"] || "0") ?? -1;
            const r = E.receiveRelease(v, (this.f["rcday"] ?? "").trim(), g, b);
            this.said(r, "acl_ok_kept");
            if (r.ok)
                this.open = "";
        }
        else if (k === "askchange") {
            const field = (this.f["chfield"] ?? "price"), raw = (this.f["chval"] ?? "").trim();
            const value = field === "to" ? raw : raw ? (this.money(raw) ?? -1) : null;
            const r = E.askChange(this.val("chagr", this.agrOpts()), field, value, who, this.f["chwhy"] ?? "", (this.f["chsku"] ?? "").trim());
            this.said(r, "bu_ok_change_waits");
            if (r.ok) {
                this.f["chval"] = "";
                this.f["chwhy"] = "";
            }
        }
        else if (k === "chgok" || k === "chgno")
            this.said(E.decideChange(v, k === "chgok", who), k === "chgok" ? "bu_ok_change_done" : "bu_ok_change_refused");
        else if (k === "spend")
            this.note = null;
        return true;
    }
    input(key, value) {
        if (!key.startsWith("of:sc:"))
            return false;
        const rest = key.slice(6);
        if (rest === "who") {
            if (ACC_PEOPLE.some((p) => p.id === value))
                this.who = value;
        }
        else if (rest.startsWith("f:")) {
            this.f[rest.slice(2)] = value;
            if (rest === "f:relagr")
                this.rl.reset(1);
        }
        else if (rest.startsWith("grid:"))
            this.gridById(rest.split(":")[1] ?? "")?.input(rest.slice(5), value);
        return true;
    }
}
