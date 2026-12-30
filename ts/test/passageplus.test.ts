/** Ports, routes, past days, notices and the day of flights: every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveAir } from "../src/airlive.js";
import type { LocKept } from "../src/location.js";
import { LivePassage } from "../src/passageplus.js";
import { PlaceBook } from "../src/placebook.js";

const boss = (w: string): boolean => w === "grace", make = (side: "sea" | "air") => { const b = new PlaceBook(); return { b, P: new LivePassage(side, () => b, boss) }; };

test("a route over own ports: distance, bearing, times, areas and fuel", () => {
  const { P } = make("sea"); assert.equal(P.place("paul", "A", [0, 0]).why, "not_allowed"); assert.equal(P.place("grace", "A", null).why, "place"); P.place("grace", "A", [0, 0], "Channel 12"); P.place("grace", "B", [0, 1_000_000]); P.place("grace", "C", [1_000_000, 1_000_000]);
  assert.equal(P.route("grace", "Round", ["A"]).why, "stops"); assert.equal(P.route("grace", "Round", ["A", "a"]).why, "stops"); assert.equal(P.route("grace", "Round", ["A", "Moon"]).why, "no_place"); const id = P.route("grace", "Round", ["A", "B", "C"]).id!; assert.equal(P.route("grace", "round", ["A", "B"]).why, "name_taken");
  const r = P.routes[0]!, l = P.legs(r, 5000, 1000); assert.equal(l.length, 2); assert.ok(Math.abs(l[0]!.distance_m - 111_195) < 150, "one degree on the equator is about 111.2 km"); assert.deepEqual(l.map((x) => x.bearing), [90, 0]); assert.equal(l[0]!.at, 1000 + Math.ceil(l[0]!.distance_m / 5)); assert.equal(l[1]!.at, l[0]!.at + Math.ceil(l[1]!.distance_m / 5));
  const areas = [{ name: "Bay", zone: { shape: "circle" as const, lat: 0, lon: 500_000, radius_m: 2000 } }, { name: "Far", zone: { shape: "circle" as const, lat: -500_000, lon: 0, radius_m: 2000 } }]; assert.deepEqual(P.touches(r, areas, 3704), ["Bay"]);
  assert.equal(P.fuel(10_000, [{ distance_m: 100, ml: 50 }, { distance_m: 100, ml: 50 }]), null, "two voyages say nothing"); assert.deepEqual(P.fuel(100_000, [{ distance_m: 50_000, ml: 40_000 }, { distance_m: 100_000, ml: 100_000 }, { distance_m: 50_000, ml: 60_000 }]), { ml: 100_000, most_ml: 120_000, voyages: 3 }, "200 l for 200 km; the thirstiest used 60 l for 50 km");
  assert.equal(P.unplace("grace", "B").why, "in_use"); P.drop("grace", id); assert.ok(P.unplace("grace", "B").ok); assert.equal(P.at("B"), null);
});

test("notices: what may mean danger is never switched off, and each person chooses for themself", () => {
  const { P } = make("sea"); assert.equal(P.want("paul", "late" as never).why, "always"); P.want("paul", "arrived"); assert.equal(P.wants("paul", "arrived"), false); assert.ok(P.wants("grace", "arrived")); P.want("paul", "arrived"); assert.ok(P.wants("paul", "arrived")); assert.ok(P.wants("paul", "overboard")); assert.equal(make("air").P.want("paul", "stayed").why, "not_there");
});

test("a day of flights: clashes, what one move moves, and moving them all together", () => {
  let now = 0; const A = new LiveAir([{ id: "grace", role: "owner" }, { id: "paul", role: "pilot" }, { id: "rose", role: "pilot" }], () => now), { P } = make("air"), H = 3600, a = A.addCraft({ name: "A", kind: "aircraft", by: "grace" }).id!, b = A.addCraft({ name: "B", kind: "aircraft", by: "grace" }).id!;
  const plan = (craft: string, ref: string, pilot: string, from: number, to: number): string => A.plan({ craft, ref, pilot, from: "X", to: "Y", leave: from, deadline: to, endurance_s: 5 * H, souls: 2, by: "grace" }).id!;
  const f1 = plan(a, "1", "paul", 8 * H, 10 * H), f2 = plan(a, "2", "paul", 10 * H + 1200, 12 * H), f3 = plan(b, "3", "paul", 13 * H, 15 * H), f4 = plan(b, "4", "rose", 20 * H, 21 * H);
  assert.deepEqual(P.day(A.flights, 0, 24 * H).map((x) => x.flights.map((y) => y.clash)), [[null, "craft"], [null, null]], "20 minutes on the ground, 30 are needed");
  assert.equal(P.setTurn("paul", 600).why, "not_allowed"); assert.ok(P.setTurn("grace", 1200).ok); assert.equal(P.day(A.flights, 0, 24 * H)[0]!.flights[1]!.clash, null);
  // one hour later: flight 2 must wait one hour too, then ends at 13:00 and its pilot is ready at 13:20, so flight 3 waits 20 minutes; flight 4 has another pilot and time enough
  assert.deepEqual(P.moved(A.flights, f1, H).map((m) => [m.flight, m.by_s, m.why]), [[f1, H, "chosen"], [f2, H, "craft"], [f3, 1200, "pilot"]]); assert.ok(f4);
  assert.equal(A.retime([{ flight: f1, by_s: H }], "grace").why, "craft_taken", "alone it would run into flight 2"); assert.equal(A.retime([{ flight: f1, by_s: H }], "paul").why, "not_allowed"); assert.ok(A.retime(P.moved(A.flights, f1, H), "grace").ok); assert.deepEqual(A.flights.map((f) => f.leave), [9 * H, 11 * H + 1200, 13 * H + 1200, 20 * H]);
  now = 9 * H + 60; assert.equal(A.retime([{ flight: f1, by_s: 0 }], "grace").why, "times"); A.start(f1, now, "grace"); assert.deepEqual(P.moved(A.flights, f1, 60), [], "a flight in the air is not moved");
});

test("what a tracker says: moves off, takes off, lands, parks; one bad jump says nothing", () => {
  const { P } = make("air"), k: LocKept[] = []; let lon = 0, t = 0; const go = (n: number, udeg: number): void => { for (let i = 0; i < n; i++) { k.push({ device: "a", seq: k.length, t, lat: 0, lon, acc_m: 10, state: "ok" }); t += 60; lon += udeg; } };
  go(3, 0); go(3, 3000); go(4, 40_000); go(3, 3000); go(4, 0);                                                                       // a minute apart: 3000 micro-degrees are 334 m or 5.6 m a second, 40,000 are 74 m a second
  assert.deepEqual(P.stages(k), [{ what: "moves", t: 180 }, { what: "took_off", t: 360 }, { what: "landed", t: 600 }, { what: "parked", t: 780 }]); assert.equal(P.past(k, 600, 1).length, 11, "0 to 600 seconds");
  const j = k.slice(0, 3).map((x) => ({ ...x })); j.push({ ...j[2]!, seq: 3, t: 180, lon: 40_000 }, { ...j[2]!, seq: 4, t: 240 }, { ...j[2]!, seq: 5, t: 300 }); assert.deepEqual(P.stages(j), [], "there and back again within two minutes");
});
