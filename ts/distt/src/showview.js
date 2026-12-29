/** Events and cinema for the business in LynkBooking (section 8; blueprint 64.12.12; catalog/shows.v1.json): events with their sections and prices, a change that is told to
 *  every buyer once, gates that work without a network and a hall that is never over its number, the film week, and the money of a film or of one night. Pages bk_events,
 *  bk_gates, bk_films and bk_showmoney, drawn inside BookView on ts/src/eventlive.ts, ts/src/eventcare.ts and ts/src/cinemalive.ts. Words sh_, bo_ (web/office). */
import { bkAt } from "./booklive.js";
import { ciDistributor, ciPlan } from "./cinemalive.js";
import { DataGrid } from "./datagrid.js";
import { noticeHtml } from "./errorbox.js";
import { evChanged, evCrowd, evSettle } from "./eventcare.js";
import { EvGates, EvHall, LiveEvents } from "./eventlive.js";
import { llBlocks, llBuilt } from "./layoutlive.js";
import { PlacePlan } from "./placeplan.js";
import { pdMini } from "./plandraw.js";
import { SHOWS } from "./shows.generated.js";
export const SHOWDESK_PAGES = ["bk_events", "bk_gates", "bk_films", "bk_showmoney"];
const svEsc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]), svInt = (s) => (/^\d{1,7}$/.test((s ?? "").trim()) ? Number(s) : NaN), svTime = (s) => { const m = /^(\d{1,2}):(\d\d)$/.exec((s ?? "").trim()); return m && Number(m[1]) <= 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
const SV_CROWD = { calm: "sh_c_calm", busy: "sh_c_busy", danger: "sh_c_danger" };
/** The same word, whatever its capitals. */
const svSame = (a, b) => a.toLowerCase() === b.toLowerCase();
export class ShowPages {
    v;
    E;
    codes = new Map();
    hall = new EvHall(0);
    gates;
    screens = [];
    films = [];
    plan = null;
    g = new Map();
    why = new Map();
    told = [];
    warn = [];
    n = 0;
    constructor(v) {
        this.v = v;
        this.E = new LiveEvents(() => v.now, { code: () => `E${String(1000 + ++this.n)}`, digest: (s) => `#${s}` });
        this.gates = new EvGates(3, (id) => !!this.E.byCode(id));
    }
    t = (k, x) => this.v.t(k, x);
    money(n) { return this.v.money(n, this.v.cur()); }
    bad(word) { this.v.note = { ok: false, text: this.t(word) }; return true; }
    lines(l) { return `<ul class="rows">${l.map((x) => `<li><span><span><strong data-names="off">${svEsc(x.name)}</strong><br><span class="note">${svEsc(x.note)}</span></span></span>${x.end ? `<span class="acl-acts">${x.end}</span>` : ""}</li>`).join("")}</ul>`; }
    news() { return `${this.warn.map((x) => noticeHtml(this.t, { level: "warning", text: x })).join("")}${this.told.length ? noticeHtml(this.t, { level: "info", text: this.told.join(" ") }) : ""}`; }
    list() { return [...this.E.events.values()].sort((a, b) => a.at - b.at); }
    now1(s, e) { const n = this.E.taken(e, s.id); let sum = 0; for (const p of s.phases) {
        sum += p.n;
        if (!p.n || n < sum)
            return p.price;
    } return s.phases.at(-1).price; }
    /** The business's own layouts of halls, and the one that was chosen. */
    mine() { return this.v.planner.mine.map((m) => ({ name: m.name, plan: PlacePlan.from(m.book, undefined, (n) => this.t("pp_table_n", { name: this.v.digits(n) })) })).filter((m) => m.plan.ok && !m.plan.priv && !llBuilt(m.plan)); }
    chosen(key) { return this.mine()[Number(this.v.f[key] || "-1")] ?? null; }
    pic(P) { return P ? `<div class="ln-pic wide">${pdMini(P, { t: this.t, esc: svEsc, num: (n) => this.v.digits(n) })}</div>` : ""; }
    blocks(P) { return llBlocks(P).map((b) => ({ id: b.id, level: b.level, kind: b.kind, side: "any", rows: b.rows, room: b.room, phases: [{ n: 0, price: b.price }] })); }
    lay(key, first) { const l = this.mine(); return l.length ? this.v.select(key, "pp_u_layout", [["", this.t(first)], ...l.map((m, i) => [String(i), m.name])]) : ""; }
    grid(k) {
        let g = this.g.get(k);
        if (!g) {
            g = k === "secs" ? new DataGrid("svs", [{ key: "name", label: "bd_col_section", kind: "text", eg: "A" }, { key: "rows", label: "sh_rows", kind: "amount", eg: "10" }, { key: "seats", label: "sh_in_row", kind: "amount", eg: "20" }, { key: "price", label: "of_price", kind: "amount", eg: "25" }], 2) : k === "screens" ? new DataGrid("svc", [{ key: "name", label: "sh_screen", kind: "text", eg: "1" }, { key: "seats", label: "cs_f_seats", kind: "amount", eg: "120" }, { key: "open", label: "bo_opens", kind: "text", eg: "10:00" }, { key: "close", label: "bo_closes", kind: "text", eg: "23:30" }], 2) : new DataGrid("svf", [{ key: "name", label: "sh_film", kind: "text", example: "The Paper River" }, { key: "min", label: "dr_f_minutes", kind: "amount", eg: "104" }, { key: "shows", label: "sh_shows", kind: "amount", eg: "21" }, { key: "seats", label: "sh_needs", kind: "amount", eg: "80" }], 2);
            this.g.set(k, g);
        }
        return g;
    }
    gridHtml(k, word) { return `${this.grid(k).html(this.t, svEsc, `of:bo:svgrid:${k}`, this.why.get(k) ?? [])}${this.v.acts(this.v.btn(`svadd:${k}`, word, "primary"))}`; }
    draw(page) { return this.v.top(page) + this.news() + (page === "bk_events" ? this.eventsPage() : page === "bk_gates" ? this.gatesPage() : page === "bk_films" ? this.filmsPage() : this.moneyPage()); }
    sampleBtn(have) { return this.v.sampleOn || have ? "" : this.v.acts(this.v.btn("sample", "so_load_sample")); }
    // ---- events, their sections, and a change that every buyer hears once
    eventsPage() {
        const v = this.v, l = this.list(), cards = l.map((e) => { const all = e.sections.reduce((n, s) => n + this.E.size(s), 0), sold = e.sections.reduce((n, s) => n + this.E.taken(e.id, s.id), 0); return `<h2 data-names="off">${svEsc(e.name)}</h2><p class="note">${svEsc(`${v.when(e.at)} · ${e.stopped ? this.t("bo_s_cancelled") : this.t("sh_sold", { n: sold, all })}`)}</p>${v.table(["bd_col_section", "of_price"], e.sections.map((s) => [svEsc(`${s.id}${s.kind === "stand" && !svSame(s.id, this.t("sh_stand")) ? ` · ${this.t("sh_stand")}` : s.kind === "chair" ? ` · ${this.t("ln_for_chair")}` : ""} · ${this.t("bo_left_n", { n: this.E.free(e.id, s.id) })}`), svEsc(this.money(this.now1(s, e.id)))]), [1])}${this.pic(v.layouts.of("event", e.id)?.plan)}`; }).join("");
        const reason = v.sel("sw", ["off", "new", ...(this.mine().length ? ["layout"] : [])]), own = this.chosen("sy"), on = l.filter((e) => !e.stopped), change = on.length ? v.section(this.t("sh_change"), `<div class="acl-form">${v.select("se", "sc_col_event", on.map((e) => [e.id, e.name]))}${v.select("sw", "acl_f_reason", [["off", this.t("sh_off")], ["new", this.t("sh_new")], ...(this.mine().length ? [["layout", this.t("pp_u_another")]] : [])])}${reason === "new" ? v.field("sd", "acl_f_date", v.day) : reason === "layout" ? v.select("sk2", "pp_u_layout", this.mine().map((m, i) => [String(i), m.name])) : ""}</div>${v.acts(v.btn("svchange", reason === "layout" ? "acl_save" : "sh_tell", "primary"))}`, "") : "";
        return `${cards || v.none()}${v.section(this.t("sh_add"), `<div class="acl-form">${v.field("sn", "crl_f_name", "Harbour Concert")}${v.field("sa", "acl_f_date", v.day)}${v.field("sb", "dr_f_time", "19:30")}${v.num("sl", "sh_limit", "4")}${this.lay("sy", "sh_layout_own")}</div>${this.mine().length ? "" : `<p class="note">${svEsc(this.t("pp_u_first"))}</p>`}${own ? `${this.pic(own.plan)}<p class="note">${svEsc(`${this.t("vt_places")}: ${v.digits(own.plan.totals().places)}`)}</p>${v.acts(v.btn("svadd:secs", "sh_add", "primary"))}` : `<p class="note">${svEsc(this.t("sh_rows_how"))}</p>${this.gridHtml("secs", "sh_add")}`}${this.sampleBtn(!!l.length)}`)}${change}`;
    }
    // ---- the doors: a number that is never passed, gates without a network, and a crowd that is seen early
    gatesPage() {
        const v = this.v, G = this.gates, doors = Array.from({ length: G.gates }, (_, i) => i), hall = this.hall.most ? `<p class="acl-big">${svEsc(this.t("sh_inside", { n: this.hall.in, most: this.hall.most }))}</p><div class="acl-form">${v.num("hg", "sh_group", "4")}</div>${v.acts(v.btn("svin", "pa_let_in", "primary"), v.btn("svout", "sh_let_out"))}` : "";
        return `${hall}<div class="acl-form">${v.num("hm", "sh_most", "1200")}</div>${v.acts(v.btn("svmost", "acl_save", this.hall.most ? "secondary" : "primary"))}${this.lines(doors.map((d) => ({ name: this.t("sh_gate", { n: d + 1 }), note: this.t(G.off.has(d) ? "cc_status_offline" : "cc_status_online"), end: v.btn(`svnet:${d}`, G.off.has(d) ? "sh_turn_on" : "sh_turn_off") })))}${v.section(this.t("ln_tickets"), `<div class="acl-form">${v.select("gg", "sh_at_gate", doors.map((d) => [String(d), this.t("sh_gate", { n: d + 1 })]))}${v.field("gc", "bo_ticket_code", "E1001")}</div>${v.acts(v.btn("svscan", "bi_check", "primary"))}`)}${v.section(this.t("sh_crowd"), `<div class="acl-form">${v.num("cp", "sh_waiting", "300")}${v.num("cm", "sh_m2", "100")}${v.num("ci", "sh_come", "60")}${v.num("co", "sh_go", "40")}${v.num("cs", "sh_staff", "6")}</div>${v.acts(v.btn("svcrowd", "bi_check", "primary"))}`)}`;
    }
    // ---- the film week
    filmsPage() {
        const v = this.v, P = this.plan, day = Number(v.sel("pd", ["0", "1", "2", "3", "4", "5", "6"])), hm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`, today = P ? P.shows.filter((s) => s.day === day).sort((a, b) => a.at - b.at || (a.screen < b.screen ? -1 : 1)) : [];
        const plan = P ? `<h2>${svEsc(this.t("sh_planned", { n: P.shows.length }))}</h2>${P.left.map((x) => noticeHtml(this.t, { level: "warning", text: this.t("sh_left", { film: x.film, n: x.n }) })).join("")}<div class="acl-form">${v.select("pd", "sc_f_day", [0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), this.t("sh_day", { n: d + 1 })]))}</div>${v.table(["dr_f_time", "sh_film"], today.map((s) => [hm(s.at), svEsc(`${s.film} · ${this.t("sh_screen")} ${s.screen}`)]))}` : "";
        return `${plan}${this.screens.length && this.films.length ? v.acts(v.btn("svplan", "sh_plan", P ? "secondary" : "primary")) : ""}${v.section(this.t("sh_screen"), `${this.screens.length ? this.lines(this.screens.map((s) => ({ name: `${this.t("sh_screen")} ${s.id}`, note: [v.layouts.of("screen", s.id)?.name ?? "", `${this.t("cs_f_seats")}: ${v.digits(s.seats)}`, `${hm(s.open)}–${hm(s.close)}`].filter(Boolean).join(" · ") }))) : ""}${this.gridHtml("screens", "acl_save")}${this.screens.length && this.mine().length ? `<div class="acl-form">${v.select("sz", "sh_screen", this.screens.map((x) => [x.id, `${this.t("sh_screen")} ${x.id}`]))}${v.select("sx", "pp_u_layout", this.mine().map((m, i) => [String(i), m.name]))}</div>${v.acts(v.btn("svseats", "pp_u_use"))}` : ""}`)}${v.section(this.t("sh_film"), `${this.films.length ? this.lines(this.films.map((f) => ({ name: f.id, note: `${this.t("gv_minutes", { n: f.min })} · ${this.t("sh_shows")}: ${f.shows}` }))) : ""}${this.gridHtml("films", "acl_save")}${this.sampleBtn(!!this.films.length)}`)}`;
    }
    // ---- the money of a film, and of one night
    moneyPage() {
        const v = this.v;
        return `${v.section(this.t("sh_dist"), `<div class="acl-form">${v.num("dw", "sh_week", "1")}${v.field("dt", "sh_takings", "4000")}${v.field("dp", "acl_col_rate", "52, 47, 40")}${v.field("dm", "ts_cov_min", "500")}</div>${v.acts(v.btn("svdist", "ho_work_out", "primary"))}`, "")}${v.section(this.t("sh_night"), `<div class="acl-form">${v.field("ni", "sh_income", "20000")}${v.num("nt", "sh_tax_pct", "18")}${v.field("nh", "sh_hall", "3000")}${v.num("nb", "sh_hall_pct", "15")}${v.field("nc", "fa_col_costs", "2500")}${v.field("na", "sh_artist_least", "4000")}${v.num("nr", "sh_artist_pct", "70")}</div>${v.acts(v.btn("svnight", "ho_work_out", "primary"))}`, "")}`;
    }
    // ---- steps
    add(k) {
        const v = this.v;
        if (!v.manages()) {
            v.said({ ok: false, why: "not_allowed" });
            return;
        }
        const rows = this.grid(k).filled(), left = [], why = [], secs = [];
        let n = 0;
        const own = k === "secs" ? this.chosen("sy") : null;
        if (own) {
            secs.push(...this.blocks(own.plan));
            if (secs.some((s) => s.phases[0].price < 1)) {
                this.bad("pp_u_price");
                return;
            }
            n = 1;
        }
        else if (!rows.length) {
            this.bad("bo_why_name");
            return;
        }
        for (const r of own ? [] : rows) {
            const s = (x) => (r[x] ?? "").trim(), i = (x) => svInt(r[x]);
            let w = null;
            if (k === "secs") {
                const p = v.minor(s("price")), rn = s("rows") ? i("rows") : 0;
                w = !s("name") ? "bo_why_name" : !p || Number.isNaN(rn) || rn > 200 || !(i("seats") > 0) ? "bo_why_number" : secs.some((x) => x.id === s("name")) ? "acl_why_twice" : null;
                if (!w)
                    secs.push({ id: s("name"), level: secs.length + 1, kind: rn ? "seat" : "stand", side: "any", rows: Array.from({ length: rn }, (_, j) => ({ id: `${s("name")}${j + 1}-`, seats: i("seats") })), room: i("seats"), phases: [{ n: 0, price: p }] });
            }
            else if (k === "screens") {
                const a = svTime(s("open")), b = svTime(s("close"));
                w = !s("name") ? "bo_why_name" : !(i("seats") > 0) ? "bo_why_number" : Number.isNaN(a) || Number.isNaN(b) || b <= a ? "bo_why_time" : this.screens.some((x) => x.id === s("name")) ? "acl_why_twice" : null;
                if (!w)
                    this.screens.push({ id: s("name"), site: "1", seats: i("seats"), open: a, close: b });
            }
            else {
                w = !s("name") ? "bo_why_name" : !(i("min") > 0 && i("min") < 600) || !(i("shows") > 0 && i("shows") < 1000) || (s("seats") && Number.isNaN(i("seats"))) ? "bo_why_number" : this.films.some((x) => x.id === s("name")) ? "acl_why_twice" : null;
                if (!w)
                    this.films.push({ id: s("name"), min: i("min"), shows: i("shows"), seats: s("seats") ? i("seats") : 0 });
            }
            if (w) {
                left.push(r);
                why.push(w);
            }
            else
                n++;
        }
        if (k === "secs") {
            const f = v.f, name = (f["sn"] ?? "").trim(), m = svTime(f["sb"]), d = (f["sa"] ?? "").trim() || v.day, lim = (f["sl"] ?? "").trim() ? svInt(f["sl"]) : 6;
            this.why.set(k, rows.map((r) => why[left.indexOf(r)] ?? null));
            if (left.length) {
                v.note = null;
                return;
            }
            if (!name) {
                this.bad("bo_why_name");
                return;
            }
            if (Number.isNaN(m) || !/^\d{4}-\d\d-\d\d$/.test(d) || Number.isNaN(Date.parse(d)) || bkAt(d, m, v.zone()) <= v.now) {
                this.bad("bo_why_time");
                return;
            }
            if (!(lim > 0)) {
                this.bad("bo_why_number");
                return;
            }
            const id = `ev${++this.n}`;
            this.E.add({ id, name, at: bkAt(d, m, v.zone()), limit: lim, sections: secs });
            if (own)
                v.layouts.use("event", id, own.name, own.plan, v.who);
            for (const x of ["sn", "sa", "sb", "sl", "sy"])
                delete f[x];
        }
        this.g.delete(k);
        if (k !== "secs") {
            this.plan = null;
            if (left.length)
                this.grid(k).rows = left;
        }
        this.why.set(k, k === "secs" ? [] : why);
        if (n)
            v.said({ ok: true });
        else
            v.note = null;
    }
    act(k, x) {
        if (!k.startsWith("sv"))
            return false;
        const v = this.v, f = v.f;
        if (k === "svgrid") {
            this.grid(x[0]).act(x.slice(1).join(":"));
            return true;
        }
        this.told = [];
        this.warn = [];
        v.note = null;
        if (k === "svadd") {
            this.add(x[0]);
            return true;
        }
        if (k === "svseats") {
            const c = this.mine()[Number(v.sel("sx", this.mine().map((_, i) => String(i))))], sc = this.screens.find((y) => y.id === v.sel("sz", this.screens.map((y) => y.id)));
            if (!v.manages()) {
                v.said({ ok: false, why: "not_allowed" });
                return true;
            }
            if (!c || !sc)
                return true;
            sc.seats = c.plan.totals().places;
            v.layouts.use("screen", sc.id, c.name, c.plan, v.who);
            this.plan = null;
            v.said({ ok: true });
            return true;
        }
        if (k === "svchange" && v.sel("sw", ["off", "new", "layout"]) === "layout") {
            const e = this.E.events.get(v.sel("se", this.list().filter((y) => !y.stopped).map((y) => y.id))), c = this.mine()[Number(v.sel("sk2", this.mine().map((_, i) => String(i))))];
            if (!v.manages()) {
                v.said({ ok: false, why: "not_allowed" });
                return true;
            }
            if (!c)
                return true;
            const secs = this.blocks(v.layouts.next("event", e.id, c.plan));
            if (secs.some((s) => s.phases[0].price < 1))
                return this.bad("pp_u_price");
            const r = this.E.relay(e.id, secs);
            if (!r.ok) {
                v.note = { ok: false, text: this.t("pp_u_lose", { who: r.lose.slice(0, 5).map((i) => this.E.tickets.get(i).seat || this.E.tickets.get(i).section).join(", ") + (r.lose.length > 5 ? " …" : "") }) };
                return true;
            }
            if (v.layouts.of("event", e.id))
                v.layouts.change("event", e.id, c.plan, this.t("pp_u_another"), v.who);
            else
                v.layouts.use("event", e.id, c.name, c.plan, v.who);
            v.said({ ok: true });
            return true;
        }
        if (k === "svchange") {
            if (!v.manages()) {
                v.said({ ok: false, why: "not_allowed" });
                return true;
            }
            const e = this.E.events.get(v.sel("se", this.list().filter((y) => !y.stopped).map((y) => y.id))), off = v.sel("sw", ["off", "new"]) === "off", l = [...this.E.tickets.values()].filter((t) => t.event === e.id && ["sold", "in", "out"].includes(t.state)), d = (f["sd"] ?? "").trim();
            if (!off && (!/^\d{4}-\d\d-\d\d$/.test(d) || Number.isNaN(Date.parse(d)) || Date.parse(d) / 1000 <= v.now))
                return this.bad("bo_why_time");
            const r = evChanged(SHOWS.event.ends, off ? "money_back" : "new_day", 0, l.map((t) => ({ id: t.id, who: t.owner, paid: t.paid, lang: "" }))), owed = [...r.tell.values()].reduce((n, y) => n + y.owed, 0);
            if (off) {
                e.stopped = true;
                this.E.back(l.map((t) => t.id));
            }
            else
                e.at = bkAt(d, svTime(v.hm(e.at)), v.zone());
            v.said({ ok: true });
            this.told = [`${this.t("sh_told", { n: r.tell.size })}.`, ...(owed ? [`${this.t("sh_told_back", { amount: this.money(owed) })}.`] : [])];
            delete f["sd"];
            return true;
        }
        if (k === "svmost") {
            const n = svInt(f["hm"]);
            if (!v.manages()) {
                v.said({ ok: false, why: "not_allowed" });
                return true;
            }
            if (!(n > 0) || n < this.hall.in)
                return this.bad("bo_why_number");
            this.hall.most = n;
            delete f["hm"];
            v.said({ ok: true });
            return true;
        }
        if (k === "svin" || k === "svout") {
            const n = (f["hg"] ?? "").trim() ? svInt(f["hg"]) : 1;
            if (!(n > 0))
                return this.bad("bo_why_number");
            if (k === "svout") {
                if (n > this.hall.in)
                    return this.bad("bo_why_number");
                this.hall.leave("1", n);
            }
            else if (!this.hall.enter("1", n))
                return this.bad("sh_too_many");
            delete f["hg"];
            return true;
        }
        if (k === "svnet") {
            const d = Number(x[0]);
            if (this.gates.off.has(d))
                this.told = [this.t("sh_joined", { n: this.gates.join(d) })];
            else
                this.gates.off.add(d);
            return true;
        }
        if (k === "svscan") {
            const c = (f["gc"] ?? "").trim().toUpperCase(), g = Number(v.sel("gg", Array.from({ length: this.gates.gates }, (_, i) => String(i))));
            if (!c)
                return this.bad("bo_why_name");
            const r = this.gates.scan(g, c);
            if (!r.ok)
                return r.why === "other_gate" ? ((this.warn = [this.t("sh_other_gate", { n: r.go + 1 })]), true) : this.bad(r.why === "used" ? "sh_used" : "sh_not_valid");
            v.note = { ok: true, text: this.t("sh_let_them") };
            delete f["gc"];
            return true;
        }
        if (k === "svcrowd") {
            const [a, b, c, d, s] = ["cp", "cm", "ci", "co", "cs"].map((y) => svInt(f[y]));
            if ([a, c, d, s].some(Number.isNaN) || !(b > 0))
                return this.bad("bo_why_number");
            const r = evCrowd(a, b, c, d, s), say = [this.t("sh_c_say", { a: this.t(SV_CROWD[r.now]), b: this.t(SV_CROWD[r.soon]), n: SHOWS.event.crowd.ahead_min }), ...(r.send ? [this.t("sh_send", { n: r.send })] : []), ...(r.slow ? [this.t("sh_slow")] : [])];
            if (r.now === "calm" && r.soon === "calm")
                this.told = say;
            else
                this.warn = [say.join(" ")];
            return true;
        }
        if (k === "svplan") {
            this.plan = ciPlan(this.screens, this.films, 7, 4);
            return true;
        }
        if (k === "svdist") {
            const w = svInt(f["dw"] || "1"), sum = v.minor(f["dt"] ?? ""), l = (f["dp"] ?? "").split(/[,;،、\s]+/).filter(Boolean).map((y) => Number(y)), m = v.minor(f["dm"] || "0");
            if (!(w > 0) || sum === null || m === null || !l.length || l.some((y) => !(y >= 0 && y <= 100)))
                return this.bad("bo_why_number");
            const r = ciDistributor(l.map((y) => Math.round(y * 100)), w - 1, [sum], m);
            this.told = [this.t("sh_part", { amount: this.money(r.part) }), this.t("sh_keep", { amount: this.money(sum - r.part) })];
            return true;
        }
        if (k === "svnight") {
            const m = (y) => v.minor(f[y] || "0"), p = (y) => svInt(f[y] || "0") * 100, i = m("ni"), h = m("nh"), c = m("nc"), a = m("na");
            if (!i || h === null || c === null || a === null || [p("nt"), p("nb"), p("nr")].some((y) => Number.isNaN(y) || y > 10000))
                return this.bad("bo_why_number");
            const r = evSettle(i, { tax_bp: p("nt"), hall: h, hall_bp: p("nb"), costs: c, artist_min: a, artist_bp: p("nr"), promoters: [1] });
            this.told = [`${this.t("of_tax")}: ${this.money(r.tax)}.`, `${this.t("sh_the_hall")}: ${this.money(r.hall)}.`, `${this.t("sh_artist")}: ${this.money(r.artist)}.`];
            const mine = r.promoters[0];
            if (mine < 0)
                this.warn = [this.t("sh_lost", { amount: this.money(-mine) })];
            else
                this.told.push(this.t("sh_keep", { amount: this.money(mine) }));
            return true;
        }
        return false;
    }
    input(k, value) { if (!k.startsWith("svgrid:"))
        return false; const [, g, ...r] = k.split(":"); this.grid(g).input(r.join(":"), value); return true; }
    sample(d, z) {
        const u = this.v.unit(), rows = (id, n, seats) => Array.from({ length: n }, (_, i) => ({ id: `${id}${i + 1}-`, seats }));
        this.E.add({ id: "s1", name: "Harbour Concert", at: Math.max(this.v.now + 3600, bkAt(d, 1170, z)), limit: 4, sections: [{ id: "A", level: 1, kind: "seat", side: "any", rows: rows("A", 10, 20), room: 0, phases: [{ n: 50, price: 25 * u }, { n: 0, price: 32 * u }] }, { id: "B", level: 2, kind: "stand", side: "any", rows: [], room: 400, phases: [{ n: 0, price: 18 * u }] }] });
        for (let i = 0; i < 24; i++) {
            const s = i % 3 ? "B" : "A", r = this.E.hold("s1", s, `g${i}`, { n: 2, key: `g${i}` });
            this.E.paid(`g${i}`, r.total);
        }
        this.hall = new EvHall(600);
        this.hall.in = 212;
        this.gates.off.add(2);
        this.screens = [{ id: "1", site: "1", seats: 180, open: 600, close: 1410 }, { id: "2", site: "1", seats: 90, open: 660, close: 1410 }];
        this.films = [{ id: "The Paper River", min: 104, shows: 30, seats: 0 }, { id: "The Ninth Mask", min: 118, shows: 28, seats: 100 }];
        this.plan = ciPlan(this.screens, this.films, 7, 4);
    }
}
