import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs"; import { fileURLToPath } from "node:url";
import { rxeAsk, rxeStart, rxeStop, rxeTake } from "../src/rianexplain.js"; import type { RxeJob } from "../src/rianexplain.js"; import type { RqRow } from "../src/riancompare.js";
const V = JSON.parse(readFileSync(fileURLToPath(new URL("../../../contract/vectors/rian-explain.v1.json", import.meta.url)), "utf8")) as { lang: string; rows: RqRow[]; start: RxeJob; steps: { prompt: unknown; reply: string }[]; job: RxeJob; stopped: string }[];
test("the differences in plain words: the same as the Python reference, step by step", () => {
  for (const c of V) { const job = rxeStart(c.rows, "English", c.lang); assert.deepEqual(job, c.start); for (const s of c.steps) { assert.deepEqual(rxeAsk(job), s.prompt); rxeTake(job, s.reply); } assert.deepEqual(job, c.job); assert.equal(rxeStop(job).state, c.stopped); }
});
