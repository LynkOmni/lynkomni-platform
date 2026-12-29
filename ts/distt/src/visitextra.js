/** The rarer cases of LynkBooking's desk (section 8; blueprint 64.12.12): who may go on a school trip, a walk whose streets are closed, rain on the terrace, plans paid by the
 *  month, a season on few fields, a film that waits for its key, a show that stays empty, the hotel's shuttle and cars that go back empty. Each stands on the page it belongs
 *  to (bk_tours, bk_tables, bk_visits, bk_classes, bk_spaces, bk_films, bk_transfers) and works on the engines beside it. Words vm_ (web/office). */
import { AmDoses, amMoveDay, amRound } from "./apptlive.js";
import { bkAt } from "./booklive.js";
import { ciKey, ciLow } from "./cinemalive.js";
import { klMonth } from "./courselive.js";
import { DataGrid } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
import { sqSeason } from "./spacelive.js";
import { rsRain } from "./tablelive.js";
import { tuRoute, tuTrip } from "./tourlive.js";
import { xfShuttle } from "./xferlive.js";
const vmEsc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]), vmInt = (s) => (/^\d{1,7}$/.test((s ?? "").trim()) ? Number(s) : NaN), vmTime = (s) => { const m = /^(\d{1,2}):(\d\d)$/.exec((s ?? "").trim()); return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : NaN; }, vmList = (s) => [...new Set((s ?? "").split(/[,;،、]+/).map((x) => x.trim()).filter(Boolean))];
export class DeskExtra {
    v;
    g = new Map();
    why = new Map();
    out = new Map();
    season = null;
    constructor(v) {
        this.v = v;
    }
    t = (k, x) => this.v.t(k, x);
    money(n) { return this.v.money(n, this.v.cur()); }
    bad(word) { this.v.note = { ok: false, text: this.t(word) }; return true; }
    cols(k) {
        const yes = [["yes", this.t("acl_yes")], ["no", this.t("acl_no")]], name = (label, example) => ({ key: "name", label, kind: "text", example }), n = (key, label, eg) => ({ key, label, kind: "amount", eg });
        return k === "kids" ? [name("cb_child", "Leo"), { key: "yes", label: "vm_parent", kind: "choice", options: yes }, { key: "med", label: "vm_medicine", kind: "choice", options: [["no", this.t("acl_no")], ["yes", this.t("acl_yes")]] }, { key: "by", label: "vm_carries", kind: "text", example: "Nia" }, { key: "swim", label: "vm_swims", kind: "choice", options: yes }] : k === "stops" ? [name("ln_stop", "Spice Market"), { key: "kind", label: "acl_col_journal_kind", kind: "text", example: "market" }, n("min", "sn_f_minutes", "45"), { key: "is", label: "vm_is", kind: "choice", options: [["open", this.t("acl_open_item")], ["closed", this.t("bu_o_closed")], ["other", this.t("vm_instead")]] }]
            : k === "plans" ? [name("crl_f_name", "Ama"), n("price", "vm_a_month", "35"), n("from", "vm_from_day", "1"), n("rest", "vm_pause_days", "7")] : k === "sides" ? [name("of_field_team", "U12"), { key: "side", label: "acl_col_journal_kind", kind: "choice", options: [["girls", this.t("vm_girls")], ["boys", this.t("vm_boys")]] }] : k === "shut" ? [name("crl_f_name", "Ama"), { key: "time", label: "dr_f_time", kind: "text", eg: "09:00" }] : k === "round" ? [name("crl_f_name", "Ama"), { key: "from", label: "acl_f_from", kind: "text", eg: "09:00" }, { key: "to", label: "acl_f_to", kind: "text", eg: "11:00" }, n("min", "sn_f_minutes", "30")] : k === "calls" ? [name("crl_f_name", "Ama"), n("min", "vm_away", "15")] : [name("ho_guest", "Ama"), { key: "time", label: "vm_closes", kind: "text", eg: "09:00" }];
    }
    grid(k) { let g = this.g.get(k); if (!g) {
        const cols = this.cols(k), fill = {};
        for (const c of cols)
            if (c.options)
                fill[c.key] = c.options[0][0];
        g = new DataGrid(`vm${k}`, cols, 2, fill);
        this.g.set(k, g);
    } return g; }
    gridHtml(k, word) { return `${this.grid(k).html(this.t, vmEsc, `of:bo:vmgrid:${k}`, this.why.get(k) ?? [])}${this.v.acts(this.v.btn(`vmdo:${k}`, word, "primary"))}`; }
    said(k) { return (this.out.get(k) ?? []).map((x) => noticeHtml(this.t, { level: x.level, text: x.text })).join(""); }
    say(k, ...l) { this.out.set(k, l.filter((x) => x !== null)); return true; }
    // ---- what stands on each page
    html(page) {
        const v = this.v;
        if (page === "bk_tours")
            return `${v.section(this.t("vm_school"), `${this.said("kids")}<div class="acl-form">${v.num("vm_ad", "vm_adults", "2")}${v.num("vm_each", "vm_each_adult", "10")}</div>${this.gridHtml("kids", "bi_check")}`, "vm_school_rule")}${v.section(this.t("vm_streets"), `${this.said("stops")}<div class="acl-form">${v.field("vm_paid", "vm_ticket", "24")}</div>${this.gridHtml("stops", "vm_new_way")}`, "vm_streets_rule")}`;
        if (page === "bk_tables")
            return this.v.visitDesk.seated ? v.section(this.t("vm_rain"), `${this.said("rain")}<div class="acl-form">${v.field("vm_out", "vm_outside", "3, 4")}</div>${v.acts(v.btn("vmrain", "vm_inside", "primary"))}`, "vm_rain_rule") : "";
        if (page === "bk_visits")
            return `${v.section(this.t("vm_shut"), `${this.said("shut")}<div class="acl-form">${v.field("vm_d1", "vm_day1", "09:00, 10:00")}${v.field("vm_d2", "vm_day2", "09:00, 11:00")}</div>${this.gridHtml("shut", "ho_work_out")}`, "vm_shut_rule")}${v.section(this.t("vm_round"), `${this.said("round")}<div class="acl-form">${v.field("vm_rs", "fa_open_cip", "08:00")}${v.num("vm_rw", "vm_between", "15")}</div>${this.gridHtml("round", "vt_plan")}`, "vm_round_rule")}${v.section(this.t("vm_dose"), `${this.said("calls")}<div class="acl-form">${v.num("vm_ds", "vm_doses", "40")}${v.num("vm_db", "vm_bottle", "5")}${v.num("vm_dg", "vm_given", "7")}${v.num("vm_dc", "vm_closing", "30")}</div>${this.gridHtml("calls", "vm_who_call")}`, "vm_dose_rule")}`;
        if (page === "bk_classes")
            return v.section(this.t("vm_plans"), `${this.said("plans")}${this.gridHtml("plans", "ho_work_out")}`, "vm_plans_rule");
        if (page === "bk_spaces") {
            const S = this.season, w = Math.max(0, Number(v.sel("vm_show", Array.from({ length: S ? Math.max(...S.plan.map((x) => x.week)) + 1 : 1 }, (_, i) => String(i)))));
            return v.section(this.t("vm_season"), `${this.said("sides")}${S ? `<div class="acl-form">${v.select("vm_show", "bu_col_week", Array.from({ length: Math.max(...S.plan.map((x) => x.week)) + 1 }, (_, i) => [String(i), String(i + 1)]))}</div>${v.table(["dr_f_time", "of_field_team"], S.plan.filter((x) => x.week === w).map((x) => [vmEsc(x.slot), vmEsc(x.team)]))}` : ""}<div class="acl-form">${v.num("vm_weeks", "vm_weeks", "8")}${v.num("vm_times", "vm_times", "1")}${v.field("vm_good", "vm_good", "17:00, 18:00")}${v.field("vm_late", "vm_late", "20:00, 21:00")}</div>${this.gridHtml("sides", "vt_plan")}`, "vm_season_rule");
        }
        if (page === "bk_films")
            return `${v.section(this.t("vm_key"), `${this.said("key")}<div class="acl-form">${v.field("vm_kd", "acl_f_date", v.day)}${v.field("vm_kt", "dr_f_time", "18:00")}${v.select("vm_kh", "vm_have_key", [["no", this.t("acl_no")], ["yes", this.t("acl_yes")]])}</div>${v.acts(v.btn("vmkey", "bi_check", "primary"))}`, "vm_key_rule")}${v.section(this.t("vm_empty"), `${this.said("low")}<div class="acl-form">${v.field("vm_lp", "of_price", "7")}${v.field("vm_lf", "vm_floor", "5")}${v.num("vm_ls", "vm_sold", "12")}${v.num("vm_la", "cs_f_seats", "120")}${v.num("vm_lo", "so_f_off", "30")}</div>${v.acts(v.btn("vmlow", "ho_work_out", "primary"))}`, "vm_empty_rule")}`;
        if (page === "bk_transfers")
            return !v.cabs.T.cars.size ? "" : `${this.backs()}${v.section(this.t("vm_bus"), `${this.said("bus")}<div class="acl-form">${v.num("vm_seats", "cs_f_seats", "8")}</div>${this.gridHtml("bus", "vm_who_rides")}`, "vm_bus_rule")}`;
        return "";
    }
    /** Cars that would drive home with nobody in them, at a lower price that the desk sets. */
    backs() {
        const v = this.v, T = v.cabs.T, bp = vmInt(v.f["vm_bp"] || "60"), l = [...T.trips.values()].filter((t) => t.state === "planned" && t.car).sort((a, b) => a.at - b.at).map((t) => ({ t, e: T.emptyBack(t.id, Math.round((t.price * (bp > 0 && bp <= 100 ? bp : 60)) / 100)) })).filter((x) => x.e && x.e.until > v.now);
        return l.length ? v.section(this.t("vm_back"), `<div class="acl-form">${v.num("vm_bp", "vm_back_price", "60")}</div>${v.acts(v.btn("vmback", "bo_show"))}<ul class="rows">${l.map(({ t, e }) => `<li><span><strong data-names="off">${vmEsc(`${e.from} – ${e.to}`)}</strong><br><span class="note">${vmEsc(`${t.car} · ${v.when(e.from_t)}–${v.hm(e.until)}`)}</span></span><span>${vmEsc(this.money(e.price))}</span></li>`).join("")}</ul>`, "vm_back_rule") : "";
    }
    // ---- steps
    work(k) {
        const v = this.v, f = v.f;
        if (!v.manages()) {
            v.said({ ok: false, why: "not_allowed" });
            return true;
        }
        const rows = this.grid(k).filled();
        if (!rows.length)
            return this.bad("bo_why_name");
        const s = (r, x) => (r[x] ?? "").trim();
        const twice = new Set(), why = rows.map((r) => { const n = s(r, "name"); if (!n)
            return "bo_why_name"; if (twice.has(n))
            return "acl_why_twice"; twice.add(n); if (k === "stops")
            return !s(r, "kind") ? "bo_why_name" : vmInt(r["min"]) > 0 || s(r, "is") === "other" ? null : "bo_why_number"; if (k === "plans")
            return !v.minor(s(r, "price")) || (s(r, "from") && !(vmInt(r["from"]) > 0 && vmInt(r["from"]) < 32)) || (s(r, "rest") && !(vmInt(r["rest"]) < 32)) ? "bo_why_number" : null; if (k === "bus" || k === "shut")
            return Number.isNaN(vmTime(r["time"])) ? "bo_why_time" : null; if (k === "round")
            return !(vmTime(r["from"]) < vmTime(r["to"])) ? "bo_why_time" : vmInt(r["min"]) > 0 ? null : "bo_why_number"; if (k === "calls")
            return Number.isNaN(vmInt(r["min"])) ? "bo_why_number" : null; return null; });
        this.why.set(k, why);
        this.out.delete(k);
        v.note = null;
        if (why.some(Boolean))
            return true;
        const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
        if (k === "shut") {
            const free = (x) => (x ?? "").split(/[,;،、]+/).map((y) => y.trim()).filter(Boolean).map(vmTime), d1 = free(f["vm_d1"]), d2 = free(f["vm_d2"]);
            if (!d1.length && !d2.length || [...d1, ...d2].some(Number.isNaN))
                return this.bad("bo_why_time");
            const r = amMoveDay(rows.map((x) => ({ id: s(x, "name"), at: vmTime(x["time"]) })), [{ day: 1, free: d1 }, { day: 2, free: d2 }]), on = (d) => [...r.to].filter(([, x]) => x.day === d).map(([who, x]) => `${who} ${hm(x.at)}`).join(", ");
            return this.say(k, ...[1, 2].map((d) => (on(d) ? { level: "success", text: this.t(d === 1 ? "vm_moved1" : "vm_moved2", { list: on(d) }) } : null)), r.left.length ? { level: "warning", text: this.t("vm_no_time", { list: r.left.join(", ") }) } : null);
        }
        if (k === "round") {
            const start = vmTime(f["vm_rs"] || "08:00"), way = vmInt(f["vm_rw"] || "15");
            if (Number.isNaN(start))
                return this.bad("bo_why_time");
            if (Number.isNaN(way) || rows.length > 20)
                return this.bad("bo_why_number");
            const r = amRound("", start * 60, rows.map((x) => ({ id: s(x, "name"), from: vmTime(x["from"]) * 60, to: vmTime(x["to"]) * 60, min: vmInt(x["min"]) })), () => way * 60);
            return this.say(k, { level: "success", text: this.t("vm_order", { list: r.order.join(", ") }) }, { level: "info", text: this.t("vm_ends", { time: hm((r.ends / 60) % 1440) }) }, r.late.length ? { level: "warning", text: this.t("vm_round_late", { list: r.late.join(", ") }) } : null);
        }
        if (k === "calls") {
            const [ds, db, dg, dc] = ["vm_ds", "vm_db", "vm_dg", "vm_dc"].map((x) => vmInt(f[x]));
            if (!(ds > 0) || !(db > 0) || Number.isNaN(dg) || Number.isNaN(dc))
                return this.bad("bo_why_number");
            const D = new AmDoses(ds, db, [21, 42]);
            for (let i = 0; i < dg; i++)
                if (!D.first())
                    return this.bad("bo_why_number");
            const l = D.call(rows.map((x) => ({ id: s(x, "name"), min: vmInt(x["min"]) })), dc);
            return this.say(k, l.length ? { level: "success", text: this.t("vm_call", { list: l.join(", ") }) } : { level: "info", text: this.t("vm_call_none") });
        }
        if (k === "kids") {
            const a = vmInt(f["vm_ad"] || "0"), each = vmInt(f["vm_each"] || "10");
            if (Number.isNaN(a) || !(each > 0))
                return this.bad("bo_why_number");
            const r = tuTrip(rows.map((x) => ({ id: s(x, "name"), yes_to: s(x, "yes") === "no" ? null : "trip", ...(s(x, "med") === "yes" ? { medicine: { by: s(x, "by") || null } } : {}), swims: s(x, "swim") !== "no", water_yes: s(x, "swim") !== "no" })), "trip", a, each), list = (l) => l.join(", ") || "–", stay = (w) => r.stay.filter((x) => x.why === w).map((x) => x.id);
            return this.say(k, { level: "success", text: this.t("vm_go", { list: list(r.go) }) }, stay("no_yes").length ? { level: "warning", text: this.t("vm_no_yes", { list: list(stay("no_yes")) }) } : null, stay("medicine").length ? { level: "warning", text: this.t("vm_no_medicine", { list: list(stay("medicine")) }) } : null, { level: "info", text: this.t("vm_water", { list: list(r.water) }) }, r.adults_short ? { level: "warning", text: this.t("vm_more_adults", { n: r.adults_short }) } : null);
        }
        if (k === "stops") {
            const paid = v.minor(f["vm_paid"] ?? ""), own = rows.filter((x) => s(x, "is") !== "other");
            if (!paid)
                return this.bad("bo_why_number");
            if (!own.length)
                return this.bad("bo_why_name");
            const r = tuRoute(paid, own.map((x) => ({ id: s(x, "name"), kind: s(x, "kind").toLowerCase(), min: vmInt(x["min"]) })), new Set(own.filter((x) => s(x, "is") === "closed").map((x) => s(x, "name"))), rows.filter((x) => s(x, "is") === "other").map((x) => ({ id: s(x, "name"), kind: s(x, "kind").toLowerCase() })));
            return this.say(k, r.runs ? { level: "success", text: this.t("vm_way", { list: r.route.join(", ") }) } : { level: "warning", text: this.t("vm_no_way") }, r.back ? { level: "info", text: this.t("vm_each_back", { amount: this.money(r.back) }) } : null);
        }
        if (k === "plans") {
            const [y, m] = v.day.split("-").map(Number), days = new Date(Date.UTC(y, m, 0)).getUTCDate(), l = rows.map((x) => { const from = vmInt(x["from"] || "1"), rest = vmInt(x["rest"] || "0"); return { name: s(x, "name"), n: klMonth(days, [{ from, price: v.minor(s(x, "price")) }], rest ? [[from, from + rest - 1]] : [], null).bill }; });
            return this.say(k, { level: "info", text: `${l.map((x) => `${x.name}: ${this.money(x.n)}`).join(". ")}. ${this.t("of_total")}: ${this.money(l.reduce((n, x) => n + x.n, 0))}.` });
        }
        if (k === "sides") {
            const weeks = vmInt(f["vm_weeks"] || "8"), times = vmInt(f["vm_times"] || "1"), good = vmList(f["vm_good"]), late = vmList(f["vm_late"]).filter((x) => !good.includes(x));
            if (!(weeks > 0 && weeks < 53) || !(times > 0))
                return this.bad("bo_why_number");
            if (!good.length && !late.length)
                return this.bad("bo_why_time");
            this.season = sqSeason(rows.map((x) => ({ id: s(x, "name"), side: s(x, "side") === "boys" ? "boys" : "girls" })), weeks, [...good.map((id) => ({ id, good: true })), ...late.map((id) => ({ id, good: false }))], times);
            const G = this.season?.good;
            return this.say(k, G ? { level: "info", text: this.t("vm_good_n", { list: [...G].map(([id, n]) => `${id} ${n}`).join(", ") }) } : { level: "warning", text: this.t("vm_few_hours", { n: rows.length * times }) });
        }
        const seats = vmInt(f["vm_seats"] || "8");
        if (!(seats > 0))
            return this.bad("bo_why_number");
        const r = xfShuttle(seats, rows.map((x, i) => ({ who: s(x, "name"), closes: vmTime(x["time"]), asked: i })), () => null);
        return this.say(k, { level: "success", text: this.t("vm_rides", { list: r.on.join(", ") }) }, r.other.length ? { level: "warning", text: this.t("vm_needs_car", { list: r.other.map((x) => x.who).join(", ") }) } : null);
    }
    act(k, x) {
        if (!k.startsWith("vm"))
            return false;
        const v = this.v, f = v.f;
        if (k === "vmgrid") {
            this.grid(x[0]).act(x.slice(1).join(":"));
            return true;
        }
        if (k === "vmdo")
            return this.work(x[0]);
        v.note = null;
        if (k === "vmback")
            return vmInt(f["vm_bp"] || "60") > 0 && vmInt(f["vm_bp"] || "60") <= 100 ? true : this.bad("bo_why_number");
        if (!v.manages()) {
            v.said({ ok: false, why: "not_allowed" });
            return true;
        }
        if (k === "vmrain") {
            const D = v.visitDesk, S = D.seated, out = vmList(f["vm_out"]);
            if (!S)
                return true;
            if (!out.length || out.some((o) => !D.tables.some((t) => t.id === o)))
                return this.bad("vm_why_table");
            const at = (sit) => (sit === "2" ? 5400 : 0), hit = [...S.seat].filter(([, y]) => out.includes(y.table)), dry = D.tables.filter((t) => !out.includes(t.id)).flatMap((t) => ["1", "2"].filter((sit) => ![...S.seat.values()].some((y) => y.table === t.id && y.sitting === sit)).map((sit) => ({ id: `${t.id}|${sit}`, seats: t.seats, at: at(sit) })));
            const r = rsRain(hit.map(([who, y]) => ({ id: who, n: D.parties.find((p) => p.name === who).n, at: at(y.sitting), paid: 0 })), dry);
            for (const [who] of hit) {
                const to = r.to.get(who);
                if (to) {
                    const [table, sitting] = to.table.split("|");
                    S.seat.set(who, { table, sitting });
                }
                else {
                    S.seat.delete(who);
                    S.wait.push(who);
                    S.guests -= D.parties.find((p) => p.name === who).n;
                }
            }
            return this.say("rain", r.to.size ? { level: "success", text: this.t("vm_moved_in", { list: [...r.to].map(([who, y]) => `${who} (${y.table.split("|")[0]})`).join(", ") }) } : null, r.back.length ? { level: "warning", text: this.t("vm_no_room", { list: r.back.map((y) => y.id).join(", ") }) } : null, hit.length ? null : { level: "info", text: this.t("vm_nobody_out") });
        }
        if (k === "vmkey") {
            const m = vmTime(f["vm_kt"]), d = (f["vm_kd"] ?? "").trim() || v.day;
            if (Number.isNaN(m) || !/^\d{4}-\d\d-\d\d$/.test(d) || Number.isNaN(Date.parse(d)) || bkAt(d, m, v.zone()) <= v.now)
                return this.bad("bo_why_time");
            const w = ciKey(v.sel("vm_kh", ["no", "yes"]) === "yes", bkAt(d, m, v.zone()), v.now);
            return this.say("key", { level: w === "sell" ? "success" : "warning", text: this.t(w === "sell" ? "vm_k_sell" : w === "warn" ? "vm_k_warn" : "vm_k_stop") });
        }
        if (k === "vmlow") {
            const p = v.minor(f["vm_lp"] ?? ""), l = v.minor(f["vm_lf"] || "0"), s = vmInt(f["vm_ls"] || "0"), a = vmInt(f["vm_la"]), o = vmInt(f["vm_lo"]);
            if (!p || l === null || Number.isNaN(s) || !(a > 0) || s > a || !(o > 0 && o <= 100))
                return this.bad("bo_why_number");
            const n = ciLow(p, l, s, a, o * 100);
            return this.say("low", n < p ? { level: "success", text: this.t("vm_low_is", { amount: this.money(n) }) } : { level: "info", text: this.t("vm_low_no") });
        }
        return false;
    }
    input(k, value) { if (!k.startsWith("vmgrid:"))
        return false; const [, g, ...r] = k.split(":"); this.grid(g).input(r.join(":"), value); return true; }
    sample() {
        const put = (k, l) => { this.g.delete(k); this.grid(k).rows = l; }, f = this.v.f;
        put("kids", [{ name: "Leo", yes: "yes", med: "yes", by: "Nia", swim: "yes" }, { name: "Zoe", yes: "yes", med: "no", by: "", swim: "no" }, { name: "Kofi", yes: "no", med: "no", by: "", swim: "yes" }]);
        f["vm_ad"] = "0";
        this.work("kids");
        put("stops", [{ name: "Harbour Gate", kind: "gate", min: "30", is: "open" }, { name: "Spice Market", kind: "market", min: "45", is: "closed" }, { name: "Lantern Street", kind: "street", min: "45", is: "closed" }, { name: "Fish Market", kind: "market", min: "", is: "other" }]);
        f["vm_paid"] = "12";
        this.work("stops");
        f["vm_d1"] = "09:00, 11:00";
        f["vm_d2"] = "09:00, 10:00";
        put("shut", [{ name: "Ama", time: "09:00" }, { name: "Leo", time: "10:00" }, { name: "Nia", time: "11:00" }]);
        this.work("shut");
        put("round", [{ name: "Ama", from: "10:00", to: "12:00", min: "30" }, { name: "Leo", from: "08:00", to: "09:00", min: "40" }, { name: "Nia", from: "09:00", to: "10:00", min: "30" }]);
        this.work("round");
        f["vm_ds"] = "40";
        f["vm_db"] = "5";
        f["vm_dg"] = "7";
        f["vm_dc"] = "30";
        put("calls", [{ name: "Ama", min: "15" }, { name: "Leo", min: "50" }, { name: "Nia", min: "25" }]);
        this.work("calls");
        put("plans", [{ name: "Ama", price: "35", from: "1", rest: "7" }, { name: "Leo", price: "20", from: "15", rest: "" }]);
        this.work("plans");
        put("sides", [{ name: "Girls U12", side: "girls" }, { name: "Boys U12", side: "boys" }, { name: "Girls U14", side: "girls" }]);
        f["vm_good"] = "17:00, 18:00";
        f["vm_late"] = "20:00, 21:00";
        this.work("sides");
        put("bus", ["Ama", "Leo", "Nia"].map((name, i) => ({ name, time: ["09:00", "07:30", "11:00"][i] })));
        f["vm_seats"] = "2";
        this.work("bus");
        f["vm_out"] = "3, 4";
        this.v.note = null;
    }
}
