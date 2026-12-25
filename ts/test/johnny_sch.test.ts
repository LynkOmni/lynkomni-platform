/** Johnny's SCH-01 to SCH-20 (section 9B, beat the leader for LynkSchool): twenty days of work at the invented sample school, School of
 *  Fine Art, from one child's whole year to a school of 2,500 learners, on LynkSchool alone. Every expected figure is worked by hand
 *  beside it (TST-001). Money is whole francs; marks are hundredths of a percent. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSchool } from "../src/schoollive.js";
import type { ScHere, ScStaff } from "../src/schoollive.js";
import { LiveAdmissions } from "../src/schooladmit.js";
import { LiveFees } from "../src/schoolfees.js";
import { LiveSchoolCare } from "../src/schoolcare.js";
import { LiveTimetable } from "../src/schooltime.js";
import type { StNeed } from "../src/schooltime.js";
import { LiveSchoolYears } from "../src/schoolyears.js";
import type { SyOp } from "../src/schoolyears.js";

const OFFICE: ScStaff[] = ([["johnny", "head"], ["own", "owner"], ["off", "office"], ["bur", "bursar"], ["nur", "nurse"], ["cou", "counsellor"], ["dri", "driver"]] as const).map(([id, role]) => ({ id, name: id, role }));
const DAYS = ["2026-09-07", "2026-09-08", "2026-09-09", "2026-09-10", "2026-09-11", "2026-09-14", "2026-09-15", "2026-09-16", "2026-09-17", "2026-09-18"];
/** `classes` classes of `size` learners, each with its own teacher who teaches Maths; guardians are "g<learner>" in home "h<learner>". */
function world(classes = 1, size = 1) {
  const c = { day: "2026-09-18", t: 1000, code: 0 }, told: string[] = [];
  const staff = [...OFFICE, ...Array.from({ length: classes }, (_, i) => ({ id: `t${i}`, name: `t${i}`, role: "teacher" as const }))];
  const s = new LiveSchool(staff, () => c.day, () => ++c.t, (p, l, d) => told.push(`${p}:${l}:${d}`));
  const t1 = s.addTerm("johnny", "Term 1", "2026-09-07", "2026-12-18").id!, t2 = s.addTerm("johnny", "Term 2", "2027-01-11", "2027-03-26").id!;
  const cls = Array.from({ length: classes }, (_, i) => s.addClass("off", `Class ${i + 1}`, `t${i}`, [{ subject: "Maths", teacher: `t${i}` }]).id!);
  const kids = cls.map((k, i) => Array.from({ length: size }, (_, j) => { const l = s.enrol("off", { name: `Learner ${i + 1}-${String(j + 1).padStart(3, "0")}`, adult: false, cls: k, since: "2026-09-07" }).id!; s.addGuardian("off", l, `g${l}`, `h${l}`, "Mother"); return l; }));
  const care = new LiveSchoolCare(s, (p, w, l) => told.push(`${p}:${w}:${l}`)), y = new LiveSchoolYears(s, care, "School of Fine Art", () => `SFA2-${String(++c.code).padStart(4, "0")}-QRST`);
  const exam = (i: number, term: string, max = 100): string => s.addWork(`t${i}`, { cls: cls[i]!, subject: "Maths", term, title: "Exam", max, weight: 10_000 }).id!;
  return { c, s, told, t1, t2, cls, kids, care, y, exam };
}
const sum = (a: readonly number[]): number => a.reduce((x, y) => x + y, 0);

