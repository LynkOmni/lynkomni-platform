/** The frame every LynkOmni map stands in (MAP; the owner's rule "One map everywhere", 25 December 2026): the same streets, names, five
 *  colours, aids, tools and hand on every screen of every service. LynkMap's own page (ts/src/mapview.ts) and the map on a service's screen
 *  (ts/src/fleetmap.ts) are both this class, so the two can never differ; no service draws a map or a frame of its own.
 *  Always there: Standard, Light, Dark, Satellite, Terrain and Same as this device; high contrast, bright sunlight, less data; free moving,
 *  zooming, turning and tilting; north, globe, day and night, coordinates and grid, scale, search, my position (only after a tap) and the
 *  source line. A colour or setting chosen once holds on every map: it is kept under one key (catalog/storage.v1.json map).
 *  Words: web/map (mp_). Styles: web/shell/map.css. Nothing here leaves the device. */
import { mpScale } from "./mapdraw.js";
import { MpScene } from "./mapdraw.js";
import { MAP_REG } from "./map.generated.js";
import { MAP_STYLES } from "./mapstyle.generated.js";
import { mpDecimal, mpFold, mpRead } from "./mapgeo.js";
import { MapWhere, mwDevice } from "./mapwhere.js";
import { noticeHtml } from "./errorbox.js";
import { MapUi } from "./mapui.js";
import { locDistanceM } from "./location.js";
export const MF_CITY = [-1_284_100, 36_821_900], MF_INNER = [{ name: "Upper Hill", at: [-1_299_000, 36_816_000] }, { name: "Westlands", at: [-1_267_600, 36_810_800] }, { name: "Nairobi", at: MF_CITY }, { name: "Eastleigh", at: [-1_275_000, 36_850_000] }];
/** The words that come through a name put together from a choice, kept with every page that has a map. */
const MF_LOOKS = { standard: "mp_st_standard", light: "mp_st_light", dark: "mp_st_dark", satellite: "mp_st_satellite", terrain: "mp_st_terrain" };
const MF_AIDS = [["contrast", "mp_z_contrast"], ["sun", "mp_z_sun"], ["data", "mp_z_data"], ["traffic", "mp_tr"]], MF_JAM = [["flowing", "mp_tr_flow"], ["slow", "mp_tr_slow"], ["heavy", "mp_tr_heavy"]];
export class MapFrame {
    h;
    land;
    el;
    ui;
    city = new MpScene({});
    world = null;
    lang = "";
    wide_open = false;
    city_open = false;
    flat = false;
    grid = true;
    night = false;
    style = null;
    miles = null;
    styles = false;
    pic = {};
    aids = new Set();
    query = "";
    found = [];
    loud = false;
    whereI;
    constructor(h, land) {
        this.h = h;
        this.land = land;
        this.choices();
        this.whereI = new MapWhere(() => this.door(), (was) => this.placed(was));
    }
    door() { return this.h.door?.() ?? mwDevice(() => this.el, () => this.T); }
    /** Tools a map has beyond the ones every map has. */
    moreTools() { return ""; }
    moreSays() { return ""; }
    /** On LynkMap itself a person may share their own speed. */
    jamMore() { return ""; }
    freed() { }
    // ---- words and figures, all in the reader's language and units
    T = (k, v) => this.h.t(k, v);
    X = (k, v) => this.h.esc(this.h.t(k, v));
    num = (n, o = {}) => new Intl.NumberFormat(this.h.locale(), o).format(n);
    get mi() { return this.miles ?? MAP_REG.geo.speed_mph.includes(this.h.home().country); }
    unit = (n, unit, d = 0) => this.num(n, { style: "unit", unit, unitDisplay: "short", maximumFractionDigits: d });
    km = (m) => (this.mi ? (m < 290 ? this.unit(Math.round((m * 3.28084) / 50) * 50, "foot") : this.unit(m / 1609.344, "mile", m < 16_093 ? 1 : 0)) : m < 950 ? this.unit(Math.round(m / 10) * 10, "meter") : this.unit(m / 1000, "kilometer", m < 10_000 ? 1 : 0));
    land_name = (cc) => { try {
        return new Intl.DisplayNames([this.h.locale(), "en"], { type: "region" }).of(cc) ?? cc;
    }
    catch {
        return this.h.facts?.(cc)?.name ?? cc;
    } };
    btn(act, text, o = {}) { return `<button type="button" data-act="map:${this.h.esc(act)}"${o.id ? ` id="${o.id}"` : ""}${o.main ? ` class="mp-main"` : ""}${o.on === undefined ? "" : ` aria-pressed="${o.on}"`}>${this.h.esc(text)}</button>`; }
    // ---- the frame
    /** More parts of the page come before the words on the map (`parts`) and under the panel's body (`foot`). */
    build(el, parts = "", foot = "", start = { at: [8_000_000, 24_000_000], zoom: 0.9 }) {
        this.el = el;
        el.classList.add("mp");
        el.innerHTML = `<div class="mp-map"><canvas tabindex="0"></canvas><div class="mp-cross" aria-hidden="true"></div><div class="mp-marks"></div></div><div class="mp-top"></div><div class="mp-xy" aria-live="off"></div><div class="mp-tools"></div>${parts}<div class="mp-says"></div><section class="mp-panel"><button type="button" class="mp-grab" data-act="map:panel"><i></i></button><div class="mp-body" data-wait-area data-shape="list"></div>${foot}</section>`;
        this.ui = new MapUi(this.q(".mp-map"), this.q(".mp-map canvas"), this.q(".mp-marks"), () => ({ style: this.look(), city: this.city, world: this.world, over: this.over(), font: this.h.font, picture: this.aids.has("data") ? null : this.pic[this.look()] ?? null }), { move: () => this.moved(), tap: (p) => this.tap(p), free: () => this.freed() }, start, this.h.still);
    }
    q(sel) { return this.el.querySelector(sel); }
    look() { if (this.aids.has("sun"))
        return this.style === "satellite" || this.style === "terrain" ? this.style : "standard"; return this.style ?? (this.h.dark() ? "dark" : "standard"); }
    /** The person's choices as they are kept now: another map may have changed them. */
    choices() { const s = this.h.kept("style"), m = this.h.kept("miles"); this.style = s && s in MAP_STYLES ? s : null; this.miles = m === null ? null : m === "1"; this.aids = new Set((this.h.kept("aids") ?? "").split(",").filter(Boolean)); }
    /** The world again with its names, in a new language or country. True when it was a new one. */
    names_again() { if (this.lang === this.h.lang())
        return false; this.lang = this.h.lang(); this.world = this.land.scene(this.land_name, this.wide_open ? this.land.wide().lines : []); return true; }
    /** Search, tools and the names of the parts, in the reader's words. */
    dress_frame(hint) {
        const X = this.X, tool = (a, k, on) => this.btn(a, this.T(k), on === undefined ? {} : { on });
        this.q(".mp-map canvas").setAttribute("aria-label", this.T("mp_map"));
        this.q(".mp-panel").setAttribute("aria-label", this.T("mp_panel"));
        this.q(".mp-grab").setAttribute("aria-label", this.T("mp_panel"));
        if (!this.q(".mp-top").contains(document.activeElement) || !this.q(".mp-top input"))
            this.q(".mp-top").innerHTML = `<form class="mp-find" role="search" data-map-find><input class="mp-q" aria-label="${X("mp_search")}" data-in="map:q" autocomplete="off" enterkeyhint="search" placeholder="${this.h.esc(hint)}" value="${this.h.esc(this.query)}"><button type="button" class="mp-main" data-act="map:find">${X("mp_find")}</button></form><div class="mp-res"></div>`;
        this.el.dataset["contrast"] = String(this.aids.has("contrast") || this.aids.has("sun"));
        this.q(".mp-tools").innerHTML = tool("me", "mp_me", this.whereI.says !== "off") + tool("look", "mp_style", this.styles) + tool("globe", "mp_globe", !this.flat) + tool("tilt", "mp_tilt", this.ui.cam.tilt > 5) + tool("grid", "mp_grid", this.grid) + tool("night", "mp_night", this.night) + tool("north", "mp_north") + `<button type="button" data-act="map:in" aria-label="${X("mp_in")}">+</button><button type="button" data-act="map:out" aria-label="${X("mp_out")}">−</button>${this.moreTools()}`;
    }
    get large() { return this.el.clientWidth >= 700; }
    get rtl() { return getComputedStyle(this.el).direction === "rtl"; }
    tool(k, on) { this.el.querySelector(`.mp-tools [data-act="map:${k}"]`)?.setAttribute("aria-pressed", String(on)); }
    picture() { if (this.aids.has("data"))
        return; const s = this.look(), src = this.h.pictures[s]; if (!src || this.pic[s])
        return; const i = new Image(); i.onload = () => { const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d", { willReadFrequently: true }); if (!g)
        return; g.drawImage(i, 0, 0); this.pic[s] = { w: i.width, h: i.height, data: g.getImageData(0, 0, i.width, i.height).data }; this.ui.paint(); }; i.src = src; }
    /** What every map shows over the ground, whatever else it shows. */
    always() { return { grid: this.grid, grid_words: { equator: `${this.T("mp_equator")} 0°`, prime: `${this.T("mp_prime")} 0°` }, night_at: this.night ? this.h.now() : null, credit: false, bold: this.aids.has("contrast") || this.aids.has("sun"), ...(this.jams ? { traffic: this.jam_lines() } : {}) }; }
    // ---- live traffic: the same on every map of every service
    get jams() { return this.aids.has("traffic"); }
    flow() { return this.h.traffic?.() ?? this.land.traffic(this.h.now()); }
    jam = null;
    jam_lines() { if (!this.city_open)
        return []; const min = Math.floor(this.h.now() / 60); if (this.jam?.min !== min)
        this.jam = { min, lines: this.flow().lines(this.land.city().net, "car", this.h.now()) }; return this.jam.lines; }
    /** What the traffic colours mean, in words and widths too. */
    jamKey() { if (!this.jams || this.ui.cam.zoom < 10)
        return ""; return `<div class="mp-jam">${this.jam_lines().length ? MF_JAM.map(([k, w]) => `<span><i data-jam="${k}" style="color:${MAP_STYLES.standard[k]}"></i>${this.X(w)}</span>`).join("") : `<span>${this.X("mp_tr_none")}</span>`}${this.h.traffic ? "" : `<em>${this.X("mp_tr_sample")}</em>`}</div>`; }
    moved() {
        const c = this.ui.cam, p = c.pad ?? { top: 0, right: 0, bottom: 0, left: 0 }, x = this.q(".mp-cross").style;
        x.left = `${(p.left + c.w - p.right) / 2}px`;
        x.top = `${(p.top + c.h - p.bottom) / 2}px`;
        this.tool("tilt", c.tilt > 5);
        this.q(".mp-xy").textContent = `\u2066${mpDecimal(c.at, 5)} · ${this.num(c.zoom, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}×\u2069`;
        if (!this.wide_open && c.zoom > 5.5)
            this.widen();
        if (c.zoom > 11 && !this.city_open && this.nearCity(c.at))
            this.streets();
        this.says();
    }
    widen() { this.wide_open = true; this.world = this.land.scene(this.land_name, this.land.wide().lines); this.ui.paint(); }
    streets() { this.city_open = true; const c = this.land.city(); this.city = new MpScene({ lines: c.lines, labels: MF_INNER.map((x) => ({ at: x.at, name: x.name, kind: "area", size: 1 })) }); this.ui.paint(); }
    nearCity(p) { return locDistanceM(p, MF_CITY) < 30_000; }
    last_says = "";
    /** The source line, the scale and what the map has to tell. The scale is left out on the globe, where one length is not true everywhere. */
    says() {
        const c = this.ui.cam, far = c.zoom < 4 || c.tilt > 5, s = far ? null : mpScale(c, this.mi, 90), html = `<div class="mp-credit">${this.h.esc(MAP_REG.credit)}</div>${s ? `<div class="mp-scale"><i style="inline-size:${s.px}px"></i><b dir="auto">${this.h.esc(this.unit(s.value, { m: "meter", km: "kilometer", ft: "foot", mi: "mile" }[s.unit]))}</b></div>` : ""}${this.jamKey()}${this.moreSays()}`;
        if (html !== this.last_says) {
            this.last_says = html;
            this.q(".mp-says").innerHTML = html;
        }
    }
    stylesHtml() { return `<h2>${this.X("mp_style")}</h2><div class="mp-looks">${Object.keys(MAP_STYLES).map((k) => { const s = MAP_STYLES[k]; return `<button type="button" class="mp-look" data-act="map:style:${k}" aria-pressed="${this.look() === k}"><svg viewBox="0 0 96 56" aria-hidden="true" preserveAspectRatio="none"><rect width="96" height="56" fill="${s.land}"/><path d="M0 0h52L18 56H0z" fill="${s.sea}"/><path d="M96 0v22L74 0z" fill="${s.park}"/><path d="M30 56L78 0" stroke="${s.main}" stroke-width="7" fill="none"/><path d="M52 24l44 20" stroke="${s.min}" stroke-width="4" fill="none"/></svg>${this.X(MF_LOOKS[k])}</button>`; }).join("")}</div><div class="mp-row">${MF_AIDS.map(([k, w]) => this.btn(`aid:${k}`, this.T(w), { on: this.aids.has(k) })).join("")}</div>${this.jams ? `<p class="mp-sub">${this.X("mp_tr_note", { n: this.num(MAP_REG.learn.min_vehicles), m: this.num(MAP_REG.learn.speed_window_s / 60) })}</p>${this.jamMore()}` : ""}<div class="mp-row">${this.btn("style:", this.T("mp_auto"), { on: !this.style })}${this.btn("look", this.T("mp_close"), { main: true })}</div>`; }
    // ---- search: coordinates in any writing, countries, towns, parts of the city and streets
    search() {
        const q = this.query.trim(), out = [], add = (x) => { if (!out.some((o) => locDistanceM(o.at, x.at) < 50))
            out.push(x); }, read = q ? mpRead(q, this.ui.cam.at) : null;
        this.found = out;
        if (!q)
            return;
        if (read) {
            add({ name: mpDecimal(read.place, 5), by: this.T("mp_coords"), at: read.place, zoom: 14 });
            return;
        }
        if (q.length < 2)
            return;
        const k = mpFold(q);
        if (!k)
            return;
        for (const l of this.land.lands)
            if (l.cc && mpFold(this.land_name(l.cc)).startsWith(k))
                add({ name: this.land_name(l.cc), by: this.T("mp_country"), at: l.at, zoom: Math.max(3, Math.min(6, 6.4 - Math.log2(1 + (l.box[3] - l.box[1]) / 1e6) * 0.6)) });
        for (const x of MF_INNER)
            if (mpFold(x.name).includes(k))
                add({ name: x.name, by: "Nairobi", at: x.at, zoom: 15 });
        for (const x of this.land.towns.filter((t) => mpFold(t.name).startsWith(k)).sort((a, b) => b.size - a.size).slice(0, 5))
            add({ name: x.name, by: this.land_name(x.cc), at: x.at, zoom: 9 });
        if (k.length > 2) {
            const net = this.land.city().net;
            for (const r of net.roads.values())
                if (r.name && mpFold(r.name).includes(k) && !out.some((o) => mpFold(o.name) === mpFold(r.name))) {
                    if (out.length > 5)
                        break;
                    add({ name: r.name, by: `${this.T("mp_street")}, Nairobi`, at: net.nodes.get(r.a).at, zoom: 16 });
                }
        }
        this.found = out.slice(0, 6);
    }
    results() { const el = this.el.querySelector(".mp-res"); if (el)
        el.innerHTML = !this.query.trim() ? "" : this.found.length ? this.found.map((x, i) => `<button type="button" data-act="map:hit:${i}">${this.h.esc(x.name)}<small>${this.h.esc(x.by)}</small></button>`).join("") : `<p>${this.X("mp_nothing")}</p>`; }
    hit(i) { const x = this.found[i]; if (!x)
        return; this.query = ""; this.found = []; const box = this.el.querySelector(".mp-top input"); if (box) {
        box.value = "";
        box.blur();
    } this.results(); this.choose(x); }
    // ---- the person's own position, one line: found, rough, or why not and what to do. It never stands in the way of the map.
    guiding() { return false; }
    whereHtml() {
        const W = this.whereI, s = W.says, t = (k) => this.T(k);
        if (s === "off" || (!this.loud && s === "here"))
            return "";
        const close = { label: t("mp_close"), act: "map:unsaid" }, again = { label: t("mp_me"), act: "map:me" };
        if (s === "finding")
            return noticeHtml(t, { level: "info", text: t("mp_l_wait") });
        if (s === "here" || s === "only_while_open")
            return noticeHtml(t, { level: "success", text: this.T("mp_l_ok", { m: this.km(Math.max(10, W.fix.acc_m)) }), fix: close });
        if (s === "rough" || s === "approximate_only")
            return noticeHtml(t, this.guiding() ? { level: "warning", text: t("mp_l_gps"), fix: close } : { level: "info", text: this.T("mp_l_rough", { m: this.km(W.fix.acc_m) }), fix: close });
        return noticeHtml(t, { level: "warning", text: t(s === "switched_off" ? "mp_l_off" : s === "refused" ? "mp_l_no" : s === "blocked" ? "mp_l_blocked" : s === "manager" ? "pm_why_not_allowed" : "mp_l_none"), fix: s === "blocked" || s === "not_on_device" || s === "manager" ? close : again });
    }
    /** The tools every map has. False when the press is for the map's own page. */
    tools(k, v) {
        if (k === "find") {
            this.search();
            this.results();
            if (this.found.length)
                this.hit(0);
        }
        else if (k === "hit")
            this.hit(+v);
        else if (k === "style") {
            this.style = v ? v : null;
            this.h.keep("style", v || null);
            this.panel();
            this.picture();
        }
        else if (k === "globe") {
            this.flat = !this.flat;
            this.tool(k, !this.flat);
            this.ui.set({ globe: !this.flat });
        }
        else if (k === "tilt") {
            const y = this.ui.cam.tilt <= 5;
            this.tool(k, y);
            this.ui.go({ tilt: y ? 60 : 0 });
        }
        else if (k === "grid") {
            this.grid = !this.grid;
            this.tool(k, this.grid);
        }
        else if (k === "night") {
            this.night = !this.night;
            this.tool(k, this.night);
        }
        else if (k === "north")
            this.ui.go({ turn: 0 });
        else if (k === "aid") {
            if (this.aids.has(v))
                this.aids.delete(v);
            else
                this.aids.add(v);
            this.h.keep("aids", [...this.aids].join(",") || null);
            this.words();
        }
        else if (k === "miles") {
            this.miles = v === "1";
            this.h.keep("miles", v);
            this.says();
            this.panel();
        }
        else
            return false;
        return true;
    }
}
