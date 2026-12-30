/** LynkQuery's website check as the cloud runs it (services/query_check.py): pages are read one after another over hours or days, so each
 *  page is boiled down as soon as it arrives and the whole website is judged from what was kept. The same checks as on every screen
 *  (querycheck.ts); a page's text is not kept, only a mark that tells whether two pages say the same. */
import { QUERY_REG } from "./query.generated.js";
import { qyCheck, qyFacts, qyFirst, qyHealth, qyTwins, qyWhole, qyWeighed } from "./querycheck.js";
import { qyFrontCheck, qyOnce } from "./querysite.js";
import type { QyFacts, QyFinding, QyPage, QyRead, QySiteFacts } from "./querycheck.js";
import { qyChanges, qyOwnChanges } from "./queryrivals.js";
import { qyNorm } from "./querywords.js";
import type { QyChange, QyPrint, QySeenPage } from "./queryrivals.js";
import { qyAllowed, qyAddress, qyBuilt, qyEase, qyPageList, qyParts, qyRobots, qySite } from "./queryweb.js";
import { qyAttack } from "./querylinks.js";
import { QY_AUTO } from "./queryauto.js";
import { qyProve } from "./queryrank.js";
import type { QyDropRow, QyPair } from "./queryrank.js";
import type { QyHome } from "./querylinks.js";
import type { QyArrived } from "./querylinks.js";

const QN_MOVED = /^(url_|https$|status|hops$|loop$|temp_redirect$|redirect_to_http$)/;
const qnMark = (words: string[]): string => { const s = words.join(" ").toLowerCase(); let a = 0xdeadbeef, b = 0x41c6ce57, c = 0x811c9dc5, d = 0x9e3779b9; for (let i = 0; i < s.length; i++) { const x = s.charCodeAt(i); a = Math.imul(a ^ x, 2654435761); b = Math.imul(b ^ x, 1597334677); c = Math.imul(c ^ x, 0x01000193); d = Math.imul(d ^ x, 0x5bd1e995); d ^= d >>> 13; } return [s.length, a, b, c, d].map((x) => (x >>> 0).toString(36)).join("-"); };

