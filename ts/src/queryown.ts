/** Lists of links a business brings in from its own accounts and tools (Google Search Console and others), read on the device. Its own list
 *  shows who links to it, what was lost since the list before, and which gone pages others still point to; rivals' lists show who links to
 *  them and not to it. Every row is used or left out with its reason. */
import { QUERY_REG } from "./query.generated.js";
import type { QyOwnWhat } from "./queryrivals.js";
import { qyLinkGap, qyRescue } from "./querylinks.js";
import type { QyHome } from "./querylinks.js";
import { qyAddress, qyHost, qySite } from "./queryweb.js";
import { qyNorm } from "./querywords.js";
import { splitCsv } from "./statements.js";

export interface QyLink { from: string; to: string | null }
export interface QyLinkList { day: string; links: QyLink[]; before: QyLink[] | null }
const qoAddress = (s: string): string | null => { const x = s.trim(); if (!x || /\s|@/.test(x) || !/^(https?:\/\/)?[^/.]+\.[^/]+/i.test(x)) return null; const a = qyAddress(/^https?:/i.test(x) ? x : ["https", x].join("://")); return a && /\.[^.\d][^.]*$/.test(qyHost(a)) ? a : null; };

/** The rows of a links list. `own` is the website the links go to when it is the business's own list, null for a rival's. */
export function qyReadLinks(from: string | string[][], own: string | null): { links: QyLink[]; out: number; rows: number } {
  let rows: string[][];
  if (typeof from === "string") { const l = from.replace(/\r\n?/g, "\n").split("\n").filter((x) => x.trim()), sep = ["\t", ";", ","].find((c) => l.some((x) => x.includes(c))); rows = !sep ? l.map((x) => [x]) : sep === "," ? splitCsv(l.join("\n")) : l.map((x) => x.split(sep).map((c) => c.replace(/^"|"$/g, ""))); } else rows = from;
  const seen = new Set<string>(), links: QyLink[] = []; let out = 0, n = 0, begun = false;
  for (const r of rows) {
    const a = r.map(qoAddress).filter((x): x is string => x !== null), src = own === null ? a[0] : a.find((x) => qySite(x) !== own), to = own === null ? null : a.find((x) => qySite(x) === own) ?? null;
    if (!a.length && !begun) continue;   // titles above the table
    begun = true; n++; const k = `${src}\n${to}`; if (!src || seen.has(k) || links.length >= QUERY_REG.links.list_max) { out++; continue; } seen.add(k); links.push({ from: src, to });
  }
  return { links, out, rows: n };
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
export interface QySeenRival { rival: string; band: { month: string; band: number | null; before: number | null } | null; visits: { low: number; high: number; owners: number } | null; pages: { address: string; read: string | null; title?: string; heads?: string[]; words?: number; status?: number }[]; changes: { address: string; day: string; what: string; was: string | null; now: string }[] }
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
