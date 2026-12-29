import { test } from "node:test";
import assert from "node:assert/strict";
import { readHundredths, readUnits } from "../src/freetools.js";
import { TPL, TemplateDesk, tplPlaces, tplSums, tplTime } from "../src/doctemplates.js";
import { toCsv } from "../src/outputs.js";
const t = (k, v) => (v ? `${k}:${Object.values(v).join(",")}` : k);
const look = { lang: "en", dir: "ltr", currency: "RWF", fmt: (n, p) => (p ? (n / 10 ** p).toFixed(p) : String(n)) };
test("numbers are read with the decimals of the currency", () => {
    assert.equal(readHundredths("1.234,50"), 123450);
    assert.equal(readUnits("1,500", 0), 1500);
    assert.equal(readUnits("12.50", 0), null); // no cents where the currency has none
    assert.equal(readUnits("1.234", 3), 1234);
    assert.equal(readUnits("1.234", 2), 123400); // three decimals only where the currency has three
    assert.equal(readUnits("1,234.5", 3), 1234500);
    assert.equal(readUnits("٢٥", 2), 2500);
    assert.equal(tplPlaces("RWF"), 0);
    assert.equal(tplPlaces("KWD"), 3);
    assert.equal(tplPlaces("USD"), 2);
    assert.equal(tplPlaces("rw"), null);
});
test("an invoice adds up: each line rounded once, the tax once on the total", () => {
    // 3 x 19.99 = 59.97; 1.5 x 7.25 = 10.875, so 10.88; before tax 70.85; 18% = 12.753, so 12.75; total 83.60
    const s = tplSums("money", [{ item: "a", qty: "3", price: "19.99" }, { item: "b", qty: "1.5", price: "7.25" }], 2, 1800);
    assert.deepEqual([s.amounts, s.net, s.tax, s.total, s.bad], [[5997, 1088], 7085, 1275, 8360, [null, null]]);
    assert.deepEqual(tplSums("money", [{ item: "", qty: "1", price: "5" }, { item: "x", qty: "0", price: "5" }], 2, 0).bad, ["ws_tp_bad_row", "ws_tp_bad_row"]);
});
test("a timesheet counts whole minutes, past midnight too, and a payslip takes off", () => {
    assert.equal(tplTime("8.30"), 510);
    assert.equal(tplTime("24:00"), null);
    // 08:30 to 17:00 is 510 minutes less 60 = 450; 22:00 to 06:00 is 480 less 30 = 450; together 900 = 15:00
    const s = tplSums("time", [{ item: "Mon", start: "08:30", end: "17:00", pause: "60" }, { item: "Tue", start: "22:00", end: "06:00", pause: "30" }], 2, 0);
    assert.deepEqual([s.amounts, s.net], [[450, 450], 900]);
    assert.equal(tplSums("time", [{ item: "Mon", start: "08:00", end: "09:00", pause: "60" }], 2, 0).bad[0], "ws_tp_bad_time");
    const p = tplSums("pay", [{ item: "Salary", plus: "500,000", minus: "" }, { item: "Tax", plus: "", minus: "60,000" }], 0, 0);
    assert.deepEqual([p.plus, p.minus, p.net], [500000, 60000, 440000]);
});
test("every template makes its document, says what is missing, and a cell never runs as a formula", () => {
    for (const kind of Object.keys(TPL)) {
        const D = new TemplateDesk();
        D.make(kind, t, kind, look);
        assert.ok(!D.doc);
        assert.equal(D.bad?.empty, true);
        D.v["from"] = "Grace\nMain Street";
        D.v["number"] = "7";
        D.v["period"] = "2026-12";
        const row = TPL[kind].shape === "time" ? { item: "Mon", start: "08:00", end: "16:00", pause: "" } : TPL[kind].shape === "pay" ? { item: "Pay", plus: "900", minus: "" } : { item: "=1+1", qty: "2", price: "50" };
        D.grid(kind).rows = [row];
        D.make(kind, t, kind, look);
        assert.ok(D.doc, kind);
        const doc = D.doc;
        assert.equal(doc.about[1], "Main Street");
        assert.ok(!/(^|,)=1/m.test(toCsv(doc)));
        D.press(kind, `${kind}:add`);
        assert.equal(D.doc, null);
    }
    const D = new TemplateDesk();
    D.v["currency"] = "money";
    D.v["tax"] = "200";
    D.grid("invoice").rows = [{ item: "a", qty: "1", price: "5" }];
    D.make("invoice", t, "Invoice", look);
    assert.deepEqual(D.bad?.fields, { currency: "ws_tp_bad_currency", tax: "ws_tl_bad_how" });
});
