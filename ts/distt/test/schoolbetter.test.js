/** LynkSchool's grants, sponsors, plan and comparison: every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveSchool } from "../src/schoollive.js";
import { LiveSchoolBetter, sbtAverages } from "../src/schoolbetter.js";
const make = (n = 6) => {
    const c = { day: "2026-09-07", t: 1 }, s = new LiveSchool([{ id: "ama", name: "Ama", role: "head" }, { id: "olu", name: "Olu", role: "owner" }, { id: "omar", name: "Omar", role: "office" }, { id: "tia", name: "Tia", role: "teacher" }, { id: "bea", name: "Bea", role: "bursar" }], () => c.day, () => ++c.t);
    const term = s.addTerm("ama", "Term 1", "2026-09-07", "2026-12-18").id, a = s.addClass("omar", "4A", "tia", [{ subject: "Maths", teacher: "tia" }]).id, b = s.addClass("omar", "4B", "tia", [{ subject: "Maths", teacher: "tia" }]).id, L = Array.from({ length: n }, (_, i) => s.enrol("omar", { name: `L${i}`, adult: false, cls: i < 4 ? a : b }).id);
    s.addGuardian("omar", L[0], "nadia", "h1", "");
    return { c, s, term, a, b, L, B: new LiveSchoolBetter(s) };
};
test("a grant is counted once from the roll on its day, and what came is held against it", () => {
    const { c, s, a, L, B } = make();
    c.day = "2026-10-02";
    s.leave("omar", L[5], "2026-10-02", "Moved");
    s.enrol("omar", { name: "Late", adult: false, cls: a, since: "2026-10-02" });
    const d = { name: "Books", each: 12_500, day: "2026-10-01", classes: [] };
    assert.equal(B.addGrant("tia", d).why, "not_allowed");
    assert.equal(B.addGrant("bea", { ...d, day: "2026-10-03" }).why, "days");
    const g = B.addGrant("bea", d).id;
    assert.deepEqual(B.grant(g), { due: 75_000, came: 0, open: 75_000 }, "six on the roll on 1 October: the one who left on the 2nd still counts, the new one does not");
    assert.equal(B.addGrant("bea", d).why, "name");
    assert.equal(B.grant(B.addGrant("bea", { ...d, name: "Milk", classes: [a] }).id).due, 50_000, "four in 4A");
    assert.equal(B.got("bea", g, 40_000, "2026-10-02", " ").why, "no_paper");
    B.got("bea", g, 40_000, "2026-10-02", "TR-1");
    assert.equal(B.got("bea", g, 40_000, "2026-10-02", "tr-1").why, "same_paper");
    B.got("bea", g, 30_000, "2026-10-02", "TR-2");
    assert.equal(B.grant(g).open, 5_000);
    assert.equal(B.closeGrant("bea", g, "x").why, "not_allowed");
    assert.equal(B.closeGrant("ama", g, "").why, "reason_missing");
    assert.ok(B.closeGrant("ama", g, "They counted five and a half").ok);
});
test("a sponsor hears nothing before the family's yes, nothing after it is taken back, and never a mark", () => {
    const { c, s, a, L, B } = make(), zoe = L[0];
    for (const [day, m] of [["2026-09-07", "present"], ["2026-09-08", "present"], ["2026-09-09", "absent"]]) {
        c.day = day;
        s.tick("tia", a, day, zoe, m, m === "absent" ? "Ill" : "");
    }
    const id = B.addSponsor("bea", { sponsor: "Hope Fund", learner: zoe, amount: 90_000, from: "2026-09-07", to: "2026-12-18" }).id, rep = () => B.draftReport("tia", id, "2026-09-07", "2026-09-09", "Reads well now");
    assert.equal(rep().why, "no_yes");
    assert.equal(B.agree("peter", id, true).why, "not_allowed");
    B.agree("nadia", id, true);
    const r = rep().id;
    assert.deepEqual(B.forSponsor(id), [], "not approved yet");
    assert.equal(B.approveReport("omar", r).why, "not_allowed");
    assert.ok(B.approveReport("ama", r).ok);
    assert.deepEqual(B.forSponsor(id), [{ from: "2026-09-07", to: "2026-09-09", words: "Reads well now", here_bp: 6667 }], "2 of 3 days");
    B.agree("nadia", id, false);
    assert.deepEqual(B.forSponsor(id), []);
    B.agree("nadia", id, true);
    s.limit("ama", zoe, "nadia", "no_contact", "Court order 12");
    assert.deepEqual(B.forSponsor(id), [], "her yes ends with her say");
    assert.equal(B.gave("bea", id, 45_000, "2026-09-09").ok, true);
    assert.ok(B.endSponsor("bea", id, "The fund closed").ok);
    assert.equal(B.gave("bea", id, 1, "2026-09-09").why, "state");
});
test("the plan is approved by somebody else, and progress is measured up or down", () => {
    const { c, B } = make(), d = { name: "Fewer days missed", unit: "days", start: 400, target: 250, due: "2026-12-01", who: "tia", steps: ["Call on the first day", " ", "Breakfast club"] };
    assert.equal(B.addGoal("ama", { ...d, target: 400 }).why, "figure");
    assert.equal(B.addGoal("ama", { ...d, steps: [" "] }).why, "steps");
    const g = B.addGoal("ama", d).id;
    assert.equal(B.measure("tia", g, 300, "").why, "state");
    assert.equal(B.approveGoal("ama", g).why, "own_work");
    assert.ok(B.approveGoal("olu", g).ok);
    assert.equal(B.goals[0].steps.length, 2);
    assert.equal(B.progress(g), 0);
    B.measure("tia", g, 340, "");
    assert.equal(B.progress(g), 4000, "60 of 150");
    B.measure("tia", g, 420, "Flu");
    assert.equal(B.progress(g), 0, "never under nothing");
    B.measure("tia", g, 200, "");
    assert.equal(B.progress(g), 10000, "never over the whole");
    B.stepDone("tia", g, 0);
    assert.equal(B.goals[0].steps[0].done, c.day);
    assert.equal(B.stepDone("omar", g, 1).why, "not_allowed");
    c.day = "2026-12-02";
    assert.equal(B.late().length, 1);
    assert.equal(B.endGoal("ama", g, "").why, "reason_missing");
    assert.ok(B.endGoal("ama", g, "Reached").ok);
    assert.equal(B.late().length, 0);
});
test("beside other schools only as an average of five or more, and nothing leaves without the head's yes", () => {
    const { s, a, b, term, L, B } = make();
    for (const [i, l] of L.entries())
        s.tick("tia", i < 4 ? a : b, "2026-09-07", l, i === 0 ? "absent" : "present", i === 0 ? "Ill" : "");
    assert.deepEqual(B.own(term), { here_bp: 8333, class_size_x10: 30, learners_per_teacher_x10: 60 }, "5 of 6 here, 6 learners in 2 classes with one teacher");
    assert.equal(B.send(term), null);
    assert.equal(B.setShare("omar", true).why, "not_allowed");
    B.setShare("ama", true);
    assert.deepEqual(B.send(term), B.own(term));
    const four = [9000, 9200, 9400, 9100].map((here_bp) => ({ here_bp }));
    assert.deepEqual(sbtAverages(four), []);
    assert.deepEqual(sbtAverages([...four, B.send(term)]), [{ figure: "here_bp", avg: 9007, schools: 5 }], "45,033 / 5 = 9,006.6; class size from one school stays hidden");
    assert.deepEqual(make(4).B.own(term), {}, "four learners are too few to say anything");
});
