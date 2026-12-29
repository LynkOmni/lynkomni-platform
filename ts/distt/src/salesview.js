/** Order to cash on screen (enterprise step 3, task ERP-03): LynkInv's Sales orders page (quotes, orders, credit holds, stock held,
 *  deliveries, invoices, returns and the one trail), its Credit and terms page, and LynkAcc's Tax codes page. Every figure comes from
 *  the working engines (ts/src/saleslive.ts, ts/src/stocklive.ts, ts/src/taxlive.ts and LynkAcc's books); the pages start empty with
 *  a first step, and "Load a sample" enters invented customers and items through the same actions, labelled Sample. Words live in
 *  web/office (prefixes so_, tx_ and of_). Pages return HTML; the host binds data-act (of:so:...) and data-in (of:so:...). */
import { LiveSales } from "./saleslive.js";
import { LiveStock } from "./stocklive.js";
import { TaxBook } from "./taxlive.js";
import { ACC_PEOPLE } from "./accview.js";
import { O2C } from "./o2c.generated.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { dayNumber, fromDayNumber } from "./books.js";
import { outputsHtml, deliverOutput, OUTPUT_KINDS } from "./outputs.js";
import { LiveCPQ } from "./cpqlive.js";
import { LiveSign } from "./signlive.js";
export const SALES_PAGES = ["so_orders", "so_credit", "acc_taxcodes", "so_cpq"];
const soEsc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const soFrac = (n, per, digits) => { const w = Math.trunc(n / per), f = Math.abs(n % per); return f === 0 ? String(w) : `${n < 0 && w === 0 ? "-" : ""}${w}.${String(f).padStart(digits, "0").replace(/0+$/, "")}`; };
const soQtyText = (q) => soFrac(q, 1000, 3);
const soWords = (v) => v.split(/[,\s]+/).map((x) => x.trim()).filter(Boolean);
const soPct = (bp) => soFrac(bp, 100, 2);
export class SalesView {
    c;
    stock = new LiveStock();
    tax = new TaxBook();
    sales;
    who = "u-owner";
    sampleOn = false;
    note = null;
    open = "";
    releaseWhy = "";
    orderDisc = "";
    ql = new DataGrid("ql", [], 0);
    pg = new DataGrid("pg", [], 0);
    tg = new DataGrid("tg", [], 0);
    bk = new DataGrid("bk", [], 0);
    bpart = new DataGrid("bpart", [], 0);
    brule = new DataGrid("brule", [], 0);
    pr = new DataGrid("pr", [], 0);
    /** LynkCRM's configure, price and quote engine and LynkFiles' signing engine, which LynkInv's quotes use (one engine, many doors). */
    cpq;
    signer;
    book = { name: "", from: "", to: "" };
    bund = { name: "", disc: "" };
    giveTo = { customer: "", book: "" };
    bq = { bundle: "", count: "1", opts: [] };
    sg = { signers: "", level: "identity_checked" };
    qCustomer = "";
    ret = { line: "0", qty: "1", condition: "good", reason: "not_needed", ids: "" };
    sending = {};
    constructor(c) {
        this.c = c;
        this.sales = new LiveSales(ACC_PEOPLE, c.books(), this.stock, this.tax, () => this.c.today);
        this.cpq = new LiveCPQ((sku) => this.stock.items.some((i) => i.sku === sku), (sku) => this.sales.price(sku)?.price);
        this.signer = new LiveSign(() => this.c.today);
        this.sales.cpq = this.cpq;
        this.sales.signer = this.signer;
    }
    t = (k, v) => this.c.t(k, v);
    money = (n) => this.c.money(n);
    // ---- parts -----------------------------------------------------------------------------------------------------------------
    people() {
        return `<label class="of-field acl-who" for="soWho"><span>${soEsc(this.t("acl_working_as"))}</span><select id="soWho" data-in="of:so:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${soEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
    }
    noteHtml() {
        if (!this.note)
            return "";
        return this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") });
    }
    sampleLine() { return this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${soEsc(this.t("so_sample_on"))}</span></p>` : ""; }
    top(page) { return `<h1>${soEsc(this.t(`of_page_${page}`))}</h1>${this.sampleLine()}${this.people()}${this.noteHtml()}`; }
    btnText(act, text, cls = "secondary") { return `<button class="${cls}" data-act="of:so:${soEsc(act)}">${soEsc(text)}</button>`; }
    btn(act, word, cls = "secondary") { return `<button class="${cls}" data-act="of:so:${soEsc(act)}">${soEsc(this.t(word))}</button>`; }
    said(r, okWord, vars = {}) { this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(r.why ?? "so_why_state") }; }
    table(head, rows) {
        return `<div class="dg-wrap"><table class="of-table of-stack"><thead><tr>${head.map((h) => `<th>${soEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${soEsc(this.t(head[i]))}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    draw(page) {
        switch (page) {
            case "so_orders": return this.orders();
            case "so_credit": return this.credit();
            case "acc_taxcodes": return this.taxCodes();
            case "so_cpq": return this.cpqPage();
            default: return "";
        }
    }
    // ---- Sales orders ----------------------------------------------------------------------------------------------------------
    qlCols() {
        const skus = this.sales.prices.map((p) => [p.sku, `${p.sku} ${this.stock.items.find((i) => i.sku === p.sku)?.name ?? ""}`]);
        return [{ key: "sku", label: "so_f_item", kind: "choice", options: skus }, { key: "qty", label: "so_f_qty", kind: "amount", hint: "of_hint_qty" }, { key: "disc", label: "so_f_disc", kind: "amount", hint: "of_hint_percent" }];
    }
    grid(id, cols, fill = {}) {
        const old = this[id], g = new DataGrid(id, cols, 0, fill);
        g.rows = old.rows.length ? old.rows : [Object.fromEntries(cols.map((c) => [c.key, fill[c.key] ?? (c.kind === "choice" ? c.options?.[0]?.[0] ?? "" : "")]))];
        g.pasted = old.pasted ?? "";
        this[id] = g;
        return g;
    }
    quoteActs(q) {
        const a = [];
        if (q.state === "draft")
            a.push(this.btn(`submit:${q.no}`, "so_submit"));
        if (q.state === "in_review")
            a.push(this.btn(`approve:${q.no}`, "so_approve"));
        if (q.state === "approved")
            a.push(this.btn(`issue:${q.no}`, "so_issue"));
        const sign = q.sign ? this.signer.req(q.sign) : undefined, live = sign && !["cancelled", "declined", "expired"].includes(this.signer.state(sign));
        if ((q.state === "issued" || q.state === "viewed") && !live)
            a.push(this.btn(`signopen:${q.no}`, "sg_send"));
        if (sign && live) {
            const next = this.signer.next(sign)[0];
            if (next !== undefined)
                a.push(this.btnText(`sgsign:${q.no}`, this.t("sg_sign_as", { name: next })));
            sign.waiting.forEach((w) => { const i = sign.signers.indexOf(w); a.push(this.btnText(`sgyes:${q.no}:${i}`, this.t("sg_partner_yes", { name: w })), this.btnText(`sgno:${q.no}:${i}`, this.t("sg_partner_no", { name: w }), "link")); });
        }
        if (q.state === "issued" || q.state === "viewed")
            a.push(this.btn(`accept:${q.no}`, "so_accepted"), this.btn(`reject:${q.no}`, "so_rejected", "link"));
        if (q.state === "accepted")
            a.push(this.btn(`convert:${q.no}`, "so_make_order", "primary"));
        a.push(this.btn(`trail:${q.no}`, "so_trail", "link"));
        return `<span class="acl-acts">${a.join("")}</span>`;
    }
    orderActs(o) {
        const a = [];
        if (o.state === "credit_hold")
            a.push(this.btn(`releaseopen:${o.no}`, "so_release"));
        if (["confirmed", "released", "partly_delivered", "delivered", "partly_invoiced"].includes(o.state) && o.lines.some((l) => this.sales.ready(l) > 0))
            a.push(this.btn(`deliver:${o.no}`, "so_deliver"));
        if (o.lines.some((l) => l.delivered > l.invoiced))
            a.push(this.btn(`invoice:${o.no}`, "so_invoice", "primary"));
        if (o.lines.every((l) => l.delivered === 0) && o.state !== "cancelled")
            a.push(this.btn(`cancel:${o.no}`, "so_cancel", "link"));
        a.push(this.btn(`trail:${o.no}`, "so_trail", "link"));
        return `<span class="acl-acts">${a.join("")}</span>`;
    }
    orders() {
        const S = this.sales;
        if (!S.prices.length) {
            return `${this.top("so_orders")}<div class="of-empty"><p>${soEsc(this.t("so_empty"))}</p><p class="note">${soEsc(this.t("so_first"))}</p>
        <div class="acl-acts">${this.btn("sample", "so_load_sample", "primary")}${this.btn("go:acc_taxcodes", "so_set_tax")}${this.btn("go:so_credit", "so_set_customers")}</div></div>`;
        }
        const customers = S.profiles.map((p) => p.name);
        if (!this.qCustomer || !customers.includes(this.qCustomer))
            this.qCustomer = customers[0] ?? "";
        const form = `<section class="of-form" aria-label="${soEsc(this.t("so_new_quote"))}"><h2>${soEsc(this.t("so_new_quote"))}</h2>
      <label class="of-field" for="soCust"><span>${soEsc(this.t("so_f_customer"))}</span><select id="soCust" data-in="of:so:qcustomer">${customers.map((n) => `<option value="${soEsc(n)}"${n === this.qCustomer ? " selected" : ""}>${soEsc(n)}</option>`).join("")}</select></label>
      ${this.grid("ql", this.qlCols()).html(this.c.t, soEsc, "of:so:grid")}
      <label class="of-field" for="soOrderDisc"><span>${soEsc(this.t("so_f_order_disc"))}</span><input id="soOrderDisc" data-in="of:so:orderdisc" inputmode="decimal" autocomplete="off" value="${soEsc(this.orderDisc)}" placeholder="${soEsc(this.t("of_grid_eg", { x: this.t("of_hint_percent") }))}"></label>
      <p class="note">${soEsc(this.t("so_disc_rule"))}</p><div class="acl-acts">${this.btn("savequote", "so_save_quote", "primary")}</div></section>`;
        const quotes = S.quotes.slice().reverse().map((q) => [`<span class="of-nowrap">${soEsc(q.no)}</span>`, soEsc(q.customer), soEsc(this.money(S.quoteNet(q))), soEsc(soPct(S.deepest(q))) + this.promoNote(q.lines), soEsc(this.t(`so_q_${q.state}`)) + (q.state === "in_review" ? ` · ${soEsc(this.t("so_approvals", { n: q.approvals.length, of: S.needs(q) }))}` : "") + (q.sign ? ` · ${soEsc(this.t(`sg_s_${S.signState(q)}`))}` : ""), this.quoteActs(q)]);
        const orders = S.orders.slice().reverse().map((o) => [`<span class="of-nowrap">${soEsc(o.no)}</span>`, soEsc(o.customer), soEsc(this.t(`so_o_${o.state}`)) + (o.holdWhy.length && o.state === "credit_hold" ? ` · ${soEsc(o.holdWhy.map((h) => this.t(`so_hold_${h}`)).join(", "))}` : ""), soEsc(String(soQtyText(S.backorders(o)))), this.orderActs(o)]);
        const invoices = S.invoices.slice().reverse().map((iv) => { const it = this.c.books().findItem("1100", S.profile(iv.customer)?.payer ?? iv.customer, iv.no); return [`<span class="of-nowrap">${soEsc(iv.no)}</span>`, soEsc(iv.customer), soEsc(this.money(iv.total)), soEsc(iv.due), soEsc(this.money(it?.open ?? 0)), `<span class="acl-acts">${this.btn(`retopen:${iv.no}`, "so_return", "link")}${this.btn(`trail:${iv.no}`, "so_trail", "link")}</span>`]; });
        const release = this.open.startsWith("release:") ? `<section class="of-form"><h2>${soEsc(this.t("so_release_title", { no: this.open.slice(8) }))}</h2><label class="of-field" for="soRelWhy"><span>${soEsc(this.t("so_f_reason"))}</span><input id="soRelWhy" data-in="of:so:releasewhy" autocomplete="off" value="${soEsc(this.releaseWhy)}" placeholder="${soEsc(this.t("of_grid_eg", { x: this.t("so_hint_release") }))}"></label><p class="note">${soEsc(this.t("so_release_rule"))}</p><div class="acl-acts">${this.btn(`release:${this.open.slice(8)}`, "so_release", "primary")}${this.btn("close", "crl_cancel")}</div></section>` : "";
        const sendForm = this.open.startsWith("send:") ? this.sendForm(this.open.slice(5)) : "";
        const retForm = this.open.startsWith("return:") ? this.returnForm(this.open.slice(7)) : "";
        const trail = this.open.startsWith("trail:") ? this.trailHtml(this.open.slice(6)) : "";
        const signForm = this.open.startsWith("sign:") ? this.signForm(this.open.slice(5)) : "";
        return `${this.top("so_orders")}${release}${sendForm}${retForm}${trail}${signForm}${form}${this.bundleQuoteForm(customers)}
      <h2>${soEsc(this.t("so_quotes"))}</h2>${quotes.length ? this.table(["so_col_no", "so_f_customer", "of_net", "so_f_disc", "of_col_state", "of_col_action"], quotes) : `<p class="note">${soEsc(this.t("so_none"))}</p>`}
      <h2>${soEsc(this.t("so_orders_h"))}</h2>${orders.length ? this.table(["so_col_no", "so_f_customer", "of_col_state", "so_col_backorder", "of_col_action"], orders) : `<p class="note">${soEsc(this.t("so_none"))}</p>`}
      <h2>${soEsc(this.t("so_invoices_h"))}</h2>${invoices.length ? `${this.table(["so_col_no", "so_f_customer", "of_total", "acl_f_due", "so_col_open", "of_col_action"], invoices)}${outputsHtml((k) => this.t(k), soEsc, "of:so:out:so_orders")}` : `<p class="note">${soEsc(this.t("so_none"))}</p>`}`;
    }
    /** Sends an issued quote to be signed through LynkFiles: who signs, in order, and the kind of signature. */
    signForm(no) {
        const q = this.sales.q(no);
        if (!q)
            return "";
        const levels = O2C.signature.levels.map((l) => [l, this.t(`sg_l_${l}`)]);
        return `<section class="of-form"><h2>${soEsc(this.t("sg_title", { no }))}</h2>
      <label class="of-field" for="soSigners"><span>${soEsc(this.t("sg_f_signers"))}</span><textarea id="soSigners" data-in="of:so:sg:signers" data-draft="so:signers" rows="3" autocomplete="off" placeholder="${soEsc(this.t("of_grid_eg", { x: this.t("sg_hint_signers") }))}">${soEsc(this.sg.signers)}</textarea></label>
      <label class="of-field" for="soSignLevel"><span>${soEsc(this.t("sg_f_level"))}</span><select id="soSignLevel" data-in="of:so:sg:level">${levels.map(([a, b]) => `<option value="${a}"${a === this.sg.level ? " selected" : ""}>${soEsc(b)}</option>`).join("")}</select></label>
      <p class="note">${soEsc(this.t("sg_rule"))}</p><div class="acl-acts">${this.btn(`sendsign:${no}`, "sg_send", "primary")}${this.btn("close", "crl_cancel")}</div></section>`;
    }
    ruleText(r) { return this.t(`cpq_rule_${r.kind}`, { a: r.sku, b: r.other }); }
    /** A quote of a bundle configured in LynkCRM's engine: the bundle, the options chosen and how many, checked as they are picked. */
    bundleQuoteForm(customers) {
        const C = this.cpq;
        if (!C.bundles.length)
            return "";
        if (!C.bundle(this.bq.bundle)) {
            this.bq.bundle = C.bundles[0].id;
            this.bq.opts = [];
        }
        const b = C.bundle(this.bq.bundle), count = Number.parseInt(this.bq.count, 10), conf = C.configure(b.id, this.bq.opts, Number.isFinite(count) ? count : 0, this.qCustomer, this.c.today);
        const net = conf.why ? 0 : conf.lines.reduce((s, l) => s + this.sales.lineNet(l, 0), 0);
        const opts = b.parts.filter((p) => !p.required).map((p) => `<label class="of-check"><input type="checkbox" data-in="of:so:bq:opt:${soEsc(p.sku)}"${this.bq.opts.includes(p.sku) ? " checked" : ""}><span>${soEsc(this.itemName(p.sku))}</span></label>`).join("");
        const parts = b.parts.filter((p) => p.required).map((p) => this.itemName(p.sku)).join(", ");
        return `<section class="of-form" aria-label="${soEsc(this.t("cpq_quote_bundle"))}"><h2>${soEsc(this.t("cpq_quote_bundle"))}</h2>
      <label class="of-field" for="soBqCust"><span>${soEsc(this.t("so_f_customer"))}</span><select id="soBqCust" data-in="of:so:qcustomer">${customers.map((n) => `<option value="${soEsc(n)}"${n === this.qCustomer ? " selected" : ""}>${soEsc(n)}</option>`).join("")}</select></label>
      <label class="of-field" for="soBqBundle"><span>${soEsc(this.t("cpq_f_bundle"))}</span><select id="soBqBundle" data-in="of:so:bq:bundle">${C.bundles.map((x) => `<option value="${soEsc(x.id)}"${x.id === b.id ? " selected" : ""}>${soEsc(`${x.name} · ${soPct(x.discBp)}%`)}</option>`).join("")}</select></label>
      <p class="note">${soEsc(this.t("cpq_comes_with", { parts }))}</p>
      ${opts ? `<fieldset class="of-field"><legend>${soEsc(this.t("cpq_f_options"))}</legend>${opts}</fieldset>` : ""}
      <label class="of-field" for="soBqCount"><span>${soEsc(this.t("cpq_f_count"))}</span><input id="soBqCount" data-in="of:so:bq:count" inputmode="numeric" autocomplete="off" value="${soEsc(this.bq.count)}" placeholder="${soEsc(this.t("of_grid_eg", { x: this.t("cpq_hint_count") }))}"></label>
      ${conf.why ? noticeHtml(this.t, { level: "warning", text: conf.rule ? this.ruleText(conf.rule) : this.t(conf.why), how: this.t("cpq_how_choose") }) : `<p><strong>${soEsc(this.t("cpq_net", { amount: this.money(net) }))}</strong></p>`}
      <div class="acl-acts">${this.btn("savebundlequote", "so_save_quote", "primary")}</div></section>`;
    }
    itemName(sku) { const n = this.stock.items.find((i) => i.sku === sku)?.name; return n ? `${sku} ${n}` : sku; }
    /** Lines held for an order whose units carry their own number (or are costed by lot): which ones leave is named, never guessed. */
    toName(no) {
        const o = this.sales.so(no);
        if (!o)
            return [];
        return o.lines.flatMap((l, line) => { const it = this.stock.item(l.sku), qty = this.sales.ready(l); return l.holdId && qty > 0 && it && (it.tracking === "serial" || it.costing === "specific") ? [{ line, sku: l.sku, qty, kind: it.tracking === "serial" ? "serial" : "lot" }] : []; });
    }
    sendForm(no) {
        return `<section class="of-form"><h2>${soEsc(this.t("so_deliver"))} · ${soEsc(no)}</h2>${this.toName(no).map((x) => `<p class="note">${soEsc(`${this.itemName(x.sku)} · ${soQtyText(x.qty)}`)}</p>${this.nameField(`soSend${x.line}`, `of:so:send:${x.line}`, x.kind, this.sending[String(x.line)] ?? "")}`).join("")}
      <div class="acl-acts">${this.btn(`deliver:${no}`, "so_deliver", "primary")}${this.btn("close", "crl_cancel")}</div></section>`;
    }
    nameField(id, input, kind, v) {
        return `<label class="of-field" for="${id}"><span>${soEsc(this.t(kind === "serial" ? "wh_f_serials" : "wh_f_lot"))}</span><input id="${id}" data-in="${input}" autocomplete="off" dir="auto" value="${soEsc(v)}" placeholder="${soEsc(this.t("of_grid_eg", { x: this.t(kind === "serial" ? "wh_hint_serials" : "wh_hint_lot") }))}"></label>`;
    }
    returnForm(invNo) {
        const iv = this.sales.inv(invNo);
        if (!iv)
            return "";
        const track = this.stock.item(iv.lines.find((l) => String(l.line) === this.ret.line)?.sku ?? "")?.tracking ?? "none";
        const lineOpts = iv.lines.map((l) => [String(l.line), `${l.sku} · ${soQtyText(l.qty - this.sales.returnedQty(invNo, l.line))}`]);
        const sel = (id, key, label, opts, v) => `<label class="of-field" for="${id}"><span>${soEsc(this.t(label))}</span><select id="${id}" data-in="of:so:ret:${key}">${opts.map(([a, b]) => `<option value="${soEsc(a)}"${a === v ? " selected" : ""}>${soEsc(b)}</option>`).join("")}</select></label>`;
        return `<section class="of-form"><h2>${soEsc(this.t("so_return_title", { no: invNo }))}</h2>
      ${sel("soRetLine", "line", "so_f_item", lineOpts, this.ret.line)}
      <label class="of-field" for="soRetQty"><span>${soEsc(this.t("so_f_qty"))}</span><input id="soRetQty" data-in="of:so:ret:qty" inputmode="decimal" autocomplete="off" value="${soEsc(this.ret.qty)}" placeholder="${soEsc(this.t("of_grid_eg", { x: this.t("of_hint_qty") }))}"></label>
      ${track === "none" ? "" : this.nameField("soRetIds", "of:so:ret:ids", track, this.ret.ids)}
      ${sel("soRetCond", "condition", "so_f_condition", O2C.stock.conditions.map((c) => [c, this.t(`so_cond_${c}`)]), this.ret.condition)}
      ${sel("soRetWhy", "reason", "so_f_reason", O2C.returns.reasons.map((r) => [r, this.t(`so_ret_${r}`)]), this.ret.reason)}
      <p class="note">${soEsc(this.t("so_return_rule"))}</p><div class="acl-acts">${this.btn(`return:${invNo}`, "so_give_credit", "primary")}${this.btn("close", "crl_cancel")}</div></section>`;
    }
    trailHtml(start) {
        const steps = this.sales.chain(start);
        return `<section class="of-form"><h2>${soEsc(this.t("so_trail_title", { no: start }))}</h2><ol class="rows acl-trail">${steps.map((s) => `<li><span>${soEsc(`${this.t(`so_k_${s.kind}`)} ${s.no}`)}${s.from ? ` · ${soEsc(this.t("so_from", { no: s.from }))}` : ""}</span><span class="note">${soEsc(s.day)}</span></li>`).join("")}</ol>${this.btn("close", "of_back_to_list", "link")}</section>`;
    }
    // ---- Credit and terms ------------------------------------------------------------------------------------------------------
    pgCols() {
        return [{ key: "name", label: "so_f_customer", kind: "text", hint: "crl_hint_company" }, { key: "limit", label: "so_f_limit", kind: "amount", hint: "of_hint_price" },
            { key: "terms", label: "so_f_terms", kind: "amount", hint: "so_hint_terms" }, { key: "payer", label: "so_f_payer", kind: "text", hint: "crl_hint_group" },
            { key: "country", label: "crl_f_country", kind: "text", format: "country", example: this.sales.seller.country }, { key: "taxno", label: "so_f_taxno", kind: "text", hint: "so_hint_taxno" }];
    }
    credit() {
        const S = this.sales, b = this.c.books();
        const rows = S.profiles.map((p) => {
            const late = b.openItems("customers", this.c.today).items.some((it) => it.party === p.payer && it.late > O2C.credit.overdue_days);
            return [soEsc(p.name), soEsc(p.limit ? this.money(p.limit) : this.t("so_no_limit")), soEsc(this.t("so_days", { n: p.terms })), soEsc(p.payer), soEsc(this.money(S.exposure(p.name))), soEsc(this.t(p.hold ? "so_hold_manual_hold" : late ? "so_hold_overdue" : "so_ok")),
                `<span class="acl-acts">${this.btn(`hold:${p.name}`, p.hold ? "so_lift_hold" : "so_put_hold", "link")}</span>`];
        });
        return `${this.top("so_credit")}<p class="note">${soEsc(this.t("so_credit_rule", { days: O2C.credit.overdue_days }))}</p>
      <h2>${soEsc(this.t("so_add_customers"))}</h2>${this.grid("pg", this.pgCols(), { terms: "30" }).html(this.c.t, soEsc, "of:so:grid")}<div class="acl-acts">${this.btn("saveprofiles", "crl_check_add", "primary")}</div>
      ${rows.length ? this.table(["so_f_customer", "so_f_limit", "so_f_terms", "so_f_payer", "so_col_exposure", "of_col_state", "of_col_action"], rows) : ""}`;
    }
    // ---- Tax codes -------------------------------------------------------------------------------------------------------------
    tgCols() {
        return [{ key: "code", label: "tx_f_code", kind: "text", format: "code_short" }, { key: "kind", label: "tx_f_kind", kind: "choice", options: O2C.tax.kinds.map((k) => [k, this.t(`tx_k_${k}`)]) },
            { key: "rate", label: "tx_f_rate", kind: "amount", hint: "of_hint_percent" }, { key: "from", label: "tx_f_from", kind: "date", hint: "of_hint_date" },
            { key: "account", label: "tx_f_account", kind: "text", hint: "tx_hint_account" }, { key: "box", label: "tx_f_box", kind: "text", hint: "tx_hint_box" }];
    }
    taxCodes() {
        const rows = this.tax.codes.map((c) => [soEsc(c.code), soEsc(this.t(`tx_k_${c.kind}`)), soEsc(c.rates.map((r) => `${soPct(r.rate_bp)}% · ${r.from}`).join("; ") || "0%"), soEsc(c.compound ? this.t("tx_compound") : ""), soEsc(c.account), soEsc(c.box)]);
        return `${this.top("acc_taxcodes")}<p class="note">${soEsc(this.t("tx_rule"))}</p>
      <h2>${soEsc(this.t("tx_add"))}</h2>${this.grid("tg", this.tgCols(), { kind: "standard", account: "2100" }).html(this.c.t, soEsc, "of:so:grid")}<div class="acl-acts">${this.btn("savetax", "crl_check_add", "primary")}</div>
      ${rows.length ? this.table(["tx_f_code", "tx_f_kind", "tx_f_rate", "tx_f_compound", "tx_f_account", "tx_f_box"], rows) : `<p class="note">${soEsc(this.t("tx_none"))}</p>`}`;
    }
    // ---- Price books and bundles (LynkCRM's engine, offered here too) ---------------------------------------------------------
    skuOpts() { return this.sales.prices.map((p) => [p.sku, this.itemName(p.sku)]); }
    bkCols() { return [{ key: "sku", label: "so_f_item", kind: "choice", options: this.skuOpts() }, { key: "price", label: "of_price", kind: "amount", hint: "of_hint_price" }]; }
    bpCols() { return [{ key: "sku", label: "so_f_item", kind: "choice", options: this.skuOpts() }, { key: "qty", label: "so_f_qty", kind: "amount", hint: "of_hint_qty" }, { key: "req", label: "cpq_f_required", kind: "choice", options: [["yes", this.t("cpq_req_yes")], ["no", this.t("cpq_req_no")]] }]; }
    brCols() { return [{ key: "sku", label: "cpq_f_rule_part", kind: "choice", options: this.skuOpts() }, { key: "kind", label: "cpq_f_rule", kind: "choice", options: O2C.cpq.compatibility.map((k) => [k, this.t(`cpq_k_${k}`)]) }, { key: "other", label: "cpq_f_rule_other", kind: "choice", options: [["", this.t("gl_none")], ...this.skuOpts()] }]; }
    field(id, key, label, hint, value, mode = "text") {
        return `<label class="of-field" for="${id}"><span>${soEsc(this.t(label))}</span><input id="${id}" data-in="of:so:${key}" inputmode="${mode}" autocomplete="off" value="${soEsc(value)}" placeholder="${soEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
    }
    cpqPage() {
        const S = this.sales, C = this.cpq;
        if (!S.prices.length)
            return `${this.top("so_cpq")}<div class="of-empty"><p>${soEsc(this.t("cpq_empty"))}</p><div class="acl-acts">${this.btn("sample", "so_load_sample", "primary")}</div></div>`;
        const books = C.books.map((b) => [soEsc(b.name), soEsc(b.to ? `${b.from} · ${b.to}` : b.from), soEsc(String(b.entries.length)), soEsc(Object.entries(C.given).filter(([, v]) => v === b.id).map(([k]) => k).join(", "))]);
        const bundles = C.bundles.map((b) => [soEsc(b.name), soEsc(b.parts.map((p) => `${p.sku}${p.required ? "" : ` (${this.t("cpq_req_no")})`}`).join(", ")), soEsc(`${soPct(b.discBp)}%`), soEsc(b.rules.map((r) => this.ruleText(r)).join("; "))]);
        const customers = S.profiles.map((p) => p.name);
        if (!customers.includes(this.giveTo.customer)) {
            this.giveTo.customer = customers[0] ?? "";
            this.giveTo.book = C.given[this.giveTo.customer] ?? "";
        }
        const sel = (id, key, label, opts, v) => `<label class="of-field" for="${id}"><span>${soEsc(this.t(label))}</span><select id="${id}" data-in="of:so:${key}">${opts.map(([a, b]) => `<option value="${soEsc(a)}"${a === v ? " selected" : ""}>${soEsc(b)}</option>`).join("")}</select></label>`;
        return `${this.top("so_cpq")}<p class="note">${soEsc(this.t("cpq_rule"))}</p>
      <h2>${soEsc(this.t("cpq_books"))}</h2>${books.length ? this.table(["crl_f_name", "cpq_col_dates", "cpq_col_items", "cpq_col_given"], books) : `<p class="note">${soEsc(this.t("so_none"))}</p>`}
      <section class="of-form"><h2>${soEsc(this.t("cpq_new_book"))}</h2>${this.field("soBkName", "book:name", "crl_f_name", "cpq_hint_book", this.book.name)}${this.field("soBkFrom", "book:from", "acl_f_from", "of_hint_date", this.book.from, "numeric")}${this.field("soBkTo", "book:to", "cpq_f_to", "of_hint_date", this.book.to, "numeric")}
        ${this.grid("bk", this.bkCols()).html(this.c.t, soEsc, "of:so:grid")}<div class="acl-acts">${this.btn("savebook", "cpq_save_book", "primary")}</div></section>
      ${C.books.length && customers.length ? `<section class="of-form"><h2>${soEsc(this.t("cpq_give"))}</h2>${sel("soGiveCust", "give:customer", "so_f_customer", customers.map((n) => [n, n]), this.giveTo.customer)}${sel("soGiveBook", "give:book", "cpq_f_book", [["", this.t("cpq_list_prices")], ...C.books.map((b) => [b.id, b.name])], this.giveTo.book)}<div class="acl-acts">${this.btn("givebook", "cpq_give_btn")}</div></section>` : ""}
      ${this.promotionsPart()}
      <h2>${soEsc(this.t("cpq_bundles"))}</h2>${bundles.length ? this.table(["crl_f_name", "cpq_f_parts", "so_f_disc", "cpq_f_rules"], bundles) : `<p class="note">${soEsc(this.t("so_none"))}</p>`}
      <section class="of-form"><h2>${soEsc(this.t("cpq_new_bundle"))}</h2>${this.field("soBdName", "bund:name", "crl_f_name", "cpq_hint_bundle", this.bund.name)}${this.field("soBdDisc", "bund:disc", "so_f_disc", "of_hint_percent", this.bund.disc, "decimal")}
        <h3>${soEsc(this.t("cpq_f_parts"))}</h3>${this.grid("bpart", this.bpCols(), { qty: "1", req: "yes" }).html(this.c.t, soEsc, "of:so:grid")}
        <h3>${soEsc(this.t("cpq_f_rules"))}</h3><p class="note">${soEsc(this.t("cpq_rules_note"))}</p>${this.grid("brule", this.brCols(), { kind: "requires", other: "" }).html(this.c.t, soEsc, "of:so:grid")}
        <div class="acl-acts">${this.btn("savebundle", "cpq_save_bundle", "primary")}</div></section>`;
    }
    // ---- Promotions (SD-002; catalog/o2c.v1.json promotions) ------------------------------------------------------------------
    promoNote(lines) {
        const names = [...new Set(lines.filter((l) => l.promo).map((l) => `${l.promo.name} ${soPct(l.promo.offBp)}%`))];
        return names.length ? `<br><span class="note">${soEsc(this.t("so_promo_given", { names: names.join(", ") }))}</span>` : "";
    }
    prCols() {
        return [{ key: "name", label: "crl_f_name", kind: "text", hint: "so_hint_promo" }, { key: "sku", label: "so_f_item", kind: "choice", options: [["*", this.t("so_promo_every")], ...this.skuOpts()] },
            { key: "min", label: "so_f_min_qty", kind: "amount", hint: "of_hint_qty" }, { key: "off", label: "so_f_off", kind: "amount", hint: "of_hint_percent" },
            { key: "from", label: "so_f_promo_from", kind: "date", hint: "of_hint_date" }, { key: "to", label: "so_f_promo_to", kind: "date", hint: "of_hint_date" }];
    }
    promotionsPart() {
        const S = this.sales;
        const rows = S.promotions.slice().reverse().map((p) => [soEsc(p.name), soEsc(p.sku === "*" ? this.t("so_promo_every") : this.itemName(p.sku)), soEsc(soQtyText(p.minQty)), soEsc(`${soPct(p.offBp)}%`),
            soEsc(`${p.from} · ${p.to}`), soEsc(this.t(p.ended ? "so_promo_ended" : p.to < this.c.today ? "so_promo_over" : p.from > this.c.today ? "so_promo_soon" : "so_promo_on")),
            p.ended ? "" : `<span class="acl-acts">${this.btn(`endpromo:${p.id}`, "so_promo_end", "link")}</span>`]);
        return `<h2>${soEsc(this.t("so_promos"))}</h2><p class="note">${soEsc(this.t("so_promo_rule"))}</p>
      ${rows.length ? this.table(["crl_f_name", "so_f_item", "so_f_min_qty", "so_f_off", "cpq_col_dates", "of_col_state", "of_col_action"], rows) : `<p class="note">${soEsc(this.t("so_none"))}</p>`}
      <section class="of-form"><h2>${soEsc(this.t("so_promo_new"))}</h2>${this.grid("pr", this.prCols(), { sku: "*", min: "0" }).html(this.c.t, soEsc, "of:so:grid")}<div class="acl-acts">${this.btn("savepromos", "crl_check_add", "primary")}</div></section>`;
    }
    /** One Save adds every good row; a row with a problem stays with its reason (the shared table rule). */
    savePromos() {
        const g = this.grid("pr", this.prCols(), { sku: "*", min: "0" }), keep = [];
        let n = 0;
        let why = "";
        for (const r of g.filled()) {
            const min = parseAmount((r["min"] ?? "").trim() || "0", 3), off = this.bp(r["off"]);
            const res = min === null || off === null ? { ok: false, why: "so_why_discount" } : this.sales.setPromotion({ name: r["name"] ?? "", sku: r["sku"] ?? "*", minQty: min, offBp: off, from: (r["from"] ?? "").trim(), to: (r["to"] ?? "").trim() }, this.who);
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
    saveBook() {
        const g = this.grid("bk", this.bkCols()), entries = g.filled().map((r) => ({ sku: r["sku"] ?? "", price: parseAmount(r["price"] ?? "", 2) ?? -1 }));
        const r = this.cpq.saveBook({ id: `PB-${this.cpq.books.length + 1}`, name: this.book.name, from: this.book.from.trim(), to: this.book.to.trim() || null, entries });
        this.said(r, "cpq_ok_book", { name: this.book.name.trim() });
        if (r.ok) {
            g.reset(1);
            this.book = { name: "", from: "", to: "" };
        }
    }
    saveBundle() {
        const gp = this.grid("bpart", this.bpCols(), { qty: "1", req: "yes" }), gr = this.grid("brule", this.brCols(), { kind: "requires", other: "" }), disc = this.bp(this.bund.disc);
        const parts = gp.filled().map((r) => ({ sku: r["sku"] ?? "", qty: parseAmount(r["qty"] ?? "", 3) ?? -1, required: r["req"] !== "no" }));
        const rules = gr.filled().filter((r) => (r["other"] ?? "") !== "" && r["other"] !== r["sku"]).map((r) => ({ kind: (r["kind"] === "excludes" ? "excludes" : "requires"), sku: r["sku"] ?? "", other: r["other"] ?? "" }));
        if (disc === null) {
            this.note = { ok: false, text: this.t("so_why_discount") };
            return;
        }
        const r = this.cpq.saveBundle({ id: `BD-${this.cpq.bundles.length + 1}`, name: this.bund.name, parts, rules, discBp: disc });
        if (!r.ok && r.rule) {
            this.note = { ok: false, text: `${this.t(r.why ?? "cpq_why_rule")} ${this.ruleText(r.rule)}` };
            return;
        }
        this.said(r, "cpq_ok_bundle", { name: this.bund.name.trim() });
        if (r.ok) {
            gp.reset(1);
            gr.reset(1);
            this.bund = { name: "", disc: "" };
        }
    }
    saveBundleQuote() {
        const n = Number.parseInt(this.bq.count, 10);
        const r = this.sales.quoteBundles({ customer: this.qCustomer, bundles: [{ id: this.bq.bundle, chosen: this.bq.opts, count: Number.isFinite(n) && String(n) === this.bq.count.trim() ? n : 0 }], by: this.who });
        const rule = r.rule;
        if (!r.ok && rule) {
            this.note = { ok: false, text: this.ruleText(rule) };
            return;
        }
        this.said(r, "so_ok_quote", { no: r.id ?? "" });
        if (r.ok) {
            this.bq.opts = [];
            this.bq.count = "1";
        }
    }
    sendSign(no) {
        const signers = this.sg.signers.split("\n").map((x) => x.trim()).filter(Boolean);
        const r = this.sales.sendForSignature(no, signers, (this.sg.level === "simple" ? "simple" : "identity_checked"), this.who);
        this.said(r, "sg_ok_sent", { no });
        if (r.ok) {
            this.open = "";
            this.sg.signers = "";
        }
    }
    /** Sample: the next signer opens the quote and signs the version shown (a real signer does this on their own device). */
    signAsNext(no) {
        const q = this.sales.q(no), r = q?.sign ? this.signer.req(q.sign) : undefined, who = r ? this.signer.next(r)[0] : undefined;
        if (!q || !r || who === undefined) {
            this.note = { ok: false, text: this.t("sg_why_not_yours") };
            return;
        }
        const h = this.sales.quoteHash(q);
        this.signer.see(r.id, who, h);
        this.said(this.signer.sign(r.id, who, h), r.level === "simple" ? "sg_ok_signed" : "sg_ok_waiting", { name: who });
    }
    // ---- outputs ---------------------------------------------------------------------------------------------------------------
    docFor() {
        const root = typeof document !== "undefined" ? document.documentElement : null, S = this.sales;
        return { title: this.t("so_invoices_h"), about: [this.t("of_out_made", { date: this.c.today })], lang: root?.lang || "en", dir: root?.dir === "rtl" ? "rtl" : "ltr", file: `${this.t("so_invoices_h")} ${this.c.today}`,
            sections: [{ heading: this.t("so_invoices_h"), table: { head: [this.t("so_col_no"), this.t("so_f_customer"), this.t("of_net"), this.t("tx_f_tax"), this.t("of_total"), this.t("acl_f_due")], num: [2, 3, 4],
                        rows: S.invoices.map((iv) => [iv.no, iv.customer, { text: this.money(iv.net), minor: iv.net, decimals: 2 }, { text: this.money(iv.tax), minor: iv.tax, decimals: 2 }, { text: this.money(iv.total), minor: iv.total, decimals: 2 }, iv.due]) } }] };
    }
    // ---- a sample, entered through the same actions ----------------------------------------------------------------------------
    loadSample() {
        const day = this.c.today, b = this.c.books(), by = this.who;
        const home = this.c.country?.() ?? "";
        this.sales.seller = { country: home, business: true };
        this.tax.setCode({ code: "STD", kind: "standard", rates: [{ from: "2026-01-01", rate_bp: 1800 }], compound: false, account: "2100", box: "1" });
        this.tax.setCode({ code: "ZERO", kind: "zero", rates: [], compound: false, account: "2100", box: "2" });
        this.tax.setCode({ code: "RC", kind: "reverse_charge", rates: [], compound: false, account: "2100", box: "3" });
        this.stock.addItem("LAP-15", this.t("so_sample_item_1"));
        this.stock.addItem("DOCK-1", this.t("so_sample_item_2"));
        this.stock.receive({ sku: "LAP-15", wh: "MAIN", qty: 40_000, unitCost: 90_000, ref: "GRN-1", day });
        b.stockIn({ date: day, ref: "GRN-1", amount: 3_600_000, way: "bank", by });
        this.stock.receive({ sku: "DOCK-1", wh: "MAIN", qty: 5_000, unitCost: 12_000, ref: "GRN-2", day });
        b.stockIn({ date: day, ref: "GRN-2", amount: 60_000, way: "bank", by });
        this.sales.setPrice({ sku: "LAP-15", price: 120_000, taxCode: "STD", goods: true, wh: "MAIN" });
        this.sales.setPrice({ sku: "DOCK-1", price: 18_000, taxCode: "STD", goods: true, wh: "MAIN" });
        this.sales.setProfile({ name: this.t("of_sample_customer_1"), limit: 5_000_000, terms: 30, country: home });
        this.sales.setProfile({ name: this.t("of_sample_customer_3"), limit: 0, terms: 14, country: home });
        this.sales.setPromotion({ name: this.t("so_sample_promo"), sku: "DOCK-1", minQty: 5_000, offBp: 1000, from: day, to: fromDayNumber(dayNumber(day) + 30) }, "u-owner"); // a promotion the owner set
        const q = this.sales.quote({ customer: this.t("of_sample_customer_1"), lines: [{ sku: "LAP-15", qty: 20_000, discBp: 500 }, { sku: "DOCK-1", qty: 8_000 }], orderDiscBp: 300, by });
        this.sales.submit(q.id);
        this.sales.respond(q.id, "accepted");
        this.sales.convert(q.id, by);
        // a care plan (a service, never stock), a partner price book and a bundle with a rule, all through LynkCRM's engine
        this.stock.addItem("CARE-1", this.t("so_sample_item_3"));
        this.sales.setPrice({ sku: "CARE-1", price: 25_000, taxCode: "STD", goods: false, wh: "MAIN" });
        this.cpq.saveBook({ id: "PB-1", name: this.t("cpq_sample_book"), from: day, to: null, entries: [{ sku: "LAP-15", price: 112_000 }] });
        this.cpq.give(this.t("of_sample_customer_1"), "PB-1");
        this.cpq.saveBundle({ id: "BD-1", name: this.t("cpq_sample_bundle"), parts: [{ sku: "LAP-15", qty: 1_000, required: true }, { sku: "CARE-1", qty: 1_000, required: true }, { sku: "DOCK-1", qty: 1_000, required: false }], rules: [], discBp: 1500 });
        // the sample group company of LynkCRM's sample: a bundle quote approved, issued and waiting for its signature, which LynkCRM
        // shows on that company's page through LynkInv's copies
        this.sales.setProfile({ name: "Halden Group", limit: 10_000_000, terms: 30, country: home });
        const hq = this.sales.quoteBundles({ customer: "Halden Group", bundles: [{ id: "BD-1", chosen: ["DOCK-1"], count: 5 }], by });
        if (hq.ok) {
            this.sales.submit(hq.id);
            this.sales.approve(hq.id, "u-jean");
            this.sales.issue(hq.id);
            this.sales.sendForSignature(hq.id, ["Maya Lindqvist"], "identity_checked", by);
        }
        this.sampleOn = true;
    }
    // ---- acting ----------------------------------------------------------------------------------------------------------------
    gridOf(id) { return id === "pr" ? this.grid("pr", this.prCols(), { sku: "*", min: "0" }) : id === "bk" ? this.grid("bk", this.bkCols()) : id === "bpart" ? this.grid("bpart", this.bpCols(), { qty: "1", req: "yes" }) : id === "brule" ? this.grid("brule", this.brCols(), { kind: "requires", other: "" }) : id === "ql" ? this.grid("ql", this.qlCols()) : id === "pg" ? this.grid("pg", this.pgCols(), { terms: "30" }) : id === "tg" ? this.grid("tg", this.tgCols(), { kind: "standard", account: "2100" }) : null; }
    bp(s) { const n = parseAmount((s ?? "").trim() || "0", 2); return n === null || n < 0 || n > 10000 ? null : n; }
    saveQuote() {
        const g = this.grid("ql", this.qlCols()), rows = g.filled(), od = this.bp(this.orderDisc);
        const lines = rows.map((r) => ({ sku: r["sku"] ?? "", qty: parseAmount(r["qty"] ?? "", 3) ?? -1, discBp: this.bp(r["disc"]) ?? -1 }));
        if (od === null || lines.some((l) => l.discBp < 0)) {
            this.note = { ok: false, text: this.t("so_why_discount") };
            return;
        }
        const r = this.sales.quote({ customer: this.qCustomer, lines, orderDiscBp: od, by: this.who });
        this.said(r, "so_ok_quote", { no: r.id ?? "" });
        if (r.ok) {
            g.reset(1);
            this.orderDisc = "";
        }
    }
    saveProfiles() {
        const g = this.grid("pg", this.pgCols(), { terms: "30" }), keep = [];
        let n = 0;
        let why = "";
        for (const r of g.filled()) {
            const limit = parseAmount(r["limit"] || "0", 2), terms = Number.parseInt(r["terms"] || "30", 10);
            const res = limit === null ? { ok: false, why: "so_why_amount" } : this.sales.setProfile({ name: r["name"] ?? "", limit, terms, payer: (r["payer"] ?? "").trim() || (r["name"] ?? "").trim(), country: (r["country"] ?? "").trim().toUpperCase(), taxNumber: (r["taxno"] ?? "").trim() });
            if (res.ok)
                n++;
            else {
                keep.push(r);
                why ||= res.why ?? "";
            }
        }
        g.rows = keep.length ? keep : [];
        if (!keep.length)
            g.reset(1);
        this.note = why ? { ok: false, text: this.t(why) } : { ok: true, text: this.t("crl_added", { n }) };
    }
    saveTax() {
        const g = this.grid("tg", this.tgCols(), { kind: "standard", account: "2100" }), keep = [];
        let n = 0;
        let why = "";
        for (const r of g.filled()) {
            const rate = this.bp(r["rate"]);
            const res = rate === null ? { ok: false, why: "tx_why_rate" } : this.tax.setCode({ code: (r["code"] ?? "").trim().toUpperCase(), kind: (r["kind"] ?? "standard"), rates: ["standard", "reduced"].includes(r["kind"] ?? "") ? [{ from: (r["from"] ?? "").trim(), rate_bp: rate }] : [], compound: false, account: (r["account"] ?? "").trim(), box: (r["box"] ?? "").trim() });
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
    /** Handles "of:so:..." acts; returns false for anything else. */
    act(a) {
        if (!a.startsWith("of:so:"))
            return false;
        const [, , k = "", v = "", w = ""] = a.split(":"), S = this.sales, who = this.who;
        if (k !== "grid")
            this.note = null;
        if (k === "sample") {
            if (!S.prices.length)
                this.loadSample();
        }
        else if (k === "go")
            this.jump = v;
        else if (k === "grid") {
            const g = this.gridOf(v);
            if (g) {
                const n = g.act(a.split(":").slice(3).join(":"));
                if (n > 0)
                    this.note = { ok: true, text: this.t("of_grid_added", { n }) };
            }
        }
        else if (k === "savequote")
            this.saveQuote();
        else if (k === "saveprofiles")
            this.saveProfiles();
        else if (k === "savetax")
            this.saveTax();
        else if (k === "savebook")
            this.saveBook();
        else if (k === "savepromos")
            this.savePromos();
        else if (k === "endpromo")
            this.said(S.endPromotion(v, who), "so_ok_promo_ended");
        else if (k === "savebundle")
            this.saveBundle();
        else if (k === "givebook") {
            const r = this.cpq.give(this.giveTo.customer, this.giveTo.book);
            this.said(r, "cpq_ok_given", { customer: this.giveTo.customer, book: this.cpq.book(this.giveTo.book)?.name ?? this.t("cpq_list_prices") });
        }
        else if (k === "savebundlequote")
            this.saveBundleQuote();
        else if (k === "signopen") {
            if (this.sales.q(v)) {
                this.open = `sign:${v}`;
            }
        }
        else if (k === "sendsign")
            this.sendSign(v);
        else if (k === "sgsign")
            this.signAsNext(v);
        else if (k === "sgyes" || k === "sgno") {
            const q = S.q(v), r = q?.sign ? this.signer.req(q.sign) : undefined, name = r?.signers[Number(w)] ?? "";
            this.said(r ? this.signer.partnerAnswer(r.id, name, k === "sgyes") : { ok: false, why: "sg_why_not_waiting" }, k === "sgyes" ? "sg_ok_partner_yes" : "sg_ok_partner_no", { name });
        }
        else if (k === "submit")
            this.said(S.submit(v), "so_ok_submitted", { no: v });
        else if (k === "approve")
            this.said(S.approve(v, who), "so_ok_approved", { no: v });
        else if (k === "issue")
            this.said(S.issue(v), "so_ok_issued", { no: v });
        else if (k === "accept")
            this.said(S.respond(v, "accepted"), "so_ok_accepted", { no: v });
        else if (k === "reject")
            this.said(S.respond(v, "rejected"), "so_ok_rejected", { no: v });
        else if (k === "convert") {
            const r = S.convert(v, who);
            this.said(r, S.so(r.id ?? "")?.state === "credit_hold" ? "so_ok_order_held" : "so_ok_order", { no: r.id ?? "" });
        }
        else if (k === "releaseopen") {
            if (!S.so(v))
                return true;
            this.open = `release:${v}`;
            this.releaseWhy = "";
        }
        else if (k === "release") {
            const r = S.releaseHold(v, who, this.releaseWhy);
            this.said(r, "so_ok_released", { no: v });
            if (r.ok)
                this.open = "";
        }
        else if (k === "deliver") {
            const name = this.toName(v), o = S.so(v);
            if (name.length && this.open !== `send:${v}`) {
                this.open = `send:${v}`;
                this.sending = {};
                return true;
            }
            const pick = name.length && o ? o.lines.map((l, line) => ({ line, qty: S.ready(l) })).filter((x) => x.qty > 0).map((x) => { const n = name.find((y) => y.line === x.line), said = (this.sending[String(x.line)] ?? "").trim(); return !n || !said ? x : n.kind === "serial" ? { ...x, serials: soWords(said) } : { ...x, lot: said }; }) : undefined;
            const r = S.deliver(v, who, pick);
            this.said(r, "so_ok_delivered", { no: r.id ?? "" });
            if (r.ok && name.length)
                this.open = "";
        }
        else if (k === "invoice") {
            const r = S.invoice(v, who);
            this.said(r, "so_ok_invoiced", { no: r.id ?? "" });
        }
        else if (k === "cancel")
            this.said(S.cancel(v), "so_ok_cancelled", { no: v });
        else if (k === "retopen") {
            if (!S.inv(v))
                return true;
            this.open = `return:${v}`;
            this.ret = { line: String(S.inv(v).lines[0]?.line ?? 0), qty: "1", condition: "good", reason: "not_needed", ids: "" };
        }
        else if (k === "return") {
            const qty = parseAmount(this.ret.qty, 3) ?? -1, ids = this.ret.ids.trim();
            const r = S.returnGoods(v, [{ line: Number(this.ret.line), qty, condition: this.ret.condition === "damaged" ? "damaged" : "good", reason: this.ret.reason, ...(!ids ? {} : this.stock.item(S.inv(v)?.lines.find((l) => String(l.line) === this.ret.line)?.sku ?? "")?.tracking === "serial" ? { serials: soWords(ids) } : { lot: ids }) }], who);
            this.said(r, "so_ok_credit", { no: r.id ?? "" });
            if (r.ok)
                this.open = "";
        }
        else if (k === "trail") {
            if (S.trail.some((x) => x.no === v))
                this.open = `trail:${v}`;
        }
        else if (k === "close")
            this.open = "";
        else if (k === "hold") {
            const p = S.profile(v);
            if (p) {
                S.setProfile({ name: p.name, hold: !p.hold });
                this.note = { ok: true, text: this.t(p.hold ? "so_ok_hold_on" : "so_ok_hold_off", { name: p.name }) };
            }
        }
        else if (k === "out") {
            const kind = w;
            if (OUTPUT_KINDS.includes(kind))
                deliverOutput(this.docFor(), kind);
        }
        return true;
    }
    jump = null;
    takeJump() { const j = this.jump; this.jump = null; return j; }
    input(key, value) {
        if (!key.startsWith("of:so:"))
            return false;
        const rest = key.slice(6);
        if (rest === "who") {
            if (ACC_PEOPLE.some((p) => p.id === value))
                this.who = value;
        }
        else if (rest === "qcustomer")
            this.qCustomer = value;
        else if (rest === "orderdisc")
            this.orderDisc = value;
        else if (rest === "releasewhy")
            this.releaseWhy = value;
        else if (rest.startsWith("send:"))
            this.sending[rest.slice(5)] = value;
        else if (rest.startsWith("ret:"))
            this.ret[rest.slice(4)] = value;
        else if (rest.startsWith("book:"))
            this.book[rest.slice(5)] = value;
        else if (rest.startsWith("bund:"))
            this.bund[rest.slice(5)] = value;
        else if (rest === "give:customer") {
            this.giveTo.customer = value;
            this.giveTo.book = this.cpq.given[value] ?? "";
        }
        else if (rest.startsWith("give:"))
            this.giveTo[rest.slice(5)] = value;
        else if (rest.startsWith("sg:"))
            this.sg[rest.slice(3)] = value;
        else if (rest === "bq:bundle") {
            this.bq.bundle = value;
            this.bq.opts = [];
        }
        else if (rest === "bq:count")
            this.bq.count = value;
        else if (rest.startsWith("bq:opt:")) {
            const sku = rest.slice(7), on = value === "on" || value === "true";
            this.bq.opts = on ? [...new Set([...this.bq.opts, sku])] : this.bq.opts.filter((x) => x !== sku);
        }
        else if (rest.startsWith("grid:")) {
            const id = rest.split(":")[1] ?? "", g = this.gridOf(id);
            g?.input(rest.slice(5), value);
        }
        return true;
    }
}
