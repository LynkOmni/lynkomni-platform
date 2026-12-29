/** LynkQuery's links (improvements 32 to 37; tasks QRY-15 to QRY-20): who links to a website, what was lost and why, harmful links,
 *  the gap with rivals, broken pages others still link to, asking for a link, and links inside a website. A rejection file and a letter
 *  are only ever drafts: a person decides and a person sends. No link is ever bought. */
import { QUERY_REG } from "./query.generated.js";
import { QySeen, qyHost, qySite } from "./queryweb.js";
const QY_LINKS = QUERY_REG.links;
export class QyLinkIndex {
    seen = new QySeen();
    sites = new Map();
    links = 0;
    repeats = 0;
    /** One link once. A hundred links from one website are still one linking website. */
    add(from, to, day, follow = true) {
        if (!this.seen.add(`${from}\n${to}`)) {
            this.repeats++;
            return false;
        }
        const s = qySite(from), x = this.sites.get(s) ?? { links: 0, first: day, last: day, follow: 0, pages: new Map() };
        x.links++;
        if (follow)
            x.follow++;
        if (day < x.first)
            x.first = day;
        if (day > x.last)
            x.last = day;
        x.pages.set(to, (x.pages.get(to) ?? 0) + 1);
        this.sites.set(s, x);
        this.links++;
        return true;
    }
    get linking() { return this.sites.size; }
    get adds_up() { let n = 0; for (const x of this.sites.values())
        n += x.links; return n === this.links; }
    top(n) { return [...this.sites].map(([site, x]) => ({ site, links: x.links, first: x.first, last: x.last, follow: x.follow })).sort((a, b) => b.links - a.links || (a.site < b.site ? -1 : 1)).slice(0, n); }
    all() { return new Set(this.sites.keys()); }
    /** How many different websites link to one page. */
    to(page) { let n = 0; for (const x of this.sites.values())
        if (x.pages.has(page))
            n++; return n; }
}
export function qyLost(old) {
    const by = { removed: 0, page_gone: 0, redirected: 0, not_checked: 0, website_gone: 0 }, lost = [];
    let still = 0;
    for (const l of old) {
        const a = l.again;
        if (a && a.status > 0 && a.status < 400 && a.links_to.includes(l.to)) {
            still++;
            continue;
        }
        const why = !a ? "not_checked" : a.status === 0 ? "website_gone" : a.status >= 400 ? "page_gone" : a.hops > 0 ? "redirected" : "removed";
        by[why]++;
        lost.push({ from: l.from, to: l.to, why });
    }
    return { lost, still, by };
}
/** Websites that link to enough rivals and not to you. */
export function qyLinkGap(mine, rivals, least = QY_LINKS.gap_rivals) {
    const by = new Map(), own = new Set([...Object.keys(rivals)]);
    for (const [r, l] of Object.entries(rivals))
        for (const s of l)
            if (!mine.has(s) && !own.has(s))
                (by.get(s) ?? by.set(s, new Set()).get(s)).add(r);
    return [...by].filter(([, r]) => r.size >= least).map(([site, r]) => ({ site, rivals: [...r].sort() })).sort((a, b) => b.rivals.length - a.rivals.length || (a.site < b.site ? -1 : 1));
}
const qyDayNo = (d) => Math.floor(Date.parse(`${d}T00:00:00Z`) / 86_400_000);
/** Many harmful links in a few days. The file names whole websites, and only those whose every link is harmful. */
export function qyAttack(links) {
    const bad = (l) => new Set(l.signs).size >= QY_LINKS.bad_signs, per = new Map();
    for (const l of links) {
        const d = qyDayNo(l.day), x = per.get(d) ?? [0, 0];
        x[0]++;
        if (bad(l))
            x[1]++;
        per.set(d, x);
    }
    let top = null;
    for (const d of per.keys()) {
        let a = 0, b = 0;
        for (let i = 0; i < QY_LINKS.attack_days; i++) {
            const x = per.get(d + i);
            if (x) {
                a += x[0];
                b += x[1];
            }
        }
        if (!top || b > top.bad || (b === top.bad && d > top.d))
            top = { d, all: a, bad: b };
    }
    if (!top || top.bad < QY_LINKS.attack_min || top.bad * 100 < top.all * QY_LINKS.attack_share_pct)
        return { attack: false, bad: top?.bad ?? 0, all: top?.all ?? 0, draft: null };
    const good = new Set(), harm = new Set();
    for (const l of links)
        (bad(l) ? harm : good).add(qySite(l.from));
    const sites = [...harm].filter((s) => !good.has(s)).sort(), day = (n) => new Date(n * 86_400_000).toISOString().slice(0, 10);
    return { attack: true, from: day(top.d), to: day(top.d + QY_LINKS.attack_days - 1), bad: top.bad, all: top.all, draft: { state: "draft", text: sites.map((s) => `domain:${s}`).join("\n") + "\n", sites, left_out: [...harm].filter((s) => good.has(s)).sort() } };
}
/** How good a linking website is, in words with its reasons. */
export function qyLinkWorth(x) {
    if (new Set(x.signs).size >= QY_LINKS.bad_signs)
        return { worth: "harmful", why: [...x.signs] };
    const why = [x.linking >= 50 ? "many_link_to_it" : x.linking >= 5 ? "some_link_to_it" : "few_link_to_it", x.on_topic ? "same_topic" : "other_topic", x.follow ? "counts" : "does_not_count", x.open ? "found_by_search" : "hidden_from_search"];
    const n = (x.linking >= 50 ? 2 : x.linking >= 5 ? 1 : 0) + (x.on_topic ? 1 : 0) + (x.follow ? 1 : 0) + (x.open ? 0 : -2);
    return { worth: n >= 4 ? "strong" : n >= 2 ? "fair" : "weak", why };
}
const qyBits = (a) => { let p = a; try {
    p = decodeURIComponent(new URL(a).pathname);
}
catch { /* an address we cannot read has no words */ } return p.toLowerCase().replace(/\.[a-z]{2,5}$/, "").match(/[\p{L}\p{N}]+/gu) ?? []; };
/** Finds the page nearest to an old address by the words of its address and title. Null when none is near enough. */
export class QyNearest {
    pages;
    by = new Map();
    size = [];
    exact = new Map();
    constructor(pages) {
        this.pages = pages;
        pages.forEach((p, i) => { const w = new Set([...qyBits(p.address), ...(p.title.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])]); this.size.push(new Set(qyBits(p.address)).size || 1); this.exact.set(qyBits(p.address).join("/"), i); for (const x of w) {
            const l = this.by.get(x);
            if (l)
                l.push(i);
            else
                this.by.set(x, [i]);
        } });
    }
    find(old, title = "") {
        const bits = qyBits(old), same = this.exact.get(bits.join("/"));
        if (same !== undefined && bits.length)
            return { address: this.pages[same].address, how: "same_path" };
        const words = [...new Set([...bits, ...(title.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])])], n = new Map(), many = Math.max(50, this.pages.length / 20);
        let asked = 0;
        for (const w of words) {
            const l = this.by.get(w);
            if (l && l.length > many)
                continue;
            asked++;
            for (const i of l ?? [])
                n.set(i, (n.get(i) ?? 0) + 1);
        }
        let best = -1, top = 0;
        for (const [i, c] of n)
            if (c > top || (c === top && (this.size[i] < this.size[best] || (this.size[i] === this.size[best] && i < best)))) {
                best = i;
                top = c;
            }
        return best >= 0 && top * 100 >= asked * QUERY_REG.moves.least_shared_pct ? { address: this.pages[best].address, how: "same_words" } : null;
    }
}
/** Broken pages that others still link to: most valuable first, each with one step to a page that works, or said to need a person. */
export function qyRescue(broken, live) {
    const gone = new Set(broken.map((b) => b.address)), near = new QyNearest(live.filter((l) => !gone.has(l.address))), redirects = [], ask = [];
    for (const b of broken) {
        const value = b.linking * 10 + b.visits, x = near.find(b.address, b.title);
        if (x && x.address !== b.address)
            redirects.push({ from: b.address, to: x.address, value, how: x.how });
        else
            ask.push({ from: b.address, value });
    }
    const sort = (a, b) => b.value - a.value || (a.from < b.from ? -1 : 1);
    return { redirects: redirects.sort(sort), ask: ask.sort(sort) };
}
/** Every redirect in one step: chains are shortened, circles are named and never used. */
export function qyOneStep(m) {
    const map = new Map(), circles = [];
    for (const [from, first] of m) {
        let to = first;
        const seen = new Set([from]);
        while (m.has(to) && !seen.has(to)) {
            seen.add(to);
            to = m.get(to);
        }
        if (seen.has(to))
            circles.push(from);
        else
            map.set(from, to);
    }
    return { map, circles };
}
/** Letters to publishers. Whoever said no is left out for good, nobody twice, no private person, and an offer of money for a link is refused. */
export function qyLetters(to, said_no, letter) {
    if (!letter.trim())
        return { state: "refused", why: "empty", letters: [], left_out: [] };
    if (/\b(pay|paid|buy|fee|price|money|[$€£]\s*\d+)\b[^.]{0,60}\b(link|backlink)s?\b|\b(link|backlink)s?\b[^.]{0,60}(\b(for|at)\s+[$€£]?\s*\d+|\b(pay|paid|fee|sell|buy)\b)/i.test(letter))
        return { state: "refused", why: "pays_for_links", letters: [], left_out: [] };
    const seen = new Set(), letters = [], left_out = [];
    for (const t of to) {
        const s = t.site.toLowerCase(), why = said_no.has(s) || said_no.has(t.contact.toLowerCase()) ? "said_no" : t.person ? "private_person" : seen.has(s) ? "twice" : null;
        if (why) {
            left_out.push({ site: t.site, why });
            continue;
        }
        seen.add(s);
        letters.push({ site: t.site, contact: t.contact, text: letter.replaceAll("{site}", t.site) });
    }
    return { state: "draft", letters, left_out };
}
/** Pages of your own that mention another of your pages without linking to it. */
export function qyInside(pages, most = 200) {
    const out = [], names = pages.map((p) => ({ to: p.address, words: p.title.split(/\s[|–-]\s/)[0].trim().toLowerCase() })).filter((x) => x.words.split(" ").length >= 2);
    for (const p of pages) {
        const t = ` ${p.text.toLowerCase()} `, own = new Set(p.own);
        for (const n of names)
            if (n.to !== p.address && !own.has(n.to) && t.includes(` ${n.words} `)) {
                out.push({ from: p.address, to: n.to, words: n.words });
                if (out.length >= most)
                    return out;
            }
    }
    return out;
}
/** Others that name you without a link. */
export const qyMentions = (name, site, pages) => pages.filter((p) => qySite(p.address) !== site && ` ${p.text.toLowerCase()} `.includes(` ${name.toLowerCase()} `) && !p.links.some((l) => qyHost(l) && qySite(l) === site)).map((p) => p.address);
