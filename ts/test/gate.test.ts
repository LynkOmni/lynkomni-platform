/** LynkGate's prices and codes agree with core/gate.py on every shared case (contract/vectors/gate.v1.json). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gtInHours, gtParkingPrice, gtParkingProblem, gtPassRead, gtPassToken, gtPlateCode, gtPlateNear, gtPlateNorm, gtSplit, gtTollPrice, gtTooFast, gtZoneDue } from "../src/gate.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/gate.v1.json", import.meta.url).pathname, "utf8"));
test("parking prices and refused prices", () => {
  for (const c of V.parking) assert.equal(gtParkingPrice(V.plans[c.plan], c.came, c.left, c.given), c.price, JSON.stringify(c));
  for (const c of V.parking_problems) assert.equal(gtParkingProblem(c.plan), c.why);
});
test("tolls, hours, zones and shares", () => {
  for (const c of V.toll) assert.deepEqual(gtTollPrice(V.tolls[c.plan], c.x), c.out, JSON.stringify(c.x));
  for (const c of V.hours) assert.equal(gtInHours(c.h, c.t, c.offset), c.inside, JSON.stringify(c));
  for (const c of V.zone) assert.equal(gtZoneDue(c.hours, c.seen, c.t, c.offset), c.due, JSON.stringify(c));
  for (const c of V.splits) { assert.deepEqual(gtSplit(c.total, c.bp), c.out); assert.equal(c.out.reduce((a: number, b: number) => a + b, 0), c.total); }
});
test("plates in any script, passes and a tag in two places", () => {
  for (const c of V.plates) { assert.equal(gtPlateNorm(c.plate), c.norm); assert.equal(gtPlateCode(V.key, c.plate), c.code); assert.deepEqual(gtPlateNear(V.key, c.plate), c.near, c.plate); }
  assert.equal(gtPassToken(V.key, V.token.id, V.token.start, V.token.end), V.token.token);
  for (const c of V.reads) assert.deepEqual(gtPassRead(c.key, c.token), c.out, c.token);
  for (const c of V.fast) assert.equal(gtTooFast(c.metres, c.seconds), c.fast);
});
