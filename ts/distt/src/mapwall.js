/** Map walls (build section 13, row 120.12): a map on a fixed screen that nobody touches. Two maps, never mixed: the place (You are here and
 *  what the business chose to show), and the vehicles, only on a screen no customer can see. Rules only in catalog/map-wall.v1.json; the
 *  map itself is drawn only by mapdraw.ts. A place is never made up: an old one says since when, a very old one leaves the screen. */
import { noticeHtml } from "./errorbox.js";
import { locDistanceM } from "./location.js";
import { mpDraw, mpFit, mpProject } from "./mapdraw.js";
import { MAP_WALL } from "./mapwall.generated.js";
const WR = MAP_WALL;
const MW_BY = new Intl.Collator("en", { numeric: true }); // 2 before 10
const mwLetters = (s) => [...s.trim()].length, mwContact = (s) => /@|:\/\//.test(s) || [...s].filter((c) => /\p{Nd}/u.test(c)).length >= 7;
const mwPlaceOk = (p) => p.length === 2 && p.every(Number.isSafeInteger) && Math.abs(p[0]) <= 90_000_000 && Math.abs(p[1]) <= 180_000_000;
export class LiveMapWall {
    here = null;
    spots = new Map();
    units = new Map();
    /** An owner or a manager said that no customer can see this screen. */
    closed = false;
    get private() { return this.closed; }
    setPrivate(yes, role) { if (!WR.vehicles.by.includes(role))
        return false; this.closed = yes; if (!yes)
        this.units.clear(); return true; }
    place(p) { if (!mwPlaceOk(p.at) || !mwLetters(p.name) || mwLetters(p.name) > WR.place.name_letters || mwContact(p.name) || (!this.spots.has(p.id) && this.spots.size >= WR.place.most))
        return false; this.spots.set(p.id, { ...p, name: p.name.trim() }); return true; }
    drop(id) { this.spots.delete(id); }
    /** The places with how far each is in a straight line, the nearest first. */
    places() { const h = this.here; return [...this.spots.values()].map((p) => ({ ...p, m: h ? locDistanceM(h, p.at) : 0 })).sort((a, b) => a.m - b.m || (a.id < b.id ? -1 : 1)).map((p, i) => ({ n: i + 1, ...p })); }
    /** What the location core hands over. Anything that is not the organisation's own vehicle is refused; an older word never replaces a newer one. */
    take(u, now) {
        const V = WR.vehicles;
        if (!this.closed || !V.subjects.includes(u.subject) || !V.kinds.includes(u.kind) || !mwPlaceOk(u.at) || !mwLetters(u.name) || mwLetters(u.name) > V.name_letters || mwContact(u.name) || u.at_ms > now + 120_000)
            return false;
        const was = this.units.get(u.id);
        if (was && was.at_ms >= u.at_ms)
            return false;
        this.units.set(u.id, { ...u, name: u.name.trim() });
        return true;
    }
    /** The vehicles as they stand now, page by page; one that asked for help is first and on every page. */
    view(now) {
        const V = WR.vehicles, order = { help: 0, moving: 1, parked: 2, silent: 3 };
        if (!this.closed)
            return { rows: [], all: [], page: 0, pages: 1 };
        for (const u of [...this.units.values()])
            if (now - u.at_ms > V.gone_after_hours * 3_600_000 && !u.help)
                this.units.delete(u.id);
        const all = [...this.units.values()].map((u) => { const old = now - u.at_ms > V.old_after_seconds * 1000, state = u.help ? "help" : old ? "silent" : u.moving ? "moving" : "parked"; return { id: u.id, name: u.name, at: u.at, state, since: state === "parked" ? u.since ?? u.at_ms : u.at_ms }; })
            .sort((a, b) => order[a.state] - order[b.state] || MW_BY.compare(a.name, b.name) || (a.id < b.id ? -1 : 1)).map((r, i) => ({ ...r, n: i + 1 }));
        const help = all.filter((r) => r.state === "help"), rest = all.filter((r) => r.state !== "help"), room = Math.max(1, V.a_page - help.length), pages = Math.max(1, Math.ceil(rest.length / room)), page = Math.floor(now / (V.page_seconds * 1000)) % pages;
        return { rows: [...help, ...rest.slice(page * room, (page + 1) * room)], all, page, pages };
    }
}
const mwE = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const mwHead = (title, L, sub) => `<header class="ab-head"><h2>${mwE(title)}</h2><span>${mwE(sub)}</span><span class="ab-clock">${mwE(L.clock(L.now))}</span></header>`;
const mwMap = (label) => `<div class="mw-map" role="img" aria-label="${mwE(label)}"><div class="mw-marks" aria-hidden="true"></div></div>`;
/** The map of the place, for everyone. */
export function mwPlaceHtml(w, L) {
    const { t } = L, l = w.places();
    return `${mwHead(L.place, L, t("mw_map"))}<div class="mw" data-wait-area data-shape="media">${mwMap(t("mw_map"))}<ul class="mw-list" data-order="fixed" data-why="time_size"><li class="mw-here"><i class="mw-dot"></i><strong>${mwE(t("mw_here"))}</strong></li>${l.map((p) => `<li><b class="mw-n">${L.digits(p.n)}</b><span><strong><bdi>${mwE(p.name)}</bdi></strong><small>${mwE(t("mw_away", { d: L.far(p.m) }))}</small></span></li>`).join("")}</ul></div><footer class="ab-foot">${L.footer}</footer>`;
}
export const mwSay = (r, L) => (r.state === "moving" ? L.t("mw_moving") : r.state === "help" ? L.t("mw_needs") : L.t(r.state === "parked" ? "mw_parked" : "mw_silent", { time: L.clock(r.since) }));
/** The vehicles, only on a screen no customer can see. */
export function mwUnitsHtml(w, L) {
    const { t } = L, v = w.view(L.now);
    if (!w.private)
        return `${mwHead(t("mw_vehicles"), L, L.place)}<p class="ab-none">${mwE(t("mw_rule"))}</p><footer class="ab-foot">${L.footer}</footer>`;
    const alarm = v.all.filter((r) => r.state === "help").map((r) => `${noticeHtml(t, { level: "warning", text: t("mw_help", { name: r.name }), cls: "mw-help" })}`).join("");
    return `${mwHead(t("mw_vehicles"), L, L.place)}${L.online ? "" : `<p class="notice" role="status">${mwE(t("mw_offline"))}</p>`}${alarm}<div class="mw" data-wait-area data-shape="media">${mwMap(t("mw_vehicles"))}${v.rows.length ? `<ul class="mw-list" data-order="fixed" data-why="time_size">${v.rows.map((r) => `<li data-unit="${r.state}"><b class="mw-n">${L.digits(r.n)}</b><span><strong><bdi>${mwE(r.name)}</bdi></strong><small>${mwE(mwSay(r, L))}</small></span></li>`).join("")}</ul>` : `<p class="ab-none">${mwE(t("mw_none"))}</p>`}</div>
    <footer class="ab-foot">${v.pages > 1 ? `<span><bdi dir="ltr">${L.digits(v.page + 1)} / ${L.digits(v.pages)}</bdi></span>` : ""}${L.footer}</footer>`;
}
/** Marks that would touch stand together as one: the first number and how many more are there. One that needs help is never hidden. */
export function mwTogether(marks, w = 52, h = 34) {
    const out = [];
    for (const m of [...marks].sort((a, b) => a.n - b.n)) {
        const near = out.find((o) => Math.abs(o.x - m.x) < w && Math.abs(o.y - m.y) < h);
        if (near)
            near.more += 1;
        else
            out.push({ ...m, more: 0 });
    }
    return out;
}
/** Draws the map into the page just written: every mark in view, the nearest that holds them all. The canvas is kept between draws, so the map never blinks. */
export class MapWallCanvas {
    canvas = null;
    cam = null;
    draw(root, scene, style, w, what, now, digits) {
        const box = root.querySelector(".mw-map"), marks = root.querySelector(".mw-marks");
        if (!box || !marks)
            return;
        const c = (this.canvas ??= document.createElement("canvas")), W = box.clientWidth, H = box.clientHeight;
        if (!W || !H)
            return;
        box.prepend(c);
        const pts = what === "place" ? w.places().map((p) => ({ n: p.n, at: p.at, state: "" })) : w.view(now).all, g = c.getContext("2d");
        if (!g)
            return;
        const all = [...pts.map((p) => p.at), ...(what === "place" && w.here ? [w.here] : [])], f = all.length ? mpFit(all, W, H, 40, 16.5) : { at: w.here ?? [0, 0], zoom: 14 }, r = Math.min(2, window.devicePixelRatio || 1);
        this.cam = { at: f.at, zoom: f.zoom, turn: 0, tilt: 0, w: W, h: H, globe: false };
        c.width = Math.round(W * r);
        c.height = Math.round(H * r);
        g.setTransform(r, 0, 0, r, 0, 0);
        mpDraw(g, scene, this.cam, style, what === "place" && w.here ? { me: { at: w.here, turn: null, acc_m: 0 } } : {});
        marks.innerHTML = mwTogether(pts.flatMap((p) => { const q = mpProject(this.cam, p.at); return q ? [{ n: p.n, x: Math.round(q.x), y: Math.round(q.y), state: p.state }] : []; })).map((m) => `<b class="mw-n" dir="ltr" data-unit="${m.state}" style="left:${m.x}px;top:${m.y}px">${digits(m.n)}${m.more ? ` +${digits(m.more)}` : ""}</b>`).join("");
    }
}
/** The word an owner or a manager gives before the vehicles may show. */
export const mwPrivateHtml = (on, may, t) => `<p class="sub">${mwE(t("mw_rule"))}</p><label class="mw-private"><input type="checkbox" data-in="mw:private" ${on ? "checked" : ""}${may ? "" : " disabled data-why=\"shown\""}> <span>${mwE(t("mw_private"))}</span></label>`;
