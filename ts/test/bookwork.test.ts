/** Booking for work (ts/src/bookwork.ts): up to 100.00 nobody asks, never above 400.00. The cloud's own rules are tested in tests/test_bookings_cloud.py ForWork. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { WorkTrips, wkAnswer } from "../src/bookwork.js";
const R = { free_to: 10000, most: 40000, currency: "USD" }, trip = (booking: string, who: string, total: number, why = "", currency = "USD") => ({ booking, who, name: who, from: 0, total, currency, why });
test("inside the rules at once, above them somebody else, beyond the most never", () => {
  const no: string[] = [], T = new WorkTrips((w) => ({ o: "owner", m: "manager", e: "staff" })[w] ?? "", (b) => void no.push(b));
  assert.equal(T.ask(trip("a", "e", 1)).why, "not_allowed", "no rules yet"); assert.equal(T.setRules(R, "e").why, "not_allowed"); assert.equal(T.setRules({ ...R, free_to: 40001 }, "o").why, "work_rules"); assert.ok(T.setRules(R, "o").ok);
  assert.equal(T.ask(trip("a", "e", 10000)).state, "approved"); assert.equal(T.ask(trip("b", "e", 10001)).why, "reason"); assert.equal(T.ask(trip("b", "e", 10001, "Fair")).state, "asked"); assert.equal(T.ask(trip("b", "e", 5)).why, "already"); assert.equal(T.ask(trip("c", "e", 40001, "Fair")).why, "too_much"); assert.equal(T.ask(trip("d", "x", 1)).why, "not_allowed");
  assert.equal(T.decide("b", true, "e").why, "not_allowed"); assert.ok(T.decide("b", false, "m").ok); assert.deepEqual(no, ["b"]); assert.equal(T.decide("b", true, "m").why, "state"); T.ask(trip("f", "m", 20000, "Fair")); assert.equal(T.decide("f", true, "m").why, "someone_else"); assert.ok(T.decide("f", true, "o").ok);
  assert.equal(wkAnswer(R, 5, "EUR", "").why, "reason"); assert.equal(wkAnswer(R, 5, "EUR", "Fair").state, "asked", "another currency is never compared"); assert.equal(wkAnswer({ ...R, free_to: null }, 5, "USD", "x").state, "asked"); assert.equal(wkAnswer({ ...R, most: null }, 9e9, "USD", "x").state, "asked");
});
