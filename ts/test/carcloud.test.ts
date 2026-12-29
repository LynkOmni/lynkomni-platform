/** Two desks and two customers of a rental business: what they send and what comes back are those of the cloud (contract/vectors/cars-play.v1.json; tools/cars_play_vectors.py). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { BdAnswer } from "../src/bookcloud.js";
import { carPlay } from "./carplay.js";
import type { CaSetup } from "./carplay.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/cars-play.v1.json", import.meta.url).pathname, "utf8")) as { setup: CaSetup; steps: { q: unknown[]; out: BdAnswer }[] };
test("a day of a rental business, with and without internet, as the cloud answered it", async () => {
  const l = [...V.steps]; await carPlay(V.setup, async (...q) => { const s = l.shift(); assert.deepEqual(JSON.parse(JSON.stringify(q)), s?.q); return structuredClone(s!.out); }); assert.equal(l.length, 0);
});
