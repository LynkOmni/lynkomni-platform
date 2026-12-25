/** The light world map for services outside LynkMap (MAP; tools/map_world.py): countries, borders and larger towns, drawn by LynkMap's one
 *  map part. It answers no question about a place and shows no streets; it only gives a mark on the map its surroundings. */
import { MpScene } from "./mapdraw.js";
import type { MpAreaIn, MpLabelIn } from "./mapdraw.js";
import { MW_WORLD } from "./mapworld.generated.js";
import type { LocPlace } from "./location.js";

const mwLine = (steps: readonly number[]): LocPlace[] => { const o: LocPlace[] = []; let x = 0, y = 0; for (let i = 0; i < steps.length; i += 2) { x += steps[i]!; y += steps[i + 1]!; o.push([y * 10_000, x * 10_000]); } return o; };

/** The world with every country's name as the reader's language writes it. */
export function mwScene(name: (cc: string) => string): MpScene {
  const w = JSON.parse(MW_WORLD) as { a: number[][]; l: [string, number[][][]][]; t: [string, number, number, number][] }, lines = w.a.map(mwLine);
  const areas: MpAreaIn[] = [], borders: LocPlace[][] = [], labels: MpLabelIn[] = [];
  for (const [cc, polys] of w.l) {
    const rings = polys.flatMap((p) => p.map((r) => { const o: LocPlace[] = []; for (const i of r) { const a = i >= 0 ? lines[i]! : [...lines[~i]!].reverse(); o.push(...(o.length ? a.slice(1) : a)); } return o; })).filter((r) => r.length > 3);
    if (!rings.length) continue;
    areas.push({ c: "land", rings }); borders.push(...rings);
    let most = 0, at: LocPlace = [0, 0];          // the name stands in the middle of the biggest piece
    for (const r of rings) { const la = r.map((p) => p[0]), lo = r.map((p) => p[1]), s = Math.min(...la), n = Math.max(...la), a = Math.min(...lo), b = Math.max(...lo), size = ((n - s) / 1e6) * ((b - a) / 1e6); if (size > most) { most = size; at = [Math.round((s + n) / 2), Math.round((a + b) / 2)]; } }
    if (cc) labels.push({ at, name: name(cc), kind: "country", size: Math.round(Math.sqrt(most) * 20) });
  }
  for (const [n, lon, lat, size] of w.t) labels.push({ at: [lat * 1000, lon * 1000], name: n, kind: "city", size });
  return new MpScene({ areas, borders, labels });
}

let mwTowns: Map<string, LocPlace | null> | null = null;
/** A larger town written exactly like this; null when there is none, or more than one with the same name. */
export function mwTown(name: string): LocPlace | null {
  if (!mwTowns) { mwTowns = new Map(); for (const [n, lon, lat] of (JSON.parse(MW_WORLD) as { t: [string, number, number, number][] }).t) { const k = n.toLowerCase(); mwTowns.set(k, mwTowns.has(k) ? null : [lat * 1000, lon * 1000]); } }
  return mwTowns.get(name.normalize("NFKC").trim().toLowerCase()) ?? null;
}
