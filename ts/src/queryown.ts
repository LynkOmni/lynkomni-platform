/** Lists of links a business brings in from its own accounts and tools (Google Search Console and others), read on the device. Its own list
 *  shows who links to it, what was lost since the list before, and which gone pages others still point to; rivals' lists show who links to
 *  them and not to it. Every row is used or left out with its reason. */
import type { QyWordMoves } from "./queryside.js";
import { QUERY_REG } from "./query.generated.js";
import type { QyOwnWhat } from "./queryrivals.js";
import { qyLinkGap, qyRescue } from "./querylinks.js";
import type { QyHome } from "./querylinks.js";
import { qyAddress, qyHost, qySite } from "./queryweb.js";
import { qyNorm, qyTerms } from "./querywords.js";
import { splitCsv } from "./statements.js";

/** words: what the link says on the other website, when the list has a column for it ("" is a picture, or nothing). */
/** `way`: followed or not, as the list says; `pic`: the link is a picture; `since`: the day it was first seen. What a list does not say is left out. */
export type QyLinkWay = "follow" | "nofollow" | "sponsored" | "ugc";
export interface QyLink { from: string; to: string | null; words?: string; way?: QyLinkWay; pic?: boolean; since?: string; /** The text before and after the link, and what its page is about, when the list has columns for them; for one link of each website. */ around?: [before: string, after: string, topic: string] }
/** `lost`: links that are in the list no more, each with the last day it was. */
export interface QyLinkList { day: string; links: QyLink[]; before: QyLink[] | null; lost?: (QyLink & { last: string })[] }
/** A new list takes the place of the old one: what stays keeps its first day, what is new gets today's, what is missing goes to the lost ones. */
export function qyNextLinks(old: QyLinkList | undefined, links: QyLink[], day: string): QyLinkList {
  if (!old) return { day, links, before: null }; const key = (x: QyLink): string => `${x.from}\n${x.to}`, same = old.day === day, had = new Map((same ? [...old.links, ...(old.before ?? [])] : old.links).map((x) => [key(x), x])), late = !same || old.before !== null;
  const now = links.map((x) => (x.since ? x : had.has(key(x)) ? (had.get(key(x))!.since ? { ...x, since: had.get(key(x))!.since! } : x) : late ? { ...x, since: day } : x)), here = new Set(now.map(key));
  return { day, links: now, before: same ? old.before : old.links, lost: [...(same ? [] : old.links.map((x) => ({ ...x, last: old.day }))), ...(old.lost ?? [])].filter((x) => !here.has(key(x))).slice(0, QUERY_REG.links.lost_shown) };
}
export interface QyLinkAsk { state?: string; since?: string; find?: string; way?: string; form?: string; one?: boolean; order?: string }
/** Single links by what a person asks: those of the list, those new since a day, or those lost since a day. A link whose day or kind is not known never passes a filter on it. */
export function qyPickLinks(l: QyLinkList, a: QyLinkAsk): (QyLink & { last?: string })[] {
  const find = qyNorm(a.find ?? ""), base: (QyLink & { last?: string })[] = a.state === "lost" ? (l.lost ?? []).filter((x) => !a.since || x.last >= a.since) : a.state === "new" ? l.links.filter((x) => x.since !== undefined && (!a.since || x.since >= a.since)) : l.links;
  const day = (x: QyLink & { last?: string }): string => x.last ?? x.since ?? "", seen = new Set<string>();
  return base.filter((x) => (!find || [x.from, x.to ?? "", x.words ?? ""].some((y) => qyNorm(y).includes(find))) && (!a.way || x.way === a.way) && (!a.form || (x.pic !== undefined && x.pic === (a.form === "pic")))).sort((x, y) => (a.order === "az" ? 0 : day(x) < day(y) ? 1 : day(x) > day(y) ? -1 : 0) || (x.from < y.from ? -1 : x.from > y.from ? 1 : 0)).filter((x) => { if (!a.one) return true; const s = qySite(x.from); return !seen.has(s) && !!seen.add(s); });
}
/** Own pages by how many websites link to them; links whose page the list does not name are left out. */
export function qyLinkedPages(l: readonly QyLink[]): { page: string; sites: number; links: number }[] {
  const by = new Map<string, { on: Set<string>; n: number }>(); for (const x of l) if (x.to) { const g = by.get(x.to) ?? by.set(x.to, { on: new Set(), n: 0 }).get(x.to)!; g.on.add(qySite(x.from)); g.n++; }
  return [...by].map(([page, g]) => ({ page, sites: g.on.size, links: g.n })).sort((a, b) => b.sites - a.sites || b.links - a.links || (a.page < b.page ? -1 : 1));
}
/** The endings of the linking websites' addresses, each website once; `country` only for an ending that belongs to one country and is not used by everybody. */
export function qyEndings(sites: readonly string[]): { ending: string; country: string | null; sites: number }[] {
  const by = new Map<string, number>(); for (const s of new Set(sites)) { const e = s.split(".").pop() ?? ""; if (e) by.set(e, (by.get(e) ?? 0) + 1); }
  return [...by].map(([ending, n]) => ({ ending, country: /^[a-z]{2}$/.test(ending) && ending !== "eu" && !(QUERY_REG.links.general_endings as readonly string[]).includes(ending) ? (ending === "uk" ? "GB" : ending.toUpperCase()) : null, sites: n })).sort((a, b) => b.sites - a.sites || (a.ending < b.ending ? -1 : 1));
}
const qoAddress = (s: string): string | null => { const x = s.trim(); if (!x || /\s|@/.test(x) || !/^(https?:\/\/)?[^/.]+\.[^/]+/i.test(x)) return null; const a = qyAddress(/^https?:/i.test(x) ? x : ["https", x].join("://")); return a && /\.[^.\d][^.]*$/.test(qyHost(a)) ? a : null; };

