/** LynkMap's roads for the taxi pages as a later part (ts/src/later.ts): the sample area of streets, opened only when somebody asks for the ways. A real business gets its own area from LynkMap's store. */
import type { CoAt, CoRoads, CoSpot } from "./cabroads.js";
import { locDistanceM } from "./location.js";
import type { LocPlace } from "./location.js";
import type { MpNet } from "./mapnet.js";
import { MapLand } from "./mapplace.js";
import { MOTION_STREETS } from "./motionstreets.generated.js";

const CO_DOOR_M = 250, CO_NOON = 1_796_727_600;                                   // the furthest a place may be from a road; an ordinary weekday at noon
let coNet: MpNet | null = null;
const coCity = (): MpNet => (coNet ??= new MapLand({ world: '{"a":[],"l":[]}', towns: '{"z":[],"t":[]}', names: "", roads: "", streets: MOTION_STREETS, made: "2026-12-24" }, () => null).city().net);
export function coWay(net: MpNet, from: CoAt, to: CoAt, at: number): { m: number; s: number } | null {
  const a = net.nearest([...from] as LocPlace, "car"), b = net.nearest([...to] as LocPlace, "car"); if (!a || !b || a.m > CO_DOOR_M || b.m > CO_DOOR_M || a.node === b.node) return null;
  const r = net.route({ from: a.node, to: b.node, mode: "car", at }); return r.ok ? { m: r.m + a.m + b.m, s: r.s } : null;
}
/** Sample stands: five in the sample streets, and one airport outside them that no road here reaches. */
const coSpots = (): CoSpot[] => {
  const l = [...coCity().nodes.values()].sort((a, b) => a.at[0] - b.at[0] || a.at[1] - b.at[1]), at = (n: number): CoAt => l[Math.floor((l.length * n) / 100)]!.at;
  return [["Kigo Station", 8], ["Lumo Hospital", 30], ["Mira School", 48], ["Nova Market", 66], ["Sola Hotel", 90]].map(([name, n]) => ({ name: name as string, at: at(n as number) }) as CoSpot).concat({ name: "Kigo Airport", at: [l[0]!.at[0] - 900_000, l[0]!.at[1] - 900_000] });
};
export const coOpen = (): CoRoads => ({ spots: coSpots, way: (a, b) => coWay(coCity(), a, b, CO_NOON), away: (a, b) => locDistanceM([...a] as LocPlace, [...b] as LocPlace) });
