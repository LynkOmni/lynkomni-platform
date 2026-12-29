/** A copy of past days (MAP 56): what one vehicle more or less, another depot, an earlier start or longer hours would have done, worked out on the
 *  stops that were really there. Both sides of the comparison are planned by the same planner (mapwork.ts mpPlan), so only the change differs.
 *  Nothing real changes, and every figure is an estimate. Rules: catalog/map.v1.json copy. Words: web/map (mp_cp_). */
import { MAP_REG } from "./map.generated.js";
import { mpPlan } from "./mapwork.js";
const MC = MAP_REG.copy, whole = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;
export function mcTry(days, x, way) {
    if (!days.length || days.length > MC.days_most || days.some((d) => !d.vans.length))
        return { ok: false, why: "days" };
    const parts = Object.entries(x).filter(([k, v]) => v !== undefined && !(k !== "depot" && v === 0));
    if (!parts.length)
        return { ok: false, why: "same" };
    if (!whole(x.vans ?? 0, -MC.vans_most, MC.vans_most) || !whole(x.earlier_s ?? 0, -MC.hours_s, MC.hours_s) || !whole(x.longer_s ?? 0, -MC.hours_s, MC.hours_s) || !whole(x.room ?? 0, -1_000_000, 1_000_000))
        return { ok: false, why: "change" };
    if (days.some((d) => d.vans.length + (x.vans ?? 0) < 1))
        return { ok: false, why: "vans" };
    const memo = new Map(), W = (a, b) => { const k = `${a}>${b}`; if (!memo.has(k))
        memo.set(k, way(a, b)); return memo.get(k); };
    const sum = (depot, vans, stops) => { const p = mpPlan(vans.map((v, i) => ({ id: `v${i}`, start: depot, end: depot, room: v.room, from: v.from, to: v.to })), stops, W); return { m: p.m, s: p.days.reduce((n, d) => n + d.s - d.stops.reduce((w, x) => w + x.leave - x.arrive, 0), 0), done: stops.length - p.left_out.length, missed: p.left_out.length, vans: p.days.length }; };
    const change = (d) => { const n = d.vans.length + (x.vans ?? 0), l = Array.from({ length: n }, (_, i) => d.vans[Math.min(i, d.vans.length - 1)]); return l.map((v) => ({ from: v.from - (x.earlier_s ?? 0), to: v.to + (x.longer_s ?? 0), room: Math.max(0, v.room + (x.room ?? 0)) })); };
    const out = days.map((d) => ({ day: d.day, was: sum(d.depot, d.vans, d.stops), now: sum(x.depot ?? d.depot, change(d), d.stops) })), all = (k) => out.reduce((t, d) => ({ m: t.m + d[k].m, s: t.s + d[k].s, done: t.done + d[k].done, missed: t.missed + d[k].missed, vans: Math.max(t.vans, d[k].vans) }), { m: 0, s: 0, done: 0, missed: 0, vans: 0 });
    return { ok: true, days: out, was: all("was"), now: all("now"), estimate: true };
}
