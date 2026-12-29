/** The driest time to leave (MAP 46): a way is followed hour by hour through a rain forecast, and the time in the rain is counted. The
 *  forecast comes only from the signed weather partner through the page's host, with its source and time; where it is old, or does not
 *  reach a part of the way, the rain is "not known", never "dry". Rules: catalog/map.v1.json rain. Words: web/map (mp_rn_). */
import { MAP_REG } from "./map.generated.js";
import { locDistanceM } from "./location.js";
import type { LocPlace } from "./location.js";

/** One place of the forecast: the start of each hour and the rain in it, in thousandths of a millimetre. */
export interface MdCell { at: LocPlace; hours: readonly { t: number; um: number }[] }
export interface MdForecast { source: string; made: number; cells: readonly MdCell[]; sample?: boolean }
export interface MdRain { wet_s: number; um: number }
const MD_RAIN = MAP_REG.rain;

/** The rain met when leaving at a moment; null when any part of the way is not known. line: the way; took_s: how long it takes. */
export function mdRain(f: MdForecast, line: readonly LocPlace[], took_s: number, leave: number): MdRain | null {
  if (line.length < 2 || !(took_s > 0)) return null;
  const far = [0]; for (let i = 1; i < line.length; i++) far.push(far[i - 1]! + locDistanceM(line[i - 1]!, line[i]!));
  const all = far[far.length - 1]!; let wet_s = 0, um = 0, i = 0;
  for (let s = 0; s < took_s; s += MD_RAIN.walk_s) {
    const part = Math.min(MD_RAIN.walk_s, took_s - s), m = (all * (s + part / 2)) / took_s, t = leave + s + part / 2; while (i < line.length - 2 && far[i + 1]! < m) i++;
    let c: MdCell | null = null, d = Infinity; for (const x of f.cells) { const y = locDistanceM(x.at, line[i + 1]!); if (y < d) { d = y; c = x; } }
    const h = d <= MD_RAIN.near_m ? c!.hours.find((x) => t >= x.t && t < x.t + 3600) : undefined; if (!h || !(h.um >= 0)) return null;
    if (h.um >= MD_RAIN.wet_um) wet_s += part; um += h.um * part;
  }
  return { wet_s, um: Math.round(um / 3600) };
}
/** Leaving now, and the driest moment of the next hours; best is null when waiting is not worth it. null: the rain is not known. */
export function mdDriest(f: MdForecast | null, line: readonly LocPlace[], took_s: number, now: number): { now: MdRain; best: { in_min: number; rain: MdRain } | null } | null {
  if (!f || f.made > now + 60 || now - f.made > MD_RAIN.old_s) return null; const n = mdRain(f, line, took_s, now); if (!n) return null;
  let best: { in_min: number; rain: MdRain } | null = null;
  for (let d = MD_RAIN.step_min; d <= MD_RAIN.ahead_min; d += MD_RAIN.step_min) { const r = mdRain(f, line, took_s, now + d * 60); if (r && (!best || r.wet_s < best.rain.wet_s)) best = { in_min: d, rain: r }; }
  return { now: n, best: best && n.wet_s - best.rain.wet_s >= MD_RAIN.worth_s ? best : null };
}
