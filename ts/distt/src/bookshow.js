/** Events and cinema for a guest in LynkBooking (section 8; blueprint 64.12.12; catalog/shows.v1.json): a fair waiting line, places at the price that was seen, wheelchair
 *  places counted apart, a ticket passed on by a link for no more than was paid, a choice when an event moves or falls away; and at the cinema seats without a lonely one
 *  between, the true start of the film, snacks to the seat, a gift card, and friends who choose and pay together. On ts/src/eventlive.ts and ts/src/cinemalive.ts.
 *  Words bc_e_ and bc_m_ (web/bookcust). */
import { LiveLayouts, llBlocks } from "./layoutlive.js";
import { PlacePlan, ppHall } from "./placeplan.js";
import { PlanTogether } from "./plantogether.js";
import { PlanPick } from "./planpick.js";
import { bkDate, bkShare } from "./booklive.js";
import { MpPart } from "./bookmore.js";
import { CiFriends, CiGift, CiPass, CiSnacks, ciAge, ciBasket, ciHall, ciHelps, ciLonely, ciLow, ciStopped, ciTimes } from "./cinemalive.js";
import { EvStream, evChanged, evGift, evResell, evSeason } from "./eventcare.js";
import { EvLine, LiveEvents } from "./eventlive.js";
import { SHOWS } from "./shows.generated.js";
import { SoBad, soMoved, soOrder, soPaid, soStep } from "./seatorder.js";
const SW_HALL = 36, SW_LESS_H = 3, SW_MATCHES = ["Harbour Stars", "Hill Rovers", "Lake United", "River Lions", "North End"];
const SW_BY = [{ name: "Harbour Hall", handle: "harbour.hall" }, { name: "Star Cinema", handle: "star.cinema" }];
const SW_TAX = { ticket: 500, snack: 1800 }, SW_FRIENDS = ["ama", "leo", "nia"], SW_NAMES = { ama: "Ama", leo: "Leo", nia: "Nia" }, SW_HELP = { described: "bc_m_described", subtitles: "bc_m_subtitles" };
const SW_WHY = { no_place: "pp_k_taken", chair: "bc_g_w_chair", limit: "bc_e_w_limit", full: "bo_why_full", apart: "bc_e_w_apart", adult: "bc_e_w_adult", taken: "bo_why_full", not_open: "bc_e_w_not_open", no_event: "bo_why_past", hold_over: "bc_e_w_over" };
export class ShowPart extends MpPart {
    S;
    E;
    line;
    films = new Map();
    shows = new Map();
    more = new Map();
    gift;
    snacks = new CiSnacks(new Map([["popcorn", 40], ["water", 60]]));
    friends = null;
    wait = 0;
    extra = new Map();
    fpass = null;
    stream = null;
    town = false;
    constructor(h) { super(h, ["event", "cinema"]); this.S = this.fresh("event"); this.E = new LiveEvents(h.now, { code: h.code, digest: (s) => `#${s}` }); let r = 7; this.line = new EvLine(() => (r = (r * 16807) % 2147483647) / 2147483647); this.gift = new CiGift(12 * h.unit()); }
    fresh(svc) { return { at: "list", id: "", why: "", did: "", open: "", svc, sec: "", n: 2, adult: false, seats: [], adults: 2, kids: 0, seniors: 0, ages: 10, popcorn: 0, water: 0, gift: false, price: "all", film: "river", day: "", hour: 600 }; }
    /** The layouts that businesses made for their halls, as they arrive with the event. */
    halls = new LiveLayouts([{ id: "sample", role: "owner" }], () => this.h.now());
    /** A garden with tables at the front, two wings that bend to the stage, and a lawn to stand on: made in LynkLayout by its owner, sold here by the same names and prices. */
    garden(u, without = "") {
        const P = new PlacePlan(), rows = (name, x, turn, price) => { const id = P.add("rows", x, 330, { seats: [6, 6, 6, 6, 6], bend: 10, turn }); P.rename(id, name); P.price(id, price); P.colour(id, 3); P.mark([`${id}:0-1`], "wheelchair"); };
        P.add("thing", 0, 0, { what: "stage", w: 420, h: 90 });
        for (let i = 0; i < 3; i++) {
            const id = P.add("table", (i - 1) * 190, 170, { name: `Table ${i + 1}`, chairs: 6, whole: false });
            P.zone(id, "Tables");
            P.price(id, 45 * u);
            P.colour(id, 1);
        }
        rows("West Wing", -430, 330, 28 * u);
        rows("East Wing", 430, 30, 28 * u);
        const lawn = P.add("area", 0, 400, { room: 80, w: 460, h: 190 });
        P.rename(lawn, "Lawn");
        P.price(lawn, 15 * u);
        P.colour(lawn, 4);
        P.add("thing", -140, 560, { what: "door", w: 90, h: 24 });
        P.add("thing", 0, 560, { what: "exit", w: 110, h: 24 });
        P.add("thing", 150, 560, { what: "toilet", w: 90, h: 40 });
        const x = P.parts.find((p) => p.kind !== "thing" && !!without && without.startsWith(`${P.title(p)} `));
        if (x)
            P.remove([x.id]);
        P.confirm("sample");
        return P;
    }
    /** A sample season and a sample cinema day. */
    fill() {
        if (this.town)
            return;
        this.town = true;
        const u = this.h.unit(), rows = (l, n) => [...l].map((id) => ({ id, seats: n })), sec = (id, level, kind, price, room, x = {}) => ({ id, level, kind, side: "any", rows: kind === "stand" ? [] : rows(kind === "chair" ? "W" : id, 10), room, phases: [{ n: 0, price }], ...x });
        this.E.add({ id: "concert", name: "Harbour Concert", at: this.on(9, 1170), limit: 4, sections: [sec("A", 1, "seat", 32 * u, 0, { rows: rows("AB", 10) }), sec("S", 2, "stand", 18 * u, 120, { phases: [{ n: 40, price: 18 * u }, { n: 0, price: 24 * u }] }), sec("W", 1, "chair", 18 * u, 0)] });
        const G = this.garden(u);
        this.halls.use("event", "garden", "Garden", G, "sample");
        this.E.add({ id: "garden", name: "Garden Concert", at: this.on(16, 1080), limit: 6, sections: llBlocks(G).map((b) => ({ id: b.id, level: b.level, kind: b.kind, side: "any", rows: b.rows, room: b.room, phases: [{ n: 0, price: b.price }] })) });
        this.E.add({ id: "final", name: "City Cup Final", at: this.on(30, 960), opens: this.h.now() + 1200, limit: 2, sections: [sec("A", 1, "seat", 25 * u, 0, { rows: rows("ABCD", 10) })] });
        this.E.add({ id: "late", name: "Late Comedy Night", at: this.on(5, 1290), adult: true, sections: [sec("A", 1, "seat", 12 * u, 0, { rows: rows("ABC", 8) })] });
        for (const f of [{ id: "river", name: "The Paper River", min: 104, from: 0, with_adult: null, helps: ["described", "subtitles"], price: 7 * u }, { id: "mask", name: "The Ninth Mask", min: 118, from: 16, with_adult: 12, helps: ["subtitles"], price: 8 * u }])
            this.films.set(f.id, f);
        this.E.add({ id: "dinner", name: "School Fund Dinner", at: this.on(12, 1140), limit: 6, sections: [{ id: "T", level: 1, kind: "stand", side: "any", rows: [], room: 60, phases: [{ n: 0, price: 80 * u }] }] });
        const soon = Math.ceil((this.h.now() + 7200) / 300) * 300;
        this.shows.set("river-soon", "river");
        this.E.add({ id: "river-soon", name: this.films.get("river").name, at: soon, limit: 8, sections: [{ id: "H", level: 1, kind: "seat", side: "any", rows: rows("ABCDEF", 6), room: 0, phases: [{ n: 0, price: this.films.get("river").price }] }] });
        for (const [film, m] of [["river", 900], ["mask", 1080], ["river", 1230]]) {
            const id = `${film}-${m}`;
            this.shows.set(id, film);
            const f = this.films.get(film);
            this.E.add({ id, name: f.name, at: this.on(1, m), limit: 8, sections: [{ id: "H", level: 1, kind: "seat", side: "any", rows: rows("ABCDEF", 6), room: 0, phases: [{ n: 0, price: f.price }] }] });
        }
        for (const s of ["C1", "D5", "D6"])
            this.E.hold("river-900", "H", `x${s}`, { seats: [s], key: `x${s}` });
        this.E.paid("xC1", 7 * u);
        for (const i of [5, 3, 9, 1])
            this.line.join(i);
    }
    start(svc) { this.fill(); this.S = this.fresh(svc); }
    ev(id = this.S.id) { return this.E.events.get(id); }
    fail(why) { this.S.why = SW_WHY[why] ?? "bo_why_full"; return null; }
    // ---- events
    events() { const l = [...this.E.events.values()].filter((e) => !this.shows.has(e.id)).sort((a, b) => a.at - b.at); return `${this.head(this.t("bc_s_event"))}${this.acts(this.btn("season", this.t("bc_i_season"), "secondary", false))}${this.list(l.map((e) => { const L = this.E.left(e.id), low = Math.min(...e.sections.map((s) => s.phases[0].price)); return this.row(`one:${e.id}`, "ui-bolt", e.name, [this.when(e.at), e.opens > this.h.now() ? this.t("bc_e_open", { when: this.when(e.opens) }) : this.t("bc_e_left", { n: this.num(L.places) })], this.money(low)); }))}`; }
    secName(id, kind) { const own = this.halls.of("event", this.S.id); if (own)
        return kind === "chair" ? `${llBlocks(own.plan).find((b) => b.id === id)?.name ?? id}: ${this.t("bc_e_chair")}` : id; return kind === "stand" ? this.t("bc_e_stand") : kind === "chair" ? this.t("bc_e_chair") : this.t("bc_e_seats", { row: id }); }
    one() {
        const S = this.S, e = this.ev(), top = `${this.head(e.name)}${this.big(this.when(e.at))}`;
        if (e.opens > this.h.now()) {
            const p = this.wait;
            return `${top}${this.info(this.t("bc_e_open", { when: this.when(e.opens) }))}${p ? `<h2 class="bc-g">${this.e(this.t("bc_e_line"))}</h2>${this.sub(this.t("bc_e_line_how"))}` : this.acts(this.btn("join", this.t("bc_e_join"), "primary"))}${this.facts([this.t("bc_e_fair"), this.t("bc_e_limit", { n: this.num(e.limit) })])}`;
        }
        if (e.id === "final" && this.wait && this.line.place(77) > 0)
            return `${top}<h2 class="bc-g">${this.e(this.t("bc_e_line"))}</h2>${this.big(this.t("bc_e_place", { n: this.num(this.line.place(77)) }))}${this.sub(this.t("bc_e_line_how"))}`;
        const s = e.sections.find((x) => x.id === S.sec) ?? e.sections[0];
        S.sec = s.id;
        const rows = e.sections.map((x) => this.row(`sec:${x.id}`, x.id === s.id ? "ui-check" : "ui-bolt", e.id === "dinner" ? this.t("bc_i_meal") : this.secName(x.id, x.kind), [this.t(x.kind === "chair" ? "bc_e_chairs" : "bc_e_left", { n: this.num(this.E.free(e.id, x.id)) })], this.money(this.price(e.id, x.id)), this.E.free(e.id, x.id) ? "" : this.t("bo_why_full")));
        const took = new Set([...this.E.tickets.values()].filter((t) => t.event === e.id && !["gone", "lost"].includes(t.state)).map((t) => t.seat));
        S.seats = S.seats.slice(-S.n);
        const plan = (s.kind === "stand" && !this.halls.of("event", e.id)) || e.id === "dinner" ? "" : this.picker(this.place_plan(), took, () => S.n).html();
        return `${top}${this.list(rows, "most_used")}${this.form(this.count("n", this.t("co_unit_tickets"), S.n, e.limit, 1))}${plan}${e.adult ? this.ticks(this.tick("adult", S.adult, this.t("bc_e_adult"))) : ""}${this.say()}<div class="bc-buy">${this.sums(this.worth(e.id, this.total(e.id, s.id, S.n)), this.total(e.id, s.id, S.n))}${this.acts(this.btn("pay", this.t("bc_pay_now"), "primary"), e.id === "concert" ? this.btn("stream", `${this.t("bc_i_stream")}: ${this.money(9 * this.h.unit())}`) : "")}</div>${this.facts([this.t("bc_e_limit", { n: this.num(e.limit) }), this.t("bc_e_ends"), this.t("bc_e_pass_rule")])}`;
    }
    /** At a dinner for a good cause only the meal is bought; what is above its worth is a gift. */
    worth(e, total) { if (e !== "dinner")
        return []; const g = evGift(total, 50 * this.h.unit() * this.S.n, SW_TAX.ticket); return [[this.t("bc_i_meal"), this.money(g.sale)], [this.t("bc_i_gift"), this.money(g.gift)]]; }
    price(e, s) { const c = this.ev(e).sections.find((x) => x.id === s), n = this.E.taken(e, s); let sum = 0; for (const p of c.phases) {
        sum += p.n;
        if (!p.n || n < sum)
            return p.price;
    } return c.phases.at(-1).price; }
    /** Every ticket at the price of its own phase, as the hold will take it. */
    total(e, s, n) { const c = this.ev(e).sections.find((x) => x.id === s), had = this.E.taken(e, s); let t = 0; for (let i = 0; i < n; i++) {
        let sum = 0;
        t += (c.phases.find((p) => { sum += p.n; return !p.n || had + i < sum; }) ?? c.phases.at(-1)).price;
    } return t; }
    // ---- cinema
    /** A show that stays empty costs less in its last hours, never under what the contract asks for each ticket. */
    now_price(id) { const e = this.ev(id), p = this.films.get(this.shows.get(id)).price; return this.h.now() < e.at - SW_LESS_H * 3600 ? p : ciLow(p, 5 * this.h.unit(), this.E.taken(id, "H"), SW_HALL, 3000); }
    less(id) { const p = this.films.get(this.shows.get(id)).price, n = this.now_price(id); return n < p ? this.t("bc_i_less", { a: this.money(p), b: this.money(n) }) : ""; }
    cinema() {
        const l = [...this.shows].map(([id, film]) => ({ e: this.ev(id), f: this.films.get(film) })).sort((a, b) => a.e.at - b.e.at), today = this.today(), works = [{ what: "described", tried: today, works: true }, { what: "subtitles", tried: today, works: true }];
        return `${this.head(this.t("bc_s_cinema"))}${this.acts(this.btn("friends", this.t("bc_m_friends"), "secondary"), this.btn("fpass", this.t("bc_i_fpass"), "secondary", false), this.btn("private", this.t("bc_i_private"), "secondary", false))}${this.list(l.map(({ e, f }) => this.row(`one:${e.id}`, "ui-grid", f.name, [`${this.when(e.at)}${f.from ? ` · ${this.t("bc_m_age", { n: this.num(f.from) })}` : ""}`, this.t("bc_m_film", { time: this.clock(ciTimes(e.at, f.min).film) }), ciHelps(works, f.helps, today).map((h) => this.t(SW_HELP[h])).join(" · "), this.less(e.id)].filter(Boolean), this.money(this.now_price(e.id)))))}`;
    }
    kinds() { const S = this.S, p = this.now_price(S.id), u = this.h.unit(); return [{ what: this.t("bc_f_adults"), n: S.adults, each: p, ticket: true, bp: SW_TAX.ticket }, { what: this.t("bc_m_kids"), n: S.kids, each: bkShare(p, 6000), ticket: true, bp: SW_TAX.ticket }, { what: this.t("bc_m_seniors"), n: S.seniors, each: bkShare(p, 8000), ticket: true, bp: SW_TAX.ticket }, { what: this.t("bc_m_popcorn"), n: S.popcorn, each: 3 * u, ticket: false, bp: SW_TAX.snack }, { what: this.t("hm_o_water"), n: S.water, each: u, ticket: false, bp: SW_TAX.snack }].filter((x) => x.n); }
    basket() { const l = this.kinds(), b = ciBasket(l.map((x) => ({ what: x.what, amount: x.n * x.each, tax_bp: x.bp, ticket: x.ticket })), 0), gift = this.S.gift ? Math.min(this.gift.left(), b.total) : 0; return { lines: l, sum: b.total, gift, tax: [...b.taxes.values()].reduce((a, x) => a + x, 0) }; }
    /** The hall as a picture, the same one its owner draws: the page keeps the seats, the picture only chooses them. */
    seating = null;
    picker(P, took, people) {
        const old = this.seating, k = new PlanPick({ t: this.t, esc: (x) => this.e(x), num: (n) => this.num(n), money: (n) => this.money(n), act: "mp:pk", people, own_alone: !!this.lone() }, P, new Set([...P.names()].filter(([, w]) => took.has(w)).map(([i]) => i)));
        k.seats = this.S.seats;
        k.areas = this.areas;
        if (old) {
            k.zoom = old.zoom;
            k.note = old.note;
        }
        return (this.seating = k);
    }
    areas = new Map();
    /** An event's seats, chair places and standing places on one picture. */
    place_plan(id = this.S.id) { const own = this.halls.of("event", id); if (own)
        return own.plan; const e = this.ev(id), l = e.sections.filter((x) => x.kind !== "stand"); return ppHall("stage", l.map((x) => ({ n: x.rows[0].seats, count: x.rows.length, from: x.rows[0].id.charCodeAt(0) - 65, price: this.price(e.id, x.id), name: this.secName(x.id, x.kind), ...(x.kind === "chair" ? { mark: "wheelchair" } : {}) })), [5]); }
    P_of(id) { const H = this.ev(id).sections[0]; return ppHall("screen", [{ n: H.rows[0].seats, count: H.rows.length, price: 0 }], [3]); }
    took(id) { this.E.taken(id, this.ev(id).sections[0].id); return new Set([...this.E.tickets.values()].filter((t) => t.event === id && !["gone", "lost"].includes(t.state)).map((t) => t.seat)); }
    /** Each friend presses their own place on their own phone; here two of the sample friends have, the third has not yet. */
    friendsPlaces(film) {
        const X = this.friends, id = [...this.shows].filter(([, f]) => f === film).at(-1)[0], P = this.P_of(id), took = this.took(id), gone = new Set([...P.names()].filter(([, w]) => took.has(w)).map(([i]) => i));
        if (!X.T) {
            X.T = new PlanTogether([this.h.me, ...SW_FRIENDS], P, () => gone);
            const l = P.best(2, gone);
            if (l) {
                X.T.pick("ama", l[0]);
                X.T.pick("leo", l[1]);
            }
        }
        const T = X.T, old = this.seating, pal = (i) => { const w = T.whose(i); return w && w !== this.h.me ? SW_NAMES[w] : ""; }, k = new PlanPick({ t: this.t, esc: (x) => this.e(x), num: (n) => this.num(n), money: (n) => this.money(n), act: "mp:pk", people: () => 1, own_alone: true, friend: pal }, P, gone);
        if (old) {
            k.zoom = old.zoom;
            k.note = old.note;
        }
        const mine = T.picks.get(this.h.me);
        if (mine)
            k.mine.add(mine);
        this.seating = k;
        const by = P.names(), pals = SW_FRIENDS.map((w) => [SW_NAMES[w], T.picks.get(w)]);
        return `${this.h2(this.t("bc_m_places"))}${this.sub(this.t("bc_m_places_how"))}<ul class="bc-has">${pals.map(([w, i]) => `<li>${this.k.icon(i ? "ui-check" : "ui-clock")}<span>${this.e(`${w}: ${i ? by.get(i) : this.t("bc_m_not_yet")}`)}</span></li>`).join("")}</ul>${k.html()}`;
    }
    hall() {
        const S = this.S, e = this.ev(), took = this.took(e.id);
        return this.picker(this.P_of(e.id), took, () => S.adults + S.kids + S.seniors).html();
    }
    /** The hall took this guest's places out of its layout: other free places on the same picture, or the money back; what was paid stays the price. */
    again_html(o, m) {
        const l = m.ids.map((i) => this.E.tickets.get(i)).filter((t) => t.state === "lost"), film = this.shows.has(m.event), P = (film ? this.P_of(m.event) : this.place_plan(m.event)).again(), took = this.took(m.event), old = this.seating, S = this.S;
        S.seats = S.seats.slice(-l.length);
        for (const s of P.sections)
            s.price = 0;
        const k = new PlanPick({ t: this.t, esc: (x) => this.e(x), num: (n) => this.num(n), money: (n) => this.money(n), act: "mp:pk", people: () => l.length, own_alone: true }, P, new Set([...P.names()].filter(([, w]) => took.has(w)).map(([i]) => i)));
        k.seats = S.seats;
        if (old) {
            k.zoom = old.zoom;
            k.note = old.note;
        }
        this.seating = k;
        return `<section class="bc-ask">${this.info(this.t("bc_g_gone", { name: o.by.name, seats: l.map((t) => t.seat || this.t("bc_e_stand")).join(", ") }), "warning")}${this.big(this.t("bc_g_how", { n: this.num(l.length) }))}${k.html()}${this.say()}${this.acts(S.seats.length === l.length ? this.btn("choose:seats", this.t("bc_m_take"), "primary") : "", this.btn("choose:money", this.t("bc_l_back")))}</section>`;
    }
    /** A new layout came from the hall itself: whose place is gone is asked, each once. */
    arrives(id, P) {
        this.halls.arrive("event", id, this.ev(id).name, SW_BY[0].handle, P);
        const lost = new Set(this.E.arrived(id, llBlocks(this.halls.of("event", id).plan).map((b) => ({ id: b.id, level: b.level, kind: b.kind, side: "any", rows: b.rows, room: b.room, phases: [{ n: 0, price: b.price }] }))));
        for (const m of this.more.values())
            if (m.ids.some((i) => lost.has(i))) {
                m.changed = "place";
                this.S.seats = [];
                this.seating = null;
            }
    }
    /** Food and drinks brought to this guest's own place after the ticket was bought (LynkLayout 47): cinema and every event with places. */
    food = [];
    wants() { return Object.fromEntries([["popcorn", this.S.popcorn], ["water", this.S.water]].filter(([, n]) => n)); }
    eat(m, pay, amount = 0) {
        const u = this.h.unit(), t = this.E.tickets.get(m.ids[0]), left = (k) => this.snacks.stock.get(k) ?? 0;
        if (!t.seat || t.state === "lost")
            return false;
        try {
            const id = `f${this.food.length + 1}`, [o] = soOrder(id, t.id, t.seat, this.wants(), { popcorn: { price: 3 * u, left: left("popcorn") }, water: { price: u, left: left("water") } }, pay, this.h.now(), this.ev(m.event).at + 7200);
            if (!this.snacks.order(id, t.seat, new Map(Object.entries(this.wants()))).ok)
                return false;
            this.food.push(pay === "online" ? soPaid(o, amount) : o);
            return true;
        }
        catch (e) {
            if (e instanceof SoBad)
                return false;
            throw e;
        }
    }
    /** What became of it, as the people who bring it say. */
    brings(id, to) { this.food = this.food.map((o) => (o.id === id ? soStep(o, to, {})[0] : o)); if (to === "back")
        this.snacks.done(id, false);
    else if (to === "given")
        this.snacks.done(id, true); }
    eats(m) {
        const l = this.food.filter((o) => m.ids.includes(o.ticket));
        if (!l.length)
            return "";
        const name = { popcorn: "bc_m_popcorn", water: "hm_o_water" };
        return `<section class="bc-ask">${this.h2(this.t("bc_g_food"))}${l.map((o) => `${this.big(o.items.map(([k, n]) => `${this.num(n)} × ${this.t(name[k])}`).join(", "))}${this.info(o.state === "back" ? this.t(o.owed ? "bc_g_f_back" : "bc_g_f_none", { amount: this.money(o.owed) }) : this.t(o.state === "given" ? "bc_g_f_given" : o.state === "making" ? "bc_g_f_making" : "bc_m_brought", { seat: o.place }), o.state === "given" ? "success" : o.state === "back" ? "warning" : "info")}${o.pay === "cash" && o.state !== "given" && o.state !== "back" ? this.sub(this.t("bc_g_f_take", { amount: this.money(o.total) })) : ""}`).join("")}</section>`;
    }
    lone() { const S = this.S, r = S.seats[0]?.[0]; if (!r || S.seats.length < 2 || S.seats.some((s) => s[0] !== r))
        return null; const took = new Set([...this.E.tickets.values()].filter((t) => t.event === S.id && !["gone", "lost"].includes(t.state) && t.seat[0] === r).map((t) => Number(t.seat.slice(1)))), x = ciLonely(6, took, S.seats.map((s) => Number(s.slice(1))).sort((a, b) => a - b)); return x.alone.length && x.instead ? x.instead.map((n) => `${r}${n}`) : null; }
    show() {
        const S = this.S, e = this.ev(), f = this.films.get(this.shows.get(S.id)), T = ciTimes(e.at, f.min), n = S.adults + S.kids + S.seniors, b = this.basket(), lone = this.lone(), young = S.kids && f.from ? ciAge({ from: f.from, with_adult_from: f.with_adult }, [...Array(S.adults + S.seniors).fill(30), S.ages]) : [];
        const passes = !!this.fpass && n === 1 && S.adults === 1 && !S.popcorn && !S.water && e.at < this.fpass.until;
        const who = this.form(this.count("adults", this.t("bc_f_adults"), S.adults, 6), this.count("kids", this.t("bc_m_kids"), S.kids, 6), this.count("seniors", this.t("bc_m_seniors"), S.seniors, 6), S.kids ? this.count("ages", this.t("bc_m_youngest"), S.ages, 17) : "", this.count("popcorn", this.t("bc_m_popcorn"), S.popcorn, 6), this.count("water", this.t("hm_o_water"), S.water, 6));
        return `${this.head(f.name)}${this.big(this.when(e.at))}${this.sub(`${this.t("bc_m_film", { time: this.clock(T.film) })} · ${this.t("bc_m_ends", { time: this.clock(T.ends) })}`)}${this.less(e.id) ? this.info(this.less(e.id), "success") : ""}${who}${this.hall()}${S.seats.length !== n ? this.info(this.t("bc_m_pick", { n: this.num(n) })) : lone ? this.info(this.t("bc_m_lonely", { seats: lone.join(", ") }), "info", { fix: { label: this.t("bc_m_take"), act: `mp:these:${lone.join("-")}` } }) : ""}${young.length ? this.info(this.t("bc_m_too_young", { n: this.num(f.with_adult ?? f.from) }), "warning") : ""}${this.gift.left() ? this.ticks(this.tick("gift", S.gift, this.t("bc_m_gift", { amount: this.money(this.gift.left()) }))) : ""}${this.say()}<div class="bc-buy">${this.sums([...b.lines.map((x) => [`${x.what}: ${this.t("bc_each", { n: this.num(x.n), amount: this.money(x.each) })}`, this.money(x.n * x.each)]), ...(b.gift ? [[this.t("bc_m_gift_card"), `−${this.money(b.gift)}`]] : [])], b.sum - b.gift)}${this.sub(this.t("bc_m_tax", { amount: this.money(b.tax) }))}${S.seats.length === n && n && !young.length ? this.acts(passes ? this.btn("usefpass", this.t("bc_i_fpass_use"), "primary") : "", this.btn("pay", b.sum > b.gift ? this.t("bc_pay_now") : this.t("bc_book"), passes ? "secondary" : "primary")) : ""}</div>`;
    }
    // ---- friends in their own homes
    friendsPage() {
        const F = this.friends.F, all = SW_FRIENDS.length + 1, opts = [...this.films.values()], win = F.wins(), o = this.friends.order ? this.orders.get(this.friends.order) : null, parts = [...F.parts], mine = F.parts.get(this.h.me), done = parts.filter(([, p]) => p.ref).length;
        if (o && o.state !== "booked")
            return `${this.head(this.t("bc_m_friends"))}${this.big(`${o.title}, ${this.when(o.at)}`)}${this.heldLine(o)}${this.big(this.t("bc_share_paid", { paid: this.num(done), all: this.num(all) }))}<ul class="bc-has">${parts.map(([w, p]) => `<li>${this.k.icon(p.ref ? "ui-check" : "ui-clock")}<span data-names="off">${this.e(`${SW_NAMES[w] ?? this.t("bc_you")}: ${this.money(p.n)}`)}</span></li>`).join("")}</ul>${this.say()}${mine && !mine.ref ? this.acts(this.btn("part", this.t("bc_pay_part", { amount: this.money(mine.n) }), "primary")) : ""}${this.sub(this.t("bc_share_until", { time: this.clock(o.until) }))}`;
        return `${this.head(this.t("bc_m_friends"))}${this.h2(this.t("bc_m_vote"))}${this.list(opts.map((f) => this.row(`vote:${f.id}`, F.votes.get(this.h.me) === f.id ? "ui-check" : "ui-grid", f.name, [this.t("bc_m_votes", { n: this.num([...F.votes.values()].filter((v) => v === f.id).length) })], this.money(f.price))), "most_used")}${this.sub(this.t("bc_m_voted", { n: this.num(F.votes.size), all: this.num(all) }))}${win ? this.friendsPlaces(win) : ""}${this.say()}${win ? this.acts(this.btn("together", this.t("bc_m_keep", { film: this.films.get(win).name }), "primary")) : ""}`;
    }
    // ---- a ticket
    order() {
        const S = this.S, o = this.orders.get(S.id), m = o && this.more.get(o.id);
        if (!o || !m) {
            S.at = "list";
            return this.html();
        }
        if (o.state === "held")
            return `${this.head(o.title)}${this.heldLine(o)}${this.acts(this.btn("again", this.t("bc_pay_now"), "primary"))}`;
        const film = this.films.get(this.shows.get(m.event) ?? ""), e = this.ev(m.event), lines = film ? [this.t("bc_m_film", { time: this.clock(ciTimes(e.at, film.min).film) })] : [], live = o.state === "booked", b = [];
        const ask = m.changed === "place" ? this.again_html(o, m) : m.changed === "moved" ? this.choice(this.t("bc_e_moved", { when: this.when(e.at) }), this.btn("choose:day", this.t("bc_e_new_day"), "primary")) : m.changed === "off" ? this.choice(this.t("bc_e_off"), "") : m.changed === "stopped" ? this.choice(this.t("bc_m_stopped"), this.btn("choose:again", this.t("bc_m_again"), "primary")) : "";
        if (live && !ask && !S.open) {
            if (film || this.E.tickets.get(m.ids[0])?.seat)
                b.push(this.btn("open:snacks", this.t(film ? "bc_m_bring" : "bc_g_food"), "secondary", false));
            if (!film && !m.link)
                b.push(this.btn("open:pass", this.t("bc_e_pass"), "secondary", false));
            if (this.h.now() < e.at - 3600 && film)
                b.push(this.btn("open:cancel", this.t("bo_cancel_booking"), "secondary", false));
        }
        const pass = S.open === "pass" ? this.box(this.t("bc_e_pass"), `${this.info(this.t("bc_e_pass_how"))}${this.form(this.pick("price", this.t("bc_e_price"), S.price, [["all", this.money(o.paid)], ["half", this.money(Math.floor(o.paid / 2))], ["free", this.t("bc_free")]]))}`, this.btn("pass", this.t("bc_share_go"), "primary")) : "", link = m.link && live ? this.info(this.t("bc_e_link"), "info") + `<p class="bc-link" dir="ltr">${this.e(m.link)}</p>` + this.acts(this.btn("unlink", this.t("bc_e_unlink"))) : "";
        const snacks = S.open === "snacks" ? this.box(this.t(film ? "bc_m_bring" : "bc_g_food"), this.form(this.count("popcorn", this.t("bc_m_popcorn"), S.popcorn, 6), this.count("water", this.t("hm_o_water"), S.water, 6)) + this.big(this.money((3 * S.popcorn + S.water) * this.h.unit())), this.btn("snacks", this.t("bc_pay_now"), "primary") + this.btn("snackscash", this.t("bc_g_f_cash"))) : "", cancel = S.open === "cancel" ? this.box(this.t("bc_cancel"), this.info(this.t("bc_cancel_nothing"), "info", o.paid ? { how: this.t("bc_cancel_free", { amount: this.money(this.own(o)) }) } : {}), this.btn("cancel", this.t("bo_cancel_booking"), "primary")) : "";
        return `${this.head(this.t("bc_ticket"))}${this.say()}${ask}${m.changed === "passed" ? this.big(`${o.title}, ${this.when(o.at)}`) : this.card(o, lines)}${m.brought ? this.info(this.t("bc_m_brought", { seat: m.brought }), "success") : ""}${this.eats(m)}${this.paidLine(o)}${link}${pass}${snacks}${cancel}${this.acts(...b)}`;
    }
    /** What this guest paid: with friends only the own part, because each one gets their own back. */
    own(o) { return this.friends?.order === o.id ? this.friends.F.parts.get(this.h.me).n : o.paid; }
    html() { const S = this.S; if (S.at === "fpass")
        return this.passPage(); if (S.at === "private")
        return this.privatePage(); if (S.at === "season")
        return this.seasonPage(); const X = S.at === "order" ? this.orders.get(S.id) : undefined; if (X && X.state !== "held" && this.extra.has(X.id))
        return this.extra.get(X.id).kind === "fpass" ? this.passPage() : this.extraPage(X); if (S.at === "friends" && this.friends?.order && this.orders.get(this.friends.order)?.state === "booked") {
        S.at = "order";
        S.id = this.friends.order;
    } return S.at === "order" ? this.order() : S.at === "friends" ? this.friendsPage() : S.svc === "event" ? (S.at === "one" ? this.one() : this.events()) : S.at === "one" ? this.show() : this.cinema(); }
    input(f, v, on) { const S = this.S, n = Number(v) || 0; S.why = ""; if (f === "film" || f === "day")
        S[f] = v;
    else if (f === "hour")
        S.hour = n;
    else if (f === "adult")
        S.adult = on;
    else if (f === "gift")
        S.gift = on;
    else if (f === "price")
        S.price = v;
    else if (f === "n" || f === "adults" || f === "kids" || f === "seniors" || f === "ages" || f === "popcorn" || f === "water")
        S[f] = n; if (["adults", "kids", "seniors"].includes(f))
        S.seats = S.seats.slice(0, S.adults + S.kids + S.seniors); }
    /** Held at the price that was shown; a friend's or a changed ticket never costs more. */
    hold() {
        const S = this.S, e = this.ev(), film = this.shows.has(e.id), key = `${this.h.me}-${this.h.now()}-${++this.n}`, b = film ? this.basket() : null, r = film ? this.E.hold(e.id, "H", this.h.me, { seats: S.seats, key }) : this.E.hold(e.id, S.sec, this.h.me, { ...(S.seats.length === S.n ? { seats: S.seats } : { n: S.n }), key, adult: S.adult, needs_chair: e.sections.some((x) => x.id === S.sec && x.kind === "chair") });
        if (!r.ok)
            return this.fail(r.why);
        if (film) {
            const each = b.lines.filter((x) => x.ticket).flatMap((x) => Array(x.n).fill(x.each));
            r.ids.forEach((id, i) => { this.E.tickets.get(id).price = each[i]; });
        }
        const total = b ? b.sum - b.gift : r.total, o = this.make({ svc: S.svc, by: film ? SW_BY[1] : SW_BY[0], title: e.name, at: e.at, total, what: film ? S.seats.join(", ") : "", until: this.h.now() + SHOWS.hold_s });
        if (b?.gift)
            this.gift.use(o.id, b.gift);
        this.more.set(o.id, { key, ids: r.ids, event: e.id, snacks: new Map([["popcorn", S.popcorn], ["water", S.water]].filter(([, n]) => n)), gift: b?.gift ?? 0, link: "", changed: "", brought: "" });
        S.id = o.id;
        S.at = "order";
        if (!total) {
            this.paid(o.id, 0, "gift");
            return null;
        }
        return { do: "pay", order: o.id, amount: total };
    }
    booked(o, _n, ref) {
        const X = this.extra.get(o.id);
        if (X) {
            if (this.h.now() > o.until || (X.kind === "private" && !this.hallFree(X.from, X.to, o.id)))
                return false;
            if (X.kind === "fpass") {
                const P = new CiPass(this.h.me, this.h.zone());
                P.move("phone");
                this.fpass = { order: o.id, P, until: X.to };
            }
            else
                o.codes = [{ name: "", code: this.h.code() }];
            return true;
        }
        const m = this.more.get(o.id);
        if (this.friends?.order === o.id && !this.friends.F.end(this.h.now())?.booked)
            return false;
        const sum = m.ids.reduce((n, i) => n + this.E.tickets.get(i).price, 0), r = this.E.paid(m.key, sum);
        if (!r.ok) {
            if (m.gift)
                this.gift.back(o.id);
            return false;
        }
        o.codes = [...(r.codes ?? [])].map(([id, code]) => { const t = this.E.tickets.get(id); return { name: t.seat || this.secName(t.section, "stand"), code }; });
        if (m.snacks.size) {
            this.snacks.order(o.id, this.E.tickets.get(m.ids[0]).seat, m.snacks);
            m.brought = this.E.tickets.get(m.ids[0]).seat;
        }
        void ref;
        return true;
    }
    /** A friend's part, or snacks for the seat: paid beside the ticket. */
    paid(id, amount, ref) { const p = this.friends, o = this.orders.get(id); if (p && p.order === id && o && !o.paid) {
        if (!p.F.pay(this.h.me, ref, this.h.now()))
            return false;
        if (p.F.end(this.h.now())?.booked)
            return super.paid(id, o.total, ref);
        return true;
    } const m = this.more.get(id); if (o?.paid && m && this.S.open === "snacks") {
        if (!this.eat(m, "online", amount))
            return false;
        o.paid += amount;
        o.total += amount;
        this.S.open = "";
        return true;
    } return super.paid(id, amount, ref); }
    /** The sandbox plays the friends: their votes and their parts. */
    othersPay() { const p = this.friends; if (!p)
        return; for (const w of SW_FRIENDS)
        p.F.pay(w, `r-${w}`, this.h.now()); }
    act(a) {
        const S = this.S, [k = "", ...r] = a.split(":"), v = r.join(":");
        S.why = "";
        const did = S.did;
        S.did = "";
        if (k === "back") {
            S.open = "";
            if (S.at === "list")
                return { do: "home" };
            if (S.at === "order")
                return { do: "mine" };
            S.at = "list";
            S.seats = [];
            return null;
        }
        if (k === "fpass" || k === "private" || k === "season") {
            S.at = k;
            if (!S.day)
                S.day = bkDate(this.on(2, 600), this.h.zone());
            return null;
        }
        if (k === "one") {
            const f = this.fresh(S.svc);
            Object.assign(S, f, { at: "one", id: v, sec: this.ev(v).sections[0].id });
            return null;
        }
        if (k === "sec") {
            S.sec = v;
            return null;
        }
        if (k === "open") {
            S.open = v;
            S.popcorn = v === "snacks" ? 1 : 0;
            S.water = 0;
            S.did = v ? "" : did;
            return null;
        }
        if (k === "pk" && S.at === "friends") {
            const p = this.seating, T = this.friends.T;
            if (!p || !T)
                return null;
            if (v === "best") {
                const near = T.all()?.get(this.h.me);
                if (near && T.picks.get(this.h.me) !== near)
                    T.pick(this.h.me, near);
                return null;
            }
            p.act(v);
            const id = [...p.mine][0] ?? "", had = T.picks.get(this.h.me) ?? "";
            if (id !== had)
                T.pick(this.h.me, id || had);
            return null;
        }
        if (k === "pk") {
            const p = this.seating;
            if (!p)
                return null;
            p.act(v);
            S.seats = p.seats;
            if (p.areas.size) {
                const to = p.P.title(p.P.part([...p.areas.keys()][0]));
                p.areas.clear();
                S.seats = [];
                if (this.ev().sections.some((x) => x.id === to))
                    S.sec = to;
                return null;
            }
            if (S.at === "one" && !this.shows.has(S.id) && S.seats.length) {
                const sec = (x) => this.ev().sections.find((c) => c.rows.some((r) => { const n = Number(x.slice(r.id.length)); return x.startsWith(r.id) && n >= 1 && n <= r.seats && !r.not?.includes(n); }))?.id ?? "", at = sec(S.seats.at(-1));
                S.sec = at;
                S.seats = S.seats.filter((x) => sec(x) === at);
            }
            return null;
        }
        if (k === "seat") {
            const n = S.adults + S.kids + S.seniors;
            S.seats = S.seats.includes(v) ? S.seats.filter((x) => x !== v) : [...S.seats, v].slice(-Math.max(1, n));
            return null;
        }
        if (k === "these") {
            S.seats = v.split("-");
            return null;
        }
        if (!this.h.online())
            return null;
        if (k === "join") {
            this.line.join(77);
            this.wait = 1;
            return null;
        }
        if (k === "pay")
            return this.hold();
        if (["buyfpass", "buyprivate", "buyseason", "stream", "usefpass", "watch", "sell", "keep"].includes(k))
            return this.more_act(k, v);
        if (k === "friends") {
            this.friends ??= { F: new CiFriends([this.h.me, ...SW_FRIENDS], [...this.films.keys()]), order: "", T: null };
            S.at = "friends";
            return null;
        }
        if (k === "vote") {
            const F = this.friends.F;
            F.vote(this.h.me, v);
            SW_FRIENDS.forEach((w, i) => F.vote(w, i === 2 ? "mask" : "river"));
            this.friends.T = null;
            this.seating = null;
            return null;
        }
        if (k === "together") {
            const F = this.friends.F, film = F.wins(), id = [...this.shows].filter(([, f]) => f === film).at(-1)[0], e = this.ev(id), n = SW_FRIENDS.length + 1, key = `${this.h.me}-g${++this.n}`, T = this.friends.T, all = T?.picks.size ? T.all() : null, called = this.P_of(id).names(), x = this.E.hold(id, "H", this.h.me, all ? { seats: [...all.values()].map((i) => called.get(i)), key } : { n, key });
            if (!x.ok)
                return this.fail(x.why);
            const o = this.make({ svc: "cinema", by: SW_BY[1], title: e.name, at: e.at, total: x.total, what: x.ids.map((i) => this.E.tickets.get(i).seat).join(", ") });
            F.hold(x.total, this.h.now());
            this.more.set(o.id, { key, ids: x.ids, event: id, snacks: new Map(), gift: 0, link: "", changed: "", brought: "" });
            this.friends.order = o.id;
            return null;
        }
        if (k === "part") {
            const p = this.friends;
            return { do: "pay", order: p.order, amount: p.F.parts.get(this.h.me).n };
        }
        const x0 = this.orders.get(S.id), X = x0 && this.extra.get(x0.id);
        if (x0 && X) {
            if (k === "again")
                return x0.until > this.h.now() ? { do: "pay", order: x0.id, amount: x0.total } : this.fail("hold_over");
            if (k === "cancel") {
                S.open = "";
                return this.giveBack(x0, this.extraBack(x0, X));
            }
            return null;
        }
        const o = this.orders.get(S.id), m = o && this.more.get(o.id);
        if (!o || !m)
            return null;
        if (k === "again")
            return o.until > this.h.now() ? { do: "pay", order: o.id, amount: o.total } : this.fail("hold_over");
        if (k === "pass") {
            m.link = `lynkomni.com/booking/ticket#${this.h.code()}${this.h.code()}`;
            S.open = "";
            return null;
        }
        if (k === "unlink") {
            m.link = "";
            return null;
        }
        if (k === "snacks")
            return S.popcorn + S.water ? { do: "pay", order: o.id, amount: (3 * S.popcorn + S.water) * this.h.unit() } : null;
        if (k === "snackscash") {
            if (S.popcorn + S.water && !this.eat(m, "cash"))
                S.why = "bo_why_full";
            S.open = "";
            return null;
        }
        if (k === "cancel") {
            S.open = "";
            for (const f of this.food)
                if (m.ids.includes(f.ticket) && f.state === "paid")
                    this.brings(f.id, "back");
            this.E.back(m.ids);
            if (m.gift)
                this.gift.back(o.id);
            if (this.by_pass.delete(o.id)) {
                this.fpass?.P.back(o.at);
                o.state = "cancelled";
                return null;
            }
            return this.giveBack(o, this.own(o));
        }
        if (k === "choose") {
            const how = m.changed;
            m.changed = "chosen";
            if (v === "money") {
                if (how === "stopped") {
                    const back = ciStopped(60, 100, [{ id: o.id, paid: o.paid, choice: "money" }])[0].owed;
                    return this.giveBack(o, back);
                }
                const x = evChanged(SHOWS.event.ends, "money_back", 0, [{ id: o.id, who: this.h.me, paid: o.paid, lang: this.k.lang }]);
                if (!x.ok)
                    return null;
                this.E.back(m.ids);
                return this.giveBack(o, o.paid);
            }
            if (v === "seats") {
                const l = m.ids.filter((i) => this.E.tickets.get(i).state === "lost"), was = l.map((i) => this.E.tickets.get(i).seat), r = this.E.reseat(l, S.seats);
                if (!r.ok) {
                    m.changed = how;
                    return this.fail(r.why === "taken" ? "no_place" : r.why);
                }
                l.forEach((i) => { this.food = soMoved(this.food, i, this.E.tickets.get(i).seat); });
                l.forEach((i, j) => { const c = o.codes.find((x) => x.name === (was[j] || this.t("bc_e_stand"))); if (c)
                    c.name = this.E.tickets.get(i).seat; });
                const seats = m.ids.map((i) => this.E.tickets.get(i).seat).filter(Boolean).join(", ");
                if (o.what)
                    o.what = seats;
                S.did = this.t("bc_g_new", { seats });
                S.seats = [];
                return null;
            }
            if (v === "again")
                S.did = this.t("bc_m_again_ok");
            else
                o.at = this.ev(m.event).at;
            return null;
        }
        return null;
    }
    /** Taken by the friend: the old codes stop, and the price that was asked comes back from the partner. */
    taken(id) { const o = this.orders.get(id), m = this.more.get(id); if (!o || !m?.link)
        return null; const share = this.S.price === "all" ? 1 : this.S.price === "half" ? 0.5 : 0; let n = 0; for (const i of m.ids) {
        const t = this.E.tickets.get(i), p = Math.floor(t.paid * share);
        if (this.E.pass(i, this.h.me, "friend", p).ok)
            n += p;
    } m.link = ""; m.changed = "passed"; o.codes = []; o.state = "cancelled"; this.S.did = this.t("bc_e_passed"); if (!n)
        return null; o.back = n; return { do: "back", order: id, amount: n }; }
    waits = ["pass", "together", "sell"];
    later(a, id) { if (a.startsWith("sell")) {
        const o = this.orders.get(id), l = this.extra.get(id)?.matches, i = l?.findIndex((x) => x.state === "selling") ?? -1;
        if (!o || !l || i < 0)
            return null;
        if (!evResell(l.map((x) => x.part), new Map([[i, l[i].part]]), new Set(l.flatMap((x, j) => (x.at < this.h.now() ? [j] : []))), 0).ok)
            return null;
        l[i].state = "sold";
        o.back += l[i].part;
        return { do: "back", order: id, amount: l[i].part };
    } if (a === "together") {
        this.othersPay();
        const p = this.friends, o = this.orders.get(p.order);
        if (p.F.end(this.h.now())?.booked && !o.paid)
            super.paid(o.id, o.total, "friends");
        return null;
    } return this.taken(id); }
    // ---- a film pass, a hall for one group, a season and a place at home
    by_pass = new Set();
    hall1 = [];
    hallFree(from, to, but = "") { const busy = [...this.shows].map(([id, f]) => { const at = this.ev(id).at; return [at, ciTimes(at, this.films.get(f).min).ends]; }), mine = [...this.extra].filter(([id, x]) => x.kind === "private" && id !== but && this.orders.get(id).state === "booked").map(([, x]) => [x.from, x.to]); return ciHall([{ id: "H", seats: SW_HALL, busy: [...busy, ...mine, ...this.hall1] }], 1, from, to) !== null; }
    sell(kind, x) { const o = this.make({ svc: x.svc ?? "cinema", by: SW_BY[x.svc === "event" ? 0 : 1], title: x.title, at: x.at, total: x.total, what: x.what ?? "" }); this.extra.set(o.id, { kind, from: x.at, to: x.to, matches: x.matches ?? [], watch: "" }); this.S.id = o.id; this.S.at = "order"; return { do: "pay", order: o.id, amount: o.total }; }
    passPage() { const F = this.fpass, top = this.head(this.t("bc_i_fpass")); if (F)
        return `${top}${this.say()}${this.info(this.t("bc_i_fpass_how"))}${this.big(this.t("bc_v_until", { date: this.date(bkDate(F.until, this.h.zone())) }))}${this.list([...this.shows].map(([id]) => this.ev(id)).filter((e) => e.at > this.h.now() && e.at < F.until).sort((a, b) => a.at - b.at).map((e) => this.row(`one:${e.id}`, "ui-grid", e.name, [this.when(e.at)], this.t("bc_free"))))}`; return `${top}${this.big(this.t("bc_i_fpass_how"))}<div class="bc-buy">${this.sums([], 20 * this.h.unit())}${this.acts(this.btn("buyfpass", this.t("bc_pay_now"), "primary"))}</div>`; }
    privateAsk() { const S = this.S, film = this.films.get(S.film), from = this.at(S.day, S.hour), to = ciTimes(from, film.min, 0).ends; return { film, from, to, free: from > this.h.now() && this.hallFree(from, to), price: bkShare(film.price * SW_HALL, 6000) }; }
    privatePage() { const S = this.S, a = this.privateAsk(); return `${this.head(this.t("bc_i_private"))}${this.big(this.t("bc_i_private_how", { n: this.num(SW_HALL) }))}${this.form(this.pick("film", this.t("bc_m_vote"), S.film, [...this.films.values()].map((f) => [f.id, f.name]), "alpha"), this.days("day", S.day, 14, 1), this.pick("hour", this.t("bc_pick_time"), String(S.hour), [600, 720, 840, 960, 1080, 1200].map((m) => [String(m), this.clock(this.at(S.day, m))])))}${a.film.from ? this.sub(this.t("bc_m_age", { n: this.num(a.film.from) })) : ""}${this.say()}${a.free ? `<div class="bc-buy">${this.sums([], a.price)}${this.acts(this.btn("buyprivate", this.t("bc_pay_now"), "primary"))}</div>${this.sub(this.t("bc_m_ends", { time: this.clock(a.to) }))}` : this.info(this.t("bc_i_private_busy"), "warning")}`; }
    season() { const p = evSeason(110 * this.h.unit(), SW_MATCHES.length); return SW_MATCHES.map((name, i) => ({ name, at: this.on(14 + 14 * i, 960), part: p[i] })); }
    seasonPage() { const l = this.season(); return `${this.head(this.t("bc_i_season"))}${this.big(this.t("bc_i_season_how", { n: this.num(l.length) }))}${this.facts(l.map((m) => `${m.name}: ${this.when(m.at)}`))}${this.say()}<div class="bc-buy">${this.sums([], l.reduce((n, m) => n + m.part, 0))}${this.acts(this.btn("buyseason", this.t("bc_pay_now"), "primary"))}</div>${this.facts([this.t("bc_i_season_rule")])}`; }
    /** What comes back: a hall until a day before, a season only for matches that are still the guest's own, a place at home until it starts. */
    extraBack(o, X) { const now = this.h.now(); return X.kind === "season" ? X.matches.filter((m) => m.state !== "sold" && m.at > now + 86400).reduce((n, m) => n + m.part, 0) : X.kind === "private" ? (now <= X.from - 86400 ? o.paid : 0) : now < X.from ? o.paid : 0; }
    extraPage(o) {
        const S = this.S, X = this.extra.get(o.id), live = o.state === "booked", now = this.h.now(), rows = X.matches.map((m, i) => `<section class="bc-ask"><h2 class="bc-g">${this.e(m.name)}</h2><p class="bc-sub">${this.e(this.when(m.at))}</p>${m.state === "sold" ? this.info(this.t("bc_i_sold", { amount: this.money(m.part) }), "success") : m.state === "selling" ? this.info(this.t("bc_i_selling")) + this.acts(this.btn(`keep:${i}`, this.t("bc_e_unlink"))) : live && m.at > now ? this.acts(this.btn(`sell:${i}`, this.t("bc_i_sell", { amount: this.money(m.part) }))) : ""}</section>`).join("");
        const watch = X.kind !== "stream" || !live ? "" : X.watch === "in" ? this.info(this.t("bc_i_watching"), "success") : `${X.watch ? this.info(this.t(X.watch === "early" ? "bc_i_early" : "bc_i_over", { when: this.when(X.from) })) : ""}${X.watch === "over" ? "" : this.acts(this.btn("watch", this.t("bc_i_watch"), "primary"))}`;
        return `${this.head(this.t("bc_ticket"))}${this.say()}${this.card(o, X.kind === "private" ? [this.t("bc_i_private_how", { n: this.num(SW_HALL) }), this.t("bc_m_ends", { time: this.clock(X.to) })] : [])}${this.paidLine(o)}${watch}${rows}${S.open === "cancel" ? this.askCancel(o, this.extraBack(o, X)) : live && this.extraBack(o, X) ? this.acts(this.btn("open:cancel", this.t("bo_cancel_booking"), "secondary", false)) : ""}`;
    }
    more_act(k, v) {
        const S = this.S, now = this.h.now(), o = this.orders.get(S.id), X = o && this.extra.get(o.id);
        if (k === "buyfpass")
            return this.fpass ? null : this.sell("fpass", { title: this.t("bc_i_fpass"), at: now, to: now + 30 * 86400, total: 20 * this.h.unit() });
        if (k === "buyprivate") {
            const a = this.privateAsk();
            if (!a.free)
                return this.fail("full");
            return this.sell("private", { title: a.film.name, at: a.from, to: a.to, total: a.price });
        }
        if (k === "buyseason") {
            const l = this.season();
            return this.sell("season", { svc: "event", title: "City Cup", at: l[0].at, to: l.at(-1).at, total: l.reduce((n, m) => n + m.part, 0), matches: l.map((m) => ({ ...m, state: "mine" })) });
        }
        if (k === "stream") {
            const e = this.ev("concert");
            this.stream ??= new EvStream({ from: e.at, to: e.at + 4 * 3600, countries: new Set(["here"]) });
            return this.sell("stream", { svc: "event", title: e.name, at: e.at, to: e.at + 4 * 3600, total: 9 * this.h.unit(), what: this.t("bc_i_stream") });
        }
        if (k === "usefpass") {
            const F = this.fpass, e = this.ev();
            if (!F || S.seats.length !== 1 || S.adults !== 1 || S.kids + S.seniors + S.popcorn + S.water > 0 || e.at >= F.until)
                return null;
            const u = F.P.use(e.at, { who: this.h.me, phone: "phone" });
            if (!u.ok) {
                S.why = "bc_i_fpass_today";
                return null;
            }
            const key = `${this.h.me}-p${++this.n}`, r = this.E.hold(e.id, "H", this.h.me, { seats: S.seats, key });
            if (!r.ok) {
                F.P.back(e.at);
                return this.fail(r.why);
            }
            this.E.tickets.get(r.ids[0]).price = 0;
            const b = this.make({ svc: "cinema", by: SW_BY[1], title: e.name, at: e.at, total: 0, what: S.seats[0] });
            this.more.set(b.id, { key, ids: r.ids, event: e.id, snacks: new Map(), gift: 0, link: "", changed: "", brought: "" });
            this.by_pass.add(b.id);
            S.id = b.id;
            S.at = "order";
            this.free(b);
            return null;
        }
        if (!o || !X || o.state !== "booked")
            return null;
        if (k === "watch") {
            const w = this.stream.watch(o.id, "phone", "here", now);
            X.watch = w.ok ? "in" : w.why === "early" ? "early" : "over";
            return null;
        }
        const m = X.matches[Number(v)];
        if (!m || m.at <= now || m.state === "sold")
            return null;
        m.state = k === "sell" ? "selling" : "mine";
        return null;
    }
    coming() { return super.coming().filter((o) => this.extra.get(o.id)?.kind !== "fpass"); }
    sample(k) {
        const S = () => this.S, buy = () => { const r = this.act("pay"); if (r?.do === "pay")
            this.paid(r.order, r.amount, "prov"); return this.S.id; }, film = () => { this.start("cinema"); this.act("one:river-900"); this.act("seat:E3"); this.act("seat:E4"); };
        if (k.startsWith("show")) {
            this.start("event");
            if (k === "show")
                return null;
            if (k === "show_dinner") {
                this.act("one:dinner");
                return null;
            }
            if (k === "show_garden") {
                this.act("one:garden");
                this.S.n = 3;
                this.html();
                this.act("pk:best");
                return null;
            }
            if (k.startsWith("show_season")) {
                this.act("season");
                if (k !== "show_season") {
                    const r = this.act("buyseason");
                    if (r?.do === "pay")
                        this.paid(r.order, r.amount, "prov");
                    this.act("sell:1");
                    this.later("sell", this.S.id);
                    if (k === "show_season_sell") {
                        this.act("sell:0");
                    }
                }
                return null;
            }
            if (k.startsWith("show_stream")) {
                this.act("one:concert");
                const r = this.act("stream");
                if (r?.do === "pay")
                    this.paid(r.order, r.amount, "prov");
                if (k === "show_stream_on") {
                    const X = this.extra.get(this.S.id);
                    X.watch = "in";
                    X.from = this.h.now() - 600;
                    this.orders.get(this.S.id).at = X.from;
                }
                else
                    this.act("watch");
                return null;
            }
            if (k.startsWith("show_food")) {
                this.act("one:garden");
                this.S.n = 2;
                this.html();
                this.act("pk:best");
                buy();
                this.act("open:snacks");
                if (k === "show_food")
                    return null;
                Object.assign(this.S, { popcorn: 1, water: 2 });
                if (k === "show_food_cash")
                    this.act("snackscash");
                else {
                    const r = this.act("snacks");
                    if (r?.do === "pay")
                        this.paid(r.order, r.amount, "prov");
                }
                const f = this.food.at(-1);
                if (k !== "show_food_cash")
                    this.brings(f.id, k === "show_food_back" ? "back" : k === "show_food_there" ? "given" : "making");
                if (k === "show_food_back") {
                    this.orders.get(this.S.id).back += f.total;
                    return { do: "back", order: this.S.id, amount: f.total };
                }
                return null;
            }
            if (k.startsWith("show_gone")) {
                this.act("one:garden");
                this.S.n = 2;
                this.html();
                this.act("pk:best");
                buy();
                const seat = this.E.tickets.get(this.more.get(this.S.id).ids[0]).seat;
                this.arrives("garden", this.garden(this.h.unit(), seat));
                if (k !== "show_gone") {
                    this.html();
                    this.act("pk:best");
                    if (k === "show_gone_new")
                        this.act("choose:seats");
                    if (k === "show_gone_back")
                        return this.act("choose:money");
                }
                return null;
            }
            if (k === "show_line" || k === "show_place") {
                this.act("one:final");
                this.act("join");
                if (k === "show_place") {
                    this.line.open();
                    this.line.next(1);
                    this.ev("final").opens = this.h.now();
                }
                return null;
            }
            if (k === "show_adult") {
                this.act("one:late");
                this.act("pay");
                return null;
            }
            this.act("one:concert");
            if (k === "show_one")
                return null;
            if (k === "show_pay")
                return this.act("pay");
            const id = buy(), m = this.more.get(id);
            if (k === "show_pass")
                this.act("open:pass");
            if (k === "show_link" || k === "show_passed") {
                this.act("pass");
                if (k === "show_passed")
                    return this.taken(id);
            }
            if (k === "show_moved") {
                this.ev("concert").at += 7 * 86400;
                m.changed = "moved";
            }
            if (k === "show_off")
                m.changed = "off";
            if (k === "show_back") {
                m.changed = "off";
                return this.act("choose:money");
            }
            return null;
        }
        this.start("cinema");
        if (k === "film")
            return null;
        if (k === "film_less") {
            this.act("one:river-soon");
            return null;
        }
        if (k.startsWith("film_private")) {
            this.act("private");
            if (k === "film_private_busy") {
                this.S.day = bkDate(this.on(1, 600), this.h.zone());
                this.S.hour = 1080;
            }
            if (k === "film_private_mine") {
                const r = this.act("buyprivate");
                if (r?.do === "pay")
                    this.paid(r.order, r.amount, "prov");
            }
            return null;
        }
        if (k.startsWith("film_unlimited")) {
            this.act("fpass");
            if (k === "film_unlimited")
                return null;
            const r = this.act("buyfpass");
            if (r?.do === "pay")
                this.paid(r.order, r.amount, "prov");
            if (k === "film_unlimited_mine")
                return null;
            this.act("one:river-900");
            this.S.adults = 1;
            this.act("seat:E3");
            if (k === "film_unlimited_use")
                return null;
            this.act("usefpass");
            if (k === "film_unlimited_today") {
                this.act("back");
                this.S.at = "list";
                this.act("one:mask-1080");
                this.S.adults = 1;
                this.act("seat:E3");
                this.act("usefpass");
            }
            return null;
        }
        if (k.startsWith("film_f")) {
            this.act("friends");
            if (k === "film_friends")
                return null;
            this.act("vote:river");
            if (k === "film_fvote")
                return null;
            this.act("together");
            this.othersPay();
            if (k === "film_fpaid") {
                this.paid(this.friends.order, 0, "me");
                this.S.id = this.friends.order;
                this.S.at = "order";
            }
            return null;
        }
        if (k === "film_young") {
            this.act("one:mask-1080");
            Object.assign(S(), { adults: 1, kids: 1, ages: 10, seats: ["C4", "C5"] });
            return null;
        }
        if (k === "film_lonely") {
            this.act("one:river-900");
            S().seats = ["C3", "C4"];
            return null;
        }
        film();
        if (k === "film_one")
            return null;
        Object.assign(S(), { adults: 1, kids: 1, popcorn: 1, water: 2, gift: true });
        if (k === "film_basket")
            return null;
        if (k === "film_pay")
            return this.act("pay");
        if (k !== "film_eaten")
            Object.assign(S(), { popcorn: 0, water: 0 });
        const id = buy(), m = this.more.get(id);
        if (k === "film_bring")
            this.act("open:snacks");
        if (k === "film_cancel")
            this.act("open:cancel");
        if (k === "film_stopped")
            m.changed = "stopped";
        if (k === "film_again") {
            m.changed = "stopped";
            this.act("choose:again");
        }
        return null;
    }
}
