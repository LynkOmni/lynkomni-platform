/** The organisation's side of LynkMap (MAP): the figures here are worked by hand. */
import test from "node:test";
import assert from "node:assert/strict";
import { mtAmount, mtOutline } from "../src/mapteam.js";
import { mtHeat } from "../src/maptools.js";
import { LiveMap } from "../src/maplive.js";
test("a typed price becomes whole smallest units, and is never guessed", () => {
    assert.equal(mtAmount("500", "KES"), 50_000);
    assert.equal(mtAmount("2.5", "USD"), 250);
    assert.equal(mtAmount("2,75", "EUR"), 275);
    assert.equal(mtAmount("1500", "RWF"), 1_500);
    assert.equal(mtAmount("٥٠٠", "KES"), null);
    assert.equal(mtAmount("2.5", "RWF"), null);
    assert.equal(mtAmount("2.505", "USD"), null);
    assert.equal(mtAmount("-5", "USD"), null);
    assert.equal(mtAmount("1,500", "USD"), null);
    assert.equal(mtAmount("5", ""), null);
});
test("every customer is counted once, south of the Equator too", () => {
    const h = mtHeat([[-1, 1], [-3_999, 3_999], [1, 1], [-4_001, 1]]);
    assert.deepEqual(h.map((x) => x.n).sort(), [1, 1, 2]);
    assert.equal(h.find((x) => x.n === 2).pts[0][0], -4_000);
});
test("the outline keeps the farthest crossing in each direction", () => {
    const o = mtOutline([0, 0], [[1_000, 0], [2_000, 0], [0, 3_000], [-1_000, 0]]);
    assert.deepEqual(o, [[2_000, 0], [0, 3_000], [-1_000, 0]]);
});
test("an area is removed only by an owner or manager, and the change is kept", () => {
    const m = new LiveMap([{ id: "o", role: "owner" }, { id: "s", role: "staff" }], "plus", () => 100, { digest: (s) => s, code: () => "c" });
    const box = [[0, 0], [0, 10_000], [10_000, 10_000], [10_000, 0]], r = m.addArea({ name: "A", kind: "delivery", points: box, price: { minor: 500, currency: "RWF" }, by: "o" });
    assert.ok(r.ok);
    assert.equal(m.deliverTo([5_000, 5_000], "RWF").ok, true);
    assert.equal(m.removeArea(m.areas[0].id, "s").ok, false);
    assert.equal(m.removeArea(m.areas[0].id, "o").ok, true);
    assert.equal(m.deliverTo([5_000, 5_000], "RWF").ok, false);
    assert.equal(m.log.at(-1).did, "area_removed");
});
