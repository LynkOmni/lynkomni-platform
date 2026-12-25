/** LynkMotion Sea and Air and LynkGuard on LynkMap: made-up positions, worked by hand beside each check. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { LocKept } from "../src/location.js";
import { GuardView } from "../src/guardview.js";
import { AirView, SeaView } from "../src/seaairview.js";
import { tkLast, tkReplay, tkWays } from "../src/trackmap.js";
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
