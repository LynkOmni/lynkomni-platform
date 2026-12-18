/** Johnny's FLW-02 to FLW-20 (catch-up 3, beat the leader for LynkFlow): decisions with several paths, scheduled automations,
 *  sub-automations with inputs, saved tests with coverage, and triggers on any registered record change, at Fabrikam (sample).
 *  Each task is a real situation a large business meets; most use LynkFlow's engine alone (records in memory), FLW-19 joins
 *  LynkCRM's records and LynkAcc's books. Every expected figure is worked by hand beside it (TST-001). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveFlow, fwMemoryDoor, fwCrmDoor, fwBooksDoor, fwPrint, fwSlots, type FwStep, type FwEvent, type FwOn } from "../src/flowlive.js";
import { LiveCRM } from "../src/crmlive.js";
import { LiveBooks } from "../src/acclive.js";

const B = "fabrikam";
const DAY = 1440;

function setUp(extra: Record<string, Record<string, unknown>> = {}, lists: Record<string, string[]> = {}) {
  const fw = new LiveFlow();
  const clock = { t: 0 };
  fw.now = () => clock.t;
  for (const [id, role, business] of [["omar", "owner", B], ["ana", "manager", B], ["kofi", "accountant", B], ["johnny", "staff", B], ["lee", "staff", B], ["aud", "auditor", B], ["zoe", "owner", "contoso"]] as const)
    fw.addPerson({ id, name: id, role, business });
  const records: Record<string, Record<string, unknown>> = { ...extra };
  const door = fwMemoryDoor(B, records, lists);
  fw.addDoor(door);
  return { fw, clock, door, records };
}
/** Simulate, send for approval, approve and publish, as Johnny's team does for every version. */
function ship(fw: LiveFlow, id: string, approvers: string[] = ["omar"], builder = "ana") {
  assert.ok(fw.simulate(builder, id, []).ok);
  assert.ok(fw.submit(builder, id).ok, "submit");
  for (const a of approvers) assert.ok(fw.approve(a, id).ok, a);
  assert.ok(fw.publish(builder, id).ok);
}
const deal = (id: string, amount: number): FwEvent => ({ id: `won-${id}`, kind: "deal_won", business: B, record: id, data: { amount_minor: amount } });
/** Won deals are routed by size (amounts in whole minor units): large from 5,000,000, medium from 1,000,000, otherwise small. */
const ROUTING: FwStep[] = [
  { kind: "branch", paths: [{ name: "large", field: "amount_minor", op: "gte", value: 5_000_000, to: 1 }, { name: "medium", field: "amount_minor", op: "gte", value: 1_000_000, to: 3 }], otherwise: 5 },
  { kind: "create_task", title: "Executive handover" },
  { kind: "end" },
  { kind: "create_task", title: "Account manager call" },
  { kind: "end" },
  { kind: "update_field", field: "tier", value: "small" },
];
const DEALS = { D1: {}, D2: {}, D3: {}, D4: {}, D5: {}, D6: {} };
const AMOUNTS: [string, number][] = [["D1", 7_500_000], ["D2", 5_000_000], ["D3", 4_999_999], ["D4", 1_000_000], ["D5", 999_999], ["D6", 0]];

test("FLW-02 a decision sends each won deal down exactly one path: large, medium or otherwise", () => {
  const { fw, door, records } = setUp(DEALS);
  const id = fw.create("ana", { name: "Won deal routing", trigger: "deal_won", steps: ROUTING }).id!;
  // Simulation of 6 past deals. The first path that matches wins:
  // D1 7,500,000 ≥ 5,000,000 → large; D2 5,000,000 ≥ 5,000,000 → large (the boundary is included);
  // D3 4,999,999 → not large, ≥ 1,000,000 → medium; D4 1,000,000 → medium; D5 999,999 and D6 0 → otherwise.
  // Paths: large 2, medium 2, otherwise 2. Actions: create_task 2 + 2 = 4; update_field 2. Records touched: 6.
  const sim = fw.simulate("ana", id, AMOUNTS.map(([d, a]) => deal(d, a)));
  assert.deepEqual(sim.report, { events: 6, runs: 6, skipped: 0, actions: { create_task: 4, update_field: 2 }, refused: {}, held: 0, loops: 0, waits: 0, records: 6 });
  assert.deepEqual(sim.detail, { paths: { large: 2, medium: 2, otherwise: 2 }, calls: 0, stopped: 0 });
  assert.equal(door.calls, 0, "the simulation does nothing");
  assert.ok(fw.submit("ana", id).ok); assert.ok(fw.approve("omar", id).ok); assert.ok(fw.publish("ana", id).ok);
  for (const [d, a] of AMOUNTS) fw.emit(deal(d, a));
  const did = (kind: string) => door.done.filter((x) => x.kind === kind).map((x) => x.record);
  assert.deepEqual(did("create_task"), ["D1", "D2", "D3", "D4"]);
  assert.deepEqual(did("update_field"), ["D5", "D6"]);
  assert.equal(records["D5"]!["tier"], "small");
  assert.equal(records["D1"]!["tier"], undefined, "a large deal never falls through into the otherwise path");
  // D1's run: the decision (large), the handover task, the end of its path.
  const r1 = fw.runs.find((r) => r.event.record === "D1")!;
  assert.deepEqual(r1.log.map((l) => [l.step, l.item]), [["branch", "large"], ["create_task", "D1"], ["end", ""]]);
  assert.equal(r1.state, "done");
});

