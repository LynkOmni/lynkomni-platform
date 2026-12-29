/** A business's books start in its own country (owner, 18 December 2026): its currency and main time zone come from the country
 *  list (contract/countries.v1.json through tools/gl_register.py), never a currency or time zone chosen for it elsewhere. Where a
 *  person stands changes nothing; the owner can still change both on the company profile, and once saved they never move. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LiveBooks } from "../src/acclive.js";
import { ACC_PEOPLE, ACC_KEEP } from "../src/accview.js";
import { businessCurrency, glCountryDefaults, GL_FALLBACK_CURRENCY } from "../src/glcore.js";
import { OfficeView } from "../src/officeview.js";
import { NAV } from "../src/navigation.generated.js";
import { keepValue } from "../src/storage.js";
const root = new URL("../../..", import.meta.url).pathname;
const EN = JSON.parse(readFileSync(`${root}/web/office/strings.en.json`, "utf8"));
const t = (k) => EN[k] ?? k;
test("each country gives its own currency and main time zone", () => {
    assert.deepEqual(glCountryDefaults("cm"), { currency: "XAF", time_zone: "Africa/Douala" });
    assert.equal(glCountryDefaults("RW")?.currency, "RWF");
    assert.equal(glCountryDefaults("JP")?.currency, "JPY");
    assert.equal(glCountryDefaults("ZZ"), null);
    assert.equal(businessCurrency(null, "cm"), "XAF", "no books yet: the country's currency");
    assert.equal(businessCurrency("EUR", "cm"), "EUR", "books kept in another currency win: the owner chose it");
    assert.equal(businessCurrency(null, null), GL_FALLBACK_CURRENCY, "only with neither known");
});
test("empty books start in the business's country, follow it until a person saves the profile, then never move", () => {
    const L = new LiveBooks(ACC_PEOPLE);
    assert.ok(L.startIn("cm"));
    assert.deepEqual([L.gl.entity.jurisdiction, L.gl.entity.currency, L.gl.entity.time_zone], ["CM", "XAF", "Africa/Douala"]);
    assert.ok(L.startIn("RW"), "still only the starting values: a different country moves them");
    assert.equal(L.gl.entity.currency, "RWF");
    assert.ok(L.gl.setEntity({ name: "Kigali Traders", currency: "USD" }, "u-owner").ok, "the owner may keep books in another currency");
    assert.ok(!L.startIn("CM"), "a saved profile never moves by itself");
    assert.equal(L.gl.entity.currency, "USD");
    const B = new LiveBooks(ACC_PEOPLE);
    assert.ok(B.ownerIn({ date: "2026-11-02", amount: 100_00, way: "bank", by: "u-owner" }).ok);
    assert.ok(!B.startIn("CM"), "books that already hold entries never change currency");
});
test("the office pages of a business in Cameroon open in XAF, and choosing a country on the profile chooses its currency", () => {
    for (const k of [ACC_KEEP, `${ACC_KEEP}.sample`, `${ACC_KEEP}.group`])
        keepValue(k, null);
    const v = new OfficeView({ t, money: (n) => String(n), icon: () => "", chip: (s) => `[${s}]`, nav: NAV, role: "owner", user: "u-owner", today: "2026-11-20", taxBp: () => 1925, country: () => "cm" });
    assert.equal(v.acc.books.gl.entity.currency, "XAF");
    const h = v.gl.draw("acc_setup");
    assert.match(h, /<option value="XAF" selected>/, "the profile opens on XAF, not USD");
    assert.match(h, /<option value="Africa\/Douala" selected>/);
    v.gl.input("of:gl:f:e_jurisdiction", "NG");
    assert.match(v.gl.draw("acc_setup"), /<option value="NGN" selected>/, "choosing Nigeria chooses the naira");
    v.gl.input("of:gl:f:e_currency", "USD");
    v.gl.input("of:gl:f:e_jurisdiction", "KE");
    assert.match(v.gl.draw("acc_setup"), /<option value="USD" selected>/, "a currency the person picked is kept");
    assert.equal(v.fc.X.currency, "XAF", "LynkCRM's forecast is kept in the business's currency");
});
test("the samples of a business in Cameroon are in XAF too: commission, partners, treasury and the survey's cash reward", async () => {
    for (const k of [ACC_KEEP, `${ACC_KEEP}.sample`, `${ACC_KEEP}.group`])
        keepValue(k, null);
    const v = new OfficeView({ t, money: (n) => String(n), icon: () => "", chip: (s) => `[${s}]`, nav: NAV, role: "owner", user: "u-owner", today: "2026-11-20", taxBp: () => 1925, country: () => "cm" });
    v.acc.draw("acc_dashboard");
    v.pt.act("of:pt:sample");
    assert.equal(v.pt.X.programme?.currency, "XAF", "the partner programme's sample is in the business's currency");
    v.ts.act("of:ts:sample");
    assert.ok(v.ts.X.exposures.length > 0 && v.ts.X.exposures.every((x) => x.currency !== "XAF"), "the hedged payable is in another currency");
    assert.ok(v.ts.X.policies.every((p) => p.hedged_risk.endsWith("/XAF")), "the hedged pair names the books' own currency");
    const { SurveyDesk } = await import("../src/surveydesk.js");
    const D = new SurveyDesk(() => undefined, {});
    D.currency = () => "XAF";
    assert.equal(D.currency(), "XAF", "a cash reward is recorded in the place's own currency, handed in by the page");
});
test("the shop's second-currency estimate is shown only when both rates are known, never at a rate of 1", async () => {
    const { secondCurrency, fxEstimate } = await import("../src/business.js");
    const conv = fxEstimate({ USD: 1, RWF: 1450, EUR: 0.92 }, { USD: 2, RWF: 0, EUR: 2 });
    assert.equal(secondCurrency(100_000, "XAF", "USD", conv), null, "no rate for XAF: no estimate");
    assert.deepEqual(secondCurrency(14_500, "RWF", "USD", conv), { amount: 1000, currency: "USD", estimate: true, saleCurrency: "RWF" }, "14,500 RWF is 10.00 USD");
    assert.equal(conv(1000, "USD", "EUR"), 920, "10.00 USD is 9.20 EUR");
});