/** The rows of a list, as a file or as pasted text. */
export function qyLinkRows(from: string | string[][]): string[][] { if (typeof from !== "string") return from; const l = from.replace(/\r\n?/g, "\n").split("\n").filter((x) => x.trim()), sep = ["\t", ";", ","].find((c) => l.some((x) => x.includes(c))); return !sep ? l.map((x) => [x]) : sep === "," ? splitCsv(l.join("\n")) : l.map((x) => x.split(sep).map((c) => c.replace(/^"|"$/g, ""))); }
/** The columns that can hold the words of the links, whatever language their heading is in: most rows have letters there, and few an address, a number or a day. */
export function qyWordColumns(from: string | string[][]): { at: number; name: string }[] {
  const rows = qyLinkRows(from), first = rows.findIndex((r) => r.some((x) => qoAddress(x) !== null)); if (first < 0) return []; const head = rows[first - 1] ?? [], body = rows.slice(first, first + 200), wide = Math.max(...body.map((r) => r.length));
  return Array.from({ length: wide }, (_, at) => ({ at, name: (head[at] ?? "").trim() || body.map((r) => (r[at] ?? "").trim()).find(Boolean) || "" })).filter(({ at }) => { const l = body.map((r) => (r[at] ?? "").trim()).filter(Boolean); return l.length > 0 && 2 * l.filter((x) => /\p{L}/u.test(x) && qoAddress(x) === null).length > l.length; });
}
/** The rows of a links list. `own` is the website the links go to when it is the business's own list, null for a rival's; `column`: the one with the words, when a person chose it. */
export function qyReadLinks(from: string | string[][], own: string | null, column = -1): { links: QyLink[]; out: number; rows: number } {
  const rows = qyLinkRows(from);
  const seen = new Set<string>(), links: QyLink[] = [], H = QUERY_REG.links.way_heads, col: Partial<Record<keyof typeof H, number>> = {}; const A = QUERY_REG.links.around_heads, side: Partial<Record<keyof typeof A, number>> = {}, told = new Set<string>(); let out = 0, n = 0, begun = false, at = column;
  const around = (r: string[], src: string): Pick<QyLink, "around"> => { const s = qySite(src), has = (k: keyof typeof A): string => (side[k] === undefined ? "" : r[side[k]!] ?? ""), l: [string, string, string] = [qyBesideLink(has("before"), true), qyBesideLink(has("after"), false), qyBesideLink(has("topic").replace(/[\s:;(-]*\d+[%)]*\s*$/, ""), false)]; if (!l.some(Boolean) || told.has(s) || told.size >= QUERY_REG.links.around_most) return {}; told.add(s); return { around: l }; };
  const yes = (r: string[], k: keyof typeof H): boolean | undefined => { if (col[k] === undefined) return undefined; const v = qyNorm(r[col[k]!] ?? ""); return ["true", "yes", "1"].includes(v) ? true : ["false", "no", "0", ""].includes(v) ? false : undefined; };
  const more = (r: string[]): Pick<QyLink, "way" | "pic" | "since"> => { const no = yes(r, "nofollow"), form = col.form === undefined ? "" : qyNorm(r[col.form] ?? ""), day = col.first === undefined ? null : /^(\d{4}-\d{2}-\d{2})(?!\d)/.exec((r[col.first] ?? "").trim())?.[1] ?? null, pic = yes(r, "image") ?? (form === "image" ? true : form === "text" ? false : undefined), way = yes(r, "ugc") ? "ugc" as const : yes(r, "sponsored") ? "sponsored" as const : no === undefined ? undefined : no ? "nofollow" as const : "follow" as const;
    return { ...(way ? { way } : {}), ...(pic === undefined ? {} : { pic }), ...(day && !Number.isNaN(Date.parse(day)) ? { since: day } : {}) }; };
  for (const r of rows) {
    const a = r.map(qoAddress).filter((x): x is string => x !== null), src = own === null ? a[0] : a.find((x) => qySite(x) !== own), to = own === null ? null : a.find((x) => qySite(x) === own) ?? null;
    if (!a.length && !begun) { const i = r.findIndex((x) => (QUERY_REG.links.words_heads as readonly string[]).includes(qyNorm(x))); if (i >= 0 && column < 0) at = i; for (const [k, names] of Object.entries(H)) { const j = r.findIndex((x) => (names as readonly string[]).includes(qyNorm(x))); if (j >= 0) col[k as keyof typeof H] = j; } for (const [k, names] of Object.entries(A)) { const j = r.findIndex((x) => (names as readonly string[]).includes(qyNorm(x))); if (j >= 0) side[k as keyof typeof A] = j; } continue; }   // titles above the table
    begun = true; n++; const k = `${src}\n${to}`; if (!src || seen.has(k) || links.length >= QUERY_REG.links.list_max) { out++; continue; } seen.add(k); const words = at < 0 ? null : qyLinkText(r[at] ?? ""); links.push({ from: src, to, ...(words === null ? {} : { words }), ...more(r), ...around(r, src) });
  }
  return { links, out, rows: n };
}
/** The words of a link as they are kept: never somebody's contact (null: not kept). The same as _said in services/query_desk.py. */
export function qyLinkText(raw: string): string | null { const x = [...raw.normalize("NFC").replace(/[\u0000-\u001f\ufffd\p{Z}]+/gu, " ").trim()].slice(0, QUERY_REG.links.words_max).join("").trim(); return /[^\s@]+@[^\s@]+|\+?\d(?:[\s().-]?\d){8,}/.test(x) ? null : x; }
/** The text on one side of a link as it is kept: the letters nearest to it, never cut inside a word and never somebody's contact. The same as _beside in services/query_desk.py. */
export function qyBesideLink(raw: string, before: boolean): string {
  const x = raw.normalize("NFC").replace(/[\u0000-\u001f\ufffd\p{Z}]+/gu, " ").trim(), l = [...x], N = QUERY_REG.links.around_letters; if (/[^\s@]+@[^\s@]+|\+?\d(?:[\s().-]?\d){8,}/.test(x)) return ""; if (l.length <= N) return x;
  const cut = before ? l.slice(-N).join("") : l.slice(0, N).join(""), whole = before ? (l[l.length - N - 1] === " " ? cut : cut.replace(/^\S+\s/, "")) : l[N] === " " ? cut : cut.replace(/\s\S+$/, ""); return whole.trim();
}
/** What stands around the links of a list, each website once: whether a text is there, the words most often beside them, rivals named in the same
 *  passage, and what the pages are about. null: the list has no column for it. Rules: catalog "links.around_rule". */
