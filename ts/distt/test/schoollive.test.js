/** LynkSchool's core: every expected mark and share is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveSchool, scDayOk } from "../src/schoollive.js";
const make = () => {
    const c = { day: "2026-09-07", t: 1 }, told = [];
    const s = new LiveSchool([{ id: "head", name: "Ama", role: "head" }, { id: "own", name: "Olga", role: "owner" }, { id: "off", name: "Omar", role: "office" }, { id: "ta", name: "Tia", role: "teacher" }, { id: "tb", name: "Ben", role: "teacher" }], () => c.day, () => ++c.t, (p, l, d) => told.push(`${p}:${l}:${d}`));
    const term = s.addTerm("head", "Term 1", "2026-09-07", "2026-12-18").id;
    const cls = s.addClass("off", "Primary 4", "ta", [{ subject: "Maths", teacher: "ta" }, { subject: "Science", teacher: "tb" }]).id;
    const zoe = s.enrol("off", { name: "Zoe", adult: false, cls }).id, kai = s.enrol("off", { name: "Kai", adult: false, cls }).id;
    return { c, s, told, term, cls, zoe, kai };
};
test("the year, classes and people are set up only by those who may", () => {
    const { s, cls, zoe } = make();
    assert.ok(scDayOk("2028-02-29"));
    assert.ok(!scDayOk("2026-02-29"));
    assert.equal(s.addTerm("ta", "Term 2", "2027-01-11", "2027-03-26").why, "not_allowed");
    assert.equal(s.addTerm("head", "Term 2", "2026-12-18", "2027-03-26").why, "terms_overlap"); // both hold 18 December
    assert.equal(s.addClass("off", "primary 4", "ta", []).why, "name");
    assert.equal(s.addClass("off", "Primary 5", "off", []).why, "teacher");
    assert.equal(s.enrol("ta", { name: "Lea", adult: false, cls }).why, "not_allowed");
    assert.equal(s.leave("off", zoe, "2026-09-30", " ").why, "reason_missing");
});
test("a mistake in the register is corrected with a reason, and guardians hear once", () => {
    const { c, s, cls, zoe, kai, told } = make();
    s.addGuardian("off", zoe, "mum", "home1", "Mother");
    s.addGuardian("off", zoe, "dad", "home2", "Father");
    s.addGuardian("off", zoe, "ex", "home3", "Other");
    assert.equal(s.limit("off", zoe, "ex", "no_contact", "Court order 12").why, "not_allowed");
    assert.equal(s.limit("head", zoe, "ex", "no_contact", "").why, "paper_missing");
    s.limit("head", zoe, "ex", "no_contact", "Court order 12");
    s.limit("head", zoe, "dad", "no_records", "Court order 12");
    assert.equal(s.tick("tb", "nope", c.day, zoe, "present").why, "not_allowed");
    assert.equal(s.tick("ta", cls, "2026-09-08", zoe, "present").why, "days"); // tomorrow
    assert.ok(s.tick("ta", cls, c.day, zoe, "absent").ok);
    assert.deepEqual(told, [`mum:${zoe}:2026-09-07`, `dad:${zoe}:2026-09-07`]); // never the one a court keeps away
    assert.deepEqual(s.open(cls, c.day), [kai]);
    assert.equal(s.tick("ta", cls, c.day, zoe, "late").why, "reason_missing");
    assert.ok(s.tick("ta", cls, c.day, zoe, "late", "Came at 08:20").ok);
    assert.ok(s.tick("ta", cls, c.day, zoe, "absent", "Wrong child").ok);
    assert.equal(told.length, 2);
    assert.equal(s.session(cls, c.day).ticks[zoe].length, 3); // told once, and all three kept
    assert.equal(s.close("head", c.day).why, "has_register");
    s.close("head", "2026-09-09");
    c.day = "2026-09-09";
    assert.equal(s.tick("ta", cls, c.day, zoe, "present").why, "no_school");
});
test("the share of sessions leaves out excused ones, and being away often is only a flag", () => {
    const { c, s, cls, zoe, kai, term } = make();
    const days = ["07", "08", "09", "10", "11", "14", "15", "16", "17", "18", "21"].map((d) => `2026-09-${d}`);
    c.day = "2026-09-21";
    const zm = ["present", "late", "absent", "present", "excused", "present", "present", "absent", "present", "present", "present"];
    days.forEach((d, i) => { s.tick("ta", cls, d, zoe, zm[i], zm[i] === "excused" ? "Hospital" : ""); s.tick("ta", cls, d, kai, i > 7 ? "absent" : "present"); });
    assert.deepEqual(s.here(zoe, days[0], c.day), { sessions: 11, here: 8, late: 1, absent: 2, excused: 1, bp: 8000 }); // 8 of 10
    assert.deepEqual(s.toCheck(term), [{ learner: zoe, why: "low", n: 8000 }, { learner: kai, why: "in_a_row", n: 3 }]);
});
test("a term's mark is exact, rounded once, and never counts someone excused as nothing", () => {
    const { s, cls, zoe, kai, term } = make(), w = (title, max, weight) => s.addWork("ta", { cls, subject: "Maths", term, title, max, weight }).id;
    assert.equal(s.addWork("tb", { cls, subject: "Maths", term, title: "x", max: 10, weight: 1 }).why, "not_allowed");
    const quiz = w("Quiz", 30, 2000), test1 = w("Test", 70, 3000), exam = w("Exam", 90, 5000);
    assert.equal(s.addWork("ta", { cls, subject: "Maths", term, title: "Extra", max: 10, weight: 1 }).why, "weights_over");
    assert.equal(s.mark("ta", quiz, zoe, 31).why, "points");
    assert.equal(s.mark("ta", quiz, zoe, 7.5).why, "points");
    s.mark("ta", quiz, zoe, 20);
    s.mark("ta", test1, zoe, 47);
    s.mark("ta", exam, zoe, 61);
    // 20/30 x 0.2 + 47/70 x 0.3 + 61/90 x 0.5 = 0.133333.. + 0.201428.. + 0.338888.. = 0.673650.. = 6737 basis points
    assert.deepEqual(s.subject(zoe, cls, "Maths", term), { subject: "Maths", bp: 6737, band: "", missing: [] });
    s.mark("ta", quiz, kai, 24);
    s.mark("ta", exam, kai, null, "Hospital");
    // 24/30 alone: 8000. The test has no mark yet and is named; the exam is excused.
    s.bands = [{ from: 8000, name: "A" }, { from: 6000, name: "B" }];
    assert.deepEqual(s.subject(kai, cls, "Maths", term), { subject: "Maths", bp: 8000, band: "A", missing: ["Test"] });
    assert.ok(s.propose("lynkacademy", test1, kai, 63).ok);
    assert.equal(s.subject(kai, cls, "Maths", term).bp, 8000); // a proposed mark counts for nothing
    assert.equal(s.confirm("tb", test1, kai).why, "not_allowed");
    assert.ok(s.confirm("ta", test1, kai).ok);
    // 24/30 x 0.2 + 63/70 x 0.3 = 0.16 + 0.27 = 0.43 over 0.5 = 8600
    assert.equal(s.subject(kai, cls, "Maths", term).bp, 8600);
    assert.equal(s.propose("lynkassist", test1, kai, 10).why, "has_mark");
});
test("a report card is approved by someone else, never changes, and reaches only who may see it", () => {
    const { s, cls, zoe, term } = make();
    s.addGuardian("off", zoe, "mum", "home1", "Mother");
    s.addGuardian("off", zoe, "dad", "home2", "Father");
    const m = s.addWork("ta", { cls, subject: "Maths", term, title: "Exam", max: 50, weight: 10000 }).id, k = s.addWork("tb", { cls, subject: "Science", term, title: "Exam", max: 40, weight: 10000 }).id;
    s.mark("ta", m, zoe, 41);
    s.tick("ta", cls, "2026-09-07", zoe, "present");
    assert.equal(s.draft("tb", zoe, term, "Good work").why, "not_allowed");
    const d1 = s.draft("ta", zoe, term, "Works with care").id;
    assert.equal(s.publish(d1, "head").why, "marks_missing");
    s.mark("tb", k, zoe, 30);
    const d2 = s.draft("ta", zoe, term, "Works with care").id;
    s.mark("tb", k, zoe, 32);
    assert.equal(s.publish(d2, "head").why, "changed_since");
    const d3 = s.draft("ta", zoe, term, "Works with care").id;
    assert.equal(s.publish(d3, "off").why, "not_allowed");
    assert.ok(s.publish(d3, "head").ok);
    assert.deepEqual(s.view("mum", zoe).cards[0].subjects.map((x) => x.bp), [8200, 8000]); // 41 of 50, 32 of 40
    assert.equal(s.mark("ta", m, zoe, 44).why, "reason_missing");
    assert.ok(s.mark("ta", m, zoe, 44, "", "Question 6 was marked wrong").ok);
    assert.equal(s.view("mum", zoe).cards[0].subjects[0].bp, 8200); // the published card stays as it was
    assert.equal(s.draft("ta", zoe, term, "Works with care").why, "reason_missing");
    const d4 = s.draft("ta", zoe, term, "Works with care", "Question 6 was marked wrong").id;
    s.publish(d4, "own");
    assert.deepEqual(s.cards.map((x) => [x.version, x.state, s.unchanged(x.id)]), [[1, "replaced", true], [2, "published", true]]);
    s.limit("head", zoe, "dad", "no_records", "Court order 12");
    assert.equal(s.view("dad", zoe), null);
    assert.equal(s.view("mum", "l99"), null);
    assert.equal(s.view(zoe, zoe), null); // under 18: no account of their own
    assert.deepEqual(s.looks.slice(-3).map((x) => x.ok), [false, false, false]);
    const got = s.view("mum", zoe);
    got.cards[0].comment = "changed";
    assert.ok(s.unchanged(d4));
});
