/** Johnny's SCH-01 to SCH-20 (section 9B, beat the leader for LynkSchool): twenty days of work at the invented sample school, School of
 *  Fine Art, from one child's whole year to a school of 2,500 learners, on LynkSchool alone. Every expected figure is worked by hand
 *  beside it (TST-001). Money is whole francs; marks are hundredths of a percent. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSchool } from "../src/schoollive.js";
import { LiveAdmissions } from "../src/schooladmit.js";
import { LiveFees } from "../src/schoolfees.js";
import { LiveSchoolCare } from "../src/schoolcare.js";
import { LiveTimetable } from "../src/schooltime.js";
import { LiveSchoolYears } from "../src/schoolyears.js";
import { LiveFamilies } from "../src/schoolfamilies.js";
import { LiveRota } from "../src/schoolrota.js";
import { LiveSchoolLife } from "../src/schoollife.js";
import { LiveSchoolPaths } from "../src/schoolpaths.js";
import { LiveSchoolPublic } from "../src/schoolpublic.js";
import { LiveSchoolWide, swdTeachers } from "../src/schoolwide.js";
import { LiveSchoolBetter, sbtAverages } from "../src/schoolbetter.js";
import { saAnswer, saToday } from "../src/schoolassist.js";
import { LiveTeaching } from "../src/schoolteach.js";
const OFFICE = [["johnny", "head"], ["own", "owner"], ["off", "office"], ["bur", "bursar"], ["nur", "nurse"], ["cou", "counsellor"], ["dri", "driver"]].map(([id, role]) => ({ id, name: id, role }));
const DAYS = ["2026-09-07", "2026-09-08", "2026-09-09", "2026-09-10", "2026-09-11", "2026-09-14", "2026-09-15", "2026-09-16", "2026-09-17", "2026-09-18"];
/** `classes` classes of `size` learners, each with its own teacher who teaches Maths; guardians are "g<learner>" in home "h<learner>". */
function world(classes = 1, size = 1) {
    const c = { day: "2026-09-18", t: 1000, code: 0 }, told = [];
    const staff = [...OFFICE, ...Array.from({ length: classes }, (_, i) => ({ id: `t${i}`, name: `t${i}`, role: "teacher" }))];
    const s = new LiveSchool(staff, () => c.day, () => ++c.t, (p, l, d) => told.push(`${p}:${l}:${d}`));
    const t1 = s.addTerm("johnny", "Term 1", "2026-09-07", "2026-12-18").id, t2 = s.addTerm("johnny", "Term 2", "2027-01-11", "2027-03-26").id;
    const cls = Array.from({ length: classes }, (_, i) => s.addClass("off", `Class ${i + 1}`, `t${i}`, [{ subject: "Maths", teacher: `t${i}` }]).id);
    const kids = cls.map((k, i) => Array.from({ length: size }, (_, j) => { const l = s.enrol("off", { name: `Learner ${i + 1}-${String(j + 1).padStart(3, "0")}`, adult: false, cls: k, since: "2026-09-07" }).id; s.addGuardian("off", l, `g${l}`, `h${l}`, "Mother"); return l; }));
    const care = new LiveSchoolCare(s, (p, w, l) => told.push(`${p}:${w}:${l}`)), y = new LiveSchoolYears(s, care, "School of Fine Art", () => `SFA2-${String(++c.code).padStart(4, "0")}-QRST`);
    const exam = (i, term, max = 100) => s.addWork(`t${i}`, { cls: cls[i], subject: "Maths", term, title: "Exam", max, weight: 10_000 }).id;
    return { c, s, told, t1, t2, cls, kids, care, y, exam };
}
const sum = (a) => a.reduce((x, y) => x + y, 0);
test("SCH-01: one child's whole year, from the form to the next class", () => {
    const { c, s, t1, t2, cls, care, y, exam } = world(2, 0);
    c.day = "2026-09-07";
    const a = new LiveAdmissions(s), f = new LiveFees(s, "XAF"), r = a.open("johnny", { name: "Entry", cls: cls[0], places: 1, from: c.day, to: "2026-09-30", order: ["date_applied"] }).id;
    const k = a.apply(r, "mum", [{ name: "Zoe" }]).id;
    a.offer("johnny", k, 5);
    const zoe = a.answer("mum", k, true).id;
    f.setPlan("bur", { cls: cls[0], term: t1, items: [{ name: "Tuition", amount: 90_000 }], due: "2026-09-30" });
    f.billClass("bur", cls[0], t1);
    f.pay("off", "mum", 40_000, "cash");
    s.tick("t0", cls[0], c.day, zoe, "present");
    const w1 = exam(0, t1), w2 = exam(0, t2);
    s.mark("t0", w1, zoe, 64);
    s.publish(s.draft("t0", zoe, t1, "A good start").id, "johnny");
    assert.equal(s.view("mum", zoe).cards.length, 1, "50,000 still owed keeps nothing back");
    c.day = "2027-03-26";
    s.mark("t0", w2, zoe, 71);
    s.publish(s.draft("t0", zoe, t2, "Better still").id, "johnny");
    assert.equal(f.statement("mum").late, 50_000);
    assert.ok(y.closeYear("johnny", zoe, "2026-2027", [t1, t2], "up", cls[1]).ok);
    assert.equal(y.average(zoe), 6750);
    assert.equal(s.learner(zoe).cls, cls[1]); // (64 + 71) / 2 = 67.5
    assert.ok(care.goHome("off", zoe, "mum").ok);
    assert.equal(y.check(y.issue("johnny", zoe, "mum").code).valid, true);
});
test("SCH-02: 2,500 learners, ten days, 25,000 ticks that add up", () => {
    const { s, told, cls, kids, t1 } = world(100, 25);
    let n = 0;
    for (const d of DAYS)
        kids.forEach((row, i) => row.forEach((l, j) => { const m = j === 0 ? "absent" : j === 1 ? "late" : j === 2 && d === DAYS[0] ? "excused" : "present"; assert.ok(s.tick(`t${i}`, cls[i], d, l, m, m === "excused" ? "Hospital" : "").ok); n++; }));
    assert.equal(n, 25_000);
    const h = kids.flat().map((l) => s.here(l, "2026-09-07", "2026-09-18"));
    // each class each day: 1 away, 1 late, 23 present; 100 excused on the first day only
    assert.deepEqual([sum(h.map((x) => x.absent)), sum(h.map((x) => x.late)), sum(h.map((x) => x.excused)), sum(h.map((x) => x.here))], [1000, 1000, 100, 23_900]);
    assert.equal(told.length, 1000);
    assert.equal(s.toCheck(t1).length, 100);
    assert.ok(s.toCheck(t1).every((x) => x.why === "in_a_row" && x.n === 10));
    assert.deepEqual(DAYS.flatMap((d) => cls.flatMap((k) => s.open(k, d))), []);
});
test("SCH-03: five pieces of work with odd maximums, against the exact fraction", () => {
    const { s, cls, kids, t1 } = world(1, 2), [a, b] = kids[0];
    const W = [[7, 5, 1500], [13, 11, 1500], [45, 32, 2000], [60, 47, 2000], [120, 101, 3000]];
    W.forEach(([max, got, weight], i) => { const w = s.addWork("t0", { cls: cls[0], subject: "Maths", term: t1, title: `W${i}`, max, weight }).id; s.mark("t0", w, a, got); if (i !== 1)
        s.mark("t0", w, b, got);
    else
        s.mark("t0", w, b, null, "Away for the national team"); });
    // 5/7 x .15 + 11/13 x .15 + 32/45 x .2 + 47/60 x .2 + 101/120 x .3 = .1071429 + .1269231 + .1422222 + .1566667 + .2525 = .7854549
    assert.equal(s.subject(a, cls[0], "Maths", t1).bp, 7855);
    // without the second: .6585318 of .85 = .7747433
    assert.equal(s.subject(b, cls[0], "Maths", t1).bp, 7747);
});
test("SCH-04: a court order in the middle of the term holds everywhere at once", () => {
    const { c, s, told, cls, kids, t1, care, y, exam } = world(1, 1), l = kids[0][0], mum = `g${l}`;
    s.addGuardian("off", l, "dad", "h-dad", "Father");
    care.name("dad", l, "aunt");
    s.tick("t0", cls[0], DAYS[0], l, "absent");
    assert.equal(told.length, 2);
    s.mark("t0", exam(0, t1), l, 80);
    s.publish(s.draft("t0", l, t1, "Good").id, "johnny");
    assert.ok(s.view("dad", l));
    assert.ok(s.limit("johnny", l, "dad", "no_contact", "Family court, 9 September").ok);
    told.length = 0;
    s.tick("t0", cls[0], DAYS[3], l, "absent");
    assert.deepEqual(told, [`${mum}:${l}:${DAYS[3]}`]);
    assert.equal(s.view("dad", l), null);
    assert.ok(!care.mayCollect(l, "dad"));
    assert.ok(!care.mayCollect(l, "aunt"));
    assert.equal(care.goHome("off", l, "aunt").why, "may_not_collect");
    assert.equal(care.agree("dad", l, "health").why, "not_allowed");
    assert.equal(y.pack("johnny", l, "Lake School", "dad", false).why, "not_agreed");
    assert.equal(new LiveFees(s, "XAF").statement("dad"), null);
    assert.ok(!JSON.stringify(s.view(mum, l)).includes("court"));
    s.limit("johnny", l, "dad", "none", "Order lifted, 1 October");
    assert.ok(s.view("dad", l));
    assert.ok(c);
});
test("SCH-05: 800 children for 120 places, in the published order to the last one", () => {
    const { c, s, cls } = world(1, 0);
    c.day = "2026-09-07";
    const a = new LiveAdmissions(s);
    const r = a.open("johnny", { name: "Entry", cls: cls[0], places: 120, from: "2026-09-07", to: "2026-09-11", order: ["sibling", "distance"] }).id;
    // every tenth has a sibling here (80); child i lives 10 x (800 - i) metres away, so the last to apply lives nearest
    const id = Array.from({ length: 800 }, (_, i) => a.apply(r, `p${i}`, [{ name: `Child ${i}`, facts: { sibling: i % 10 === 0, distance_m: 10 * (800 - i) } }]).id);
    for (let i = 0; i < 120; i++)
        assert.ok(a.offer("johnny", a.list(r)[0].child.id, 7).ok);
    assert.equal(a.offer("johnny", a.list(r)[0].child.id, 7).why, "no_place");
    const got = new Set(a.children.filter((x) => x.state === "offered").map((x) => x.id));
    assert.ok(id.every((x, i) => i % 10 !== 0 || got.has(x)));
    // the 40 other places: the nearest without a sibling, counting down from 799 and skipping 790, 780, 770, 760
    assert.deepEqual([799, 756, 755].map((i) => got.has(id[i])), [true, true, false]);
    a.children.filter((x) => x.state === "applied").forEach((x) => a.wait("johnny", x.id));
    assert.equal(a.number(id[755]), 1);
    assert.equal(a.number(id[1]), 680);
    for (let i = 0; i < 800; i++)
        if (got.has(id[i]) && i % 40 !== 0)
            a.answer(`p${i}`, id[i], true); // 20 families never answer
    c.day = "2026-09-15";
    assert.equal(a.free(r), 20);
    assert.equal(s.roll(cls[0]).length, 100);
    for (let i = 0; i < 20; i++)
        assert.ok(a.offer("johnny", a.list(r)[0].child.id, 7).ok);
    assert.equal(a.free(r), 0);
});
test("SCH-06: 2,500 bills, help and part payments add up to the franc", () => {
    const { c, s, cls, kids, t1 } = world(50, 50);
    c.day = "2026-09-07";
    const f = new LiveFees(s, "XAF");
    cls.forEach((k) => f.setPlan("bur", { cls: k, term: t1, items: [{ name: "Tuition", amount: 61_333 }, { name: "Books", amount: 7_500 }], due: "2026-09-30" }));
    kids.forEach((row) => { f.addHelp("bur", { learner: row[0], term: t1, kind: "bursary", from: "School", bp: 3333 }); });
    f.help.forEach((h) => f.approveHelp(h.id, "johnny"));
    cls.forEach((k) => assert.equal(f.billClass("bur", k, t1).made.length, 50));
    // 68,833 each; 50 bursaries of 33.33 %: 22,942.04, rounded down to 22,942. 2,500 x 68,833 - 50 x 22,942 = 172,082,500 - 1,147,100
    assert.equal(sum(f.bills.map((b) => b.total)), 170_935_400);
    f.inParts("bur", f.bills[1].id, ["2026-09-30", "2026-10-30", "2026-11-30"]);
    assert.deepEqual(f.bills[1].parts.map((p) => p.amount), [22_945, 22_944, 22_944]);
    kids.flat().forEach((l, i) => { if (i % 2 === 0)
        f.pay("off", `h${l}`, 30_000, "cash"); });
    const e = f.forecast();
    assert.equal(e.late, 0);
    assert.equal(sum(e.days.map((d) => d.amount)), 170_935_400 - 1250 * 30_000);
    assert.deepEqual(e.days.map((d) => d.due), ["2026-09-30", "2026-10-30", "2026-11-30"]);
    c.day = "2026-10-01";
    assert.equal(f.forecast().late, 170_935_400 - 37_500_000 - 45_888); // all but the two later parts
});
test("SCH-07: the provider answers twice, late and out of order, and nothing is counted twice", () => {
    const { s, cls, kids, t1, t2 } = world(1, 1), l = kids[0][0], h = `h${l}`, f = new LiveFees(s, "XAF");
    for (const [t, a, due] of [[t1, 50_000, "2026-09-30"], [t2, 55_000, "2027-01-31"]])
        f.setPlan("bur", { cls: cls[0], term: t, items: [{ name: "Tuition", amount: a }], due });
    f.billClass("bur", cls[0], t1);
    const a = f.pay("x", h, 30_000, "link").id, b = f.pay("x", h, 30_000, "link").id, d = f.pay("x", h, 30_000, "link").id;
    f.providerAnswer(d, false);
    f.providerAnswer(b, true);
    f.providerAnswer(b, true);
    f.providerAnswer(a, true);
    f.providerAnswer(a, false);
    f.providerAnswer(d, true);
    assert.deepEqual([f.owed(f.bills[0].id), f.credit(h)], [0, 10_000]);
    assert.deepEqual(f.pays.map((p) => p.state), ["confirmed", "confirmed", "failed"]);
    f.billClass("bur", cls[0], t2);
    f.useCredit(h);
    assert.deepEqual([f.owed(f.bills[1].id), f.credit(h), f.statement(`g${l}`).paid], [45_000, 0, 60_000]);
});
/** A school of `n` classes where the same five teachers teach five subjects. */
function teaching(n, days = 5, periods = 6) {
    const T = ["ta", "tb", "tc", "td", "te"], S = ["Maths", "Reading", "Science", "Art", "Sport"];
    const s = new LiveSchool([...OFFICE, ...[...T, "spare1", "spare2"].map((id) => ({ id, name: id, role: "teacher" }))], () => "2026-09-07", () => 1);
    s.addTerm("johnny", "Term 1", "2026-09-07", "2026-12-18");
    const cls = Array.from({ length: n }, (_, i) => s.addClass("off", `Class ${i + 1}`, T[i % 5], S.map((subject, j) => ({ subject, teacher: T[j] }))).id);
    cls.forEach((c, i) => { for (let j = 0; j < 30; j++)
        s.enrol("off", { name: `L${i}-${j}`, adult: false, cls: c }); });
    const t = new LiveTimetable(s, days, periods);
    return { s, t, cls, S, T };
}
test("SCH-08: 125 lessons for five classes and five teachers in one week, with nothing twice at once", () => {
    const { t, cls, S } = teaching(5);
    for (let i = 1; i <= 5; i++)
        t.addRoom("off", `R${i}`, 32);
    const needs = cls.flatMap((c) => S.map((subject) => ({ cls: c, subject, per_week: 5, kind: "class" }))); // each teacher 25 of 30 periods
    assert.ok(t.propose("off", needs).ok);
    const l = t.tables[0].lessons;
    assert.equal(l.length, 125);
    assert.deepEqual(t.clashes(l), []);
    for (const c of cls)
        for (const x of S)
            assert.equal(new Set(l.filter((y) => y.cls === c && y.subject === x).map((y) => y.day)).size, 5, "each subject once a day");
    assert.ok(t.approve(t.tables[0].id, "johnny").ok);
    assert.equal(t.day("2026-09-07", { cls: cls[0] }).length, 5);
    assert.deepEqual(t.day("2026-09-12", { cls: cls[0] }), []);
});
test("SCH-09: a week that cannot work says exactly how many lessons are too many", () => {
    const { t, cls } = teaching(5, 5, 4);
    t.addRoom("off", "R1", 32);
    t.addRoom("off", "R2", 32);
    t.addRoom("off", "Small", 20);
    const r = t.propose("off", cls.map((c) => ({ cls: c, subject: "Maths", per_week: 5, kind: "class" }))); // 25 Maths lessons, one teacher, 20 periods
    assert.equal(r.why, "does_not_fit");
    assert.equal(sum(r.left.map((x) => x.missing)), 5);
    assert.equal(t.tables.length, 0);
});
test("SCH-10: two teachers away on one day are covered without anyone being in two rooms", () => {
    const { t, cls, S } = teaching(5);
    for (let i = 1; i <= 5; i++)
        t.addRoom("off", `R${i}`, 32);
    t.propose("off", cls.flatMap((c) => S.map((subject) => ({ cls: c, subject, per_week: 5, kind: "class" }))));
    t.approve(t.tables[0].id, "johnny");
    t.teacherAway("off", "ta", "2026-09-14");
    t.teacherAway("off", "tb", "2026-09-14");
    assert.equal(t.covers.length, 10); // five lessons a day each
    for (const c of t.covers)
        if (c.cover)
            assert.ok(t.confirmCover(c.id, "johnny").ok);
    assert.ok(t.covers.every((c) => c.cover !== "ta" && c.cover !== "tb"));
    const at = t.covers.filter((c) => c.by).map((c) => `${c.cover}:${c.lesson.period}`);
    assert.equal(new Set(at).size, at.length);
    const busy = t.now().lessons.filter((l) => l.day === 0).map((l) => `${l.teacher}:${l.period}`);
    assert.ok(at.every((x) => !busy.includes(x)));
    assert.equal(at.length, 10, "two spare teachers and the free periods of the others are enough");
});
test("SCH-11: 180 learners, three papers, and no two neighbours with the same one", () => {
    const { t, s } = teaching(6);
    t.addRoom("off", "Hall", 180);
    const D = { date: "2026-09-14", from: 540, room: "Hall" };
    const extra = s.roll(s.classes[0].id).slice(0, 3);
    extra.forEach((l) => t.arrange("johnny", l.id, 2500, false));
    ["A", "B", "C"].forEach((p, i) => assert.ok(t.addExam("off", { ...D, paper: p, minutes: 100, takers: [...s.roll(s.classes[2 * i].id), ...s.roll(s.classes[2 * i + 1].id)].map((l) => l.id) }).ok));
    const x = t.seating("Hall", D.date, 540, 12);
    assert.equal(x.seats.length, 180);
    assert.equal(x.beside, 0);
    assert.equal(new Set(x.seats.map((q) => `${q.row}:${q.seat}`)).size, 180);
    assert.equal(x.seats.filter((q) => q.minutes === 125).length, 3);
    assert.equal(Math.max(...x.seats.map((q) => q.row)), 15);
    assert.equal(t.addExam("off", { ...D, paper: "D", from: 660, minutes: 30, takers: [extra[0].id] }).why, "two_at_once"); // 540 + 125 = 665
    assert.ok(t.addExam("off", { ...D, paper: "D", from: 665, minutes: 30, takers: [extra[0].id] }).ok);
});
test("SCH-12: a fire drill with 600 inside, on three devices with no internet", () => {
    const { c, s, care, cls, kids } = world(20, 30);
    kids.forEach((row, i) => row.forEach((l, j) => s.tick(`t${i}`, cls[i], c.day, l, j < 28 ? "present" : "absent"))); // 560 here
    care.goHome("off", kids[0][0], `g${kids[0][0]}`);
    for (let i = 0; i < 20; i++)
        care.staffIn(`t${i}`, true);
    const v = Array.from({ length: 21 }, (_, i) => care.visitIn("off", `V${i}`, "johnny").id);
    const e = care.startRoll("t3").id, list = care.rolls[0].list;
    assert.equal(list.length, 559 + 20 + 21);
    const ids = list.map((x) => x.id), miss = ids[100];
    for (const [n, d] of ["t1", "t2", "off"].entries())
        ids.forEach((x, i) => { if (x !== miss && (i % 3 === n || i % 7 === 0))
            care.found(e, d, x, 5000 - n); });
    assert.deepEqual(care.missing(e), [miss]);
    assert.equal(care.endRoll(e, "t3").why, "not_allowed");
    assert.equal(care.endRoll(e, "johnny").why, "still_missing");
    assert.equal(list[21].found.t, 4998, "seen by two devices: the first time stays");
    assert.ok(v.length);
    assert.ok(care.endRoll(e, "johnny", "With the nurse, spoken to by phone").ok);
});
test("SCH-13: forty children on a bus and one asleep on the back seat", () => {
    const { c, care, kids, told } = world(1, 40), k = kids[0], r = care.addRoute("off", "East", ["A", "B", "C", "D"]).id;
    k.forEach((l, i) => { care.agree(`g${l}`, l, "bus"); assert.ok(care.addRider("off", r, l, i % 4, i % 4 === 3).ok); });
    const t = care.startTrip("dri", r, "home").id;
    k.slice(0, 38).forEach((l) => care.getOn(t, "dri", l));
    assert.deepEqual(care.notOn(t), k.slice(38));
    k.slice(0, 37).forEach((l, i) => assert.ok(care.getOff(t, "dri", l, i % 4 === 3 ? "" : `g${l}`).ok));
    assert.deepEqual(care.onBoard(t), [k[37]]);
    assert.equal(care.endTrip(t, "dri", true).why, "someone_on_board");
    c.t += 5400 + 900;
    assert.deepEqual(care.forgotten(5400), [t]);
    assert.equal(care.getOff(t, "dri", k[37], "neighbour").why, "may_not_collect");
    care.getOff(t, "dri", k[37], `g${k[37]}`);
    assert.ok(care.endTrip(t, "dri", true).ok);
    assert.equal(told.filter((x) => x.includes(":on_bus:")).length, 38);
    assert.equal(told.filter((x) => x.includes(":off_bus:")).length, 38);
});
test("SCH-14: lunch for 300 with twelve allergies and free meals nobody can see", () => {
    const { c, s, care, kids } = world(10, 30), all = kids.flat();
    all.forEach((l, i) => { if (i % 25 === 0) {
        care.agree(`g${l}`, l, "health");
        care.addNote("nur", { learner: l, kind: "allergy", what: "Egg", act: "No egg", foods: ["egg"] });
    } if (i % 4 === 0)
        care.setFree("bur", l, true); });
    const no = all.filter((l) => care.serve("off", l, "lunch", ["rice", "Egg "]).why === "must_not_eat");
    assert.equal(no.length, 12);
    no.forEach((l) => assert.ok(care.serve("off", l, "lunch", ["rice", "beans"]).ok));
    assert.deepEqual(care.mealTotals(c.day, c.day), { served: 300, free: 75 });
    assert.deepEqual(Object.keys(care.counter(all[0], "lunch", ["rice"])).sort(), ["again", "avoid", "serve"]);
    assert.ok(care.counter(all[1], "lunch", ["rice"]).again);
    assert.equal(care.setFree("t0", all[0], true).why, "not_allowed");
    assert.ok(s);
});
test("SCH-15: a wrong answer key found after thirty report cards went out", () => {
    const { s, t1, kids, exam } = world(1, 30), k = kids[0], w = exam(0, t1, 40);
    k.forEach((l, i) => s.mark("t0", w, l, 10 + i));
    k.forEach((l) => assert.ok(s.publish(s.draft("t0", l, t1, "See the marks").id, "johnny").ok));
    assert.equal(s.mark("t0", w, k[0], 12).why, "reason_missing");
    k.forEach((l, i) => assert.ok(s.mark("t0", w, l, Math.min(40, 12 + i), "", "Question 7 had the wrong key").ok));
    k.forEach((l) => { const d = s.draft("t0", l, t1, "See the marks", "Question 7 had the wrong key").id; assert.ok(s.publish(d, "own").ok); });
    assert.equal(s.cards.filter((x) => x.state === "replaced").length, 30);
    assert.equal(s.cards.filter((x) => x.state === "published" && x.version === 2).length, 30);
    assert.ok(s.cards.every((x) => s.unchanged(x.id)));
    assert.deepEqual([s.card(k[0], t1).subjects[0].bp, s.card(k[29], t1).subjects[0].bp], [3000, 10_000]); // 12 of 40; 41 held to 40 of 40
    assert.deepEqual(s.markOf(w, k[0]).was.map((x) => [x.points, x.reason]), [[10, "Question 7 had the wrong key"]]);
});
test("SCH-16: a learner changes school twice and the record arrives whole", () => {
    const A = world(2, 1), B = world(2, 0), C = world(2, 0), l = A.kids[0][0];
    A.s.mark("t0", A.exam(0, A.t1), l, 70);
    A.s.publish(A.s.draft("t0", l, A.t1, "Good").id, "johnny");
    A.y.closeYear("johnny", l, "2026", [A.t1], "up", A.cls[1]);
    const l2 = B.y.takeIn("johnny", A.y.pack("johnny", l, "B", `g${l}`, false).pack, B.cls[0], `g${l}`).id;
    B.s.mark("t0", B.exam(0, B.t1), l2, 85);
    B.s.publish(B.s.draft("t0", l2, B.t1, "Good").id, "johnny");
    B.y.closeYear("johnny", l2, "2027", [B.t1], "up", B.cls[1]);
    const p = B.y.pack("johnny", l2, "C", `g${l}`, false).pack, bad = structuredClone(p);
    bad.years[0].subjects[0].bp = 9900;
    assert.equal(C.y.takeIn("johnny", bad, C.cls[0], "g").why, "changed_on_the_way");
    const l3 = C.y.takeIn("johnny", p, C.cls[0], `g${l}`).id;
    assert.deepEqual(C.y.history(l3).map((x) => [x.year, x.subjects[0].bp]), [["2026", 7000], ["2027", 8500]]);
    assert.equal(C.y.average(l3), 7750);
});
test("SCH-17: the census of 2,500 learners, wrong first and corrected after it was sent", () => {
    const { s, cls, kids, t1, y } = world(100, 25), all = kids.flat();
    kids.forEach((row, i) => row.forEach((l) => s.tick(`t${i}`, cls[i], DAYS[0], l, "present")));
    all.slice(0, 40).forEach((l) => s.leave("off", l, "2026-09-15", "Moved away"));
    const sent = [];
    y.partner = (r) => sent.push(JSON.stringify(r));
    const id = y.makeReturn("off", "Census", t1).id, line = (r, f) => y.returns.find((x) => x.id === r).lines.find((x) => x.figure === f).total;
    assert.deepEqual([line(id, "enrolled"), line(id, "left"), line(id, "class:Class 1"), line(id, "sessions_here")], [2500, 40, 25, 2500]);
    assert.deepEqual(y.problems(id), []);
    assert.equal(y.approveReturn(id, "off").why, "not_allowed");
    y.approveReturn(id, "johnny");
    y.send(id, "johnny");
    y.answer(id, true);
    assert.ok(!sent[0].includes("Learner") && !all.some((l) => sent[0].includes(`"${l}"`)));
    s.leave("off", all[40], "2026-09-16", "Found out later");
    const n = y.makeReturn("off", "Census", t1, id).id;
    assert.equal(line(n, "left"), 41);
    assert.equal(line(id, "left"), 40);
    assert.equal(y.counts("johnny", n, "left").length, 41);
});
test("SCH-18: 300 learners watched, and only those past the line are named", () => {
    const { c, s, cls, kids, t1, t2, y, exam } = world(10, 30), w1 = cls.map((_, i) => exam(i, t1)), w2 = cls.map((_, i) => exam(i, t2));
    c.day = "2027-03-26";
    kids.forEach((row, i) => row.forEach((l, j) => { s.mark(`t${i}`, w1[i], l, 80); s.mark(`t${i}`, w2[i], l, 80 - j); for (const t of [t1, t2])
        s.publish(s.draft(`t${i}`, l, t, "x").id, "johnny"); }));
    const f = y.look(t2, t1, "cou");
    assert.equal(f.length, 150); // falls of 15 to 29 points: 15 in each of ten classes
    assert.equal(Math.min(...f.map((x) => x.reasons[0].n)), 1500);
    assert.deepEqual(y.look(t2, t1, "cou"), []);
    f.forEach((x) => y.done(x.id, "cou", false, "Known: longer way to school this term"));
    assert.deepEqual(y.look(t2, t1, "cou"), []);
    assert.ok(s.learners.every((l) => l.state === "enrolled"));
});
test("SCH-19: three days without internet, four devices, every tick sent twice", () => {
    const { s, cls, kids, y } = world(20, 30), ops = [];
    const seq = [0, 0, 0, 0];
    DAYS.slice(0, 3).forEach((day, d) => kids.forEach((row, i) => row.forEach((learner, j) => { const n = i % 4; ops.push({ device: `d${n}`, seq: ++seq[n], t: d * 10_000 + i * 100 + j, kind: "tick", by: `t${i}`, a: { cls: cls[i], day, part: 1, learner, mark: j ? "present" : "absent", reason: "" } }); })));
    // the office's phone says that the first learner of each class was there on the first day after all
    kids.forEach((row, i) => ops.push({ device: "phone", seq: i + 1, t: 90_000 + i, kind: "tick", by: "off", a: { cls: cls[i], day: DAYS[0], part: 1, learner: row[0], mark: "present", reason: "" } }));
    const r = y.join([...ops].reverse()), again = y.join(ops);
    assert.deepEqual([r.joined, r.clash, r.refused.length], [1800, 20, 0]);
    assert.deepEqual([again.joined, again.twice, again.clash], [0, 1820, 0]);
    assert.equal(y.clashes.length, 20);
    y.clashes.forEach((c, i) => assert.ok(y.settle(c.id, "johnny", i < 5, "Asked the teacher").ok));
    assert.equal(sum(kids.map((row) => s.here(row[0], DAYS[0], DAYS[2]).absent)), 55); // 20 x 3, five of them put right
});
test("SCH-20: 1,000 learners and three years of marks move in, and one wrong line stops them all", () => {
    const { s, y, kids } = world(40, 0), H = ["ref", "name", "class", "start_on", "adult", "guardian_ref", "household"], rows = Array.from({ length: 1000 }, (_, i) => [`R${i}`, `Learner ${i}`, `Class ${(i % 40) + 1}`, "02/09/2024", "", `p${i >> 1}`, `home${i >> 1}`]);
    const bad = rows.map((r, i) => (i === 700 ? [...r.slice(0, 2), "Class 41", ...r.slice(3)] : r));
    assert.deepEqual(y.moveIn("johnny", "learners", H, bad, "day_first").errors.map((e) => [e.row, e.column]), [[701, "class"]]);
    assert.equal(s.learners.length, 0);
    assert.equal(y.moveIn("johnny", "learners", H, rows, "day_first").n, 1000);
    assert.equal(s.roll(s.classes[0].id).length, 25);
    assert.equal(s.learners[0].since, "2024-09-02");
    assert.equal(new Set(s.guardians.map((g) => g.household)).size, 500);
    const M = rows.flatMap((r) => ["2023", "2024", "2025"].map((yr, k) => [r[0], yr, "Maths", String(60 + k * 7)]));
    assert.equal(y.moveIn("johnny", "past_marks", ["learner_ref", "year", "subject", "mark"], M).n, 3000);
    assert.ok(s.learners.every((l) => y.average(l.id) === 6700));
    assert.equal(y.moveIn("johnny", "learners", H, rows.slice(0, 1), "day_first").errors[0].issue, "duplicate_ref");
    assert.equal(kids.length, 40); // (60 + 67 + 74) / 3 = 67
});
// ---- SCH-21 to SCH-26: teaching, families and the rota (the parts built after the first twenty) ----
test("SCH-21: ten classes, 300 points of curriculum, and only what was really taught counts", () => {
    const { c, s, t1, cls } = world(10, 1);
    c.day = "2026-09-07";
    let k = 0;
    const T = new LiveTeaching(s, () => `S-${++k}`), all = [];
    for (const [i, x] of cls.entries())
        all[i] = Array.from({ length: 30 }, (_, j) => T.addPoint("johnny", { cls: x, subject: "Maths", text: `Point ${j + 1}`, source: "National curriculum, 2025" }).id);
    const day = (n) => new Date(Date.UTC(2026, 8, 7 + Math.floor(n / 5) * 7 + (n % 5))).toISOString().slice(0, 10), plan = (i, n, p, from = "") => T.plan(`t${i}`, { cls: cls[i], subject: "Maths", day: day(n), title: `Lesson ${n + 1}`, points: p.map((j) => all[i][j]), minutes: 45, steps: "" }, from).id;
    const ids = cls.map((_, i) => Array.from({ length: 15 }, (_x, n) => plan(i, n, [2 * n, 2 * n + 1])));
    plan(0, 0, [28, 29], "lynkassist");
    assert.equal(T.taught("t0", ids[0][1]).why, "too_early");
    c.day = "2026-09-25"; // the 15th school day
    for (const [i, x] of ids.entries()) {
        for (const id of x.slice(0, i + 6))
            assert.ok(T.taught(i === 3 ? "johnny" : `t${i}`, id).ok);
        T.taught(`t${i}`, plan(i, 14, [0, 1]));
    } // class 4 was covered by the head; everyone repeats points 1 and 2
    // class i taught i + 6 lessons of two points: 12, 14, ... 30 of 30. The repeated lesson adds nothing.
    assert.deepEqual(cls.map((x) => T.covered(x, "Maths").bp), [4000, 4667, 5333, 6000, 6667, 7333, 8000, 8667, 9333, 10000]);
    const r = T.report("johnny", t1);
    assert.equal(sum(r.curriculum.map((x) => x.taught)), 210, "12 + 14 + ... + 30 = 10 x 21");
    assert.deepEqual(r.lessons, { planned: 160, taught: 115 }, "10 x 16, LynkAssist's draft left out; 6 + 7 + ... + 15 = 105, and 10 repeats");
    assert.equal(cls.reduce((n, x) => n + T.untold(x).length, 0), 36, "45 were never said to be taught; the 15th lesson of nine classes is for today");
    assert.equal(T.report("t0", t1), null);
});
test("SCH-22: a week of homework from three teachers fits the evening, and 40 paper sheets find their learner", () => {
    const { c, s, kids } = world(1, 40);
    c.day = "2026-09-07";
    const x = s.addClass("off", "Mixed", "t0", [{ subject: "Maths", teacher: "t0" }, { subject: "Science", teacher: "t0" }, { subject: "English", teacher: "t0" }]).id;
    let k = 0;
    const T = new LiveTeaching(s, () => `S-${++k}`);
    const give = (subject, due, minutes) => T.setHomework("t0", { cls: x, subject, title: subject, due, minutes });
    assert.ok(give("Maths", "2026-09-11", 120).ok);
    assert.ok(give("Science", "2026-09-09", 50).ok); // Mon to Thu 30 each; Mon and Tue 25 more = 55, 55, 30, 30
    assert.deepEqual(give("English", "2026-09-08", 20).over, [{ day: "2026-09-07", minutes: 75 }]);
    assert.deepEqual(give("English", "2026-09-10", 20).over, [{ day: "2026-09-07", minutes: 62 }, { day: "2026-09-08", minutes: 62 }], "7 + 7 + 6");
    assert.ok(give("English", "2026-09-10", 15).ok);
    assert.deepEqual([...T.evenings(x).values()], [60, 60, 35, 30]);
    c.day = "2026-09-11";
    assert.ok(give("Maths", "2026-09-14", 180).ok, "Friday, Saturday and Sunday: 60 each");
    assert.equal(give("Science", "2026-09-14", 5).why, "too_much");
    c.day = "2026-09-07";
    const cls = s.classes[0].id, h = T.setHomework("t0", { cls, subject: "Maths", title: "Page 12", due: "2026-09-08", minutes: 30 }).id, p = T.paper("t0", h);
    assert.equal(new Set(p.map((y) => y.code)).size, 40);
    const back = p.slice(0, 37).reverse();
    for (const y of back.slice(0, 30))
        assert.equal(T.scan("t0", y.code).learner, y.learner);
    c.day = "2026-09-09";
    assert.equal(T.missing(h).length, 10);
    for (const y of back)
        T.scan("t0", y.code); // all 37 once more: 30 change nothing
    const st = kids[0].map((l) => T.stateOf(h, l));
    assert.deepEqual(["handed_in", "late", "open"].map((w) => st.filter((z) => z === w).length), [30, 7, 3]);
    assert.deepEqual(T.missing(h), p.slice(37).map((y) => y.learner));
});
test("SCH-23: the school floods: 2,000 learners, 1,200 families, each told once, and 300 still to call", () => {
    const { c, s, cls } = world(50, 0);
    c.day = "2026-09-07";
    const L = Array.from({ length: 2000 }, (_, i) => { const l = s.enrol("off", { name: `L${i}`, adult: false, cls: cls[i % 50] }).id; s.addGuardian("off", l, `g${i % 1200}`, `h${i % 1200}`, ""); if (i < 100) {
        s.addGuardian("off", l, `x${i}`, `y${i}`, "");
        s.limit("johnny", l, `x${i}`, "no_contact", `Court order ${i}`);
    } return l; });
    const got = {}, F = new LiveFamilies(s, () => "K7QM-1WXP", (p) => { got[p] = (got[p] ?? 0) + 1; }), d = { kind: "urgent", title: "School is closed", text: "Flood in the yard", classes: [] };
    assert.equal(F.write("off", d).why, "not_allowed");
    const id = F.write("johnny", d).id;
    assert.equal(Object.keys(got).length, 1200);
    assert.ok(Object.values(got).every((n) => n === 1), "800 have two children and hear once");
    assert.ok(!Object.keys(got).some((p) => p.startsWith("x")), "none of the 100 kept away");
    for (let i = 0; i < 900; i++)
        assert.ok(F.seen(`g${i}`, id).ok);
    assert.equal(F.unread("off", id).length, 300);
    assert.equal(F.seen("x5", id).why, "not_allowed");
    assert.equal(F.approve("own", id).why, "state");
    assert.equal(L.length, 2000);
});
test("SCH-24: a trip for 300 with parents who disagree, and new words that start again", () => {
    const { c, s, cls } = world(10, 0);
    c.day = "2026-09-07";
    const L = Array.from({ length: 300 }, (_, i) => { const l = s.enrol("off", { name: `L${i}`, adult: false, cls: cls[i % 10] }).id; for (const p of ["a", "b"])
        s.addGuardian("off", l, `${p}${i}`, `${p}h${i}`, ""); return l; }), F = new LiveFamilies(s, () => "K7QM-1WXP", () => undefined);
    const d = { title: "Museum", text: "By bus on Friday", classes: cls, due: "2026-09-10" }, id = F.ask("off", d).id, say = (i, p, yes) => { assert.ok(F.answer(`${p}${i}`, id, L[i], yes).ok); };
    for (let i = 0; i < 285; i++) {
        say(i, "a", i < 275);
        if (i < 240)
            say(i, "b", true);
        else if (i < 260)
            say(i, "b", false);
        else if (i >= 275)
            say(i, "b", false);
    }
    // 240 both yes, 20 differ, 15 one yes and one silent, 10 both no, 15 nobody
    const n = F.tally(id);
    assert.deepEqual([n.yes.length, n.differ.length, n.no.length, n.none.length], [255, 20, 10, 15]);
    const go = () => L.filter((l) => F.allowed(id, l)).length;
    assert.equal(go(), 255);
    for (let i = 240; i < 252; i++)
        assert.ok(F.settle("johnny", id, L[i], true, "Spoke with both").ok);
    assert.equal(go(), 267);
    say(0, "b", false);
    assert.equal(go(), 266, "a yes taken back");
    assert.equal(F.answer("a1", id, L[2], true).why, "not_allowed");
    const two = F.ask("off", { ...d, text: "By train on Friday" }, id).id;
    assert.equal(L.filter((l) => F.allowed(two, l)).length, 0);
    c.day = "2026-09-11";
    assert.equal(F.answer("a1", two, L[1], true).why, "too_late");
});
test("SCH-25: six weeks of gate, yard and lunch for 20 people, one closed day, and the next rota evens it out", () => {
    const { c, s } = world(18, 0);
    c.day = "2026-09-07";
    s.close("johnny", "2026-09-23");
    const wd = (d) => (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7, teach = (w, d, a, b) => w.startsWith("t") && Number(w.slice(1)) % 5 === wd(d) && a < 780 && b > 700; // each teacher teaches over lunch one day a week
    const R = new LiveRota(s, teach), all = [0, 1, 2, 3, 4];
    for (const [name, from, to, people] of [["Gate", 450, 480, 2], ["Yard", 600, 620, 3], ["Lunch", 720, 765, 2]])
        assert.ok(R.addDuty("off", { name, days: all, from, to, people }).ok);
    const r = R.propose("off", "2026-09-07", "2026-10-16");
    assert.equal(r.open, 0);
    const T = R.rotas[0].turns;
    assert.equal(T.length, 203, "29 school days x 7 places");
    const m = Object.values(R.minutes(T));
    assert.equal(sum(m), 6090, "29 x (60 + 60 + 90)");
    assert.equal(m.length, 21, "18 teachers, the head, the office and the bursar");
    assert.ok(Math.max(...m) - Math.min(...m) <= 45, `6,090 over 21 people is 290 each: ${Math.min(...m)} to ${Math.max(...m)}`);
    for (const t of T) {
        const d = R.duty(t.duty);
        assert.ok(!teach(t.who, t.day, d.from, d.to));
    }
    assert.equal(new Set(T.map((t) => `${t.duty}/${t.day}/${t.who}`)).size, 203, "nobody stands twice in one place");
    assert.equal(R.approve("off", r.id).why, "not_allowed");
    assert.ok(R.approve("johnny", r.id).ok);
    const mine = T.filter((t) => t.who === "t0" && R.duty(t.duty).name === "Yard").slice(0, 3);
    let swaps = 0;
    for (const t of mine) {
        const to = R.free(t.duty, t.day, T, t.id).find((w) => w === "t1");
        if (!to)
            continue;
        assert.ok(R.askSwap("t0", t.id, "t1").ok);
        assert.equal(R.confirmSwap("johnny", t.id).why, "state");
        R.saySwap("t1", t.id, true);
        assert.ok(R.confirmSwap("johnny", t.id).ok);
        swaps++;
    }
    assert.ok(swaps > 0);
    assert.equal(sum(Object.values(R.minutes(T))), 6090, "a swap moves minutes and loses none");
    const two = R.propose("off", "2026-10-19", "2026-11-27");
    assert.equal(two.open, 0);
    const both = Object.values(R.minutes([...T, ...R.rotas[1].turns]));
    assert.equal(sum(both), 6090 + 6300, "30 days x 210 more");
    assert.ok(Math.max(...both) - Math.min(...both) <= 45, `${Math.min(...both)} to ${Math.max(...both)}`);
});
test("SCH-26: eight days at home, on the internet, on paper and by phone, and silence is never an absence", () => {
    const { c, s, cls, kids } = world(1, 35);
    c.day = "2026-09-07";
    let k = 0;
    const T = new LiveTeaching(s, () => `S-${++k}`), K = kids[0], x = cls[0], id = T.fromHome("johnny", x, "2026-09-08", "2026-09-30", "Flood").id, days = ["2026-09-08", "2026-09-09", "2026-09-10", "2026-09-11", "2026-09-14", "2026-09-15", "2026-09-16", "2026-09-17"];
    for (const d of days) {
        c.day = d;
        for (const [i, l] of K.entries())
            if (i < 33) {
                assert.ok(T.tookPart("t0", x, l, i < 20 ? "online" : i < 30 ? "paper" : "basic_phone").ok);
                T.tookPart("t0", x, l, "paper");
            }
        assert.deepEqual(T.quiet(x), [K[33], K[34]]);
    }
    const marks = days.flatMap((d) => K.flatMap((l) => s.session(x, d).ticks[l]?.map((t) => t.mark) ?? []));
    assert.equal(marks.length, 264, "8 days x 33, and a second word adds nothing");
    assert.ok(marks.every((m) => m === "present"));
    const h = T.homes[0];
    assert.deepEqual(["online", "paper", "basic_phone"].map((w) => sum(days.map((d) => h.took[d].filter((y) => y.way === w).length))), [160, 80, 24]);
    assert.ok(T.backAtSchool("johnny", id).ok);
    c.day = "2026-09-18";
    assert.equal(T.homeOn(x, "2026-09-18"), undefined);
    assert.equal(T.tookPart("t0", x, K[0], "online").why, "not_home");
    assert.deepEqual(T.quiet(x), []);
});
test("SCH-27: a boarding house of 120 on a leave weekend, a court order at the door, and two not back", () => {
    const { c, s, cls, kids, care } = world(4, 30);
    c.day = "2026-09-07";
    const L = new LiveSchoolLife(s, care), K = kids.flat();
    assert.equal(cls.length, 4);
    assert.ok(L.addBeds("off", "East", Array.from({ length: 120 }, (_, i) => String(i + 1))).ok);
    for (const [i, l] of K.entries())
        assert.ok(L.give("off", "East", String(i + 1), l).ok);
    const ps = K.slice(0, 80).map((l) => L.askPass("off", l, "2026-09-11", "2026-09-13", `g${l}`).id);
    for (const [i, p] of ps.entries()) {
        if (i < 70)
            assert.ok(L.sign(`g${K[i]}`, p).ok);
        const r = L.allow("johnny", p);
        assert.equal(r.why, i < 70 ? undefined : "not_signed");
    }
    c.day = "2026-09-11";
    s.limit("johnny", K[0], `g${K[0]}`, "no_contact", "Court order 5");
    const out = ps.filter((p, i) => L.goOut("nur", p, `g${K[i]}`).ok).length;
    assert.equal(out, 69, "70 allowed, one stopped at the door by the court's word of today");
    assert.ok(L.startNight("nur", "East").ok);
    assert.equal(L.notSeen("East").length, 51, "120 less 69 out");
    for (const l of L.notSeen("East").slice(0, 50))
        L.seenIn("nur", "East", l);
    assert.equal(L.endNight("nur", "East", "Looked everywhere").why, "not_allowed", "with one missing only a head ends it");
    assert.ok(L.endNight("johnny", "East", "He was in the library").ok);
    assert.equal(L.nights[0].ended.missing.length, 1);
    c.day = "2026-09-13";
    for (const p of ps.slice(1, 68))
        assert.ok(L.comeBack("nur", p).ok);
    assert.equal(L.overdue().length, 0, "today is still theirs");
    c.day = "2026-09-14";
    assert.equal(L.overdue().length, 2);
    L.startNight("nur", "East");
    assert.equal(L.notSeen("East").length, 120, "a pass that ended covers nobody");
});
test("SCH-28: 500 purses, 10,000 sales in twenty days, the provider answering twice, and not a franc lost", () => {
    const { c, s, kids, care } = world(5, 100);
    c.day = "2026-09-07";
    const L = new LiveSchoolLife(s, care), K = kids.flat();
    let refused = 0;
    for (const [i, l] of K.entries()) {
        const g = `g${l}`, a = L.payIn(g, l, 10_000).id, b = L.payIn(g, l, 2_000).id;
        L.answer(a, true);
        L.answer(a, true);
        L.answer(b, i % 5 !== 0);
        L.setLimit(g, l, 600);
    } // 500 x 10,000 + 400 x 2,000 = 5,800,000
    assert.equal(sum(K.map((l) => L.left(l))), 5_800_000);
    for (let d = 0; d < 20; d++) {
        c.day = new Date(Date.UTC(2026, 8, 7 + d)).toISOString().slice(0, 10);
        for (const l of K) {
            assert.ok(L.spend("off", l, 500, "Lunch box").ok || L.left(l) < 500);
            if (d === 0 && !L.spend("off", l, 101, "Juice").ok)
                refused++;
        }
    }
    // each spends 500 a day: 10,000 in twenty days. The 400 with 12,000 keep 2,000; the other 100 end at nothing.
    assert.equal(refused, 500, "500 + 101 is over 600");
    assert.equal(sum(K.map((l) => L.left(l))), 800_000);
    assert.ok(K.every((l) => L.left(l) >= 0));
    const back = K.filter((l) => L.giveBack("bur", l).ok);
    assert.equal(back.length, 400);
    for (const m of L.moves.filter((x) => x.kind === "back"))
        L.answer(m.id, true);
    assert.equal(sum(K.map((l) => L.left(l))), 0);
    const t = (k) => sum(L.moves.filter((m) => m.kind === k && m.state === "confirmed").map((m) => m.amount));
    assert.equal(t("in") - t("out") - t("back"), 0, "5,800,000 - 5,000,000 - 800,000");
});
test("SCH-29: 300 students want 200 places, 40 leave, and who finishes comes only from the records", () => {
    const { c, s, t1, kids } = world(3, 100);
    c.day = "2026-09-07";
    const P = new LiveSchoolPaths(s), K = kids.flat(), add = (code, day, places, needs = [], teacher = "t0") => P.addCourse("off", { term: t1, code, name: code, credits: 10, places, teacher, times: [{ day, from: 540, to: 660 }], needs }).id, x = add("LAW1", 0, 200), z = add("ECO1", 0, 300, [], "t1"), y = add("LAW2", 1, 300, ["LAW1"]);
    for (const l of K)
        P.choose("off", x, l);
    assert.equal(P.courses[0].wait.length, 100);
    for (const l of K.slice(200, 210))
        assert.ok(P.choose("off", z, l).ok, "ten who wait take another course at that time");
    for (const l of K.slice(0, 40))
        P.drop("off", x, l);
    const c1 = P.courses[0];
    assert.equal(c1.in.length, 200);
    assert.equal(c1.wait.length, 60);
    assert.deepEqual(c1.in.slice(-40), K.slice(210, 250), "the ten in the other course are passed over, the next forty come in their order");
    assert.deepEqual(c1.wait.slice(0, 10), K.slice(200, 210), "and they keep their place in the line");
    for (const l of c1.in.slice(0, 150))
        P.finish("t0", x, l);
    let in2 = 0;
    for (const l of c1.in)
        if (P.choose("off", y, l).ok)
            in2++;
    assert.equal(in2, 150);
    for (const l of P.courses[2].in.slice(0, 90))
        P.finish("t0", y, l);
    const aim = P.addAim("johnny", "Law, first year", 20, ["LAW1", "LAW2"]).id, f = P.finishList("off", aim).id;
    assert.equal(P.finishes[0].who.length, 90);
    assert.ok(P.approveFinish("johnny", f).ok);
    assert.equal(P.finishList("off", aim).why, "nobody");
});
test("SCH-30: a grant for 1,160 learners in three payments, one paper sent twice, and 58,000 that never came", () => {
    const { c, s, cls, kids } = world(8, 150), B = new LiveSchoolBetter(s), K = kids.flat();
    c.day = "2026-10-02";
    for (const [i, l] of K.slice(0, 60).entries())
        assert.ok(s.leave("off", l, i < 40 ? "2026-09-28" : "2026-10-02", "Moved").ok);
    for (let i = 0; i < 10; i++)
        s.enrol("off", { name: `Late ${i}`, adult: false, cls: cls[0], since: "2026-10-02" });
    const d = { name: "Books", each: 2_500, day: "2026-10-01", classes: [] }, g = B.addGrant("bur", d).id;
    assert.deepEqual(B.grant(g), { due: 2_900_000, came: 0, open: 2_900_000 }, "1,200 less the 40 who left before; the 20 who left the day after still count, the 10 new ones do not: 1,160 x 2,500");
    assert.equal(B.addGrant("bur", d).why, "name", "the same grant is not counted twice");
    for (const [n, paper] of [[1_160_000, "TR-1"], [870_000, "TR-2"], [870_000, "tr-2 "], [812_000, "TR-3"]])
        assert.equal(B.got("bur", g, n, "2026-10-02", paper).why, paper === "tr-2 " ? "same_paper" : undefined);
    for (const l of K.slice(60, 100))
        s.leave("off", l, "2026-10-02", "Moved");
    assert.deepEqual(B.grant(g), { due: 2_900_000, came: 2_842_000, open: 58_000 }, "the count does not move with later leavers");
    assert.equal(B.closeGrant("bur", g, "x").why, "not_allowed");
    assert.equal(B.closeGrant("johnny", g, " ").why, "reason_missing");
    assert.ok(B.closeGrant("johnny", g, "The last part was cut by 2 %").ok);
    assert.equal(B.got("bur", g, 58_000, "2026-10-02", "TR-4").why, "state");
});
test("SCH-31: a fund with 100 learners, 70 families who said yes, and what the fund may read about each", () => {
    const { c, s, cls, kids } = world(1, 100), B = new LiveSchoolBetter(s), K = kids[0], days = Array.from({ length: 10 }, (_, d) => new Date(Date.UTC(2026, 8, 7 + d + (d > 4 ? 2 : 0))).toISOString().slice(0, 10));
    for (const [d, day] of days.entries()) {
        c.day = day;
        for (const [i, l] of K.entries())
            assert.ok(s.tick("t0", cls[0], day, l, d < i % 5 ? "absent" : "present", d < i % 5 ? "Ill" : "").ok);
    } // learner i misses i mod 5 of the ten days
    const S = K.map((l) => B.addSponsor("bur", { sponsor: "Hope Fund", learner: l, amount: 30_000, from: days[0], to: "2026-12-18" }).id);
    for (const [i, l] of K.slice(0, 70).entries())
        assert.ok(B.agree(`g${l}`, S[i], true).ok);
    assert.equal(B.agree(`g${K[0]}`, S[80], true).why, "not_allowed", "nobody says yes for another family");
    const R = S.map((id) => B.draftReport("t0", id, days[0], days[9], "Works with care"));
    assert.equal(R.filter((r) => r.ok).length, 70);
    assert.ok(R.slice(70).every((r) => r.why === "no_yes"));
    for (const r of R.slice(0, 70)) {
        assert.equal(B.approveReport("t0", r.id).why, "not_allowed");
        assert.ok(B.approveReport("johnny", r.id).ok);
    }
    for (const [i, l] of K.slice(0, 5).entries())
        B.agree(`g${l}`, S[i], false);
    const read = S.map((id) => B.forSponsor(id));
    assert.equal(read.filter((x) => x.length).length, 65, "70 less the five who took it back");
    assert.deepEqual(read.slice(5, 10).map((x) => x[0].here_bp), [10_000, 9_000, 8_000, 7_000, 6_000]);
    assert.deepEqual(Object.keys(read[5][0]).sort(), ["from", "here_bp", "to", "words"], "no name, no mark, no reason");
    for (const id of S.slice(0, 70))
        B.gave("bur", id, 15_000, c.day);
    assert.equal(sum(B.sponsors.map((x) => sum(x.got.map((g) => g.amount)))), 1_050_000);
    assert.equal(sum(B.sponsors.map((x) => x.amount)), 3_000_000);
});
test("SCH-32: the school's plan over a term, and its place beside schools nobody names", () => {
    const { c, s, t1, cls, kids } = world(6, 40), B = new LiveSchoolBetter(s), K = kids.flat();
    c.day = "2026-09-07";
    for (const [i, l] of K.entries())
        s.tick(`t${Math.floor(i / 40)}`, cls[Math.floor(i / 40)], c.day, l, i % 10 ? "present" : "absent", i % 10 ? "" : "Ill");
    const d = { name: "Fewer days missed", unit: "days", start: 480, target: 240, due: "2026-12-01", who: "t0", steps: ["Call on the first day", "Breakfast club", "Talk with families"] }, g = B.addGoal("off", d).id;
    assert.equal(B.stepDone("t0", g, 0).why, "state", "nothing starts before a head said yes");
    assert.equal(B.approveGoal("off", g).why, "not_allowed");
    B.approveGoal("johnny", g);
    for (const [day, n, bp] of [["2026-09-30", 420, 2_500], ["2026-10-31", 510, 0], ["2026-11-30", 250, 9_583]]) {
        c.day = day;
        assert.ok(B.measure("t0", g, n, "").ok);
        assert.equal(B.progress(g), bp, "60, nothing, then 230 of 240");
    }
    assert.equal(B.measure("t1", g, 240, "").why, "not_allowed");
    c.day = "2026-12-02";
    assert.equal(B.late().length, 1);
    assert.ok(B.endGoal("johnny", g, "Ten days short").ok);
    assert.equal(B.late().length, 0);
    assert.equal(B.goals[0].looks.length, 3, "a bad month stays written");
    assert.deepEqual(B.own(t1), { here_bp: 9_000, class_size_x10: 400, learners_per_teacher_x10: 400 }, "216 of 240 here; 240 in 6 classes with 6 teachers");
    assert.equal(B.send(t1), null);
    B.setShare("johnny", true);
    const all = [{ here_bp: 8_800, class_size_x10: 300, learners_per_teacher_x10: 200 }, { here_bp: 9_100, class_size_x10: 320, learners_per_teacher_x10: 210 }, { here_bp: 9_300, class_size_x10: 350, learners_per_teacher_x10: 220 }, { here_bp: 9_500, class_size_x10: 380 }, { here_bp: 9_050 }, B.send(t1)];
    assert.deepEqual(sbtAverages(all), [{ figure: "here_bp", avg: 9_125, schools: 6 }, { figure: "class_size_x10", avg: 350, schools: 5 }], "54,750 / 6 and 1,750 / 5; learners for each teacher came from four schools and stays hidden");
    B.setShare("johnny", false);
    assert.equal(B.send(t1), null);
});
test("SCH-33: one building, two shifts, eight teachers in both, and an afternoon bell that comes too early", () => {
    const { s } = world(8, 0), T = new LiveTimetable(s, 5, 4), W = new LiveSchoolWide(s, () => "", (x) => (T.now() ?? T.tables.at(-1)).lessons.filter((l) => W.shiftOf(l.cls)?.id === x));
    T.shiftOf = (c) => W.shiftOf(c)?.id ?? "";
    const cls = Array.from({ length: 16 }, (_, i) => s.addClass("off", `Shift class ${i + 1}`, `t${i % 8}`, [0, 1, 2].map((k) => ({ subject: `S${k}`, teacher: `t${(i + k * 3) % 8}` }))).id);
    for (let r = 1; r <= 8; r++)
        T.addRoom("off", `R${r}`, 40);
    W.addShift("off", { name: "Morning", from: 450, minutes: 45, pause: 5, classes: cls.slice(0, 8) });
    W.addShift("off", { name: "Afternoon", from: 700, minutes: 45, pause: 5, classes: cls.slice(8) });
    const r = T.propose("off", cls.flatMap((c) => [0, 1, 2].map((k) => ({ cls: c, subject: `S${k}`, per_week: 6, kind: "class" }))));
    assert.ok(r.ok, r.why);
    assert.ok(T.approve(r.id, "johnny").ok);
    const L = T.now().lessons;
    assert.equal(L.length, 288, "16 classes x 18");
    assert.ok(cls.every((c) => L.filter((l) => l.cls === c).length === 18));
    assert.deepEqual(W.clock(W.shifts[0].id, 3), { from: 600, to: 645 });
    assert.deepEqual(W.between(), [], "the morning ends at 645 and the afternoon starts at 700: 55 minutes");
    W.shifts[1].from = 660; // 15 minutes only
    const am = new Set(cls.slice(0, 8)), late = new Set(L.filter((l) => am.has(l.cls) && l.period === 3).map((l) => `${l.teacher}:${l.day}`)), early = new Set(L.filter((l) => !am.has(l.cls) && l.period === 0).map((l) => `${l.teacher}:${l.day}`)), want = [...late].filter((x) => early.has(x));
    const got = W.between();
    assert.deepEqual(got.map((x) => `${x.who}:${x.day}`).sort(), want.sort(), "exactly the teachers with the last lesson of one and the first of the other");
    assert.ok(want.length > 0 && got.every((x) => x.why === "rest" && x.gap === 15));
    W.shifts[1].from = 640;
    assert.ok(W.between().some((x) => x.why === "room" && x.gap === -5));
});
test("SCH-34: 1,000 learners of 400 households in four houses, and 8,000 points that name nobody", () => {
    const { s, cls } = world(10, 0), P = {}, W = new LiveSchoolWide(s, () => "", undefined, (l) => P[l] ?? 0), K = [];
    for (let h = 0; h < 400; h++)
        for (let i = 0; i <= h % 4; i++) {
            const l = s.enrol("off", { name: `H${h}-${i}`, adult: false, cls: cls[K.length % 10], since: "2026-09-07" }).id;
            s.addGuardian("off", l, `g${h}`, `home${h}`, "Mother");
            K.push(l);
        }
    assert.equal(K.length, 1_000, "100 x (1 + 2 + 3 + 4)");
    const H = ["Lion", "River", "Star", "Oak"].map((x) => W.addHouse("off", x).id);
    assert.equal(W.fill("off").placed, 1_000);
    assert.deepEqual(H.map((h) => W.members(h).length), [250, 250, 250, 250], "the big households first, the single ones even it out");
    const of = new Map();
    for (const g of s.guardians)
        (of.get(g.household) ?? of.set(g.household, new Set()).get(g.household)).add(W.inHouse[g.learner]);
    assert.ok([...of.values()].every((x) => x.size === 1), "no household is parted");
    for (const l of K)
        P[l] = 8;
    assert.deepEqual(W.points().map((x) => x.points), [2_000, 2_000, 2_000, 2_000]);
    assert.deepEqual(Object.keys(W.points()[0]).sort(), ["house", "learners", "name", "points"]);
    for (const l of W.members(H[0]).slice(0, 246))
        s.leave("off", l, "2026-09-18", "Moved");
    assert.deepEqual(W.points().map((x) => x.points), [null, 2_000, 2_000, 2_000], "four left are too few");
});
test("SCH-35: 500 names for a national exam, 30 papers not seen, 12 names twice, and numbers that arrive twice", () => {
    const { c, s, kids } = world(5, 100), W = new LiveSchoolWide(s, () => ""), K = kids.flat(), x = W.addList("off", { name: "Finals", due: "2026-10-15", least: 3, most: 8 }).id, sub = ["Maths", "Science", "History"];
    for (const [i, l] of K.entries()) {
        assert.ok(W.enter("off", x, l, i >= 488 ? `Learner ${i - 488}` : `Learner ${i}`, i < 7 ? sub.slice(0, 2) : sub).ok);
        if (i >= 20 && i < 490)
            W.sawPaper("off", x, l);
    }
    const why = (w) => W.missing(x).filter((m) => m.why === w).length;
    assert.deepEqual([why("paper"), why("few"), why("twice")], [30, 7, 22], "20 at the front and 10 at the end; two of the twelve doubles at the end were seen, so 12 + 10 are open");
    assert.equal(W.approveList("johnny", x).why, "missing");
    for (const l of K)
        W.sawPaper("off", x, l);
    for (const [i, l] of K.slice(0, 7).entries())
        W.enter("off", x, l, `Learner ${i}`, sub);
    assert.equal(W.missing(x).length, 0);
    assert.ok(W.approveList("johnny", x).ok);
    for (const [i, l] of K.entries()) {
        assert.ok(W.fromBoard(x, l, { number: String(1_000 + i) }).ok);
        assert.ok(W.fromBoard(x, l, { number: String(1_000 + i) }).ok);
    }
    assert.equal(W.fromBoard(x, K[0], { number: "1001" }).why, "number");
    assert.equal(new Set(W.lists[0].rows.map((r) => r.number)).size, 500);
    s.leave("off", K[0], "2026-09-18", "Moved");
    const y = W.addList("off", { name: "Finals", due: "2026-10-15", least: 3, most: 8 }, x).id;
    assert.deepEqual(W.missing(y).map((m) => m.why), ["left"]);
    W.out("off", y, K[0]);
    assert.ok(W.approveList("johnny", y).ok);
    assert.equal(W.lists[0].rows.length, 500, "the approved list stays as it was");
    assert.equal(W.lists[1].rows.length, 499);
    c.day = "2026-10-16";
    assert.equal(W.addList("off", { name: "Late", due: "2026-10-15", least: 1, most: 2 }).why, "days");
});
test("SCH-36: 300 letters in two languages, and what a border officer learns from a code", () => {
    const { c, s, kids } = world(3, 100);
    let k = 0;
    const W = new LiveSchoolWide(s, () => `L${String(++k).padStart(5, "0")}`), K = kids.flat(), R = K.map((l) => W.letter("off", { learner: l, kind: "visa", langs: ["en", "fr"], asked: `g${l}` }));
    assert.ok(R.every((r) => r.ok));
    for (const [i, r] of R.entries())
        if (i < 290)
            assert.ok(W.approveLetter("johnny", r.id).ok);
    for (const r of R.slice(0, 5))
        W.stopLetter("johnny", r.id, "Wrong date");
    for (const l of K.slice(5, 25))
        s.leave("off", l, "2026-09-18", "Moved");
    const count = () => { const v = R.map((r) => W.check(r.code)); return [v.filter((x) => x.real && x.valid).length, v.filter((x) => x.real && !x.valid).length, v.filter((x) => !x.real).length]; };
    assert.deepEqual(count(), [265, 25, 10], "290 approved, 5 stopped, 20 left; 10 never approved are not letters");
    assert.deepEqual(Object.keys(W.check(R[30].code)).sort(), ["kind", "real", "until", "valid"]);
    c.day = "2026-12-17";
    assert.equal(count()[0], 265, "18 September and 90 days is 17 December");
    c.day = "2026-12-18";
    assert.equal(count()[0], 0);
    assert.ok(R.every((r) => !JSON.stringify(W.letters).includes(r.code)));
    const need = swdTeachers([{ school: "North", lessons: 480, teachers: 20 }, { school: "South", lessons: 700, teachers: 30 }, { school: "Hill", lessons: 121, teachers: 9 }], 20);
    assert.deepEqual(need.rows.map((r) => r.missing), [4, 5, -2], "24 - 20, 35 - 30, 7 - 9");
    assert.deepEqual(need.help, [{ from: "Hill", to: "South", n: 2 }]);
    assert.equal(need.short, 7);
});
test("SCH-37: 300 children apply on the school's page for 40 places, and every family sees only its own number", () => {
    const { c, s, cls } = world(1, 0), A = new LiveAdmissions(s), F = new LiveFees(s, "XAF"), P = new LiveSchoolPublic(s, A, F);
    P.write("off", { about: "By the river", kinds: ["primary"], languages: ["en"], phone: "" });
    assert.equal(P.apply("g0", "x", [{ name: "A" }]).ok, false);
    assert.ok(P.approve("johnny").ok);
    const r = A.open("johnny", { name: "2027", cls: cls[0], places: 40, from: c.day, to: "2026-12-31", order: ["sibling", "date_applied"] }).id, who = (i) => `g${i % 250}`;
    for (let i = 0; i < 300; i++) {
        c.t++;
        assert.ok(P.apply(who(i), r, [{ name: `Child ${i}`, sibling: i % 10 === 0 }]).ok);
    }
    assert.equal(A.children.length, 300, "250 families, 50 of them with two children");
    const id = (i) => A.children.find((x) => x.name === `Child ${i}`).id, no = (i) => P.mine(who(i)).find((x) => x.name === `Child ${i}`).number;
    for (const x of [...A.children])
        A.wait("johnny", x.id);
    assert.deepEqual([no(0), no(290), no(1), no(9), no(11), no(299)], [1, 30, 31, 39, 40, 300], "30 with a brother or sister here, then who came first");
    assert.equal(P.mine("g0").length, 2, "child 0 and child 250");
    assert.equal(P.mine("g200").length, 1);
    assert.ok(!JSON.stringify(P.rounds()).includes("300"), "never how many applied");
    const first = [...Array.from({ length: 30 }, (_, k) => k * 10), 1, 2, 3, 4, 5, 6, 7, 8, 9, 11];
    for (const i of first)
        assert.ok(A.offer("johnny", id(i), 7).ok);
    assert.equal(A.offer("johnny", id(12), 7).ok, false, "40 places, 40 offers");
    assert.equal(no(12), 1);
    assert.equal(P.answer("g5", id(0), true).ok, false, "not another family's offer");
    for (const i of first.slice(0, 5))
        assert.ok(P.answer(who(i), id(i), false).ok);
    for (const i of [12, 13, 14, 15, 16])
        assert.ok(A.offer("johnny", id(i), 7).ok);
    assert.equal(no(17), 1);
    assert.ok(P.withdraw(who(17), id(17)).ok);
    assert.equal(no(18), 1);
    for (const i of [...first.slice(5), 12, 13, 14, 15, 16])
        assert.ok(P.answer(who(i), id(i), true).ok);
    assert.equal(s.learners.length, 40, "35 of the first and 5 of the next");
    assert.ok(P.takeDown("johnny").ok);
    assert.equal(P.apply("new", r, [{ name: "Late" }]).ok, false);
});
test("SCH-38: a year's cost for ten classes, 1,000 letters checked by code, and a guesser who must wait", () => {
    const { c, s, t1, t2, cls, kids } = world(10, 100), F = new LiveFees(s, "XAF");
    let k = 0;
    const W = new LiveSchoolWide(s, () => `L${String(++k).padStart(5, "0")}`), told = [], P = new LiveSchoolPublic(s, new LiveAdmissions(s), F, [{ what: "letter", look: (x) => { const r = W.check(x); return r.real ? { valid: r.valid } : null; } }], (w) => { told.push(w); return `LORPT-${told.length}`; });
    P.write("off", { about: "By the river", kinds: ["primary"], languages: ["en"], phone: "" });
    assert.deepEqual(P.costs(), [], "nothing before a head said yes");
    P.approve("johnny");
    for (const [i, x] of cls.entries())
        for (const t of [t1, t2])
            assert.ok(F.setPlan("bur", { cls: x, term: t, items: [{ name: "Lessons", amount: 50_000 + i * 1_000 }, ...(t === t1 ? [{ name: "Books", amount: 7_500 }] : [])], due: t === t1 ? "2026-10-15" : "2027-01-31" }).ok);
    const y = P.costs().map((x) => x.year).sort((a, b) => a - b);
    assert.deepEqual([y.length, y[0], y[9]], [10, 107_500, 125_500], "2 x 50,000 + 7,500 and 2 x 59,000 + 7,500");
    assert.equal(y.reduce((a, b) => a + b, 0), 1_165_000, "10 x 107,500 and 2,000 x 45");
    const R = kids.flat().map((l) => W.letter("off", { learner: l, kind: "enrolled", langs: ["en"], asked: `g${l}` }));
    assert.ok(R.every((r) => r.ok), JSON.stringify(R.find((r) => !r.ok)));
    for (const r of R)
        W.approveLetter("johnny", r.id);
    for (const r of R.slice(0, 40))
        W.stopLetter("johnny", r.id, "Wrong date");
    let good = 0, over = 0;
    for (const r of R) {
        const x = P.check(r.code);
        assert.ok(x.ok && x.found);
        if (x.found.valid)
            good++;
        else
            over++;
    }
    assert.deepEqual([good, over], [960, 40]);
    let wrong = 0, wait = 0;
    for (let i = 0; i < 100; i++) {
        const x = P.check(`Z${i}999`);
        if (x.ok)
            wrong++;
        else
            wait++;
    }
    assert.deepEqual([wrong, wait], [5, 95]);
    c.t += P.waitFor();
    assert.ok(P.check(R[100].code).ok, "an honest reader goes on after the wait");
    for (let i = 0; i < 30; i++)
        P.report(`g${i % 10}`, "unsafe");
    assert.equal(told.length, 10, "ten people, thirty taps");
    assert.deepEqual(Object.keys(P.page()).sort(), ["about", "checked", "kinds", "languages", "phone"], "the page never says it was reported, nor who learns here");
});
test("SCH-39: 1,200 learners, one morning, and every question the head asks before nine o'clock", () => {
    const { c, s, t1, cls, kids } = world(30, 40), F = new LiveFees(s, "XAF"), K = new LiveSchoolCare(s), ask = (who, q) => saAnswer(s, K, null, F, who, q);
    for (const [i, k] of kids.entries())
        for (const [j, l] of k.entries())
            if (i < 28)
                s.tick(`t${i}`, cls[i], c.day, l, j < 2 ? "absent" : j === 2 ? "late" : "present");
    const h = ask("johnny", "here_today");
    assert.deepEqual([h.n, h.of, h.open], [1_064, 1_200, 80], "28 x 38 here, 28 x 2 away, two registers of 40 open");
    assert.equal(ask("johnny", "away_today").rows.length, 56);
    assert.deepEqual([ask("t3", "here_today").n, ask("t3", "here_today").of], [38, 40]);
    assert.equal(ask("t3", "away_today").rows.length, 2);
    assert.deepEqual(ask("johnny", "class_here").rows.map((x) => x.n), [...Array.from({ length: 28 }, () => 9_500), null, null], "38 of 40; nothing to say where nobody was marked");
    const wait = saToday(s, K, null, "johnny");
    assert.deepEqual(wait.filter((x) => x.what === "register_open").map((x) => x.n), [40, 40]);
    assert.equal(saToday(s, K, null, "t29").length, 1);
    assert.equal(saToday(s, K, null, "t3").length, 0);
    for (const k of cls) {
        F.setPlan("bur", { cls: k, term: t1, items: [{ name: "Tuition", amount: 60_000 }], due: "2026-10-18" });
        F.billClass("bur", k, t1);
    }
    for (const l of kids.flat().slice(0, 300))
        F.pay("off", s.guardians.find((g) => g.learner === l).household, 60_000, "cash");
    assert.equal(ask("bur", "fees_soon").n, 54_000_000, "900 families x 60,000");
    assert.equal(ask("t3", "fees_soon"), null);
    c.day = "2026-10-20";
    assert.deepEqual([ask("johnny", "fees_soon").n, ask("johnny", "fees_late").n], [0, 54_000_000]);
    assert.ok(!/Learner|"g|household/.test(JSON.stringify(ask("johnny", "fees_late"))), "no family in the answer");
    assert.equal(ask("johnny", "class_size").n, 1_200);
    assert.deepEqual(ask("johnny", "class_marks").rows.filter((x) => x.n !== null), [], "no marks, so no average is made up");
});