export function qyAroundLinks(l: readonly QyLink[], own: readonly string[], rivals: readonly string[], follow: readonly string[]): { sites: number; text: number; alone: number; words: { word: string; sites: number; follow: boolean }[]; all: number; rivals: { word: string; sites: number }[]; topics: { word: string; sites: number }[] } | null {
  const L = QUERY_REG.links, had = l.filter((x) => x.around), said = had.filter((x) => x.around![0] || x.around![1]); if (!had.length) return null;
  const parts = (s: string): string[] => qyNorm(s).split(/[^\p{L}\p{N}\p{M}'\u2019]+/u).filter(Boolean), no = new Set([QUERY_REG.phrases.little, ...Object.values(QUERY_REG.page_ideas.small as Record<string, string>)].flatMap((x) => x.split(" "))), mine = own.map((x) => parts(x).join(" ")).filter(Boolean), bare = (s: string): string => mine.reduce((x, m) => x.split(` ${m} `).join(" | "), ` ${parts(s).join(" ")} `), count = (m: Map<string, number>): { word: string; sites: number }[] => [...m].map(([word, sites]) => ({ word, sites })).sort((a, b) => b.sites - a.sites || (a.word < b.word ? -1 : 1)), add = (m: Map<string, number>, s: Iterable<string>): void => { for (const x of new Set(s)) m.set(x, (m.get(x) ?? 0) + 1); };
  const words = new Map<string, number>(), others = new Map<string, number>(), topics = new Map<string, number>(); let text = 0;
  for (const { around } of had) { const [a, b, topic] = around!; if (topic) add(topics, [topic]); if (!a && !b) continue; const w = [...parts(a), ...parts(b)]; if (w.length >= L.around_text || /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff]{12}/.test(a + b)) text++; add(words, qyTerms(`${bare(a)} | ${bare(b)}`).map(qyNorm).filter((x) => !no.has(x) && !/^\p{N}+$/u.test(x))); add(others, rivals.filter((n) => ` ${parts(`${a} ${b}`).join(" ")} `.includes(` ${parts(n).join(" ")} `))); }
  const all = count(words).filter((x) => x.sites >= L.around_least), F = new Set(follow.flatMap(parts)); return { sites: said.length, text, alone: said.length - text, words: all.slice(0, L.words_shown).map((x) => ({ ...x, follow: F.has(x.word) })), all: all.length, rivals: count(others), topics: count(topics) };
}
export type QySaidKind = "name" | "address" | "word" | "other" | "none";
/** What other websites say in their links here: each text once with how many websites use it, by kind. Every website counts once in a text
 *  and once in a kind. null: the list has no column for the words. */
export function qySaidLinks(l: readonly QyLink[], own: string, names: readonly string[], follow: readonly string[]): { sites: number; kinds: Record<QySaidKind, number>; rows: { text: string; kind: QySaidKind; sites: number }[]; all: number } | null {
  const said = l.filter((x) => x.words !== undefined); if (!said.length) return null;
  const spaced = (s: string): string => ` ${qyNorm(s).replace(/['’]/g, "").replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim()} `, bare = own.replace(/^www\./, ""), has = (t: string, w: string): boolean => { const x = spaced(w); return x.trim() !== "" && (/[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff]/.test(x) ? t.includes(x.trim()) : t.includes(x)); };
  const kind = (w: string): QySaidKind => { const t = spaced(w); return !t.trim() ? "none" : w.toLowerCase().includes(bare) || /^(https?:|www\.)/i.test(w) ? "address" : names.some((n) => has(t, n)) ? "name" : follow.some((n) => has(t, n)) ? "word" : "other"; };
  const by = new Map<string, { text: string; kind: QySaidKind; on: Set<string> }>(), kinds = { name: new Set<string>(), address: new Set<string>(), word: new Set<string>(), other: new Set<string>(), none: new Set<string>() };
  for (const x of said) { const w = x.words!, k = spaced(w).trim(), site = qySite(x.from), g = by.get(k) ?? by.set(k, { text: w, kind: kind(w), on: new Set() }).get(k)!; g.on.add(site); kinds[g.kind].add(site); }
  const rows = [...by.values()].filter((x) => x.kind !== "none").map((x) => ({ text: x.text, kind: x.kind, sites: x.on.size })).sort((a, b) => b.sites - a.sites || (a.text < b.text ? -1 : 1));
  return { sites: new Set(said.map((x) => qySite(x.from))).size, kinds: Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, v.size])) as Record<QySaidKind, number>, rows: rows.slice(0, QUERY_REG.links.words_shown), all: rows.length };
}
/** One website once, with how many of its pages link. */
export function qyLinkingSites(l: readonly QyLink[]): { site: string; links: number }[] { const by = new Map<string, number>(); for (const x of l) by.set(qySite(x.from), (by.get(qySite(x.from)) ?? 0) + 1); return [...by].map(([site, links]) => ({ site, links })).sort((a, b) => b.links - a.links || (a.site < b.site ? -1 : 1)); }
/** Websites of the list before that are in the new one no more. */
export function qyLostSites(l: QyLinkList): string[] { if (!l.before) return []; const now = new Set(l.links.map((x) => qySite(x.from))); return [...new Set(l.before.map((x) => qySite(x.from)))].filter((s) => !now.has(s)).sort(); }
/** Gone pages that others still link to, each with one step to a page that works. */
export const qyLinkRescue = (l: QyLinkList, gone: ReadonlySet<string>, live: QyHome[], visits: (address: string) => number): ReturnType<typeof qyRescue> => { const by = new Map<string, Set<string>>(); for (const x of l.links) if (x.to && gone.has(x.to)) (by.get(x.to) ?? by.set(x.to, new Set()).get(x.to)!).add(qySite(x.from)); return qyRescue([...by].map(([address, s]) => ({ address, linking: s.size, visits: visits(address) })), live); };
/** Needs at least two rivals' lists; with more, a website must link to as many as the register asks. */
export function qyListGap(mine: QyLinkList | undefined, rivals: ReadonlyMap<string, QyLinkList>): { least: number; sites: { site: string; rivals: string[] }[] } | null { if (!mine || rivals.size < 2) return null; const least = Math.min(rivals.size, QUERY_REG.links.gap_rivals); return { least, sites: qyLinkGap(new Set(mine.links.map((x) => qySite(x.from))), Object.fromEntries([...rivals].map(([n, l]) => [n, new Set(l.links.map((x) => qySite(x.from)))])), least) }; }

