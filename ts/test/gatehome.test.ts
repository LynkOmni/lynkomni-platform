import test from "node:test";
import assert from "node:assert/strict";
import { LiveGate, type GtAnswer } from "../src/gatelive.js";
import { LiveGateHome } from "../src/gatehomelive.js";
import { LiveMyGates } from "../src/gatemine.js";
import { LiveGatePlace } from "../src/gateplacelive.js";
import { LiveGateSpots } from "../src/gatespotslive.js";

const MON = Date.UTC(2026, 0, 5, 8) / 1000, H = 3_600, D = 24 * H;   // Monday 5 January 2026, 08:00
function place() {
  let t = MON; const g = new LiveGate([{ id: "o", role: "owner" }, { id: "x", role: "guard" }, { id: "me", role: "resident" }], "key", () => t), pl = new LiveGatePlace(g), b = new LiveGateSpots(g), site = g.addSite({ name: "Palm Court", kind: "private", currency: "KES" }, "o").id!, a = g.addLane({ site, name: "1", dir: "in", types: ["plate", "qr"] }, "o").id!, acc = g.addAccount({ name: "Me", kind: "allowed", site, plates: ["LK 1 A"] }, "o").id!, h = new LiveGateHome(new LiveMyGates(g, pl, "me", [acc]), b);
  return { g, pl, b, site, a, acc, h, at: (n: number) => { t = n; }, sees: (x: object) => g.arrive(a, x) as GtAnswer };
}
test("a visitor on any day and hours, a delivery, and one with a plate", () => {
  const { g, h, site, a, at, sees } = place(), day = h.dayStart(3), v = { name: "Esi", day, from_min: 600, to_min: 720 }; assert.equal(day, MON - 8 * H + 3 * D);
  const r = h.visit(site, { kind: "visitor", ...v }); assert.ok(r.ok); assert.equal(sees({ qr: r.qr }).why, "pass_early"); g.turnBack(a, "x"); at(day + 10 * H); assert.equal(sees({ qr: r.qr }).how, "pass"); g.through(g.open(a).id!, 1); assert.equal(sees({ qr: r.qr }).answer === "open", false); g.turnBack(a, "x");
  assert.equal(h.visit(site, { kind: "visitor", ...v, to_min: 600 }).why, "times"); assert.equal(h.visit(site, { kind: "visitor", ...v, day: h.dayStart(-1) }).why, "times"); assert.equal(h.visit(site, { kind: "delivery", ...v, name: " " }).why, "name_missing");
  assert.ok(h.visit(site, { kind: "delivery", name: "Courier", day, from_min: 600, to_min: 660, plate: "LK 7 V" }).ok); assert.equal(sees({ plate: "LK 7 V" }).how, "pass"); assert.deepEqual(h.news().map((x) => x.name), ["Esi"]); h.read(); assert.equal(h.news().length, 0);
});
test("every week in its hours, and a key for family that ends", () => {
  const { g, h, site, a, at, sees } = place(), w = h.visit(site, { kind: "weekly", name: "Kofi", day: 0, from_min: 540, to_min: 660, days: [2], weeks: 4 }); assert.ok(w.ok); assert.equal(sees({ qr: w.qr }).why, "outside_hours"); g.turnBack(a, "x");
  for (const n of [2, 9]) { at(MON + n * D + 1.5 * H); assert.equal(sees({ qr: w.qr }).answer, "open"); g.turnBack(a, "x"); } at(MON + 28 * D + 1); assert.equal(sees({ qr: w.qr }).why, "pass_ended"); g.turnBack(a, "x");
  assert.equal(h.visit(site, { kind: "weekly", name: "Kofi", day: 0, from_min: 540, to_min: 660, days: [], weeks: 4 }).why, "times"); at(MON);
  const k = h.visit(site, { kind: "family", name: "Ama", day: 0, from_min: 0, to_min: 0, long: 30 }); assert.ok(k.ok); assert.equal(h.keys().length, 1); for (let i = 0; i < 4; i++) assert.ok(h.visit(site, { kind: "family", name: `K${i}`, day: 0, from_min: 0, to_min: 0, long: 1 }).ok); assert.equal(h.visit(site, { kind: "family", name: "K9", day: 0, from_min: 0, to_min: 0, long: 1 }).why, "too_many"); at(MON + 30 * D); assert.equal(h.keys().length, 0);
});
test("somebody at the gate: only a yes in time opens", () => {
  const { h, g, site, at } = place(); assert.equal(h.ask(site, "Yaw", "me").why, "not_allowed"); const a = h.ask(site, "Yaw", "x").id!, b = h.ask(site, "Efua", "x").id!, c = h.ask(site, "Kojo", "x").id!; assert.equal(h.waiting().length, 3); const r = h.answer(a, true); assert.ok(r.ok); assert.equal(g.passes.at(-1)!.until, MON + 16 * H); assert.ok(h.answer(b, false).ok); assert.equal(g.passes.length, 1);
  at(MON + 180); assert.equal(h.waiting().length, 0); assert.equal(h.answer(c, true).why, "too_late"); assert.equal(h.desk.asks[2]!.state, "no_answer"); h.note(" House 12 "); assert.equal(h.notes["me"], "House 12"); h.note(""); assert.equal(h.notes["me"], undefined);
});
test("my own vehicles, and a hired one that ends by itself", () => {
  const { g, h, acc, site, a, at, sees } = place(); assert.equal(h.room(acc), 1); assert.equal(h.car(acc, "LK 1 A", null).why, "already_there"); assert.ok(h.car(acc, "LK 2 B", 3).ok); assert.equal(h.car(acc, "LK 3 C", null).why, "no_room"); assert.equal(h.car("ga999", "LK 3 C", null).why, "not_yours"); assert.equal(sees({ plate: "LK 2 B" }).how, "account"); g.turnBack(a, "x");
  at(MON + 3 * D); assert.notEqual(sees({ plate: "LK 2 B" }).how, "account"); g.turnBack(a, "x"); assert.equal(h.cars(acc).length, 1); g.site(site)!.own_cars = 0; assert.equal(h.car(acc, "LK 3 C", null).why, "no_room"); g.site(site)!.own_cars = 4; assert.ok(h.car(acc, "LK 3 C", null).ok); assert.ok(h.carGone(acc, 1).ok); assert.equal(h.cars(acc).length, 1); assert.ok(!JSON.stringify(g.accounts).includes("LK"));
});
test("a permit kept for another time, and a space kept ahead", () => {
  const { pl, b, h, site, at } = place(), ar = pl.addArea({ site, name: "A", permits: 1, days: 30, price: 500 }, "o").id!, p = pl.ask(ar, "me", "LK 5 E").id!; pl.take(p, 500, "o"); assert.equal(pl.renew(p, 500).why, "not_yet"); at(MON + 24 * D); assert.equal(pl.renew(p, 400).why, "amount"); assert.ok(pl.renew(p, 500).ok); assert.equal(pl.permits[0]!.until, MON + 60 * D);
  b.addRow({ site, level: "1", row: "A", first: 1, count: 1, kind: "any", walk_m: 0 }, "o"); const d = h.dayStart(1); assert.ok(h.keep(site, "any", d, 540, 2, "LK 1 A").ok); assert.equal(h.keep(site, "any", d, 600, 2, "LK 9 Z").why, "full"); assert.equal(h.keep(site, "any", d, 540, 3, "LK 9 Z").why, "times"); assert.equal(h.kept().length, 1); assert.ok(b.cancel(h.kept()[0]!.id, "me").ok); assert.equal(h.kept().length, 0);
});
