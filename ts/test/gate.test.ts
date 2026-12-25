/** LynkGate's prices and codes agree with core/gate.py on every shared case (contract/vectors/gate.v1.json). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LiveGate } from "../src/gatelive.js";
import { LiveFreeFlow } from "../src/gateflowlive.js";
import { gvSign } from "../src/gateview.js";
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
test("a kiosk takes a road charge: named bills, change, once, and paid only when the payment is", () => {
  let t = 1_800_000_000; const people = [{ id: "m1", role: "manager" }, { id: "kiosk", role: "cashier" }];
  const g = new LiveGate(people, "k", () => t), site = g.addSite({ name: "A", kind: "parking", currency: "USD", parking: { free_s: 0, steps: [{ up_to_s: 3600, price: 100 }], block_s: 3600, block: 100, day_max: 1000 } }, "m1").id!;
  const f = new LiveFreeFlow([{ id: "a", at_m: 0 }, { id: "b", at_m: 12_000 }], { classes: { car: 0 }, per_km: { car: 25 } }, { single_m: 6000, pay_days: 21, remind_days: 10, late_fee: 100 }, "k", people, () => t);
  f.read({ id: "r1", point: "a", t: t - 9000, plate: "LK 440 C", sure: 99 }); f.read({ id: "r2", point: "b", t: t - 8400, plate: "LK 440 C", sure: 99 }); f.billTrips(); t += 60;
  const b = f.bills[0]!; assert.equal(b.amount, 300);                                             // 12 km at 25 a km
  assert.equal(g.payBills([b.id], 300, "cash", "kiosk", 500).why, "no_drawer"); g.openDrawer(site, "kiosk", 1000);
  assert.equal(g.payBills([], 300, "cash", "kiosk", 500).why, "nothing_due"); assert.equal(g.payBills(["gt1"], 300, "cash", "kiosk", 500).why, "nothing_due");
  const card = g.payBills([b.id], 300, "contactless", "kiosk"); assert.equal(g.payBills([b.id], 300, "cash", "kiosk", 500).why, "already");
  g.answered(card.id!, false); assert.equal(b.state, "due");                                       // refused: still due, and cash may pay it
  const r = g.payBills([b.id], 300, "cash", "kiosk", 500); assert.equal(r.change, 200); assert.ok(f.paid(b.id, 300).ok); assert.equal(b.state, "paid");
  assert.equal(g.payBills([b.id], 300, "cash", "kiosk", 300).why, "already"); assert.equal(g.expected(g.drawers[0]!.id), 1300);
});
test("a lane's sign always has a word and a shape, and an emergency comes first", () => {
  const say = (s: Parameters<typeof gvSign>[0], urgent = false, dir: "in" | "out" = "in") => gvSign(s, { due: 700, urgent, dir }, (k, v) => k + (v?.["amount"] ?? ""), String);
  assert.deepEqual(say("pay"), { word: "ga_s_pay700", icon: "ui-float", tone: "calm" }); assert.equal(say("full").word, "ga_s_full"); assert.equal(say("closed").tone, "stop");
  assert.equal(say("go", true).word, "ga_s_clear"); assert.equal(say("welcome", false, "out").word, "thanks");
});
