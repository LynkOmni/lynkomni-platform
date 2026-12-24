/** Johnny walks the night rounds of the invented sample company Contoso Yards with LynkGuard (section 7B): alone first, then with
 *  LynkSentry. TST-001: every figure is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveRounds } from "../src/roundlive.js";
import { LiveSentry } from "../src/sentrylive.js";

const T = Date.UTC(2026, 10, 3, 22) / 1000;                       // 3 November 2026, 22:00 UTC
const PEOPLE = [{ id: "omar", role: "owner" }, { id: "johnny", role: "manager" }, { id: "gina", role: "staff" }, { id: "paul", role: "staff" }, { id: "kim", role: "accountant" }];
const code = (n: number): string => `sample-round-code-${n}`;
function made(): { r: LiveRounds; id: string; plan: string; at: (s: number) => void; told: string[] } {
  let t = T; const told: string[] = [];
  const r = new LiveRounds(PEOPLE, () => t, (what, round) => { told.push(`${what} ${round.id}`); });
  const points = [{ name: "Main gate", code: code(1) }, { name: "Store room", code: code(2), walk_s: 120 }, { name: "Vehicle yard", code: code(3), walk_s: 180 }, { name: "Water pump", code: code(4), walk_s: 240 }];
  const plan = r.addPlan({ name: "Night round", points, limit_s: 3600, by: "johnny" }).id!;
  return { r, plan, id: r.ask(plan, T, "johnny", "gina").id!, at: (s) => { t = T + s; }, told };
}

test("Rounds: a plan is made only by an owner or manager, with its own codes, kept only as fingerprints", () => {
  const { r } = made(), one = [{ name: "Gate", code: code(9) }];
  assert.equal(r.addPlan({ name: "X", points: one, limit_s: 600, by: "gina" }).why, "not_allowed");
  assert.equal(r.addPlan({ name: "X", points: [], limit_s: 600, by: "omar" }).why, "points");
  assert.equal(r.addPlan({ name: "X", points: [...one, { name: "Door", code: ` ${code(9)} ` }], limit_s: 600, by: "omar" }).why, "same_code");
  assert.equal(r.addPlan({ name: "X", points: [{ name: "Gate", code: "123" }], limit_s: 600, by: "omar" }).why, "code_short");
  assert.equal(r.addPlan({ name: "X", points: one, limit_s: 299, by: "omar" }).why, "time");
  assert.ok(!JSON.stringify(r.plans).includes("sample-round-code"), "no code is kept as it was typed");
  assert.equal(r.ask(r.plans[0]!.id, T, "omar", "kim").why, "no_person");
});

test("Rounds: Gina's whole round, with a scan too soon, one by hand, one twice and one from another place", () => {
  const { r, id, plan, at, told } = made();
  assert.equal(r.scan(id, "gina", code(1)).why, "not_started");
  assert.equal(r.start(id, "paul").why, "not_yours");
  at(300); assert.ok(r.start(id, "gina").ok);                                          // 5 minutes late
  at(360); assert.deepEqual(r.scan(id, "gina", code(1)), { ok: true, id: `${plan}-1`, soon: false });
  assert.equal(r.scan(id, "paul", code(2)).why, "not_yours");
  at(420); assert.equal(r.scan(id, "gina", code(2)).soon, true);                       // 60 s after the gate; the walk takes 120
  at(480); assert.equal(r.scan(id, "gina", code(2)).again, true);                      // twice is once: the first time stays
  assert.equal(r.round(id)!.marks[1]!.t, T + 420);
  assert.equal(r.scan(id, "gina", "a-code-from-somewhere-else").why, "not_on_this_round");
  assert.equal(r.byHand(id, "gina", `${plan}-3`, " ").why, "reason_missing");
  at(600); assert.equal(r.byHand(id, "gina", `${plan}-3`, "The sticker is torn").soon, false);   // exactly 180 s after: in time
  at(900); assert.equal(r.scan(id, "gina", code(4), T + 1021).why, "time");            // 121 s ahead of the clock, 120 are allowed
  assert.equal(r.scan(id, "gina", code(4)).soon, false);                               // 300 s, 240 needed
  at(960); assert.deepEqual(r.finish(id, "gina"), { ok: true, missed: [] });
  assert.equal(r.scan(id, "gina", code(1)).why, "finished");
  // late 300 s; from 300 to 960 is 660 s
  assert.deepEqual(r.review(id, "johnny"), { points: 4, seen: 4, by_hand: 1, soon: 1, missed: 0, problems: 0, late_s: 300, took_s: 660 });
  assert.equal(r.review(id, "paul"), null, "another guard does not see it");
  assert.deepEqual(told, []);
});

test("Rounds: points not seen need a reason, never block, and are told once; a late or endless round is told once", () => {
  const { r, id, plan, at, told } = made();
  at(900); assert.equal(r.tick(), 0);                                                  // exactly 15 minutes: not late yet
  at(901); assert.equal(r.tick(), 1); assert.equal(r.tick(), 0);
  at(1000); r.start(id, "gina"); r.scan(id, "gina", code(1));
  at(4600); assert.equal(r.tick(), 0); at(4601); assert.equal(r.tick(), 1);            // 1 000 + 3 600 is the limit
  assert.deepEqual(r.finish(id, "gina"), { ok: false, why: "reason_missing", missed: [`${plan}-2`, `${plan}-3`, `${plan}-4`] });
  assert.ok(r.finish(id, "gina", "Heavy rain, the yard is flooded").ok);
  assert.deepEqual(told, [`late ${id}`, `too_long ${id}`, `missed ${id}`]);
  assert.equal(r.review(id, "gina")!.missed, 3);
});

test("Rounds with LynkSentry: an open door becomes an incident Gina takes; a light that is out does not", () => {
  const { r, id, plan, at } = made(); let now = T; const s = new LiveSentry(PEOPLE, () => now); s.chain = ["gina", "johnny"];
  r.onAlarm = (a) => { s.raise(a); };
  at(60); now = T + 60; r.start(id, "gina");
  assert.ok(r.problem(id, "gina", { point: `${plan}-2`, kind: "light_out", note: "" }).ok);
  assert.equal(s.incidents.length, 0);
  assert.equal(r.problem(id, "gina", { point: null, kind: "other", note: "" }).why, "note_missing");
  assert.ok(r.problem(id, "gina", { point: `${plan}-2`, kind: "door_open", note: "Back door" }).ok);
  assert.deepEqual(s.incidents.map((i) => [i.about, i.level, i.kind]), [[`${plan}-2`, "warning", "other"]]);
  assert.ok(s.hasIt(s.incidents[0]!.id, "gina").ok);
  assert.ok(r.problem(id, "gina", { point: `${plan}-2`, kind: "seal_broken", note: "" }).ok);
  assert.deepEqual([s.incidents.length, s.incidents[0]!.level, s.incidents[0]!.kind], [1, "urgent", "custody"]);   // the same place within half an hour: one incident, now louder
});
