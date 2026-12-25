/** LynkQuery's website check as the cloud runs it (services/query_check.py): pages are read one after another over hours or days, so each
 *  page is boiled down as soon as it arrives and the whole website is judged from what was kept. The same checks as on every screen
 *  (querycheck.ts); a page's text is not kept, only a mark that tells whether two pages say the same. */
import { qyCheck, qyFacts, qyFirst, qyHealth, qyWhole } from "./querycheck.js";
import { qyFrontCheck } from "./querysite.js";
import type { QyFacts, QyFinding, QyPage, QyRead, QySiteFacts } from "./querycheck.js";
import { qyChanges } from "./queryrivals.js";
import { qyNorm } from "./querywords.js";
import type { QyChange, QySeenPage } from "./queryrivals.js";
import { qyPageList, qyParts, qyRobots } from "./queryweb.js";

const QN_MOVED = /^(url_|https$|status|hops$|loop$|temp_redirect$|redirect_to_http$)/;
const qnMark = (words: string[]): string => { const s = words.join(" ").toLowerCase(); let a = 0xdeadbeef, b = 0x41c6ce57, c = 0x811c9dc5, d = 0x9e3779b9; for (let i = 0; i < s.length; i++) { const x = s.charCodeAt(i); a = Math.imul(a ^ x, 2654435761); b = Math.imul(b ^ x, 1597334677); c = Math.imul(c ^ x, 0x01000193); d = Math.imul(d ^ x, 0x5bd1e995); d ^= d >>> 13; } return [s.length, a, b, c, d].map((x) => (x >>> 0).toString(36)).join("-"); };

/** One page, small enough to keep. A page that sends people on is judged by its address and its way only: what they then see is another page. */
export function qyKeep(r: QyRead, robots_text: string | null = null): QyPage {
  const moved = r.hops > 0, p = qyFacts(moved ? { ...r, html: "" } : r, robots_text === null ? null : qyRobots(robots_text));
  if (moved) { const facts: QyFacts = {}; for (const [k, v] of Object.entries(p.facts)) if (QN_MOVED.test(k)) facts[k] = v; return { ...p, facts, title: "", desc: "", h1: "", words: [], mark: "", main: null, own: [], hl: [], data: [], hidden: false }; }
  return { ...p, words: p.words.length ? [qnMark(p.words)] : [] };
}
/** Other own pages this page names without linking to them. Their names are the first part of their titles, of two words or more. */
export function qyInsidePage(r: QyRead, names: { to: string; words: string }[]): { to: string; words: string }[] {
  if (r.status !== 200 || r.hops) return []; const p = qyFacts(r), own = new Set(p.own), text = ` ${qyNorm(p.words.join(" ")).replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")} `, said = new Set<string>(); if (p.hidden) return [];
  return names.map((n) => ({ to: n.to, words: qyNorm(n.words).replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim() })).filter((n) => { const ok = n.words.includes(" ") && n.to !== r.address && !own.has(n.to) && !said.has(n.words) && text.includes(` ${n.words} `); if (ok) said.add(n.words); return ok; }).slice(0, 5);
}
export interface QyResult { health: number | null; asked: number; pages: number; findings: QyFinding[] }
/** The whole website once every page has been read. `visits` says how many people came to each path lately. */
export function qyFinish(pages: QyPage[], site: QySiteFacts, front: string, visits: Record<string, number> = {}): QyResult {
  const all = pages.map((p) => ({ ...p, facts: { ...p.facts } })), whole = qyWhole(all, site, front), r = [...all.map((p) => qyCheck(p.facts, p.address, p.data)), qyCheck(whole, front)];
  return { health: qyHealth(r), asked: r.reduce((n, x) => n + x.asked, 0), pages: pages.length, findings: qyFirst(r.flatMap((x) => x.findings), (a) => { try { return visits[new URL(a).pathname] ?? 0; } catch { return 0; } }) };
}
/** What a page plan keeps of a page: its language, headings and length. */
export function qyOutline(html: string): { lang: string; headings: string[]; words: number; kinds: string[] } {
  const p = qyParts(html), h = p.tags.filter((t) => /^h[1-6]$/.test(t.name) && t.text).map((t) => t.text.slice(0, 200)); return { lang: (p.tags.find((t) => t.name === "html")?.attrs["lang"] ?? "").toLowerCase().split("-")[0]!, headings: [...new Set(h)].slice(0, 60), words: p.words.length, kinds: qyFacts({ address: "https://page.example/", status: 200, hops: 0, headers: {}, ms: 0, html }).data.map((d) => d.type).filter((x, i, l) => l.indexOf(x) === i).slice(0, 20) };
}
/** What is kept of a rival's page, and what changed since the time before. */
export function qySeenNow(j: { address: string; status: number; hops: number; html: string; old: (QySeenPage & { heads: string[] }) | null }): { page: QySeenPage & { heads: string[] }; changes: QyChange[] } {
  const p = qyFacts({ address: j.address, status: j.status, hops: j.hops, html: j.html, headers: {}, ms: 0 }), page = { address: j.address, status: j.status, hops: j.hops, hidden: p.hidden, title: p.title.slice(0, 300), words: p.words.length, linking: 0, main: p.main, heads: j.html ? qyOutline(j.html).headings : [] };
  return { page, changes: qyChanges(j.old, page) };
}
export type QyJob = { do: "front"; read: QyRead; most: number } | ({ do: "seen" } & Parameters<typeof qySeenNow>[0]) | { do: "outline"; html: string } | { do: "pages"; reads: QyRead[]; robots_text: string | null; names?: { to: string; words: string }[] } | { do: "list"; xml: string } | { do: "robots"; text: string } | { do: "finish"; pages: QyPage[]; site: QySiteFacts; front: string; visits: Record<string, number> };
/** One job in, one answer out. A page that breaks the reader gives null and never stops the others. */
export function qyJob(j: QyJob): unknown {
  if (j.do === "pages") return j.reads.map((r) => { try { return j.names ? { ...qyKeep(r, j.robots_text), inside: qyInsidePage(r, j.names) } : qyKeep(r, j.robots_text); } catch { return null; } });
  if (j.do === "front") return qyFrontCheck(j.read, j.most);
  if (j.do === "seen") return qySeenNow(j);
  if (j.do === "outline") return qyOutline(j.html);
  if (j.do === "list") return qyPageList(j.xml);
  if (j.do === "robots") return { lists: qyRobots(j.text).lists };
  return qyFinish(j.pages, j.site, j.front, j.visits);
}
