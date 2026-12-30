import test from "node:test";
import assert from "node:assert/strict";
import { LiveGate, type GtAnswer } from "../src/gatelive.js";
import { LiveGatePlace } from "../src/gateplacelive.js";
import { LiveGateSetup } from "../src/gatesetlive.js";
import { LiveGateSpots } from "../src/gatespotslive.js";

const P1 = { free_s: 0, steps: [{ up_to_s: 3_600, price: 200 }], block_s: 3_600, block: 100, day_max: 1_500 }, P2 = { free_s: 900, steps: [{ up_to_s: 3_600, price: 300 }], block_s: 3_600, block: 200, day_max: 2_000 };
/** Monday 5 January 2026, 08:00 at a place on world time. */
const MON = Date.UTC(2026, 0, 5, 8) / 1000;
function place(): { g: LiveGate; s: LiveGateSetup; site: string; a: string; b: string; at: (t: number) => void } {
  let t = MON; const g = new LiveGate([{ id: "o", role: "owner" }, { id: "m", role: "manager" }, { id: "x", role: "guard" }], "key", () => t), s = new LiveGateSetup(g);
  const site = g.addSite({ name: "Car Park", kind: "parking", currency: "KES", spaces: 10, exit_s: 600, parking: P1 }, "o").id!, lane = (dir: "in" | "out"): string => g.addLane({ site, name: dir, dir, types: ["plate", "qr", "manual"] }, "o").id!; return { g, s, site, a: lane("in"), b: lane("out"), at: (x) => { t = x; } };
}
const sees = (g: LiveGate, lane: string, plate: string): GtAnswer => g.arrive(lane, { plate }) as GtAnswer;
test("a new price is tried first, starts on its day, and who is inside keeps the old one", () => {
  const { g, s, site, a, b, at } = place(); assert.equal(s.tryPrice(P2, 10), 0); assert.equal(s.tryPrice(P2, 60), 300); assert.equal(s.tryPrice(P2, 150), 700);   // one hour 300, then two hours begun at 200 each
  assert.equal(s.tryPrice({ ...P2, steps: [] }, 60), null); assert.equal(s.price(site, P2, null, "x").why, "not_allowed"); assert.equal(s.price(site, P2, MON - 1, "o").why, "times");
  assert.ok(s.price(site, P2, MON + 3_600, "o").ok); sees(g, a, "LK 1 A"); g.through(g.open(a, "x").id!, 1); at(MON + 7_200); assert.equal(sees(g, b, "LK 1 A").price, 300);   // came at the old price: 200 and one more hour 100
  g.turnBack(b, "x"); sees(g, a, "LK 2 B"); g.through(g.open(a, "x").id!, 1); at(MON + 10_800); assert.equal(sees(g, b, "LK 2 B").price, 300); assert.equal(s.unprice(site, MON + 3_600, "o").why, "already"); assert.ok(s.price(site, P1, MON + 90_000, "o").ok); assert.ok(s.unprice(site, MON + 90_000, "o").ok);
});
test("a price for the weekend and one for an event", () => {
  const { g, s, site } = place(); assert.equal(s.special(site, { name: "Weekend", days: [], from: null, until: null, parking: P2 }, "o").why, "times"); assert.ok(s.special(site, { name: "Weekend", days: [5, 6], from: null, until: null, parking: P2 }, "o").ok);
  assert.equal(g.parkingAt(site, MON), P1); assert.equal(g.parkingAt(site, MON + 5 * 86_400), P2); const e = s.special(site, { name: "Match", days: [], from: MON + 86_400, until: MON + 90_000, parking: P2 }, "o").id!; assert.equal(g.parkingAt(site, MON + 86_500), P2); s.unspecial(site, e, "o"); assert.equal(g.parkingAt(site, MON + 86_500), P1);
});
test("a lane kept open lets everybody through, is written down, and ends by itself", () => {
  const { g, s, a, b, site, at } = place(); assert.equal(s.hold(b, { hours: 4, note: "" }, "o").why, "reason_missing"); assert.equal(s.hold(b, { hours: 5, note: "Wedding" }, "o").why, "times"); assert.ok(s.hold(b, { hours: 4, note: "Wedding" }, "o").ok); assert.equal(g.sign(b), "go");
  const r = sees(g, b, "LK 5 E"); assert.equal(r.answer, "open"); assert.equal(r.how, "held"); assert.equal(r.due, 0); at(MON + 4 * 3_600); assert.equal(g.held(b), false); assert.equal(s.holding(site).length, 0);
  const w = s.hold(a, { weekly: { days: [0], from_min: 420, to_min: 540 }, note: "School run" }, "o").id!; at(MON + 7 * 86_400); assert.ok(g.held(a)); at(MON + 8 * 86_400); assert.equal(g.held(a), false); assert.equal(s.holding(site).length, 1); assert.ok(s.letGo(w, "m").ok);
});
test("lanes: another name, and never the last way out", () => { const { s, a, b } = place(); assert.equal(s.dropLane(b, "o").why, "last_way_out"); assert.ok(s.lane(a, { name: "North", types: ["qr", "manual"] }, "o").ok); assert.equal(s.lane(a, { types: [] }, "o").why, "types"); assert.ok(s.dropLane(a, "o").ok); });
test("people with their vehicles, a lost tag, and a group whose hours count at the lane", () => {
  const { g, s, site, a, at } = place(), id = s.person({ site, name: "Ama Mensah", kind: "allowed", plate: "LK 204 A" }, "m").id!; assert.equal(g.account(id)!.marks![g.codeOf("LK 204 A")!], "4A"); assert.ok(!JSON.stringify(g.accounts).includes("204"));
  assert.equal(s.vehicle(id, "plates", "LK 204 A", "m").why, "already_there"); assert.ok(s.vehicle(id, "tags", "TAG-0099", "m").ok); assert.ok(s.gone(id, "tags", 0, "m").ok); assert.equal(g.account(id)!.tags.length, 0); assert.equal(s.find(site, "ama").length, 1); assert.equal(s.find(site, "lk204a").length, 1); assert.equal(s.find(site, "Kofi").length, 0);
  const gr = s.setGroup({ name: "Cleaners", hours: [{ days: [0, 1, 2, 3, 4], from_min: 360, to_min: 600 }], lanes: null }, "o").id!; assert.ok(s.change(id, { group: gr }, "o").ok); assert.equal(sees(g, a, "LK 204 A").how, "account"); g.turnBack(a, "x"); at(MON + 4 * 3_600); assert.equal(sees(g, a, "LK 204 A").why, "outside_hours"); g.turnBack(a, "x");
  assert.equal(s.dropGroup(gr, "o").why, "in_use"); assert.ok(s.leave(id, "o").ok); assert.ok(s.dropGroup(gr, "o").ok); assert.equal(s.find(site, "").length, 0);
});
test("many at once: every row is checked, and only the good ones are added", () => {
  const { g, s, site } = place(); s.setGroup({ name: "Staff", hours: null, lanes: null }, "o"); const r = s.read([["Name", "Plate", "Tag", "Group"], ["Ama", "LK 1 A", "", "staff"], ["", "LK 2 B", "", ""], ["Kofi", "LK 1 A", "", ""], ["Efua", "LK 3 C", "", "Nobody"], ["Yaw", "", "T-77", ""]], site);
  assert.deepEqual(r.map((x) => x.problem), [null, "name", "twice", "group", null]); assert.equal(s.join(site, "x").why, "not_allowed"); assert.equal(s.join(site, "o").added, 2); assert.equal(g.accounts.length, 2); assert.equal(s.join(site, "o").added, 0); assert.ok(!JSON.stringify(s.report![0]).includes("LK"));
});
test("the site: spaces, hours and shorter passes; who is told", () => {
  const { g, s, site, a } = place(); assert.ok(s.site(site, { spaces: 0, say: "Welcome" }, "o").ok); assert.equal(g.sign(a), "full"); assert.ok(s.site(site, { spaces: null, hours: [{ days: [1], from_min: 0, to_min: 1_440 }] }, "o").ok); assert.equal(sees(g, a, "LK 9 Z").why, "closed_now"); assert.equal(s.site(site, { hours: [{ days: [], from_min: 0, to_min: 60 }] }, "o").why, "times");
  assert.equal(s.passDays(site, "visitor", 8, "o").why, "not_whole"); assert.ok(s.passDays(site, "visitor", 2, "o").ok); assert.equal(g.invite({ kind: "visitor", site, name: "Ama", from: MON, until: MON + 3 * 86_400 }, "o").why, "too_long"); assert.equal(s.setTold([], "o").why, "last_one"); assert.ok(s.setTold(["x", "m"], "o").ok);
});
test("permits, companies and rows of spaces are changed without hurting who is there", () => {
  const { g, s, site, a } = place(), h = new LiveGatePlace(g), b = new LiveGateSpots(g); void s;
  const ar = h.addArea({ site, name: "Residents", permits: 1, days: 30, price: 500 }, "o").id!, p = h.ask(ar, "ama", "LK 1 A").id!, q = h.ask(ar, "kofi", "LK 2 B").id!; assert.equal(h.setArea(ar, { permits: 1, days: 30, price: 700 }, "x").why, "not_allowed"); assert.ok(h.setArea(ar, { permits: 1, days: 30, price: 700 }, "o").ok);
  assert.equal(h.take(p, 700, "o").why, "amount"); assert.ok(h.take(p, 500, "o").ok); assert.ok(h.setArea(ar, { permits: 2, days: 30, price: 700 }, "o").ok); assert.equal(h.permits.find((x) => x.id === q)!.state, "offered"); assert.equal(h.due(h.permits.find((x) => x.id === q)!), 700);   // offered at the old 500, the second at the new 700
  const f = h.addTenant({ site, name: "Tailors", people: ["yaw.t"], vehicles: 1, visitors_day: 1 }, "o").id!; assert.ok(h.tenantVehicle("Van", "LK 7 T", "yaw.t").ok); assert.equal(h.tenantVehicle("Bus", "LK 8 T", "yaw.t").why, "tenant_full"); assert.ok(h.setTenant(f, { vehicles: 2, visitors_day: 1 }, "m").ok); assert.ok(h.tenantVehicle("Bus", "LK 8 T", "yaw.t").ok);
  const v = h.tenantVisitor("Efua", MON + 3_600, MON + 7_200, "yaw.t").id!; assert.equal(sees(g, a, "LK 7 T").how, "account"); g.turnBack(a, "x"); assert.ok(h.endTenant(f, "o").ok); assert.notEqual(sees(g, a, "LK 7 T").how, "account"); assert.ok(g.passes.find((x) => x.id === v)!.cancelled); assert.equal(h.tenants.length, 0);
  assert.ok(b.addRow({ site, level: "1", row: "A", first: 1, count: 2, kind: "wide", walk_m: 0 }, "o").ok); assert.deepEqual(b.rows(site), [{ level: "1", row: "A", kind: "wide", first: 1, last: 2, count: 2 }]); assert.ok(b.allowWide("LK 317 B", "o").ok); assert.equal(b.wides()[0]!.mark, "7B"); assert.ok(!JSON.stringify(b.wides()).includes("317"));
  assert.ok(b.book({ site, kind: "wide", from: MON + 3_600, until: MON + 7_200, plate: "LK 317 B", who: "ama" }).ok); const r = { site, level: "1", row: "A", kind: "wide" as const }; assert.equal(b.dropRow(r, "o").why, "booked"); b.bookings[0]!.state = "cancelled"; b.seen(b.spots[0]!.id, true, MON, "LK 317 B"); assert.equal(b.dropRow(r, "o").why, "somebody"); b.seen(b.spots[0]!.id, false, MON); assert.ok(b.dropRow(r, "o").ok); assert.equal(b.spots.length, 0); assert.ok(b.notWide(b.wides()[0]!.code, "o").ok); assert.equal(b.wides().length, 0);
});
