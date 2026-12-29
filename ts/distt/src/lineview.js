/** The pages for buses, trains and boats that run a line with stops in LynkBooking (section 8; blueprint 64.12.12; catalog/lines.v1.json): trips with
 *  their seats, lines and vehicles, luggage, and the day's money. Drawn on ts/src/linelive.ts and ts/src/lineops.ts, inside LynkBooking's pages
 *  (ts/src/bookview.ts), whose parts and typed values it shares. Words ln_ (web/office). */
import { bkAt, bkDate, bkDay, bkMinute } from "./booklive.js";
import { LiveBoat } from "./boatlive.js";
import { DataGrid } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
import { LINES } from "./lines.generated.js";
import { llBuilt, llSeats } from "./layoutlive.js";
import { plPut, plStart } from "./placekinds.js";
import { PlacePlan } from "./placeplan.js";
import { pdMini } from "./plandraw.js";
import { PlanPick } from "./planpick.js";
import { LiveRail } from "./raillive.js";
export const LN_PAGES = ["bk_trips", "bk_lines", "bk_bags", "bk_night", "bk_onway", "bk_boats"];
const lvEsc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const lvInt = (s) => (/^\d{1,6}$/.test((s ?? "").trim()) ? Number((s ?? "").trim()) : NaN);
const LV_BAG = { bag: "ln_b_bag", big: "ln_b_big", bicycle: "ln_b_bicycle", motorbike: "ln_b_motorbike", goods: "ln_b_goods" };
const LV_STEP = { taken: "ln_s_taken", loaded: "ln_s_loaded", moved: "ln_s_moved", unloaded: "ln_s_unloaded", given: "ln_s_given" };
const LV_SEAT = { normal: "ln_seat", women: "ln_seat_women", wheelchair: "ln_seat_chair" };
const LV_WHY = { stops: "ln_why_stops", vehicle_busy: "ln_why_busy", driver_hours: "ln_why_busy", taken: "ln_why_taken", women: "ln_why_taken", wheelchair: "ln_why_taken", needs_place: "ln_why_taken", stop_closed: "ln_why_closed", too_heavy: "ln_why_room", no_room: "ln_why_room", no_lift: "ln_why_lift", past: "bo_why_past", full: "bo_why_full", fare: "bo_why_number", seats: "bo_why_number", not_whole: "bo_why_number", name: "bo_why_name", people: "bo_why_name", time: "bo_why_time", reason: "cm_why_reason" };
export class LinePages {
    v;
    g = null;
    why = [];
    seat = "";
    fresh = [];
    left = [];
    told = [];
    counted = null;
    picking = null;
    refitting = "";
    R;
    S;
    on = new Map();
    paid = "";
    ramp = null;
    constructor(v) {
        this.v = v;
        this.R = new LiveRail(v.line);
        this.S = new LiveBoat(v.line.people, v.line.now);
    }
    get L() { return this.v.line; }
    get O() { return this.v.lineOps; }
    t = (k, x) => this.v.t(k, x);
    hm(t, zone) { const m = bkMinute(t, zone); return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; }
    money(n, r = [...this.L.routes.values()][0]) { return this.v.money(n, r?.currency ?? this.v.cur()); }
    say(r, word = "acl_ok_kept") { if (r.ok)
        return this.v.said({ ok: true }, word); if (r.why === "not_allowed")
        return this.v.said({ ok: false, why: "not_allowed" }); this.v.note = { ok: false, text: this.t(LV_WHY[r.why ?? ""] ?? "sd_why_state") }; return false; }
    stop(t, i) { return this.L.route(t).stops[i].name; }
    li(a, b, strong = false) { const s = (x) => (strong ? `<strong>${lvEsc(x)}</strong>` : lvEsc(x)); return `<li><span>${s(a)}</span><span>${s(b)}</span></li>`; }
    lines(l) { return `<ul class="rows">${l.map((x) => `<li><span><span><strong>${lvEsc(x.name)}</strong><br><span class="note">${lvEsc(x.note)}</span></span></span>${x.end.startsWith("<button") ? `<span class="acl-acts">${x.end}</span>` : `<span>${x.end}</span>`}</li>`).join("")}</ul>`; }
    today(all = false) { return [...this.L.trips.values()].filter((t) => (all || t.state === "planned") && bkDate(t.start, this.L.route(t).stops[0].zone) === this.v.day).sort((a, b) => a.start - b.start); }
    label(t) { const r = this.L.route(t); return `${this.hm(t.start, r.stops[0].zone)} · ${r.name}`; }
    days() { const v = this.v; return `<div class="acl-form">${v.field("day", "of_col_date", v.day)}</div>${v.acts(v.btn("go", "bo_show", "primary"), v.btn("move:-1", "bo_before"), v.btn("move:0", "bo_today"), v.btn("move:1", "bo_after"))}`; }
    pickTrip() { const l = this.today(), id = this.v.sel("lt", l.map((t) => t.id)); return this.L.trips.get(id) ?? null; }
    /** The vehicle as it was laid out, with what is free on this stretch. */
    seatPlan(vehicle, seats, open) {
        const P = this.v.layouts.of("line", vehicle)?.plan ?? this.busPlan(seats.length, seats.filter((s) => s.kind === "wheelchair").length), names = P.names(), kind = new Map(seats.map((s) => [s.no, s.kind])), old = this.picking;
        const k = this.picking = new PlanPick({ t: this.t, esc: lvEsc, num: (n) => this.v.digits(n), money: (n) => this.money(n), act: "of:bo:pk", people: () => 1, about: (l) => (kind.get(l) === "women" ? this.t(LV_SEAT.women, { n: l }) : "") }, P, new Set([...names].filter(([, w]) => !open.has(w)).map(([i]) => i)));
        if (!open.has(this.seat))
            this.seat = "";
        k.seats = this.seat ? [this.seat] : [];
        if (old) {
            k.zoom = old.zoom;
            k.note = old.note;
        }
        return k;
    }
    /** Known only by its number of seats: LynkLayout makes its layout. */
    busPlan(n, chairs) { const P = new PlacePlan(() => this.v.now); plPut(P, "bus", { ...plStart("bus", { n }), wc: chairs }, "", this.t); P.confirm(this.v.who); return P; }
    busSeats(P, women) { let q = women; return llSeats(P).map((s) => ({ no: s.no, kind: s.kind === "wheelchair" ? "wheelchair" : q-- > 0 ? "women" : "normal", add: 0 })); }
    /** The choice of a layout for a vehicle: one of the business's own, or one made from the number of seats. */
    laid(key, num, chairs) { const v = this.v, l = v.planner.mine.filter((m) => llBuilt(PlacePlan.from(m.book))), m = l[Number(v.f[key] || "-1")], n = lvInt(v.f[num]), w = v.f[chairs]?.trim() ? lvInt(v.f[chairs]) : 0; if (m) {
        const P = PlacePlan.from(m.book);
        return P.ok ? P : null;
    } return !(n >= 1) || n > 120 || Number.isNaN(w) || w > n ? null : this.busPlan(n, w); }
    laidForm(key, num, chairs) { const v = this.v, l = v.planner.mine.filter((m) => llBuilt(PlacePlan.from(m.book))), own = !!l[Number(v.f[key] || "-1")]; return `${l.length ? v.select(key, "pp_u_layout", [["", this.t("ln_layout_made")], ...l.map((m, i) => [String(i), m.name])]) : ""}${own ? "" : `${v.num(num, "cs_f_seats", "49")}${v.num(chairs, "ln_for_chair", "1")}`}`; }
    tripPick() { return `<div class="acl-form">${this.v.select("lt", "ln_trip", this.today().map((t) => [t.id, this.label(t)]))}</div>`; }
    draw(page) {
        const top = this.v.top(page), v = this.v;
        if (page === "bk_boats")
            return top + this.boatsPage();
        if (!this.L.routes.size && page !== "bk_lines")
            return `${top}<div class="of-empty"><p>${lvEsc(this.t("sd_none"))}</p><p class="note">${lvEsc(this.t("ln_first"))}</p>${this.v.sampleOn ? "" : v.acts(v.btn("sample", "so_load_sample", "primary"))}</div>`;
        return top + (page === "bk_lines" ? this.linesPage() : page === "bk_night" ? this.nightPage() : !this.today().length ? `${this.days()}<h2>${lvEsc(v.day)}</h2>${v.none()}` : page === "bk_bags" ? this.bagsPage() : page === "bk_onway" ? this.onWayPage() : this.tripsPage());
    }
    // ---- a trip: its seats, its people, and what changes
    tripsPage() {
        const v = this.v, t = this.pickTrip(), r = this.L.route(t), z = r.stops[0].zone, last = r.stops.length - 1, a = Math.min(last - 1, Number(v.sel("la", r.stops.slice(0, -1).map((_, i) => String(i))))), ends = r.stops.map((s, i) => [String(i), s.name]).slice(a + 1).reverse(), b = Number(v.sel("lb", ends.map((x) => x[0]))), bus = this.L.vehicles.get(t.vehicle), all = this.L.aboard(t.id);
        const facts = `<ul class="rows">${r.stops.map((s, i) => this.li(`${s.name}${t.closed.has(i) ? ` · ${this.t("ln_closed")}` : ""}`, this.hm(this.L.at(t.id, i, true), s.zone))).join("")}</ul><p class="note">${lvEsc(`${bus.name} · ${t.driver}${t.late_s ? ` · ${this.t("ln_late_now", { n: Math.round(t.late_s / 60) })}` : ""}`)}</p>`;
        const open = new Set([...this.L.free(t.id, a, b), ...this.L.free(t.id, a, b, { woman: true }), ...this.L.free(t.id, a, b, { chair: true })].map((s) => s.no)), seats = `${this.seatPlan(t.vehicle, bus.seats, open).html()}<p class="note">${lvEsc(this.t("ln_free_n", { n: open.size, all: bus.seats.length }))}</p>`;
        const chosen = bus.seats.find((s) => s.no === this.seat && open.has(s.no)), price = this.L.price(t.id, a, b, { age: Number.isNaN(lvInt(v.f["ly"])) ? 30 : lvInt(v.f["ly"]) }, chosen?.add ?? 0).total;
        const sell = v.section(this.t("ln_sell"), `<div class="acl-form">${v.select("la", "acl_f_from", r.stops.slice(0, -1).map((s, i) => [String(i), s.name]))}${v.select("lb", "acl_f_to", ends)}</div>${seats}<div class="acl-form">${v.field("ln", "of_customer", this.t("of_sample_customer_1"))}${v.num("ly", "ln_age", "34")}${v.select("lw", "ln_seat_for", [["", this.t("ln_for_any")], ["woman", this.t("ln_for_woman")], ["chair", this.t("ln_for_chair")]])}</div>${v.acts(v.btn("sell", "ln_sell_cash", "primary"))}<p class="note">${lvEsc(`${this.t("of_price")}: ${this.money(price, r)}`)}</p>`);
        const codes = this.fresh.length ? v.section(this.t("bo_ticket_code"), this.fresh.map((x) => `<p>${lvEsc(x.who)}: <code data-names="off" style="overflow-wrap:anywhere">${lvEsc(x.code)}</code></p>`).join(""), "bo_code_once") : "";
        const who = all.length ? v.table(["of_customer", "of_col_action"], all.map((x) => [`<strong>${lvEsc(x.who)}</strong><br><span class="note">${lvEsc(`${x.seat ? this.t("ln_seat", { n: x.seat }) : this.t("ln_on_lap")} · ${this.stop(t, x.from)} – ${this.stop(t, x.to)}${x.state === "boarded" ? ` · ${this.t("ln_on_board")}` : ""}`)}</span>`, x.state === "live" ? v.btn(`offtrip:${x.id}`, "bo_cancel_booking") : ""])) : v.none();
        const move = this.left.filter((x) => this.L.tickets.get(x.ticket).state !== "moved" && this.L.tickets.get(x.ticket).state !== "cancelled"), leftBox = move.length ? `<h3>${lvEsc(this.t("ln_left_out"))}</h3>${this.lines(move.map((x) => ({ name: this.L.tickets.get(x.ticket).who, note: `${x.next ? this.label(this.L.trips.get(x.next)) : this.t("ln_no_next")} · ${this.t("ln_on_top", { amount: this.money(x.on_top, r) })}`, end: (x.next ? v.btn(`leftnext:${x.ticket}`, "ln_next_trip", "primary") : "") + v.btn(`leftback:${x.ticket}`, "bo_give_back") })))}` : "";
        const other = [...this.L.vehicles.values()].filter((x) => x.id !== t.vehicle), swap = other.length ? v.section(this.t("ln_swap"), `<div class="acl-form">${v.select("lv", "bo_u_vehicle", other.map((x) => [x.id, `${x.name} · ${`${this.t("cs_f_seats")}: ${x.seats.length}`}`]))}</div>${v.acts(v.btn("swapbus", "ln_swap"))}${leftBox}`, "ln_swap_rule") : "";
        const told = this.told.filter((x) => this.L.tickets.get(x.ticket).state === "live" && this.L.trips.get(this.L.tickets.get(x.ticket).trip).closed.has(x.end === "from" ? this.L.tickets.get(x.ticket).from : this.L.tickets.get(x.ticket).to)), closed = v.section(this.t("ln_close_stop"), `<div class="acl-form">${v.select("lx", "ln_stop", r.stops.map((s, i) => [String(i), s.name]).filter(([i]) => !t.closed.has(Number(i))))}</div>${v.acts(v.btn("closestop", "ln_close_stop"))}${told.length ? this.lines(told.map((x) => { const k = this.L.tickets.get(x.ticket); return { name: k.who, note: `${this.stop(t, k.from)} – ${this.stop(t, k.to)}`, end: (x.other === null ? "" : `<button class="primary" data-act="of:bo:otherstop:${x.ticket}:${x.other}">${lvEsc(this.t("ln_to_stop", { stop: this.stop(this.L.trips.get(k.trip), x.other) }))}</button>`) + v.btn(`otherstop:${x.ticket}:back`, "bo_give_back") }; })) : ""}`, "ln_close_rule");
        const late = v.section(this.t("ln_on_way"), `<div class="acl-form">${v.num("lm", "ln_late_min", "25")}</div>${v.acts(v.btn("runlate", "acl_save"), v.btn("canceltrip", "ln_cancel_trip"))}`);
        return `${this.days()}${this.tripPick()}${codes}<h2>${lvEsc(`${this.label(t)} · ${bkDate(t.start, z)}`)}</h2>${facts}${sell}<h2>${lvEsc(this.t("bo_guests_n", { n: all.length }))}</h2>${who}${swap}${closed}${late}`;
    }
    // ---- lines, vehicles and new trips
    grid() { return (this.g ??= new DataGrid("ln", [{ key: "stop", label: "ln_stop", kind: "text", example: "Kigali" }, { key: "min", label: "ln_after", kind: "amount", eg: "45" }, { key: "upto", label: "ln_upto", kind: "amount", eg: "4.50" }], 3)); }
    linesPage() {
        const v = this.v, rs = [...this.L.routes.values()], vs = [...this.L.vehicles.values()], lines = rs.length ? this.lines(rs.map((r) => ({ name: r.name, note: r.stops.map((s) => s.name).join(" – "), end: lvEsc(this.money(r.fares.filter((f) => f.from <= v.now).at(-1)?.upto.at(-1) ?? r.fares[0].upto.at(-1), r)) }))) : v.none();
        const add = v.section(this.t("ln_add_line"), `<div class="acl-form">${v.field("rn", "crl_f_name", "Kigali – Huye")}</div>${this.grid().html(this.t, lvEsc, "of:bo:lgrid", this.why)}${v.acts(v.btn("addline", "ln_add_line", "primary"), v.sampleOn || rs.length ? "" : v.btn("sample", "so_load_sample"))}`, "ln_add_line_rule");
        const pic = (id) => { const u = v.layouts.of("line", id); return u ? `<div class="ln-pic">${pdMini(u.plan, { t: this.t, esc: lvEsc, num: (n) => v.digits(n) })}</div>` : ""; };
        const buses = `<h2>${lvEsc(this.t("ln_vehicles"))}</h2>${vs.length ? `<ul class="rows ln-fleet">${vs.map((x) => `<li>${pic(x.id)}<span><strong>${lvEsc(x.name)}</strong><br><span class="note">${lvEsc([`${this.t("cs_f_seats")}: ${v.digits(x.seats.length)}`, x.owner, x.lift ? this.t("ln_lift") : "", this.t("ln_seats_locked")].filter(Boolean).join(" · "))}</span></span><span class="acl-acts">${v.btn(`refit:${x.id}`, "ln_changed")}</span></li>`).join("")}</ul>` : v.none()}${this.refitting && this.L.vehicles.has(this.refitting) ? v.section(this.t("ln_changed"), `<p><strong>${lvEsc(this.L.vehicles.get(this.refitting).name)}</strong></p><div class="acl-form">${this.laidForm("cl2", "cs2", "cw2")}${v.field("cy", "ln_changed_what", this.t("ln_changed_eg"))}</div>${v.acts(v.btn("refitgo", "acl_save", "primary"), v.btn("refit:", "of_cancel"))}`, "ln_changed_rule") : ""}`;
        const addBus = v.section(this.t("ln_add_vehicle"), `<div class="acl-form">${v.field("bn", "crl_f_name", "RAB 204 C")}${this.laidForm("bl", "bs", "bw")}${v.num("bf", "ln_for_woman", "4")}${v.field("bo", "gl_f_owner", "Ada Eze")}${v.num("bk", "ln_hold_kg", "900")}</div>${v.acts(v.btn("addbus", "ln_add_vehicle", "primary"))}`);
        const trips = rs.length && vs.length ? v.section(this.t("ln_add_trip"), `<div class="acl-form">${v.select("tr", "of_col_line", rs.map((r) => [r.id, r.name]))}${v.select("tb", "bo_u_vehicle", vs.map((x) => [x.id, x.name]))}${v.field("td", "gd_driver", "Eric")}${v.field("tt", "ln_leaves", "07:30")}${v.field("tf", "so_f_promo_from", v.day)}${v.num("tn", "ln_days", "7")}</div>${v.acts(v.btn("addtrip", "ln_add_trip", "primary"))}`) : "";
        return `${lines}${add}${buses}${addBus}${trips}`;
    }
    // ---- luggage
    bagsPage() {
        const v = this.v, t = this.pickTrip(), all = this.L.aboard(t.id), r = this.L.route(t), bags = [...this.O.bags.values()].filter((b) => this.L.tickets.get(b.ticket).trip === t.id), kg = this.O.load(t.id, 0, r.stops.length - 1), most = this.L.vehicles.get(t.vehicle).hold_kg, steps = LINES.bags.steps;
        const add = all.length ? v.section(this.t("ln_add_bag"), `<div class="acl-form">${v.select("gt", "of_customer", all.map((x) => [x.id, `${x.who} · ${this.stop(t, x.from)} – ${this.stop(t, x.to)}`]))}${v.select("gn", "bo_kind", LINES.bags.kinds.map((k) => [k, this.t(LV_BAG[k])]))}${v.num("gk", "ln_kg", "18")}</div>${v.acts(v.btn("addbag", "ln_add_bag", "primary"))}`, "ln_bag_rule") : v.none();
        const list = bags.length ? this.lines(bags.map((b) => { const last = b.steps.at(-1), i = last ? steps.indexOf(last.step) : -1, next = steps[i + 1]; return { name: `${this.L.tickets.get(b.ticket).who} · ${this.t(LV_BAG[b.kind])} · ${this.t("ln_n_kg", { n: b.kg })}`, note: `${b.tag} · ${last ? `${this.t(LV_STEP[last.step])} · ${last.place} ${this.hm(last.t, r.stops[0].zone)}` : this.t("ln_not_taken")}${b.price ? ` · ${this.money(b.price, r)}` : ""}${b.claim ? ` · ${this.t("ln_claim_pays", { amount: this.money(b.claim.pays, r) })}` : ""}`, end: b.claim ? (b.claim.yes ? lvEsc(this.t("ln_claim_yes")) : v.btn(`bagyes:${b.id}`, "ln_claim_ok")) : next ? `<button class="secondary" data-act="of:bo:bagstep:${b.id}:${next}">${lvEsc(this.t(LV_STEP[next]))}</button>` : "" }; })) : "";
        const lost = bags.filter((b) => !b.claim && b.steps.length && b.steps.at(-1).step !== "given"), claim = lost.length ? v.section(this.t("ln_lost"), `<div class="acl-form">${v.select("cl", "ln_luggage", lost.map((b) => [b.id, `${b.tag} · ${this.L.tickets.get(b.ticket).who}`]))}${v.field("cv", "of_col_value", "120")}</div>${v.acts(v.btn("lostbag", "ln_claim"))}`, "ln_lost_rule") : "";
        return `${this.days()}${this.tripPick()}<p>${lvEsc(this.t("ln_load", { n: kg, most }))}</p>${add}<h2>${lvEsc(this.t("ln_luggage"))}</h2>${list || v.none()}${claim}`;
    }
    // ---- the day's money
    nightPage() {
        const v = this.v, l = this.O.night(v.day), trips = this.today(true), t = this.L.trips.get(v.sel("lt", trips.map((x) => x.id))), m = (n) => lvEsc(this.money(n));
        if (!t)
            return `${this.days()}<h2>${lvEsc(v.day)}</h2>${v.none()}`;
        const r = this.L.route(t), c = this.O.costs.get(t.id);
        const table = v.table(["gl_f_owner", "ln_trips", "of_income", "cm_page_crm_commission", "fa_col_costs", "ln_owner_gets"], l.map((x) => [`<strong>${lvEsc(x.owner)}</strong>`, String(x.trips), m(x.income), m(-x.commission), m(-x.costs), `<strong>${m(x.owner_gets)}</strong>`]), [1, 2, 3, 4, 5]);
        const pick = `<div class="acl-form">${v.select("lt", "ln_trip", trips.map((x) => [x.id, this.label(x)]))}</div>`, costs = v.section(this.t("fa_col_costs"), `${pick}${c ? `<ul class="rows">${this.li(this.t("ex_cat_fuel"), this.money(c.fuel, r))}${this.li(this.t("ln_tolls"), this.money(c.tolls, r))}${this.li(this.t("gd_driver"), this.money(c.driver, r))}${this.li(this.t("acl_bk_other"), this.money(c.other, r))}</ul>` : ""}<div class="acl-form">${v.field("cf", "ex_cat_fuel", "120")}${v.field("co", "ln_tolls", "15")}${v.field("cd", "gd_driver", "50")}${v.field("cx", "acl_bk_other", "0")}</div>${v.acts(v.btn("tripcosts", "acl_save", "primary"))}`);
        const parts = r.stops.slice(0, -1).map((s, i) => [`cn${i}`, `${s.name} – ${r.stops[i + 1].name}`]), k = this.counted, seen = k ? `${v.table(["ln_way", "ln_counted", "ln_tickets", "ln_more"], k.parts.map((p, i) => [lvEsc(parts[i]?.[1] ?? ""), String(p.counted), String(p.tickets), `<strong>${p.more}</strong>`]), [1, 2, 3])}${k.please_check ? noticeHtml(this.t, { level: "info", text: this.t("ln_please_check"), how: this.t("ln_check_how", { n: Math.max(0, k.most), amount: this.money(k.cash_gap, r) }) }) : noticeHtml(this.t, { level: "success", text: this.t("ln_agrees") })}` : "";
        const count = v.section(this.t("ln_count"), `<div class="acl-form">${parts.map(([key, w]) => `<label class="of-field" for="bo_${key}"><span>${lvEsc(w)}</span><input id="bo_${key}" data-in="of:bo:f:${key}" inputmode="numeric" autocomplete="off" value="${lvEsc(v.f[key] ?? "")}" placeholder="${lvEsc(this.t("of_grid_eg", { x: "24" }))}"></label>`).join("")}${v.field("cc", "ln_cash_in", "45")}</div>${v.acts(v.btn("counttrip", "ln_compare", "primary"))}${seen}`);
        return `${this.days()}<h2>${lvEsc(v.day)}</h2>${l.length ? table : v.none()}${costs}${count}`;
    }
    // ---- platforms, help and money for a delay
    onWayPage() {
        const v = this.v, t = this.pickTrip(), r = this.L.route(t), st = r.stops.map((s, i) => [String(i), s.name]), rows = r.stops.map((s, i) => { const p = this.R.say(t.id, i, "board"); return { name: s.name, note: `${this.hm(this.L.at(t.id, i, true), s.zone)}${p?.was ? ` · ${this.t("ln_platform_was", { was: p.was })}` : ""}`, end: p ? `<strong>${lvEsc(this.t("ln_platform_n", { n: p.platform }))}</strong>` : "" }; }), late = Math.round(t.late_s / 60), helps = [...this.R.helps].filter(([k, h]) => h.trip === t.id && this.L.tickets.has(k));
        const plat = v.section(this.t("ln_platform_set"), `<div class="acl-form">${v.select("ws", "ln_stop", st)}${v.field("wp", "ln_platform", "4")}</div>${v.acts(v.btn("platform", "acl_save", "primary"))}`), help = v.section(this.t("ln_help"), `${helps.length ? this.lines(helps.map(([k, h]) => ({ name: this.L.tickets.get(k).who, note: `${h.from} – ${h.to}`, end: "" }))) : ""}<div class="acl-form">${v.select("wh", "ln_stop", st)}${v.num("wn", "ln_help_staff", "2")}${v.select("wr", "ln_ramp", [["yes", this.t("acl_yes")], ["no", this.t("acl_no")]])}</div>${v.acts(v.btn("helpset", "acl_save", "primary"))}`, "ln_help_rule");
        return `${this.days()}${this.tripPick()}<h2>${lvEsc(this.label(t))}</h2>${this.lines(rows)}${plat}${help}${v.section(this.t("ln_delay_pay"), `<p>${lvEsc(this.t("ln_late_now", { n: late }))}</p>${late >= LINES.rail.delay[0].from_min ? v.acts(v.btn("delaypay", "ln_delay_pay", "primary")) : `<p class="note">${lvEsc(this.t("ln_delay_soon", { n: LINES.rail.delay[0].from_min }))}</p>`}${this.paid ? `<p>${lvEsc(this.paid)}</p>` : ""}`, "ln_delay_rule")}`;
    }
    // ---- boats: every limit at once, the gate, the ramp and a storm
    sail() { const l = [...this.S.sailings.values()].sort((a, b) => a.leaves - b.leaves); return this.S.sailings.get(this.v.sel("zs", l.map((s) => s.id))) ?? null; }
    name(id) { return id.split("~")[0]; }
    boatsPage() {
        const v = this.v, l = [...this.S.sailings.values()].sort((a, b) => a.leaves - b.leaves), s = this.sail(), add = v.section(this.t("ln_sail_add"), `<div class="acl-form">${v.field("zn", "crl_f_name", "Pine Island")}${v.field("zt", "ln_leaves", "09:00")}${v.num("zp", "bo_guests", "200")}${v.num("zj", "ln_jackets", "220")}${v.num("zd", "ln_deck", "120")}${v.num("zw", "ln_tonnes", "150")}</div>${v.acts(v.btn("sailadd", "ln_sail_add", s ? "secondary" : "primary"))}`);
        if (!s)
            return `${v.none()}${add}`;
        const u = this.S.used(s), h = s.ship, z = v.zone(), bar = (w, n, most, unit = "") => `<li><span>${lvEsc(this.t(w))}</span><span><strong>${lvEsc(`${n}${unit}`)}</strong> / ${lvEsc(`${most}${unit}`)}</span></li>`, items = [...s.items.values()], here = this.on.get(s.id) ?? new Set(), KIND = { foot: "ln_k_foot", car: "ex_vh_car", truck: "ln_k_truck", bus: "ln_k_bus", motorbike: "ln_b_motorbike", bicycle: "ln_b_bicycle", animal: "gd_ty_animal", danger: "ln_k_danger" };
        const kinds = LINES.boat.kinds.map((k) => [k, this.t(KIND[k])]), shut = s.state !== "planned" ? noticeHtml(this.t, { level: "warning", text: this.t("bo_s_cancelled") }) : "", limits = `<ul class="rows">${bar("bo_guests", u.people, h.people)}${bar("ln_jackets", u.people, h.jackets)}${bar("ln_deck", Math.round(u.cm / 100), h.deck_cm / 100)}${bar("ln_tonnes", Math.round(u.kg / 1000), h.weight_kg / 1000)}</ul>`;
        const put = v.section(this.t("ln_sail_put"), `<div class="acl-form">${v.field("yn", "of_customer", this.t("of_sample_customer_1"))}${v.select("yk", "bo_kind", kinds)}${v.num("yp", "bo_guests", "2")}${v.num("yi", "ln_infants", "0")}${v.num("yc", "ln_cm", "450")}${v.num("yw", "ln_kg", "1600")}</div>${v.acts(v.btn("sailput", "ln_sail_put", "primary"))}`, "ln_sail_rule");
        const list = items.length ? v.section(this.t("ln_ramp_list"), `<div class="dp-ticks" role="group" aria-label="${lvEsc(this.t("ln_ramp_list"))}">${items.map((x) => `<label class="dp-tick"><input type="checkbox" data-act="of:bo:aboard:${lvEsc(x.ref)}"${here.has(x.ref) ? " checked" : ""}><span>${lvEsc(`${this.name(x.ref)} · ${this.t(KIND[x.kind])}${x.people + x.infants > 1 ? ` · ${x.people + x.infants}` : ""}${x.cm ? ` · ${x.cm / 100} m` : ""}`)}</span></label>`).join("")}</div>${this.ramp?.missing.length ? noticeHtml(this.t, { level: "warning", text: this.t("ln_ramp_missing", { list: this.ramp.missing.map((x) => this.name(x)).join(", ") }) }) : ""}${this.ramp?.missing.length ? `<div class="acl-form">${v.field("zr", "ln_captain", "Checked by hand")}</div>` : ""}${s.closed_by ? noticeHtml(this.t, { level: "success", text: this.t("ln_ramp_closed") }) : v.acts(v.btn("rampclose", "ln_ramp_close", "primary"))}`, "ln_ramp_rule") : "";
        const cars = items.filter((x) => x.cm), gate = cars.length ? v.section(this.t("ln_gate"), `<div class="acl-form">${v.select("gc", "bo_u_vehicle", cars.map((x) => [x.ref, `${this.name(x.ref)} · ${x.cm / 100} m`]))}${v.num("gm", "ln_cm", "790")}</div>${v.acts(v.btn("gatecm", "ln_gate", "primary"))}`) : "";
        return `<div class="acl-form">${v.select("zs", "ln_trip", l.map((x) => [x.id, `${v.when(x.leaves)} · ${this.name(x.id)}`]))}</div>${shut}<h2>${lvEsc(`${this.name(s.id)} · ${this.hm(s.leaves, z)}`)}</h2>${limits}${put}${list}${gate}${items.length && !shut ? v.section(this.t("ln_storm"), `<div class="acl-form">${v.field("zq", "ln_captain", "Strong wind")}</div>${v.acts(v.btn("storm", "ln_storm"))}`, "ln_storm_rule") : ""}${add}`;
    }
    boatAct(k, x) {
        const v = this.v, f = v.f, s = this.sail(), n = (key, d = NaN) => (f[key]?.trim() ? lvInt(f[key]) : d), WHY = { jackets: "ln_why_jackets", mix: "ln_why_mix", danger_people: "ln_why_mix", deck: "ln_why_deck", weight: "ln_why_deck", people: "bo_why_full", residents_first: "bo_why_full", cancelled: "sd_why_state" }, no = (w) => { v.note = { ok: false, text: this.t(WHY[w] ?? LV_WHY[w] ?? "sd_why_state") }; return true; };
        if (k === "sailadd") {
            const at = /^(\d{1,2}):(\d\d)$/.exec((f["zt"] ?? "").trim()), name = (f["zn"] ?? "").trim(), p = n("zp"), j = n("zj", p), d = n("zd", 0), w = n("zw", 0);
            if (!v.manages())
                return this.say({ ok: false, why: "not_allowed" }) || true;
            if (!name)
                return no("name");
            if (!at || Number(at[1]) > 23 || Number(at[2]) > 59)
                return no("time");
            if ([p, j, d, w].some(Number.isNaN) || p < 1)
                return no("not_whole");
            const id = `${name}~${this.L.id("s")}`;
            this.S.sail(id, { people: p, jackets: j, infant_jackets: Math.max(0, j - p), deck_cm: d * 100, weight_kg: w * 1000, lift: true, cabins: {}, kept: 0 }, bkAt(v.day, Number(at[1]) * 60 + Number(at[2]), v.zone()), v.zone());
            f["zs"] = id;
            for (const y of ["zn", "zt", "zp", "zj", "zd", "zw"])
                delete f[y];
            v.said({ ok: true });
            return true;
        }
        if (!s)
            return false;
        const here = this.on.get(s.id) ?? new Set();
        this.on.set(s.id, here);
        if (k === "sailput") {
            const name = (f["yn"] ?? "").trim(), l = [n("yp", 1), n("yi", 0), n("yc", 0), n("yw", 0)];
            if (!name)
                return no("name");
            if (l.some(Number.isNaN))
                return no("not_whole");
            const r = this.S.add(s.id, { ref: `${name}~${this.L.id("i")}`, kind: v.sel("yk", LINES.boat.kinds), people: l[0], infants: l[1], cm: l[2], kg: l[3] });
            if (!r.ok)
                return no(r.why);
            for (const y of ["yn", "yp", "yi", "yc", "yw"])
                delete f[y];
            v.said({ ok: true });
            return true;
        }
        if (k === "aboard") {
            if (here.has(x))
                here.delete(x);
            else
                here.add(x);
            this.ramp = null;
            v.note = null;
            return true;
        }
        if (k === "rampclose") {
            const r = this.S.closeRamp(s.id, [...s.items.keys()], [...here], v.who, f["zr"] ?? "");
            this.ramp = r.ok ? null : { missing: r.missing ?? [] };
            if (r.ok) {
                delete f["zr"];
                v.said({ ok: true });
            }
            else
                v.note = null;
            return true;
        }
        if (k === "gatecm") {
            const cm = n("gm"), r = Number.isNaN(cm) || cm < 1 ? null : this.S.measure(s.id, v.sel("gc", [...s.items.values()].filter((y) => y.cm).map((y) => y.ref)), cm, (c) => Math.ceil(c / 50) * 2 * v.unit(), v.who);
            if (!r)
                return no("not_whole");
            if (!r.ok)
                return no(r.why);
            delete f["gm"];
            v.note = { ok: true, text: r.pays ? `${this.t("bo_to_pay")}: ${v.money(r.pays, v.cur())}` : `${this.t("ex_cl_owed_back")}: ${v.money(r.back ?? 0, v.cur())}` };
            return true;
        }
        if (k === "storm") {
            if (!(f["zq"] ?? "").trim())
                return no("reason");
            const r = this.S.storm([s.id], (y) => (y.kind === "truck" ? 0 : 1), () => 0, v.who, f["zq"].trim());
            if (!r.ok)
                return this.say(r) || true;
            delete f["zq"];
            v.note = { ok: true, text: this.t("ln_storm_done", { n: r.plan.size, m: r.without.length }) };
            return true;
        }
        return false;
    }
    // ---- steps
    rules() { return { cancel: "flexible", late_bp: 5000, moved_bp: 2500, ages: { baby: 0, child: 5000 }, early: null, seasons: [], weekdays: {}, codes: {}, women: "choice", per_person: null, drive_max_min: 600, bags: { free: 1, free_kg: 23, price: Object.fromEntries(LINES.bags.kinds.map((k, i) => [k, [3, 6, 8, 25, 20][i] * this.v.unit()])), most_kg: { bag: 30, big: 60, bicycle: 25, motorbike: 160, goods: 90 }, lost_most: 400 * this.v.unit() } }; }
    act(k, x) {
        const v = this.v, L = this.L, O = this.O, f = v.f, [a = "", b = ""] = x, clear = (...l) => { for (const y of l)
            delete f[y]; }, bad = (why) => { this.say({ ok: false, why }); return true; }, m = (s) => ((s ?? "").trim() ? v.minor(s) ?? NaN : 0), t = this.pickTrip();
        if (k !== "sell")
            this.fresh = [];
        if (k === "seat") {
            this.seat = this.seat === a ? "" : a;
            return true;
        }
        if (k === "lgrid") {
            this.grid().act(x.join(":"));
            return true;
        }
        if (k === "addline") {
            const rows = this.grid().filled(), name = (f["rn"] ?? "").trim(), stops = rows.map((r) => (r["stop"] ?? "").trim()), min = rows.map((r, i) => (i ? lvInt(r["min"]) : (r["min"] ?? "").trim() ? lvInt(r["min"]) : 0)), upto = rows.map((r, i) => (i ? v.minor(r["upto"] ?? "") ?? NaN : 0));
            if (!name)
                return bad("name");
            this.why = rows.map((_, i) => (!stops[i] ? this.t("bo_why_name") : Number.isNaN(min[i]) || (i > 0 && min[i] <= min[i - 1]) ? this.t("ln_why_stops") : Number.isNaN(upto[i]) || (i > 0 && upto[i] < upto[i - 1]) ? this.t("bo_why_number") : null));
            if (rows.length < 2)
                return bad("stops");
            if (this.why.some(Boolean))
                return bad("stops");
            if (this.say(L.addRoute({ name, company: this.t("of_sample_business"), currency: v.cur(), stops: stops.map((s, i) => ({ name: s, min: min[i], zone: v.zone() })), rules: this.rules(), fares: [{ from: 0, upto }], papers: null }, v.who))) {
                clear("rn");
                this.g = null;
                this.why = [];
            }
            return true;
        }
        if (k === "pk") {
            this.picking?.act(x.join(":"));
            this.seat = this.picking?.seats[0] ?? "";
            return true;
        }
        if (k === "addbus") {
            const q = f["bf"]?.trim() ? lvInt(f["bf"]) : 0, kg = f["bk"]?.trim() ? lvInt(f["bk"]) : 1000, name = (f["bn"] ?? "").trim(), P = this.laid("bl", "bs", "bw");
            if (!name)
                return bad("name");
            if (!P || Number.isNaN(q) || Number.isNaN(kg) || q > llSeats(P).filter((s) => s.kind === "normal").length)
                return bad("seats");
            const seats = this.busSeats(P, q), r = L.addVehicle({ name, owner: (f["bo"] ?? "").trim() || this.t("of_sample_business"), seats, lift: seats.some((s) => s.kind === "wheelchair"), hold_kg: kg }, v.who);
            if (this.say(r)) {
                v.layouts.use("line", r.id, name, P, v.who);
                clear("bn", "bs", "bw", "bf", "bo", "bk", "bl");
            }
            return true;
        }
        if (k === "refit") {
            this.refitting = this.refitting === a ? "" : a;
            clear("cl2", "cs2", "cw2", "cy");
            return true;
        }
        if (k === "refitgo") {
            const id = this.refitting, bus = L.vehicles.get(id), P = this.laid("cl2", "cs2", "cw2");
            if (!bus)
                return true;
            if (!P)
                return bad("seats");
            const seats = this.busSeats(P, bus.seats.filter((s) => s.kind === "women").length), r = L.refit(id, seats, seats.some((s) => s.kind === "wheelchair"), f["cy"] ?? "", v.who);
            if (r.why === "lose") {
                v.note = { ok: false, text: this.t("pp_u_lose", { who: [...new Set(r.who.split(",").map((i) => { const y = L.tickets.get(i); return `${y.who} (${y.seat})`; }))].slice(0, 5).join(", ") }) };
                return true;
            }
            if (this.say(r)) {
                if (v.layouts.of("line", id))
                    v.layouts.change("line", id, P, f["cy"], v.who);
                else
                    v.layouts.use("line", id, bus.name, P, v.who);
                this.refitting = "";
                this.picking = null;
                clear("cl2", "cs2", "cw2", "cy");
            }
            return true;
        }
        if (k === "addtrip") {
            const at = /^(\d{1,2}):(\d\d)$/.exec((f["tt"] ?? "").trim()), min = at ? Number(at[1]) * 60 + Number(at[2]) : NaN, from = (f["tf"] ?? "").trim() || v.day, n = f["tn"]?.trim() ? lvInt(f["tn"]) : 1;
            if (!(min < 1440) || !/^\d{4}-\d\d-\d\d$/.test(from) || Number.isNaN(Date.parse(from)))
                return bad("time");
            if (!(n >= 1) || n > 60)
                return bad("not_whole");
            let made = 0, why = { ok: true };
            for (let i = 0; i < n; i++) {
                const r = L.addTrip({ route: v.sel("tr", [...L.routes.keys()]), vehicle: v.sel("tb", [...L.vehicles.keys()]), driver: (f["td"] ?? "").trim() || "–", date: bkDay(from, i), minute: min }, v.who);
                if (r.ok)
                    made++;
                else
                    why = r;
            }
            if (!made)
                return bad(why.why);
            this.say({ ok: true });
            v.note = { ok: true, text: this.t("acl_rows_saved", { n: made }) };
            clear("td", "tt", "tn");
            return true;
        }
        if (["sailadd", "sailput", "aboard", "rampclose", "gatecm", "storm"].includes(k))
            return this.boatAct(k, x.join(":"));
        if (t && k === "platform") {
            const n = (f["wp"] ?? "").trim();
            if (!/^[0-9A-Za-z]{1,4}$/.test(n))
                return bad("not_whole");
            if (this.say(this.R.platform(t.id, Number(v.sel("ws", L.route(t).stops.map((_, i) => String(i)))), n, v.who)))
                clear("wp");
            return true;
        }
        if (t && k === "helpset") {
            const n = lvInt(f["wn"]), i = Number(v.sel("wh", L.route(t).stops.map((_, y) => String(y)))), p = L.route(t).stops[i];
            if (Number.isNaN(n))
                return bad("not_whole");
            this.R.setHelp(p.name, bkDate(L.at(t.id, i), p.zone), n, v.sel("wr", ["yes", "no"]) === "yes");
            for (const y of L.aboard(t.id))
                if (y.chair)
                    this.R.helpFor(y.id);
            this.say({ ok: true });
            clear("wn");
            return true;
        }
        if (t && k === "delaypay") {
            const r = this.R.delay(t.id, Math.round(t.late_s / 60), v.who);
            if (this.say(r))
                this.paid = this.t("ln_delay_done", { n: r.made.length, amount: this.money(r.made.reduce((n, y) => n + y.amount, 0), L.route(t)) });
            return true;
        }
        if (!t && ["platform", "helpset", "delaypay", "sell", "offtrip", "swapbus", "leftnext", "leftback", "closestop", "otherstop", "runlate", "canceltrip", "addbag", "bagstep", "lostbag", "bagyes"].includes(k))
            return bad("time");
        if (k === "sell") {
            const from = Number(v.sel("la", this.L.route(t).stops.slice(0, -1).map((_, i) => String(i)))), ends = this.L.route(t).stops.map((_, i) => String(i)).slice(from + 1).reverse(), to = Number(v.sel("lb", ends)), who = (f["ln"] ?? "").trim(), age = f["ly"]?.trim() ? lvInt(f["ly"]) : 30, kind = v.sel("lw", ["", "woman", "chair"]);
            this.fresh = [];
            if (!who)
                return bad("name");
            if (Number.isNaN(age) || age > 120)
                return bad("not_whole");
            const h = L.hold(t.id, from, to, [{ who, age, ...(kind === "woman" ? { woman: true } : {}), ...(kind === "chair" ? { chair: true } : {}), ...(this.seat ? { seat: this.seat } : {}) }], { customer: who, key: L.id("desk"), source: "front_desk" });
            if (!h.ok)
                return bad(h.why);
            const p = h.total ? L.paid(h.id, h.total, `cash:${h.id}`) : L.agree(h.id, v.who);
            if (this.say(p, "bo_ok_booked")) {
                this.fresh = Object.values(p.codes ?? {}).map((code) => ({ who, code }));
                this.seat = "";
                clear("ln", "ly");
            }
            return true;
        }
        if (k === "offtrip") {
            const r = O.cancel(a, "operator", v.who);
            if (this.say(r, "bo_ok_cancelled"))
                this.v.note = { ok: true, text: `${this.t("bo_ok_cancelled")} ${this.t("ex_cl_owed_back")}: ${this.money(r.owed_back ?? 0, L.route(t))}` };
            return true;
        }
        if (k === "swapbus") {
            const r = L.swap(t.id, v.sel("lv", [...L.vehicles.keys()].filter((y) => y !== t.vehicle)), v.who, this.gone(t));
            if (this.say(r))
                this.left = r.left ?? [];
            return true;
        }
        if (k === "leftnext" || k === "leftback") {
            const who = L.tickets.get(a)?.who ?? "", r = L.leftOut(a, k === "leftnext" ? "next" : "back", v.who);
            if (this.say(r) && r.code)
                this.fresh = [{ who, code: r.code }];
            return true;
        }
        if (k === "closestop") {
            const i = Number(v.sel("lx", L.route(t).stops.map((_, y) => String(y)).filter((y) => !t.closed.has(Number(y))))), r = L.closeStop(t.route, i, v.now, v.now + 30 * 86_400, v.who);
            if (this.say(r)) {
                this.told = r.told ?? [];
            }
            return true;
        }
        if (k === "otherstop") {
            this.say(L.otherStop(a, b === "back" ? null : Number(b), v.who));
            return true;
        }
        if (k === "runlate") {
            const n = lvInt(f["lm"]);
            if (Number.isNaN(n))
                return bad("not_whole");
            t.late_s = n * 60;
            L.note("late", t.id, v.who);
            this.say({ ok: true });
            clear("lm");
            return true;
        }
        if (k === "canceltrip") {
            const r = L.cancelTrip(t.id, v.who);
            if (!this.say(r, "bo_ok_cancelled"))
                return true;
            const out = L.rescue(r.people, new Set(), v.now + 2 * 86_400, v.who);
            for (const y of out.waiting)
                O.cancel(y, "operator", v.who);
            v.note = { ok: true, text: this.t("ln_trip_off", { moved: out.placed.length, back: out.waiting.length }) };
            return true;
        }
        if (k === "addbag") {
            const kg = lvInt(f["gk"]);
            if (Number.isNaN(kg))
                return bad("not_whole");
            const r = O.addBag(v.sel("gt", L.aboard(t.id).map((y) => y.id)), v.sel("gn", LINES.bags.kinds), kg, v.who);
            if (this.say(r)) {
                clear("gk");
                if (r.price)
                    v.note = { ok: true, text: `${this.t("bo_to_pay")}: ${this.money(r.price, L.route(t))}` };
            }
            return true;
        }
        if (k === "bagstep") {
            this.say(O.hand(a, b, v.who, this.stop(t, this.gone(t))));
            return true;
        }
        if (k === "lostbag") {
            const n = m(f["cv"]);
            if (!(n >= 1))
                return bad("not_whole");
            const r = O.claim(v.sel("cl", [...O.bags.values()].filter((y) => L.tickets.get(y.ticket).trip === t.id && !y.claim && y.steps.length > 0 && y.steps.at(-1).step !== "given").map((y) => y.id)), n, v.who);
            if (this.say(r))
                clear("cv");
            return true;
        }
        if (k === "bagyes") {
            this.say(O.claimYes(a, v.who));
            return true;
        }
        if (k === "tripcosts" || k === "counttrip") {
            const id = v.sel("lt", this.today(true).map((y) => y.id));
            if (!id)
                return bad("time");
            if (k === "tripcosts") {
                const c = { fuel: m(f["cf"]), tolls: m(f["co"]), driver: m(f["cd"]), other: m(f["cx"]) };
                if (Object.values(c).some(Number.isNaN))
                    return bad("not_whole");
                if (this.say(O.setCosts(id, c, v.who)))
                    clear("cf", "co", "cd", "cx");
                return true;
            }
            const stops = L.route(L.trips.get(id)).stops.length - 1, n = Array.from({ length: stops }, (_, i) => (f[`cn${i}`]?.trim() ? lvInt(f[`cn${i}`]) : 0)), cash = m(f["cc"]);
            if (n.some(Number.isNaN) || Number.isNaN(cash))
                return bad("not_whole");
            const sold = L.aboard(id).reduce((s, y) => s + (L.orders.get(y.order).paid.some((p) => p.ref.startsWith("cash:")) ? y.price : 0), 0);
            this.counted = O.count(id, n, cash, sold);
            v.note = null;
            return true;
        }
        return false;
    }
    /** The last stop the bus has left, by the clock and how late it runs. */
    gone(t) { let i = 0; this.L.route(t).stops.forEach((_, k) => { if (this.L.at(t.id, k, true) <= this.v.now)
        i = k; }); return i; }
    input(k, value) { if (!k.startsWith("lgrid:"))
        return false; this.grid().input(k.slice(6), value); return true; }
    boats(d, z) {
        const at = (n) => this.t(`of_sample_customer_${n}`), go = (day, m) => { const id = `Pine Island~${this.L.id("s")}`; this.S.sail(id, { people: 120, jackets: 130, infant_jackets: 10, deck_cm: 6000, weight_kg: 60000, lift: true, cabins: {}, kept: 0 }, bkAt(day, m, z), z); return id; }, a = go(d, 9 * 60 + 30);
        go(d, 15 * 60);
        go(bkDay(d, 1), 9 * 60 + 30);
        this.S.add(a, { ref: `${at(1)}~1`, kind: "car", people: 4, infants: 1, cm: 420, kg: 1600 });
        this.S.add(a, { ref: `${at(2)}~2`, kind: "truck", people: 1, infants: 0, cm: 1200, kg: 24000 });
        this.S.add(a, { ref: `${at(3)}~3`, kind: "foot", people: 12, infants: 0, cm: 0, kg: 0 });
        this.on.set(a, new Set([`${at(1)}~1`]));
    }
    /** Two sample lines with a day of trips, people on board, luggage and costs. */
    sample(d, z, by) {
        this.boats(d, z);
        const L = this.L, O = this.O, u = this.v.unit(), c = (n) => this.t(`of_sample_customer_${n}`), line = (name, stops) => L.addRoute({ name, company: this.t("of_sample_business"), currency: this.v.cur(), stops: stops.map(([s, min]) => ({ name: s, min, zone: z })), rules: this.rules(), fares: [{ from: 0, upto: stops.map(([, , p]) => Math.round(p * u)) }], papers: null }, by).id;
        const a = line("Hill Road", [["Central", 0, 0], ["Market", 35, 2], ["Lakeside", 80, 4.5], ["Hillview", 150, 7]]), b = line("Lake Road", [["Central", 0, 0], ["Harbour", 50, 3]]), bus = (name, n, w, q, owner) => { const P = this.busPlan(n, w), id = L.addVehicle({ name, owner, seats: this.busSeats(P, q), lift: w > 0, hold_kg: 900 }, by).id; this.v.layouts.use("line", id, name, P, by); return id; }, v1 = bus("Bus 1", 32, 1, 4, "Ada Eze"), v2 = bus("Bus 2", 28, 1, 0, "Jean Mugisha");
        bus("Bus 3", 14, 0, 0, "Ada Eze");
        const trip = (route, vehicle, driver, minute, day = d) => L.addTrip({ route, vehicle, driver, date: day, minute }, by).id, t1 = trip(a, v1, "Eric", 10 * 60), t2 = trip(b, v2, "Aline", 9 * 60 + 30), t3 = trip(a, v2, "Aline", 14 * 60);
        trip(a, v1, "Eric", 10 * 60, bkDay(d, 1));
        const sell = (t, from, to, who, n, x = {}) => { const h = L.hold(t, from, to, Array.from({ length: n }, (_, i) => ({ who: n > 1 ? `${who} ${i + 1}` : who, age: 34, ...x })), { customer: who, key: L.id("s"), source: "front_desk" }); L.paid(h.id, h.total, `cash:${h.id}`); return L.tickets.get(L.orders.get(h.id).tickets[0]); };
        const one = sell(t1, 0, 3, c(1), 6);
        sell(t1, 0, 2, c(2), 5);
        sell(t1, 2, 3, c(3), 5);
        sell(t1, 1, 3, "Mia", 1, { chair: true });
        sell(t2, 0, 1, c(2), 9);
        sell(t3, 0, 3, c(3), 3);
        const g = O.addBag(one.id, "bag", 18, by);
        O.addBag(one.id, "bicycle", 16, by);
        O.hand(g.id, "taken", by, "Central");
        O.setCosts(t1, { fuel: 12 * u, tolls: 2 * u, driver: 5 * u, other: 0 }, by);
        O.setCosts(t2, { fuel: 6 * u, tolls: u, driver: 4 * u, other: 0 }, by);
        this.R.platform(t1, 0, "4", by);
        for (const x of ["Central", "Market", "Hillview"])
            this.R.setHelp(x, d, 2, true);
        for (const x of L.aboard(t1))
            if (x.chair)
                this.R.helpFor(x.id);
    }
}
