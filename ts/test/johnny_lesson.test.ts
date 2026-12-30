/** Johnny's tasks for a lesson itself (LynkAcademy, every option on screen, piece 2). LynkAcademy alone; each figure worked by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { cpCueAt, cpFind, cpKey, CpClock, CpPlayer } from "../src/acplay.js";
import { LearnMore } from "../src/academymore.js";
import { acFileProblem } from "../src/academylive.js";
import type { AcMedia } from "../src/academylive.js";
import { acSample } from "../src/academylearn.js";

const DAY = "2026-12-30", say = (s: string): string => s;
const hands = (): { A: ReturnType<typeof acSample>; id: string; m: AcMedia } => { const A = acSample(DAY), c = A.courses.find((x) => x.title === "cl_s_title")!; return { A, id: c.id, m: c.versions[0]!.lessons[0]!.media! }; };

test("ACA-25: a film keeps its words in time, waits for the voice and never starts by itself", () => {
  const { m } = hands(), C = new CpClock(m, "video"); assert.equal(C.on, false); C.step(5000); assert.equal(C.at, 0, "nobody pressed Play");
  C.toggle(); C.step(5999); assert.equal(C.now(), 0, "the second words begin at 6 seconds"); C.step(1); assert.equal(C.now(), 1);
  C.speed = 15000; C.step(4000); assert.equal(C.at, 12000, "6,000 + 4,000 at one and a half times = 12,000"); assert.equal(C.now(), 2);
  C.speed = 10000; C.step(30000, true); assert.equal(C.at, 19999, "the voice still speaks, so the words of second 20 wait"); C.step(1); assert.equal(C.now(), 3);
  C.skip(1); assert.equal(C.at, 30000, "20 + 10 seconds"); C.skip(-1); C.skip(-1); C.skip(-1); C.skip(-1); assert.equal(C.at, 0, "never before the start");
  C.seek(43999); C.step(500); assert.deepEqual([C.at, C.on], [44000, false], "44 seconds long, and it stops at its end"); C.toggle(); assert.deepEqual([C.at, C.on], [0, true], "from the start again");
  assert.equal(cpCueAt([{ at: 3, text: "a" }], 2999), -1, "nothing is said before the first words"); assert.deepEqual(cpFind([{ text: "Lavez les mains" }, { text: "Séchez" }], "SECHEZ"), [1]); assert.deepEqual([cpKey("K"), cpKey("ArrowLeft"), cpKey("x")], ["play", "back", null]);
  const sl = new CpClock({ seconds: 0, sizes: [], cues: { x: [{ at: 0, text: "1" }, { at: 1, text: "2" }, { at: 2, text: "3" }] } }, "slides"); sl.skip(1); sl.skip(1); sl.skip(1); assert.equal(sl.now(), 2, "three slides: the third is the last");
});
test("ACA-26: the place in a film and notes at two moments come back on another phone", () => {
  const { A, id } = hands(), l = `${id}.l1`; assert.ok(A.start("amina", id, DAY).ok); const r = (device: string, n: number, x: object): { joined: number; again: number } => A.join("amina", [{ device, n, course: id, lesson: l, day: DAY, ...x } as never], DAY);
  r("phone", 1, { kind: "spot", at: 21 }); r("phone", 2, { kind: "note", text: "Ask about soap", at: 6 }); r("phone", 3, { kind: "note", text: "Nails!", at: 20 }); r("phone", 4, { kind: "note", text: "For the whole film" });
  assert.equal(r("phone", 3, { kind: "note", text: "Nails!", at: 20 }).again, 1, "the same record joins once"); assert.deepEqual(A.notes.get("amina")!.filter((n) => n.lesson === l).map((n) => [n.at, n.text]), [[6, "Ask about soap"], [20, "Nails!"], [undefined, "For the whole film"]]);
  assert.equal(A.spots.get("amina")![l], 21); r("tablet", 1, { kind: "spot", at: 5 }); assert.equal(A.spots.get("amina")![l], 5, "where the person really is now");
});
test("ACA-27: a practice test with a time, and extra time that nobody else sees", () => {
  const { A, id } = hands(), t0 = Date.parse(`${DAY}T08:00:00Z`), L = A.course(id)!.versions[0]!.lessons; A.people.get("amina")!.extra = 50; assert.ok(A.start("amina", id, DAY).ok); const s = A.sit("amina", id, L[3]!.id, t0, DAY), e = A.enrol("amina", id)!, tr = e.tries[0]!;
  assert.equal(tr.ends, t0 + 15 * 60000, "10 minutes and half as much again"); const q = tr.paper.ids, right = (x: string): number | string => (x.endsWith("q1") ? "20" : 0);
  A.handIn(s.id!, { [q[0]!]: { a: right(q[0]!), at: t0 + 14 * 60000 }, [q[1]!]: { a: right(q[1]!), at: t0 + 16 * 60000 } }, t0 + 16 * 60000, DAY);
  assert.equal(tr.mark!.bp, 5000, "one of two answered in time"); assert.equal(tr.mark!.passed, true, "the pass is 50 percent"); assert.deepEqual(tr.late, [q[1]], "the late one is kept and not counted");
});
test("ACA-28: work with a file: programs and packed files are refused by what is inside them", () => {
  const M = new LearnMore({ t: say, icon: say, lang: () => "en", today: () => DAY, now: () => 0, say: (s) => s ?? "", day: say, prefix: "al:", rtl: () => false, redraw: () => undefined }), b = (...x: number[]): Uint8Array => new Uint8Array(x), pdf = new TextEncoder().encode("%PDF-1.7 x");
  M.take("sink.pdf", b(0x4d, 0x5a, 1, 2)); assert.deepEqual([M.file, M.fileWhy], [null, "file_kind"], "a program that calls itself a PDF"); M.take("sink.jpg", b(0x50, 0x4b, 3, 4)); assert.equal(M.fileWhy, "file_kind");
  M.take("sink.pdf", pdf, 20000001); assert.equal(M.fileWhy, "file_big", "one byte over 20,000,000"); M.take("sink.pdf", pdf, 20000000); assert.equal(M.fileWhy, ""); assert.equal(acFileProblem(M.file!), null);
  const { A, id } = hands(), l = `${id}.l5`; A.start("amina", id, DAY); assert.equal(A.giveWork("amina", id, l, "", DAY).why, "empty"); assert.ok(A.giveWork("amina", id, l, "", DAY, M.file).ok); assert.equal(A.enrol("amina", id)!.work[l]!.file!.name, "sink.pdf");
  assert.equal(A.markWork("tom", "amina", id, l, 5, "", DAY).why, "reason", "5 of 10 is under 60 percent, so it says why"); assert.ok(A.markWork("tom", "amina", id, l, 6, "", DAY).ok, "6 of 10 passes");
});
test("ACA-29: one place in a class: a waiting list, and the next person moves up", () => {
  const { A, id } = hands(), v = A.lives.find((x) => x.course === id)!; for (const p of ["amina", "chloe"]) A.start(p, id, DAY); assert.equal(A.book("amina", v.id).why, "waiting", "Ben has the only place"); A.book("chloe", v.id); assert.deepEqual(v.waiting, ["amina", "chloe"]);
  assert.equal(A.unbook("ben", v.id), "amina"); assert.deepEqual([v.going, v.waiting], [["amina"], ["chloe"]]); assert.equal(A.enter("chloe", v.id, 0).ok, false, "no place, no way in");
});
test("ACA-30: news stay few, and reminders come only on chosen days and never after learning", () => {
  const { A, id } = hands(); assert.equal(A.news.length, 1); assert.ok(A.tell("tom", id, "Two", DAY).ok); assert.ok(A.tell("tom", id, "Three", DAY).ok); assert.equal(A.tell("tom", id, "Four", DAY).why, "news_many", "three in seven days"); assert.ok(A.tell("tom", id, "Four", "2027-01-05").ok, "the one of 29 December is 7 days old on 5 January");
  assert.equal(A.tell("sara", id, "x", "2027-02-01").why, "role", "she does not teach this course"); assert.equal(A.tell("tom", id, "x".repeat(501), "2027-02-01").why, "news_long"); A.start("amina", id, DAY); assert.equal(A.newsFor("amina", id).length, 4); assert.equal(A.newsFor("grace", id).length, 0, "only who learns the course");
  assert.ok(A.setStudy("ben", [3, 4, 4, 9], "17:00").ok); assert.deepEqual(A.study.get("ben")!.days, [3, 4]); const own = (d: string): number => A.tick(d).filter((x) => x.kind === "own" && x.to === "ben").length;
  assert.deepEqual([own("2027-01-04"), own("2027-01-06"), own("2027-01-06")], [0, 1, 0], "4 January is a Monday; 6 January is a Wednesday, and he is told once"); A.finish("ben", id, `${id}.l1`, "2027-01-07"); assert.equal(own("2027-01-07"), 0, "Thursday, but he learned that day"); A.setStudy("ben", [], ""); assert.equal(own("2027-01-13"), 0);
});
test("ACA-31: a path with a choice, and a certificate anyone can check without seeing a mark", () => {
  const { A, id } = hands(), p = A.paths[0]!; assert.deepEqual(A.onPath("ben", p.id, DAY), { step: 1, of: 2, next: p.steps[1]! }, "Ben has finished the first course; the next step is a choice of two"); assert.equal(A.onPath("amina", p.id, DAY)!.step, 0); assert.ok(p.steps[1]!.includes(id));
  const M = new LearnMore({ t: (k, v) => `${k}${v ? JSON.stringify(v) : ""}`, icon: () => "", lang: () => "en", today: () => DAY, now: () => 0, say: (s) => s ?? "", day: say, prefix: "al:", rtl: () => false, redraw: () => undefined }), x = A.certsOf("ben")[0]!, h = M.cert(A, x); assert.ok(h.includes("Ben") && h.includes(A.org) && h.includes("lynkomni.com/verify")); assert.ok(!/\b\d+ ?%/.test(h), "never a mark");
  M.input("code", ` ${x.code.toUpperCase().replace(/(.{4})/g, "$1 ")}`); M.act("check", "", A, "amina", undefined); assert.ok(M.checkBox(A).includes("ac_cert_valid")); M.input("code", "0000"); M.act("check", "", A, "amina", undefined); assert.ok(M.checkBox(A).includes("cl_check_none"));
});
test("ACA-32: the player asks before a sound, and says so when the device has no voice", () => {
  const { m } = hands(); let spoke = 0; const P = new CpPlayer({ t: (k) => k, lang: () => "en", say, prefix: "x:", redraw: () => undefined }, { speak: () => { spoke += 1; return false; }, stop: () => undefined }); P.open("l1", m, "video", 21); assert.equal(P.C!.now(), 3, "it opens where the person stopped"); assert.equal(P.C!.sound, false); assert.equal(spoke, 0);
  assert.ok(P.html().includes("cp_z_full · 18 MB") && P.html().includes("cp_z_words · 2 kB"), "the size is said before"); P.input("size", "words"); assert.ok(!P.html().includes('data-act="x:sound"'), "words only makes no sound"); P.act("cue", "5"); assert.equal(P.C!.at, 36000);
});
