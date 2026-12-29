/** The health of a tracker (MAP 57): an emptying battery, a bad fitting, a loose wire or a dying SIM card, told days before it goes silent.
 *  Read from one line a day for each tracker, never from where it was. A battery's end is worked out from its own fall and always an estimate;
 *  the rest is "please check" with the figures behind it. Rules: catalog/map.v1.json tracker_health. Words: web/map (mp_th_). */
import { MAP_REG } from "./map.generated.js";

/** day: days since 1970. battery: percent at the end of the day, null for a tracker on the vehicle's power. fixes and poor: positions, and how many
 *  were rough. sent and came: messages it should have sent and those that arrived. near_bp: how well the other trackers got through there that day,
 *  in hundredths of a percent, null when nobody else was near. cuts: times it lost the vehicle's power. */
export interface MhDay { day: number; battery: number | null; fixes: number; poor: number; sent: number; came: number; near_bp: number | null; cuts: number }
export type MhSign = { what: "battery"; left_days: number; percent: number } | { what: "fitting"; poor_bp: number; usual_bp: number } | { what: "wire"; cuts: number; days: number } | { what: "sim"; came_bp: number; near_bp: number };
const H = MAP_REG.tracker_health, bp = (a: number, b: number): number => Math.floor((a * 10_000) / Math.max(1, b));

export function mhSigns(rows: readonly MhDay[], today: number): MhSign[] {
  const all = rows.filter((d) => d.day <= today && d.day > today - H.look_days).sort((a, b) => a.day - b.day), last = all.filter((d) => d.day > today - H.run_days), before = all.filter((d) => d.day <= today - H.run_days), out: MhSign[] = [];
  // the fall since it was last charged, in whole steps; a charge starts the counting again
  const b = all.filter((d) => d.battery !== null), end = b.at(-1);
  if (end) {
    let from = b.length - 1; while (from > 0 && b[from - 1]!.battery! + H.charge_percent > b[from]!.battery!) from--; const start = b[from]!, days = end.day - start.day, fell = start.battery! - end.battery!;
    if (days >= H.fall_days && fell > 0) { const left = Math.max(0, Math.floor(((end.battery! - H.empty_percent) * days) / fell)) - (today - end.day); if (left <= H.tell_days) out.push({ what: "battery", left_days: Math.max(0, left), percent: end.battery! }); }
  }
  if (last.length < H.run_days) return out;
  const usual = bp(before.reduce((s, d) => s + d.poor, 0), before.reduce((s, d) => s + d.fixes, 0)), worst = Math.min(...last.map((d) => (d.fixes >= H.least_fixes ? bp(d.poor, d.fixes) : 0)));
  if (before.length >= H.usual_days && worst >= H.poor_bp && worst >= usual * H.times) out.push({ what: "fitting", poor_bp: worst, usual_bp: usual });
  if (last.every((d) => d.cuts >= H.cuts_day)) out.push({ what: "wire", cuts: last.reduce((s, d) => s + d.cuts, 0), days: last.length });
  if (last.every((d) => d.sent >= H.least_fixes && bp(d.came, d.sent) < H.came_bp && d.near_bp !== null && d.near_bp >= H.near_bp)) out.push({ what: "sim", came_bp: bp(last.reduce((s, d) => s + d.came, 0), last.reduce((s, d) => s + d.sent, 0)), near_bp: Math.min(...last.map((d) => d.near_bp!)) });
  return out;
}
/** Told once for each sign, and again only after it was gone for a while. */
export class MhTold {
  private readonly seen = new Map<string, number>();
  news(unit: string, signs: readonly MhSign[], today: number): MhSign[] { const fresh = signs.filter((s) => today - (this.seen.get(`${unit}|${s.what}`) ?? -1e9) > H.again_days); for (const s of signs) this.seen.set(`${unit}|${s.what}`, today); return fresh; }
}
