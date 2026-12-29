/** Maps kept for no internet (MAP 16; catalog/map.v1.json offline): the roads inside a square, cut out so that search by street, routes and
 *  guidance work from them alone. Small whole numbers, written as text. Its age is always known. */
import { MAP_REG } from "./map.generated.js";
import { MpNet } from "./mapnet.js";
import { mpAlong } from "./mapgeo.js";
const MS_U = 10, MS_KINDS = Object.keys(MAP_REG.kinds);
const msIn = (p, b) => p[0] >= b.south && p[0] <= b.north && p[1] >= b.west && p[1] <= b.east;
/** Cuts an area out. Null when no road is inside, or when it would be more than max characters: then the person picks a smaller one. */
export function msCut(net, box, name, now, max) {
    const roads = [...net.roads.values()].filter((r) => msIn(net.nodes.get(r.a).at, box) && msIn(net.nodes.get(r.b).at, box));
    if (!roads.length)
        return "empty";
    const id = new Map(), pts = [], names = [];
    let y = 0, x = 0;
    const put = (n) => { const h = id.get(n); if (h !== undefined)
        return h; const p = net.nodes.get(n).at, a = Math.round(p[0] / MS_U), b = Math.round(p[1] / MS_U); pts.push(a - y, b - x); y = a; x = b; id.set(n, id.size); return id.size - 1; };
    const e = roads.map((r) => { const o = [put(r.a), put(r.b), MS_KINDS.indexOf(r.kind), r.oneway ? 1 : 0, r.name ? (names.includes(r.name) ? names.indexOf(r.name) : names.push(r.name) - 1) : -1]; const s = net.nodes.get(r.a).at; for (const v of r.via ?? [])
        o.push(Math.round((v[0] - s[0]) / MS_U), Math.round((v[1] - s[1]) / MS_U)); return o; });
    const text = JSON.stringify({ m: net.made, n: pts, s: names, e });
    return text.length > max ? "too_large" : { name, made: net.made, saved: now, box, roads: roads.length, text };
}
/** Opens a kept area as roads that work on their own. */
export function msOpen(a) {
    const d = JSON.parse(a.text), nodes = [];
    let y = 0, x = 0;
    for (let i = 0; i < d.n.length; i += 2) {
        y += d.n[i];
        x += d.n[i + 1];
        nodes.push({ id: nodes.length, at: [y * MS_U, x * MS_U] });
    }
    const roads = d.e.map((o, i) => { const s = nodes[o[0]].at, via = []; for (let k = 5; k < o.length; k += 2)
        via.push([s[0] + o[k] * MS_U, s[1] + o[k + 1] * MS_U]); return { id: `k${i}`, a: o[0], b: o[1], kind: MS_KINDS[o[2]], ...(o[3] ? { oneway: true } : {}), ...(o[4] >= 0 ? { name: d.s[o[4]] } : {}), ...(via.length ? { via } : {}) }; });
    return new MpNet(nodes, roads, d.m);
}
export const msDays = (a, now) => Math.floor((now - a.saved) / 86_400);
export const msOld = (a, now) => msDays(a, now) > MAP_REG.offline.stale_days;
/** The middle of an area, to look at it. */
export const msMiddle = (b) => mpAlong([b.south, b.west], [b.north, b.east], 0.5);
/** Leaving between these two moments, the person arrives in daylight; null when no such moment is in the next day. sun: how high the sun is there at a time. */
export function msDaylight(now, road_s, sun) {
    let from = null;
    for (let t = now; t <= now + 86_400; t += 300) {
        const y = sun(t + road_s) > -6;
        if (y && from === null)
            from = t;
        if (!y && from !== null)
            return { from, to: t - 300 };
    }
    return from === null ? null : { from, to: now + 86_400 };
}
