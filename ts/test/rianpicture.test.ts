import { test } from "node:test"; import assert from "node:assert/strict";
import { rxGrey, rxIs, rxRead, rxSample, rxSize } from "../src/rianpicture.js"; import { rpText, rpToCheck } from "../src/rianphoto.js";
test("a photo is known by its bytes, made grey in whole numbers and never larger than the reader needs", () => {
  assert.ok(rxIs(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))); assert.ok(!rxIs(new Uint8Array([0x25, 0x50, 0x44, 0x46])));
  assert.deepEqual(rxSize(3200, 2400), [1600, 1200]); assert.deepEqual(rxSize(800, 600), [800, 600]); assert.deepEqual([...rxGrey([255, 255, 255, 255, 0, 0, 0, 255, 0, 0, 0, 0])], [255, 0, 255]);
});
test("without a computer that reads nothing is read and nothing guessed; the sample asks only for the figure in doubt", async () => {
  assert.deepEqual(await rxRead(new Uint8Array([0xff, 0xd8, 0xff]), null), { ok: false, why: "none" });
  const f = rxSample().file; assert.ok(f.ok && f.photo); const ask = rpToCheck(f.photo); assert.deepEqual(ask.map(([r, i]) => f.photo![r]![i]!.text), ["1047"]); assert.match(rpText(f.photo, {}), /No \[\?\]/); assert.match(rpText(f.photo, { "1.1": "1047" }), /No 1047\nPaper 20 650 13,000/);
});
