import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readAmount, readDate, readStatement, readXlsx, splitCsv } from "../src/statements.js";
const root = new URL("../../..", import.meta.url).pathname;
const V = JSON.parse(readFileSync(`${root}/contract/vectors/statements.v1.json`, "utf8"));
test("statement amounts, dates, CSV rows and every file format read the same as core/statements.py", () => {
    for (const [t, want] of Object.entries(V.amounts))
        assert.equal(readAmount(t), want, t);
    for (const c of V.dates)
        assert.equal(readDate(c.t, c.mf, c.y), c.expect, JSON.stringify(c));
    for (const c of V.csv)
        assert.deepEqual(splitCsv(c.text), c.expect);
    for (const c of V.files)
        assert.deepEqual(readStatement(c.text, c.mf, c.y), c.expect, c.text.slice(0, 40));
});
test("an Excel sheet is read with its own unzip: text, numbers and dates", async () => {
    // a minimal .xlsx made with stored (not deflated) entries: shared strings, one sheet, a date style
    const enc = new TextEncoder(), files = [
        ["xl/sharedStrings.xml", '<sst><si><t>Date</t></si><si><t>Amount</t></si><si><t>Deposit &amp; more</t></si></sst>'],
        ["xl/styles.xml", '<styleSheet><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>'],
        ["xl/worksheets/sheet1.xml", '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row><row r="2"><c r="A2" s="1"><v>46359</v></c><c r="B2"><v>15000</v></c></row></sheetData></worksheet>'],
    ];
    const parts = [], central = [];
    let off = 0;
    for (const [name, text] of files) {
        const n = enc.encode(name), d = enc.encode(text), h = new Uint8Array(30), v = new DataView(h.buffer);
        v.setUint32(0, 0x04034b50, true);
        v.setUint32(18, d.length, true);
        v.setUint32(22, d.length, true);
        v.setUint16(26, n.length, true);
        const c = new Uint8Array(46), cv = new DataView(c.buffer);
        cv.setUint32(0, 0x02014b50, true);
        cv.setUint32(20, d.length, true);
        cv.setUint32(24, d.length, true);
        cv.setUint16(28, n.length, true);
        cv.setUint32(42, off, true);
        parts.push(h, n, d);
        central.push(c, n);
        off += 30 + n.length + d.length;
    }
    const cd = central.reduce((s, x) => s + x.length, 0), e = new Uint8Array(22), ev = new DataView(e.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, cd, true);
    ev.setUint32(16, off, true);
    const all = [...parts, ...central, e], bytes = new Uint8Array(all.reduce((s, x) => s + x.length, 0));
    let p = 0;
    for (const x of all) {
        bytes.set(x, p);
        p += x.length;
    }
    assert.deepEqual(await readXlsx(bytes), [["Date", "Amount", "Deposit & more"], ["2026-12-03", "15000"]]);
});
