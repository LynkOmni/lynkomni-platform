/** NOTICE in LynkFlow (owner 2026-12-25): Ask yes or no, wait for an answer, pass on after so many minutes. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveFlow, fwMemoryDoor } from "../src/flowlive.js";
function setUp(steps) {
    const fw = new LiveFlow(), clock = { t: 0 };
    fw.now = () => clock.t;
    for (const [id, role, business] of [["omar", "owner", "b"], ["ana", "manager", "b"], ["eva", "manager", "b"], ["lee", "staff", "b"], ["zoe", "manager", "other"]])
        fw.addPerson({ id, name: id, role, business });
    const door = fwMemoryDoor("b", { D1: {} }, {});
    fw.addDoor(door);
    const id = fw.create("ana", { name: "Ask first", trigger: "deal_won", steps }).id;
    assert.ok(fw.simulate("ana", id, []).ok);
    assert.ok(fw.submit("ana", id).ok);
    assert.ok(fw.approve("omar", id).ok);
    assert.ok(fw.publish("ana", id).ok);
    fw.emit({ id: "e1", kind: "deal_won", business: "b", record: "D1", data: {} });
    return { fw, clock, door, run: fw.runs[0] };
}
const ASK = [{ kind: "ask", to: ["manager", "owner"], minutes: 30 }, { kind: "create_task", title: "call" }];
test("a yes goes on, a no ends, and only somebody who was asked may answer", () => {
    const a = setUp(ASK);
    assert.equal(a.run.state, "waiting");
    assert.equal(a.door.done.length, 0);
    for (const wrong of ["lee", "zoe", "omar"])
        assert.equal(a.fw.answer(wrong, a.run.id, true).why, "role", wrong); // the owner is asked only after the managers
    assert.ok(a.fw.answer("eva", a.run.id, true).ok);
    assert.equal(a.run.state, "done");
    assert.equal(a.door.done.length, 1);
    assert.equal(a.fw.answer("eva", a.run.id, true).why, "state", "answered once");
    const b = setUp(ASK);
    assert.ok(b.fw.answer("ana", b.run.id, false).ok);
    assert.equal(b.run.state, "done");
    assert.equal(b.door.done.length, 0);
});
test("without an answer it passes on, and silence is never a yes", () => {
    const { fw, clock, door, run } = setUp(ASK);
    clock.t = 29;
    fw.tick();
    assert.equal(fw.answer("omar", run.id, true).why, "role");
    clock.t = 30;
    fw.tick();
    assert.equal(run.state, "waiting");
    clock.t = 31;
    assert.ok(fw.answer("omar", run.id, true).ok);
    assert.equal(door.done.length, 1);
    const n = setUp(ASK);
    n.clock.t = 30;
    n.fw.tick();
    n.clock.t = 60;
    n.fw.tick();
    assert.deepEqual([n.run.state, n.run.why, n.door.done.length], ["stopped", "unanswered", 0]);
});
test("an ask needs roles, in order and once each, and a time", () => {
    const fw = new LiveFlow();
    fw.addPerson({ id: "ana", name: "ana", role: "manager", business: "b" });
    fw.addDoor(fwMemoryDoor("b", {}, {}));
    for (const bad of [{ to: [], minutes: 5 }, { to: ["manager", "manager"], minutes: 5 }, { to: ["auditor"], minutes: 5 }, { to: ["owner"], minutes: 0 }, { to: ["owner"], minutes: 1441 }])
        assert.equal(fw.stepsProblem("deal_won", [{ kind: "ask", ...bad }]), "ask");
});
