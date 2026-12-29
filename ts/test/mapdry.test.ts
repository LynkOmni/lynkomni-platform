// MAP 46: the driest time to leave. Every expected figure is worked by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mdDriest, mdRain } from "../src/mapdry.js";
import type { MdForecast } from "../src/mapdry.js";
import type { LocPlace } from "../src/location.js";

const A: LocPlace = [-1_284_300, 36_821_500], B: LocPlace = [-1_300_000, 36_780_000], T0 = 1_798_000_000 - (1_798_000_000 % 3600);
const f = (um: readonly number[], made = T0): MdForecast => ({ source: "Test", made, cells: [{ at: A, hours: um.map((x, i) => ({ t: T0 + i * 3600, um: x })) }] });

test("thirty minutes of rain now, dry from ten: leave when the hour of rain is over", () => {
  // leaving at T0, 1,800 s, all inside the first hour with 2 mm: 1,800 s wet, half of 2,000 um
  assert.deepEqual(mdRain(f([2_000, 2_000, 0, 0]), [A, B], 1_800, T0), { wet_s: 1_800, um: 1_000 });
  assert.deepEqual(mdDriest(f([2_000, 2_000, 0, 0]), [A, B], 1_800, T0), { now: { wet_s: 1_800, um: 1_000 }, best: { in_min: 120, rain: { wet_s: 0, um: 0 } } });
  // half the way before the hour ends: 900 s wet, 900 s dry
  assert.equal(mdRain(f([2_000, 0]), [A, B], 1_800, T0 + 2_700)!.wet_s, 900);
});
test("no waiting for nothing: dry now, or less than five minutes saved", () => {
  assert.equal(mdDriest(f([0, 0, 0]), [A, B], 1_800, T0)!.best, null); assert.equal(mdDriest(f([2_000, 0, 0]), [A, B], 240, T0)!.best, null, "240 s saved");
  assert.equal(mdRain(f([99]), [A, B], 1_800, T0)!.wet_s, 0, "a trace is not rain"); assert.equal(mdRain(f([100]), [A, B], 1_800, T0)!.wet_s, 1_800);
});
test("not known is said, never dry: no forecast, an old one, one from the future, hours that end, a place too far away", () => {
  assert.equal(mdDriest(null, [A, B], 1_800, T0), null); assert.equal(mdDriest(f([0, 0], T0 - 21_601), [A, B], 1_800, T0), null); assert.equal(mdDriest(f([0, 0], T0 + 61), [A, B], 1_800, T0), null);
  assert.equal(mdRain(f([0]), [A, B], 1_800, T0 + 2_700), null, "the second half has no hour"); assert.equal(mdRain(f([0, 0]), [[0, 0], [100_000, 0]], 1_800, T0), null); assert.equal(mdRain(f([0]), [A], 1_800, T0), null);
  assert.equal(mdRain(f([Number.NaN]), [A, B], 1_800, T0), null);
});
test("two places with their own weather: only the wet end counts", () => {
  // half a degree north in 11 equal legs of 300 s; the first five ends lie nearer the dry place, the last six nearer the wet one: 6 x 300 s, half an hour of 4,000 um
  const line: LocPlace[] = Array.from({ length: 12 }, (_, i): LocPlace => [A[0] + Math.round((i * 495_000) / 11), A[1]]), g: MdForecast = { source: "T", made: T0, cells: [{ at: line[0]!, hours: [{ t: T0, um: 0 }] }, { at: line[11]!, hours: [{ t: T0, um: 4_000 }] }] };
  assert.deepEqual(mdRain(g, line, 3_300, T0), { wet_s: 1_800, um: 2_000 });
});
