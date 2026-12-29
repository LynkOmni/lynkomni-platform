/** A copy of past days (MAP 56): what one vehicle more or less, another depot, an earlier start or longer hours would have done, worked out on the
 *  stops that were really there. Both sides of the comparison are planned by the same planner (mapwork.ts mpPlan), so only the change differs.
 *  Nothing real changes, and every figure is an estimate. Rules: catalog/map.v1.json copy. Words: web/map (mp_cp_). */
import { MAP_REG } from "./map.generated.js";
import { mpPlan } from "./mapwork.js";
import type { MpStop, MpVan, MpWay } from "./mapwork.js";

export type McChange = { vans?: number; depot?: number; earlier_s?: number; longer_s?: number; room?: number };
/** depot: where every vehicle of that day started and ended. */
export interface McDay { day: string; depot: number; vans: readonly { from: number; to: number; room: number }[]; stops: readonly MpStop[] }
/** s: time on the road, without the stops and the waiting. */
export interface McSum { m: number; s: number; done: number; missed: number; vans: number }
export interface McDone { days: { day: string; was: McSum; now: McSum }[]; was: McSum; now: McSum; estimate: true }
const MC = MAP_REG.copy, whole = (n: unknown, a: number, b: number): boolean => Number.isInteger(n) && (n as number) >= a && (n as number) <= b;

export type McWhy = "days" | "change" | "vans" | "same";
export function mcTry(days: readonly McDay[], x: McChange, way: MpWay): ({ ok: true } & McDone) | { ok: false; why: McWhy } {
  if (!days.length || days.length > MC.days_most || days.some((d) => !d.vans.length)) return { ok: false, why: "days" };
  const parts = Object.entries(x).filter(([k, v]) => v !== undefined && !(k !== "depot" && v === 0)); if (!parts.length) return { ok: false, why: "same" };
  if (!whole(x.vans ?? 0, -MC.vans_most, MC.vans_most) || !whole(x.earlier_s ?? 0, -MC.hours_s, MC.hours_s) || !whole(x.longer_s ?? 0, -MC.hours_s, MC.hours_s) || !whole(x.room ?? 0, -1_000_000, 1_000_000)) return { ok: false, why: "change" };
  if (days.some((d) => d.vans.length + (x.vans ?? 0) < 1)) return { ok: false, why: "vans" };
  const memo = new Map<string, ReturnType<MpWay>>(), W: MpWay = (a, b) => { const k = `${a}>${b}`; if (!memo.has(k)) memo.set(k, way(a, b)); return memo.get(k)!; };
  const sum = (depot: number, vans: McDay["vans"], stops: readonly MpStop[]): McSum => { const p = mpPlan(vans.map((v, i): MpVan => ({ id: `v${i}`, start: depot, end: depot, room: v.room, from: v.from, to: v.to })), stops, W); return { m: p.m, s: p.days.reduce((n, d) => n + d.s - d.stops.reduce((w, x) => w + x.leave - x.arrive, 0), 0), done: stops.length - p.left_out.length, missed: p.left_out.length, vans: p.days.length }; };
  const change = (d: McDay): McDay["vans"] => { const n = d.vans.length + (x.vans ?? 0), l = Array.from({ length: n }, (_, i) => d.vans[Math.min(i, d.vans.length - 1)]!); return l.map((v) => ({ from: v.from - (x.earlier_s ?? 0), to: v.to + (x.longer_s ?? 0), room: Math.max(0, v.room + (x.room ?? 0)) })); };
  const out = days.map((d) => ({ day: d.day, was: sum(d.depot, d.vans, d.stops), now: sum(x.depot ?? d.depot, change(d), d.stops) })), all = (k: "was" | "now"): McSum => out.reduce((t, d) => ({ m: t.m + d[k].m, s: t.s + d[k].s, done: t.done + d[k].done, missed: t.missed + d[k].missed, vans: Math.max(t.vans, d[k].vans) }), { m: 0, s: 0, done: 0, missed: 0, vans: 0 });
  return { ok: true, days: out, was: all("was"), now: all("now"), estimate: true };
}
