// Short pay addresses: the TypeScript port agrees with core/short_pay.py on every case, and a printed address makes a small QR code.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { toCsv, toPrintHtml } from "../src/outputs.js";
import type { OutDoc } from "../src/outputs.js";
import { qrMatrix, qrSvg } from "../src/qr.js";
import { readShort, shortAddress, shortPrinted } from "../src/shortpay.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/short-pay.v1.json", import.meta.url), "utf8")) as { printed: { id: string; address: string; printed: string }[]; reads: { text: string; expect: unknown }[] };
test("short addresses agree with the reference", () => {
  for (const p of V.printed) { assert.equal(shortAddress(p.id), p.address); assert.equal(shortPrinted(p.id), p.printed); assert.equal(qrMatrix(p.printed)!.version, 3); }
  for (const r of V.reads) assert.deepEqual(readShort(r.text), r.expect, r.text);
});
test("a number without a short address, or with a wrong check digit, is never printed", () => {
  assert.equal(shortAddress("LOORD-2026-1226-0002"), null); assert.equal(shortPrinted("LOINV-2026-1226-0011"), null); assert.equal(readShort(null), null);
});
test("a printed invoice carries its square code once, and other files carry the address as words", () => {
  const code = { svg: qrSvg(V.printed[1]!.printed, "Scan", (s) => s), label: "Scan", address: V.printed[1]!.address.replace("https://", "") };
  const doc: OutDoc = { title: "Invoice A-1", about: ["Made today", `Scan: ${code.address}`], sections: [], lang: "en", dir: "ltr", file: "a", code }, html = toPrintHtml(doc);
  assert.equal(html.split(code.address).length - 1, 1); assert.ok(html.includes("<svg") && html.includes(".qr-bg { fill: white; }"));
  assert.ok(toCsv(doc).includes(code.address)); assert.ok(!toPrintHtml({ ...doc, about: ["x"], code: undefined } as unknown as OutDoc).includes("class=\"code\""));
});
