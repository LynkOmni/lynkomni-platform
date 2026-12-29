import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { mcaProblem, type McaLine } from "../src/marketcarry.js";
import { mcaHtml, mcaPlaceHtml } from "../src/marketcarryview.js";
import { adOpenAt } from "../src/openhours.js";
import { mwSlots } from "../src/marketwishview.js";

const read = (f: string): any => JSON.parse(readFileSync(new URL(`../../../contract/vectors/${f}`, import.meta.url), "utf8"));
const L = { t: (k: string) => k, esc: (s: string) => s, online: true, cls: "b", act: "say:" };
test("lines and hours follow the cloud's rules", () => {
  for (const c of read("market.v1.json").carry) assert.equal(mcaProblem(c.by, c.line, c.step, c.said), c.out);
  for (const c of read("my-data.v1.json").address_open) assert.equal(adOpenAt(c.open, c.day, c.from, c.to), c.expect);
});
test("a line just said is not offered again, a full side is told, and nothing is typed", () => {
  const said: McaLine[] = [{ by: "carrier", line: "here" }], h = mcaHtml("carrier", said, L); assert.doesNotMatch(h, /say:here/); assert.match(h, /say:gate/); assert.doesNotMatch(h, /<input|<textarea/);
  const full: McaLine[] = Array.from({ length: 10 }, (_, i) => ({ by: "buyer", line: i % 2 ? "wait" : "door" })); assert.match(mcaHtml("buyer", full, L), /cy_full/); assert.match(mcaHtml("buyer", [], { ...L, online: false }), /disabled data-why/);
});
test("the place shows only what is there", () => {
  const h = mcaPlaceHtml({ text: "A", door: "12#", wishes: ["ring"] }, L); assert.match(h, /cy_door/); assert.match(h, /cy_gone/); assert.doesNotMatch(h, /cy_note/); assert.doesNotMatch(mcaPlaceHtml({ text: "A" }, L), /cy_gone/);
});
test("only times when somebody is at the address are offered", () => {
  const x = { times: { hours: { "1": [[480, 720]] as const }, slot: 60, ahead: 7, lead: 0 }, day: 4, minute: 0 }; assert.equal(mwSlots(x).length >= 4, true);
  assert.deepEqual([...new Set(mwSlots({ ...x, there: { days: [1], from: 540, to: 660 } }).map((s) => s[1]))], [540, 600]); assert.equal(mwSlots({ ...x, there: { days: [2], from: 0, to: 1440 } }).length, 0);
});