test("FLW-03 a decision is checked before it is saved: paths only jump forward, names are unique, at most 10 paths", () => {
  const { fw } = setUp({ V1: { tier: "gold" }, V2: { tier: "silver" } });
  const p = (name: string, to: number) => ({ name, field: "tier", op: "eq" as const, value: "gold", to });
  const bad = (steps: FwStep[]) => fw.create("ana", { name: "x", trigger: "lead_created", steps }).why;
  assert.equal(bad([{ kind: "branch", paths: [p("back", 0)], otherwise: 1 }, { kind: "notify_owner" }]), "branch", "a path to itself or backwards would go round in a circle");
  assert.equal(bad([{ kind: "branch", paths: [p("far", 3)], otherwise: 1 }, { kind: "notify_owner" }]), "branch", "2 steps: the furthest jump is 2, the end");
  assert.equal(bad([{ kind: "branch", paths: [p("a", 1), p("a", 1)], otherwise: 1 }, { kind: "notify_owner" }]), "branch", "two paths named a");
  assert.equal(bad([{ kind: "branch", paths: [p("otherwise", 1)], otherwise: 1 }, { kind: "notify_owner" }]), "branch", "otherwise is the fallback's own name");
  assert.equal(bad([{ kind: "branch", paths: Array.from({ length: 11 }, (_, i) => p(`p${i}`, 1)), otherwise: 1 }, { kind: "notify_owner" }]), "branch", "11 > 10 paths");
  assert.equal(bad([{ kind: "branch", paths: [p("a", 1)] }, { kind: "notify_owner" }]), "branch", "the otherwise path is required");
  assert.equal(bad([{ kind: "branch", paths: [{ name: "a", field: "tier", op: "between" as never, value: 1, to: 1 }], otherwise: 1 }, { kind: "notify_owner" }]), "branch");
  // A valid jump to the end: gold customers end at once; everyone else is told about.
  const id = fw.create("ana", { name: "Gold skip", trigger: "lead_created", steps: [{ kind: "branch", paths: [p("gold", 2)], otherwise: 1 }, { kind: "notify_owner", text: "new lead" }] }).id!;
  ship(fw, id);
  fw.emit({ id: "e1", kind: "lead_created", business: B, record: "V1" });
  fw.emit({ id: "e2", kind: "lead_created", business: B, record: "V2" });
  const [r1, r2] = fw.runs;
  assert.deepEqual(r1!.log.map((l) => l.step), ["branch"], "gold: the path jumps to 2, the end");
  assert.deepEqual(r2!.log.map((l) => l.step), ["branch", "notify_owner"]);
});

test("FLW-04 a daily schedule starts once for each due time, never twice, and only LynkFlow's clock starts it", () => {
  const { fw, clock } = setUp();
  const steps: FwStep[] = [{ kind: "notify_owner", text: "Daily cash position" }];
  const bad = (on: FwOn | undefined) => fw.create("ana", { name: "x", trigger: "schedule", steps, ...(on ? { on } : {}) }).why;
  assert.equal(bad(undefined), "schedule");
  assert.equal(bad({ every: "day", at: 1440 }), "schedule", "a day has minutes 0 to 1439");
  assert.equal(bad({ every: "day", at: 480, day: 2 }), "schedule", "every day names no day");
  assert.equal(fw.create("ana", { name: "x", trigger: "lead_created", steps, on: { every: "day", at: 480 } }).why, "trigger", "only a schedule has a time");
  const id = fw.create("ana", { name: "Daily cash", trigger: "schedule", steps, on: { every: "day", at: 480 } }).id!;
  ship(fw, id);                                       // published at minute 0
  // Day 3 at 10:00 = 3 × 1440 + 600 = 4,920. Due times at 08:00: 480, 1,920, 3,360, 4,800 → 4 runs.
  clock.t = 3 * DAY + 600;
  fw.tick();
  const runs = () => fw.runs.filter((r) => r.flow === id);
  assert.deepEqual(runs().map((r) => r.event.data!["slot"]), [480, 1_920, 3_360, 4_800]);
  assert.ok(runs().every((r) => r.state === "done" && r.event.kind === "schedule"));
  fw.tick(); clock.t += 1; fw.tick();
  assert.equal(runs().length, 4, "a due time runs once");
  clock.t = 4 * DAY + 480; fw.tick();
  assert.equal(runs().length, 5, "day 4 at 08:00 = 6,240");
  assert.deepEqual(fw.emit({ id: "fake", kind: "schedule", business: B, record: "" }).runs, [], "nobody starts a schedule from outside");
});

