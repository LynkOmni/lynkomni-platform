import test from "node:test";
import assert from "node:assert/strict";
import { LiveGate } from "../src/gatelive.js";
import { LiveGateSetup } from "../src/gatesetlive.js";

const MON = Date.UTC(2026, 0, 5, 8) / 1000, D = 86_400;
function road() { let t = MON; const g = new LiveGate([{ id: "o", role: "owner" }, { id: "x", role: "guard" }], "key", () => t), s = new LiveGateSetup(g), site = s.addSite({ name: "Hill Gate", kind: "toll", currency: "KES", toll: { classes: { car: 300, truck_3: 900 } } }, "o").id!, lane = g.addLane({ site, name: "1", dir: "in", types: ["plate", "manual"] }, "o").id!; return { g, s, site, lane, at: (n: number) => { t = n; } }; }
const due = (r: object): number => ("due" in r ? (r as { due: number }).due : -1);
test("a new toll starts at its own time and a passage pays the price of its moment", () => {
  const { g, s, site, lane, at } = road(); assert.equal(s.toll(site, { classes: { car: 400 } }, null, "x").why, "not_allowed"); assert.ok(s.toll(site, { classes: { car: 400 } }, MON + D, "o").ok); assert.equal(due(g.arrive(lane, { plate: "LK 1 A" })), 300); g.turnBack(lane, "x");
  at(MON + D); assert.equal(due(g.arrive(lane, { plate: "LK 1 A" })), 400); g.turnBack(lane, "x"); assert.equal(s.untoll(site, MON + D, "o").why, "already"); assert.equal(s.toll(site, { classes: { car: 1 } }, MON, "o").why, "times");
});
test("busy times, weights and clean vehicles, worked by hand", () => {
  const { s } = road(), p = { classes: { car: 400, truck_3: 900 }, times: [{ days: [0], from_min: 420, to_min: 540, bp: 15_000 }], weight: [{ up_to_g: 12_000_000, price: 0 }, { up_to_g: null, price: 500 }], emission: { zero: 5_000, unknown: 10_000 } };
  assert.equal(s.tryToll(p, { cls: "car", t: MON, grams: 1_500_000 }), 600); assert.equal(s.tryToll(p, { cls: "car", t: MON + 2 * 3_600, grams: 1_500_000 }), 400); assert.equal(s.tryToll(p, { cls: "truck_3", t: MON + 2 * 3_600, grams: 24_000_000 }), 1_400); assert.equal(s.tryToll(p, { cls: "car", t: MON + 2 * 3_600, grams: 1_500_000, emission: "zero" }), 200); assert.equal(s.tryToll(p, { cls: "bus", t: MON }), null);
});
test("a price that does not fit is refused", () => {
  const { s, site } = road(), no = (p: object): string | undefined => s.toll(site, p as never, null, "o").why; assert.equal(no({ classes: {} }), "price_not_right"); assert.equal(no({ classes: { car: 1.5 } }), "price_not_right"); assert.equal(no({ classes: { boat: 1 } }), "price_not_right"); assert.equal(no({ classes: { car: 1 }, times: [{ days: [0], from_min: 0, to_min: 60, bp: 50_001 }] }), "price_factor"); assert.equal(no({ classes: { car: 1 }, weight: [{ up_to_g: null, price: 1 }, { up_to_g: 5, price: 2 }] }), "price_steps");
});
test("a zone charges once a day and keeps at least one time", () => {
  const { g, s } = road(); assert.equal(s.addSite({ name: "Centre", kind: "zone", currency: "KES", toll: { classes: { car: 200 } }, zone: [{ days: [], from_min: 0, to_min: 60 }] }, "o").why, "times"); const z = s.addSite({ name: "Centre", kind: "zone", currency: "KES", toll: { classes: { car: 200 } }, zone: [{ days: [0], from_min: 420, to_min: 600 }] }, "o").id!, l = g.addLane({ site: z, name: "1", dir: "in", types: ["plate", "manual"] }, "o").id!;
  assert.equal(due(g.arrive(l, { plate: "LK 1 A" })), 200); g.openDrawer(z, "x", 0); g.payHere(l, "cash", "x", 200); g.through(g.open(l, "x").id!, 1); assert.equal(due(g.arrive(l, { plate: "LK 1 A" })), 0); assert.equal(s.zone(z, [], "o").why, "last_one"); assert.ok(s.zone(z, [{ days: [1], from_min: 0, to_min: 60 }], "o").ok);
});
