/** LynkStock's manufacturing on screen (enterprise step 10; catalog/making.v1.json; Johnny's task ERP-06): production orders, bills of
 *  materials with work centres, prices and the rolled-up standard cost, quality checks with failed units, and what each order cost
 *  against its standard. Drawn only here from ts/src/makinglive.ts; it posts to LynkAcc's books once, by each record's own number.
 *  Words live in web/office (prefix mk_). The host binds data-act (of:mk:...) and data-in (of:mk:...). */
import { MAKING } from "./making.generated.js";
import { LiveMaking } from "./makinglive.js";
import { ACC_PEOPLE } from "./accview.js";
import { noticeHtml } from "./errorbox.js";
import { DataGrid } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { dayNumber, fromDayNumber } from "./books.js";
export const MK_PAGES = ["mk_orders", "mk_boms", "mk_quality", "mk_costs"];
const mkEsc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const mkNum = (q) => { const a = Math.abs(q), w = Math.trunc(a / 1000), f = a % 1000; return `${q < 0 ? "-" : ""}${w}${f ? `.${String(f).padStart(3, "0").replace(/0+$/, "")}` : ""}`; };
const MK_STATE = { draft: "of_state_draft", released: "of_state_approved", replaced: "fw_log_superseded", planned: "sd_visit_planned", done: "ag_log_done", closed: "bu_o_closed", cancelled: "bu_o_cancelled", waiting: "sd_col_waiting", passed: "fw_test_pass", failed: "bu_p_failed", open: "acl_dispute_open" };
const MK_VAR = { material_price: "co_col_price_var", material_quantity: "co_col_qty_var", time: "co_unit_hours", overhead: "co_okind_overhead", scrap: "mk_scrap", rounding: "mk_v_rounding" };
export class MkView {
    c;
    who = "u-owner";
    note = null;
    sampleOn = false;
    open = "";
    f = {};
    jump = null;
    ce = new DataGrid("mkc", [], 0);
    pr = new DataGrid("mkp", [], 0);
    ln = new DataGrid("mkl", [], 0);
    boundTo = null;
    E;
    constructor(c) {
        this.c = c;
    }
    takeJump() { const j = this.jump; this.jump = null; return j; }
    /** The engine works on LynkStock's own stock and posts to the books open now. */
    get X() {
        const s = this.c.stock();
        if (!s.people.length)
            s.people = ACC_PEOPLE;
        if (s !== this.boundTo) {
            this.boundTo = s;
            const B = this.c.books;
            this.E = new LiveMaking(ACC_PEOPLE, s, { post: (o) => B().production(o), writeOff: (o) => B().stockDifference(o), late: (o) => B().stockCost(o) }, () => this.c.today);
        }
        return this.E;
    }
    get S() { return this.c.stock(); }
    t = (k, v) => this.c.t(k, v);
    m = (n) => `<bdi class="of-nowrap">${mkEsc(this.c.money(n))}</bdi>`;
    code = (s) => `<bdi class="of-nowrap">${mkEsc(s)}</bdi>`;
    btn(act, word, cls = "secondary") { return `<button class="${cls}" data-act="of:mk:${mkEsc(act)}">${mkEsc(this.t(word))}</button>`; }
    field(id, key, label, hint, mode = "text", raw = false) {
        return `<label class="of-field" for="${id}"><span>${mkEsc(raw ? label : this.t(label))}</span><input id="${id}" data-in="of:mk:f:${mkEsc(key)}" inputmode="${mode}" autocomplete="off" value="${mkEsc(this.f[key] ?? "")}" placeholder="${mkEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
    }
    select(id, key, label, opts) {
        const v = this.f[key] ?? opts[0]?.[0] ?? "";
        return `<label class="of-field" for="${id}"><span>${mkEsc(this.t(label))}</span><select id="${id}" data-in="of:mk:f:${mkEsc(key)}">${opts.map(([a, b]) => `<option value="${mkEsc(a)}"${a === v ? " selected" : ""}>${mkEsc(b)}</option>`).join("")}</select></label>`;
    }
    table(head, rows, num = []) {
        return `<div class="dg-wrap"><table class="of-table of-stack"><thead><tr>${head.map((h, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${mkEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${mkEsc(this.t(head[i]))}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    acts(list) { return list.length ? `<div class="acl-acts">${list.join("")}</div>` : ""; }
    inl(list) { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
    why = (w) => `<span class="of-why">${mkEsc(this.t(w))}</span>`;
    st = (s) => mkEsc(this.t(MK_STATE[s] ?? "of_state_draft"));
    person = (id) => { const p = ACC_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : id; };
    item = (sku) => this.S.item(sku)?.name ?? sku;
    boss = () => ["owner", "manager"].includes(ACC_PEOPLE.find((p) => p.id === this.who)?.role ?? "");
    said(r, ok = "acl_ok_kept") { this.note = r.ok ? { ok: true, text: this.t(ok) } : { ok: false, text: this.t(r.why ?? "acl_why_state") }; }
    qty = (k) => { const s = (this.f[k] ?? "").trim(); return s ? parseAmount(s, 3) ?? -1 : 0; };
    none = () => `<p class="note">${mkEsc(this.t("so_none"))}</p>`;
    draw(page) {
        const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") })) : "";
        const top = `<h1>${mkEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${mkEsc(this.t("wh_sample_on"))}</span></p>` : ""}
      <label class="of-field acl-who" for="mkWho"><span>${mkEsc(this.t("acl_working_as"))}</span><select id="mkWho" data-in="of:mk:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${mkEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`)}</option>`).join("")}</select></label>${n}`;
        const X = this.X;
        if (!X.boms.length && (page !== "mk_boms" || !this.S.items.length))
            return `${top}<div class="of-empty"><p>${mkEsc(this.t("mk_first"))}</p><div class="acl-acts">${this.btn("sample", "bu_load_sample", "primary")}${this.btn(this.S.items.length ? "go:mk_boms" : "go:st_items", this.S.items.length ? "mk_new_bom" : "wh_add_items")}</div></div>`;
        const rule = page === "mk_costs" ? "" : `<p class="note">${mkEsc(this.t(`mk_rule_${page.slice(3)}`))}</p>`;
        return top + rule + (page === "mk_orders" ? this.ordersPage() : page === "mk_boms" ? this.bomsPage() : page === "mk_quality" ? this.qualityPage() : this.costsPage());
    }
    // ---- production orders ------------------------------------------------------------------------------------------------------------
    ordersPage() {
        const X = this.X, made = X.boms.filter((b) => b.state === "released").map((b) => [b.product, this.item(b.product)]);
        const whs = this.S.warehouses.map((w) => [w.code, `${w.code} ${w.name}`]);
        const form = `<section class="of-form"><h2>${mkEsc(this.t("mk_new_order"))}</h2>${made.length ? `<div class="acl-form">${this.select("mkProd", "prod", "gl_dim_product", made)}${this.field("mkQty", "qty", "of_quantity", "of_hint_qty", "decimal")}${this.select("mkWh", "wh", "wh_f_warehouse", whs)}${this.field("mkDue", "due", "iv_col_due", "of_hint_date", "numeric")}</div>${this.acts([this.btn("plan", "mk_new_order", "primary")])}` : this.why("mk_why_no_cost")}</section>`;
        return `${form}${X.orders.length ? X.orders.slice().reverse().map((o) => this.orderHtml(o)).join("") : this.none()}`;
    }
    orderHtml(o) {
        const X = this.X, a = [], m = X.made(o), live = o.state === "released", mine = [...o.issues, ...o.times, ...o.outputs].some((x) => x.by === this.who);
        if (o.state === "planned")
            a.push(this.boss() ? this.btn(`release:${o.no}`, "of_do_approve", "primary") : this.why("so_why_role"));
        if (live) {
            if (X.needs(o.no).some((n) => n.need > n.issued && n.free))
                a.push(this.btn(`all:${o.no}`, "mk_issue_all", "primary"));
            a.push(this.btn(`rep:${o.no}`, "mk_record_made"));
            if (o.outputs.length)
                a.push(this.btn(`finish:${o.no}`, "ag_finish"));
        }
        if (o.state === "done")
            a.push(!MAKING.order.close.includes(ACC_PEOPLE.find((p) => p.id === this.who)?.role ?? "") ? this.why("fa_why_role") : mine ? this.why("acl_why_own") : this.btn(`close:${o.no}`, "gr_close", "primary"));
        if (["planned", "released"].includes(o.state) && !o.issues.length && !o.times.length && !o.outputs.length)
            a.push(this.btn(`cancel:${o.no}`, "crl_cancel", "link"));
        const mats = X.needs(o.no).map((n) => [mkEsc(this.item(n.sku)), mkNum(n.need), mkNum(n.issued), n.short && (live || o.state === "planned") ? mkNum(n.short) : "—"]);
        const time = o.cost.lines.filter((l) => l.kind === "time").map((l) => [mkEsc(X.centre(l.ref)?.name ?? l.ref), mkNum(Math.round(l.qty * o.qty / o.cost.lot)), mkNum(o.times.filter((t) => t.centre === l.ref && !t.rework).reduce((s, t) => s + t.hours, 0))]);
        const what = [["out", this.t("mk_good")], ...o.bom.comps.map((c) => [`i:${c.sku}`, this.item(c.sku)]), ...o.cost.lines.filter((l) => l.kind === "time").map((l) => [`t:${l.ref}`, `${X.centre(l.ref)?.name ?? l.ref} (${this.t("co_unit_hours")})`])];
        const rep = this.open === `rep:${o.no}` ? `<div class="acl-form">${this.select("mkRep", "rep", "mk_record_made", what)}${this.field("mkRepQty", "repqty", "mk_f_qty_hours", "of_hint_qty", "decimal")}${(this.f["rep"] ?? "out") === "out" ? `${this.field("mkScrap", "repscrap", "mk_scrap", "of_hint_qty", "decimal")}${this.field("mkRepWhy", "repwhy", "acl_f_reason", "mk_hint_what")}` : ""}</div>${this.acts([this.btn(`dorep:${o.no}`, "acl_save", "primary"), this.btn("shut", "crl_cancel")])}` : "";
        return `<section class="of-form"><h3>${this.code(o.no)} · ${mkEsc(this.item(o.product))} · ${o.state === "released" ? mkEsc(this.t("of_state_approved")) : this.st(o.state)}</h3>
      <p class="note">${mkEsc(this.t("mk_made", { good: mkNum(m.good), scrap: mkNum(m.scrap), of: mkNum(o.qty) }))} · ${mkEsc(this.t("iv_col_due"))} <bdi>${mkEsc(o.due)}</bdi> · ${mkEsc(this.t("of_acct_1220"))} ${this.m(X.wip(o))}</p>
      ${this.table(["so_f_item", "mk_col_needed", "sc_col_used", "wh_col_short"], mats, [1, 2, 3])}${time.length ? this.table(["mk_f_centre", "co_unit_hours", "sc_col_used"], time, [1, 2]) : ""}${rep}${this.acts(a)}</section>`;
    }
    // ---- bills of materials, work centres, prices and the standard cost --------------------------------------------------------------
    gridOf(id, cols) {
        const old = this[id], g = new DataGrid(old.id, cols, 0);
        g.rows = old.rows.length ? old.rows : [Object.fromEntries(cols.map((c) => [c.key, ""]))];
        this[id] = g;
        return g;
    }
    ceGrid() { return this.gridOf("ce", [{ key: "code", label: "wh_f_code", kind: "text", hint: "wh_hint_code" }, { key: "name", label: "crl_f_name", kind: "text", hint: "mk_hint_centre" }, { key: "rate", label: "mk_f_rate_hour", kind: "amount", hint: "of_hint_price" }]); }
    prGrid() { return this.gridOf("pr", [{ key: "sku", label: "so_f_item", kind: "choice", options: this.items() }, { key: "price", label: "wh_col_unit_cost", kind: "amount", hint: "of_hint_price" }, { key: "source", label: "fa_col_source", kind: "text", hint: "co_s_mat_source" }]); }
    lnGrid() { return this.gridOf("ln", [{ key: "ref", label: "mk_f_line", kind: "choice", options: [...this.items().map(([a, b]) => [`i:${a}`, b]), ...this.X.centres.map((c) => [`t:${c.code}`, `${c.code} ${c.name}`])] }, { key: "qty", label: "mk_f_qty_hours", kind: "amount", hint: "of_hint_qty" }, { key: "setup", label: "mk_f_setup", kind: "amount", hint: "of_hint_qty" }, { key: "loss", label: "mk_f_loss", kind: "amount", hint: "of_hint_percent" }]); }
    items() { return this.S.items.filter((i) => !this.S.variants(i.sku).length).map((i) => [i.sku, `${i.sku} ${i.name}`]); }
    bomsPage() {
        const X = this.X, items = this.items();
        const centres = X.centres.length ? this.table(["mk_f_centre", "mk_f_rate_hour"], X.centres.map((c) => [`${this.code(c.code)} ${mkEsc(c.name)}`, this.m(c.rate)]), [1]) : "";
        const prices = X.prices.length ? this.table(["so_f_item", "wh_col_unit_cost", "fa_col_source"], X.prices.map((p) => [mkEsc(this.item(p.sku)), this.m(p.price), mkEsc(p.source)]), [1]) : "";
        const boms = X.boms.slice().reverse().filter((b) => b.state !== "replaced").map((b) => {
            const rows = [...b.comps.map((c) => [mkEsc(this.item(c.sku)), mkNum(c.qty), c.lossBp ? `${c.lossBp / 100}%` : "—"]), ...b.steps.map((s) => [mkEsc(X.centre(s.centre)?.name ?? s.centre), mkNum(s.setup + s.run), "—"])];
            const a = b.state === "draft" ? [b.by === this.who ? this.why("acl_why_own") : this.boss() ? this.btn(`bomok:${b.id}`, "of_do_approve", "primary") : this.why("so_why_role")] : [this.btn(`cost:${b.product}`, "mk_work_cost")];
            const chk = b.checks.map((c) => `${c.name}: ${mkNum(c.min)}–${mkNum(c.max)}`).join(", ");
            return `<section class="of-form"><h3>${mkEsc(this.item(b.product))} · ${mkEsc(this.t("gl_col_version"))} ${b.version} · ${this.st(b.state)}</h3><p class="note">${mkEsc(this.t("co_col_lot"))} ${mkNum(b.lot)} · ${mkEsc(this.t("co_col_overhead"))} ${b.overheadBp / 100}${chk ? ` · ${mkEsc(chk)}` : ""}</p>${this.table(["mk_f_line", "mk_f_qty_hours", "mk_f_loss"], rows, [1, 2])}${this.acts(a)}</section>`;
        }).join("");
        const rolls = X.rolls.slice().reverse().filter((r) => r.state !== "replaced").map((r) => {
            const a = r.state === "draft" ? [r.by === this.who ? this.why("acl_why_own") : this.boss() ? this.btn(`costok:${r.id}`, "of_do_approve", "primary") : this.why("so_why_role")] : [];
            return `<section class="of-form"><h3>${this.code(r.id)} · ${mkEsc(this.item(r.top))} · ${this.st(r.state)}</h3>${r.costs.slice().reverse().map((c) => `<h4>${mkEsc(this.item(c.product))} · ${this.m(c.unit)}</h4>${this.table(["mk_f_line", "of_quantity", "of_col_rate", "of_col_amount"], [...c.lines.map((l) => [mkEsc(l.kind === "time" ? X.centre(l.ref)?.name ?? l.ref : this.item(l.ref)), mkNum(l.qty), this.m(l.rate), this.m(l.amount)]), [mkEsc(this.t("co_okind_overhead")), "—", `${c.overheadBp / 100}%`, this.m(c.overhead)], [`<strong>${mkEsc(this.t("of_total"))}</strong>`, mkNum(c.lot), this.m(c.unit), `<strong>${this.m(c.total)}</strong>`]], [1, 2, 3])}`).join("")}${this.acts(a)}</section>`;
        }).join("");
        return `${boms ? `<h2>${mkEsc(this.t("of_page_mk_boms"))}</h2>${boms}` : ""}${rolls ? `<h2>${mkEsc(this.t("co_estimates"))}</h2>${rolls}` : ""}
      <section class="of-form"><h2>${mkEsc(this.t("mk_centres"))}</h2>${centres}${this.ceGrid().html(this.c.t, mkEsc, "of:mk:grid")}${this.acts([this.btn("centres", "crl_check_add", "primary")])}</section>
      <section class="of-form"><h2>${mkEsc(this.t("mk_prices"))}</h2>${prices}${this.prGrid().html(this.c.t, mkEsc, "of:mk:grid")}${this.acts([this.btn("prices", "crl_check_add", "primary")])}</section>
      <section class="of-form"><h2>${mkEsc(this.t("mk_new_bom"))}</h2><div class="acl-form">${this.select("mkBp", "bprod", "gl_dim_product", items)}${this.field("mkBl", "blot", "co_col_lot", "of_hint_qty", "decimal")}${this.field("mkBo", "bover", "co_col_overhead", "of_hint_percent", "decimal")}</div>${this.lnGrid().html(this.c.t, mkEsc, "of:mk:grid")}
        <div class="acl-form">${this.field("mkCk", "ckname", "mk_f_check", "mk_hint_check")}${this.field("mkCl", "ckmin", "mk_f_min", "of_hint_qty", "decimal")}${this.field("mkCh", "ckmax", "mk_f_max", "of_hint_qty", "decimal")}</div>${this.acts([this.btn("bom", "crl_check_add", "primary")])}</section>`;
    }
    // ---- quality -------------------------------------------------------------------------------------------------------------------------
    qualityPage() {
        const X = this.X, wait = X.inspections.filter((i) => i.state === "waiting"), done = X.inspections.filter((i) => i.state !== "waiting").slice().reverse();
        const lots = this.S.layers.filter((l) => l.qty > 0 && l.lot && !this.S.isBlocked(l.sku, l.wh, l.lot)), opts = [...new Map(lots.map((l) => [`${l.sku}|${l.wh}|${l.lot}`, `${this.item(l.sku)} · ${l.lot} · ${l.wh}`])).entries()];
        return `${wait.map((i) => this.checkHtml(i)).join("") || this.none()}${X.ncrs.length ? `<h2>${mkEsc(this.t("mk_failed_units"))}</h2>${X.ncrs.slice().reverse().map((n) => this.ncrHtml(n)).join("")}` : ""}
      ${opts.length ? `<section class="of-form"><h2>${mkEsc(this.t("mk_hold"))}</h2><div class="acl-form">${this.select("mkHold", "hold", "wh_f_lot", opts)}</div>${this.acts([this.btn("hold", "mk_hold")])}</section>` : ""}
      ${done.length ? `<h2>${mkEsc(this.t("of_page_mk_quality"))}</h2>${this.table(["so_col_no", "so_f_item", "wh_f_lot", "of_quantity", "mk_failed_units", "of_col_state"], done.map((i) => [this.code(i.id), mkEsc(this.item(i.sku)), this.code(i.lot), mkNum(i.qty), mkNum(i.failed), this.st(i.state)]), [3, 4])}` : ""}`;
    }
    checkHtml(i) {
        const fields = this.X.checksOf(i).map((c, n) => this.field(`mkRd${i.id}${n}`, `rd:${i.id}:${c.name}`, `${c.name} (${mkNum(c.min)}–${mkNum(c.max)})`, "of_hint_qty", "decimal", true)).join("");
        return `<section class="of-form"><h3>${this.code(i.id)} · ${mkEsc(this.item(i.sku))} · ${this.code(i.lot)}</h3><p class="note">${mkEsc(this.t("of_quantity"))} ${mkNum(i.qty)}${i.order ? ` · ${this.code(i.order)}` : ""}</p><div class="acl-form">${fields}${this.field(`mkFl${i.id}`, `fl:${i.id}`, "mk_failed_units", "of_hint_qty", "decimal")}${this.field(`mkFw${i.id}`, `fw:${i.id}`, "mk_f_wrong", "mk_hint_what")}</div>${this.acts([this.btn(`inspect:${i.id}`, "acl_save", "primary")])}</section>`;
    }
    ncrHtml(n) {
        const a = [];
        let form = "";
        if (!n.decision) {
            if (!this.boss())
                a.push(this.why("so_why_role"));
            else if (n.by === this.who)
                a.push(this.why("fa_why_own"));
            else {
                form = `<div class="acl-form">${this.field(`mkDw${n.id}`, `dw:${n.id}`, "acl_f_reason", "of_hint_reason")}</div>`;
                a.push(...["rework", "scrap", "use_as_is"].map((d) => this.btn(`decide:${n.id}:${d}`, `mk_d_${d}`)));
            }
        }
        else if (!n.settled && n.decision === "scrap")
            a.push(n.decidedBy === this.who ? this.why("acl_why_own") : this.boss() ? this.btn(`scrap:${n.id}`, "of_do_approve", "primary") : this.why("so_why_role"));
        else if (!n.settled && n.decision === "rework") {
            form = `<div class="acl-form">${this.select(`mkRc${n.id}`, `rc:${n.id}`, "mk_f_centre", this.X.centres.map((c) => [c.code, c.name]))}${this.field(`mkRh${n.id}`, `rh:${n.id}`, "co_unit_hours", "of_hint_qty", "decimal")}</div>`;
            a.push(this.btn(`rework:${n.id}`, "acl_save"));
        }
        if (n.decision && n.state === "open") {
            if (!n.action && this.boss()) {
                form += `<div class="acl-form">${this.field(`mkAw${n.id}`, `aw:${n.id}`, "mk_f_action", "mk_hint_action")}${this.select(`mkAo${n.id}`, `ao:${n.id}`, "co_col_owner", ACC_PEOPLE.map((p) => [p.id, this.t(p.name)]))}${this.field(`mkAd${n.id}`, `ad:${n.id}`, "iv_col_due", "of_hint_date", "numeric")}</div>`;
                a.push(this.btn(`action:${n.id}`, "acl_save"));
            }
            else if (n.action && !n.action.doneBy)
                a.push(n.action.owner === this.who ? this.btn(`did:${n.id}`, "ag_log_done", "primary") : this.why("fa_why_role"));
            else if (n.action?.doneBy && n.settled)
                a.push(n.action.doneBy === this.who ? this.why("acl_why_own") : this.boss() ? this.btn(`shutncr:${n.id}`, "gr_close", "primary") : this.why("so_why_role"));
        }
        const facts = [[mkEsc(this.t("mk_f_wrong")), mkEsc(n.what), mkEsc(this.person(n.by))]];
        if (n.decision)
            facts.push([mkEsc(this.t(`mk_d_${n.decision}`)), mkEsc(n.why), mkEsc(this.person(n.decidedBy))]);
        if (n.action)
            facts.push([mkEsc(this.t("mk_f_action")), `${mkEsc(n.action.what)} · <bdi>${mkEsc(n.action.due)}</bdi>`, mkEsc(this.person(n.action.owner))]);
        return `<section class="of-form"><h3>${this.code(n.id)} · ${mkNum(n.qty)} × ${mkEsc(this.item(n.sku))} · ${this.st(n.state)}</h3>${this.table(["of_col_what", "acl_f_note", "co_col_owner"], facts)}${form}${this.acts(a)}</section>`;
    }
    // ---- cost against standard ----------------------------------------------------------------------------------------------------------
    costsPage() {
        const X = this.X, os = X.orders.filter((o) => o.outputs.length).slice().reverse(), wip = X.orders.reduce((s, o) => s + X.wip(o), 0), led = this.c.books().balance("1220");
        const check = this.table(["of_col_what", "wh_col_in_stock", "wh_col_in_books", "of_col_state"], [[mkEsc(this.t("of_acct_1220")), this.m(wip), this.m(led), mkEsc(wip === led ? this.t("wh_agrees") : this.t("of_col_difference"))]], [1, 2]);
        return `${check}${os.map((o) => {
            const v = X.variances(o.no), good = X.made(o).good, std = o.outputs.reduce((s, x) => s + x.value, 0);
            return `<section class="of-form"><h3>${this.code(o.no)} · ${mkEsc(this.item(o.product))} · ${this.st(o.state)}</h3>${this.table(["mk_good", "co_col_standard", "of_col_actual", "of_col_difference"], [[mkNum(good), this.m(std), this.m(std + v.total), this.m(v.total)]], [0, 1, 2, 3])}
        ${v.rows.length ? this.table(["of_col_what", "mk_f_line", "of_col_amount"], [...v.rows.map((r) => [mkEsc(this.t(MK_VAR[r.kind])), r.ref ? mkEsc(r.kind === "time" ? X.centre(r.ref)?.name ?? r.ref : this.item(r.ref)) : "—", this.m(r.amount)]), [`<strong>${mkEsc(this.t("of_total"))}</strong>`, "", `<strong>${this.m(v.total)}</strong>`]], [2]) : ""}</section>`;
        }).join("") || this.none()}`;
    }
    // ---- the sample --------------------------------------------------------------------------------------------------------------------
    loadSample() {
        const S = this.S, X = this.X, B = this.c.books(), day = this.c.today, wh = S.warehouses[0]?.code ?? "MAIN", due = fromDayNumber(dayNumber(day) + 7), src = this.t("co_s_mat_source");
        if (!S.warehouses.length)
            S.addWarehouse(wh, this.t("wh_hint_wh_name"));
        for (const [sku, name, qty, cost] of [["MK-TUBE", "co_s_mat_1", 500_000, 620], ["MK-BOLT", "mk_s_bolt", 1_000_000, 340], ["MK-FOAM", "co_s_mat_2", 100_000, 510]]) {
            S.addItem(sku, this.t(name));
            const r = S.receive({ sku, wh, qty, unitCost: cost, ref: `MKS-${sku}`, day });
            if (r.ok)
                B.stockIn({ date: day, ref: `MKS-${sku}`, amount: r.cost, way: "bank", by: "u-amina" });
        }
        S.addItem("MK-FRAME", this.t("mk_s_frame"));
        S.addItem("MK-CHAIR", this.t("co_hint_product"), { tracking: "lot" });
        X.setCentre({ code: "WELD", name: this.t("mk_s_smt"), rate: 6_000 }, "u-jean");
        X.setCentre({ code: "ASM", name: this.t("mk_hint_centre"), rate: 4_000 }, "u-jean");
        for (const [sku, price] of [["MK-TUBE", 600], ["MK-BOLT", 350], ["MK-FOAM", 500]])
            X.setPrice({ sku, price, source: src }, "u-amina");
        const p = X.addBom({ product: "MK-FRAME", lot: 100_000, comps: [{ sku: "MK-TUBE", qty: 100_000, lossBp: 0 }, { sku: "MK-BOLT", qty: 200_000, lossBp: 200 }], steps: [{ centre: "WELD", setup: 1_000, run: 4_000 }], overheadBp: 1_000 }, "u-amina");
        const d = X.addBom({ product: "MK-CHAIR", lot: 50_000, comps: [{ sku: "MK-FRAME", qty: 50_000, lossBp: 0 }, { sku: "MK-FOAM", qty: 50_000, lossBp: 0 }], steps: [{ centre: "ASM", setup: 500, run: 10_000 }], overheadBp: 800, checks: [{ name: this.t("mk_hint_check"), unit: "cm", min: 44_000, max: 46_000 }] }, "u-amina");
        X.releaseBom(p.id, "u-jean");
        X.releaseBom(d.id, "u-jean");
        const r = X.rollUp("MK-CHAIR", "u-amina");
        X.releaseCost(r.id, "u-jean");
        const o1 = X.plan({ product: "MK-FRAME", qty: 100_000, wh, due }, "u-amina").id;
        X.release(o1, "u-jean");
        X.issue(o1, "MK-TUBE", 102_000, "u-amina");
        X.issue(o1, "MK-BOLT", 204_000, "u-amina");
        X.time(o1, "WELD", 5_500, "u-amina");
        X.output(o1, 98_000, 2_000, "u-amina", { why: this.t("mk_hint_what") });
        X.finish(o1, "u-amina");
        X.close(o1, "u-jean");
        const o2 = X.plan({ product: "MK-CHAIR", qty: 50_000, wh, due }, "u-amina").id;
        X.release(o2, "u-jean");
        X.issueAll(o2, "u-amina");
        X.time(o2, "ASM", 11_000, "u-amina");
        X.output(o2, 30_000, 0, "u-amina");
        X.output(o2, 20_000, 0, "u-amina");
        X.inspect(X.inspections[0].id, { [this.t("mk_hint_check")]: 45_000 }, 4_000, this.t("mk_hint_what"), "u-jean");
        this.sampleOn = true;
    }
    act(a) {
        if (!a.startsWith("of:mk:"))
            return false;
        const [, , k = "", v = "", w = ""] = a.split(":"), who = this.who, X = this.X, f = this.f;
        if (k !== "grid")
            this.note = null;
        if (k === "sample") {
            if (!X.boms.length)
                this.loadSample();
        }
        else if (k === "go")
            this.jump = v;
        else if (k === "shut")
            this.open = "";
        else if (k === "grid") {
            const g = v === "mkc" ? this.ceGrid() : v === "mkp" ? this.prGrid() : v === "mkl" ? this.lnGrid() : null;
            if (g) {
                const n = g.act(a.split(":").slice(3).join(":"));
                if (n > 0)
                    this.note = { ok: true, text: this.t("of_grid_added", { n }) };
            }
        }
        else if (k === "centres")
            this.saveRows(this.ceGrid(), (r) => X.setCentre({ code: r["code"] ?? "", name: r["name"] ?? "", rate: parseAmount(r["rate"] ?? "", 2) ?? -1 }, who));
        else if (k === "prices")
            this.saveRows(this.prGrid(), (r) => X.setPrice({ sku: r["sku"] || this.items()[0]?.[0] || "", price: parseAmount(r["price"] ?? "", 2) ?? -1, source: r["source"] ?? "" }, who));
        else if (k === "bom")
            this.saveBom();
        else if (k === "bomok")
            this.said(X.releaseBom(v, who), "of_state_approved");
        else if (k === "cost") {
            const r = X.rollUp(v, who);
            this.said(r);
            if (r.missing?.length)
                this.note = { ok: false, text: this.t("mk_missing", { items: r.missing.map((s) => this.item(s)).join(", ") }) };
        }
        else if (k === "costok")
            this.said(X.releaseCost(v, who), "of_state_approved");
        else if (k === "plan") {
            const r = X.plan({ product: f["prod"] ?? X.boms.find((b) => b.state === "released")?.product ?? "", qty: this.qty("qty"), wh: f["wh"] ?? this.S.warehouses[0]?.code ?? "", due: (f["due"] ?? "").trim() || this.c.today }, who);
            this.said(r);
            if (r.ok)
                f["qty"] = "";
        }
        else if (k === "release")
            this.said(X.release(v, who), "of_state_approved");
        else if (k === "cancel")
            this.said(X.cancel(v, who));
        else if (k === "all") {
            const r = X.issueAll(v, who);
            this.said(r);
            if (r.ok && r.short.length)
                this.note = { ok: true, text: this.t("mk_ok_short", { items: r.short.map((s) => this.item(s)).join(", ") }) };
        }
        else if (k === "rep") {
            this.open = this.open === `rep:${v}` ? "" : `rep:${v}`;
            for (const x of ["rep", "repqty", "repscrap", "repwhy"])
                delete f[x];
        }
        else if (k === "dorep") {
            const [kind = "out", ref = ""] = (f["rep"] ?? "out").split(":"), q = this.qty("repqty");
            const r = kind === "i" ? X.issue(v, ref, q, who) : kind === "t" ? X.time(v, ref, q, who) : X.output(v, q, this.qty("repscrap"), who, { why: f["repwhy"] ?? "" });
            this.said(r);
            if (r.ok)
                this.open = "";
        }
        else if (k === "finish")
            this.said(X.finish(v, who));
        else if (k === "close")
            this.said(X.close(v, who));
        else if (k === "hold") {
            const [sku = "", wh = "", lot = ""] = (f["hold"] ?? "").split("|");
            const l = this.S.layers.find((x) => x.qty > 0 && x.lot && !this.S.isBlocked(x.sku, x.wh, x.lot));
            this.said(X.holdLot(sku ? { sku, wh, lot } : { sku: l?.sku ?? "", wh: l?.wh ?? "", lot: l?.lot ?? "" }, who));
            delete f["hold"];
        }
        else if (k === "inspect") {
            const i = X.inspections.find((x) => x.id === v);
            if (i)
                this.said(X.inspect(v, Object.fromEntries(X.checksOf(i).flatMap((c) => { const n = parseAmount((f[`rd:${v}:${c.name}`] ?? "").trim(), 3); return n === null ? [] : [[c.name, n]]; })), this.qty(`fl:${v}`), f[`fw:${v}`] ?? "", who));
        }
        else if (k === "decide")
            this.said(X.decide(v, w, f[`dw:${v}`] ?? "", who));
        else if (k === "rework") {
            const r = X.reworkTime(v, f[`rc:${v}`] ?? X.centres[0]?.code ?? "", this.qty(`rh:${v}`), who);
            this.said(r);
            if (r.ok)
                f[`rh:${v}`] = "";
        }
        else if (k === "scrap")
            this.said(X.approveScrap(v, who), "of_state_approved");
        else if (k === "action")
            this.said(X.setAction(v, { what: f[`aw:${v}`] ?? "", owner: f[`ao:${v}`] ?? ACC_PEOPLE[0].id, due: f[`ad:${v}`] ?? "" }, who));
        else if (k === "did")
            this.said(X.actionDone(v, who));
        else if (k === "shutncr")
            this.said(X.closeNcr(v, who));
        return true;
    }
    /** Every good row is saved; a problem row stays with its reason. */
    saveRows(g, save) {
        const keep = [];
        let n = 0, why = "";
        for (const r of g.filled()) {
            const x = save(r);
            if (x.ok)
                n++;
            else {
                keep.push(r);
                why ||= x.why ?? "acl_why_state";
            }
        }
        g.rows = keep;
        if (!keep.length)
            g.reset(1);
        this.note = why ? { ok: false, text: this.t(why) } : n ? { ok: true, text: this.t("crl_added", { n }) } : { ok: false, text: this.t("fa_why_nothing") };
    }
    saveBom() {
        const g = this.lnGrid(), first = g.cols[0].options?.[0]?.[0] ?? "", rows = g.filled().map((r) => ({ ref: r["ref"] || first, qty: parseAmount((r["qty"] ?? "").trim(), 3) ?? -1, setup: (r["setup"] ?? "").trim() ? parseAmount(r["setup"].trim(), 3) ?? -1 : 0, loss: (r["loss"] ?? "").trim() ? parseAmount(r["loss"].trim(), 2) ?? -1 : 0 }));
        const name = (this.f["ckname"] ?? "").trim(), over = (this.f["bover"] ?? "").trim();
        const r = this.X.addBom({ product: this.f["bprod"] ?? this.items()[0]?.[0] ?? "", lot: this.qty("blot"), overheadBp: over ? parseAmount(over, 2) ?? -1 : 0,
            comps: rows.filter((x) => x.ref.startsWith("i:")).map((x) => ({ sku: x.ref.slice(2), qty: x.qty, lossBp: x.loss })), steps: rows.filter((x) => x.ref.startsWith("t:")).map((x) => ({ centre: x.ref.slice(2), setup: x.setup, run: x.qty })), ...(name ? { checks: [{ name, unit: "", min: this.qty("ckmin"), max: this.qty("ckmax") }] } : {}) }, this.who);
        this.said(r);
        if (r.ok) {
            g.reset(1);
            for (const k of ["blot", "bover", "ckname", "ckmin", "ckmax"])
                this.f[k] = "";
        }
    }
    input(key, value) {
        if (!key.startsWith("of:mk:"))
            return false;
        const rest = key.slice(6);
        if (rest === "who") {
            if (ACC_PEOPLE.some((p) => p.id === value))
                this.who = value;
        }
        else if (rest.startsWith("f:"))
            this.f[rest.slice(2)] = value;
        else if (rest.startsWith("grid:")) {
            const id = rest.split(":")[1];
            (id === "mkc" ? this.ceGrid() : id === "mkp" ? this.prGrid() : id === "mkl" ? this.lnGrid() : null)?.input(rest.slice(5), value);
        }
        return true;
    }
}
