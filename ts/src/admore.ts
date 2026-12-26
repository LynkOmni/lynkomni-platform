/** What was still open in LynkAds' figures (ADS piece 13): the TypeScript twin of core/ad_more.py, checked against contract/vectors/ad-more.v1.json. Whole US cents; nothing is
 *  guessed: too little to say gives null. */
import { AD_MORE } from "./admore.generated.js";
import { adCells } from "./admanage.js";
import { parseAmount, parseDate } from "./enterprise.js";

const AMR = AD_MORE as unknown as { mix: { most_pct: number; least_results: number }; shops: { least: number; biggest_pct: number }; worth: { days: readonly number[]; least: number }; energy: { wh_per_gb: number }; clicks: { same_minutes: number; same_most: number; least: number }; columns: Readonly<Record<string, readonly string[]>> };
type AmrFr = readonly [bigint, bigint];
const amrGcd = (a: bigint, b: bigint): bigint => { while (b) [a, b] = [b, a % b]; return a < 0n ? -a : a; };
const amrFr = (n: bigint | number, d: bigint | number = 1n): AmrFr => { const a = BigInt(n), b = BigInt(d), g = amrGcd(a, b) || 1n; return [a / g, b / g]; };
const amrAdd = (x: AmrFr, y: AmrFr): AmrFr => amrFr(x[0] * y[1] + y[0] * x[1], x[1] * y[1]);
const amrCmp = (x: AmrFr, y: AmrFr): number => { const v = x[0] * y[1] - y[0] * x[1]; return v < 0n ? -1 : v > 0n ? 1 : 0; };
const amrFloor = (n: bigint, d: bigint): bigint => { const q = n / d; return n % d !== 0n && n < 0n !== d < 0n ? q - 1n : q; };
const amrNear = (x: AmrFr): number => Number(amrFloor(2n * x[0] + x[1], 2n * x[1]));

