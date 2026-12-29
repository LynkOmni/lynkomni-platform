/** Lists of links a business brings in from its own accounts and tools (Google Search Console and others), read on the device. Its own list
 *  shows who links to it, what was lost since the list before, and which gone pages others still point to; rivals' lists show who links to
 *  them and not to it. Every row is used or left out with its reason. */
import { QUERY_REG } from "./query.generated.js";
import { qyLinkGap, qyRescue } from "./querylinks.js";
import { qyAddress, qyHost, qySite } from "./queryweb.js";
import { qyNorm } from "./querywords.js";
import { splitCsv } from "./statements.js";
const qoAddress = (s) => { const x = s.trim(); if (!x || /\s|@/.test(x) || !/^(https?:\/\/)?[^/.]+\.[^/]+/i.test(x))
    return null; const a = qyAddress(/^https?:/i.test(x) ? x : ["https", x].join("://")); return a && /\.[^.\d][^.]*$/.test(qyHost(a)) ? a : null; };
/** The rows of a links list. `own` is the website the links go to when it is the business's own list, null for a rival's. */
export function qyReadLinks(from, own) {
    let rows;
    if (typeof from === "string") {
        const l = from.replace(/\r\n?/g, "\n").split("\n").filter((x) => x.trim()), sep = ["\t", ";", ","].find((c) => l.some((x) => x.includes(c)));
        rows = !sep ? l.map((x) => [x]) : sep === "," ? splitCsv(l.join("\n")) : l.map((x) => x.split(sep).map((c) => c.replace(/^"|"$/g, "")));
    }
    else
        rows = from;
    const seen = new Set(), links = [];
    let out = 0, n = 0, begun = false;
    for (const r of rows) {
        const a = r.map(qoAddress).filter((x) => x !== null), src = own === null ? a[0] : a.find((x) => qySite(x) !== own), to = own === null ? null : a.find((x) => qySite(x) === own) ?? null;
        if (!a.length && !begun)
            continue; // titles above the table
        begun = true;
        n++;
        const k = `${src}\n${to}`;
        if (!src || seen.has(k) || links.length >= QUERY_REG.links.list_max) {
            out++;
            continue;
        }
        seen.add(k);
        links.push({ from: src, to });
    }
    return { links, out, rows: n };
}
/** One website once, with how many of its pages link. */
export function qyLinkingSites(l) { const by = new Map(); for (const x of l)
    by.set(qySite(x.from), (by.get(qySite(x.from)) ?? 0) + 1); return [...by].map(([site, links]) => ({ site, links })).sort((a, b) => b.links - a.links || (a.site < b.site ? -1 : 1)); }
/** Websites of the list before that are in the new one no more. */
export function qyLostSites(l) { if (!l.before)
    return []; const now = new Set(l.links.map((x) => qySite(x.from))); return [...new Set(l.before.map((x) => qySite(x.from)))].filter((s) => !now.has(s)).sort(); }
/** Gone pages that others still link to, each with one step to a page that works. */
export const qyLinkRescue = (l, gone, live, visits) => { const by = new Map(); for (const x of l.links)
    if (x.to && gone.has(x.to))
        (by.get(x.to) ?? by.set(x.to, new Set()).get(x.to)).add(qySite(x.from)); return qyRescue([...by].map(([address, s]) => ({ address, linking: s.size, visits: visits(address) })), live); };
/** Needs at least two rivals' lists; with more, a website must link to as many as the register asks. */
export function qyListGap(mine, rivals) { if (!mine || rivals.size < 2)
    return null; const least = Math.min(rivals.size, QUERY_REG.links.gap_rivals); return { least, sites: qyLinkGap(new Set(mine.links.map((x) => qySite(x.from))), Object.fromEntries([...rivals].map(([n, l]) => [n, new Set(l.links.map((x) => qySite(x.from)))])), least) }; }
/** LynkQuery's own view of who would win a search, from pages it has read: the words in the title, in the headings, and how popular the
 *  website is. One best page for each website. It is a view with its reasons, never a search engine's order. */
export function qyWouldWin(word, pages) {
    const w = [...new Set(qyNorm(word).split(" ").filter(Boolean))], best = new Map();
    if (!w.length)
        return [];
    for (const p of pages) {
        const has = (s) => { const t = ` ${qyNorm(s).replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")} `; return w.filter((x) => (/[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff]/.test(x) ? t.includes(x) : t.includes(` ${x} `))).length; };
        const title = has(p.title), heads = has(p.heads.join(" "));
        if (!title && !heads)
            continue;
        const pop = p.band === null ? 0 : Math.max(0, 30 - 5 * QUERY_REG.visits.bands.findIndex((b) => b === p.band)), points = Math.round((title * 50) / w.length) + Math.round((heads * 20) / w.length) + pop, why = [...(title === w.length ? ["title"] : []), ...(heads === w.length ? ["heads"] : []), ...(pop >= 20 ? ["band"] : [])], old = best.get(p.site);
        if (!old || points > old.points)
            best.set(p.site, { site: p.site, address: p.address, points, why });
    }
    return [...best.values()].sort((a, b) => b.points - a.points || (a.site < b.site ? -1 : 1));
}
