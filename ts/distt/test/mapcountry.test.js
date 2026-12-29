/** Country facts on the map (MAP): figures read by hand from the sources named in catalog/map-countries.v1.json. */
import test from "node:test";
import assert from "node:assert/strict";
import { mcFacts, mcHoliday, mcPlugs } from "../src/mapcountry.js";
const at = (s) => Date.parse(s) / 1000;
test("plugs, power, weekend and names", () => {
    const ke = mcFacts("KE");
    assert.deepEqual(ke.power, { plugs: ["G"], volts: 240, hertz: [50] });
    assert.deepEqual(ke.weekend, [6, 7]);
    assert.deepEqual(ke.shared, ["matatu"]);
    assert.deepEqual(mcFacts("IR").weekend, [5]);
    assert.deepEqual(mcFacts("AF").weekend, [4, 5]);
    assert.deepEqual(mcFacts("UG").weekend, [7]);
    assert.deepEqual(mcFacts("SA").weekend, [5, 6]);
    assert.deepEqual(mcFacts("JP").power.hertz, [50, 60]);
    assert.equal(mcFacts("ET").calendar, "ethiopic");
    assert.equal(mcFacts("TH").calendar, "buddhist");
    assert.equal(mcFacts("FR").calendar, null);
    assert.equal(mcFacts("ZZ"), null);
});
test("the next holiday is by the clock of the place", () => {
    const n = mcHoliday("KE", at("2026-12-24T06:00:00Z"), "Africa/Nairobi");
    assert.equal(n.day.toISOString().slice(0, 10), "2026-12-25");
    assert.equal(n.days, 1);
    assert.equal(mcHoliday("KE", at("2026-12-24T21:30:00Z"), "Africa/Nairobi").days, 0); // already Christmas Day in Nairobi
    assert.equal(mcHoliday("KE", at("2026-03-19T12:00:00Z"), "Africa/Nairobi").estimated, true); // Eid is an estimate
    assert.equal(mcHoliday("KE", at("2040-01-01T12:00:00Z"), "Africa/Nairobi"), null);
});
test("another plug is said only when it matters and is known", () => {
    assert.deepEqual(mcPlugs("RW", "KE"), null); // both use G
    assert.deepEqual(mcPlugs("CM", "KE").plugs, ["G"]);
    assert.deepEqual(mcPlugs("CM", "US").volts, 120);
    assert.equal(mcPlugs("KE", "KE"), null);
    assert.equal(mcPlugs("KE", "EH"), null);
});
