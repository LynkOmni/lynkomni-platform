/** Johnny's tasks for a chain's prices, the scale, self-checkout and a day without a connection (LynkPOS). Invented goods and people; every
 *  expected figure is worked by hand beside it. */
import { test } from "node:test"; import assert from "node:assert/strict";
import { LiveSelf } from "../src/selflive.js"; import { LiveTillOffice } from "../src/tilloffice.js"; import { LiveTill, type TlShop } from "../src/tilllive.js";
const T0 = 1_796_032_800, D = 86_400;
const shop = (): TlShop => ({ id: "S1", currency: "EUR", cash_step: 1, offset_min: 0, taxes: { included: true, bp: {} }, items: [], offers: [], prices: [], people: [{ id: "ana", role: "cashier" }, { id: "johnny", role: "manager" }, { id: "olga", role: "owner" }] });
function office(): { O: LiveTillOffice; c: { t: number } } { const c = { t: T0 }, O = new LiveTillOffice(shop(), () => c.t); assert.ok(O.item({ sku: "MILK", name: "Milk", price: 119 }, "olga").ok); assert.ok(O.item({ sku: "WINE", name: "Wine", price: 899, age: 18 }, "olga").ok); assert.ok(O.item({ sku: "APPLE", name: "Apples", price: 399, scale: "2345" }, "olga").ok); return { O, c }; }

test("a chain's prices: one list, and each shop, area and customer group reads the nearest price", () => {
  const { O } = office(); assert.ok(O.place({ name: "Lyon", area: "South" }, "olga").ok); assert.ok(O.place({ name: "Nice", area: "South" }, "olga").ok); assert.ok(O.place({ name: "Lille", area: "North" }, "olga").ok);
  assert.equal(O.place({ name: "lyon" }, "olga").why, "tl_why_twice"); assert.equal(O.place({ name: "Metz" }, "ana").why, "tl_why_manager");
  assert.ok(O.price("MILK", 115, T0, "olga", { area: "South" }).ok); assert.ok(O.price("MILK", 105, T0, "olga", { shop: "S2" }).ok); assert.ok(O.price("MILK", 99, T0, "olga", { customers: "Members" }).ok); assert.equal(O.price("MILK", 90, T0, "olga", { shop: "S9" }).why, "tl_why_shop");
  // Lyon reads the South's price, Nice (S2) its own, Lille everybody's. Members: 0.99 except in Nice, whose own price is nearest.
  assert.deepEqual(O.across("MILK", "Members").map((x) => [x.place.name, x.price, x.group]), [["Lyon", 115, 99], ["Nice", 105, 105], ["Lille", 119, 99]]);
  // The same moment and place written again replaces; another place's stays.
  assert.ok(O.price("MILK", 109, T0, "olga", { area: "South" }).ok); assert.equal(O.across("MILK")[0]!.price, 109); assert.equal(O.across("MILK")[1]!.price, 105); assert.equal(O.shop.prices.filter((p) => p.sku === "MILK").length, 4);
});

test("the shop's scale: grams or a price on the label, read before it is sold, and nothing is guessed", () => {
  const { O } = office(), T = O.till("T1"); assert.ok(T.start("ana", 0).ok); assert.equal(O.label({ prefix: "31", item: 5, value: "weight" }, "olga").why, "tl_why_label"); assert.ok(O.label({ prefix: "21", item: 5, value: "weight" }, "olga").ok);
  // 21 02345 00639 1: item 2345, 639 g at 3.99 a kilogram: 254.961 -> 255
  assert.deepEqual(O.read("2102345006391"), { name: "Apples", grams: 639, price: 255 }); const s = T.open("ana").id!; assert.ok(T.scan(s, "21 02345 00639 1").ok); assert.equal(T.total(s).total, 255); assert.equal(T.sale(s)!.lines[0]!.qty, 639);
  assert.equal(O.read("2102345006392"), null); assert.equal(T.scan(s, "2102345006392").why, "tl_why_item"); assert.equal(T.total(s).total, 255);
  // The same label where the scale prints prices: 6.39 it is, whatever the weight.
  assert.ok(O.label({ prefix: "21", item: 5, value: "price" }, "olga").ok); assert.equal(O.shop.labels!.length, 1); assert.ok(T.scan(s, "2102345006391").ok); assert.equal(T.total(s).total, 255 + 639);
  assert.equal(O.item({ sku: "PEAR", name: "Pears", price: 300, scale: "02345" }, "olga").why, "tl_why_twice"); assert.equal(O.item({ sku: "PEAR", name: "Pears", price: 300, scale: "x" }, "olga").why, "tl_why_item");
});

