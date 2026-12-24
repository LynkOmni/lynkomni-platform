/** Selling adverts agrees with core/ad_sales.py on every price, problem, cost, look and invoice. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { AdSalesDesk, adAlert, adFloor, adMayShow, adOdd, adProblems, adSigns, adSpent } from "../src/adsales.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/ad-sales.v1.json", import.meta.url), "utf8"));
test("prices, problems, signs, costs and odd clicks", () => {
  for (const c of V.floors) assert.equal(adFloor(c.a[0], c.a[1], c.a[2]), c.out);
  for (const c of V.problems) assert.deepEqual(adProblems(c.ad, V.countries, V.today), c.out);
  for (const c of V.signs) assert.deepEqual(adSigns(c.words), c.out);
  for (const c of V.costs) { assert.equal(adSpent(c.ad, c.days), c.spent); assert.equal(adMayShow(c.ad, c.at, c.today, c.spent), c.show); assert.equal(adAlert(c.ad, Math.floor(c.at / 1440), c.spent), c.alert); }
  for (const c of V.odd) assert.deepEqual(adOdd(c.clicks, c.views), c.out);
});
test("every step of the desk", () => {
  for (const r of V.runs) {
    const d = new AdSalesDesk(V.teams);
    for (const s of r.steps) assert.deepEqual((d as unknown as Record<string, (...a: unknown[]) => unknown>)[s.do]!(...structuredClone(s.with)), s.out, JSON.stringify(s));
    assert.deepEqual([...d.ads.values()], r.ads); assert.deepEqual(d.docs, r.docs);
  }
});
