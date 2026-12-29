/** Ways between a taxi operator's places, taken from LynkMap (ts/src/cabroads.ts, cabroadspage.ts). Figures worked by hand. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { CO_NEAR, coWays } from "../src/cabroads.js";
import type { CoAt, CoRoads } from "../src/cabroads.js";
import { coOpen, coWay } from "../src/cabroadspage.js";
import { MpNet } from "../src/mapnet.js";

const line = (names: string[], way: CoRoads["way"]): CoRoads => ({ spots: () => names.map((name, i) => ({ name, at: [i, 0] as CoAt })), way, away: (a, b) => Math.abs(a[0] - b[0]) });
test("the longer of the two directions counts, a way that is known is left alone, and a place without a road is named", () => {
  // going up costs 60 s a step, coming back 90 s: a to c is 2 steps, so 180 s; c has a road, d has none
  const r = coWays(line(["a", "b", "c", "d"], (x, y) => (x[0] === 3 || y[0] === 3 ? null : { m: 500 * Math.abs(x[0] - y[0]), s: (y[0] > x[0] ? 60 : 90) * Math.abs(x[0] - y[0]) })), (a, b) => a === "a" && b === "b");
  assert.deepEqual(r, { ways: [{ a: "a", b: "c", m: 1000, s: 180 }, { a: "b", b: "c", m: 500, s: 90 }], none: ["d"] });
});
test("only the nearest are joined, so a large operator does not wait", () => {
  let n = 0; const r = coWays(line(Array.from({ length: 60 }, (_, i) => `p${String(i).padStart(2, "0")}`), (x, y) => { n++; return { m: Math.abs(x[0] - y[0]), s: 1 }; }), () => false);
  assert.equal(r.none.length, 0); assert.ok(r.ways.length <= 60 * CO_NEAR); assert.equal(n, r.ways.length * 2, "each way is asked once in each direction");
});
test("on real roads: a one way street makes the way back longer, and far from every road there is no way", () => {
  // a square of four corners, 1 000 m a side; the side from 1 to 2 is one way, so 2 to 1 goes round over three sides
  const D = 9000, net = new MpNet([[0, 0], [0, D], [D, D], [D, 0]].map(([a, b], i) => ({ id: i + 1, at: [a!, b!] as [number, number] })), [[1, 2, true], [2, 3, false], [3, 4, false], [4, 1, false]].map(([a, b, oneway], i) => ({ id: `r${i}`, a: a as number, b: b as number, kind: "street" as never, m: 1000, ...(oneway ? { oneway: true } : {}) })));
  assert.equal(coWay(net, [0, 0], [0, D], 0)!.m, 1000); assert.equal(coWay(net, [0, D], [0, 0], 0)!.m, 3000); assert.equal(coWay(net, [900_000, 900_000], [0, 0], 0), null);
});
test("the sample town: five stands with real ways, and the airport outside it is said, never guessed", () => { const r = coWays(coOpen(), () => false); assert.deepEqual(r.none, ["Kigo Airport"]); assert.equal(r.ways.length, 10); assert.ok(r.ways.every((w) => w.m > 0 && w.s > 0)); });
