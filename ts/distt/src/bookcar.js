import { bkAt, bkDate, bkDay, bkMinute, bkShare } from "./booklive.js";
import { CarCare } from "./carcare.js";
import { LiveCars } from "./carlive.js";
import { CARS } from "./cars.generated.js";
import { noticeHtml } from "./errorbox.js";
const CP_KIND = { car: "ex_vh_car", van: "wh_k_van", truck: "ln_k_truck", motorbike: "ex_vh_motorbike", bicycle: "ex_vh_bicycle" }, CP_USED = { km: "bc_c_u_km", fuel: "ex_cat_fuel", charge: "ex_cat_fuel", late: "of_case_late", damage: "ho_k_damage", cleaning: "bc_c_u_cleaning", toll: "dv_c_toll" }, CP_LINE = { one_way: "bc_p_one_way", young: "bc_c_l_young", child_seat: "bc_c_l_seat" };
const CP_WHY = { too_young: "bc_c_w_age", licence_ends: "bc_c_w_licence", not_fitted: "bc_c_w_fitted", full: "bo_why_full", time: "bo_why_time", past: "bo_why_past", choose: "bo_why_full", way_home: "bc_p_no_way", too_late: "bc_p_too_late", state: "bo_why_full" }, CP_STEP = { help: "bc_c_a_help", safe: "bc_c_a_safe", report: "bc_c_a_photos", replacement: "bc_c_a_give", insurer: "bc_c_a_done" };
export const cpStart = () => ({ at: "search", kind: "car", day: "", hour: 9, until: "", end: 9, back: "city", age: 30, ends: "later", seats: 0, hands: false, second: false, cls: 0, rental: "", open: "", lands: 0, more_age: 30, told: "", told_at: 0, plus: 1, other: "", why: "" });
export class CarPart {
    h;
    S = cpStart();
    C;
    W;
    n = 0;
    constructor(h) {
        this.h = h;
        const u = h.unit();
        this.C = new LiveCars([{ id: h.by, role: "owner" }], h.now, { currency: h.currency(), tax_bp: 1800, young_day: 5 * u, seat_day: 3 * u, seat_most: 15 * u, seasons: [], fuel_litre: Math.round(1.5 * u), charge_percent: Math.round(0.4 * u), clean_most: 80 * u, late_grace_min: CARS.grace_min, cancel_free_h: 24, late_fee_bp: 3000 });
        this.W = new CarCare(this.C);
    }
    get k() { return this.h.look(); }
    t = (w, v) => this.k.t(w, v);
    // ---- small parts
    btn(act, word, kind = "secondary", net = true) { const e = this.k.esc, off = net && !this.h.online(); return `<button type="button" class="${kind}" data-act="cp:${e(act)}"${off ? ` disabled data-why="${e(this.t("bc_offline"))}"` : net ? " data-wait" : ""}>${e(word)}</button>`; }
    head(word) { const e = this.k.esc; return `<div class="bc-head"><button type="button" class="bc-back" data-act="cp:back" aria-label="${e(this.t("back"))}">${this.k.icon("ui-arrow-left")}</button><h1>${e(word)}</h1></div>`; }
    pick(id, label, value, list, order = "time_size") { const e = this.k.esc; return `<label class="bc-f" for="cp${id}"><span>${e(label)}</span><select id="cp${id}" data-in="cp:${id}" data-order="fixed" data-why="${order}">${list.map(([v, w]) => `<option value="${e(v)}"${v === value ? " selected" : ""}>${e(w)}</option>`).join("")}</select></label>`; }
    money(n) { return this.k.money(n, this.h.currency()); }
    clock(s) { return new Intl.DateTimeFormat(this.k.locale, { hour: "2-digit", minute: "2-digit", timeZone: this.h.zone() }).format(s * 1000); }
    date(d) { return new Intl.DateTimeFormat(this.k.locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)); }
    month(m) { return new Intl.DateTimeFormat(this.k.locale, { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`)); }
    when(s) { return `${this.date(bkDate(s, this.h.zone()))}, ${this.clock(s)}`; }
    name(kind, cls) { const w = this.t(CP_KIND[kind]); const c = [...this.C.cars.values()].find((x) => x.kind === kind && x.cls === cls); return kind === "car" && c ? `${w} · ${this.t("bc_c_like", { car: c.model })}` : w; }
    say() { return this.S.why ? noticeHtml(this.t, { level: "warning", text: this.t(CP_WHY[this.S.why] ?? "bo_why_full") }) : ""; }
    // ---- what is free
    fill() { const S = this.S, today = bkDate(this.h.now(), this.h.zone()), late = bkMinute(this.h.now(), this.h.zone()) >= S.hour * 60; if (!S.day || S.day < today || (S.day === today && late))
        S.day = bkDay(today, late ? 1 : 0); if (!S.until || S.until < S.day)
        S.until = bkDay(S.day, S.kind === "bicycle" ? 0 : 2); if (S.until === S.day && S.end <= S.hour)
        S.end = Math.min(19, S.hour + 3); if (S.until === S.day && S.end <= S.hour)
        S.until = bkDay(S.day, 1); }
    ask(cls) {
        const S = this.S, z = this.h.zone(), last = (m) => (m === "later" ? "9999-12-31" : bkDay(`${m}-01`, new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)), 0)).getUTCDate() - 1)), me = { who: this.h.me, age: S.age, licence: CARS.kinds[S.kind].licence ? { kinds: ["A", "B", "C"], ends: last(S.ends), abroad: true } : null, checked: null };
        return { cls, kind: S.kind, out: "city", back: this.back(), ...(this.abroad(this.back()) ? { countries: [this.h.country(), this.abroad(this.back())] } : {}), from: bkAt(S.day, S.hour * 60, z), to: bkAt(S.until, S.end * 60, z), drivers: [me, ...(S.second ? [{ ...me, who: `${this.h.me}-2`, age: 40, licence: me.licence ? { ...me.licence, ends: "9999-12-31" } : null }] : [])], ...(S.seats && S.kind === "car" ? { seats: S.seats } : {}), ...(S.hands && S.kind === "car" ? { needs: ["hand_controls"] } : {}) };
    }
    /** Only a car is given back somewhere else, and never a branch that is not there any more. */
    back() { return this.S.kind === "car" && this.C.branches.has(this.S.back) ? this.S.back : "city"; }
    abroad(branch) { const c = this.C.branches.get(branch).country; return c === this.C.branches.get("city").country ? null : c; }
    /** What it costs to give it back somewhere else: the way home, more over a border. */
    wayFee(a) { return a.back === a.out ? 0 : (this.abroad(a.back) ? 80 : 25) * this.h.unit(); }
    quote(a) { const q = this.C.quote(a), fee = this.wayFee(a); if (typeof q === "string" || !fee)
        return q; const tax = bkShare(fee, q.rules.tax_bp); return { ...q, lines: [...q.lines, { what: "one_way", n: 1, amount: fee }], tax: q.tax + tax, total: q.total + fee + tax }; }
    country(c) { try {
        return new Intl.DisplayNames([this.k.locale], { type: "region" }).of(c) ?? c;
    }
    catch {
        return c;
    } }
    /** Each class with its whole price, and why one cannot be had. */
    found() {
        const fleet = [...this.C.cars.values()].filter((c) => c.kind === this.S.kind), out = [];
        this.fill();
        for (const cls of [...new Set(fleet.map((c) => c.cls))].sort((a, b) => a - b)) {
            const a = this.ask(cls), q = this.quote(a);
            if (typeof q === "string")
                continue;
            const bad = this.C.problems(a)[0] ?? null;
            out.push({ cls, total: q.total, why: bad ?? (this.C.free(a) ? null : a.needs ? "not_fitted" : "full") });
        }
        return out;
    }
    search() {
        this.fill();
        const S = this.S, { esc, num } = this.k, today = bkDate(this.h.now(), this.h.zone()), days = (from, n) => Array.from({ length: n }, (_, i) => [bkDay(from, i), this.date(bkDay(from, i))]), hours = Array.from({ length: 13 }, (_, i) => [String(i + 7), this.clock(bkAt(S.day, (i + 7) * 60, this.h.zone()))]), kinds = Object.keys(CP_KIND).filter((k) => [...this.C.cars.values()].some((c) => c.kind === k)), rows = this.found(), y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)), months = Array.from({ length: 12 }, (_, i) => { const s = new Date(Date.UTC(y, m - 1 + i, 1)).toISOString().slice(0, 7); return [s, this.month(s)]; });
        const form = `<div class="bc-form"><div class="bc-grid">${this.pick("kind", this.t("acl_col_journal_kind"), S.kind, kinds.map((k) => [k, this.t(CP_KIND[k])]), "most_used")}${this.pick("age", this.t("bc_c_age"), String(S.age), [...Array.from({ length: 10 }, (_, i) => [String(i + 16), num(i + 16)]), ["30", this.t("bc_c_age_from", { n: num(CARS.young_under + 1) })]])}${this.pick("day", this.t("bc_day"), S.day, days(today, 90))}${this.pick("hour", this.t("bc_c_at"), String(S.hour), hours)}${this.pick("until", this.t("gl_f_until"), S.until, days(S.day, 60))}${this.pick("end", this.t("bc_c_back_at"), String(S.end), hours)}${S.kind === "car" && this.C.branches.size > 1 ? this.pick("back", this.t("bc_p_place"), S.back, [...this.C.branches.values()].map((b) => [b.id, this.abroad(b.id) ? `${b.name} (${this.country(b.country)})` : b.name]), "most_used") : ""}${CARS.kinds[S.kind].licence ? this.pick("ends", this.t("bc_c_licence"), S.ends, [["later", this.t("bc_c_licence_later")], ...months]) : ""}${S.kind === "car" ? this.pick("seats", this.t("bc_c_l_seat"), String(S.seats), [0, 1, 2, 3].map((n) => [String(n), num(n)])) : ""}</div>${S.kind === "car" ? `<div class="bc-needs">${this.tick("hands", S.hands, "bc_c_hands")}${this.tick("second", S.second, "bc_c_second")}</div>` : ""}</div>`;
        const list = rows.some((r) => !r.why) ? `<ul class="bc-list" data-order="fixed" data-why="time_size">${rows.map((r) => `<li class="bc-row"><button type="button" class="bc-open" data-act="cp:offer:${r.cls}"${r.why ? ` disabled data-why="${esc(this.t(CP_WHY[r.why] ?? "bo_why_full"))}"` : ""}><span class="bc-ic">${this.k.icon("ui-roundabout")}</span><span class="bc-txt"><strong>${esc(this.name(S.kind, r.cls))}</strong><span class="bc-sub">${esc(this.t(r.why ? CP_WHY[r.why] ?? "bo_why_full" : "bc_c_all_in"))}</span></span><span class="bc-price"><strong>${esc(this.money(r.total))}</strong></span></button></li>`).join("")}</ul>` : noticeHtml(this.t, { level: "info", text: this.t(rows[0]?.why ? CP_WHY[rows[0].why] ?? "bc_none" : "bc_none"), how: this.t("bc_none_how") });
        return `${this.head(this.t("bc_s_car"))}${form}${list}`;
    }
    tick(id, on, word) { const e = this.k.esc; return `<label><input type="checkbox" data-in="cp:${id}"${on ? " checked" : ""}><span>${e(this.t(word))}</span></label>`; }
    // ---- one offer: the whole price, and what could be added later
    offer() {
        const S = this.S, a = this.ask(S.cls), q = this.quote(a);
        if (typeof q === "string") {
            S.at = "search";
            return this.search();
        }
        const { esc, num } = this.k, r = q.rate, R = q.rules, over = this.abroad(a.back), until = a.from - R.cancel_free_h * 3600, li = (w, b) => `<div><dt>${esc(w)}</dt><dd>${esc(b)}</dd></div>`, facts = [this.t("bc_c_r_km", { n: num(q.km ?? 0), amount: this.money(r.km_extra) }), ...(S.kind === "bicycle" ? [] : [this.t("bc_c_r_fuel", { amount: this.money(R.fuel_litre) })]), this.t("bc_c_r_late", { n: num(R.late_grace_min), amount: this.money(r.hour), most: this.money(r.day) }), this.t("bc_c_r_damage", { amount: this.money(r.excess) }), this.t("bc_c_r_clean", { amount: this.money(R.clean_most) }), ...(CARS.kinds[S.kind].helmet ? [this.t("bc_c_r_helmet")] : [])];
        return `${this.head(this.name(S.kind, S.cls))}<p class="bc-big">${esc(`${this.when(a.from)} – ${this.when(a.to)}`)}</p>${a.back === a.out ? "" : `<p class="bc-sub">${esc(this.t("bc_p_place"))}: <strong data-names="off">${esc(this.C.branches.get(a.back).name)}</strong></p>`}${over ? `<p class="bc-sub">${esc(this.t("bc_p_border", { country: this.country(over) }))}</p>` : ""}<div class="bc-buy"><dl class="bc-sums">${q.lines.map((l) => li(l.what === "days" ? `${this.t("ln_days")}: ${num(l.n)}` : l.what === "hours" ? `${this.t("co_unit_hours")} (${num(l.n)})` : `${this.t(CP_LINE[l.what])}${l.what === "child_seat" ? ` (${num(l.n)})` : ""}`, this.money(l.amount))).join("")}${q.tax ? li(this.t("of_page_acc_tax"), this.money(q.tax)) : ""}<div class="bc-total"><dt>${esc(this.t("bc_full_price"))}</dt><dd>${esc(this.money(q.total))}</dd></div></dl><p class="bc-sub">${esc(until < this.h.now() ? this.t("bc_l_fee", { fee: this.money(Math.floor((q.total * R.late_fee_bp + 5000) / 10000)) }) : this.t("bo_free_until", { time: this.when(until) }))}</p>${r.deposit ? `<p class="bc-sub">${esc(this.t("bc_c_deposit", { amount: this.money(r.deposit) }))}</p>` : ""}${this.say()}<div class="bc-acts">${this.btn("pay", this.t("bc_pay_now"), "primary")}</div></div><h2 class="bc-g">${esc(this.t("bc_c_rules"))}</h2><ul class="bc-has">${facts.map((f) => `<li>${this.k.icon("ui-check")}<span>${esc(f)}</span></li>`).join("")}</ul>`;
    }
    // ---- the rental
    mineOne() { const r = this.C.rentals.get(this.S.rental); return r && r.customer === this.h.me ? r : null; }
    car(r) { const c = r.car ? this.C.cars.get(r.car) : null; return c ? `${c.name} · ${c.plate}` : ""; }
    rental() {
        const S = this.S, r = this.mineOne();
        if (!r) {
            S.at = "search";
            return this.search();
        }
        const { esc, num } = this.k, a = r.ask, b = this.C.bill(r.id), k = a.kind ?? "car", title = this.name(k, a.cls), dep = r.deposits.at(-1);
        if (r.state === "held")
            return `${this.head(title)}${noticeHtml(this.t, { level: "info", text: this.t("bc_held", { n: num(Math.max(1, Math.ceil((r.until - this.h.now()) / 60))) }) })}<p class="bc-big">${esc(this.when(a.from))}</p><div class="bc-acts">${this.btn("rest", this.t("bc_pay_now"), "primary")}</div>`;
        const word = { confirmed: "bo_s_confirmed", out: "bc_c_s_out", back: "bc_c_s_back", cancelled: "bo_s_cancelled", held: "bo_to_pay" }[r.state], top = `<article class="bc-tkt"><header><strong>${esc(title)}</strong><span class="bc-chip bc-${r.state === "out" ? "checked_in" : r.state === "cancelled" ? "cancelled" : "confirmed"}">${esc(this.t(word))}</span></header><p class="bc-big">${esc(r.state === "out" ? this.t("bc_c_due", { time: this.when(r.due) }) : `${this.when(a.from)} – ${this.when(a.to)}`)}</p>${this.car(r) ? `<p class="bc-sub" data-names="off">${esc(this.car(r))}</p>` : ""}${a.back === a.out ? "" : `<p class="bc-sub">${esc(this.t("bc_p_place"))}: <strong data-names="off">${esc(this.C.branches.get(a.back).name)}</strong></p>`}${a.drivers.length > 1 ? `<p class="bc-sub">${esc(this.t("bc_p_drivers", { n: num(a.drivers.length) }))}</p>` : ""}<p class="bc-code" dir="ltr">${esc(r.id.toUpperCase())}</p></article>`;
        const money = r.owed_back ? noticeHtml(this.t, { level: "info", text: this.t("bc_back_waits", { amount: this.money(r.owed_back) }) }) : r.state !== "cancelled" && b.open > 0 && r.accident === null ? noticeHtml(this.t, { level: "info", text: this.t("bc_c_open", { amount: this.money(b.open) }), fix: { label: this.t("bc_pay_now"), act: "cp:rest" } }) : "";
        const deposit = dep ? `<p class="bc-sub">${esc(dep.state === "held" ? this.t("bc_c_dep_held", { amount: this.money(dep.amount) }) : this.t("bc_c_dep_free", { amount: this.money(dep.amount), day: this.date(dep.free_on ?? bkDate(this.h.now(), this.h.zone())) }))}</p>` : "", bring = r.state === "confirmed" ? `<ul class="bc-has">${["bc_c_b_licence", "bc_c_b_photos"].filter((_, i) => i !== 0 || CARS.kinds[k].licence).map((w) => `<li>${this.k.icon("ui-check")}<span>${esc(this.t(w))}</span></li>`).join("")}</ul>` : "";
        const proof = (u) => (u.what === "damage" || u.what === "cleaning" ? this.t("bc_c_p_photos") : u.what === "toll" ? `${this.t("of_doc_receipt")} ${u.proof}` : u.what === "km" ? `${u.proof.split(" - ").map((x) => num(Number(x))).join(" − ")}` : u.what === "late" ? `${this.t("co_unit_hours")} (${num(Math.ceil(Number(u.proof) / 3600))})` : u.what === "fuel" ? `${u.proof.replace("x", "×")} l` : u.proof);
        const bill = ["out", "back"].includes(r.state) && r.accident === null && S.open !== "accident" ? `<h2 class="bc-g">${esc(this.t("bu_f_bill"))}</h2><div class="bc-buy"><dl class="bc-sums"><div><dt>${esc(this.t("bc_c_first"))}</dt><dd>${esc(this.money(b.first))}</dd></div>${b.used.map((u) => `<div><dt>${esc(this.t(CP_USED[u.what] ?? "bu_f_bill"))}<br><span class="bc-sub">${esc(proof(u))}</span></dt><dd>${esc(this.money(u.amount))}</dd></div>`).join("")}<div class="bc-total"><dt>${esc(this.t("bc_full_price"))}</dt><dd>${esc(this.money(b.total))}</dd></div></dl></div>` : "";
        const acts = S.open || r.accident !== null ? "" : `<div class="bc-acts">${r.state === "out" ? `${this.btn("open:accident", this.t("bc_c_accident"), "primary", false)}${this.btn("open:longer", this.t("bc_c_longer"), "secondary", false)}` : ""}${CARS.kinds[k].licence && ["confirmed", "out"].includes(r.state) ? this.btn("open:driver", this.t("bc_p_driver"), "secondary", false) : ""}${r.state === "confirmed" ? this.btn("open:flight", this.t("bc_p_flight"), "secondary", false) + this.btn("open:cancel", this.t("bo_cancel_booking"), "secondary", false) : ""}</div>`;
        return `${this.head(this.t("bc_c_mine"))}${this.accident(r)}${this.told()}${top}${money}${deposit}${bring}${S.open === "cancel" ? this.cancelBox(r) : ""}${S.open === "longer" ? this.longerBox(r) : ""}${S.open === "flight" ? this.flightBox(r) : ""}${S.open === "driver" ? this.driverBox() : ""}${acts}${bill}`;
    }
    cancelBox(r) { const paid = this.C.paidIn(r), R = r.quote.rules, fee = this.h.now() <= r.ask.from - R.cancel_free_h * 3600 ? 0 : Math.floor((r.quote.total * R.late_fee_bp + 5000) / 10000); return `<div class="bc-ask"><h2 class="bc-g">${this.k.esc(this.t("bc_cancel"))}</h2>${noticeHtml(this.t, { level: fee ? "warning" : "info", text: fee ? this.t("bc_cancel_fee", { fee: this.money(fee) }) : this.t("bc_cancel_nothing"), ...(paid > fee ? { how: this.t("bc_cancel_free", { amount: this.money(paid - fee) }) } : {}) })}<div class="bc-acts">${this.btn("cancel", this.t("bo_cancel_booking"), "primary")}${this.btn("open:", this.t("bc_not_now"), "secondary", false)}</div></div>`; }
    told() { const S = this.S; return S.told ? noticeHtml(this.t, { level: "info", text: this.t(`bc_p_t_${S.told}`, { time: S.told_at ? this.when(S.told_at) : "" }) }) : ""; }
    flightBox(r) { const S = this.S; return `<section class="bc-ask"><h2 class="bc-g">${this.k.esc(this.t("bc_p_flight"))}</h2>${this.pick("lands", this.t("bc_p_lands"), String(S.lands || 1), Array.from({ length: 30 }, (_, i) => [String(i + 1), this.when(r.ask.from + (i + 1) * 3600)]))}${this.say()}<div class="bc-acts">${this.btn("flight", this.t("bc_p_tell"), "primary")}${this.btn("open:", this.t("bc_not_now"), "secondary", false)}</div></section>`; }
    driverBox() { const S = this.S; return `<section class="bc-ask"><h2 class="bc-g">${this.k.esc(this.t("bc_p_driver"))}</h2>${this.pick("more_age", this.t("bc_c_age"), String(S.more_age), [...Array.from({ length: 10 }, (_, i) => [String(i + 16), this.k.num(i + 16)]), ["30", this.t("bc_c_age_from", { n: this.k.num(CARS.young_under + 1) })]])}<p class="bc-sub">${this.k.esc(this.t("bc_p_t_driver"))}</p>${this.say()}<div class="bc-acts">${this.btn("driver", this.t("bc_p_driver_add"), "primary")}${this.btn("open:", this.t("bc_not_now"), "secondary", false)}</div></section>`; }
    longerBox(r) {
        const S = this.S, { esc } = this.k, to = r.ask.to + S.plus * 86400, o = this.W.longer(r.id, to), cars = o.other_for_me ?? [];
        if (!cars.includes(S.other))
            S.other = cars[0] ?? "";
        const body = !o.ok ? noticeHtml(this.t, { level: "warning", text: this.t("bo_why_full") }) : `${o.same ? "" : noticeHtml(this.t, { level: "info", text: this.t("bc_c_promised"), ...(cars.length ? {} : { how: this.t("bo_why_full") }) })}${!o.same && cars.length ? this.pick("other", this.t("bo_u_vehicle"), S.other, cars.map((c) => { const x = this.C.cars.get(c); return [c, `${x.name} · ${this.name(x.kind, x.cls)}`]; }), "time_size") : ""}<p class="bc-big">${esc(`+ ${this.money(o.pays ?? 0)}`)}</p>`;
        return `<section class="bc-ask"><h2 class="bc-g">${esc(this.t("bc_c_longer"))}</h2>${this.pick("plus", this.t("gl_f_until"), String(S.plus), Array.from({ length: 14 }, (_, i) => [String(i + 1), this.when(r.ask.to + (i + 1) * 86400)]))}${body}<div class="bc-acts">${o.ok && (o.same || cars.length) ? this.btn("longer", this.t("bc_c_longer"), "primary") : ""}${this.btn("open:", this.t("bc_not_now"), "secondary", false)}</div></section>`;
    }
    /** Help first. While this is open the page has no word about money. */
    accident(r) { const l = CARS.accident, done = r.accident === null ? -1 : l.indexOf(r.accident); if (this.S.open !== "accident" && done < 0 || done === l.length - 1 && this.S.open !== "accident")
        return done === l.length - 1 ? noticeHtml(this.t, { level: "success", text: this.t("bc_c_a_done") }) : ""; const next = l[done + 1]; return `<section class="bc-ask"><h2 class="bc-g">${this.k.esc(this.t("bc_c_accident"))}</h2><ol class="bc-steps" data-order="fixed" data-why="steps">${l.slice(0, done + 2).map((s, i) => `<li>${this.k.icon(i <= done ? "ui-check" : "ui-go-straight")}<span>${i > done ? "<strong>" : ""}${this.k.esc(this.t(CP_STEP[s]))}${i > done ? "</strong>" : ""}</span></li>`).join("")}</ol>${this.say()}<div class="bc-acts">${next ? this.btn(`step:${next}`, this.t(next === "help" ? "bc_c_a_called" : next === "safe" ? "bc_c_a_all_safe" : next === "report" ? "bc_h_report" : next === "replacement" ? "bc_c_a_give" : "done"), "primary", next !== "help" && next !== "safe") : ""}${done < 0 ? this.btn("open:", this.t("bc_not_now"), "secondary", false) : ""}</div></section>`; }
    /** The person's rentals for My bookings. */
    trips() { const { esc, icon } = this.k, l = [...this.C.rentals.values()].filter((r) => r.customer === this.h.me && ["held", "confirmed", "out", "back"].includes(r.state)); if (!l.length)
        return ""; return `<section><h2 class="bc-g">${esc(this.t("bc_s_car"))}</h2>${l.map((r) => `<div class="bc-card"><button type="button" class="bc-open" data-act="cp:rental:${esc(r.id)}"><span class="bc-ic">${icon("ui-roundabout")}</span><span class="bc-txt"><strong>${esc(this.name(r.ask.kind ?? "car", r.ask.cls))}</strong><span class="bc-sub">${esc(this.when(r.ask.from))}</span></span><span class="bc-go">${icon("ui-chevron-right")}</span></button></div>`).join("")}</section>`; }
    html() { const S = this.S, off = this.h.online() ? "" : noticeHtml(this.t, { level: "info", text: this.t("bc_offline") }); return `<div class="bc">${off}${S.at === "search" ? this.search() : S.at === "offer" ? this.offer() : this.rental()}</div>`; }
    address() { return `/booking/car-rental${this.S.at === "search" ? "" : `?step=${this.S.at === "rental" ? "order" : "offer"}`}`; }
    paying(id) { const r = this.C.rentals.get(id); return r ? { name: "City Cars", what: `${this.name(r.ask.kind ?? "car", r.ask.cls)}, ${this.when(r.ask.from)}` } : null; }
    // ---- steps
    input(f, v, on = false) {
        const S = this.S, n = Number(v) || 0;
        S.why = "";
        if (f === "kind") {
            S.kind = v;
            S.until = "";
        }
        else if (f === "age")
            S.age = n;
        else if (f === "day") {
            const d = Math.max(0, Math.round((Date.parse(S.until) - Date.parse(S.day)) / 86400000));
            S.day = v;
            S.until = bkDay(v, d);
        }
        else if (f === "hour")
            S.hour = n;
        else if (f === "until")
            S.until = v;
        else if (f === "end")
            S.end = n;
        else if (f === "back")
            S.back = v;
        else if (f === "lands")
            S.lands = n;
        else if (f === "more_age")
            S.more_age = n;
        else if (f === "ends")
            S.ends = v;
        else if (f === "seats")
            S.seats = n;
        else if (f === "hands")
            S.hands = on;
        else if (f === "second")
            S.second = on;
        else if (f === "plus")
            S.plus = n || 1;
        else if (f === "other")
            S.other = v;
    }
    act(a) {
        const S = this.S, i = a.indexOf(":"), k = i < 0 ? a : a.slice(0, i), v = i < 0 ? "" : a.slice(i + 1);
        S.why = "";
        S.told = "";
        if (k === "back") {
            if (S.at === "search")
                return { do: "home" };
            if (S.at === "rental") {
                S.open = "";
                return { do: "mine" };
            }
            S.at = "search";
            return null;
        }
        if (k === "start") {
            S.at = "search";
            this.fill();
            return null;
        }
        if (k === "offer") {
            S.cls = Number(v);
            S.at = "offer";
            return null;
        }
        if (k === "rental") {
            S.rental = v;
            S.open = "";
            S.at = "rental";
            return null;
        }
        if (k === "open") {
            S.open = v;
            return null;
        }
        const r = this.mineOne();
        if (k === "step" && r) {
            const x = this.W.accident(r.id, v, this.h.me);
            if (!x.ok)
                S.why = x.why;
            else
                S.open = x.next ? "accident" : "";
            return null;
        }
        if (!this.h.online())
            return null;
        if (k === "pay") {
            const q = this.ask(S.cls), who = { customer: this.h.me, key: `${this.h.me}-${this.h.now()}-${++this.n}` }, x = q.back === q.out ? this.C.hold(q, who) : this.W.oneWay(q, { ...who, papers: CARS.border_papers, fee: this.wayFee(q), home: { by: "driver", arrives: q.to + 2 * 86400 } });
            if (!x.ok) {
                S.why = x.why;
                return null;
            }
            S.rental = x.id;
            return { do: "pay", order: x.id, amount: x.total };
        }
        if (!r)
            return null;
        if (k === "rest")
            return { do: "pay", order: r.id, amount: Math.max(0, this.C.bill(r.id).open) };
        if (k === "cancel") {
            const x = this.C.cancel(r.id, this.h.me);
            if (!x.ok)
                S.why = x.why;
            for (const d of r.deposits)
                if (d.state === "held")
                    this.C.released(r.id, d.ref, bkDay(bkDate(this.h.now(), this.h.zone()), 3));
            S.open = "";
            return { do: "back", order: r.id };
        }
        if (k === "flight") {
            const x = this.W.flight(r.id, r.ask.from + (S.lands || 1) * 3600);
            if (!x.ok) {
                S.why = x.why;
                return null;
            }
            S.open = "";
            S.told = x.how;
            S.told_at = x.at;
            return null;
        }
        if (k === "driver") {
            const last = "9999-12-31", x = this.W.addDriver(r.id, { who: `${this.h.me}-${r.ask.drivers.length + 1}`, age: S.more_age, licence: { kinds: ["A", "B", "C"], ends: last, abroad: true }, checked: null });
            if (!x.ok) {
                S.why = x.why;
                return null;
            }
            S.open = "";
            S.told = "driver";
            S.told_at = 0;
            return null;
        }
        if (k === "longer") {
            const x = this.W.extend(r.id, r.ask.to + S.plus * 86400, S.other ? { car: S.other } : {});
            if (!x.ok) {
                S.why = x.why;
                return null;
            }
            S.open = "";
            S.other = "";
            return null;
        }
        return null;
    }
    /** The provider's answer: only then the rental stands. The bank's answer about the deposit comes with it. */
    paid(id, amount, ref) { const r = this.C.rentals.get(id), x = this.C.paid(id, amount, ref); if (x.ok && r?.state === "confirmed" && r.quote.rate.deposit && !r.deposits.length)
        this.C.deposit(id, r.quote.rate.deposit, `${ref}-deposit`); return x.ok; }
    // ---- the business's side in this sample
    fleet(country, zone, over = "") {
        const u = this.h.unit(), by = this.h.by, C = this.C, rate = (day) => ({ hour: Math.round((day * u) / 5), day: day * u, week: day * 6 * u, km_day: 200, km_extra: Math.round(0.2 * u), deposit: day < 10 ? 0 : 200 * u, excess: day < 10 ? 60 * u : 500 * u });
        C.addBranch({ id: "city", name: "City Cars", country, zone, open: 420, close: 1200, keybox: true }, by);
        C.addBranch({ id: "harbour", name: "City Cars Harbour", country, zone, open: 420, close: 1200, keybox: false }, by);
        if (over)
            C.addBranch({ id: "border", name: "City Cars Border Town", country: over, zone, open: 420, close: 1200, keybox: false }, by);
        C.ages.set("car", 21);
        C.ages.set("van", 21);
        C.ages.set("motorbike", 21);
        C.ages.set("bicycle", 16);
        [30, 42, 60].forEach((d, i) => C.setRate("car", i + 1, rate(d), by));
        C.setRate("van", 1, rate(55), by);
        C.setRate("motorbike", 1, rate(18), by);
        C.setRate("bicycle", 1, rate(8), by);
        for (const [kind, cls, name, n] of [["car", 1, "Kite", 3], ["car", 2, "Lark", 2], ["car", 3, "Heron", 1], ["van", 1, "Mule", 2], ["motorbike", 1, "Wasp", 3], ["bicycle", 1, "Finch", 6]])
            for (let i = 1; i <= n; i++)
                C.addCar({ id: `${name}-${i}`, name: `${name} ${i}`, plate: `RAC ${100 + cls * 10 + i} ${name[0]}`, kind, cls, branch: "city", countries: over ? [country, over] : [country], model: name, litres: 45, fitted: new Map(name === "Lark" && i === 1 ? [["hand_controls", "2026-01-01"]] : []) }, by);
    }
    meter(km, fuel, at, marks = {}) { return { km, fuel, photos: CARS.sides.map((side) => ({ side, at, by: this.h.by, digest: `${side}-${at}`, marks: marks[side] ?? [] })) }; }
    /** The desk checks the licence and hands the vehicle out; later it takes it back. */
    handOut(id) { const r = this.C.rentals.get(id); for (const d of r.ask.drivers)
        d.checked ??= this.h.now(); this.C.out(id, this.meter(12000, 8, this.h.now()), this.h.by); }
    takeBack(id, km, fuel, marks = {}) { const r = this.C.rentals.get(id); this.C.back(id, this.meter(r.out.km + km, fuel, this.h.now(), marks), this.h.by); }
}
/** Opened once the later part has arrived. */
export const cpOpen = (h) => new CarPart(h);
