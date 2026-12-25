/** LynkAssist in LynkSchool: facts from the school's own records, every figure worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveSchool } from "../src/schoollive.js";
import { LiveSchoolCare } from "../src/schoolcare.js";
import { saCard, saRevision, saToday } from "../src/schoolassist.js";

const make = () => {
  const c = { day: "2026-11-02", t: 0 };
  const s = new LiveSchool([["head", "head"], ["off", "office"], ["ta", "teacher"], ["tb", "teacher"], ["dri", "driver"], ["nur", "nurse"]].map(([id, role]) => ({ id: id!, name: id!, role: role as "head" })), () => c.day, () => c.t);
  const t1 = s.addTerm("head", "Term 1", "2026-09-01", "2026-10-16").id!, t2 = s.addTerm("head", "Term 2", "2026-11-02", "2026-12-18").id!;
  const cls = s.addClass("off", "P1", "ta", [{ subject: "Maths", teacher: "ta" }, { subject: "Art", teacher: "tb" }]).id!, other = s.addClass("off", "P2", "tb", [{ subject: "Maths", teacher: "tb" }]).id!;
  const kid = (n: string, k: string): string => { const l = s.enrol("off", { name: n, adult: false, cls: k, since: "2026-09-01" }).id!; s.addGuardian("off", l, `${n}-mum`, n, "Mother"); return l; };
  return { c, s, t1, t2, cls, other, ana: kid("Ana", cls), bo: kid("Bo", cls), cy: kid("Cy", other), k: new LiveSchoolCare(s) };
};

test("what needs somebody today: a roll call and a waiting bus come first, and each person sees their own part", () => {
  const { c, s, k, cls, ana, bo, cy, t2 } = make();
  assert.deepEqual(saToday(s, k, null, "head").map((x) => [x.what, x.n]), [["register_open", 2], ["register_open", 1]]);
  s.tick("ta", cls, c.day, ana, "present"); s.tick("ta", cls, c.day, bo, "absent");
  assert.deepEqual(saToday(s, k, null, "ta"), [], "her own register is done; the other class is not hers"); assert.deepEqual(saToday(s, k, null, "tb").map((x) => x.what), ["register_open"]);
  const w = s.addWork("ta", { cls, subject: "Maths", term: t2, title: "Quiz", max: 10, weight: 100 }).id!; s.propose("quiz", w, ana, 7); s.propose("quiz", w, bo, 5);
  k.lend("off", "Tablet 3", cy, "2026-11-04");
  k.agree("Ana-mum", ana, "bus"); const r = k.addRoute("off", "River", ["Market"]).id!; k.addRider("off", r, ana, 0); const x = k.startTrip("dri", r, "to_school").id!; k.getOn(x, "dri", ana);
  c.t = 3_600 + 899; assert.ok(!saToday(s, k, null, "dri").length, "an hour and 14 min 59 s is not late yet"); c.t += 1;
  k.startRoll("head"); c.day = "2026-11-09";
  // the head: Ana is still to be found, Ana is on the bus, two registers of the new day (2 and 1), the tablet is 5 days late
  assert.deepEqual(saToday(s, k, null, "head").map((f) => [f.what, f.n]), [["roll_open", 1], ["bus_waiting", 1], ["register_open", 2], ["register_open", 1], ["loan_late", 5]]);
  assert.deepEqual(saToday(s, k, null, "ta").map((f) => [f.what, f.n]), [["roll_open", 1], ["register_open", 2], ["marks_waiting", 2]]);
  assert.deepEqual(saToday(s, k, null, "dri").map((f) => f.what), ["roll_open", "bus_waiting"]); assert.deepEqual(saToday(s, k, null, "someone"), []);
  assert.ok(saToday(s, k, null, "head").every((f) => f.source), "every fact names its record");
});

test("a report card in plain parts, only for someone who may see it", () => {
  const { s, t1, t2, cls, ana, c } = make();
  const term = (t: string, m: number, a: number): void => {
    const w = s.addWork("ta", { cls, subject: "Maths", term: t, title: "M", max: 100, weight: 10_000 }).id!, v = s.addWork("tb", { cls, subject: "Art", term: t, title: "A", max: 100, weight: 10_000 }).id!;
    s.mark("ta", w, ana, m); s.mark("tb", v, ana, a); assert.ok(s.publish(s.draft("ta", ana, t, "Works with care").id!, "head").ok); };
  c.day = "2026-10-15"; term(t1, 60, 80); assert.deepEqual(saCard(s, "Ana-mum", ana, t1)!.up, []);
  c.day = "2026-12-17"; term(t2, 72, 76);
  // maths 60 to 72 is up 12 points (1200); art 80 to 76 is 4 points, under the 5 that count
  assert.deepEqual(saCard(s, "Ana-mum", ana, t2), { best: "Art", grow: "Maths", up: [{ subject: "Maths", bp: 1_200 }], down: [], here_bp: null, comment: "Works with care", source: s.card(ana, t2)!.id });
  assert.equal(saCard(s, "Bo-mum", ana, t2), null); s.limit("head", ana, "Ana-mum", "no_records", "Court order 7"); assert.equal(saCard(s, "Ana-mum", ana, t2), null);
  assert.deepEqual(s.looks.slice(-2).map((x) => x.ok), [false, false]);
});

test("a revision plan gives the weakest subject the most days and the day before to each exam", () => {
  const M = { subject: "Maths", day: "2026-12-11", bp: 4_000 }, A = { subject: "Art", day: "2026-12-14", bp: 8_000 };
  // maths needs 3, art 1. 7th: 1/3 against 1; 8th: 2/3 against 1; 9th: 1 against 1, the nearer exam; 10th: the day before; 11th: exam; 12th and 13th: art
  assert.deepEqual(saRevision([A, M], "2026-12-07")!.map((x) => [x.day.slice(8), x.subject, x.last]), [["07", "Maths", false], ["08", "Maths", false], ["09", "Maths", false], ["10", "Maths", true], ["12", "Art", false], ["13", "Art", true]]);
  assert.deepEqual(saRevision([A], "2026-12-11", [5, 6])!.map((x) => [x.day.slice(8), x.last]), [["11", false], ["13", true]], "Saturday is free; the day before an exam is kept even on a day off");
  assert.deepEqual(saRevision([M], "2026-12-11"), []); assert.equal(saRevision([{ ...M, day: "2026-02-30" }], "2026-01-01"), null);
});