test("self-checkout: age, weight, things taken off and a fair draw call staff; a yes or a no comes only from staff", () => {
  const { O } = office(), T = O.till("K1"), W: Record<string, number> = { MILK: 1030, WINE: 1300 }; let draw = 9_999; const S = new LiveSelf(T, () => T0, () => draw, (k) => W[k] ?? 0);
  assert.ok(S.begin().ok); assert.equal(S.ready(), false); S.scan("MILK", 2000); assert.equal(S.told(), 2060);
  // 2,060 g told; 2,090 is 30 off and passes; 2,091 is one gram too many.
  S.bag = 2091; assert.equal(S.ready(), false); assert.equal(S.waiting()!.why, "weight"); assert.equal(S.scan("MILK").why, "tl_why_state"); assert.equal(S.pay("card").why, "tl_why_state"); assert.equal(S.answer(S.waiting()!.id, true, "shopper").why, "tl_why_person"); assert.ok(S.answer(S.waiting()!.id, true, "ana").ok); assert.ok(S.ready());
  const p = S.pay("card"); assert.ok(p.ok); assert.equal(S.basket()!.state, "paying"); assert.equal(S.begin().why, "tl_why_paying"); T.answer(S.sale!, p.id!, "confirmed"); assert.equal(S.basket()!.state, "done"); assert.equal(S.helps.length, 1);
  // Wine: staff look at the age first. A no takes the wine out and the milk can still be paid.
  S.begin(); S.scan("MILK"); S.scan("WINE"); assert.equal(S.ready(), false); assert.equal(S.waiting()!.why, "age"); assert.ok(S.answer(S.waiting()!.id, false, "ana").ok); assert.deepEqual(S.basket()!.lines.map((l) => l.sku), ["MILK"]); assert.ok(S.ready()); assert.ok(S.pay("mobile_money").ok);
  T.answer(S.sale!, S.basket()!.pays[0]!.id, "confirmed");
  // The draw: 499 of 10,000 is drawn at 5 %, 500 is not; it is drawn once for a basket, never again until it comes out.
  S.begin(); S.scan("MILK"); draw = 499; assert.equal(S.ready(), false); assert.equal(S.waiting()!.why, "drawn"); draw = 9_999; assert.ok(S.answer(S.waiting()!.id, false, "johnny").ok); assert.equal(S.sale, null); assert.equal(T.held().length, 1);
  S.begin(); S.scan("MILK"); S.call(); S.answer(S.waiting()!.id, true, "ana"); draw = 0; assert.ok(S.ready()); S.leave(); T.takeBack(T.held()[1]!.id, "ana"); T.less(T.sales.at(-1)!.id, T.sales.at(-1)!.lines[0]!.id, 1000, "ana");   // staff were there already: no draw on top
  S.begin(); S.scan("MILK"); draw = 500; assert.ok(S.ready()); S.leave(); assert.equal(T.held().length, 2); assert.equal(S.sale, null);
  // Three things taken off is looked at too, and goods nobody knows the weight of are never called wrong.
  S.begin(); S.scan("MILK", 4000); for (let i = 0; i < 3; i++) assert.ok(S.less(S.basket()!.lines[0]!.id).ok); assert.equal(S.ready(), false); assert.equal(S.waiting()!.why, "taken_off"); S.answer(S.waiting()!.id, true, "ana");
  delete W["MILK"]; S.bag = 5; assert.equal(S.told(), null); assert.ok(S.ready());
});

test("a day without a connection: two tills send all they did, twice and in any order, and the office counts it once", () => {
  const { O, c } = office(), far = (name: string): LiveTill => new LiveTill(O.shop, name, () => c.t), a = far("T1"), b = far("T2"); a.start("ana", 0); b.start("ana", 0);
  const sell = (T: LiveTill): string => { const s = T.open("ana").id!; T.add(s, "MILK", 2000); T.pay(s, "cash", 238); return s; }; for (let i = 0; i < 30; i++) { c.t += 60; sell(a); if (i % 3 === 0) sell(b); }
  const half = { sales: a.sales.slice(10), refunds: [] }; assert.deepEqual(O.receive("T1", half), { sales: 20, refunds: 0 }); assert.deepEqual(O.receive("T2", b), { sales: 10, refunds: 0 }); assert.deepEqual(O.receive("T1", a), { sales: 10, refunds: 0 }); assert.deepEqual(O.receive("T1", half), { sales: 0, refunds: 0 });
  // 40 sales of 2.38 are 95.20, whatever came first
  assert.equal(O.day().sales, 40); assert.equal(O.day().total, 9_520);
  assert.deepEqual(O.links().map((x) => x.quiet), [false, false]); c.t += 601; O.receive("T2", b); assert.deepEqual(O.links().map((x) => [x.till, x.quiet]), [["T1", true], ["T2", false]]);
  // A sale still being paid when it came is replaced by its end, and a finished one is never moved back.
  const s = a.open("ana").id!; a.add(s, "MILK"); const p = a.pay(s, "card", 119).id!, early = structuredClone(a.sale(s)!); O.receive("T1", { sales: [early], refunds: [] }); assert.equal(O.day().waiting, 1); a.answer(s, p, "confirmed"); O.receive("T1", a); O.receive("T1", { sales: [early], refunds: [] }); assert.equal(O.day().sales, 41); assert.equal(O.day().waiting, 0); void D;
});
