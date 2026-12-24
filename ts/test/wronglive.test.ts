import test from "node:test";
import assert from "node:assert/strict";
import { LiveWrongs, wrHide } from "../src/wronglive.js";
import type { WrAnswer } from "../src/wronglive.js";
import { newWrAsk, newWrDesk, wrongAskAct, wrongAskHtml, wrongDeskAct, wrongDeskHtml, wrongSend } from "../src/wrongview.js";

const A: WrAnswer = { source: "offline", version: 3, lang: "en", title: "Can I sell without internet?", sentences: ["Yes."] };
const t = (k: string, v?: Record<string, string | number>): string => (v ? `${k}(${Object.values(v).join(",")})` : k), L = { t, esc: (s: string) => s, when: String };

test("reports about one answer are one item; one per person per version; a visitor counts too", () => {
  const W = new LiveWrongs(["lea"]);
  assert.equal(W.report("ana", A, "old", "", 0).id, "w1"); assert.equal(W.report("ana", A, "fact", "", 1).why, "twice");
  assert.equal(W.report("ben", A, "old", "", 2).id, "w1"); assert.equal(W.report("", A, "hard", "", 3).id, "w1");
  assert.equal(W.count(W.items[0]!), 4 - 1); assert.deepEqual(W.items[0]!.reasons, { old: 2, hard: 1 });
  assert.equal(W.report("ana", { ...A, version: 4 }, "old", "", 4).id, "w2"); assert.equal(W.report("ana", { ...A, lang: "fr" }, "old", "", 4).id, "w3");
  assert.equal(W.report("cy", A, "ugly", "", 4).why, "reason"); assert.equal(W.report("cy", { ...A, sentences: [] }, "old", "", 4).why, "answer");
});
test("what could harm someone comes first, is due in a day, and needs two different people who agree", () => {
  const W = new LiveWrongs(["lea", "sam", "eda"]); W.report("ana", A, "old", "", 0); W.report("ben", { ...A, source: "report" }, "unsafe", "", 60);
  assert.deepEqual(W.waiting().map((x) => [x.source, x.due]), [["report", 60 + 1440], ["offline", 4320]]);          // 24 hours and 72 hours, in minutes
  assert.deepEqual(W.late(1501).map((x) => x.id), ["w2"]); assert.deepEqual(W.late(1500), []);
  assert.equal(W.decide("lea", "w2", "right", "ok", 3, 100).why, "second"); assert.equal(W.decide("lea", "w2", "right", "ok", 3, 101).why, "second"); assert.equal(W.items[1]!.closed, null);
  assert.equal(W.decide("sam", "w2", "fixed", "no", 4, 102).why, "differ"); assert.equal(W.items[1]!.closed, null, "they disagree: it starts again");
  assert.deepEqual(W.decide("eda", "w2", "fixed", "yes", 4, 103), { ok: true, id: "w2" }); assert.equal(W.items[1]!.outcome, "fixed");
});
test("a later danger report makes the item urgent, never later than it was, and an earlier single yes no longer closes it", () => {
  const W = new LiveWrongs(["lea", "sam"]); W.report("ana", A, "old", "", 0); W.report("ben", A, "unsafe", "", 4000);
  assert.equal(W.items[0]!.due, 4320); assert.equal(W.decide("lea", "w1", "right", "ok", 3, 4001).why, "second");
});
test("corrected only once a newer version is published; a reason always; never by whoever reported it, never by someone else", () => {
  const W = new LiveWrongs(["lea", "ana"]); W.report("ana", A, "old", "", 0);
  assert.equal(W.decide("ana", "w1", "right", "x", 3, 1).why, "own"); assert.equal(W.decide("kim", "w1", "right", "x", 3, 1).why, "role");
  assert.equal(W.decide("lea", "w1", "right", "  ", 3, 1).why, "reason"); assert.equal(W.decide("lea", "w1", "fixed", "x", 3, 1).why, "not_published");
  assert.equal(W.share(0), null); assert.equal(W.decide("lea", "w1", "fixed", "x", 4, 1).ok, true); assert.equal(W.decide("lea", "w1", "right", "x", 4, 2).why, "missing");
  assert.equal(W.share(300), 33);                                                                                       // 1 of 300 = 33.3 basis points, rounded down
  assert.deepEqual(W.tell("ana").map((x) => x.outcome), ["fixed"]); assert.deepEqual(W.tell("ana"), []); assert.deepEqual(W.tell(""), []);
});
test("long numbers and email addresses are hidden in any script; at most three questions are kept; the item never says who", () => {
  assert.equal(wrHide("my PIN is 48-21 and a@b.co, 3 boxes"), "my PIN is •••• and •••• 3 boxes"); assert.equal(wrHide("٤٨٢١"), "••••");
  const W = new LiveWrongs(["lea"]); for (const [i, q] of ["a", "b", "b", "c", "d"].entries()) W.report(`p${i}`, A, "old", q, i);
  assert.deepEqual(W.items[0]!.questions, ["a", "b", "c"]); assert.ok(!JSON.stringify(W.items).includes("p0"));
});
test("on the page: the button, the reasons, by when; offline it waits and is sent once", () => {
  const W = new LiveWrongs(["lea"]), st = newWrAsk();
  assert.ok(wrongAskHtml(W, L, st, "", A).includes("aw_btn")); wrongAskAct(W, st, "", A, "q", false, 0, "aw:ask"); assert.ok(wrongAskHtml(W, L, st, "", A).includes("aw_r_unsafe"));
  wrongAskAct(W, st, "", A, "q", false, 0, "aw:say:old"); assert.equal(W.items.length, 0); assert.ok(wrongAskHtml(W, L, st, "", A).includes("aw_offline"));
  wrongSend(W, st, "", 10); wrongSend(W, st, "", 11); assert.equal(W.count(W.items[0]!), 1); assert.ok(wrongAskHtml(W, L, st, "", A).includes("aw_when(4330)"));
});
test("on the desk: nothing waiting draws nothing; a decision without a reason says how; offline nothing is decided", () => {
  const W = new LiveWrongs(["lea"]), d = newWrDesk("lea"), ver = (): number => 3; assert.equal(wrongDeskHtml(W, L, d), "");
  W.report("ana", A, "old", "", 0); assert.ok(wrongDeskHtml(W, L, d).includes("aw_n(1)"));
  wrongDeskAct(W, d, t, true, ver, 1, "aw:right:w1"); assert.equal(d.msg!.text, "aw_need"); d.whys["w1"] = "x";
  wrongDeskAct(W, d, t, false, ver, 1, "aw:right:w1"); assert.equal(W.items[0]!.closed, null);
  wrongDeskAct(W, d, t, true, ver, 1, "aw:fixed:w1"); assert.equal(d.msg!.text, "aw_first"); wrongDeskAct(W, d, t, true, ver, 1, "aw:right:w1"); assert.equal(W.items[0]!.outcome, "right");
});
