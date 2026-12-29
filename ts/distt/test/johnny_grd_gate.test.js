/** Johnny stands at the gate of the invented sample company Contoso Yards with LynkGuard (section 7B): alone first, then with theft
 *  mode, the watch and LynkSentry joined. TST-001: every time is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveGatePost } from "../src/gatepostlive.js";
import { LiveGuard } from "../src/guardlive.js";
import { LiveSentry } from "../src/sentrylive.js";
const T = Date.UTC(2026, 10, 4, 6) / 1000; // 4 November 2026, 06:00 UTC
const PEOPLE = [{ id: "omar", role: "owner" }, { id: "johnny", role: "manager" }, { id: "gina", role: "staff" }, { id: "dee", role: "driver" }, { id: "raj", role: "driver" }];
function made() {
    let t = T;
    const now = () => t;
    const g = new LiveGatePost(PEOPLE, ["van1", "truck2", "van3"], now);
    assert.ok(g.give({ unit: "van1", driver: "dee", from: T + 3600, until: T + 7200, seal: "AB-4471", by: "johnny" }).ok); // 07:00 to 08:00
    return { g, now, at: (s) => { t = T + s; } };
}
const DEE = { driver: "dee", seal: "ab 4471" };
test("Gate: a pass comes only from an owner or manager, for a known vehicle and person, never two at once", () => {
    const { g } = made(), x = { unit: "truck2", driver: "raj", from: T, until: T + 600 };
    assert.equal(g.give({ ...x, by: "gina" }).why, "not_allowed");
    assert.equal(g.give({ ...x, unit: "bus", by: "omar" }).why, "no_unit");
    assert.equal(g.give({ ...x, driver: "zoe", by: "omar" }).why, "no_person");
    assert.equal(g.give({ ...x, until: T + 299, by: "omar" }).why, "time");
    assert.equal(g.give({ ...x, seal: " - ", by: "omar" }).why, "seal");
    assert.equal(g.give({ unit: "van1", driver: "raj", from: T + 7199, until: T + 9000, by: "omar" }).why, "has_a_pass"); // one second together
    assert.ok(g.give({ unit: "van1", driver: "raj", from: T + 7200, until: T + 9000, by: "omar" }).ok);
});
test("Gate: van 1 leaves in its time with Dee and its seal, once, and comes back", () => {
    const { g, at } = made();
    at(2699);
    assert.deepEqual(g.check("van1", DEE), ["too_early"]); // 06:44:59; 15 minutes early is allowed
    at(2700);
    assert.deepEqual(g.check("van1", DEE), []); // 06:45:00
    assert.equal(g.letOut("van1", "dee", DEE).why, "not_allowed");
    assert.ok(g.letOut("van1", "gina", DEE).ok);
    assert.equal(g.letOut("van1", "gina", DEE).why, "already_out");
    at(5000);
    assert.ok(g.back("van1", "gina").ok);
    assert.equal(g.back("van1", "gina").why, "not_out");
    assert.deepEqual(g.check("van1", DEE), ["no_pass"], "a pass is used once");
    assert.deepEqual(g.log.map((e) => [e.what, e.t - T]), [["out", 2700], ["in", 5000]]);
});
test("Gate: another driver and a changed seal need a manager who is not at the gate, with a reason; the seal is one alarm", () => {
    const { g, at } = made(), alarms = [];
    g.onAlarm = (a) => alarms.push(`${a.alarm} ${a.level}`);
    at(3600);
    const seen = { driver: "raj", seal: "AB4472" };
    assert.deepEqual(g.letOut("van1", "gina", seen), { ok: false, why: "problems", problems: ["other_driver", "seal_differs"] });
    assert.equal(g.letOut("van1", "gina", seen, { by: "gina", reason: "ok" }).why, "second_person");
    assert.equal(g.letOut("van1", "johnny", seen, { by: "johnny", reason: "ok" }).why, "second_person", "a manager at the gate needs another");
    assert.equal(g.letOut("van1", "gina", seen, { by: "johnny", reason: " " }).why, "reason_missing");
    assert.ok(g.hold("van1", "gina", seen).ok);
    assert.equal(g.heldSince("van1"), T + 3600);
    assert.ok(g.letOut("van1", "gina", seen, { by: "johnny", reason: "Resealed at the depot" }).ok);
    assert.deepEqual([g.log[1].allowed_by, g.log[1].reason, g.heldSince("van1")], ["johnny", "Resealed at the depot", null]);
    assert.deepEqual(alarms, ["seal_broken urgent"]);
});
test("Gate: no pass, a late pass and one that ended; an early leave with a manager does not use up the later pass", () => {
    const { g, at } = made();
    assert.deepEqual(g.check("truck2", { driver: "raj", seal: "" }), ["no_pass"]);
    assert.equal(g.hold("van3", "gina", { driver: "", seal: "" }).ok, true);
    at(60);
    assert.ok(g.letOut("van1", "gina", DEE, { by: "omar", reason: "Tyres first" }).ok);
    at(1800);
    g.back("van1", "gina");
    at(3600);
    assert.deepEqual(g.check("van1", DEE), []);
    at(7201);
    assert.deepEqual(g.check("van1", DEE), ["too_late"]);
    assert.equal(g.cancel(g.passes[0].id, "gina").why, "not_allowed");
    assert.ok(g.cancel(g.passes[0].id, "omar").ok);
    assert.deepEqual(g.check("van1", DEE), ["no_pass"]);
});
test("Gate with LynkGuard and LynkSentry: stolen never leaves, leaving rightly stops the watch, driving past is a theft incident", () => {
    const { g, at, now } = made(), lg = new LiveGuard(PEOPLE, now), s = new LiveSentry(PEOPLE, now);
    for (const unit of ["van1", "van3"]) {
        lg.protect({ unit, kind: "vehicle", by: "omar" });
        lg.arm(unit, [0, 1], "omar");
    }
    g.stolen = (u) => !!lg.item(u)?.theft;
    g.onOut = (u) => { lg.disarm(u, "omar"); };
    g.onAlarm = (a) => { s.raise(a); };
    at(3600);
    lg.theft("van1", true, "omar");
    assert.equal(g.letOut("van1", "gina", DEE, { by: "omar", reason: "It is me" }).why, "never");
    lg.theft("van1", false, "omar");
    assert.ok(g.letOut("van1", "gina", DEE).ok);
    assert.equal(lg.item("van1").armed, null);
    assert.ok(g.unchecked("van3", "gina").ok);
    assert.ok(lg.item("van3").armed, "the watch stays on");
    assert.deepEqual(s.incidents.map((i) => [i.about, i.kind, i.level]), [["van3", "theft", "urgent"]]);
});
