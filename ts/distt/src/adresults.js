/** One result page for every platform (LynkAds; build section 12): the TypeScript twin of core/ad_results.py, checked against
 *  contract/vectors/ad-results.v1.json. Whole US cents; small numbers of LynkOmni's own places are never shown. */
import { adPlatformOf } from "./adcampaign.js";
const ADT_FEW = 5;
export function adtAt(days, k, day) {
    let d = -1;
    for (const [x, v] of Object.entries(days)) {
        const n = Number(x);
        if (n <= day && n > d && v[k])
            d = n;
    }
    return d < 0 ? [0, 0] : days[String(d)][k];
}
export function adBetween(days, k, a, b) {
    const x = adtAt(days, k, b), y = adtAt(days, k, a - 1), n = x[1] - y[1];
    return [x[0] - y[0], adPlatformOf(k) === "lynkomni" && n < ADT_FEW ? 0 : n];
}
/** What one result cost, to the nearest cent; null without a result. */
export const adEach = (spent, n) => (n <= 0 ? null : Math.floor((2 * spent + n) / (2 * n)));
export function adResultTable(camps, by, a, b) {
    const out = new Map();
    for (const c of camps)
        for (const k of [...new Set(Object.values(c.days).flatMap((v) => Object.keys(v)))].sort()) {
            const spans = by === "day" ? Array.from({ length: b - a + 1 }, (_, i) => [a + i, a + i, a + i]) : [[by === "platform" ? adPlatformOf(k) : c.id, a, b]];
            for (const [key, x, y] of spans) {
                const [s, n] = adBetween(c.days, k, x, y), r = out.get(key) ?? [0, 0];
                out.set(key, [r[0] + s, r[1] + n]);
            }
        }
    const rows = [...out].filter(([, [s, n]]) => by === "day" || s || n).map(([key, [s, n]]) => [key, s, n, adEach(s, n)]);
    return rows.sort((p, q) => (by === "day" ? Number(p[0]) - Number(q[0]) : q[1] - p[1] || (p[0] < q[0] ? -1 : 1)));
}
export function adResultTotal(camps, a, b) {
    const t = adResultTable(camps, "campaign", a, b), s = t.reduce((x, r) => x + r[1], 0), n = t.reduce((x, r) => x + r[2], 0);
    return [s, n, adEach(s, n)];
}
