/** LynkAssist in LynkAcademy (blueprint 78.19): every figure is worked out beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { aaLessons, aaRevision, aaTip, aaTraining } from "../src/academyassist.js";
import { LiveAcademy } from "../src/academylive.js";
const ok = (r) => { assert.ok(r.ok, r.why); return r.id ?? ""; };
const T = (s) => ({ en: s }), text = (l) => l.text["en"] ?? "", same = (s) => s;
function start() {
    const A = new LiveAcademy("Microsoft (sample)", "max");
    for (const [id, role] of [["olga", "owner"], ["ali", "author"]])
        ok(A.addPerson({ id, name: id, role }));
    const c = ok(A.build("ali", { title: "Fire safety", langs: ["en"], day: "2027-01-01" }));
    ok(A.addLesson("ali", c, { title: "Oil", kind: "text", minutes: 5, text: T("Never put water on burning oil. Cover the pan with a fire blanket.") }));
    ok(A.addLesson("ali", c, { title: "Getting out", kind: "text", minutes: 12, text: T("Everyone meets at the gate within 3 minutes. Close the doors behind you.") }));
    ok(A.addQuestion("ali", c, { bank: "main", kind: "yes_no", level: "easy", points: 1, text: "Do you put water on burning oil?", right: [1], explain: "Never put water on burning oil." }));
    ok(A.addQuestion("ali", c, { bank: "main", kind: "number", level: "easy", points: 1, text: "Within how many minutes does everyone meet at the gate?", number: { is: "3", within: "0" } }));
    ok(A.addLesson("ali", c, { title: "Test", kind: "quiz", minutes: 5, picks: [{ bank: "main", level: null, n: 2 }], pass: 10000, attempts: 3 }));
    ok(A.send("ali", c, "2027-01-01"));
    ok(A.decide("olga", c, true, "2027-01-02"));
    return { A, c };
}
test("a revision plan starts with the lesson behind the wrong answer, then what is still to do, and shows no answer", () => {
    const { A, c } = start();
    ok(A.addPerson({ id: "ann", name: "Ann", role: "learner" }));
    ok(A.assign("olga", { courses: [c], to: { kind: "person", id: "ann" }, days: 30, day: "2027-01-03" }));
    ok(A.start("ann", c, "2027-01-04"));
    ok(A.finish("ann", c, `${c}.l1`, "2027-01-04"));
    ok(A.finish("ann", c, `${c}.l2`, "2027-01-04"));
    const t = ok(A.sit("ann", c, `${c}.l3`, 1000, "2027-01-04", { online: true })), e = A.enrol("ann", c), b = e.tries[0].bank;
    ok(A.handIn(t, Object.fromEntries(b.map((q) => [q.id, { a: q.kind === "number" ? "5" : 1, at: 2000 }])), 3000, "2027-01-04")); // the oil question right, the minutes wrong
    const p = aaRevision(e, A.lessonsOf(e), "2027-01-05", same, text);
    assert.deepEqual(p, [{ day: "2027-01-05", lesson: `${c}.l2`, why: "missed" }, { day: "2027-01-06", lesson: `${c}.l3`, why: "to_do" }]);
    assert.ok(!JSON.stringify(p).includes('"3"'));
});
test("nine things over seven days are two a day", () => {
    const { A, c } = start();
    ok(A.revise("ali", c, "2027-01-03"));
    for (let i = 0; i < 6; i++)
        ok(A.addLesson("ali", c, { title: `More ${i}`, kind: "text", minutes: 1, text: T("Words.") }));
    ok(A.send("ali", c, "2027-01-03"));
    ok(A.decide("olga", c, true, "2027-01-03"));
    ok(A.addPerson({ id: "ann", name: "Ann", role: "learner" }));
    ok(A.assign("olga", { courses: [c], to: { kind: "person", id: "ann" }, days: 30, day: "2027-01-03" }));
    ok(A.start("ann", c, "2027-01-04"));
    const e = A.enrol("ann", c), p = aaRevision(e, A.lessonsOf(e), "2027-01-05", same, text); // 3 + 6 = 9; 9 / 7 up is 2 a day; the ninth is on day 5
    assert.equal(p.length, 9);
    assert.equal(p[8].day, "2027-01-09");
    assert.equal(p.filter((x) => x.day === "2027-01-05").length, 2);
});
test("notes become draft lessons with a title, their words and their minutes", () => {
    const long = Array.from({ length: 361 }, () => "word").join(" "), d = aaLessons(`# Wash your hands\nUse soap.\nRub for 20 seconds.\n\n\nClose the fridge. It must stay cold.\n\nLong part\n${long}`);
    assert.deepEqual(d.map((x) => x.title), ["Wash your hands", "Close the fridge", "Long part"]);
    assert.equal(d[0].text, "Use soap.\nRub for 20 seconds.");
    assert.equal(d[1].text, "Close the fridge. It must stay cold.");
    assert.deepEqual(d.map((x) => x.minutes), [1, 1, 3]); // 361 words at 180 a minute is 2.005, up to 3
    assert.deepEqual(aaLessons("  \n\n "), []);
    assert.equal(aaLessons(Array.from({ length: 30 }, (_, i) => `Part ${i}.`).join("\n\n")).length, 20);
});
test("training is suggested only when half of the colleagues in the job have it, only by somebody who may give it, and nothing is given", () => {
    const { A, c } = start();
    for (const id of ["a", "b", "x", "y"])
        ok(A.addPerson({ id, name: id, role: "learner", job: "Cook" }));
    ok(A.addPerson({ id: "w", name: "w", role: "learner", job: "Waiter" }));
    ok(A.assign("olga", { courses: [c], to: { kind: "person", id: "a" }, days: 30, day: "2027-01-03" }));
    assert.deepEqual(aaTraining(A, "olga", "2027-01-04"), []); // 1 of 3
    ok(A.assign("olga", { courses: [c], to: { kind: "person", id: "b" }, days: 30, day: "2027-01-03" }));
    const n = A.assigns.length;
    assert.deepEqual(aaTraining(A, "olga", "2027-01-04"), [{ person: "x", course: c, have: 2, of: 3 }, { person: "y", course: c, have: 2, of: 3 }]);
    assert.equal(A.assigns.length, n);
    assert.deepEqual(aaTraining(A, "x", "2027-01-04"), []);
});
test("the tip names the lesson most people stop at, and nothing under five learners", () => {
    const { A, c } = start();
    for (let i = 0; i < 10; i++) {
        const id = `p${i}`;
        ok(A.addPerson({ id, name: id, role: "learner" }));
        ok(A.assign("olga", { courses: [c], to: { kind: "person", id }, days: 30, day: "2027-01-03" }));
        if (i === 4)
            assert.equal(aaTip(A, c), null);
        ok(A.start(id, c, "2027-01-04"));
        if (i < 9)
            ok(A.finish(id, c, `${c}.l1`, "2027-01-04"));
        if (i < 3)
            ok(A.finish(id, c, `${c}.l2`, "2027-01-04"));
    }
    assert.deepEqual(aaTip(A, c), { lesson: `${c}.l2`, tip: "split" }); // 10, 9, 3, 0: six of nine stop at the second, which is 12 minutes long
});
