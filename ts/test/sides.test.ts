import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sideOf, storefrontPath, pathKind, appRedirect } from "../src/sides.js";
import { SIDE_RULE } from "../src/sides.generated.js";

const root = new URL("../../..", import.meta.url).pathname;
const V = JSON.parse(readFileSync(`${root}/contract/vectors/sides.v1.json`, "utf8"));

test("every address is on the same side in TypeScript as in the Python reference", () => {
  for (const c of V.sides) assert.equal(sideOf(SIDE_RULE, c.address), c.side, c.address);
});
test("every app path has the same kind and every mirror the same Storefront twin", () => {
  for (const c of V.kinds) assert.equal(pathKind(SIDE_RULE, c.path), c.kind, c.path);
  for (const c of V.twins) assert.equal(storefrontPath(SIDE_RULE, c.workspace), c.storefront);
  assert.throws(() => storefrontPath(SIDE_RULE, "/pos/basket"));
});
test("an old address opens the same page as in the Python reference, in one step", () => {
  for (const c of V.moved) {
    assert.equal(appRedirect(SIDE_RULE, c.path), c.now, c.path);
    if (c.now) assert.equal(appRedirect(SIDE_RULE, c.now), null, `${c.now} never moves again`);
  }
});
test("the old side prefixes do not work: no page, no twin, no redirect", () => {
  const S = SIDE_RULE; assert.equal("retired_prefixes" in S, false);
  for (const old of ["/external", "/ext"]) for (const p of [old, `${old}/pos`, `${old}/sell/sales?view=all`]) {
    assert.equal(appRedirect(S, p), null, p); assert.throws(() => pathKind(S, p)); assert.throws(() => storefrontPath(S, p));
  }
});
