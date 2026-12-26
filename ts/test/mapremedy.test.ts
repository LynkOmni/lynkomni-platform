// MAP 55: a promise with a remedy. Every expected figure is worked by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveRemedies } from "../src/mapremedy.js";

const T = 1_798_000_000, ROLE: Record<string, string> = { ada: "owner", ben: "manager", cy: "driver" };
const make = (many = 2): LiveRemedies => new LiveRemedies((w) => ROLE[w] ?? "", () => many);
const credit = (R: LiveRemedies, late_min: number, minor: number, most_minor = 1_000, by = "ada") => R.add({ late_min, kind: "credit", minor, currency: "KES", most_minor, by }, T);

test("money waits for a second owner or manager; a message does not", () => {
  const R = make(); assert.deepEqual(R.add({ late_min: 15, kind: "message", by: "ada" }, T), { ok: true, id: "rm1", waits: false }); assert.deepEqual(credit(R, 60, 100), { ok: true, id: "rm2", waits: true });
  const c = { order: "A", made: T + 10, promised_to: T + 1_000, arrived: T + 1_000 + 3_600 }; assert.deepEqual(R.due(c, T + 5_000), [], "not approved, so no money"); assert.deepEqual(R.approve("rm2", "ada", T), { ok: false, why: "own" }); assert.deepEqual(R.approve("rm2", "cy", T), { ok: false, why: "right" });
  assert.deepEqual(R.approve("rm2", "ben", T + 5), { ok: true }); assert.deepEqual(R.due(c, T + 5_000).map((o) => [o.kind, o.minor, o.late_s]), [["credit", 100, 3_600]]); assert.deepEqual(R.due(c, T + 5_001), [], "once");
  const alone = make(1); assert.equal((credit(alone, 60, 100) as { waits: boolean }).waits, false, "a one-person business decides alone");
});
test("the forecast brings a message and another time; money only when it really came late", () => {
  const R = make(1); R.add({ late_min: 15, kind: "message", by: "ada" }, T); R.add({ late_min: 45, kind: "new_time", by: "ada" }, T); credit(R, 30, 100);
  const c = (x: object) => ({ order: "B", made: T, promised_to: T + 1_000, ...x }); assert.deepEqual(R.due(c({ expected: T + 1_000 + 899 }), T), []); assert.deepEqual(R.due(c({ expected: T + 1_000 + 900 }), T).map((o) => o.kind), ["message"]);
  assert.deepEqual(R.due(c({ expected: T + 1_000 + 7_200 }), T).map((o) => o.kind), ["new_time"], "two hours expected, still no money"); assert.deepEqual(R.due(c({ arrived: T + 1_000 + 1_799 }), T), []); assert.deepEqual(R.due(c({ arrived: T + 1_000 + 1_800 }), T).map((o) => o.minor), [100]);
});
test("the highest credit reached, one for a delivery, and never past the most of the month", () => {
  const R = make(1); credit(R, 30, 100, 450); credit(R, 60, 300, 450); const c = (order: string, late: number) => ({ order, made: T, promised_to: T, arrived: T + late * 60 });
  assert.deepEqual(R.due(c("1", 90), T).map((o) => o.minor), [300]); assert.deepEqual(R.due(c("2", 40), T).map((o) => o.minor), [100]); assert.deepEqual(R.due(c("3", 40), T), [], "300 + 100 + 100 is over 450"); assert.deepEqual(R.due(c("3", 40), T + 32 * 86_400).map((o) => o.minor), [100], "a new month");
});
test("a promise keeps the rules of its day, and nothing is owed when the customer changed it", () => {
  const R = make(1); credit(R, 30, 100); const c = (made: number, x: object = {}) => ({ order: `o${made}`, made, promised_to: T + 100, arrived: T + 100 + 3_600, ...x }); assert.equal(R.end("rm1", "cy", T + 50), false); assert.equal(R.end("rm1", "ada", T + 50), true);
  assert.deepEqual(R.due(c(T - 1), T + 9), [], "made before the rule"); assert.equal(R.due(c(T + 49), T + 9).length, 1); assert.deepEqual(R.due(c(T + 50), T + 9), []); assert.deepEqual(R.due(c(T + 48, { customer: true }), T + 9), []);
});
test("the credit is taken once, through the service that holds it; broken rules are refused", () => {
  const R = make(1), seen: string[] = []; credit(R, 30, 100); R.due({ order: "X", made: T, promised_to: T, arrived: T + 1_800 }, T); assert.equal(R.accept("X", () => false), false); assert.equal(R.accept("X", (x) => { seen.push(`${x.key} ${x.minor} ${x.currency}`); return true; }), true); assert.equal(R.accept("X", () => true), false); assert.deepEqual(seen, ["late:X 100 KES"]);
  assert.deepEqual(credit(R, 30, 200), { ok: false, why: "twice" }); assert.deepEqual(credit(R, 40, 200, 100), { ok: false, why: "money" }); assert.deepEqual(credit(R, 40, 1.5), { ok: false, why: "money" }); assert.deepEqual(credit(R, 4, 100), { ok: false, why: "minutes" }); assert.deepEqual(credit(R, 40, 100, 1_000, "cy"), { ok: false, why: "right" });
});
