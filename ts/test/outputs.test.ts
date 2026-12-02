import { test } from "node:test";
import assert from "node:assert/strict";
import { crc32, fileName, toCsv, toDocx, toPrintHtml, toXlsx, zip } from "../src/outputs.js";
import type { OutDoc } from "../src/outputs.js";

const DOC: OutDoc = { title: "Profit and loss", about: ["Sample business", "From 2026-01-01 to 2026-12-31"], lang: "ar", dir: "rtl", file: "Profit and loss 2026",
  sections: [{ heading: "الأرباح", table: { head: ["Line", "Amount"], rows: [["Sales", { text: "$5,000.00", minor: 500000, decimals: 2 }], ["=1+1", { text: "-$0.05", minor: -5, decimals: 2 }]], num: [1] } }, { heading: "Note", lines: ["Made from the books"] }] };

test("zip parts are found again with their checks", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xCBF43926);
  const z = zip([["a.txt", "héllo"]]), v = new DataView(z.buffer);
  assert.equal(v.getUint32(0, true), 0x04034b50);
  assert.equal(v.getUint32(z.length - 22, true), 0x06054b50);
});

test("Word, Excel, CSV and print are built from the same document", () => {
  const docx = new TextDecoder().decode(toDocx(DOC));
  assert.ok(docx.includes("word/document.xml") && docx.includes("<w:bidi/>") && docx.includes("الأرباح"));
  const xlsx = new TextDecoder().decode(toXlsx(DOC));
  assert.ok(xlsx.includes("<v>5000.00</v>") && xlsx.includes("<v>-0.05</v>") && xlsx.includes('rightToLeft="1"'));
  const csv = toCsv(DOC);
  assert.ok(csv.startsWith("﻿") && csv.includes("'=1+1") && csv.includes(",-$0.05"));   // a cell that could run as a formula is quoted
  const html = toPrintHtml(DOC);
  assert.ok(html.includes('dir="rtl"') && html.includes("<thead>") && !html.includes("<script"));
  assert.equal(fileName("Profit and loss 2026", "pdf"), "Profit-and-loss-2026.pdf");
});
