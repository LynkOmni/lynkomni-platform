/** LynkQuery's view of rivals and of moving websites (improvements 23 to 31, 44, 56; tasks QRY-09, QRY-10, QRY-12 to QRY-14, QRY-23).
 *  Rivals' figures are always estimates with a range. Ads come only from public ad libraries, and spend that nobody published
 *  says no data. */
import { QUERY_REG } from "./query.generated.js";
import { qyRound } from "./querywords.js";
import { QyNearest, qyOneStep } from "./querylinks.js";
import type { QyHome } from "./querylinks.js";

/** Whole parts that add up to exactly the total: what is left goes to the largest remainders. */
export function qyParts100(v: number[], total = 10_000): number[] {
  const sum = v.reduce((a, b) => a + b, 0); if (!sum) return v.map(() => 0);
  const out = v.map((x) => Math.floor((x * total) / sum)), left = total - out.reduce((a, b) => a + b, 0), order = v.map((x, i) => ({ i, r: (x * total) % sum })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (let i = 0; i < left; i++) out[order[i]!.i]!++; return out;
}
/** A name a person typed ("Good Oven") is this rival's website (good-oven.example) only when the letters are the very same; never a guess. */
export function qySameRival(name: string, rival: string): boolean { const f = (x: string): string => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ""), n = f(name); return !!n && (n === f(rival) || n === f(rival.split(".")[0]!)); }
export interface QyRivalWord { word: string; value: number; position: number }
/** Words rivals are found for and you are not: each once, with who has it, the most valuable first. */
export function qyWordGap(mine: Set<string>, rivals: Record<string, QyRivalWord[]>): { word: string; value: number; rivals: string[] }[] {
  const by = new Map<string, { value: number; rivals: string[] }>();
  for (const [r, l] of Object.entries(rivals)) for (const w of l) { if (mine.has(w.word)) continue; const x = by.get(w.word); if (!x) by.set(w.word, { value: w.value, rivals: [r] }); else { x.value = Math.max(x.value, w.value); if (!x.rivals.includes(r)) x.rivals.push(r); } }
  return [...by].map(([word, x]) => ({ word, ...x })).sort((a, b) => b.value - a.value || (a.word < b.word ? -1 : 1));
}
/** A website's visits as a range, from its popularity band and owners who shared their own figures in that band. Too few owners: no data. */
export function qyVisits(band: number | null, known: { band: number; visits: number }[]): { low: number; high: number; owners: number; estimate: true } | null {
  if (band === null) return null; const v = known.filter((k) => k.band === band).map((k) => k.visits).sort((a, b) => a - b); if (v.length < QUERY_REG.visits.known_min) return null;
  const at = (p: number): number => v[Math.min(v.length - 1, Math.floor((v.length * p) / 10))]!; return { low: at(1), high: at(9), owners: v.length, estimate: true };
}
/** Shares of a market: every website once, brands of one owner together, exactly 100 percent (10,000 parts). */
export function qyShares(sites: { site: string; owner: string; visits: number }[]): { owner: string; visits: number; share_bp: number; sites: string[] }[] {
  const seen = new Set<string>(), by = new Map<string, { visits: number; sites: string[] }>();
  for (const s of sites) { const k = s.site.toLowerCase().replace(/^www\./, ""); if (seen.has(k)) continue; seen.add(k); const o = by.get(s.owner) ?? { visits: 0, sites: [] }; o.visits += s.visits; o.sites.push(k); by.set(s.owner, o); }
  const rows = [...by].map(([owner, x]) => ({ owner, ...x })).sort((a, b) => b.visits - a.visits || (a.owner < b.owner ? -1 : 1)), p = qyParts100(rows.map((r) => r.visits)); return rows.map((r, i) => ({ ...r, share_bp: p[i]! }));
}