test("FLW-05 weekly and monthly schedules follow the calendar from the epoch Monday, 5 January 2026", () => {
  // Weekly on Friday (day 5) at 17:00 = 1,020. Fridays are days 4, 11, 18 and 25 of the clock (5 Jan is day 0, a Monday).
  // 4 × 1440 + 1,020 = 6,780; 11 × 1440 + 1,020 = 16,860; 18 × 1440 + 1,020 = 26,940; 25 × 1440 + 1,020 = 37,020.
  assert.deepEqual(fwSlots({ every: "week", day: 5, at: 1_020 }, 0, 28 * DAY - 1), [6_780, 16_860, 26_940, 37_020]);
  // Monthly on the 1st at 06:00 = 360. 1 Feb = 5 Jan + 27 days; 1 Mar = 1 Feb + 28 (2026 is not a leap year) = day 55;
  // 1 Apr = 1 Mar + 31 = day 86. 27 × 1440 + 360 = 39,240; 55 × 1440 + 360 = 79,560; 86 × 1440 + 360 = 124,200. 1 May = day 116 is past day 90.
  assert.deepEqual(fwSlots({ every: "month", day: 1, at: 360 }, 0, 90 * DAY), [39_240, 79_560, 124_200]);
  const { fw, clock } = setUp();
  const steps: FwStep[] = [{ kind: "notify_owner", text: "Month-end checklist" }];
  for (const on of [{ every: "month", day: 29, at: 0 }, { every: "month", day: 0, at: 0 }, { every: "week", day: 8, at: 0 }, { every: "hour", at: 0 }] as FwOn[])
    assert.equal(fw.create("ana", { name: "x", trigger: "schedule", steps, on }).why, "schedule", JSON.stringify(on));
  const w = fw.create("ana", { name: "Friday pipeline review", trigger: "schedule", steps, on: { every: "week", day: 5, at: 1_020 } }).id!;
  const m = fw.create("ana", { name: "Month start", trigger: "schedule", steps, on: { every: "month", day: 1, at: 360 } }).id!;
  ship(fw, w); ship(fw, m);
  clock.t = 90 * DAY; fw.tick();
  // Fridays up to day 90: days 4, 11, …, 88 → (88 − 4) ÷ 7 + 1 = 13 runs. Month starts: 3 runs.
  assert.equal(fw.runs.filter((r) => r.flow === w).length, 13);
  assert.deepEqual(fw.runs.filter((r) => r.flow === m).map((r) => r.event.data!["slot"]), [39_240, 79_560, 124_200]);
});

test("FLW-06 times missed while paused or before publishing are never made up", () => {
  const { fw, clock } = setUp();
  const id = fw.create("ana", { name: "Daily stock check", trigger: "schedule", steps: [{ kind: "notify_owner", text: "check" }], on: { every: "day", at: 480 } }).id!;
  clock.t = 720; ship(fw, id);                          // published on day 0 at 12:00: day 0's 08:00 (480) had passed
  clock.t = DAY + 540; fw.tick();                       // day 1 at 09:00: 1,920 is due → 1 run
  assert.ok(fw.pause("ana", id).ok);
  clock.t = 4 * DAY + 540; fw.tick();                   // days 2, 3, 4 at 08:00 (3,360, 4,800, 6,240) fall while paused
  assert.ok(fw.resume("ana", id).ok);                   // resumed at 6,300
  clock.t = 6 * DAY + 540; fw.tick();                   // days 5 and 6: 7,680 and 9,120
  assert.deepEqual(fw.runs.map((r) => r.event.data!["slot"]), [1_920, 7_680, 9_120], "3 runs, nothing made up");
});

test("FLW-07 a monthly statement run over 150 customers waits for a manager, then sends 150 once", () => {
  const all = Array.from({ length: 150 }, (_, i) => `C${i + 1}`);
  const recs = Object.fromEntries(all.map((c) => [c, { consent: true }]));
  const { fw, clock, door } = setUp(recs, { all_open: all });
  const id = fw.create("ana", { name: "Monthly statements", trigger: "schedule", steps: [{ kind: "for_each", query: "all_open" }, { kind: "send_message", template: "statement" }], on: { every: "month", day: 1, at: 360 } }).id!;
  ship(fw, id);
  clock.t = 27 * DAY + 400; fw.tick();                  // 1 Feb at 06:40: the 1 Feb run is due (39,240)
  const r = fw.runs[0]!;
  assert.deepEqual([fw.runs.length, r.state, r.why], [1, "held", "fan_out"], "150 > 100 records");
  assert.equal(fw.release("johnny", r.id).why, "role");
  assert.ok(fw.release("omar", r.id).ok);
  assert.equal(door.done.filter((d) => d.kind === "send_message").length, 150);
  fw.tick();
  assert.equal(door.done.length, 150, "once");
});

