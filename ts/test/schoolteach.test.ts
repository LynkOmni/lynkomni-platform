/** LynkSchool's teaching: every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveSchool } from "../src/schoollive.js";
import { LiveTeaching } from "../src/schoolteach.js";

const make = () => {
  const c = { day: "2026-09-07", t: 1, k: 0 };                                                         // a Monday
  const s = new LiveSchool([{ id: "ama", name: "Ama", role: "head" }, { id: "olu", name: "Olu", role: "owner" }, { id: "omar", name: "Omar", role: "office" }, { id: "tia", name: "Tia", role: "teacher" }, { id: "ben", name: "Ben", role: "teacher" }, { id: "cleo", name: "Cleo", role: "counsellor" }], () => c.day, () => ++c.t);
  const term = s.addTerm("ama", "Term 1", "2026-09-07", "2026-12-18").id!, cls = s.addClass("omar", "Primary 4", "tia", [{ subject: "Maths", teacher: "tia" }, { subject: "Science", teacher: "ben" }]).id!;
  const zoe = s.enrol("omar", { name: "Zoe", adult: false, cls }).id!, kai = s.enrol("omar", { name: "Kai", adult: false, cls }).id!; s.addGuardian("omar", zoe, "nadia", "h1", "Mother");
  const T = new LiveTeaching(s, () => `SHEET-${++c.k}`), pt = (text: string) => T.addPoint("ama", { cls, subject: "Maths", text, source: "Ministry, 2025" }).id!;
  return { c, s, T, term, cls, zoe, kai, pt };
};

test("the curriculum is the school's own, and only a lesson really taught teaches a point", () => {
  const { c, T, cls, pt } = make(), a = pt("Fractions"), b = pt("Decimals"), d = pt("Angles");
  assert.equal(T.addPoint("tia", { cls, subject: "Maths", text: "x", source: "y" }).why, "not_allowed"); assert.equal(T.addPoint("ama", { cls, subject: "Maths", text: "Time", source: " " }).why, "source_missing"); assert.equal(T.addPoint("ama", { cls, subject: "Maths", text: "fractions", source: "z" }).why, "same_point");
  const l = (day: string, points: string[], from = "") => T.plan("tia", { cls, subject: "Maths", day, title: "Lesson", points, minutes: 45, steps: "Cut a cake" }, from);
  const one = l("2026-09-07", [a, a]).id!, two = l("2026-09-08", [a, b]).id!, draft = l("2026-09-07", [d], "lynkassist").id!;
  assert.equal(T.plan("ben", { cls, subject: "Maths", day: "2026-09-08", title: "x", points: [], minutes: 45, steps: "" }).why, "not_allowed"); assert.equal(l("2026-12-25", []).why, "no_school");
  assert.equal(T.covered(cls, "Maths").bp, 0); assert.ok(T.taught("tia", one).ok); assert.equal(T.covered(cls, "Maths").bp, 3333);                // 1 of 3 = 33.33 %
  assert.equal(T.taught("tia", two).why, "too_early"); assert.equal(T.taught("tia", draft).why, "draft");
  c.day = "2026-09-09"; assert.deepEqual(T.untold(cls).map((x) => x.id), [two], "a draft is nobody's promise"); assert.ok(T.taught("ama", two).ok, "a cover lesson, said by the head");
  assert.equal(T.covered(cls, "Maths").bp, 6667);                                                       // fractions counts once: 2 of 3 = 66.67 %
  assert.equal(T.covered(cls, "Science").bp, null); T.endPoint("ama", d); assert.equal(T.points.find((x) => x.id === d)!.ended, true, "a draft names it, so it stays in the record"); assert.equal(T.covered(cls, "Maths").bp, 10000);
});

test("an evening's homework is added up over every subject, and too much needs a reason", () => {
  const { T, cls } = make(), set = (by: string, subject: string, due: string, minutes: number, why = "", kind: "homework" | "revision" = "homework") => T.setHomework(by, { cls, subject, title: "Page 12", due, minutes, kind }, why);
  assert.ok(set("tia", "Maths", "2026-09-10", 100).ok);                                                   // Monday to Thursday: three evenings, 34 + 33 + 33
  assert.deepEqual([...T.evenings(cls)], [["2026-09-07", 34], ["2026-09-08", 33], ["2026-09-09", 33]]);
  const r = set("ben", "Science", "2026-09-08", 30); assert.equal(r.why, "too_much"); assert.deepEqual(r.over, [{ day: "2026-09-07", minutes: 64 }]);                   // 34 + 30 = 64, more than 60
  assert.ok(set("ben", "Science", "2026-09-08", 26).ok, "34 + 26 = 60 fits"); assert.equal(set("ben", "Science", "2026-09-08", 5).why, "too_much"); assert.ok(set("ben", "Science", "2026-09-08", 5, "The museum visit is tomorrow").ok);
  assert.equal(T.homework.at(-1)!.over, "The museum visit is tomorrow"); assert.ok(set("tia", "Maths", "2026-12-28", 240, "", "revision").ok, "holiday revision is by choice"); assert.equal(set("tia", "Maths", "2026-12-28", 30).why, "no_school");
  assert.equal(T.setNight("tia", cls, 90).why, "not_allowed"); assert.ok(T.setNight("ama", cls, 90).ok); assert.ok(set("ben", "Science", "2026-09-08", 25).ok, "34 + 26 + 5 + 25 = 90");
});

test("paper sheets carry a code and no name, late is only written down, and revision is never late", () => {
  const { c, T, cls, zoe, kai } = make(), h = T.setHomework("tia", { cls, subject: "Maths", title: "Page 12", due: "2026-09-08", minutes: 30 }).id!, v = T.setHomework("tia", { cls, subject: "Maths", title: "Holiday", due: "2026-09-08", minutes: 30, kind: "revision" }).id!;
  const p = T.paper("tia", h)!; assert.equal(p.length, 2); assert.ok(!JSON.stringify(p.map((x) => x.code)).includes("Zoe")); assert.equal(T.scan("tia", "SHEET-9").why, "no_sheet");
  assert.equal(T.scan("tia", ` ${p[0]!.code} `).learner, zoe); assert.equal(T.stateOf(h, zoe), "handed_in"); c.day = "2026-09-09"; assert.deepEqual(T.missing(h), [kai]); assert.deepEqual(T.missing(v), []);
  assert.ok(T.scan("ben", p[1]!.code).ok); assert.equal(T.stateOf(h, kai), "late"); assert.ok(T.handIn(v, kai, "online").ok); assert.equal(T.stateOf(v, kai), "handed_in");
  const again = T.paper("tia", h)!; assert.equal(T.scan("tia", p[0]!.code).why, "no_sheet", "new sheets end the old codes"); assert.ok(T.scan("tia", again[0]!.code).ok); assert.equal(T.homework[0]!.hand[zoe]!.day, "2026-09-07", "the first time counts");
});

test("a learner who was away gets what was taught and set, once, without the reason", () => {
  const { c, s, T, cls, zoe, kai, pt } = make(), a = pt("Fractions"), l = T.plan("tia", { cls, subject: "Maths", day: "2026-09-07", title: "Halves", points: [a], minutes: 45, steps: "" }).id!, not = T.plan("ben", { cls, subject: "Science", day: "2026-09-07", title: "Plants", points: [], minutes: 45, steps: "" }).id!;
  s.tick("tia", cls, "2026-09-07", zoe, "excused", "Hospital"); s.tick("tia", cls, "2026-09-07", kai, "present"); T.taught("tia", l); const h = T.setHomework("tia", { cls, subject: "Maths", title: "Page 12", due: "2026-09-10", minutes: 30 }).id!;
  assert.deepEqual(T.catchUp(zoe).map((x) => [x.kind, x.about]), [["lesson", l], ["homework", h]], `${not} was never taught`); assert.ok(!JSON.stringify(T.catchUp(zoe)).includes("Hospital")); assert.deepEqual(T.catchUp(kai), []);
  assert.equal(T.caughtUp("cleo", zoe, l).why, "not_allowed"); assert.ok(T.caughtUp("ben", zoe, l).ok); T.handIn(h, zoe, "basic_phone"); assert.deepEqual(T.catchUp(zoe), []);
  c.day = "2026-09-08"; assert.equal(T.family("nadia", zoe)!.homework.length, 1); assert.equal(T.family("nadia", kai), null); s.limit("ama", zoe, "nadia", "no_contact", "Court order 12"); assert.equal(T.family("nadia", zoe), null);
});

test("at home, paper and phone count like online, and silence is never marked absent", () => {
  const { c, s, T, cls, zoe, kai } = make(); assert.equal(T.fromHome("tia", cls, "2026-09-08", "2026-09-10", "Flood").why, "not_allowed"); assert.equal(T.fromHome("ama", cls, "2026-09-08", "2026-11-07", "Flood").why, "days", "61 days"); const id = T.fromHome("ama", cls, "2026-09-08", "2026-09-10", "Flood").id!;
  assert.equal(T.tookPart("tia", cls, zoe, "paper").why, "not_home"); c.day = "2026-09-08"; assert.ok(T.tookPart("tia", cls, zoe, "basic_phone").ok); assert.equal(s.session(cls, "2026-09-08")!.ticks[zoe]!.at(-1)!.mark, "present"); assert.deepEqual(T.quiet(cls), [kai]); assert.equal(s.session(cls, "2026-09-08")!.ticks[kai], undefined);
  assert.equal(T.fromHome("ama", cls, "2026-09-10", "2026-09-12", "x").why, "already_home"); assert.ok(T.backAtSchool("ama", id).ok); assert.equal(T.homeOn(cls, "2026-09-09"), undefined); assert.ok(T.fromHome("ama", cls, "2026-09-10", "2026-09-12", "Storm").ok);
});

test("a learning plan starts only with the guardian's yes and a second head, and teachers never read why", () => {
  const { c, T, s, zoe } = make(), d = { learner: zoe, goal: "Reads a page alone", why: "Tested by Dr Lee", steps: [{ what: "Sit in front", who: "tia" }], review: "2026-10-07" }; assert.equal(T.planFor("tia", d).why, "not_allowed"); assert.equal(T.planFor("ama", { ...d, review: "2026-09-10" }).why, "days", "three days is less than seven");
  const p = T.planFor("ama", d).id!; assert.equal(T.approvePlan("ama", p).why, "own_work"); assert.ok(T.approvePlan("olu", p).ok); assert.equal(T.planSeen("tia", zoe), null, "not agreed yet"); assert.equal(T.agree("someone", p).why, "not_allowed"); assert.ok(T.agree("nadia", p).ok);
  assert.deepEqual(T.planSeen("tia", zoe), { goal: d.goal, steps: d.steps, review: d.review }); assert.equal(T.planSeen("nadia", zoe)!.why, d.why); assert.equal(T.planSeen("omar", zoe), null); assert.equal(s.looks.filter((x) => x.what === "plan" && !x.ok).length, 1);
  c.day = "2026-10-08"; assert.equal(T.lookAgain("cleo", p, "Better", null).why, "not_allowed"); assert.ok(T.lookAgain("cleo", p, "Better", "2026-11-08").ok); assert.ok(T.lookAgain("ama", p, "Reached", null).ok); assert.equal(T.planSeen("tia", zoe), null); assert.equal(T.plans[0]!.looks.length, 2);
});

test("the head's report is counted from the records, names no learner and shows any later change", () => {
  const { c, s, T, term, cls, zoe, kai, pt } = make(), a = pt("Fractions"); pt("Decimals"); const l = T.plan("tia", { cls, subject: "Maths", day: "2026-09-07", title: "Halves", points: [a], minutes: 45, steps: "" }).id!; T.plan("tia", { cls, subject: "Maths", day: "2026-09-08", title: "More", points: [], minutes: 45, steps: "" }); T.taught("tia", l);
  s.tick("tia", cls, "2026-09-07", zoe, "absent"); s.tick("tia", cls, "2026-09-07", kai, "present"); c.day = "2026-09-08"; s.tick("tia", cls, "2026-09-08", kai, "present"); T.setHomework("tia", { cls, subject: "Maths", title: "Essay", due: "2026-09-09", minutes: 70 }, "Exam week");
  const r = T.report("ama", term)!; assert.equal(T.report("tia", term), null); assert.deepEqual(r.registers, { open: 1, of: 2 }, "Tuesday has no mark for Zoe"); assert.deepEqual(r.curriculum[0], { cls, subject: "Maths", taught: 1, of: 2, bp: 5000 });
  assert.deepEqual(r.lessons, { planned: 2, taught: 1 }); assert.deepEqual(r.homework, { set: 1, over: 1 }); assert.equal(r.catch_up, 1); assert.deepEqual(r.plans, { running: 0, past: 0 }); assert.ok(!JSON.stringify(r).includes("Zoe")); assert.ok(T.reportUnchanged(r)); assert.ok(!T.reportUnchanged({ ...r, catch_up: 0 }));
});
