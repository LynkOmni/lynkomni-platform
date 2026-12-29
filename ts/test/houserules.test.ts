/** What may be written about a place to sleep: the desk gives the cloud's answers (contract/vectors/booking-house.v1.json, tools/booking_house_vectors.py). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { BdHouse } from "../src/bookcloud.js";
import { LiveBooking } from "../src/booklive.js";
import { hrWhy } from "../src/houserules.js";

test("a house is written by the same rules at the desk and in the cloud", () => {
  const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/booking-house.v1.json", import.meta.url).pathname, "utf8")) as { state: { places: []; units: []; services: [] }; place: string; cases: { house: BdHouse; why: string | null }[] }, B = new LiveBooking([], () => 0, { code: () => "", digest: () => "" });
  B.mirror("", { ...V.state, sessions: [], busy: [], bookings: [] }); assert.ok(V.cases.length >= 24); for (const [i, c] of V.cases.entries()) assert.equal(hrWhy(B, V.place, c.house), c.why, `case ${i}`);
});
