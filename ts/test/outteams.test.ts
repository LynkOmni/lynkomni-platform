/** People sent out to work: every expected time is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveSentry } from "../src/sentrylive.js";
import { LiveSos } from "../src/sentryin.js";
import { LiveTeams } from "../src/outteams.js";

const T0 = 1_000_000;
const make = () => {
  const c = { t: T0 }, asked: string[] = [];
  const desk = new LiveSentry([{ id: "olga", role: "owner" }, { id: "marc", role: "manager" }, { id: "omar", role: "operator" }, { id: "ana", role: "staff" }, { id: "ben", role: "staff" }], () => c.t);
  return { c, asked, desk, o: new LiveTeams(desk, (p) => asked.push(p)) };
};
const POLL = { kind: "vote", carry: "ballots", place: "Polling place 12", people: ["ana", "ben"], every_s: 7200, back_by: T0 + 28_800 } as const;
const out = (m: ReturnType<typeof make>, d: Parameters<LiveTeams["plan"]>[1] = POLL): string => { const id = m.o.plan("omar", d).id!; for (const p of d.people) m.o.agree(id, p); assert.ok(m.o.leave(id, "ana").ok); m.asked.length = 0; return id; };

test("nobody carries ballots alone, everyone agrees first and nobody is in two teams", () => {
  const { o, asked } = make();
  assert.equal(o.plan("ana", POLL).why, "not_allowed");
  assert.equal(o.plan("omar", { ...POLL, people: ["ana", "ana"] }).why, "two_people");              // the same person twice is one person
  assert.equal(o.plan("omar", { ...POLL, carry: "nothing", people: ["ana"] }).why, "every");           // alone: at least every hour, 7200 is too long
  assert.equal(o.plan("omar", { ...POLL, every_s: 899 }).why, "every");
  assert.equal(o.plan("omar", { ...POLL, back_by: T0 + 172_801 }).why, "back_by");
  assert.equal(o.plan("omar", { ...POLL, place: " " }).why, "place_missing");
  const id = o.plan("omar", POLL).id!;
  assert.deepEqual(asked, ["ana", "ben"]);
  o.agree(id, "ana");
  assert.equal(o.leave(id, "omar").why, "not_agreed");
  o.agree(id, "ben");
  assert.equal(o.state(id, "ana"), "asked");
  assert.ok(o.leave(id, "omar").ok);
  assert.equal(o.plan("marc", { ...POLL, carry: "nothing", people: ["ben"], every_s: 3600 }).why, "already_out");
});

test("a missed time is a reminder, then an incident, then an urgent one", () => {
  const m = make(), { c, o, desk, asked } = m, id = out(m);
  assert.equal(o.due(id, "ana"), T0 + 7200);
  c.t = T0 + 3600; o.say(id, "ben", "fine");                                 // ben is next due at 3600 + 7200 = 10800
  c.t = T0 + 7199; assert.equal(o.tick(), 0); assert.equal(o.state(id, "ana"), "fine");
  c.t = T0 + 7200; assert.equal(o.tick(), 1); assert.deepEqual(asked, ["ana"]); assert.equal(o.state(id, "ana"), "due"); assert.equal(desk.incidents.length, 0);
  c.t = T0 + 7499; assert.equal(o.tick(), 0);                               // reminded again only after five minutes
  c.t = T0 + 7500; assert.equal(o.tick(), 1);
  c.t = T0 + 7800; o.tick();                                                // 7200 + 600
  assert.deepEqual(desk.incidents.map((i) => [i.about, i.level, i.kind]), [["ana", "warning", "other"]]);
  assert.equal(o.state(id, "ana"), "late");
  c.t = T0 + 9000; o.tick(); o.tick();                                      // 7200 + 1800: the same incident, louder
  assert.deepEqual(desk.incidents.map((i) => [i.level, i.alarms.length]), [["urgent", 2]]);
  assert.equal(o.state(id, "ana"), "urgent");
  assert.ok(o.say(id, "ana", "fine", "text").ok);
  assert.equal(desk.incidents[0]!.steps.at(-1)!.what, "safe"); assert.equal(desk.incidents[0]!.closed, null);   // a person still closes it
  assert.equal(o.due(id, "ana"), T0 + 16_200); assert.deepEqual(o.figures(id), { people: 2, late: 1 });
});

test("a message that arrives late counts from when it was sent and proves nothing about now", () => {
  const m = make(), { c, o, desk } = m, id = out(m);
  c.t = T0 + 17_000; o.tick();
  const at = desk.incidents.find((i) => i.about === "ana")!;
  o.say(id, "ana", "fine", "text", T0 + 5000);                              // next due 5000 + 7200 = 12200, long gone
  assert.equal(o.due(id, "ana"), T0 + 12_200); assert.equal(o.state(id, "ana"), "urgent");
  assert.ok(at.steps.every((s) => s.what !== "safe"));
  o.say(id, "ana", "fine", "app", T0 + 16_900);
  assert.equal(at.steps.at(-1)!.what, "safe"); assert.equal(o.state(id, "ana"), "fine");
  o.say(id, "ana", "fine", "text", T0 + 16_900);
  assert.equal(o.team(id)!.members[0]!.heard.length, 3);                    // left, 5000, 16900: the same one twice counts once
  o.say(id, "ana", "fine", "app", T0 + 99_999);                             // a clock that runs ahead: the time it came in
  assert.equal(o.due(id, "ana"), T0 + 24_200);
});

test("the last one out is alone, may ask for longer, and nobody is forgotten", () => {
  const m = make(), { c, o } = m, id = out(m);
  c.t = T0 + 1000; o.say(id, "ben", "back");
  assert.equal(o.due(id, "ana"), T0 + 3600);                                // alone now: every hour, counted from leaving
  c.t = T0 + 28_000; o.say(id, "ana", "fine");
  assert.equal(o.due(id, "ana"), T0 + 28_800);                              // never later than the time to be back
  assert.equal(o.longer(id, "ana", 7201, "Queue").why, "longer"); assert.equal(o.longer(id, "ana", 3600, " ").why, "reason_missing");
  assert.ok(o.longer(id, "ana", 3600, "Still a queue at closing").ok);
  assert.equal(o.due(id, "ana"), T0 + 31_600);                              // 28000 + 3600 comes before 28800 + 3600
  assert.equal(o.end(id, "omar", "Done").why, "not_allowed"); assert.equal(o.end(id, "marc", "").why, "reason_missing");
  assert.equal(o.spoke(id, "marc", "ana", "back", " ").why, "reason_missing"); assert.equal(o.spoke(id, "ana", "ana", "back", "x").why, "not_allowed");
  assert.equal(o.team(id)!.ended, null);
  assert.ok(o.spoke(id, "marc", "ana", "back", "She called from the office phone").ok);
  assert.ok(o.team(id)!.ended); assert.equal(o.state(id, "ana"), "back"); assert.equal(o.say(id, "ana", "fine").why, "no_team");
  c.t += 30 * 86_400; o.tick();
  assert.deepEqual([o.team(id)!.members, o.figures(id)], [[], { people: 2, late: 0 }]);
});

test("saying fine never ends a call for help, and the team stays open meanwhile", () => {
  const m = make(), { c, o, desk } = m, id = out(m), sos = new LiveSos(desk);
  c.t = T0 + 60; sos.press({ source: "phone", from: "ana", t: c.t, way: "internet" });
  assert.equal(o.state(id, "ana"), "help");
  o.say(id, "ana", "fine");
  assert.equal(o.state(id, "ana"), "help"); assert.equal(desk.incidents[0]!.person_safe, false);
  assert.equal(o.end(id, "olga", "All done").why, "someone_needs_help");
  assert.ok(!JSON.stringify(o.teams).match(/lat|lon|position/));
});
