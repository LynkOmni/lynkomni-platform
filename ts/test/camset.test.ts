import test from "node:test";
import assert from "node:assert/strict";
import { cvUnturn } from "../src/cctv.js";
import { stShape } from "../src/camset.js";
import { camSample } from "../src/camsample.js";
import { LiveCameraAnswers } from "../src/camanswer.js";

test("two taps make an area or a line, whichever is tapped first", () => { assert.deepEqual(stShape(0, 47, false), [[0, 0], [10_000, 0], [10_000, 10_000], [0, 10_000]]); assert.deepEqual(stShape(47, 0, false), stShape(0, 47, false)); assert.deepEqual(stShape(0, 7, true), [[625, 833], [9375, 833]]); });
test("a tap on a turned picture lands on the picture as the camera makes it", () => {
  assert.deepEqual(cvUnturn([100, 200], 0), [100, 200]); assert.deepEqual(cvUnturn([1_000, 2_000], 180), [9_000, 8_000]); assert.deepEqual(cvUnturn([5_000, 5_000], 90), [5_000, 5_000]);
  // Turned a quarter to the right, what is at the top of the screen is the left side of the camera's picture.
  assert.deepEqual(cvUnturn([5_000, 0], 90), [0, 5_000]); assert.deepEqual(cvUnturn([5_000, 0], 270), [10_000, 5_000]);
});
test("a camera's name, place, quality and turning change later; a changing room is refused, a guard may not", () => {
  const w = camSample("x"), C = w.cams, c = w.cam["door"]!; assert.equal(C.setUp(c, { name: "Side door" }, "g1").why, "not_allowed"); assert.equal(C.setUp(c, { place: "changing_room" }, "o1").why, "never_here"); assert.equal(C.setUp(c, { name: " " }, "o1").why, "name_missing"); assert.equal(C.setUp(c, { turned: 45 }, "o1").why, "not_whole");
  assert.ok(C.setUp(c, { name: " Side door ", kbps: 1000, turned: 90, note: "Ladder needed" }, "m1").ok); const x = C.camera(c)!; assert.deepEqual([x.name, x.kbps, x.turned, x.note, x.place], ["Side door", 1000, 90, "Ladder needed", "public"]);
});
test("a camera taken down leaves every list, keeps its video, and frees its place in the plan", () => {
  const w = camSample("x"), C = w.cams, c = w.cam["yard"]!, n = C.cameras.length, had = C.pieces.filter((p) => p.camera === c && !p.gone).length; assert.equal(C.takeDown(c, "g1").why, "not_allowed"); assert.ok(C.takeDown(c, "m1").ok);
  assert.equal(C.cameras.length, n - 1); assert.equal(C.camera(c)!.name, "cv_s_yard"); assert.ok(C.camera(c)!.gone); assert.equal(C.pieces.filter((p) => p.camera === c && !p.gone).length, had); C.tidy(); assert.equal(C.takeDown(c, "m1").why, "no_camera"); assert.equal(C.restart(c, "o1").why, "no_camera");
});
test("starting a camera again leaves the minutes empty until it answers; a new one in its place keeps name and areas", () => {
  const w = camSample("x"), C = w.cams, c = w.cam["till"]!; C.tells = null; C.restart(c, "o1"); assert.equal(C.camera(c)!.at.state, "not_recording"); assert.ok(C.arrived(c, "o1").ok); C.blink(c, "g1"); assert.equal(C.camera(c)!.blinks, C.now() + 60);
  assert.ok(C.camera(c)!.signer); C.swap(c, "o1"); assert.equal(C.camera(c)!.signer, null); assert.equal(C.camera(c)!.name, "cv_s_till");
});
test("an area calls only while the place is as chosen and between its hours, over midnight too", () => {
  const w = camSample("x"), A = w.alarms, C = w.cams, c = w.cam["floor"]!; let n = 0; const all: [number, number][] = [[0, 0], [10_000, 0], [10_000, 10_000], [0, 10_000]].map((p) => [p[0]!, p[1]!]);
  const id = A.addZone({ camera: c, kind: "motion", points: all, modes: ["open", "closed", "away"] }, "o1").id!, see = (): number => { n++; return A.sight({ id: `t${n}`, camera: c, t: C.now(), track: `k${n}`, kind: "person", at: [5_000, 5_000], sure: 90 }).length; };
  const m = Math.floor((((C.now() + C.offset) % 86_400) + 86_400) % 86_400 / 60), at = (d: number): number => (m + d + 1_440) % 1_440; assert.equal(see(), 1); A.setZone(id, { between: [at(10), at(20)] }, "o1"); assert.equal(see(), 0); A.setZone(id, { between: [at(-5), at(700)] }, "o1"); assert.equal(see(), 1);
  assert.equal(A.setZone(id, { modes: [] }, "o1").why, "times"); assert.equal(A.setZone(id, { on: false }, "g1").why, "not_allowed"); A.setZone(id, { on: false }, "o1"); assert.equal(see(), 0); assert.ok(A.removeZone(id, "o1").ok); assert.equal(A.removeZone(id, "o1").why, "not_found");
});
test("somebody is always told: the last person stays, a rest of one hour passes ordinary alarms on, urgent ones still come", () => {
  const w = camSample("x"), A = w.alarms, N = new LiveCameraAnswers(A), s = w.site; assert.equal(A.setAnswers(s, [], "o1").why, "last_one"); assert.equal(A.setAnswers(s, ["g1"], "g1").why, "not_allowed"); assert.equal(A.setAnswers(s, ["c1"], "o1").why, "no_person"); assert.ok(A.setAnswers(s, ["m1", "g1"], "o1").ok);
  assert.deepEqual(A.asks({ site: s, from: null, level: "check" } as never), ["m1", "g1"]); A.rest("m1", true); assert.deepEqual(A.asks({ site: s, from: null, level: "check" } as never), ["g1"]); assert.deepEqual(A.asks({ site: s, from: null, level: "urgent" } as never), ["m1", "g1"]);
  A.rest("g1", true); assert.deepEqual(A.asks({ site: s, from: null, level: "check" } as never), ["m1", "g1"], "nobody left: everybody again"); A.rest("m1", false); assert.equal(A.resting("m1"), 0); assert.ok(N.open(s).length);
});
test("nobody where somebody should be: only while the place is open, once for each time, and it names nobody", () => {
  const w = camSample("x"), O = w.own, C = w.cams, c = w.cam["till"]!, own = (): number => w.alarms.alarms.filter((a) => a.kind === "own").length; assert.equal(O.setNobody(c, 0, "o1").why, "times"); assert.ok(O.setNobody(c, 15, "o1").ok); O.nobody[0]!.from = C.now() - 3_600; O.tick(); assert.equal(own(), 0, "the place is closed");
  C.setMode(w.site, "open", "o1"); O.nobody[0]!.from = C.now() - 3_600; O.tick(); O.tick(); assert.equal(own(), 1); assert.equal(w.alarms.alarms.at(-1)!.zone, `nobody:${c}`); O.setNobody(c, null, "o1"); assert.equal(O.nobody.length, 0);
});