test("SCH-01: one child's whole year, from the form to the next class", () => {
  const { c, s, t1, t2, cls, care, y, exam } = world(2, 0); c.day = "2026-09-07";
  const a = new LiveAdmissions(s), f = new LiveFees(s, "XAF"), r = a.open("johnny", { name: "Entry", cls: cls[0]!, places: 1, from: c.day, to: "2026-09-30", order: ["date_applied"] }).id!;
  const k = a.apply(r, "mum", [{ name: "Zoe" }]).id!; a.offer("johnny", k, 5); const zoe = a.answer("mum", k, true).id!;
  f.setPlan("bur", { cls: cls[0]!, term: t1, items: [{ name: "Tuition", amount: 90_000 }], due: "2026-09-30" }); f.billClass("bur", cls[0]!, t1); f.pay("off", "mum", 40_000, "cash");
  s.tick("t0", cls[0]!, c.day, zoe, "present"); const w1 = exam(0, t1), w2 = exam(0, t2);
  s.mark("t0", w1, zoe, 64); s.publish(s.draft("t0", zoe, t1, "A good start").id!, "johnny"); assert.equal(s.view("mum", zoe)!.cards.length, 1, "50,000 still owed keeps nothing back");
  c.day = "2027-03-26"; s.mark("t0", w2, zoe, 71); s.publish(s.draft("t0", zoe, t2, "Better still").id!, "johnny");
  assert.equal(f.statement("mum")!.late, 50_000); assert.ok(y.closeYear("johnny", zoe, "2026-2027", [t1, t2], "up", cls[1]!).ok);
  assert.equal(y.average(zoe), 6750); assert.equal(s.learner(zoe)!.cls, cls[1]);      // (64 + 71) / 2 = 67.5
  assert.ok(care.goHome("off", zoe, "mum").ok); assert.equal((y.check(y.issue("johnny", zoe, "mum").code!) as { valid: boolean }).valid, true);
});

test("SCH-02: 2,500 learners, ten days, 25,000 ticks that add up", () => {
  const { s, told, cls, kids, t1 } = world(100, 25); let n = 0;
  for (const d of DAYS) kids.forEach((row, i) => row.forEach((l, j) => { const m: ScHere = j === 0 ? "absent" : j === 1 ? "late" : j === 2 && d === DAYS[0] ? "excused" : "present"; assert.ok(s.tick(`t${i}`, cls[i]!, d, l, m, m === "excused" ? "Hospital" : "").ok); n++; }));
  assert.equal(n, 25_000); const h = kids.flat().map((l) => s.here(l, "2026-09-07", "2026-09-18"));
  // each class each day: 1 away, 1 late, 23 present; 100 excused on the first day only
  assert.deepEqual([sum(h.map((x) => x.absent)), sum(h.map((x) => x.late)), sum(h.map((x) => x.excused)), sum(h.map((x) => x.here))], [1000, 1000, 100, 23_900]);
  assert.equal(told.length, 1000); assert.equal(s.toCheck(t1).length, 100); assert.ok(s.toCheck(t1).every((x) => x.why === "in_a_row" && x.n === 10));
  assert.deepEqual(DAYS.flatMap((d) => cls.flatMap((k) => s.open(k, d))), []);
});

test("SCH-03: five pieces of work with odd maximums, against the exact fraction", () => {
  const { s, cls, kids, t1 } = world(1, 2), [a, b] = kids[0] as [string, string];
  const W = [[7, 5, 1500], [13, 11, 1500], [45, 32, 2000], [60, 47, 2000], [120, 101, 3000]] as const;
  W.forEach(([max, got, weight], i) => { const w = s.addWork("t0", { cls: cls[0]!, subject: "Maths", term: t1, title: `W${i}`, max, weight }).id!; s.mark("t0", w, a, got); if (i !== 1) s.mark("t0", w, b, got); else s.mark("t0", w, b, null, "Away for the national team"); });
  // 5/7 x .15 + 11/13 x .15 + 32/45 x .2 + 47/60 x .2 + 101/120 x .3 = .1071429 + .1269231 + .1422222 + .1566667 + .2525 = .7854549
  assert.equal(s.subject(a, cls[0]!, "Maths", t1).bp, 7855);
  // without the second: .6585318 of .85 = .7747433
  assert.equal(s.subject(b, cls[0]!, "Maths", t1).bp, 7747);
});