test("FLW-08 a trigger on any record: invoices whose due date changed, and nothing else", () => {
  const { fw } = setUp({ I1: {}, I2: {}, I3: {}, I4: {}, I5: {} });
  const id = fw.create("ana", { name: "New due date", trigger: "record_changed", steps: [{ kind: "create_task", title: "Check the new due date" }], on: { code: "INV", change: "updated", fields: ["due_date"] } }).id!;
  const ev = (n: number, d: Record<string, unknown>): FwEvent => ({ id: `rc-${n}`, kind: "record_changed", business: B, record: `I${n}`, data: d });
  const events = [
    ev(1, { code: "INV", change: "updated", changed: ["amount_minor"] }),             // another field → no
    ev(2, { code: "INV", change: "updated", changed: ["due_date"] }),                 // yes
    ev(3, { code: "INV", change: "updated", changed: ["due_date", "amount_minor"] }), // yes
    ev(4, { code: "INV", change: "created" }),                                         // another change → no
    ev(5, { code: "QUO", change: "updated", changed: ["due_date"] }),                 // another record kind → no
  ];
  // 2 of 5 events match: 2 runs, 2 tasks.
  const sim = fw.simulate("ana", id, events);
  assert.deepEqual([sim.report!.events, sim.report!.runs, sim.report!.actions], [2, 2, { create_task: 2 }]);
  assert.ok(fw.submit("ana", id).ok); assert.ok(fw.approve("omar", id).ok); assert.ok(fw.publish("ana", id).ok);
  for (const e of events) fw.emit(e);
  assert.deepEqual(fw.runs.map((r) => r.event.record), ["I2", "I3"]);
});

test("FLW-09 record kinds come from the data dictionary; created and deleted never cross", () => {
  const { fw } = setUp({ K1: {} });
  const steps: FwStep[] = [{ kind: "notify_owner", text: "x" }];
  const bad = (on: FwOn) => fw.create("ana", { name: "x", trigger: "record_changed", steps, on }).why;
  assert.equal(bad({ code: "XYZ", change: "created" }), "record", "not in the data dictionary");
  assert.equal(bad({ code: "CST", change: "created", fields: ["title"] }), "record", "fields only for updated");
  assert.equal(bad({ code: "CST", change: "moved" as never }), "record");
  const c = fw.create("ana", { name: "Customer created", trigger: "record_changed", steps, on: { code: "CST", change: "created" } }).id!;
  const d = fw.create("ana", { name: "Customer deleted", trigger: "record_changed", steps: [{ kind: "create_task", title: "Close the account" }], on: { code: "CST", change: "deleted" } }).id!;
  ship(fw, c); ship(fw, d);
  fw.emit({ id: "c1", kind: "record_changed", business: B, record: "K1", data: { code: "CST", change: "created" } });
  fw.emit({ id: "c1", kind: "record_changed", business: B, record: "K1", data: { code: "CST", change: "created" } });
  fw.emit({ id: "d1", kind: "record_changed", business: B, record: "K1", data: { code: "CST", change: "deleted" } });
  assert.deepEqual(fw.runs.map((r) => r.flow), [c, d], "one run each; the repeated event runs once");
});

/** The finance sub-automation used by several callers: a review task when the amount is 100,000 or more. */
function financeSub(fw: LiveFlow) {
  const s = fw.create("ana", { name: "Tell finance", trigger: "subflow", on: { inputs: ["amount", "reason"] }, steps: [{ kind: "condition", field: "amount", op: "gte", value: 100_000 }, { kind: "create_task", title: "Finance review" }] }).id!;
  ship(fw, s);
  return s;
}

test("FLW-10 a sub-automation is called with its inputs and acts as the caller's person", () => {
  const { fw, door } = setUp({ W1: {}, W2: {} });
  const sub = financeSub(fw);
  const id = fw.create("omar", { name: "Won deal", trigger: "deal_won", runAs: "lee", steps: [{ kind: "call", flow: sub, inputs: { amount: "$amount_minor", reason: "won" } }, { kind: "update_field", field: "stage", value: "handed_over" }] }).id!;
  ship(fw, id, ["ana"], "omar");
  fw.emit(deal("W1", 250_000));
  fw.emit(deal("W2", 50_000));
  // W1: 250,000 ≥ 100,000 → a finance task; W2: 50,000 < 100,000 → the sub-automation ends early. Both callers go on: 2 updates.
  const kids = fw.runs.filter((r) => r.flow === sub);
  assert.equal(kids.length, 2);
  assert.deepEqual(kids[0]!.event.data, { amount: 250_000, reason: "won" });
  assert.ok(kids.every((k) => k.as === "lee" && k.parent && fw.run(k.parent)!.flow === id), "acts as Lee, the caller's person, not as Ana who built it");
  assert.deepEqual(door.done.map((d) => [d.kind, d.record, d.as]), [["create_task", "W1", "lee"], ["update_field", "W1", "lee"], ["update_field", "W2", "lee"]]);
  assert.ok(fw.runs.filter((r) => r.flow === id).every((r) => r.state === "done"));
  assert.deepEqual(fw.emit({ id: "x", kind: "subflow", business: B, record: "W1" }).runs, [], "a sub-automation starts only from a call");
});

