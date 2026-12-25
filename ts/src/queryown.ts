/** Lists of links a business brings in from its own accounts and tools (Google Search Console and others), read on the device. Its own list
 *  shows who links to it, what was lost since the list before, and which gone pages others still point to; rivals' lists show who links to
 *  them and not to it. Every row is used or left out with its reason. */
import { QUERY_REG } from "./query.generated.js";
import { qyLinkGap, qyRescue } from "./querylinks.js";
import type { QyHome } from "./querylinks.js";
import { qyAddress, qyHost, qySite } from "./queryweb.js";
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
