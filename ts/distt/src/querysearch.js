/** The free search box a customer puts on their own website (LynkQuery, improvement 14): it finds that website's pages, in any alphabet,
 *  forgives one wrong letter in a longer word, and runs on the visitor's own device from a small list of pages, so what somebody types
 *  is not sent to find an answer. Rules: catalog/query.v1.json search_box, through ts/src/queryembed.generated.ts. */
import { QUERY_EMBED } from "./queryembed.generated.js";
const QX = QUERY_EMBED.box;
const QX_JOINED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
/** One form of the letters: small, without accents, whatever the alphabet; vowel signs that carry the word stay. */
export const qxPlain = (s) => s.normalize("NFKD").replace(/[\u0300-\u036f\u064b-\u0652\u0591-\u05c7]/g, "").normalize("NFC").toLowerCase();
/** Words; a script without spaces is read in pairs of letters. */
export function qxWords(s) {
    const out = [];
    for (const w of qxPlain(s).match(/[\p{L}\p{N}\p{M}]+/gu) ?? []) {
        if (!QX_JOINED.test(w)) {
            out.push(w);
            continue;
        }
        const c = [...w];
        if (c.length === 1)
            out.push(w);
        for (let i = 0; i + 1 < c.length; i++)
            out.push(c[i] + c[i + 1]);
    }
    return out;
}
/** One letter more, less, other or swapped. */
export function qxNear(a, b) {
    if (Math.abs(a.length - b.length) > 1)
        return false;
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i])
        i++;
    const x = a.slice(i), y = b.slice(i);
    return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x.length > 1 && x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
export class QxIndex {
    by = new Map();
    pages;
    constructor(pages) {
        this.pages = pages.filter((p) => /^https?:\/\//i.test(p.address)).slice(0, QX.pages).map((p) => ({ ...p, text: p.text.slice(0, QX.text_max) }));
        this.pages.forEach((p, i) => { for (const [s, worth] of [[p.title, QX.title_worth], [p.heads, QX.head_worth], [p.text, QX.text_worth]]) {
            const seen = new Map();
            for (const w of qxWords(s))
                seen.set(w, (seen.get(w) ?? 0) + 1);
            for (const [w, n] of seen) {
                const m = this.by.get(w) ?? this.by.set(w, new Map()).get(w);
                m.set(i, (m.get(i) ?? 0) + worth * Math.min(3, n));
            }
        } });
    }
    find(typed) {
        const words = [...new Set(qxWords(typed.slice(0, 200)))].slice(0, QUERY_EMBED.words.max_words * 4);
        if (!words.length)
            return [];
        const score = new Map(), has = new Map();
        for (const w of words) {
            const best = new Map(), take = (k, pct) => { for (const [i, n] of this.by.get(k) ?? [])
                best.set(i, Math.max(best.get(i) ?? 0, Math.round((n * pct * (100 + Math.round((100 * this.pages.length) / (this.by.get(k).size + 1)))) / 100))); };
            take(w, 100);
            if (w.length >= 3)
                for (const k of this.by.keys())
                    if (k !== w && k.startsWith(w))
                        take(k, 70);
            if (!best.size && w.length >= QX.typo_letters)
                for (const k of this.by.keys())
                    if (k.length >= QX.typo_letters - 1 && qxNear(w, k))
                        take(k, QX.near_pct);
            for (const [i, n] of best) {
                score.set(i, (score.get(i) ?? 0) + n);
                has.set(i, (has.get(i) ?? 0) + 1);
            }
        }
        const most = Math.max(0, ...has.values());
        return [...score].filter(([i]) => has.get(i) === most).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, QX.results).map(([i]) => { const p = this.pages[i]; return { address: p.address, title: p.title, piece: qxPiece(p.text, words) }; });
    }
}
/** The part of a page around the first word found. */
export function qxPiece(text, words, size = 140) {
    const plain = qxPlain(text), at = words.map((w) => plain.indexOf(w)).filter((i) => i >= 0), i = at.length ? Math.max(0, Math.min(...at) - 30) : 0;
    let a = i;
    if (a > 0) {
        const s = text.indexOf(" ", a);
        if (s >= 0 && s < a + 20)
            a = s + 1;
    }
    let b = Math.min(text.length, a + size);
    if (b < text.length) {
        const s = text.lastIndexOf(" ", b);
        if (s > a + size / 2)
            b = s;
    }
    return `${a > 0 ? "… " : ""}${text.slice(a, b).trim()}${b < text.length ? " …" : ""}`;
}