test("FLW-11 calls are checked: every input, the right kind, the same business, no circles, and a published sub-automation", () => {
  const { fw } = setUp();
  const sub = financeSub(fw);
  const make = (steps: FwStep[], by = "ana") => fw.create(by, { name: "c", trigger: "deal_won", steps });
  assert.equal(make([{ kind: "call", flow: sub, inputs: { amount: 1 } }]).why, "inputs", "reason is missing");
  assert.equal(make([{ kind: "call", flow: sub, inputs: { amount: 1, reason: "x", extra: 2 } }]).why, "inputs");
  const plain = make([{ kind: "notify_owner" }]).id!;
  assert.equal(make([{ kind: "call", flow: plain, inputs: {} }]).why, "call", "only a sub-automation is called");
  fw.addPerson({ id: "zoe2", name: "zoe2", role: "manager", business: "contoso" });
  const theirs = fw.create("zoe", { name: "Theirs", trigger: "subflow", on: { inputs: [] }, steps: [{ kind: "notify_owner" }] }).id!;
  assert.equal(make([{ kind: "call", flow: theirs, inputs: {} }]).why, "call", "another business");
  assert.equal(fw.create("ana", { name: "x", trigger: "subflow", on: { inputs: ["Bad Name"] }, steps: [{ kind: "notify_owner" }] }).why, "inputs");
  // circles: a sub-automation calling itself, or two calling each other
  assert.ok(fw.newVersion("ana", sub).ok);
  assert.equal(fw.edit("ana", sub, [{ kind: "call", flow: sub, inputs: { amount: 1, reason: "x" } }]).why, "loop");
  const sub2 = fw.create("ana", { name: "Second", trigger: "subflow", on: { inputs: [] }, steps: [{ kind: "call", flow: sub, inputs: { amount: "$amount", reason: "chain" } }] }).id!;
  assert.equal(fw.edit("ana", sub, [{ kind: "call", flow: sub2, inputs: {} }]).why, "loop", "Tell finance → Second → Tell finance");
  // a call to a sub-automation never published: the simulation says so and it is not sent for approval
  const draft = fw.create("ana", { name: "Draft only", trigger: "subflow", on: { inputs: [] }, steps: [{ kind: "notify_owner" }] }).id!;
  const c3 = make([{ kind: "call", flow: draft, inputs: {} }]).id!;
  const sim = fw.simulate("ana", c3, [deal("Z", 1)]);
  assert.deepEqual([sim.report!.refused, sim.detail!.stopped], [{ subflow: 1 }, 1]);
  assert.equal(fw.submit("ana", c3).why, "subflow");
});

test("FLW-12 a sub-automation never goes past the caller's rights; its caller stops when it is given up", () => {
  const { fw, door } = setUp({ W3: {}, W4: {} });
  const sub = fw.create("ana", { name: "Accrue bonus", trigger: "subflow", on: { inputs: ["amount"] }, steps: [{ kind: "draft_journal", lines: [["6000", 10_000, 0], ["2010", 0, 10_000]] }] }).id!;
  ship(fw, sub, ["omar", "kofi"]);                      // a money step: a manager or owner, then an accountant or owner
  const asJohnny = fw.create("omar", { name: "Bonus as Johnny", trigger: "deal_won", runAs: "johnny", steps: [{ kind: "call", flow: sub, inputs: { amount: "$amount_minor" } }, { kind: "create_task", title: "Tell sales" }] }).id!;
  ship(fw, asJohnny, ["ana"], "omar");
  fw.emit(deal("W3", 10_000));
  const parent = fw.runs.find((r) => r.flow === asJohnny)!, child = fw.run(parent.child!)!;
  // Johnny is staff: no LynkAcc right to prepare a journal → refused for a lasting reason → a dead letter at once.
  assert.deepEqual([child.state, child.as, fw.dead[0]!.why, parent.state], ["dead", "johnny", "rights", "waiting"]);
  assert.ok(fw.discardDead("ana", fw.dead[0]!.id, "Staff may not accrue").ok);
  assert.deepEqual([parent.state, parent.why], ["stopped", "subflow"]);
  assert.equal(door.done.length, 0, "no draft and no task");
  // The same sub-automation called by a flow that runs as Ana writes one draft, as Ana.
  const asAna = fw.create("ana", { name: "Bonus", trigger: "deal_won", steps: [{ kind: "call", flow: sub, inputs: { amount: "$amount_minor" } }] }).id!;
  ship(fw, asAna);
  fw.emit(deal("W4", 10_000));
  assert.deepEqual(door.done.map((d) => [d.kind, d.as]), [["draft_journal", "ana"]]);
});

test("FLW-13 the caller waits for a sub-automation's wait and retries, and each step is done once", () => {
  const { fw, clock, door } = setUp({ I1: { consent: true } });
  const sub = fw.create("ana", { name: "Chase", trigger: "subflow", on: { inputs: [] }, steps: [{ kind: "wait", days: 2 }, { kind: "send_message", template: "chase" }] }).id!;
  ship(fw, sub);
  const id = fw.create("ana", { name: "Overdue", trigger: "invoice_overdue", steps: [{ kind: "call", flow: sub, inputs: {} }, { kind: "create_task", title: "Escalate" }] }).id!;
  ship(fw, id);
  door.fail["send_message"] = 1;                        // the messaging service is busy once
  fw.emit({ id: "o1", kind: "invoice_overdue", business: B, record: "I1" });
  const parent = fw.runs.find((r) => r.flow === id)!;
  assert.equal(parent.state, "waiting");
  clock.t = DAY; fw.tick();
  assert.equal(door.calls, 0, "day 1: still within the 2-day wait");
  clock.t = 2 * DAY; fw.tick();                         // 2,880: the send fails → retried after 1 minute
  assert.equal(parent.state, "waiting");
  clock.t = 2 * DAY + 1; fw.tick();                     // 2,881: sent; the caller goes on to its task
  // door calls: the failed send 1, the retry 2, the task 3. One message, one task.
  assert.equal(door.calls, 3);
  assert.deepEqual(door.done.map((d) => d.kind), ["send_message", "create_task"]);
  assert.equal(parent.state, "done");
});

