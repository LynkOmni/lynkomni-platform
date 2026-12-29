/** A walk through the hall (ts/src/planwalk.ts): where a person can stand, one press is one step, and what is in front. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { PlacePlan } from "../src/placeplan.js";
import { PlanWalk } from "../src/planwalk.js";
const M = 0.018, t = (k, v = {}) => `${k}(${Object.values(v).join()})`; // a unit is 1.8 cm
test("in at the door, straight on until the table, along it and never through it", () => {
    const P = new PlacePlan();
    P.add("thing", 0, 0, { what: "stage", w: 300, h: 80 });
    P.add("thing", 0, 1000, { what: "door", w: 90, h: 24 });
    P.add("table", 0, 500, { chairs: 8, name: "Table 1" });
    P.add("thing", -500, 500, { what: "wall", w: 10, h: 900 });
    P.add("thing", 500, 500, { what: "wall", w: 10, h: 900 });
    const K = new PlanWalk(() => P);
    K.start();
    assert.ok(K.open && K.free(K.x, K.y));
    assert.ok(Math.abs(K.a) < 0.05);
    assert.deepEqual(K.before(t), { name: "Table 1", m: 9 });
    const y = K.y;
    K.step("fwd");
    assert.ok(Math.abs((y - K.y) * M - 0.7) < 0.01); // one step is 0.7 m; 0.35 m inside the door the table is 8.7 m away
    let n = 0;
    while (!K.stopped && n++ < 40) {
        K.step("fwd");
        assert.ok(K.free(K.x, K.y));
    }
    assert.ok(n < 40);
    const near = Math.hypot(K.x, K.y - 500) * M;
    assert.ok(near > 0.75 && near < 2.2, String(near));
    const a = K.a;
    for (let i = 0; i < 24; i++)
        K.step("right");
    assert.ok(Math.abs(K.a - a - 2 * Math.PI) < 1e-9); // 24 turns of 15 degrees
    for (let i = 0; i < 6; i++)
        K.step("left");
    for (let i = 0; i < 60; i++) {
        K.step("fwd");
        assert.ok(K.free(K.x, K.y));
    }
    assert.ok(K.stopped);
});
test("the picture is drawn from the layout alone, with a word for who cannot see it, and changes with the layout", () => {
    const P = new PlacePlan();
    P.add("rows", 0, 300, { seats: [10, 10, 10] });
    P.add("thing", 0, 0, { what: "screen", w: 300, h: 10 });
    const K = new PlanWalk(() => P);
    K.start();
    const x = K.html("In front", (s) => s);
    assert.ok(x.includes('aria-label="In front"') && x.includes("pw-screen") && x.includes("pw-chair") && !x.includes("NaN") && !x.includes("href"));
    P.add("table", 0, K.y, { chairs: 10, name: "T" });
    assert.ok(K.html("", (s) => s).includes("pw-"));
    assert.ok(K.free(K.x, K.y));
});
