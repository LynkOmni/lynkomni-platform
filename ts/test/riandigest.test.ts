import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rgAskModel, rgResult, rgStart, rgTake } from "../src/riandigest.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/rian-digest.v1.json", import.meta.url), "utf8")) as { lang: string; pages: string[]; start: unknown; steps: { prompt: unknown; reply: string }[]; left: boolean | null; result: unknown }[];
test("a long document: the same points, pages and refusals as the Python reference", () => {
  for (const c of V) { const j = rgStart(c.pages, "French", c.lang); assert.deepEqual(j, c.start); if (!j.ok) continue; for (const s of c.steps) { assert.deepEqual(rgAskModel(j), s.prompt); rgTake(j, s.reply); } assert.equal(rgAskModel(j) !== null, c.left); assert.deepEqual(rgResult(j), c.result); }
});
