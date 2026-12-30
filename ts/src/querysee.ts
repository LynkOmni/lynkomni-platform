/** The whole picture (LynkQuery): the ways people take through a website, its parts, labels over time, all websites at a glance, and the
 *  list of pages a search engine may read. Only totals: a way is one step from page to page, never one person's walk, and fewer than the
 *  register's smallest group is not shown. */
import type { QyFinding } from "./querycheck.js";
import { QUERY_REG } from "./query.generated.js";
import { qeName } from "./queryname.js";
import { qyNorm } from "./querywords.js";
import type { QyHist } from "./queryhist.js";
import type { QyPage } from "./querycheck.js";
import type { QyFigure } from "./querywords.js";

export interface QyWay { from: string; to: string; n: number }
/** The steps taken most. */
export const qyWays = (l: readonly QyWay[], most = 10): QyWay[] => l.filter((x) => x.n >= QUERY_REG.privacy.min_group && x.from !== x.to).sort((a, b) => b.n - a.n || (a.from + a.to < b.from + b.to ? -1 : 1)).slice(0, most);

export interface QyPart { part: string; pages: number; visits: number; faults: number }
const qsPart = (path: string): string => `/${path.split("/")[1] ?? ""}`;
/** The website by the first word of its addresses: pages read, visits, and what is to be fixed there. */
export function qyWebParts(pages: readonly string[], visits: Readonly<Record<string, number>>, faults: readonly string[]): QyPart[] {
  const m = new Map<string, QyPart>(), at = (path: string): QyPart => { const k = qsPart(path); return m.get(k) ?? m.set(k, { part: k, pages: 0, visits: 0, faults: 0 }).get(k)!; };
  for (const p of pages) at(p).pages++; for (const [p, n] of Object.entries(visits)) at(p).visits += n; for (const p of faults) at(p).faults++;
  return [...m.values()].sort((a, b) => b.visits - a.visits || b.pages - a.pages || (a.part < b.part ? -1 : 1));
}

export interface QyLabelTrail { label: string; words: number; first: { day: string; value: number }; last: { day: string; value: number } }
/** One label's middle place on the first and the last day that all of its measured words share, so words joining or leaving never look like
 *  a rise or a fall. One tool's figures only; null when no two days hold them all. Places are in tenths. */
export function qyLabelTrail(label: string, words: readonly string[], h: QyHist | undefined): QyLabelTrail | null {
  const want = new Set(words.map(qyNorm)), by = new Map<string, Map<string, number>>(); for (const r of h?.kind === "place" ? h.rows : []) if (!r.country && want.has(r.word)) (by.get(r.word) ?? by.set(r.word, new Map()).get(r.word)!).set(r.day, r.value);
  const l = [...by.values()], days = l.length ? [...l[0]!.keys()].filter((d) => l.every((m) => m.has(d))).sort() : []; if (days.length < 2) return null;
  const mean = (d: string): { day: string; value: number } => { const s = l.reduce((n, m) => n + m.get(d)!, 0); return { day: d, value: Math.floor((2 * s + l.length) / (2 * l.length)) }; }; return { label, words: l.length, first: mean(days[0]!), last: mean(days[days.length - 1]!) };
}

