/** Johnny's LynkSchool tasks again, now joined with LynkInv, LynkAcademy and LynkAttend (ts/src/schoollinks.ts). Invented school and
 *  figures; every expected figure is worked by hand beside its check. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveAcademy } from "../src/academylive.js";
import { LiveInvoices } from "../src/invlive.js";
import { lkInvoicerFor } from "../src/propertylinks.js";
import { LiveFees } from "../src/schoolfees.js";
import { LiveSchoolLinks, skAcademyFor } from "../src/schoollinks.js";
import { LiveSchool } from "../src/schoollive.js";
const OFFICE = [["johnny", "head"], ["off", "office"], ["bur", "bursar"]].map(([id, role]) => ({ id, name: id, role }));
function world(classes = 1, size = 1) {
    const c = { day: "2026-09-18", t: 1000 }, s = new LiveSchool([...OFFICE, ...Array.from({ length: classes }, (_, i) => ({ id: `t${i}`, name: `t${i}`, role: "teacher" }))], () => c.day, () => ++c.t);
    const t1 = s.addTerm("johnny", "Term 1", "2026-09-07", "2026-12-18").id, t2 = s.addTerm("johnny", "Term 2", "2027-01-11", "2027-03-26").id;
    const cls = Array.from({ length: classes }, (_, i) => s.addClass("off", `Class ${i + 1}`, `t${i}`, [{ subject: "Maths", teacher: `t${i}` }]).id);
    const kids = cls.map((k, i) => Array.from({ length: size }, (_, j) => { const l = s.enrol("off", { name: `Learner ${i + 1}-${j + 1}`, adult: false, cls: k, since: "2026-09-07" }).id; s.addGuardian("off", l, `g${l}`, `h${l}`, "Mother"); return l; }));
    const f = new LiveFees(s, "USD"), inv = new LiveInvoices([{ id: "bur", name: "bur", role: "accountant" }], () => c.day);
    const A = new LiveAcademy("school", "max");
    for (const p of [{ id: "mia", name: "Mia", role: "lead" }, { id: "ada", name: "Ada", role: "author" }])
        assert.ok(A.addPerson(p).ok, p.id);
    const L = new LiveSchoolLinks(s, f, { inv: lkInvoicerFor(inv), academy: skAcademyFor(A, () => c.day) });
    return { c, s, t1, t2, cls, kids, f, inv, A, L };
}
const sum = (a) => a.reduce((x, y) => x + y, 0);
/** A LynkAcademy course with one quiz of three questions: 2 + 2 + 1 = 5 points. Its key for "b" is wrong until it is mended. */
function course(A) {
    const id = A.build("ada", { title: "Fractions", langs: ["en"], day: "2026-09-07", open: true, children: true }).id;
    const q = [["a", 2, 0], ["b", 2, 1], ["c", 1, 0]].map(([n, points, right]) => A.addQuestion("ada", id, { bank: "f", kind: "one", level: n === "a" ? "easy" : n === "b" ? "middle" : "hard", points: points, text: `Question ${n}`, options: ["yes", "no", "maybe"], right: [right] }).id);
    const lesson = A.addLesson("ada", id, { title: "Quiz", kind: "quiz", picks: [{ bank: "f", level: "easy", n: 1 }, { bank: "f", level: "middle", n: 1 }, { bank: "f", level: "hard", n: 1 }], pass: 10_000, words: { en: { title: "Quiz", body: "" } } }).id;
    const p = A.problems(id);
    assert.deepEqual(p, []);
    assert.ok(A.send("ada", id, "2026-09-07").ok);
    assert.ok(A.decide("mia", id, true, "2026-09-07").ok);
    return { id, lesson, q };
}
test("SCH-06 joined: every bill of 20 classes is in LynkInv once, with help taken off and nobody named for it, and both say the same is owed", () => {
    const { c, cls, kids, t1, f, inv, L } = world(20, 25);
    c.day = "2026-09-07";
    for (const k of cls)
        f.setPlan("bur", { cls: k, term: t1, items: [{ name: "Tuition", amount: 61_333 }, { name: "Books", amount: 7_500 }], due: "2026-09-30" });
    for (const row of kids)
        f.approveHelp(f.addHelp("bur", { learner: row[0], term: t1, kind: "bursary", from: "Hope Fund", bp: 3333 }).id, "johnny");
    for (const k of cls)
        f.billClass("bur", k, t1);
    assert.equal(L.toInv("off").why, "not_allowed");
    let r = L.toInv("bur");
    assert.deepEqual([r.bills, r.pays, r.left], [500, 0, []]);
    r = L.toInv("bur");
    assert.deepEqual([r.bills, r.pays], [0, 0], "run again, nothing twice");
    // 500 x 68,833 less 20 x 22,942 (33.33 % of 68,833, rounded down) = 34,416,500 - 458,840
    assert.equal(sum(inv.invoices.map((i) => i.total)), 33_957_660);
    assert.equal(inv.invoices.length, 500);
    assert.ok(!JSON.stringify(inv.invoices).includes("Hope Fund") && !/bursary/.test(JSON.stringify(inv.invoices)));
    kids.flat().forEach((l, i) => { if (i % 2 === 0)
        f.pay("off", `h${l}`, 30_000, "cash"); });
    assert.equal(L.toInv("bur").pays, 250);
    assert.equal(L.toInv("bur").pays, 0);
    assert.equal(sum(inv.invoices.map((i) => inv.open(i))), 33_957_660 - 7_500_000);
    assert.equal(sum(f.bills.map((b) => f.owed(b.id))), 26_457_660);
    assert.ok(f.bills.every((b) => b.invoice));
    assert.equal(L.told.filter((x) => x.event === "FeeInvoiced").length, 500);
    assert.ok(!/Learner|g\d/.test(JSON.stringify(L.told.map((x) => x.refs))), "references only");
});
test("SCH-07 joined: a payment that is only sent never reaches LynkInv; answered twice it arrives once, and what is over pays the next term", () => {
    const { cls, kids, t1, t2, f, inv, L } = world(), l = kids[0][0], h = `h${l}`;
    for (const [t, a, due] of [[t1, 50_000, "2026-09-30"], [t2, 55_000, "2027-01-31"]])
        f.setPlan("bur", { cls: cls[0], term: t, items: [{ name: "Tuition", amount: a }], due });
    f.billClass("bur", cls[0], t1);
    const a = f.pay("x", h, 30_000, "link").id, b = f.pay("x", h, 30_000, "link").id, d = f.pay("x", h, 30_000, "link").id;
    assert.deepEqual([L.toInv("bur").pays, inv.open(inv.invoices[0])], [0, 50_000]);
    f.providerAnswer(d, false);
    f.providerAnswer(b, true);
    f.providerAnswer(b, true);
    f.providerAnswer(a, true);
    f.providerAnswer(a, false);
    assert.equal(L.toInv("bur").pays, 2);
    const one = inv.invoices[0];
    assert.deepEqual([inv.open(one), inv.creditOf(one.customer, "USD")], [0, 10_000]); // 60,000 - 50,000
    f.billClass("bur", cls[0], t2);
    f.useCredit(h);
    assert.equal(L.toInv("bur").bills, 1);
    const two = inv.invoices.filter((x) => x.kind === "invoice")[1];
    assert.deepEqual([inv.open(two), f.owed(f.bills[1].id)], [45_000, 45_000], "both say the same");
});
test("SCH-04 joined: a guardian a court keeps away is never on the family's invoice", () => {
    const { s, cls, kids, t1, f, inv, L } = world(), l = kids[0][0];
    s.addGuardian("off", l, "Marc", `h${l}`, "Father");
    s.limit("johnny", l, "Marc", "no_contact", "Order 12");
    f.setPlan("bur", { cls: cls[0], term: t1, items: [{ name: "Tuition", amount: 1000 }], due: "2026-09-30" });
    f.billClass("bur", cls[0], t1);
    L.toInv("bur");
    assert.equal(inv.customers[0].name, `g${l}`);
    assert.ok(!JSON.stringify([inv.customers, inv.invoices]).includes("Marc"));
});
test("SCH-16 joined: one list of learners; a move and a leaver arrive in LynkAcademy, and nothing about why", () => {
    const { c, s, cls, kids, A, L } = world(2, 3);
    assert.equal(L.sync("t0").why, "not_allowed");
    let r = L.sync("off");
    assert.deepEqual([r.classes, r.added, r.changed], [2, 6, 0]);
    r = L.sync("off");
    assert.deepEqual([r.classes, r.added, r.changed], [0, 0, 0]);
    s.move("off", kids[0][0], cls[1]);
    c.day = "2026-10-01";
    s.leave("off", kids[1][2], c.day, "Family moved abroad");
    r = L.sync("off");
    assert.deepEqual([r.added, r.changed], [0, 2]);
    assert.equal(A.people.get(kids[0][0]).unit, cls[1]);
    assert.equal(A.people.get(kids[1][2]).left, "2026-10-01");
    assert.ok([...A.people.values()].filter((p) => p.role === "learner").every((p) => !p.adult));
    assert.ok(!/abroad|Mother/.test(JSON.stringify([...A.people.values()])));
});
test("SCH-15 joined: LynkAcademy's results come back as proposed marks, a mended key brings the better one, and a confirmed mark stays the teacher's", () => {
    const { s, t1, cls, kids, A, L } = world(1, 3), [x, y, z] = kids[0];
    L.sync("off");
    const k = course(A), at = Date.parse("2026-09-18T09:00:00Z");
    const sit = (l, a, b, d) => { assert.ok(A.start(l, k.id, "2026-09-18").ok); const t = A.sit(l, k.id, k.lesson, at, "2026-09-18").id; A.handIn(t, Object.fromEntries([a, b, d].map((v, i) => [k.q[i], { a: v, at: at + 1000 }])), at + 2000, "2026-09-18"); };
    sit(x, 0, 0, 0);
    sit(y, 1, 0, 0);
    const small = s.addWork("t0", { cls: cls[0], subject: "Maths", term: t1, title: "Wrong size", max: 10, weight: 1000 }).id, w = s.addWork("t0", { cls: cls[0], subject: "Maths", term: t1, title: "Fractions", max: 5, weight: 5000 }).id;
    assert.equal(L.results("t0", small, k.id, k.lesson).why, "max_differs", "5 points are never stretched to 10");
    assert.equal(L.results("johnny", w, k.id, k.lesson).why, "not_allowed");
    // x: 2 + 0 + 1 = 3; y: 0 + 0 + 1 = 1; z did not sit
    const r = L.results("t0", w, k.id, k.lesson);
    assert.deepEqual([r.proposed, r.none], [2, [z]]);
    assert.deepEqual([s.markOf(w, x).points, s.markOf(w, y).points, s.markOf(w, x).state], [3, 1, "proposed"]);
    assert.equal(s.subject(x, cls[0], "Maths", t1).bp, null);
    s.confirm("t0", w, y);
    // the right answer to "b" was 0 all along: x 5, y 3; y's mark is already the teacher's
    assert.equal(A.fixKey("mia", k.id, k.q[1], { right: [0] }, "2026-09-19").again, 2);
    assert.equal(L.results("t0", w, k.id, k.lesson).proposed, 1);
    assert.deepEqual([s.markOf(w, x).points, s.markOf(w, y).points], [5, 1]);
    assert.equal(L.results("t0", w, k.id, k.lesson).proposed, 0);
});
test("SCH-02 joined: checked in at the door through LynkAttend, 500 learners are present, and the rest wait for the teacher, never absent by themselves", () => {
    const { s, cls, kids, L } = world(20, 25), day = "2026-09-18";
    let marked = 0;
    cls.forEach((k, i) => { const r = L.attended(`t${i}`, k, day, 1, kids[i].slice(0, 24).concat(kids[(i + 1) % 20][0]), "lynkattend"); marked += r.marked; assert.deepEqual(r.left, [kids[i][24]]); });
    assert.equal(marked, 480);
    assert.equal(L.attended("t0", cls[0], day, 1, kids[0], "lynkattend").marked, 1, "the last one came late to the door");
    assert.equal(L.attended("t1", cls[0], day, 2, kids[0], "lynkattend").why, "not_allowed");
    assert.equal(sum(kids.flat().map((l) => s.here(l, day, day).absent)), 0);
    assert.equal(s.open(cls[1], day).length, 1);
    assert.deepEqual({ event: L.told[0].event, refs: L.told[0].refs }, { event: "LessonAttended", refs: { class: "Class 1", present: 24, absent: 0 } });
    assert.ok(!/Learner/.test(JSON.stringify(L.told)) && kids.flat().every((l) => !JSON.stringify(L.told.map((x) => x.refs)).includes(`"${l}"`)), "counts, never a learner");
});
