/** Old figures from the tool a business used before: places in search, or how often a word is searched, day by day. Read on the device from
 *  one line for each figure, or from one column for each day. Every figure is joined, a repeat, empty, or left out with its reason. When
 *  the days can be read in two ways the person is asked; nothing is guessed. Two tools that disagree are both kept. */
import { asciiDigits } from "./codefield.js";
import { QUERY_REG } from "./query.generated.js";
import { qfNumber, qyLines } from "./queryfile.js";
import { qyFault, qyNorm, qyRound } from "./querywords.js";
const qhDay = (d) => Date.parse(`${d}T00:00:00Z`) / 86_400_000;
export const qyHistAll = (h) => { if (h.all)
    return h.all; let first = h.rows[0].day, last = first; const w = new Set(); for (const r of h.rows) {
    if (r.day < first)
        first = r.day;
    if (r.day > last)
        last = r.day;
    w.add(r.word);
} return { rows: h.rows.length, words: w.size, first, last }; };
export function qyOpenHist(h) {
    const rows = [];
    let words = 0, was = "";
    for (const [word, country, day, p] of h.list) {
        if (word !== was) {
            words++;
            was = word;
        }
        const d = qhDay(day);
        for (let i = 0; i < p.length; i += 2)
            rows.push({ word, country, day: new Date((d + p[i]) * 86_400_000).toISOString().slice(0, 10), value: p[i + 1] });
    }
    return { tool: h.tool, kind: h.kind, rows, ...(words < h.words ? { all: { rows: h.rows, words: h.words, first: h.first, last: h.last } } : {}) };
}
export function qyPackHist(h) {
    const by = new Map();
    for (const r of h.rows) {
        const k = `${r.word}\n${r.country}`;
        (by.get(k) ?? by.set(k, []).get(k)).push(r);
    }
    return { tool: h.tool, kind: h.kind, ...qyHistAll(h), list: [...by.values()].map((l) => { l.sort((a, b) => (a.day < b.day ? -1 : 1)); const d = qhDay(l[0].day); return [l[0].word, l[0].country, l[0].day, l.flatMap((r) => [qhDay(r.day) - d, r.value])]; }) };
}
const QH_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const qhReal = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return y > 1990 && y < 2200 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null; };
/** One day as year, month, day; a month alone is its first day. "ask" when 03/04/2025 could be two days. */
export function qyOldDay(typed, order) {
    const s = asciiDigits(typed).trim();
    let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(s) ?? /^(\d{4})(\d{2})(\d{2})$/.exec(s);
    if (m)
        return qhReal(+m[1], +m[2], +m[3]);
    m = /^(\d{4})[-/.](\d{1,2})$/.exec(s);
    if (m)
        return qhReal(+m[1], +m[2], 1);
    m = /^([a-z]{3})[a-z]*\.? (?:(\d{1,2}),? )?(\d{4})$/i.exec(s);
    if (m)
        return qhReal(+m[3], QH_MONTHS.indexOf(m[1].toLowerCase()) + 1, +(m[2] ?? 1));
    m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?: .*)?$/.exec(s);
    if (!m)
        return null;
    const a = +m[1], b = +m[2], y = +m[3];
    if (a === b || a > 12)
        return qhReal(y, b, a);
    if (b > 12)
        return qhReal(y, a, b);
    return order === null ? "ask" : order === "dmy" ? qhReal(y, b, a) : qhReal(y, a, b);
}
/** A column named after a day, also with the website's name before it. */
const qhHead = (h, o) => qyOldDay(h, o) ?? ((m) => (m ? qyOldDay(m[1], o) : null))(/[^\d](\d{4}[-/.]?\d{2}[-/.]?\d{2})$/.exec(asciiDigits(h).trim()));
const qhEmpty = (s) => /^(|0|-|–|—|n\/?a|null|> ?\d+|not in top.*)$/i.test(s);
const qhPlace = (s) => { const m = /^(\d{1,3})(?:[.,](\d{1,6}))?$/.exec(s); if (!m)
    return null; const x = Number(m[1]) * 10 + (m[2] ? qyRound(Number(m[2].slice(0, 3).padEnd(3, "0")), 100) : 0); return x >= 10 && x <= QUERY_REG.history.place_max * 10 ? x : null; };