test("SCH-04: a court order in the middle of the term holds everywhere at once", () => {
  const { c, s, told, cls, kids, t1, care, y, exam } = world(1, 1), l = kids[0]![0]!, mum = `g${l}`; s.addGuardian("off", l, "dad", "h-dad", "Father"); care.name("dad", l, "aunt");
  s.tick("t0", cls[0]!, DAYS[0]!, l, "absent"); assert.equal(told.length, 2); s.mark("t0", exam(0, t1), l, 80); s.publish(s.draft("t0", l, t1, "Good").id!, "johnny"); assert.ok(s.view("dad", l));
  assert.ok(s.limit("johnny", l, "dad", "no_contact", "Family court, 9 September").ok); told.length = 0;
  s.tick("t0", cls[0]!, DAYS[3]!, l, "absent"); assert.deepEqual(told, [`${mum}:${l}:${DAYS[3]}`]);
  assert.equal(s.view("dad", l), null); assert.ok(!care.mayCollect(l, "dad")); assert.ok(!care.mayCollect(l, "aunt")); assert.equal(care.goHome("off", l, "aunt").why, "may_not_collect");
  assert.equal(care.agree("dad", l, "health").why, "not_allowed"); assert.equal(y.pack("johnny", l, "Lake School", "dad", false).why, "not_agreed"); assert.equal(new LiveFees(s, "XAF").statement("dad"), null);
  assert.ok(!JSON.stringify(s.view(mum, l)).includes("court")); s.limit("johnny", l, "dad", "none", "Order lifted, 1 October"); assert.ok(s.view("dad", l)); assert.ok(c);
});

test("SCH-05: 800 children for 120 places, in the published order to the last one", () => {
  const { c, s, cls } = world(1, 0); c.day = "2026-09-07"; const a = new LiveAdmissions(s);
  const r = a.open("johnny", { name: "Entry", cls: cls[0]!, places: 120, from: "2026-09-07", to: "2026-09-11", order: ["sibling", "distance"] }).id!;
  // every tenth has a sibling here (80); child i lives 10 x (800 - i) metres away, so the last to apply lives nearest
  const id = Array.from({ length: 800 }, (_, i) => a.apply(r, `p${i}`, [{ name: `Child ${i}`, facts: { sibling: i % 10 === 0, distance_m: 10 * (800 - i) } }]).id!);
  for (let i = 0; i < 120; i++) assert.ok(a.offer("johnny", a.list(r)[0]!.child.id, 7).ok);
  assert.equal(a.offer("johnny", a.list(r)[0]!.child.id, 7).why, "no_place");
  const got = new Set(a.children.filter((x) => x.state === "offered").map((x) => x.id)); assert.ok(id.every((x, i) => i % 10 !== 0 || got.has(x)));
  // the 40 other places: the nearest without a sibling, counting down from 799 and skipping 790, 780, 770, 760
  assert.deepEqual([799, 756, 755].map((i) => got.has(id[i]!)), [true, true, false]);
  a.children.filter((x) => x.state === "applied").forEach((x) => a.wait("johnny", x.id)); assert.equal(a.number(id[755]!), 1); assert.equal(a.number(id[1]!), 680);
  for (let i = 0; i < 800; i++) if (got.has(id[i]!) && i % 40 !== 0) a.answer(`p${i}`, id[i]!, true);      // 20 families never answer
  c.day = "2026-09-15"; assert.equal(a.free(r), 20); assert.equal(s.roll(cls[0]!).length, 100);
  for (let i = 0; i < 20; i++) assert.ok(a.offer("johnny", a.list(r)[0]!.child.id, 7).ok); assert.equal(a.free(r), 0);
});

