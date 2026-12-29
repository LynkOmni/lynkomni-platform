/** LynkMesh's rules: the port of core/mesh.py (catalog/mesh.v1.json; shared cases contract/vectors/mesh.v1.json, run
 *  `python3 tools/mesh_vectors.py` after a change). Pure functions only: no radio and no key is here. */
import { MESH } from "./mesh.generated.js";
const ME_WAY = Object.fromEntries(MESH.ways.map((w) => [w.id, w]));
const meCmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** Compared part by part, the way the reference compares its lists. */
const meBy = (key) => (x, y) => { const a = key(x), b = key(y); for (let i = 0; i < a.length; i++) {
    const c = meCmp(a[i], b[i]);
    if (c)
        return c;
} return 0; };
export const mePairWays = (a, b) => [...new Set(a)].filter((w) => b.includes(w)).sort((x, y) => ME_WAY[y].rank - ME_WAY[x].rank);
export function mePlanLinks(devices, near) {
    const room = new Map();
    for (const [d, ws] of Object.entries(devices))
        for (const w of ws)
            room.set(`${d}|${w}`, ME_WAY[w].links);
    const edges = [];
    for (const [x, y, ws] of near) {
        const [a, b] = x < y ? [x, y] : [y, x];
        for (const w of mePairWays(mePairWays(devices[a], devices[b]), ws))
            edges.push({ r: -ME_WAY[w].rank, a, b, way: w });
    }
    edges.sort(meBy((e) => [e.r, e.a, e.b, e.way]));
    const head = Object.fromEntries(Object.keys(devices).map((d) => [d, d])), top = (x) => { while (head[x] !== x)
        x = head[x]; return x; };
    const out = [], main = new Set(), has = {};
    const take = (e, spare) => {
        const p = `${e.a}|${e.way}`, q = `${e.b}|${e.way}`;
        if (room.get(p) < 1 || room.get(q) < 1)
            return false;
        room.set(p, room.get(p) - 1);
        room.set(q, room.get(q) - 1);
        out.push({ a: e.a, b: e.b, way: e.way, spare });
        return true;
    };
    for (const e of edges) {
        const p = top(e.a), q = top(e.b);
        if (p !== q && take(e, false)) {
            head[p > q ? p : q] = p > q ? q : p;
            main.add(e);
        }
    }
    for (const e of main)
        for (const d of [e.a, e.b])
            has[d] = (has[d] ?? 0) + 1;
    for (const e of edges) {
        if (main.has(e))
            continue;
        if (((has[e.a] ?? 0) <= MESH.links.spare || (has[e.b] ?? 0) <= MESH.links.spare) && take(e, true))
            for (const d of [e.a, e.b])
                has[d] = (has[d] ?? 0) + 1;
    }
    return out;
}
export function meIslands(ids, links) {
    let left = [...ids].sort(meCmp);
    const out = [];
    while (left.length) {
        const seen = new Set([left[0]]), todo = [left[0]];
        while (todo.length) {
            const x = todo.pop();
            for (const k of links)
                for (const [p, q] of [[k.a, k.b], [k.b, k.a]])
                    if (p === x && !seen.has(q)) {
                        seen.add(q);
                        todo.push(q);
                    }
        }
        out.push([...seen].sort(meCmp));
        left = left.filter((i) => !seen.has(i));
    }
    return out;
}
export function mePassOk(p, business, place, keySet, now) {
    if (p.business !== business || p.place !== place)
        return "other_place";
    if (p.key_set < keySet)
        return "removed";
    if (now >= p.until || p.until - p.from > MESH.pass.days * 86_400)
        return "ended";
    if (now < p.from)
        return "not_yet";
    return p.areas.length && p.areas.every((a) => MESH.areas.includes(a)) ? null : "areas";
}
export const meLive = (kind) => (kind === "sos" ? MESH.packet.sos_live_s : MESH.packet.live_s);
export function mePassOn(pk, dev, now) {
    if (!MESH.speaks.includes(pk.wire))
        return "other_version";
    if (!(pk.kind in MESH.first))
        return "kind";
    if (dev.held.has(pk.id))
        return "had";
    if (pk.hops > MESH.packet.hops)
        return "too_far";
    if (now - pk.made >= meLive(pk.kind))
        return "too_old";
    if (pk.kind === "sos")
        return null;
    const stranger = pk.business !== dev.business;
    if (stranger && !dev.carry)
        return "not_carrying";
    if (dev.battery < MESH.carry.battery_low && !dev.charging)
        return "battery";
    return stranger && dev.used + pk.size > MESH.carry.store_bytes ? "full" : null;
}
export const meOrder = (packets) => [...packets].sort(meBy((p) => [MESH.first[p.kind], p.made, p.id]));
export function meFits(packets, way, budget) {
    const out = [];
    for (const p of meOrder(packets)) {
        if (p.size > ME_WAY[way].packet || (p.kind === "file" && !ME_WAY[way].files) || p.size > budget)
            continue;
        out.push(p.id);
        budget -= p.size;
    }
    return out;
}
export const meMissing = (have, theirs) => Object.keys(theirs).sort(meCmp).filter((d) => theirs[d] > (have[d] ?? 0)).map((d) => [d, (have[d] ?? 0) + 1, theirs[d]]);
export function meRecordOk(r) {
    const k = MESH.records[r.kind];
    if (!k)
        return "kind";
    if (k.join === "sum" && !Number.isSafeInteger(r.value))
        return "whole";
    return k.join === "steps" && !k.steps.includes(r.value) ? "step" : null;
}
/** The one picture every device draws from the same records, in any order. */
export function meView(records) {
    const rows = new Map(records.map((r) => [`${r.dev}|${r.n}`, r])), groups = new Map();
    for (const r of rows.values()) {
        const g = JSON.stringify([r.kind, r.key]);
        (groups.get(g) ?? groups.set(g, []).get(g)).push(r);
    }
    return [...groups.values()].sort((a, b) => meBy((r) => [r.kind, r.key])(a[0], b[0])).map((rs) => {
        const k = MESH.records[rs[0].kind], row = { kind: rs[0].kind, key: rs[0].key, value: 0 };
        rs.sort(meBy((r) => [r.at, r.dev, r.n]));
        if (k.join === "sum")
            row.value = rs.reduce((n, r) => n + r.value, 0);
        else if (k.join === "add")
            row.value = rs.length;
        else if (k.join === "steps")
            row.value = rs.reduce((v, r) => (k.steps.indexOf(r.value) > k.steps.indexOf(v) ? r.value : v), k.steps[0]);
        else {
            const last = rs.at(-1);
            row.value = last.value;
            const other = rs.slice(0, -1).filter((r) => (last.seen[r.dev] ?? 0) < r.n && r.value !== last.value && r.dev !== last.dev).filter((r) => !rs.some((q) => q.dev !== r.dev && (q.seen[r.dev] ?? 0) >= r.n));
            if (other.length)
                row.check = [...new Set(other.map((r) => JSON.stringify(r.value)))].sort(meCmp);
        }
        return row;
    });
}
export function meKeeper(devices) { return devices.filter((d) => d.on).sort(meBy((d) => [d.mains ? 0 : 1, -Math.max(0, ...d.ways.map((w) => ME_WAY[w].rank)), d.since, d.id]))[0]?.id ?? null; }
export const meUploadOk = (net, size, own, usedToday) => (net === "wifi" || net === "mobile") && (own || net === "wifi" || usedToday + size <= MESH.carry.mobile_bytes_day);
export function meMakeRoom(held, need, limit = MESH.carry.store_bytes) {
    let used = held.reduce((n, p) => n + p.size, 0);
    const out = [];
    for (const p of held.filter((x) => !x.own && x.kind !== "sos").sort(meBy((x) => [-MESH.first[x.kind], x.made, x.id]))) {
        if (used + need <= limit)
            break;
        used -= p.size;
        out.push(p.id);
    }
    return used + need <= limit ? out : null;
}
export const meNear = (heard, now) => (now - heard < MESH.near.stale_s ? "here" : now - heard < MESH.near.gone_s ? "quiet" : "gone");
export const meGuard = (sentLastMinute, wrong, leftOutSince, now) => (leftOutSince !== null && now - leftOutSince < MESH.guard.away_s ? "left_out" : wrong >= MESH.guard.bad ? "leave_out" : sentLastMinute >= MESH.guard.per_minute ? "wait" : "ok");
export const mePieces = (size) => (Number.isSafeInteger(size) && size > 0 && size <= MESH.file.max_bytes ? Math.ceil(size / MESH.file.piece) : null);
export function meAskPieces(total, held, neighbours) {
    const ids = Object.keys(neighbours).sort(meCmp), load = Object.fromEntries(ids.map((n) => [n, 0])), out = [], who = (i) => ids.filter((n) => neighbours[n].includes(i));
    for (const i of Array.from({ length: total }, (_, x) => x).filter((x) => !held.includes(x)).sort(meBy((x) => [who(x).length, x]))) {
        const n = who(i).sort(meBy((x) => [load[x], x]))[0];
        if (n !== undefined) {
            load[n]++;
            out.push([i, n]);
        }
    }
    return out.sort((a, b) => a[0] - b[0]);
}
