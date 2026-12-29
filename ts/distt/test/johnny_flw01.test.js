/** Johnny's FLW-01 (enterprise step 7, requirement AUT-002): automation at scale in LynkFlow's builder. Ana, a manager at
 *  Fabrikam (sample), builds a welcome journey and finance and reminder automations: each version is simulated on past events with
 *  nothing written, approved by someone other than its builder (money steps also by Kofi, the accountant), published and never
 *  changed afterwards. Runs happen once per event and version and every step once per key, so retries never duplicate; passing
 *  failures are retried on the 1, 5 and 30 minute waits and then go to dead letters; chains stop on a loop or past the depth limit;
 *  a step over more than 100 records waits for a person. First on its own (records in memory), then joined with LynkCRM and
 *  LynkAcc. Every expected figure is worked by hand beside it (TST-001). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveFlow, fwMemoryDoor, fwCrmDoor, fwBooksDoor, fwPrint } from "../src/flowlive.js";
import { LiveCRM } from "../src/crmlive.js";
import { LiveBooks } from "../src/acclive.js";
const B = "fabrikam";
const DAY = 1440;
const JOURNEY = [
    { kind: "send_message", template: "welcome" },
    { kind: "wait", days: 3 },
    { kind: "condition", field: "replied", op: "eq", value: false },
    { kind: "send_message", template: "follow_up" },
    { kind: "create_task", title: "Call the lead" },
];
const lead = (id) => ({ id: `ev-${id}`, kind: "lead_created", business: B, record: id });
function setUp() {
    const fw = new LiveFlow();
    const clock = { t: 0 };
    fw.now = () => clock.t;
    for (const [id, role, business] of [["omar", "owner", B], ["ana", "manager", B], ["kofi", "accountant", B], ["johnny", "staff", B], ["lee", "staff", B], ["zoe", "owner", "contoso"]])
        fw.addPerson({ id, name: id, role, business });
    const records = {
        L1: { consent: true, replied: false }, L2: { consent: true, replied: false }, L3: { consent: true, replied: false },
        L4: { consent: true, replied: true }, L5: { consent: false, replied: false },
    };
    const big = Array.from({ length: 150 }, (_, i) => `C${i + 1}`);
    for (const c of big)
        records[c] = { consent: true };
    const door = fwMemoryDoor(B, records, { overdue_big: big, overdue: ["C1", "C2", "C3"] });
    fw.addDoor(door);
    return { fw, clock, door, records };
}
function publish(fw, id, events, approvers = ["omar"]) {
    assert.ok(fw.simulate("ana", id, events).ok);
    assert.ok(fw.submit("ana", id).ok);
    for (const a of approvers)
        assert.ok(fw.approve(a, id).ok, a);
    assert.ok(fw.publish("ana", id).ok);
}
test("FLW-01 on its own: build, simulate with nothing written, approve, publish, and the published version never changes", () => {
    const { fw, door } = setUp();
    assert.equal(fw.create("johnny", { name: "Welcome", trigger: "lead_created", steps: JOURNEY }).why, "role", "staff never build");
    assert.equal(fw.create("ana", { name: "Bad", trigger: "lead_created", steps: [{ kind: "wait", days: 91 }] }).why, "wait", "90 days at most");
    assert.equal(fw.create("ana", { name: "Bad", trigger: "lead_created", steps: [{ kind: "draft_journal", lines: [["6800", 500, 0], ["1105", 0, 400]] }] }).why, "accounting", "500 ≠ 400");
    const id = fw.create("ana", { name: "Welcome journey", trigger: "lead_created", steps: JOURNEY }).id;
    assert.equal(fw.submit("ana", id).why, "simulate", "no approval without a simulation of this version");
    // Simulation on 5 past leads: L5 has no consent, L4 replied.
    // welcome: L1–L4 sent (4), L5 refused (consent 1); wait: 5; condition: L4 replied → 1 skipped; follow-up: L1, L2, L3 sent (3),
    // L5 refused again (consent 2); task: L1, L2, L3, L5 (4). Messages 4 + 3 = 7. Records touched: L1, L2, L3, L4, L5 = 5.
    const sim = fw.simulate("ana", id, ["L1", "L2", "L3", "L4", "L5"].map(lead));
    assert.deepEqual(sim.report, { events: 5, runs: 5, skipped: 1, actions: { send_message: 7, create_task: 4 }, refused: { consent: 2 }, held: 0, loops: 0, waits: 5, records: 5 });
    assert.equal(door.calls, 0, "a simulation writes and sends nothing");
    assert.equal(fw.runs.length, 0);
    assert.ok(fw.submit("ana", id).ok);
    assert.equal(fw.approve("ana", id).why, "own");
    assert.equal(fw.approve("johnny", id).why, "role");
    assert.equal(fw.approve("zoe", id).why, "role", "nobody from another business");
    assert.ok(fw.approve("omar", id).ok);
    assert.equal(fw.publish("johnny", id).why, "role");
    assert.ok(fw.publish("ana", id).ok);
    const f = fw.flow(id), v1 = f.versions[0];
    assert.equal(v1.state, "published");
    assert.equal(v1.fp, fwPrint("lead_created", JOURNEY));
    assert.equal(fw.edit("ana", id, [{ kind: "notify_owner", text: "x" }]).why, "published");
    assert.throws(() => { v1.steps.push({ kind: "notify_owner" }); }, TypeError, "frozen");
    assert.throws(() => { v1.steps[1].days = 1; }, TypeError, "frozen");
    assert.ok(fw.verify(id));
    // a change is a new draft version; v1 keeps running meanwhile
    assert.equal(fw.newVersion("ana", id).value, 2);
    assert.equal(fw.newVersion("ana", id).why, "draft_open");
    const shorter = JOURNEY.map((s) => (s.kind === "wait" ? { ...s, days: 2 } : s));
    assert.ok(fw.edit("ana", id, shorter).ok);
    assert.equal(f.versions[0].state, "published");
    assert.equal(fw.submit("ana", id).why, "simulate", "an edit needs a new simulation");
    assert.ok(fw.verify(id));
});
test("FLW-01 on its own: the journey runs once per event, retries never duplicate, dead letters, and versions finish where they started", () => {
    const { fw, clock, door } = setUp();
    const id = fw.create("ana", { name: "Welcome journey", trigger: "lead_created", steps: JOURNEY }).id;
    publish(fw, id, [lead("L1")]);
    // L1 at minute 0; the same event again starts nothing
    fw.emit(lead("L1"));
    fw.emit(lead("L1"));
    assert.equal(fw.runs.length, 1);
    assert.equal(fw.runs[0].state, "waiting");
    // L2: the message service is busy twice: tries at 0, 0 + 1 = 1 and 1 + 5 = 6; sent at 6, once
    door.fail["send_message"] = 2;
    fw.emit(lead("L2"));
    const r2 = fw.runs[1];
    assert.deepEqual([r2.state, r2.retry.at], ["retrying", 1]);
    clock.t = 1;
    fw.tick();
    assert.deepEqual([r2.state, r2.retry.at], ["retrying", 6]);
    clock.t = 6;
    fw.tick();
    assert.equal(r2.state, "waiting");
    assert.equal(door.done.filter((d) => d.record === "L2").length, 1, "sent once");
    // L3: busy four times: tries at 6, 7, 12 and 42 (waits 1, 5, 30), then a dead letter
    door.fail["send_message"] = 4;
    fw.emit(lead("L3"));
    const r3 = fw.runs[2];
    for (const t of [7, 12, 42]) {
        clock.t = t;
        fw.tick();
    }
    assert.equal(r3.state, "dead");
    const d3 = fw.dead.find((d) => d.run === r3.id);
    assert.deepEqual([d3.why, d3.at], ["retries", 42]);
    assert.equal(fw.retryDead("johnny", d3.id).why, "role");
    assert.ok(fw.retryDead("ana", d3.id).ok, "the service is back");
    assert.equal(r3.state, "waiting", "the run goes on to its wait");
    assert.equal(fw.retryDead("ana", d3.id).why, "state", "a dead letter is retried once");
    // L5: no consent is a lasting reason: dead at once, discarded only with a reason
    fw.emit(lead("L5"));
    const r5 = fw.runs[3], d5 = fw.dead.find((d) => d.run === r5.id);
    assert.deepEqual([r5.state, d5.why], ["dead", "consent"]);
    assert.equal(fw.discardDead("ana", d5.id, " ").why, "reason");
    assert.ok(fw.discardDead("ana", d5.id, "No consent to message").ok);
    // version 2 (wait 2 days) is published while L1, L2 and L3 wait on version 1
    fw.newVersion("ana", id);
    fw.edit("ana", id, JOURNEY.map((s) => (s.kind === "wait" ? { ...s, days: 2 } : s)));
    publish(fw, id, [lead("L1")]);
    assert.equal(fw.flow(id).versions[0].state, "superseded");
    clock.t = 2 * DAY + 100; // 2980: the new version's wait would be over, version 1's not
    fw.emit(lead("L4"));
    const r4 = fw.runs[4];
    assert.equal(r4.version, 2);
    fw.tick();
    assert.equal(fw.runs[0].state, "waiting", "L1 keeps version 1's 3 days (ends at 4320)");
    clock.t = 3 * DAY + 50; // 4370: L1 (0 + 4320), L2 (6 + 4320 = 4326) and L3 (42 + 4320 = 4362) are due
    fw.tick();
    assert.deepEqual(fw.runs.slice(0, 3).map((r) => [r.version, r.state]), [[1, "done"], [1, "done"], [1, "done"]]);
    clock.t = 2 * DAY + 100 + 2 * DAY; // 5860: L4's 2 days on version 2 are over; L4 replied, so it ends at the condition
    fw.tick();
    assert.deepEqual([r4.state, r4.log[r4.log.length - 1].outcome], ["done", "skipped"]);
    // every step happened once: welcome for L1, L2, L3, L4 (4), follow-up and task for L1, L2, L3 (3 + 3) = 10 distinct keys
    assert.equal(door.done.length, 10);
    assert.equal(new Set(door.done.map((d) => d.key)).size, 10);
    // calls: L1 1, L2 3, L3 4 + 1 (manual), L4 1, follow-ups 3, tasks 3 = 16
    assert.equal(door.calls, 16);
    assert.ok(fw.verify(id));
    assert.equal(fw.retire("ana", id, "").why, "reason");
    assert.equal(fw.retire("ana", id, "Replaced by the spring journey").value, 2, "versions 1 (superseded) and 2 (published) retired");
    assert.equal(fw.log.filter((l) => l.what === "dead").length, 2);
});
test("FLW-01 on its own: loops and depth stop, fan-out waits for a person, money needs a third person, rights hold", () => {
    const { fw, door } = setUp();
    // A: deal won → ping; Bf: ping → pong; C: pong → ping (back to Bf: a loop)
    const A = fw.create("ana", { name: "A", trigger: "deal_won", steps: [{ kind: "emit_event", emit: "ping" }] }).id;
    const Bf = fw.create("ana", { name: "B", trigger: "flow_event", steps: [{ kind: "condition", field: "kind", op: "eq", value: "ping" }, { kind: "emit_event", emit: "pong" }] }).id;
    const C = fw.create("ana", { name: "C", trigger: "flow_event", steps: [{ kind: "condition", field: "kind", op: "eq", value: "pong" }, { kind: "emit_event", emit: "ping" }] }).id;
    publish(fw, A, []);
    publish(fw, Bf, []);
    const simC = fw.simulate("ana", C, [{ id: "p", kind: "flow_event", business: B, record: "D1", data: { kind: "pong" } }]);
    assert.equal(simC.report.loops, 1, "the simulation sees ping reach B, which emits pong, which C listens to");
    assert.ok(fw.submit("ana", C).ok);
    assert.ok(fw.approve("omar", C).ok);
    assert.ok(fw.publish("ana", C).ok);
    fw.emit({ id: "D1", kind: "deal_won", business: B, record: "D1" });
    // runs: A; on ping: B (emits pong), C (its condition ends it); on pong: B (condition ends it), C (emits ping);
    // on the second ping (chain A, B, C): B passes its condition but would act inside its own chain: stopped as a loop; C's condition ends it
    const stopped = fw.runs.filter((r) => r.state === "stopped");
    assert.deepEqual(stopped.map((r) => [fw.flow(r.flow).name, r.why]), [["B", "loop"]]);
    assert.equal(fw.runs.length, 7, "1 + 2 + 2 + 2");
    // depth: deal_won → k1 → k2 → k3 → k4; the run at depth 4 is past the limit of 3
    const { fw: fw2 } = setUp();
    const chain = ["k1", "k2", "k3", "k4"];
    const first = fw2.create("ana", { name: "D0", trigger: "deal_won", steps: [{ kind: "emit_event", emit: "k1" }] }).id;
    publish(fw2, first, []);
    for (let i = 0; i < 4; i++) {
        const idn = fw2.create("ana", { name: `D${i + 1}`, trigger: "flow_event", steps: [{ kind: "condition", field: "kind", op: "eq", value: chain[i] }, ...(i < 3 ? [{ kind: "emit_event", emit: chain[i + 1] }] : [{ kind: "notify_owner", text: "end" }])] }).id;
        publish(fw2, idn, []);
    }
    fw2.emit({ id: "D2", kind: "deal_won", business: B, record: "D2" });
    assert.deepEqual(fw2.runs.filter((r) => r.state === "stopped").map((r) => [fw2.flow(r.flow).name, r.why]), [["D4", "depth"]]);
    // fan-out: 150 overdue contacts > 100 waits for a person; 3 do not
    const R = fw.create("ana", { name: "Overdue reminders", trigger: "invoice_overdue", steps: [{ kind: "for_each", query: "overdue_big" }, { kind: "send_message", template: "reminder" }] }).id;
    publish(fw, R, []);
    const before = door.done.length;
    const run = fw.run(fw.emit({ id: "INV-9", kind: "invoice_overdue", business: B, record: "INV-9" }).runs[0]);
    assert.deepEqual([run.state, run.why], ["held", "fan_out"]);
    assert.equal(fw.release("johnny", run.id).why, "role");
    assert.ok(fw.release("ana", run.id).ok);
    assert.equal(door.done.length - before, 150);
    assert.equal(run.state, "done");
    const R3 = fw.create("ana", { name: "Small reminders", trigger: "invoice_overdue", steps: [{ kind: "for_each", query: "overdue" }, { kind: "send_message", template: "reminder" }] }).id;
    publish(fw, R3, []);
    fw.emit({ id: "INV-8", kind: "invoice_overdue", business: B, record: "INV-8" });
    assert.equal(fw.runs.find((r) => r.flow === R3).state, "done", "3 records are under the limit of 100");
    assert.equal(fw.runs.filter((r) => r.flow === R)[1].state, "held", "150 are held again on a new event");
    // pausing stops new work at once
    assert.ok(fw.pause("ana", R).ok);
    fw.emit({ id: "INV-10", kind: "invoice_overdue", business: B, record: "INV-10" });
    assert.equal(fw.runs.filter((r) => r.flow === R).length, 2, "a paused flow starts no run");
    // money: a journal needs a manager or owner and then an accountant or owner, two people other than the builder
    const M = fw.create("ana", { name: "Provision", trigger: "invoice_overdue", steps: [{ kind: "condition", field: "days_overdue", op: "gte", value: 90 }, { kind: "draft_journal", lines: [["6800", 12_500, 0], ["1105", 0, 12_500]] }] }).id;
    assert.ok(fw.simulate("ana", M, []).ok);
    assert.ok(fw.submit("ana", M).ok);
    assert.ok(fw.approve("kofi", M).ok, "Kofi may take the money step first");
    assert.equal(fw.flow(M).versions[0].state, "in_review", "one of two");
    assert.equal(fw.approve("kofi", M).why, "twice");
    assert.equal(fw.approve("lee", M).why, "role");
    assert.ok(fw.approve("omar", M).ok);
    assert.equal(fw.flow(M).versions[0].state, "approved");
    assert.ok(fw.publish("ana", M).ok);
    const r1 = fw.emit({ id: "INV-90", kind: "invoice_overdue", business: B, record: "INV-90", data: { days_overdue: 95 } }).runs;
    const got = fw.runs.filter((r) => r1.includes(r.id) && r.flow === M)[0];
    assert.equal(got.state, "done");
    assert.equal(door.done.filter((d) => d.kind === "draft_journal").length, 1, "a draft only; a person approves it in LynkAcc");
    // a flow running as Johnny (staff, no LynkAcc right) is refused at the money step
    const J = fw.create("omar", { name: "As Johnny", trigger: "invoice_overdue", runAs: "johnny", steps: [{ kind: "draft_journal", lines: [["6800", 100, 0], ["1105", 0, 100]] }] }).id;
    assert.equal(fw.create("ana", { name: "x", trigger: "invoice_overdue", runAs: "johnny", steps: [{ kind: "notify_owner", text: "x" }] }).why, "role", "only the owner names another person");
    fw.simulate("omar", J, []);
    fw.submit("omar", J);
    fw.approve("ana", J);
    fw.approve("kofi", J);
    fw.publish("omar", J);
    fw.emit({ id: "INV-91", kind: "invoice_overdue", business: B, record: "INV-91", data: { days_overdue: 10 } });
    const rj = fw.runs.find((r) => r.flow === J);
    assert.deepEqual([rj.state, fw.dead.find((d) => d.run === rj.id).why], ["dead", "rights"]);
});
test("FLW-01 joined: the journey through LynkCRM and the provision as a LynkAcc draft a person approves", () => {
    const PEOPLE = [{ id: "johnny", role: "staff" }, { id: "ana", role: "manager" }, { id: "omar", role: "owner" }, { id: "kofi", role: "accountant" }];
    const crm = new LiveCRM(PEOPLE, () => "2026-12-17");
    const c1 = crm.addContact({ name: "Northwind buyer (sample)", email: "buyer@example.com", title: "Buyer" }, "ana").id;
    assert.ok(crm.consent(c1, "email", true, "ana").ok);
    const c2 = crm.addContact({ name: "Tailspin buyer (sample)", email: "t@example.com", title: "Buyer" }, "ana").id;
    const books = new LiveBooks(PEOPLE);
    const fw = new LiveFlow();
    const clock = { t: 0 };
    fw.now = () => clock.t;
    for (const p of PEOPLE)
        fw.addPerson({ id: p.id, name: p.id, role: p.role, business: B });
    const crmDoor = fwCrmDoor(B, crm, { [c1]: { replied: false }, [c2]: { replied: false } }), booksDoor = fwBooksDoor(B, books, () => "2026-12-17");
    fw.addDoor({ business: B, list: crmDoor.list, read: crmDoor.read, act: (k, a, key, as) => (k === "draft_journal" ? booksDoor : crmDoor).act(k, a, key, as) });
    const id = fw.create("ana", { name: "Welcome journey", trigger: "lead_created", steps: [...JOURNEY.slice(0, 4), { kind: "update_field", field: "title", value: "Contacted twice" }] }).id;
    publish(fw, id, []);
    fw.emit({ id: "e1", kind: "lead_created", business: B, record: c1 });
    fw.emit({ id: "e2", kind: "lead_created", business: B, record: c2 });
    assert.equal(crmDoor.queued.length, 1, "only the contact who agreed to messages");
    assert.equal(fw.dead[0].why, "consent");
    clock.t = 3 * DAY;
    fw.tick();
    assert.deepEqual(crmDoor.queued.map((q) => q.template), ["welcome", "follow_up"]);
    assert.equal(crm.contacts.find((c) => c.id === c1).title, "Contacted twice");
    assert.deepEqual(crm.timeline(c1).filter((e) => e.kind === "edited").map((e) => [e.who, e.field, e.to]), [["ana", "title", "Contacted twice"]], "changed as Ana, on the timeline");
    // the provision: 125.00 from bad debts to the allowance, as a LynkAcc draft, once even when the event comes twice
    const M = fw.create("ana", { name: "Provision", trigger: "invoice_overdue", steps: [{ kind: "draft_journal", lines: [["6800", 12_500, 0], ["1105", 0, 12_500]] }] }).id;
    publish(fw, M, [], ["omar", "kofi"]);
    fw.emit({ id: "INV-7", kind: "invoice_overdue", business: B, record: "INV-7" });
    fw.emit({ id: "INV-7", kind: "invoice_overdue", business: B, record: "INV-7" });
    assert.equal(books.drafts.length, 1);
    assert.deepEqual([books.drafts[0].state, books.drafts[0].by, books.drafts[0].lines.map((l) => [...l])], ["draft", "ana", [["6800", 12_500, 0], ["1105", 0, 12_500]]]);
});
