import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveSafetyCall } from "../src/safetycall.js";
import type { ScRing } from "../src/safetycall.js";
import { LiveSentry } from "../src/sentrylive.js";

const T = Date.parse("2026-11-02T06:00:00Z") / 1000;
const make = (many = 3) => { const c = { t: T }, X = new LiveSentry([{ id: "m1", role: "manager" }, { id: "d1", role: "driver" }], () => c.t), rung: ScRing[] = [], off: string[] = [], C = new LiveSafetyCall(X, (p) => (p.length ? (p[0] === "Depot 1" ? ["a"] : []) : Array.from({ length: many }, (_, i) => `p${i}`)), () => ["a", "b"], (r) => { rung.push(r); return r.person !== "p2"; }, (id) => { off.push(id); }); return { c, C, rung, off }; };

test("only who presses 1 is in the call, the page counts and never names, and it ends when the last one hangs up", () => {
  const { C, rung, off } = make(); assert.equal(C.start("d1", { about: "Power", for: "all" }).why, "not_allowed"); assert.equal(C.start("m1", { about: " ", for: "all" }).why, "call_about"); assert.equal(C.start("m1", { about: "Power", for: "places", places: ["Depot 9"] }).why, "nobody"); const id = C.start("m1", { about: "Power", for: "all" }).id!;
  assert.deepEqual(C.count(id), { in: 0, rings: 2, out: 1 }, "the third phone could not be rung"); assert.equal(C.start("m1", { about: "Other", for: "duty" }).why, "call_open"); C.back(id, rung[0]!.leg, "pressed_1"); C.back(id, rung[0]!.leg, "pressed_1"); C.back(id, rung[1]!.leg, "no_answer"); C.back(id, rung[1]!.leg, "pressed_1"); assert.deepEqual(C.count(id), { in: 1, rings: 0, out: 2 }, "an answer after it stopped ringing counts for nothing");
  assert.ok(!JSON.stringify(C.calls).includes("p0"), "no name is kept with a call"); C.back(id, rung[0]!.leg, "hung_up"); assert.equal(C.open(), undefined); assert.deepEqual(off, [id]); assert.equal(C.count(id), null, "whose phone it was is gone"); assert.deepEqual([C.calls[0]!.joined, C.calls[0]!.asked], [1, 3]);
});
test("the others are rung again after a minute, three rounds at most, and those in the call are left alone", () => {
  const { c, C, rung } = make(), id = C.start("m1", { about: "Power", for: "duty" }).id!; C.back(id, rung[0]!.leg, "pressed_1"); assert.equal(C.again("m1", id).why, "call_wait"); c.t += 60; C.tick(); assert.deepEqual(C.count(id), { in: 1, rings: 0, out: 1 }); assert.ok(C.again("m1", id).ok); assert.deepEqual(rung.map((r) => r.person), ["a", "b", "b"]); c.t += 60; assert.ok(C.again("m1", id).ok); c.t += 60; assert.equal(C.again("m1", id).why, "often");
});
test("a call never passes its last hour, holds 200 at most, and only the numbers stay after 30 days", () => {
  const { c, C } = make(); assert.equal(make(201).C.start("m1", { about: "Power", for: "all" }).why, "call_many"); const id = C.start("m1", { about: "Power", for: "all" }).id!; c.t += 4 * 3600; C.tick(); assert.equal(C.calls[0]!.ended, c.t); assert.equal(C.end("m1", id).why, "not_open"); c.t += 30 * 86_400; C.tick(); assert.deepEqual([C.calls[0]!.about, C.calls[0]!.asked], ["", 3]);
});
