/** The pages of a hotel, guest house or hostel in LynkBooking (section 8; blueprint 64.12.9; catalog/hotel.v1.json): guests' bills, rooms and
 *  cleaning, groups and agents, the end of the day, and taxes with price limits and moving in. Drawn on ts/src/hotellive.ts, inside
 *  LynkBooking's pages (ts/src/bookview.ts), whose parts and typed values it shares. Words ho_ (web/office). */
import { bkAt, bkDate, bkDay, bkShare } from "./booklive.js";
import { DataGrid } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
import { HOTEL } from "./hotel.generated.js";
import { HT_ADD, HT_KIND } from "./hotellive.js";
export const HO_PAGES = ["bk_bills", "bk_rooms", "bk_groups", "bk_close", "bk_house"];
const hoEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const hoInt = (s) => (/^\d{1,9}$/.test((s ?? "").trim()) ? Number((s ?? "").trim()) : NaN), hoPct = (s) => { const m = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec((s ?? "").trim()); return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : NaN; };
const hoDate = (s) => { const d = (s ?? "").trim(), t = Date.parse(`${d}T00:00:00Z`); return /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d ? d : null; };
const HO_WAY = { cash: "acl_way_cash", card: "acl_way_card", mobile_money: "acl_way_mobile", bank: "acl_way_bank", company: "of_doc_invoice" };
export class HotelPages {
    v;
    taxes = new DataGrid("ht", [], 0);
    coming = new DataGrid("hc", [], 0);
    why = [];
    shut = null;
    ended = null;
    seq = 0;
    constructor(v) {
        this.v = v;
    }
    get B() { return this.v.booking; }
    get T() { return this.v.hotel; }
    t = (k, x) => this.v.t(k, x);
    m(n, cur = this.v.cur()) { return this.v.money(n, cur); }
    stays() { return this.B.bookings.filter((b) => this.B.service(b.service)?.way === "nights" && ["confirmed", "checked_in"].includes(b.state) && b.to > this.v.now - 86400).sort((a, b) => Number(b.state === "checked_in") - Number(a.state === "checked_in") || a.from - b.from); }
    kinds() { return this.v.svcs(["nights"]); }
    who(w) { return w === "guest" ? this.t("ho_guest") : w; }
    li(a, b, strong = false) { const s = (x) => (strong ? `<strong>${hoEsc(x)}</strong>` : hoEsc(x)); return `<li><span>${s(a)}</span><span>${s(b)}</span></li>`; }
    /** One line for each thing, so a long house stays short: the name, what is known under it, and the amount or the buttons at the end. */
    lines(l) { return `<ul class="rows">${l.map((x) => `<li><span><span><strong>${hoEsc(x.name)}</strong><br><span class="note">${hoEsc(x.note)}</span></span></span>${x.end.startsWith("<button") ? `<span class="acl-acts">${x.end}</span>` : `<span>${x.end}</span>`}</li>`).join("")}</ul>`; }
    draw(page) {
        if (!this.kinds().length)
            return `${this.v.top(page)}<div class="of-empty"><p>${hoEsc(this.t("sd_none"))}</p><p class="note">${hoEsc(this.t("bo_why_units"))}</p></div>`;
        return `${this.v.top(page)}${page === "bk_bills" ? this.bills() : page === "bk_rooms" ? this.rooms() : page === "bk_groups" ? this.groups() : page === "bk_close" ? this.closing() : this.house()}`;
    }
    // ---- one guest's bill
    bills() {
        const all = this.stays(), v = this.v;
        if (!all.length)
            return v.none();
        const id = v.sel("hb", all.map((b) => b.id)), b = this.B.get(id), here = b.state === "checked_in", pick = `<div class="acl-form">${v.select("hb", "bo_booking", all.map((x) => [x.id, `${x.customer} · ${v.uName(x.units)}`]))}</div>`;
        if (here)
            this.T.open(id, v.who);
        const q = b.quote.currency, bill = this.T.bill(id), kinds = HT_ADD.map((k) => [k, this.t(HT_KIND[k])]);
        if (!here)
            return `${pick}<p>${hoEsc(`${v.span(b)} · ${v.st(b)}`)}</p>${v.price(b)}${this.B.service(b.service).place && this.v.now >= b.from - 43200 ? v.section(this.t("ho_no_room"), `<div class="acl-form">${v.field("wn", "ho_other_house", "Hill Hotel")}${v.field("wp", "ho_other_price", "120")}${v.field("wr", "ho_other_ride", "15")}</div>${v.acts(v.btn(`noroom:${id}`, "ho_send_there"))}`, "ho_no_room_rule") : ""}`;
        const rows = bill.items.map((i) => ({ name: i.kind === "room" && !/^\d{4}-/.test(i.name) ? this.t(i.name === "leaves_early" ? "ho_early_part" : "bo_last_minute") : i.name, note: `${this.t(HT_KIND[i.kind])} · ${i.to.map((x) => (i.to.length > 1 ? `${this.who(x.who)} ${this.m(x.amount, q)}` : this.who(x.who))).join(", ")}`, end: hoEsc(this.m(i.amount, q)) }));
        const left = bill.owes.map((o) => this.li(this.who(o.who), `${this.t("bo_to_pay")}: ${this.m(o.left, q)}`)).join(""), waits = bill.paid.filter((p) => !p.ref), payers = bill.owes.filter((o) => o.left > 0).map((o) => [o.who, `${this.who(o.who)} · ${this.m(o.left, q)}`]);
        const add = v.section(this.t("ho_add_to_bill"), `<div class="acl-form">${v.select("ik", "bo_kind", kinds)}${v.field("ia", "of_item", this.t("ho_eg_item"))}${v.num("in", "ho_how_many", "2")}${v.field("ip", "ho_price_each", "4.50")}</div>${v.acts(v.btn(`item:${id}`, "ho_add_to_bill", "primary"))}`);
        const pay = payers.length ? v.section(this.t("pa_record_payment"), `<div class="acl-form">${v.select("pw", "so_f_payer", payers)}${v.select("py", "ho_paid_with", HOTEL.bill.ways.map((w) => [w, this.t(HO_WAY[w])]))}${v.field("pm", "of_col_amount", "50")}</div>${v.acts(v.btn(`paybill:${id}`, "pa_record_payment", "primary"))}`, "ho_pay_rule") : "";
        const split = v.section(this.t("ho_company_pays"), `<div class="acl-form">${v.field("cn", "acl_company", "Acme Ltd")}${v.num("cp", "ho_percent_room", "70")}</div>${v.acts(v.btn(`splitroom:${id}`, "acl_save"))}`), p = hoDate(v.f["ed2"]) ? this.T.earlyPrice(id, hoDate(v.f["ed2"])) : null;
        const early = v.section(this.t("ho_leaves_early"), `<div class="acl-form">${v.field("ed2", "ho_leaving_day", bkDay(bkDate(b.to, v.zone()), -1))}</div>${p ? `<ul class="rows">${this.li(this.t("ho_nights_slept"), String(p.slept))}${this.li(this.t("ho_house_keeps"), this.m(p.keeps, q))}${this.li(this.t("ho_guest_gets"), this.m(p.back, q), true)}</ul>` : ""}${v.acts(v.btn("see", "ho_work_out"), p ? v.btn(`early:${id}:${p.back}`, "ho_leaves_early", "primary") : "")}`);
        return `${pick}<p>${hoEsc(v.span(b))}</p>${this.lines(rows)}<ul class="rows">${this.li(this.t("of_total"), this.m(bill.total, q), true)}${left}</ul>${waits.length ? noticeHtml(this.t, { level: "info", text: `${this.t("iv_waiting_provider")}: ${waits.map((w) => this.m(w.amount, q)).join(", ")}`, how: "" }) : ""}${pay}${add}${split}${early}`;
    }
    // ---- rooms
    rooms() {
        const v = this.v, z = v.zone(), today = bkDate(v.now, z), U = this.B.units.filter((u) => u.kind === "room"), inside = (u) => this.B.bookings.find((b) => b.units.includes(u) && b.state === "checked_in" && b.to > v.now), next = (u) => this.B.bookings.filter((b) => b.units.includes(u) && b.state === "confirmed" && b.to > v.now).sort((a, b) => a.from - b.from)[0];
        const rows = U.map((u) => { const r = this.T.rooms.get(u.id), st = r?.state ?? "checked", a = inside(u.id), n = next(u.id); return { name: `${u.name} · ${this.t(`ho_r_${st}`)}`, note: a ? `${v.st(a)}: ${a.customer} · ${v.span(a)}` : n && bkDate(n.from, z) === today ? `${v.st(n)}: ${n.customer} · ${v.span(n)}` : this.t("ho_empty"), end: st === "closed" ? "" : (st === "dirty" ? ["clean"] : st === "clean" ? ["checked", "dirty"] : ["dirty"]).map((x) => v.btn(`room:${u.id}:${x}`, `ho_r_${x}`)).join("") }; });
        const dirty = U.filter((u) => this.T.rooms.get(u.id)?.state === "dirty"), n = hoInt(v.f["cs"]) || 1, start = v.now, plan = dirty.length ? this.T.cleaning(dirty.map((u) => { const a = inside(u.id), b = next(u.id); return { room: u.name, from: a && bkDate(a.to, z) === today ? a.to : start, by: b && bkDate(b.from, z) === today ? b.from : bkAt(today, 1080, z), min: HOTEL.rooms.clean_min }; }), Array.from({ length: Math.min(n, 99) }, (_, i) => ({ who: String(i + 1), from: start, to: bkAt(bkDay(today, 1), 0, z) }))) : null;
        const clean = v.section(this.t("ho_plan"), dirty.length ? `<div class="acl-form">${v.num("cs", "ho_cleaners", "2")}</div>${v.acts(v.btn("see", "ho_work_out"))}${this.lines(plan.plan.map((p) => ({ name: p.room, note: `${this.t("of_role_staff")} ${p.who} · ${v.hm(p.start)} – ${v.hm(p.end)}`, end: p.late_min ? `<strong>${hoEsc(this.t("ho_late_by", { n: p.late_min }))}</strong>` : "" })))}` : `<p class="note">${hoEsc(this.t("ho_all_clean"))}</p>`);
        const said = this.shut ? `${this.shut.moved.length ? noticeHtml(this.t, { level: "success", text: `${this.t("wh_ok_moved")}: ${this.shut.moved.join(", ")}` }) : ""}${this.shut.stuck.length ? noticeHtml(this.t, { level: "warning", text: this.t("ho_stuck_list", { list: this.shut.stuck.join(", ") }), how: "" }) : ""}` : "";
        return `${this.lines(rows)}${clean}${said}${v.section(this.t("ho_close_rooms"), `<div class="acl-form">${v.select("xu", "bo_u_room", U.map((u) => [u.id, u.name]))}${v.field("xa", "so_f_promo_from", today)}${v.field("xz", "so_f_promo_to", bkDay(today, 8))}${v.field("xw", "acl_f_reason", this.t("ho_k_damage"))}</div>${v.acts(v.btn("shut", "ho_close_rooms", "primary"))}`, "ho_close_rule")}`;
    }
    // ---- groups and agents
    groups() {
        const v = this.v, open = this.T.groups.find((g) => g.id === v.open), rows = this.T.groups.map((g) => { const b = this.B.get(g.bookings[0]); return [`<strong>${hoEsc(g.name)}</strong><br><span class="note">${hoEsc(g.company)}</span>`, hoEsc(bkDate(b.from, v.zone())), hoEsc(`${g.names.size}/${g.bookings.length}`), v.btn(`open:${g.id}`, open === g ? "gr_close" : "bo_open")]; });
        const list = open ? v.section(`${open.name} · ${this.t("ho_room_list")}`, `<div class="acl-form">${open.bookings.slice(0, 100).map((b) => { const k = `gn_${b}`; if (!(k in v.f))
            v.f[k] = open.names.get(b) ?? ""; return `<label class="of-field" for="bo_${k}"><span>${hoEsc(v.uName(this.B.get(b).units))}</span><input id="bo_${k}" data-in="of:bo:f:${k}" autocomplete="off" value="${hoEsc(v.f[k])}" placeholder="${hoEsc(this.t("of_grid_eg", { x: "Ada Eze" }))}"></label>`; }).join("")}</div>${v.acts(v.btn(`names:${open.id}`, "acl_save", "primary"))}`) : "";
        const make = v.section(this.t("ho_new_group"), `<div class="acl-form">${v.field("gg", "crl_f_name", this.t("of_sample_customer_3"))}${v.field("gc", "acl_company", "Acme Ltd")}${v.select("gs", "bo_what", this.kinds())}${v.num("gr", "ho_rooms", "2")}${v.field("gf", "bo_first_night", v.day)}${v.num("gt", "bo_nights", "2")}${v.select("gp", "ho_company_pays", [["room", this.t("ho_rooms")], ["food", this.t("ho_pays_food")], ["all", this.t("ho_pays_all")]])}</div>${v.acts(v.btn("group", "bo_book", "primary"))}`);
        const held = this.T.holds.map((h) => { const s = this.B.service(h.service), on = [h.from, bkDate(v.now, v.zone())].sort()[1]; return this.li(`${h.agent} · ${s.name} · ${h.from} – ${h.to}`, `${this.t("ho_rooms")}: ${this.T.kept(h, on)}/${h.rooms} · ${this.t("ho_release_days")}: ${h.release_days}`); }).join("");
        return `${rows.length ? v.table(["of_group", "bo_first_night", "ho_room_list", "of_col_action"], rows) : v.none()}${list}${make}${v.section(this.t("ho_agents"), `${held ? `<ul class="rows">${held}</ul>` : ""}<div class="acl-form">${v.field("an", "ho_agent", "Sun Travel")}${v.select("as", "bo_what", this.kinds())}${v.num("ar", "ho_rooms", "1")}${v.field("af", "so_f_promo_from", bkDay(v.day, 30))}${v.field("at", "so_f_promo_to", bkDay(v.day, 90))}${v.num("ad", "ho_release_days", "14")}</div>${v.acts(v.btn("agent", "ho_keep_rooms", "primary"))}`, "ho_agent_rule")}`;
    }
    // ---- the end of the day
    closing() {
        const v = this.v, c = this.ended, w = (k) => this.t(HT_KIND[k]);
        let out = "";
        if (c?.ok) {
            const d = c.difference, look = c.look.map((l) => { const b = this.B.get(l.booking); return `${b.customer} (${v.uName(b.units)}): ${this.m(l.amount)}`; }).join(", ");
            out = `${d ? noticeHtml(this.t, { level: "warning", text: `${this.t("of_col_difference")}: ${this.m(d)}.${look ? ` ${this.t("ho_look_at", { list: look })}` : ""}`, how: "" }) : noticeHtml(this.t, { level: "success", text: this.t("ho_agrees") })}${v.section(this.t("cm_col_earned"), c.earned.length ? `<ul class="rows">${c.earned.map((x) => this.li(w(x.kind), this.m(x.amount))).join("")}</ul>` : v.none())}${v.section(this.t("bo_paid"), c.taken.length ? `<ul class="rows">${c.taken.map((x) => this.li(this.t(HO_WAY[x.way]), this.m(x.amount))).join("")}</ul>` : v.none())}${c.waits.length ? noticeHtml(this.t, { level: "info", text: `${this.t("iv_waiting_provider")}: ${c.waits.length}`, how: "" }) : ""}`;
        }
        return `${out}${v.section(v.day, `<div class="acl-form">${v.field("ts", "ho_till_start", "100")}${v.field("tc", "ho_till_counted", "250")}</div>${v.acts(v.btn("endday", "ho_close_day", "primary"), v.btn("move:-1", "bo_before"), v.btn("move:0", "bo_today"))}`)}`;
    }
    // ---- taxes, limits, moving in
    grid(which) {
        const cols = which === "ht" ? [{ key: "name", label: "crl_f_name", kind: "text", example: this.t("ho_eg_tax") }, { key: "how", label: "bo_kind", kind: "choice", options: HOTEL.taxes.how.map((h) => [h, this.t(`ho_h_${h}`)]) }, { key: "amount", label: "of_col_amount", kind: "text", example: "1.50" }, { key: "from", label: "so_f_promo_from", kind: "text", example: `${this.v.day.slice(0, 4)}-01-01` }, { key: "to", label: "so_f_promo_to", kind: "text", example: "–" }, { key: "free", label: "ho_free_under", kind: "text", example: "12" }, { key: "most", label: "bo_max_nights", kind: "text", example: "7" }]
            : [{ key: "ref", label: "acl_f_ref", kind: "text", example: "A-1024" }, { key: "name", label: "of_customer", kind: "text", example: "Ada Eze" }, { key: "kind", label: "bo_what", kind: "choice", options: this.kinds() }, { key: "date", label: "bo_first_night", kind: "text", example: bkDay(this.v.day, 7) }, { key: "nights", label: "bo_nights", kind: "text", example: "2" }, { key: "guests", label: "bo_guests", kind: "text", example: "2" }, { key: "total", label: "of_total", kind: "text", example: "160" }, { key: "paid", label: "bo_paid", kind: "text", example: "40" }];
        const had = which === "ht" ? this.taxes : this.coming, fill = Object.fromEntries(cols.map((x) => [x.key, x.kind === "choice" ? x.options[0][0] : ""])), g = new DataGrid(which, cols, 0, fill), blank = { ...fill };
        g.rows = had.rows.length ? had.rows : [{ ...blank }, { ...blank }];
        g.pasted = had.pasted ?? "";
        if (which === "ht")
            this.taxes = g;
        else
            this.coming = g;
        return g;
    }
    house() {
        const v = this.v, id = v.sel("ps", this.kinds().map((x) => x[0])), s = this.B.service(id), pl = s.place, now = this.T.taxes.get(pl) ?? [], amount = (x) => (x.how === "share" ? `${x.amount / 100}%` : this.m(x.amount, s.currency)), kept = this.T.early.get(pl)?.at(-1)?.bp;
        const tax = v.section(this.t("ho_taxes"), `${now.length ? `<ul class="rows">${now.map((x) => this.li(`${x.name} · ${this.t(`ho_h_${x.how}`)}`, amount(x))).join("")}</ul>` : ""}${this.grid("ht").html(this.t, hoEsc, "of:bo:tax", this.why)}${v.acts(v.btn("savetax", "acl_save", "primary"))}`, "ho_tax_rule");
        const nights = Array.from({ length: 14 }, (_, i) => bkDay(v.day, i)), sug = nights.map((d) => ({ d, x: this.T.suggest(id, d) })), limits = v.section(this.t("ho_price_limits"), `<div class="acl-form">${v.select("ps", "bo_what", this.kinds())}${v.field("pl", "bo_cheapest", "60")}${v.field("ph", "ho_highest", "140")}</div>${v.acts(v.btn("limits", "acl_save", "primary"))}${sug[0].x ? this.lines(sug.map(({ d, x }) => ({ name: `${d} · ${this.m(x.price, s.currency)}`, note: `${this.t(`ho_why_${x.why}`)} · ${Math.floor(x.full_bp / 100)}%`, end: this.rate(id, d) === x.price ? hoEsc(this.t("acl_ok_kept")) : v.btn(`useprice:${d}:${x.price}`, "ho_use_price") }))) : ""}`, "ho_limits_rule");
        const early = v.section(this.t("ho_leaves_early"), `${kept === undefined ? "" : `<ul class="rows">${this.li(this.t("ho_keep_percent"), `${kept / 100}%`)}</ul>`}<div class="acl-form">${v.num("ek", "ho_keep_percent", "50")}</div>${v.acts(v.btn("earlyshare", "acl_save", "primary"))}`);
        return `${tax}${limits}${early}${v.section(this.t("of_page_ent_movein"), `${this.grid("hc").html(this.t, hoEsc, "of:bo:coming", this.why2)}${v.acts(v.btn("movein", "crl_check_add", "primary"))}`, "ho_movein_rule")}`;
    }
    why2 = [];
    rate(service, date) { const q = this.B.quote(service, { date, nights: 1, guests: 1 }); return typeof q === "string" ? -1 : q.lines.find((l) => l.what === "night").amount; }
    // ---- steps
    act(k, x) {
        const v = this.v, T = this.T, B = this.B, f = v.f, [a = "", b = "", c = ""] = x, clear = (...l) => { for (const y of l)
            delete f[y]; }, money = (s) => v.minor(s ?? "") ?? NaN, say = (r, w) => v.said(r, w);
        if (k === "see")
            return true;
        if (k === "item") {
            const n = f["in"]?.trim() ? hoInt(f["in"]) : 1;
            if (say(T.add({ key: `desk${++this.seq}`, booking: a, kind: v.sel("ik", HT_ADD), name: (f["ia"] ?? "").trim() || this.t(HT_KIND[v.sel("ik", HT_ADD)]), n, each: money(f["ip"]), by: v.who })))
                clear("ia", "in", "ip");
            return true;
        }
        if (k === "paybill") {
            const bill = T.bill(a), who = v.sel("pw", bill.owes.filter((o) => o.left > 0).map((o) => o.who)), left = bill.owes.find((o) => o.who === who)?.left ?? 0, n = f["pm"]?.trim() ? money(f["pm"]) : left;
            if (say(n > left ? { ok: false, why: "too_much" } : T.pay({ key: `pay${++this.seq}`, booking: a, who, way: v.sel("py", HOTEL.bill.ways), amount: n, by: v.who }), "bo_ok_paid"))
                clear("pm", "pw");
            return true;
        }
        if (k === "splitroom") {
            const bp = hoPct(f["cp"]), who = (f["cn"] ?? "").trim();
            if (!who)
                say({ ok: false, why: "name" });
            else if (Number.isNaN(bp) || bp > 10000)
                say({ ok: false, why: "not_whole" });
            else {
                for (const i of T.items.filter((y) => y.booking === a && y.kind === "room")) {
                    const p = bkShare(i.amount, bp);
                    say(T.split(i.key, [{ who, amount: p }, { who: "guest", amount: i.amount - p }].filter((y) => y.amount), v.who));
                }
                clear("cn", "cp");
            }
            return true;
        }
        if (k === "early") {
            const d = hoDate(f["ed2"]);
            if (d && say(T.leaveEarly(a, d, Number(b), v.who)))
                clear("ed2");
            return true;
        }
        if (k === "noroom") {
            const bk = B.get(a), r = T.noRoom(a, { name: (f["wn"] ?? "").trim(), price: money(f["wp"]), ride: f["wr"]?.trim() ? money(f["wr"]) : 0, currency: bk.quote.currency }, v.who);
            if (say(r.ok ? r : { ok: false, why: "not_whole" })) {
                v.note = { ok: true, text: this.t("ho_no_room_done", { guest: this.m(r.guest_pays), house: this.m(r.house_pays), back: this.m(r.owed_back) }) };
                clear("wn", "wp", "wr");
            }
            return true;
        }
        if (k === "room") {
            say(T.room(a, b, v.who));
            return true;
        }
        if (k === "shut") {
            const d1 = hoDate(f["xa"]), d2 = hoDate(f["xz"]), z = v.zone();
            if (!d1 || !d2 || d2 < d1)
                say({ ok: false, why: "time" });
            else {
                const r = T.shut([v.sel("xu", B.units.filter((u) => u.kind === "room").map((u) => u.id))], Math.max(v.now, bkAt(d1, 0, z)), bkAt(bkDay(d2, 1), 0, z), (f["xw"] ?? "").trim() || "closed", v.who);
                if (say(r)) {
                    const name = (id) => { const y = B.get(id); return `${y.customer} (${v.uName(y.units)})`; };
                    this.shut = { moved: r.moved.map((m) => name(m.booking)), stuck: r.stuck.map(name) };
                    clear("xa", "xz", "xw");
                }
            }
            return true;
        }
        if (k === "group") {
            const n = hoInt(f["gr"]), nights = f["gt"]?.trim() ? hoInt(f["gt"]) : 1, date = f["gf"]?.trim() ? hoDate(f["gf"]) : v.day, name = (f["gg"] ?? "").trim(), company = (f["gc"] ?? "").trim(), pays = v.sel("gp", ["room", "food", "all"]);
            if (!name || !company)
                say({ ok: false, why: "name" });
            else if (!(n >= 1 && n <= 500))
                say({ ok: false, why: "not_whole" });
            else if (!date)
                say({ ok: false, why: "time" });
            else {
                const r = T.group({ name, company, rooms: [{ service: v.sel("gs", this.kinds().map((y) => y[0])), ask: { date, nights, guests: 1 }, count: n }], route: Object.fromEntries((pays === "room" ? ["room", "tax"] : pays === "food" ? ["room", "tax", "food"] : HOTEL.bill.kinds).map((y) => [y, "company"])), source: "front_desk", by: v.who });
                if (say(r.why === "pay_first" ? { ok: false, why: "pay_first" } : r)) {
                    v.open = r.id;
                    clear("gg", "gc", "gr", "gf", "gt");
                }
            }
            return true;
        }
        if (k === "names") {
            const g = T.groups.find((y) => y.id === a);
            let bad = false;
            for (const y of g.bookings) {
                const w = (f[`gn_${y}`] ?? "").trim();
                const r = T.name(a, y, w || null, v.who);
                if (!r.ok) {
                    bad = true;
                    say(r);
                }
            }
            if (!bad)
                say({ ok: true });
            return true;
        }
        if (k === "agent") {
            const from = f["af"]?.trim() ? hoDate(f["af"]) : bkDay(v.day, 30), to = f["at"]?.trim() ? hoDate(f["at"]) : bkDay(v.day, 90), name = (f["an"] ?? "").trim();
            if (!name)
                say({ ok: false, why: "name" });
            else if (!from || !to)
                say({ ok: false, why: "time" });
            else if (say(((r) => (r.ok ? r : { ok: false, why: "not_whole" }))(T.agent({ agent: name, service: v.sel("as", this.kinds().map((y) => y[0])), rooms: hoInt(f["ar"]), from, to, release_days: f["ad"]?.trim() ? hoInt(f["ad"]) : 14, by: v.who }))))
                clear("an", "ar", "af", "at", "ad");
            return true;
        }
        if (k === "endday") {
            const s = f["ts"]?.trim() ? money(f["ts"]) : 0, n = money(f["tc"]), pl = B.service(this.kinds()[0][0]).place, r = T.close(pl, v.day, { start: s, counted: n }, v.who);
            if (say(r)) {
                this.ended = r;
                clear("ts", "tc");
            }
            return true;
        }
        if (k === "savetax") {
            const g = this.grid("ht"), rows = g.filled(), pl = B.service(this.kinds()[0][0]).place, list = rows.map((r) => { const how = (r["how"] || "share"); return { name: (r["name"] ?? "").trim(), how, amount: how === "share" ? hoPct(r["amount"]) : money(r["amount"]), from: r["from"]?.trim() ? hoDate(r["from"]) ?? "" : v.day, to: r["to"]?.trim() ? hoDate(r["to"]) ?? "" : null, free_under: r["free"]?.trim() ? hoInt(r["free"]) : 0, most_nights: r["most"]?.trim() ? hoInt(r["most"]) : null, counts: "night" }; });
            this.why = list.map((l) => (!l.name ? "bo_why_name" : !l.from || l.to === "" ? "bo_why_time" : !(l.amount >= 1) || Number.isNaN(l.free_under) || Number.isNaN(l.most_nights ?? 0) ? "bo_why_number" : null));
            if (rows.length)
                g.rows = rows;
            if (this.why.some(Boolean))
                v.note = { ok: false, text: this.t("crl_rows_to_fix", { n: this.why.filter(Boolean).length }) };
            else if (!rows.length)
                say({ ok: false, why: "name" });
            else if (say(T.setTaxes(pl, [...(T.taxes.get(pl) ?? []), ...list], v.who))) {
                g.reset(2);
                this.why = [];
            }
            return true;
        }
        if (k === "limits") {
            if (say(((r) => (r.ok ? r : { ok: false, why: "not_whole" }))(T.setLimits(v.sel("ps", this.kinds().map((y) => y[0])), money(f["pl"]), money(f["ph"]), v.who))))
                clear("pl", "ph");
            return true;
        }
        if (k === "useprice") {
            const s = B.service(v.sel("ps", this.kinds().map((y) => y[0]))), want = Number(b);
            let bp = Math.round((want * 10000) / s.price);
            while (bkShare(s.price, bp) > want)
                bp--;
            if (v.manages()) {
                s.seasons = [{ from: a, to: a, days: null, minutes: null, bp }, ...s.seasons.filter((y) => !(y.from === a && y.to === a))];
                say({ ok: true });
            }
            else
                say({ ok: false, why: "not_allowed" });
            return true;
        }
        if (k === "earlyshare") {
            const bp = hoPct(f["ek"]);
            if (say(Number.isNaN(bp) ? { ok: false, why: "not_whole" } : T.setEarly(B.service(this.kinds()[0][0]).place, bp, v.who)))
                clear("ek");
            return true;
        }
        if (k === "movein") {
            const g = this.grid("hc"), rows = g.filled(), kind = this.kinds()[0][0], list = rows.map((r, i) => ({ ref: (r["ref"] ?? "").trim(), service: r["kind"] || kind, date: hoDate(r["date"]) ?? "", nights: r["nights"]?.trim() ? hoInt(r["nights"]) : 1, guests: r["guests"]?.trim() ? hoInt(r["guests"]) : 1, customer: (r["name"] ?? "").trim(), total: money(r["total"]), paid: r["paid"]?.trim() ? money(r["paid"]) : 0, made: Math.floor(v.now) + i - rows.length })), r = T.moveIn(list, v.who);
            if (!rows.length) {
                say({ ok: false, why: "name" });
                return true;
            }
            this.why2 = list.map((l) => { const w = r.wrong?.find((y) => y.ref === l.ref)?.why; return w ? { missing: "bo_why_name", money: "bo_why_number", dates: "bo_why_time", two_different: "bo_why_already", room_kind: "bo_why_service" }[w] : null; });
            g.rows = rows;
            if (r.ok) {
                g.reset(2);
                this.why2 = [];
                v.note = { ok: true, text: `${this.t("acl_rows_saved", { n: r.added })}${r.clash.length ? ` ${this.t("bo_clash_rule")}` : ""}` };
            }
            else if (r.wrong)
                v.note = { ok: false, text: this.t("crl_rows_to_fix", { n: r.wrong.length }) };
            else
                say(r);
            return true;
        }
        if (k === "tax" || k === "coming") {
            const n = this.grid(k === "tax" ? "ht" : "hc").act([a, b, c].filter((y) => y !== "").join(":"));
            if (n > 0)
                v.note = { ok: true, text: this.t("of_grid_added", { n }) };
            return true;
        }
        return false;
    }
    input(k, value) { const i = k.indexOf(":"), w = k.slice(0, i); if (w !== "tax" && w !== "coming")
        return false; this.grid(w === "tax" ? "ht" : "hc").input(k.slice(i + 1), value); return true; }
}
