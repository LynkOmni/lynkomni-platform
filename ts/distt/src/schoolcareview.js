/** LynkSchool's care and records pages (build section 9B; catalog/school.v1.json): health notes and what happened, the gate and the
 *  emergency roll call, the bus, meals and lent things, a learner's years and record, and returns to a ministry. Drawn with the parts of
 *  ts/src/schoolview.ts, from schoolcare.ts and schoolyears.ts. The person serving, driving or at the gate sees what to do and never why; no
 *  place where a child is, is ever shown; a flag is never an accusation. Words live in web/office (prefix sch_). */
import { SCHOOL } from "./school.generated.js";
import { LiveSchoolCare } from "./schoolcare.js";
import { LiveSchoolYears } from "./schoolyears.js";
import { randomBelow } from "./emulator.js";
import { alertNoteHtml } from "./alertcard.js";
import { noticeHtml } from "./errorbox.js";
import { shAdd, shEsc } from "./schoolview.js";
import { PlaceBook } from "./placebook.js";
import { PlaceMap } from "./placemap.js";
import { tmPlace } from "./terrmap.js";
import { tkAt, tkLast, tkReplay, tkWays } from "./trackmap.js";
export const SQ_PAGES = ["sch_health", "sch_gate", "sch_bus", "sch_meals", "sch_records", "sch_returns"];
const SQ_KIND = { allergy: "sch_hk_allergy", medicine: "sch_hk_medicine", condition: "sch_hk_condition", vaccination: "sch_hk_vaccination" };
const SQ_HAP = { accident: "sch_ik_accident", behaviour: "sch_ik_behaviour", bullying: "sch_ik_bullying", safeguarding: "sch_ik_safeguarding", property: "sch_ik_property" };
const SQ_OUT = { up: "sch_out_up", repeat: "sch_out_repeat", finished: "sch_out_finished" };
const SQ_RET = { draft: "fc_ps_draft", approved: "fc_ps_approved", sent: "gr_col_sent", accepted: "so_q_accepted", refused: "sc_f_refused" };
const SQ_FIG = { enrolled: "sch_fig_enrolled", joined: "sch_fig_joined", left: "sch_fig_left", sessions_here: "sch_fig_here", sessions_absent: "sch_fig_absent", sessions_excused: "sch_fig_excused", meals: "sch_fig_meals", meals_free: "sch_fig_free" };
const SQ_FLAG = { away: "sch_fl_away", marks: "sch_fl_marks", incidents: "sch_fl_happened" };
const SQ_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const sqParts = (s) => (s ?? "").split(/[,;،、，]/).map((x) => x.trim()).filter(Boolean);
export class SchoolCareView {
    v;
    C;
    Y;
    told = 0;
    look = null;
    lines = null;
    gate = null;
    code = "";
    seen = null;
    pack = null;
    counts = null;
    file = null;
    constructor(v) {
        this.v = v;
        this.C = new LiveSchoolCare(v.E, () => { this.told++; });
        this.Y = new LiveSchoolYears(v.E, this.C, v.t("of_entity_school"), () => Array.from({ length: SCHOOL.years.transcript.code_groups }, () => Array.from({ length: 4 }, () => SQ_LETTERS[randomBelow(SQ_LETTERS.length)]).join("")).join("-"));
    }
    t = (k, x) => this.v.t(k, x);
    draw(page) { return page === "sch_health" ? this.healthPage() : page === "sch_gate" ? this.gatePage() : page === "sch_bus" ? this.busPage() : page === "sch_meals" ? this.mealsPage() : page === "sch_records" ? this.recordsPage() : this.returnsPage(); }
    why(w) {
        const W = { not_agreed: "sch_why_agreed", text_missing: "sch_why_words", may_not_collect: "sch_why_collect", must_not_eat: "sch_why_eat", host: "sch_why_host", kept_away: "sch_why_away", still_missing: "sch_why_missing_people", stops: "sch_why_stops", no_route: "sch_why_stops", someone_on_board: "sch_why_on_board", walk_through: "sch_why_walk", already_running: "sch_why_running", already_out: "sch_why_out", closed: "sch_why_done",
            no_person: "sch_why_learner", no_learner: "sch_why_learner", may_not_ask: "sch_why_ask", card_missing: "sch_why_cards", no_years: "sch_why_years", school_missing: "sch_why_school", does_not_add_up: "sch_why_add", already_made: "sch_why_made", nothing_to_correct: "sch_why_made", no_partner: "sch_why_partner", report_has_errors: "sch_why_file", term: "sch_first", outcome: "sch_why_done" };
        return W[w] ?? null;
    }
    none() { return `<p class="note">${shEsc(this.t("so_none"))}</p>`; }
    note(text) { return `<p class="note">${shEsc(text)}</p>`; }
    link(act, word) { return this.v.btn(act, word, "link"); }
    bold(name, under = "") { return `<span class="sch-who"><strong dir="auto">${shEsc(name)}</strong>${under ? `<br><span class="note" dir="auto">${shEsc(under)}</span>` : ""}</span>`; }
    area(id, key, label, eg, rows = 2) { return `<label class="of-field" for="${id}"><span>${shEsc(this.t(label))}</span><textarea class="of-note" id="${id}" rows="${rows}" data-draft data-in="of:sch:f:${key}" placeholder="${shEsc(this.t("of_grid_eg", { x: eg }))}">${shEsc(this.v.f[key] ?? "")}</textarea></label>`; }
    all() { return this.v.E.learners.filter((l) => l.state === "enrolled").map((l) => [l.id, l.name]); }
    learner(id, key) { return this.v.select(id, key, "sch_learner", this.all()); }
    clock(t) { const m = Math.floor((((t + this.v.c.offset()) % 86_400) + 86_400) % 86_400 / 60); return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; }
    day(t) { return new Date((t + this.v.c.offset()) * 1000).toISOString().slice(0, 10); }
    yn() { return [["", this.t("acl_no")], ["y", this.t("acl_yes")]]; }
    asked(learner) { return this.v.E.guardians.find((g) => g.learner === learner && g.limit === "none")?.person ?? learner; }
    // ---- health and what happened ----
    healthPage() {
        const v = this.v, E = v.E, C = this.C, l = this.look, may = E.can(v.who, SCHOOL.care.health.write), read = C.read(v.who);
        const seen = !l ? "" : !l.ok ? noticeHtml(this.t, { level: "info", text: this.t("sch_no_look") }) : l.full ? (l.full.length ? v.table(["acl_col_journal_kind", "sch_note_what", "sch_note_do"], l.full.map((n) => [shEsc(this.t(SQ_KIND[n.kind])), `<span dir="auto">${shEsc(n.what)}</span>`, `<strong dir="auto">${shEsc(n.act)}</strong>`])) : this.none()) : l.act.length ? `<h3>${shEsc(this.t("sch_note_do"))}</h3><ul class="rows">${l.act.map((x) => `<li><strong dir="auto">${shEsc(x)}</strong></li>`).join("")}</ul>` : this.none();
        const rows = [...read].reverse().map((r) => [`${shEsc(this.t(SQ_HAP[r.kind]))}<br><span class="note">${shEsc(`${this.day(r.t)} · ${this.clock(r.t)}`)}</span>`, shEsc(r.about.map((x) => v.name(x)).join(", ") || "–"), `<span dir="auto">${shEsc(r.facts)}</span><br><span class="note">${shEsc(v.name(r.by))}</span>`, r.closed ? `${shEsc(this.t("fc_cat_closed"))}<br><span class="note" dir="auto">${shEsc(`${v.name(r.closed.by)}: ${r.closed.text}`)}</span>` : this.link(`care:close:${r.id}`, "sch_close")]);
        const line = E.can(v.who, SCHOOL.care.incidents.private_read) && C.line.length ? v.section(this.t("sch_line"), `${this.note(this.t("sch_line_rule"))}${this.lines ? `<ul class="rows">${this.lines.map((x) => `<li><span dir="auto">${shEsc(x.text)}</span></li>`).join("")}</ul>` : `<div class="acl-acts">${v.btn("care:line", "sch_line_read", "secondary", { n: C.line.filter((x) => !x.seen).length })}</div>`}`) : "";
        return `${v.top("sch_health")}${v.section(this.t("sch_notes"), `<div class="acl-form">${this.learner("sqHL", "hl")}</div><div class="acl-acts">${v.btn("care:look", "sc_show")}</div>${seen}
      ${may ? `<h3>${shEsc(this.t("sch_add_note"))}</h3><div class="acl-form">${v.select("sqHK", "nkind", "acl_col_journal_kind", SCHOOL.care.health.kinds.map((k) => [k, this.t(SQ_KIND[k])]))}${v.field("sqHW", "nwhat", "sch_note_what", this.t("sch_note_what_eg"))}${v.field("sqHA", "nact", "sch_note_do", this.t("sch_note_do_eg"))}${v.field("sqHF", "nfoods", "sch_foods", this.t("sch_foods_eg"))}</div><div class="acl-acts">${v.btn("care:note", "acl_save", "primary")}${v.btn("care:agree:health", "sch_agreed_health")}</div>` : ""}`)}
      ${v.section(this.t("sch_happened"), `${rows.length ? `${v.table(["acl_col_journal_kind", "of_page_sch_learners", "sch_facts", "of_col_state"], rows)}${read.some((r) => !r.closed) ? this.area("sqCT", "ctext", "sch_close_words", this.t("sch_close_eg")) : ""}` : this.none()}
      <h3>${shEsc(this.t("sch_write_up"))}</h3><div class="acl-form">${v.select("sqIK", "ikind", "acl_col_journal_kind", SCHOOL.care.incidents.kinds.map((k) => [k, this.t(SQ_HAP[k])]))}${v.select("sqIL", "ilearner", "sch_learner", [["", "–"], ...this.all()])}${v.select("sqIS", "istaff", "sch_about_staff", [["", "–"], ...E.staff.map((s) => [s.id, s.name])])}</div>${this.area("sqIF", "ifacts", "sch_facts", this.t("sch_facts_eg"))}<div class="acl-acts">${v.btn("care:report", "acl_save", "primary")}</div>`)}${line}`;
    }
    // ---- the gate and the roll call ----
    who(id, kind) { return kind === "visitor" ? this.C.visits.find((x) => x.id === id)?.name ?? id : this.v.name(id); }
    gatePage() {
        const v = this.v, E = v.E, C = this.C, live = C.rolls.find((r) => !r.ended), last = C.rolls.at(-1), miss = live ? live.list.filter((x) => !x.found) : [];
        const roll = live ? `${miss.length ? alertNoteHtml(this.t, { word: "urgent", text: this.t("sch_roll_left", { n: miss.length, all: live.list.length }), how: this.t("sch_roll_how") }) : noticeHtml(this.t, { level: "success", text: this.t("sch_roll_all", { n: live.list.length }) })}
        ${miss.length ? v.table(["crl_f_name", "acl_col_journal_kind", "of_col_action"], miss.map((x) => [this.bold(this.who(x.id, x.kind)), shEsc(this.t(x.kind === "learner" ? "sch_learner" : x.kind === "staff" ? "fw_role_staff" : "sch_visitor")), v.btn(`gate:found:${x.id}`, "sch_seen")])) : ""}${miss.length ? this.area("sqRT", "rtext", "sch_roll_words", this.t("sch_roll_eg")) : ""}<div class="acl-acts">${v.btn("gate:end", "sch_roll_end", miss.length ? "secondary" : "primary")}</div>`
            : `${last ? this.note(this.t("sch_roll_last", { time: this.clock(last.t), n: last.list.filter((x) => x.found).length, all: last.list.length })) : ""}<div class="acl-acts">${v.btn("gate:roll", "sch_roll_start", "primary")}</div>`;
        const inside = C.visits.filter((x) => x.out === null), pairs = E.guardians.filter((g) => g.limit === "none").map((g) => [`${g.learner}|${g.person}`, `${v.name(g.learner)} · ${g.person}`]);
        return `${v.top("sch_gate")}${v.section(this.t("sch_roll"), roll)}
      ${v.section(this.t("sch_early"), `${this.gate ? (this.gate.ok ? noticeHtml(this.t, { level: "success", text: this.gate.text }) : alertNoteHtml(this.t, { word: "please_check", text: this.gate.text, how: this.t("sch_gate_no_how") })) : ""}<div class="acl-form">${this.learner("sqGL", "glearner")}${v.field("sqGP", "gperson", "sch_with_whom", "Nadia")}</div><div class="acl-acts">${v.btn("gate:home", "sch_gate_go", "primary")}</div>
        ${C.gone.length ? `<ul class="rows">${C.gone.map((g) => `<li><span dir="auto">${shEsc(`${v.name(g.learner)} · ${g.to}`)}</span><span>${shEsc(this.clock(g.t))}</span></li>`).join("")}</ul>` : ""}
        <h3>${shEsc(this.t("sch_may_fetch"))}</h3><div class="acl-form">${v.select("sqGN", "npair", "sch_named_by", pairs)}${v.field("sqGW", "nperson", "crl_f_name", "Marta")}</div><div class="acl-acts">${v.btn("gate:name", "acl_save")}</div>`)}
      ${v.section(this.t("sch_visitors"), `${inside.length ? v.table(["crl_f_name", "sch_comes_to", "sc_col_in", "of_col_action"], inside.map((x) => [this.bold(x.name), shEsc(v.name(x.host)), shEsc(this.clock(x.in)), this.link(`gate:out:${x.id}`, "sch_gone_out")])) : this.none()}<div class="acl-form">${v.field("sqVN", "vname", "crl_f_name", "Lin")}${v.select("sqVH", "vhost", "sch_comes_to", E.staff.map((s) => [s.id, s.name]))}</div><div class="acl-acts">${v.btn("gate:in", "sch_let_in")}${v.btn("gate:me:in", "sch_i_am_in")}${v.btn("gate:me:out", "sch_i_go")}</div>`)}`;
    }
    // ---- the bus ----
    /** The sample bus: a position a minute from the first stop to the school, or the other way round. */
    sampleWay(trip, there) {
        const a = [-1_270_000, 36_800_000], b = [-1_286_400, 36_817_200], now = this.v.E.now(), at = (i) => there ? Math.min(1, i / 10) : 1 - i / 12;
        this.C.busHeard(trip, Array.from({ length: there ? 13 : 7 }, (_, i, n = there ? 13 : 7) => ({ device: "bus", seq: i, t: now - (n - 1 - i) * 60, lat: Math.round(a[0] + (b[0] - a[0]) * at(i)), lon: Math.round(a[1] + (b[1] - a[1]) * at(i)), acc_m: 8, state: "ok" })));
    }
    route() { const f = this.v.f; if (!this.C.routes.some((r) => r.id === f["route"]))
        f["route"] = this.C.routes[0]?.id ?? ""; return this.C.routes.find((r) => r.id === f["route"]); }
    own_book = new PlaceBook();
    get book() { return this.v.c.places ?? this.own_book; }
    chart = new PlaceMap((k, x) => this.t(k, x), "of:sch", "schMap", () => this.book, () => this.onMap());
    /** The stops, the school's grounds and the bus itself while its trip runs; never a learner, and never for a guardian. */
    onMap() {
        const C = this.C, v = this.v, r = this.route();
        if (!r || !(v.E.can(v.who, SCHOOL.care.bus.run) || v.E.can(v.who, SCHOOL.care.bus.plan)))
            return null;
        const x = C.trips.find((y) => y.route === r.id && !y.ended), way = x ? C.busWay(x.id, v.who) : [], last = tkLast(way), g = C.ground, n = (i) => r.riders.filter((y) => y.stop === i).length;
        const marks = [...(last ? [{ key: "bus", at: tkAt(last), layer: "bus", place: "", text: r.name, name: `${r.name}, ${this.t("of_page_sch_bus")}` }] : []), ...r.stops.map((s, i) => ({ key: `s${i}`, layer: "stops", place: s, text: s, name: `${s}, ${this.t("sch_riders")}: ${n(i)}` }))];
        return { title: "schm_title", rule: "schm_rule", marks, ways: tkWays(way), lines: r.stops.slice(1).map((s, i) => ({ from: r.stops[i], to: s, gap: true })), zones: g ? [{ zone: { shape: "circle", lat: g.at[0], lon: g.at[1], radius_m: g.radius_m }, layer: "ground" }] : [], replay: tkReplay(way), look: g ? [g.at] : [],
            layers: [{ id: "bus", name: this.t("of_page_sch_bus") }, { id: "stops", name: this.t("schm_stops") }, { id: "ground", name: this.t("schm_ground") }],
            card: (k) => (k === "bus" ? `<p><strong>${shEsc(r.name)}</strong>${last ? ` · ${shEsc(this.clock(last.t))}` : ""}${x && C.atSchool(x.id, v.who) ? `<br>${shEsc(this.t("schm_here"))}` : ""}</p>` : `<p><strong dir="auto">${shEsc(r.stops[Number(k.slice(1))] ?? "")}</strong><br><span class="note">${shEsc(`${this.t("sch_riders")}: ${n(Number(k.slice(1)))}`)}</span></p>`) };
    }
    busPage() {
        const v = this.v, C = this.C, r = this.route(), x = C.trips.find((t) => t.route === r?.id && !t.ended), home = x?.way === "home";
        const rows = !x || !r ? [] : [...r.riders].sort((a, b) => a.stop - b.stop).map((y) => {
            const on = x.on[y.learner], off = x.off[y.learner], who = `to_${y.learner}`, may = [...v.E.guardians.filter((g) => g.learner === y.learner).map((g) => g.person), ...C.collectors.filter((c) => c.learner === y.learner).map((c) => c.person)].filter((p) => C.mayCollect(y.learner, p));
            const sel = on && !off && home && !y.alone ? `<select aria-label="${shEsc(`${this.t("sch_fetched_by")} · ${v.name(y.learner)}`)}" data-in="of:sch:f:${who}">${[["", "–"], ...may.map((p) => [p, p])].map(([a, b]) => `<option value="${shEsc(a)}"${a === (v.f[who] ?? "") ? " selected" : ""}>${shEsc(b)}</option>`).join("")}</select>` : "";
            return [this.bold(v.name(y.learner)), `<span dir="auto">${shEsc(r.stops[y.stop])}</span>`, shEsc(off ? `${this.t("sch_off")} ${this.clock(off.t)}${off.to ? ` · ${off.to}` : ""}` : on ? `${this.t("sch_on")} ${this.clock(on.t)}` : this.t("sch_not_on")), off ? "" : on ? `${sel}<div class="acl-acts">${v.btn(`bus:off:${y.learner}`, "sch_tick_off")}</div>` : v.btn(`bus:on:${y.learner}`, "sch_tick_on")];
        });
        const trip = !r ? "" : x ? `${this.note(`${this.t(home ? "sch_way_home" : "sch_way_school")} · ${this.clock(x.started)} · ${this.t("sch_on_board", { n: C.onBoard(x.id).length })}`)}${v.table(["sch_learner", "sch_bus_stop", "of_col_state", "of_col_action"], rows)}<div class="acl-acts">${v.btn("bus:end", "sch_bus_empty", "primary")}</div>`
            : `<div class="acl-acts">${v.btn("bus:go:to_school", "sch_start_school", "primary")}${v.btn("bus:go:home", "sch_start_home", "primary")}</div>`;
        return `${v.top("sch_bus")}${C.routes.length > 1 ? `<div class="acl-form">${v.select("sqBR", "route", "sch_route", C.routes.map((y) => [y.id, y.name]))}</div>` : ""}${r ? v.section(r.name, `${trip}${this.told ? this.note(this.t("sch_told", { n: this.told })) : ""}`) : this.none()}
      ${this.chart.html()}${v.section(this.t("schm_ground"), `<div class="acl-form">${v.field("sqGA", "gat", "schm_middle", "-1.2864, 36.8172")}${v.field("sqGR", "gfar", "schm_far", "150")}</div><div class="acl-acts">${v.btn("bus:ground", "acl_save")}</div>`)}
      ${r ? v.section(this.t("sch_riders"), `${r.riders.length && !x ? `<ul class="rows">${r.riders.map((y) => `<li><span dir="auto">${shEsc(`${v.name(y.learner)} · ${r.stops[y.stop]}`)}</span><span>${y.alone ? shEsc(this.t("sch_alone")) : ""}</span></li>`).join("")}</ul>` : ""}<div class="acl-form">${this.learner("sqBL", "blearner")}${v.select("sqBS", "bstop", "sch_bus_stop", r.stops.map((s, i) => [String(i), s]))}${v.select("sqBA", "balone", "sch_alone", this.yn())}</div><div class="acl-acts">${v.btn("bus:rider", "acl_save")}${v.btn("care:agree:bus", "sch_agreed_bus")}</div>`) : ""}
      ${v.section(this.t("sch_add_route"), `<div class="acl-form">${v.field("sqBN", "rtname", "crl_f_name", this.t("sch_route_eg"))}${v.field("sqBT", "rtstops", "sch_stops_field", this.t("sch_stops_eg"))}</div><div class="acl-acts">${v.btn("bus:route", "acl_save")}</div>`)}`;
    }
    // ---- meals and lent things ----
    mealsPage() {
        const v = this.v, E = v.E, C = this.C, cls = v.cls(), foods = sqParts(v.f["foods"]), sit = (v.f["sitting"] ||= "lunch"), day = v.c.today, mayServe = E.can(v.who, SCHOOL.care.meals.serve);
        const rows = E.roll(cls).map((l) => { const c = C.counter(l.id, sit, foods); return [this.bold(l.name), c.avoid.length ? `<strong dir="auto">${shEsc(c.avoid.join(", "))}</strong>` : "–", shEsc(!c.serve ? this.t("sch_other_meal") : c.again ? this.t("sch_had_one") : "–"), mayServe && c.serve ? v.btn(`meal:serve:${l.id}`, c.again ? "sch_serve_again" : "sch_serve") : ""]; });
        const total = C.mealTotals(day, day), out = C.loans.filter((l) => !l.back).map((l) => [`<strong dir="auto">${shEsc(l.item)}</strong>`, shEsc(v.name(l.learner)), shEsc(l.due), shEsc(l.lost ? this.t("wh_r_lost") : l.due < day ? this.t("of_case_late") : "–"), `${this.link(`loan:back:${l.id}`, "sch_came_back")}${l.lost ? "" : ` ${this.link(`loan:lost:${l.id}`, "sch_is_lost")}`}`]);
        return `${v.top("sch_meals")}${v.section(this.t("ex_cat_meals"), `<div class="acl-form">${v.select("sqMC", "cls", "sch_class", v.classes())}${v.select("sqMS", "sitting", "sch_sitting", [["breakfast", this.t("ex_meal_breakfast")], ["lunch", this.t("ex_meal_lunch")], ["dinner", this.t("ex_meal_dinner")]])}${v.field("sqMF", "foods", "sch_on_menu", this.t("sch_menu_eg"))}</div>${rows.length ? v.table(["sch_learner", "sch_must_not", "of_col_state", "of_col_action"], rows) : this.none()}${this.note(this.t("sch_served_today", { n: total.served }))}`)}
      ${v.section(this.t("sch_lent"), `${out.length ? v.table(["acl_f_item", "sch_learner", "sch_back_by", "of_col_state", "of_col_action"], out) : this.none()}<div class="acl-form">${v.field("sqLI", "litem", "acl_f_item", this.t("sch_item_eg"))}${this.learner("sqLL", "llearner")}${v.field("sqLD", "ldue", "sch_back_by", shAdd(day, 14), "numeric")}</div><div class="acl-acts">${v.btn("loan:give", "sch_lend", "primary")}</div>`)}`;
    }
    // ---- a learner's years and record ----
    recordsPage() {
        const v = this.v, E = v.E, Y = this.Y, all = E.learners.filter((l) => l.state !== "applied").map((l) => [l.id, l.name]), pick = v.select("sqYL", "yl", "sch_learner", all), id = v.f["yl"] ?? "", l = E.learner(id), years = Y.history(id), terms = [...E.terms].sort((a, b) => (a.from < b.from ? -1 : 1)).map((x) => [x.id, x.name]);
        if (!l || !terms.length)
            return `${v.top("sch_records")}${this.note(this.t("sch_first"))}`;
        const recs = Y.records.filter((r) => r.learner === id), ask = E.guardians.filter((g) => g.learner === id && g.limit === "none").map((g) => [g.person, g.person]);
        if (l.adult)
            ask.unshift([l.id, l.name]);
        const flags = Y.flags.filter((f) => f.for === v.who && !f.done), other = E.classes.filter((c) => c.id !== l.cls).map((c) => [c.id, c.name]);
        const told = this.seen ? noticeHtml(this.t, { level: this.seen[0] === "ok" ? "success" : "warning", text: this.seen[1], ...(this.seen[0] === "ok" ? {} : { how: this.t("sch_code_how") }) }) : "";
        return `${v.top("sch_records")}<div class="acl-form">${pick}</div>
      ${years.length ? v.table(["of_col_year", "sch_class", "sch_marks_col", "sch_here_col", "sch_outcome"], years.map((y) => [shEsc(y.year), shEsc(y.cls || "–"), shEsc(y.subjects.map((s) => `${s.subject} ${v.c.share(s.bp)}`).join(", ")), shEsc(y.here_bp === null ? "–" : v.c.share(y.here_bp)), `${shEsc(this.t(SQ_OUT[y.outcome]))}${y.reason ? `<br><span class="note" dir="auto">${shEsc(y.reason)}</span>` : ""}`])) + this.note(this.t("sch_average", { share: v.c.share(Y.average(id) ?? 0) })) : this.none()}
      ${v.section(this.t("sch_close_year"), `<div class="acl-form">${v.field("sqYY", "yyear", "of_col_year", "2026/27")}${v.select("sqYF", "yfrom", "sch_first_term", terms)}${v.select("sqYT", "yto", "sch_last_term", terms)}${v.select("sqYO", "yout", "sch_outcome", SCHOOL.years.year_end.outcomes.map((o) => [o, this.t(SQ_OUT[o])]))}${v.select("sqYN", "ynext", "sch_next_class", other.length ? other : [["", "–"]])}${v.field("sqYR", "ywhy", "acl_f_reason", this.t("sch_repeat_eg"))}</div><div class="acl-acts">${v.btn("rec:close", "sch_close_year", "primary")}</div>`)}
      ${v.section(this.t("sch_record"), `${this.code ? noticeHtml(this.t, { level: "success", text: this.t("sch_code_once", { code: this.code }) }) : ""}${recs.length ? v.table(["of_col_date", "of_page_sch_records", "of_col_state", "of_col_action"], recs.map((r) => [shEsc(r.issued), shEsc(r.years.map((y) => y.year).join(", ")), r.cancelled ? `${shEsc(this.t("rv_st_cancelled"))}<br><span class="note" dir="auto">${shEsc(r.cancelled.reason)}</span>` : shEsc(this.t("sch_valid")), r.cancelled ? "" : this.link(`rec:cancel:${r.id}`, "sch_cancel_record")])) : ""}
        <div class="acl-form">${ask.length ? v.select("sqRA", "rask", "sch_asked_by", ask) : ""}${recs.some((r) => !r.cancelled) ? v.field("sqRW", "rwhy", "acl_f_reason", this.t("sch_cancel_eg")) : ""}</div><div class="acl-acts">${v.btn("rec:issue", "sch_issue", "primary")}</div>
        <h3>${shEsc(this.t("sch_check_code"))}</h3>${told}<div class="acl-form">${v.field("sqRC", "rcode", "sch_code_f", "K7QM-2XWP-9DRT")}</div><div class="acl-acts">${v.btn("rec:check", "fc_check")}</div>`)}
      ${v.section(this.t("sch_move"), `${this.pack && this.pack.learner === l.name ? `${noticeHtml(this.t, { level: "success", text: this.t("sch_pack_ready") })}<ul class="rows"><li><span>${shEsc(this.t("of_page_sch_records"))}</span><span>${this.pack.years.length}</span></li><li><span>${shEsc(this.t("of_page_sch_cards"))}</span><span>${this.pack.cards.length}</span></li><li><span>${shEsc(this.t("sch_notes"))}</span><span>${this.pack.health ? this.pack.health.length : "–"}</span></li><li><span>${shEsc(this.t("sch_seal"))}</span><span dir="ltr">${shEsc(this.pack.print.slice(0, 16))}</span></li></ul>` : ""}<div class="acl-form">${v.field("sqPS", "pto", "sch_new_school", "Bay School")}${v.select("sqPH", "phealth", "sch_with_health", this.yn())}</div><div class="acl-acts">${v.btn("rec:pack", "sch_make_pack")}</div>`)}
      ${v.section(this.t("sch_help_look"), `${flags.length ? v.table(["sch_learner", "of_credit_reason", "of_col_action"], flags.map((f) => [this.bold(v.name(f.learner)), shEsc(f.reasons.map((r) => this.t(SQ_FLAG[r.what], r.what === "marks" ? { share: v.c.share(r.n) } : { n: r.n })).join(" · ")), `${this.link(`rec:did:${f.id}`, "sch_i_helped")} ${this.link(`rec:fine:${f.id}`, "sch_not_needed")}`])) + this.area("sqFT", "ftext", "sch_did_words", this.t("sch_did_eg")) : this.none()}<div class="acl-acts">${v.btn("rec:look", "sch_look_now")}</div>`)}`;
    }
    // ---- returns, clashes and moving in ----
    figure(k) { return k.startsWith("class:") ? `${this.t("sch_class")} ${k.slice(6)}` : this.t(SQ_FIG[k] ?? "sch_fig_enrolled"); }
    returnsPage() {
        const v = this.v, E = v.E, Y = this.Y, r = Y.returns.find((x) => x.id === v.f["ret"]) ?? Y.returns.at(-1), bad = r && r.state === "draft" ? Y.problems(r.id) : [], wait = Y.clashes.filter((c) => !c.settled), trace = r ? (k) => Y.counts(v.who, r.id, k) !== null : () => false;
        const one = !r ? this.none() : `${Y.returns.length > 1 ? `<div class="acl-form">${v.select("sqTR", "ret", "sch_return", Y.returns.map((x) => [x.id, `${x.name} · ${this.t(SQ_RET[x.state])}`]))}</div>` : ""}${this.note(`${r.name} · ${E.term(r.term)?.name ?? ""} · ${r.made} · ${this.t(SQ_RET[r.state])}${r.approved_by ? ` · ${this.t("sch_approved_by", { name: v.name(r.approved_by) })}` : ""}`)}
      ${bad.map((b) => noticeHtml(this.t, { level: "warning", text: this.t(`sch_bad_${b.what}`, { n: b.n }), how: this.t("sch_bad_how") })).join("")}
      ${v.table(["bd_col_figure", "of_total", "of_col_action"], r.lines.map((l) => [shEsc(this.figure(l.figure)), String(l.total), l.total && trace(l.figure) ? this.link(`ret:who:${l.figure}`, "sch_who_counts") : ""]), [1])}${this.counts ? this.note(`${this.figure(this.counts.figure)}: ${this.counts.list.map((x) => v.name(x)).join(", ")}`) : ""}
      ${r.state === "draft" ? `<div class="acl-form">${bad.length ? v.field("sqTW", "rwords", "sch_why_ok", this.t("sch_why_ok_eg")) : ""}</div><div class="acl-acts">${v.btn(`ret:ok:${r.id}`, "of_do_approve", "primary")}</div>` : r.state === "approved" ? `<div class="acl-acts">${v.btn(`ret:send:${r.id}`, "gr_step_send", "primary")}</div>` : `<div class="acl-acts">${v.btn(`ret:fix:${r.id}`, "sch_correct")}</div>`}`;
        const mark = (s) => (["present", "late", "absent", "excused"].includes(s) ? v.hereWord(s) : s);
        const clash = wait.length ? v.section(this.t("sch_differ"), `${this.note(this.t("sch_differ_rule"))}${v.table(["sch_learner", "sch_kept_now", "sch_other_says", "of_col_action"], wait.map((c) => [this.bold(v.name(c.op.a.learner), "day" in c.op.a ? c.op.a.day : ""), shEsc(mark(c.kept)), `${shEsc("mark" in c.op.a ? mark(c.op.a.mark) : String(c.op.a.points))}<br><span class="note">${shEsc(v.name(c.op.by))}</span>`, `${this.link(`ret:keep:${c.id}`, "sch_keep_this")} ${this.link(`ret:take:${c.id}`, "sch_take_other")}`]))}<div class="acl-form">${v.field("sqXR", "xwhy", "acl_f_reason", this.t("sch_differ_eg"))}</div>`) : "";
        const report = this.file ? (this.file.length ? v.table(["of_col_row", "of_col_column", "of_col_problem"], this.file.map((e) => [String(e.row), `<span dir="ltr">${shEsc(e.column.replace(/_/g, " "))}</span>`, shEsc(this.t(`of_issue_${e.issue}`))])) : noticeHtml(this.t, { level: "success", text: this.t("sch_file_ok") })) : "";
        return `${v.top("sch_returns")}${one}${v.section(this.t("sch_make_return"), E.terms.length ? `<div class="acl-form">${v.field("sqTN", "tnname", "crl_f_name", this.t("sch_return_eg"))}${v.select("sqTT", "tterm", "fa_col_term", E.terms.map((x) => [x.id, x.name]))}</div><div class="acl-acts">${v.btn("ret:make", "sch_make_return", "primary")}</div>` : this.note(this.t("sch_first")))}${clash}
      ${v.section(this.t("of_page_ent_movein"), `${this.note(this.t("sch_movein_rule"))}<div class="acl-form">${v.select("sqMK", "mkind", "acl_col_journal_kind", [["learners", this.t("sch_learners")], ["past_marks", this.t("sch_past_marks")]])}</div>${this.area("sqMV", "mfile", "sch_paste", v.f["mkind"] === "past_marks" ? "learner ref, year, subject, mark" : "ref, name, class, start on, guardian ref", 4)}${report}<div class="acl-acts">${v.btn("ret:check", "fc_check")}${v.btn("ret:movein", "of_page_ent_movein", "primary")}</div>`)}`;
    }
    typed() { const L = (this.v.f["mfile"] ?? "").replace(/\r/g, "").split("\n").filter((x) => x.trim()).map((x) => (x.includes("\t") ? x.split("\t") : x.split(",")).map((c) => c.trim())); return { head: (L[0] ?? []).map((x) => x.toLowerCase().replace(/\s+/g, "_")), rows: L.slice(1) }; }
    act(rest) {
        const [k = "", a = "", ...more] = rest.split(":"), b = more.join(":"), v = this.v, f = v.f, C = this.C, Y = this.Y, E = v.E, clear = (...ks) => { for (const x of ks)
            f[x] = ""; }, trip = C.trips.find((t) => t.route === f["route"] && !t.ended)?.id ?? "";
        if (!["care", "gate", "bus", "meal", "loan", "rec", "ret"].includes(k))
            return false;
        v.note = null;
        const ok = (r, ...ks) => { if (v.said(r))
            clear(...ks); };
        if (k === "care") {
            if (a === "look") {
                const h = C.health(v.who, f["hl"] ?? "");
                this.look = { learner: f["hl"] ?? "", full: h?.full ?? null, act: h?.act ?? [], ok: !!h };
            }
            else if (a === "agree") {
                const l = b === "bus" ? f["blearner"] ?? "" : f["hl"] ?? "", g = this.asked(l);
                if (v.said(C.agree(g, l, b === "bus" ? "bus" : "health")))
                    v.note = { ok: true, text: this.t("sch_agreed_kept", { name: E.learner(g)?.name ?? g }) };
            }
            else if (a === "note") {
                ok(C.addNote(v.who, { learner: f["hl"] ?? "", kind: f["nkind"], what: f["nwhat"] ?? "", act: f["nact"] ?? "", foods: sqParts(f["nfoods"]) }), "nwhat", "nact", "nfoods");
                this.look = null;
            }
            else if (a === "report")
                ok(C.report(v.who, { kind: f["ikind"], about: f["ilearner"] ? [f["ilearner"]] : [], staff: f["istaff"] ? [f["istaff"]] : [], facts: f["ifacts"] ?? "" }), "ifacts", "ilearner", "istaff");
            else if (a === "close")
                ok(C.close(v.who, b, f["ctext"] ?? ""), "ctext");
            else if (a === "line")
                this.lines = C.hear(v.who);
        }
        else if (k === "gate") {
            const live = C.rolls.find((r) => !r.ended)?.id ?? "";
            this.gate = null;
            if (a === "roll")
                v.said(C.startRoll(v.who));
            else if (a === "found")
                v.said(C.found(live, v.who, b));
            else if (a === "end")
                ok(C.endRoll(live, v.who, f["rtext"] ?? ""), "rtext");
            else if (a === "in")
                ok(C.visitIn(v.who, f["vname"] ?? "", f["vhost"] ?? ""), "vname");
            else if (a === "out")
                v.said(C.visitOut(v.who, b));
            else if (a === "me")
                v.said(C.staffIn(v.who, b === "in"));
            else if (a === "name") {
                const [l = "", g = ""] = (f["npair"] ?? "").split("|");
                ok(C.name(g, l, (f["nperson"] ?? "").trim()), "nperson");
            }
            else if (a === "home") {
                const p = (f["gperson"] ?? "").trim(), r = C.goHome(v.who, f["glearner"] ?? "", p);
                if (r.ok || r.why === "may_not_collect") {
                    this.gate = { ok: r.ok, text: this.t(r.ok ? "sch_gate_yes" : "sch_gate_no", { name: v.name(f["glearner"] ?? "") }) };
                    if (r.ok)
                        clear("gperson");
                }
                else
                    v.said(r);
            }
        }
        else if (k === "bus") {
            if (a === "go") {
                const s = C.startTrip(v.who, f["route"] ?? "", b === "home" ? "home" : "to_school");
                v.said(s);
                if (s.ok && v.sampleOn)
                    this.sampleWay(s.id, b !== "home");
            }
            else if (a === "ground") {
                const m = /^\d{1,4}$/.test((f["gfar"] ?? "").trim()) ? Number(f["gfar"]) : NaN;
                ok(C.setGround(v.who, tmPlace(f["gat"] ?? ""), m), "gat", "gfar");
            }
            else if (a === "on")
                v.said(C.getOn(trip, v.who, b));
            else if (a === "off")
                v.said(C.getOff(trip, v.who, b, f[`to_${b}`] ?? ""));
            else if (a === "end")
                v.said(C.endTrip(trip, v.who, true), "sch_trip_done");
            else if (a === "rider")
                v.said(C.addRider(v.who, f["route"] ?? "", f["blearner"] ?? "", Number(f["bstop"] ?? "0"), f["balone"] === "y"));
            else if (a === "route") {
                const r = C.addRoute(v.who, f["rtname"] ?? "", sqParts(f["rtstops"]));
                if (r.ok)
                    f["route"] = r.id;
                ok(r, "rtname", "rtstops");
            }
        }
        else if (k === "meal")
            v.said(C.serve(v.who, b, f["sitting"] || "lunch", sqParts(f["foods"])), "sch_served");
        else if (k === "loan") {
            if (a === "give")
                ok(C.lend(v.who, f["litem"] ?? "", f["llearner"] ?? "", (f["ldue"] ?? "").trim()), "litem", "ldue");
            else
                v.said(C.giveBack(v.who, b, a === "lost"));
        }
        else if (k === "rec") {
            const l = f["yl"] ?? "";
            this.code = "";
            this.seen = null;
            if (a === "close") {
                const T = [...E.terms].sort((x, y) => (x.from < y.from ? -1 : 1)).map((x) => x.id), i = T.indexOf(f["yfrom"] ?? ""), j = T.indexOf(f["yto"] ?? "");
                ok(Y.closeYear(v.who, l, (f["yyear"] ?? "").trim(), i <= j ? T.slice(i, j + 1) : [], f["yout"], f["ynext"] ?? "", f["ywhy"] ?? ""), "ywhy");
            }
            else if (a === "issue") {
                const r = Y.issue(v.who, l, f["rask"] ?? "");
                if (v.said(r))
                    this.code = r.code;
            }
            else if (a === "cancel")
                ok(Y.cancel(v.who, b, f["rwhy"] ?? ""), "rwhy");
            else if (a === "check") {
                const r = Y.check(f["rcode"] ?? "");
                this.seen = !r.real ? ["no", this.t("sch_code_unknown")] : !r.valid ? ["no", this.t("sch_code_cancelled")] : ["ok", this.t("sch_code_real", { list: r.years.join(", "), day: r.issued })];
            }
            else if (a === "pack") {
                const r = Y.pack(v.who, l, f["pto"] ?? "", this.asked(l), f["phealth"] === "y");
                if (v.said(r))
                    this.pack = r.pack;
            }
            else if (a === "look") {
                const T = [...E.terms].sort((x, y) => (x.from < y.from ? -1 : 1)), now = v.termNow(), i = T.findIndex((x) => x.id === now?.id);
                if (!E.can(v.who, SCHOOL.years.early.look))
                    v.said({ ok: false, why: "not_allowed" });
                else {
                    const n = Y.look(now?.id ?? "", T[i - 1]?.id ?? "", v.who).length;
                    v.note = { ok: true, text: this.t("sch_looked", { n }) };
                }
            }
            else if (a === "did" || a === "fine")
                ok(Y.done(b, v.who, a === "did", f["ftext"] ?? ""), "ftext");
        }
        else {
            this.counts = a === "who" ? { figure: b, list: Y.counts(v.who, (Y.returns.find((x) => x.id === f["ret"]) ?? Y.returns.at(-1))?.id ?? "", b) ?? [] } : null;
            if (a !== "check" && a !== "movein")
                this.file = null;
            if (a === "make") {
                const r = Y.makeReturn(v.who, f["tnname"] ?? "", f["tterm"] ?? "");
                if (r.ok)
                    f["ret"] = r.id;
                ok(r, "tnname");
            }
            else if (a === "ok")
                ok(Y.approveReturn(b, v.who, f["rwords"] ?? ""), "rwords");
            else if (a === "send")
                v.said(Y.send(b, v.who), "gr_col_sent");
            else if (a === "fix") {
                const o = Y.returns.find((x) => x.id === b), r = Y.makeReturn(v.who, o?.name ?? "", o?.term ?? "", b);
                if (r.ok)
                    f["ret"] = r.id;
                v.said(r);
            }
            else if (a === "keep" || a === "take")
                ok(Y.settle(b, v.who, a === "take", f["xwhy"] ?? ""), "xwhy");
            else if (a === "check" || a === "movein") {
                const { head, rows } = this.typed(), kind = f["mkind"] === "past_marks" ? "past_marks" : "learners";
                if (!rows.length) {
                    this.file = null;
                    v.said({ ok: false, why: "text_missing" });
                }
                else if (a === "check")
                    this.file = Y.checkFile(kind, head, rows).errors;
                else {
                    const r = Y.moveIn(v.who, kind, head, rows);
                    this.file = r.errors ?? null;
                    if (v.said(r)) {
                        v.note = { ok: true, text: this.t("acl_rows_saved", { n: r.n ?? 0 }) };
                        clear("mfile");
                    }
                }
            }
        }
        return true;
    }
    /** Another person at the screen, or another learner chosen: what was opened for the one before is closed. */
    shut() { this.look = null; this.lines = null; this.gate = null; this.code = ""; this.seen = null; this.counts = null; this.pack = null; }
    /** The sample school's nurse, gate, bus, kitchen, records and a return. */
    sample(s) {
        const { C, Y } = this, v = this.v, E = v.E, d = v.c.today, t = this.t;
        C.agree("Rosa", s.lea, "health");
        C.addNote("nia", { learner: s.lea, kind: "allergy", what: t("sch_note_what_eg"), act: t("sch_note_do_eg"), foods: [t("sch_foods_eg")] });
        C.report("tia", { kind: "accident", about: [s.zoe], facts: t("sch_facts_eg") });
        C.report("ben", { kind: "bullying", about: [s.kai], facts: t("sch_facts_bully") });
        C.say(t("sch_line_eg"));
        for (const x of ["ama", "omar", "tia", "ben"])
            C.staffIn(x, true);
        C.visitIn("omar", "Lin", "ama");
        C.name("Nadia", s.zoe, "Marta");
        const r = C.addRoute("omar", t("sch_route_eg"), sqParts(t("sch_stops_eg"))).id;
        C.setGround("omar", [-1_286_400, 36_817_200], 150);
        sqParts(t("sch_stops_eg")).forEach((x, i) => { if (!this.book.get(x))
            this.book.set(x, i ? [-1_278_500, 36_808_900] : [-1_270_000, 36_800_000], "omar"); });
        for (const [l, g] of [[s.zoe, "Nadia"], [s.lea, "Rosa"], [s.max, "Ivan"]])
            C.agree(g, l, "bus");
        C.addRider("omar", r, s.zoe, 0);
        C.addRider("omar", r, s.lea, 1, true);
        C.addRider("omar", r, s.max, 1);
        const x = C.startTrip("dan", r, "home").id;
        this.sampleWay(x, false);
        C.getOn(x, "dan", s.zoe);
        C.getOn(x, "dan", s.lea);
        this.told = 0;
        v.f["foods"] = t("sch_menu_eg");
        C.serve("omar", s.zoe, "lunch", []);
        C.lend("tia", t("sch_item_eg"), s.max, shAdd(d, 14));
        C.lend("tia", t("sch_item_2"), s.zoe, d);
        C.loans.at(-1).due = shAdd(d, -3);
        const y0 = `${Number(d.slice(0, 4)) - 1}/${d.slice(2, 4)}`;
        Y.years.push({ learner: s.zoe, year: y0, cls: "3A", subjects: [{ subject: s.M, bp: 7800 }, { subject: s.R, bp: 8350 }], here_bp: 9640, outcome: "up", reason: "", by: "ama", from: t("of_entity_school") });
        Y.look(s.term, "", "cleo");
        Y.look(s.term, "", "ama");
        Y.makeReturn("omar", t("sch_return_eg"), s.term);
        Y.join([{ device: "tab-2", seq: 1, t: E.now(), kind: "tick", by: "omar", a: { cls: s.a, day: shAdd(d, -1), part: 1, learner: s.kai, mark: "late", reason: "" } }]);
    }
}
