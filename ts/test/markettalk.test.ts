import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mtOrder, mtPick, mtSpread, mtWordsProblem } from "../src/markettalk.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const V = (JSON.parse(readFileSync(new URL("../../../contract/vectors/market.v1.json", import.meta.url), "utf8")) as any).talk;
test("reviews are spread, sorted and filtered, and questions checked and ordered, as the cloud does", () => {
  assert.deepEqual(mtSpread(V.reviews), V.spread); for (const c of V.pick) assert.deepEqual(mtPick(V.reviews, c.sort, c.stars, c.pictures), c.out);
  for (const c of V.words) assert.equal(mtWordsProblem(c.text, c.kind), c.out, c.text); assert.deepEqual(mtOrder(V.questions), V.order);
});