export interface QySeenPage { address: string; status: number; hops: number; hidden: boolean; title: string; words: number; linking: number; main: string | null; per?: number | null; video?: boolean; built?: string[] }
export type QyChange = "gone" | "moved" | "hidden" | "main_address_changed" | "title_changed" | "text_cut" | "links_lost" | "new" | "back";
export function qyChanges(old: QySeenPage | null, now: QySeenPage): QyChange[] {
  if (!old) return ["new"]; const out: QyChange[] = [], ok = (p: QySeenPage): boolean => p.status > 0 && p.status < 400;
  if (ok(old) && !ok(now)) return ["gone"]; if (!ok(old) && ok(now)) out.push("back"); if (now.hops > 0 && old.hops === 0) out.push("moved"); if (now.hidden && !old.hidden) out.push("hidden"); if (now.main !== old.main) out.push("main_address_changed"); if (now.title !== old.title) out.push("title_changed");
  if (now.words * 100 < old.words * 60) out.push("text_cut"); if (now.linking * 100 < old.linking * 70) out.push("links_lost"); return out;
}
/** What is kept of a page of the business's own website from one check to the next, and what a person would want to know that changed. */
export interface QyPrint { status: number; hops: number; hidden: boolean; title: string; desc: string; h1: string; words: number; out: number; main: string | null; drawn: boolean; to: string; /** Words in a sentence, times ten, and whether a film stands on it (queryweb.ts qyEase). */ per?: number | null; video?: boolean; /** A mark of the text without menus, and since when it is the same (kept by services/query_check.py). */ sum?: string; since?: string; /** Other websites it links to, and the kinds of page data on it. A print from before they were kept has none. */ away?: string[]; kinds?: string[] }
export type QyOwnWhat = "gone" | "back" | "moved" | "hidden" | "shown" | "main_address_changed" | "title_changed" | "desc_changed" | "heading_changed" | "text_cut" | "text_much" | "links_cut" | "links_new" | "data_changed" | "taken" | "robots_changed" | "robots_closed" | "list_changed" | "new";
/** `print` null keeps the one before: a server that fails for a moment is no change. A page read once with its scripts and once without
 *  is not compared, because the difference would be ours and not the website's. */
export function qyOwnChanges(old: QyPrint | null, now: QyPrint): { print: QyPrint | null; changes: { what: QyOwnWhat; was: string; now: string }[] } {
  const one = (what: QyOwnWhat, was = "", is = ""): { what: QyOwnWhat; was: string; now: string } => ({ what, was, now: is }), gone = now.status === 404 || now.status === 410, rule = QUERY_REG.own_changes;
  if (!gone && (now.status < 200 || now.status >= 400)) return { print: null, changes: [] };
  if (gone) return old ? { print: { ...old, status: now.status }, changes: old.status < 400 ? [one("gone")] : [] } : { print: null, changes: [] };
  if (!old) return { print: now, changes: now.hops ? [] : [one("new")] };
  if (now.hops) return { print: { ...old, status: 200, hops: now.hops, to: now.to }, changes: old.hops && old.to === now.to ? [] : [one("moved", "", now.to)] };
  if (old.hops || old.status >= 400) return { print: now, changes: [one("back")] };
  if (old.drawn !== now.drawn) return { print: now, changes: [] };
  const l: { what: QyOwnWhat; was: string; now: string }[] = [];
  if (now.hidden !== old.hidden) l.push(one(now.hidden ? "hidden" : "shown")); if (now.main !== old.main) l.push(one("main_address_changed", old.main ?? "", now.main ?? ""));
  if (now.title !== old.title) l.push(one("title_changed", old.title, now.title)); if (now.desc !== old.desc) l.push(one("desc_changed", old.desc, now.desc)); if (now.h1 !== old.h1) l.push(one("heading_changed", old.h1, now.h1));
  if (old.words >= rule.words_from && now.words * 100 < old.words * rule.words_left_pct) l.push(one("text_cut")); if (old.out >= rule.links_from && now.out * 100 < old.out * rule.links_left_pct) l.push(one("links_cut"));
  if (old.away && now.away) { const more = now.away.filter((x) => !old.away!.includes(x)); if (more.length) l.push(one("links_new", "", more.slice(0, 5).join(", ") + (more.length > 5 ? " …" : ""))); }
  if (old.kinds && now.kinds && old.kinds.join() !== now.kinds.join()) l.push(one("data_changed", old.kinds.join(", "), now.kinds.join(", ")));
  return { print: now, changes: l };
}
const QY_STRONG: QyChange[] = ["gone", "hidden", "moved", "main_address_changed", "text_cut", "links_lost", "title_changed"];
export interface QyRivalRow { address: string; before: number; after: number; changes: { day: string; what: QyChange }[]; fell_from: string }
/** Why a rival fell: each page's loss, the change seen just before it, and "not known" when none was seen. The figures are estimates. */
export function qyRivalFall(rows: QyRivalRow[]): { lost: number; lost_pct: number; pages: { address: string; lost: number; share_bp: number; day: string; cause: QyChange | "not_known"; proof: string }[]; estimate: true } {
  const all = rows.reduce((s, r) => s + r.before, 0), now = rows.reduce((s, r) => s + r.after, 0), down = rows.filter((r) => r.after < r.before).sort((a, b) => b.before - b.after - (a.before - a.after) || (a.address < b.address ? -1 : 1)), p = qyParts100(down.map((r) => r.before - r.after));
  return { lost: all - now, lost_pct: all ? qyRound((all - now) * 100, all) : 0, estimate: true, pages: down.map((r, i) => {
    const near = r.changes.filter((c) => c.what !== "new" && c.what !== "back" && c.day <= r.fell_from && Date.parse(r.fell_from) - Date.parse(c.day) <= 28 * 86_400_000).sort((a, b) => QY_STRONG.indexOf(a.what) - QY_STRONG.indexOf(b.what) || (a.day < b.day ? 1 : -1))[0];
    return { address: r.address, lost: r.before - r.after, share_bp: p[i]!, day: r.fell_from, cause: near?.what ?? "not_known", proof: near ? `${near.what} seen ${near.day}` : "" }; }) };
}

