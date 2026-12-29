/** The map on a service's own screen (MAP; the owner's rule "One map everywhere"): the full LynkMap frame (ts/src/mapframe.ts) with that
 *  service's marks, zones, ways and gaps on it: LynkMotion's units and routes, LynkCRM's customers and visits, LynkStock's warehouses,
 *  LynkTrace's shipments, LynkSurvey's results. A mark with a name of its own is a button; marks that would cover each other are one mark
 *  until the map is close enough (fmGroups). The page draws its screen again and again; the map stays the same one and only moves into its
 *  new place. A time without positions is a dashed line, never a solid one. Full screen fills the device's screen and Escape leaves it. */
import { mpFit, mpMppOf, mpProject } from "./mapdraw.js";
import { MapFrame } from "./mapframe.js";
import { mwAreas, mwCountry, mwKeep, mwKeepAreas, mwKept, mwLand, mwPictures } from "./mapworld.js";
import { MF_INNER } from "./mapframe.js";
import { MapOffer, MapTools } from "./maptools.js";
import { MAP_STYLES } from "./mapstyle.generated.js";
import { locDistanceM } from "./location.js";
/** A round zone as the points of its edge, so it is drawn to scale at every zoom. */
export function fmEdge(z) {
    if (z.shape === "polygon")
        return [...z.points];
    const c = [z.lat, z.lon], up = locDistanceM(c, [c[0] + 10_000, c[1]]), side = locDistanceM(c, [c[0], c[1] + 10_000]);
    return Array.from({ length: 36 }, (_, i) => { const a = (i * Math.PI) / 18; return [Math.round(c[0] + (Math.cos(a) * z.radius_m * 10_000) / up), Math.round(c[1] + (Math.sin(a) * z.radius_m * 10_000) / side)]; });
}
/** wide: how wide each mark is, for marks that carry a name; two of them cover each other sideways long before they do from above.
 *  Places that would cover each other on the screen, put together: each group starts at the first place not in one yet. */
