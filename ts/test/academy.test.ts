/** LynkAcademy's rules (catalog/academy.v1.json; ts/src/academy.ts, ts/src/academycode.ts). Every expected figure is worked beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { acCard, acHelp, acMark, acMarkOne, acSitMinutes, acNumber, acOpens, acPaper, acPhoneChoice, acPhonePages, acPickProblem, acTalkSay, acTalkStart, acUntil, acWords } from "../src/academy.js";
import type { AcQuestion } from "../src/academy.js";
import { acRun, acTry } from "../src/academycode.js";

const q = (id: string, x: Partial<AcQuestion> = {}): AcQuestion => ({ id, bank: "b", kind: "one", level: "easy", points: 1, text: id, options: ["a", "b", "c", "d"], right: [1], ...x });

test("practice code prints what real Python prints, and stops where it stops", () => {
  const v = JSON.parse(readFileSync(new URL("../../../contract/vectors/academy-code.v1.json", import.meta.url), "utf8")) as { right: { src: string; typed: string[]; out: string }[]; wrong: { src: string; out: string; why: string; line: number }[] };
  for (const r of v.right) { const a = acRun(r.src, r.typed); assert.deepEqual([a.ok, a.why, a.what, a.out], [true, undefined, undefined, r.out], r.src); }
  for (const w of v.wrong) { const a = acRun(w.src); assert.deepEqual([a.ok, a.why, a.line, a.out], [false, w.why, w.line, w.out], w.src); }
});
test("practice code has no way out and always ends", () => {
  for (const [src, why] of [["while True:\n    pass", "too_long"], ["def f():\n    return f()\nf()", "too_deep"], ["x = 'a'\nwhile True:\n    x = x + x", "too_much"], ["print(9 ** 9 ** 9)", "too_much"], ["import os", "unknown"], ["open('x')", "unknown"], ["print(__import__)", "unknown"], ["print([].__class__)", "unknown"], ["print(constructor)", "name"], ["x = [1]\nx.append(x)\nprint(x)", "too_deep"], ["d = {}\nprint(d['__proto__'])", "key"], ["print(range(10 ** 12))", "too_much"], [`x = ${"(".repeat(5000)}`, "words"], [`x = ${"(".repeat(3000)}1${")".repeat(3000)}`, "too_deep"], ["while True:\n    print('aaaaaaaaaaaaaaaaaaaa')", "too_much"]] as const) {
    const t = Date.now(), a = acRun(src); assert.equal(a.ok, false, src.slice(0, 40)); assert.equal(a.why, why, src.slice(0, 40)); assert.ok(Date.now() - t < 3000, src.slice(0, 40));
  }
  assert.deepEqual(acTry("print(int(input()) * 2)", [{ typed: ["4"], prints: "8" }, { typed: ["-1"], prints: "-2\n" }, { typed: ["3"], prints: "7" }]).map((x) => x.right), [true, true, false]);
});
test("a pass is worked on the exact points and shown rounded down", () => {
  const three = [q("1"), q("2"), q("3")];
  assert.deepEqual(acMark(three, { "1": 1, "2": 1, "3": 0 }, 6667), { bp: 6666, earned: [2, 3], passed: false, open: [] });   // 2 of 3 = 66.66…%, under 66.67%
  assert.equal(acMark(three, { "1": 1, "2": 1, "3": 0 }, 6666).passed, true);
  // several right: 3 right ones, 2 found and 1 wrong picked: (2 - 1) of 3 of 6 points = 2; plus 4 whole: 6 of 10
  const m = acMark([q("m", { kind: "many", right: [0, 1, 2], points: 6 }), q("n", { points: 4 })], { m: [0, 1, 3], n: 1 }, 6000);
  assert.deepEqual([m.bp, m.earned, m.passed], [6000, [6, 10], true]);
  assert.deepEqual(acMarkOne(q("m", { kind: "many", right: [0] }), [0, 1, 2, 3]), [0, 1]);   // picking everything never pays
  assert.deepEqual(acMarkOne(q("o", { kind: "order", right: [2, 0, 1, 3] }), [2, 1, 0, 3]), [2, 4]);
});
test("an open question waits for a person; nothing passes before", () => {
  const qs = [q("1", { points: 5 }), q("2", { kind: "open", points: 5 })];
  assert.deepEqual(acMark(qs, { "1": 1, "2": "My plan" }, 5000), { bp: 5000, earned: [5, 10], passed: false, open: ["2"] });
  assert.deepEqual(acMark(qs, { "1": 1, "2": "My plan" }, 5000, { "2": 3 }), { bp: 8000, earned: [8, 10], passed: true, open: [] });
  assert.deepEqual(acMark(qs, { "1": 1, "2": "" }, 6000), { bp: 5000, earned: [5, 10], passed: false, open: [] });   // nothing written: nothing to wait for
});
test("numbers are read in any script and compared exactly", () => {
  assert.deepEqual(acNumber("٣٫٥"), [35n, 10n]); assert.deepEqual(acNumber("1 234,50", ","), [123450n, 100n]); assert.deepEqual(acNumber("−4"), [-4n, 1n]); assert.equal(acNumber("4a"), null); assert.equal(acNumber("."), null); assert.deepEqual(acNumber("१२"), [12n, 1n]);
  const n = q("n", { kind: "number", number: { is: "0.3", within: "0.05" } });
  assert.deepEqual([acMarkOne(n, "0.35"), acMarkOne(n, "0.351"), acMarkOne(n, "0.25"), acMarkOne(n, "x")], [[1, 1], [0, 1], [1, 1], [0, 1]]);
  assert.deepEqual(acMarkOne(q("s", { kind: "short", words: ["Fire extinguisher"] }), "  fire   EXTINGUISHER. "), [1, 1]);
});
test("everyone's paper is equal, their own, and new questions come first", () => {
  const bank = [...Array(12).keys()].map((i) => q(`q${i}`, { level: i < 6 ? "easy" : "hard", points: i < 6 ? 1 : 3 })), picks = [{ bank: "b", level: "easy" as const, n: 3 }, { bank: "b", level: "hard" as const, n: 3 }];
  assert.equal(acPickProblem(bank, picks), null); assert.equal(acPickProblem(bank, [{ bank: "b", level: null, n: 6 }]), "points_differ"); assert.equal(acPickProblem(bank, [{ bank: "b", level: "middle", n: 1 }]), "bank_small");
  const a = acPaper(bank, picks, "amina|1"), b = acPaper(bank, picks, "amina|2", a.ids);
  assert.deepEqual(a, acPaper(bank, picks, "amina|1")); assert.equal(new Set([...a.ids, ...b.ids]).size, 12);   // 6 and then the other 6
  assert.deepEqual([...a.options[a.ids[0]!]!].sort(), [0, 1, 2, 3]);
  assert.equal(acSitMinutes(45, 25), 57);   // 45 and a quarter more is 56.25, given as 57
  assert.equal(acSitMinutes(60, 500), 120);
});
test("days: opening, renewals and cards", () => {
  assert.deepEqual(acOpens({ kind: "after_days", days: 7 }, "2026-12-28", "2027-01-03", false), { open: false, day: "2027-01-04" }); assert.equal(acOpens({ kind: "in_order" }, "2026-12-28", "2027-01-03", false).open, false);
  assert.equal(acUntil("2027-02-10", 12, "2027-03-31"), "2028-03-31");   // 49 days early, inside the 60: the old day is kept
  assert.equal(acUntil("2027-01-10", 12, "2027-03-31"), "2028-01-10");   // 80 days early: from the day it was done
  assert.equal(acUntil("2027-04-02", 12, "2027-03-31"), "2028-04-02"); assert.equal(acUntil("2028-02-29", 12), "2029-02-28"); assert.equal(acUntil("2028-02-29", null), null);
  assert.deepEqual([acCard(0, true, "2026-12-30"), acCard(4, true, "2026-12-30").due, acCard(3, false, "2026-12-30")], [{ box: 1, due: "2027-01-02" }, "2027-01-29", { box: 0, due: "2026-12-31" }]);
});
test("the study helper answers only in the course's words, in any script", () => {
  const L = [{ lesson: "l1", text: "A fire needs heat, fuel and oxygen. Remove one of them and the fire stops. Never use water on burning oil." }, { lesson: "l2", text: "Call the emergency number first. Leave by the nearest safe exit and meet at the assembly point." }];
  assert.deepEqual(acHelp("Can I use water on burning oil?", L), { kind: "found", lesson: "l1", text: "Never use water on burning oil." });
  assert.deepEqual(acHelp("Where is the assembly point?", L), { kind: "found", lesson: "l2", text: "Leave by the nearest safe exit and meet at the assembly point." });
  assert.deepEqual(acHelp("What is the capital of Kenya?", L), { kind: "not_covered" }); assert.deepEqual(acHelp("???", L), { kind: "not_covered" });
  assert.deepEqual(acHelp("Can I use water on burning oil?", L, { exam: true }), { kind: "exam_open" });
  assert.deepEqual(acHelp("What must never be used on burning oil?", L, { quiz: ["What must never be used on burning oil?"] }), { kind: "quiz_open", lesson: "l1" });
  assert.equal((acHelp("油が燃えたら水を使いますか", [{ lesson: "j", text: "火事のときは避難します。油が燃えたら水を使いません。" }]) as { text: string }).text, "油が燃えたら水を使いません。");
  assert.deepEqual(acWords("中文字 abc"), ["中文", "文字", "abc"]);
});
test("a practice talk ends, says what was missed and gives no mark", () => {
  const T = [{ say: "I want my money back.", goals: [{ id: "sorry", words: ["sorry", "apologise"], tip: "Say sorry first" }, { id: "ask", words: ["what happened"], tip: "Ask what happened" }] }, { say: "It broke.", goals: [{ id: "offer", words: ["refund", "replace"], tip: "Offer a way out" }] }];
  let s = acTalkSay(T, acTalkStart(), "I am sorry!"); assert.deepEqual([s.turn, s.met], [0, ["sorry"]]);
  s = acTalkSay(T, s, "Hm"); s = acTalkSay(T, s, "Well"); assert.deepEqual([s.turn, s.missed.map((m) => m.id)], [1, ["ask"]]);
  s = acTalkSay(T, s, "We will replace it"); assert.deepEqual([s.over, s.met], [true, ["sorry", "offer"]]); assert.ok(!("mark" in s) && acTalkSay(T, s, "more") === s);
});
test("a lesson by text keeps whole words and fits every message", () => {
  const p = acPhonePages("Wash your hands before you touch food. ".repeat(12)); assert.ok(p.length > 2 && p.every((x) => x.length <= 160)); assert.ok(p.slice(0, -1).every((x) => x.endsWith("\n9 >")) && !p[p.length - 1]!.includes("9 >"));
  assert.ok(acPhonePages("اغسل يديك قبل لمس الطعام. ".repeat(8)).every((x) => x.length <= 70)); assert.equal(acPhoneChoice("٢", 4), 1); assert.equal(acPhoneChoice("5", 4), null); assert.equal(acPhoneChoice("0", 4), null);
});
