import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { vgLater, vgLook, vgTestRight } from "../src/votedesk.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/vote-desk.v1.json", import.meta.url), "utf8"));
test("the organiser's screen and the cloud find the same things before a vote opens", () => {
  for (const x of V.looks) assert.deepEqual(vgLook(x.vote, x.roll, x.bylaws, V.now, x.plan), x.found, x.name);
  for (const x of V.later) assert.equal(vgLater(...(x.a as [number, number, string, string, string])), x.why);
  for (const x of V.tests) assert.equal(vgTestRight(x.totals), x.right);
});
