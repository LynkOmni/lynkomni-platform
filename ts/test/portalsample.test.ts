// The account site's sample portal (ts/src/portalsample.generated.ts) is exactly what the real engine makes (ts/src/portalsample.ts).
// After a change to the portal engine or its sample, run `node tools/portal_sample.mjs` once ts/dist is built.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ptSample } from "../src/portalsample.js";
import { PT_SAMPLE } from "../src/portalsample.generated.js";

test("the account site's sample is the real engine's output", () => {
  // Receipt ids are random on every run (core/ids.py), so they are compared by shape only.
  const plain = (v: unknown): string => JSON.stringify(v).replace(/LORCP-[0-9]{4}-[0-9]{4}-[0-9]{4}/g, "LORCP-id");
  assert.equal(plain(ptSample()), plain(PT_SAMPLE), "stale: run node tools/portal_sample.mjs");
  assert.match(JSON.stringify(PT_SAMPLE), /LORCP-[0-9]{4}-[0-9]{4}-[0-9]{4}/);
});