/** One kind of change on one day: how many own pages, a few of them, and their visits in as many whole days before and after. */
export interface QyOwnRow { day: string; what: QyOwnWhat; n: number; pages: { address: string; was: string; now: string }[]; visits: { days: number; before: number; after: number } | null }
export interface QySeenRival { rival: string; band: { month: string; band: number | null; before: number | null } | null; visits: { low: number; high: number; owners: number } | null; pages: { address: string; read: string | null; title?: string; heads?: string[]; built?: string[]; words?: number; status?: number }[]; changes: { address: string; day: string; what: string; was: string | null; now: string }[]; ads?: QyRivalAds | null; /** What moved between its last two lists of words. */ moves?: QyWordMoves | null }
/** A rival's ads in the public record of ads (services/query_rivals.py ads_of); null while nobody typed its name as an advertiser. */
export interface QyRivalAds { name: string; read: string | null; all: number; now: number; new: number; kinds: Record<string, number>; rows: { kind: "text" | "picture" | "video"; link: string; first: string; last: string; lands: string[]; low: number | null; high: number | null }[] }
export type QyWinWhy = "title" | "heads" | "band";
/** LynkQuery's own view of who would win a search, from pages it has read: the words in the title, in the headings, and how popular the
 *  website is. One best page for each website. It is a view with its reasons, never a search engine's order. */
