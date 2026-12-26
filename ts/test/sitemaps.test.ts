import assert from "node:assert/strict";
import test from "node:test";
import { cmpShow, cmpSight } from "../src/cammap.js";
import { camSample } from "../src/camsample.js";
import type { FleetMap } from "../src/fleetmap.js";
import { gmShow } from "../src/gatemap.js";
import { locDistanceM, locInZone } from "../src/location.js";
import type { LocPlace } from "../src/location.js";

const at: LocPlace = [-1_283_300, 36_823_500], host = (who: string) => ({ t: (k: string) => k, name: (c: string) => c, num: String, me: () => who }), far = { spots: (l: readonly LocPlace[]) => l.map((_, i) => ({ x: i * 100, y: 100 })) } as unknown as FleetMap;
test("a camera sees a slice of the ground: ahead of it, as far as it reaches, never behind", () => {
  const p = cmpSight(at, 90, 50); assert.equal(p.length, 10); assert.ok(p.slice(1).every((x) => Math.abs(locDistanceM(at, x) - 50) <= 1));
  assert.ok(locInZone([at[0], at[1] + 200], { shape: "polygon", points: p })); assert.ok(!locInZone([at[0], at[1] - 200], { shape: "polygon", points: p }));      // 200 micro-degrees east is about 22 m
});
test("cameras go on the map only by who may set them up, near their own site, and each person sees only theirs", () => {
  const w = camSample("LK 1"), C = w.cams, yard = w.cam["yard"]!, n = C.log.length;
  assert.equal(C.placeCamera(yard, { at, dir: 0, reach_m: 20 }, "g1").why, "not_allowed"); assert.equal(C.placeCamera(yard, { at: null, dir: 0, reach_m: 20 }, "o1").why, "place"); assert.equal(C.placeCamera(yard, { at, dir: 360, reach_m: 20 }, "o1").why, "not_whole"); assert.equal(C.placeCamera(yard, { at, dir: 0, reach_m: 501 }, "o1").why, "not_whole");
  assert.equal(C.placeCamera(yard, { at: [at[0] + 100_000, at[1]], dir: 0, reach_m: 20 }, "o1").why, "far");      // about 11 km away
  assert.ok(C.placeCamera(yard, { at, dir: 0, reach_m: 20 }, "o1").ok); assert.equal(C.log.length, n + 1); assert.deepEqual(C.log.at(-1)!.what, "placed");
  const all = cmpShow(C, [{ site: w.site, camera: yard }], host("o1"), far)!; assert.equal(all.zones!.length, C.cameras.length); assert.equal(all.marks.filter((m) => m.text.startsWith("!")).length, 2);      // the site and its camera
  assert.equal(cmpShow(C, [], host("c1"), far)!.zones!.length, 0); assert.ok(!JSON.stringify(cmpShow(C, [], host("c1"), far)).includes(`camera:${yard}`));
});
test("a driver's map holds only roads and places, and never the driver", () => {
  assert.equal(gmShow([], [], (k) => k), null); const s = gmShow([{ id: "r1", name: "Hill Road", line: [at, [at[0], at[1] + 9_000], [at[0], at[1] + 18_000]] }, { id: "r2", name: "Nowhere", line: [at] }], [{ id: "p", name: "Palm Court", at }], (k) => k)!;
  assert.equal(s.paths!.length, 1); assert.deepEqual(s.marks.map((m) => m.text), ["Palm Court", "Hill Road"]); assert.ok(s.marks.every((m) => !m.press));
});
