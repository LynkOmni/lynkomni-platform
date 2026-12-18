import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { menuOrder, menuLetter } from "../src/navigation.js";

const root = new URL("../../..", import.meta.url).pathname;
const V = JSON.parse(readFileSync(`${root}/contract/vectors/menu-order.v1.json`, "utf8"));

test("MENU ORDER: every language sorts and heads its lists exactly as the Python reference", () => {
  let n = 0;
  for (const c of V.cases) {
    assert.deepEqual(menuOrder(c.items, c.lang).map((x: { id: string }) => x.id), c.expect, `${c.lang} ${c.set}`);
    assert.deepEqual(c.items.map((x: { label: string }) => menuLetter(x.label, c.lang)), c.letters, `${c.lang} ${c.set} letters`);
    n++;
  }
  assert.ok(n >= 150);
});
