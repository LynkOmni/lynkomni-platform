/** LynkMap's roads for LynkMotion (section 7B; leader gap routing_restrictions; blueprint section 120): the door ts/src/dispatchlive.ts
 *  DsRoad joined to LynkMap's road engine (ts/src/mapnet.ts). A way uses only roads that let in a vehicle of this height, width, length
 *  and weight, at the time it is driven, with its tolls. A measure nobody wrote down is never guessed. A place further from every road
 *  than the register allows has no way, and that is said, never a straight line instead. Whole metres and seconds. */
import { MOTION } from "./motion.generated.js";
import type { DsRoad, DsSize } from "./dispatchlive.js";
import { MapLand } from "./mapplace.js";
import type { MlRoads } from "./mapplace.js";
import type { MpMode, MpNet, MpReport, MpRoute, MpVehicle } from "./mapnet.js";
import type { LocPlace } from "./location.js";

const MR = MOTION.routes;
/** One area of streets as LynkMap keeps it, opened on the device. made: the day the area was made, "2026-12-24". */
export const mrStreets = (streets: string, made: string): MlRoads => new MapLand({ world: '{"a":[],"l":[]}', towns: '{"z":[],"t":[]}', names: "", roads: "", streets, made }, () => null).city();

export class MotionRoads {
  /** danger: the load is dangerous goods. news: road reports alive now (LynkMap's mpNews). */
  constructor(readonly net: MpNet, public mode: MpMode = "truck", public o: { danger?: boolean; news?: () => readonly MpReport[] } = {}) {}
  private readonly doors = new Map<string, { node: number; m: number } | null>();
  private door(p: LocPlace): { node: number; m: number } | null {
    const k = `${this.mode}/${p[0]}/${p[1]}`; let d = this.doors.get(k);
    if (d === undefined) { d = this.net.nearest(p, this.mode); if (d && d.m > MR.door_max_m) d = null; this.doors.set(k, d); }
    return d;
  }
  private go(from: LocPlace, to: LocPlace, size: DsSize, at: number): { door_m: number; route: MpRoute | null } | null {
    const a = this.door(from), b = this.door(to);
    if (!a || !b) return null;
    if (a.node === b.node) return { door_m: a.m + b.m, route: null };
    const vehicle: MpVehicle = { ...size, ...(this.o.danger ? { danger: true } : {}) };
    const r = this.net.route({ from: a.node, to: b.node, mode: this.mode, at, vehicle, news: this.o.news?.() ?? [] });
    return r.ok ? { door_m: a.m + b.m, route: r } : null;
  }
  /** The door LiveDispatch's routes ask through. */
  readonly way: DsRoad = (from, to, size, at) => {
    const g = this.go(from, to, size, at);
    return g && { metres: g.door_m + (g.route?.m ?? 0), s: Math.ceil((g.door_m * 1000) / MR.speed_mms.vehicle) + (g.route?.s ?? 0), tolls: g.route?.tolls ?? [] };
  };
  /** The same way as a line to draw, from place to place; null where there is none. */
  line(from: LocPlace, to: LocPlace, size: DsSize = {}, at = 0): LocPlace[] | null {
    const g = this.go(from, to, size, at); if (!g) return null;
    const out: LocPlace[] = [from], add = (p: LocPlace): void => { const was = out[out.length - 1]!; if (p[0] !== was[0] || p[1] !== was[1]) out.push(p); };
    for (const leg of g.route?.legs ?? []) this.net.line(leg).forEach(add);
    add(to); return out;
  }
}
