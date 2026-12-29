import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveBank } from "../src/schoolbank.js";
import { LiveSchool } from "../src/schoollive.js";
/** Contoso School, invented: Tia teaches maths in 4A, Uma in 4B, Ben science. Head Ama, office Omar. */
const world = (extra = {}) => {
    let day = "2026-11-20";
    const S = new LiveSchool([["ama", "head"], ["omar", "office"], ["tia", "teacher"], ["uma", "teacher"], ["ben", "teacher"]].map(([id, role]) => ({ id: id, name: id, role: role })), () => day, () => 0);
    const term = S.addTerm("ama", "Term 1", "2026-09-01", "2026-12-18").id, a = S.addClass("omar", "4A", "tia", [{ subject: "Maths", teacher: "tia" }, { subject: "Science", teacher: "ben" }]).id, b = S.addClass("omar", "4B", "uma", [{ subject: "Maths", teacher: "uma" }]).id;
    const kid = (n, c = a) => S.enrol("omar", { name: n, adult: false, cls: c, since: "2026-09-01" }).id, B = new LiveBank(S, (l) => extra[S.learner(l).name] ?? 0);
    const fr = (text, right) => B.add("tia", { subject: "Maths", bank: "Fractions", kind: "one", level: "easy", points: 2, text, options: ["1/2", "1/3", "1/4"], right: [right] }).id;
    return { S, B, term, a, b, kid, fr };
};
const MIN = 60, T0 = 1_000_000;
/** Three fraction questions of 2 points (2 drawn), "which are even" for 3 points, one open question for 5: 2 x 2 + 3 + 5 = 12 points. */
const bank = (w) => {
    const f = [w.fr("Half of one?", 0), w.fr("A third of one?", 1), w.fr("A quarter of one?", 2)];
    const m = w.B.add("tia", { subject: "Maths", bank: "Numbers", kind: "many", level: "middle", points: 3, text: "Which are even?", options: ["2", "3", "4", "6"], right: [0, 2, 3] }).id, o = w.B.add("tia", { subject: "Maths", bank: "Reasons", kind: "open", level: "hard", points: 5, text: "Why is 1/3 more than 1/4?" }).id;
    return { f, m, o, all: [...f, m, o] };
};
const picks = [{ bank: "Fractions", level: null, n: 2 }, { bank: "Numbers", level: null, n: 1 }, { bank: "Reasons", level: null, n: 1 }];
test("a question is written by a teacher of the subject, checked by somebody else, and never changed afterwards", () => {
    const w = world(), { B } = w, { all } = bank(w);
    assert.equal(B.add("ben", { subject: "Maths", bank: "x", kind: "open", level: "easy", points: 1, text: "Why?" }).why, "not_allowed");
    assert.equal(B.add("tia", { subject: "Maths", bank: "x", kind: "one", level: "easy", points: 1, text: "Which?", options: ["a", "a"], right: [0] }).why, "question", "two choices that say the same");
    assert.equal(B.add("uma", { subject: "Maths", bank: "x", kind: "open", level: "easy", points: 1, text: "half OF one?" }).why, "same_question");
    assert.equal(B.check("tia", all[0]).why, "own");
    assert.equal(B.check("ben", all[0]).why, "not_allowed");
    assert.equal(B.check("omar", all[0]).why, "not_allowed");
    assert.ok(B.check("uma", all[0]).ok);
    assert.ok(B.check("ama", all[1]).ok);
    assert.equal(B.check("ama", all[1]).why, "state");
    assert.deepEqual(B.topics("Maths"), [{ topic: "Fractions", ready: 2, waiting: 1 }, { topic: "Numbers", ready: 0, waiting: 1 }, { topic: "Reasons", ready: 0, waiting: 1 }]);
    // what LynkAssist drafted waits for a person; the teacher who asked for it may be that person, because they did not write it
    const d = B.add("tia", { subject: "Maths", bank: "Fractions", kind: "yes_no", level: "easy", points: 2, text: "Is 1/2 more than 1/3?", right: [0] }, "lynkassist").id;
    assert.equal(B.question(d).ok, null);
    assert.ok(B.check("tia", d).ok);
});
test("each learner's own fair paper, extra time, answers sent late from a device without internet, and a mark that waits for the teacher", () => {
    const w = world({ Max: 2500 }), { S, B, a, term } = w, zoe = w.kid("Zoe"), max = w.kid("Max"), tom = w.kid("Tom", w.b), { m, o, all } = bank(w);
    const work = S.addWork("tia", { cls: a, subject: "Maths", term, title: "Quiz 1", max: 12, weight: 10_000 }).id, d = { work, picks, minutes: 30, from: T0, to: T0 + 100 * MIN };
    assert.equal(B.make("tia", d).why, "bank_small", "nothing is checked yet");
    for (const q of all)
        B.check("ama", q);
    assert.equal(B.make("uma", d).why, "not_allowed");
    assert.equal(B.make("tia", { ...d, picks: [picks[0]] }).why, "max_differs", "4 points for a work of 12");
    const p = B.make("tia", d).id;
    assert.equal(B.make("tia", d).why, "work_used");
    assert.equal(B.start(p, tom, T0).why, "no_learner");
    assert.equal(B.start(p, zoe, T0 - 1).why, "not_open");
    assert.ok(B.start(p, zoe, T0).ok);
    assert.ok(B.start(p, max, T0 + MIN).ok);
    // 30 minutes and 25 % more: 37.5, so 38
    assert.equal(B.sitting(p, zoe).ends, T0 + 30 * MIN);
    assert.equal(B.sitting(p, max).ends, T0 + 39 * MIN);
    B.start(p, zoe, T0 + 9 * MIN);
    assert.equal(B.sitting(p, zoe).ends, T0 + 30 * MIN, "opening it again gives no more time");
    const sheet = B.sheet(p, zoe);
    assert.equal(sheet.length, 4);
    assert.equal(sheet.reduce((n, q) => n + q.points, 0), 12);
    assert.ok(!/"right"|"ok"|"by"|"level"/.test(JSON.stringify(sheet)));
    // Zoe: one fraction right (2), one wrong (0); even: 2 and 4, not 6 = 2 of 3 points; the open one waits. The answer to the open one was given at minute 31 of 30 for the wrong question only.
    const [f1, f2] = sheet.filter((q) => q.kind === "one").map((q) => q.id), right = (id) => B.question(id).right[0];
    assert.ok(B.handIn(p, zoe, { [f1]: { a: right(f1), at: T0 + 5 * MIN }, [f2]: { a: right(f2), at: T0 + 31 * MIN }, [m]: { a: [0, 2], at: T0 + 9 * MIN }, [o]: { a: "Bigger parts", at: T0 + 20 * MIN } }, T0 + 300 * MIN).ok);
    assert.deepEqual(B.sitting(p, zoe).late, [f2]);
    assert.equal(B.sitting(p, zoe).points, null);
    assert.equal(S.markOf(work, zoe), undefined, "nothing is proposed while an answer waits for the teacher");
    assert.equal(B.handIn(p, zoe, { [f2]: { a: right(f2), at: T0 + MIN } }, T0).id, "again");
    assert.equal(B.sitting(p, zoe).answers[f2], undefined);
    assert.deepEqual(B.waiting(p).map((x) => [x.learner, x.answer, x.of]), [[zoe, "Bigger parts", 5]]);
    assert.equal(B.give("ben", p, zoe, o, 4).why, "not_allowed");
    assert.equal(B.give("tia", p, zoe, o, 6).why, "points");
    assert.ok(B.give("tia", p, zoe, o, 4).ok);
    // 2 + 0 + 2 + 4 = 8 of 12
    assert.deepEqual([S.markOf(work, zoe).state, S.markOf(work, zoe).points], ["proposed", 8]);
    assert.equal(S.subject(zoe, a, "Maths", term).bp, null, "a proposed mark counts for nothing");
    assert.ok(S.confirm("tia", work, zoe).ok);
    assert.equal(S.subject(zoe, a, "Maths", term).bp, 6667);
    assert.equal(B.back(p, zoe), null, "right answers only once the paper is closed");
    assert.ok(B.close("tia", p).ok);
    assert.equal(B.start(p, w.kid("Lea"), T0 + 2 * MIN).why, "not_open");
    assert.deepEqual(B.back(p, zoe).map((x) => x.points).sort(), [0, 2, 2, 4]);
});
test("a wrong question gives its points to everyone who had it, nobody loses a mark, and a confirmed one waits for the teacher", () => {
    const w = world(), { S, B, a, term } = w, kids = Array.from({ length: 21 }, (_, i) => w.kid(`L${i}`));
    const f = [w.fr("Half of one?", 0), w.fr("A third of one?", 2)];
    for (const q of f)
        B.check("ama", q);
    const work = S.addWork("tia", { cls: a, subject: "Maths", term, title: "Quiz 2", max: 4, weight: 10_000 }).id, p = B.make("tia", { work, picks: [{ bank: "Fractions", level: null, n: 2 }], minutes: 10, from: T0, to: T0 + 60 * MIN }).id;
    // everybody knows a half is choice 0 and answers a third with choice 1, but the key says 2; two pressed 2 by luck
    kids.forEach((l, i) => { B.start(p, l, T0); B.handIn(p, l, { [f[0]]: { a: 0, at: T0 + 1 }, [f[1]]: { a: i < 2 ? 2 : 1, at: T0 + 1 } }, T0 + 2); });
    // 2 of 21 right: 952 in ten-thousandths, under 2000, so it is one to look at; the other question is not
    assert.deepEqual(B.odd(p).map((x) => [x.question, x.n, x.right_bp]), [[f[1], 21, 952]]);
    assert.deepEqual([S.markOf(work, kids[0]).points, S.markOf(work, kids[5]).points], [4, 2]);
    S.confirm("tia", work, kids[5]);
    assert.equal(B.drop("tia", p, f[1], " ").why, "reason_missing");
    assert.equal(B.drop("ben", p, f[1], "Wrong key").why, "not_allowed");
    const r = B.drop("tia", p, f[1], "Wrong key");
    assert.deepEqual([r.again, r.confirmed], [21, [kids[5]]]);
    assert.deepEqual([S.markOf(work, kids[0]).points, S.markOf(work, kids[6]).points, S.markOf(work, kids[5]).points], [4, 4, 2]);
    assert.equal(B.sitting(p, kids[5]).points, 4);
    assert.deepEqual(B.odd(p), []);
    assert.ok(B.retire("tia", f[1]).ok);
    assert.equal(B.paper(p).bank.length, 2, "the paper keeps its own copy");
});
