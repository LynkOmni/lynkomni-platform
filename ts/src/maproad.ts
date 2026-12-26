/** The way between places by the roads LynkMap carries (MAP), for pages that plan a round or answer a question: by car, without traffic.
 *  Where no road on the device joins them, the way is a straight line and says so (`road` false, no time): never a made-up road.
 *  Used by LynkInv's visits (ts/src/invplaces.ts) and LynkAssist's map (ts/src/askmap.ts). */
import { locDistanceM } from "./location.js";
import type { LocPlace } from "./location.js";
import { MAP_REG } from "./map.generated.js";
import { mlNear } from "./mapplace.js";
import type { MapLand } from "./mapplace.js";
import { mwCountry, mwKept } from "./mapworld.js";

export interface MrLeg { m: number; /** Seconds by road; null for a straight line. */ s: number | null; line: LocPlace[]; road: boolean }
/** The farthest a place may be from the first road: in a town, and out in the country. */
const MR_NEAR_M = 2_000, MR_FAR_M = 60_000;
/** How fast the stretch between a place and the first road known goes, in metres a second (about 30 km an hour; a working value). */
const MR_LAST_MS = 8;
const mrStraight = (a: LocPlace, b: LocPlace): MrLeg => ({ m: locDistanceM(a, b), s: null, line: [a, b], road: false });

export function mrWay(land: MapLand, a: LocPlace, b: LocPlace, at: number): MrLeg {
  if (a.join() === b.join()) return { m: 0, s: 0, line: [a], road: true };
  const inside = land.inCity(a) && land.inCity(b), R = inside ? land.city() : land.wide(), most = inside ? MR_NEAR_M : MR_FAR_M, from = mlNear(R, a), first = mlNear(R, b), to = R.part.get(first.node) === R.part.get(from.node) ? first : mlNear(R, b, R.part.get(from.node) ?? null);
  if (from.node < 0 || to.node < 0 || from.node === to.node || from.m > most || to.m > most || locDistanceM(a, b) < from.m + to.m) return mrStraight(a, b);      // the road begins farther away than the other place: it would say more than is known
  const r = R.net.route({ from: from.node, to: to.node, mode: "car", choice: "fastest", at }); if (!r.ok) return mrStraight(a, b);
  const line: LocPlace[] = [a]; for (const l of r.legs) line.push(...R.net.line(l)); line.push(b);
  return { m: r.m + from.m + to.m, s: r.s + Math.round((from.m + to.m) / MR_LAST_MS), line, road: true };
}

/** The order that keeps a round short, by straight distance: the first place stays first; the nearest next, then crossings are taken out. */
export function mrOrder(at: readonly LocPlace[]): number[] {
  if (at.length < 3) return at.map((_, i) => i); const left = at.map((_, i) => i).slice(1), out = [0], d = (i: number, j: number): number => locDistanceM(at[i]!, at[j]!);
  while (left.length) { const last = out.at(-1)!; let best = 0; left.forEach((x, i) => { if (d(last, x) < d(last, left[best]!)) best = i; }); out.push(left.splice(best, 1)[0]!); }
  for (let again = true, n = 0; again && n < 50; n++) { again = false; for (let i = 1; i < out.length - 1; i++) for (let j = i + 1; j < out.length; j++) { const was = d(out[i - 1]!, out[i]!) + (j + 1 < out.length ? d(out[j]!, out[j + 1]!) : 0), now = d(out[i - 1]!, out[j]!) + (j + 1 < out.length ? d(out[i]!, out[j + 1]!) : 0); if (now < was) { out.splice(i, j - i + 1, ...out.slice(i, j + 1).reverse()); again = true; } } }
  return out;
}

export interface MrRound { order: number[]; legs: MrLeg[]; m: number; /** Null as soon as one part has no road. */ s: number | null }
export function mrRound(land: MapLand, at: readonly LocPlace[], when: number): MrRound {
  const order = mrOrder(at), legs = order.slice(1).map((x, i) => mrWay(land, at[order[i]!]!, at[x]!, when));
  return { order, legs, m: legs.reduce((n, l) => n + l.m, 0), s: legs.some((l) => l.s === null) ? null : legs.reduce((n, l) => n + l.s!, 0) };
}

/** A length and a time the way the reader writes them: miles where the country or the person uses them. */
export function mrSays(locale: string): { km: (m: number) => string; time: (s: number) => string } {
  const kept = mwKept("miles"), mi = kept === null ? (MAP_REG.geo.speed_mph as readonly string[]).includes(mwCountry()) : kept === "1", unit = (n: number, u: string, d = 0): string => new Intl.NumberFormat(locale, { style: "unit", unit: u, unitDisplay: "short", maximumFractionDigits: d }).format(n);
  return { km: (m) => (mi ? unit(m / 1609.344, "mile", m < 16_093 ? 1 : 0) : m < 950 ? unit(Math.round(m / 10) * 10, "meter") : unit(m / 1000, "kilometer", m < 10_000 ? 1 : 0)),
    time: (s) => { const k = Math.max(1, Math.round(s / 60)), h = Math.floor(k / 60); return h ? `${unit(h, "hour")}${k % 60 ? ` ${unit(k % 60, "minute")}` : ""}` : unit(k, "minute"); } };
}
