/** What a layout needs, and what to do with it (LL F2 to F4 and F10; owner 26 December 2026; section 8; blueprint 64.12.12): counted from the layout itself, part by part, never
 *  guessed. A price that nobody gave is said to be missing. catalog/layouts.v1.json needs. */
import { LAYOUTS } from "./layouts.generated.js";
import { plKind, plPut, plStart } from "./placekinds.js";
import type { PlWords } from "./placekinds.js";
import { PlacePlan, ppAround } from "./placeplan.js";
import type { PpAnswers, PpPart, PpReady } from "./placeplan.js";
import type { ScItem } from "./supplycal.js";

const PC = LAYOUTS.needs, PC_THING: Partial<Record<string, ScItem>> = { stage: "stage", screen: "screen", dance: "dance", bar: "bar", food: "food", cake: "cake", music: "music" };
export interface PcNeed { item: ScItem; /** A table: for how many people; else 0. */ size: number; n: number }
export const pcKey = (x: { item: string; size: number }): string => (x.size ? `${x.item}:${x.size}` : x.item);
/** Kinds whose seats were built in need nothing. */
export const pcAny = (P: PlacePlan): boolean => (PC.kinds as readonly string[]).includes(P.kind) && !P.fixed;
export function pcNeeds(P: PlacePlan): PcNeed[] {
  if (!pcAny(P)) return []; const out = new Map<string, PcNeed>(), add = (item: ScItem, n: number, size = 0): void => { if (n > 0) { const k = pcKey({ item, size }), x = out.get(k); if (x) x.n += n; else out.set(k, { item, size, n }); } }, places = new Map<string, { sit: number; sofa: number; all: number }>();
  for (const x of P.places()) { const q = places.get(x.part) ?? { sit: 0, sofa: 0, all: 0 }; q.all++; const own = P.part(x.part)!.marks[x.id.slice(x.part.length + 1)] ?? ""; if (own === "sofa") q.sofa++; else if (own !== "wheelchair") q.sit++; places.set(x.part, q); }
  for (const p of P.parts) { const q = places.get(p.id); if (q) { add("chair", q.sit); add("sofa", q.sofa); } if (p.kind === "table") { add(p.shape === "round" ? "round_table" : "long_table", 1, p.chairs); add("cover", 1); add("plate", q?.all ?? 0); } else if (p.kind === "thing" && PC_THING[p.what]) add(PC_THING[p.what]!, 1); }
  return [...out.values()].sort((a, b) => PC.items.indexOf(a.item) - PC.items.indexOf(b.item) || a.size - b.size);
}
/** What all of it costs with these prices for one, whole minor units, and what has no price yet. */
export function pcCost(l: readonly PcNeed[], price: ReadonlyMap<string, number>): { total: number; none: PcNeed[] } { let total = 0; const none: PcNeed[] = []; for (const x of l) { const p = price.get(pcKey(x)); if (p === undefined) none.push(x); else total += p * x.n; } return { total, none }; }