test("SCH-06: 2,500 bills, help and part payments add up to the franc", () => {
  const { c, s, cls, kids, t1 } = world(50, 50); c.day = "2026-09-07"; const f = new LiveFees(s, "XAF");
  cls.forEach((k) => f.setPlan("bur", { cls: k, term: t1, items: [{ name: "Tuition", amount: 61_333 }, { name: "Books", amount: 7_500 }], due: "2026-09-30" }));
  kids.forEach((row) => { f.addHelp("bur", { learner: row[0]!, term: t1, kind: "bursary", from: "School", bp: 3333 }); }); f.help.forEach((h) => f.approveHelp(h.id, "johnny"));
  cls.forEach((k) => assert.equal(f.billClass("bur", k, t1).made.length, 50));
  // 68,833 each; 50 bursaries of 33.33 %: 22,942.04, rounded down to 22,942. 2,500 x 68,833 - 50 x 22,942 = 172,082,500 - 1,147,100
  assert.equal(sum(f.bills.map((b) => b.total)), 170_935_400);
  f.inParts("bur", f.bills[1]!.id, ["2026-09-30", "2026-10-30", "2026-11-30"]); assert.deepEqual(f.bills[1]!.parts.map((p) => p.amount), [22_945, 22_944, 22_944]);
  kids.flat().forEach((l, i) => { if (i % 2 === 0) f.pay("off", `h${l}`, 30_000, "cash"); });
  const e = f.forecast(); assert.equal(e.late, 0); assert.equal(sum(e.days.map((d) => d.amount)), 170_935_400 - 1250 * 30_000); assert.deepEqual(e.days.map((d) => d.due), ["2026-09-30", "2026-10-30", "2026-11-30"]);
  c.day = "2026-10-01"; assert.equal(f.forecast().late, 170_935_400 - 37_500_000 - 45_888);      // all but the two later parts
});

test("SCH-07: the provider answers twice, late and out of order, and nothing is counted twice", () => {
  const { s, cls, kids, t1, t2 } = world(1, 1), l = kids[0]![0]!, h = `h${l}`, f = new LiveFees(s, "XAF");
  for (const [t, a, due] of [[t1, 50_000, "2026-09-30"], [t2, 55_000, "2027-01-31"]] as const) f.setPlan("bur", { cls: cls[0]!, term: t, items: [{ name: "Tuition", amount: a }], due });
  f.billClass("bur", cls[0]!, t1); const a = f.pay("x", h, 30_000, "link").id!, b = f.pay("x", h, 30_000, "link").id!, d = f.pay("x", h, 30_000, "link").id!;
  f.providerAnswer(d, false); f.providerAnswer(b, true); f.providerAnswer(b, true); f.providerAnswer(a, true); f.providerAnswer(a, false); f.providerAnswer(d, true);
  assert.deepEqual([f.owed(f.bills[0]!.id), f.credit(h)], [0, 10_000]); assert.deepEqual(f.pays.map((p) => p.state), ["confirmed", "confirmed", "failed"]);
  f.billClass("bur", cls[0]!, t2); f.useCredit(h); assert.deepEqual([f.owed(f.bills[1]!.id), f.credit(h), f.statement(`g${l}`)!.paid], [45_000, 0, 60_000]);
});

/** A school of `n` classes where the same five teachers teach five subjects. */
function teaching(n: number, days = 5, periods = 6) {
  const T = ["ta", "tb", "tc", "td", "te"], S = ["Maths", "Reading", "Science", "Art", "Sport"];
  const s = new LiveSchool([...OFFICE, ...[...T, "spare1", "spare2"].map((id) => ({ id, name: id, role: "teacher" as const }))], () => "2026-09-07", () => 1); s.addTerm("johnny", "Term 1", "2026-09-07", "2026-12-18");
  const cls = Array.from({ length: n }, (_, i) => s.addClass("off", `Class ${i + 1}`, T[i % 5]!, S.map((subject, j) => ({ subject, teacher: T[j]! }))).id!); cls.forEach((c, i) => { for (let j = 0; j < 30; j++) s.enrol("off", { name: `L${i}-${j}`, adult: false, cls: c }); });
  const t = new LiveTimetable(s, days, periods); return { s, t, cls, S, T };
}

test("SCH-08: 125 lessons for five classes and five teachers in one week, with nothing twice at once", () => {
  const { t, cls, S } = teaching(5); for (let i = 1; i <= 5; i++) t.addRoom("off", `R${i}`, 32);
  const needs: StNeed[] = cls.flatMap((c) => S.map((subject) => ({ cls: c, subject, per_week: 5, kind: "class" })));       // each teacher 25 of 30 periods
  assert.ok(t.propose("off", needs).ok); const l = t.tables[0]!.lessons; assert.equal(l.length, 125); assert.deepEqual(t.clashes(l), []);
  for (const c of cls) for (const x of S) assert.equal(new Set(l.filter((y) => y.cls === c && y.subject === x).map((y) => y.day)).size, 5, "each subject once a day");
  assert.ok(t.approve(t.tables[0]!.id, "johnny").ok); assert.equal(t.day("2026-09-07", { cls: cls[0]! }).length, 5); assert.deepEqual(t.day("2026-09-12", { cls: cls[0]! }), []);
});