/** One page, small enough to keep. A page that sends people on is judged by its address and its way only: what they then see is another page. */
export function qyKeep(r: QyRead, robots_text: string | null = null): QyPage {
  const moved = r.hops > 0, p = qyFacts(moved ? { ...r, html: "" } : r, robots_text === null ? null : qyRobots(robots_text, "Googlebot"));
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
/** The same in two parts, for websites of any size: what a page shows by itself is asked when it is read, and here only what is known once
 *  all pages are there. `base` holds the sums of the first part. Both parts together give what qyFinish gives. */
export function qyAcross(pages: (Omit<QyPage, "facts" | "data"> & { /** What the service found when it looked at the files and other websites this page leads to. */ filed?: QyFacts })[], site: QySiteFacts, front: string, base: { asked: number; lost: number }, limits: Record<string, number> = {}): { findings: QyFinding[]; health: number | null; asked: number; /** Each page that opens: how many own pages link to it, and how many taps it is from the start (null: no way there). */ web: [address: string, links: number, taps: number | null][]; /** Own pages that say nearly the same, together. */ twins: string[][] } {
  const all: QyPage[] = pages.map(({ filed, ...p }) => ({ ...p, facts: { ...filed }, data: [] })), read = qyWhole(all, site, front), whole: QyFacts = all.length ? read : { site_robots_5xx: read["site_robots_5xx"] ?? 0 }, web = all.filter((p) => p.status >= 200 && p.status < 400 && !p.hops).map((p): [string, number, number | null] => (p.facts["links_in"] === undefined ? [p.address, all.filter((x) => x !== p && x.own.includes(qyAddress(p.address)!)).length, 0] : [p.address, p.facts["links_in"], p.facts["depth"] ?? null])), findings: QyFinding[] = []; let { asked, lost } = base;
  // pages the robots file closes were never read: that they are closed, and whether the page list names them, is all that is known
  const rules = qyRobots(site.robots_text, "Googlebot"), listed = new Set((site.list ?? []).map((x) => qyAddress(x.address) ?? x.address)), shut = (site.closed ?? []).filter((a) => !qyAllowed(rules, a)).map((a): readonly [QyFacts, string] => [{ robots_blocked: 1, ...(site.list ? { sitemap_blocked: listed.has(a) ? 1 : 0 } : {}) }, a]);
  for (const [f, a] of [...all.map((p) => [p.facts, p.address] as const), ...shut, [whole, front] as const]) { const r = qyCheck(f, a, [], limits); asked += r.asked; lost += qyWeighed(r.findings); for (const x of r.findings) findings.push(x); }
  return { web, twins: qyTwins(all), findings, asked, health: asked ? Math.max(0, Math.floor(((asked - Math.min(asked, lost)) * 100) / asked)) : null };
}
/** What a page plan keeps of a page: its language, headings and length. */
export function qyOutline(html: string): { lang: string; headings: string[]; words: number; kinds: string[]; pics: number; paras: number } {
  const p = qyParts(html), h = p.tags.filter((t) => /^h[1-6]$/.test(t.name) && t.text).map((t) => t.text.slice(0, 200)); return { lang: (p.tags.find((t) => t.name === "html")?.attrs["lang"] ?? "").toLowerCase().split("-")[0]!, headings: [...new Set(h)].slice(0, 60), words: p.words.length, pics: p.tags.filter((t) => t.name === "img").length, paras: p.tags.filter((t) => t.name === "p" && t.text).length, kinds: qyFacts({ address: "https://page.example/", status: 200, hops: 0, headers: {}, ms: 0, html }).data.map((d) => d.type).filter((x, i, l) => l.indexOf(x) === i).slice(0, 20) };
}
/** What is kept of a rival's page, and what changed since the time before. */
export function qySeenNow(j: { address: string; status: number; hops: number; html: string; old: (QySeenPage & { heads: string[] }) | null }): { page: QySeenPage & { heads: string[] }; changes: QyChange[] } {
  const p = qyFacts({ address: j.address, status: j.status, hops: j.hops, html: j.html, headers: {}, ms: 0 }), page = { address: j.address, status: j.status, hops: j.hops, hidden: p.hidden, title: p.title.slice(0, 300), words: p.words.length, linking: 0, main: p.main, heads: j.html ? qyOutline(j.html).headings : [], ...(j.html ? { ...qyEase(qyParts(j.html)), built: qyBuilt(qyParts(j.html)) } : {}) };
  return { page, changes: qyChanges(j.old, page) };
}
/** One page that links to the business: does it still link, with which words, hidden or not, to how many other websites, and does it have
 *  anything to do with the business's own words. `topic` is null when the business follows no word and gave no name. */
export function qyLinked(html: string, address: string, to: string, words: readonly string[]): { links: boolean; anchor: string; hidden: boolean; outside: number; topic: boolean | null; mark: string } {
  const p = qyParts(html), at = (h: string): string => { try { const u = new URL(h, address); return /^https?:$/.test(u.protocol) ? qySite(u.href) : ""; } catch { return ""; } }, own = qySite(address), all = p.tags.filter((t) => t.name === "a" && t.attrs["href"]).map((t) => ({ t, site: at(t.attrs["href"]!) })), me = all.find((x) => x.site === to)?.t;
  const flat = (s: string): string => ` ${qyNorm(s).replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")} `, text = flat(p.words.join(" ")), w = words.map((x) => flat(x).trim()).filter(Boolean);
  return { links: !!me, anchor: me ? qyNorm(me.text).slice(0, 120) : "", hidden: !!me && ("hidden" in me.attrs || /display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0(?![.\d])|text-indent\s*:\s*-\d{3}/i.test(me.attrs["style"] ?? "")), outside: new Set(all.map((x) => x.site).filter((x) => x && x !== own)).size, topic: w.length ? w.some((x) => (/[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff]/.test(x) ? text.includes(x) : text.includes(` ${x} `))) : null, mark: p.words.length >= 30 ? qnMark(p.words) : "" };
}
export type QyJob = { do: "linked"; html: string; address: string; to: string; words: string[] } | { do: "attack"; links: QyArrived[] } | { do: "fall"; rows: QyDropRow[] } | { do: "lost"; broken: { address: string; linking: number; visits: number }[]; live: QyHome[] } | { do: "publish"; read: QyRead } | { do: "paid"; paid: { word: string; spend: number }[]; own: { word: string; position_x10: number }[] } | { do: "proof"; changed: QyPair[]; same: QyPair[] } | { do: "front"; read: QyRead; most: number } | { do: "once"; read: QyRead } | ({ do: "seen" } & Parameters<typeof qySeenNow>[0]) | { do: "outline"; html: string } | { do: "pages"; /** For the website's own search box: how many letters of each page to keep. */ list?: number; reads: QyRead[]; robots_text: string | null; names?: { to: string; words: string }[]; /** The page at the check before, and where its address leads now. */ was?: QyPrint | null; to?: string; /** The business's own checks. */ rules?: QyRule[]; /** The business's own lengths for titles and descriptions. */ limits?: Record<string, number>; /** Also say which checks could be asked of the page. */ asked?: boolean } | { do: "list"; xml: string } | { do: "robots"; text: string } | { do: "finish"; pages: Omit<QyPage, "facts" | "data">[]; site: QySiteFacts; front: string; base: { asked: number; lost: number }; limits?: Record<string, number> };
/** A business's own checks: which of its rules this page falls under, and which it breaks. Small and capital letters are the same, and so is any space. */
export function qyRules(html: string, drawn: string | undefined, path: string, rules: readonly QyRule[]): { asked: number[]; broken: number[]; taken: [id: number, value: string][] } {
  const flat = (x: string): string => x.normalize("NFKC").toLowerCase().replace(/\s+/g, " "), mine = rules.filter((x) => path.startsWith(x.part)), code = mine.some((x) => x.how.endsWith("code")) ? flat(drawn === undefined ? html : `${html} ${drawn}`) : "", said = mine.some((x) => !x.how.endsWith("code")) ? flat(qyParts(drawn ?? html).text) : "";
  /* what stands between two marks, first as people read it, then in the page's code */
  const R = QUERY_REG.rules, seen = mine.some((x) => x.how === "take") ? [qyParts(drawn ?? html).text, drawn ?? html].map((x) => x.normalize("NFKC").replace(/\s+/g, " ")) : [], taken = mine.filter((x) => x.how === "take").flatMap((x): [number, string][] => { const [a, b] = x.words.split(R.gap) as [string, string]; for (const s of seen) { const l = s.toLowerCase(), i = l.indexOf(a.toLowerCase()), j = i < 0 ? -1 : l.indexOf(b.toLowerCase(), i + a.length); if (l.length === s.length && j > 0) { const v = s.slice(i + a.length, j).trim().slice(0, R.taken_letters); if (v) return [[x.id, v]]; } } return []; }), has = new Set(taken.map((x) => x[0]));
  return { taken, asked: mine.map((x) => x.id), broken: mine.filter((x) => (x.how === "take" ? !has.has(x.id) : (x.how.endsWith("code") ? code : said).includes(flat(x.words).trim()) === x.how.startsWith("not_"))).map((x) => x.id) };
}
export interface QyRule { id: number; part: string; how: string; words: string }
/** One job in, one answer out. A page that breaks the reader gives null and never stops the others. */
export function qyJob(j: QyJob): unknown {
  if (j.do === "pages") return j.reads.map((r) => { try { const later = r.rendered === undefined ? {} : { later: qyFacts({ ...r, html: r.rendered, rendered: undefined }).own }; const p = qyKeep(r, j.robots_text); if (!j.names) return p; const seen = j.list && r.status === 200 && !r.hops && !p.hidden ? { list: { heads: qyOutline(r.rendered ?? r.html).headings.join(" · ").slice(0, 1_000), text: qyParts(r.rendered ?? r.html).words.join(" ").slice(0, j.list) } } : {}; const c = qyCheck(p.facts, p.address, p.data, j.limits); const kept = qyOwnChanges(j.was ?? null, { status: p.status, hops: p.hops, hidden: p.hidden, title: p.title.slice(0, 300), desc: p.desc.slice(0, 600), h1: p.h1.slice(0, 300), words: Number(p.facts["words"] ?? 0), out: p.own.length, main: p.main, drawn: r.rendered !== undefined, to: j.to ?? "", ...(p.away ? { away: p.away } : {}), kinds: [...new Set(p.data.map((x) => x.type))].sort(), ...(r.html && !r.hops ? { sum: qnMark(qyParts(r.rendered ?? r.html).core) } : {}), ...(r.html ? qyEase(qyParts(r.rendered ?? r.html)) : {}) }); return { ...p, away: undefined, kept, inside: qyInsidePage(r, j.names), found: { findings: c.findings, asked: c.asked, lost: qyWeighed(c.findings) }, ...seen, ...later, ...(j.asked ? { asked: QUERY_REG.checks.filter((x) => p.facts[x.fact] !== undefined).map((x) => x.id) } : {}), ...(j.rules?.length && r.status === 200 && !r.hops ? { rules: qyRules(r.html, r.rendered, new URL(r.address).pathname, j.rules) } : {}) }; } catch { return null; } });
  if (j.do === "linked") return qyLinked(j.html, j.address, j.to, j.words);
  if (j.do === "attack") return qyAttack(j.links);
  if (j.do === "fall") return QY_AUTO.fall(j.rows);
  if (j.do === "lost") return QY_AUTO.lost_links(j.broken, j.live);
  if (j.do === "paid") return QY_AUTO.free_and_paid(j.paid, j.own);
  if (j.do === "publish") return QY_AUTO.before_publish(j.read);
  if (j.do === "proof") return qyProve(j.changed, j.same);
  if (j.do === "once") return qyOnce(j.read);
  if (j.do === "front") return qyFrontCheck(j.read, j.most);
  if (j.do === "seen") return qySeenNow(j);
  if (j.do === "outline") return qyOutline(j.html);
  if (j.do === "list") return qyPageList(j.xml);
  if (j.do === "robots") return { lists: qyRobots(j.text).lists };
  return qyAcross(j.pages, j.site, j.front, j.base, j.limits);
}
