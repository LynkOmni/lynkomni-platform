import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveGuard } from "../src/guardlive.js";
import { LiveGuardVisit } from "../src/guardvisit.js";

const T = Date.parse("2026-11-02T06:00:00Z") / 1000;
const make = () => { const c = { t: T }, g = new LiveGuard([{ id: "owe", role: "owner" }, { id: "dan", role: "driver" }], () => c.t); for (const u of ["Van 1", "Van 2"]) g.protect({ unit: u, kind: "vehicle", by: "owe" }); const V = new LiveGuardVisit(g, (k) => (k === "fuel" ? [{ name: "Far", at: [900_000, 0] }, { name: "Two", at: [20_000, 0] }, { name: "One", at: [10_000, 0] }] : []), () => [{ ref: "R-9", what: "Brake pipe", source: "Maker", unit: "Van 2", day: "2026-10-01", fixed: null }]); return { c, V }; };

test("a recall needs its number and source, stands once for each thing, and is put right only on a day that was", () => {
  const { V } = make(); assert.equal(V.addRecall("dan", { ref: "R-1", what: "x", source: "y", units: ["Van 1"] }).why, "not_allowed"); assert.equal(V.addRecall("owe", { ref: "R-1", what: "Airbag", source: "", units: ["Van 1"] }).why, "source"); assert.ok(V.addRecall("owe", { ref: "R-1", what: "Airbag", source: "Maker's letter", units: ["Van 1"] }).ok);
  assert.equal(V.addRecall("owe", { ref: "r-9", what: "Brake pipe", source: "Letter", units: ["Van 2"] }).why, "recall_there", "LynkMotion knows it already"); assert.equal(V.fixRecall("owe", "R-9", "Van 2", "Garage", "2026-11-01").why, "state", "put right in LynkMotion"); assert.equal(V.fixRecall("owe", "R-1", "Van 1", "Garage", "2026-11-03").why, "visit_day"); assert.ok(V.fixRecall("owe", "R-1", "Van 1", "Garage", "2026-11-01").ok); assert.deepEqual(V.recalls().map((r) => [r.ref, r.outside, !!r.fixed]), [["R-9", true, false], ["R-1", false, true]]);
});
test("a visit is certain only on the garage's answer, and its other time needs the owner's yes", () => {
  const { V } = make(), d = { unit: "Van 1", garage: "City Garage", what: "Service", day: "2026-11-05", min: 540 }; assert.equal(V.ask("owe", { ...d, day: "2026-11-02", min: 300 }).why, "visit_day", "already past"); assert.equal(V.ask("owe", { ...d, day: "2026-02-30" }).why, "visit_day"); const id = V.ask("owe", d).id!; assert.equal(V.visits[0]!.state, "asked"); assert.equal(V.ask("owe", d).why, "visit_twice"); assert.equal(V.agree("owe", id).why, "state");
  assert.ok(V.answer(id, { day: "2026-11-06", min: 600 }).ok); assert.equal(V.visits[0]!.state, "other"); assert.equal(V.answer(id, { ok: true }).why, "state"); assert.equal(V.agree("dan", id).why, "not_allowed"); assert.ok(V.agree("owe", id).ok); assert.equal(V.visits[0]!.state, "confirmed"); assert.ok(V.callOff("owe", id).ok); assert.equal(V.callOff("owe", id).why, "state");
});
test("places nearby are the nearest first, never past the limit, and only for the owner's side", () => {
  const { V } = make(); assert.deepEqual(V.around("owe", "fuel", [0, 0])!.map((p) => p.name), ["One", "Two"]); assert.equal(V.around("dan", "fuel", [0, 0]), null); assert.deepEqual(V.around("owe", "hospital", [0, 0]), []);
});