/** The best mix of platforms for this money, from the business's own last days, or null. */
export function adMixFor(known: Readonly<Record<string, readonly number[]>>, total: number, least: number): Record<string, number> | null {
  const ok = Object.entries(known).filter(([, v]) => v[0]! > 0 && v[1]! >= AMR.mix.least_results).map(([p, v]): [string, AmrFr] => [p, amrFr(v[1]!, v[0]!)]).sort((a, b) => amrCmp(b[1], a[1]) || (a[0] < b[0] ? -1 : 1)); if (ok.length < 2 || total < 2 * least) return null;
  for (let n = ok.length; n > 1; n--) {
    const best = ok.slice(0, n), sum = (x: typeof best): AmrFr => x.reduce((s, [, f]) => amrAdd(s, f), amrFr(0)), part = (money: number, f: AmrFr, w: AmrFr): number => Number((BigInt(money) * f[0] * w[1]) / (f[1] * w[0])), w = sum(best), most = Math.max(Math.floor((total * AMR.mix.most_pct) / 100), Math.ceil(total / n)), out: Record<string, number> = Object.fromEntries(best.map(([p, f]) => [p, part(total, f, w)]));
    const over = best.reduce((s, [p]) => s + Math.max(0, out[p]! - most), 0), top = best[0]![0]; if (over) { out[top] = most; const rest = sum(best.slice(1)); for (const [p, f] of best.slice(1)) out[p] = out[p]! + part(over, f, rest); }
    out[out[top]! >= most ? best[n - 1]![0] : top]! += total - Object.values(out).reduce((a, b) => a + b, 0); if (Math.min(...Object.values(out)) >= least) return out;
  }
  return null;
}
export interface AdShopsSay { cheaper: number; dearer: number; low: number; high: number; count: number }
/** What a result costs here beside at least five other shops of the same kind, none of which can be told apart, or null. */
export function adBesideShops(mine: readonly [number, number], others: readonly (readonly [number, number])[]): AdShopsSay | null {
  const S = AMR.shops, ok = others.filter((x) => x[0] > 0 && x[1] > 0); if (ok.length < S.least || mine[1] <= 0 || mine[0] <= 0 || Math.max(...ok.map((x) => x[0])) * 100 > S.biggest_pct * ok.reduce((s, x) => s + x[0], 0)) return null;
  const each = ok.map(([s, n]) => amrFr(s, n)).sort(amrCmp), own = amrFr(mine[0], mine[1]), k = each.length, q = Math.floor((k - 1) / 4); return { cheaper: each.filter((e) => amrCmp(e, own) < 0).length, dearer: each.filter((e) => amrCmp(e, own) > 0).length, low: amrNear(each[q]!), high: amrNear(each[k - 1 - q]!), count: k };
}
export interface AdWorthOrder { by: string; who: string; day: number; left: number; first: boolean }
/** What a new customer who came by an ad left the shop after 90 days and a year; {ad: {days: [customers, left for each]}}. */
export function adStaysWorth(orders: readonly AdWorthOrder[], today: number): Record<string, Record<string, [number, number]>> {
  const out: Record<string, Record<string, [number, number]>> = {}, came = new Map([...orders].sort((a, b) => a.day - b.day || (a.who < b.who ? -1 : a.who > b.who ? 1 : 0)).filter((o) => o.first && o.by).map((o) => [o.who, o]));
  for (const n of AMR.worth.days) { const sums = new Map<string, [number, number]>(); for (const [who, f] of came) { if (f.day + n > today) continue; const s = sums.get(f.by) ?? [0, 0]; s[0] += 1; s[1] += orders.filter((o) => o.who === who && f.day <= o.day && o.day < f.day + n).reduce((a, o) => a + o.left, 0); sums.set(f.by, s); } for (const [ad, [k, v]] of sums) if (k >= AMR.worth.least) (out[ad] ??= {})[String(n)] = [k, amrNear(amrFr(v, k))]; }
  return out;
}
/** Clicks that count as false: many from one mark within minutes. The first three stay. */
export function adOddClicks(clicks: readonly { id: string; at: number; from: string }[]): string[] {
  const C = AMR.clicks, by = new Map<string, number[]>(), out: string[] = []; for (const c of [...clicks].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1))) { const seen = (by.get(c.from) ?? []).filter((m) => c.at - m < C.same_minutes); if (seen.length >= C.same_most) out.push(c.id); else seen.push(c.at); by.set(c.from, seen); } return out.length >= C.least ? out.sort() : [];
}
/** About how much energy showing it took, in thousandths of a kWh: an estimate. */
export const adEnergy = (bytes: number, seen: number): number => amrNear(amrFr(BigInt(bytes) * BigInt(seen) * BigInt(AMR.energy.wh_per_gb), 1_000_000_000n));
/** What changed since a report was kept: [platform, spent then, spent now, results then, results now]. */
export function adKeptBeside(was: Readonly<Record<string, readonly [number, number]>>, now: Readonly<Record<string, readonly [number, number]>>): [string, number, number, number, number][] { return [...new Set([...Object.keys(was), ...Object.keys(now)])].sort().map((p): [string, number, number, number, number] => { const a = was[p] ?? [0, 0], b = now[p] ?? [0, 0]; return [p, a[0], b[0], a[1], b[1]]; }).filter((x) => x[1] !== x[2] || x[3] !== x[4]); }
export interface AdForeignRow { row: number; name: string; words: string; head: string; link: string; total: number; first: number; last: number; wrong: string[] }
const amrDay = (s: string): number | null => { const d = parseDate(s.slice(0, 10).replaceAll("/", "-")); return d ? Math.floor(Date.parse(`${d}T00:00:00Z`) / 86_400_000) : null; };
/** A file of Google Ads Editor or Meta by its own column names, one row for each campaign, or null when it is not one. */
export function adForeignRows(text: string, today: number): AdForeignRow[] | null {
  const lines = text.replace(/\r/g, "").split("\n"), at0 = lines.findIndex((x) => x.trim()); if (at0 < 0) return null; const titles = adCells(lines[at0]!).map((x) => x.toLowerCase().replace(/[^a-z0-9]/g, "")), col = Object.fromEntries(Object.entries(AMR.columns).filter(([k]) => k !== "source").map(([k, names]) => [k, titles.flatMap((x, i) => (names.includes(x) ? [i] : []))])) as Record<string, number[]>;
  if (!col["campaign"]!.length || !(col["daily"]!.length || col["whole"]!.length || col["head"]!.length)) return null; const all = new Map<string, Record<string, string | number>>(), keys = ["head", "words", "link", "daily", "whole", "first", "last"];
  lines.slice(at0 + 1).forEach((line, i) => { if (!line.trim()) return; const x = adCells(line), at = (k: string): string => col[k]!.map((c) => x[c] ?? "").find(Boolean) ?? "", name = at("campaign"); if (!name) return; const r = all.get(name) ?? { row: at0 + 2 + i, name, ...Object.fromEntries(keys.map((k) => [k, ""])) } as Record<string, string | number>; for (const k of keys) r[k] = r[k] || at(k); all.set(name, r); });
  return [...all.values()].map((r) => {
    const s = (k: string): string => String(r[k]), wrong: string[] = [], first = amrDay(s("first")), b = amrDay(s("last")), a = first !== null && first >= today ? first : today, d = parseAmount(s("daily"), 2), w = parseAmount(s("whole"), 2); if (!s("words") && !s("head")) wrong.push("words"); if (b === null) wrong.push("date"); else if (b < a) wrong.push("past");
    let total = w ? w : d && b !== null && b >= a ? d * (b - a + 1) : 0; if (!total || total < 1) { wrong.push("least"); total = 0; } return { row: Number(r["row"]), name: s("name"), head: s("head"), words: s("words") || s("head"), link: s("link"), total, first: a, last: b ?? a, wrong };
  });
}
