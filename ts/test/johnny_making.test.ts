/** Johnny's tasks for making a course (LynkAcademy, every option on screen, piece 3). LynkAcademy alone; each figure worked by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { acCueLines, acCues, LiveAcademy } from "../src/academylive.js";
import { AcView } from "../src/academyview.js";

const DAY = "2026-12-30";
const view = (): AcView => { const V = new AcView({ t: (k, v) => `${k}${v ? JSON.stringify(v) : ""}`, icon: () => "", today: DAY, lang: () => "en", online: () => true, money: (n, c) => `${c} ${n}`, currency: () => "USD" }); V.loadSample(); return V; };
const type = (V: AcView, x: Record<string, string>): void => { for (const [k, v] of Object.entries(x)) V.input(`of:ac:${k}`, v); };

test("ACA-33: words in time are read the way people type them, and a bad line is named", () => {
  const r = acCues("0:00 Wet your hands\n\n0:06 - Take soap\nRub them well for a while\n1:05 Dry"); assert.deepEqual(r.cues, [{ at: 0, text: "Wet your hands" }, { at: 6, text: "Take soap" }, { at: 8, text: "Rub them well for a while" }, { at: 65, text: "Dry" }], "Take soap is 9 letters, so 2 seconds at least: 6 + 2 = 8");
  assert.equal(r.seconds, 67, "65 + 2"); assert.deepEqual(r.bad, []); assert.deepEqual(acCues("0:10 a\n0:05 b\n0:75 c\n0:20 d"), { cues: [{ at: 10, text: "a" }, { at: 20, text: "d" }], seconds: 22, bad: [2, 3] }, "line 2 goes back in time, line 3 has 75 seconds");
  assert.deepEqual(acCues("٠:١٢ افرك يديك").cues, [{ at: 12, text: "افرك يديك" }], "digits of any script"); assert.equal(acCueLines(r.cues), "0:00 Wet your hands\n0:06 Take soap\n0:08 Rub them well for a while\n1:05 Dry"); assert.deepEqual(acCues("x".repeat(29)).seconds, 3, "29 letters at 14 a second: 3 seconds");
});
test("ACA-34: a course says what it is about; a promise nobody can keep stops it", () => {
  const A = new LiveAcademy("Mill", "pro"); for (const [id, role] of [["rita", "author"], ["jean", "lead"], ["tom", "watcher"]] as const) A.addPerson({ id, name: id, role }); const c = A.build("rita", { title: "Bread", langs: ["en"], day: DAY }).id!; A.addLesson("rita", c, { title: "Dough", kind: "text", text: { en: "Mix." } });
  assert.ok(A.describe("rita", c, { text: "Bake at home", learn: ["Knead", "Bake"] }).ok); assert.deepEqual(A.problems(c), []); assert.equal(A.describe("tom", c, { text: "x" }).why, "role"); assert.equal(A.describe("rita", c, { text: "x".repeat(401) }).why, "long", "400 letters at most"); assert.equal(A.describe("rita", c, { learn: Array(9).fill("a") }).why, "long", "eight at most");
  A.describe("rita", c, { bye: "Now you have a Guaranteed  job!" }); assert.deepEqual(A.problems(c), [{ why: "claims" }]); assert.equal(A.send("rita", c, DAY).why, "problems"); A.describe("rita", c, { bye: "Well done" }); assert.ok(A.send("rita", c, DAY).ok); assert.equal(A.describe("rita", c, { text: "y" }).why, "state", "being checked: nothing changes under the checker");
});
test("ACA-35: another language needs its own words in every lesson", () => {
  const A = new LiveAcademy("Mill", "pro"); A.addPerson({ id: "rita", name: "Rita", role: "author" }); const c = A.build("rita", { title: "Bread", langs: ["en"], day: DAY }).id!; for (const t of ["Dough", "Oven"]) A.addLesson("rita", c, { title: t, kind: "text", text: { en: t } });
  assert.ok(A.setLangs("rita", c, ["en", "sw", "sw"]).ok); assert.deepEqual(A.problems(c).map((p) => [p.why, p.lesson, p.lang]), [["language", `${c}.l1`, "sw"], ["language", `${c}.l2`, "sw"]]); A.editLesson("rita", c, `${c}.l1`, { text: { en: "Dough", sw: "Unga" } }); assert.equal(A.problems(c).length, 1); assert.equal(A.setLangs("rita", c, []).why, "language", "one language always stays");
});
test("ACA-36: one lesson is changed on screen, all boxes at once or not at all", () => {
  const V = view(), X = V.X, c = X.courses[0]!; V.input("of:ac:who", "rita"); V.act(`of:ac:revise:${c.id}`); V.act(`of:ac:cm:change:${c.id}.l2`); type(V, { "cm:ltitle": "The way out", "cm:minutes": "7", "cm:section": "Go", "cm:rel": "on_day", "cm:day": "2027-02-30x" }); V.act("of:ac:cm:lsave"); assert.equal(c.lessons[1]!.minutes, 5, "a day that is none: nothing is kept"); assert.equal(V.note!.ok, false);
  type(V, { "cm:day": "2027-02-01", "cm:free": "yes", "cm:paper": "Plan", "cm:plines": "Walk\nMeet" }); V.act("of:ac:cm:lsave"); const l = c.lessons[1]!; assert.deepEqual([l.title, l.minutes, l.section, l.release, l.preview, l.papers], ["The way out", 7, "Go", { kind: "on_day", day: "2027-02-01" }, true, [{ id: "p1", name: "Plan", lines: ["Walk", "Meet"] }]]);
  assert.equal(c.versions[0]!.lessons[1]!.minutes, 5, "learners keep the version they started"); V.act(`of:ac:cm:change:${c.id}.l3`); type(V, { "cm:limit": "12", "cm:tries": "2", "cm:pass": "75" }); V.act("of:ac:cm:lsave"); assert.deepEqual([c.lessons[2]!.limit, c.lessons[2]!.attempts, c.lessons[2]!.pass], [12, 2, 7500]);
});
test("ACA-37: a film's words and slides are typed as lines", () => {
  const V = view(), c = V.X.courses[3]!; V.input("of:ac:who", "rita"); V.act(`of:ac:revise:${c.id}`); V.act(`of:ac:cm:change:${c.id}.l2`); type(V, { "cm:w-x": "0:00 One\n0:05 Two\n0:03 Three" }); V.act("of:ac:cm:lsave"); assert.ok(V.note!.text.includes('"n":"3"'), "line 3 goes back in time"); type(V, { "cm:w-x": "0:00 One\n0:05 Two" }); V.act("of:ac:cm:lsave");
  assert.deepEqual(c.lessons[1]!.media!.cues["x"], [{ at: 0, text: "One" }, { at: 5, text: "Two" }]); assert.equal(c.lessons[1]!.media!.seconds, 7, "5 + 2"); assert.equal(c.lessons[1]!.text["x"], "One\nTwo"); V.act(`of:ac:cm:change:${c.id}.l3`); type(V, { "cm:w-x": "A\nB\nC\nD" }); V.act("of:ac:cm:lsave"); assert.equal(c.lessons[2]!.media!.cues["x"]!.length, 4);
});
test("ACA-38: order and match are typed in one line, and marked exactly", () => {
  const V = view(), c = V.X.courses[0]!; V.input("of:ac:who", "rita"); V.act(`of:ac:revise:${c.id}`); V.input("of:ac:course", c.id); const g = V as unknown as { addQ(r: Record<string, string>): { ok: boolean; why?: string } };
  assert.ok(g.addQ({ text: "Put in order", kind: "order", options: "Wet; Soap; Rinse" }).ok); assert.ok(g.addQ({ text: "Match", kind: "match", options: "sink = soap; door = key" }).ok); assert.equal(g.addQ({ text: "Match", kind: "match", options: "sink = soap; door" }).ok, false, "a pair without its half");
  const [o, m] = c.bank.slice(-2); assert.deepEqual([o!.right, m!.left, m!.options, m!.right], [[0, 1, 2], ["sink", "door"], ["soap", "key"], [0, 1]]);
});
test("ACA-39: a code for less is made on screen, and extra time stays between two people", () => {
  const V = view(), S = V.shop, X = V.X; type(V, { "cm:ccode": "spring10", "cm:coff": "10", "cm:cuntil": "2027-03-30", "cm:cleft": "5" }); V.act("of:ac:cm:code"); assert.equal(V.note!.ok, true, "90 days after 30 December is 30 March"); const o = S.offers.find((x) => x.price > 0)!; assert.equal(S.total(o.id, 1, "SPRING10", DAY).pay, 1350, "15.00 less 10 percent"); assert.deepEqual(S.codeFor(o.id, "SPRING10", "2027-03-31"), { why: "over" });
  type(V, { "cm:ccode": "LATE", "cm:coff": "10", "cm:cuntil": "2027-03-31", "cm:cleft": "5" }); V.act("of:ac:cm:code"); assert.equal(V.note!.ok, false, "one day too long"); assert.equal(X.setExtra("rita", "amina", 50).why, "role"); assert.equal(X.setExtra("jean", "amina", 101).why, "points"); assert.ok(X.setExtra("jean", "amina", 50).ok); V.input("of:ac:who", "tom"); assert.ok(!V.draw("ac_people").includes("cm_extra"), "a teacher does not see it");
});
test("ACA-40: seeing it as a learner keeps nothing anywhere", () => {
  const V = view(), X = V.X, c = X.courses[0]!, before = JSON.stringify([...X.enrols]); V.input("of:ac:who", "rita"); V.act(`of:ac:revise:${c.id}`); V.input("of:ac:f:course", c.id); V.act("of:ac:cm:see"); assert.ok(V.draw("ac_build").includes("cm_see_note")); V.act("of:ac:pv:lesson:look.l1"); V.act("of:ac:pv:finish"); assert.ok(V.draw("ac_build").includes("ac_finished"));
  assert.equal(JSON.stringify([...X.enrols]), before, "nobody learned anything"); assert.equal(X.bill("2026-12").learners, view().X.bill("2026-12").learners, "and no learner is counted"); V.act("of:ac:cm:unsee"); assert.ok(!V.draw("ac_build").includes("cm_see_note"));
});
