/** What another tool asks of the services on a business's own devices (ts/src/deviceasks.ts). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveDeviceAsks } from "../src/deviceasks.js";
import { LiveGate } from "../src/gatelive.js";
import { LiveProperty } from "../src/propertylive.js";
import { LiveUpkeep } from "../src/propertycare.js";
import { LiveTrace } from "../src/tracelive.js";

const T = 1_800_000_000, H = 3600, now = (): number => T;
function world(by = "own") {
  const gate = new LiveGate([{ id: "own", role: "manager" }], "k", now), site = gate.addSite({ name: "Yard", kind: "private", currency: "USD" }, "own").id!, trace = new LiveTrace([{ id: "own", role: "owner" }], now);
  const h = new LiveProperty([{ id: "own", name: "Olga", role: "owner" }], () => "2026-02-10"), place = h.addPlace("own", { name: "River House", kind: "building", currency: "USD", country: "US", owners: [{ owner: "ann", bp: 10000 }], from: "2026-01-01", fee_bp: 0, keep: 0, cost_limit: 0 }).id!, upkeep = new LiveUpkeep(h, now);
  return { gate, site, trace, place, upkeep, asks: new LiveDeviceAsks({ gate, trace, upkeep }, by) };
}
const leg = (leave: number, arrive: number, a = "Shop", b = "Clinic") => ({ mode: "road", carrier: "Our own", leaves_from: a, goes_to: b, leave: T + leave * H, arrive: T + arrive * H, cost_minor: 0, currency: "USD" });

test("each service makes what was asked, once, by its own rules", () => {
  const w = world(), pass = { id: "ask-1", scope: "gate:passes.write", body: { kind: "delivery", site: w.site, label: "Order 1", starts: T, until: T + H, entries: null } };
  const a = w.asks.answer(pass); assert.equal(a.made, w.gate.passes[0]!.id); assert.equal(w.gate.passes[0]!.entries, 1); assert.deepEqual(w.asks.answer(pass), a); assert.equal(w.gate.passes.length, 1);
  const s = w.asks.answer({ id: "ask-2", scope: "trace:shipments.write", body: { ref: "O-1", weights_g: [5, 6], legs: [leg(0, 1), leg(2, 3, "Clinic", "Home")] } }); assert.equal(s.made, w.trace.shipments[0]!.id); assert.equal(w.trace.shipments[0]!.legs[1]!.to, "Home");
  const r = w.asks.answer({ id: "ask-3", scope: "property:repairs.write", body: { place: w.place, kind: "gas", what: "Smell of gas" } }); assert.equal(r.made, w.upkeep.jobs[0]!.id); assert.equal(w.upkeep.jobs[0]!.haste, "urgent", "danger is urgent, whoever says it");
});
test("a refusal carries the service's own reason, and nothing is made", () => {
  const w = world(), ask = (scope: string, body: Record<string, unknown>, id = scope) => w.asks.answer({ id, scope, body }).why;
  assert.equal(ask("gate:passes.write", { kind: "taxi", site: w.site, label: "x", starts: T, until: T + 3 * 86400 }), "too_long"); assert.equal(ask("gate:passes.write", { kind: "staff", site: "none", label: "x", starts: T, until: T + H }, "b"), "no_site");
  assert.equal(ask("trace:shipments.write", { ref: "O", weights_g: [5], legs: [leg(0, 1), leg(2, 3)] }), "legs_apart"); assert.equal(ask("property:repairs.write", { place: "none", kind: "other", what: "x" }), "place"); assert.equal(ask("gate:open", {}), "not_known");
  assert.equal(new LiveDeviceAsks({}, "own").answer({ id: "z", scope: "gate:passes.write", body: {} }).why, "not_on_this_device"); assert.equal(world("stranger").asks.answer({ id: "y", scope: "trace:shipments.write", body: { ref: "O", weights_g: [5], legs: [leg(0, 1)] } }).why, "not_allowed");
  assert.equal(w.gate.passes.length + w.trace.shipments.length + w.upkeep.jobs.length, 0);
});
