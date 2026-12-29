/** LynkStation's customer orders (ts/src/stationorders.ts), every figure worked by hand. Money in cents, quantities in thousandths. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveStation } from "../src/stationlive.js";
import type { FuRes } from "../src/stationlive.js";
import { FuOrders } from "../src/stationorders.js";
import { FuTanks } from "../src/stationstock.js";

const T0 = Date.UTC(2026, 11, 28, 6) / 1000, DAY = Math.floor(T0 / 86_400), CODE = "402913";
function world(): { s: LiveStation; o: FuOrders; k: FuTanks } {
  const s = new LiveStation({ id: "S1", unit: "litre", currency: "EUR", cash_step: 1, digits: 9, offset: 0, regulated: false, no_discount: false, pumps: [{ id: "P1", mode: "attendant", nozzles: [{ id: "P1-1", grade: "diesel", tank: "T1", meter: 0 }] }], prices: { diesel: 180_000 }, people: [{ id: "max", role: "manager" }, { id: "dan", role: "driver" }, { id: "cy", role: "cashier" }] }, "till", () => T0);
  return { s, k: new FuTanks(s, [{ id: "T1", grade: "diesel", size: 20_000_000, level: 9_000_000, factor: null, base: false, owner: "own" }]), o: new FuOrders(s, { fuel: { diesel: { least: 100_000, most: 2_000_000 } }, gas: [{ id: "12", price: 1_700, deposit: 4_000 }], fee: 1_500, free_from: 100_000 }) };
}
const must = <T extends FuRes>(r: T): T => { assert.ok(r.ok, r.why); return r; };

test("fuel is priced before the order, paid by the van's meter and handed over only on the customer's code", () => {
  const { s, o, k } = world(), want = { kind: "fuel" as const, grade: "diesel" as const, qty: 500_000, day: DAY + 1 };
  // 500 litres at 1.80 = 900.00 and 15.00 for the delivery; 600 litres = 1,080.00, so the delivery is free
  assert.deepEqual(o.quote(want), { goods: 90_000, deposit: 0, fee: 1_500, total: 91_500, price: 180_000 }); assert.equal(o.quote({ ...want, qty: 600_000 })!.fee, 0); assert.equal(o.quote({ ...want, qty: 99_999 }), null, "below the least");
  assert.equal(o.place("O1", "c1", "p1", { ...want, day: DAY - 1 }, CODE).why, "fu_why_day"); assert.equal(o.place("O1", "c1", "p1", want, "12a").why, "fu_why_code"); must(o.place("O1", "c1", "p1", want, CODE)); assert.equal(o.place("O1", "c1", "p1", want, CODE).why, "fu_why_twice"); assert.ok(!JSON.stringify(s.log).includes(CODE), "the code is never in the record");
  assert.equal(o.leave("O1", "V1", "dan").why, "fu_why_order", "nobody leaves before the station said yes"); assert.equal(o.answer("O1", false, "max").why, "fu_why_reason"); must(o.answer("O1", true, "max")); assert.equal(o.leave("O1", "V1", "dan").why, "fu_why_van", "an empty van");
  must(o.load("V1", "P1-1", 700_000, "dan")); assert.equal(k.book("T1"), 8_300_000, "9,000 less 700 in the van"); assert.equal(s.fills.length, 0, "no sale yet"); must(o.leave("O1", "V1", "dan")); assert.equal(o.cancel("O1", "c1").why, "fu_why_order", "too late");
  must(s.plan("diesel", 190_000, T0, "max")); s.tick(); assert.equal(o.deliver("O1", CODE, "dan", { from: 10_000, to: 510_001 }).why, "fu_why_reading", "never more than ordered"); assert.deepEqual(o.deliver("O1", "000000", "dan", { from: 10_000, to: 490_000 }), { ok: false, why: "fu_why_code", left: 4 }); must(o.deliver("O1", CODE, "dan", { from: 10_000, to: 490_000 }));
  // the meter shows 480 litres at the price of the order: 864.00 and 15.00
  const x = o.get("O1")!; assert.deepEqual([x.given, x.amount, x.state, o.vans["V1"]!.diesel], [480_000, 87_900, "delivered", 220_000]); assert.equal(o.cash("O1", 87_000, "dan").why, "fu_why_amount"); assert.equal(must(o.cash("O1", 90_000, "dan")).change, 2_100); assert.equal(o.get("O1")!.state, "paid"); assert.equal(o.cash("O1", 90_000, "dan").why, "fu_why_order", "never paid twice");
});

test("gas goes out with a deposit for each cylinder that no empty one comes back for", () => {
  const { o } = world(), want = { kind: "gas" as const, gas: "12", count: 3, empties: 1, day: DAY };
  // 3 x 17.00 = 51.00, two deposits of 40.00 = 80.00, 15.00 for the delivery
  assert.deepEqual(o.quote(want), { goods: 5_100, deposit: 8_000, fee: 1_500, total: 14_600, price: 1_700 }); must(o.place("G1", "c2", "p2", want, CODE)); must(o.answer("G1", true, "max")); must(o.leave("G1", "V1", "dan")); assert.equal(o.deliver("G1", CODE, "dan", { count: 3, empties: 4 }).why, "fu_why_reading");
  must(o.deliver("G1", CODE, "dan", { count: 3, empties: 3 })); assert.equal(o.get("G1")!.amount, 6_600, "three empty ones came back: no deposit"); o.answered("G1", false); assert.equal(o.get("G1")!.state, "delivered"); o.answered("G1", true); assert.deepEqual([o.get("G1")!.state, o.get("G1")!.way], ["paid", "provider"]);
});

test("after five wrong codes the order is held, and only its own customer may cancel it before the van leaves", () => {
  const { o } = world(), want = { kind: "gas" as const, gas: "12", count: 1, empties: 1, day: DAY }; for (const id of ["A", "B"]) { must(o.place(id, "c1", "p1", want, CODE)); must(o.answer(id, true, "max")); }
  assert.equal(o.cancel("B", "c9").why, "fu_why_order"); must(o.cancel("B", "c1")); must(o.leave("A", "V1", "dan")); assert.equal(o.deliver("A", CODE, "cy", { count: 1, empties: 1 }).why, "fu_why_role");
  for (let i = 4; i >= 0; i--) assert.equal(o.deliver("A", "111111", "dan", { count: 1, empties: 1 }).left, i); assert.equal(o.deliver("A", CODE, "dan", { count: 1, empties: 1 }).why, "fu_why_code_locked"); assert.deepEqual(o.stops("V1").map((x) => x.id), ["A"]);
  assert.equal(o.again("A", "dan").why, "fu_why_role", "never the driver alone"); must(o.again("A", "max")); must(o.deliver("A", CODE, "dan", { count: 1, empties: 1 }));
});

test("food ahead: the kitchen sees it once it is paid, it can move until it is ready, and what cannot be made goes back", async () => {
  const { FuFood } = await import("../src/stationfood.js"), { s } = world(), f = new FuFood(s, [{ id: "coffee", name: "Coffee", price: 250 }, { id: "bread", name: "Bread", price: 475 }]);
  assert.equal(f.total({ coffee: 2, bread: 1 }), 975);                                    // 2 x 2.50 + 4.75
  assert.equal(f.order("A", "c1", {}, "").why, "fu_why_amount"); assert.equal(f.order("A", "c1", { tea: 1 }, "").why, "fu_why_amount"); assert.equal(f.order("A", "c1", { coffee: 21 }, "").why, "fu_why_amount"); assert.equal(f.order("A", "c1", { coffee: 1 }, "P9").why, "fu_why_pump");
  must(f.order("A", "c1", { coffee: 2, bread: 1 }, "P1")); assert.equal(f.order("A", "c1", { coffee: 1 }, "").why, "fu_why_twice"); assert.equal(f.kitchen().length, 0); assert.equal(f.ready("A", "cy").ok, false, "not paid");
  f.answered("A", true); f.answered("A", false); assert.deepEqual(f.kitchen().map((m) => [m.id, m.total, m.state]), [["A", 975, "paid"]]);
  assert.equal(f.move("A", "c2", "").ok, false); must(f.move("A", "c1", "")); must(f.ready("A", "cy")); assert.equal(f.move("A", "c1", "P1").ok, false); assert.equal(f.cannot("A", "cy").ok, false); must(f.hand("A", "cy")); assert.equal(f.get("A")!.state, "handed");
  must(f.order("B", "c1", { bread: 1 }, "")); f.answered("B", false); assert.equal(f.get("B")!.state, "failed");
  must(f.sell("bread", false, "cy")); assert.equal(f.order("C", "c1", { bread: 1 }, "").why, "fu_why_amount"); must(f.order("C", "c1", { coffee: 1 }, "")); f.answered("C", true); must(f.cannot("C", "cy")); assert.equal(f.get("C")!.state, "refund_due"); f.answered("C", false); assert.equal(f.get("C")!.state, "refund_due"); f.answered("C", true); f.answered("C", true); assert.equal(f.get("C")!.state, "refunded");
  const again = new FuFood(s, f.menu); assert.deepEqual([again.list, [...again.off]], [f.list, ["bread"]], "read again from the record");
});
test("a charger is kept for one driver and given back early", async () => {
  const { FuChargers } = await import("../src/stationcharge.js"), { s } = world(), c = new FuChargers(s, [{ id: "E1", most: 50_000 }], 50_000, { bands: [{ from_min: 0, to_min: 0, kwh: 40_000 }], minute: 0, start: 0, idle_minute: 0, idle_free_s: 0 }), t = s.clock();
  const h = must(c.hold("E1", "c1", t, t + 1800, "")); assert.equal(c.hold("E1", "c2", t + 60, t + 600, "").why, "fu_why_busy"); assert.equal(c.start("E1", { meter: 0, most: 50_000, seen: true, who: "c2" }).why, "fu_why_reserved");
  assert.equal(c.letGo(h.id!, "c2").ok, false); must(c.letGo(h.id!, "c1")); assert.equal(c.holds.length, 0); must(c.start("E1", { meter: 0, most: 50_000, seen: true, who: "c2" }));
});
test("the car wash: a code works once, comes back when the wash breaks down, and a guesser has to wait", async () => {
  const { FuWash } = await import("../src/stationwash.js"); let t = T0; const base = world().s, s = new LiveStation(base.s, "x", () => t), w = new FuWash(s, [{ id: "q", name: "Quick", price: 800, minutes: 6 }], ["B1"]);
  assert.equal(w.sell("12", "q", "cy").why, "fu_why_code"); assert.equal(w.sell("12345678", "q", "dan").why, "fu_why_role"); must(w.sell("12345678", "q", "cy")); assert.equal(w.sell("12345678", "q", "cy").why, "fu_why_twice"); assert.ok(!JSON.stringify(s.log).includes("12345678"));
  must(w.enter("B1", "12345678")); assert.equal(w.enter("B1", "12345678").why, "fu_why_busy"); w.said("B1", "in"); assert.equal(w.left("B1"), 6); t += 250; assert.equal(w.left("B1"), 2);      // 360 - 250 = 110 s
  w.said("B1", "broke"); assert.equal(w.enter("B1", "12345678").why, "fu_why_bay_broken"); w.said("B1", "works"); must(w.enter("B1", "12345678")); w.said("B1", "in"); w.said("B1", "done"); assert.equal(w.enter("B1", "12345678").why, "fu_why_wash_code", "used");
  for (let i = 0; i < 3; i++) assert.equal(w.enter("B1", `0000000${i}`).why, "fu_why_wash_code"); assert.equal(w.enter("B1", "00000009").why, "fu_why_code_wait"); assert.equal(w.waits("B1"), 300); t += 299; assert.equal(w.waits("B1"), 1); t += 1; assert.equal(w.waits("B1"), 0);
  must(w.member("87654321", "q", t + 40 * 86_400, "cy")); must(w.enter("B1", "87654321")); w.said("B1", "in"); w.said("B1", "done"); assert.equal(w.enter("B1", "87654321").why, "fu_why_member_day"); t += 86_400; must(w.enter("B1", "87654321")); w.said("B1", "broke"); w.said("B1", "works"); must(w.enter("B1", "87654321")); w.said("B1", "in"); w.said("B1", "done");
  must(w.sell("11112222", "q", "cy")); t += 60 * 86_400; assert.equal(w.enter("B1", "11112222").why, "fu_why_wash_code", "too old");
  must(w.buy("b1", "B1", "q")); assert.equal(w.bay("B1")!.state, "free", "not paid yet"); w.answered("b1", true); assert.equal(w.bay("B1")!.state, "drive_in"); w.said("B1", "broke"); assert.equal(w.buys[0]!.state, "refund_due"); w.answered("b1", true); assert.equal(w.buys[0]!.state, "refunded");
  w.said("B1", "works"); must(w.buy("b2", "B1", "q")); w.answered("b2", false); assert.equal(w.buys[1]!.state, "failed"); const again = new FuWash(s, w.programmes, ["B1"]); assert.deepEqual([again.codes, again.members, again.bays, again.buys], [w.codes, w.members, w.bays, w.buys]);
});
