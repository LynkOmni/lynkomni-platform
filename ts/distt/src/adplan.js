/** Days, busy days, ceilings and the calendar of adverts (LynkAds; build section 12): the TypeScript twin of core/ad_plan.py, checked against
 *  contract/vectors/ad-plan.v1.json. Whole US cents; days counted since 1970. */
import { adOnNow } from "./adcampaign.js";
import { AD_FORMATS } from "./adformats.generated.js";
import { adSplit } from "./adreach.js";
const ADPL = AD_FORMATS.plan;
export const AD_BUSY = ADPL.busy, AD_TIMES = ADPL.times;
/** Where two busy stretches meet, the bigger one counts, never both. */
export const adTimes = (busy, day) => Math.max(1, ...busy.filter(([a, b]) => a <= day && day <= b).map((x) => x[2]));
export function adBusyWrong(busy, start, end) {
    const out = busy.length > ADPL.busy ? ["many"] : [];
    for (const [a, b, n] of busy)
        for (const [bad, code] of [[b < a, "order"], [a < start || b > end, "outside"], [!(n >= ADPL.times[0] && n <= ADPL.times[1]), "times"]])
            if (bad && !out.includes(code))
                out.push(code);
    return out;
}
/** The money of each day, to the last cent. Days are padded so that equal rests fall the same way as in Python (by number). */
export function adDayShares(total, start, end, busy = []) {
    if (end < start)
        return [];
    const w = {}, key = (d) => `d${String(d).padStart(8, "0")}`;
    for (let d = start; d <= end; d++)
        w[key(d)] = adTimes(busy, d);
    const s = adSplit(total, w);
    return Object.keys(w).map((k) => s[k]);
}
/** What may be out by today, today's own money included; what a quiet day left over stays usable. */
export const adReleased = (total, start, end, busy, today, least) => Math.min(total, Math.max(least, adDayShares(total, start, end, busy).slice(0, Math.max(0, today - start) + 1).reduce((a, b) => a + b, 0)));
export const adFirstOf = (span, day) => (span === "day" ? day : day - new Date(day * 86_400_000).getUTCDate() + 1);
/** What a campaign had spent when this span began. opened: cents at each day's first look. */
export function adBase(opened, first) {
    const d = Object.keys(opened).map(Number), later = d.filter((x) => x >= first), old = d.filter((x) => x < first);
    return later.length ? opened[String(Math.min(...later))] : old.length ? opened[String(Math.max(...old))] : 0;
}
/** How much each campaign may hold now, so that no ceiling can be passed: money still held counts as spent. */
export function adGrant(rows, caps) {
    const all = Object.entries(rows), out = Object.fromEntries(all.map(([i, x]) => [i, x.now])), sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
    const set = ["day", "month"].flatMap((s) => (typeof caps[s] === "number" ? [[s, caps[s]]] : [])), used = (s, k) => all.reduce((t, [, x]) => t + x[k] - Math.min(x.base[s], x[k]), 0), over = Math.max(0, ...set.map(([s, c]) => used(s, "now") - c));
    if (over > 0) {
        const free = Object.fromEntries(all.filter(([, x]) => x.open && x.now > x.spent).map(([i, x]) => [i, x.now - x.spent]));
        for (const [i, n] of Object.entries(adSplit(Math.min(over, sum(free)), free)))
            out[i] -= n;
        return out;
    }
    const lack = Object.fromEntries(all.filter(([, x]) => x.open && x.plan > x.now).map(([i, x]) => [i, x.plan - x.now]));
    for (const [i, n] of Object.entries(adSplit(Math.min(sum(lack), ...set.map(([s, c]) => Math.max(0, c - used(s, "most")))), lack)))
        out[i] += n;
    return out;
}
export function adTogether(a, b) {
    if (!a.length || !b.length)
        return true;
    const starts = (h) => h.flatMap(([days, x]) => days.map((d) => d * 1440 + x));
    return starts(a).some((m) => adOnNow(b, m)) || starts(b).some((m) => adOnNow(a, m));
}
/** Own adverts that want the same place from the same people at the same time and so make each other dearer. */
export function adClashes(camps) {
    const out = [], low = (s) => s.trim().toLowerCase();
    camps.forEach((a, i) => {
        for (const b of camps.slice(i + 1)) {
            if (a.start > b.end || b.start > a.end || (a.of && a.of === b.of))
                continue;
            const same = new Set();
            for (const g of a.groups)
                for (const h of b.groups)
                    if (!(g.near && h.near && low(g.near) !== low(h.near)) && g.countries.some((c) => h.countries.includes(c)) && adTogether(g.hours, h.hours))
                        for (const p of g.places)
                            if (h.places.includes(p))
                                same.add(p);
            if (same.size)
                out.push([a.id, b.id, [...same].sort()]);
        }
    });
    return out;
}
/** The calendar: [day, the campaigns that run, the money their days give them]. */
export function adAhead(camps, first, n) {
    const each = new Map(camps.map((c) => [c.id, adDayShares(c.total, c.start, c.end, c.busy)]));
    return Array.from({ length: n }, (_, i) => { const d = first + i, on = camps.filter((c) => c.start <= d && d <= c.end); return [d, on.map((c) => c.id), on.reduce((s, c) => s + each.get(c.id)[d - c.start], 0)]; });
}
