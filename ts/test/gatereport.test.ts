import test from "node:test";
import assert from "node:assert/strict";
import { LiveGate } from "../src/gatelive.js";
import { LiveGateReports } from "../src/gatereportlive.js";
import { LiveGateAsks } from "../src/gatehomelive.js";

const MON = Date.UTC(2026, 0, 5) / 1000, H = 3_600, D = 86_400;
/** A car park: free 15 minutes, 200 for the first hour, 100 for each hour after, most 1,500 a day. */
function place() {
  let t = MON; const g = new LiveGate([{ id: "o", role: "owner" }, { id: "m", role: "manager" }, { id: "x", role: "guard" }], "key", () => t), site = g.addSite({ name: "City", kind: "parking", currency: "KES", spaces: 30, exit_s: 900, parking: { free_s: 900, steps: [{ up_to_s: H, price: 200 }], block_s: H, block: 100, day_max: 1500 } }, "o").id!;
  const lane = (name: string, dir: "in" | "out"): string => g.addLane({ site, name, dir, types: ["plate", "qr", "manual"] }, "o").id!, IN = lane("1", "in"), OUT = lane("2", "out"); g.addAccount({ name: "Zoé Staff", kind: "allowed", site, plates: ["LK 1 A"] }, "o"); t = MON + 7 * H; g.openDrawer(site, "x", 0);
  const come = (plate: string, h: number): void => { t = MON + Math.round(h * H); g.arrive(IN, { plate }); g.through(g.open(IN, "x").id!, 1); }, go = (plate: string, h: number): void => { t = MON + Math.round(h * H); const a = g.arrive(OUT, { plate }); if ("due" in a && a.due) g.payHere(OUT, "cash", "x", a.due); g.through(g.open(OUT, "x").id!, 1); };
  return { g, site, IN, OUT, come, go, r: new LiveGateReports(g), at: (n: number) => { t = n; } };
}
test("passages: found by a part of a name, a whole plate, a lane or a way; every look is written down", () => {
  const { g, site, IN, come, go, r, at } = place(); come("LK 1 A", 8); come("LK 9 B", 9); go("LK 9 B", 10); at(MON + D); const q = (more: object, by = "m") => r.passages({ site, from: MON, until: MON + D, ...more }, by);
  assert.equal(q({}, "x").why, "not_allowed"); assert.equal(q({}).all, 3); assert.equal(q({ text: "zoe" }).all, 1); assert.equal(q({ text: "lk9b" }).all, 2); assert.equal(q({ text: "9B" }).all, 0); assert.equal(q({ lane: IN }).all, 2); assert.equal(q({ how: "account" }).all, 1); assert.equal(q({}).rows![0]!.p.dir, "out"); assert.equal(r.looked.length, 7); assert.ok(!JSON.stringify(r.looked).includes("zoe")); assert.equal(r.passages({ site, from: MON, until: MON + 100 * D }, "m").why, "times");
  const v = g.invite({ kind: "visitor", site, name: "Yaw", from: MON + D, until: MON + D + 2 * H }, "o"); g.arrive(IN, { qr: v.qr! }); g.through(g.open(IN).id!, 1); assert.equal(r.passages({ site, from: MON + D, until: MON + 2 * D, text: "yaw" }, "m").all, 1); at(MON + 40 * D); assert.equal(r.passages({ site, from: MON + D, until: MON + 2 * D }, "m").rows![0]!.who, "");
});
test("money: by day, lane and way, each adding up to the same", () => {
  const { site, OUT, come, go, r, at } = place(); come("LK 9 B", 9); go("LK 9 B", 10); come("LK 8 C", 10); go("LK 8 C", 12.5); come("LK 7 D", 24 + 9); go("LK 7 D", 24 + 9.5); at(MON + 3 * D); const m = r.money(site, MON, MON + 3 * D, "o").money!;
  // 1 h: 200. 2.5 h: 200 + two started hours 200 = 400. Half an hour: 200.
  assert.deepEqual(m.days.map((d) => [d.openings, d.charged, d.paid]), [[4, 600, 600], [2, 200, 200], [0, 0, 0]]); assert.equal(m.paid, 800); assert.deepEqual(m.ways, [{ way: "cash", n: 3, paid: 800 }]); assert.deepEqual(m.lanes.find((l) => l.lane === OUT), { lane: OUT, openings: 3, charged: 800, paid: 800 }); assert.equal(m.apart, 0); assert.equal(r.money(site, MON, MON + D, "x").why, "not_allowed");
});
test("how full: worked by hand, counts only", () => {
  const { site, come, go, r, at } = place(); come("LK 9 B", 9); come("LK 8 C", 9.5); go("LK 9 B", 10); go("LK 8 C", 12); at(MON + D); const f = r.full(site, MON, MON + D, "m").full!;
  // 9 to 10: one car all the hour, a second for half of it: 1.5. 10 to 12: one car.
  assert.deepEqual([f.hours[8], f.hours[9], f.hours[10], f.hours[12]], [{ hour: 8, tenths: 0, most: 0 }, { hour: 9, tenths: 15, most: 2 }, { hour: 10, tenths: 10, most: 1 }, { hour: 12, tenths: 0, most: 0 }]); assert.deepEqual(f.days, [{ day: MON, came: 2, most: 2 }]); assert.deepEqual(f.stays, [0, 0, 1, 1, 0, 0]); assert.equal(f.middle_s, H); assert.equal(f.most, 2);
});
test("every week: only when switched on, once, and it never changes", () => {
  const { site, come, go, r, at } = place(); come("LK 9 B", 9); go("LK 9 B", 10); at(MON + 7 * D); assert.equal(r.tick().length, 0); assert.equal(r.setWeekly(site, true, ["x"], "m").why, "somebody"); assert.equal(r.setWeekly(site, true, ["o"], "x").why, "not_allowed"); at(MON + 5 * D); r.setWeekly(site, true, ["o"], "m"); assert.equal(r.tick().length, 0); at(MON + 7 * D); const w = r.tick(); assert.equal(w.length, 1); assert.equal(w[0]!.from, MON); assert.equal(w[0]!.money.paid, 200); assert.equal(r.tick().length, 0); assert.equal(r.read(site, "x").length, 0); assert.equal(r.read(site, "o").length, 1);
});
test("telling everybody: only a manager, and it goes by itself", () => { const { g, site, at } = place(), k = new LiveGateAsks(g); at(MON); assert.equal(k.tell(site, "Water off", 1, "x").why, "not_allowed"); assert.equal(k.tell(site, " ", 1, "m").why, "text_missing"); assert.equal(k.tell(site, "Water off", 2, "m").why, "times"); k.tell(site, "Water off", 1, "m"); assert.equal(k.toldNow(site).length, 1); at(MON + D); assert.equal(k.toldNow(site).length, 0); });
