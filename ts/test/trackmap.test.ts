/** LynkMotion Sea and Air and LynkGuard on LynkMap: made-up positions, worked by hand beside each check. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { LocKept } from "../src/location.js";
import { GuardView } from "../src/guardview.js";
import { AirView, SeaView } from "../src/seaairview.js";
import { tkLast, tkReplay, tkWays } from "../src/trackmap.js";
import { LivePropertyLinks } from "../src/propertylinks.js";
import { SchoolView } from "../src/schoolview.js";
import { fmGroups } from "../src/fleetmap.js";
import type { PlShow } from "../src/placemap.js";

const at = (t: number, lat: number, state: LocKept["state"] = "ok"): LocKept => ({ device: "d", seq: t, t, lat, lon: 0, acc_m: 10, state });
const ctx = { t: (k: string, x?: Record<string, string | number>): string => (x ? `${k}${JSON.stringify(x)}` : k), icon: (): string => "", today: "2027-01-05" };
const shown = (v: unknown): PlShow | null => (v as { onMap: () => PlShow | null }).onMap();

test("silence is a dashed line, a doubtful position is never the place, and one position has nothing to play", () => {
  const k = [at(0, 1), at(60, 2), at(5000, 3), at(5060, 4), at(5120, 99, "jump")];                       // 4,940 seconds of silence between the second and the third
  assert.deepEqual(tkWays(k, 600), [{ pts: [[1, 0], [2, 0]] }, { pts: [[2, 0], [3, 0]], gap: true }, { pts: [[3, 0], [4, 0]] }]);
  assert.equal(tkLast(k)!.lat, 4); assert.equal(tkReplay(k, 600)!.track.length, 4); assert.equal(tkReplay([at(0, 1)]), null); assert.equal(tkLast([]), null);
});

test("boats on the map: a skipper sees only their own, pressing one opens its voyage and is written down", () => {
  const v = new SeaView(ctx); assert.ok(!v.draw("vf_voyages").includes("seMap")); v.act(["sample"]); assert.ok(v.draw("vf_voyages").includes('id="seMap"')); assert.ok(!v.draw("vf_voyages").includes("seMapN"));
  const all = shown(v)!, own = all.marks.filter((m) => m.layer === "own"); assert.deepEqual(own.map((m) => m.text).sort(), ["Malaika", "Nuru"], "Upendo has not left"); assert.equal(all.marks.filter((m) => m.layer === "others").length, 3); assert.equal(all.zones!.length, 1); assert.equal(all.replay, null);
  v.act([`mspot`, `m${all.marks.indexOf(own[0]!)}`]); assert.ok(shown(v)!.replay!.track.length > 1); assert.equal(v.f["open"], own[0]!.key); assert.equal(v.looks.length, 1);
  v.input("who", "Samuel"); assert.deepEqual(shown(v)!.marks.filter((m) => m.layer === "own").map((m) => m.text), ["Nuru"]);
});

test("flights on the map: an airfield nobody placed is asked for, and a pilot sees only their own flight", () => {
  const v = new AirView(ctx); v.act(["sample"]); const s = shown(v)!; assert.deepEqual(s.marks.filter((m) => m.layer === "own").map((m) => m.text).sort(), ["9XR-AB", "9XR-CD"]); assert.ok(s.ways!.some((w) => w.gap)); assert.ok(!v.draw("vf_flights").includes("aiMapN"));
  for (const [k, x] of [["pilot", "Paul"], ["ref", "F-300"], ["a", "HKNW"], ["b", "FZNA"], ["souls", "1"], ["inh", "20"], ["within", "3"], ["fuel", "5"]] as const) v.input(`f:${k}`, x); v.act(["plan"]); assert.ok(v.draw("vf_flights").includes("aiMapN"), v.note?.text);
  v.input("who", "Chantal"); assert.deepEqual(shown(v)!.marks.filter((m) => m.layer === "own").map((m) => m.text), ["9XR-CD"]);
});

test("LynkGuard's map is for the owner and the manager, never a driver, and one shared field is one zone", () => {
  const v = new GuardView(ctx); v.act("of:gd:sample"); assert.ok(v.draw("gd_things").includes('id="gdMap"')); const s = shown(v)!; assert.equal(s.zones!.length, 1); assert.deepEqual(s.marks.map((m) => m.key).sort(), ["Cow 12", "Cow 15", "Drill 12", "Motorbike 3", "Trailer 2", "Van 7"]);
  v.act(`of:gd:mspot:m${s.marks.findIndex((m) => m.key === "Van 7")}`); assert.equal(v.looks[0]!.unit, "Van 7"); assert.equal(shown(v)!.replay!.track.length, 7);
  v.input("of:gd:who", "Paul"); assert.equal(shown(v), null); assert.ok(!v.draw("gd_things").includes("gdMap"));
});

test("marks with a name are put together when they would cover each other sideways", () => {
  // two names of 80 and 60 pixels, 50 apart: half of each is 70, so they cover each other; 34 pixels lower they do not
  assert.deepEqual(fmGroups([{ x: 0, y: 0 }, { x: 50, y: 10 }], 38, [80, 60]), [[0, 1]]); assert.deepEqual(fmGroups([{ x: 0, y: 0 }, { x: 50, y: 34 }], 38, [80, 60]), [[0], [1]]); assert.deepEqual(fmGroups([{ x: 0, y: 0 }, { x: 50, y: 10 }]), [[0], [1]]);
});

test("LynkSchool's map holds the bus and its stops, never a learner, and only while the trip runs", () => {
  const v = new SchoolView({ ...ctx, t: (k: string, x?: Record<string, string | number>) => (k === "sch_stops_eg" ? "Market, Bridge" : ctx.t(k, x)), share: (n: number) => String(n), money: (n: number) => String(n), minor: () => 0, currency: () => "USD", offset: () => 0 } as never); v.act("of:sch:sample"); v.f["route"] = v.care.C.routes[0]!.id; const what = (): PlShow => shown(v.care)!;
  const C = v.care.C, home = C.trips.at(-1)!, said = JSON.stringify(what().marks); assert.deepEqual(what().marks.map((m) => m.layer), ["bus", "stops", "stops"]); assert.equal(what().zones!.length, 1); for (const l of v.E.learners) assert.ok(!said.includes(l.name), l.name);
  assert.equal(C.atSchool(home.id, "omar"), false, "half of the way home"); assert.deepEqual(C.busWay(home.id, "Nadia"), [], "a guardian gets nothing"); assert.ok(v.draw("sch_bus").includes('id="schMap"')); v.who = "Nadia"; assert.equal(shown(v.care), null); v.who = "omar";
  for (const l of C.onBoard(home.id)) assert.ok(C.getOff(home.id, "omar", l, "Nadia").ok); assert.ok(C.endTrip(home.id, "omar", true).ok); assert.deepEqual(C.busWay(home.id, "omar"), []); C.busHeard(home.id, [at(1, 1)]); assert.deepEqual(C.busWay(home.id, "omar"), [], "nothing is kept after the trip"); assert.deepEqual(what().marks.map((m) => m.layer), ["stops", "stops"], "no trip, no bus");
  v.act("of:sch:bus:go:to_school"); assert.ok(C.atSchool(C.trips.at(-1)!.id, "omar")); assert.equal(C.setGround("omar", [0, 0], 10).why, "ground"); assert.equal(C.setGround("dan", [0, 0], 100).why, "not_allowed", "a driver does not set the grounds");
});

test("LynkProperty's places on the map: what an ad shows is a square round the middle people see, not round the door", () => {
  const spot = { lat: -1_286_400, lon: 36_817_200 }, q = LivePropertyLinks.square(spot), mid = LivePropertyLinks.near(spot);
  assert.deepEqual(q, [[mid.lat - 2500, mid.lon - 2500], [mid.lat + 2500, mid.lon - 2500], [mid.lat + 2500, mid.lon + 2500], [mid.lat - 2500, mid.lon + 2500]]); assert.ok(spot.lat >= q[0]![0] && spot.lat <= q[1]![0] && spot.lon >= q[0]![1] && spot.lon <= q[2]![1]);
});
