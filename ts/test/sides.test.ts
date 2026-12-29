import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sideOf, storefrontPath, pathKind, appRedirect, currentPath } from "../src/sides.js";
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
test("no app path stands under a retired side prefix, and one never reads as the workspace side", () => {
  const S = SIDE_RULE;
  for (const p of [...S.mirrors, ...S.storefront_only, ...S.shared, ...S.workspace_only]) assert.equal(currentPath(S, p), p);
  for (const old of S.retired_prefixes) for (const m of S.mirrors) {
    assert.equal(sideOf(S, old + m), "external"); assert.equal(currentPath(S, old + m), storefrontPath(S, m));
    assert.throws(() => pathKind(S, old + m));
  }
});
