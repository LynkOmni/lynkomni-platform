/** The ways between a taxi or shuttle operator's places, taken from LynkMap (section 8; blueprint 64.12.12; catalog/connections.v1.json booking-map). LynkMap owns the map, the roads and the times; this
 *  file only asks for every pair that has no way yet and hands the answers to the page, where a person looks at them before they are saved. A way is driven in both directions, so the longer of the two
 *  counts and no rider is promised too little. A place without a road stays without a way, and that is said: never a straight line instead. */
export type CoAt = readonly [number, number];
export interface CoSpot { name: string; at: CoAt }
export interface CoRoads { /** The business's own places on LynkMap. */ spots: () => CoSpot[]; /** The way by car, or null where no road is known. */ way: (a: CoAt, b: CoAt) => { m: number; s: number } | null; /** As the crow flies, in metres: only to choose which places are neighbours. */ away: (a: CoAt, b: CoAt) => number }
/** Each place is joined to this many of its nearest; longer ways are joined over them. */
export const CO_NEAR = 8;

export function coWays(r: CoRoads, has: (a: string, b: string) => boolean): { ways: { a: string; b: string; m: number; s: number }[]; none: string[] } {
  const spots = [...new Map(r.spots().map((x) => [x.name, x])).values()].filter((x) => x.name && !x.name.includes("|")).sort((a, b) => (a.name < b.name ? -1 : 1)), ways = new Map<string, { a: string; b: string; m: number; s: number }>(), reached = new Set<string>();
  for (const a of spots) for (const b of spots.filter((x) => x !== a).sort((x, y) => r.away(a.at, x.at) - r.away(a.at, y.at) || (x.name < y.name ? -1 : 1)).slice(0, CO_NEAR)) {
    const [p, q] = a.name < b.name ? [a, b] : [b, a], k = `${p.name}|${q.name}`; if (ways.has(k)) continue; if (has(p.name, q.name)) { reached.add(p.name); reached.add(q.name); continue; }
    const go = r.way(p.at, q.at), back = r.way(q.at, p.at); if (!go || !back || go.m <= 0) continue; ways.set(k, { a: p.name, b: q.name, m: Math.max(go.m, back.m), s: Math.max(go.s, back.s) }); reached.add(p.name); reached.add(q.name);
  }
  return { ways: [...ways.values()], none: spots.filter((x) => !reached.has(x.name)).map((x) => x.name) };
}
