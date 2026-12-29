/** Sample rates fit the books' own currency (owner 2026-12-18, v0.209.4): the treasury forward, the cash sample's euro
 *  receipt and LynkInv's foreign customer take their rate only from the one placeholder table, worked exactly; where either
 *  currency has no rate there, the sample leaves that part out and never uses a guessed rate such as 1.10 or 1.08. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sampleOther, sampleQuote } from "../src/samplefx.js";
import { ACC_KEEP } from "../src/accview.js";
import { OfficeView } from "../src/officeview.js";
import { NAV } from "../src/navigation.generated.js";
import { keepValue } from "../src/storage.js";
const root = new URL("../../..", import.meta.url).pathname;
const EN = JSON.parse(readFileSync(`${root}/web/office/strings.en.json`, "utf8"));
const t = (k) => EN[k] ?? k;
test("a sample quote is worked exactly from the placeholder table, and is null when a currency has no rate", () => {
    // USD per EUR = 1 / 0.92 = 1.086956... → 10 870 over 10 000 (rounded once, half up).
    assert.equal(sampleQuote("EUR", "USD"), 10870);
    // RWF per EUR = 1450 / 0.92 = 1576.0869... → 15 760 870 over 10 000.
    assert.equal(sampleQuote("EUR", "RWF"), 15760870);
    // EUR per USD = 0.92 → 9 200.
    assert.equal(sampleQuote("USD", "EUR"), 9200);
    assert.equal(sampleQuote("EUR", "XAF"), null, "no placeholder rate for XAF: never guessed");
    assert.equal(sampleQuote("GBP", "USD"), null);
    assert.equal(sampleOther("EUR"), "USD");
    assert.equal(sampleOther("RWF"), "EUR");
});
function office(country) {
    for (const k of [ACC_KEEP, `${ACC_KEEP}.sample`, `${ACC_KEEP}.group`])
        keepValue(k, null);
    const v = new OfficeView({ t, money: (n) => String(n), icon: () => "", chip: (s) => `[${s}]`, nav: NAV, role: "owner", user: "u-owner", today: "2026-11-20", taxBp: () => 1925, country: () => country });
    v.acc.draw("acc_dashboard");
    return v;
}
test("in books kept in francs of Rwanda the forward is quoted in francs per euro, not at 1.10", () => {
    const v = office("RW");
    v.ts.act("of:ts:sample");
    const f = v.ts.X.forwards[0];
    assert.ok(f, "a known pair: the hedge is in the sample");
    assert.deepEqual([f.buy, f.rate.num, f.rate.den], ["EUR", 15760870, 10000]);
    assert.equal(f.marks.at(-1)?.rate.num, Math.round(15760870 * 112 / 110), "the mark moves the same quote by 112/110");
    assert.match(v.ts.draw("acc_hedging"), /1576\.0870/, "the rate hint is the sample quote in the books' own terms");
});
test("in books kept in XAF there is no sample forward and no guessed rate; the loan and the bond are still there", () => {
    const v = office("CM");
    v.ts.act("of:ts:sample");
    assert.equal(v.ts.X.forwards.length, 0, "no placeholder rate for XAF: no forward at a made-up rate");
    assert.ok(v.ts.X.borrowings.length > 0 && v.ts.X.investments.length > 0);
    assert.doesNotMatch(v.ts.draw("acc_hedging"), /1\.1000|1\.1200/);
});
test("LynkInv's second sample customer buys in euros only at a known rate, else in the books' own currency", () => {
    const rw = office("RW");
    rw.inv.loadSample();
    const eur = rw.inv.L.invoices.find((i) => i.currency === "EUR");
    assert.equal(eur?.rate?.num, 15760870);
    const cm = office("CM");
    cm.inv.loadSample();
    assert.ok(cm.inv.L.invoices.every((i) => i.currency === "XAF" && !i.rate), "XAF books: every sample invoice in XAF, no rate");
});
