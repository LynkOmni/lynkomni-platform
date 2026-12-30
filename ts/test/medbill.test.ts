/** The price list, bills with several lines, and what is owed (MED, section 121; ts/src/medbill.ts). Every figure is worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveMed } from "../src/medcare.js";
import { medClaimId, medBillBack, medBillMake, medBillNo, medBillOff, medBills, medOwing, medPriceSet, medPrices, medPricesAdd } from "../src/medbill.js";

const TEAM = [{ id: "rex", role: "reception" }, { id: "ama", role: "doctor" }, { id: "olu", role: "owner" }] as const;
const day = () => { let n = 1000; const M = new LiveMed("d1", TEAM, () => n++), r = M.register("rex", { ref: "v" }); assert.ok(r.ok); medPricesAdd(M, "olu", [{ code: "c1", what: "Visit", cents: 300 }, { code: "t1", what: "Test", cents: 1500 }]); return { M, p: r.p }; };

test("a pasted price list keeps the good rows and says why for each other one", () => {
  const { M } = day(); assert.deepEqual(medPrices(M).map((x) => [x.code, x.cents]), [["T1", 1500], ["C1", 300]]);
  const r = medPricesAdd(M, "olu", [{ code: "x r", what: "X-ray", cents: 4000 }, { code: "C1", what: "Again", cents: 1 }, { code: "", what: "?", cents: 1 }, { code: "Z", what: "Z", cents: null }]); assert.deepEqual([r.added, r.problems], [1, [null, "double", "empty", "amount"]]); assert.equal(medPrices(M).find((x) => x.what === "X-ray")!.code, "X-R");
  assert.equal(medPricesAdd(M, "rex", [{ code: "Q", what: "Q", cents: 1 }]).why, "role");
});
test("a new price changes new bills only, and a code can be taken off", () => {
  const { M, p } = day(), a = medBillMake(M, "rex", p, [{ code: "T1", n: 2 }, { code: "C1", n: 1 }]); assert.ok(a.ok); assert.equal(a.cents, 3300); assert.ok(medPriceSet(M, "olu", "T1", 2000).ok); const b = medBillMake(M, "rex", p, [{ code: "T1", n: 1 }]); assert.ok(b.ok); assert.equal(b.cents, 2000); assert.equal(medBills(M, p).find((x) => x.id === a.id)!.lines[0]!.cents, 3000);
  assert.ok(medPriceSet(M, "olu", "T1", null).ok); assert.deepEqual(medBillMake(M, "rex", p, [{ code: "T1", n: 1 }]), { ok: false, why: "not_on_list" }); for (const n of [0, 1.5, 1000]) assert.equal(medBillMake(M, "rex", p, [{ code: "C1", n }]).ok, false); assert.equal(medBillMake(M, "ama", p, [{ code: "C1", n: 1 }]).ok, false);
});
test("cash, the insurer and the partner each count once; an appeal changes the insurer's part", () => {
  const { M, p } = day(), a = medBillMake(M, "rex", p, [{ code: "C1", n: 1 }, { code: "T1", n: 2 }]); assert.ok(a.ok); assert.ok(M.cash("rex", a.id, 1000).ok); M.put("cloud", p, "covered", { bill: a.id, line: 0, cents: 200 }); M.put("cloud", p, "covered", { bill: a.id, line: 0, cents: 240 }); assert.equal(M.owed(a.id), 2060); M.put("cloud", p, "paid", { bill: a.id, cents: 2060, ref: "x" });
  const b = medBills(M, p)[0]!; assert.deepEqual([b.left, b.covered, b.paid.map((x) => [x.how, x.cents])], [0, 240, [["cash", 1000], ["electronic", 2060]]]); assert.equal(M.owed(a.id), 0); assert.equal(medOwing(M).length, 0); assert.equal(M.cash("rex", a.id, 1).ok, false);
});
test("a wrong bill is made invalid with a reason, never one that was paid on or sent to the insurer", () => {
  const { M, p } = day(), a = medBillMake(M, "rex", p, [{ code: "C1", n: 1 }]); assert.ok(a.ok); assert.deepEqual(medBillOff(M, "rex", a.id, " ", () => false), { ok: false, why: "reason" }); assert.deepEqual(medBillOff(M, "rex", a.id, "x", (c) => c === medClaimId(a.id)), { ok: false, why: "sent" }); assert.equal(medOwing(M)[0]!.left, 300);
  assert.ok(medBillOff(M, "rex", a.id, "Wrong person", () => false).ok); assert.deepEqual([medBills(M, p)[0]!.off, M.owed(a.id), medOwing(M).length], ["Wrong person", 0, 0]); const b = medBillMake(M, "rex", p, [{ code: "C1", n: 1 }]); assert.ok(b.ok); M.cash("rex", b.id, 100); assert.deepEqual(medBillOff(M, "rex", b.id, "x", () => false), { ok: false, why: "paid" });
});
test("a bill of older days, with one line and no words, still reads right", () => { const { M, p } = day(), a = M.bill("rex", p, [{ code: "C1", cents: 500 }]); assert.ok(a.ok); assert.deepEqual(medBills(M, p)[0]!.lines, [{ code: "C1", what: "", n: 1, cents: 500 }]); assert.equal(medBillNo("d1:12"), "D1-12"); assert.deepEqual([medClaimId("d1:12"), medClaimId("d1:12", 1)], ["K-D1-12", "K-D1-12-2"]); });
test("what was paid too much goes back once, and never more", () => {
  const { M, p } = day(), a = medBillMake(M, "rex", p, [{ code: "C1", n: 1 }]); assert.ok(a.ok); M.cash("rex", a.id, 300); assert.equal(medBillBack(M, "rex", a.id).ok, false); M.put("cloud", p, "covered", { bill: a.id, line: 0, cents: 240 }); assert.equal(medBills(M, p)[0]!.left, -240);
  assert.equal(medBillBack(M, "ama", a.id).ok, false); assert.deepEqual(medBillBack(M, "rex", a.id), { ok: true, cents: 240 }); assert.deepEqual([medBills(M, p)[0]!.left, M.owed(a.id), medBillBack(M, "rex", a.id).ok, medOwing(M).length], [0, 0, false, 0]);
});
