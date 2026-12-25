/** LynkMap's roads joined to LynkMotion's routes (ts/src/motionroads.ts) and the map part's zones (ts/src/fleetmap.ts). Every expected figure is worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { MpNet } from "../src/mapnet.js";
import type { MpRoad } from "../src/mapnet.js";
import { MotionRoads, mrStreets } from "../src/motionroads.js";
import { MOTION_STREETS } from "../src/motionstreets.generated.js";
import { dsRoute } from "../src/dispatchlive.js";
import { fmEdge } from "../src/fleetmap.js";
import { locDistanceM } from "../src/location.js";
import type { LocPlace } from "../src/location.js";

// A square: 0 west, 1 east (a 1 000 m street under a 4 m bridge), 2 and 3 round the north (1 500 m, a toll of 500), 4 beyond 1 behind a 7.5 t street.
const at: LocPlace[] = [[0, 0], [0, 9_000], [4_500, 0], [4_500, 9_000], [0, 18_000]];
const road = (id: string, a: number, b: number, m: number, more: Partial<MpRoad> = {}): MpRoad => ({ id, a, b, m, kind: "main", ...more });
const net = (): MpNet => new MpNet(at.map((p, id) => ({ id, at: p })), [road("low", 0, 1, 1000, { h_cm: 400 }), road("n1", 0, 2, 500), road("n2", 2, 3, 500, { toll: { minor: 500, currency: "RWF" } }), road("n3", 3, 1, 500), road("light", 1, 4, 1000, { kg: 7500 })], 0);
const T = 1_700_000_000;

test("a high vehicle goes round the low bridge and pays the toll; a low one goes under", () => {
  const r = new MotionRoads(net());
  assert.deepEqual([r.way(at[0]!, at[1]!, { h_cm: 380 }, T)?.metres, r.way(at[0]!, at[1]!, { h_cm: 380 }, T)?.tolls], [1000, []]);
  assert.deepEqual([r.way(at[0]!, at[1]!, { h_cm: 420 }, T)?.metres, r.way(at[0]!, at[1]!, { h_cm: 420 }, T)?.tolls], [1500, [{ minor: 500, currency: "RWF" }]]);
  assert.equal(r.way(at[0]!, at[1]!, {}, T)?.metres, 1000, "a height nobody wrote down is not guessed");
  assert.deepEqual(r.line(at[0]!, at[1]!, { h_cm: 420 }, T), [at[0], at[2], at[3], at[1]]);
});

test("no road for this weight is said, and so is a place too far from every road", () => {
  const r = new MotionRoads(net());
  assert.equal(r.way(at[0]!, at[4]!, { kg: 12_000 }, T), null);
  assert.equal(r.line(at[0]!, at[4]!, { kg: 12_000 }, T), null);
  assert.equal(r.way(at[0]!, at[4]!, { kg: 7_500 }, T)?.metres, 2000);
  assert.equal(r.way(at[0]!, [0, 40_000], {}, T), null, "2 449 m from the last crossing, more than 1 000");
});

test("a whole route: the heavy truck leaves the light street's stop out, the van takes both", () => {
  const stops = [{ id: "far", place: at[4]!, from: null, to: null, stay_s: 60, load: 1 }, { id: "near", place: at[1]!, from: null, to: null, stay_s: 60, load: 1 }];
  const ask = { start: at[0]!, leave: T, speed: "vehicle" as const, room: 10, hours_s: 36_000, back: at[0]!, stops, road: new MotionRoads(net()).way };
  const truck = dsRoute({ ...ask, size: { h_cm: 420, kg: 12_000 } }), van = dsRoute({ ...ask, size: { h_cm: 250, kg: 3_000 } });
  assert.deepEqual([truck.stops.map((s) => s.job), truck.left_out, truck.metres, truck.tolls, truck.estimate], [["near"], [{ job: "far", why: "no_road" }], 3000, [{ minor: 1000, currency: "RWF" }], false]);
  assert.deepEqual([van.stops.length, van.left_out, van.metres, van.tolls], [2, [], 4000, []]);
});

test("a blocked road, once it stands, is not used", () => {
  const r = new MotionRoads(net(), "truck", { news: () => [{ road: "low", kind: "flood", t: T, by: "", state: "stands" }] });
  assert.equal(r.way(at[0]!, at[1]!, {}, T)?.metres, 1500);
});

test("the sample streets: every crossing is reached from every other one", () => {
  const a = mrStreets(MOTION_STREETS, "2026-12-24"), r = new MotionRoads(a.net, "car"), ids = [...a.net.nodes.keys()];
  assert.ok(ids.length > 1000);
  for (const i of [1, 200, 700, ids.length - 1]) for (const [x, y] of [[0, i], [i, 0]]) assert.ok(r.way(a.net.nodes.get(ids[x!]!)!.at, a.net.nodes.get(ids[y!]!)!.at, {}, T), `${x} to ${y}`);
});

test("a round zone is drawn at its own size", () => {
  const c: LocPlace = [-1_293_000, 36_812_000], e = fmEdge({ shape: "circle", lat: c[0], lon: c[1], radius_m: 280 });
  assert.equal(e.length, 36); for (const p of e) assert.ok(Math.abs(locDistanceM(c, p) - 280) <= 2);
});
