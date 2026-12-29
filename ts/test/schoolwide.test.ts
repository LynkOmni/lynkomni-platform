/** LynkSchool around the classroom: shifts, houses, leaders, plans after school, exam lists, letters and missing teachers; figures worked by hand. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveSchool } from "../src/schoollive.js";
import { LiveSchoolWide, swdTeachers } from "../src/schoolwide.js";
import type { StLesson } from "../src/schooltime.js";

const make = (n = 6, lessons: Record<string, StLesson[]> = {}, merits: Record<string, number> = {}) => {
  const c = { day: "2026-09-07", t: 1, k: 0 }, s = new LiveSchool([{ id: "ama", name: "Ama", role: "head" }, { id: "olu", name: "Olu", role: "owner" }, { id: "omar", name: "Omar", role: "office" }, { id: "tia", name: "Tia", role: "teacher" }, { id: "ben", name: "Ben", role: "teacher" }], () => c.day, () => ++c.t);
  const a = s.addClass("omar", "4A", "tia", [{ subject: "Maths", teacher: "tia" }]).id!, b = s.addClass("omar", "4B", "ben", [{ subject: "Maths", teacher: "ben" }]).id!, L = Array.from({ length: n }, (_, i) => { const l = s.enrol("omar", { name: `L${i}`, adult: false, cls: i % 2 ? b : a }).id!; s.addGuardian("omar", l, `g${i}`, `h${Math.floor(i / 3)}`, ""); return l; });
  return { c, s, a, b, L, W: new LiveSchoolWide(s, () => `LT-${++c.k}`, (x) => lessons[x] ?? [], (l) => merits[l] ?? 0) };
};
const les = (teacher: string, room: string, day: number, period: number): StLesson => ({ cls: "x", subject: "Maths", teacher, room, day, period });

test("two shifts keep a teacher's rest and never share a room", () => {
  const T: Record<string, StLesson[]> = {}, { a, b, W } = make(2, T), d = { name: "Morning", from: 450, minutes: 45, pause: 5, classes: [a] }; assert.equal(W.addShift("tia", d).why, "not_allowed"); assert.equal(W.addShift("omar", { ...d, minutes: 10 }).why, "time"); const m = W.addShift("omar", d).id!; assert.equal(W.addShift("omar", { ...d, name: "Noon" }).why, "class", "a class has one shift"); const n = W.addShift("omar", { name: "Afternoon", from: 735, minutes: 45, pause: 5, classes: [b] }).id!;
  assert.deepEqual(W.clock(m, 5), { from: 700, to: 745 }, "450 + 5 x 50"); assert.deepEqual(W.clock(n, 0), { from: 735, to: 780 }); T[m] = [les("tia", "R1", 0, 5), les("ben", "R2", 0, 4), les("tia", "R1", 1, 0)]; T[n] = [les("ben", "R1", 0, 0), les("tia", "R3", 1, 0), les("tia", "R2", 0, 1)];
  assert.deepEqual(W.between().map((x) => [x.why, x.who, x.day, x.gap]).sort(), [["room", "R1", 0, -10]], "R1 is used until 745 and again from 735; Ben ends at 695 and starts at 735: 40 minutes; Tia ends at 745 and starts at 785: 40"); T[n]!.push(les("tia", "R4", 0, 0)); assert.deepEqual(W.between().filter((x) => x.why === "rest").map((x) => [x.who, x.gap]), [["tia", -10]]);
  assert.equal(W.teaches("tia", 0, 740, 750), true); assert.equal(W.teaches("tia", 2, 740, 750), false); assert.equal(W.teaches("ben", 0, 695, 735), false, "the minute it ends is free");
});

test("houses stay even, a household stays together, and a small house shows no points", () => {
  const merits: Record<string, number> = {}, { L, W, s } = make(12, {}, merits); assert.equal(W.fill("omar").why, "no_house"); const r = W.addHouse("omar", "Red").id!, g = W.addHouse("omar", "Green").id!; assert.equal(W.addHouse("omar", "red").why, "name"); assert.equal(W.fill("omar").placed, 12); assert.deepEqual([r, g].map((h) => W.members(h).length), [6, 6], "four households of three"); for (let i = 0; i < 12; i += 3) assert.equal(new Set(L.slice(i, i + 3).map((l) => W.inHouse[l])).size, 1);
  for (const l of L) merits[l] = 2; assert.deepEqual(W.points().map((x) => x.points), [12, 12]); for (const l of W.members(r).slice(0, 2)) s.leave("omar", l, "2026-09-07", "Moved"); assert.deepEqual(W.points().map((x) => x.points), [null, 12], "four are too few"); assert.equal(W.fill("omar").placed, 0);
});

test("a learner leads only with a head's and the family's yes, and only until the day", () => {
  const { c, L, W } = make(), d = { learner: L[0]!, role: "Prefect", until: "2026-12-18" }, id = W.name("tia", d).id!; assert.equal(W.name("ama", d).why, "state"); assert.equal(W.approveLeader("tia", id).why, "not_allowed"); W.approveLeader("ama", id); assert.deepEqual(W.leading(), []); assert.equal(W.agreeLeader("g1", id, true).why, "not_allowed"); W.agreeLeader("g0", id, true); assert.equal(W.leading().length, 1); c.day = "2026-12-19"; assert.equal(W.leading().length, 0); assert.ok(W.name("tia", { ...d, until: "2027-03-26" }).ok, "a new term may start");
});

test("a plan for after school belongs to the family, and nothing is sent while a paper is missing", () => {
  const { c, L, W } = make(), l = L[0]!, d = { learner: l, kind: "study" as const, place: "College of Fine Art", due: "2026-09-30", papers: ["Record", "Photo", "Record"] }; assert.equal(W.addPlan("g1", d).why, "not_allowed"); assert.equal(W.addPlan("ben", d).why, "not_allowed", "Ben does not teach this learner"); const a = W.addPlan("tia", d).id!; assert.equal(W.soon().length, 0, "23 days away"); c.day = "2026-09-16"; assert.deepEqual(W.soon().map((x) => x.missing), [["Record", "Photo"]]);
  W.paperIn("tia", a, "Record"); assert.equal(W.sent("g0", a).why, "papers"); W.paperIn("g0", a, "Photo"); assert.equal(W.sent("tia", a).why, "not_allowed", "only the family sends it"); W.recommend("tia", a, "Works with care"); assert.equal(W.approveWord("tia", a).why, "not_allowed"); assert.ok(W.approveWord("ama", a).ok); assert.ok(W.sent("g0", a).ok); assert.equal(W.take("g0", a).why, "state"); W.answered("g0", a, true); assert.ok(W.take("g0", a).ok);
  const b = W.addPlan("g0", { ...d, place: "Harbour School", papers: [] }).id!; W.sent("g0", b); W.answered("g0", b, true); assert.equal(W.take("g0", b).why, "one_taken"); W.drop("g0", a); assert.ok(W.take("g0", b).ok); assert.deepEqual(W.plansFor("g1", l), []); assert.equal(W.plansFor("ama", l).length, 2); const z = W.addPlan("g0", d).id!; W.paperIn("g0", z, "Record"); W.paperIn("g0", z, "Photo"); c.day = "2026-10-01"; assert.equal(W.sent("g0", z).why, "too_late"); assert.equal(W.soon()[0]!.past, true);
});

test("an exam list is approved only when nothing is missing, never changes, and numbers come only from the board", () => {
  const { s, L, W } = make(4), d = { name: "Finals", due: "2026-10-15", least: 2, most: 3 }; assert.equal(W.addList("tia", d).why, "not_allowed"); const x = W.addList("omar", d).id!, sub = ["Maths", "Science"]; W.enter("omar", x, L[0]!, "Zoe Ama", sub); W.enter("omar", x, L[1]!, "Kai Bo", ["Maths"]); W.enter("omar", x, L[2]!, "zoe  ama", sub);
  assert.deepEqual(W.missing(x).map((m) => [L.indexOf(m.learner), m.why]), [[0, "paper"], [0, "twice"], [1, "paper"], [1, "few"], [2, "paper"], [2, "twice"]]); for (const l of L.slice(0, 3)) W.sawPaper("omar", x, l); assert.equal(W.missing(x).length, 1, "two people may share a name once both papers were seen"); assert.equal(W.approveList("ama", x).why, "missing"); W.enter("omar", x, L[1]!, "Kai Bo", sub); assert.equal(W.missing(x).length, 0, "the same name keeps its paper"); assert.equal(W.approveList("omar", x).why, "not_allowed"); assert.equal(W.fromBoard(x, L[0]!, { number: "1" }).why, "state"); assert.ok(W.approveList("ama", x).ok);
  assert.equal(W.enter("omar", x, L[3]!, "New", sub).why, "state"); assert.equal(W.fromBoard(x, L[0]!, { subject: "Maths", result: "A" }).why, "result", "no number yet"); assert.ok(W.fromBoard(x, L[0]!, { number: "0451" }).ok); assert.ok(W.fromBoard(x, L[0]!, { number: "0451" }).ok, "a repeat changes nothing"); assert.equal(W.fromBoard(x, L[1]!, { number: "0451" }).why, "number"); assert.equal(W.fromBoard(x, L[0]!, { number: "0452" }).why, "number"); assert.equal(W.fromBoard(x, L[0]!, { subject: "Art", result: "A" }).why, "result"); W.fromBoard(x, L[0]!, { subject: "Maths", result: "A" }); assert.deepEqual(W.mine("g0", L[0]!)[0]!.results, { Maths: "A" }); assert.deepEqual(W.mine("g1", L[0]!), []);
  const y = W.addList("omar", d, x).id!; assert.equal(W.addList("omar", d, x).why, "state", "one new list at a time"); W.enter("omar", y, L[3]!, "New", sub); W.sawPaper("omar", y, L[3]!); W.approveList("olu", y); assert.equal(W.mine("g0", L[0]!).length, 1); s.leave("omar", L[2]!, "2026-09-07", "Moved"); assert.equal(W.missing(y)[0]!.why, "left");
});

test("an official letter holds only the record, and its code never tells a name", () => {
  const { c, s, L, W } = make(), d = { learner: L[0]!, kind: "visa" as const, langs: ["en", "fr"], asked: "g0" }; assert.equal(W.letter("omar", { ...d, asked: "g1" }).why, "may_not_ask"); assert.equal(W.letter("omar", { ...d, langs: ["en", "en"] }).why, "languages"); assert.equal(W.letter("omar", { ...d, kind: "leaving" }).why, "state"); const r = W.letter("omar", d); assert.deepEqual(W.check(r.code!), { real: false }, "not approved yet"); assert.equal(W.approveLetter("omar", r.id!).why, "not_allowed"); W.approveLetter("ama", r.id!);
  assert.deepEqual(W.check(" lt 1"), { real: true, valid: true, kind: "visa", until: "2026-12-06" }, "7 September and 90 days"); c.day = "2026-12-07"; assert.equal((W.check(r.code!) as { valid: boolean }).valid, false); c.day = "2026-10-01"; s.leave("omar", L[0]!, "2026-10-01", "Moved"); assert.equal((W.check(r.code!) as { valid: boolean }).valid, false, "no longer at this school"); const q = W.letter("omar", { ...d, kind: "leaving", langs: ["en"] }); W.approveLetter("ama", q.id!); assert.equal((W.check(q.code!) as { valid: boolean }).valid, true); assert.equal(W.letters.at(-1)!.facts.left, "2026-10-01"); assert.ok(!JSON.stringify(W.letters).includes(r.code!));
});

test("missing teachers across a group, without a name", () => {
  const r = swdTeachers([{ school: "A", lessons: 100, teachers: 3 }, { school: "B", lessons: 60, teachers: 5 }, { school: "C", lessons: 41, teachers: 1 }, { school: "D", lessons: 0, teachers: 0 }], 20)!; assert.deepEqual(r.rows.map((x) => x.missing), [2, -2, 2, 0], "100/20 = 5, 60/20 = 3, 41/20 rounds up to 3"); assert.deepEqual(r.help, [{ from: "B", to: "A", n: 2 }]); assert.equal(r.short, 2); assert.equal(swdTeachers([], 0), null);
});
