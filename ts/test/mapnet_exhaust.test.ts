// MAP 37: what leaves the exhaust on a trip, worked by hand from the register's two figures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mpExhaust } from "../src/mapnet.js";

test("grams of CO2 for the fuel of a trip: petrol 2,348 g a litre, diesel 2,689", () => {
  assert.equal(mpExhaust(1_000, "petrol"), 2_348); assert.equal(mpExhaust(32_000, "diesel"), 86_048); assert.equal(mpExhaust(415, "petrol"), 974, "974.42"); assert.equal(mpExhaust(0, "diesel"), 0); assert.equal(mpExhaust(1_000, "hydrogen"), null, "never a guess");
  assert.equal(Math.round(8_887 / 3.785411784), 2_348); assert.equal(Math.round(10_180 / 3.785411784), 2_689);
});
