/** The live map on a screen (MAP): one canvas that moves with a finger, a mouse or keys, with marks above it. Every LynkOmni screen that shows
 *  a map uses this part on mapdraw.ts; none draws its own and none loads a map tool from outside. It holds no names, prices or rules.
 *  The hand always wins: a page that leads the map (guidance, a followed vehicle) moves it with lead(), which does nothing from the moment
 *  a person moves or zooms the map (free) until the page calls back(). No page ever takes the map out of a person's hand.
 *  Touch: one finger moves, two zoom, turn and tilt; a double tap zooms in, a tap with two fingers zooms out, and a double tap held and
 *  slid zooms with one thumb. Mouse: drag, wheel, right button turns and tilts. Keys: arrows
 *  move, + and - zoom, Enter chooses the middle. Every gesture has a button on the screen too (the page's own). */
import { mpDraw, mpDrag, mpFit, mpMiddle, mpProject, mpUnproject, mpZoomAt } from "./mapdraw.js";
import { mpAlong } from "./mapgeo.js";
const NONE = { top: 0, right: 0, bottom: 0, left: 0 }, wrap = (d) => ((d % 360) + 540) % 360 - 180;
/** Where a move is after a part of it (0 to 1): zooming out first when it flies far, never past the ends. Pure, so it is tested. */
export function muStep(a, o, part) {
    const at = o.at ?? a.at, z1 = o.zoom ?? a.zoom, tilt = o.tilt ?? a.tilt, pad = o.pad ?? a.pad ?? NONE, from = a.pad ?? NONE;
    if (part >= 1)
        return { ...a, at, zoom: z1, turn: a.turn + wrap((o.turn ?? a.turn) - a.turn), tilt, pad: { ...pad } };
    const far = Math.hypot(at[0] - a.at[0], wrap((at[1] - a.at[1]) / 1e6) * 1e6) / 1e6, low = o.fly ? Math.min(a.zoom, z1, Math.max(0.8, Math.log2(360 / Math.max(1e-6, far)) - 0.6)) : Math.min(a.zoom, z1);
    const e = part < 0.5 ? 4 * part ** 3 : 1 - (-2 * part + 2) ** 3 / 2, dip = (Math.min(a.zoom, z1) - low) * Math.sin(Math.PI * e), dz = z1 - a.zoom, k = Math.abs(dz) < 0.5 || dip > 0.5 ? e : (2 ** (-dz * e) - 1) / (2 ** -dz - 1), mid = (x, y) => x + (y - x) * e;
    return { ...a, at: mpAlong(a.at, at, k), zoom: a.zoom + dz * e - dip, turn: a.turn + wrap((o.turn ?? a.turn) - a.turn) * e, tilt: mid(a.tilt, tilt), pad: { top: mid(from.top, pad.top), right: mid(from.right, pad.right), bottom: mid(from.bottom, pad.bottom), left: mid(from.left, pad.left) } };
}
export class MapUi {
    box;
    canvas;
    layer;
    look;
    on;
    still;
    cam;
    due = false;
    anim = 0;
    busy = 0;
    marks = new Map();
    last = { t: 0 };
    own = false;
    calm = 0;
    constructor(box, canvas, layer, look, on, start = {}, still = () => false) {
        this.box = box;
        this.canvas = canvas;
        this.layer = layer;
        this.look = look;
        this.on = on;
        this.still = still;
        this.cam = { at: [8_000_000, 24_000_000], zoom: 0.8, turn: 0, tilt: 0, w: 1, h: 1, globe: true, pad: NONE, ...start };
        this.hands();
        this.size();
    }
    size() { const w = this.box.clientWidth, h = this.box.clientHeight; if (w && h && (w !== this.cam.w || h !== this.cam.h)) {
        this.cam = { ...this.cam, w, h };
        this.paint();
    } }
    get moving() { return this.anim !== 0; }
    /** True while the person holds the map: the page may not move it. */
    get free() { return this.own; }
    hold() { if (!this.own) {
        this.own = true;
        this.on.free?.(true);
    } }
    back() { if (this.own) {
        this.own = false;
        this.on.free?.(false);
    } }
    /** The page's own steady movement along a way: only while nobody holds the map. */
    lead(c) { if (!this.own)
        this.set(c); }
    set(c) { cancelAnimationFrame(this.anim); this.anim = 0; this.busy = performance.now() + 160; this.cam = { ...this.cam, ...c }; this.moved(); }
    moved() { this.paint(); this.on.move?.(); }
    paint() { if (this.due)
        return; this.due = true; requestAnimationFrame(() => { this.due = false; this.draw(); }); }
    draw() {
        const g = this.canvas.getContext("2d");
        if (!g)
            return;
        const r = Math.min(2, window.devicePixelRatio || 1), c = this.cam, w = Math.round(c.w * r), h = Math.round(c.h * r), l = this.look(), quick = performance.now() < this.busy;
        if (this.canvas.width !== w || this.canvas.height !== h) {
            this.canvas.width = w;
            this.canvas.height = h;
        }
        g.setTransform(r, 0, 0, r, 0, 0);
        mpDraw(g, l.city, c, l.style, { ...l.over, picture: l.picture ?? null, quick }, l.font, l.world);
        if (quick) {
            window.clearTimeout(this.calm);
            this.calm = window.setTimeout(() => this.paint(), 220);
        }
        for (const m of this.marks.values())
            this.put(m);
    }
    /** A mark is the page's own element (a pin, a vehicle, the traveller). foot: it stands on its lowest point. turn: it lies on the map. */
    mark(id, el, at = [0, 0], o = {}) {
        const was = this.marks.get(id);
        if (!el) {
            was?.el.remove();
            this.marks.delete(id);
            return;
        }
        if (was && was.el !== el)
            was.el.remove();
        el.style.position = "absolute";
        el.style.insetBlockStart = "0";
        el.style.left = "0";
        if (el.parentNode !== this.layer)
            this.layer.append(el);
        const m = { el, at, foot: !!o.foot, turn: o.turn ?? null };
        this.marks.set(id, m);
        this.put(m);
    }
    put(m) {
        const c = this.cam, q = mpProject(c, m.at), s = m.el.style;
        if (!q || q.x < 24 || q.y < 24 || q.x > c.w - 24 || q.y > c.h - 24) {
            s.visibility = "hidden";
            return;
        }
        s.visibility = "visible";
        s.transform = `translate(${q.x}px,${q.y}px) translate(-50%,${m.foot ? "-92%" : "-50%"})${m.turn === null ? "" : ` perspective(900px) rotateX(${c.tilt}deg) rotateZ(${m.turn - c.turn}deg)`}`;
    }
    go(o) {
        cancelAnimationFrame(this.anim);
        this.anim = 0;
        const a = this.cam, ms = this.still() ? 0 : o.ms ?? (o.fly ? 1_600 : 500), t0 = performance.now();
        const step = () => { const u = ms ? Math.min(1, (performance.now() - t0) / ms) : 1; this.busy = performance.now() + 120; this.cam = { ...muStep(a, o, u), w: this.cam.w, h: this.cam.h, globe: this.cam.globe ?? true }; this.anim = u < 1 ? requestAnimationFrame(step) : 0; this.moved(); if (u === 1)
            this.on.settled?.(); };
        if (ms)
            this.anim = requestAnimationFrame(step);
        else
            step();
    }
    fit(pts, pad, ms = 700) { const f = mpFit(pts, this.cam.w, this.cam.h, pad, 16.5); this.go({ at: f.at, zoom: f.zoom, turn: 0, tilt: 0, pad, ms }); }
    zoomBy(by) { const m = mpMiddle(this.cam), c = mpZoomAt(this.cam, this.cam.zoom + by, m.x, m.y); this.go({ at: c.at, zoom: c.zoom, ms: 250 }); }
    hands() {
        const v = this.canvas, pt = new Map();
        let far = 0, thumb = null, two = 0, vel = { x: 0, y: 0, t: 0 }, pin = null;
        const at = (e) => { const b = v.getBoundingClientRect(); return { x: ((e.clientX - b.left) * v.clientWidth) / Math.max(1, b.width), y: ((e.clientY - b.top) * v.clientHeight) / Math.max(1, b.height) }; }; // true on a page that is shown smaller
        v.addEventListener("pointerdown", (e) => { try {
            v.setPointerCapture(e.pointerId);
        }
        catch { /* a pointer that is already gone */ } cancelAnimationFrame(this.anim); this.anim = 0; pt.set(e.pointerId, { ...at(e), b: e.button }); if (pt.size === 1) {
            far = 0;
            two = 0;
            const p = at(e);
            thumb = e.pointerType === "touch" && performance.now() - this.last.t < 280 ? { zoom: this.cam.zoom, ...p } : null;
        }
        else {
            two = performance.now();
            thumb = null;
        } pin = null; vel = { x: 0, y: 0, t: performance.now() }; });
        v.addEventListener("pointermove", (e) => {
            const o = pt.get(e.pointerId);
            if (!o)
                return;
            const n = { ...at(e), b: o.b }, tiltTo = (d) => Math.max(0, Math.min(75, d));
            far += Math.hypot(n.x - o.x, n.y - o.y);
            pt.set(e.pointerId, n);
            if (pt.size === 1) {
                if (far < 5)
                    return;
                this.hold();
                if (thumb) {
                    this.set(mpZoomAt(this.cam, thumb.zoom + (n.y - thumb.y) / 70, thumb.x, thumb.y));
                    return;
                }
                if (o.b === 2 || e.ctrlKey) {
                    this.set({ turn: this.cam.turn + (n.x - o.x) * 0.5, tilt: tiltTo(this.cam.tilt - (n.y - o.y) * 0.4) });
                    return;
                }
                const t = performance.now(), dt = Math.max(1, t - vel.t);
                vel = { x: 0.6 * vel.x + (0.4 * (n.x - o.x)) / dt, y: 0.6 * vel.y + (0.4 * (n.y - o.y)) / dt, t };
                this.set(mpDrag(this.cam, o.x, o.y, n.x, n.y));
                return;
            }
            const [a, b] = [...pt.values()], d = Math.hypot(a.x - b.x, a.y - b.y), r = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI, x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
            if (far >= 5)
                this.hold();
            if (!pin) {
                pin = { d, r, x, y, dy: 0, dd: 0, dr: 0 };
                return;
            }
            const up = y - pin.y, dr = wrap(r - pin.r);
            pin.dy += up;
            pin.dd += Math.abs(d - pin.d);
            pin.dr += dr;
            let c = this.cam;
            if (Math.abs(pin.dy) > 24 && pin.dd < 18 && Math.abs(pin.dr) < 8)
                c = { ...c, tilt: tiltTo(c.tilt - up * 0.45) };
            else {
                c = mpDrag(c, pin.x, pin.y, x, y);
                c = mpZoomAt(c, c.zoom + Math.log2(Math.max(1, d) / Math.max(1, pin.d)), x, y);
                if (Math.abs(pin.dr) > 10)
                    c = { ...c, turn: c.turn - dr };
            }
            this.set(c);
            pin = { ...pin, d, r, x, y };
        });
        const up = (e) => {
            const o = pt.get(e.pointerId);
            pt.delete(e.pointerId);
            pin = null;
            if (!o)
                return;
            const t = performance.now();
            if (two) {
                if (!pt.size) {
                    if (far < 16 && t - two < 300 && e.type === "pointerup") {
                        this.hold();
                        this.zoomBy(-1);
                    }
                    two = 0;
                }
                if (far < 16)
                    return;
            }
            if (thumb && far >= 8) {
                thumb = null;
                this.last.t = 0;
                return;
            }
            thumb = null;
            if (far < 8 && e.type === "pointerup" && o.b !== 2) {
                if (t - this.last.t < 280) {
                    this.last.t = 0;
                    this.hold();
                    const c = mpZoomAt(this.cam, this.cam.zoom + 1, o.x, o.y);
                    this.go({ at: c.at, zoom: c.zoom, ms: 250 });
                    return;
                }
                this.last.t = t;
                const p = mpUnproject(this.cam, o.x, o.y);
                if (p)
                    this.on.tap?.(p, o.x, o.y);
                return;
            }
            if (pt.size || far <= 20 || t - vel.t >= 60 || Math.hypot(vel.x, vel.y) <= 0.25 || this.still())
                return;
            let vx = vel.x, vy = vel.y, was = t;
            const slide = () => { const n = performance.now(), dt = n - was; was = n; const m = mpMiddle(this.cam); this.busy = n + 160; this.cam = { ...this.cam, ...mpDrag(this.cam, m.x, m.y, m.x + vx * dt, m.y + vy * dt) }; const f = Math.exp(-dt / 220); vx *= f; vy *= f; this.anim = Math.hypot(vx, vy) > 0.02 ? requestAnimationFrame(slide) : 0; this.moved(); };
            this.anim = requestAnimationFrame(slide);
        };
        v.addEventListener("pointerup", up);
        v.addEventListener("pointercancel", up);
        v.addEventListener("contextmenu", (e) => e.preventDefault());
        v.addEventListener("wheel", (e) => { e.preventDefault(); this.hold(); const p = at(e); this.set(mpZoomAt(this.cam, this.cam.zoom - e.deltaY * (e.ctrlKey ? 0.01 : 0.0025), p.x, p.y)); }, { passive: false });
        v.addEventListener("keydown", (e) => {
            const m = mpMiddle(this.cam), k = { ArrowUp: [0, 80], ArrowDown: [0, -80], ArrowLeft: [80, 0], ArrowRight: [-80, 0] }[e.key];
            if (k || ["+", "=", "-"].includes(e.key))
                this.hold();
            if (k) {
                e.preventDefault();
                this.set(mpDrag(this.cam, m.x, m.y, m.x + k[0], m.y + k[1]));
            }
            else if (e.key === "+" || e.key === "=")
                this.zoomBy(1);
            else if (e.key === "-")
                this.zoomBy(-1);
            else if (e.key === "Enter")
                this.on.tap?.(this.cam.at, m.x, m.y);
        });
    }
}
