import { test } from "node:test";
import assert from "node:assert/strict";
import { loan, margin, plainDigits, readHundredths, BUTTON_WORDS_MAX, buttonCode, offerAddress } from "../src/freetools.js";
import { luhnOk } from "../src/idformat.js";
test("numbers are read the way people write them, in any script", () => {
    for (const [x, v] of [["1,234.50", 123450], ["1.234,50", 123450], ["1 234,5", 123450], ["1,234", 123400], ["1.234", 123400], ["12.5", 1250], ["0", 0], ["١٢٣٤٫٥", 123450], ["१२३", 12300], ["", null], ["abc", null], ["12.", null], ["-5", null]])
        assert.equal(readHundredths(x), v, x);
    assert.equal(plainDigits("๑๒๓ 0 9"), "123 0 9");
});
test("margin and markup: cost 80, price 100 leaves 20, 20% of the price and 25% of the cost", () => {
    assert.deepEqual(margin(8000, 10000), { profit: 2000, margin_bp: 2000, markup_bp: 2500 });
    assert.deepEqual(margin(12000, 10000), { profit: -2000, margin_bp: -2000, markup_bp: -1667 }); // a loss: 20 / 120 = 16.67%
    assert.deepEqual(margin(0, 5000), { profit: 5000, margin_bp: 10000, markup_bp: null });
    assert.equal(margin(100, 0), null);
});
test("a loan of 1,200.00 with no interest over 12 months is 100.00 a month", () => {
    assert.deepEqual(loan(120000, 0, 12), { payment: 10000, last: 10000, interest: 0, total: 120000 });
});
test("a loan of 1,000.00 at 12% a year over 2 months, worked by hand", () => {
    // 1% a month: payment = 1000 x 0.01 x 1.0201 / 0.0201 = 507.51. Month 1: interest 10.00, left 502.49. Month 2: interest 5.02, last payment 507.51.
    assert.deepEqual(loan(100000, 1200, 2), { payment: 50751, last: 50751, interest: 1502, total: 101502 });
});
test("the payments always add up to the total and limits are kept", () => {
    for (const [a, r, n] of [[1000000, 1200, 12], [2500000, 975, 60], [99999, 2400, 480]]) {
        const x = loan(a, r, n);
        assert.equal(x.payment * (n - 1) + x.last, x.total);
    }
    assert.equal(loan(1000000, 1200, 12).payment, 88849); // the standard table's 8.8849% a month
    assert.equal(loan(100, 100, 481), null);
    assert.equal(loan(0, 100, 12), null);
});
test("a button for a business's own website is a plain link, with every character made safe", () => {
    const code = buttonCode("https://shop.lynkomni.com/amani/chat", 'Buy "now" <b>&');
    assert.ok(code.includes(">Buy &quot;now&quot; &lt;b&gt;&amp;</a>") && !/<script|onclick|cookie|#[0-9a-f]{6}/i.test(code), code);
    assert.equal(BUTTON_WORDS_MAX, 40);
});
test("only the address of an offer in a shop becomes a Buy button", () => {
    const shop = "https://shop.lynkomni.com", good = `${shop}/amani/products/LOLST-1234-5678-9015`;
    for (const typed of [good, "shop.lynkomni.com/Amani/products/lolst-1234-5678-9015/", ` ${good}?from=x `])
        assert.equal(offerAddress(shop, typed, luhnOk), good, typed);
    for (const typed of ["", shop, `${shop}/amani`, `${shop}/amani/products/LOLST-1234-5678-9010`, "https://shop.lynkomni.com.evil.example/amani/products/LOLST-1234-5678-9015", "https://evil.example/amani/products/LOLST-1234-5678-9015", "javascript:alert(1)"])
        assert.equal(offerAddress(shop, typed, luhnOk), null, typed);
});
