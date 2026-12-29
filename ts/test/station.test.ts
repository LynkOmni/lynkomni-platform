/** LynkStation's prices and measures agree with core/station.py on every shared case (contract/vectors/station.v1.json). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fuAmount, fuAtBase, fuCash, fuChargeBill, fuConvert, fuCountryRules, fuDelivery, fuDiscounted, fuFleetLeft, fuFleetWhy, fuFromDip, fuLeak, fuMeter, fuShare, fuStopAt, fuTankDay } from "../src/station.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/station.v1.json", import.meta.url).pathname, "utf8"));
test("fills, prepaid stops, units, cash, meters and discounts", () => {
  for (const c of V.amount) assert.equal(fuAmount(c.qty, c.price), c.amount);
  for (const c of V.stops) { assert.equal(fuStopAt(c.money, c.price), c.qty); assert.ok(fuAmount(c.qty, c.price) <= c.money && fuAmount(c.qty + 1, c.price) > c.money - (c.price < 1_000_000 ? 1 : 0), JSON.stringify(c)); }
  for (const c of V.convert) assert.equal(fuConvert(c.qty, c.a, c.b), c.out); assert.throws(() => fuConvert(1, "kwh", "litre"));
  for (const c of V.cash) assert.equal(fuCash(c.total, c.step), c.out);
  for (const c of V.meters) assert.equal(fuMeter(c.a, c.b, c.digits), c.out);
  for (const c of V.discounts) assert.equal(fuDiscounted(c.price, c.off, c.legal), c.out);
});
test("tanks, leaks and deliveries", () => {
  for (const c of V.base) assert.equal(fuAtBase(c.qty, c.tenths, c.factor), c.out);
  for (const c of V.dips) assert.equal(fuFromDip(V.chart, c.mm), c.out);
  for (const c of V.days) assert.deepEqual(fuTankDay(...(c.x as [number, number, number, number, number])), c.out);
  for (const c of V.leaks) assert.equal(fuLeak(c.diffs), c.out);
  for (const c of V.deliveries) assert.deepEqual(fuDelivery(V.parts, c.factor, c.base), c.out);
});
test("chargers share the limit, a charge is billed by time of day, and fleet limits", () => {
  for (const c of V.share) { const g = fuShare(c.limit, c.cars); assert.deepEqual(g, c.out); assert.ok(Object.values(g).reduce((a, b) => a + b, 0) <= c.limit); }
  for (const c of V.bills) { const b = fuChargeBill(c.readings, V.plans[c.plan], c.offset, c.left); assert.deepEqual(b, c.out); assert.equal(b.lines.reduce((a, l) => a + l.wh, 0), c.readings.at(-1)[1] - c.readings[0][1]); }
  for (const c of V.fleet) { assert.deepEqual(fuFleetWhy(c.card, c.ask), c.out); assert.equal(fuFleetLeft(c.card), c.left); }
});
test("a country's rule holds once it is confirmed; until then the careful answer", () => {
  const own = { unit: "litre" as const, regulated: true }, c = { unit: "us_gallon" as const, regulated_prices: false, discount_below_legal: true, base_temperature: true, card_at_charger: false, plate_days_max: 14, confirmed: false };
  for (const x of [null, c]) assert.deepEqual(fuCountryRules(x, own), { unit: "litre", regulated: true, no_discount: true, base: false, card_at_charger: true, plate_days: 0 });
  assert.deepEqual(fuCountryRules({ ...c, confirmed: true }, own), { unit: "us_gallon", regulated: false, no_discount: false, base: true, card_at_charger: false, plate_days: 14 });
});
