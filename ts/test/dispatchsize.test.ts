import { test } from "node:test";
import assert from "node:assert/strict";
import { dsRoute, dsTooBig } from "../src/dispatchlive.js";
import type { DsRoad, DsRouteAsk, DsSize } from "../src/dispatchlive.js";
import { LiveMotion } from "../src/motionlive.js";
import type { LocPlace } from "../src/location.js";

const T = 1_800_000_000, east = (km: number): LocPlace => [0, km * 10_000], TRUCK: DsSize = { h_cm: 400, w_cm: 255, l_cm: 1200, kg: 18_000 };
const stop = (id: string, km: number, limit?: DsSize) => ({ id, place: east(km), from: null, to: null, stay_s: 0, load: 1, ...(limit ? { limit } : {}) });
const ask = (stops: ReturnType<typeof stop>[], more: Partial<DsRouteAsk> = {}): DsRouteAsk => ({ start: east(0), leave: T, speed: "vehicle", room: 100, hours_s: 36_000, stops, ...more });
const km = (p: LocPlace): number => p[1] / 10_000;

test("a place that is too low, narrow, short or light for the vehicle is left out, and an unknown measure is never guessed", () => {
  assert.equal(dsTooBig(TRUCK, { h_cm: 400 }), null); assert.equal(dsTooBig(TRUCK, { h_cm: 399 }), "h_cm"); assert.equal(dsTooBig(TRUCK, { kg: 7500 }), "kg"); assert.equal(dsTooBig({}, { h_cm: 100 }), null); assert.equal(dsTooBig(TRUCK, undefined), null);
  const p = dsRoute(ask([stop("a", 1), stop("b", 2, { h_cm: 320 }), stop("c", 3, { h_cm: 420, kg: 20_000 })], { size: TRUCK }));
  assert.deepEqual([p.stops.map((s) => s.job), p.left_out, p.estimate, p.tolls], [["a", "c"], [{ job: "b", why: "size" }], true, []]);
  assert.equal(dsRoute(ask([stop("b", 2, { h_cm: 320 })], { size: { h_cm: 250 } })).stops.length, 1);
});

test("with a road map: its own ways, a low bridge the truck goes round, and tolls added up by hand", () => {
  // 1 km takes 60 s. The bridge between 1 and 2 is 380 cm high: a truck of 400 goes 5 km round instead of 1. Every way past 2 has a toll of 1.50.
  const road: DsRoad = (a, b, s) => { const x = km(a), y = km(b), lo = Math.min(x, y), hi = Math.max(x, y), bridge = lo < 2 && hi >= 2, m = (hi - lo + (bridge && (s.h_cm ?? 0) > 380 ? 4 : 0)) * 1000; return { metres: m, s: (m / 1000) * 60, tolls: hi > 2 ? [{ minor: 150, currency: "EUR" }] : [] }; };
  const stops = [stop("c", 3), stop("a", 1), stop("b", 2)], van = dsRoute(ask(stops, { road, size: { h_cm: 260 }, back: east(0) })), truck = dsRoute(ask(stops, { road, size: TRUCK, back: east(0) }));
  assert.deepEqual([van.metres, van.ends - T, van.estimate], [6000, 360, false]);              // 3 out and 3 back
  assert.deepEqual([truck.metres, truck.ends - T], [14_000, 840]);                             // and twice 4 km round
  assert.deepEqual(van.tolls, [{ minor: 300, currency: "EUR" }]);                              // to c and away from it
});

test("no road the vehicle may use: the stop is said, never dropped, and the rest is still planned", () => {
  const road: DsRoad = (a, b, s) => (km(a) === 9 || km(b) === 9) && (s.kg ?? 0) > 7500 ? null : { metres: Math.abs(km(a) - km(b)) * 1000, s: Math.abs(km(a) - km(b)) * 60 };
  const p = dsRoute(ask([stop("old_town", 9), stop("a", 1)], { road, size: TRUCK }));
  assert.deepEqual([p.stops.map((s) => s.job), p.left_out], [["a"], [{ job: "old_town", why: "no_road" }]]);
  assert.equal(dsRoute(ask([stop("old_town", 9), stop("a", 1)], { road, size: { kg: 3500 } })).stops.length, 2);
  // An island pair: each reached from the start, with no way between them.
  const split: DsRoad = (a, b) => (km(a) === 1 && km(b) === 2) || (km(a) === 2 && km(b) === 1) ? null : { metres: 1000, s: 60 };
  const q = dsRoute(ask([stop("a", 1), stop("b", 2)], { road: split, hours_s: 200_000 })); assert.deepEqual([q.stops.length, q.left_out.map((x) => x.why), q.ends - T], [1, ["no_road"], 60]);
});

test("a unit's measures are whole, and only a manager writes them", () => {
  const M = new LiveMotion([{ id: "o", role: "owner" }, { id: "d", role: "driver" }], () => T), u = M.addUnit({ name: "Truck", kind: "vehicle", by: "o" }).id!;
  assert.deepEqual([M.setSize(u, { h_cm: 400 }, "d").why, M.setSize(u, {}, "o").why, M.setSize(u, { kg: 1.5 }, "o").why, M.setSize("x", { kg: 1 }, "o").why], ["not_allowed", "size", "size", "no_unit"]);
  assert.ok(M.setSize(u, TRUCK, "o").ok); assert.deepEqual(M.unit(u)!.size, TRUCK);
});
