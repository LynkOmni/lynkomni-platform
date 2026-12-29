/** What changed, in one list, and which pages bring people. Every line comes from something LynkQuery really read or counted; a word that
 *  moved less than the business's own limit is not news. */
import { QUERY_REG } from "./query.generated.js";
import { qyParts100 } from "./queryrivals.js";
import type { QyOwnRow, QySeenRival } from "./queryown.js";

export type QyNewsItem = { kind: "place"; day: string; word: string; from: number; to: number } | { kind: "rival"; day: string; rival: string; what: string; address: string } | { kind: "check"; day: string; new: number; fixed: number; back: number } | { kind: "lost"; day: string; n: number } | { kind: "rule"; day: string; words: string; broken: number; pages: number } | { kind: "speed"; day: string; level: string } | { kind: "goal"; day: string; name: string; state: "reached" | "missed" } | { kind: "rising"; day: string; word: string } | { kind: "wrong"; day: string; assistant: string; fact: string } | { kind: "own"; day: string; n: number } | { kind: "engine"; day: string; name: string } | { kind: "page"; day: string; path: string; up: boolean; from: number; to: number } | { kind: "arrived"; day: string; n: number } | { kind: "group"; day: string; name: string; from: number; to: number };
export interface QyNewsIn { /** The business's own groups of pages: visits in 28 days and in the 28 before. */ groups?: readonly { name: string; from: number; to: number }[]; /** Pages whose visits from search changed by more than chance explains, and how many words are new in search. */ pages?: readonly { path: string; up: boolean; from: number; to: number }[]; arrived?: number; /** Pages feel slower than in the month before. */ slower?: string | null; own?: readonly QyOwnRow[]; /** The business's own checks that pages break. */ rules?: { day: string; words: string; broken: number; pages: number }[]; engine?: readonly { name: string; begin: string }[]; today: string; limit: number; words: readonly { word: string; now: number; before: number }[]; rivals: readonly QySeenRival[]; check: { day: string; new: number; fixed: number; back: number } | null; lost: { day: string; n: number } | null; goals: readonly { name: string; state: string; day: string }[]; rising: readonly { word: string; day: string }[]; wrong: readonly { assistant: string; fact: string; day: string }[] }
/** A change of visits that chance alone hardly explains; the rule of catalog/query.v1.json page_search. */
export const qyRealChange = (now: number, before: number): boolean => { const d = Math.abs(now - before); return d >= QUERY_REG.page_search.least && d * d > 4 * (now + before); };
/** Places are in tenths: a move of three places is 30. The newest first; on one day, what is about the business itself before rivals. */
export function qyWhatChanged(x: QyNewsIn): QyNewsItem[] {
  const order: QyNewsItem["kind"][] = ["wrong", "group", "page", "place", "goal", "speed", "check", "rule", "own", "engine", "lost", "arrived", "rising", "rival"], l: QyNewsItem[] = [
    ...x.words.filter((w) => w.now > 0 && w.before > 0 && Math.abs(w.now - w.before) >= x.limit * 10).sort((a, b) => Math.abs(b.now - b.before) - Math.abs(a.now - a.before) || (a.word < b.word ? -1 : 1)).map((w) => ({ kind: "place" as const, day: x.today, word: w.word, from: w.before, to: w.now })),
    ...x.rivals.flatMap((r) => r.changes.map((c) => ({ kind: "rival" as const, day: c.day, rival: r.rival, what: c.what, address: c.address }))), ...(x.check && (x.check.new || x.check.fixed || x.check.back) ? [{ kind: "check" as const, ...x.check }] : []), ...(x.lost?.n ? [{ kind: "lost" as const, ...x.lost }] : []),
    ...[...(x.own ?? []).reduce((m, r) => m.set(r.day, Math.max(m.get(r.day) ?? 0, r.n)), new Map<string, number>())].map(([day, n]) => ({ kind: "own" as const, day, n })),
    ...(x.groups ?? []).filter((g) => qyRealChange(g.to, g.from)).sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from) || (a.name < b.name ? -1 : 1)).slice(0, 3).map((g) => ({ kind: "group" as const, day: x.today, ...g })),
    ...(x.pages ?? []).map((p) => ({ kind: "page" as const, day: x.today, ...p })), ...(x.arrived ? [{ kind: "arrived" as const, day: x.today, n: x.arrived }] : []),
    ...(x.slower ? [{ kind: "speed" as const, day: x.today, level: x.slower }] : []),
    ...(x.rules ?? []).filter((r) => r.broken > 0).map((r) => ({ kind: "rule" as const, ...r })),
    ...(x.engine ?? []).map((e) => ({ kind: "engine" as const, day: e.begin, name: e.name })),
    ...x.goals.filter((g): g is { name: string; state: "reached" | "missed"; day: string } => g.state === "reached" || g.state === "missed").map((g) => ({ kind: "goal" as const, ...g })), ...x.rising.map((r) => ({ kind: "rising" as const, word: r.word, day: r.day })), ...x.wrong.map((w) => ({ kind: "wrong" as const, ...w }))];
  const at = (n: QyNewsItem): number => order.indexOf((n.kind === "page" && n.up) || (n.kind === "group" && n.to > n.from) ? "own" : n.kind);          // a page that wins can wait
  return l.map((n, i) => ({ n, i })).sort((a, b) => (a.n.day === b.n.day ? at(a.n) - at(b.n) || a.i - b.i : a.n.day < b.n.day ? 1 : -1)).map((y) => y.n);
}
/** Pages by visits, and the website's parts by the first word of the address. Shares add up to exactly the whole. */
export function qyTopPages(visits: Readonly<Record<string, number>>, most = 10): { pages: { path: string; visits: number; share_bp: number }[]; parts: { part: string; visits: number; pages: number }[]; all: number } {
  const l = Object.entries(visits).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)), p = qyParts100(l.map((x) => x[1])), by = new Map<string, { visits: number; pages: number }>();
  for (const [path, n] of l) { const k = `/${path.split("/")[1] ?? ""}`, x = by.get(k) ?? by.set(k, { visits: 0, pages: 0 }).get(k)!; x.visits += n; x.pages++; }
  return { pages: l.slice(0, most).map(([path, n], i) => ({ path, visits: n, share_bp: p[i]! })), parts: [...by].map(([part, x]) => ({ part, ...x })).sort((a, b) => b.visits - a.visits || (a.part < b.part ? -1 : 1)), all: l.reduce((s, x) => s + x[1], 0) };
}
