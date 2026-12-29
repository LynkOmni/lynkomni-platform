/** LynkMap's drawing (MAP, owner 24 December 2026): one map for every LynkOmni screen, drawn on a canvas from what is on the phone, so
 *  it needs no internet and no outside code. It draws the design the owner approved in the LynkMap preview: the globe in space, the
 *  flat map, tilt and turn, five styles (design/tokens.v1.json map_styles), ground pictures, day and night, named lines, streets whose
 *  names follow them. The violet is only for the route, the person and what is chosen; an organisation colours only its own pins,
 *  areas and routes. The map data's credit is always drawn, unless the screen shows it itself (credit false). Zoom counts as map tools do: one step is twice as near. */
import { MAP_REG } from "./map.generated.js";
import { MAP_STYLES } from "./mapstyle.generated.js";
const MP_RAD = Math.PI / 180, TILE = 512, MX = (lon) => (lon / 1e6 + 180) / 360;
const MY = (lat) => { const s = Math.sin(Math.max(-85.0511, Math.min(85.0511, lat / 1e6)) * MP_RAD); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
const LAT = (my) => Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) / MP_RAD;
const wrapLon = (u) => { const m = (((u + 180_000_000) % 360_000_000) + 360_000_000) % 360_000_000; return m - 180_000_000; };
export const MP_ZOOM = { globe_to: 5.5, min: 0, max: 20 };
/** The round earth is drawn until its curve can no longer be seen. */
export const mpGlobe = (c) => (c.globe ?? true) && c.zoom < MP_ZOOM.globe_to;
export const mpMiddle = (c) => { const p = c.pad ?? { top: 0, right: 0, bottom: 0, left: 0 }; return { x: (p.left + c.w - p.right) / 2, y: (p.top + c.h - p.bottom) / 2 }; };
const RAD = (c) => (TILE * 2 ** c.zoom) / (2 * Math.PI) / Math.max(0.12, Math.cos((c.at[0] / 1e6) * MP_RAD));
const mppOf = (c) => (40_075_016.686 * Math.cos((c.at[0] / 1e6) * MP_RAD)) / (TILE * 2 ** c.zoom);
export const mpMppOf = mppOf;
/** The camera worked out once a frame: place in, screen out. A unit vector is used on the globe, map units on the flat map. */
class Eye {
    c;
    cx;
    cy;
    D;
    g;
    R;
    st;
    ct;
    sb;
    cb;
    a0s;
    a0c;
    l0;
    S;
    mx;
    my;
    constructor(c) {
        this.c = c;
        const m = mpMiddle(c);
        this.cx = m.x;
        this.cy = m.y;
        this.D = 1.5 * Math.max(1, c.h);
        this.g = mpGlobe(c);
        this.R = RAD(c);
        this.st = Math.sin(c.tilt * MP_RAD);
        this.ct = Math.cos(c.tilt * MP_RAD);
        this.sb = Math.sin(c.turn * MP_RAD);
        this.cb = Math.cos(c.turn * MP_RAD);
        this.a0s = Math.sin((c.at[0] / 1e6) * MP_RAD);
        this.a0c = Math.cos((c.at[0] / 1e6) * MP_RAD);
        this.l0 = (c.at[1] / 1e6) * MP_RAD;
        this.S = TILE * 2 ** c.zoom;
        this.mx = MX(c.at[1]);
        this.my = MY(c.at[0]);
    }
    /** Right, up and out of the ground, to the screen. */
    lens(x, y, z) {
        const X = x * this.cb - y * this.sb, Y = x * this.sb + y * this.cb, q = this.D + Y * this.st - z * this.ct;
        if (q < this.D * 0.05)
            return null;
        const k = this.D / q;
        return [this.cx + X * k, this.cy - (Y * this.ct + z * this.st) * k, k];
    }
    /** A line on the tilted ground, cut where it goes behind the eye: a country is never drawn inside out. */
    ground(m, off, close) {
        const out = [], n = m.length / 2, lim = this.D * 0.06;
        let px = 0, py = 0, pq = 0;
        const put = (X, Y, q) => { const k = this.D / q; out.push([this.cx + X * k, this.cy - Y * this.ct * k, k]); };
        for (let i = 0; i < n + (close ? 1 : 0); i++) {
            const j = i % n, x = (m[2 * j] - off - this.mx) * this.S, y = (this.my - m[2 * j + 1]) * this.S, X = x * this.cb - y * this.sb, Y = x * this.sb + y * this.cb, q = this.D + Y * this.st;
            if (i && q >= lim !== pq >= lim) {
                const t = (lim - pq) / (q - pq);
                if (!close && q >= lim)
                    out.push(null);
                put(px + (X - px) * t, py + (Y - py) * t, lim);
            }
            if (q >= lim && i < n)
                put(X, Y, q);
            px = X;
            py = Y;
            pq = q;
        }
        return out;
    }
    flat(mx, my) { return this.lens((mx - this.mx) * this.S, (this.my - my) * this.S, 0); }
    /** On the globe: hidden places are drawn at the edge when edge is set (for filled shapes), otherwise not at all. */
    ball(vx, vy, vz, edge) {
        const sl = Math.sin(this.l0), cl = Math.cos(this.l0), e = -vx * sl + vy * cl, f = vx * cl + vy * sl;
        let n = -f * this.a0s + vz * this.a0c, o = f * this.a0c + vz * this.a0s, x = e;
        const camY = (-this.D * this.st) / this.R, camZ = 1 + (this.D * this.ct) / this.R, bx = camY * this.sb, by = camY * this.cb, dist = Math.hypot(camY, camZ), dot = (x * bx + n * by + o * camZ) / dist, lim = 1 / dist, hid = dot < lim;
        if (hid) {
            if (!edge)
                return null;
            const ux = bx / dist, uy = by / dist, uz = camZ / dist, px = x - dot * ux, py = n - dot * uy, pz = o - dot * uz, l = Math.hypot(px, py, pz) || 1, s = Math.sqrt(1 - lim * lim);
            x = lim * ux + (px / l) * s;
            n = lim * uy + (py / l) * s;
            o = lim * uz + (pz / l) * s;
        }
        const r = this.lens(x * this.R, n * this.R, (o - 1) * this.R);
        return r ? [r[0], r[1], r[2], hid] : null;
    }
    at(p) {
        if (this.g) {
            const a = (p[0] / 1e6) * MP_RAD, l = (p[1] / 1e6) * MP_RAD, r = this.ball(Math.cos(a) * Math.cos(l), Math.cos(a) * Math.sin(l), Math.sin(a), false);
            return r && { x: r[0], y: r[1], k: r[2] };
        }
        const x = MX(p[1]), r = this.flat(x - Math.round(x - this.mx), MY(p[0]));
        return r && { x: r[0], y: r[1], k: r[2] };
    }
    /** The place under a point of the screen, in degrees [lat, lon], or null in the sky. */
    under(sx, sy) {
        const X = sx - this.cx, U = this.cy - sy, D = this.D, dy = U * this.ct + D * this.st, dz = U * this.st - D * this.ct, dx = X * this.cb + dy * this.sb, dn = -X * this.sb + dy * this.cb, oy = -D * this.st, ox = oy * this.sb, on = oy * this.cb, oz = D * this.ct;
        if (!this.g) {
            if (dz >= -1e-6 * D)
                return null;
            const t = -oz / dz, my = this.my - (on + t * dn) / this.S;
            return my < 0 || my > 1 ? null : [LAT(my), (this.mx + (ox + t * dx) / this.S) * 360 - 180];
        }
        const R = this.R, cz = oz + R, A = dx * dx + dn * dn + dz * dz, B = ox * dx + on * dn + cz * dz, C = ox * ox + on * on + cz * cz - R * R, q = B * B - A * C;
        if (q < 0)
            return null;
        const t = (-B - Math.sqrt(q)) / A, x = (ox + t * dx) / R, n = (on + t * dn) / R, o = (cz + t * dz) / R;
        return [Math.asin(Math.max(-1, Math.min(1, n * this.a0c + o * this.a0s))) / MP_RAD, Math.atan2(x, o * this.a0c - n * this.a0s) / MP_RAD + this.c.at[1] / 1e6];
    }
}
export const mpProject = (c, p) => new Eye(c).at(p);
export function mpUnproject(c, x, y) { const q = new Eye(c).under(x, y); return q && [Math.round(q[0] * 1e6), wrapLon(Math.round(q[1] * 1e6))]; }
/** Drag: the place under the finger stays under the finger. Near the edge of the globe it turns by the size of the move instead. */
export function mpDrag(c, fx, fy, tx, ty) {
    let n = c;
    const keep = mpUnproject(c, fx, fy), m = mpMiddle(c), span = RAD(c) * 0.8;
    if (mpGlobe(c) && (!keep || Math.hypot(fx - m.x, fy - m.y) > span || Math.hypot(tx - m.x, ty - m.y) > span)) {
        const b = c.turn * MP_RAD, x = tx - fx, y = ty - fy, e = x * Math.cos(b) - y * Math.sin(b), s = x * Math.sin(b) + y * Math.cos(b), k = 1 / RAD(c) / MP_RAD;
        return { ...c, at: [Math.max(-85e6, Math.min(85e6, Math.round(c.at[0] + s * k * 1e6))), wrapLon(Math.round(c.at[1] - (e * k * 1e6) / Math.max(0.2, Math.cos((c.at[0] / 1e6) * MP_RAD))))] };
    }
    if (!keep)
        return c;
    for (let i = 0; i < (mpGlobe(c) ? 4 : 2); i++) {
        const b = mpUnproject(n, tx, ty);
        if (!b)
            break;
        let d = keep[1] - b[1];
        if (d > 180e6)
            d -= 360e6;
        if (d < -180e6)
            d += 360e6;
        n = { ...n, at: [Math.max(-85e6, Math.min(85e6, n.at[0] + keep[0] - b[0])), wrapLon(n.at[1] + d)] };
    }
    return n;
}
/** Nearer or farther around a point, which stays where it is. */
export function mpZoomAt(c, zoom, x, y) {
    const n = { ...c, zoom: Math.max(MP_ZOOM.min, Math.min(MP_ZOOM.max, zoom)) }, keep = mpUnproject(c, x, y), now = keep && mpProject(n, keep);
    return now ? mpDrag(n, now.x, now.y, x, y) : n;
}
/** The view that holds all these places inside what is not covered. */
export function mpFit(pts, w, h, room = 48, max = 17) {
    const pad = typeof room === "number" ? { top: room, right: room, bottom: room, left: room } : room;
    // Round the short side of the world: the widest stretch with no place in it is left out of the picture.
    const round = [...new Set(pts.map((p) => p[1]))].sort((a, b) => a - b);
    let lo = round[0], hi = round.at(-1), gap = lo + 360e6 - hi, s = Infinity, n = -Infinity;
    for (let i = 1; i < round.length; i++)
        if (round[i] - round[i - 1] > gap) {
            gap = round[i] - round[i - 1];
            lo = round[i];
            hi = round[i - 1] + 360e6;
        }
    for (const p of pts) {
        s = Math.min(s, p[0]);
        n = Math.max(n, p[0]);
    }
    const at = [Math.round(LAT((MY(s) + MY(n)) / 2) * 1e6), wrapLon(Math.round((lo + hi) / 2))], zx = Math.log2(Math.max(20, w - pad.left - pad.right) / Math.max(1e-9, ((hi - lo) / 360e6) * TILE)), zy = Math.log2(Math.max(20, h - pad.top - pad.bottom) / Math.max(1e-9, (MY(s) - MY(n)) * TILE));
    return { at, zoom: Math.max(MP_ZOOM.min, Math.min(max, zx, zy)), turn: 0, tilt: 0, w, h, pad };
}
/** A round length for the scale bar: whole metres (or feet) and its pixels. */
export function mpScale(c, miles, max_px = 120) {
    const mpp = mppOf(c), top = mpp * max_px, big = miles ? 1609.344 : 1000, far = top >= big, u = far ? big : miles ? 0.3048 : 1, v = top / u, p = 10 ** Math.floor(Math.log10(v)), value = p * (v / p >= 5 ? 5 : v / p >= 2 ? 2 : 1);
    return { value, unit: far ? (miles ? "mi" : "km") : miles ? "ft" : "m", px: Math.round((value * u) / mpp) };
}
function ringOf(pts, step, box) {
    const m = [], v = [];
    let la = NaN, lo = NaN;
    pts.forEach((p, i) => { if (step && i && i < pts.length - 1 && Math.abs(p[0] - la) < step && Math.abs(p[1] - lo) < step)
        return; [la, lo] = p; let x = MX(lo); const y = MY(la), a = (la / 1e6) * MP_RAD, l = (lo / 1e6) * MP_RAD; if (m.length)
        x -= Math.round(x - m[m.length - 2]); m.push(x, y); v.push(Math.cos(a) * Math.cos(l), Math.cos(a) * Math.sin(l), Math.sin(a)); if (box) {
        box[0] = Math.min(box[0], x);
        box[1] = Math.min(box[1], y);
        box[2] = Math.max(box[2], x);
        box[3] = Math.max(box[3], y);
    } });
    return step && m.length < 8 ? null : { m: Float64Array.from(m), v: Float32Array.from(v) };
}
/** Three finenesses of one shape: from far away most of its points could not be told apart. */
function shape(rings, big) { const box = [9, 9, -9, -9], full = rings.map((r) => ringOf(r, 0, box)), less = (s) => (big ? rings.map((r) => ringOf(r, s)).filter((r) => !!r) : full); return { box, rings: full, mid: less(80_000), far: less(250_000) }; }
/** What the map holds: kept ready for drawing, found quickly by place. */
export class MpScene {
    lines;
    areas;
    labels;
    borders;
    cells = new Map();
    static G = 8_192;
    constructor(d) {
        this.lines = (d.lines ?? []).map((l) => ({ ...shape([l.pts], false), c: l.c, name: l.name ?? "" }));
        this.areas = (d.areas ?? []).map((a) => ({ ...shape(a.rings, a.c === "land" || a.c === "sea"), c: a.c, high_m: a.high_m ?? 0 }));
        this.borders = (d.borders ?? []).map((b) => shape([b], true));
        this.labels = [...(d.labels ?? [])].sort((a, b) => b.size - a.size);
        this.lines.forEach((l, i) => { const G = MpScene.G, [a, b, c, e] = l.box.map((v) => Math.floor(v * G)); if ((c - a) * (e - b) > 4_096) {
            (this.cells.get(-1) ?? this.cells.set(-1, []).get(-1)).push(i);
            return;
        } for (let x = a; x <= c; x++)
            for (let y = b; y <= e; y++) {
                const k = x * G + y;
                (this.cells.get(k) ?? this.cells.set(k, []).get(k)).push(i);
            } });
    }
    near(box) {
        const G = MpScene.G, [a, b, c, d] = box.map((v) => Math.floor(v * G)), out = new Set(this.cells.get(-1) ?? []);
        if ((c - a + 1) * (d - b + 1) > 20_000)
            return this.lines.map((_, i) => i);
        for (let x = a; x <= c; x++)
            for (let y = b; y <= d; y++)
                for (const i of this.cells.get(x * G + y) ?? [])
                    out.add(i);
        return [...out];
    }
}
/** Between the steps a width grows as nearness does. */
const grow = (z, stops, base = 1.6) => { if (z <= stops[0][0])
    return stops[0][1]; for (let i = 1; i < stops.length; i++) {
    const [a, v] = stops[i - 1], [b, w] = stops[i];
    if (z <= b)
        return v + ((w - v) * (base === 1 ? (z - a) / (b - a) : (base ** (z - a) - 1) / (base ** (b - a) - 1)));
} return stops.at(-1)[1]; };
const CASE = [[2.6, 8, 44], [2.2, 7, 38], [1.6, 6, 34], [0.8, 5, 28], [0.3, 2.6, 20]], FILL = [[1, 1.8, 6, 38], [0.6, 1.5, 5, 33], [0.3, 1, 4.2, 29], [0, 0.5, 3.4, 23], [0, 0.2, 1.6, 16]];
export const mpRoadWidth = (c, z) => ({ edge: z < 11 ? 0 : grow(z, [[11, CASE[c][0]], [14, CASE[c][1]], [18, CASE[c][2]]]), fill: z < 8 ? 0 : grow(z, [[8, FILL[c][0]], [11, FILL[c][1]], [14, FILL[c][2]], [18, FILL[c][3]]]) });
/** Main roads of the whole world: thinner, and seen from further away than streets. */
export const mpMainWidth = (c, z) => { const from = [4, 5, 5.5, 6, 9][c]; return z < from ? 0 : Math.max(mpRoadWidth(c, z).fill, grow(z, [[from, 0.6], [8, [1.8, 1.6, 1.3, 1.1, 0.8][c]], [11, [2.4, 2.1, 1.7, 1.5, 1][c]]], 1)); };
let pictureCanvas = null;
/** The ground picture (the whole world as one square map), bent onto the globe or laid on the tilted map. */
function drawPicture(g, e, p, alpha, quick) {
    if (typeof document === "undefined")
        return;
    const step = quick ? 3 : 2, w = Math.ceil(e.c.w / step), h = Math.ceil(e.c.h / step), cv = (pictureCanvas ??= document.createElement("canvas"));
    if (cv.width !== w || cv.height !== h) {
        cv.width = w;
        cv.height = h;
    }
    const x2 = cv.getContext("2d"), img = x2.createImageData(w, h), out = new Uint32Array(img.data.buffer), src = new Uint32Array(p.data.buffer, p.data.byteOffset, p.w * p.h);
    const soft = !quick && TILE * 2 ** e.c.zoom > p.w * 1.2, B = p.data, W = p.w, H = p.h, O = img.data;
    for (let y = 0, i = 0; y < h; y++)
        for (let x = 0; x < w; x++, i++) {
            const q = e.under(x * step, y * step);
            if (!q || Math.abs(q[0]) > 85.05)
                continue;
            const s = Math.sin(q[0] * MP_RAD), my = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * H, mx = ((((q[1] + 180) / 360) % 1) + 1) % 1 * W;
            if (!soft) {
                out[i] = src[Math.min(H - 1, my | 0) * W + Math.min(W - 1, mx | 0)];
                continue;
            }
            const X = Math.max(0, mx - 0.5), Y = Math.max(0, my - 0.5), x0 = X | 0, y0 = Math.min(H - 1, Y | 0), x1 = (x0 + 1) % W, y1 = Math.min(H - 1, y0 + 1), fx = X - x0, fy = Y - y0, a = 4 * (y0 * W + x0), b = 4 * (y0 * W + x1), c = 4 * (y1 * W + x0), d = 4 * (y1 * W + x1), k = 4 * i;
            for (let n = 0; n < 3; n++)
                O[k + n] = (B[a + n] * (1 - fx) + B[b + n] * fx) * (1 - fy) + (B[c + n] * (1 - fx) + B[d + n] * fx) * fy;
            O[k + 3] = 255;
        }
    x2.putImageData(img, 0, 0);
    g.save();
    g.globalAlpha = alpha;
    g.imageSmoothingEnabled = true;
    g.drawImage(cv, 0, 0, w, h, 0, 0, w * step, h * step);
    g.restore();
}
/** The edge of the night at a moment, as one shape. */
export function mpNight(t) {
    const d = new Date(t * 1000), n = (d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5, dc = -23.44 * Math.cos((2 * Math.PI * (n + 10)) / 365.25), b = (2 * Math.PI * (n - 81)) / 364, eq = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b), sx = (12 - (d.getUTCHours() + d.getUTCMinutes() / 60 + eq / 60)) * 15, dd = Math.abs(dc) < 0.5 ? 0.5 : dc, c = [], U = (la, lo) => [Math.round(la * 1e6), Math.round(lo * 1e6)];
    for (let x = -180; x <= 180; x += 2)
        c.push(U(Math.atan(-Math.cos((x - sx) * MP_RAD) / Math.tan(dd * MP_RAD)) / MP_RAD, x === 180 ? 179.999 : x));
    for (let x = 180; x >= -180; x -= 10)
        c.push(U(dc > 0 ? -89.9 : 89.9, x === 180 ? 179.999 : x));
    return c;
}
/** Draws everything once. Returns what was drawn, so a screen can say it in words and find what was tapped. */
export function mpDraw(g, city, c, style, o = {}, font = "Inter, sans-serif", world = null) {
    const P = MAP_STYLES[style], e = new Eye(c), z = c.zoom, names = [], hits = [], ball = e.g, scenes = world ? [world, city] : [city];
    g.save();
    g.lineJoin = "round";
    g.lineCap = "round";
    g.globalAlpha = 1;
    if (ball || c.tilt > 50) {
        g.fillStyle = ball ? P.sky : P.sea;
        g.fillRect(0, 0, c.w, c.h);
    }
    else {
        g.fillStyle = P.sea;
        g.fillRect(0, 0, c.w, c.h);
    }
    let rimAt = null;
    const rimPath = [];
    if (ball) { // the edge of the earth, with its thin air
        const rim = [];
        for (let i = 0; i < 90; i++) {
            const u = e.ball(-Math.cos((c.at[0] / 1e6) * MP_RAD) * Math.cos((c.at[1] / 1e6) * MP_RAD) + Math.cos(i * 4 * MP_RAD) * 1e-3 * -Math.sin((c.at[1] / 1e6) * MP_RAD) + Math.sin(i * 4 * MP_RAD) * 1e-3 * -Math.sin((c.at[0] / 1e6) * MP_RAD) * Math.cos((c.at[1] / 1e6) * MP_RAD), -Math.cos((c.at[0] / 1e6) * MP_RAD) * Math.sin((c.at[1] / 1e6) * MP_RAD) + Math.cos(i * 4 * MP_RAD) * 1e-3 * Math.cos((c.at[1] / 1e6) * MP_RAD) + Math.sin(i * 4 * MP_RAD) * 1e-3 * -Math.sin((c.at[0] / 1e6) * MP_RAD) * Math.sin((c.at[1] / 1e6) * MP_RAD), -Math.sin((c.at[0] / 1e6) * MP_RAD) + Math.sin(i * 4 * MP_RAD) * 1e-3 * Math.cos((c.at[0] / 1e6) * MP_RAD), true);
            if (u)
                rim.push([u[0], u[1]]);
        }
        if (rim.length > 8) {
            const mx = rim.reduce((s, r) => s + r[0], 0) / rim.length, my = rim.reduce((s, r) => s + r[1], 0) / rim.length, r = Math.max(...rim.map((q) => Math.hypot(q[0] - mx, q[1] - my))), air = Math.max(0, 1 - Math.max(0, z - 4) / 1.5);
            rimAt = r < 6_000 ? [mx, my, r, air] : null;
        }
        g.beginPath();
        rim.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.closePath();
        g.fillStyle = P.sea;
        g.fill();
        rimPath.push(...rim);
    }
    const turnOf = (b) => Math.round((b[0] + b[2]) / 2 - e.mx); // a whole shape is moved round the world, never one of its points
    const trace = (rs, off, close) => {
        let any = false;
        for (const r of rs) {
            let pen = false, seen = !ball;
            if (ball && close)
                for (let i = 0; i < r.v.length && !seen; i += 3) {
                    const q = e.ball(r.v[i], r.v[i + 1], r.v[i + 2], false);
                    if (q)
                        seen = true;
                }
            if (ball && close && !seen)
                continue;
            if (!ball && c.tilt) {
                for (const q of e.ground(r.m, off, close)) {
                    if (!q) {
                        pen = false;
                        continue;
                    }
                    if (pen)
                        g.lineTo(q[0], q[1]);
                    else
                        g.moveTo(q[0], q[1]);
                    pen = any = true;
                }
                if (close && pen)
                    g.closePath();
                continue;
            }
            for (let i = 0, n = r.m.length / 2; i < n; i++) {
                const q = ball ? e.ball(r.v[3 * i], r.v[3 * i + 1], r.v[3 * i + 2], close) : e.flat(r.m[2 * i] - off, r.m[2 * i + 1]);
                if (!q) {
                    if (!close)
                        pen = false;
                    continue;
                }
                if (pen)
                    g.lineTo(q[0], q[1]);
                else
                    g.moveTo(q[0], q[1]);
                pen = any = true;
            }
            if (close && pen)
                g.closePath();
        }
        return any;
    };
    /** Strokes lines at a width that is true where they are: on a tilted map what is far is thinner. */
    const strokes = (list, width) => {
        let n = 0;
        if (ball || !c.tilt) {
            g.beginPath();
            for (const l of list)
                if (trace(l.rings, l.off, false))
                    n++;
            if (n) {
                g.lineWidth = width;
                g.stroke();
            }
            return n;
        }
        const by = new Map();
        for (const l of list)
            for (const r of l.rings) {
                let a = null, any = false;
                for (const q of e.ground(r.m, l.off, false)) {
                    if (a && q && !((a[0] < -99 && q[0] < -99) || (a[1] < -99 && q[1] < -99) || (a[0] > c.w + 99 && q[0] > c.w + 99) || (a[1] > c.h + 99 && q[1] > c.h + 99))) {
                        const k = Math.round(Math.log2((a[2] + q[2]) / 2) * 4);
                        (by.get(k) ?? by.set(k, []).get(k)).push(a[0], a[1], q[0], q[1]);
                        any = true;
                    }
                    a = q;
                }
                if (any)
                    n++;
            }
        for (const [k, v] of [...by].sort((a, b) => a[0] - b[0])) {
            const w = width * 2 ** (k / 4);
            if (w < 0.12)
                continue;
            g.beginPath();
            for (let i = 0; i < v.length; i += 4) {
                g.moveTo(v[i], v[i + 1]);
                g.lineTo(v[i + 2], v[i + 3]);
            }
            g.lineWidth = w;
            g.stroke();
        }
        return n;
    };
    const corners = [[0, 0], [c.w, 0], [0, c.h], [c.w, c.h], [c.w / 2, 0], [c.w / 2, c.h], [0, c.h / 2], [c.w, c.h / 2]].map(([x, y]) => e.under(x, y)), far = 2 ** -Math.max(0, z - 4.5);
    let box = [e.mx - far, e.my - far, e.mx + far, e.my + far];
    if (corners.every(Boolean)) {
        const xs = corners.map((q) => { const x = (q[1] + 180) / 360; return x - Math.round(x - e.mx); }), ys = corners.map((q) => MY(q[0] * 1e6));
        box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    }
    const wide = ball || box[2] - box[0] > 0.45, hit = (b) => wide || (b[0] - turnOf(b) <= box[2] && b[2] - turnOf(b) >= box[0] && b[1] <= box[3] && b[3] >= box[1]), fine = (s) => (z < 2 ? s.far : z < 4 ? s.mid : s.rings);
    for (const s of scenes)
        for (const kind of ["land", "park", "sea"]) {
            g.beginPath();
            let any = false;
            for (const a of s.areas)
                if (a.c === kind && hit(a.box) && trace(fine(a), turnOf(a.box), true))
                    any = true;
            if (any) {
                g.fillStyle = P[kind];
                g.fill("evenodd");
            }
        }
    const pic = "picture" in P && o.picture ? Math.max(0, Math.min(1, (8.5 - z) / 3)) : 0;
    if (pic > 0)
        drawPicture(g, e, o.picture, pic, !!o.quick);
    g.strokeStyle = P.edge;
    g.lineWidth = grow(z, [[1, 0.5], [6, 1.4]], 1);
    g.beginPath();
    for (const s of scenes)
        for (const b of s.borders)
            if (hit(b.box))
                trace(fine(b), turnOf(b.box), false);
    g.stroke();
    const line = (pts, close = false) => { g.beginPath(); trace([ringOf(pts, 0)], ball ? 0 : 0, close); };
    const near = (pts, close = false) => { const r = ringOf(pts, 0); let a = 9, b = -9; for (let i = 0; i < r.m.length; i += 2) {
        a = Math.min(a, r.m[i]);
        b = Math.max(b, r.m[i]);
    } g.beginPath(); trace([r], turnOf([a, 0, b, 0]), close); };
    if (o.night_at != null && z < 9) {
        const n = mpNight(o.night_at);
        g.fillStyle = P.night;
        g.globalAlpha = 0.38;
        if (ball)
            line(n, true);
        else {
            g.beginPath();
            for (const k of [-1, 0, 1])
                trace([ringOf(n, 0)], k, true);
        }
        g.fill();
        g.globalAlpha = 1;
    }
    if (rimAt) {
        const [x, y, q, air] = rimAt, gr = g.createRadialGradient(x + q * 0.16, y + q * 0.16, q * 0.86, x + q * 0.16, y + q * 0.16, q * 1.23);
        gr.addColorStop(0, `${P.glow}00`);
        gr.addColorStop(0.45, `${P.glow}40`);
        gr.addColorStop(1, "#ffffffcc");
        g.save();
        g.beginPath();
        rimPath.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)));
        g.closePath();
        g.clip();
        g.globalAlpha = air;
        g.fillStyle = gr;
        g.fillRect(x - q * 1.1, y - q * 1.1, q * 2.2, q * 2.2);
        g.restore();
    }
    const lines = [];
    if (o.grid) {
        g.strokeStyle = P.edge;
        g.globalAlpha = 0.75;
        const W = o.grid_words ?? { equator: "0°", prime: "0°" };
        for (let x = -180; x < 180; x += 15) {
            const pts = Array.from({ length: 35 }, (_, i) => [(i * 5 - 85) * 1e6, x * 1e6]);
            g.lineWidth = x ? 0.9 : 2;
            near(pts);
            g.stroke();
            lines.push({ pts, name: x ? `${Math.abs(x)}° ${x > 0 ? "E" : "W"}` : W.prime });
        }
        for (let y = -75; y <= 75; y += 15) {
            const pts = Array.from({ length: 73 }, (_, i) => [y * 1e6, i === 72 ? 179_999_999 : (i * 5 - 180) * 1e6]);
            g.lineWidth = y ? 0.9 : 2;
            if (ball)
                line(pts);
            else {
                g.beginPath();
                for (const k of [-1, 0, 1])
                    trace([ringOf(pts, 0)], k, false);
            }
            g.stroke();
            lines.push({ pts, round: true, name: y ? `${Math.abs(y)}° ${y > 0 ? "N" : "S"}` : W.equator });
        }
        g.globalAlpha = 1;
    }
    for (const a of o.areas ?? []) {
        near([...a.pts, a.pts[0]], true);
        g.fillStyle = a.colour ?? P.route;
        g.globalAlpha = 0.16;
        g.fill();
        g.globalAlpha = 1;
        g.strokeStyle = a.colour ?? P.route;
        g.lineWidth = 2;
        g.setLineDash([4, 4]);
        g.stroke();
        g.setLineDash([]);
    }
    const main = world && z >= 4 ? world.near(box).map((i) => world.lines[i]).filter((l) => hit(l.box)) : [];
    let roads = 0;
    for (const edge of [true, false])
        for (const cl of [3, 2, 1, 0]) {
            const w = edge ? mpRoadWidth(cl, z).edge : mpMainWidth(cl, z);
            if (w < 0.15 || (o.quick && ball && cl > 0))
                continue;
            g.strokeStyle = edge ? (o.bold ? P.txt : P.case) : z < 11 && cl > 1 ? P.edge : cl < 2 ? P.main : P.mid;
            const n = strokes(main.filter((l) => l.c === cl).map((l) => ({ rings: l.rings, off: turnOf(l.box) })), w);
            if (!edge)
                roads += n;
        }
    const vis = z < 8 ? [] : city.near(box).map((i) => city.lines[i]).filter((l) => hit(l.box));
    for (const edge of [true, false])
        for (const cl of [4, 3, 2, 1, 0]) {
            const w = mpRoadWidth(cl, z)[edge ? "edge" : "fill"];
            if (w < 0.15)
                continue;
            g.strokeStyle = edge ? (o.bold ? P.txt : P.case) : cl < 2 ? P.main : cl < 4 ? P.mid : P.min;
            const n = strokes(vis.filter((l) => l.c === cl).map((l) => ({ rings: l.rings, off: turnOf(l.box) })), w);
            if (!edge)
                roads += n;
        }
    if (o.traffic?.length && z >= 10)
        for (const [level, w] of [["flowing", 3], ["slow", 4.5], ["heavy", 6]]) {
            const l = o.traffic.filter((x) => x.level === level).map((x) => shape([x.pts], false)).filter((r) => hit(r.box)).map((r) => ({ rings: r.rings, off: turnOf(r.box) }));
            if (!l.length)
                continue;
            const k = grow(z, [[10, 0.5], [14, 1], [18, 2.2]]);
            g.strokeStyle = P.halo;
            strokes(l, (w + 2) * k);
            g.strokeStyle = P[level];
            if (level === "heavy") {
                g.lineCap = "butt";
                g.setLineDash([9 * k, 3 * k]);
            }
            strokes(l, w * k);
            g.setLineDash([]);
            g.lineCap = "round";
        }
    if (z >= 14.5) {
        g.beginPath();
        let n = 0;
        for (const l of vis)
            if (l.c === "path" && trace(l.rings, turnOf(l.box), false))
                n++;
        if (n) {
            g.setLineDash([4, 4]);
            g.strokeStyle = P.edge;
            g.lineWidth = 1.6;
            g.stroke();
            g.setLineDash([]);
            roads += n;
        }
    }
    if (z >= 14.5)
        for (const a of city.areas)
            if (a.c === "building" && hit(a.box)) {
                const up = (a.high_m / mppOf(c)) * Math.sin(c.tilt * MP_RAD), off = turnOf(a.box);
                g.beginPath();
                trace(a.rings, off, true);
                g.fillStyle = up ? P.case : P.building;
                g.fill();
                if (up) {
                    g.save();
                    g.translate(0, -up);
                    g.beginPath();
                    trace(a.rings, off, true);
                    g.fillStyle = P.building;
                    g.fill();
                    g.strokeStyle = P.case;
                    g.lineWidth = 1;
                    g.stroke();
                    g.restore();
                }
            }
    if (o.route && o.route.length > 1) {
        const r = shape([o.route], false), l = [{ rings: r.rings, off: turnOf(r.box) }];
        g.strokeStyle = P.route_edge;
        strokes(l, grow(z, [[9, 6], [14, 11], [18, 30]]));
        g.strokeStyle = P.route;
        strokes(l, grow(z, [[9, 4], [14, 8], [18, 24]]));
    }
    for (const p of o.paths ?? [])
        if (p.pts.length > 1) {
            near(p.pts);
            if (p.gap) {
                g.strokeStyle = P.txt;
                g.lineWidth = 3;
                g.setLineDash([3, 8]);
                g.stroke();
                g.setLineDash([]);
            }
            else {
                g.strokeStyle = P.route_edge;
                g.lineWidth = 7;
                g.stroke();
                g.strokeStyle = P.route;
                g.lineWidth = 4;
                g.stroke();
            }
        } // where something has been: a gap is only ever dashed
    if (o.trail && o.trail.length > 1) {
        near(o.trail);
        g.strokeStyle = P.trail;
        g.lineWidth = 4;
        g.setLineDash([9, 7]);
        g.stroke();
        g.setLineDash([]);
    }
    // ---- names: the most important first, never one over another
    const taken = [], free = (b) => { if (b[0] < 2 || b[1] < 2 || b[2] > c.w - 2 || b[3] > c.h - 2 || taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]))
        return false; taken.push(b); return true; };
    const ink = (px, weight = 500) => { g.font = `${o.bold ? 700 : weight} ${o.bold ? px + 1 : px}px ${font}`; g.textBaseline = "middle"; g.lineWidth = o.bold ? 4 : 2.8; g.strokeStyle = P.halo; g.fillStyle = P.txt; };
    for (const p of o.pins ?? []) {
        const q = e.at(p.at);
        if (q)
            taken.push([q.x - 14, q.y - 36, q.x + 14, q.y + 4]);
    }
    const over = (o.marks ?? []).flatMap((m) => { const q = e.at(m); return q ? [q] : []; });
    for (const q of over)
        taken.push([q.x - 20, q.y - 20, q.x + 20, q.y + 20]);
    if (o.credit === "edge")
        taken.push([c.w - 250, c.h - 22, c.w, c.h]);
    g.textAlign = "center";
    g.textAlign = "center";
    for (const s of scenes)
        for (const l of s.labels)
            if (l.kind === "area" && z >= 10 && z < 16) {
                const q = e.at(l.at);
                if (!q)
                    continue;
                ink(14);
                const w = g.measureText(l.name).width;
                if (free([q.x - w / 2 - 2, q.y - 10, q.x + w / 2 + 2, q.y + 10])) {
                    g.strokeText(l.name, q.x, q.y);
                    g.fillText(l.name, q.x, q.y);
                    names.push(l.name);
                }
            }
    g.textAlign = "left";
    const least = z < 4 ? 3_000 : z < 5 ? 1_200 : z < 6 ? 300 : z < 7 ? 120 : z < 8 ? 50 : z < 9 ? 20 : 0;
    for (const l of world?.labels ?? [])
        if (l.kind === "city" && z >= 3 && z < 12.5) {
            const q = e.at(l.at);
            if (!q || q.x < -20 || q.y < 0 || q.x > c.w || q.y > c.h)
                continue;
            if (z < 11 && l.size >= least) {
                g.beginPath();
                g.arc(q.x, q.y, 3, 0, 7);
                g.fillStyle = P.txt;
                g.fill();
                g.strokeStyle = P.halo;
                g.lineWidth = 1.5;
                g.stroke();
            }
            ink(13);
            const w = g.measureText(l.name).width, spots = over.some((m) => Math.hypot(m.x - q.x, m.y - q.y) < 28) ? [[24, 0], [-w - 24, 0], [-w / 2, 32], [-w / 2, -32]] : [[7.8, 0]], at = spots.find(([x, y]) => free([q.x + x - 1.8, q.y + y - 9, q.x + x + 2.2 + w, q.y + y + 9]));
            if (!at)
                continue;
            g.strokeText(l.name, q.x + at[0], q.y + at[1]);
            g.fillText(l.name, q.x + at[0], q.y + at[1]);
            names.push(l.name);
        }
    g.textAlign = "center";
    for (const l of world?.labels ?? [])
        if (l.kind === "country" && z >= 1 && z < 6) {
            const q = e.at(l.at);
            if (!q)
                continue;
            const px = grow(z, [[1, 11], [5, 17]], 1);
            ink(px);
            const rows = [];
            for (const w of l.name.split(" ")) {
                const last = rows.at(-1);
                if (last !== undefined && g.measureText(`${last} ${w}`).width <= px * 7)
                    rows[rows.length - 1] = `${last} ${w}`;
                else
                    rows.push(w);
            }
            const wd = Math.max(...rows.map((r) => g.measureText(r).width)), ht = rows.length * px * 1.2;
            if (!free([q.x - wd / 2 - 2, q.y - ht / 2 - 2, q.x + wd / 2 + 2, q.y + ht / 2 + 2]))
                continue;
            g.globalAlpha = 0.8;
            rows.forEach((r, i) => { const y = q.y - ht / 2 + (i + 0.5) * px * 1.2; g.strokeText(r, q.x, y); g.fillText(r, q.x, y); });
            g.globalAlpha = 1;
            names.push(l.name);
        }
    /** A name written along its line, letter by letter; scripts whose letters join are written straight. */
    const along = (pts, t, px, every) => {
        ink(px);
        const w = g.measureText(t).width, len = [0];
        for (let i = 1; i < pts.length; i++)
            len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
        const all = len.at(-1);
        if (all < w + 8)
            return false;
        const spot = (d) => { let i = 1; while (i < len.length - 1 && len[i] < d)
            i++; const a = pts[i - 1], b = pts[i], k = (d - len[i - 1]) / Math.max(1e-6, len[i] - len[i - 1]); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, Math.atan2(b[1] - a[1], b[0] - a[0])]; };
        let done = false;
        for (let mid = all < every ? all / 2 : every / 2; mid <= all - w / 2 - 4; mid += every) {
            if (mid < w / 2 + 4)
                continue;
            const A = spot(mid - w / 2), M = spot(mid), Z = spot(mid + w / 2), bend = Math.abs(((Z[2] - A[2] + 3 * Math.PI) % (2 * Math.PI)) - Math.PI), back = Z[0] < A[0];
            if (bend > 0.75 || !free([Math.min(A[0], M[0], Z[0]) - 5, Math.min(A[1], M[1], Z[1]) - 8, Math.max(A[0], M[0], Z[0]) + 5, Math.max(A[1], M[1], Z[1]) + 8]))
                continue;
            const joined = /[\u0590-\u109f\u1780-\u17ff\ufb1d-\ufefc]/.test(t), parts = joined ? [t] : [...t];
            let x = -w / 2;
            const at = parts.map((ch) => { const cw = joined ? w : g.measureText(ch).width, s = spot(mid + (back ? -1 : 1) * (x + cw / 2)); x += cw; return [ch, s[0], s[1], s[2] + (back ? Math.PI : 0)]; });
            for (const fill of [false, true])
                for (const [ch, X, Y, r] of at) {
                    g.save();
                    g.translate(X, Y);
                    g.rotate(r);
                    if (fill)
                        g.fillText(ch, 0, 0);
                    else
                        g.strokeText(ch, 0, 0);
                    g.restore();
                }
            done = true;
        }
        return done;
    };
    const onScreen = (r, off) => { const out = []; let run = []; for (let i = 0, n = r.m.length / 2; i < n; i++) {
        const q = ball ? e.ball(r.v[3 * i], r.v[3 * i + 1], r.v[3 * i + 2], false) : e.flat(r.m[2 * i] - off, r.m[2 * i + 1]), ok = q && q[0] > -200 && q[1] > -200 && q[0] < c.w + 200 && q[1] < c.h + 200;
        if (ok)
            run.push([q[0], q[1]]);
        else {
            if (run.length > 1)
                out.push(run);
            run = [];
        }
    } if (run.length > 1)
        out.push(run); return out; };
    if (o.grid && z < 8)
        for (const l of lines) {
            if (z < 2 && !l.round)
                continue;
            const r = ringOf(l.pts, 0);
            for (const run of onScreen(r, ball ? 0 : turnOf([r.m[0], 0, r.m[r.m.length - 2], 0]))) {
                const part = z < 2 ? run.filter((q) => q[0] < e.cx) : run;
                if (part.length > 1 && along(part, l.name, 11, 500))
                    names.push(l.name);
            }
        }
    if (z >= 13.5)
        for (const l of vis.filter((v) => v.name).sort((a, b) => Number(a.c) - Number(b.c)))
            for (const run of onScreen(l.rings[0], turnOf(l.box)))
                if (along(run, l.name, 12, 320))
                    names.push(l.name);
    g.textAlign = "center";
    for (const p of o.news ?? []) {
        const q = e.at(p);
        if (!q)
            continue;
        g.beginPath();
        g.moveTo(q.x, q.y - 14);
        g.lineTo(q.x + 14, q.y + 10);
        g.lineTo(q.x - 14, q.y + 10);
        g.closePath();
        g.fillStyle = P.main;
        g.strokeStyle = P.txt;
        g.lineWidth = 2;
        g.fill();
        g.stroke();
        g.fillStyle = P.theme === "dark" ? P.halo : P.txt;
        g.font = `700 15px ${font}`;
        g.fillText("!", q.x, q.y + 2);
    }
    if (o.me) {
        const q = e.at(o.me.at);
        if (q) {
            const r = Math.min(240, o.me.acc_m / mppOf(c));
            if (r > 26) {
                g.beginPath();
                g.ellipse(q.x, q.y, r, r * Math.cos(c.tilt * MP_RAD), 0, 0, 7);
                g.globalAlpha = 0.16;
                g.fillStyle = P.route;
                g.fill();
                g.globalAlpha = 1;
            }
            g.save();
            g.translate(q.x, q.y);
            g.scale(1, 0.35 + 0.65 * Math.cos(c.tilt * MP_RAD));
            if (o.me.estimated) {
                g.setLineDash([5, 4]);
            }
            g.beginPath();
            g.arc(0, 0, 21, 0, 7);
            g.fillStyle = P.route_edge;
            g.fill();
            if (o.me.estimated) {
                g.strokeStyle = P.route;
                g.lineWidth = 3;
                g.stroke();
                g.setLineDash([]);
            }
            if (o.me.turn === null) {
                g.beginPath();
                g.arc(0, 0, 11, 0, 7);
            }
            else {
                g.rotate((o.me.turn - c.turn) * MP_RAD);
                g.beginPath();
                g.moveTo(0, -16);
                g.lineTo(12, 13);
                g.lineTo(0, 6);
                g.lineTo(-12, 13);
                g.closePath();
            }
            g.fillStyle = P.route;
            g.fill();
            g.restore();
        }
    }
    for (const p of o.pins ?? []) {
        const q = e.at(p.at);
        if (!q || q.x < -40 || q.y < -40 || q.x > c.w + 40 || q.y > c.h + 40)
            continue;
        const col = p.end ? P[p.end] : p.chosen ? P.route : p.colour ?? P.txt, rim = p.end || p.chosen || p.colour ? P.route_edge : P.halo;
        g.fillStyle = col;
        g.strokeStyle = rim;
        if (p.end === "start") {
            g.lineWidth = 3;
            g.beginPath();
            g.arc(q.x, q.y, 10, 0, 7);
            g.fill();
            g.stroke();
            g.beginPath();
            g.arc(q.x, q.y, 3.6, 0, 7);
            g.fillStyle = rim;
            g.fill();
            hits.push({ id: p.id, x: q.x, y: q.y, r: 22 });
            continue;
        }
        g.lineWidth = 2.5;
        g.beginPath();
        if (p.n && p.n > 1) {
            const r = 12 + Math.min(14, 4 * Math.log10(p.n));
            g.arc(q.x, q.y, r, 0, 7);
            g.fill();
            g.stroke();
            g.fillStyle = P.halo;
            g.font = `600 12px ${font}`;
            g.fillText(p.name ?? String(p.n), q.x, q.y);
            hits.push({ id: p.id, x: q.x, y: q.y, r });
            continue;
        }
        if (p.turn !== undefined) {
            g.save();
            g.translate(q.x, q.y);
            g.rotate((p.turn - c.turn) * MP_RAD);
            g.moveTo(0, -12);
            g.lineTo(8, 9);
            g.lineTo(0, 5);
            g.lineTo(-8, 9);
            g.closePath();
            g.fill();
            g.stroke();
            g.restore();
            hits.push({ id: p.id, x: q.x, y: q.y, r: 14 });
        }
        else {
            const r = 13, h = 38;
            g.moveTo(q.x, q.y);
            g.bezierCurveTo(q.x - r * 0.4, q.y - h * 0.35, q.x - r, q.y - h * 0.42, q.x - r, q.y - h + r);
            g.arc(q.x, q.y - h + r, r, Math.PI, 0);
            g.bezierCurveTo(q.x + r, q.y - h * 0.42, q.x + r * 0.4, q.y - h * 0.35, q.x, q.y);
            g.fill();
            g.stroke();
            g.beginPath();
            g.arc(q.x, q.y - h + r, 4.6, 0, 7);
            g.fillStyle = rim;
            g.fill();
            hits.push({ id: p.id, x: q.x, y: q.y - h + r, r: 22 });
        }
        if (p.name && (p.chosen || z >= 13)) {
            ink(13, 600);
            const w = g.measureText(p.name).width;
            if (free([q.x - w / 2 - 2, q.y + 4, q.x + w / 2 + 2, q.y + 20])) {
                g.strokeText(p.name, q.x, q.y + 12);
                g.fillText(p.name, q.x, q.y + 12);
                names.push(p.name);
            }
        }
    }
    const pad = c.pad ?? { right: 0, bottom: 0 };
    if (o.credit !== false) {
        g.font = `500 11px ${font}`;
        g.textAlign = "right";
        g.textBaseline = "bottom";
        g.lineWidth = 3;
        g.strokeStyle = P.halo;
        g.fillStyle = P.txt;
        const cx = c.w - 6, cy = c.h - (o.credit === "edge" ? 6 : Math.max(4, pad.bottom + (pad.bottom ? -14 : 4)));
        g.strokeText(MAP_REG.credit, cx, cy);
        g.fillText(MAP_REG.credit, cx, cy);
    }
    g.restore();
    return { roads, names, hits };
}
/** What a tap touched: the nearest thing, at least a fingertip wide. */
export const mpTap = (hits, x, y) => hits.map((h) => ({ id: h.id, d: Math.hypot(h.x - x, h.y - y), r: Math.max(22, h.r) })).filter((h) => h.d <= h.r).sort((a, b) => a.d - b.d)[0]?.id ?? null;