export function qyReadHistory(from, kind, order = null) {
    const lines = qyLines(from), head = lines?.[0];
    if (!lines || !head || lines.length < 2)
        return null;
    const rows = lines.slice(1), look = rows.slice(0, 500), col = (i) => look.map((r) => (r.cells[i] ?? "").trim()).filter(Boolean), H = head.cells;
    // an order seen in one day of the file ("25/12/2025") holds for all of its days
    const all = [...H, ...rows.flatMap((r) => r.cells)].map((c) => /^\s*(\d{1,2})[-/.](\d{1,2})[-/.]\d{4}(?: .*)?$/.exec(asciiDigits(c))).filter((m) => m !== null), sure = order ?? (all.some((m) => +m[1] > 12) ? "dmy" : all.some((m) => +m[2] > 12) ? "mdy" : null);
    const days = H.map((h) => qhHead(h, sure)), wide = days.map((d, i) => ({ d, i })).filter((x) => x.d !== null), dayCol = H.findIndex((_, i) => { const c = col(i); return c.length > 0 && c.filter((x) => qyOldDay(x, sure) !== null).length * 2 > c.length; });
    let word = H.findIndex((h) => /^(keyword|query|search term|word|phrase|top quer)/i.test(h.trim())), most = 0;
    if (word < 0)
        H.forEach((_, i) => { if (i === dayCol || days[i] !== null)
            return; const n = new Set(col(i).filter((x) => qfNumber(asciiDigits(x)) === null && qhPlace(asciiDigits(x)) === null && qyFault(x) === null)).size; if (n > most) {
            most = n;
            word = i;
        } });
    const land = H.findIndex((h, i) => i !== word && /country|region|location|database/i.test(h) && col(i).every((x) => /^[a-z]{2}$/i.test(x)));
    if (word < 0)
        return null;
    let value = -1;
    if (!wide.length) {
        if (dayCol < 0)
            return null;
        const named = kind === "place" ? /position|rank|place/i : /search|volume|demand/i, ok = (i) => i !== word && i !== dayCol && i !== land && col(i).some((x) => (kind === "place" ? qhPlace(asciiDigits(x)) : qfNumber(asciiDigits(x))) !== null);
        value = H.findIndex((h, i) => named.test(h) && ok(i));
        if (value < 0)
            value = H.findIndex((_, i) => ok(i));
        if (value < 0)
            return null;
    }
    const M = new Map(), R = { ask: false, rows: [], repeats: 0, empty: 0, out: [], first: null, last: null };
    let room = QUERY_REG.history.rows_max;
    for (const r of rows) {
        const w = r.cells[word] ?? "", f = qyFault(w), country = land < 0 ? "" : (r.cells[land] ?? "").trim().toUpperCase();
        if (f) {
            R.out.push({ at: r.at, why: f });
            continue;
        }
        for (const { d, v } of wide.length ? wide.map((x) => ({ d: x.d, v: r.cells[x.i] ?? "" })) : [{ d: qyOldDay(r.cells[dayCol] ?? "", sure), v: r.cells[value] ?? "" }]) {
            const s = asciiDigits(v).trim();
            if (kind === "place" ? qhEmpty(s) : s === "" || s === "-") {
                R.empty++;
                continue;
            }
            if (d === "ask") {
                R.ask = true;
                continue;
            }
            if (d === null) {
                R.out.push({ at: r.at, why: "day" });
                continue;
            }
            const n = kind === "place" ? qhPlace(s) : qfNumber(s);
            if (n === null) {
                R.out.push({ at: r.at, why: "number" });
                continue;
            }
            if (room <= 0) {
                R.out.push({ at: r.at, why: "no_room" });
                continue;
            }
            const k = `${qyNorm(w)}\n${country}\n${d}`, old = M.get(k);
            if (old !== undefined) {
                if (old === n)
                    R.repeats++;
                else
                    R.out.push({ at: r.at, why: "two" });
                continue;
            }
            M.set(k, n);
            R.rows.push({ word: qyNorm(w), country, day: d, value: n });
            room--;
        }
    }
    if (R.ask)
        return { ...R, rows: [], repeats: 0, empty: 0, out: [] };
    const l = R.rows.map((x) => x.day).sort();
    R.first = l[0] ?? null;
    R.last = l[l.length - 1] ?? null;
    return R;
}
/** One word's way through the years, each tool on its own line, with the number of days on which two tools disagree. */
export function qyTrails(l, word, kind) {
    const w = qyNorm(word), by = new Map(), at = new Map();
    for (const h of l)
        if (h.kind === kind)
            for (const r of h.rows)
                if (r.word === w) {
                    const k = `${h.tool}\n${r.country}`, d = `${r.country}\n${r.day}`;
                    (by.get(k) ?? by.set(k, []).get(k)).push({ day: r.day, value: r.value });
                    (at.get(d) ?? at.set(d, new Set()).get(d)).add(r.value);
                }
    return { clashes: [...at.values()].filter((s) => s.size > 1).length, trails: [...by].map(([k, p]) => { const [tool, country] = k.split("\n"), points = p.sort((a, b) => (a.day < b.day ? -1 : 1)), v = points.map((x) => x.value); return { tool, country, points, first: points[0], last: points[points.length - 1], best: kind === "place" ? Math.min(...v) : Math.max(...v) }; }).sort((a, b) => (a.tool + a.country < b.tool + b.country ? -1 : 1)) };
}