test("FLW-14 saved tests: a changed threshold fails a test, and the version is sent for approval only when every test passes", () => {
  const { fw } = setUp(DEALS);
  const id = fw.create("ana", { name: "Won deal routing", trigger: "deal_won", steps: ROUTING }).id!;
  ship(fw, id);
  // Saved from the version as it stands: the expected result is what it does today.
  assert.ok(fw.saveTest("ana", id, { name: "Large", record: "D1", data: { amount_minor: 7_500_000 } }).ok);
  assert.ok(fw.saveTest("ana", id, { name: "Medium", record: "D3", data: { amount_minor: 2_000_000 } }).ok);
  assert.ok(fw.saveTest("ana", id, { name: "Small", record: "D5", data: { amount_minor: 10 } }).ok);
  assert.deepEqual(fw.tests[0]!.expect, { end: "done", paths: ["large"], actions: { create_task: 1 } });
  // Coverage: large reaches steps 0, 1, 2; medium 0, 3, 4; small 0, 5 → all 6 steps. Paths: large, medium, otherwise of 2 + 1 = 3.
  assert.deepEqual(fw.runTests("ana", id).report, { tests: 3, passed: 3, failed: 0, steps_covered: 6, steps_total: 6, paths_covered: 3, paths_total: 3 });
  // Version 2 raises "large" to 10,000,000. 7,500,000 is now medium, so the Large test fails.
  assert.ok(fw.newVersion("ana", id).ok);
  const v2 = ROUTING.map((s) => ({ ...s }));
  v2[0] = { ...v2[0]!, paths: [{ ...ROUTING[0]!.paths![0]!, value: 10_000_000 }, ROUTING[0]!.paths![1]!] };
  assert.ok(fw.edit("ana", id, v2).ok);
  assert.ok(fw.simulate("ana", id, []).ok);
  assert.equal(fw.submit("ana", id).why, "tests", "the tests have not run on version 2");
  // Reached now: Large (7,500,000) and Medium both take medium (0, 3, 4), Small takes otherwise (0, 5) → 4 of 6 steps, 2 of 3 paths.
  assert.deepEqual(fw.runTests("ana", id).report, { tests: 3, passed: 2, failed: 1, steps_covered: 4, steps_total: 6, paths_covered: 2, paths_total: 3 });
  assert.deepEqual(fw.tests[0]!.last!.got, { end: "done", paths: ["medium"], actions: { create_task: 1 } });
  assert.equal(fw.submit("ana", id).why, "tests");
  assert.ok(fw.removeTest("ana", fw.tests[0]!.id).ok);
  assert.ok(fw.saveTest("ana", id, { name: "Large, ten million", record: "D1", data: { amount_minor: 12_000_000 } }).ok);
  assert.deepEqual(fw.runTests("ana", id).report, { tests: 3, passed: 3, failed: 0, steps_covered: 6, steps_total: 6, paths_covered: 3, paths_total: 3 });
  assert.ok(fw.submit("ana", id).ok);
});

test("FLW-15 tests write and send nothing; who may save them; a wrong expectation fails", () => {
  const { fw, door } = setUp(DEALS);
  const id = fw.create("ana", { name: "Won deal routing", trigger: "deal_won", steps: ROUTING }).id!;
  assert.equal(fw.saveTest("johnny", id, { name: "x", record: "D1" }).why, "role", "staff never build");
  assert.equal(fw.saveTest("aud", id, { name: "x", record: "D1" }).why, "role", "an auditor runs tests, never writes them");
  assert.ok(fw.saveTest("kofi", id, { name: "Medium", record: "D3", data: { amount_minor: 2_000_000 }, expect: { end: "done", paths: ["medium"], actions: { create_task: 1 } } }).ok);
  assert.equal(fw.saveTest("ana", id, { name: "Medium", record: "D3" }).why, "name");
  assert.equal(fw.saveTest("ana", id, { name: "Bad", record: "D3", expect: { end: "exploded" as never, paths: [], actions: {} } }).why, "expect");
  assert.ok(fw.saveTest("ana", id, { name: "Wrong count", record: "D3", data: { amount_minor: 2_000_000 }, expect: { end: "done", paths: ["medium"], actions: { create_task: 2 } } }).ok);
  const rep = fw.runTests("aud", id).report!;
  assert.deepEqual([rep.passed, rep.failed], [1, 1], "the task is made once, not twice");
  assert.deepEqual([door.calls, fw.runs.length], [0, 0], "tests write and send nothing");
  // 50 tests at most per flow: 2 saved + 48 = 50; the 51st is refused.
  for (let i = 0; i < 48; i++) assert.ok(fw.saveTest("ana", id, { name: `T${i}`, record: "D6" }).ok);
  assert.equal(fw.saveTest("ana", id, { name: "T48", record: "D6" }).why, "limit");
});

