import { test } from "node:test";
import assert from "node:assert/strict";
import { mmBy } from "../src/mapmarks.js";

test("a turn is said by the nearest sign, never by a name that stands there twice", () => {
  const T = [-1_280_000, 36_820_000] as const, a = { name: "Safi", at: [-1_280_100, 36_820_100] as const }, b = { name: "Baraka", at: [-1_280_300, 36_820_000] as const };
  assert.equal(mmBy(T, [b, a]), "Safi"); assert.equal(mmBy(T, [b, a, { name: "Safi", at: [-1_281_500, 36_820_000] }]), "Baraka", "the other Safi, passed just before, would mislead"); assert.equal(mmBy(T, [{ name: "Safi", at: [-1_281_000, 36_820_000] }]), null); assert.equal(mmBy(T, [{ ...a, name: " " }]), null);
});
