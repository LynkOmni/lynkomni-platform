/** LynkSchool's timetable, cover and exams: each case can be checked by hand on paper. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveSchool } from "../src/schoollive.js";
import { LiveTimetable } from "../src/schooltime.js";

const make = (days = 5, periods = 4) => {
  const s = new LiveSchool([["head", "head"], ["off", "office"], ["ta", "teacher"], ["tb", "teacher"], ["tc", "teacher"], ["td", "teacher"]].map(([id, role]) => ({ id: id!, name: id!, role: role as "head" })), () => "2026-09-07", () => 1);
  s.addTerm("head", "Term 1", "2026-09-07", "2026-12-18");
  const a = s.addClass("off", "A", "ta", [{ subject: "Maths", teacher: "ta" }, { subject: "Science", teacher: "tb" }]).id!, b = s.addClass("off", "B", "tc", [{ subject: "Maths", teacher: "ta" }, { subject: "Science", teacher: "tc" }]).id!;
  const kids = (cls: string, n: number): string[] => Array.from({ length: n }, (_, i) => s.enrol("off", { name: `${cls}${String(i).padStart(2, "0")}`, adult: false, cls }).id!);
  const t = new LiveTimetable(s, days, periods); return { s, t, a, b, ka: kids(a, 4), kb: kids(b, 3) };
};

test("a proposed timetable has every lesson and nothing twice at once", () => {
  const { t, a, b } = make(); t.addRoom("off", "R1", 4); t.addRoom("off", "R2", 30); t.addRoom("off", "Lab", 30, "lab");
  for (const p of [0, 1, 2, 3]) t.away.add(`ta:0:${p}`);                             // Tia cannot come on Mondays
  const needs = [{ cls: a, subject: "Maths", per_week: 5, kind: "class" }, { cls: b, subject: "Maths", per_week: 5, kind: "class" }, { cls: a, subject: "Science", per_week: 3, kind: "lab" }, { cls: b, subject: "Science", per_week: 3, kind: "lab" }];
  assert.equal(t.propose("ta", needs).why, "not_allowed");
  const id = t.propose("off", needs).id!, l = t.tables[0]!.lessons;
  assert.equal(l.length, 16); assert.deepEqual(t.clashes(l), []); assert.ok(l.every((x) => x.teacher !== "ta" || x.day !== 0));
  assert.equal(new Set(l.filter((x) => x.cls === a && x.subject === "Science").map((x) => x.day)).size, 3);      // three different days
  assert.equal(Math.max(...[1, 2, 3, 4].map((d) => l.filter((x) => x.cls === a && x.subject === "Maths" && x.day === d).length)), 2);   // five in four days: one day has two
  t.propose("off", needs); assert.deepEqual(t.tables[0]!.lessons, l);                // the same needs, the same proposal
  assert.equal(t.approve(id, "head").why, "nothing_waiting"); assert.equal(t.approve(t.tables[0]!.id, "off").why, "not_allowed"); assert.ok(t.approve(t.tables[0]!.id, "head").ok);
  assert.equal(t.save("off", [l[0]!, { ...l[1]!, day: l[0]!.day, period: l[0]!.period, room: l[0]!.room }]).why, "clash");
});

test("when it cannot fit, the lessons left over are named", () => {
  const { t, a, b } = make(1, 4); t.addRoom("off", "R1", 30); t.addRoom("off", "R2", 30);
  // one day of four periods; Tia is needed for five lessons
  const r = t.propose("off", [{ cls: a, subject: "Maths", per_week: 3, kind: "class" }, { cls: b, subject: "Maths", per_week: 2, kind: "class" }]);
  assert.equal(r.why, "does_not_fit"); assert.equal(r.left!.reduce((x, y) => x + y.missing, 0), 1); assert.equal(t.tables.length, 0);
});

test("cover goes to someone free, the subject first, then whoever covered least, and a head confirms", () => {
  const { t, a, b } = make(5, 3); t.addRoom("off", "R1", 30); t.addRoom("off", "R2", 30);
  const L = (cls: string, subject: string, teacher: string, room: string, period: number) => ({ cls, subject, teacher, room, day: 0, period });
  t.save("off", [L(a, "Science", "tb", "R1", 0), L(b, "Science", "tc", "R2", 0), L(a, "Science", "tb", "R1", 1), L(b, "Maths", "ta", "R2", 1), L(a, "Science", "tb", "R1", 2)]); t.approve(t.tables[0]!.id, "head");
  const c = t.teacherAway("off", "tb", "2026-09-14").covers!;                          // a Monday
  // period 1: Tia (no science) or Td (none): Tia is free, both never covered; Tia has a lesson that day, Td none. Period 2 and 3: Tc teaches science.
  assert.deepEqual(c.map((x) => x.cover), ["td", "tc", "tc"]);
  assert.equal(t.confirmCover(c[0]!.id, "off").why, "not_allowed"); assert.equal(t.confirmCover(c[1]!.id, "head", "ta").why, "not_free");   // Tia teaches B then
  for (const x of c) assert.ok(t.confirmCover(x.id, "head").ok);
  assert.deepEqual(t.day("2026-09-14", { teacher: "tc" }).map((l) => [l.period, l.cls === a]), [[0, false], [1, true], [2, true]]);
  assert.deepEqual(t.day("2026-09-14", { teacher: "tb" }), []); assert.equal(t.day("2026-09-21", { teacher: "tb" }).length, 3);
  assert.deepEqual(t.teacherAway("off", "tb", "2026-09-14").covers, []);                // told twice, covered once
  assert.equal(t.teacherAway("off", "tb", "2026-09-12").why, "no_school");              // a Saturday
});

test("no learner has two exams at once, and neighbours have different papers", () => {
  const { t, ka, kb } = make(); t.addRoom("off", "Hall", 7); const D = { date: "2026-09-14", from: 540, room: "Hall" };
  t.arrange("head", ka[0]!, 2500, true);                                              // a quarter more time, in a room apart
  const m = t.addExam("off", { ...D, paper: "Maths A", minutes: 90, takers: ka }).id!;
  assert.equal(t.minutesFor(t.exams[0]!, ka[0]!), 113);                                // 90 + 22.5, rounded up
  assert.deepEqual(t.addExam("off", { ...D, paper: "Music", from: 640, minutes: 60, takers: [ka[0]!, kb[0]!] }).who, [ka[0]]);   // still writing until 540 + 113 = 653
  assert.ok(t.addExam("off", { ...D, paper: "Maths B", minutes: 90, takers: kb }).ok);
  const s = t.seating("Hall", D.date, 560, 2);
  assert.equal(s.seats.length, 6); assert.equal(s.beside, 0); assert.deepEqual(s.apart, [ka[0]]);
  assert.deepEqual(s.seats.map((x) => x.paper.at(-1)).join(""), "ABBAAB");
  assert.equal(t.addExam("off", { ...D, paper: "Art", minutes: 30, takers: Array.from({ length: 2 }, (_, i) => t.school.enrol("off", { name: `x${i}`, adult: true, cls: t.school.classes[0]!.id }).id!) }).why, "room_full");   // 6 seats taken of 7
  assert.ok(m);
});
