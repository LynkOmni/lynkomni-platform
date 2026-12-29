import test from "node:test";
import assert from "node:assert/strict";
import { RealHere } from "../src/realhere.js";
const L = { t: (k) => k, esc: (s) => s, icon: () => "", scanner: true };
test("a real address passes, a look-alike does not, and neither is a link on the screen", () => {
    const r = new RealHere();
    r.look("https://lynkomni.com/pricing");
    assert.equal(r.found[0].result, "passed");
    r.look("Pay here: https://lynkomn1.com/pay");
    assert.equal(r.found[0].result, "not_passed");
    const h = r.html(L);
    assert.match(h, /rh_link_look_alike/);
    assert.ok(!h.includes("<a ") && !h.includes("href"));
});
test("nothing to check says so with its fix and keeps what was typed; clearing keeps nothing", () => {
    const r = new RealHere();
    r.look("   ");
    assert.equal(r.found, null);
    r.input("rh:n", "Hello there");
    assert.ok(r.act("rh:go"));
    assert.deepEqual([r.found, r.typed], [[], "Hello there"]);
    assert.match(r.html(L), /rh_none_how/);
    r.clear();
    assert.deepEqual([r.found, r.typed], [null, ""]);
});