test("SCH-09: a week that cannot work says exactly how many lessons are too many", () => {
  const { t, cls } = teaching(5, 5, 4); t.addRoom("off", "R1", 32); t.addRoom("off", "R2", 32); t.addRoom("off", "Small", 20);
  const r = t.propose("off", cls.map((c) => ({ cls: c, subject: "Maths", per_week: 5, kind: "class" })));       // 25 Maths lessons, one teacher, 20 periods
  assert.equal(r.why, "does_not_fit"); assert.equal(sum(r.left!.map((x) => x.missing)), 5); assert.equal(t.tables.length, 0);
});

test("SCH-10: two teachers away on one day are covered without anyone being in two rooms", () => {
  const { t, cls, S } = teaching(5); for (let i = 1; i <= 5; i++) t.addRoom("off", `R${i}`, 32);
  t.propose("off", cls.flatMap((c) => S.map((subject) => ({ cls: c, subject, per_week: 5, kind: "class" })))); t.approve(t.tables[0]!.id, "johnny");
  t.teacherAway("off", "ta", "2026-09-14"); t.teacherAway("off", "tb", "2026-09-14"); assert.equal(t.covers.length, 10);         // five lessons a day each
  for (const c of t.covers) if (c.cover) assert.ok(t.confirmCover(c.id, "johnny").ok);
  assert.ok(t.covers.every((c) => c.cover !== "ta" && c.cover !== "tb")); const at = t.covers.filter((c) => c.by).map((c) => `${c.cover}:${c.lesson.period}`); assert.equal(new Set(at).size, at.length);
  const busy = t.now()!.lessons.filter((l) => l.day === 0).map((l) => `${l.teacher}:${l.period}`); assert.ok(at.every((x) => !busy.includes(x)));
  assert.equal(at.length, 10, "two spare teachers and the free periods of the others are enough");
});

test("SCH-11: 180 learners, three papers, and no two neighbours with the same one", () => {
  const { t, s } = teaching(6); t.addRoom("off", "Hall", 180); const D = { date: "2026-09-14", from: 540, room: "Hall" };
  const extra = s.roll(s.classes[0]!.id).slice(0, 3); extra.forEach((l) => t.arrange("johnny", l.id, 2500, false));
  ["A", "B", "C"].forEach((p, i) => assert.ok(t.addExam("off", { ...D, paper: p, minutes: 100, takers: [...s.roll(s.classes[2 * i]!.id), ...s.roll(s.classes[2 * i + 1]!.id)].map((l) => l.id) }).ok));
  const x = t.seating("Hall", D.date, 540, 12); assert.equal(x.seats.length, 180); assert.equal(x.beside, 0); assert.equal(new Set(x.seats.map((q) => `${q.row}:${q.seat}`)).size, 180);
  assert.equal(x.seats.filter((q) => q.minutes === 125).length, 3); assert.equal(Math.max(...x.seats.map((q) => q.row)), 15);
  assert.equal(t.addExam("off", { ...D, paper: "D", from: 660, minutes: 30, takers: [extra[0]!.id] }).why, "two_at_once");      // 540 + 125 = 665
  assert.ok(t.addExam("off", { ...D, paper: "D", from: 665, minutes: 30, takers: [extra[0]!.id] }).ok);
});

