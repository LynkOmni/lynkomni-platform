import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rwTell } from "../src/riantrades.js";
import { rhNew, rhPrompt } from "../src/rianchat.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/rian-trades.v1.json", import.meta.url), "utf8")) as { words: Record<string, Record<string, string>>; cases: [string, string, string][] };
test("trade words: the same as the Python reference, and part of what a model is told", () => {
  for (const [trade, lang, want] of V.cases) assert.equal(rwTell(trade, lang, (x) => V.words[lang]?.["rn_w_" + x] ?? ""), want);
  const told = rwTell("shop", "fr", (x) => V.words.fr!["rn_w_" + x]!); assert.ok(told.includes("credit note = Avoir")); assert.ok(rhPrompt(rhNew("a", "me", "2026-12-25"), "French", [], undefined, told).system.endsWith(told));
});
