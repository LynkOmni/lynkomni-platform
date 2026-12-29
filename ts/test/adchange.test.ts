/** Changing ads that run and the figures, on the page (EVERY OPTION piece 2): the same cases as core/ad_change.py. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as A from "../src/adchange.js";

const V = JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/ad-change.v1.json`, "utf8")) as Record<string, any[]>;
test("the page and the cloud agree on every shared case", () => {
  const F: Record<string, (...a: any[]) => unknown> = { swap: A.adSwap, many: A.adMany, wrong: A.adAmountWrong, last: A.adLastWrong, busy: A.adBusyCut, figure: A.adFigure, looks: A.adLookTable, mail: A.adMailWrong, figures: (...a) => A.adFigures(a) };
  for (const [k, f] of Object.entries(F)) { assert.ok(V[k]!.length > 2, k); for (const [a, out] of V[k]!) assert.deepEqual(f(...a), out, `${k} ${JSON.stringify(a)}`); }
});
