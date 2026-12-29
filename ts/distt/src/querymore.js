/** More of LynkQuery that works on figures already on the device: words in a business's own reviews, the calendar of its words, what rivals
 *  write about, what a link is worth in plain words, a page of true facts, ads that teach the next forecast, and clicks paid for nothing. */
import { QUERY_REG } from "./query.generated.js";
import { qyError, qyNorm, qyRound, qySeason } from "./querywords.js";
import { qhPlain } from "./queryhard.js";
/** What several reviews say: words the business follows, its good and bad words, and phrases of two or three words. A review counts once for
 *  a theme. Null under the smallest group. What looks like a person's contact is never a theme. */
export function qyThemes(reviews, own, good, bad) {
    const l = reviews.map((r) => ` ${qhPlain(r).trim()} `).filter((r) => r.trim()), R = QUERY_REG.more;
    if (l.length < QUERY_REG.privacy.min_group)
        return null;
    const has = (r, w) => { const p = qhPlain(w).trim(); return p !== "" && r.includes(/[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3005-\u30ff\u3400-\u9fff]/.test(p) ? p : ` ${p} `); }, by = new Map(), add = (w, i) => { (by.get(w) ?? by.set(w, new Set()).get(w)).add(i); };
    l.forEach((r, i) => { for (const w of [...own, ...good, ...bad])
        if (has(r, w))
            add(qhPlain(w).trim(), i); const t = r.trim().split(" "); for (let n = 2; n <= 3; n++)
        for (let j = 0; j + n <= t.length; j++) {
            const p = t.slice(j, j + n);
            if (p.every((x) => [...x].length > 1 && !/\d{4}/.test(x)))
                add(p.join(" "), i);
        } });
    const named = new Set([...own, ...good, ...bad].map((w) => qhPlain(w).trim())), some = (s, words) => [...s].filter((i) => words.some((w) => has(l[i], w))).length;
    const rows = [...by].filter(([w, s]) => s.size >= (named.has(w) ? 1 : R.theme_least)), out = rows.filter(([w, s]) => named.has(w) || !rows.some(([x, y]) => x !== w && ` ${x} `.includes(` ${w} `) && y.size === s.size));
    return out.map(([word, s]) => ({ word, reviews: s.size, good: some(s, good), bad: some(s, bad) })).sort((a, b) => b.reviews - a.reviews || (a.word < b.word ? -1 : 1)).slice(0, R.themes_most);
}
/** Every word with a season, the one to prepare soonest first. One tool and one country by itself, never mixed. */
export function qyCalendar(l, words, month) {
    const want = new Set(words.map(qyNorm)), by = new Map();
    for (const h of l)
        if (h.kind === "searches")
            for (const r of h.rows)
                if (want.has(r.word)) {
                    const k = `${r.word}\n${h.tool}\n${r.country}`;
                    (by.get(k) ?? by.set(k, new Map()).get(k)).set(r.day.slice(0, 7), r.value);
                }
    const out = new Map();
    for (const [k, m] of by) {
        const word = k.split("\n")[0];
        if (out.has(word))
            continue;
        const s = qySeason([...m].map(([x, n]) => ({ month: x, n })));
        if (s.state === "season")
            out.set(word, { word, peaks: s.peaks, prepare: s.prepare, wait: Math.min(...s.prepare.map((p) => (p - month + 12) % 12)) });
    }
    return [...out.values()].sort((a, b) => a.wait - b.wait || (a.word < b.word ? -1 : 1));
}
/** How each website covers each word, only from pages that were read: in a title or heading of a full page, only in passing, or not at all. */
export function qyTopicMap(words, sites) {
    const S = sites.map((s) => ({ name: s.name, pages: s.pages.map((p) => ({ n: p.words, t: [p.title, ...p.heads].map((x) => ` ${qhPlain(x).trim()} `) })) }));
    return words.map((word) => { const w = qhPlain(word).trim().split(" "); return { word, cover: S.map((s) => { if (!s.pages.length)
            return { name: s.name, how: "no_data" }; const hit = s.pages.filter((p) => p.t.some((x) => w.every((y) => x.includes(` ${y} `)))); return { name: s.name, how: hit.some((p) => p.n >= QUERY_REG.more.full_page_words) ? "well" : hit.length ? "thin" : "none" }; }) }; });
}
/** On the free list of popular websites a smaller step is better. Null when it is about the same or not on the list. */
export const qyBandMove = (b) => (!b || b.band === b.before ? null : b.band === null ? "down" : b.before === null ? "new" : b.band < b.before ? "up" : "down");
/** What a linking website is worth, from what is really known. Harm is never said here: that needs several signs and a person. */
export const qyLinkWords = (x) => (!x.counts ? "nothing" : x.popular || x.topic ? "helps" : "little");
/** A page with the business's own true facts, ready to put on its website. Every text is made safe for a page. */
export function qyFactsPage(name, address, lang, facts) {
    const e = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"), data = JSON.stringify({ "@context": "https://schema.org", "@type": "Organization", name, url: address }).replace(/</g, "\\u003c");
    return `<!doctype html>\n<html lang="${e(lang)}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${e(name)}</title>\n<${"script"} type="application/ld+json">${data}</${"script"}>\n</head>\n<body>\n<main>\n<h1>${e(name)}</h1>\n<dl>\n${facts.map((f) => `<dt>${e(f.name)}</dt>\n<dd>${e(f.value)}</dd>`).join("\n")}\n</dl>\n</main>\n</body>\n</html>\n`;
}
/** What finished ads really did. Null until enough clicks are known. Money is whole minor units. */
export function qyLearn(l, budget) {
    const clicks = l.reduce((n, x) => n + x.clicks, 0), cost = l.reduce((n, x) => n + x.cost, 0), orders = l.reduce((n, x) => n + x.orders, 0);
    if (clicks < QUERY_REG.more.learn_clicks)
        return null;
    const e = qyError(l.filter((x) => x.expected !== null).map((x) => ({ said: x.expected, real: x.clicks }))), got = budget === null || !cost ? null : Math.floor((budget * clicks) / cost);
    return { price: qyRound(cost, clicks), buyers_bp: qyRound(orders * 10_000, clicks), next: got === null ? null : { clicks: got, orders: Math.floor((got * orders) / clicks) }, error_bp: e && e.n >= QUERY_REG.more.learn_least ? e.middle_bp : null };
}
/** Words where the own page already stands first and a click would still be paid for. Places are in tenths. */
export const qyFree = (l) => l.filter((x) => x.now > 0 && x.now <= QUERY_REG.more.first_x10 && x.price > 0).sort((a, b) => b.price - a.price);
