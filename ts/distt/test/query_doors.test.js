/** LynkQuery's link to LynkProj, on LynkProj's own engine: a finding becomes one task, only by somebody who may plan there. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LivePortfolio, PfList } from "../src/portlive.js";
import { LiveQuery } from "../src/querylive.js";
import { qyProjDoor } from "../src/querydoors.js";
test("a finding becomes one open task in LynkProj, and nobody plans past their own right", () => {
    const people = new PfList();
    people.list = ["Ama", "Joel", "Keza"].map((id) => ({ id, name: id }));
    const P = new LivePortfolio({ today: "2027-01-15", people, base: "2027-01-04" });
    assert.ok(P.setRole("Ama", "owner", "Ama").ok);
    const pf = P.addPortfolio("Website", "Ama", "Ama");
    assert.ok(pf.ok, pf.why);
    const pr = P.addProject({ code: "W01", name: "Website care", portfolio: pf.id, pm: "Ama", start: "2027-01-04" }, "Ama");
    assert.ok(pr.ok, pr.why);
    assert.ok(P.addWbs(pr.id, "1", "Fixes", "percent", "Ama").ok);
    const door = qyProjDoor(P, { project: pr.id, wbs: "1" }), Q = new LiveQuery("Ama", "pro", () => 1_800_000_000, { task: door });
    assert.ok(Q.addPerson("Ama", "Keza", "staff").ok);
    const a = Q.toTask("Ama", "Write a description for /rye ");
    assert.ok(a.ok);
    assert.deepEqual(P.tasks.map((x) => [x.name, x.days, x.done]), [["Write a description for /rye", 1, false]]);
    const again = Q.toTask("Ama", "Write a description for /rye");
    assert.ok(again.ok);
    assert.equal(again.id, a.id);
    assert.equal(P.tasks.length, 1);
    assert.deepEqual(Q.toTask("Keza", "Another fix"), { ok: false, why: "not_allowed" }); // may work in LynkQuery, may not plan in LynkProj
    assert.deepEqual(Q.toTask("Nobody", "Another fix"), { ok: false, why: "not_a_member" });
    assert.deepEqual(Q.toTask("Ama", "  "), { ok: false, why: "needs_reason" });
    P.tasks[0].done = true;
    const next = Q.toTask("Ama", "Write a description for /rye");
    assert.ok(next.ok);
    assert.notEqual(next.id, a.id); // done before, needed again: a new task
    assert.deepEqual(new LiveQuery("Ama", "pro", () => 1_800_000_000).toTask("Ama", "Alone"), { ok: false, why: "no_door" });
});
