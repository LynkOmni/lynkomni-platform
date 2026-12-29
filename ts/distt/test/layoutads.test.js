import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { laByDay, laClicks, laMayShow, laOffers, laScreens } from "../src/layoutads.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/layout-ads.v1.json", import.meta.url), "utf8"));
test("ads, offers and plans are the same in both languages", () => {
    for (const [[e, k, answers, step, tier, hosting, category, allowed, lite, country_on], out] of V.show)
        assert.equal(laMayShow(e, k, { answers, step, tier, hosting, category, allowed, lite, country_on }), out);
    for (const [a, out] of V.screens)
        assert.deepEqual(laScreens(a[0], a[1], a[2]), out);
    for (const [a, out] of V.clicks)
        assert.deepEqual(laClicks(a[0], a[1]), out);
    for (const [a, out] of V.offers)
        assert.deepEqual(laOffers(a[0], a[1], a[2]), out);
    for (const [a, out] of V.days)
        assert.deepEqual(laByDay(a[0], a[1]), out);
});