export function fmGroups(at, px = 38, wide = []) {
    const out = [], done = new Set();
    at.forEach((p, i) => { if (!p || done.has(i))
        return; const g = at.flatMap((q, j) => (j >= i && q && !done.has(j) && (Math.hypot(q.x - p.x, q.y - p.y) < px || (Math.abs(q.y - p.y) < 32 && Math.abs(q.x - p.x) < ((wide[i] ?? 0) + (wide[j] ?? 0)) / 2)) ? [j] : [])); for (const j of g)
        done.add(j); out.push(g); });
    return out;
}
const fmEsc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export class FleetMap extends MapFrame {
    f;
    box = null;
    on = null;
    key = "";
    drawn = new Map();
    picked = null;
    telling = false;
    more = false;
    kit;
    offer;
    slot = null;
    big = null;
    constructor(f) {
        super({ t: f.t, esc: fmEsc, locale: f.locale, lang: f.locale, home: () => f.home?.() ?? { country: mwCountry(), zone: Intl.DateTimeFormat().resolvedOptions().timeZone }, dark: f.dark, still: () => matchMedia("(prefers-reduced-motion: reduce)").matches, now: () => Math.floor(Date.now() / 1000), font: "Inter, sans-serif", keep: mwKeep, kept: mwKept, pictures: mwPictures(), ...(f.door ? { door: f.door } : {}) }, mwLand());
        this.f = f;
        const say = { t: f.t, esc: fmEsc, locale: f.locale, km: this.km, btn: (a, x, o) => this.btn(a, x, o) };
        this.kit = new MapTools({ ...say, now: this.h.now, net: () => this.land.city().net, box: () => this.seen(), look: (at, zoom) => { this.ui.go({ at, zoom, tilt: 0, turn: 0, fly: true, pad: this.pad() }); }, fit: (pts) => this.ui.fit([...pts], this.pad(), 500), keep: (_k, v) => mwKeepAreas(v), kept: () => mwAreas(), places: MF_INNER });
        this.offer = new MapOffer({ ...say, me: () => { const W = this.whereI; return W.near && W.fix ? [W.fix.at[0], W.fix.at[1]] : null; }, clock: (t) => new Intl.DateTimeFormat(f.locale(), { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: this.h.home().zone }).format(new Date(t * 1000)), when: (t) => new Intl.DateTimeFormat(f.locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: this.h.home().zone }).format(new Date(t * 1000)) });
    }
    made() {
        if (this.box)
            return this.box;
        const b = document.createElement("div");
        this.box = b;
        b.classList.add("mp-pane");
        this.build(b);
        this.names_again();
        this.open(false);
        // The map answers its own presses and typing; a mark with an act of the page goes on to the page.
        b.addEventListener("click", (e) => { const c = e.target.closest("[data-act],[data-near]"), a = c?.dataset["act"] ?? "", to = c?.dataset["near"]?.split(",").map(Number); if (to) {
            this.more = false;
            this.panel();
            this.ui.go({ at: [to[0], to[1]], zoom: Math.max(14, this.ui.cam.zoom), tilt: 0, turn: 0, fly: true, pad: this.pad() });
        } if (a.startsWith("map:")) {
            e.stopPropagation();
            this.act(a);
        } });
        b.addEventListener("submit", (e) => { e.preventDefault(); e.stopPropagation(); this.act("map:find"); });
        b.addEventListener("input", (e) => { const x = e.target; if (x.dataset["in"] === "map:q") {
            e.stopPropagation();
            this.query = x.value;
            this.search();
            this.results();
        }
        else if (x.dataset["in"] === "map:x-name") {
            e.stopPropagation();
            this.kit.name = x.value;
        }
        else if (x.dataset["in"] === "map:x-at") {
            e.stopPropagation();
            this.offer.at = Number(x.value);
            const o = this.on?.offer, m = o && this.offer.moment(o);
            b.querySelector("[data-replay]").innerHTML = o ? this.offer.saysHtml(o) : "";
            if (m?.at && !this.spots([m.at])[0])
                this.ui.set({ at: m.at });
            this.ui.paint();
        } });
        b.addEventListener("keydown", (e) => { if (e.key === "Escape" && this.big) {
            e.stopPropagation();
            this.full(false);
        } });
        new ResizeObserver(() => { const c = this.ui.cam, w = c.w, h = c.h; this.ui.size(); this.room(); if (this.ui.cam.w !== w || this.ui.cam.h !== h)
            this.fit(0); }).observe(this.q(".mp-map"));
        return b;
    }
    words() { this.names_again(); this.dress_frame(this.T("mp_search")); this.room(); this.ui.size(); this.panel(); this.moved(); this.ui.paint(); this.picture(); }
    moreTools() { return `${this.btn("whole", this.f.all())}${this.btn("full", this.T("mp_full"), { on: !!this.big })}${this.btn("more", this.T("mp_more"), { on: this.more })}`; }
    /** The part of the world in the picture. */
    seen() { const c = this.ui.cam, half = (px) => ((px / 2) * mpMppOf(c)) / 0.111195, w = Math.max(0.05, Math.cos((c.at[0] * Math.PI) / 180e6)); return { south: Math.round(c.at[0] - half(c.h)), north: Math.round(c.at[0] + half(c.h)), west: Math.round(c.at[1] - half(c.w) / w), east: Math.round(c.at[1] + half(c.w) / w) }; }
    over() {
        const s = this.on, W = this.whereI, me = W.fix && W.near ? { at: [W.fix.at[0], W.fix.at[1]], turn: null, acc_m: W.fix.acc_m, ...(W.guides ? {} : { estimated: true }) } : null;
        const o = s?.offer ?? {}, box = this.seen(), heat = this.offer.squares(o, box.east - box.west), hot = MAP_STYLES[this.look()].trail, P = this.kit.points, played = this.offer.moment(o), ok = (l) => this.offer.shows(l);
        const pins = [...(this.picked ? [{ id: "chosen", at: this.picked, chosen: true }] : []), ...P.map((at, i) => ({ id: `p${i}`, at, n: 2, name: this.num(i + 1) })), ...(played?.at ? [{ id: "played", at: played.at, chosen: true }] : [])];
        return { ...this.always(), me, pins, ...(o.news && this.offer.road ? { news: o.news.map((n) => n.at) } : {}), ...(P.length > 1 ? { trail: P } : {}), ...(s ? { marks: s.marks.filter((m) => ok(m.layer)).map((m) => m.at), areas: [...heat.squares.flatMap((x) => Array.from({ length: x.dark }, () => ({ pts: x.pts, colour: hot }))), ...(o.inside ? [...this.kit.drawn, ...(this.kit.drawing && P.length > 2 ? [{ pts: P }] : [])].map((a) => ({ pts: a.pts })) : []), ...(s.zones ?? []).filter((_, i) => ok(s.zone_layers?.[i])).map((z) => ({ pts: fmEdge(z) }))], ...(s.paths ? { paths: s.paths } : {}), ...(s.route ? { route: s.route } : {}) } : {}) };
    }
    moved() { super.moved(); if (this.telling)
        return; this.telling = true; try {
        this.f.moved?.();
    }
    finally {
        this.telling = false;
    } }
    tap(p) { if (this.kit.tap(p)) {
        this.panel();
        this.ui.paint();
        return;
    } if (this.picked) {
        this.picked = null;
        this.ui.paint();
    } }
    choose(x) { this.picked = x.at; this.ui.go({ at: x.at, zoom: x.zoom, fly: true, tilt: 0, turn: 0, pad: this.room() }); }
    placed(was) { const W = this.whereI; if (W.near && !["here", "rough", "approximate_only", "only_while_open"].includes(was)) {
        this.loud = true;
        this.ui.go({ at: [W.fix.at[0], W.fix.at[1]], zoom: W.guides ? 16 : 13, fly: true, tilt: 0, turn: 0, pad: this.room() });
    } if (W.says !== was) {
        this.tool("me", W.says !== "off");
        this.panel();
    } this.ui.paint(); }
    open(y) { this.q(".mp-panel").classList.toggle("low", !y); this.q(".mp-grab").setAttribute("aria-expanded", String(y)); }
    panel() {
        const b = this.q(".mp-body"), had = document.activeElement?.dataset["act"], at = b.scrollTop, opened = [...b.querySelectorAll("details[open]")].map((d) => d.id), html = this.styles ? `${this.stylesHtml()}<h3>${this.X("mp_units")}</h3><div class="mp-seg">${this.btn("miles:0", this.T("mp_km"), { on: !this.mi })}${this.btn("miles:1", this.T("mp_mi"), { on: this.mi })}</div>` : this.more ? this.moreHtml() : this.whereHtml();
        b.innerHTML = html;
        for (const id of opened)
            if (id)
                b.querySelector(`#${id}`)?.setAttribute("open", "");
        this.open(!!html);
        this.el.dataset["tap"] = String(this.kit.measuring);
        this.tool("more", this.more);
        b.scrollTop = at;
        if (had && b.contains(document.activeElement) === false && (this.styles || this.more))
            b.querySelector(`[data-act="${CSS.escape(had)}"]`)?.focus({ preventScroll: true });
        this.tool("look", this.styles);
    }
    /** Narrow, the tools stand under the map instead of on it, as high as their words need. */
    /** Everything this map can do besides the tools on it: what the page offers first, then measuring and areas for no internet. */
    moreHtml() {
        const o = this.on?.offer ?? {}, near = Array.isArray(o.near) ? o.near : (this.on?.marks ?? []).filter((m) => m.press && this.offer.shows(m.layer)).map((m) => ({ at: m.at, name: m.press.name, act: m.press.act })), id = this.slot?.id || "fm";
        if (this.kit.drawing)
            return `<h2>${this.X("mp_k_draw")}</h2>${this.kit.drawHtml()}`;
        if (this.kit.measuring)
            return `<h2>${this.X("mp_x_h")}</h2>${this.kit.measureHtml()}`; // short, so the map stays free for the next point
        return `<h2>${this.X("mp_more")}</h2>${this.whereHtml()}${this.offer.html(o, near)}${o.inside ? `<h3 data-mine>${this.X("mp_d_h")}</h3>${this.kit.drawnHtml(o.inside)}` : ""}<details id="${id}M"${this.kit.measuring ? " open" : ""}><summary>${this.X("mp_x_h")}</summary>${this.kit.measureHtml()}</details><details id="${id}O"${this.kit.told ? " open" : ""}><summary>${this.X("mp_o_h")}</summary>${this.kit.areasHtml()}</details><div class="mp-row">${this.btn("more", this.T("mp_close"), { main: true })}</div>`;
    }
    room() { const n = this.narrow, h = n ? this.q(".mp-tools").offsetHeight : 0; this.el.dataset["wide"] = String(this.large); if (this.el.dataset["narrow"] !== String(n)) {
        this.el.dataset["narrow"] = String(n);
        return this.room();
    } this.el.style.setProperty("--mp-tools", `${h}px`); return this.pad(); }
    get narrow() { return this.el.clientWidth < 480; }
    /** What the search box, the tools and the words cover, so that everything of the page lies where it can be seen. */
    pad() { const w = this.ui.cam.w, h = this.ui.cam.h, side = this.narrow ? 34 : Math.min(this.q(".mp-tools").offsetWidth + 34, w * 0.45), said = this.q(".mp-says"); return { top: Math.min(said.offsetTop + Math.max(said.offsetHeight, 60) + 24, h * 0.42), bottom: 34, left: this.rtl ? side : 34, right: this.rtl ? 34 : side }; }
    fit(ms) {
        const s = this.on, c = this.ui.cam, p = this.pad();
        if (!s?.fit.length || c.w < 2)
            return;
        // Places on both sides of the world cannot all be seen on the globe: then the world lies flat, and the Globe button says so.
        if (!this.flat && s.fit.some((q) => !mpProject({ ...mpFit(s.fit, c.w, c.h, p, 16.5), globe: true }, q))) {
            this.flat = true;
            this.tool("globe", false);
            this.ui.set({ globe: false });
        }
        this.ui.fit(s.fit, p, ms);
    }
    closer() { const u = this.ui, to = this.on?.toward; if (!to?.length) {
        u.zoomBy(1);
        return;
    } const c = mpFit(to, u.cam.w, u.cam.h, this.pad()), all = u.cam.zoom < c.zoom - 0.05; u.go({ at: all ? c.at : to[0], zoom: Math.min(16, u.cam.zoom + 1, all ? c.zoom : 16), ms: 250 }); }
    act(a) {
        const [, k = "", v = ""] = a.split(":");
        if (k === "in")
            this.closer();
        else if (k === "out")
            this.ui.zoomBy(-1);
        else if (k === "whole") {
            this.picked = null;
            this.fit(500);
        }
        else if (k === "full")
            this.full(!this.big);
        else if (k === "spread")
            this.ui.fit(v.split(";").map((p) => { const [x, y] = p.split(","); return [Number(x), Number(y)]; }), this.pad(), 500); // several marks as one: come nearer until they part
        else if (k === "more") {
            this.more = !this.more;
            this.styles = false;
            this.kit.again();
            this.kit.quiet();
            if (!this.more) {
                if (this.kit.drawing)
                    this.kit.act("clear", "");
                this.kit.measuring = false;
                this.offer.at = null;
            }
            this.panel();
        }
        else if (k.startsWith("x-")) {
            this.kit.quiet();
            const x = k.slice(2);
            if (!this.kit.act(x, v)) {
                this.offer.act(x, v);
                if (x === "near" && this.offer.near && !this.whereI.near) {
                    this.loud = true;
                    void this.whereI.find();
                }
                if (x === "layer" && this.on && this.slot)
                    this.show(this.slot, this.on);
            }
            this.panel();
            if (x === "dsave" && !this.kit.drawing) {
                const b = this.q(".mp-body"), h = b.querySelector("[data-mine]");
                if (h)
                    b.scrollTop += h.getBoundingClientRect().top - b.getBoundingClientRect().top;
            }
        }
        else if (k === "look" || k === "panel") {
            this.styles = !this.styles && k === "look";
            this.more = false;
            if (k === "panel")
                this.loud = false;
            this.panel();
        }
        else if (k === "me") {
            this.styles = false;
            if (this.whereI.says === "off" || !this.whereI.near) {
                this.loud = true;
                void this.whereI.find();
            }
            else {
                this.whereI.stop();
                this.loud = false;
                this.tool("me", false);
                this.panel();
            }
        }
        else if (k === "unsaid") {
            this.loud = false;
            if (!this.whereI.near) {
                this.whereI.stop();
                this.tool("me", false);
            }
            this.panel();
        }
        else
            this.tools(k, v);
        this.ui.paint();
    }
    /** The whole screen of the device, and back into the page. */
    full(y) {
        const b = this.box;
        if (!y) {
            const g = this.big;
            if (!g)
                return;
            this.big = null;
            g.watch.disconnect();
            g.host.style.overflow = g.over;
            b.classList.remove("mp-full");
            b.removeAttribute("style");
            this.room();
            if (this.slot?.isConnected)
                this.slot.append(b);
            else
                b.remove();
        }
        else {
            const host = b.closest("#screen, .lscreen") ?? document.body, watch = new MutationObserver(() => { if (!this.slot?.isConnected)
                this.full(false); });
            this.big = { host, over: host.style.overflow, watch };
            b.classList.add("mp-full");
            this.cover();
            watch.observe(host, { childList: true, subtree: true });
        }
        this.tool("full", y);
        this.ui.size();
        this.fit(0);
        this.q(`[data-act="map:full"]`).focus({ preventScroll: true });
    }
    cover() { const g = this.big, b = this.box, h = g.host; if (h !== document.body && getComputedStyle(h).position === "static")
        h.style.position = "relative"; h.style.overflow = "hidden"; if (b.parentElement !== h)
        h.append(b); if (h !== document.body) {
        b.style.insetBlockStart = `${h.scrollTop}px`;
        b.style.blockSize = `${h.clientHeight}px`;
    } }
    /** The map into its place on the page: there it is, or over the whole screen while that is chosen. */
    into(slot) { const b = this.made(); this.slot = slot; if (this.big)
        this.cover();
    else if (b.parentElement !== slot)
        slot.replaceChildren(b); }
    /** Where places are on the screen now; null when not in the picture. */
    spots(at) { const c = this.box ? this.ui.cam : null; return at.map((p) => { const q = c && c.w > 1 ? mpProject(c, p) : null; return q && q.x >= 24 && q.y >= 24 && q.x <= c.w - 24 && q.y <= c.h - 24 ? { x: q.x, y: q.y } : null; }); }
    /** The map on its place of the page and at its first view, before any mark is worked out. */
    ready(slot, key, fit) { if (!slot)
        return false; this.into(slot); this.ui.size(); if (this.ui.cam.w < 2)
        return false; if (this.key !== key) {
        this.key = key;
        this.on = { key, label: "", marks: [], fit };
        if (!this.q(".mp-tools").firstChild)
            this.words();
        this.fit(0);
    } return true; }
    /** Puts the map into this place of the page. The view moves only when `key` changes, so a person's own zoom stays. */
    show(slot, s) {
        if (!slot)
            return;
        const again = this.box?.parentElement !== slot || this.lang !== this.h.lang();
        this.into(slot);
        this.on = s;
        const ui = this.ui, some = s.marks.some((m) => m.press), map = this.q(".mp-map");
        if (again) {
            this.choices();
            this.words();
        }
        map.setAttribute("aria-label", s.label);
        map.setAttribute("role", some ? "group" : "img");
        const layer = this.q(".mp-marks");
        if (some)
            layer.removeAttribute("aria-hidden");
        else
            layer.setAttribute("aria-hidden", "true");
        const marks = s.marks.filter((m) => this.offer.shows(m.layer)), have = new Set(marks.map((m) => m.id));
        for (const id of [...this.drawn.keys()])
            if (!have.has(id)) {
                ui.mark(id, null);
                this.drawn.delete(id);
            }
        for (const m of marks) {
            const e = this.drawn.get(m.id) ?? document.createElement(m.press ? "button" : "span");
            e.className = `fm-mark ${m.look}`;
            e.textContent = m.text;
            if (m.press) {
                e.dataset["act"] = m.press.act;
                e.setAttribute("type", "button");
                e.setAttribute("aria-label", m.press.name);
                e.setAttribute("aria-pressed", String(m.press.on));
                e.title = m.press.name;
            }
            this.drawn.set(m.id, e);
            ui.mark(m.id, e, m.at);
        }
        ui.size();
        if (this.key !== s.key) {
            this.key = s.key;
            this.fit(0);
        }
        if (this.more && s.offer?.inside && !this.kit.measuring && !again)
            this.panel();
        ui.paint();
    }
}
