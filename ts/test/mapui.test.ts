/** The moves of the live map (MAP): they end exactly where asked, take the short way round, and fly out before they fly in. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { muStep } from "../src/mapui.js";
import type { MpCam } from "../src/mapdraw.js";
const A: MpCam = { at: [-1_284_000, 36_822_000], zoom: 14, turn: 350, tilt: 0, w: 390, h: 700 };
test("a move ends exactly where asked and turns the short way", () => {
  const e = muStep(A, { at: [4_050_000, 9_700_000], zoom: 8, turn: 10, tilt: 40 }, 1); assert.deepEqual([e.at, e.zoom, e.turn, e.tilt], [[4_050_000, 9_700_000], 8, 370, 40], "20 degrees on, not 340 back"); assert.deepEqual(muStep(A, { zoom: 9 }, 0).zoom, 14); const h = muStep(A, { turn: 10 }, 0.5); assert.equal(h.turn, 360);
});
test("a far flight rises first, a near move does not", () => {
  const far = muStep(A, { at: [51_500_000, -100_000], zoom: 14, fly: true }, 0.5), near = muStep(A, { at: [-1_285_000, 36_823_000], zoom: 14, fly: true }, 0.5); assert.ok(far.zoom < 4, String(far.zoom)); assert.ok(near.zoom > 13.5, String(near.zoom));
  const zs = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1].map((u) => muStep(A, { zoom: 4 }, u).zoom); assert.deepEqual([...zs].sort((a, b) => b - a), zs, "a plain zoom never goes back");
});
test("over the date line it goes the short way", () => { const m = muStep({ ...A, at: [-17_800_000, 177_400_000] }, { at: [-13_800_000, -171_700_000] }, 0.5).at[1]; assert.ok(Math.abs(m) > 171_700_000, String(m)); });