/** One line of many looked at together (services/query_see.py table). `other` is an address of another website, `no` is no word. */
/** A test website beside the live one; how many of its pages a search engine may show. */
export interface QyBeside { line: string; kind: "beside"; site: string; pages: [live: number, test: number]; live: [number, string[]]; test: [number, string[]]; differ: [number, [path: string, what: [part: string, live: string, test: string][]][]]; open: number }
/** The newest answer of each assistant to one question: assistant, day, text, pages it names as sources, country it was asked from. */
export interface QyWholeAnswers { line: string; kind: "answers"; question: string; list: [string, string, string, string[], string][]; /** Words at least two answers use: the word, in how many answers, and whether the own page that says most of them holds it. */ words?: { of: number; page: string | null; rows: [string, number, boolean][] } | null }
/** AI answers of days a person chose; each pair: answers, and those that name the business. */
export interface QyAiDays { line: string; kind: "ai"; from: string; to: string; site: string; /** Only questions of this own group. */ group?: string; now: [number, number]; before: [number, number]; year: [number, number]; by: [string, number, number][]; names: [string, number][]; sources: [string, number][] }
/** The first ten at each spot around one own branch: places in `who`; `mine` are the own branches among them. */
export interface QyNearWho { line: string; kind: "near"; word: string; name: string; who: string[]; mine: number[]; spots: number[][] }
export type QyTableRow = QyNearWho | QyAiDays | { line: string; kind: "text"; text: string } | QyBeside | QyWholeAnswers | { line: string; kind: "site"; site: string; band: number | null; /** From the own list of links; null while there is none. */ links: number | null } | { line: string; kind: "other" | "no" } | { line: string; kind: "page"; path: string; /** null: not read yet. */ status: number | null; hops: number; hidden: boolean; title: string; visits: number | null; before: number | null; fix: number | null; shows: number | null; clicks: number | null; /** Only when this page is asked for alone. */ more?: QyPageAll }
  | { line: string; kind: "word"; word: string; figs: QyFigure[]; now: number | null; before: number | null; shows: number | null; clicks: number | null; /** Only when this word is asked for alone. */ more?: QyWordAll }
  | QyPlainText
  | { line: string; kind: "group"; name: string; begins: string[]; more: QyGroupAll | null };