export function qyWouldWin(word: string, pages: { site: string; address: string; title: string; heads: readonly string[]; band: number | null }[]): { site: string; address: string; points: number; why: QyWinWhy[] }[] {
  const w = [...new Set(qyNorm(word).split(" ").filter(Boolean))], best = new Map<string, { site: string; address: string; points: number; why: QyWinWhy[] }>(); if (!w.length) return [];
  for (const p of pages) {
    const has = (s: string): number => { const t = ` ${qyNorm(s).replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")} `; return w.filter((x) => (/[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff]/.test(x) ? t.includes(x) : t.includes(` ${x} `))).length; };
    const title = has(p.title), heads = has(p.heads.join(" ")); if (!title && !heads) continue;
    const pop = p.band === null ? 0 : Math.max(0, 30 - 5 * QUERY_REG.visits.bands.findIndex((b) => b === p.band)), points = Math.round((title * 50) / w.length) + Math.round((heads * 20) / w.length) + pop, why: QyWinWhy[] = [...(title === w.length ? ["title" as const] : []), ...(heads === w.length ? ["heads" as const] : []), ...(pop >= 20 ? ["band" as const] : [])], old = best.get(p.site);
    if (!old || points > old.points) best.set(p.site, { site: p.site, address: p.address, points, why });
  }
  return [...best.values()].sort((a, b) => b.points - a.points || (a.site < b.site ? -1 : 1));
}
