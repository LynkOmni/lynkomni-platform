/** LynkSentry's response plans, safe checks and reviews: every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveSentry } from "../src/sentrylive.js";
import { LiveSentryPlans } from "../src/sentryplans.js";

const make = () => {
  const c = { t: 1000 }, asked: string[] = [];
  const desk = new LiveSentry([{ id: "olga", role: "owner" }, { id: "marc", role: "manager" }, { id: "omar", role: "operator" }, { id: "dora", role: "driver" }], () => c.t);
  return { c, asked, desk, p: new LiveSentryPlans(desk, (x) => asked.push(x)) };
};
const STEPS = [{ text: "Call the driver", role: "operator", within_s: 120, must: true }, { text: "Send the pack to the insurer", role: "manager", within_s: 3600, must: true }, { text: "Thank the finder", role: "operator", within_s: 7200, must: false }];

test("a plan is approved by someone else, starts by itself and holds the incident open", () => {
  const { c, desk, p } = make();
  assert.equal(p.write("theft", "dora", STEPS).why, "not_allowed");
  assert.equal(p.write("theft", "marc", [{ ...STEPS[0]!, role: "pilot" }]).why, "nobody_for_step");
  assert.equal(p.write("theft", "marc", [{ ...STEPS[0]!, within_s: 59 }]).why, "step_time");
  const v1 = p.write("theft", "marc", STEPS).id!;
  desk.raise({ id: "a1", about: "van", alarm: "towed", level: "urgent", t: 1000 });
  assert.equal(p.follow(), 0);                                    // a draft never runs
  assert.equal(p.approve(v1, "marc").why, "own_work");
  assert.equal(p.approve(v1, "omar").why, "not_allowed");
  assert.ok(p.approve(v1, "olga").ok);
  assert.equal(p.follow(), 1); assert.equal(p.follow(), 0);
  desk.hasIt("i1", "omar");
  c.t = 1121;                                                      // 1000 + 120 = 1120, so one second late
  assert.deepEqual(p.lines("i1").map((l) => [l.due, l.late]), [[1120, true], [4600, false], [8200, false]]);
  assert.ok(p.done("i1", 0, "omar").ok); assert.equal(p.done("i1", 0, "omar").why, "step_done");
  assert.equal(p.done("i1", 1, "dora").why, "not_allowed");
  assert.equal(desk.close("i1", "omar", "found", "Back in the yard").why, "steps_open");
  assert.equal(p.skip("i1", 1, "marc", " ").why, "reason_missing");
  assert.ok(p.skip("i1", 1, "marc", "Not insured for theft").ok);
  assert.ok(desk.close("i1", "omar", "found", "Back in the yard").ok);  // the last step is not a must
  assert.equal(p.done("i1", 2, "omar").why, "no_step");                 // a closed incident changes no more
});

test("a newer version replaces the old one and a running incident keeps its own", () => {
  const { desk, p } = make();
  p.approve(p.write("theft", "marc", STEPS).id!, "olga");
  desk.raise({ id: "a1", about: "van", alarm: "towed", level: "urgent", t: 1000 }); p.follow();
  const old = p.write("theft", "marc", STEPS.slice(0, 2)).id!, v3 = p.write("theft", "marc", STEPS.slice(0, 1)).id!;
  assert.ok(p.approve(v3, "olga").ok); assert.equal(p.approve(old, "olga").why, "newer_plan");
  p.follow();
  assert.equal(p.lines("i1").length, 3);
  assert.deepEqual(p.plans.map((x) => [x.version, x.state]), [[1, "replaced"], [2, "draft"], [3, "approved"]]);
});

test("everyone in a place is asked; no answer is never safe; needing help is an SOS at once", () => {
  const { c, asked, desk, p } = make();
  assert.equal(p.askSafe("Depot", "dora", ["dora"]).why, "not_allowed");
  assert.equal(p.askSafe("Depot", "omar", []).why, "nobody");
  const id = p.askSafe("Depot", "omar", ["ana", "ben", "cleo", "dan", "ana"]).id!;
  assert.equal(asked.length, 4);                                   // ana is asked once
  assert.equal(p.askSafe("Depot", "omar", ["ana"]).why, "already_asking");
  p.answer(id, "ana", "safe"); p.answer(id, "ben", "need_help"); p.answer(id, "ben", "need_help");
  assert.equal(p.answer(id, "zoe", "safe").why, "not_asked");
  assert.deepEqual(p.count(id), { asked: 4, safe: 1, need_help: 1, no_answer: 2 });
  assert.deepEqual(desk.incidents.map((i) => [i.kind, i.about]), [["sos", "ben"]]);
  c.t = 1299; assert.equal(p.tick(), 0);
  c.t = 1300; assert.equal(p.tick(), 2);                           // 300 s later, cleo and dan only
  c.t = 1600; assert.equal(p.tick(), 2); c.t = 1900; assert.equal(p.tick(), 0);  // three rounds in all
  assert.equal(p.spoke(id, "dora", "cleo", "safe").why, "not_allowed");
  p.spoke(id, "omar", "ben", "safe"); assert.equal(desk.incident("i1")!.person_safe, false);   // only the person's own word goes on the SOS
  p.answer(id, "ben", "need_help"); p.answer(id, "ben", "safe");
  assert.equal(desk.incident("i1")!.person_safe, true); assert.equal(desk.incident("i1")!.closed, null);
  assert.equal(p.end(id, "omar").why, "no_answer_left"); assert.ok(p.end(id, "marc").ok);
  c.t = 1900 + 30 * 86400 - 1; p.tick(); assert.equal(p.checks[0]!.asked.length, 4);
  c.t += 1; p.tick();
  assert.deepEqual([p.checks[0]!.asked, p.checks[0]!.answers], [[], {}]);
  assert.deepEqual(p.count(id), { asked: 4, safe: 2, need_help: 0, no_answer: 2 });
  assert.ok(!/lat|lon|position/i.test(JSON.stringify(p.checks)));
});

test("the review takes its figures from the record and a second person approves it", () => {
  const { c, desk, p } = make();
  p.approve(p.write("theft", "marc", STEPS).id!, "olga");
  desk.raise({ id: "a1", about: "van", alarm: "towed", level: "urgent", t: 1000 }); p.follow();
  assert.equal(p.draftReview("i1", "omar", "x", "y", []).why, "still_open");
  c.t = 1060; desk.hasIt("i1", "omar");
  c.t = 1200; p.done("i1", 0, "omar"); p.skip("i1", 1, "marc", "Not insured"); 
  c.t = 1900; desk.close("i1", "omar", "found", "Back");
  c.t = 90000;                                                     // long after closing, the step left open is still not late
  const act = { text: "Fit a second tracker", who: "marc", day: "2027-01-10" };
  assert.equal(p.draftReview("i1", "omar", "Fast", "Second tracker", [{ ...act, day: "2027-02-30" }]).why, "action_day");
  assert.ok(p.draftReview("i1", "marc", "Fast", "Second tracker", [act]).ok);
  assert.equal(p.approveReview("i1", "marc").why, "own_work"); assert.ok(p.approveReview("i1", "olga").ok);
  const r = p.reviews[0]!;
  // told at once 0 s; had 1060-1000 = 60 s; closed 1900-1000 = 900 s; 3 steps, the first late (1200 > 1120), one skipped
  assert.deepEqual([r.figures.told_s, r.figures.had_s, r.figures.closed_s, r.figures.steps, r.figures.skipped], [0, 60, 900, 3, 1]);
  assert.equal(r.figures.late, 1);
  assert.equal(p.draftReview("i1", "omar", "a", "b", []).why, "review_approved");
  assert.deepEqual([p.overdue("2027-01-10").length, p.overdue("2027-01-11").length], [0, 1]);
  assert.ok(p.actionDone("i1", 0, "marc").ok); assert.equal(p.overdue("2027-01-11").length, 0);
});
