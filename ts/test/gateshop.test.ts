import test from "node:test";
import assert from "node:assert/strict";
import { LiveGate } from "../src/gatelive.js";
import { LiveGateShops } from "../src/gateshoplive.js";
import { LiveFreeFlow } from "../src/gateflowlive.js";

const T0 = Date.UTC(2026, 0, 5, 8) / 1000, H = 3_600, D = 86_400;
function park() {
  let t = T0; const g = new LiveGate([{ id: "m", role: "manager" }, { id: "x", role: "guard" }], "key", () => t), site = g.addSite({ name: "City", kind: "parking", currency: "KES", exit_s: 900, parking: { free_s: 900, steps: [{ up_to_s: H, price: 200 }], block_s: H, block: 100, day_max: 1_500 } }, "m").id!, lin = g.addLane({ site, name: "1", dir: "in", types: ["plate"] }, "m").id!, out = g.addLane({ site, name: "2", dir: "out", types: ["plate", "manual"] }, "m").id!, k = new LiveGateShops(g);
  const a = k.addShop({ site, name: "Kwame Tailors", people: ["kwame"] }, "m").id!, b = k.addShop({ site, name: "Esi Books", people: ["esi"] }, "m").id!, pack = k.addPack({ site, hours: 10, price: 1_500 }, "m").id!;
  return { g, k, site, a, b, pack, at: (n: number) => { t = n; }, come: (plate: string): string => { g.arrive(lin, { plate }); const r = g.open(lin); g.through(r.id!, 1); return r.ticket!; }, go: (plate: string): void => { g.arrive(out, { plate }); g.through(g.open(out, "x", "the driver paid").id!, 1); } };
}
test("a shop buys hours, and they are its own only when the provider says so", () => {
  const { k, g, a, pack, site } = park(); assert.equal(k.buy(pack, "cash", "kwame").why, "way"); assert.equal(k.buy(pack, "mobile_money", "somebody").why, "not_allowed"); const r = k.buy(pack, "mobile_money", "kwame"); assert.ok(r.ok); assert.equal(k.buy(pack, "mobile_money", "kwame").why, "already"); assert.equal(k.shop(a)!.left, 0);
  k.answered(r.id!, true); k.answered(r.id!, true); assert.equal(k.shop(a)!.left, 10 * H); assert.equal(k.income(site, T0, T0 + D), 1_500); assert.equal(k.closeShop(a, "m").why, "hours_left"); const f = k.buy(pack, "mobile_money", "kwame"); k.answered(f.id!, false); assert.equal(k.shop(a)!.left, 10 * H); assert.equal(g.pays.length, 2);
});
test("free hours by ticket or plate, once for each shop, and what was not used goes back", () => {
  const { k, g, a, b, pack, site, at, come, go } = park(); for (const w of ["kwame", "esi"]) k.answered(k.buy(pack, "mobile_money", w).id!, true); const s = come("LK 1 A");
  assert.equal(k.give("999", 2, "kwame").why, "ticket_unknown"); assert.equal(k.give(s.slice(2), 9, "kwame").why, "not_whole"); assert.ok(k.give(s.slice(2), 2, "kwame").ok); assert.equal(k.give("LK 1 A", 1, "kwame").why, "already"); assert.ok(k.give("lk1a", 3, "esi").ok); assert.equal(k.shop(a)!.left, 8 * H); assert.equal(k.shop(b)!.left, 7 * H);
  at(T0 + 4 * H); assert.equal(g.owed(s).due, 0); go("LK 1 A"); k.tick(); k.tick(); assert.equal(k.shop(b)!.left, 8 * H); assert.equal(k.shop(a)!.left, 8 * H);
  assert.deepEqual(k.use(site, T0, T0 + D).map((x) => [x.cars, x.hours]), [[1, 2], [1, 2]]); assert.equal(k.mine("kwame").length, 1); assert.equal(k.mine("x").length, 0); at(T0 + 40 * D); k.tick(); assert.equal(k.mine("kwame")[0]!.stay, "");
});
test("taken back before anything is paid; a stay inside the free minutes costs the shop nothing", () => {
  const { k, a, pack, at, come, go, g } = park(); k.answered(k.buy(pack, "mobile_money", "kwame").id!, true); const s = come("LK 1 A"), r = k.give("LK 1 A", 2, "kwame"); assert.equal(k.takeBack(r.id!, "esi").why, "not_allowed"); assert.ok(k.takeBack(r.id!, "kwame").ok); assert.equal(k.shop(a)!.left, 10 * H); assert.equal(k.takeBack(r.id!, "kwame").why, "ticket_used");
  assert.ok(k.give("LK 1 A", 2, "kwame").ok); at(T0 + 600); go("LK 1 A"); k.tick(); assert.equal(k.shop(a)!.left, 10 * H); assert.equal(g.stays.find((q) => q.id === s)!.paid, 0);
  g.online = false; assert.equal(k.give("LK 1 A", 1, "kwame").why, "needs_internet");
});
test("road bills in parts: whole coins, each on the provider's answer, a missed part makes the rest due again", () => {
  let t = T0; const f = new LiveFreeFlow([{ id: "a", at_m: 0 }, { id: "b", at_m: 10_000 }], { classes: { car: 0 }, per_km: { car: 25 } }, { single_m: 5_000, pay_days: 21, remind_days: 10, late_fee: 100, parts: 3 }, "k", [{ id: "m", role: "manager" }], () => t);
  const trip = (n: number, plate: string): void => { f.read({ id: `${n}a`, point: "a", t, plate, sure: 100 }); t += 600; f.read({ id: `${n}b`, point: "b", t, plate, sure: 100 }); t += 5 * H; f.billTrips(); }; trip(1, "LK 1 A"); trip(2, "LK 1 A"); trip(3, "LK 2 B"); assert.equal(f.bills.length, 3); assert.deepEqual(f.bills.map((b) => b.amount), [250, 250, 250]);
  const mine = f.of("LK 1 A").map((b) => b.id); assert.equal(mine.length, 2); assert.equal(f.inParts(mine, 4).why, "parts"); assert.equal(f.inParts([...mine, f.bills[2]!.id], 3).why, "not_yours"); const p = f.inParts(mine, 3).id!; assert.deepEqual(f.plans[0]!.parts.map((x) => x.amount), [168, 166, 166]); assert.equal(f.inParts(mine, 2).why, "already"); assert.equal(f.paid(mine[0]!, 250).why, "in_parts");
  assert.equal(f.partPaid(p, 1, 166).why, "not_open"); assert.equal(f.partPaid(p, 0, 100).why, "amount"); assert.ok(f.partPaid(p, 0, 168).ok); assert.ok(f.partPaid(p, 0, 168).ok); assert.equal(f.left(mine[0]!), 82); t += 15 * D; f.tick(); assert.equal(f.bills[0]!.state, "due");
  f.partPaid(p, 1, 166); assert.equal(f.bills[0]!.state, "paid"); assert.equal(f.left(mine[1]!), 166); t += 46 * D; f.tick(); assert.equal(f.plans[0]!.parts[2]!.told, true); assert.equal(f.plans[0]!.state, "open"); t += 7 * D; f.tick(); assert.equal(f.plans[0]!.state, "ended"); f.tick(); assert.equal(f.bills[1]!.fee, 0); assert.equal(f.bills[1]!.state, "due"); assert.ok(f.paid(mine[1]!, 166).ok); assert.equal(f.left(mine[1]!), 0);
});
