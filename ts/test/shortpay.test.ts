// Short pay addresses: the TypeScript port agrees with core/short_pay.py on every case, and a printed address makes a small QR code.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { qrMatrix } from "../src/qr.js";
import { readShort, shortAddress, shortPrinted } from "../src/shortpay.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/short-pay.v1.json", import.meta.url), "utf8")) as { printed: { id: string; address: string; printed: string }[]; reads: { text: string; expect: unknown }[] };
test("short addresses agree with the reference", () => {
  for (const p of V.printed) { assert.equal(shortAddress(p.id), p.address); assert.equal(shortPrinted(p.id), p.printed); assert.equal(qrMatrix(p.printed)!.version, 3); }
  for (const r of V.reads) assert.deepEqual(readShort(r.text), r.expect, r.text);
});
test("a number without a short address, or with a wrong check digit, is never printed", () => {
  assert.equal(shortAddress("LOORD-2026-1226-0002"), null); assert.equal(shortPrinted("LOINV-2026-1226-0011"), null); assert.equal(readShort(null), null);
});
