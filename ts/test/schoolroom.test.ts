import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveSchool } from "../src/schoollive.js";
import { LiveSchoolPaths } from "../src/schoolpaths.js";
import { LiveSchoolRoom } from "../src/schoolroom.js";
function set() {
  const E = new LiveSchool([{ id: "ama", name: "Ama", role: "head" }, { id: "omar", name: "Omar", role: "office" }, { id: "tia", name: "Tia", role: "teacher" }, { id: "ben", name: "Ben", role: "teacher" }, { id: "eve", name: "Eve", role: "teacher" }], () => "2026-11-02", () => 1_793_600_000);
  const term = E.addTerm("ama", "Term 1", "2026-09-01", "2026-12-18").id!, a = E.addClass("omar", "4A", "tia", [{ subject: "Maths", teacher: "ben" }]).id!, b = E.addClass("omar", "4B", "eve", [{ subject: "Maths", teacher: "ben" }]).id!;
  const kid = (name: string, cls = a): string => { const r = E.enrol("omar", { name, adult: false, cls, guardian: { person: `g${name}`, household: name, relation: "parent" } } as never); assert.equal(r.ok, true, r.why); return r.id!; }, P = new LiveSchoolPaths(E); return { E, P, R: new LiveSchoolRoom(E, P), term, a, b, kid };
}
test("a class sits where a teacher puts it: swapping, gaps, near the front and apart", () => {
  const { R, a, b, kid } = set(), [ann, bob, cat, dan] = ["Ann", "Bob", "Cat", "Dan"].map((n) => kid(n)) as [string, string, string, string], out = kid("Zed", b);
  assert.equal(R.room("eve", a, 2, 3).why, "not_allowed"); assert.equal(R.room("tia", a, 0, 3).why, "figure"); assert.equal(R.sit("tia", a, ann, 0).why, "state"); assert.equal(R.room("tia", a, 3, 3).ok, true);
  R.sit("ben", a, ann, 0); R.sit("tia", a, bob, 4); R.sit("tia", a, ann, 4); assert.deepEqual(R.plan(a)!.seats, { [ann]: 4, [bob]: 0 }, "they change places"); R.sit("tia", a, cat, 4); assert.deepEqual(R.notKept(a).standing, [ann, dan], "whoever sat there stands");
  assert.equal(R.sit("tia", a, out, 1).why, "no_learner"); assert.equal(R.gap("tia", a, 4).why, "place_taken"); R.gap("tia", a, 1); assert.equal(R.sit("tia", a, dan, 1).why, "no_place"); R.sit("tia", a, dan, 8); R.near("tia", a, dan, true); R.apart("tia", a, bob, cat, true);
  assert.deepEqual(R.notKept(a), { front: [dan], apart: [[bob, cat]], standing: [ann] });
  // By hand: places 0 2 3 4 5 6 7 8 (1 is a gap). Dan is first (front): 0. Ann: 2. Bob: 3. Cat may not touch 3 (row 1, column 0): 4 touches, 5 does not.
  const s = R.suggest("tia", a)!; assert.deepEqual(s, { [dan]: 0, [ann]: 2, [bob]: 3, [cat]: 5 }); assert.equal(R.plan(a)!.seats[dan], 8, "only suggested"); assert.equal(R.keep("tia", a, { [ann]: 2, [bob]: 2 }).why, "no_place"); assert.equal(R.keep("tia", a, s).ok, true); assert.deepEqual(R.notKept(a), { front: [], apart: [], standing: [] });
  R.room("tia", a, 2, 2); assert.deepEqual(R.plan(a)!.seats, { [dan]: 0, [bob]: 2 }, "a smaller room keeps who still has a place"); R.apart("tia", a, cat, bob, false); assert.equal(R.plan(a)!.apart.length, 0);
});
test("one action for several: seen first, done once, only for those shown", () => {
  const { E, R, a, b, kid } = set(), x = kid("Ann"), y = kid("Bob"), z = kid("Cat", b); assert.equal(R.doIt("omar", "move", b).why, "look_first"); assert.equal(R.look("tia", "move", b, [x]).why, "not_allowed");
  const l = R.look("omar", "move", b, [x, y, z, x, "nobody"]); assert.deepEqual([l.can, l.not], [[x, y], [{ learner: z, why: "already" }, { learner: "nobody", why: "no_learner" }]]); assert.equal(R.doIt("ama", "move", b).why, "look_first", "another person must look too");
  R.look("omar", "move", b, [x, y]); assert.deepEqual(R.doIt("omar", "move", b).done, [x, y]); assert.equal(E.roll(b).length, 3); assert.equal(E.roll(a).length, 0); assert.equal(R.doIt("omar", "move", b).why, "look_first");
});
test("extra help: what changed is read from marks, by name, and the average waits for five", () => {
  const { E, R, term, a, kid } = set(), k = ["Fay", "Ann", "Bob", "Cat", "Dan", "Eli"].map((n) => kid(n)), w = (t: string, max: number): string => { const r = E.addWork("ben", { cls: a, subject: "Maths", term, title: t, max, weight: 1 } as never); assert.equal(r.ok, true, r.why); return r.id!; }, w1 = w("Before", 20), w2 = w("After", 40);
  const d = { name: "Fractions", aim: "Add fractions without help", lead: "ben", subject: "Maths", from: "2026-11-02", to: "2026-12-11", before: w1 }; assert.equal(R.addHelp("tia", d).why, "not_allowed"); assert.equal(R.addHelp("ben", { ...d, to: d.from }).why, "days"); assert.equal(R.addHelp("ben", { ...d, before: "none" }).why, "no_work");
  const g = R.addHelp("ben", d).id!; R.look("ben", "help", g, k); assert.equal(R.doIt("ben", "help", g).done!.length, 6); assert.equal(R.after("ben", g, w1).why, "no_work"); R.after("ben", g, w2);
  const m = (l: string, x: number, y: number | null): void => { assert.equal(E.mark("ben", w1, l, x).ok, true); if (y !== null) assert.equal(E.mark("ben", w2, l, y).ok, true); };
  m(k[1]!, 10, 26); m(k[2]!, 8, 20); m(k[3]!, 12, 20); m(k[4]!, 5, 14); m(k[0]!, 9, null);
  // By hand: Ann 50.00 to 65.00 % = +1500; Bob 40 to 50 = +1000; Cat 60 to 50 = -1000; Dan 25 to 35 = +1000; Eli and Fay not known.
  const r = R.worked("ben", g)!; assert.deepEqual(r.rows.map((x) => x.change), [1500, 1000, -1000, 1000, null, null]); assert.deepEqual([r.known, r.average], [4, null]); m(k[5]!, 10, 21);
  assert.deepEqual([R.worked("ama", g)!.known, R.worked("ama", g)!.average], [5, 550], "2750 / 5"); assert.equal(R.worked("tia", g), null); R.out("ben", g, k[0]!); assert.equal(R.helps[0]!.learners.length, 5); R.endHelp("ben", g); assert.equal(R.after("ben", g, w2).why, "state");
});
test("choosing courses: what each adds, what stops it, and a teacher's advice", () => {
  const { P, R, term, a, kid } = set(), l = kid("Ann"), c = (code: string, day: number, needs: string[] = [], places = 5): string => { const r = P.addCourse("ama", { term, code, name: code, credits: 30, places, teacher: "ben", times: [{ day, from: 540, to: 600 }], needs }); assert.equal(r.ok, true, r.why); return r.id!; };
  void a; const m = c("M1", 0), m2 = c("M2", 1, ["M1"]), h = P.addCourse("ama", { term, code: "H1", name: "H1", credits: 20, places: 5, teacher: "tia", times: [{ day: 0, from: 570, to: 630 }], needs: [] }).id!, aim = P.addAim("ama", "Diploma", 40, ["M1", "M2"]).id!;
  assert.deepEqual(R.fits(l, term, aim).map((x) => [x.course, x.must, x.credits, x.stop]), [[m, true, 30, ""], [m2, true, 30, "needs"], [h, false, 20, ""]]); assert.equal(R.advise("eve", h, l, "Good for you").why, "not_allowed"); R.advise("tia", h, l, "You like old maps."); R.advise("tia", h, l, "You like old maps and letters.");
  const x = P.choose("omar", m, l); if (!x.ok) assert.equal(P.choose("ama", m, l).ok, true); assert.equal(R.fits(l, term, aim).find((y) => y.course === h)!.stop, "clash"); assert.equal(R.fits(l, term, aim).find((y) => y.course === h)!.advice.length, 1); P.finish("ben", m, l);
  assert.deepEqual(R.fits(l, term, aim).find((y) => y.course === m2)!.missing, []); assert.equal(R.fits(l, term, aim).find((y) => y.course === h)!.credits, 10, "40 needed, 30 done"); R.advise("tia", h, l, ""); assert.equal(R.advices.length, 0);
});