/** Everything known about one own group of pages (services/query_see.py _group). null: nothing was counted or read yet. */
export interface QyGroupAll { pages: [path: string, visits: number, /** null: counting began later. */ before: number | null][] | null; words: [word: string, shows: number, clicks: number, before: number][] | null; months: [month: string, visits: number][]; sources: [source: string, visits: number][]; found: QyPageAll["found"]; changes: { day: string; path: string; what: string; was: string; now: string }[] }
/** What the own figures say of one word (services/query_see.py _word): months as [month, place, shown, clicked], the own pages found for it, its place on each kind of device. */
export interface QyWordAll { months: [month: string, place_x10: number | null, shows: number, clicks: number][]; pages: { path: string; shows: number; clicks: number; before: number }[]; devices: Record<string, number | null> }
/** Everything known about one page (services/query_see.py _page); null: not known. */
export interface QyPageAll { /** The page's text before its last change and now; null when it did not change since it was first read. */ text?: { day: string; was: string; now: string } | null; desc: string; links: number | null; taps: number | null; share: QyShared | null; words: { word: string; shows: number; clicks: number; /** Clicks in the 28 days before; a word the page lost still stands here. */ before?: number; place_x10: number | null }[] | null; sources: [source: string, visits: number][]; acts: [kind: string, n: number][]; found: { id: string; level: string; page: string; count: number; group: string; type?: string; part?: string }[]; changes: { day: string; what: string; was: string; now: string }[]; rules: { how: string; words: string }[]; named: string[]; outside: number | null; twins?: string[]; /** Links on the page: own pages with their words, then pages of other websites; the status where it is known. */ out?: [to: string, words: string, status: number | null, zone?: string][] }
/** The last 28 days beside the 28 before (services/query.py did); null where nothing can be compared. */
export interface QyDid { /** Countries by the clock setting of the devices; languages, and whether a page of the website is in it (null: no page read yet). */ lands: [country: string, n: number][]; tongues: [language: string, n: number, page: boolean | null][]; /** What visitors did in this calendar month so far; empty before anything was counted. */ month: Record<string, number>; camps: [name: string, n: number, before: number | null][]; acts: [kind: string, n: number, before: number | null, pages: [string, number][]][] }
/** The address to share: the own page with a name in it, so the visits it brings are counted by that name. Null: the page is not the business's own, or the name says nothing or could point at a person. */
export function qyShareLink(site: string, page: string, name: string): string | null {
  let u: URL; try { u = new URL(page.trim() || "/", `https://${site}`); } catch { return null; } if (u.protocol !== "https:" || u.hostname.replace(/^www\./, "") !== site || u.username || u.port) return null;
  const q = new URLSearchParams({ utm_campaign: name }), clean = qeName(`?${q}`, QUERY_REG.shared_links.name_max); if (clean === null) return null; for (const k of [...u.searchParams.keys()]) if (/^utm_/i.test(k)) u.searchParams.delete(k);
  u.searchParams.set("utm_campaign", clean.replace(/ /g, "-")); return u.href;
}
/** A title or description as a search engine may cut it: whole words up to the limit of the website check, then three dots. */
export function qyCut(text: string, most: number): { shown: string; cut: boolean } {
  const l = [...text.replace(/\s+/gu, " ").trim()]; if (l.length <= most) return { shown: l.join(""), cut: false };
  const s = l.slice(0, most - 1).join(""), at = l[most - 1] === " " ? s.length : s.lastIndexOf(" "); return { shown: `${(at > most / 2 ? s.slice(0, at) : s).replace(/[\s,;:.–-]+$/u, "")}…`, cut: true };
}
/** Two ways to more visits without a new page (services/query_desk.py chances): own pages that compete for one word, and words shown often but seldom clicked. */
export interface QyChances { /** Visits from searches with the own name and without it: [with, without], and [month, with, without]. */ named?: { now: [number, number] | null; before: [number, number] | null; months: [string, number, number][] } | null; clash: { word: string; shows: number; pages: { path: string; shows: number; clicks: number }[] }[]; seldom: { word: string; path: string | null; place_x10: number; shows: number; rate_bp: number; usual_bp: number; missed: number }[]; /** Words whose place on phones and on computers differs much. */ devices: { word: string; phone_x10: number; computer_x10: number; shows: number }[]; /** Words a page is shown for but does not say. */ unsaid?: { word: string; path: string; shows: number; missing: string[] }[]; /** Words for which search now mostly shows another own page. */ swapped?: { word: string; now: string; before: string; shows: number }[]; /** Words for which search shows another own page than a person wants. */ aim?: { word: string; want: string; path: string; shows: number }[]; /** Words for which search mostly shows the front page. */ front?: string[] }
/** Own pages that lose visits stretch after stretch (services/query_see.py fading): [path, visits of each stretch, the oldest first, what can help: own pages that name it without a link, and words that brought fewer visits]. */
export interface QyFading { all: number; rows: [path: string, visits: number[], help: { links: [from: string, words: string][]; words: [word: string, now: number, before: number][] }][] }
/** What each own page brings from search (services/query_keep.py page_search): [path, visits, visits before, shown, words, the word that brings most]. */
export interface QyPageSearch { /** How often all own pages together were shown in search. */ shown?: number; up: QyPageGroup; down: QyPageGroup; top: QyPageGroup }
export interface QyPageGroup { all: number; rows: [path: string, visits: number, before: number, shows: number, words: number, best: string][] }
/** Words new in search in the last 28 days, and words that showed the website no more (services/query_keep.py arrivals): [word, shown, clicked]. */
export interface QyArrivals { new: QyArrived; lost: QyArrived }
export interface QyArrived { all: number; rows: [word: string, shows: number, clicks: number][] }
/** One page beside another (services/query_see.py pair): only what was read already. title null: only its headings and length were kept; day null: from the last website check. */
export interface QySide { address: string; own: boolean; title: string | null; heads: string[]; words: number | null; day: string | null; per?: number | null; video?: boolean | null }
export interface QyTwoPages { mine: QySide; other: QySide }
/** Headings only one of two pages has. The same words in another order or with a small word more count as the same: two of three words shared. */
export function qyOnlyThere(a: readonly string[], b: readonly string[]): string[] {
  const cut = (h: string): Set<string> => new Set(qyNorm(h).split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean).flatMap((w) => (/[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff]/.test(w) ? Array.from({ length: Math.max(1, [...w].length - 1) }, (_, i) => [...w].slice(i, i + 2).join("")) : [w])));
  const have = b.map(cut), out = new Map<string, string>(); for (const h of a) { const w = cut(h); if (!w.size) continue; const same = have.some((x) => { const n = [...w].filter((y) => x.has(y)).length; return n > 0 && 3 * n >= 2 * Math.max(w.size, x.size); }); if (!same && !out.has(qyNorm(h))) out.set(qyNorm(h), h); } return [...out.values()];
}
/** Where the followed words stand (services/query_keep.py steps): how many on each step of a result (catalog "steps"; the last one: no place), and [word, place now, place before] of a few. */
export interface QySteps { /** Places the followed words move from one day to the next, in tenths. */ move?: { now: number; usual: number; state: "more" | "less" | "same" }; now: number[]; before: number[] | null; came: QyStepRows; left: QyStepRows; near: QyStepRows }
export interface QyStepRows { all: number; rows: [string, number | null, number | null][] }
export function qySteps(l: readonly { word: string; now: number; before: number; shows: number }[]): QySteps | null {
  if (!l.length) return null; const R = QUERY_REG.steps, whole = (x: number): number => Math.floor((x + 5) / 10), count = (of: (x: (typeof l)[number]) => number): number[] => { const out = Array.from({ length: R.to.length + 2 }, () => 0); for (const x of l) { const p = of(x), i = p ? R.to.findIndex((n) => whole(p) <= n) : -2; out[i === -2 ? R.to.length + 1 : i < 0 ? R.to.length : i]!++; } return out; };
  const first = (x: number): boolean => x > 0 && whole(x) <= R.first, rows = (keep: (x: (typeof l)[number]) => boolean): QyStepRows => { const k = l.filter(keep).sort((a, b) => b.shows - a.shows || (a.word < b.word ? -1 : 1)); return { all: k.length, rows: k.slice(0, R.shown).map((x) => [x.word, x.now || null, x.before || null]) }; };
  return { now: count((x) => x.now), before: count((x) => x.before), came: rows((x) => first(x.now) && !first(x.before)), left: rows((x) => first(x.before) && !first(x.now)), near: rows((x) => x.now > 0 && !first(x.now) && !first(x.before) && whole(x.now) <= R.to[2]!) };
}
/** How the own pages hang together (services/query_check.py web): pages by taps from the start (null: no way there), and a few of each kind. */
export interface QyWebRow { path: string; links: number; taps: number | null; visits: number }
/** How one page can look when somebody shares it; `same`: how many own pages show this same picture. */
export interface QyShared { path: string; title: string; text: string; own_title: boolean; own_text: boolean; picture: string; visits: number; same: number }
/** The own pages as plain text for AI assistants: how many stand in it, of how many. */
export interface QyPlainText { line: string; kind: "plain"; n: number; of: number; text: string }
export interface QyWeb { /** Products named by the own page data: how many can go into the list for shops, what is missing how often, and [path, name, price, missing]. */ goods?: { all: number; ready: number; lacks: [string, number][]; rows: [string, string, string, string[]][] } | null; /** Pages whose text nobody changed for as many months as chosen: [path, since, visits]; from: since when texts are compared. */ still?: { months: number; from: string; all: number; rows: [string, string, number][] } | null; /** Pages that fewer than n own pages link to: [path, own links, visits]. */ few?: { n: number; all: number; rows: [string, number, number][] } | null; /** Pages by how fast the server answers (catalog answer_times), and the slowest. */ answers?: { all: number; ranges: number[]; slow: [string, number][] } | null; /** Parts search robots read most: [part, visits, to gone or moved pages, own pages]. */ robot_parts?: { all: number; rows: [string, number, number, number][] } | null; /** Other addresses the own counter runs at: [address, first day, times]. */ elsewhere?: { all: number; rows: [string, string, number][] } | null; /** Pages built alike: how many, their visits, the most visited five, and faults that stand on nearly all of them. */ builds?: { all: number; rows: { n: number; visits: number; pages: string[]; faults: [string, number][]; more: number }[] }; /** One page in several languages: [language, address, names back all that name it (null: not read)]. */ tongues?: { all: number; broken: number; langs: [string, number][]; rows: [string, string, boolean | null][][] } | null; /** Own styles and scripts with blanks and notes: [address, kilobytes to save, whole size, pages]. */ looser?: { all: number; rows: [string, number, number, number][] }; /** What the pages say most often: [words, pages, times]. */ phrases?: [string, number, number][]; /** Beside the check before: [page, words, own links, taps], each from and to. */ differ?: { all: number; rows: [string, [number, number] | null, [number, number] | null, [number, number] | null][] } | null; /** Kinds of faults by the visits on their pages in 28 days: [fault, pages, visits]. */ risk?: [string, number, number][]; /** Addresses one slip or one ending away from the own one that exist, with the day they were looked for. */ alike?: { day: string; all: number; rows: string[] } | null; /** Linking websites that stand on one server. */ servers?: { all: number; rows: [n: number, sites: string[]][] }; /** The pages that use most power: weight in kilobytes and visits of 28 days. */ power?: { all: number; rows: [path: string, kb: number, visits: number][] }; /** Words that may be typed wrong. */ slips?: { all: number; rows: [word: string, near: string, path: string][] }; share: { pages: number; no_picture: number; no_title: number; no_text: number; rows: QyShared[] }; taps: [taps: number | null, pages: number][]; top: QyWebRow[]; far: QyWebRow[]; alone: QyWebRow[]; far_n: number; alone_n: number; /** Pages that say nearly the same, together: the most visited first; `n` of them. */ twins?: { all: number; rows: QyTwins[] }; /** How many own pages are open, allowed in search, shown and visited from there; those never shown, the most linked first. */ way?: { all: number; open: number; /** Pages without the own visitor counter; null when it is off. */ blind?: { all: number; rows: string[] } | null; /** Read by search robots, from the own server log. */ read?: number | null; unread?: { all: number; rows: [path: string, links: number][] } | null; shown: number | null; came: number | null; never: { all: number; rows: [path: string, links: number][] } | null }; /** Cookies the server sends with the own pages; days is null when a cookie goes with the browser. */ cookies?: { all: number; rows: { name: string; n: number; days: number | null; safe: boolean; shut: boolean; pages: string[] }[] }; /** Phone numbers and email addresses people can tap: the most used first, and the rarest. */ reach?: { all: number; rows: QyReach[] }; /** Pages of other websites the own pages lead to that are gone, and the heaviest pictures, each with the pages that use it. */ gone?: { all: number; rows: { address: string; status: number; n: number; pages: string[] }[] }; /** Other websites the own pages lead to, each with how many own pages do. */ out?: { all: number; rows: { site: string; n: number; pages: string[] }[] }; /** Every picture, script and style: [kind, address, opens (null: not looked at yet), KB, on how many pages]. */ files?: { all: number; rows: [kind: "pic" | "js" | "css", address: string, opens: number | null, kb: number | null, n: number][] }; heavy?: { all: number; rows: { address: string; kb: number; n: number; pages: string[] }[] } }
/** What was done in some weeks: faults that went away with on how many pages, health before and after, approved texts that are live, planned pages that were written. */
export interface QyMade { gone: { all: number; rows: [f: QyFinding, pages: number][] }; live: { all: number; rows: [path: string, part: string][] }; pages: { all: number; rows: [word: string, page: string][] }; health: [before: number | null, after: number | null] }
export interface QyReach { said: string; n: number; pages: string[] }
export interface QyTwins { n: number; pages: [path: string, visits: number][] }
/** Visits by day, two years back, and the days on which the service itself did not count. */
export interface QyTrail { days: [day: string, visits: number][]; doubt: string[] }
/** Visits of the last n days, beside the n days before and the same days 52 weeks earlier; null where there is nothing honest to compare with. */
export function qyOverTime(x: QyTrail, today: string, span: number, step: number, year: number): { now: number | null; before: number | null; year: number | null; bars: { from: string; to: string; n: number }[] } {
  const on = (n: number): string => new Date(Date.parse(`${today}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10), first = x.days[0]?.[0] ?? null;
  const sum = (far: number, near: number): number => { const a = on(far), b = on(near); return x.days.reduce((s, [d, n]) => (d >= a && d <= b ? s + n : s), 0); }, sure = (far: number, near: number): boolean => first !== null && first <= on(far) && !x.doubt.some((d) => d >= on(far) && d <= on(near));
  const ok = sure(span - 1, 0), same = (back: number): number | null => (ok && sure(span - 1 + back, back) ? sum(span - 1 + back, back) : null);
  return { now: first === null ? null : sum(span - 1, 0), before: same(span), year: span === year ? null : same(year), bars: first === null ? [] : Array.from({ length: span / step }, (_, i) => span - (i + 1) * step).map((near) => ({ from: on(near + step - 1), to: on(near), n: sum(near + step - 1, near) })).filter((b) => b.to >= first) };
}
/** Visits of the n whole days before a day and of the n after it; null when a day of them was not counted or is not over. */
export function qyAround(x: QyTrail, today: string, day: string, n: number): { before: number; after: number } | null {
  const on = (k: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + k * 86_400_000).toISOString().slice(0, 10), a = on(-n), b = on(n), first = x.days[0]?.[0]; if (first === undefined || first > a || b >= today || x.doubt.some((d) => d >= a && d <= b)) return null;
  return x.days.reduce((s, [d, v]) => ({ before: s.before + (d >= a && d < day ? v : 0), after: s.after + (d > day && d <= b ? v : 0) }), { before: 0, after: 0 });
}
/** Things that happened, gathered by day, the newest day first; the same thing on one day stands once. */
export function qyByDay(l: readonly { day: string; text: string }[], from: string, today: string, most: number): { day: string; texts: string[] }[] {
  const m = new Map<string, Set<string>>(); for (const x of l) if (x.day >= from && x.day <= today && x.text) (m.get(x.day) ?? m.set(x.day, new Set()).get(x.day)!).add(x.text);
  return [...m].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, most).map(([day, t]) => ({ day, texts: [...t] }));
}
/** One row of all websites, from the cloud (services/query_see.py overview). Null: no data, never 0. */
export interface QySiteRow { site: string; health: number | null; visits: number | null; before: number | null; up: number; down: number }

/** The page list search engines read (sitemap): open pages with their own main address, each once. */
export function qySiteList(pages: readonly Pick<QyPage, "address" | "status" | "hops" | "hidden" | "main">[]): { xml: string; n: number } {
  const ok = [...new Set(pages.filter((p) => p.status === 200 && !p.hops && !p.hidden && (!p.main || p.main === p.address)).map((p) => p.address))].sort().slice(0, QUERY_REG.see.list_most), x = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  return { xml: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="${["http", "www.sitemaps.org/schemas/sitemap/0.9"].join("://")}">\n${ok.map((a) => `<url><loc>${x(a)}</loc></url>\n`).join("")}</urlset>\n`, n: ok.length };
}
/** Is this phone number or email address among what the business says of itself? A number counts by its last eight digits, so +250 788 and 0788 are one. */
export function qyKnownReach(said: string, facts: readonly string[]): boolean {
  if (said.includes("@")) return facts.some((f) => f.toLowerCase().split(/[\s,;]+/).includes(said)); const n = said.replace(/\D/g, "").slice(-8); return n.length === 8 && facts.some((f) => (f.match(/\+?\d[\d().\s-]{6,}/g) ?? []).some((x) => x.replace(/\D/g, "").endsWith(n)));
}
