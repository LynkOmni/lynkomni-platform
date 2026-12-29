import test from "node:test";
import assert from "node:assert/strict";
import { LiveCameraFigures, FG_COLS } from "../src/camfigures.js";
import { camSample } from "../src/camsample.js";
import type { CamSample } from "../src/camsample.js";

const make = (): { w: CamSample; G: LiveCameraFigures; line: string; cross: (back: number, way: "in" | "out") => void; now: number } => {
  const w = camSample("x"), G = new LiveCameraFigures(w.watch), A = w.alarms, C = w.cams, now = C.now(); C.offset = -(now % 86_400) + 72_000;   // eight in the evening at the place
  const line = A.addZone({ camera: w.cam["door"]!, kind: "line", points: [[0, 5000], [10_000, 5000]] }, "o1").id!;
  return { w, G, line, now, cross: (back, way) => { A.counted.push({ camera: w.cam["door"]!, zone: line, t: now - back, way, kind: "person" }); } };
};
test("people are counted for each hour and day at the place's own clock; vehicles are not people", () => {
  const { w, G, cross, now, line } = make(); cross(7_300, "in"); cross(7_200, "in"); cross(100, "out"); cross(90_000, "in"); w.alarms.counted.push({ camera: w.cam["door"]!, zone: line, t: now - 50, way: "in", kind: "vehicle" });
  const H = G.hours(w.site, now); assert.equal(H.length, 21); assert.deepEqual([H[17]!.in, H[18]!.in, H[19]!.out, H[20]!.in], [1, 1, 1, 0]); const D = G.days(w.site); assert.equal(D.length, 7); assert.deepEqual([D[6]!.in, D[6]!.out, D[5]!.in, D[0]!.in], [2, 1, 1, 0]);
});
test("inside now never falls below nothing, starts again when somebody saw it empty, and a full place is told once", () => {
  const { w, G, cross } = make(); cross(500, "out"); assert.equal(G.inside(w.site), 0); for (const n of [400, 300, 200, 100]) cross(n, "in"); assert.equal(G.inside(w.site), 3); assert.equal(G.setLimit(w.site, 3, "g1").why, "not_allowed"); assert.equal(G.setLimit(w.site, 0, "o1").why, "not_whole"); G.setLimit(w.site, 3, "o1");
  const own = (): number => w.alarms.alarms.filter((a) => a.zone === `full:${w.site}`).length; G.tick(); G.tick(); assert.equal(own(), 1); cross(0, "out"); G.tick(); cross(0, "in"); G.tick(); assert.ok(own() >= 1); assert.ok(G.isEmpty(w.site, "g1").ok); w.alarms.counted = w.alarms.counted.filter((x) => x.t < w.cams.now()); assert.equal(G.inside(w.site), 0);
});
test("where people stood shows only from five people up, and never under a covered part", () => {
  const { w, G, now } = make(), c = w.cam["yard"]!, put = (i: number, at: [number, number], s: number): void => { w.watch.seen.push({ id: `h${i}`, camera: c, from: now - 1000 + i, to: now - 1000 + i + s, kind: "person", colour: null, at, end: at, plate: null }); };
  const from = now - 1000, until = now; for (let i = 0; i < 4; i++) put(i, [100, 100], 40); put(9, [8000, 3000], 200); assert.equal(G.heat(c, from, until), null); put(5, [5000, 9000], 10);
  const h = G.heat(c, from, until)!; assert.equal(h.people, 5); assert.equal(h.parts[0], 100); assert.equal(h.parts.length, FG_COLS * 9); assert.equal(h.parts[8 * FG_COLS + 8], 6);
});
test("the till's list stands beside its camera; a return with nobody there is only something to look at", () => {
  const { w, G, now } = make(), c = w.cam["till"]!; w.watch.sale({ id: "a", camera: c, t: now - 7_000, kind: "sale", ref: "R-1" }); w.watch.sale({ id: "b", camera: c, t: now - 6_000, kind: "refund", ref: "R-2" }); assert.deepEqual(G.sales(c, now - 9_000, now).map((s) => [s.id, s.look]), [["b", ""], ["a", ""]]);
  assert.equal(G.setTill(c, null, "g1").why, "not_allowed"); G.setTill(c, [[0, 0], [10_000, 0], [10_000, 10_000], [0, 10_000]], "o1"); assert.deepEqual(G.sales(c, now - 9_000, now).map((s) => s.look), ["nobody_there", ""]);
});
test("a day in one minute gives its time to what was seen, never more than sixty moments, all of them recorded", () => {
  const { w, G, now } = make(), c = w.cam["door"]!, M = G.minute(c, now); assert.ok(M.length > 40 && M.length <= 60); assert.deepEqual(M, [...M].sort((a, b) => a - b)); assert.ok(M.every((t) => w.cams.pieces.some((p) => p.camera === c && p.start <= t && t < p.end))); assert.ok(M.some((t) => w.watch.seen.some((s) => s.camera === c && s.from <= t && t <= s.to))); assert.deepEqual(G.minute(c, now - 9 * 86_400), []);
});
test("a round needs two views, stops for a person and for an alarm, and goes on by itself", () => {
  const { w, G } = make(), c = w.cam["yard"]!; w.alarms.alarms.length = 0; assert.equal(G.keepView(w.cam["door"]!, "x", "o1").why, "cannot_move"); assert.equal(G.keepView(c, " ", "o1").why, "name_missing"); const a = G.keepView(c, "Gate", "g1").id!; assert.equal(G.setRound(c, true, 20, "o1").why, "two_views"); G.moved(c, "left"); G.moved(c, "near"); const b = G.keepView(c, "Fence", "g1").id!;
  assert.equal(G.setRound(c, true, 5, "o1").why, "times"); assert.equal(G.setRound(c, true, 20, "g1").why, "not_allowed"); assert.ok(G.setRound(c, true, 20, "o1").ok); assert.equal(G.going(c), a); G.rounds[c]!.since -= 20; assert.equal(G.going(c), b); assert.deepEqual(G.where(c), { pan: -1, tilt: 0, near: 1 });
  assert.ok(G.show(c, a, "m1").ok); assert.equal(G.going(c), ""); w.watch.moving[c]!.t -= 100; assert.equal(G.going(c), a); w.alarms.own("own", w.site, c, "z", w.cams.now()); assert.equal(G.going(c), ""); w.alarms.alarms.length = 0; G.dropView(c, b, "o1"); assert.equal(G.rounds[c], undefined);
});
test("climbing is on trial: seen and counted for the owner where it is switched on, and it calls nobody", () => {
  const { w } = make(), A = w.alarms, c = w.cam["yard"]!; A.alarms.length = 0; A.zones = []; const see = (id: string): string[] => A.sight({ id, camera: c, t: w.cams.now(), track: id, kind: "person", at: [5000, 5000], sure: 95, climbs: true }); see("c1"); assert.equal(A.tried.filter((x) => x.climbs).length, 0); assert.equal(A.setClimbing(c, true, "g1").why, "not_allowed"); A.setClimbing(c, true, "o1"); assert.deepEqual(see("c2"), []); assert.equal(A.tried.filter((x) => x.climbs).length, 1); assert.equal(A.alarms.length, 0);
});
test("a queue calls only once it stayed too long for as long as the owner said", () => {
  const { w } = make(), A = w.alarms, C = w.cams, c = w.cam["till"]!; let t = C.now() - 200; A.zones = []; A.addZone({ camera: c, kind: "crowd", points: [[0, 0], [10_000, 0], [10_000, 10_000], [0, 10_000]], most: 2, min_s: 60, modes: ["open", "closed", "away"] }, "o1");
  const see = (n: number): number => { let k = 0; for (let i = 0; i < n; i++) k += A.sight({ id: `q${t}-${i}`, camera: c, t, track: `p${i}`, kind: "person", at: [5000, 5000], sure: 95 }).length; return k; };
  for (let i = 0; i < 14; i++) { assert.equal(see(3), 0); t += 4; } let n = 0; for (let i = 0; i < 4; i++) { n += see(3); t += 4; } assert.ok(n > 0);
});