test("FLW-16 partial coverage shows what no test reaches yet", () => {
  const { fw } = setUp(DEALS);
  const id = fw.create("ana", { name: "Won deal routing", trigger: "deal_won", steps: ROUTING }).id!;
  assert.equal(fw.runTests("ana", id).why, "missing", "no tests yet");
  assert.ok(fw.saveTest("ana", id, { name: "Medium", record: "D3", data: { amount_minor: 2_000_000 } }).ok);
  // One test, the medium path: steps 0, 3, 4 = 3 of 6; paths 1 of 3.
  assert.deepEqual(fw.runTests("ana", id).report, { tests: 1, passed: 1, failed: 0, steps_covered: 3, steps_total: 6, paths_covered: 1, paths_total: 3 });
  assert.ok(fw.saveTest("ana", id, { name: "Small", record: "D6", data: { amount_minor: 0 } }).ok);
  // + otherwise: steps 0 and 5 → 0, 3, 4, 5 = 4 of 6; paths 2 of 3.
  assert.deepEqual(fw.runTests("ana", id).report, { tests: 2, passed: 2, failed: 0, steps_covered: 4, steps_total: 6, paths_covered: 2, paths_total: 3 });
});

test("FLW-17 a schedule's time is part of the published version: a new time is a new version and the old one stops on publishing", () => {
  const { fw, clock } = setUp();
  const steps: FwStep[] = [{ kind: "notify_owner", text: "Daily sales" }];
  const id = fw.create("ana", { name: "Daily sales", trigger: "schedule", steps, on: { every: "day", at: 480 } }).id!;
  ship(fw, id);
  const v1 = fw.flow(id)!.versions[0]!;
  assert.equal(v1.fp, fwPrint("schedule", steps, { every: "day", at: 480 }));
  assert.throws(() => { v1.on!.at = 600; }, TypeError, "frozen");
  assert.ok(fw.newVersion("ana", id).ok);
  assert.ok(fw.edit("ana", id, steps, { every: "day", at: 1_200 }).ok);
  assert.notEqual(fwPrint("schedule", steps, { every: "day", at: 1_200 }), v1.fp);
  clock.t = DAY + 600; fw.tick();                       // version 1: 480 and 1,920 → 2 runs
  clock.t = DAY + 600; ship(fw, id);                     // version 2 published at 2,040; version 1 superseded
  clock.t = 2 * DAY + 1_260; fw.tick();                 // version 2 at 20:00: 2,640 (day 1) and 4,080 (day 2)
  assert.deepEqual(fw.runs.map((r) => [r.version, r.event.data!["slot"]]), [[1, 480], [1, 1_920], [2, 2_640], [2, 4_080]]);
  assert.ok(fw.verify(id));
});

test("FLW-18 a chain of sub-automations stops at the depth limit and every caller says why", () => {
  const { fw } = setUp({ X1: {} });
  const leaf = fw.create("ana", { name: "S4", trigger: "subflow", on: { inputs: [] }, steps: [{ kind: "notify_owner", text: "deep" }] }).id!; ship(fw, leaf);
  let callee = leaf;
  const chain: string[] = [];
  for (const n of ["S3", "S2", "S1"]) { callee = fw.create("ana", { name: n, trigger: "subflow", on: { inputs: [] }, steps: [{ kind: "call", flow: callee, inputs: {} }] }).id!; ship(fw, callee); chain.unshift(callee); }
  const top = fw.create("ana", { name: "A", trigger: "deal_won", steps: [{ kind: "call", flow: callee, inputs: {} }] }).id!;
  // A (depth 0) → S1 (1) → S2 (2) → S3 (3) → S4 would be depth 4 > 3. Calls made: A→S1, S1→S2, S2→S3 = 3; stopped once at S3.
  const sim = fw.simulate("ana", top, [deal("X1", 1)]);
  assert.deepEqual([sim.detail!.calls, sim.report!.loops, sim.detail!.stopped], [3, 1, 1]);
  assert.ok(fw.submit("ana", top).ok); assert.ok(fw.approve("omar", top).ok); assert.ok(fw.publish("ana", top).ok);
  fw.emit(deal("X1", 1));
  const why = (f: string) => fw.runs.find((r) => r.flow === f)!.why;
  assert.deepEqual([why(top), why(chain[0]!), why(chain[1]!), why(chain[2]!)], ["subflow", "subflow", "subflow", "depth"]);
  assert.equal(fw.runs.some((r) => r.flow === leaf), false, "S4 never runs");
});

