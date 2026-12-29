const BR_L = [[3, 2, 1, 1], [2, 2, 2, 1], [2, 1, 2, 2], [1, 4, 1, 1], [1, 1, 3, 2], [1, 2, 3, 1], [1, 1, 1, 4], [1, 3, 1, 2], [1, 2, 1, 3], [3, 1, 1, 2]];
const BR_FIRST = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
/** The check digit of a product number of any length: threes and ones from the right. */
export const barCheck = (n) => /^\d+$/.test(n) && [...n].reverse().reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0) % 10 === 0;
/** One digit from four bar widths: which digit and whether it is of the L (or R) or the G kind; null when no digit is close. */
function barDigit(r, at, unit) {
    const w = [0, 1, 2, 3].map((i) => r[at + i] ?? 0), all = w.reduce((a, b) => a + b, 0);
    if (Math.abs(all / 7 - unit) > unit * 0.35)
        return null;
    let best = 0.48 * 7, out = null, second = Infinity;
    for (let d = 0; d < 10; d++)
        for (const g of [false, true]) {
            const off = [0, 1, 2, 3].reduce((n, i) => n + Math.abs((w[i] * 7) / all - BR_L[d][g ? 3 - i : i]), 0);
            if (off < best) {
                second = best;
                best = off;
                out = { d: String(d), g };
            }
            else if (off < second)
                second = off;
        }
    return out && best < 1.6 && second - best > 0.2 ? out : null;
}
/** The number on one line of light and dark widths starting with a dark one, or null. */
function barLine(r) {
    const even = (at, n, unit) => { for (let i = 0; i < n; i++)
        if (Math.abs((r[at + i] ?? 0) - unit) > unit * 0.6 + 0.6)
            return false; return true; };
    for (let s = 0; s + 42 < r.length; s += 2) {
        const guard = (r[s] + r[s + 1] + r[s + 2]) / 3;
        if (!even(s, 3, guard))
            continue;
        for (const half of [6, 4]) {
            const end = s + 3 + half * 4 + 5 + half * 4 + 3;
            if (end > r.length)
                continue;
            let total = 0;
            for (let i = s; i < end; i++)
                total += r[i];
            const unit = total / (half * 14 + 11);
            if (Math.abs(unit - guard) > unit * 0.5 || !even(s + 3 + half * 4, 5, unit) || !even(end - 3, 3, unit))
                continue;
            const left = [], right = [];
            for (let k = 0; k < half; k++) {
                const a = barDigit(r, s + 3 + k * 4, unit), b = barDigit(r, s + 8 + half * 4 + k * 4, unit);
                if (!a || !b || b.g)
                    break;
                left.push(a);
                right.push(b);
            }
            if (right.length < half)
                continue;
            const kinds = left.map((x) => (x.g ? "G" : "L")).join(""), first = half === 6 ? BR_FIRST.indexOf(kinds) : kinds === "LLLL" ? 0 : -1;
            if (first < 0)
                continue;
            const n = `${half === 6 ? first : ""}${left.map((x) => x.d).join("")}${right.map((x) => x.d).join("")}`;
            if (barCheck(n))
                return n;
        }
    }
    return null;
}
/** Widths of dark and light along one line, starting with the first dark one: each point is weighed against the light around it. */
function barRuns(g) {
    const n = g.length, reach = Math.max(6, Math.round(n / 24));
    const under = (i) => { let a = Infinity, b = -Infinity; for (let k = Math.max(0, i - reach); k <= Math.min(n - 1, i + reach); k++) {
        a = Math.min(a, g[k]);
        b = Math.max(b, g[k]);
    } return g[i] - (a + b) / 2; };
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++) {
        lo = Math.min(lo, g[i]);
        hi = Math.max(hi, g[i]);
    }
    if (hi - lo < 40)
        return [];
    const out = [];
    let dark = false, start = 0, was = under(0);
    for (let i = 1; i < n; i++) {
        const v = under(i), now = v < 0;
        if (now === dark || Math.abs(v - was) < 1e-9) {
            was = v;
            continue;
        }
        const edge = i - 1 + was / (was - v);
        if (dark || out.length)
            out.push(edge - start);
        start = edge;
        dark = now;
        was = v; // the edge is placed between two points
    }
    return out;
}
/** The product number in a picture, or null when none can be read surely. */
export function readBar(p) {
    const { width: w, height: h, data: d } = p, grey = (x, y) => { const i = (y * w + x) * 4; return (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000; }, seen = new Map();
    for (const down of [false, true]) {
        const long = down ? h : w, across = down ? w : h, lines = Math.min(48, across);
        for (let k = 0; k < lines; k++)
            for (const lean of [0, 0.18, -0.18]) {
                const at = ((k + 0.5) * across) / lines, line = new Float64Array(long);
                for (let i = 0; i < long; i++) {
                    const c = Math.round(at + (i - long / 2) * lean);
                    if (c < 0 || c >= across) {
                        line[i] = 255;
                        continue;
                    }
                    let v = 0, n = 0;
                    for (let q = -1; q <= 1; q++) {
                        const e = c + q;
                        if (e >= 0 && e < across) {
                            v += down ? grey(e, i) : grey(i, e);
                            n++;
                        }
                    }
                    line[i] = v / n;
                }
                for (const l of [line, line.slice().reverse()]) {
                    const n = barLine(barRuns(l));
                    if (n) {
                        const c = (seen.get(n) ?? 0) + 1;
                        seen.set(n, c);
                        if (c >= 3)
                            return n;
                    }
                }
            }
    }
    return null;
}
