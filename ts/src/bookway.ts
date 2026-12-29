/** LynkBooking's link to LynkMap (section 8; catalog/connections.v1.json booking-map; master blueprint 64 and 120): the places found on one
 *  map, the way to a place on real streets, how long it takes and when to leave. LynkMap owns the map, the roads and the times
 *  (ts/src/mapplace.ts, mapnet.ts and fleetmap.ts); this file only asks. Every time is an estimate and is shown as one. Where no way is
 *  known it says so: never a straight line instead. The person's position is handed in, used here and kept nowhere. */
import { FleetMap, fmGroups } from "./fleetmap.js";
import type { FmHost, FmMark } from "./fleetmap.js";
import { locDistanceM } from "./location.js";
import type { LocPlace } from "./location.js";
import { MapLand } from "./mapplace.js";
import type { MlRoads } from "./mapplace.js";
import type { MpStep } from "./mapnet.js";

export type BwMode = "walk" | "car";
export interface BwWay { m: number; s: number; steps: { do: MpStep["do"]; name: string | null; m: number }[]; line: LocPlace[] }
/** The furthest a place may be from a road and still have a way, in metres. */
const BW_DOOR_M = 250, BW_FOOT_MMS = 1_300;

/** act and name: what a press on the place does and what it says; without them it is only a number on the map. */
export interface BwShow { key: string; label: string; from: LocPlace | null; places: readonly { id: string; at: LocPlace; text: string; name?: string; act?: string }[]; route?: readonly LocPlace[] | null }

export class BookWay {
  private roads: MlRoads; private map: FleetMap; private last: { slot: HTMLElement; x: BwShow } | null = null; private kept = new Map<string, BwWay | null>();
  /** streets: one area of LynkMap as the device keeps it; made: the day it was made. */
  constructor(streets: string, made: string, host: FmHost) {
    this.roads = new MapLand({ world: '{"a":[],"l":[]}', towns: '{"z":[],"t":[]}', names: "", roads: "", streets, made }, () => null).city();
    this.map = new FleetMap({ ...host, moved: () => { if (this.last?.slot.isConnected) this.draw(); } });
  }
  /** Every named street with a place on it, for a person who chooses where they start by hand. */
  streets(): { name: string; at: LocPlace }[] {
    const out = new Map<string, LocPlace>();
    for (const r of this.roads.net.roads.values()) if (r.name && !out.has(r.name)) out.set(r.name, this.roads.net.nodes.get(r.a)!.at);
    return [...out].map(([name, at]) => ({ name, at }));
  }
  away(from: LocPlace, to: LocPlace): number { return locDistanceM(from, to); }
  /** The way, or null where none is known. at: when it is travelled, in seconds. */
  way(from: LocPlace, to: LocPlace, mode: BwMode, at: number): BwWay | null {
    const key = `${from}/${to}/${mode}`, had = this.kept.get(key); if (had !== undefined) return had;
    const net = this.roads.net, a = net.nearest(from, mode), b = net.nearest(to, mode); let out: BwWay | null = null;
    if (a && b && a.m <= BW_DOOR_M && b.m <= BW_DOOR_M) {
      const ends = a.m + b.m, foot = Math.ceil((ends * 1000) / BW_FOOT_MMS);                                                             // from the door to the road is always walked
      if (a.node === b.node) out = { m: ends, s: foot, steps: [{ do: "arrive", name: null, m: 0 }], line: [from, net.nodes.get(a.node)!.at, to] };
      else { const r = net.route({ from: a.node, to: b.node, mode, at }); if (r.ok) out = { m: r.m + ends, s: r.s + foot, steps: net.steps(r, mode).map((x) => ({ do: x.do, name: x.name, m: x.m })), line: [from, ...r.legs.flatMap((l) => net.line(l)), to] }; }
    }
    if (this.kept.size > 200) this.kept.clear();
    this.kept.set(key, out); return out;
  }
  /** The map in its place on the page: numbered places, the person's start, and the way when there is one. Places that would cover each
   *  other are one mark, and a press brings the map nearer until they part. Near me only sorts them after the person gave their position. */
  show(slot: HTMLElement | null, x: BwShow): void { if (!slot) return; this.last = { slot, x }; this.draw(); }
  private draw(): void {
    const { slot, x } = this.last!, P = x.places, fit = x.route?.length ? x.route : [...(x.from ? [x.from] : []), ...P.map((p) => p.at)], near = P.length > 1 && P.every((p) => p.act);
    if (!this.map.ready(slot, x.key, fit)) return;
    const seen = this.map.spots(P.map((p) => p.at)), groups = [...fmGroups(seen), ...seen.flatMap((s, i) => (s ? [] : [[i]]))], marks: FmMark[] = x.from ? [{ id: "from", at: x.from, text: "", look: "rough" }] : [];
    for (const g of groups) {
      const all = g.map((i) => P[i]!), p = all[0]!, one = all.length === 1, name = all.map((q) => (q.name ? `${q.text}: ${q.name}` : q.text)).join(", ");
      marks.push({ id: p.id, at: one ? p.at : [Math.round(all.reduce((n, q) => n + q.at[0], 0) / all.length), p.at[1]], text: one ? p.text : `×${all.length}`, look: one ? "moving" : "many",
        ...(one ? (p.act ? { press: { act: p.act, name, on: false } } : {}) : { press: { act: `map:spread:${all.map((q) => q.at.join()).join(";")}`, name, on: false } }) });
    }
    this.map.show(slot, { key: x.key, label: x.label, marks, ...(x.route ? { route: x.route } : {}), fit, ...(near ? { offer: { near: P.map((p) => ({ at: p.at, name: p.name ?? p.text, act: p.act! })) } } : {}) });
  }
}
