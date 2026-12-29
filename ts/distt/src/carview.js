/** The rental desk in LynkBooking (section 8; blueprint 64.12.12; catalog/cars.v1.json): who comes and who returns today, handing out and taking back with a look at
 *  every side, the fleet with its prices, a theft and a recall, and the bills with fines, tolls and proof. Pages bk_cars, bk_fleet and bk_carbills, drawn inside
 *  BookView on ts/src/carlive.ts and ts/src/carcare.ts. Words cr_ and bo_ (web/office). */
import { bkAt, bkDate, bkDay } from "./booklive.js";
import { CarCare } from "./carcare.js";
import { LiveCars } from "./carlive.js";
import { CARS } from "./cars.generated.js";
import { DataGrid } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
export const CV_PAGES = ["bk_cars", "bk_fleet", "bk_carbills"];
const cvEsc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]), cvInt = (s) => (/^\d{1,9}$/.test((s ?? "").trim()) ? Number(s) : NaN);
const CV_KIND = { car: "ex_vh_car", van: "wh_k_van", truck: "ln_k_truck", motorbike: "ex_vh_motorbike", bicycle: "ex_vh_bicycle" }, CV_SIDE = { front: "cr_front", back: "cr_rear", left: "cr_left", right: "cr_right", inside: "cr_inside" }, CV_STATE = { ok: "cr_ready", stopped: "ag_state_stopped", stolen: "gd_stolen", sold: "ag_state_stopped" };
const CV_WHY = { full: "bo_why_full", not_whole: "bo_why_number", name: "bo_why_name", time: "bo_why_time", km: "cr_why_km", no_proof: "cr_why_proof", was_there: "cr_why_before", not_seen: "cr_why_proof", twice: "acl_why_twice", driver_check: "cr_why_licence", deposit: "cr_why_deposit", car_stopped: "bo_why_full", car_taken: "bo_why_full", too_young: "cr_why_young", no_licence: "cr_why_licence" };
const CV_USED = { km: "cr_u_km", fuel: "ex_cat_fuel", charge: "ex_cat_fuel", late: "of_case_late", damage: "ho_k_damage", cleaning: "cr_u_cleaning", toll: "dv_c_toll" };
export class CarPages {
    v;
    C;
    W;
    g = null;
    why = [];
    marks = new Set();
    found = null;
    told = [];
    constructor(v) {
        this.v = v;
        const u = v.unit();
        this.C = new LiveCars(v.line.people, v.line.now, { currency: v.cur(), tax_bp: 0, young_day: 5 * u, seat_day: 3 * u, seat_most: 15 * u, seasons: [], fuel_litre: Math.round(1.5 * u), charge_percent: Math.round(0.4 * u), clean_most: 80 * u, late_grace_min: CARS.grace_min, cancel_free_h: 24, late_fee_bp: 3000 });
        this.W = new CarCare(this.C);
    }
    t = (k, x) => this.v.t(k, x);
    money(n) { return this.v.money(n, this.v.cur()); }
    say(r, word = "acl_ok_kept") { if (r.ok)
        return this.v.said({ ok: true }, word); if (r.why === "not_allowed")
        return this.v.said({ ok: false, why: "not_allowed" }); this.v.note = { ok: false, text: this.t(CV_WHY[r.why ?? ""] ?? "sd_why_state") }; return false; }
    lines(l) { return `<ul class="rows">${l.map((x) => `<li><span><span><strong>${cvEsc(x.name)}</strong><br><span class="note">${cvEsc(x.note)}</span></span></span>${x.end.startsWith("<button") ? `<span class="acl-acts">${x.end}</span>` : `<span>${x.end}</span>`}</li>`).join("")}</ul>`; }
    branch() { if (!this.C.branches.size)
        this.C.branches.set("b", { id: "b", name: this.t("of_sample_business"), country: "", zone: this.v.zone(), open: 420, close: 1200, keybox: false }); return "b"; }
    kindOf(k, cls) { return `${this.t(CV_KIND[k])} · ${this.t("bo_k_class")} ${cls}`; }
    who(r) { return r.customer; }
    draw(page) {
        const top = this.v.top(page), v = this.v;
        if (!this.C.cars.size && page !== "bk_fleet")
            return `${top}<div class="of-empty"><p>${cvEsc(this.t("sd_none"))}</p><p class="note">${cvEsc(this.t("cr_first"))}</p>${v.sampleOn ? "" : v.acts(v.btn("sample", "so_load_sample", "primary"))}</div>`;
        return top + (page === "bk_fleet" ? this.fleetPage() : page === "bk_carbills" ? this.billsPage() : this.dayPage());
    }
    // ---- today: who comes, who returns
    ticks(w) { return `<div class="dp-ticks" role="group" aria-label="${cvEsc(this.t("cr_marks"))}">${CARS.sides.map((s) => `<label class="dp-tick"><input type="checkbox" data-act="of:bo:crmark:${w}-${s}"${this.marks.has(`${w}-${s}`) ? " checked" : ""}><span>${cvEsc(this.t(CV_SIDE[s]))}</span></label>`).join("")}</div>`; }
    dayPage() {
        const v = this.v, z = v.zone(), on = (t) => bkDate(t, z) === v.day, all = [...this.C.rentals.values()], go = all.filter((r) => r.state === "confirmed" && on(r.ask.from)).sort((a, b) => a.ask.from - b.ask.from), home = all.filter((r) => r.state === "out" && (on(r.due) || r.due < v.now)).sort((a, b) => a.due - b.due), name = (id) => { const c = this.C.cars.get(id ?? ""); return c ? `${c.name} · ${c.plate}` : "–"; }, row = (r, t) => ({ name: this.who(r), note: `${v.when(t)} · ${name(r.car ?? this.C.plan.get(r.id))}${r.state === "out" && t < v.now ? ` · ${this.t("of_case_late")}` : ""}`, end: "" });
        const days = `<div class="acl-form">${v.field("day", "of_col_date", v.day)}</div>${v.acts(v.btn("go", "bo_show", "primary"), v.btn("move:-1", "bo_before"), v.btn("move:0", "bo_today"), v.btn("move:1", "bo_after"))}`, told = this.told.length ? noticeHtml(this.t, { level: "info", text: this.told.join(" ") }) : "";
        const out = go.length ? v.section(this.t("cr_out"), `<div class="acl-form">${v.select("cr1", "of_customer", go.map((r) => [r.id, `${this.who(r)} · ${v.when(r.ask.from)}`]))}${v.num("ck", "cr_km", "42000")}${v.select("cf", "ex_cat_fuel", [8, 7, 6, 5, 4, 3, 2, 1].map((n) => [String(n), `${n}/8`]))}${v.select("cl", "cr_licence_seen", [["no", this.t("acl_no")], ["yes", this.t("acl_yes")]])}${v.select("cd", "cr_deposit_seen", [["no", this.t("acl_no")], ["yes", this.t("acl_yes")]])}</div><p>${cvEsc(this.t("cr_marks"))}</p>${this.ticks("o")}${v.acts(v.btn("crout", "cr_out", "primary"))}`, "cr_out_rule") : "";
        const back = home.length ? v.section(this.t("cr_in"), `<div class="acl-form">${v.select("cr2", "of_customer", home.map((r) => [r.id, `${this.who(r)} · ${name(r.car)}`]))}${v.num("cq", "cr_km", "42650")}${v.select("cg", "ex_cat_fuel", [8, 7, 6, 5, 4, 3, 2, 1, 0].map((n) => [String(n), `${n}/8`]))}</div><p>${cvEsc(this.t("cr_marks"))}</p>${this.ticks("i")}${v.acts(v.btn("crin", "cr_in", "primary"), v.btn("crlate", "cr_two_later"))}`, "cr_in_rule") : "";
        const fleet = [...this.C.cars.values()].filter((c) => c.state === "ok"), classes = [...new Set(fleet.map((c) => `${c.kind}|${c.cls}`))], book = v.section(this.t("bo_new"), `<div class="acl-form">${v.field("cn", "of_customer", this.t("of_sample_customer_1"))}${v.select("cc", "acl_col_journal_kind", classes.map((c) => [c, this.kindOf(c.split("|")[0], Number(c.split("|")[1]))]))}${v.num("ca", "cr_age", "34")}${v.num("cx", "ln_days", "3")}</div>${v.acts(v.btn("crbook", "ln_sell_cash", "primary"))}`);
        return `${days}${told}<h2>${cvEsc(`${this.t("cr_comes")}: ${go.length}`)}</h2>${go.length ? this.lines(go.map((r) => row(r, r.ask.from))) : v.none()}${out}<h2>${cvEsc(`${this.t("cr_returns")}: ${home.length}`)}</h2>${home.length ? this.lines(home.map((r) => row(r, r.due))) : v.none()}${back}${book}`;
    }
    // ---- the fleet, its prices, a theft and a recall
    grid() { return (this.g ??= new DataGrid("cr", [{ key: "name", label: "crl_f_name", kind: "text", example: "Kite 4" }, { key: "plate", label: "cr_plate", kind: "text", example: "RAC 204 C" }, { key: "cls", label: "bo_k_class", kind: "amount", eg: "1" }, { key: "day", label: "cr_price_day", kind: "amount", eg: "30" }], 2)); }
    fleetPage() {
        const v = this.v, cars = [...this.C.cars.values()], use = (c) => { const r = [...this.C.rentals.values()].find((x) => x.state === "out" && x.car === c.id); return r ? this.who(r) : this.t(CV_STATE[c.state]); }, list = cars.length ? this.lines(cars.map((c) => ({ name: `${c.name} · ${c.plate}`, note: `${this.kindOf(c.kind, c.cls)}${c.fitted.has("hand_controls") ? ` · ${this.t("cr_hands")}` : ""}`, end: cvEsc(`${use(c)} · ${this.money(this.C.rates.get(`${c.kind}|${c.cls}`)?.day ?? 0)}`) }))) : v.none();
        const add = v.section(this.t("ln_add_vehicle"), `<div class="acl-form">${v.select("ct", "acl_col_journal_kind", Object.keys(CV_KIND).map((k) => [k, this.t(CV_KIND[k])]))}</div>${this.grid().html(this.t, cvEsc, "of:bo:crgrid", this.why)}${v.acts(v.btn("cradd", "ln_add_vehicle", "primary"), v.sampleOn || cars.length ? "" : v.btn("sample", "so_load_sample"))}`, "cr_add_rule");
        const models = [...new Set(cars.map((c) => c.model).filter(Boolean))], ok = cars.filter((c) => c.state === "ok"), recall = models.length ? v.section(this.t("cr_recall"), `<div class="acl-form">${v.select("cm", "fc_col_model", models.map((m) => [m, m]))}</div>${v.acts(v.btn("crrecall", "cr_recall_do"))}`, "cr_recall_rule") : "", stolen = ok.length ? v.section(this.t("cr_stolen"), `<div class="acl-form">${v.select("cs", "bo_u_vehicle", ok.map((c) => [c.id, `${c.name} · ${c.plate}`]))}${v.field("cz", "cr_police_no", "P-4471")}</div>${v.acts(v.btn("crstolen", "cr_stolen_do"))}`, "cr_stolen_rule") : "", again = cars.some((c) => c.state === "stopped") ? v.acts(v.btn("crback", "cr_safe_again")) : "";
        return `${this.told.length ? noticeHtml(this.t, { level: "warning", text: this.told.join(" ") }) : ""}${list}${again}${add}${recall}${stolen}`;
    }
    // ---- bills, damage, fines and tolls
    billsPage() {
        const v = this.v, all = [...this.C.rentals.values()].filter((r) => ["out", "back"].includes(r.state)), id = v.sel("cb", all.map((r) => r.id)), r = this.C.rentals.get(id), cars = [...this.C.cars.values()];
        if (!r)
            return v.none();
        const b = this.C.bill(id), li = (a, n, strong = false) => { const s = (x) => (strong ? `<strong>${cvEsc(x)}</strong>` : cvEsc(x)); return `<li><span>${s(a)}</span><span>${s(n)}</span></li>`; };
        const bill = `<h2>${cvEsc(`${this.who(r)} · ${this.C.cars.get(r.car).name}`)}</h2><ul class="rows">${li(this.t("cr_first_price"), this.money(b.first))}${b.used.map((u) => li(`${this.t(CV_USED[u.what] ?? "bu_f_bill")}${u.what === "toll" ? ` · ${u.proof}` : ""}`, this.money(u.amount))).join("")}${li(this.t("of_filter_to_pay"), this.money(Math.max(0, b.open)), true)}</ul>${b.open > 0 ? v.acts(v.btn("crcash", "bo_got_cash", "primary")) : ""}`;
        const marks = r.in ? v.section(this.t("ho_k_damage"), `<div class="acl-form">${v.select("cv", "cr_side", CARS.sides.map((s) => [s, this.t(CV_SIDE[s])]))}${v.field("cw", "acl_e_expense", "120")}</div>${v.acts(v.btn("crdamage", "ho_add_to_bill", "primary"), v.btn("crclean", "cr_charge_clean"))}`, "cr_damage_rule") : "";
        const pick = cars.map((c) => [c.id, `${c.name} · ${c.plate}`]), fine = v.section(this.t("cr_fine"), `<div class="acl-form">${v.select("cy", "bo_u_vehicle", pick)}${v.field("cj", "of_col_date", v.day)}${v.field("co", "dr_f_time", "14:20")}</div>${v.acts(v.btn("crfine", "cr_who", "primary"))}${this.found ? `<p>${cvEsc(this.found)}</p>` : ""}`, "cr_fine_rule"), toll = v.section(this.t("cr_toll"), `<div class="acl-form">${v.select("cu", "bo_u_vehicle", pick)}${v.field("ce", "of_col_date", v.day)}${v.field("ch", "dr_f_time", "14:20")}${v.field("ci", "of_col_amount", "2.50")}${v.field("cp", "of_doc_receipt", "T-9981")}</div>${v.acts(v.btn("crtoll", "cr_toll", "primary"))}`, "cr_toll_rule");
        return `<div class="acl-form">${v.select("cb", "of_customer", all.map((x) => [x.id, `${this.who(x)} · ${v.when(x.out.at)}`]))}</div>${bill}${marks}${fine}${toll}`;
    }
    // ---- steps
    meter(km, fuel, w = "o") { const at = this.v.now; return { km, fuel, photos: [...CARS.sides, "inside"].map((side, i) => ({ side, at, by: this.v.who, digest: `${side}-${i}-${at}`, marks: this.marks.has(`${w}-${side}`) ? ["mark"] : [] })) }; }
    at(day, time) { const m = /^(\d{1,2}):(\d\d)$/.exec((time ?? "").trim()), d = (day ?? "").trim() || this.v.day; return m && Number(m[1]) < 24 && Number(m[2]) < 60 && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) ? bkAt(d, Number(m[1]) * 60 + Number(m[2]), this.v.zone()) : NaN; }
    act(k, x) {
        const v = this.v, C = this.C, f = v.f, bad = (why) => { this.say({ ok: false, why }); return true; }, clear = (...l) => { for (const y of l)
            delete f[y]; };
        if (k === "crgrid") {
            this.grid().act(x.join(":"));
            return true;
        }
        if (k === "crmark") {
            const s = x[0];
            if (this.marks.has(s))
                this.marks.delete(s);
            else
                this.marks.add(s);
            v.note = null;
            return true;
        }
        if (!k.startsWith("cr"))
            return false;
        this.told = [];
        if (k === "cradd") {
            const rows = this.grid().filled(), kind = v.sel("ct", Object.keys(CV_KIND)), left = [], why = [];
            if (!rows.length)
                return bad("name");
            if (!v.manages())
                return bad("not_allowed");
            let n = 0;
            for (const r of rows) {
                const cls = cvInt(r["cls"]), day = v.minor(r["day"] ?? ""), name = (r["name"] ?? "").trim(), plate = (r["plate"] ?? "").trim(), had = C.rates.get(`${kind}|${cls}`), w = !name || !plate ? "bo_why_name" : Number.isNaN(cls) || cls < 1 || cls > 9 || (day === null && !had) || (day !== null && day < 1) ? "bo_why_number" : [...C.cars.values()].some((c) => c.plate === plate) ? "acl_why_twice" : null;
                if (w) {
                    left.push(r);
                    why.push(w);
                    continue;
                }
                if (day !== null)
                    C.setRate(kind, cls, this.rate(day), v.who);
                C.addCar({ branch: this.branch(), kind, cls, name, plate, model: name.replace(/\s*\d+$/, "") }, v.who);
                n++;
            }
            this.g = null;
            if (left.length) {
                this.grid().rows = left;
                this.why = why;
            }
            else
                this.why = [];
            if (n)
                v.said({ ok: true });
            else
                v.note = null;
            return true;
        }
        if (k === "crbook") {
            const [kind, cls] = v.sel("cc", [...new Set([...C.cars.values()].filter((c) => c.state === "ok").map((c) => `${c.kind}|${c.cls}`))]).split("|"), age = cvInt(f["ca"]), days = cvInt(f["cx"]), name = (f["cn"] ?? "").trim();
            if (!name)
                return bad("name");
            if (Number.isNaN(age) || Number.isNaN(days) || days < 1)
                return bad("not_whole");
            const from = Math.max(v.now, bkAt(v.day, 600, v.zone())), h = C.hold({ cls: Number(cls), kind: kind, out: this.branch(), back: this.branch(), from, to: from + days * 86400, drivers: [{ who: name, age, licence: { kinds: ["A", "B", "C"], ends: "9999-12-31", abroad: false }, checked: null }] }, { customer: name, key: C.next("k"), source: "front_desk" });
            if (!h.ok)
                return bad(h.why);
            C.paid(h.id, h.total, C.next("cash"));
            v.said({ ok: true }, "bo_ok_booked");
            clear("cn", "ca", "cx");
            return true;
        }
        if (k === "crout" || k === "crin" || k === "crlate") {
            const out = k === "crout", l = [...C.rentals.values()].filter((r) => (out ? r.state === "confirmed" && bkDate(r.ask.from, v.zone()) === v.day : r.state === "out" && (bkDate(r.due, v.zone()) === v.day || r.due < v.now))).sort((a, b) => (out ? a.ask.from - b.ask.from : a.due - b.due)), r = C.rentals.get(v.sel(out ? "cr1" : "cr2", l.map((y) => y.id)));
            if (!r)
                return bad("state");
            if (k === "crlate") {
                const m = this.W.late(r.id, Math.max(v.now, r.due) + 7200);
                if (!this.say(m))
                    return true;
                this.told = [...m.moved.map((y) => this.t("cr_moved", { who: this.who(C.rentals.get(y.rental)), car: C.cars.get(y.to).name })), ...m.without.map((y) => this.t("cr_without", { who: this.who(C.rentals.get(y)) }))];
                return true;
            }
            const km = cvInt(f[out ? "ck" : "cq"]);
            if (Number.isNaN(km))
                return bad("not_whole");
            if (out) {
                if (v.sel("cl", ["no", "yes"]) === "yes")
                    for (const d of r.ask.drivers)
                        d.checked ??= v.now;
                if (r.quote.rate.deposit && v.sel("cd", ["no", "yes"]) === "yes" && !r.deposits.length)
                    C.deposit(r.id, r.quote.rate.deposit, C.next("dep"));
                if (this.say(C.out(r.id, this.meter(km, Number(v.sel("cf", ["8", "7", "6", "5", "4", "3", "2", "1"]))), v.who))) {
                    clear("ck", "cf", "cl", "cd");
                    this.marks.clear();
                }
            }
            else if (this.say(C.back(r.id, this.meter(km, Number(v.sel("cg", ["8", "7", "6", "5", "4", "3", "2", "1", "0"])), "i"), v.who))) {
                clear("cq", "cg");
                this.marks.clear();
                f["cb"] = r.id;
            }
            return true;
        }
        if (k === "crrecall") {
            if (!v.manages())
                return bad("not_allowed");
            const m = v.sel("cm", [...new Set([...C.cars.values()].map((c) => c.model).filter(Boolean))]), r = this.W.recall(m, null, (c) => c.id, v.who);
            v.said({ ok: true });
            this.told = [...r.tell.map((y) => (y.swap ? this.t("cr_tell_swap", { who: y.customer, car: C.cars.get(y.swap).name }) : this.t("cr_without", { who: y.customer })))];
            return true;
        }
        if (k === "crback") {
            if (!v.manages())
                return bad("not_allowed");
            for (const c of C.cars.values())
                if (c.state === "stopped")
                    c.state = "ok";
            C.again(this.branch());
            v.said({ ok: true });
            return true;
        }
        if (k === "crstolen") {
            const ref = (f["cz"] ?? "").trim();
            if (!ref)
                return bad("no_proof");
            const r = this.W.stolen(v.sel("cs", [...C.cars.values()].filter((c) => c.state === "ok").map((c) => c.id)), v.who);
            if (!this.say(r))
                return true;
            this.W.stolenStep(r.id, "police", ref);
            C.again(this.branch());
            clear("cz", "cs");
            return true;
        }
        const r = C.rentals.get(v.sel("cb", [...C.rentals.values()].filter((y) => ["out", "back"].includes(y.state)).map((y) => y.id)));
        if (k === "crcash" && r) {
            C.paid(r.id, Math.max(0, C.bill(r.id).open), C.next("cash"));
            v.said({ ok: true });
            return true;
        }
        if (k === "crdamage" && r) {
            const n = v.minor(f["cw"] ?? "");
            if (!n || n < 1)
                return bad("not_whole");
            if (this.say(this.W.damage(r.id, v.sel("cv", CARS.sides), "mark", n)))
                clear("cw");
            return true;
        }
        if (k === "crclean" && r) {
            const n = v.minor(f["cw"] ?? "");
            if (!n || n < 1)
                return bad("not_whole");
            const p = r.in.photos.filter((y) => y.marks.length && y.side === "inside");
            if (this.say(this.W.cleaning(r.id, n, p)))
                clear("cw");
            return true;
        }
        if (k === "crfine") {
            const t = this.at(f["cj"], f["co"]);
            if (Number.isNaN(t))
                return bad("time");
            const d = this.W.driverAt(v.sel("cy", [...C.cars.keys()]), t);
            this.found = d ? this.t("cr_drove", { who: d.who, from: v.when(d.proof.out), to: d.proof.back ? v.when(d.proof.back) : "–" }) : this.t("cr_nobody");
            v.note = null;
            return true;
        }
        if (k === "crtoll") {
            const t = this.at(f["ce"], f["ch"]), n = v.minor(f["ci"] ?? ""), ref = (f["cp"] ?? "").trim(), c = C.cars.get(v.sel("cu", [...C.cars.keys()]));
            if (Number.isNaN(t))
                return bad("time");
            if (!n || n < 1)
                return bad("not_whole");
            if (!ref)
                return bad("no_proof");
            const o = this.W.toll([{ ref, country: "", plate: c.plate, at: t, amount: n, receipt: ref }]);
            if (o.again)
                return bad("twice");
            if (o.nobody.length) {
                v.note = { ok: false, text: this.t("cr_nobody") };
                return true;
            }
            v.said({ ok: true });
            clear("ci", "cp", "ch");
            return true;
        }
        return false;
    }
    input(k, value) { if (!k.startsWith("crgrid:"))
        return false; this.grid().input(k.slice(7), value); return true; }
    rate(day) { return { hour: Math.ceil(day / 5), day, week: day * 6, km_day: 200, km_extra: Math.round(0.2 * this.v.unit()), deposit: day * 5, excess: day * 15 }; }
    /** A small sample fleet with a day on it. */
    sample(d, z, by) {
        const C = this.C, u = this.v.unit(), b = this.branch(), at = (n) => this.t(`of_sample_customer_${n}`);
        [30, 42].forEach((p, i) => C.setRate("car", i + 1, this.rate(p * u), by));
        C.setRate("van", 1, this.rate(55 * u), by);
        for (const [kind, cls, name, n] of [["car", 1, "Kite", 3], ["car", 2, "Lark", 2], ["van", 1, "Mule", 1]])
            for (let i = 1; i <= n; i++)
                C.addCar({ id: `${name}-${i}`, name: `${name} ${i}`, plate: `RAC ${100 + cls * 10 + i} ${name[0]}`, kind, cls, branch: b, model: name, fitted: new Map(name === "Lark" && i === 1 ? [["hand_controls", "2026-01-01"]] : []) }, by);
        const day = (n, m) => bkAt(bkDay(d, n), m, z), rent = (who, cls, from, to) => { const h = C.hold({ cls, out: b, back: b, from, to, drivers: [{ who, age: 34, licence: { kinds: ["B"], ends: "2035-01-01", abroad: false }, checked: this.v.now }] }, { customer: who, key: C.next("k"), source: "own_link" }); C.paid(h.id, h.total, C.next("p")); C.deposit(h.id, C.rentals.get(h.id).quote.rate.deposit, C.next("d")); return h.id; }, now = this.v.now;
        const one = rent(at(1), 1, now, day(0, 660)), two = rent(at(2), 2, now, day(2, 600));
        for (const [i, k] of [[one, 41200], [two, 18900]])
            C.out(i, this.meter(k, 8), by);
        rent(at(3), 1, day(0, 840), day(3, 840));
        rent(at(1), 1, day(0, 960), day(1, 960));
    }
}
