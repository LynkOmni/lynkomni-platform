import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lightMode, liteChoice, type LiteChoice, type LiteFacts } from "../src/lite.js";
const root = new URL("../../..", import.meta.url).pathname;

test("light mode agrees with the reference (contract/vectors/lite.v1.json)", () => {
  const v = JSON.parse(readFileSync(`${root}/contract/vectors/lite.v1.json`, "utf8")) as { light_mode: { a: [LiteFacts, LiteChoice]; expect: unknown }[] };
  assert.ok(v.light_mode.length > 40);
  for (const c of v.light_mode) assert.deepEqual(lightMode(...c.a), c.expect, JSON.stringify(c.a));
});
test("a kept choice that is not one of the three counts as automatic", () => { assert.equal(liteChoice("off"), "off"); assert.equal(liteChoice("fast"), "auto"); assert.equal(liteChoice(undefined), "auto"); });
