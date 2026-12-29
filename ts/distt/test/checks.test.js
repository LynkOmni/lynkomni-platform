import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkOutcome, checkResult, checkActsAlone, checkBilled, checksOf, checkKind } from "../src/checks.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/checks.v1.json", import.meta.url), "utf8"));
test("LynkCheck's engine agrees with the Python reference on every built kind and outcome", () => {
    assert.ok(V.cases.length >= 25);
    for (const c of V.cases)
        assert.deepEqual(checkOutcome(c.kind, c.native), c.expect, `${c.kind} ${c.native}`);
    for (const [service, kinds] of Object.entries(V.by_service))
        assert.deepEqual(checksOf(service), kinds, service);
});
test("Please check never acts by itself, and a check inside another service's plan is never billed twice", () => {
    assert.equal(checkActsAlone("please_check"), false);
    assert.equal(checkActsAlone("waiting"), false);
    assert.equal(checkActsAlone("passed"), true);
    assert.equal(checkResult("survey.answer", "please_check"), "please_check");
    assert.equal(checkOutcome("attend.was_this_you", "not_me").person_decides, true);
    for (const c of V.cases)
        assert.equal(checkBilled(c.kind), checkKind(c.kind).service === "lynkcheck" && checkKind(c.kind).billed !== "always_free", c.kind); // only LynkCheck's own kinds count against its plan
});
test("a service never checks outside the register", () => {
    assert.throws(() => checkKind("made.up"), /add it to catalog\/checks.v1.json first/);
    assert.throws(() => checkResult("queue.ticket", "maybe"), /unknown outcome/);
});
