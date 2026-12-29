/** Buying and paying suppliers on screen (enterprise step 4a; catalog/p2p.v1.json): the supplier list with its checks and the
 *  second person's approval of changes (LynkAcc, ts/src/suplive.ts), purchase requests, orders, receipts and returns (LynkStock,
 *  ts/src/p2plive.ts) and paying suppliers (LynkAcc, ts/src/aplive.ts): payment runs with their bank file through the payment
 *  partner, remittances, money paid in advance, retention, supplier notes, repeating bills and cash needs. Pages are drawn only here
 *  from those engines; words live in web/office (prefix bu_). The host binds data-act (of:bu:...) and data-in (of:bu:...). */
import { glCountryDefaults } from "./glcore.js";
import { LiveSuppliers, bankKey } from "./suplive.js";
import { LiveProcure } from "./p2plive.js";
import { LiveAP, apMajorText } from "./aplive.js";
import { ACC_PEOPLE } from "./accview.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { dayNumber, fromDayNumber } from "./books.js";
export const BUY_PAGES = ["ap_suppliers", "st_buying", "ap_paying"];
const buEsc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const buQty = (q) => { const w = Math.trunc(q / 1000), f = Math.abs(q % 1000); return f ? `${w}.${String(f).padStart(3, "0").replace(/0+$/, "")}` : String(w); };
/** The five user states for a payment: prepared waits, the partner's answers as they are. */
const PAY_CHIP = { prepared: "queued", sent: "sent", accepted: "accepted", confirmed: "confirmed", failed: "failed" };
export class BuyView {
    c;
    who = "u-owner";
    note = null;
    sampleOn = false;
    open = "";
    sp = new DataGrid("sp", [], 0);
    rq = new DataGrid("rq", [], 0);
    f = {};
    boundTo = null;
    S;
    P;
    A;
    boundCo = "main";
    sets = new Map();
    constructor(c) {
        this.c = c;
    }
    /** Another company's suppliers and payments on its own books, for a group payment run (ts/src/grouppayview.ts); null when that
     *  company has no supplier list here yet. */
    engineOf(co, books) {
        this.bind();
        if (co === this.boundCo)
            return this.S.suppliers.length ? this.A : null;
        const k = this.sets.get(co);
        if (!k || !k.S.suppliers.length)
            return null;
        const b = books();
        k.S.use(b);
        k.P.use(b);
        k.A.use(b);
        return k.A;
    }
    t = (k, v) => this.c.t(k, v);
    m = (n) => buEsc(this.c.money(n));
    /** The engines follow LynkAcc's books: a new set of books (the sample) starts them again. */
    bind() {
        const b = this.c.books(), co = this.c.company?.() ?? "main";
        if (b === this.boundTo)
            return;
        const other = co !== this.boundCo, kept = other ? this.sets.get(co) : undefined;
        if (other && this.boundTo)
            this.sets.set(this.boundCo, { S: this.S, P: this.P, A: this.A });
        this.boundTo = b;
        this.boundCo = co;
        // another company of the group opens: its own suppliers, orders and payments come back with its own books
        if (kept) {
            this.S = kept.S;
            this.P = kept.P;
            this.A = kept.A;
            this.S.use(b);
            this.P.use(b);
            this.A.use(b);
            return;
        }
        this.S = new LiveSuppliers(ACC_PEOPLE, b, () => this.c.today);
        this.P = new LiveProcure(ACC_PEOPLE, b, this.c.stock(), this.S, () => this.c.today);
        this.A = new LiveAP(ACC_PEOPLE, b, this.S, () => this.c.today);
    }
    get sups() { this.bind(); return this.S; }
    get proc() { this.bind(); return this.P; }
    get ap() { this.bind(); return this.A; }
    // ---- parts -----------------------------------------------------------------------------------------------------------------
    people() {
        return `<label class="of-field acl-who" for="buWho"><span>${buEsc(this.t("acl_working_as"))}</span><select id="buWho" data-in="of:bu:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${buEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
    }
    top(page) {
        const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") })) : "";
        return `<h1>${buEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${buEsc(this.t("bu_sample_on"))}</span></p>` : ""}${this.people()}${n}`;
    }
    btn(act, word, cls = "secondary", vars) { return `<button class="${cls}" data-act="of:bu:${buEsc(act)}">${buEsc(this.t(word, vars))}</button>`; }
    field(id, key, label, hint, mode = "text") {
        return `<label class="of-field" for="${id}"><span>${buEsc(this.t(label))}</span><input id="${id}" data-in="of:bu:f:${key}" inputmode="${mode}" autocomplete="off" value="${buEsc(this.f[key] ?? "")}" placeholder="${buEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
    }
    select(id, key, label, opts) {
        const v = this.f[key] ?? opts[0]?.[0] ?? "";
        return `<label class="of-field" for="${id}"><span>${buEsc(this.t(label))}</span><select id="${id}" data-in="of:bu:f:${key}">${opts.map(([a, b]) => `<option value="${buEsc(a)}"${a === v ? " selected" : ""}>${buEsc(b)}</option>`).join("")}</select></label>`;
    }
    table(head, rows, num = []) {
        return `<div class="dg-wrap${head.length > 3 ? " acl-wide" : ""}"><table class="of-table of-stack"><thead><tr>${head.map((h, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${buEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${buEsc(this.t(head[i]))}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    said(r, okWord, vars = {}) { this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(r.why ?? "acl_why_state") }; }
    acts(list) { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
    supNames(approvedOnly = false) { return this.sups.suppliers.filter((s) => !approvedOnly || s.state === "approved").map((s) => [s.name, s.name]); }
    why(word) { return `<span class="of-why">${buEsc(this.t(word))}</span>`; }
    role = (who) => ACC_PEOPLE.find((p) => p.id === who)?.role ?? "";
    draw(page) {
        switch (page) {
            case "ap_suppliers": return this.suppliersPage();
            case "st_buying": return this.buyingPage();
            case "ap_paying": return this.payingPage();
            default: return "";
        }
    }
    empty(page) {
        return `${this.top(page)}<div class="of-empty"><p>${buEsc(this.t("bu_empty"))}</p><p class="note">${buEsc(this.t("bu_first"))}</p><div class="acl-acts">${this.btn("sample", "bu_load_sample", "primary")}${page === "ap_suppliers" ? "" : this.btn("go:ap_suppliers", "bu_add_suppliers")}</div></div>`;
    }
    // ---- Suppliers (AP-001, MDM-002) ---------------------------------------------------------------------------------------------
    spCols() {
        return [{ key: "name", label: "crl_f_name", kind: "text", hint: "bu_hint_supplier" }, { key: "legal", label: "bu_f_legal_name", kind: "text", hint: "bu_hint_legal" }, { key: "tax", label: "bu_f_tax_id", kind: "text", hint: "bu_hint_tax_id" },
            { key: "country", label: "bu_f_country", kind: "text", hint: "bu_hint_country" }, { key: "currency", label: "bu_f_currency", kind: "text", hint: "bu_hint_currency" }, { key: "terms", label: "acl_f_terms", kind: "amount", hint: "bu_hint_terms" },
            { key: "iban", label: "bu_f_iban", kind: "text", hint: "bu_hint_iban" }, { key: "account", label: "bu_f_account", kind: "text", hint: "bu_hint_account" }, { key: "code", label: "bu_f_bank_code", kind: "text", hint: "bu_hint_bank_code" }, { key: "holder", label: "bu_f_holder", kind: "text", hint: "bu_hint_legal" }];
    }
    grid(id, cols, fill = {}) {
        const old = this[id], g = new DataGrid(id, cols, 0, fill);
        g.rows = old.rows.length ? old.rows : [Object.fromEntries(cols.map((c) => [c.key, fill[c.key] ?? (c.kind === "choice" ? c.options?.[0]?.[0] ?? "" : "")]))];
        this[id] = g;
        return g;
    }
    bankFrom(r) {
        const iban = (r["iban"] ?? "").trim(), acct = (r["account"] ?? "").trim(), holder = (r["holder"] ?? "").trim() || (r["legal"] ?? "").trim();
        return iban ? { iban, holder } : acct ? { account: acct, bankCode: (r["code"] ?? "").trim(), holder } : null;
    }
    saveSuppliers() {
        const g = this.grid("sp", this.spCols(), { terms: "30" }), keep = [];
        let n = 0, why = "";
        for (const r of g.filled()) {
            const terms = Number.parseInt((r["terms"] ?? "").trim() || "30", 10);
            const res = this.sups.add({ name: r["name"] ?? "", legal_name: r["legal"] ?? "", tax_id: r["tax"] ?? "", country: (r["country"] ?? "").trim().toUpperCase(), currency: (r["currency"] ?? "").trim().toUpperCase() || glCountryDefaults((r["country"] ?? "").trim())?.currency || this.c.books().gl.entity.currency, terms: Number.isNaN(terms) ? -1 : terms, bank: this.bankFrom(r) }, this.who);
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
    suppliersPage() {
        const S = this.sups;
        const rows = S.suppliers.map((s) => {
            const k = bankKey(s.bank), flags = S.flags(s.id), a = [];
            if (s.state === "pending")
                a.push(s.addedBy === this.who ? this.why("so_why_own") : this.btn(`approve:${s.id}`, "of_do_approve", "primary"));
            a.push(this.btn(`change:${s.id}`, "bu_change", "link"));
            a.push(s.state === "blocked" ? this.btn(`unblock:${s.id}`, "bu_unblock", "link") : this.btn(`block:${s.id}`, "bu_block", "link"));
            return [`<strong>${buEsc(s.name)}</strong><br><span class="note">${buEsc(s.legal_name)}</span>`, buEsc(s.tax_id), buEsc(k ? `…${k.slice(-4)}` : this.t("bu_no_bank")), buEsc(this.t("acl_terms_days", { n: s.terms })),
                `${buEsc(this.t(`bu_s_${s.state}`))}${s.blockWhy ? ` · ${buEsc(s.blockWhy)}` : ""}`, buEsc(flags.map((x) => this.t(`bu_flag_${x}`)).join(", ")), this.acts(a)];
        });
        const changes = S.changes.filter((c) => c.state === "waiting").map((c) => {
            const s = S.find(c.supplier), a = c.by === this.who ? [this.why("so_why_own")] : [this.btn(`chyes:${c.id}`, "of_do_approve", "primary"), this.btn(`chno:${c.id}`, "acl_reject", "link")];
            return [buEsc(s.name), buEsc(this.t(`bu_field_${c.field}`)), buEsc(c.from || "—"), buEsc(c.to), buEsc(this.nameOf(c.by)), this.acts(a)];
        });
        const sid = this.open.startsWith("change:") ? this.open.slice(7) : "", cs = sid ? S.find(sid) : undefined;
        const fields = ["bank", "terms", "tax_id", "legal_name"].map((x) => [x, this.t(`bu_field_${x}`)]);
        const which = this.f["chfield"] ?? "bank";
        const changeForm = cs ? `<section class="of-form"><h2>${buEsc(this.t("bu_change_title", { name: cs.name }))}</h2><p class="note">${buEsc(this.t("bu_change_rule"))}</p>${this.select("buChField", "chfield", "bu_f_field", fields)}
      ${which === "bank" ? `${this.field("buChIban", "chiban", "bu_f_iban", "bu_hint_iban")}${this.field("buChAcct", "chacct", "bu_f_account", "bu_hint_account")}${this.field("buChCode", "chcode", "bu_f_bank_code", "bu_hint_bank_code")}${this.field("buChHolder", "chholder", "bu_f_holder", "bu_hint_legal")}`
            : which === "terms" ? this.field("buChTerms", "chvalue", "acl_f_terms", "bu_hint_terms", "numeric") : this.field("buChValue", "chvalue", which === "tax_id" ? "bu_f_tax_id" : "bu_f_legal_name", which === "tax_id" ? "bu_hint_tax_id" : "bu_hint_legal")}
      <div class="acl-acts">${this.btn(`askchange:${cs.id}`, "bu_ask_change", "primary")}${this.btn("close", "crl_cancel")}</div></section>` : "";
        const blockForm = this.open.startsWith("block:") ? `<section class="of-form"><h2>${buEsc(this.t("bu_block_title"))}</h2>${this.field("buBlockWhy", "blockwhy", "acl_f_reason", "of_hint_reason")}<div class="acl-acts">${this.btn(`doblock:${this.open.slice(6)}`, "bu_block", "primary")}${this.btn("close", "crl_cancel")}</div></section>` : "";
        const rejectForm = this.open.startsWith("chno:") ? `<section class="of-form"><h2>${buEsc(this.t("bu_reject_change"))}</h2>${this.field("buChWhy", "chwhy", "acl_f_reason", "of_hint_reason")}<div class="acl-acts">${this.btn(`dochno:${this.open.slice(5)}`, "acl_reject", "primary")}${this.btn("close", "crl_cancel")}</div></section>` : "";
        return `${this.top("ap_suppliers")}<p class="note">${buEsc(this.t("bu_suppliers_rule"))}</p>${changeForm}${blockForm}${rejectForm}
      ${changes.length ? `<h2>${buEsc(this.t("bu_changes_waiting"))}</h2>${this.table(["acl_f_supplier", "bu_f_field", "bu_col_from", "bu_col_to", "bu_col_asked_by", "of_col_action"], changes)}` : ""}
      <h2>${buEsc(this.t("bu_supplier_list"))}</h2>${rows.length ? this.table(["acl_f_supplier", "bu_f_tax_id", "bu_col_bank", "acl_f_terms", "of_col_state", "bu_col_flags", "of_col_action"], rows) : `<p class="note">${buEsc(this.t("so_none"))}</p>${this.btn("sample", "bu_load_sample")}`}
      <section class="of-form"><h2>${buEsc(this.t("bu_add_suppliers"))}</h2><p class="note">${buEsc(this.t("bu_add_rule"))}</p>${this.grid("sp", this.spCols(), { terms: "30" }).html(this.c.t, buEsc, "of:bu:grid")}<div class="acl-acts">${this.btn("savesuppliers", "crl_check_add", "primary")}</div></section>`;
    }
    nameOf(id) { const p = ACC_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : id; }
    // ---- Buying (PRC-004) -------------------------------------------------------------------------------------------------------
    rqCols() {
        const items = [["", this.t("bu_service")], ...this.c.stock().items.map((i) => [i.sku, `${i.sku} ${i.name}`])];
        const whs = this.c.stock().warehouses.length ? this.c.stock().warehouses.map((w) => [w.code, `${w.code} ${w.name}`]) : [["MAIN", "MAIN"]];
        return [{ key: "sku", label: "so_f_item", kind: "choice", options: items }, { key: "text", label: "bu_f_what", kind: "text", hint: "bu_hint_what" }, { key: "account", label: "bu_f_account_code", kind: "text", hint: "bu_hint_account_code" },
            { key: "qty", label: "so_f_qty", kind: "amount", hint: "of_hint_qty" }, { key: "price", label: "acl_f_unit_price", kind: "amount", hint: "of_hint_price" }, { key: "wh", label: "wh_f_warehouse", kind: "choice", options: whs }];
    }
    saveRequest() {
        const g = this.grid("rq", this.rqCols()), rows = g.filled();
        const lines = rows.map((r) => ({ sku: r["sku"] ?? "", text: (r["text"] ?? "").trim() || (this.c.stock().items.find((i) => i.sku === r["sku"])?.name ?? ""), account: (r["account"] ?? "").trim() || (r["sku"] ? "1200" : "6000"), qty: parseAmount(r["qty"] ?? "", 3) ?? -1, price: parseAmount(r["price"] ?? "", 2) ?? -1, kind: (r["sku"] ? "goods" : "service"), wh: r["wh"] || this.c.stock().warehouses[0]?.code || "MAIN" }));
        const r = this.proc.request({ supplier: this.f["rqsupplier"] ?? this.supNames()[0]?.[0] ?? "", lines }, this.who);
        this.said(r, "bu_ok_request", { no: r.id ?? "" });
        if (r.ok) {
            this.proc.submit(r.id);
            g.reset(1);
        }
    }
    buyingPage() {
        const P = this.proc;
        if (!this.sups.suppliers.length)
            return this.empty("st_buying");
        const reqs = P.reqs.slice().reverse().map((r) => {
            const lv = P.level(r.no), checks = P.budget(r.no), a = [], over = checks.some((x) => x.over);
            if (r.state === "submitted") {
                if (r.by === this.who)
                    a.push(this.why("so_why_own"));
                else if (over && !r.over)
                    a.push(this.role(this.who) === "owner" ? this.btn(`overopen:${r.no}`, "bu_allow_over") : this.why("bu_why_over_owner"));
                else
                    a.push(this.btn(`rqok:${r.no}`, "of_do_approve", "primary"));
                if (r.by !== this.who)
                    a.push(this.btn(`rqnoopen:${r.no}`, "acl_reject", "link"));
            }
            if (r.state === "approved")
                a.push(this.btn(`order:${r.no}`, "bu_make_order", "primary"));
            a.push(this.btn(`trail:${r.no}`, "so_trail", "link"));
            const budget = checks.map((x) => `${buEsc(x.account)}: ${x.budget === null ? buEsc(this.t("bu_no_budget")) : buEsc(this.t(x.over ? "bu_budget_over" : "bu_budget_left", { amount: this.c.money(Math.abs(x.left)) }))}`).join("<br>");
            return [`<span class="of-nowrap">${buEsc(r.no)}</span>`, buEsc(r.supplier), this.m(P.total(r)), budget + (r.over ? `<br><span class="note">${buEsc(this.t("bu_over_allowed", { who: this.nameOf(r.over.who), why: r.over.reason }))}</span>` : ""),
                `${buEsc(this.t(`bu_r_${r.state}`))}${r.state === "submitted" ? ` · ${buEsc(this.t("so_approvals", { n: r.approvals.length, of: lv.approvals }))}` : ""}`, this.acts(a)];
        });
        const orders = P.orders.slice().reverse().map((o) => {
            const a = [];
            if (o.state === "sent")
                a.push(this.btn(`confirm:${o.no}`, "bu_confirmed_by_supplier"));
            if (["sent", "confirmed", "part_received"].includes(o.state))
                a.push(this.btn(`recvopen:${o.no}`, "bu_receive", "primary"));
            if (o.lines.some((l) => l.received - l.returned > 0))
                a.push(this.btn(`backopen:${o.no}`, "bu_send_back", "link"));
            if (o.lines.every((l) => l.received === 0) && o.state !== "cancelled")
                a.push(this.btn(`cancel:${o.no}`, "so_cancel", "link"));
            const lines = o.lines.map((l) => buEsc(this.t("bu_line_progress", { what: l.text, got: buQty(l.received - l.returned), of: buQty(l.qty) }))).join("<br>");
            return [`<span class="of-nowrap">${buEsc(o.no)}</span>`, buEsc(o.supplier), lines, buEsc(this.t(`bu_o_${o.state}`)), this.acts(a)];
        });
        const lineOpts = (no) => (P.po(no)?.lines ?? []).map((l, i) => [String(i), l.text]);
        const rcLine = this.open.startsWith("recvopen:") ? P.po(this.open.slice(9))?.lines[Number(this.f["rcline"] ?? "0")] : undefined, rcItem = rcLine?.sku ? this.c.stock().item(rcLine.sku) : undefined;
        const rcTrack = rcItem ? `${rcItem.tracking === "lot" ? this.field("buRcLot", "rclot", "wh_f_lot", "wh_hint_lot") : ""}${rcItem.expiry ? this.field("buRcExp", "rcexpiry", "wh_f_expiry", "of_hint_date", "numeric") : ""}${rcItem.tracking === "serial" ? this.field("buRcSer", "rcserials", "wh_f_serials", "wh_hint_serials") : ""}${(this.c.stock().warehouses.find((w) => w.code === rcLine.wh)?.bins.length ?? 0) ? this.select("buRcBin", "rcbin", "wh_f_bin", [["", this.t("wh_no_bin")], ...this.c.stock().warehouses.find((w) => w.code === rcLine.wh).bins.map((b) => [b.bin, `${b.zone} · ${b.bin}`])]) : ""}` : "";
        const recv = this.open.startsWith("recvopen:") ? `<section class="of-form"><h2>${buEsc(this.t("bu_receive_title", { no: this.open.slice(9) }))}</h2>${this.select("buRcLine", "rcline", "so_f_item", lineOpts(this.open.slice(9)))}${this.field("buRcQty", "rcqty", "so_f_qty", "of_hint_qty", "decimal")}${rcTrack}<div class="acl-acts">${this.btn(`receive:${this.open.slice(9)}`, "bu_receive", "primary")}${this.btn("close", "crl_cancel")}</div></section>` : "";
        const bkTrack = this.open.startsWith("backopen:") ? this.c.stock().item(P.po(this.open.slice(9))?.lines[Number(this.f["bkline"] ?? "0")]?.sku ?? "")?.tracking ?? "none" : "none";
        const back = this.open.startsWith("backopen:") ? `<section class="of-form"><h2>${buEsc(this.t("bu_send_back_title", { no: this.open.slice(9) }))}</h2>${this.select("buBkLine", "bkline", "so_f_item", lineOpts(this.open.slice(9)))}${this.field("buBkQty", "bkqty", "so_f_qty", "of_hint_qty", "decimal")}${bkTrack === "serial" ? this.field("buBkSer", "bkserials", "wh_f_serials", "wh_hint_serials") : bkTrack === "lot" ? this.field("buBkLot", "bklot", "wh_f_lot", "wh_hint_lot") : ""}${this.field("buBkWhy", "bkwhy", "acl_f_reason", "of_hint_reason")}<div class="acl-acts">${this.btn(`sendback:${this.open.slice(9)}`, "bu_send_back", "primary")}${this.btn("close", "crl_cancel")}</div></section>` : "";
        const over = this.open.startsWith("overopen:") ? `<section class="of-form"><h2>${buEsc(this.t("bu_allow_over"))}</h2><p class="note">${buEsc(this.t("bu_over_rule"))}</p>${this.field("buOverWhy", "overwhy", "acl_f_reason", "of_hint_reason")}<div class="acl-acts">${this.btn(`over:${this.open.slice(9)}`, "bu_allow_over", "primary")}${this.btn("close", "crl_cancel")}</div></section>` : "";
        const no = this.open.startsWith("rqnoopen:") ? `<section class="of-form"><h2>${buEsc(this.t("bu_reject_request"))}</h2>${this.field("buRqWhy", "rqwhy", "acl_f_reason", "of_hint_reason")}<div class="acl-acts">${this.btn(`rqno:${this.open.slice(9)}`, "acl_reject", "primary")}${this.btn("close", "crl_cancel")}</div></section>` : "";
        const trail = this.open.startsWith("trail:") ? `<section class="of-form"><h2>${buEsc(this.t("so_trail"))}</h2><ol class="rows">${P.trail(this.open.slice(6)).map((x) => `<li><span class="of-nowrap">${buEsc(x.no)}</span><span>${buEsc(this.t(`bu_k_${x.kind}`))}</span><span>${buEsc(x.day)}</span>${x.from ? `<span class="note">${buEsc(this.t("bu_from", { no: x.from }))}</span>` : ""}</li>`).join("")}</ol>${this.btn("close", "crl_cancel")}</section>` : "";
        const sups = this.supNames();
        return `${this.top("st_buying")}<p class="note">${buEsc(this.t("bu_buying_rule"))}</p>${recv}${back}${over}${no}${trail}
      <section class="of-form"><h2>${buEsc(this.t("bu_new_request"))}</h2>${this.select("buRqSup", "rqsupplier", "acl_f_supplier", sups)}${this.grid("rq", this.rqCols()).html(this.c.t, buEsc, "of:bu:grid")}
        <p class="note">${buEsc(this.t("bu_budget_note"))}</p><div class="acl-acts">${this.btn("saverequest", "bu_save_request", "primary")}${this.btn("go:acc_runs", "bu_set_budgets", "link")}</div></section>
      <h2>${buEsc(this.t("bu_requests"))}</h2>${reqs.length ? this.table(["so_col_no", "acl_f_supplier", "of_total", "bu_col_budget", "of_col_state", "of_col_action"], reqs, [2]) : `<p class="note">${buEsc(this.t("so_none"))}</p>`}
      <h2>${buEsc(this.t("bu_orders"))}</h2>${orders.length ? this.table(["so_col_no", "acl_f_supplier", "bu_col_lines", "of_col_state", "of_col_action"], orders) : `<p class="note">${buEsc(this.t("so_none"))}</p>`}`;
    }
    // ---- Paying suppliers (AP-005 to AP-007) -------------------------------------------------------------------------------------
    payingPage() {
        const A = this.ap, B = this.c.books();
        if (!this.sups.suppliers.length)
            return this.empty("ap_paying");
        const cash = A.cashNeeds(this.c.today);
        const weeks = cash.weeks.map((n, i) => [buEsc(this.t("bu_week", { n: i + 1, from: fromDayNumber(dayNumber(this.c.today) + i * 7) })), this.m(n)]).filter((r, i) => cash.weeks[i]);
        const cashHtml = this.table(["bu_col_week", "of_col_amount"], [...weeks, [buEsc(this.t("bu_later")), this.m(cash.later)], [buEsc(this.t("bu_held_apart")), this.m(cash.held)], [buEsc(this.t("bu_waiting_apart")), this.m(cash.waiting)]], [1]);
        const runs = A.runs.slice().reverse().map((r) => {
            const a = [];
            if (r.state === "prepared")
                a.push(r.by === this.who ? this.why("acl_why_own") : this.btn(`runok:${r.id}`, "of_do_approve", "primary"));
            if (r.state === "approved")
                a.push(this.btn(`runsend:${r.id}`, "bu_send_to_partner", "primary"));
            if (r.state === "prepared" || r.state === "approved")
                a.push(this.btn(`backrun:${r.id}`, "acl_unmatch", "link"));
            const why = this.open === `backrun:${r.id}` ? `<div class="acl-form">${this.field("buRunWhy", "runwhy", "acl_f_reason", "of_hint_reason")}</div><div class="acl-acts">${this.btn(`dobackrun:${r.id}`, "acl_unmatch", "primary")}${this.btn("close", "crl_cancel")}</div>` : r.withdrawn ? `<p class="note">${buEsc(r.withdrawn.why)}</p>` : "";
            const items = r.items.map((x) => {
                const ans = ["sent", "accepted"].includes(x.state) ? `<span class="acl-acts">${this.btn(`ans:${r.id}:${x.e2e}:confirmed`, "bu_partner_confirmed")}${this.btn(`ans:${r.id}:${x.e2e}:failed`, "bu_partner_failed", "link")}</span>` : "";
                return `<li>${this.c.chip(PAY_CHIP[x.state] ?? "queued")}<span>${buEsc(x.supplier)}</span><span>${buEsc(x.kind === "prepay" ? this.t("bu_in_advance") : x.bills.join(", "))}</span><span class="of-num">${this.m(x.amount)}</span>${x.state === "failed" ? `<span class="note">${buEsc(x.why.includes("_") ? this.t(x.why) : x.why)}</span>` : ""}${ans}</li>`;
            }).join("");
            const left = r.left.length ? `<details><summary>${buEsc(this.t("bu_left_out", { n: r.left.length }))}</summary><ul class="rows">${r.left.map((x) => `<li><span>${buEsc(x.supplier)}</span><span>${buEsc(x.bill)}</span><span>${buEsc(this.t(x.why))}</span></li>`).join("")}</ul></details>` : "";
            const file = r.file ? `<details><summary>${buEsc(this.t("bu_bank_file"))}</summary><pre class="of-code" dir="ltr">${buEsc(r.file.replace(/></g, ">\n<"))}</pre></details>` : "";
            return `<li class="acl-bill"><div class="acl-bill-head"><strong>${buEsc(r.id)}</strong><span>${buEsc(this.t("bu_due_by", { date: r.dueBy }))}</span><span class="of-num">${this.m(r.total)}</span><span>${buEsc(this.t(`bu_run_${r.state}`))}</span><span>${buEsc(this.t("acl_prepared_by", { who: this.nameOf(r.by) }))}</span></div><ul class="rows">${items}</ul>${left}${file}${why}${this.acts(a)}</li>`;
        }).join("");
        const debtorIban = this.f["myiban"] ?? "";
        const runHtml = `<h2>${buEsc(this.t("bu_runs"))}</h2><p class="note">${buEsc(this.t("bu_run_rule"))}</p><div class="acl-form">${this.field("buRunDue", "rundue", "acl_f_due_by", "of_hint_date", "numeric")}${A.own() ? "" : this.field("buMyIban", "myiban", "bu_f_my_iban", "bu_hint_iban")}</div>
      <div class="acl-acts">${this.btn("runpropose", "acl_run_propose")}</div><p class="note">${buEsc(this.t("bu_partner_note"))}</p>${runs ? `<ul class="rows acl-bills">${runs}</ul>` : ""}${debtorIban ? "" : ""}`;
        const rem = A.remittances.slice().reverse().map((x) => [buEsc(x.day), buEsc(x.supplier), buEsc(x.bills.join(", ") || this.t("bu_in_advance")), this.m(x.amount)]);
        const bills = B.bills.filter((b) => A.metaOf(b.id) && !["void", "rejected"].includes(b.state));
        const billOpts = bills.map((b) => [b.id, `${b.supplier} · ${b.number}`]);
        const prepays = A.prepays.slice().reverse().map((p) => [buEsc(p.supplier), buEsc(p.ref), this.m(p.amount), buEsc(this.t(`bu_p_${p.state}`)), this.acts(p.state === "waiting" ? [p.by === this.who ? this.why("acl_why_own") : this.btn(`ppok:${p.id}`, "of_do_approve", "primary")] : [])]);
        const retained = A.meta.filter((x) => x.retained - x.released > 0).map((x) => [buEsc(x.supplier), buEsc(x.number), this.m(x.retained - x.released), this.acts([x.heldBy === this.who ? this.why("acl_why_own") : this.btn(`release:${x.id}`, "bu_release_retention", "primary")])]);
        const notes = A.notes.slice().reverse().map((x) => [buEsc(x.supplier), buEsc(`${x.number} · ${this.t(`bu_note_${x.kind}`)}`), buEsc(x.bill), this.m(x.net), buEsc(this.t(`bu_n_${x.state}`)), this.acts(x.state === "waiting" ? [x.by === this.who ? this.why("acl_why_own") : this.btn(`noteok:${x.id}`, "of_do_approve", "primary")] : [])]);
        const reps = A.repeats.map((x) => [buEsc(x.supplier), buEsc(x.prefix), this.m(x.net), buEsc(this.t(`bu_every_${x.every}`)), buEsc(x.next), buEsc(String(x.made.length))]);
        const sups = this.supNames();
        return `${this.top("ap_paying")}<h2>${buEsc(this.t("bu_cash_needs"))}</h2><p class="note">${buEsc(this.t("bu_cash_rule"))}</p>${cashHtml}
      <p class="note">${buEsc(this.t(B.controls().payables_agree ? "bu_ap_agrees" : "bu_ap_differs", { amount: this.c.money(B.controls().payables_list) }))}</p>
      ${runHtml}${rem.length ? `<h2>${buEsc(this.t("bu_remittances"))}</h2>${this.table(["of_col_date", "acl_f_supplier", "bu_col_bills", "of_col_amount"], rem, [3])}` : ""}
      <h2>${buEsc(this.t("bu_prepay"))}</h2><p class="note">${buEsc(this.t("bu_prepay_rule"))}</p>${prepays.length ? this.table(["acl_f_supplier", "acl_f_ref", "of_col_amount", "of_col_state", "of_col_action"], prepays, [2]) : ""}
      <div class="acl-form">${this.select("buPpSup", "ppsup", "acl_f_supplier", sups)}${this.field("buPpAmt", "ppamount", "of_col_amount", "of_hint_price", "decimal")}${this.field("buPpRef", "ppref", "acl_f_ref", "bu_hint_prepay_ref")}</div><div class="acl-acts">${this.btn("prepay", "bu_ask_prepay")}</div>
      ${billOpts.length ? `<div class="acl-form">${this.select("buUseBill", "usebill", "bu_f_bill", billOpts)}</div><div class="acl-acts">${this.btn("useprepay", "bu_use_prepay")}</div>` : ""}
      <h2>${buEsc(this.t("bu_retention"))}</h2><p class="note">${buEsc(this.t("bu_retention_rule"))}</p>${retained.length ? this.table(["acl_f_supplier", "acl_f_invoice", "bu_col_held_back", "of_col_action"], retained, [2]) : `<p class="note">${buEsc(this.t("so_none"))}</p>`}
      <h2>${buEsc(this.t("bu_notes"))}</h2><p class="note">${buEsc(this.t("bu_notes_rule"))}</p>${notes.length ? this.table(["acl_f_supplier", "acl_f_invoice", "bu_f_bill", "of_net", "of_col_state", "of_col_action"], notes, [3]) : ""}
      <div class="acl-form">${this.select("buNtKind", "ntkind", "bu_f_note_kind", [["credit", this.t("bu_note_credit")], ["debit", this.t("bu_note_debit")]])}${this.select("buNtSup", "ntsup", "acl_f_supplier", sups)}${this.field("buNtNo", "ntno", "acl_f_invoice", "bu_hint_note_no")}${this.field("buNtBill", "ntbill", "bu_f_bill", "bu_hint_bill_no")}${this.field("buNtAcct", "ntacct", "bu_f_account_code", "bu_hint_account_code")}${this.field("buNtNet", "ntnet", "of_net", "of_hint_price", "decimal")}${this.field("buNtTax", "nttax", "acl_f_tax", "of_hint_percent", "decimal")}</div><div class="acl-acts">${this.btn("note", "bu_save_note")}</div>
      <h2>${buEsc(this.t("bu_repeats"))}</h2><p class="note">${buEsc(this.t("bu_repeats_rule"))}</p>${reps.length ? this.table(["acl_f_supplier", "bu_f_prefix", "of_net", "bu_f_every", "bu_col_next", "bu_col_made"], reps, [2]) : ""}
      <div class="acl-form">${this.select("buRpSup", "rpsup", "acl_f_supplier", sups)}${this.field("buRpAcct", "rpacct", "bu_f_account_code", "bu_hint_account_code")}${this.field("buRpNet", "rpnet", "of_net", "of_hint_price", "decimal")}${this.field("buRpTax", "rptax", "acl_f_tax", "of_hint_percent", "decimal")}${this.select("buRpEvery", "rpevery", "bu_f_every", ["month", "quarter", "year"].map((x) => [x, this.t(`bu_every_${x}`)]))}${this.field("buRpStart", "rpstart", "acl_f_from", "of_hint_date", "numeric")}${this.field("buRpPrefix", "rpprefix", "bu_f_prefix", "bu_hint_prefix")}</div>
      <div class="acl-acts">${this.btn("repeat", "bu_save_repeat")}${A.repeats.length ? this.btn("runrepeats", "bu_make_due") : ""}</div>`;
    }
    // ---- the sample ------------------------------------------------------------------------------------------------------------
    loadSample() {
        const S = this.sups, P = this.proc, A = this.ap, st = this.c.stock(), B = this.c.books(), day = this.c.today, year = day.slice(0, 4);
        st.addItem("DOCK-1", this.t("bu_sample_item"));
        B.reps.setBudget(year, "1200", 1_000_000);
        B.reps.setBudget(year, "6000", 200_000);
        const c = S.add({ name: "Contoso Hardware", legal_name: "Contoso Hardware Ltd", tax_id: "GB123456789", country: "GB", currency: B.gl.entity.currency, terms: 30, bank: { iban: "GB82 WEST 1234 5698 7654 32", holder: "Contoso Hardware Ltd" } }, "u-amina");
        const f = S.add({ name: "Fabrikam Services", legal_name: "Fabrikam Services Inc", tax_id: "US987654321", country: "US", currency: B.gl.entity.currency, terms: 15, bank: { account: "000123456789", bankCode: "021000021", holder: "Fabrikam Services Inc" } }, "u-amina");
        S.add({ name: "Northwind Parts", legal_name: "Northwind Parts Ltd", tax_id: "GB111222333", country: "GB", currency: B.gl.entity.currency, terms: 30, bank: null }, "u-amina");
        S.approve(c.id, "u-jean");
        S.approve(f.id, "u-jean");
        const pr = P.request({ supplier: "Contoso Hardware", lines: [{ sku: "DOCK-1", text: this.t("bu_sample_item"), account: "1200", qty: 20_000, price: 12_000 }] }, "u-amina");
        P.submit(pr.id);
        P.approve(pr.id, "u-owner");
        const po = P.order(pr.id, "u-amina");
        if (po.ok) {
            P.confirm(po.id);
            P.receive(po.id, [{ line: 0, qty: 12_000 }], "u-amina");
        }
        const b = A.enterBill({ supplier: "Fabrikam Services", number: "FAB-1", date: fromDayNumber(dayNumber(day) - 20), account: "6000", net: 150_000, taxBp: 0 }, "u-amina");
        if (b.ok)
            A.approveBill(b.id, "u-jean");
        S.change("Contoso Hardware", "bank", { iban: "DE89 3704 0044 0532 0130 00", holder: "Contoso Hardware Ltd" }, "u-amina");
        this.sampleOn = true;
    }
    // ---- acting ----------------------------------------------------------------------------------------------------------------
    jump = null;
    takeJump() { const j = this.jump; this.jump = null; return j; }
    minor = (s) => parseAmount((s ?? "").trim(), 2);
    act(a) {
        if (!a.startsWith("of:bu:"))
            return false;
        const [, , k = "", v = "", w = "", x = ""] = a.split(":"), who = this.who, S = this.sups, P = this.proc, A = this.ap, today = this.c.today;
        if (k !== "grid")
            this.note = null;
        if (k === "sample") {
            if (!S.suppliers.length)
                this.loadSample();
        }
        else if (k === "go")
            this.jump = v;
        else if (k === "close")
            this.open = "";
        else if (k === "grid") {
            const g = v === "sp" ? this.grid("sp", this.spCols(), { terms: "30" }) : v === "rq" ? this.grid("rq", this.rqCols()) : null;
            if (g) {
                const n = g.act(a.split(":").slice(3).join(":"));
                if (n > 0)
                    this.note = { ok: true, text: this.t("of_grid_added", { n }) };
            }
        }
        else if (k === "savesuppliers")
            this.saveSuppliers();
        else if (k === "approve")
            this.said(S.approve(v, who), "bu_ok_supplier_approved");
        else if (k === "change") {
            this.open = this.open === `change:${v}` ? "" : `change:${v}`;
            this.f["chfield"] = "bank";
        }
        else if (k === "askchange") {
            const fld = (this.f["chfield"] ?? "bank"), val = fld === "bank" ? (this.f["chiban"] ? { iban: this.f["chiban"], holder: this.f["chholder"] ?? "" } : { account: this.f["chacct"] ?? "", bankCode: this.f["chcode"] ?? "", holder: this.f["chholder"] ?? "" })
                : fld === "terms" ? Number.parseInt(this.f["chvalue"] ?? "", 10) : (this.f["chvalue"] ?? "");
            const r = S.change(v, fld, val, who);
            this.said(r, r.id?.startsWith("CH-") ? "bu_ok_change_waits" : "acl_ok_kept");
            if (r.ok) {
                this.open = "";
                for (const key of ["chiban", "chacct", "chcode", "chholder", "chvalue"])
                    this.f[key] = "";
            }
        }
        else if (k === "chyes")
            this.said(S.decide(v, true, who), "bu_ok_change_done");
        else if (k === "chno")
            this.open = `chno:${v}`;
        else if (k === "dochno") {
            const r = S.decide(v, false, who, this.f["chwhy"] ?? "");
            this.said(r, "bu_ok_change_refused");
            if (r.ok) {
                this.open = "";
                this.f["chwhy"] = "";
            }
        }
        else if (k === "block")
            this.open = `block:${v}`;
        else if (k === "doblock") {
            const r = S.block(v, true, this.f["blockwhy"] ?? "", who);
            this.said(r, "bu_ok_blocked");
            if (r.ok) {
                this.open = "";
                this.f["blockwhy"] = "";
            }
        }
        else if (k === "unblock")
            this.said(S.block(v, false, "", who), "bu_ok_unblocked");
        else if (k === "saverequest")
            this.saveRequest();
        else if (k === "overopen")
            this.open = `overopen:${v}`;
        else if (k === "over") {
            const r = P.allowOver(v, who, this.f["overwhy"] ?? "");
            this.said(r, "bu_ok_over");
            if (r.ok) {
                this.open = "";
                this.f["overwhy"] = "";
            }
        }
        else if (k === "rqok")
            this.said(P.approve(v, who), "so_ok_approved", { no: v });
        else if (k === "rqnoopen")
            this.open = `rqnoopen:${v}`;
        else if (k === "rqno") {
            const r = P.reject(v, who, this.f["rqwhy"] ?? "");
            this.said(r, "bu_ok_rejected");
            if (r.ok) {
                this.open = "";
                this.f["rqwhy"] = "";
            }
        }
        else if (k === "order") {
            const r = P.order(v, who);
            this.said(r, "bu_ok_order", { no: r.id ?? "" });
        }
        else if (k === "confirm")
            this.said(P.confirm(v), "acl_ok_kept");
        else if (k === "recvopen") {
            this.open = `recvopen:${v}`;
            this.f["rcline"] = "0";
            this.f["rcqty"] = "";
        }
        else if (k === "receive") {
            const serials = (this.f["rcserials"] ?? "").split(/[,\s]+/).map((x) => x.trim()).filter(Boolean);
            const r = P.receive(v, [{ line: Number(this.f["rcline"] ?? "0"), qty: parseAmount(this.f["rcqty"] ?? "", 3) ?? -1, ...((this.f["rclot"] ?? "").trim() ? { lot: this.f["rclot"].trim() } : {}), ...((this.f["rcexpiry"] ?? "").trim() ? { expiry: this.f["rcexpiry"].trim() } : {}), ...(serials.length ? { serials } : {}), ...(this.f["rcbin"] ? { bin: this.f["rcbin"] } : {}) }], who);
            this.said(r, "bu_ok_received", { no: r.id ?? "" });
            if (r.ok) {
                this.open = "";
                for (const key of ["rclot", "rcexpiry", "rcserials", "rcbin"])
                    this.f[key] = "";
            }
        }
        else if (k === "backopen") {
            this.open = `backopen:${v}`;
            this.f["bkline"] = "0";
            this.f["bkqty"] = "";
            this.f["bkwhy"] = "";
            this.f["bkserials"] = "";
            this.f["bklot"] = "";
        }
        else if (k === "sendback") {
            const sent = (this.f["bkserials"] ?? "").split(/[,\s]+/).filter(Boolean), lot = (this.f["bklot"] ?? "").trim();
            const r = P.sendBack(v, Number(this.f["bkline"] ?? "0"), parseAmount(this.f["bkqty"] ?? "", 3) ?? -1, this.f["bkwhy"] ?? "", who, { ...(sent.length ? { serials: sent } : {}), ...(lot ? { lot } : {}) });
            this.said(r, "bu_ok_sent_back", { no: r.id ?? "" });
            if (r.ok)
                this.open = "";
        }
        else if (k === "cancel")
            this.said(P.cancel(v, who), "so_ok_cancelled", { no: v });
        else if (k === "trail")
            this.open = `trail:${v}`;
        else if (k === "runpropose") {
            const r = A.propose((this.f["rundue"] ?? "").trim() || today, who);
            this.said(r, "acl_ok_run");
        }
        else if (k === "runok")
            this.said(A.approveRun(v, who), "of_state_approved");
        else if (k === "backrun") {
            this.open = `backrun:${v}`;
            this.f["runwhy"] = "";
        }
        else if (k === "dobackrun") {
            const r = A.withdraw(v, who, this.f["runwhy"] ?? "");
            this.said(r, "acl_ok_kept");
            if (r.ok)
                this.open = "";
        }
        else if (k === "runsend") {
            const r = A.send(v, A.own() ?? { name: this.t("of_role_owner"), iban: (this.f["myiban"] ?? "").trim() || "GB33 BUKB 2020 1555 5555 55", currency: this.c.books().gl.entity.currency });
            this.said(r, "bu_ok_sent");
        }
        else if (k === "ans")
            this.said(A.answer(v, w, x === "confirmed" ? "confirmed" : "failed", x === "confirmed" ? "" : "bu_partner_refused"), x === "confirmed" ? "bu_ok_paid" : "bu_ok_failed");
        else if (k === "prepay") {
            const n = this.minor(this.f["ppamount"]);
            const r = n === null ? { ok: false, why: "acl_why_amount" } : A.prepay({ supplier: this.f["ppsup"] ?? this.supNames()[0]?.[0] ?? "", amount: n, ref: this.f["ppref"] ?? "" }, who);
            this.said(r, "bu_ok_prepay");
            if (r.ok) {
                this.f["ppamount"] = "";
                this.f["ppref"] = "";
            }
        }
        else if (k === "ppok")
            this.said(A.approvePrepay(v, who), "of_state_approved");
        else if (k === "useprepay")
            this.said(A.usePrepay(this.f["usebill"] ?? A.meta[0]?.id ?? "", who), "bu_ok_prepay_used");
        else if (k === "release")
            this.said(A.releaseRetention(v, who), "bu_ok_released");
        else if (k === "note") {
            const n = this.minor(this.f["ntnet"]), tax = this.minor(this.f["nttax"] || "0");
            const r = n === null || tax === null ? { ok: false, why: "acl_why_amount" } : A.note({ kind: this.f["ntkind"] === "debit" ? "debit" : "credit", supplier: this.f["ntsup"] ?? this.supNames()[0]?.[0] ?? "", number: this.f["ntno"] ?? "", bill: this.f["ntbill"] ?? "", account: (this.f["ntacct"] ?? "").trim() || "6000", net: n, taxBp: tax, date: today }, who);
            this.said(r, "bu_ok_note");
            if (r.ok)
                for (const key of ["ntno", "ntbill", "ntnet", "nttax"])
                    this.f[key] = "";
        }
        else if (k === "noteok")
            this.said(A.approveNote(v, who), "acl_ok_approved");
        else if (k === "repeat") {
            const n = this.minor(this.f["rpnet"]), tax = this.minor(this.f["rptax"] || "0"), ev = this.f["rpevery"] ?? "month";
            const r = n === null || tax === null ? { ok: false, why: "acl_why_amount" } : A.repeat({ supplier: this.f["rpsup"] ?? this.supNames()[0]?.[0] ?? "", account: (this.f["rpacct"] ?? "").trim() || "6000", net: n, taxBp: tax, every: ev === "quarter" || ev === "year" ? ev : "month", start: (this.f["rpstart"] ?? "").trim() || today, prefix: this.f["rpprefix"] ?? "" }, who);
            this.said(r, "bu_ok_repeat");
            if (r.ok)
                for (const key of ["rpnet", "rptax", "rpprefix"])
                    this.f[key] = "";
        }
        else if (k === "runrepeats") {
            const n = A.runRepeats(today).length;
            this.note = { ok: true, text: this.t("bu_ok_made", { n }) };
        }
        return true;
    }
    input(key, value) {
        if (!key.startsWith("of:bu:"))
            return false;
        const rest = key.slice(6);
        if (rest === "who") {
            if (ACC_PEOPLE.some((p) => p.id === value))
                this.who = value;
        }
        else if (rest.startsWith("f:"))
            this.f[rest.slice(2)] = value;
        else if (rest.startsWith("grid:")) {
            const id = rest.split(":")[1] ?? "", g = id === "sp" ? this.grid("sp", this.spCols(), { terms: "30" }) : id === "rq" ? this.grid("rq", this.rqCols()) : null;
            g?.input(rest.slice(5), value);
        }
        return true;
    }
    /** What a bank file amount looks like (exact decimal text), for the page's own check line. */
    static amountText = apMajorText;
}
