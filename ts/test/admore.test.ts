/** The figures of ADS piece 13: the page and the cloud give the same answers, and some worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { adBesideShops, adEnergy, adForeignRows, adKeptBeside, adMixFor, adOddClicks, adStaysWorth } from "../src/admore.js";

const V = JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/ad-more.v1.json`, "utf8")) as any;
test("the page and the cloud agree on every case", () => {
  for (const [a, out] of V.mix) assert.deepEqual(adMixFor(a[0], a[1], a[2]), out); for (const [a, out] of V.shops) assert.deepEqual(adBesideShops(a[0], a[1]), out); for (const [a, out] of V.worth) assert.deepEqual(adStaysWorth(a[0], a[1]), out); for (const [a, out] of V.odd) assert.deepEqual(adOddClicks(a), out);
  for (const [a, out] of V.energy) assert.equal(adEnergy(a[0], a[1]), out); for (const [a, out] of V.kept) assert.deepEqual(adKeptBeside(a[0], a[1]), out); for (const [a, out] of V.foreign) assert.deepEqual(adForeignRows(a[0], a[1]), out);
});
test("worked by hand", () => {
  // 100.00 over two platforms: a result costs 1.00 on one and 3.00 on the other, so 3 to 1 is 75 to 25; no more than 70 may go to one
  assert.deepEqual(adMixFor({ a: [1_000, 10], b: [3_000, 10] }, 10_000, 500), { a: 7_000, b: 3_000 }); assert.equal(adMixFor({ a: [1_000, 10], b: [3_000, 9] }, 10_000, 500), null);
  // five others at 1.00 to 5.00; mine at 2.50: two are cheaper, three dearer; the middle half is 2.00 to 4.00
  assert.deepEqual(adBesideShops([250, 1], [[100, 1], [200, 1], [300, 1], [400, 1], [500, 1]]), { cheaper: 2, dearer: 3, low: 200, high: 400, count: 5 }); assert.equal(adBesideShops([250, 1], [[100, 1], [200, 1], [300, 1], [400, 1]]), null); assert.equal(adBesideShops([250, 1], [[100, 1], [200, 1], [300, 1], [400, 1], [5_000, 9]]), null);
  // a photo of 200,000 bytes seen 100,000 times is 20 GB; at 194 Wh each that is 3.88 kWh
  assert.equal(adEnergy(200_000, 100_000), 3_880);
});
