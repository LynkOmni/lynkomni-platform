/** What a school's menu shows for each kind of school, counted by hand from the register, and that nothing is ever lost. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { OFFICE_PAGES } from "../src/officepages.js";
import { SCHOOL } from "../src/school.generated.js";
import { LiveSchool } from "../src/schoollive.js";
import { LiveSchoolNeeds, sneNeeds } from "../src/schoolneeds.js";
import { SCHOOL_KIND } from "../src/schoolkinds.js";
const make = () => new LiveSchoolNeeds(new LiveSchool([{ id: "head", name: "H", role: "head" }, { id: "off", name: "O", role: "office" }], () => "2026-09-18", () => 1));
const pages = OFFICE_PAGES.lynkschool.map((p) => p.id);
test("every page is always there or needed by some kind, and every kind has its word", () => {
    assert.deepEqual([...SCHOOL.menu.always, ...Object.keys(SCHOOL.menu.needed_by)].sort(), [...pages].sort());
    assert.deepEqual(Object.values(SCHOOL.kinds).flat().sort(), Object.keys(SCHOOL_KIND).sort());
});
test("a nursery, a primary school and a driving school each see what they need", () => {
    const n = (...k) => pages.filter((p) => sneNeeds(p, k)).length;
    assert.equal(n(), 30, "no kind chosen: every page");
    assert.equal(n("nursery"), 17, "11 always, and plans, small children, better, bus, meals and reports");
    assert.equal(n("driving"), 18, "11 always, and marks, times, exams, bank, student cards, skills and courses");
    assert.equal(n("primary"), 25, "all 30 but small children, the boarding house, skills, courses and after school");
    assert.ok(!sneNeeds("sch_house", ["primary"]) && sneNeeds("sch_house", ["primary", "boarding"]), "two kinds together see what either needs");
    for (const k of Object.keys(SCHOOL_KIND))
        for (const p of ["sch_health", "sch_gate", "sch_register", "sch_records"])
            assert.ok(sneNeeds(p, [k]), `${k}: ${p}`);
});
test("only the owner or a head changes the menu, by hand too, and what is always there stays", () => {
    const N = make();
    assert.equal(N.addKind("off", "primary").why, "not_allowed");
    assert.equal(N.addKind("head", "castle").why, "kind");
    assert.ok(N.addKind("head", "nursery").ok);
    assert.ok(N.addKind("head", "nursery").ok);
    assert.deepEqual(N.kinds, ["nursery"]);
    assert.ok(!N.shows("sch_exams"));
    assert.equal(N.outside().length, 13);
    assert.equal(N.put("off", "sch_exams", true).why, "not_allowed");
    assert.ok(N.put("head", "sch_exams", true).ok);
    assert.ok(N.shows("sch_exams"));
    N.put("head", "sch_exams", false);
    assert.deepEqual(N.hand, {}, "back to what the kind says");
    N.put("head", "sch_bus", false);
    assert.ok(!N.shows("sch_bus"), "a nursery without a bus");
    assert.equal(N.put("head", "sch_health", false).why, "state");
    assert.ok(N.shows("sch_health"));
    N.addKind("head", "secondary");
    assert.ok(!N.shows("sch_bus"), "taken out by hand stays out");
    N.dropKind("head", "nursery");
    N.dropKind("head", "secondary");
    assert.deepEqual(N.outside(), ["sch_bus"]);
});
