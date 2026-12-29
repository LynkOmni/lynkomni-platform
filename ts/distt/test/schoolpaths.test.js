/** LynkSchool's other ways to learn: every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveSchool } from "../src/schoollive.js";
import { LiveSchoolPaths, sptSame } from "../src/schoolpaths.js";
const make = (n = 3, adult = true) => {
    const c = { day: "2026-09-07", t: 1 }, s = new LiveSchool([{ id: "ama", name: "Ama", role: "head" }, { id: "olu", name: "Olu", role: "owner" }, { id: "omar", name: "Omar", role: "office" }, { id: "tia", name: "Tia", role: "teacher" }, { id: "ben", name: "Ben", role: "teacher" }, { id: "nia", name: "Nia", role: "nurse" }], () => c.day, () => Math.floor(Date.parse(`${c.day}T08:00:00Z`) / 1000) + ++c.t);
    const term = s.addTerm("ama", "Term 1", "2026-09-07", "2026-12-18").id, cls = s.addClass("omar", "W1", "tia", [{ subject: "Welding", teacher: "tia" }]).id, L = Array.from({ length: n }, (_, i) => s.enrol("omar", { name: `L${i}`, adult, cls }).id);
    if (!adult)
        s.addGuardian("omar", L[0], "nadia", "h1", "");
    return { c, s, term, cls, L, P: new LiveSchoolPaths(s) };
};
test("a skill is signed by its teacher, the last look counts, and the trade test waits for all of them and another judge", () => {
    const { P, cls, L } = make(), a = L[0], sk = (name) => P.addSkill("tia", { cls, subject: "Welding", name, must: "A straight seam" }).id, x = sk("Flat seam"), y = sk("Corner");
    assert.equal(P.addSkill("ben", { cls, subject: "Welding", name: "Z", must: "z" }).why, "not_allowed");
    assert.equal(P.addSkill("tia", { cls, subject: "Welding", name: "corner", must: "z" }).why, "name");
    assert.equal(P.sign("ben", x, a, true).why, "not_allowed");
    assert.equal(P.sign("tia", x, a, false).why, "reason_missing");
    P.sign("tia", x, a, false, "Gaps in the seam");
    assert.deepEqual(P.shown(a, cls, "Welding"), { done: [], left: [x, y] });
    P.sign("tia", x, a, true);
    assert.equal(P.test("ben", a, cls, "Welding", true, "Good").why, "skills_left");
    P.sign("tia", y, a, true);
    assert.equal(P.test("tia", a, cls, "Welding", true, "Good").why, "own_work");
    assert.ok(P.test("ben", a, cls, "Welding", false, "Too slow").ok);
    assert.ok(P.test("ben", a, cls, "Welding", true, "Good").ok);
    assert.equal(P.test("ben", a, cls, "Welding", true, "Again").why, "state");
    assert.equal(P.signs.length, 3);
});
test("hours a learner writes count once a teacher said yes, and a day has only so many", () => {
    const { P, L } = make(), a = L[0], day = "2026-09-07", w = (by, minutes, d = day) => P.log(by, { learner: a, day: d, minutes, what: "Gate frame", where: "Workshop" });
    const h = w(a, 300).id;
    w("tia", 240);
    assert.deepEqual(P.logged(a), { minutes: 240, waiting: 300 });
    assert.equal(P.confirmHours("ben", h).why, "not_allowed");
    assert.ok(P.confirmHours("tia", h).ok);
    assert.deepEqual(P.logged(a), { minutes: 540, waiting: 0 }, "300 + 240");
    assert.equal(w(a, 181).why, "minutes", "540 + 181 is more than 720");
    assert.ok(w(a, 180).ok);
    assert.equal(w(a, 60, "2026-09-08").why, "days");
    assert.equal(w(L[1], 60).why, "not_allowed");
});
test("courses: what comes before, no clash, places in the order people asked, and the next one moves up", () => {
    const { P, term, L } = make(4), [a, b, c, d] = L, add = (code, times, places = 10, needs = [], teacher = "tia", credits = 6) => P.addCourse("omar", { term, code, name: code, credits, places, teacher, times, needs });
    const M = (day, from) => [{ day, from, to: from + 90 }];
    const x = add("ma1", M(0, 540), 2).id;
    assert.equal(add("MA1", M(3, 540)).why, "name");
    assert.equal(add("PH1", M(0, 600)).why, "teacher_busy", "9:00 to 10:30 and 10:00 to 11:30");
    const y = add("PH1", M(0, 600), 10, [], "ben").id, z = add("MA2", M(1, 540), 10, ["ma1"]).id;
    assert.ok(add("EN1", M(0, 630)).ok, "10:30 follows 10:30");
    assert.equal(P.choose(a, x, a).waiting, false);
    P.choose("omar", x, b);
    assert.equal(P.choose(c, x, c).waiting, true);
    P.choose(d, x, d);
    assert.equal(P.choose(a, y, a).why, "clash");
    assert.deepEqual(P.choose(a, z, a).missing, ["MA1"]);
    assert.equal(P.choose(b, x, a).why, "not_allowed");
    P.choose(c, y, c);
    assert.equal(P.drop(b, x, b).next, d, "Kid c now has Physics at the same time, so d is the first who still can");
    assert.deepEqual(P.courses[0].wait, [c]);
    assert.equal(P.finish("ben", x, a).why, "not_allowed");
    P.finish("tia", x, a);
    assert.equal(P.drop(a, x, a).why, "have_it");
    assert.ok(P.choose(a, z, a).ok);
    assert.equal(P.credits(a, term), 12);
    const big = add("BIG", M(4, 540), 5, [], "ben", 29).id;
    assert.equal(P.choose(a, big, a).why, "too_many", "12 + 29 = 41");
    assert.deepEqual(P.load(term).map((l) => [l.teacher, l.minutes, l.learners]), [["tia", 270, 3], ["ben", 180, 1]], "three of 90 minutes; two in MA1 and one in MA2");
});
test("who finishes comes from the records, and a head who did not make the list approves it", () => {
    const { P, term, L } = make(), [a, b] = L, add = (code, day) => P.addCourse("omar", { term, code, name: code, credits: 6, places: 9, teacher: "tia", times: [{ day, from: 540, to: 600 }], needs: [] }).id, x = add("A1", 0), y = add("B1", 1), z = add("C1", 2), aim = P.addAim("ama", "Welder", 12, ["a1"]).id;
    for (const [l, l1] of [[a, [x, y]], [b, [y, z]]])
        for (const k of l1) {
            P.choose(l, k, l);
            P.finish("tia", k, l);
        }
    assert.deepEqual(P.toGo(a, aim), { have: 12, credits: 0, must: [] });
    assert.deepEqual(P.toGo(b, aim), { have: 12, credits: 0, must: ["A1"] }, "enough credits, but not the one that must be there");
    const f = P.finishList("ama", aim).id;
    assert.deepEqual(P.finishes[0].who, [a]);
    assert.equal(P.approveFinish("ama", f).why, "own_work");
    assert.ok(P.approveFinish("olu", f).ok);
    assert.equal(P.finishList("omar", aim).why, "nobody", "nobody finishes twice");
});
test("a paper that repeats another is shown to its teacher and never judged by itself", () => {
    const one = "The river carries sand and mud down to the wide delta where farmers plant rice every year after the flood", two = `In my own words I say that ${one}`;
    assert.equal(sptSame("too short to say", one), null);
    assert.equal(sptSame(one, one), 10000);
    assert.equal(sptSame(two, one), 6500, "20 words have 13 runs of eight, 27 words have 20: 13 of 20");
    const { P, term, L } = make(), [a, b] = L, x = P.addCourse("omar", { term, code: "GEO", name: "Rivers", credits: 6, places: 9, teacher: "tia", times: [{ day: 0, from: 540, to: 600 }], needs: [] }).id;
    P.choose(a, x, a);
    P.choose(b, x, b);
    const p = P.handIn(a, { learner: a, course: x, title: "Delta", text: one }).id, q = P.handIn(b, { learner: b, course: x, title: "Delta", text: two }).id;
    assert.deepEqual(P.papers[1].same, { with: p, bp: 6500 });
    assert.equal(P.papers[0].words, 20);
    assert.deepEqual(P.toLookAt("tia").map((y) => y.id), [q]);
    assert.deepEqual(P.toLookAt("ben"), []);
    assert.equal(P.looked("ben", q, true, "").why, "not_allowed");
    assert.equal(P.looked("tia", q, false, "").why, "reason_missing");
    assert.ok(P.looked("tia", q, true, "A quote with its source").ok);
    assert.deepEqual(P.toLookAt("tia"), []);
    assert.ok(!JSON.stringify(P.papers).includes("river"));
});
test("a mark is asked about once and answered by somebody else", () => {
    const { c, s, P, term, cls, L } = make(1, false), a = L[0], w = s.addWork("tia", { cls, subject: "Welding", term, title: "Test", max: 20, weight: 1000 }).id;
    assert.equal(P.appeal("nadia", a, w, "Page 2").why, "no_mark");
    s.mark("tia", w, a, 11);
    assert.equal(P.appeal("omar", a, w, "Page 2").why, "not_allowed");
    c.day = "2026-10-08";
    assert.equal(P.appeal("nadia", a, w, "Page 2 was not read").why, "days", "31 days");
    c.day = "2026-10-07";
    const id = P.appeal("nadia", a, w, "Page 2 was not read").id;
    assert.equal(P.appeal("nadia", a, w, "Again").why, "state");
    assert.equal(P.answerAppeal("tia", id, true, "Yes").why, "own_work");
    assert.ok(P.answerAppeal("ben", id, true, "Two points were missed").ok);
    assert.equal(s.markOf(w, a).points, 11, "only its teacher changes the mark");
});
test("reciting, therapy notes, levels and lesson packs", () => {
    const { c, P, L } = make(1, false), a = L[0], b = P.addBook("tia", "Thirtieth part", 37).id;
    for (const [d, part, ok] of [["2026-09-07", 1, true], ["2026-09-08", 2, true], ["2026-09-09", 3, false], ["2026-09-10", 1, true]]) {
        c.day = d;
        P.hear("tia", a, b, part, ok);
    }
    assert.deepEqual(P.recited(a, b), { known: [1, 2], bp: 541, again: [3, 2, 1] }, "2 of 37 = 5.41 %; the one not known first, then the longest ago");
    assert.equal(P.hear("ben", a, b, 4, true).why, "not_allowed");
    assert.equal(P.hear("tia", a, b, 38, true).why, "figure");
    assert.equal(P.session("tia", { learner: a, minutes: 30, kind: "Speech", goal: "Says s", notes: "" }).why, "not_allowed");
    P.session("nia", { learner: a, minutes: 30, kind: "Speech", goal: "Says s", notes: "Tired today" });
    assert.equal(P.sessions("tia", a), null);
    assert.ok(!("notes" in P.sessions("nadia", a)[0]));
    assert.equal(P.sessions("ama", a)[0].notes, "Tired today");
    P.setLevel("tia", a, "A1");
    P.setLevel("tia", a, "A2");
    assert.equal(P.levels[a].length, 2);
    const p = P.addPack("omar", { learner: a, name: "Piano", lessons: 2, until: "2026-12-01" }).id, q = P.addPack("omar", { learner: a, name: "Piano", lessons: 5, until: "2026-09-20" }).id;
    assert.equal(P.useLesson("tia", a, "piano").id, q, "the pack that ends first");
    assert.deepEqual(P.ending(), [{ id: q, learner: a, left: 4, until: "2026-09-20" }]);
    P.useLesson("tia", a, "Piano");
    assert.ok(P.giveLessonBack("omar", q, "She was ill").ok);
    assert.equal(P.packLeft(q), 4);
    c.day = "2026-09-21";
    assert.equal(P.packLeft(q), 0);
    assert.equal(P.useLesson("tia", a, "Piano").id, p);
    P.useLesson("tia", a, "Piano");
    assert.equal(P.useLesson("tia", a, "Piano").why, "no_lessons");
});
