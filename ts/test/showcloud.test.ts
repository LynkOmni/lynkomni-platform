/** Two desks and two customers of an organiser: what they send and what comes back are those of the cloud (contract/vectors/shows-play.v1.json; tools/shows_play_vectors.py). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { BdAnswer } from "../src/bookcloud.js";
import { showPlay } from "./showplay.js";
import type { SyScene } from "./showplay.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/shows-play.v1.json", import.meta.url).pathname, "utf8")) as { setup: SyScene; steps: { q: unknown[]; out: BdAnswer }[] };
test("a day of an organiser, with and without internet, as the cloud answered it", async () => {
  const l = [...V.steps]; await showPlay(V.setup, async (...q) => { const s = l.shift(); assert.deepEqual(JSON.parse(JSON.stringify(q)), s?.q); return structuredClone(s!.out); }); assert.equal(l.length, 0);
});
