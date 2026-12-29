/** LynkSchool's care for its learners: each case is a real day at school. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveSchool } from "../src/schoollive.js";
import { LiveSchoolCare } from "../src/schoolcare.js";
const make = () => {
    const c = { day: "2026-09-07", t: 1000 }, told = [];
    const s = new LiveSchool([["head", "head"], ["own", "owner"], ["off", "office"], ["nur", "nurse"], ["cou", "counsellor"], ["ta", "teacher"], ["tb", "teacher"], ["dri", "driver"]].map(([id, role]) => ({ id: id, name: id, role: role })), () => c.day, () => c.t);
    s.addTerm("head", "Term 1", "2026-09-07", "2026-12-18");
    const cls = s.addClass("off", "P1", "ta", [{ subject: "Reading", teacher: "ta" }]).id;
    const kid = (n) => { const l = s.enrol("off", { name: n, adult: false, cls }).id; s.addGuardian("off", l, `${n}-mum`, n, "Mother"); return l; };
    return { c, s, told, cls, ana: kid("Ana"), bo: kid("Bo"), cy: kid("Cy"), k: new LiveSchoolCare(s, (p, w, l) => told.push(`${p}:${w}:${l}`)) };
};
test("a health note tells the teacher what to do and only the nurse why", () => {
    const { s, k, ana } = make(), N = { learner: ana, kind: "allergy", what: "Peanut allergy, severe", act: "No nuts. Use the pen in the office, then call for help.", foods: ["Peanut"] };
    assert.equal(k.addNote("nur", { ...N, foods: [...N.foods] }).why, "not_agreed");
    assert.equal(k.agree("Bo-mum", ana, "health").why, "not_allowed");
    k.agree("Ana-mum", ana, "health");
    assert.equal(k.addNote("ta", { ...N, foods: [] }).why, "not_allowed");
    assert.ok(k.addNote("nur", { ...N, foods: [...N.foods] }).ok);
    assert.deepEqual(k.health("ta", ana), { full: null, act: [N.act] });
    assert.equal(k.health("tb", ana), null);
    assert.equal(k.health("nur", ana).full[0].what, N.what);
    assert.deepEqual(s.looks.map((x) => [x.who, x.ok]), [["ta", true], ["tb", false], ["nur", true]]);
    assert.deepEqual(k.counter(ana, "lunch", ["Rice", "peanut "]), { serve: false, again: false, avoid: ["peanut"] });
    assert.equal(k.serve("off", ana, "lunch", ["peanut"]).why, "must_not_eat");
});
test("safeguarding is read only by those who must, and never by whom it is about", () => {
    const { k, bo } = make();
    const a = k.report("tb", { kind: "safeguarding", about: [bo], staff: ["head"], facts: "What Bo said at 10:15, in Bo's own words." }).id;
    assert.deepEqual([k.read("tb").length, k.read("head").length, k.read("cou").length, k.read("own").length], [0, 0, 1, 1]);
    assert.equal(k.close("head", a, "Nothing").why, "not_allowed");
    assert.ok(k.close("cou", a, "Passed to the child protection office").ok);
    const own = k.report("cou", { kind: "bullying", about: [bo], facts: "x" }).id;
    assert.equal(k.close("cou", own, "Done").why, "own_work");
    k.say("Someone takes Bo's lunch");
    assert.equal(k.hear("ta"), null);
    assert.deepEqual(Object.keys(k.hear("cou")[0]), ["t", "text"]);
});
test("a learner goes home only with someone their guardian named and nobody keeps away", () => {
    const { s, k, ana, told } = make();
    s.addGuardian("off", ana, "dad", "home2", "Father");
    assert.equal(k.goHome("off", ana, "uncle").why, "may_not_collect");
    k.name("dad", ana, "uncle");
    assert.ok(k.mayCollect(ana, "uncle"));
    s.limit("head", ana, "dad", "no_contact", "Court order 7");
    assert.ok(!k.mayCollect(ana, "dad"));
    assert.ok(!k.mayCollect(ana, "uncle")); // whom he named goes with him
    assert.equal(k.name("Ana-mum", ana, "dad").why, "kept_away");
    assert.ok(k.goHome("off", ana, "Ana-mum").ok);
    assert.deepEqual(told, [`Ana-mum:left_early:${ana}`]);
});
test("the roll call lists who is really inside and never calls someone safe who was not found", () => {
    const { c, s, k, cls, ana, bo, cy } = make();
    s.tick("ta", cls, c.day, ana, "present");
    s.tick("ta", cls, c.day, bo, "late");
    s.tick("ta", cls, c.day, cy, "absent");
    k.staffIn("ta", true);
    const v = k.visitIn("off", "Sam", "head").id, w = k.visitIn("off", "Lee", "head").id;
    k.visitOut("off", w);
    k.goHome("off", ana, "Ana-mum");
    const e = k.startRoll("ta").id;
    assert.deepEqual(k.rolls[0].list.map((x) => x.id), [bo, "ta", v]); // Ana left, Cy was away, Lee is out
    assert.equal(k.startRoll("head").why, "already_running");
    c.t = 1100;
    k.found(e, "ta", bo);
    k.found(e, "off", bo, 1050);
    k.found(e, "ta", "ta");
    k.found(e, "ta", cy); // Cy came after all: added
    assert.deepEqual(k.rolls[0].list.find((x) => x.id === bo).found, { by: "off", t: 1050 });
    assert.deepEqual(k.missing(e), [v]);
    assert.equal(k.endRoll(e, "ta").why, "not_allowed");
    assert.equal(k.endRoll(e, "head").why, "still_missing");
    k.found(e, "ta", v);
    assert.ok(k.endRoll(e, "ta").ok);
});
test("nobody is left on the bus", () => {
    const { c, k, ana, bo, cy, told } = make(), r = k.addRoute("off", "North", ["Market", "Church"]).id;
    assert.equal(k.addRider("off", r, ana, 0).why, "not_agreed");
    for (const [l, m] of [[ana, "Ana"], [bo, "Bo"], [cy, "Cy"]])
        k.agree(`${m}-mum`, l, "bus");
    k.addRider("off", r, ana, 0);
    k.addRider("off", r, bo, 1, true);
    k.addRider("off", r, cy, 1);
    const x = k.startTrip("dri", r, "home").id;
    k.getOn(x, "dri", ana);
    k.getOn(x, "dri", ana);
    k.getOn(x, "dri", bo);
    assert.deepEqual(k.notOn(x), [cy]);
    assert.equal(told.length, 2);
    assert.deepEqual(k.health("dri", ana), { full: null, act: [] }); // with the learner now: may read what to do
    assert.equal(k.getOff(x, "dri", ana).why, "may_not_collect");
    assert.equal(k.getOff(x, "dri", ana, "stranger").why, "may_not_collect");
    assert.ok(k.getOff(x, "dri", ana, "Ana-mum").ok);
    assert.equal(k.endTrip(x, "dri", true).why, "someone_on_board");
    c.t = 1000 + 3600 + 899;
    assert.deepEqual(k.forgotten(3600), []);
    c.t++;
    assert.deepEqual(k.forgotten(3600), [x]); // an hour's trip and a quarter more
    k.getOff(x, "dri", bo);
    assert.equal(k.endTrip(x, "dri", false).why, "walk_through");
    assert.ok(k.endTrip(x, "dri", true).ok);
    assert.equal(k.health("dri", ana), null);
    assert.ok(!JSON.stringify(k.trips).match(/"(lat|lon|place|position)"/));
});
test("who eats for free stays private, and a late book keeps nobody from anything", () => {
    const { c, k, ana, bo } = make();
    k.setFree("own", ana, true);
    k.serve("off", ana, "lunch", ["rice"]);
    k.serve("off", bo, "lunch", ["rice"]);
    assert.deepEqual(k.counter(ana, "lunch", ["rice"]), { ...k.counter(bo, "lunch", ["rice"]) }); // the counter shows both the same
    assert.deepEqual(k.mealTotals(c.day, c.day), { served: 2, free: 1 });
    const l = k.lend("ta", "Atlas 14", ana, "2026-09-10").id;
    assert.equal(k.lend("ta", "Atlas 14", bo, "2026-09-10").why, "already_out");
    c.day = "2026-09-11";
    assert.deepEqual(k.late().map((x) => x.id), [l]);
    assert.ok(k.serve("off", ana, "lunch", ["rice"]).ok);
    k.giveBack("ta", l);
    assert.equal(k.late().length, 0);
    assert.ok(k.lend("ta", "Atlas 14", bo, "2026-09-20").ok);
});
test("a guardian takes an agreement back: the notes go, the bus list too, but never in the middle of a ride", () => {
    const { k, ana } = make();
    k.agree("Ana-mum", ana, "health");
    k.agree("Ana-mum", ana, "bus");
    k.addNote("nur", { learner: ana, kind: "allergy", what: "Nuts", act: "No nuts", foods: ["nuts"] });
    const r = k.addRoute("off", "River", ["Market"]).id;
    k.addRider("off", r, ana, 0);
    const x = k.startTrip("dri", r, "to_school").id;
    k.getOn(x, "dri", ana);
    assert.equal(k.stopAgree("Bo-mum", ana, "bus").why, "not_allowed");
    assert.equal(k.stopAgree("Ana-mum", ana, "bus").why, "someone_on_board");
    k.getOff(x, "dri", ana);
    assert.ok(k.stopAgree("Ana-mum", ana, "bus").ok);
    assert.equal(k.routes[0].riders.length, 0);
    assert.equal(k.addRider("off", r, ana, 0).why, "not_agreed");
    assert.ok(k.stopAgree("Ana-mum", ana, "health").ok);
    assert.equal(k.notes.length, 0);
    k.name("Ana-mum", ana, "uncle");
    assert.equal(k.unname("Bo-mum", ana, "uncle").why, "not_allowed");
    assert.ok(k.unname("Ana-mum", ana, "uncle").ok);
    assert.ok(!k.mayCollect(ana, "uncle"));
});