test("SCH-12: a fire drill with 600 inside, on three devices with no internet", () => {
  const { c, s, care, cls, kids } = world(20, 30); kids.forEach((row, i) => row.forEach((l, j) => s.tick(`t${i}`, cls[i]!, c.day, l, j < 28 ? "present" : "absent")));      // 560 here
  care.goHome("off", kids[0]![0]!, `g${kids[0]![0]!}`); for (let i = 0; i < 20; i++) care.staffIn(`t${i}`, true); const v = Array.from({ length: 21 }, (_, i) => care.visitIn("off", `V${i}`, "johnny").id!);
  const e = care.startRoll("t3").id!, list = care.rolls[0]!.list; assert.equal(list.length, 559 + 20 + 21);
  const ids = list.map((x) => x.id), miss = ids[100]!; for (const [n, d] of ["t1", "t2", "off"].entries()) ids.forEach((x, i) => { if (x !== miss && (i % 3 === n || i % 7 === 0)) care.found(e, d, x, 5000 - n); });
  assert.deepEqual(care.missing(e), [miss]); assert.equal(care.endRoll(e, "t3").why, "not_allowed"); assert.equal(care.endRoll(e, "johnny").why, "still_missing");
  assert.equal(list[21]!.found!.t, 4998, "seen by two devices: the first time stays"); assert.ok(v.length); assert.ok(care.endRoll(e, "johnny", "With the nurse, spoken to by phone").ok);
});

test("SCH-13: forty children on a bus and one asleep on the back seat", () => {
  const { c, care, kids, told } = world(1, 40), k = kids[0]!, r = care.addRoute("off", "East", ["A", "B", "C", "D"]).id!; k.forEach((l, i) => { care.agree(`g${l}`, l, "bus"); assert.ok(care.addRider("off", r, l, i % 4, i % 4 === 3).ok); });
  const t = care.startTrip("dri", r, "home").id!; k.slice(0, 38).forEach((l) => care.getOn(t, "dri", l)); assert.deepEqual(care.notOn(t), k.slice(38));
  k.slice(0, 37).forEach((l, i) => assert.ok(care.getOff(t, "dri", l, i % 4 === 3 ? "" : `g${l}`).ok)); assert.deepEqual(care.onBoard(t), [k[37]]);
  assert.equal(care.endTrip(t, "dri", true).why, "someone_on_board"); c.t += 5400 + 900; assert.deepEqual(care.forgotten(5400), [t]);
  assert.equal(care.getOff(t, "dri", k[37]!, "neighbour").why, "may_not_collect"); care.getOff(t, "dri", k[37]!, `g${k[37]}`); assert.ok(care.endTrip(t, "dri", true).ok);
  assert.equal(told.filter((x) => x.includes(":on_bus:")).length, 38); assert.equal(told.filter((x) => x.includes(":off_bus:")).length, 38);
});

test("SCH-14: lunch for 300 with twelve allergies and free meals nobody can see", () => {
  const { c, s, care, kids } = world(10, 30), all = kids.flat(); all.forEach((l, i) => { if (i % 25 === 0) { care.agree(`g${l}`, l, "health"); care.addNote("nur", { learner: l, kind: "allergy", what: "Egg", act: "No egg", foods: ["egg"] }); } if (i % 4 === 0) care.setFree("bur", l, true); });
  const no = all.filter((l) => care.serve("off", l, "lunch", ["rice", "Egg "]).why === "must_not_eat"); assert.equal(no.length, 12); no.forEach((l) => assert.ok(care.serve("off", l, "lunch", ["rice", "beans"]).ok));
  assert.deepEqual(care.mealTotals(c.day, c.day), { served: 300, free: 75 }); assert.deepEqual(Object.keys(care.counter(all[0]!, "lunch", ["rice"])).sort(), ["again", "avoid", "serve"]);
  assert.ok(care.counter(all[1]!, "lunch", ["rice"]).again); assert.equal(care.setFree("t0", all[0]!, true).why, "not_allowed"); assert.ok(s);
});

