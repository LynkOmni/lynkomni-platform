import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mrFoodProblem, mrHot, mrMaySell, mrMostEach, mrWeighed } from "../src/marketrules.js";
import { MrDesk, MrForm, mrItemHtml, mrStop, mrStopHtml, mrWeight } from "../src/marketrulesview.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/market.v1.json", import.meta.url), "utf8")).ruled, t = (k: string, v?: Record<string, string | number>): string => k + (v ? JSON.stringify(v) : ""), o = { t, esc: (s: string) => s, lang: "en", num: (n: number) => String(n) };
test("market rules: the device and the cloud agree", () => {
  for (const c of V.sell) assert.equal(mrMaySell(c.category, c.law, c.day, c.minute, c.until, c.way), c.out, JSON.stringify(c)); for (const c of V.food) assert.equal(mrFoodProblem(c.category, c.facts), c.out, JSON.stringify(c));
  for (const c of V.hot) assert.equal(mrHot(c.ready, c.minutes, c.now), c.out); for (const c of V.weighed) assert.deepEqual(mrWeighed(c.line, c.real), c.out); for (const c of V.most) assert.equal(mrMostEach(c.facts), c.out);
});
test("market rules: what stops a basket, the worst first in its own order", () => {
  const wine = { id: "w", name: "Wine", category: "alcohol", rule: { age: 18 } }, pill = { id: "p", name: "Pill", category: "pharmacy", rule: { delivery: false } }, go = (x: object, way = "pickup", adult: number | null = null, qty = 1) => mrStop([{ x: { ...wine, ...x }, qty }], way, adult);
  assert.deepEqual(go({}), { why: "age", age: 18 }); assert.equal(go({}, "pickup", 18), null); assert.deepEqual(go({ rule: { age: 21 } }, "pickup", 18), { why: "age", age: 21 }); assert.deepEqual(go({ rule: { no: "not_now", age: 18 } }), { why: "hour" });
  assert.deepEqual(go(pill, "delivery"), { why: "pickup" }); assert.deepEqual(go(pill, "pickup", null, 4), { why: "many", name: "Pill", most: 3 }); assert.equal(go(pill, "pickup", null, 3), null); assert.ok(mrStopHtml({ why: "age", age: 18 }, o, "b").includes("mk:age"));
  assert.ok(mrItemHtml({ ...wine, category: "restaurants", facts: { allergens: ["milk"], by_weight: true } }, o).includes("mk_al_milk")); assert.ok(mrItemHtml(wine, o).includes("mk_adults")); assert.equal(mrWeight(1420, "en"), "1.42 kg"); assert.equal(mrWeight(500, "en"), "500 g");
});
test("market rules: the shop does first what must come first", () => {
  const D = new MrDesk(), w = [{ id: "a", name: "Rice", asked: 1500 }]; assert.equal(D.first({ step: "placed", pharmacy: true }, "accepted", 0), "pharmacist"); assert.equal(D.first({ step: "placed", pharmacy: true, pharmacist: true }, "accepted", 0), null);
  assert.equal(D.first({ step: "accepted", weigh: w }, "ready", 0), "weigh"); assert.equal(D.first({ step: "accepted", weigh: [{ ...w[0]!, real: 1500 }] }, "ready", 0), null); assert.equal(D.first({ step: "ready", hotBy: 100 }, "on_the_way", 99), null); assert.equal(D.first({ step: "ready", hotBy: 100 }, "on_the_way", 100), "again");
  assert.equal(D.first({ step: "ready", idCheck: true }, "hand_over", 0), "id"); D.sawId = true; assert.equal(D.first({ step: "ready", idCheck: true }, "hand_over", 0), null);
  D.input("a", "1 420"); assert.equal(D.weight("a"), 1420); D.input("a", "١٤٢٠"); assert.equal(D.weight("a"), 1420); D.input("a", "x"); assert.equal(D.weight("a"), null);
});
test("market rules: a dish that says nothing shows Ask the shop", () => {
  const F = new MrForm(); assert.deepEqual(F.facts(true), { allergens: "ask" }); F.act("al:milk"); F.act("al:egg"); F.act("weight"); F.input("hot", "45"); assert.deepEqual(F.facts(true), { allergens: ["egg", "milk"], by_weight: true, hot_minutes: 45 });
  F.act("al:none"); assert.deepEqual(F.facts(true).allergens, []); F.act("al:milk"); assert.deepEqual(F.facts(true).allergens, ["milk"]); assert.deepEqual(new MrForm().facts(false), {});
});
