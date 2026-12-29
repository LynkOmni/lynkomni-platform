/** Two desks and two customers of a taxi business: what they send and what comes back are those of the cloud (contract/vectors/cabs-play.v1.json; tools/cabs_play_vectors.py). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { BdAnswer } from "../src/bookcloud.js";
import { cabPlay } from "./cabplay.js";
import type { CgSetup } from "./cabplay.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/cabs-play.v1.json", import.meta.url).pathname, "utf8")) as { setup: CgSetup; steps: { q: unknown[]; out: BdAnswer }[] };
test("a day of a taxi business, with and without internet, as the cloud answered it", async () => {
  const l = [...V.steps]; await cabPlay(V.setup, async (...q) => { const s = l.shift(); assert.deepEqual(JSON.parse(JSON.stringify(q)), s?.q); return structuredClone(s!.out); }); assert.equal(l.length, 0);
});
