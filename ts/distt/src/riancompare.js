/** LynkRian: compare two documents, the port of core/rian_compare.py (cases: contract/vectors/rian-compare.v1.json, python3
 *  tools/rian_compare_vectors.py). Every difference is found exactly, with no model and on the person's own device; only spacing is not
 *  compared. No DOM. */
import { riNumbersIn, riOwnDecimal } from "./rian.js";
const RQ_ENDS = ".!?\u061f\u0964\u06d4\u1362", RQ_UNSPACED_ENDS = "\u3002\uff01\uff1f", RQ_SPACES = " \t\r\u00a0\u202f\u3000", RQ_MARKS = ".,;:!?()[]\"\u201c\u201d\u00ab\u00bb\u060c\u061b\u061f\u06d4\u0964\u1361\u1362\u1363";
const RQ_UNSPACED = [[0x0e00, 0x0eff], [0x1000, 0x109f], [0x1780, 0x17ff], [0x3001, 0x30ff], [0x3400, 0x9fff], [0xff01, 0xff5e]], RQ_UNITS_MAX = 20000, RQ_WORK_MAX = 4_000_000;
/** The sentences and lines of a text, each with single spaces. */
export function rqUnits(text) {
    const out = [];
    let cur = "", last = "";
    const end = () => { const u = last === " " ? cur.slice(0, -1) : cur; if (u)
        out.push(u); cur = ""; last = ""; };
    for (const c of text.replace(/\r\n?/g, "\n")) {
        if (c === "\n")
            end();
        else if (RQ_SPACES.includes(c)) {
            if (last && RQ_ENDS.includes(last))
                end();
            else if (last && last !== " ") {
                cur += " ";
                last = " ";
            }
        }
        else {
            cur += c;
            last = c;
            if (RQ_UNSPACED_ENDS.includes(c))
                end();
        }
    }
    end();
    return out;
}
/** The words and marks of a sentence, in order, each with whether a space stands before it. */
export function rqWords(unit) {
    const out = [], chars = Array.from(unit);
    let space = false, fresh = true;
    chars.forEach((c, i) => {
        if (c === " ") {
            space = true;
            fresh = true;
            return;
        }
        const cp = c.codePointAt(0);
        let alone = RQ_UNSPACED.some(([a, b]) => cp >= a && cp <= b);
        if (RQ_MARKS.includes(c)) {
            const p = chars[i - 1] ?? " ", n = chars[i + 1] ?? " ";
            alone ||= p === " " || n === " " || RQ_MARKS.includes(p) || RQ_MARKS.includes(n);
        }
        if (alone || fresh)
            out.push([c, space]);
        else
            out[out.length - 1][0] += c;
        space = false;
        fresh = alone;
    });
    return out;
}
/** The pairs of places that stay the same, as many as possible; null when that is too much work. */
function rqLcs(a, b) {
    const n = a.length, m = b.length, w = m + 1;
    if (n * m > RQ_WORK_MAX)
        return null;
    const t = new Int32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--)
        for (let j = m - 1; j >= 0; j--)
            t[i * w + j] = a[i] === b[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
    const out = [];
    let i = 0, j = 0;
    while (i < n && j < m) {
        if (a[i] === b[j])
            out.push([i++, j++]);
        else if (t[(i + 1) * w + j] >= t[i * w + j + 1])
            i++;
        else
            j++;
    }
    return out;
}
/** The sentences that stay in place: first those standing once in each document, in the longest common order, then the best between them. */
function rqSame(a, b) {
    const tally = (u) => { const m = new Map(); for (const x of u)
        m.set(x, (m.get(x) ?? 0) + 1); return m; }, ca = tally(a), cb = tally(b), at = new Map(b.map((u, j) => [u, j]));
    const once = a.flatMap((u, i) => (ca.get(u) === 1 && cb.get(u) === 1 ? [[i, at.get(u)]] : [])), ends = [], last = [], back = [];
    once.forEach(([, j], k) => { let lo = 0, hi = ends.length; while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (ends[mid] < j)
            lo = mid + 1;
        else
            hi = mid;
    } ends[lo] = j; last[lo] = k; back.push(lo ? last[lo - 1] : -1); });
    const chain = [];
    for (let k = last.length ? last[last.length - 1] : -1; k >= 0; k = back[k])
        chain.push(once[k]);
    const out = [];
    let i = 0, j = 0;
    for (const [x, y] of [...chain.reverse(), [a.length, b.length]]) {
        const part = rqLcs(a.slice(i, x), b.slice(j, y));
        if (!part)
            return null;
        for (const [p, q] of part)
            out.push([i + p, j + q]);
        if (x < a.length)
            out.push([x, y]);
        i = x + 1;
        j = y + 1;
    }
    return out;
}
/** The words of a changed sentence: 0 in both, -1 only before, 1 only after. */
function rqParts(was, now) {
    const a = rqWords(was), b = rqWords(now), pairs = rqLcs(a.map((w) => w[0]), b.map((w) => w[0])) ?? [], parts = [];
    let i = 0, j = 0;
    const add = (kind, ws) => { for (const [w, s] of ws) {
        const l = parts[parts.length - 1];
        if (l?.[0] === kind)
            l[1] += (s ? " " : "") + w;
        else
            parts.push([kind, w]);
    } };
    for (const [x, y] of [...pairs, [a.length, b.length]]) {
        add(-1, a.slice(i, x));
        add(1, b.slice(j, y));
        if (x < a.length)
            add(0, a.slice(x, x + 1));
        i = x + 1;
        j = y + 1;
    }
    return { parts, kept: pairs.length, all: a.length + b.length };
}
/** Every difference between two texts: changed (was, now, parts), removed (was), added (now) or moved (was). a and b count sentences from 0. */
export function rqCompare(first, second) {
    const a = rqUnits(first), b = rqUnits(second);
    if (Math.max(a.length, b.length) > RQ_UNITS_MAX)
        return { ok: false, why: "too_long" };
    const same = rqSame(a, b);
    if (!same)
        return { ok: false, why: "too_long" };
    const da = riOwnDecimal([first]), db = riOwnDecimal([second]), figures = (t, d) => riNumbersIn(t, d).map((v) => `${v.n}/${v.d}`).sort().join(), inA = new Set(same.map((p) => p[0])), inB = new Set(same.map((p) => p[1]));
    const left = new Set(a.map((_, i) => i).filter((i) => !inA.has(i))), moved = new Map(), spare = new Map();
    for (const i of left)
        spare.set(a[i], [...(spare.get(a[i]) ?? []), i]);
    b.forEach((u, j) => { if (!inB.has(j) && spare.get(u)?.length)
        moved.set(j, spare.get(u).shift()); });
    for (const i of moved.values())
        left.delete(i);
    const rows = [], added = (n) => void rows.push({ kind: "added", b: n, now: b[n], figure: !!figures(b[n], db) });
    let i = 0, j = 0;
    for (const [x, y] of [...same, [a.length, b.length]]) {
        const news = [];
        for (let k = j; k < y; k++)
            news.push(k);
        const fresh = news.filter((k) => !moved.has(k));
        let at = 0;
        for (let o = i; o < x; o++) {
            if (!left.has(o))
                continue;
            let best = 0, n = -1, parts = [];
            for (let k = at; k < fresh.length; k++) {
                const p = rqParts(a[o], b[fresh[k]]), like = Math.floor((p.kept * 1000) / p.all);
                if (4 * p.kept >= p.all && like > best) {
                    best = like;
                    n = k;
                    parts = p.parts;
                }
            }
            if (n < 0) {
                rows.push({ kind: "removed", a: o, was: a[o], figure: !!figures(a[o], da) });
                continue;
            }
            while (at < n)
                added(fresh[at++]);
            at = n + 1;
            const now = b[fresh[n]];
            rows.push({ kind: "changed", a: o, b: fresh[n], was: a[o], now, parts, figure: figures(a[o], da) !== figures(now, db) });
        }
        for (const k of fresh.slice(at))
            added(k);
        for (const k of news)
            if (moved.has(k))
                rows.push({ kind: "moved", a: moved.get(k), b: k, was: b[k], figure: false });
        i = x + 1;
        j = y + 1;
    }
    return { ok: true, same: !rows.length, rows };
}
