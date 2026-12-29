import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { rqCompare, rqUnits, rqWords } from "../src/riancompare.js";
const V = JSON.parse(readFileSync(fileURLToPath(new URL("../../../contract/vectors/rian-compare.v1.json", import.meta.url)), "utf8"));
test("two documents are compared the same as in the reference", () => { for (const [text, units, words] of V.units) {
    assert.deepEqual(rqUnits(text), units);
    assert.deepEqual(units.map(rqWords), words);
} for (const [a, b, want] of V.pairs)
    assert.deepEqual(rqCompare(a, b), want, a); });