test("SCH-15: a wrong answer key found after thirty report cards went out", () => {
  const { s, t1, kids, exam } = world(1, 30), k = kids[0]!, w = exam(0, t1, 40); k.forEach((l, i) => s.mark("t0", w, l, 10 + i)); k.forEach((l) => assert.ok(s.publish(s.draft("t0", l, t1, "See the marks").id!, "johnny").ok));
  assert.equal(s.mark("t0", w, k[0]!, 12).why, "reason_missing"); k.forEach((l, i) => assert.ok(s.mark("t0", w, l, Math.min(40, 12 + i), "", "Question 7 had the wrong key").ok));
  k.forEach((l) => { const d = s.draft("t0", l, t1, "See the marks", "Question 7 had the wrong key").id!; assert.ok(s.publish(d, "own").ok); });
  assert.equal(s.cards.filter((x) => x.state === "replaced").length, 30); assert.equal(s.cards.filter((x) => x.state === "published" && x.version === 2).length, 30); assert.ok(s.cards.every((x) => s.unchanged(x.id)));
  assert.deepEqual([s.card(k[0]!, t1)!.subjects[0]!.bp, s.card(k[29]!, t1)!.subjects[0]!.bp], [3000, 10_000]);      // 12 of 40; 41 held to 40 of 40
  assert.deepEqual(s.markOf(w, k[0]!)!.was.map((x) => [x.points, x.reason]), [[10, "Question 7 had the wrong key"]]);
});

test("SCH-16: a learner changes school twice and the record arrives whole", () => {
  const A = world(2, 1), B = world(2, 0), C = world(2, 0), l = A.kids[0]![0]!; A.s.mark("t0", A.exam(0, A.t1), l, 70); A.s.publish(A.s.draft("t0", l, A.t1, "Good").id!, "johnny"); A.y.closeYear("johnny", l, "2026", [A.t1], "up", A.cls[1]!);
  const l2 = B.y.takeIn("johnny", A.y.pack("johnny", l, "B", `g${l}`, false).pack!, B.cls[0]!, `g${l}`).id!; B.s.mark("t0", B.exam(0, B.t1), l2, 85); B.s.publish(B.s.draft("t0", l2, B.t1, "Good").id!, "johnny"); B.y.closeYear("johnny", l2, "2027", [B.t1], "up", B.cls[1]!);
  const p = B.y.pack("johnny", l2, "C", `g${l}`, false).pack!, bad = structuredClone(p); bad.years[0]!.subjects[0]!.bp = 9900; assert.equal(C.y.takeIn("johnny", bad, C.cls[0]!, "g").why, "changed_on_the_way");
  const l3 = C.y.takeIn("johnny", p, C.cls[0]!, `g${l}`).id!; assert.deepEqual(C.y.history(l3).map((x) => [x.year, x.subjects[0]!.bp]), [["2026", 7000], ["2027", 8500]]); assert.equal(C.y.average(l3), 7750);
});

test("SCH-17: the census of 2,500 learners, wrong first and corrected after it was sent", () => {
  const { s, cls, kids, t1, y } = world(100, 25), all = kids.flat(); kids.forEach((row, i) => row.forEach((l) => s.tick(`t${i}`, cls[i]!, DAYS[0]!, l, "present")));
  all.slice(0, 40).forEach((l) => s.leave("off", l, "2026-09-15", "Moved away")); const sent: string[] = []; y.partner = (r) => sent.push(JSON.stringify(r));
  const id = y.makeReturn("off", "Census", t1).id!, line = (r: string, f: string): number => y.returns.find((x) => x.id === r)!.lines.find((x) => x.figure === f)!.total;
  assert.deepEqual([line(id, "enrolled"), line(id, "left"), line(id, "class:Class 1"), line(id, "sessions_here")], [2500, 40, 25, 2500]); assert.deepEqual(y.problems(id), []);
  assert.equal(y.approveReturn(id, "off").why, "not_allowed"); y.approveReturn(id, "johnny"); y.send(id, "johnny"); y.answer(id, true); assert.ok(!sent[0]!.includes("Learner") && !all.some((l) => sent[0]!.includes(`"${l}"`)));
  s.leave("off", all[40]!, "2026-09-16", "Found out later"); const n = y.makeReturn("off", "Census", t1, id).id!; assert.equal(line(n, "left"), 41); assert.equal(line(id, "left"), 40); assert.equal(y.counts("johnny", n, "left")!.length, 41);
});

