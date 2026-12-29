/** Sizes, colours and other choices of one item (LynkMarket, blueprint 104). Rules: catalog/market.v1.json choices; the Python reference
 *  is core/market_choices.py and contract/vectors/market.v1.json (choices) proves both agree. Each choice is an offer of its own with its
 *  own price, stock and picture; the finding shows them as one item. Words: web/market (prefix mko_). */
import { MARKET } from "./market.generated.js";
import { mkShown } from "./market.js";
import type { MkListing } from "./market.js";

const CH_RULES = MARKET.choices;
export type ChKind = (typeof CH_RULES.kinds)[number]; export type ChFit = (typeof CH_RULES.fits)[number]; export type ChUnit = "cm" | "in";
export type ChState = "here" | "ok" | "other" | "out";
export interface ChRow { kind: string; values: { value: string; listing: string; state: ChState }[] }
export interface ChChart { measures: readonly string[]; rows: Record<string, readonly number[]> }
const chLow = (v: string | undefined): string => (v ?? "").trim().split(/\s+/).join(" ").toLowerCase();

export function chProblem(kinds: readonly string[], picks: readonly Record<string, string>[]): { why: "kinds" | "rows" | "value" | "twice"; row: number | null } | null {
  if (kinds.length < 1 || kinds.length > CH_RULES.most_kinds || new Set(kinds).size !== kinds.length || kinds.some((k) => !(CH_RULES.kinds as readonly string[]).includes(k))) return { why: "kinds", row: null };
  if (picks.length < 1 || picks.length > CH_RULES.most_rows) return { why: "rows", row: null };
  const seen = new Set<string>();
  for (const [i, p] of picks.entries()) {
    const v = kinds.map((k) => chLow(p[k])); if (v.some((x) => !x || [...x].length > CH_RULES.value_longest)) return { why: "value", row: i };
    const key = JSON.stringify(v); if (seen.has(key)) return { why: "twice", row: i }; seen.add(key);
  }
  return null;
}
/** Sizes from small to large, numbers from low to high; anything else as the shop wrote it. */
export function chInOrder(values: readonly string[]): string[] {
  const low = values.map(chLow), S = CH_RULES.sizes as readonly string[];
  if (low.every((v) => S.includes(v))) return values.map((v, i) => [S.indexOf(low[i]!), i, v] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
  const n = low.map((v) => /^\d+(?:[.,]\d+)?/.exec(v)?.[0]?.replace(",", "."));
  if (n.every((x) => x !== undefined)) { const k = n.map((x) => { const [a = "0", b = ""] = x!.split("."); return [Number(a), Number(`${b}000000`.slice(0, 6))] as const; }); return values.map((v, i) => [i, v] as const).sort((a, b) => k[a[0]]![0] - k[b[0]]![0] || k[a[0]]![1] - k[b[0]]![1] || a[0] - b[0]).map((x) => x[1]); }
  return [...values];
}
export function chRows(group: readonly MkListing[], here: MkListing): ChRow[] {
  const live = group.filter(mkShown), mine = here.pick ?? {}, names = Object.keys(mine);
  return names.map((kind) => {
    const values: string[] = []; for (const x of live) { const v = x.pick?.[kind]; if (v !== undefined && !values.some((y) => chLow(y) === chLow(v))) values.push(v); }
    const same = (x: MkListing): number => names.filter((k) => k !== kind && chLow(x.pick?.[k]) === chLow(mine[k])).length;
    return { kind, values: chInOrder(values).map((value) => {
      const best = live.filter((x) => chLow(x.pick?.[kind]) === chLow(value)).sort((a, b) => same(b) - same(a) || Number(b.in_stock) - Number(a.in_stock) || a.price - b.price || (a.id < b.id ? -1 : 1))[0]!;
      return { value, listing: best.id, state: best.id === here.id ? "here" : !best.in_stock ? "out" : same(best) === names.length - 1 ? "ok" : "other" };
    }) };
  });
}
export function chCard(group: readonly MkListing[]): { n: number; low: number; high: number } {
  const live = group.filter(mkShown), can = live.filter((x) => x.in_stock), of = (can.length ? can : live).map((x) => x.price); return { n: live.length, low: Math.min(...of), high: Math.max(...of) };
}
export function chChartProblem(chart: ChChart, sizes: readonly string[]): "measures" | "size" | "number" | null {
  const m = chart.measures; if (m.length < 1 || m.length > CH_RULES.most_measures || new Set(m).size !== m.length || m.some((x) => !(CH_RULES.measures as readonly string[]).includes(x))) return "measures";
  const low = sizes.map(chLow), rows = Object.entries(chart.rows);
  for (const [size, mm] of rows) { if (!low.includes(chLow(size))) return "size"; if (mm.length !== m.length || mm.some((n) => !Number.isSafeInteger(n) || n <= 0 || n > CH_RULES.measure_most_mm)) return "number"; }
  return rows.length ? null : "number";
}
/** A measure in tenths of a centimetre or of an inch. */
export const chMeasured = (mm: number, unit: ChUnit): number => (unit === "cm" ? mm : Math.floor((mm * 200 + 254) / 508));
export function chFit(c: Partial<Record<ChFit, number>>): ChFit | null {
  const n = CH_RULES.fits.reduce((a, f) => a + (c[f] ?? 0), 0); if (n < CH_RULES.least_fit) return null;
  if ((c.right ?? 0) * 100 >= CH_RULES.fit_right_pct * n) return "right"; const a = c.small ?? 0, b = c.large ?? 0; return a > b ? "small" : b > a ? "large" : null;
}
export function chExchange(old: MkListing, paid: number, to: MkListing, qtyMilli: number, free: number | null): "other_item" | "dearer" | "out_of_stock" | null {
  if (!old.group || to.group !== old.group || to.id === old.id || !mkShown(to)) return "other_item"; if (to.price > paid) return "dearer";
  return !to.in_stock || (free !== null && free < qtyMilli) ? "out_of_stock" : null;
}
