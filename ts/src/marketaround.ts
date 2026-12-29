/** Looking around by topic, help to choose and lists made together: the same rules as core/market_around.py; contract/vectors/market.v1.json
 *  (around) proves both agree. */
import { MARKET } from "./market.generated.js";
import { mkShown, mkStars, mkUnitPrice, mkWays, type MkListing } from "./market.js";

const MAR = MARKET.around;
export interface MarBand { from: number; to: number | null }
export interface MarGuide { bands: MarBand[]; ways: string[]; n: number; picks: { id: string; why: string[] }[] }
export const marTopics = MAR.topics.map((x) => x.id as string);
const marOn = (all: readonly MkListing[]): MkListing[] => all.filter((x) => mkShown(x) && x.in_stock);
const marLess = (a: MkListing, b: MkListing): number => a.price - b.price || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
/** An item in several sizes counts once, at its lowest price. */
function marOneEach<T extends MkListing>(items: readonly T[]): T[] {
  const best = new Map<string, T>(); for (const x of items) { const k = x.group ?? x.id, y = best.get(k); if (!y || marLess(x, y) < 0) best.set(k, x); } return [...best.values()];
}
/** The items of a topic: a turn for each category, in each the best rated first, then the newest. */
export function marTopic(all: readonly MkListing[], id: string): string[] {
  const x = MAR.topics.find((y) => y.id === id); if (!x) return []; const each = marOneEach(marOn(all)), out: string[] = [];
  const rows = x.categories.map((c) => each.filter((y) => y.category === c).sort((a, b) => (mkStars(b) ?? 0) - (mkStars(a) ?? 0) || b.listed - a.listed || (a.id < b.id ? -1 : 1)));
  for (let i = 0; rows.some((r) => r.length > i); i++) for (const r of rows) if (r[i]) out.push(r[i]!.id);
  return out.length >= MAR.topic_least ? out.slice(0, MAR.topic_most) : [];
}
/** Three price ranges with as many items in each as can be; none with too few items or one price. */
export function marBands(items: readonly MkListing[]): MarBand[] {
  const p = marOneEach(items).map((x) => x.price).sort((a, b) => a - b), n = p.length, last = p[n - 1]; if (n < MAR.guide_least || p[0] === last) return [];
  const cuts = [...new Set([p[Math.floor((n - 1) / 3)]!, p[Math.floor((2 * (n - 1)) / 3)]!])].filter((c) => c !== last), out: MarBand[] = []; let low = p[0]!;
  for (const c of cuts) { out.push({ from: low, to: c }); low = c + 1; } return out.length ? [...out, { from: low, to: null }] : [];
}
/** The lowest price, the best price for its size and the best rated of what fits, one item for each reason. */
export function marGuide(all: readonly MkListing[], category: string, currency: string, band: number | null = null, way: string | null = null): MarGuide | null {
  const here = marOn(all).filter((x) => x.category === category && x.currency === currency), bands = marBands(here); if (!bands.length) return null;
  const ways = Object.keys(MARKET.ways).filter((w) => here.some((x) => mkWays(x).includes(w))), r = band === null ? undefined : bands[band];
  const fit = marOneEach(here.filter((x) => (!r || (r.from <= x.price && (r.to === null || x.price <= r.to))) && (!way || mkWays(x).includes(way)))), picks = new Map<string, string[]>();
  const take = (rows: MkListing[], key: (x: MkListing) => number, why: string): void => { const b = [...rows].sort((a, c) => key(a) - key(c) || marLess(a, c))[0]; if (b) picks.set(b.id, [...(picks.get(b.id) ?? []), why]); };
  if (fit.length > 1) take(fit, (x) => x.price, "price");
  const units = fit.map((x) => ({ x, u: mkUnitPrice(x) })), pers = units.flatMap(({ u }) => (u ? [u.per] : [])), count = (p: string): number => pers.filter((q) => q === p).length;
  if (pers.length) { const per = [...new Set(pers)].sort().reduce((a, b) => (count(b) > count(a) ? b : a)), rows = new Map(units.flatMap(({ x, u }) => (u && u.per === per ? [[x.id, u.amount] as const] : []))); if (rows.size > 1) take(fit.filter((x) => rows.has(x.id)), (x) => rows.get(x.id)!, "unit"); }
  const rated = fit.filter((x) => mkStars(x) !== null); if (rated.length > 1) take(rated, (x) => -mkStars(x)!, "stars");
  if (fit.length === 1) picks.set(fit[0]!.id, []); return { bands, ways, n: fit.length, picks: [...picks].map(([id, why]) => ({ id, why })) };
}