test("FLW-19 joined: LynkCRM's customer changes drive a decision and a sub-automation; LynkAcc gets one accrual draft a month", () => {
  const PEOPLE = [{ id: "ana", role: "manager" }, { id: "omar", role: "owner" }, { id: "kofi", role: "accountant" }];
  const crm = new LiveCRM(PEOPLE as never, () => "2026-12-18");
  const c1 = crm.addContact({ name: "Northwind buyer (sample)", email: "n@example.com", title: "Buyer" }, "ana").id!;
  assert.ok(crm.consent(c1, "email", true, "ana").ok);
  const c2 = crm.addContact({ name: "Tailspin buyer (sample)", email: "t@example.com", title: "Buyer" }, "ana").id!;
  const c3 = crm.addContact({ name: "Litware engineer (sample)", email: "l@example.com", title: "Engineer" }, "ana").id!;
  const books = new LiveBooks(PEOPLE as never);
  const fw = new LiveFlow();
  const clock = { t: 0 };
  fw.now = () => clock.t;
  for (const p of PEOPLE) fw.addPerson({ id: p.id, name: p.id, role: p.role as never, business: B });
  const crmDoor = fwCrmDoor(B, crm), booksDoor = fwBooksDoor(B, books, () => "2026-12-18");
  fw.addDoor({ business: B, list: crmDoor.list, read: crmDoor.read, act: (k, a, key, as) => (k === "draft_journal" ? booksDoor : crmDoor).act(k, a, key, as) });

  const pack = fw.create("ana", { name: "Welcome pack", trigger: "subflow", on: { inputs: [] }, steps: [{ kind: "send_message", template: "welcome_pack" }] }).id!;
  ship(fw, pack);
  const id = fw.create("ana", { name: "Title changed", trigger: "record_changed", on: { code: "CST", change: "updated", fields: ["title"] }, steps: [
    { kind: "branch", paths: [{ name: "buyer", field: "title", op: "eq", value: "Buyer", to: 1 }], otherwise: 3 },
    { kind: "call", flow: pack, inputs: {} }, { kind: "end" },
    { kind: "update_field", field: "title", value: "Engineer, reviewed" },
  ] }).id!;
  ship(fw, id);
  for (const c of [c1, c2, c3]) fw.emit({ id: `t-${c}`, kind: "record_changed", business: B, record: c, data: { code: "CST", change: "updated", changed: ["title"] } });
  // c1: buyer with consent → 1 message. c2: buyer without consent → refused (lasting) → its caller waits for a person.
  // c3: otherwise → its title changes through LynkCRM, as Ana, on the timeline.
  assert.deepEqual(crmDoor.queued.map((q) => [q.template, q.to]), [["welcome_pack", c1]]);
  assert.equal(fw.dead[0]!.why, "consent");
  assert.ok(fw.discardDead("ana", fw.dead[0]!.id, "No consent").ok);
  assert.equal(fw.runs.find((r) => r.event.record === c2 && r.flow === id)!.why, "subflow");
  assert.equal(crm.contacts.find((c) => c.id === c3)!.title, "Engineer, reviewed");
  assert.deepEqual(crm.timeline(c3).filter((e) => e.kind === "edited").map((e) => [e.who, e.field]), [["ana", "title"]]);

  // The monthly accrual of 2,500.00 (250,000 minor units) for costs owed and not yet billed, on the 1st at 06:00.
  const acc = fw.create("ana", { name: "Monthly accrual", trigger: "schedule", on: { every: "month", day: 1, at: 360 }, steps: [{ kind: "draft_journal", lines: [["6000", 250_000, 0], ["2010", 0, 250_000]] }] }).id!;
  ship(fw, acc, ["omar", "kofi"]);
  clock.t = 90 * DAY; fw.tick(); fw.tick();
  // 1 Feb, 1 Mar and 1 Apr fall within 90 days (FLW-05): 3 drafts, each once, each a draft a person approves in LynkAcc.
  const drafts = books.drafts.filter((d) => d.lines.some((l) => l[0] === "2010"));
  assert.equal(drafts.length, 3);
  assert.ok(drafts.every((d) => d.state === "draft" && d.by === "ana"));
});

test("FLW-20 runs a day, retries with the same key, and nothing done twice under pressure", () => {
  const { fw, clock, door } = setUp({ R1: { consent: true }, R2: { consent: true }, R3: { consent: true } });
  const id = fw.create("ana", { name: "Address changed", trigger: "record_changed", limit: 2, on: { code: "CST", change: "updated" }, steps: [{ kind: "send_message", template: "address_check" }] }).id!;
  ship(fw, id);
  door.fail["send_message"] = 2;                        // busy twice
  const ev = (r: string): FwEvent => ({ id: `a-${r}`, kind: "record_changed", business: B, record: r, data: { code: "CST", change: "updated", changed: ["address"] } });
  fw.emit(ev("R1"));
  // Try 1 at 0 fails → retry at 0 + 1 = 1; try 2 at 1 fails → retry at 1 + 5 = 6; try 3 at 6 succeeds.
  const r1 = fw.runs[0]!;
  assert.deepEqual([r1.state, r1.retry!.at], ["retrying", 1]);
  clock.t = 1; fw.tick();
  assert.deepEqual([r1.state, r1.retry!.at], ["retrying", 6]);
  clock.t = 6; fw.tick();
  assert.equal(r1.state, "done");
  fw.emit(ev("R1"));                                    // the same change again → no new run
  fw.emit(ev("R2"));                                    // run 2 of 2 today
  fw.emit(ev("R3"));                                    // run 3 > 2 a day → stopped
  assert.deepEqual(fw.runs.map((r) => [r.event.record, r.state, r.why]), [["R1", "done", ""], ["R2", "done", ""], ["R3", "stopped", "limit"]]);
  assert.deepEqual(door.done.map((d) => d.record), ["R1", "R2"], "R1 sent once although it was tried three times");
});
