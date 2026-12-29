/** Tours, tables, appointments, classes and spaces for the business in LynkBooking (section 8; blueprint 64.12.12; catalog/visits.v1.json): a morning lost to the weather moves who
 *  leaves first, somebody who is not back is looked for in time, an evening seats the most guests and an allergy is read by everyone who must, the queue goes by need and time,
 *  classes get a teacher who may teach them and children leave only with who may take them, and a hall is never over its fire number. Pages bk_tours, bk_tables, bk_visits,
 *  bk_classes and bk_spaces, drawn inside BookView on the engines beside it. Words vt_, bo_ (web/office). */
import { amNext, amOrder } from "./apptlive.js";
import { bkAt, bkDate, bkDay } from "./booklive.js";
import { KlHome, klCover, klPay } from "./courselive.js";
import { DataGrid } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
import { llBuilt } from "./layoutlive.js";
import { pdSvg } from "./plandraw.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";
import { sqDamage, sqDesks, sqFire, sqMarket } from "./spacelive.js";
import { RsAllergy, rsEvening } from "./tablelive.js";
import { TuPay, tuMissing, tuMoved } from "./tourlive.js";
export const VISITDESK_PAGES = ["bk_tours", "bk_tables", "bk_visits", "bk_classes", "bk_spaces"];
const vtEsc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]), vtInt = (s) => (/^\d{1,7}$/.test((s ?? "").trim()) ? Number(s) : NaN), vtTime = (s) => { const m = /^(\d{1,2}):(\d\d)$/.exec((s ?? "").trim()); return m && Number(m[1]) <= 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : NaN; }, vtDay = (s) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(Date.parse(s)).toISOString().slice(0, 10) === s, vtHm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const VT_READ = ["kitchen", "waiter", "bill", "table"], VT_WHERE = { kitchen: "of_dept_kitchen", waiter: "vt_waiter", bill: "bu_f_bill", table: "vt_at_table" };
export class VisitPages {
    v;
    tours = [];
    guests = [];
    pay = new TuPay();
    tables = [];
    parties = [];
    seated = null;
    queue = [];
    now1 = "";
    moved = new Map();
    classes = [];
    teachers = [];
    cover = null;
    pick = [];
    halls = [];
    week = null;
    g = new Map();
    why = new Map();
    told = [];
    warn = [];
    n = 0;
    constructor(v) {
        this.v = v;
    }
    t = (k, x) => this.v.t(k, x);
    money(n) { return this.v.money(n, this.v.cur()); }
    bad(word) { this.v.note = { ok: false, text: this.t(word) }; return true; }
    no() { this.v.said({ ok: false, why: "not_allowed" }); return true; }
    rows(l) { return l.length ? `<ul class="rows">${l.map((x) => `<li><span><span><strong data-names="off">${vtEsc(x.name)}</strong><br><span class="note">${vtEsc(x.note)}</span></span></span>${x.end ? `<span class="acl-acts">${x.end}</span>` : ""}</li>`).join("")}</ul>` : ""; }
    news() { return `${this.warn.map((x) => noticeHtml(this.t, { level: "warning", text: x })).join("")}${this.told.length ? noticeHtml(this.t, { level: "info", text: this.told.join(" ") }) : ""}`; }
    cols(k) {
        const c = (key, label, eg, kind = "text") => ({ key, label, kind, eg }), name = (eg) => ({ key: "name", label: "crl_f_name", kind: "text", example: eg }), n = c("n", "bo_guests", "4", "amount");
        return k === "tours" ? [name("Old Town Walk"), c("day", "of_col_date", this.v.day), c("time", "dr_f_time", "10:30"), c("min", "sn_f_minutes", "120", "amount"), c("price", "of_price", "12", "amount"), c("places", "vt_places", "14", "amount")] : k === "guests" ? [name("Ama"), n, c("leaves", "ho_leaving_day", bkDay(this.v.day, 5))] : k === "guides" ? [name("Leo"), c("share", "cpq_f_parts", "2", "amount"), c("pay", "of_do_pay_all", "20", "amount")]
            : k === "tables" ? [name("1"), c("seats", "cs_f_seats", "4", "amount")] : k === "parties" ? [name("Ama"), n, c("sit", "vt_sitting", "1, 2"), { key: "allergy", label: "vt_allergy", kind: "text", hint: "vt_eg_allergy" }] : k === "queue" ? [name("Ama"), c("time", "dr_f_time", "10:30"), c("need", "vt_need", "1", "amount"), c("min", "sn_f_minutes", "20", "amount")]
                : k === "classes" ? [name("Yoga"), c("from", "ct_f_start", "18:00"), c("to", "ct_col_ends", "19:00"), c("place", "sc_col_place", "1"), c("kind", "vt_kind", "yoga"), n] : k === "teachers" ? [name("Nia"), c("kinds", "vt_teaches", "yoga, dance"), c("most", "vt_most_classes", "4", "amount")] : k === "pick" ? [{ key: "child", label: "cb_child", kind: "text", example: "Leo" }, name("Ama"), c("code", "tx_f_code", "4821")] : k === "halls" ? [name("A"), c("most", "vt_most_people", "80", "amount")] : [name("A"), n, c("days", "vt_days", "3", "amount")];
    }
    grid(k) { let g = this.g.get(k); if (!g) {
        g = new DataGrid(`vt${k}`, this.cols(k), 2);
        this.g.set(k, g);
    } return g; }
    gridHtml(k, word = "acl_save") { return `${this.grid(k).html(this.t, vtEsc, `of:bo:vtgrid:${k}`, this.why.get(k) ?? [])}${this.v.acts(this.v.btn(`vtadd:${k}`, word, "primary"))}`; }
    sampleBtn(have) { return this.v.sampleOn || have ? "" : this.v.acts(this.v.btn("sample", "so_load_sample")); }
    draw(page) { return this.v.top(page) + this.news() + (page === "bk_tours" ? this.toursPage() : page === "bk_tables" ? this.tablesPage() : page === "bk_visits" ? this.queuePage() : page === "bk_classes" ? this.classesPage() : this.spacesPage()); }
    // ---- tours
    left(x) { return x.places - this.guests.filter((g) => g.tour === x.id && !g.back).reduce((n, g) => n + g.n, 0); }
    toursPage() {
        const v = this.v, l = [...this.tours].sort((a, b) => a.at - b.at), on = l.filter((x) => !x.off && x.at > v.now), opts = on.map((x) => [x.id, `${x.name} · ${v.when(x.at)}`]);
        return `${l.length ? this.rows(l.map((x) => ({ name: x.name, note: `${v.when(x.at)} · ${x.off ? this.t("bo_s_cancelled") : this.t("bo_left_n", { n: this.left(x) })} · ${this.money(x.price)}` }))) : v.none()}${on.length ? v.section(this.t("vt_weather"), `<div class="acl-form">${v.select("vt_vw", "bo_k_tour", opts)}</div>${v.acts(v.btn("vtweather", "vt_call_off", "primary"))}`, "vt_weather_rule") : ""}${v.section(this.t("vt_missing"), `<div class="acl-form">${v.field("vt_vd", "vt_due", "16:00")}${v.field("vt_vk", "vt_dark", "18:30")}</div>${v.acts(v.btn("vtmissing", "bi_check", "primary"))}`)}${on.length ? v.section(this.t("vt_guests"), `<div class="acl-form">${v.select("vt_vg", "bo_k_tour", opts)}</div>${this.gridHtml("guests")}`) : ""}${v.section(this.t("vt_tour_add"), `${this.gridHtml("tours")}${this.sampleBtn(!!l.length)}`)}${v.section(this.t("vt_guides"), `<div class="acl-form">${v.field("vt_vt", "vt_tip", "50")}</div>${this.gridHtml("guides", "ho_work_out")}`, "vt_guides_rule")}`;
    }
    // ---- an evening
    // ---- the tables as they stand, from the business's own layout
    /** The room as it was laid out, and which of the two sittings the picture shows. */
    room = null;
    sitting = "1";
    rooms() { return this.v.planner.mine.map((m) => ({ name: m.name, plan: this.v.planner.kept(m) })).filter((m) => m.plan.ok && !llBuilt(m.plan) && m.plan.parts.some((p) => p.kind === "table")); }
    /** The tables of a layout by their names, each with the places that can be used. */
    fromRoom(P) { this.room = P; this.tables = P.parts.filter((p) => p.kind === "table").map((p) => ({ id: p.name, seats: P.places().filter((x) => x.part === p.id && x.mark !== "closed").length })).filter((x) => x.seats); this.seated = null; }
    roomHtml() {
        const v = this.v, l = this.rooms(), S = this.seated, P = this.room, by = new Map([...(S?.seat ?? [])].filter(([, x]) => x.sitting === this.sitting).map(([who, x]) => [x.table, who])), pick = l.length ? `<div class="acl-form">${v.select("vt_vr", "pp_u_layout", l.map((m, i) => [String(i), m.name]))}</div>${v.acts(v.btn("vtroom", "pp_u_use"))}` : `<p class="note">${vtEsc(this.t("pp_u_first"))}</p>`;
        if (!P)
            return v.section(this.t("pp_u_layout"), pick);
        const list = P.parts.filter((p) => p.kind === "table" && by.has(p.name)).map((p) => `${p.name}: ${by.get(p.name)}`);
        return v.section(this.t("pp_u_layout"), `<div class="pp">${S ? `<div class="pp-tabs" role="tablist" aria-label="${vtEsc(this.t("vt_sitting"))}">${["1", "2"].map((x) => `<button type="button" role="tab" aria-selected="${this.sitting === x}" data-act="of:bo:vtsit:${x}">${vtEsc(`${this.t("vt_sitting")} ${v.digits(Number(x))}`)}</button>`).join("")}</div>` : ""}<div class="pp-box pp-see" tabindex="0" role="region" aria-label="${vtEsc(this.t("pp_plan"))}">${pdSvg(P, { t: this.t, esc: vtEsc, num: (n) => v.digits(n), see: true, state: (x) => (by.has(P.part(x.part).name) ? "yours" : "") }, 100, this.t("pp_plan"))}</div>${list.length ? `<p class="note" data-names="off">${vtEsc(list.join(" · "))}</p>` : ""}</div>${pick}`);
    }
    tablesPage() {
        const v = this.v, S = this.seated, al = this.parties.filter((p) => p.allergy), plan = S ? `<h2>${vtEsc(this.t("vt_seated", { n: S.guests }))}</h2>${v.table(["bd_kind_table", "ho_guest"], [...S.seat].sort(([, a], [, b]) => a.sitting.localeCompare(b.sitting) || a.table.localeCompare(b.table)).map(([p, x]) => [vtEsc(`${x.table} · ${this.t("vt_sitting")} ${x.sitting}`), vtEsc(p)]))}${S.wait.length ? noticeHtml(this.t, { level: "warning", text: this.t("vt_no_table", { list: S.wait.join(", ") }) }) : ""}` : "";
        return `${plan}${this.roomHtml()}${al.length ? v.section(this.t("vt_allergies"), this.rows(al.map((p) => { const o = p.allergy.open(), i = this.parties.indexOf(p); return { name: `${p.name}: ${p.allergy.what}`, note: o.length ? this.t("vt_not_read", { list: o.map((w) => this.t(VT_WHERE[w])).join(", ") }) : this.t("vt_all_read"), ...(o.length ? { end: v.btn(`vtread:${i}:${o[0]}`, "vt_read") } : {}) }; })), "vt_allergy_rule") : ""}${this.tables.length && this.parties.length ? `<div class="acl-form">${v.num("vt_vs", "vt_stay", "120")}</div>${v.acts(v.btn("vtseat", "vt_plan", S ? "secondary" : "primary"))}` : ""}${v.section(this.t("vt_parties"), `${this.rows(this.parties.map((p) => ({ name: p.name, note: `${this.t("bo_guests_n", { n: p.n })} · ${this.t("vt_sitting")} ${p.sit.join(", ")}` })))}${this.gridHtml("parties")}`)}${v.section(this.t("vt_tables"), `${this.rows(this.tables.map((x) => ({ name: x.id, note: `${this.t("cs_f_seats")}: ${x.seats}` })))}${this.gridHtml("tables")}${this.sampleBtn(!!this.tables.length)}`)}`;
    }
    // ---- the queue
    queuePage() {
        const v = this.v, l = this.queue.filter((x) => !x.done), next = this.queue.find((x) => x.id === this.now1), at = (x) => this.moved.get(x.id) ?? x.at ?? x.came;
        return `${next ? `<p class="acl-big" data-names="off">${vtEsc(this.t("vt_in_now", { name: next.name }))}</p>` : ""}${l.length ? `${v.acts(v.btn("vtnext", "vt_who_next", "primary"))}${v.table(["dr_f_time", "crl_f_name"], [...l].sort((a, b) => at(a) - at(b)).map((x) => [this.moved.has(x.id) ? v.hm(at(x)) : x.at === null ? vtEsc(this.t("vt_no_time")) : v.hm(x.at), vtEsc(`${x.name} · ${this.t("vt_need")} ${x.need}`)]))}${v.section(this.t("vt_away"), `<div class="acl-form">${v.field("vt_va", "vt_back_at", "11:30")}</div>${v.acts(v.btn("vtaway", "vt_new_times", "primary"))}`, "vt_away_rule")}` : v.none()}${v.section(this.t("vt_queue_add"), `<p class="note">${vtEsc(this.t("vt_need_how"))}</p>${this.gridHtml("queue")}${this.sampleBtn(!!this.queue.length)}`)}`;
    }
    // ---- classes, their teachers and the way home
    classesPage() {
        const v = this.v, C = this.cover;
        return `${this.classes.length ? v.table(["bo_k_class", "vt_teacher"], this.classes.map((c) => [vtEsc(`${c.id} · ${vtHm(c.from / 60)}–${vtHm(c.to / 60)}`), vtEsc(C ? C.by.get(c.id) ?? this.t("vt_nobody") : "–")])) : v.none()}${C?.none.length ? noticeHtml(this.t, { level: "warning", text: this.t("vt_no_teacher", { list: C.none.join(", ") }) }) : ""}${this.classes.length && this.teachers.length ? v.acts(v.btn("vtcover", "vt_who_teaches", "primary")) : ""}${this.pick.length ? v.section(this.t("vt_home"), `<div class="acl-form">${v.select("vt_vc", "cb_child", [...new Set(this.pick.map((p) => p.child))].map((c) => [c, c]))}${v.select("vt_vh", "vt_adult", [...new Set(this.pick.map((p) => p.who))].map((c) => [c, c]))}${v.num("vt_vo", "tx_f_code", "4821")}</div>${v.acts(v.btn("vthome", "bi_check", "primary"))}`, "vt_home_rule") : ""}${v.section(this.t("vt_class_add"), `${this.gridHtml("classes")}${this.sampleBtn(!!this.classes.length)}`)}${v.section(this.t("vt_teachers"), `${this.rows(this.teachers.map((x) => ({ name: x.id, note: x.kinds.join(", ") })))}${this.gridHtml("teachers")}`)}${v.section(this.t("vt_pick"), this.gridHtml("pick"))}${v.section(this.t("vt_pay"), `<div class="acl-form">${v.num("vt_pc", "vt_came", "14")}${v.num("vt_pp", "vt_places", "16")}${v.field("vt_pe", "vt_each", "2")}${v.field("vt_pl", "ts_cov_min", "20")}${v.field("vt_pb", "vt_bonus", "5")}${v.num("vt_pf", "vt_bonus_from", "80")}</div>${v.acts(v.btn("vtpay", "ho_work_out", "primary"))}`)}`;
    }
    // ---- halls, desks, damage and the market
    spacesPage() {
        const v = this.v, W = this.week, days = [0, 1, 2, 3, 4];
        return `${v.section(this.t("vt_fire"), `<div class="acl-form">${this.halls.length ? v.select("vt_hh", "sh_the_hall", this.halls.map((h) => [h.id, `${h.id} · ${h.most}`])) : ""}${v.num("vt_hg", "bo_guests", "75")}${v.num("vt_hs", "of_role_staff", "8")}</div>${this.halls.length ? v.acts(v.btn("vtfire", "bi_check", "primary")) : ""}${this.gridHtml("halls")}${this.sampleBtn(!!this.halls.length)}`, "vt_fire_rule")}${v.section(this.t("vt_desks"), `${W ? v.table(["of_field_team", "vt_office_days"], [...W.on].map(([k, l]) => [vtEsc(k), vtEsc(days.filter((d) => l.includes(d)).map((d) => this.t(`fw_wd_${d + 1}`)).join(", ") || "–")])) : ""}${W?.full.length ? noticeHtml(this.t, { level: "warning", text: this.t("vt_no_desks", { list: W.full.join(", ") }) }) : ""}<div class="acl-form">${v.num("vt_dd", "vt_desks_n", "20")}</div>${this.gridHtml("teams", "vt_plan")}`, "vt_desks_rule")}${v.section(this.t("vt_damage"), `<div class="acl-form">${v.field("vt_dc", "vt_new_price", "600")}${v.num("vt_dm", "vt_months", "24")}${v.num("vt_dl", "vt_lasts", "60")}${v.field("vt_dp", "of_field_deposit", "100")}${v.select("vt_dx", "pt_col_proof", [["yes", this.t("acl_yes")], ["no", this.t("acl_no")]])}</div>${v.acts(v.btn("vtdamage", "ho_work_out", "primary"))}`, "vt_damage_rule")}${v.section(this.t("vt_market"), `<div class="acl-form">${v.num("vt_mn", "vt_stalls", "10")}${v.field("vt_mr", "vt_regular", "Ama, Leo")}${v.field("vt_ma", "vt_asks", "Nia, Kofi, Zoe")}</div>${v.acts(v.btn("vtmarket", "vt_draw", "primary"))}`, "vt_market_rule")}`;
    }
    // ---- steps
    add(k) {
        const v = this.v;
        if (!v.manages()) {
            this.no();
            return;
        }
        const rows = this.grid(k).filled(), left = [], why = [];
        let n = 0;
        if (!rows.length) {
            this.bad("bo_why_name");
            return;
        }
        const guides = [], teams = [];
        for (const r of rows) {
            const s = (x) => (r[x] ?? "").trim(), i = (x) => vtInt(r[x]), list = (x) => s(x).toLowerCase().split(/[,;،、]+/).map((y) => y.trim()).filter(Boolean);
            let w = k !== "pick" && !s("name") ? "bo_why_name" : null;
            const num = (...x) => { if (!w && x.some((y) => !(y > 0)))
                w = "bo_why_number"; };
            if (k === "tours") {
                const m = vtTime(s("time")), p = v.minor(s("price"));
                if (!w && (!vtDay(s("day")) || Number.isNaN(m) || bkAt(s("day"), m, v.zone()) <= v.now))
                    w = "bo_why_time";
                num(i("min"), i("places"), p ?? 0);
                if (!w)
                    this.tours.push({ id: `t${++this.n}`, name: s("name"), at: bkAt(s("day"), m, v.zone()), min: i("min"), price: p, places: i("places"), off: false });
            }
            else if (k === "guests") {
                const x = this.tours.find((y) => y.id === v.sel("vt_vg", this.tours.filter((y) => !y.off && y.at > v.now).map((y) => y.id)));
                num(i("n"));
                if (!w && !vtDay(s("leaves")))
                    w = "bo_why_time";
                if (!w && i("n") > this.left(x))
                    w = "bo_why_full";
                if (!w)
                    this.guests.push({ id: `g${++this.n}`, tour: x.id, name: s("name"), n: i("n"), leaves: s("leaves"), paid: i("n") * x.price, back: 0 });
            }
            else if (k === "guides") {
                const p = s("pay") ? v.minor(s("pay")) : 0;
                num(i("share"));
                if (!w && p === null)
                    w = "bo_why_number";
                if (!w)
                    guides.push({ id: s("name"), share: i("share"), pay: p });
            }
            else if (k === "tables") {
                num(i("seats"));
                if (!w && this.tables.some((x) => x.id === s("name")))
                    w = "acl_why_twice";
                if (!w)
                    this.tables.push({ id: s("name"), seats: i("seats") });
            }
            else if (k === "parties") {
                const sit = list("sit");
                num(i("n"));
                if (!w && (!sit.length || sit.some((x) => !["1", "2"].includes(x))))
                    w = "vt_why_sitting";
                if (!w && this.parties.some((x) => x.name === s("name")))
                    w = "acl_why_twice";
                if (!w)
                    this.parties.push({ name: s("name"), n: i("n"), sit, allergy: s("allergy") ? new RsAllergy(s("allergy")) : null });
            }
            else if (k === "queue") {
                const m = s("time") ? vtTime(s("time")) : null, need = s("need") ? i("need") : 3;
                num(i("min"));
                if (!w && ![1, 2, 3].includes(need))
                    w = "vt_why_need";
                if (!w && m !== null && Number.isNaN(m))
                    w = "bo_why_time";
                if (!w)
                    this.queue.push({ id: `q${++this.n}`, name: s("name"), at: m === null ? null : bkAt(v.day, m, v.zone()), came: v.now + this.queue.length, need, min: i("min"), done: false });
            }
            else if (k === "classes") {
                const a = vtTime(s("from")), b = vtTime(s("to"));
                if (!w && (Number.isNaN(a) || Number.isNaN(b) || b <= a))
                    w = "bo_why_time";
                if (!w && !s("kind"))
                    w = "bo_why_name";
                num(i("n"));
                if (!w && this.classes.some((x) => x.id === s("name")))
                    w = "acl_why_twice";
                if (!w)
                    this.classes.push({ id: s("name"), from: a * 60, to: b * 60, place: s("place") || "1", kind: s("kind").toLowerCase(), n: i("n") });
            }
            else if (k === "teachers") {
                num(i("most"));
                if (!w && !list("kinds").length)
                    w = "bo_why_name";
                if (!w && this.teachers.some((x) => x.id === s("name")))
                    w = "acl_why_twice";
                if (!w)
                    this.teachers.push({ id: s("name"), kinds: list("kinds"), most: i("most") });
            }
            else if (k === "pick") {
                w = !s("child") || !s("name") ? "bo_why_name" : /^\d{4,8}$/.test(s("code")) ? null : "vt_why_code";
                if (!w)
                    this.pick.push({ child: s("child"), who: s("name"), code: `#${shaHex(sha256(shaUtf8(s("code"))))}` });
            }
            else if (k === "halls") {
                num(i("most"));
                if (!w && this.halls.some((x) => x.id === s("name")))
                    w = "acl_why_twice";
                if (!w)
                    this.halls.push({ id: s("name"), most: i("most") });
            }
            else {
                num(i("n"), i("days"));
                if (!w && i("days") > 5)
                    w = "bo_why_number";
                if (!w && teams.some((x) => x.id === s("name")))
                    w = "acl_why_twice";
                if (!w)
                    teams.push({ id: s("name"), n: i("n"), days: i("days"), wants: [] });
            }
            if (w) {
                left.push(r);
                why.push(w);
            }
            else
                n++;
        }
        const all = k === "guides" || k === "teams";
        if (all)
            this.why.set(k, rows.map((r) => why[left.indexOf(r)] ?? null));
        else {
            this.g.delete(k);
            if (left.length)
                this.grid(k).rows = left;
            this.why.set(k, why);
        }
        if (left.length && all) {
            v.note = null;
            return;
        }
        if (k === "guides") {
            const tip = v.minor(v.f["vt_vt"] || "0");
            if (tip === null) {
                this.bad("bo_why_number");
                return;
            }
            const id = `p${++this.n}`;
            this.pay = new TuPay();
            this.pay.add(id, tip, guides);
            this.told = guides.map((x) => `${x.id}: ${this.money(this.pay.sum(x.id))}.`);
            return;
        }
        if (k === "teams") {
            const d = vtInt(v.f["vt_dd"]);
            if (!(d > 0)) {
                this.bad("bo_why_number");
                return;
            }
            this.week = sqDesks(d, teams, [0, 1, 2, 3, 4]);
            return;
        }
        if (k === "tables" || k === "parties")
            this.seated = null;
        if (k === "classes" || k === "teachers")
            this.cover = null;
        if (n)
            v.said({ ok: true });
        else
            v.note = null;
    }
    act(k, x) {
        if (!k.startsWith("vt"))
            return false;
        const v = this.v, f = v.f;
        if (k === "vtgrid") {
            this.grid(x[0]).act(x.slice(1).join(":"));
            return true;
        }
        this.told = [];
        this.warn = [];
        v.note = null;
        if (k === "vtadd") {
            this.add(x[0]);
            return true;
        }
        if (k === "vtweather") {
            if (!v.manages())
                return this.no();
            const on = this.tours.filter((y) => !y.off && y.at > v.now).sort((a, b) => a.at - b.at), e = on.find((y) => y.id === v.sel("vt_vw", on.map((z) => z.id))), day = (s) => Math.round(Date.parse(s) / 86400000), others = on.filter((y) => y !== e && y.name === e.name), g = this.guests.filter((y) => y.tour === e.id && !y.back), r = tuMoved(g.map((y) => ({ id: y.id, n: y.n, leaves: day(y.leaves), paid: y.paid })), others.map((y) => ({ day: day(bkDate(y.at, v.zone())), places: this.left(y) })));
            e.off = true;
            for (const y of g) {
                const d = r.to.get(y.id);
                if (d === undefined)
                    y.back = y.paid;
                else
                    y.tour = others.find((o) => day(bkDate(o.at, v.zone())) === d).id;
            }
            const owed = r.back.reduce((n, y) => n + y.amount, 0);
            v.said({ ok: true });
            this.told = [this.t("vt_moved", { n: r.to.size }), ...(owed ? [`${this.t("sh_told_back", { amount: this.money(owed) })}.`] : [])];
            return true;
        }
        if (k === "vtmissing") {
            const d = vtTime(f["vt_vd"]), dark = vtTime(f["vt_vk"]);
            if (Number.isNaN(d) || Number.isNaN(dark))
                return this.bad("bo_why_time");
            const z = v.zone(), r = tuMissing(bkAt(v.day, d, z), v.now, bkAt(v.day, dark, z), null), at = v.hm(r.search_at);
            if (r.step === "wait")
                this.told = [this.t("vt_m_wait", { time: at })];
            else
                this.warn = [this.t(r.step === "call" ? "vt_m_call" : "vt_m_search", { time: at })];
            return true;
        }
        if (k === "vtsit") {
            this.sitting = x[0] ?? "1";
            return true;
        }
        if (k === "vtroom") {
            if (!v.manages())
                return this.no();
            const l = this.rooms(), m = l[Number(v.sel("vt_vr", l.map((_, i) => String(i))))];
            if (!m)
                return this.bad("pp_u_first");
            this.fromRoom(m.plan);
            v.said({ ok: true });
            return true;
        }
        if (k === "vtseat") {
            const m = (f["vt_vs"] ?? "").trim() ? vtInt(f["vt_vs"]) : 120;
            if (!(m > 0))
                return this.bad("bo_why_number");
            this.seated = rsEvening(this.tables, [{ id: "1", at: 0, min: m }, { id: "2", at: 0, min: m }], this.parties.map((p) => ({ id: p.name, n: p.n, ok: p.sit })), m);
            return true;
        }
        if (k === "vtread") {
            const p = this.parties[Number(x[0])];
            p?.allergy?.read(x[1] ?? "", v.who);
            return true;
        }
        if (k === "vtnext") {
            const l = this.queue.filter((y) => !y.done), id = this.moved.size ? [...l].sort((a, b) => (this.moved.get(a.id) ?? Infinity) - (this.moved.get(b.id) ?? Infinity))[0]?.id ?? null : amNext(l.map((y) => ({ id: y.id, came: Math.min(y.came, v.now), at: y.at })), v.now);
            if (!id) {
                this.told = [this.t("vt_nobody_yet")];
                return true;
            }
            this.queue.find((y) => y.id === id).done = true;
            this.now1 = id;
            return true;
        }
        if (k === "vtaway") {
            const m = vtTime(f["vt_va"]);
            if (Number.isNaN(m))
                return this.bad("bo_why_time");
            const back = bkAt(v.day, m, v.zone());
            if (back <= v.now)
                return this.bad("bo_why_past");
            this.moved = new Map(amOrder(this.queue.filter((y) => !y.done).map((y) => ({ id: y.id, need: y.need, at: y.at ?? y.came, min: y.min })), back).map((y) => [y.id, y.at]));
            v.said({ ok: true });
            this.told = [this.t("vt_told_new", { n: this.moved.size })];
            delete f["vt_va"];
            return true;
        }
        if (k === "vtcover") {
            this.cover = klCover(this.classes, this.teachers.map((y) => ({ ...y, busy: [] })), (a, b) => (a === b ? 0 : 900));
            return true;
        }
        if (k === "vthome") {
            const child = v.sel("vt_vc", [...new Set(this.pick.map((p) => p.child))]), who = v.sel("vt_vh", [...new Set(this.pick.map((p) => p.who))]), m = new Map();
            for (const p of this.pick)
                (m.get(p.child) ?? m.set(p.child, []).get(p.child)).push({ who: p.who, code: p.code, from: 0, to: Infinity });
            const ok = new KlHome(m, (s) => `#${shaHex(sha256(shaUtf8(s)))}`).go(child, who, (f["vt_vo"] ?? "").trim(), v.now);
            delete f["vt_vo"];
            if (!ok)
                return this.bad("vt_home_no");
            v.note = { ok: true, text: this.t("vt_home_ok", { child, name: who }) };
            return true;
        }
        if (k === "vtpay") {
            const [c, p, b] = ["vt_pc", "vt_pp", "vt_pf"].map((y) => vtInt(f[y] || "0")), m = (y) => v.minor(f[y] || "0"), each = m("vt_pe"), least = m("vt_pl"), bonus = m("vt_pb");
            if ([c, b].some(Number.isNaN) || !(p > 0) || c > p || b > 100 || each === null || least === null || bonus === null)
                return this.bad("bo_why_number");
            this.told = [this.t("vt_pay_is", { amount: this.money(klPay(c, p, { each, least, bonus: b ? bonus : 0, bonus_bp: b * 100 })) })];
            return true;
        }
        if (k === "vtfire") {
            const h = this.halls.find((y) => y.id === v.sel("vt_hh", this.halls.map((y) => y.id))), g = vtInt(f["vt_hg"]), s = vtInt(f["vt_hs"] || "0");
            if (!(g > 0) || Number.isNaN(s))
                return this.bad("bo_why_number");
            const r = sqFire(g, s, h.most, this.halls.filter((y) => y !== h).map((y) => ({ ...y, free: true })));
            if (r.ok)
                this.told = [this.t("vt_fire_ok")];
            else
                this.warn = [`${this.t("vt_fire_over", { n: r.over })}${r.other ? ` ${this.t("vt_fire_other", { hall: r.other })}` : ""}`];
            return true;
        }
        if (k === "vtdamage") {
            const c = v.minor(f["vt_dc"] ?? ""), d = v.minor(f["vt_dp"] || "0"), m = vtInt(f["vt_dm"] || "0"), l = vtInt(f["vt_dl"]);
            if (!c || d === null || Number.isNaN(m) || !(l > 0))
                return this.bad("bo_why_number");
            const proof = v.sel("vt_dx", ["yes", "no"]) === "yes", r = sqDamage(c, m, l, { pays: false, own: 0 }, d, proof);
            this.told = proof ? [this.t("vt_dam_is", { worth: this.money(r.worth), a: this.money(r.from_deposit), b: this.money(r.back) }), ...(r.still ? [this.t("vt_dam_still", { amount: this.money(r.still) })] : [])] : [this.t("vt_dam_no_proof")];
            return true;
        }
        if (k === "vtmarket") {
            const l = (y) => [...new Set((f[y] ?? "").split(/[,;،、]+/).map((z) => z.trim()).filter(Boolean))], n = vtInt(f["vt_mn"]), a = l("vt_ma");
            if (!(n > 0))
                return this.bad("bo_why_number");
            if (!a.length)
                return this.bad("bo_why_name");
            const r = sqMarket(n, l("vt_mr").map((id) => ({ id, comes: true })), a.map((id) => ({ id, none_before: 0 })), v.day, (s) => shaHex(sha256(shaUtf8(s))));
            this.told = [this.t("vt_drawn", { list: r.drawn.join(", ") || "–" }), ...(r.none.length ? [this.t("vt_drawn_none", { list: r.none.join(", ") })] : [])];
            return true;
        }
        return false;
    }
    input(k, value) { if (!k.startsWith("vtgrid:"))
        return false; const [, g, ...r] = k.split(":"); this.grid(g).input(r.join(":"), value); return true; }
    sample(d, z) {
        const u = this.v.unit(), at = (days, m) => bkAt(bkDay(d, days), m, z), day = (n) => bkDay(d, n);
        this.tours = [{ id: "s1", name: "Reef Dive", at: at(1, 540), min: 240, price: 45 * u, places: 8, off: false }, { id: "s2", name: "Reef Dive", at: at(2, 540), min: 240, price: 45 * u, places: 4, off: false }, { id: "s3", name: "Old Town Walk", at: at(1, 630), min: 120, price: 12 * u, places: 14, off: false }];
        this.guests = [["Ama", 2, 3], ["Leo", 2, 5], ["Nia", 2, 2]].map(([name, n, l], i) => ({ id: `sg${i}`, tour: "s1", name: name, n: n, leaves: day(l), paid: 90 * u, back: 0 }));
        this.tables = [2, 2, 4, 6].map((seats, i) => ({ id: String(i + 1), seats }));
        this.parties = [["Ama", 2, ["1"], ""], ["Leo", 4, ["1", "2"], this.t("vt_eg_allergy")], ["Nia", 6, ["2"], ""], ["Kofi", 2, ["1"], ""], ["Zoe", 5, ["1", "2"], ""]].map(([name, n, sit, a]) => ({ name, n, sit, allergy: a ? new RsAllergy(a) : null }));
        this.act("vtseat", []);
        this.queue = [["Ama", 500, 3, 20], ["Leo", null, 3, 15], ["Nia", 480, 2, 20], ["Kofi", 520, 1, 30]].map(([name, m, need, min], i) => ({ id: `sq${i}`, name, at: m === null ? null : at(0, m), came: at(0, 470) + i * 60, need, min, done: false }));
        this.classes = [{ id: "Morning Yoga", from: 420 * 60, to: 480 * 60, place: "1", kind: "yoga", n: 12 }, { id: "Evening Dance", from: 1110 * 60, to: 1170 * 60, place: "1", kind: "dance", n: 16 }, { id: "Everyday French", from: 1080 * 60, to: 1170 * 60, place: "2", kind: "french", n: 10 }];
        this.teachers = [{ id: "Nia", kinds: ["yoga", "dance"], most: 4 }];
        this.cover = null;
        this.act("vtcover", []);
        this.pick = [{ child: "Leo", who: "Ama", code: `#${shaHex(sha256(shaUtf8("4821")))}` }];
        this.halls = [{ id: "A", most: 80 }, { id: "B", most: 150 }];
        this.week = sqDesks(20, [{ id: "A", n: 12, days: 3, wants: [0, 1] }, { id: "B", n: 8, days: 3, wants: [0] }, { id: "C", n: 10, days: 2, wants: [4] }], [0, 1, 2, 3, 4]);
    }
}