test("SCH-18: 300 learners watched, and only those past the line are named", () => {
  const { c, s, cls, kids, t1, t2, y, exam } = world(10, 30), w1 = cls.map((_, i) => exam(i, t1)), w2 = cls.map((_, i) => exam(i, t2)); c.day = "2027-03-26";
  kids.forEach((row, i) => row.forEach((l, j) => { s.mark(`t${i}`, w1[i]!, l, 80); s.mark(`t${i}`, w2[i]!, l, 80 - j); for (const t of [t1, t2]) s.publish(s.draft(`t${i}`, l, t, "x").id!, "johnny"); }));
  const f = y.look(t2, t1, "cou"); assert.equal(f.length, 150);                          // falls of 15 to 29 points: 15 in each of ten classes
  assert.equal(Math.min(...f.map((x) => x.reasons[0]!.n)), 1500); assert.deepEqual(y.look(t2, t1, "cou"), []);
  f.forEach((x) => y.done(x.id, "cou", false, "Known: longer way to school this term")); assert.deepEqual(y.look(t2, t1, "cou"), []); assert.ok(s.learners.every((l) => l.state === "enrolled"));
});

test("SCH-19: three days without internet, four devices, every tick sent twice", () => {
  const { s, cls, kids, y } = world(20, 30), ops: SyOp[] = []; const seq = [0, 0, 0, 0];
  DAYS.slice(0, 3).forEach((day, d) => kids.forEach((row, i) => row.forEach((learner, j) => { const n = i % 4; ops.push({ device: `d${n}`, seq: ++seq[n]!, t: d * 10_000 + i * 100 + j, kind: "tick", by: `t${i}`, a: { cls: cls[i]!, day, part: 1, learner, mark: j ? "present" : "absent", reason: "" } }); })));
  // the office's phone says that the first learner of each class was there on the first day after all
  kids.forEach((row, i) => ops.push({ device: "phone", seq: i + 1, t: 90_000 + i, kind: "tick", by: "off", a: { cls: cls[i]!, day: DAYS[0]!, part: 1, learner: row[0]!, mark: "present", reason: "" } }));
  const r = y.join([...ops].reverse()), again = y.join(ops); assert.deepEqual([r.joined, r.clash, r.refused.length], [1800, 20, 0]); assert.deepEqual([again.joined, again.twice, again.clash], [0, 1820, 0]);
  assert.equal(y.clashes.length, 20); y.clashes.forEach((c, i) => assert.ok(y.settle(c.id, "johnny", i < 5, "Asked the teacher").ok));
  assert.equal(sum(kids.map((row) => s.here(row[0]!, DAYS[0]!, DAYS[2]!).absent)), 55);        // 20 x 3, five of them put right
});

test("SCH-20: 1,000 learners and three years of marks move in, and one wrong line stops them all", () => {
  const { s, y, kids } = world(40, 0), H = ["ref", "name", "class", "start_on", "adult", "guardian_ref", "household"], rows = Array.from({ length: 1000 }, (_, i) => [`R${i}`, `Learner ${i}`, `Class ${(i % 40) + 1}`, "02/09/2024", "", `p${i >> 1}`, `home${i >> 1}`]);
  const bad = rows.map((r, i) => (i === 700 ? [...r.slice(0, 2), "Class 41", ...r.slice(3)] : r)); assert.deepEqual(y.moveIn("johnny", "learners", H, bad, "day_first").errors!.map((e) => [e.row, e.column]), [[701, "class"]]); assert.equal(s.learners.length, 0);
  assert.equal(y.moveIn("johnny", "learners", H, rows, "day_first").n, 1000); assert.equal(s.roll(s.classes[0]!.id).length, 25); assert.equal(s.learners[0]!.since, "2024-09-02"); assert.equal(new Set(s.guardians.map((g) => g.household)).size, 500);
  const M = rows.flatMap((r) => ["2023", "2024", "2025"].map((yr, k) => [r[0]!, yr, "Maths", String(60 + k * 7)])); assert.equal(y.moveIn("johnny", "past_marks", ["learner_ref", "year", "subject", "mark"], M).n, 3000);
  assert.ok(s.learners.every((l) => y.average(l.id) === 6700)); assert.equal(y.moveIn("johnny", "learners", H, rows.slice(0, 1), "day_first").errors![0]!.issue, "duplicate_ref"); assert.equal(kids.length, 40);      // (60 + 67 + 74) / 3 = 67
});
