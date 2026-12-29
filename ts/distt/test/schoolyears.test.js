/** LynkSchool over the years: every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveSchool } from "../src/schoollive.js";
import { LiveSchoolCare } from "../src/schoolcare.js";
import { LiveSchoolYears } from "../src/schoolyears.js";
const make = (name = "Hill School") => {
    const c = { day: "2026-12-18", t: 1, code: 0, sent: [] };
    const s = new LiveSchool([["head", "head"], ["own", "owner"], ["off", "office"], ["cou", "counsellor"], ["nur", "nurse"], ["ta", "teacher"]].map(([id, role]) => ({ id: id, name: id, role: role })), () => c.day, () => ++c.t);
    const t1 = s.addTerm("head", "Term 1", "2026-09-07", "2026-12-18").id, t2 = s.addTerm("head", "Term 2", "2027-01-11", "2027-03-26").id;
    const p4 = s.addClass("off", "P4", "ta", [{ subject: "Maths", teacher: "ta" }, { subject: "Science", teacher: "ta" }]).id, p5 = s.addClass("off", "P5", "ta", []).id;
    const kid = (n) => { const l = s.enrol("off", { name: n, adult: false, cls: p4, since: "2026-09-07" }).id; s.addGuardian("off", l, `${n}-mum`, n, "Mother"); return l; };
    const k = new LiveSchoolCare(s), y = new LiveSchoolYears(s, k, name, () => `ABCD-EFGH-JK${String(++c.code).padStart(2, "0")}`, (r) => c.sent.push(r.id));
    const card = (l, term, maths, sci) => { for (const [subject, p] of [["Maths", maths], ["Science", sci]]) {
        const w = s.works.find((x) => x.subject === subject && x.term === term)?.id ?? s.addWork("ta", { cls: p4, subject, term, title: "Exam", max: 100, weight: 10_000 }).id;
        s.mark("ta", w, l, p);
    } s.publish(s.draft("ta", l, term, "Well done").id, "head"); };
    return { c, s, k, y, t1, t2, p4, p5, ana: kid("Ana"), bo: kid("Bo"), card };
};
test("a year closes on the published cards, and a record's code tells nothing but whether it is real", () => {
    const { c, s, y, t1, t2, p5, ana, bo, card } = make();
    card(ana, t1, 71, 80);
    assert.equal(y.closeYear("head", ana, "2026-2027", [t1, t2], "up", p5).why, "card_missing");
    c.day = "2027-03-26";
    card(ana, t2, 78, 81);
    assert.equal(y.closeYear("ta", ana, "2026-2027", [t1, t2], "up", p5).why, "not_allowed");
    assert.equal(y.closeYear("head", ana, "2026-2027", [t1, t2], "repeat").why, "reason_missing");
    assert.ok(y.closeYear("head", ana, "2026-2027", [t1, t2], "up", p5).ok);
    assert.deepEqual(y.history(ana)[0].subjects.map((x) => x.bp), [7450, 8050]); // (71+78)/2 and (80+81)/2
    assert.equal(y.average(ana), 7750);
    assert.equal(s.learner(ana).cls, p5);
    assert.equal(y.closeYear("head", ana, "2026-2027", [t1, t2], "up", p5).why, "closed");
    assert.equal(y.issue("head", ana, "Bo-mum").why, "may_not_ask");
    assert.equal(y.issue("head", bo, "Bo-mum").why, "no_years");
    const r = y.issue("head", ana, "Ana-mum"), got = y.check(r.code.toLowerCase().replace(/-/g, " "));
    assert.deepEqual({ ...got, print: "" }, { real: true, valid: true, school: "Hill School", years: ["2026-2027"], issued: "2027-03-26", print: "" });
    assert.ok(!JSON.stringify(got).includes("Ana"));
    assert.ok(!JSON.stringify(y.records).includes(r.code));
    assert.deepEqual(y.check("ABCD-EFGH-JK99"), { real: false });
    y.cancel("head", r.id, "Wrong spelling of the name");
    assert.equal(y.check(r.code).valid, false);
});
test("a learner moves with their record, never with fees, incidents or a court's words", () => {
    const a = make(), b = make("Lake School");
    a.card(a.ana, a.t1, 60, 90);
    a.y.closeYear("head", a.ana, "2026", [a.t1], "up", a.p5);
    a.s.addGuardian("off", a.ana, "dad", "h2", "Father");
    a.s.limit("head", a.ana, "dad", "no_records", "Court order 9");
    a.k.agree("Ana-mum", a.ana, "health");
    a.k.addNote("nur", { learner: a.ana, kind: "allergy", what: "Bee stings", act: "Use the pen" });
    a.k.report("ta", { kind: "behaviour", about: [a.ana], facts: "Late from break" });
    assert.equal(a.y.pack("head", a.ana, "Lake School", "dad", false).why, "not_agreed");
    assert.equal(a.y.pack("head", a.ana, "Lake School", "Ana-mum", false).pack.health, null);
    const p = a.y.pack("head", a.ana, "Lake School", "Ana-mum", true).pack, text = JSON.stringify(p);
    for (const w of ["Court", "Late from break", "dad", "owed"])
        assert.ok(!text.includes(w), w);
    assert.equal(b.y.takeIn("head", { ...p, learner: "Anna" }, b.p5, "Ana-mum").why, "changed_on_the_way");
    const l = b.y.takeIn("head", p, b.p5, "Ana-mum").id;
    assert.equal(b.y.takeIn("head", p, b.p5, "Ana-mum").why, "already_in");
    assert.equal(b.y.average(l), 7500);
    assert.equal(b.y.history(l)[0].from, "Hill School");
    assert.deepEqual(b.k.health("nur", l).act, ["Use the pen"]);
});
test("a return adds up from learners to totals, and only the totals leave", () => {
    const { c, s, y, t1, p4, ana, bo } = make();
    s.tick("ta", p4, "2026-09-07", ana, "present");
    s.tick("ta", p4, "2026-09-07", bo, "absent");
    s.tick("ta", p4, "2026-09-08", ana, "late");
    const id = y.makeReturn("off", "Census", t1).id, line = (f) => y.returns[0].lines.find((x) => x.figure === f).total;
    assert.deepEqual(["enrolled", "class:P4", "class:P5", "joined", "left", "sessions_here", "sessions_absent"].map(line), [2, 2, 0, 2, 0, 2, 1]);
    assert.deepEqual(y.counts("off", id, "enrolled"), [ana, bo]);
    assert.equal(y.counts("ta", id, "enrolled"), null);
    assert.deepEqual(y.problems(id), [{ what: "register_open", n: 1 }]); // Bo has no mark on the 8th
    assert.equal(y.approveReturn(id, "head").why, "does_not_add_up");
    s.tick("ta", p4, "2026-09-08", bo, "present");
    const id2 = y.makeReturn("off", "Census", t1).id;
    assert.equal(y.returns.length, 1);
    assert.deepEqual(y.problems(id2), []);
    assert.ok(y.approveReturn(id2, "head").ok);
    assert.ok(y.send(id2, "head").ok);
    assert.ok(!JSON.stringify(y.returns).includes(ana));
    assert.deepEqual(c.sent, [id2]);
    y.answer(id2, false, "Class P4 differs");
    y.answer(id2, true);
    assert.equal(y.returns[0].state, "refused");
    assert.equal(y.makeReturn("off", "Census", t1).why, "already_made");
    const id3 = y.makeReturn("off", "Census", t1, id2).id;
    assert.equal(y.returns.at(-1).corrects, id2);
    assert.ok(id3);
    y.partner = null;
    y.approveReturn(id3, "own");
    assert.equal(y.send(id3, "own").why, "no_partner");
});
test("a flag names its reasons to one person, and what is private is never one of them", () => {
    const { c, k, y, t1, t2, ana, bo, card } = make();
    card(ana, t1, 80, 80);
    card(bo, t1, 80, 80);
    c.day = "2027-03-26";
    card(ana, t2, 60, 70);
    card(bo, t2, 70, 61);
    // Ana falls from 80 to 65, by 15 points; Bo from 80 to 65.5, by 14.5
    for (let i = 0; i < 5; i++)
        k.report("cou", { kind: "bullying", about: [bo], facts: "x" });
    assert.deepEqual(y.look(t2, t1, "ta"), []);
    const f = y.look(t2, t1, "cou");
    assert.deepEqual(f.map((x) => [x.learner, x.reasons]), [[ana, [{ what: "marks", n: 1500 }]]]);
    assert.equal(y.done(f[0].id, "head", true, "x").why, "not_allowed");
    assert.ok(y.done(f[0].id, "cou", true, "Spoke with Ana and her mother").ok);
    assert.deepEqual(y.look(t2, t1, "cou"), []); // the same reasons do not come back
    for (let i = 0; i < 3; i++)
        k.report("ta", { kind: "behaviour", about: [ana], facts: "x" });
    assert.equal(y.look(t2, t1, "cou")[0].reasons.length, 2);
});
test("days without internet join once, and two devices that differ wait for a person", () => {
    const { s, y, p4, ana, bo } = make(), op = (device, seq, t, learner, mark, reason = "") => ({ device, seq, t, kind: "tick", by: "ta", a: { cls: p4, day: "2026-09-07", part: 1, learner, mark, reason } });
    const A = [op("tab", 1, 100, ana, "present"), op("tab", 2, 110, bo, "present")], B = [op("phone", 1, 105, ana, "absent"), op("phone", 2, 120, bo, "present")];
    assert.deepEqual((({ joined, twice, clash }) => [joined, twice, clash])(y.join([...B, ...A])), [3, 0, 1]);
    assert.deepEqual((({ joined, twice, clash }) => [joined, twice, clash])(y.join([...A, ...B])), [0, 4, 0]);
    assert.equal(s.session(p4, "2026-09-07").ticks[ana].at(-1).mark, "present");
    assert.equal(y.settle(y.clashes[0].id, "off", true, "x").why, "not_allowed");
    assert.ok(y.settle(y.clashes[0].id, "head", true, "She left at 08:10").ok);
    assert.deepEqual(s.session(p4, "2026-09-07").ticks[ana].map((x) => x.mark), ["present", "absent"]);
});
test("moving in: nothing joins while the report shows an error", () => {
    const { s, y } = make(), H = ["ref", "name", "class", "start_on", "adult", "guardian_ref", "household"], n = s.learners.length;
    const bad = y.moveIn("head", "learners", H, [["1", "Lea", "P4", "2024-09-02", "", "lea-mum", ""], ["1", "Max", "P9", "2024-13-02", "", "", ""]]);
    assert.deepEqual(bad.errors.map((e) => [e.row, e.column, e.issue]), [[2, "ref", "duplicate_ref"], [2, "start_on", "bad_date"], [2, "class", "unknown_ref"]]);
    assert.equal(s.learners.length, n);
    assert.equal(y.moveIn("head", "learners", H, [["1", "Lea", "p4", "2024-09-02", "", "lea-mum", ""], ["2", "Max", "P4", "2024-09-02", "yes", "", ""]]).n, 2);
    const M = ["learner_ref", "year", "subject", "mark"];
    assert.equal(y.checkFile("past_marks", M, [["9", "2025", "Maths", "101"]]).errors.length, 2);
    y.moveIn("head", "past_marks", M, [["1", "2025", "Maths", "78"], ["1", "2025", "Science", "83"]]);
    const lea = s.learners.find((l) => l.name === "Lea").id;
    assert.equal(y.average(lea), 8050);
    assert.equal(s.guardians.at(-1).person, "lea-mum");
});
