/** The health of a tracker (MAP 57): an emptying battery, a bad fitting, a loose wire or a dying SIM card, told days before it goes silent.
 *  Read from one line a day for each tracker, never from where it was. A battery's end is worked out from its own fall and always an estimate;
 *  the rest is "please check" with the figures behind it. Rules: catalog/map.v1.json tracker_health. Words: web/map (mp_th_). */
import { MAP_REG } from "./map.generated.js";
const H = MAP_REG.tracker_health, bp = (a, b) => Math.floor((a * 10_000) / Math.max(1, b));
export function mhSigns(rows, today) {
    const all = rows.filter((d) => d.day <= today && d.day > today - H.look_days).sort((a, b) => a.day - b.day), last = all.filter((d) => d.day > today - H.run_days), before = all.filter((d) => d.day <= today - H.run_days), out = [];
    // the fall since it was last charged, in whole steps; a charge starts the counting again
    const b = all.filter((d) => d.battery !== null), end = b.at(-1);
    if (end) {
        let from = b.length - 1;
        while (from > 0 && b[from - 1].battery + H.charge_percent > b[from].battery)
            from--;
        const start = b[from], days = end.day - start.day, fell = start.battery - end.battery;
        if (days >= H.fall_days && fell > 0) {
            const left = Math.max(0, Math.floor(((end.battery - H.empty_percent) * days) / fell)) - (today - end.day);
            if (left <= H.tell_days)
                out.push({ what: "battery", left_days: Math.max(0, left), percent: end.battery });
        }
    }
    if (last.length < H.run_days)
        return out;
    const usual = bp(before.reduce((s, d) => s + d.poor, 0), before.reduce((s, d) => s + d.fixes, 0)), worst = Math.min(...last.map((d) => (d.fixes >= H.least_fixes ? bp(d.poor, d.fixes) : 0)));
    if (before.length >= H.usual_days && worst >= H.poor_bp && worst >= usual * H.times)
        out.push({ what: "fitting", poor_bp: worst, usual_bp: usual });
    if (last.every((d) => d.cuts >= H.cuts_day))
        out.push({ what: "wire", cuts: last.reduce((s, d) => s + d.cuts, 0), days: last.length });
    if (last.every((d) => d.sent >= H.least_fixes && bp(d.came, d.sent) < H.came_bp && d.near_bp !== null && d.near_bp >= H.near_bp))
        out.push({ what: "sim", came_bp: bp(last.reduce((s, d) => s + d.came, 0), last.reduce((s, d) => s + d.sent, 0)), near_bp: Math.min(...last.map((d) => d.near_bp)) });
    return out;
}
/** Told once for each sign, and again only after it was gone for a while. */
export class MhTold {
    seen = new Map();
    news(unit, signs, today) { const fresh = signs.filter((s) => today - (this.seen.get(`${unit}|${s.what}`) ?? -1e9) > H.again_days); for (const s of signs)
        this.seen.set(`${unit}|${s.what}`, today); return fresh; }
}
