import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { RtmReader, rtmAsk, rtmDays, rtmResult, rtmStart, rtmTake, rtmValue, rtmWithUnit } from "../src/riancontract.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/rian-contract.v1.json", import.meta.url), "utf8"));
test("a contract is read the same way as in the reference", () => {
  for (const c of V.jobs) {
    const job = rtmStart(c.text, c.title, c.us); assert.deepEqual(job, c.start); if (!job.ok) continue;
    for (const s of c.steps) { assert.deepEqual(rtmAsk(job), s.prompt); rtmTake(job, s.reply); }
    assert.deepEqual(job, c.job); assert.deepEqual(rtmResult(job), c.read);
  }
  for (const [t, want] of V.days) assert.deepEqual(rtmDays(t), want, t);
  for (const [t, u, want] of V.units) assert.deepEqual(rtmWithUnit(t, u, "."), want, t);
  for (const [term, q, said, dec, want] of V.values) assert.deepEqual(rtmValue(term, q, said, dec), want, q);
});
test("a finished reading is handed to LynkFiles once, for that exact file", async () => {
  const c = V.jobs[0], r = new RtmReader(), file = new Uint8Array([1, 2, 3]); let n = 0;
  assert.equal(await r.read(file, c.text, c.title, c.us, async () => c.steps[n++].reply), true); assert.equal(r.readContract(new Uint8Array([1, 2])), null);
  assert.deepEqual(r.readContract(file), c.read); assert.equal(r.readContract(file), null); assert.equal(await r.read(file, " ", "x", "y", async () => ""), false);
});
