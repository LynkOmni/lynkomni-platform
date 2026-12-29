/** The dispatch desk of a taxi or shuttle business in LynkBooking (section 8; blueprint 64.12.12; catalog/rides.v1.json): who waits and who comes, what a driver
 *  sees, papers, face check and hours, the day's money, airport transfers that follow their flight, and children who are handed only to a named adult. Pages
 *  bk_rides, bk_drive, bk_drivers, bk_transfers and bk_shuttle, drawn inside BookView on ts/src/cablive.ts, ts/src/cabcare.ts and ts/src/xferlive.ts.
 *  Words cb_, ln_ and bo_ (web/office). */
import { bkAt, bkDate } from "./booklive.js";
import { CabCare } from "./cabcare.js";
import { LiveCabs } from "./cablive.js";
import { DataGrid } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
import { CABS } from "./rides.generated.js";
import { LiveTransfers } from "./xferlive.js";
export const CB_PAGES = ["bk_rides", "bk_drive", "bk_drivers", "bk_transfers", "bk_shuttle"];
const cbEsc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]), cbInt = (s) => (/^\d{1,7}$/.test((s ?? "").trim()) ? Number(s) : NaN);
const CB_KIND = { taxi: "cb_k_taxi", moto: "cb_k_moto", wheelchair: "cb_k_ramp", minibus: "cb_k_minibus" }, CB_PAPER = { licence: "sc_cert_licence", vehicle: "cb_p_vehicle", cover: "sc_cert_insurance" };
const CB_WHY = { name: "bo_why_name", not_whole: "bo_why_number", time: "bo_why_time", nobody: "cb_why_nobody", no_way: "cb_why_way", too_many: "cb_why_seats", no_car_fits: "cb_why_seats", full: "bo_why_full", papers: "cb_why_papers", face: "cb_why_face", other_person: "cb_why_face", rest: "cb_why_rest", state: "bo_why_already", not_on_board: "cb_why_not_on", not_named: "cb_why_adult", twice: "acl_why_twice" };
export class CabPages {
    v;
    C;
    W;
    T;
    kids = [];
    direct = new Map();
    cash = new Set();
    g = new Map();
    why = new Map();
    told = [];
    seen = new Set();
    snow = [];
    constructor(v) {
        this.v = v;
        const u = v.unit(), way = (a, b) => this.way(a, b);
        this.C = new LiveCabs(v.line.people, v.line.now, { currency: v.cur(), fares: [{ from: 0, base: u, km: Math.round(0.6 * u), minute: Math.round(0.1 * u), least: 2 * u }], law_most_bp: null, own_most_bp: 5000, detour_most_bp: 2000, free_cancel_s: 120, cancel_fee: u, kind_bp: { moto: 6000, minibus: 14000 } }, way);
        this.W = new CabCare(way);
        let n = 0;
        this.T = new LiveTransfers(v.line.now, way, () => `K${String(100 + ++n)}`);
    }
    t = (k, x) => this.v.t(k, x);
    money(n) { return this.v.money(n, this.v.cur()); }
    say(r, word = "acl_ok_kept") { if (r.ok)
        return this.v.said({ ok: true }, word); if (r.why === "not_allowed")
        return this.v.said({ ok: false, why: "not_allowed" }); this.v.note = { ok: false, text: this.t(CB_WHY[r.why ?? ""] ?? "sd_why_state") }; return false; }
    lines(l) { return `<ul class="rows">${l.map((x) => `<li><span><span><strong>${cbEsc(x.name)}</strong><br><span class="note">${cbEsc(x.note)}</span></span></span>${x.end ? (x.end.startsWith("<button") ? `<span class="acl-acts">${x.end}</span>` : `<span>${x.end}</span>`) : ""}</li>`).join("")}</ul>`; }
    // ---- places and the ways between them: the business's own table, joined where two known ways meet
    /** The second list starts with another place than the first. */
    turned(p) { return [...p.slice(1), ...p.slice(0, 1)]; }
    places() { return [...new Set([...this.direct.keys()].flatMap((k) => k.split("|")))].sort(); }
    setWay(a, b, m, s) { this.direct.set([a, b].sort().join("|"), { m, s }); }
    way(a, b) { if (a === b)
        return { m: 0, s: 0 }; const left = new Map([[a, { m: 0, s: 0 }]]), done = new Set(); for (;;) {
        let at = null;
        for (const [p, x] of left)
            if (!done.has(p) && (at === null || x.s < left.get(at).s))
                at = p;
        if (at === null)
            return null;
        const x = left.get(at);
        if (at === b)
            return x;
        done.add(at);
        for (const [k, w] of this.direct) {
            const [p, q] = k.split("|"), to = p === at ? q : q === at ? p : null;
            if (to !== null && (left.get(to)?.s ?? Infinity) > x.s + w.s)
                left.set(to, { m: x.m + w.m, s: x.s + w.s });
        }
    } }
    draw(page) {
        const top = this.v.top(page), v = this.v;
        if (page !== "bk_drivers" && page !== "bk_shuttle" && (!this.C.drivers.size || !this.direct.size))
            return `${top}<div class="of-empty"><p>${cbEsc(this.t("sd_none"))}</p><p class="note">${cbEsc(this.t("cb_first"))}</p>${v.sampleOn ? "" : v.acts(v.btn("sample", "so_load_sample", "primary"))}</div>`;
        return top + (page === "bk_rides" ? this.ridesPage() : page === "bk_drive" ? this.drivePage() : page === "bk_drivers" ? this.driversPage() : page === "bk_transfers" ? this.xferPage() : this.shuttlePage());
    }
    tell() { return this.told.length ? noticeHtml(this.t, { level: "info", text: this.told.join(" ") }) : ""; }
    route(r) { return `${r.ask.from} – ${r.ask.to}`; }
    pick(key, label, l) { return this.v.select(key, label, l.map((x) => [x, x])); }
    // ---- rides: who waits, who comes
    ridesPage() {
        const v = this.v, all = [...this.C.rides.values()], wait = all.filter((r) => r.state === "asked"), on = all.filter((r) => ["accepted", "on_way"].includes(r.state)), help = this.C.help.map((h) => this.C.rides.get(h.ride)).filter((r) => r.state === "on_way"), dn = (r) => this.C.drivers.get(r.driver).name, p = this.places(), kinds = Object.keys(CB_KIND).filter((k) => [...this.C.drivers.values()].some((d) => d.kind === k)), pat = this.C.patterns();
        return `${help.map((r) => noticeHtml(this.t, { level: "error", text: this.t("cb_help", { who: r.customer, route: this.route(r) }), how: this.t("cb_help_how") })).join("")}${this.tell()}${pat.map((x) => noticeHtml(this.t, { level: "info", text: this.t("cb_pattern", { who: this.C.drivers.get(x.driver).name, n: x.times, area: x.area }) })).join("")}<h2>${cbEsc(`${this.t("cb_waiting")}: ${wait.length}`)}</h2>${wait.length ? `${this.lines(wait.map((r) => ({ name: r.customer, note: `${this.route(r)} · ${v.when(r.asked)}`, end: cbEsc(this.money(r.price.total)) })))}${v.acts(v.btn("cbmatch", "cb_send", "primary"))}` : v.none()}<h2>${cbEsc(`${this.t("ln_on_way")}: ${on.length}`)}</h2>${on.length ? this.lines(on.map((r) => ({ name: `${r.customer} · ${dn(r)}`, note: `${this.route(r)} · ${r.state === "on_way" ? this.t("ln_on_way") : this.t("cb_comes", { n: Math.max(0, Math.ceil((r.arrives - v.now) / 60)) })}`, end: cbEsc(this.money(r.price.total)) }))) : v.none()}`
            + v.section(this.t("bo_new"), `<div class="acl-form">${v.field("rn", "of_customer", this.t("of_sample_customer_1"))}${this.pick("rf", "acl_f_from", p)}${this.pick("rt", "acl_f_to", this.turned(p))}${v.select("rk", "acl_col_journal_kind", kinds.map((k) => [k, this.t(CB_KIND[k])]))}${v.num("rp", "of_people", "1")}</div>${v.acts(v.btn("cbprice", "cb_see_price"), v.btn("cbbook", "bo_book", "primary"))}`);
    }
    // ---- what one driver sees
    mine() { return this.C.drivers.get(this.v.sel("dd", [...this.C.drivers.keys()])); }
    now1(d) { return [...this.C.rides.values()].filter((r) => r.driver === d.id && ["accepted", "on_way"].includes(r.state)).sort((a, b) => Number(b.state === "on_way") - Number(a.state === "on_way") || a.arrives - b.arrives)[0] ?? null; }
    drivePage() {
        const v = this.v, d = this.mine(), r = this.now1(d), w = this.C.worked(d.id), c = this.C.can(d.id), last = [...this.C.rides.values()].filter((x) => x.driver === d.id && x.state === "done" && this.cash.has(x.id)).at(-1), who = `<div class="acl-form">${v.select("dd", "gd_driver", [...this.C.drivers.values()].map((x) => [x.id, x.name]))}</div>`;
        const hours = `<p class="note">${cbEsc(this.t("cb_worked", { h: Math.floor(w / 60), m: w % 60, most: CABS.hours.most_min / 60 }))}</p>${!c.ok ? noticeHtml(this.t, { level: "warning", text: this.t(CB_WHY[c.why] ?? "cb_why_papers") }) : c.rest_soon ? noticeHtml(this.t, { level: "warning", text: this.t("cb_rest_soon") }) : ""}`;
        const s = r ? this.C.driverSees(r.id) : null, door = r?.steps.some((x) => x.what === "at_door"), ride = r && s ? `<h2>${cbEsc(this.route(r))}</h2><ul class="rows"><li><span>${cbEsc(this.t("of_customer"))}</span><span>${cbEsc(r.customer)}</span></li><li><span>${cbEsc(this.t("ln_way"))}</span><span>${cbEsc(this.t("cb_n_km", { n: s.km }))}</span></li><li><span>${cbEsc(this.t("of_price"))}</span><span>${cbEsc(this.money(s.pays))}</span></li></ul>${v.acts(r.state === "on_way" ? v.btn("cbend", "cb_there", "primary") : door ? v.btn("cbstart", "cb_go", "primary") : v.btn("cbdoor", "cb_here", "primary"), r.state === "accepted" && !door ? v.btn("cbdrop", "cb_give_back") : "")}` : `<p class="note">${cbEsc(this.t("cb_no_ride"))}</p>`;
        return `${who}${hours}${this.tell()}${ride}${last ? v.section(this.t("acl_way_cash"), `<p>${cbEsc(this.t("cb_cash_due", { who: last.customer, amount: this.money(last.price.total - last.credit) }))}</p><div class="acl-form">${v.field("dg", "cb_got", "20")}${v.field("db", "cb_back", "5")}</div>${v.acts(v.btn("cbcash", "acl_save", "primary"))}`, "cb_cash_rule") : ""}`;
    }
    // ---- drivers, papers, the day's money, places
    grid(k) {
        let g = this.g.get(k);
        if (!g) {
            g = k === "drivers" ? new DataGrid("cbd", [{ key: "name", label: "crl_f_name", kind: "text", example: "Ama" }, { key: "plate", label: "cr_plate", kind: "text", example: "RAC 210 A" }, { key: "seats", label: "cs_f_seats", kind: "amount", eg: "4" }, { key: "at", label: "cb_stands", kind: "text", example: "Nova Market" }], 2) : k === "ways" ? new DataGrid("cbw", [{ key: "a", label: "acl_f_from", kind: "text", example: "Nova Market" }, { key: "b", label: "acl_f_to", kind: "text", example: "Sola Hotel" }, { key: "km", label: "cb_km", kind: "amount", eg: "6" }, { key: "min", label: "sn_f_minutes", kind: "amount", eg: "14" }], 2) : k === "cars" ? new DataGrid("cbc", [{ key: "plate", label: "cr_plate", kind: "text", example: "RAC 301 T" }, { key: "driver", label: "gd_driver", kind: "text", example: "Grace" }, { key: "seats", label: "cs_f_seats", kind: "amount", eg: "7" }, { key: "bags", label: "ln_luggage", kind: "amount", eg: "8" }, { key: "at", label: "cb_stands", kind: "text", example: "Kigo Airport" }], 2) : new DataGrid("cbk", [{ key: "name", label: "cb_child", kind: "text", example: "Aline" }, { key: "stop", label: "ln_stop", kind: "amount", eg: "1" }, { key: "adults", label: "cb_adults", kind: "text", example: "Rose, Paul" }], 2);
            this.g.set(k, g);
        }
        return g;
    }
    gridHtml(k, word) { return `${this.grid(k).html(this.t, cbEsc, `of:bo:cbgrid:${k}`, this.why.get(k) ?? [])}${this.v.acts(this.v.btn(`cbadd:${k}`, word, "primary"))}`; }
    state(d) { const c = this.C.can(d.id); return c.ok ? this.t(d.free_at > this.v.now ? "bo_taken" : "cr_ready") : this.t(CB_WHY[c.why] ?? "cb_why_papers"); }
    driversPage() {
        const v = this.v, l = [...this.C.drivers.values()], list = l.length ? this.lines(l.map((d) => ({ name: `${d.name} · ${d.plate}`, note: `${this.t(CB_KIND[d.kind])} · ${d.at}`, end: cbEsc(this.state(d)) }))) : v.none(), check = l.length ? (() => { const d = this.mine(); return v.section(this.t("of_page_bk_drivers"), `<div class="acl-form">${v.select("dd", "gd_driver", l.map((x) => [x.id, x.name]))}</div><ul class="rows">${CABS.papers.map((p) => `<li><span>${cbEsc(this.t(CB_PAPER[p]))}</span><span>${cbEsc(this.t(d.papers.get(p) === "ok" ? "cb_real" : d.papers.get(p) === "no" ? "cb_not_real" : "cb_not_asked"))}</span></li>`).join("")}<li><span>${cbEsc(this.t("cb_looked"))}</span><span>${cbEsc(this.t(d.seen_by ? "acl_yes" : "acl_no"))}</span></li><li><span>${cbEsc(this.t("cb_face"))}</span><span>${cbEsc(this.t(d.face?.same ? "acl_yes" : "acl_no"))}</span></li></ul>${v.acts(v.btn("cbask", "cb_ask_register"), v.btn("cbface", "cb_face_do"), v.btn("cblook", "cb_look_ok", "primary"), v.btn("cbstop", "cb_look_no"))}`) + this.dayBox(d); })() : "";
        const w = [...this.direct].map(([k, x]) => ({ name: k.split("|").join(" – "), note: `${this.t("cb_n_km", { n: Math.round(x.m / 100) / 10 })} · ${this.t("gv_minutes", { n: Math.round(x.s / 60) })}` }));
        return `${this.tell()}${list}${v.section(this.t("cb_add_driver"), `<div class="acl-form">${v.select("dk", "acl_col_journal_kind", Object.keys(CB_KIND).map((k) => [k, this.t(CB_KIND[k])]))}</div>${this.gridHtml("drivers", "acl_save")}${v.sampleOn || l.length ? "" : v.acts(v.btn("sample", "so_load_sample"))}`)}${check}${v.section(this.t("cb_ways"), `${w.length ? this.lines(w) : v.none()}${this.gridHtml("ways", "acl_save")}`)}`;
    }
    /** Tips and tolls are the driver's in full; cash is already in the pocket. */
    dayBox(d) {
        const v = this.v, z = v.zone(), done = [...this.C.rides.values()].filter((r) => r.driver === d.id && r.state === "done" && bkDate(r.ended, z) === v.day), tips = v.minor(v.f["dt"] || "0") ?? 0, tolls = v.minor(v.f["dl"] || "0") ?? 0, advance = v.minor(v.f["da"] || "0") ?? 0, x = CabCare.day({ rides: [...done.map((r) => ({ price: r.price.total, cash: this.cash.has(r.id), source: r.source, toll: 0, tip: 0 })), { price: 0, cash: false, source: "own_link", toll: tolls, tip: tips }], advance }), li = (w, n, minus = false) => `<li><span>${cbEsc(this.t(w))}</span><span>${cbEsc(`${minus && n ? "− " : ""}${this.money(n)}`)}</span></li>`;
        return v.section(`${this.t("cb_day_of", { who: d.name })}`, `<div class="acl-form">${v.field("dt", "dv_tips", "4")}${v.field("dl", "ln_tolls", "2")}${v.field("da", "cb_advance", "10")}</div>${v.acts(v.btn("go", "bo_show"))}<ul class="rows"><li><span>${cbEsc(this.t("ln_trips"))}</span><span>${done.length}</span></li>${li("bo_total", x.rides)}${li("dv_tips", x.tips)}${li("ln_tolls", x.tolls)}${li("cm_page_crm_commission", x.commission, true)}${li("cb_in_pocket", x.cash, true)}${li("cb_advance", x.advance, true)}<li><span><strong>${cbEsc(this.t(x.pays_out < 0 ? "cb_owes" : "cb_gets"))}</strong></span><span><strong>${cbEsc(this.money(Math.abs(x.pays_out)))}</strong></span></li></ul>`);
    }
    // ---- airport transfers
    xferPage() {
        const v = this.v, z = v.zone(), all = [...this.T.trips.values()].filter((t) => bkDate(t.at, z) === v.day && t.state !== "off").sort((a, b) => a.at - b.at), open = [...this.T.trips.values()].filter((t) => t.state === "planned").sort((a, b) => a.at - b.at), p = this.places(), row = (t) => ({ name: `${v.hm(t.at)} · ${this.T.sign(t.id, t.guest)}`, note: `${t.from} – ${t.to} · ${this.t("bo_guests_n", { n: t.people })} · ${t.car}${t.flight ? ` · ${t.flight}` : ""}`, end: cbEsc(this.money(t.price)) });
        const days = `<div class="acl-form">${v.field("day", "of_col_date", v.day)}</div>${v.acts(v.btn("go", "bo_show", "primary"), v.btn("move:-1", "bo_before"), v.btn("move:0", "bo_today"), v.btn("move:1", "bo_after"))}`;
        const moved = open.length ? v.section(this.t("cb_flight_moved"), `<div class="acl-form">${v.select("xm", "of_customer", open.map((t) => [t.id, `${t.guest} · ${v.when(t.at)}`]))}${v.field("xd", "of_col_date", v.day)}${v.field("xh", "cb_lands_at", "17:40")}${this.pick("xa", "cb_airport", p)}</div>${v.acts(v.btn("cbflight", "acl_save", "primary"))}`, "cb_flight_rule") + v.section(this.t("cb_shut"), `<div class="acl-form">${v.field("xs", "of_col_date", v.day)}${v.field("xo", "bo_opens", "22:00")}${v.field("xw", "cb_wait_pay", "10")}</div>${v.acts(v.btn("cbsnow", "cb_shut_do"))}${this.snow.length ? `<ul class="rows">${this.snow.map((s) => `<li><span>${cbEsc(s)}</span></li>`).join("")}</ul>` : ""}`, "cb_shut_rule") : "";
        return `${days}${this.tell()}${all.length ? this.lines(all.map(row)) : v.none()}${this.T.cars.size ? v.section(this.t("bo_new"), `<div class="acl-form">${v.field("xn", "ho_guest", this.t("of_sample_customer_2"))}${this.pick("xf", "acl_f_from", p)}${this.pick("xt", "acl_f_to", this.turned(p))}${v.field("xb", "dr_f_time", "14:20")}${v.num("xp", "of_people", "2")}${v.num("xg", "ln_luggage", "3")}${v.field("xl", "vf_ref_air", "LK 412")}${v.field("xc", "of_price", "18")}</div>${v.acts(v.btn("cbxfer", "bo_book", "primary"))}`) : ""}${moved}${v.section(this.t("ln_vehicles"), `${this.T.cars.size ? this.lines([...this.T.cars.values()].map((c) => ({ name: `${c.id} · ${c.driver}`, note: this.t("cb_room", { n: c.seats, m: c.bags }) }))) : v.none()}${this.gridHtml("cars", "ln_add_vehicle")}`)}`;
    }
    // ---- a school's shuttle
    run() { return `run-${this.v.day}`; }
    shuttlePage() {
        const v = this.v, stops = [...new Set(this.kids.map((k) => k.stop))].sort((a, b) => a - b), at = Number(v.sel("sk1", stops.map(String))), here = this.kids.filter((k) => k.stop === at), on = this.W.still(this.run()), stop = stops.length ? v.section(this.t("ln_stop"), `<div class="acl-form">${v.select("sk1", "ln_stop", stops.map((s) => [String(s), String(s)]))}</div><p>${cbEsc(this.t("cb_who_in"))}</p><div class="dp-ticks" role="group" aria-label="${cbEsc(this.t("cb_who_in"))}">${here.map((k) => `<label class="dp-tick"><input type="checkbox" data-act="of:bo:cbin:${cbEsc(k.who)}"${this.seen.has(k.who) ? " checked" : ""}><span>${cbEsc(k.who)}</span></label>`).join("")}</div>${v.acts(v.btn("cbboard", "cb_leave", "primary"))}`) : "";
        return `${this.tell()}${stop}<h2>${cbEsc(`${this.t("ln_on_board")}: ${on.length}`)}</h2>${on.length ? `${this.lines(on.map((k) => ({ name: k, note: this.kids.find((x) => x.who === k).adults.join(", ") })))}${v.section(this.t("cb_hand"), `<div class="acl-form">${this.pick("sk2", "cb_child", on)}${v.field("sk3", "cb_adult", "Rose")}</div>${v.acts(v.btn("cbhand", "cb_hand", "primary"))}`)}` : v.none()}${v.section(this.t("cb_add_child"), `${this.kids.length ? this.lines(this.kids.map((k) => ({ name: k.who, note: `${this.t("ln_stop")} ${k.stop} · ${k.adults.join(", ")}` }))) : ""}${this.gridHtml("kids", "acl_save")}${v.sampleOn || this.kids.length ? "" : v.acts(v.btn("sample", "so_load_sample"))}`)}`;
    }
    // ---- steps
    at(day, time) { const m = /^(\d{1,2}):(\d\d)$/.exec((time ?? "").trim()), d = (day ?? "").trim() || this.v.day; return m && Number(m[1]) < 24 && Number(m[2]) < 60 && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) ? bkAt(d, Number(m[1]) * 60 + Number(m[2]), this.v.zone()) : NaN; }
    add(k) {
        const v = this.v, rows = this.grid(k).filled(), left = [], why = [], ps = this.places();
        let n = 0;
        if (!v.manages()) {
            this.say({ ok: false, why: "not_allowed" });
            return;
        }
        if (!rows.length) {
            this.say({ ok: false, why: "name" });
            return;
        }
        for (const r of rows) {
            const s = (x) => (r[x] ?? "").trim(), i = (x) => cbInt(r[x]);
            let w = null;
            if (k === "drivers") {
                w = !s("name") || !s("plate") || !s("at") ? "bo_why_name" : !(i("seats") > 0) ? "bo_why_number" : [...this.C.drivers.values()].some((d) => d.plate === s("plate")) ? "acl_why_twice" : null;
                if (!w)
                    this.C.addDriver({ name: s("name"), plate: s("plate"), seats: i("seats"), at: s("at"), kind: v.sel("dk", Object.keys(CB_KIND)), helmets: v.sel("dk", Object.keys(CB_KIND)) === "moto" ? 1 : 0, needs: v.sel("dk", Object.keys(CB_KIND)) === "wheelchair" ? ["ramp"] : [] });
            }
            else if (k === "ways") {
                const km = Number(s("km").replace(",", "."));
                w = !s("a") || !s("b") || s("a") === s("b") || `${s("a")}${s("b")}`.includes("|") ? "bo_why_name" : !(km > 0 && km < 5000) || !(i("min") > 0) ? "bo_why_number" : null;
                if (!w)
                    this.setWay(s("a"), s("b"), Math.round(km * 1000), i("min") * 60);
            }
            else if (k === "cars") {
                w = !s("plate") || !s("driver") || !s("at") ? "bo_why_name" : !(i("seats") > 0) || Number.isNaN(i("bags")) ? "bo_why_number" : this.T.cars.has(s("plate")) ? "acl_why_twice" : !ps.includes(s("at")) ? "cb_why_way" : null;
                if (!w)
                    this.T.addCar({ id: s("plate"), driver: s("driver"), seats: i("seats"), bags: i("bags"), at: s("at") });
            }
            else {
                const adults = s("adults").split(/[,،、]/).map((x) => x.trim()).filter(Boolean);
                w = !s("name") || !adults.length ? "bo_why_name" : !(i("stop") > 0) ? "bo_why_number" : this.kids.some((x) => x.who === s("name")) ? "acl_why_twice" : null;
                if (!w)
                    this.kids.push({ who: s("name"), stop: i("stop"), adults });
            }
            if (w) {
                left.push(r);
                why.push(w);
            }
            else
                n++;
        }
        this.g.delete(k);
        if (left.length)
            this.grid(k).rows = left;
        this.why.set(k, why);
        if (n)
            v.said({ ok: true });
        else
            v.note = null;
    }
    act(k, x) {
        const v = this.v, C = this.C, f = v.f, bad = (why) => { this.say({ ok: false, why }); return true; }, clear = (...l) => { for (const y of l)
            delete f[y]; };
        if (!k.startsWith("cb"))
            return false;
        if (k === "cbgrid") {
            this.grid(x[0]).act(x.slice(1).join(":"));
            return true;
        }
        if (k === "cbin") {
            const s = x.join(":");
            if (this.seen.has(s))
                this.seen.delete(s);
            else
                this.seen.add(s);
            v.note = null;
            return true;
        }
        this.told = [];
        if (k === "cbadd") {
            this.add(x[0]);
            return true;
        }
        const name = (id) => C.drivers.get(id).name, mins = (s) => Math.max(0, Math.ceil(s / 60));
        if (k === "cbmatch") {
            const l = C.match();
            v.note = null;
            this.told = l.map((m) => this.t("cb_sent", { who: C.rides.get(m.ride).customer, driver: name(m.driver), n: mins(C.rides.get(m.ride).arrives - v.now) }));
            if (!l.length)
                return bad("nobody");
            return true;
        }
        if (k === "cbprice" || k === "cbbook") {
            const who = (f["rn"] ?? "").trim(), p = this.places(), a = { from: v.sel("rf", p), to: v.sel("rt", this.turned(p)), kind: v.sel("rk", Object.keys(CB_KIND).filter((y) => [...C.drivers.values()].some((d) => d.kind === y))), people: (f["rp"] ?? "").trim() ? cbInt(f["rp"]) : 1 };
            if (Number.isNaN(a.people) || a.people < 1)
                return bad("not_whole");
            if (a.from === a.to)
                return bad("no_way");
            const o = C.offer({ ...a, area: a.from });
            if (!o.ok)
                return bad(o.why);
            if (k === "cbprice") {
                v.note = null;
                this.told = [this.t("cb_offer", { amount: this.money(o.price.total), n: o.wait_min })];
                return true;
            }
            if (!who)
                return bad("name");
            const r = C.ask({ ...a, area: a.from }, { customer: who, key: C.next("k"), source: "own_link" });
            if (!r.ok)
                return bad(r.why);
            this.cash.add(r.id);
            const m = C.match().find((y) => y.ride === r.id);
            v.said({ ok: true }, "bo_ok_booked");
            if (m)
                this.told = [this.t("cb_sent", { who, driver: name(m.driver), n: mins(C.rides.get(r.id).arrives - v.now) })];
            clear("rn", "rp");
            return true;
        }
        if (["cbdoor", "cbstart", "cbend", "cbdrop"].includes(k)) {
            const d = this.mine(), r = this.now1(d);
            if (!r)
                return bad("state");
            if (k === "cbdoor")
                this.say(C.atDoor(r.id, d.id));
            else if (k === "cbstart")
                this.say(C.start(r.id, d.id));
            else if (k === "cbend")
                this.say(C.end(r.id, d.id));
            else {
                const a = C.driverDrops(r.id, d.id);
                if (this.say(a) && a.again)
                    this.told = [this.t("cb_sent", { who: r.customer, driver: name(a.again.driver), n: a.again.wait_min })];
            }
            return true;
        }
        if (k === "cbcash") {
            const d = this.mine(), r = [...C.rides.values()].filter((y) => y.driver === d.id && y.state === "done" && this.cash.has(y.id)).at(-1), given = v.minor(f["dg"] ?? ""), back = v.minor(f["db"] || "0");
            if (!r || given === null || back === null)
                return bad("not_whole");
            if (r.steps.some((s) => s.what === "cash"))
                return bad("state");
            const c = C.cash(r.id, given, back);
            if (!c.ok)
                return bad("not_whole");
            v.said({ ok: true });
            if (c.kept)
                this.told = [this.t("cb_kept", { who: r.customer, amount: this.money(c.kept) })];
            clear("dg", "db");
            return true;
        }
        if (["cbask", "cbface", "cblook", "cbstop"].includes(k)) {
            const d = this.mine();
            if (k === "cbask") {
                for (const p of CABS.papers)
                    C.paper(d.id, p, p === "cover" && d.id === "eric" ? "no" : "ok");
                this.say({ ok: true });
            }
            else if (k === "cbface") {
                if (d.stopped)
                    return bad(d.stopped);
                this.say(C.face(d.id, true, v.zone()));
            }
            else if (k === "cblook" && CABS.papers.some((p) => d.papers.get(p) !== "ok"))
                return bad("papers");
            else {
                if (k === "cblook")
                    d.stopped = "";
                this.say(C.looked(d.id, v.who, k === "cblook"));
            }
            return true;
        }
        if (k === "cbxfer") {
            const who = (f["xn"] ?? "").trim(), p = this.places(), t = this.at(v.day, f["xb"]), n = cbInt(f["xp"]), b = cbInt(f["xg"]), c = v.minor(f["xc"] ?? ""), from = v.sel("xf", p), to = v.sel("xt", this.turned(p));
            if (!who)
                return bad("name");
            if (Number.isNaN(t) || t < v.now)
                return bad("time");
            if (!(n > 0) || Number.isNaN(b) || !c)
                return bad("not_whole");
            if (!this.way(from, to) || from === to)
                return bad("no_way");
            const r = this.T.book({ guest: who, from, to, at: t, price: c, people: n, bags: b, flight: (f["xl"] ?? "").trim() || null });
            if (this.say(r, "bo_ok_booked")) {
                const y = this.T.trips.get(r.id);
                this.told = [this.t("cb_code", { sign: this.T.sign(y.id, who), car: y.car })];
                clear("xn", "xb", "xp", "xg", "xl", "xc");
            }
            return true;
        }
        if (k === "cbflight") {
            const t = this.T.trips.get(v.sel("xm", [...this.T.trips.values()].filter((y) => y.state === "planned").sort((a, b) => a.at - b.at).map((y) => y.id))), at = this.at(f["xd"], f["xh"]);
            if (!t)
                return bad("state");
            if (Number.isNaN(at))
                return bad("time");
            const r = this.T.flight(t.id, at, v.sel("xa", this.places()), (a, b) => { const w = this.way(a, b); return w ? Math.round((t.price * w.m) / Math.max(1, this.way(t.from, t.to).m)) : 0; });
            if (this.say(r)) {
                this.told = [t.asks ? this.t("cb_ask_guest", { who: t.guest, amount: this.money(r.more) }) : this.t("cb_follows", { who: t.guest, car: t.car, time: v.when(at) })];
                clear("xh");
            }
            return true;
        }
        if (k === "cbsnow") {
            const o = this.at(f["xs"], f["xo"]), w = v.minor(f["xw"] ?? "");
            if (!v.manages())
                return bad("not_allowed");
            if (Number.isNaN(o) || o <= v.now)
                return bad("time");
            if (w === null)
                return bad("not_whole");
            this.snow = this.T.snow(o, w).map((y) => { const t = this.T.trips.get(y.id); return y.rule === "planned" ? this.t("cb_follows", { who: t.guest, car: t.car, time: v.when(y.at) }) : this.t("cb_snow_back", { who: t.guest, a: this.money(y.driver_gets), b: this.money(y.guest_back) }); });
            v.said({ ok: true });
            return true;
        }
        if (k === "cbboard") {
            const at = Number(v.sel("sk1", [...new Set(this.kids.map((y) => y.stop))].sort((a, b) => a - b).map(String))), due = this.kids.filter((y) => y.stop === at).map((y) => y.who), r = this.W.board(this.run(), at, this.kids, [...this.seen].filter((s) => due.includes(s)));
            this.seen.clear();
            if (r.missing.length) {
                v.note = { ok: false, text: this.t("cb_missing", { list: r.missing.join(", ") }), how: this.t("cb_missing_how") };
            }
            else
                v.said({ ok: true });
            return true;
        }
        if (k === "cbhand") {
            const c = v.sel("sk2", this.W.still(this.run())), a = (f["sk3"] ?? "").trim();
            if (!a)
                return bad("name");
            if (this.say(this.W.hand(this.run(), c, a, this.kids)))
                clear("sk3", "sk2");
            return true;
        }
        return false;
    }
    input(k, value) { if (!k.startsWith("cbgrid:"))
        return false; const [, g, ...r] = k.split(":"); this.grid(g).input(r.join(":"), value); return true; }
    /** A small sample day. */
    sample(d, z, by) {
        const C = this.C, u = this.v.unit(), at = (n) => this.t(`of_sample_customer_${n}`), now = this.v.now;
        for (const [a, b, km, m] of [["Nova Market", "Sola Hotel", 5, 11], ["Nova Market", "Kigo Station", 5, 12], ["Sola Hotel", "Lumo Hospital", 3, 7], ["Kigo Station", "Mira School", 2, 5], ["Sola Hotel", "Kigo Airport", 13, 26], ["Kigo Airport", "Mount Airport", 26, 40]])
            this.setWay(a, b, km * 1000, m * 60);
        for (const [name, plate, kind, p, seats] of [["Ama", "RAC 210 A", "taxi", "Kigo Station", 4], ["Jean", "RAC 214 C", "taxi", "Lumo Hospital", 4], ["Musa", "RAD 220 M", "moto", "Nova Market", 1], ["Lea", "RAC 230 W", "wheelchair", "Sola Hotel", 4]]) {
            const id = C.addDriver({ id: name.toLowerCase(), name, plate, kind, at: p, seats, needs: kind === "wheelchair" ? ["ramp"] : [], helmets: kind === "moto" ? 1 : 0 });
            for (const q of CABS.papers)
                C.paper(id, q, "ok");
            C.looked(id, by, true);
            C.face(id, true, z);
        }
        C.addDriver({ id: "eric", name: "Eric", plate: "RAC 240 N", at: "Mira School", seats: 4 });
        const ask = (who, from, to) => { const r = C.ask({ from, to, area: from }, { customer: who, key: C.next("k") }); this.cash.add(r.id); return r.id; };
        ask(at(1), "Nova Market", "Lumo Hospital");
        C.match();
        ask(at(2), "Sola Hotel", "Kigo Station");
        ask(at(3), "Mira School", "Nova Market");
        this.T.addCar({ id: "RAC 301 T", driver: "Grace", at: "Kigo Airport", seats: 4, bags: 4 });
        this.T.addCar({ id: "RAC 302 T", driver: "Paul", at: "Nova Market", seats: 7, bags: 8 });
        const day = (m) => Math.max(now, bkAt(d, m, z));
        this.T.book({ guest: at(1), from: "Kigo Airport", to: "Sola Hotel", at: day(855), price: 18 * u, people: 2, bags: 3, flight: "LK 412" });
        this.T.book({ guest: at(2), from: "Sola Hotel", to: "Kigo Airport", at: day(1020), price: 18 * u, people: 5, bags: 6 });
        this.kids = [{ who: "Aline", stop: 1, adults: ["Rose", "Paul"] }, { who: "Kofi", stop: 1, adults: ["Esi"] }, { who: "Lina", stop: 2, adults: ["Omar"] }];
    }
}
