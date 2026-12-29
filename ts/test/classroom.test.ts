import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveRoom, LiveStations, rmPages, rmQuestions } from "../src/classroom.js";
import type { RmCourse } from "../src/classroom.js";

const q = (id: string, bank: string, kind: "one" | "yes_no" | "short", more = {}) => ({ id, bank, kind, level: "easy" as const, points: 1, text: `Q ${id}`, ...(kind === "one" ? { options: ["a", "b", "c"], right: [1] } : { right: [1] }), ...more });
const course: RmCourse = { id: "c", title: "Fire safety", version: 1, teachers: ["tom"], exam: ["secret"], lessons: [{ id: "l1", title: "One", text: { en: "Word ".repeat(120).trim() + "." } }, { id: "l2", title: "Two", text: { en: "Short.", fr: "Court." } }],
  questions: [q("1", "main", "one", { explain: "Because." }), q("2", "secret", "one"), q("3", "main", "short"), q("4", "main", "yes_no"), q("5", "main", "one", { retired: true })] };

test("a lesson becomes pages a room can read, with nothing lost and no word cut", () => {
  const long = `First sentence here. ${"Another sentence that says a little more. ".repeat(20)}\nA new paragraph.`, p = rmPages(long, 120);
  assert.ok(p.length > 5); assert.ok(p.every((x) => [...x].length <= 120)); assert.equal(p.join(" ").replace(/\s+/g, " "), long.replace(/\s+/g, " ").trim());
  const thai = "ก".repeat(500); assert.equal(rmPages(thai, 100).join("").replace(/\s/g, ""), thai); assert.deepEqual(rmPages(""), []);
  assert.deepEqual(rmPages("Heat to 63.5 degrees. Then wait.", 24), ["Heat to 63.5 degrees.", "Then wait."]); assert.deepEqual(rmPages("水を止める。火を消す。", 7), ["水を止める。", "火を消す。"]);
});
test("only a teacher of the course starts a class, one on a screen, and only that teacher leads it", () => {
  let now = 0; const R = new LiveRoom(() => now); assert.equal(R.open("ben", course, "s1").why, "teacher"); const id = R.open("tom", course, "s1").id!;
  assert.equal(R.open("tom", course, "s1").why, "busy"); assert.equal(R.turn("sara", id, 1, "en").why, "teacher"); assert.equal(R.view("s2", "en"), null);
  assert.equal(R.turn("tom", id, -1, "en").why, "end"); const n = R.view("s1", "en")!.pageOf; assert.ok(n > 1); for (let i = 1; i < n; i++) assert.ok(R.turn("tom", id, 1, "en").ok);
  assert.equal(R.view("s1", "en")!.pageAt, n); R.turn("tom", id, 1, "en"); assert.equal(R.view("s1", "fr")!.page, "Court."); assert.equal(R.turn("tom", id, 1, "en").why, "end"); R.turn("tom", id, -1, "en"); assert.equal(R.view("s1", "en")!.pageAt, n);
  now += 90 * 60_000; assert.equal(R.view("s1", "en"), null, "a class nobody leads ends by itself"); assert.equal(R.turn("tom", id, 1, "en").why, "state");
});
test("a question: never one of the exam, no right answer before the teacher says so, no count below five hands", () => {
  const R = new LiveRoom(() => 0), id = R.open("tom", course, "s1").id!; assert.deepEqual(rmQuestions(course).map((x) => x.id), ["1", "4"]);
  assert.equal(R.ask("tom", id, 2).why, "question"); R.ask("tom", id, 0); let v = R.view("s1", "en")!; assert.equal(v.question!.right, null); assert.equal(v.question!.explain, ""); assert.equal(v.question!.share, null);
  assert.equal(R.hands("tom", id, 3, 2).why, "question"); assert.equal(R.hands("tom", id, 0, -1).why, "hands"); assert.equal(R.hands("tom", id, 0, 1.5).why, "hands"); assert.equal(R.hands("tom", id, 0, 501).why, "hands");
  R.hands("tom", id, 1, 4); R.reveal("tom", id); v = R.view("s1", "en")!; assert.deepEqual(v.question!.right, [1]); assert.equal(v.question!.share, null, "four hands could point at somebody");
  R.ask("tom", id, 0); R.hands("tom", id, 0, 7); R.hands("tom", id, 1, 21); R.hands("tom", id, 2, 2); R.reveal("tom", id); assert.deepEqual(R.view("s1", "en")!.question!.share, [23, 70, 6]); assert.equal(R.hands("tom", id, 0, 1).why, "state");
});
test("the clock and the pause", () => {
  let now = 0; const R = new LiveRoom(() => now), id = R.open("tom", course, "s1").id!; assert.equal(R.clock("tom", id, 3).why, "clock"); R.clock("tom", id, 2); now = 60_500; assert.equal(R.view("s1", "en")!.left, 60); now = 500_000; assert.equal(R.view("s1", "en")!.left, 0);
  R.clock("tom", id, 0); assert.equal(R.view("s1", "en")!.left, null); R.pause("tom", id); assert.equal(R.view("s1", "en")!.shows, "pause"); R.pause("tom", id); assert.equal(R.view("s1", "en")!.shows, "lesson"); R.close("tom", id); assert.equal(R.on("s1"), null);
});
test("a station: a number opens only its own learner, only for its class, and waits after five wrong ones", () => {
  let now = 0, i = 0; const seq = [111111, 123456, 482915, 482915, 604417, 90211], S = new LiveStations({ may: (b, p) => b === "tom" && p !== "zoe", teaches: (b) => b === "tom" }, () => now, () => seq[i++]!, "salt");
  assert.equal(S.give("ben", "amina").why, "role"); const a = S.give("tom", "amina").code!, b = S.give("tom", "ben").code!; assert.equal(a, "482915", "easy numbers are never given"); assert.equal(b, "604417", "never the same number twice");
  assert.equal(S.enter("k1", a).why, "closed"); assert.equal(S.open("ben", "k1", ["amina"], 60).why, "teacher"); assert.equal(S.open("tom", "k1", ["zoe"], 60).why, "team"); assert.equal(S.open("tom", "k1", ["amina"], 481).why, "clock"); assert.ok(S.open("tom", "k1", ["amina"], 60).ok);
  assert.equal(S.enter("k1", a).id, "amina"); assert.equal(S.enter("k1", b).why, "code", "another class's number sounds like a wrong one"); for (let n = 0; n < 3; n++) assert.equal(S.enter("k1", "000001").why, "code"); assert.equal(S.enter("k1", "000001").why, "wait"); assert.equal(S.enter("k1", a).why, "wait"); assert.equal(S.waits("k1"), 300);
  now += 300_000; assert.equal(S.enter("k1", a).id, "amina"); const fresh = S.give("tom", "amina").code!; assert.equal(fresh, "090211"); assert.equal(S.enter("k1", a).why, "code"); assert.equal(S.enter("k1", fresh).id, "amina"); now += 60 * 60_000; assert.equal(S.enter("k1", fresh).why, "closed");
});
