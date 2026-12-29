import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { moCodeAnswer, moEstimate, moOff, moProblem, moShown, moStepPrice, moStepsProblem } from "../src/marketoffers.js";
import type { MoItem, MoLine } from "../src/marketoffers.js";
import { tpTotal } from "../src/tillprice.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const V = (JSON.parse(readFileSync(new URL("../../../contract/vectors/market.v1.json", import.meta.url), "utf8")) as any).shop_offers;
const L = (lines: { listing: string; qty_milli: number }[]): MoLine[] => lines.map((l) => [V.items.find((x: MoItem) => x.id === l.listing), l.qty_milli]);

test("the till's offer engine and the cloud's take the same off in every mix", () => {
  for (const c of V.mix) { const t = tpTotal(c.lines.map((l: object) => ({ extra: 0, tax: "", deposit: 0, hand_bp: 0, ...l })), c.offers, { at: 5, day: 1, minute: 0, codes: c.codes }); assert.deepEqual({ off: t.lines.map((l) => l.off), sum: t.off, offers: t.offers }, c.out); }
});
test("offers, codes, the price before, prices for larger numbers and the estimate agree with the cloud", () => {
  for (const c of V.problems) assert.equal(moProblem(c.offer, V.items), c.out, JSON.stringify(c.offer));
  for (const c of V.off) assert.deepEqual(moOff(L(c.lines), c.offers, V.now, c.codes), c.out);
  for (const c of V.codes) assert.equal(moCodeAnswer(c.offers, c.typed, L(c.lines), c.at, c.used, c.before), c.out, c.typed);
  for (const c of V.shown) assert.deepEqual(moShown(c.item, c.offers, V.now), c.out);
  for (const c of V.steps) { assert.equal(moStepPrice(c.price, c.steps, c.qty_milli), c.out); assert.equal(moStepsProblem(c.price, c.steps), c.problem); }
  for (const c of V.estimate) assert.deepEqual(moEstimate(c.offer, c.orders.map(L)), c.out);
});
