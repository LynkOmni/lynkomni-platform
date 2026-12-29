/** LynkCheck's three checks for LynkSchool, on real days at school. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveSchool } from "../src/schoollive.js";
import { LiveSchoolCare } from "../src/schoolcare.js";
import { skFetchCheck, skMealCheck, skRollCheck } from "../src/schoolchecks.js";
const make = () => {
    const s = new LiveSchool([["head", "head"], ["off", "office"], ["nur", "nurse"], ["ta", "teacher"]].map(([id, role]) => ({ id: id, name: id, role: role })), () => "2026-09-07", () => 1000);
    s.addTerm("head", "Term 1", "2026-09-07", "2026-12-18");
    const cls = s.addClass("off", "P1", "ta", [{ subject: "Reading", teacher: "ta" }]).id;
    const ana = s.enrol("off", { name: "Ana", adult: false, cls }).id;
    s.addGuardian("off", ana, "mum", "Ana", "Mother");
    return { s, ana, k: new LiveSchoolCare(s) };
};
test("the gate hears yes or no and never why", () => {
    const { s, k, ana } = make();
    s.addGuardian("off", ana, "dad", "home2", "Father");
    assert.equal(skFetchCheck(k, ana, "dad").result, "passed");
    assert.equal(skFetchCheck(k, ana, "uncle").result, "not_passed");
    const g = s.guardians.find((x) => x.person === "dad");
    g.limit = "no_contact";
    assert.deepEqual(skFetchCheck(k, ana, "dad"), skFetchCheck(k, ana, "uncle"));
    k.name("mum", ana, "aunt");
    assert.equal(skFetchCheck(k, ana, " aunt ").result, "passed");
});
test("someone nobody saw is never taken as safe", () => {
    const { k } = make();
    assert.ok(k.staffIn("ta", true).ok);
    const v = k.visitIn("off", "Plumber", "head").id;
    const r = k.startRoll("head").id;
    assert.deepEqual([skRollCheck(k, r).result, skRollCheck(k, r).left], ["waiting", 2]);
    k.found(r, "off", "ta");
    k.endRoll(r, "head", "The fire service is looking");
    assert.deepEqual([skRollCheck(k, r).result, skRollCheck(k, r).left], ["please_check", 1]);
    k.visitOut("off", v);
    const q = k.startRoll("head").id;
    k.found(q, "off", "ta");
    assert.equal(skRollCheck(k, q).result, "passed");
    assert.equal(skRollCheck(k, "e99"), null);
});
test("a meal with something a learner must not eat never passes", () => {
    const { k, ana } = make();
    k.agree("mum", ana, "health");
    k.addNote("nur", { learner: ana, kind: "allergy", what: "Allergy", act: "No nuts", foods: ["Peanut"] });
    assert.equal(skMealCheck(k, ana, "lunch", ["Rice", "peanut "]).result, "not_passed");
    assert.equal(skMealCheck(k, ana, "lunch", ["Rice"]).result, "passed");
});
