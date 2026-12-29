import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bvItem } from "../src/brandcareview.js";
import { bcAgainBy, bcAnswerBy, bcFinds, bcMay, bcNext, bcPausedUntil, bcProblem, bcReasonsFor } from "../src/brandcare.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/brand-care.v1.json", import.meta.url), "utf8"));
test("the brand check agrees with the Python rules", () => {
  for (const c of V.finds) assert.equal(bcFinds(c.text, c.brand), c.out, `${c.text} / ${c.brand}`);
  for (const c of V.records) assert.equal(bcProblem(c.x, V.today), c.out, JSON.stringify(c.x));
  for (const c of V.paused) assert.equal(bcPausedUntil(c.refused, V.now), c.out);
});
test("what follows from a found name, and the shop's time", () => {
  assert.deepEqual([bcNext("named"), bcNext("near"), bcNext("look_alike"), bcNext(null)], ["keep_proof", "ask", "wait", null]);
  assert.equal(bcAnswerBy(0), 259200); assert.equal(bcAgainBy(0), 1209600); assert.deepEqual(bcReasonsFor("trademark"), ["fake", "name_misused"]); assert.ok(bcMay("removed", "again") && !bcMay("removed_for_good", "again"));
});
test("an item's address gives its number, whatever name stands before it", () => {
  assert.equal(bvItem("https://shop.lynkomni.com/mama/pantry/rice-5-kg-LOLST-8K2F"), "LOLST-8K2F"); assert.equal(bvItem("shop.lynkomni.com/mama/pantry/rice-lolst-8k2f/?view=x"), "LOLST-8K2F"); assert.equal(bvItem("rice"), null);
});
