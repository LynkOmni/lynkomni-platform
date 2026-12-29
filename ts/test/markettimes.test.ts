import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { miAwayProblem, miBackOn, miChange, miSlots, miTimesProblem, miWeekday, miWordsProblem } from "../src/markettimes.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const V = (JSON.parse(readFileSync(new URL("../../../contract/vectors/market.v1.json", import.meta.url), "utf8")) as any).times;
test("a shop's times, its days away and changing an order agree with the cloud", () => {
  assert.equal(miWeekday(V.day), V.weekday); assert.equal(miWeekday(V.day), new Date(V.day * 86_400_000).getUTCDay() || 7); for (const c of V.problems) assert.equal(miTimesProblem(c.in), c.out, JSON.stringify(c.in));
  for (const c of V.away) { assert.equal(miAwayProblem(c.in, V.day), c.out); assert.deepEqual([-1, 0, 1, 2, 3].map((n) => miBackOn(c.in, V.day + n)), c.back); }
  for (const c of V.slots) assert.deepEqual(miSlots({ ...V.times, ...(c.most ? { most: c.most } : {}) }, c.away, V.day, c.minute, c.taken), c.out);
  for (const c of V.change) assert.deepEqual(miChange(c.step, c.pay, c.paid, c.total), c.out); for (const c of V.words) assert.equal(miWordsProblem(c.note, c.gift), c.out);
});
