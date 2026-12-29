import { STOCK } from "./stock.generated.js";
import { ACC_PEOPLE } from "./accview.js";
import { noticeHtml } from "./errorbox.js";
import { alertNoteHtml } from "./alertcard.js";
import { DataGrid } from "./datagrid.js";
import { parseAmount } from "./enterprise.js";
import { dayNumber, fromDayNumber } from "./books.js";
import { PlaceBook } from "./placebook.js";
import { mwTown } from "./mapworld.js";
import { PlaceMap } from "./placemap.js";
export const STOCK_PAGES = ["st_items", "st_warehouses", "st_transfers", "st_counts", "st_value"];
const whEsc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const whQty = (q) => { const neg = q < 0, a = Math.abs(q), w = Math.trunc(a / 1000), f = a % 1000; return `${neg ? "-" : ""}${f ? `${w}.${String(f).padStart(3, "0").replace(/0+$/, "")}` : w}`; };
export class StockView {
    c;
    who = "u-owner";
    note = null;
    sampleOn = false;
    open = "";
    f = {};
    it = new DataGrid("wi", [], 0);
    bn = new DataGrid("wb", [], 0);
    tr = new DataGrid("wt", [], 0);
    jump = null;
    /** Where the warehouses are, and the map they stand on (MAP). */
    own = null;
    get book() { return this.c.places ?? (this.own ??= new PlaceBook(undefined, mwTown)); }
    map = new PlaceMap((k, v) => this.t(k, v), "of:wh", "whMap", () => this.book, () => this.mapWhat());
    constructor(c) {
        this.c = c;
    }
    t = (k, v) => this.c.t(k, v);
    m = (n) => whEsc(this.c.money(n));
    get S() { const s = this.c.stock(); if (!s.people.length)
        s.people = ACC_PEOPLE; return s; }
    takeJump() { const j = this.jump; this.jump = null; return j; }
    // ---- parts -----------------------------------------------------------------------------------------------------------------
    top(page) {
        const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("acl_fix_and_save") })) : "";
        const who = `<label class="of-field acl-who" for="whWho"><span>${whEsc(this.t("acl_working_as"))}</span><select id="whWho" data-in="of:wh:who">${ACC_PEOPLE.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${whEsc(p.role === "owner" ? this.t(p.name) : `${this.t(p.name)} · ${this.t(`of_role_${p.role}`)}`)}</option>`).join("")}</select></label>`;
        return `<h1>${whEsc(this.t(`of_page_${page}`))}</h1>${this.sampleOn ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${whEsc(this.t("wh_sample_on"))}</span></p>` : ""}${who}${n}`;
    }
    btn(act, word, cls = "secondary", vars) { return `<button class="${cls}" data-act="of:wh:${whEsc(act)}">${whEsc(this.t(word, vars))}</button>`; }
    field(id, key, label, hint, mode = "text") {
        return `<label class="of-field" for="${id}"><span>${whEsc(this.t(label))}</span><input id="${id}" data-in="of:wh:f:${key}" inputmode="${mode}" autocomplete="off" value="${whEsc(this.f[key] ?? "")}" placeholder="${whEsc(this.t("of_grid_eg", { x: this.t(hint) }))}"></label>`;
    }
    select(id, key, label, opts) {
        const v = this.f[key] ?? opts[0]?.[0] ?? "";
        return `<label class="of-field" for="${id}"><span>${whEsc(this.t(label))}</span><select id="${id}" data-in="of:wh:f:${key}">${opts.map(([a, b]) => `<option value="${whEsc(a)}"${a === v ? " selected" : ""}>${whEsc(b)}</option>`).join("")}</select></label>`;
    }
    table(head, rows, num = []) {
        return `<div class="dg-wrap${head.length > 5 ? " acl-wide" : ""}"><table class="of-table of-stack"><thead><tr>${head.map((h, i) => `<th${num.includes(i) ? ' class="of-num"' : ""}>${whEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${num.includes(i) ? ' class="of-num"' : ""} data-label="${whEsc(this.t(head[i]))}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    acts(list) { return list.length ? `<span class="acl-acts">${list.join("")}</span>` : ""; }
    why(word) { return `<span class="of-why">${whEsc(this.t(word))}</span>`; }
    said(r, okWord, vars = {}) { this.note = r.ok ? { ok: true, text: this.t(okWord, vars) } : { ok: false, text: this.t(r.why ?? "acl_why_state") }; }
    whOpts() { return this.S.warehouses.map((w) => [w.code, `${w.code} ${w.name}`]); }
    itemOpts(stocked = true) { return this.S.items.filter((i) => !stocked || !this.S.variants(i.sku).length).map((i) => [i.sku, `${i.sku} ${i.name}`]); }
    qty = (s) => parseAmount((s ?? "").trim(), 3);
    nameOf(id) { const p = ACC_PEOPLE.find((x) => x.id === id); return p ? this.t(p.name) : id; }
    empty(page) {
        return `${this.top(page)}<div class="of-empty"><p>${whEsc(this.t("wh_empty"))}</p><p class="note">${whEsc(this.t("wh_first"))}</p><div class="acl-acts">${this.btn("sample", "bu_load_sample", "primary")}${page === "st_items" ? "" : this.btn("go:st_items", "wh_add_items")}</div></div>`;
    }
    grid(id, cols) {
        const old = this[id], g = new DataGrid(old.id, cols, 0);
        g.rows = old.rows.length ? old.rows : [Object.fromEntries(cols.map((c) => [c.key, ""]))]; // a choice left alone means its first option
        this[id] = g;
        return g;
    }
    draw(page) {
        switch (page) {
            case "st_items": return this.itemsPage();
            case "st_warehouses": return this.S.warehouses.length || this.S.items.length ? this.placesPage() : this.empty(page);
            case "st_transfers": return this.S.warehouses.length > 1 ? this.transfersPage() : this.empty(page);
            case "st_counts": return this.S.warehouses.length ? this.countsPage() : this.empty(page);
            case "st_value": return this.S.items.length ? this.valuePage() : this.empty(page);
            default: return "";
        }
    }
    // ---- items (WH-001) --------------------------------------------------------------------------------------------------------
    itCols() {
        const yn = [["no", this.t("wh_no")], ["yes", this.t("wh_yes")]];
        return [{ key: "sku", label: "wh_f_code", kind: "text", hint: "wh_hint_code" }, { key: "name", label: "crl_f_name", kind: "text", hint: "wh_hint_name" },
            { key: "unit", label: "wh_f_unit", kind: "choice", options: STOCK.units.base.map((u) => [u, this.t(`wh_u_${u}`)]) },
            { key: "tracking", label: "wh_f_tracking", kind: "choice", options: STOCK.tracking.kinds.map((k) => [k, this.t(`wh_t_${k}`)]) },
            { key: "expiry", label: "wh_f_has_expiry", kind: "choice", options: yn },
            { key: "costing", label: "wh_f_costing", kind: "choice", options: STOCK.costing.methods.map((k) => [k, this.t(`wh_c_${k}`)]) },
            { key: "parent", label: "wh_f_parent", kind: "text", hint: "wh_hint_parent" }, { key: "attrs", label: "wh_f_attrs", kind: "text", hint: "wh_hint_attrs" }];
    }
    saveItems() {
        const g = this.grid("it", this.itCols()), keep = [];
        let n = 0, why = "";
        for (const r of g.filled()) {
            const attrs = {};
            for (const part of (r["attrs"] ?? "").split(";")) {
                const [k, v] = part.split("=").map((x) => x.trim());
                if (k && v)
                    attrs[k] = v;
            }
            const res = this.S.addItem((r["sku"] ?? "").trim(), r["name"] ?? "", { unit: r["unit"] || "each", tracking: (r["tracking"] || "none"), expiry: r["expiry"] === "yes", costing: (r["costing"] || "average"), ...((r["parent"] ?? "").trim() ? { parent: r["parent"].trim(), attrs } : {}) });
            if (res.ok && !this.S.items.some((i) => i.sku === (r["sku"] ?? "").trim() && i.name === (r["name"] ?? "").trim())) {
                keep.push(r);
                why ||= "wh_why_twice";
                continue;
            }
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
    itemsPage() {
        const S = this.S;
        const rows = S.items.map((i) => {
            const onHand = S.stockList().filter((x) => x.sku === i.sku), q = onHand.reduce((s, x) => s + x.onHand, 0), v = onHand.reduce((s, x) => s + x.value, 0), vars = S.variants(i.sku);
            const a = [this.btn(`unitopen:${i.sku}`, "wh_add_unit", "link"), this.btn(`methodopen:${i.sku}`, "wh_change_method", "link")];
            return [`<strong>${whEsc(i.sku)}</strong><br><span class="note">${whEsc(i.name)}${i.parent ? ` · ${whEsc(Object.entries(i.attrs).map(([k, x]) => `${k} ${x}`).join(", "))}` : ""}</span>`,
                whEsc([this.t(`wh_u_${i.unit}`), ...i.units.map((u) => this.t("wh_unit_of", { unit: u.code, n: u.per, base: this.t(`wh_u_${i.unit}`) }))].join(", ")),
                whEsc(`${this.t(`wh_t_${i.tracking}`)}${i.expiry ? ` · ${this.t("wh_with_expiry")}` : ""}`), whEsc(this.t(`wh_c_${i.costing}`)),
                vars.length ? whEsc(this.t("wh_variants_n", { n: vars.length })) : whEsc(whQty(q)), vars.length ? "" : this.m(v), this.acts(a)];
        });
        const sku = this.open.split(":")[1] ?? "", it = S.item(sku);
        const unitForm = this.open.startsWith("unitopen:") && it ? `<section class="of-form"><h2>${whEsc(this.t("wh_add_unit_for", { item: it.name }))}</h2><div class="acl-form">${this.field("whUnitCode", "ucode", "wh_f_unit_code", "wh_hint_unit_code")}${this.field("whUnitPer", "uper", "wh_f_unit_per", "wh_hint_unit_per", "numeric")}</div><div class="acl-acts">${this.btn(`addunit:${sku}`, "acl_save", "primary")}${this.btn("close", "crl_cancel")}</div></section>` : "";
        const methodForm = this.open.startsWith("methodopen:") && it ? `<section class="of-form"><h2>${whEsc(this.t("wh_change_method_for", { item: it.name }))}</h2><p class="note">${whEsc(this.t("wh_method_rule"))}</p>${this.select("whMethod", "method", "wh_f_costing", STOCK.costing.methods.map((k) => [k, this.t(`wh_c_${k}`)]))}<div class="acl-acts">${this.btn(`setmethod:${sku}`, "acl_save", "primary")}${this.btn("close", "crl_cancel")}</div></section>` : "";
        return `${this.top("st_items")}<p class="note">${whEsc(this.t("wh_items_rule"))}</p>${unitForm}${methodForm}
      ${rows.length ? this.table(["so_f_item", "wh_f_unit", "wh_f_tracking", "wh_f_costing", "wh_col_on_hand", "of_col_amount", "of_col_action"], rows, [4, 5]) : `<p class="note">${whEsc(this.t("so_none"))}</p>${this.btn("sample", "bu_load_sample")}`}
      <section class="of-form"><h2>${whEsc(this.t("wh_add_items"))}</h2><p class="note">${whEsc(this.t("wh_add_items_rule"))}</p>${this.grid("it", this.itCols()).html(this.c.t, whEsc, "of:wh:grid")}<div class="acl-acts">${this.btn("saveitems", "crl_check_add", "primary")}</div></section>`;
    }
    // ---- warehouses, bins and what is where ------------------------------------------------------------------------------------
    bnCols() { return [{ key: "wh", label: "wh_f_warehouse", kind: "choice", options: this.whOpts() }, { key: "zone", label: "wh_f_zone", kind: "text", hint: "wh_hint_zone" }, { key: "bin", label: "wh_f_bin", kind: "text", hint: "wh_hint_bin" }]; }
    placesPage() {
        const S = this.S, today = this.c.today, soon = fromDayNumber(dayNumber(today) + 30);
        const whs = S.warehouses.map((w) => [`<strong>${whEsc(w.code)}</strong>`, whEsc(w.name), whEsc(this.t(`wh_k_${w.kind}`)), whEsc(w.bins.length ? w.bins.map((b) => `${b.zone} · ${b.bin}`).join(", ") : this.t("wh_no_bins"))]);
        const layers = S.layers.filter((x) => x.qty > 0).sort((a, b) => a.sku.localeCompare(b.sku) || a.wh.localeCompare(b.wh) || a.seq - b.seq).map((x) => {
            const state = S.isBlocked(x.sku, x.wh, x.lot) ? this.t("wh_on_hold") : x.expiry && x.expiry < today ? this.t("wh_expired") : x.expiry && x.expiry <= soon ? this.t("wh_expires_soon") : "";
            return [whEsc(x.sku), whEsc(x.wh), whEsc(x.bin || "—"), whEsc(x.lot || "—"), whEsc(x.serial || "—"), `${whEsc(x.expiry || "—")}${state ? `<br><span class="of-why">${whEsc(state)}</span>` : ""}`, whEsc(whQty(x.qty)), this.m(x.value)];
        });
        const binsOf = (wh) => (S.warehouses.find((w) => w.code === wh)?.bins ?? []).map((b) => [b.bin, `${b.zone} · ${b.bin}`]);
        const mvWh = this.f["mvwh"] ?? S.warehouses[0]?.code ?? "";
        const move = S.warehouses.some((w) => w.bins.length) ? `<section class="of-form"><h2>${whEsc(this.t("wh_move_bins"))}</h2><p class="note">${whEsc(this.t("wh_move_rule"))}</p><div class="acl-form">${this.select("whMvItem", "mvsku", "so_f_item", this.itemOpts())}${this.select("whMvWh", "mvwh", "wh_f_warehouse", this.whOpts())}${this.select("whMvFrom", "mvfrom", "wh_f_from_bin", [["", this.t("wh_no_bin")], ...binsOf(mvWh)])}${this.select("whMvTo", "mvto", "wh_f_to_bin", binsOf(mvWh))}${this.field("whMvQty", "mvqty", "so_f_qty", "of_hint_qty", "decimal")}${this.field("whMvLot", "mvlot", "wh_f_lot", "wh_hint_lot")}</div><div class="acl-acts">${this.btn("movebin", "wh_move", "primary")}</div></section>` : "";
        return `${this.top("st_warehouses")}<p class="note">${whEsc(this.t("wh_places_rule"))}</p>
      ${whs.length ? this.table(["wh_f_code", "crl_f_name", "wh_f_kind", "wh_col_bins"], whs) : ""}
      ${this.map.html()}<section class="of-form"><h2>${whEsc(this.t("wh_add_warehouse"))}</h2><div class="acl-form">${this.field("whCode", "whcode", "wh_f_code", "wh_hint_wh_code")}${this.field("whName", "whname", "crl_f_name", "wh_hint_wh_name")}${this.select("whKind", "whkind", "wh_f_kind", STOCK.warehouses.kinds.map((k) => [k, this.t(`wh_k_${k}`)]))}</div><div class="acl-acts">${this.btn("addwh", "acl_save", "primary")}</div></section>
      ${S.warehouses.length ? `<section class="of-form"><h2>${whEsc(this.t("wh_add_bins"))}</h2>${this.grid("bn", this.bnCols()).html(this.c.t, whEsc, "of:wh:grid")}<div class="acl-acts">${this.btn("savebins", "crl_check_add", "primary")}</div></section>` : ""}
      <h2>${whEsc(this.t("wh_what_where"))}</h2><p class="note">${whEsc(this.t("wh_expiry_rule"))}</p>${layers.length ? this.table(["so_f_item", "wh_f_warehouse", "wh_f_bin", "wh_f_lot", "wh_f_serial", "wh_f_expiry", "so_f_qty", "of_col_amount"], layers, [6, 7]) : `<p class="note">${whEsc(this.t("so_none"))}</p>`}${move}`;
    }
    /** Each warehouse with what it holds; a dashed line is goods sent and not all received yet. */
    mapWhat() {
        const S = this.S, W = S.warehouses, name = (c) => W.find((w) => w.code === c)?.name ?? c;
        if (!W.length)
            return null;
        const way = S.transfers.filter((t) => t.lines.some((l) => l.arrived < l.qty));
        return { near: true, title: "whm_title", rule: "whm_rule", lines: way.map((t) => ({ from: name(t.from), to: name(t.to), gap: true })), marks: W.map((w) => ({ key: w.code, place: w.name, text: w.code.slice(0, 5), name: `${w.code} ${w.name}` })),
            card: (key) => { const value = S.layers.filter((l) => l.wh === key && l.qty > 0).reduce((n, l) => n + l.value, 0), to = way.filter((t) => t.to === key).length, from = way.filter((t) => t.from === key).length; return `<p><strong>${whEsc(name(key))}</strong> · ${whEsc(this.t("whm_holds"))}: ${this.m(value)}</p>${to + from ? `<p class="note">${whEsc(this.t("whm_way", { in: to, out: from }))}</p>` : ""}`; } };
    }
    // ---- transfers ---------------------------------------------------------------------------------------------------------------
    trCols() { return [{ key: "sku", label: "so_f_item", kind: "choice", options: this.itemOpts() }, { key: "qty", label: "so_f_qty", kind: "amount", hint: "of_hint_qty" }, { key: "lot", label: "wh_f_lot", kind: "text", hint: "wh_hint_lot" }, { key: "serials", label: "wh_f_serials", kind: "text", hint: "wh_hint_serials" }]; }
    transfersPage() {
        const S = this.S;
        const list = S.transfers.slice().reverse().map((t) => {
            const a = [];
            if (["shipped", "part_received"].includes(t.state)) {
                a.push(this.btn(`recvopen:${t.no}`, "bu_receive", "primary"));
                a.push(t.by === this.who ? this.why("so_why_own") : this.btn(`closetr:${t.no}`, "wh_close_transfer", "link"));
            }
            const lines = t.lines.map((l) => whEsc(this.t("bu_line_progress", { what: l.sku, got: whQty(l.received), of: whQty(l.qty) }))).join("<br>");
            return [`<span class="of-nowrap">${whEsc(t.no)}</span>`, whEsc(`${t.from} → ${t.to}`), lines, this.m(t.lines.reduce((s, l) => s + l.value, 0)), this.m(t.lines.reduce((s, l) => s + l.value - l.arrived, 0)), whEsc(this.t(`wh_tr_${t.state}`)), this.acts(a)];
        });
        const rno = this.open.startsWith("recvopen:") ? this.open.slice(9) : "", rt = rno ? S.transfer(rno) : undefined;
        const recv = rt ? `<section class="of-form"><h2>${whEsc(this.t("bu_receive_title", { no: rno }))}</h2><div class="acl-form">${this.select("whRcLine", "rcline", "so_f_item", rt.lines.map((l, i) => [String(i), l.sku]))}${this.field("whRcQty", "rcqty", "so_f_qty", "of_hint_qty", "decimal")}</div><div class="acl-acts">${this.btn(`receivetr:${rno}`, "bu_receive", "primary")}${this.btn("close", "crl_cancel")}</div></section>` : "";
        const whs = this.whOpts();
        return `${this.top("st_transfers")}<p class="note">${whEsc(this.t("wh_transfer_rule"))}</p>${recv}
      <section class="of-form"><h2>${whEsc(this.t("wh_new_transfer"))}</h2><div class="acl-form">${this.select("whTrFrom", "trfrom", "wh_f_place_from", whs)}${this.select("whTrTo", "trto", "wh_f_place_to", whs.length > 1 ? [whs[1], whs[0], ...whs.slice(2)] : whs)}</div>${this.grid("tr", this.trCols()).html(this.c.t, whEsc, "of:wh:grid")}<div class="acl-acts">${this.btn("ship", "wh_ship", "primary")}</div></section>
      <h2>${whEsc(this.t("wh_transfers"))}</h2>${list.length ? this.table(["so_col_no", "wh_col_route", "bu_col_lines", "of_col_amount", "wh_col_in_transit", "of_col_state", "of_col_action"], list, [3, 4]) : `<p class="note">${whEsc(this.t("so_none"))}</p>`}`;
    }
    // ---- counts, write-offs and stock below nothing ---------------------------------------------------------------------------------
    countsPage() {
        const S = this.S, B = this.c.books();
        const counts = S.counts.slice().reverse().map((c) => {
            const a = [this.btn(`countopen:${c.no}`, "wh_open_count", c.state === "counting" ? "primary" : "link")];
            if (c.state === "submitted") {
                if (c.by === this.who)
                    a.push(this.why("so_why_own"));
                else {
                    a.push(this.btn(`countok:${c.no}`, "of_do_approve", "primary"));
                    a.push(this.btn(`countno:${c.no}`, "acl_reject", "link"));
                }
            }
            const diff = S.countDiff(c.no), val = c.state === "approved" ? c.value : diff.reduce((s, d) => s + d.value, 0);
            return [`<span class="of-nowrap">${whEsc(c.no)}</span>`, whEsc(c.wh), whEsc(this.t(c.blind ? "wh_blind" : "wh_open")), whEsc(this.nameOf(c.by)), whEsc(this.t(`wh_cn_${c.state}`)), c.state === "counting" ? "—" : this.m(val), this.acts(a)];
        });
        const cno = this.open.startsWith("countopen:") ? this.open.slice(10) : "", cc = cno ? S.count(cno) : undefined;
        const countBox = cc ? (() => {
            const diffs = S.countDiff(cc.no), mine = cc.state === "counting" && cc.by === this.who;
            const rows = cc.lines.map((l, i) => {
                const d = diffs.find((x) => x.line === i);
                const counted = mine ? `<input class="dg-in" aria-label="${whEsc(this.t("wh_counted"))}" data-in="of:wh:f:cq${i}" inputmode="decimal" value="${whEsc(this.f[`cq${i}`] ?? (l.counted === null ? "" : whQty(l.counted)))}" placeholder="${whEsc(this.t("of_grid_eg", { x: this.t("of_hint_qty") }))}">` : whEsc(l.counted === null ? "—" : whQty(l.counted));
                return [whEsc(l.sku), whEsc([l.lot, l.serial, l.bin].filter(Boolean).join(" · ") || "—"), cc.blind && cc.state === "counting" ? whEsc(this.t("wh_hidden")) : whEsc(whQty(l.expected)), counted, cc.state === "counting" ? "—" : whEsc(d ? whQty(d.diff) : "0"), cc.state === "counting" ? "—" : this.m(d?.value ?? 0)];
            });
            const found = mine ? `<h3>${whEsc(this.t("wh_found_more"))}</h3><div class="acl-form">${this.select("whFdItem", "fdsku", "so_f_item", this.itemOpts())}${this.field("whFdLot", "fdlot", "wh_f_lot", "wh_hint_lot")}${this.field("whFdSer", "fdserial", "wh_f_serial", "wh_hint_serial")}${this.field("whFdQty", "fdqty", "so_f_qty", "of_hint_qty", "decimal")}</div><div class="acl-acts">${this.btn(`foundline:${cc.no}`, "wh_add_line")}</div>` : "";
            return `<section class="of-form"><h2>${whEsc(this.t("wh_count_title", { no: cc.no, wh: cc.wh }))}</h2><p class="note">${whEsc(this.t(mine ? "wh_count_how" : "wh_count_rule"))}</p>${this.table(["so_f_item", "wh_col_where", "wh_col_expected", "wh_counted", "wh_col_difference", "of_col_amount"], rows, [2, 3, 4, 5])}${found}
        <div class="acl-acts">${mine ? `${this.btn(`savecount:${cc.no}`, "acl_save")}${this.btn(`submitcount:${cc.no}`, "wh_submit_count", "primary")}` : ""}${this.btn("close", "crl_cancel")}</div></section>`;
        })() : "";
        const reject = this.open.startsWith("countno:") ? `<section class="of-form"><h2>${whEsc(this.t("wh_reject_count"))}</h2>${this.field("whCnWhy", "cnwhy", "acl_f_reason", "of_hint_reason")}<div class="acl-acts">${this.btn(`docountno:${this.open.slice(8)}`, "acl_reject", "primary")}${this.btn("close", "crl_cancel")}</div></section>` : "";
        const wos = S.writeOffs.slice().reverse().map((w) => [whEsc(w.no), whEsc(w.sku), whEsc([w.wh, w.lot, w.serial].filter(Boolean).join(" · ")), whEsc(whQty(w.qty)), whEsc(this.t(`wh_r_${w.reason}`)), whEsc(this.t(`bu_p_${w.state === "waiting" ? "waiting" : w.state === "approved" ? "approved" : "failed"}`)), w.state === "approved" ? this.m(w.value) : "—",
            this.acts(w.state === "waiting" ? (w.by === this.who ? [this.why("so_why_own")] : [this.btn(`wook:${w.no}`, "of_do_approve", "primary"), this.btn(`wono:${w.no}`, "acl_reject", "link")]) : [])]);
        const flags = S.flags.filter((f) => f.open).map((f) => [whEsc(f.sku), whEsc(f.wh), whEsc(whQty(f.qty)), whEsc(f.ref), whEsc(f.day)]);
        const expired = S.expired(this.c.today);
        return `${this.top("st_counts")}<p class="note">${whEsc(this.t("wh_counts_rule"))}</p>${countBox}${reject}
      <section class="of-form"><h2>${whEsc(this.t("wh_start_count"))}</h2><div class="acl-form">${this.select("whCnWh", "cnwh", "wh_f_warehouse", this.whOpts())}${this.select("whCnBlind", "cnblind", "wh_f_blind", [["yes", this.t("wh_blind")], ["no", this.t("wh_open")]])}</div><div class="acl-acts">${this.btn("startcount", "wh_start_count", "primary")}</div></section>
      <h2>${whEsc(this.t("wh_counts"))}</h2>${counts.length ? this.table(["so_col_no", "wh_f_warehouse", "wh_f_kind", "wh_col_counter", "of_col_state", "of_col_amount", "of_col_action"], counts, [5]) : `<p class="note">${whEsc(this.t("so_none"))}</p>`}
      <h2>${whEsc(this.t("wh_write_offs"))}</h2><p class="note">${whEsc(this.t("wh_write_off_rule"))}</p>${expired.length ? alertNoteHtml(this.t, { word: "please_check", text: this.t("wh_expired_waiting", { n: expired.length }) }) : ""}${wos.length ? this.table(["so_col_no", "so_f_item", "wh_col_where", "so_f_qty", "acl_f_reason", "of_col_state", "of_col_amount", "of_col_action"], wos, [3, 6]) : ""}
      <div class="acl-form">${this.select("whWoItem", "wosku", "so_f_item", this.itemOpts())}${this.select("whWoWh", "wowh", "wh_f_warehouse", this.whOpts())}${this.field("whWoLot", "wolot", "wh_f_lot", "wh_hint_lot")}${this.field("whWoSer", "woserial", "wh_f_serial", "wh_hint_serial")}${this.field("whWoQty", "woqty", "so_f_qty", "of_hint_qty", "decimal")}${this.select("whWoWhy", "woreason", "acl_f_reason", STOCK.write_offs.reasons.map((r) => [r, this.t(`wh_r_${r}`)]))}</div><div class="acl-acts">${this.btn("askwo", "wh_ask_write_off")}</div>
      <h2>${whEsc(this.t("wh_below_nothing"))}</h2><p class="note">${whEsc(this.t("wh_negative_rule"))}</p>${flags.length ? this.table(["so_f_item", "wh_f_warehouse", "wh_col_short", "acl_f_ref", "of_col_date"], flags, [2]) : `<p class="note">${whEsc(this.t("so_none"))}</p>`}
      ${this.select("whNeg", "negative", "wh_f_negative", STOCK.negative.policies.map((p) => [p, this.t(`wh_n_${p}`)]))}<div class="acl-acts">${this.btn("setneg", "acl_save")}</div>
      <p class="note">${whEsc(this.t(B.balance("5010") ? "wh_differences_so_far" : "wh_no_differences", { amount: this.c.money(B.balance("5010")) }))}</p>`;
    }
    // ---- value against the books and tracing (WH-002) ---------------------------------------------------------------------------
    valuePage() {
        const S = this.S, B = this.c.books(), r = S.reconcile({ stock: B.balance("1200"), transit: B.balance("1210") });
        const line = (word, a, b, ok) => [whEsc(this.t(word)), this.m(a), this.m(b), whEsc(this.t(ok ? "wh_agrees" : "wh_differs"))];
        const rec = this.table(["wh_col_what", "wh_col_in_stock", "wh_col_in_books", "of_col_state"], [line("wh_stock_on_hand", r.stock, B.balance("1200"), r.stockAgrees), line("wh_in_transit", r.transit, B.balance("1210"), r.transitAgrees)], [1, 2]);
        const val = S.stockList().map((x) => { const it = S.item(x.sku); return [whEsc(x.sku), whEsc(x.wh), whEsc(this.t(`wh_c_${it.costing}`)), whEsc(whQty(x.onHand)), x.onHand > 0 ? this.m(S.avgCost(x.sku, x.wh)) : "—", this.m(x.value)]; });
        const code = (this.f["trace"] ?? "").trim(), moves = code ? S.trace(code) : [];
        const trace = code ? (moves.length ? `<ol class="rows">${moves.map((mv) => `<li><span>${whEsc(mv.day)}</span><span>${whEsc(this.t(`wh_mv_${mv.kind}`))}</span><span>${whEsc(mv.sku)} · ${whEsc(mv.wh)}</span><span class="of-num">${whEsc(whQty(mv.picks?.filter((p) => p.lot === code || p.serial === code).reduce((s, p) => s + p.qty, 0) ?? mv.qty))}</span><span class="of-nowrap">${whEsc(mv.ref)}</span></li>`).join("")}</ol>` : `<p class="note">${whEsc(this.t("wh_trace_none"))}</p>`) : "";
        return `${this.top("st_value")}<p class="note">${whEsc(this.t("wh_value_rule"))}</p>${rec}<p class="note">${whEsc(this.t(r.layersAgree ? "wh_layers_agree" : "wh_layers_differ"))}</p>
      <h2>${whEsc(this.t("wh_valuation"))}</h2>${val.length ? this.table(["so_f_item", "wh_f_warehouse", "wh_f_costing", "wh_col_on_hand", "wh_col_unit_cost", "of_col_amount"], val, [3, 4, 5]) : `<p class="note">${whEsc(this.t("so_none"))}</p>`}
      <h2>${whEsc(this.t("wh_trace"))}</h2><div class="acl-form">${this.field("whTrace", "trace", "wh_f_trace", "wh_hint_trace")}</div>${trace}${code ? S.items.filter((i) => i.tracking === "lot" && S.moves.some((m) => m.sku === i.sku && m.picks?.some((p) => p.lot === code))).map((i) => this.lotCard(i.sku, code)).join("") : ""}`;
    }
    /** Where every unit of a lot is, and holding it everywhere at once (a recall) or letting it go again. */
    lotCard(sku, lot) {
        const S = this.S, w = S.whereLot(sku, lot), on = S.recalled(sku, lot), n = (q) => whEsc(whQty(q)), id = `whRc${S.items.findIndex((i) => i.sku === sku)}`;
        const rows = [...w.here.map((x) => [`<strong>${whEsc(x.wh)}</strong>`, n(x.qty)]), ...(w.road ? [[whEsc(this.t("wh_in_transit")), n(w.road)]] : []), ...w.out.map((x) => [whEsc(this.t(x.kind === "transfer_out" ? "wh_r_lost" : `wh_mv_${x.kind}`)), n(x.qty)])];
        return `<section class="of-form"><h3>${whEsc(this.t("wh_lot_where", { code: lot }))} · ${whEsc(sku)}</h3>${this.table(["wh_col_what", "so_f_qty"], rows, [1])}
      <p class="note">${whEsc(w.balance ? this.t("wh_lot_missing", { n: whQty(w.balance) }) : this.t("wh_lot_all", { n: whQty(w.came) }))}</p>${on ? `<p>${whEsc(this.t("wh_recall_on", { day: on.day, why: on.why }))}</p>` : ""}<p class="note">${whEsc(this.t("wh_recall_rule"))}</p>
      <div class="acl-form">${this.field(id, `rcwhy:${sku}`, "acl_f_reason", "of_hint_reason")}</div><div class="acl-acts">${this.btn(`${on ? "recallend" : "recall"}:${sku}`, on ? "wh_recall_end" : "wh_recall")}</div></section>`;
    }
    // ---- the sample ------------------------------------------------------------------------------------------------------------
    loadSample() {
        const S = this.S, B = this.c.books(), d = this.c.today, back = (n) => fromDayNumber(dayNumber(d) - n), by = "u-amina";
        S.addWarehouse("SEA", this.t("wh_sample_wh1"));
        S.addWarehouse("RED", this.t("wh_sample_wh2"), "store");
        this.book.set(this.t("wh_sample_wh1"), [-1_303_200, 36_848_600], by);
        this.book.set(this.t("wh_sample_wh2"), [-1_283_600, 36_823_000], by);
        S.addBin("SEA", "A", "A-01");
        S.addBin("SEA", "A", "A-02");
        S.addItem("DOCK-1", this.t("bu_sample_item"), { costing: "fifo" });
        S.addUnit("DOCK-1", "box", 10);
        S.addItem("MED-1", this.t("wh_sample_wipes"), { tracking: "lot", expiry: true });
        S.addItem("LAP-15", this.t("wh_sample_laptop"), { tracking: "serial", costing: "specific" });
        const rec = (o) => { const r = S.receive(o); if (r.ok)
            B.stockIn({ date: o.day, ref: o.ref, amount: r.cost, way: "bank", by }); };
        rec({ sku: "DOCK-1", wh: "SEA", qty: 2_000, unit: "box", unitCost: 120_000, ref: "GRN-S1", day: back(20), bin: "A-01" });
        rec({ sku: "DOCK-1", wh: "SEA", qty: 10_000, unitCost: 13_000, ref: "GRN-S2", day: back(18), bin: "A-02" });
        rec({ sku: "MED-1", wh: "SEA", qty: 100_000, unitCost: 200, ref: "GRN-S3", day: back(20), lot: "L1", expiry: back(2) });
        rec({ sku: "MED-1", wh: "SEA", qty: 100_000, unitCost: 260, ref: "GRN-S4", day: back(19), lot: "L2", expiry: fromDayNumber(dayNumber(d) + 110) });
        rec({ sku: "LAP-15", wh: "SEA", qty: 2_000, unitCost: 90_000, ref: "GRN-S5", day: back(19), serials: ["S1", "S2"] });
        rec({ sku: "LAP-15", wh: "SEA", qty: 1_000, unitCost: 95_000, ref: "GRN-S6", day: back(18), serials: ["S3"] });
        const t = S.ship({ from: "SEA", to: "RED", day: back(15), lines: [{ sku: "DOCK-1", qty: 25_000 }, { sku: "LAP-15", qty: 1_000, serials: ["S3"] }] }, by);
        if (t.ok) {
            B.stockTransfer({ date: back(15), ref: t.id, amount: t.value, dir: "out", by });
            const r = S.receiveTransfer(t.id, [{ line: 0, qty: 25_000 }], back(14));
            if (r.ok)
                B.stockTransfer({ date: back(14), ref: r.id, amount: r.value, dir: "in", by });
        }
        const s = S.sell({ sku: "MED-1", wh: "SEA", qty: 30_000, ref: "POS-S1", day: back(10) });
        if (s.ok && s.cost)
            B.stockCost({ date: back(10), ref: "POS-S1", amount: s.cost, by });
        const s2 = S.sell({ sku: "DOCK-1", wh: "RED", qty: 27_000, ref: "POS-S2", day: back(5) });
        if (s2.ok && s2.cost)
            B.stockCost({ date: back(5), ref: "POS-S2", amount: s2.cost, by });
        S.askWriteOff({ sku: "MED-1", wh: "SEA", qty: 70_000, reason: "expired", lot: "L1", day: d }, by);
        const c = S.startCount({ wh: "SEA", blind: true, day: d }, by);
        if (c.ok) {
            S.count(c.id).lines.forEach((l, i) => S.enterCount(c.id, i, l.sku === "DOCK-1" ? Math.max(0, l.expected - 1_000) : l.expected, by));
            S.submitCount(c.id, by);
        }
        this.sampleOn = true;
    }
    // ---- acting ----------------------------------------------------------------------------------------------------------------
    act(a) {
        if (!a.startsWith("of:wh:"))
            return false;
        const [, , k = "", v = ""] = a.split(":"), who = this.who, S = this.S, B = this.c.books(), day = this.c.today;
        if (k !== "grid")
            this.note = null;
        const m = this.map.act(a, who);
        if (m) {
            this.note = m.note;
            return true;
        }
        if (k === "sample") {
            if (!S.items.length && !S.warehouses.length)
                this.loadSample();
        }
        else if (k === "go")
            this.jump = v;
        else if (k === "close")
            this.open = "";
        else if (k === "grid") {
            const id = v, g = id === "wi" ? this.grid("it", this.itCols()) : id === "wb" ? this.grid("bn", this.bnCols()) : id === "wt" ? this.grid("tr", this.trCols()) : null;
            if (g) {
                const n = g.act(a.split(":").slice(3).join(":"));
                if (n > 0)
                    this.note = { ok: true, text: this.t("of_grid_added", { n }) };
            }
        }
        else if (k === "saveitems")
            this.saveItems();
        else if (k === "unitopen" || k === "methodopen") {
            this.open = `${k}:${v}`;
            this.f["method"] = S.item(v)?.costing ?? "average";
        }
        else if (k === "addunit") {
            const n = Number.parseInt(this.f["uper"] ?? "", 10);
            const r = S.addUnit(v, this.f["ucode"] ?? "", Number.isNaN(n) ? -1 : n);
            this.said(r, "acl_ok_kept");
            if (r.ok) {
                this.open = "";
                this.f["ucode"] = "";
                this.f["uper"] = "";
            }
        }
        else if (k === "setmethod") {
            const r = S.setCosting(v, (this.f["method"] ?? "average"));
            this.said(r, "acl_ok_kept");
            if (r.ok)
                this.open = "";
        }
        else if (k === "addwh") {
            const r = S.addWarehouse((this.f["whcode"] ?? "").trim().toUpperCase(), this.f["whname"] ?? "", (this.f["whkind"] ?? "warehouse"));
            this.said(r, "acl_ok_kept");
            if (r.ok) {
                this.f["whcode"] = "";
                this.f["whname"] = "";
            }
        }
        else if (k === "savebins") {
            const g = this.grid("bn", this.bnCols()), keep = [];
            let n = 0, why = "";
            for (const r of g.filled()) {
                const res = S.addBin(r["wh"] || S.warehouses[0]?.code || "", r["zone"] ?? "", (r["bin"] ?? "").trim());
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
        else if (k === "movebin") {
            const q = this.qty(this.f["mvqty"]);
            const r = q === null ? { ok: false, why: "st_why_qty" } : S.moveBin({ sku: this.f["mvsku"] ?? this.itemOpts()[0]?.[0] ?? "", wh: this.f["mvwh"] ?? S.warehouses[0]?.code ?? "", from: this.f["mvfrom"] ?? "", to: this.f["mvto"] ?? "", qty: q, ...((this.f["mvlot"] ?? "").trim() ? { lot: this.f["mvlot"].trim() } : {}), day });
            this.said(r, "wh_ok_moved");
            if (r.ok)
                this.f["mvqty"] = "";
        }
        else if (k === "ship") {
            const g = this.grid("tr", this.trCols()), rows = g.filled();
            const lines = rows.map((r) => ({ sku: r["sku"] || this.itemOpts()[0]?.[0] || "", qty: this.qty(r["qty"]) ?? -1, ...((r["lot"] ?? "").trim() ? { lot: r["lot"].trim() } : {}), ...((r["serials"] ?? "").trim() ? { serials: r["serials"].split(/[,\s]+/).filter(Boolean) } : {}) }));
            const whs = this.whOpts(), from = this.f["trfrom"] ?? whs[0]?.[0] ?? "", to = this.f["trto"] ?? whs[1]?.[0] ?? "";
            const r = S.ship({ from, to, day, lines }, who);
            if (r.ok) {
                B.stockTransfer({ date: day, ref: r.id, amount: r.value, dir: "out", by: who });
                g.reset(1);
            }
            this.said(r, "wh_ok_shipped", { no: r.id ?? "" });
        }
        else if (k === "recvopen") {
            this.open = `recvopen:${v}`;
            this.f["rcline"] = "0";
            this.f["rcqty"] = "";
        }
        else if (k === "receivetr") {
            const q = this.qty(this.f["rcqty"]);
            const r = q === null ? { ok: false, why: "st_why_qty" } : S.receiveTransfer(v, [{ line: Number(this.f["rcline"] ?? "0"), qty: q }], day);
            if (r.ok && "value" in r && r.value) {
                B.stockTransfer({ date: day, ref: r.id, amount: r.value, dir: "in", by: who });
                if (r.costDiff)
                    B.stockCost({ date: day, ref: `${r.id}:diff`, amount: r.costDiff, by: who });
            }
            this.said(r, "bu_ok_received", { no: r.id ?? "" });
            if (r.ok)
                this.open = "";
        }
        else if (k === "closetr") {
            const t = S.transfer(v), r = S.closeTransfer(v, who);
            if (r.ok && r.value)
                B.stockDifference({ date: day, ref: v, amount: -r.value, by: t?.by ?? who, approvedBy: who, transit: true });
            this.said(r, "wh_ok_closed", { amount: this.c.money(r.value ?? 0) });
        }
        else if (k === "startcount") {
            const r = S.startCount({ wh: this.f["cnwh"] ?? S.warehouses[0]?.code ?? "", blind: (this.f["cnblind"] ?? "yes") === "yes", day }, who);
            this.said(r, "wh_ok_count", { no: r.id ?? "" });
            if (r.ok)
                this.open = `countopen:${r.id}`;
        }
        else if (k === "countopen") {
            this.open = this.open === `countopen:${v}` ? "" : `countopen:${v}`;
        }
        else if (k === "savecount" || k === "submitcount") {
            const c = S.count(v);
            let bad = "";
            c?.lines.forEach((l, i) => { const raw = this.f[`cq${i}`]; if (raw === undefined || raw.trim() === "")
                return; const q = this.qty(raw); const r = q === null ? { ok: false, why: "st_why_qty" } : S.enterCount(v, i, q, who); if (!r.ok)
                bad ||= r.why ?? ""; });
            if (bad)
                this.note = { ok: false, text: this.t(bad) };
            else if (k === "submitcount") {
                const r = S.submitCount(v, who);
                this.said(r, "wh_ok_submitted");
                if (r.ok) {
                    this.open = "";
                    for (const key of Object.keys(this.f))
                        if (key.startsWith("cq"))
                            delete this.f[key];
                }
            }
            else
                this.note = { ok: true, text: this.t("acl_ok_kept") };
        }
        else if (k === "foundline") {
            const q = this.qty(this.f["fdqty"]);
            const r = q === null ? { ok: false, why: "st_why_qty" } : S.addCountLine(v, { sku: this.f["fdsku"] ?? this.itemOpts()[0]?.[0] ?? "", lot: this.f["fdlot"] ?? "", serial: this.f["fdserial"] ?? "", qty: q }, who);
            this.said(r, "acl_ok_kept");
        }
        else if (k === "countok") {
            const c = S.count(v), r = S.approveCount(v, who);
            if (r.ok && r.value)
                B.stockDifference({ date: day, ref: v, amount: r.value, by: c.by, approvedBy: who });
            this.said(r, "wh_ok_count_done", { amount: this.c.money(r.value ?? 0) });
        }
        else if (k === "countno")
            this.open = `countno:${v}`;
        else if (k === "docountno") {
            const r = S.rejectCount(v, who, this.f["cnwhy"] ?? "");
            this.said(r, "bu_ok_rejected");
            if (r.ok) {
                this.open = "";
                this.f["cnwhy"] = "";
            }
        }
        else if (k === "askwo") {
            const q = this.qty(this.f["woqty"]);
            const r = q === null ? { ok: false, why: "st_why_qty" } : S.askWriteOff({ sku: this.f["wosku"] ?? this.itemOpts()[0]?.[0] ?? "", wh: this.f["wowh"] ?? S.warehouses[0]?.code ?? "", qty: q, reason: (this.f["woreason"] ?? "expired"), ...((this.f["wolot"] ?? "").trim() ? { lot: this.f["wolot"].trim() } : {}), ...((this.f["woserial"] ?? "").trim() ? { serial: this.f["woserial"].trim() } : {}), day }, who);
            this.said(r, "bu_ok_note");
            if (r.ok)
                this.f["woqty"] = "";
        }
        else if (k === "wook") {
            const w = S.writeOffs.find((x) => x.no === v), r = S.approveWriteOff(v, who);
            if (r.ok && r.value)
                B.stockDifference({ date: day, ref: v, amount: -r.value, by: w.by, approvedBy: who });
            this.said(r, "wh_ok_written_off", { amount: this.c.money(r.value ?? 0) });
        }
        else if (k === "wono")
            this.said(S.rejectWriteOff(v, who), "bu_ok_rejected");
        else if (k === "recall" || k === "recallend") {
            const lot = (this.f["trace"] ?? "").trim(), o = { sku: v, lot, why: this.f[`rcwhy:${v}`] ?? "", day }, r = k === "recall" ? S.recallLot(o, who) : S.endRecall(o, who);
            this.said(r, k === "recall" ? "wh_ok_recall" : "wh_ok_recall_end", { code: lot });
            if (r.ok)
                this.f[`rcwhy:${v}`] = "";
        }
        else if (k === "setneg") {
            const p = this.f["negative"] ?? "refuse";
            if (STOCK.negative.policies.includes(p)) {
                S.negative = p;
                this.note = { ok: true, text: this.t("acl_ok_kept") };
            }
        }
        return true;
    }
    input(key, value) {
        if (!key.startsWith("of:wh:") || this.map.input(key, value))
            return false;
        const rest = key.slice(6);
        if (rest === "who") {
            if (ACC_PEOPLE.some((p) => p.id === value))
                this.who = value;
        }
        else if (rest.startsWith("f:"))
            this.f[rest.slice(2)] = value;
        else if (rest.startsWith("grid:")) {
            const id = rest.split(":")[1] ?? "", g = id === "wi" ? this.grid("it", this.itCols()) : id === "wb" ? this.grid("bn", this.bnCols()) : id === "wt" ? this.grid("tr", this.trCols()) : null;
            g?.input(rest.slice(5), value);
        }
        return true;
    }
}
