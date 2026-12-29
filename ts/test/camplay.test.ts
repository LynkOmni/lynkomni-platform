import test from "node:test";
import assert from "node:assert/strict";
import { CamPlay } from "../src/camplay.js";
import { camSample } from "../src/camsample.js";

const D = 86_400;
test("playing goes at the chosen speed, stops where it is, and becomes live when it catches up", () => {
  let t = 10_000; const p = new CamPlay(() => t); p.play(); assert.equal(p.playing, false, "live has nothing to play");
  p.go(9_000); assert.equal(p.at(), 9_000); t += 5; assert.equal(p.at(), 9_000, "it stands still"); p.play(); t += 10; assert.equal(p.at(), 9_010);
  p.setSpeed(8); t += 10; assert.equal(p.at(), 9_090); p.setSpeed(3); assert.equal(p.speed, 8); p.play(); t += 50; assert.equal(p.at(), 9_090);
  p.step(-10); assert.equal(p.at(), 9_080); p.play(); t += 1_000; assert.equal(p.at(), 0); assert.equal(p.playing, false);
  p.step(-10); assert.equal(p.at(), t - 10); p.step(500); assert.equal(p.at(), 0, "nothing is shown before it happened");
});
test("zooming stays inside the picture and gives back the whole of it", () => {
  const p = new CamPlay(() => 1); assert.equal(p.box(), null); p.closer(1); assert.deepEqual(p.box(), [2500, 2500, 5000]); for (let i = 0; i < 9; i++) p.pan(1, -1); assert.deepEqual(p.box(), [5000, 0, 5000]);
  for (let i = 0; i < 9; i++) p.closer(1); assert.equal(p.zoom, 8); const b = p.box()!; assert.ok(b[0] >= 0 && b[1] >= 0 && b[0] + b[2] <= 10_000); p.whole(); assert.equal(p.box(), null);
});
test("a time is read in any digits, on the day that is shown, by the clock of the place", () => {
  const p = new CamPlay(() => 0), off = 3_600, day = p.dayOf(3 * D + 100, off); assert.equal(day, 3 * D - off); assert.equal(p.dayOf(3 * D - 1_000, off), 3 * D - off, "00:43 there is already the new day");
  assert.equal(p.typed("14:30", day), day + 52_200); assert.equal(p.typed(" 9.05 ", day), day + 32_700); assert.equal(p.typed("١٤:٣٠", day), day + 52_200); for (const x of ["", "24:00", "12:60", "noon", "1430"]) assert.equal(p.typed(x, day), null);
});
test("what happened before and next", () => { const p = new CamPlay(() => 1_000); p.go(500); assert.equal(p.near([100, 400, 700, 900], 1), 700); assert.equal(p.near([100, 400, 700], -1), 400); assert.equal(p.near([500], 1), null); });
test("each person arranges the cameras for themself; an alarm is always seen, first, and stops the changing", () => {
  let t = 0; const p = new CamPlay(() => t), ids = ["a", "b", "c", "d", "e", "f"], none = (): boolean => false;
  p.forward("m", "c", ids); assert.deepEqual(p.shown("m", ids, none), ["a", "c", "b", "d", "e", "f"]); assert.deepEqual(p.shown("g", ids, none), ids);
  p.toggle("m", "d", ids); assert.ok(!p.shown("m", ids, none).includes("d")); assert.equal(p.shown("m", ids, (x) => x === "d")[0], "d"); p.toggle("m", "d", ids); assert.equal(p.shown("m", ids, none).length, 6);
  const one = new CamPlay(() => 0); one.toggle("m", "a", ["a"]); assert.deepEqual(one.shown("m", ["a"], none), ["a"], "a screen is never empty");
  p.arrange("m").turn = true; assert.deepEqual(p.shown("m", ids, none), ["a", "c", "b", "d"]); t = 10; assert.deepEqual(p.shown("m", ids, none), ["e", "f"]); assert.equal(p.shown("m", ids, (x) => x === "f").length, 6);
});
test("a still picture is saved only by who may take video out, keeps the blur, and is written down", () => {
  const w = camSample("x"), yard = w.cam["yard"]!, C = w.cams, then = C.now() - 3 * 3_600; assert.equal(C.still(yard, then, "g1").why, "not_allowed"); assert.equal(C.log.at(-1)!.what, "refused");
  assert.ok(C.still(yard, then, "m1").ok); assert.equal(C.stills[0]!.blur, false); assert.equal(C.log.at(-1)!.ref, `${yard}:still`); C.setBlur(yard, true, "", "o1"); C.still(yard, then, "m1"); assert.equal(C.stills[1]!.blur, true); assert.notEqual(C.stills[0]!.print, C.stills[1]!.print);
  assert.equal(C.still(yard, C.now() - 9 * D, "o1").why, "nothing_recorded"); assert.equal(C.still(w.cam["cars"]!, 0, "o1").why, "nothing_recorded", "a camera without a picture gives none");
});
test("the parts of a picture cover all of it once", () => { let area = 0; for (let i = 0; i < 12; i++) { const s = CamPlay.square(i); area += (s[1]![0] - s[0]![0]) * (s[2]![1] - s[1]![1]); } assert.ok(Math.abs(area - 1e8) < 2e4); const p = new CamPlay(() => 0); p.tapPart(1); assert.equal(p.parts, null); p.parts = []; p.tapPart(1); p.tapPart(99); p.tapPart(5); p.tapPart(1); assert.deepEqual(p.parts, [5]); });
