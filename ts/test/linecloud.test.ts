/** Two desks and two travellers of a coach company: what they send and what comes back are those of the cloud (contract/vectors/lines-play.v1.json; tools/lines_play_vectors.py). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { BdAnswer } from "../src/bookcloud.js";
import { linePlay } from "./lineplay.js";
import type { LpSetup } from "./lineplay.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/lines-play.v1.json", import.meta.url).pathname, "utf8")) as { setup: LpSetup; steps: { q: unknown[]; out: BdAnswer }[] };
test("a day of a coach company, with and without internet, as the cloud answered it", async () => {
  const l = [...V.steps]; await linePlay(V.setup, async (...q) => { const s = l.shift(); assert.deepEqual(JSON.parse(JSON.stringify(q)), s?.q); return structuredClone(s!.out); }); assert.equal(l.length, 0);
});