export interface QyAdvert { library: string; rival: string; text: string; country: string; first: string; last: string; spend: { low: number; high: number; currency: string } | null }
export function qyAdverts(rows: QyAdvert[], from: string, to: string): { adverts: (Omit<QyAdvert, "country" | "library"> & { countries: string[]; libraries: string[]; months: string[] })[]; refused: number } {
  const ok = new Set<string>(QUERY_REG.adverts.libraries), by = new Map<string, ReturnType<typeof qyAdverts>["adverts"][number]>(); let refused = 0;
  for (const r of rows) {
    if (!ok.has(r.library) || r.first > r.last) { refused++; continue; } if (r.last < from || r.first > to) continue;
    const k = `${r.rival}\n${r.text.replace(/\s+/g, " ").trim()}`, x = by.get(k);
    if (!x) by.set(k, { rival: r.rival, text: r.text.replace(/\s+/g, " ").trim(), first: r.first, last: r.last, spend: r.spend, countries: [r.country], libraries: [r.library], months: [] });
    else { if (r.first < x.first) x.first = r.first; if (r.last > x.last) x.last = r.last; if (!x.countries.includes(r.country)) x.countries.push(r.country); if (!x.libraries.includes(r.library)) x.libraries.push(r.library); if (!r.spend || !x.spend || r.spend.currency !== x.spend.currency) x.spend = null; else x.spend = { low: x.spend.low + r.spend.low, high: x.spend.high + r.spend.high, currency: x.spend.currency }; }
  }
  for (const x of by.values()) { let m = (x.first < from ? from : x.first).slice(0, 7); const end = (x.last > to ? to : x.last).slice(0, 7); while (m <= end) { x.months.push(m); const y = Number(m.slice(0, 4)), n = Number(m.slice(5)); m = n === 12 ? `${y + 1}-01` : `${y}-${String(n + 1).padStart(2, "0")}`; } x.countries.sort(); x.libraries.sort(); }
  return { adverts: [...by.values()].sort((a, b) => (a.first < b.first ? -1 : a.first > b.first ? 1 : a.text < b.text ? -1 : 1)), refused };
}

/** A move to new addresses: each old address to its new home in one step. What has no sure home waits for a person; nothing is sent to the front page to hide it. */
export function qyMove(old: { address: string; title?: string }[], homes: QyHome[], before: Map<string, string> = new Map(), by_hand: Map<string, string> = new Map()): { map: Map<string, string>; ask: string[]; circles: string[] } {
  const near = new QyNearest(homes), live = new Set(homes.map((h) => h.address)), first = new Map(before), ask: string[] = [];
  for (const o of old) { if (live.has(o.address) && !by_hand.has(o.address)) continue; const h = by_hand.get(o.address), x = h && live.has(h) ? h : near.find(o.address, o.title)?.address; if (x) first.set(o.address, x); else if (!before.has(o.address)) ask.push(o.address); }
  for (const a of live) first.delete(a); const r = qyOneStep(first); return { ...r, map: new Map([...r.map].filter(([, t]) => live.has(t))), ask: [...ask, ...[...r.map].filter(([, t]) => !live.has(t)).map(([f]) => f)].filter((x, i, l) => l.indexOf(x) === i) };
}
export interface QyMergePage { address: string; title: string; mark: string; value: number; useful: boolean }
/** Joining websites: pages with the same content share the best one's new home, every useful page has exactly one, and the rest are listed. */
export function qyMerge(pages: QyMergePage[], host: string): { homes: Map<string, string>; dropped: string[]; joined: number } {
  const by = new Map<string, QyMergePage[]>(), homes = new Map<string, string>(), taken = new Set<string>(), dropped: string[] = []; let joined = 0;
  for (const p of pages) { if (!p.useful) { dropped.push(p.address); continue; } const l = by.get(p.mark); if (l) l.push(p); else by.set(p.mark, [p]); }
  const groups = [...by.values()].map((l) => l.sort((a, b) => b.value - a.value || (a.address < b.address ? -1 : 1))).sort((a, b) => b[0]!.value - a[0]!.value || (a[0]!.address < b[0]!.address ? -1 : 1));
  for (const g of groups) { const path = new URL(g[0]!.address).pathname; let to = "https://" + host + path, n = 2; while (taken.has(to)) to = `${"https://" + host}${path.replace(/\/$/, "")}-${n++}`; taken.add(to); for (const p of g) homes.set(p.address, to); joined += g.length - 1; }
  return { homes, dropped, joined };
}