/** The order in which people set a hall up: what is large and fixed first, then the tables from the far end to the door, then rows, open places at the end. */
export interface PcStep { part: string; floor: number; /** Metres from the left and from the front to its middle. */ x: number; y: number; w: number; h: number; chairs: number }
export function pcSteps(P: PlacePlan): PcStep[] {
  const m = LAYOUTS.unit_cm / 100, rank = (p: PpPart): number => (p.kind === "thing" ? (p.what === "stage" || p.what === "screen" ? 0 : p.what === "dance" ? 1 : 4) : p.kind === "table" ? 2 : p.kind === "rows" ? 3 : 5), left = new Map<number, [number, number]>(), box = new Map(P.parts.map((p) => [p.id, ppAround(p)])), far = P.parts.filter((p) => p.kind === "thing" && ["door", "exit"].includes(p.what));
  for (const p of P.parts) { const f = p.floor ?? 0, b = box.get(p.id)!, o = left.get(f); left.set(f, o ? [Math.min(o[0], b.x0), Math.min(o[1], b.y0)] : [b.x0, b.y0]); }
  const door = (p: PpPart): number => { const l = far.filter((d) => (d.floor ?? 0) === (p.floor ?? 0)); return l.length ? Math.min(...l.map((d) => Math.hypot(d.x - p.x, d.y - p.y))) : -p.y; }, one = (n: number): number => Math.round(n * m * 10) / 10;
  return P.parts.filter((p) => p.kind !== "thing" || !["door", "exit", "toilet", "walkway", "wall", "stairs", "lift", "front"].includes(p.what)).sort((a, b) => (a.floor ?? 0) - (b.floor ?? 0) || rank(a) - rank(b) || door(b) - door(a) || (a.id < b.id ? -1 : 1)).map((p) => { const b = box.get(p.id)!, [x, y] = left.get(p.floor ?? 0)!; return { part: p.id, floor: p.floor ?? 0, x: one(p.x - x), y: one(p.y - y), w: one(b.w), h: one(b.h), chairs: p.kind === "table" ? P.places().filter((q) => q.part === p.id && q.mark !== "wheelchair").length : p.kind === "rows" ? p.seats.reduce((a, n) => a + n, 0) : 0 }; });
}

/** What came and what went back, by thing: a paper to tick off, and the one who still waits for something. */
export class PcReturn {
  back = new Map<string, number>(); constructor(private l: () => readonly PcNeed[]) {}
  set(key: string, n: number): boolean { const x = this.l().find((y) => pcKey(y) === key); if (!x || !Number.isInteger(n) || n < 0 || n > x.n) return false; this.back.set(key, n); return true; }
  left(): { need: PcNeed; n: number }[] { return this.l().map((x) => ({ need: x, n: x.n - Math.min(x.n, this.back.get(pcKey(x)) ?? 0) })).filter((x) => x.n > 0); }
}

/** Start from my budget: the layouts of this kind for so many people whose things cost no more than the budget, the cheapest first; when none fits, the cheapest and what is missing. */
export interface PcFit { template: string; per: number; answers: PpAnswers; total: number; P: PlacePlan }
export function pcBudget(kind: PpReady, people: number, budget: number, price: (x: PcNeed) => number | undefined, t: PlWords, now?: () => number, table?: (n: number) => string): { fits: PcFit[]; short: { fit: PcFit; by: number } | null; none: PcNeed[] } {
  const all: PcFit[] = [], none = new Map<string, PcNeed>(), K = plKind(kind); if (!Number.isInteger(people) || people < 1 || people > 2000 || !Number.isInteger(budget) || budget < 0) return { fits: [], short: null, none: [] };
  for (const T of K.templates) for (const per of K.ask.includes("per") ? PC.sizes : [0]) {
    const P = new PlacePlan(now, table), a = plStart(kind, { ...(T.answers as PpAnswers), n: people, ...(per ? { per } : {}) }); if (plPut(P, kind, a, t("pp_my", { kind: t(`pp_r_${kind}`) }), t) !== "ok" || P.checks().some((c) => c.why === "overlap") || P.totals().places < people) continue;
    const l = pcNeeds(P), prices = new Map<string, number>(); for (const x of l) { const p = price(x); if (p === undefined) none.set(pcKey(x), x); else prices.set(pcKey(x), p); } const c = pcCost(l, prices); if (!c.none.length) all.push({ template: T.id, per, answers: a, total: c.total, P });
  }
  all.sort((a, b) => a.total - b.total || (a.template < b.template ? -1 : 1) || a.per - b.per); const seen = new Set<string>(), fits = all.filter((x) => x.total <= budget && !seen.has(x.template) && !!seen.add(x.template));
  return { fits, short: fits.length || !all.length ? null : { fit: all[0]!, by: all[0]!.total - budget }, none: all.length ? [] : [...none.values()] };
}
