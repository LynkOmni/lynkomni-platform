/** Every place in one report (section 9B; rules in catalog/property.v1.json across): what is let, late and ending, the rent of a year and
 *  what it brings beside the value of the place. Each figure is the sum of its places; two currencies are never added together. */
import { PROPERTY } from "./property.generated.js";
import { letAdd, letRound } from "./propertylive.js";
import type { LiveProperty } from "./propertylive.js";
import type { LiveSpace } from "./propertyspace.js";

const LX = PROPERTY.across;
export interface LxRow { units: number; let: number; empty: number; off: number; year_rent: number; soon: number; late: number; ending: number; /** The year's rent and the value of the places whose value is known. */ valued_rent: number; value: number }
export interface LxPlace extends LxRow { place: string; name: string; currency: string; value_source: string; yield_bp: number | null }
export interface LxTotal extends LxRow { currency: string; places: number; let_bp: number | null; yield_bp: number | null }
const lxPart = (a: number, b: number): number | null => (b > 0 ? letRound(BigInt(a) * 10_000n, BigInt(b)) : null);
export function lxPlaces(s: LiveSpace, day = s.h.today()): LxPlace[] {
  const h = s.h;
  return h.places.map((p) => {
    const roll = h.roll(p.id, day), n = (s: readonly string[]): number => roll.filter((r) => s.includes(r.status)).length, a = h.aged({ place: p.id }, day), v = s.values.filter((x) => x.place === p.id && x.day <= day).sort((x, y) => x.day.localeCompare(y.day)).at(-1);
    const year = s.figures(p.id, day).year_rent, last = letAdd(day, LX.ending_days);
    return { place: p.id, name: p.name, currency: p.currency, units: roll.length, let: n(["let", "partly"]), empty: n(["empty"]), off: n(["off"]), year_rent: year, soon: a.soon, late: a.late.reduce((x, y) => x + y, 0), ending: roll.filter((r) => r.ends !== null && r.ends <= last).length, valued_rent: v ? year : 0, value: v?.amount ?? 0, value_source: v?.source ?? "", yield_bp: v ? lxPart(year, v.amount) : null };
  });
}
/** One line for each currency, each figure the sum of its places. */
export function lxTotals(rows: readonly LxPlace[]): LxTotal[] {
  const keys = ["units", "let", "empty", "off", "year_rent", "soon", "late", "ending", "valued_rent", "value"] as const;
  return [...new Set(rows.map((r) => r.currency))].sort().map((currency) => { const mine = rows.filter((r) => r.currency === currency), t = Object.fromEntries(keys.map((k) => [k, mine.reduce((n, r) => n + r[k], 0)])) as unknown as LxRow; return { currency, places: mine.length, ...t, let_bp: lxPart(t.let, t.units - t.off), yield_bp: lxPart(t.valued_rent, t.value) }; });
}
export const lxMaySee = (h: LiveProperty, by: string): boolean => h.can(by, LX.see);
