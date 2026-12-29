/** One journey over several lines on the page itself (ts/src/lineways.ts): how it is found, booked only when every part is paid, and what happens when a part is late or does not run. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveLine } from "../src/linelive.js";
import type { LnRules } from "../src/linelive.js";
import { LineWays, lwFind } from "../src/lineways.js";

const T = 1796720400, M = 60, RULES: LnRules = { joined: true, cancel: "flexible", late_bp: 5000, moved_bp: 0, ages: {}, early: null, seasons: [], weekdays: {}, codes: {}, women: "choice", per_person: null, drive_max_min: 900, bags: { free: 1, free_kg: 20, price: {}, most_kg: {}, lost_most: 0 } };
function world() {
  let now = T, c = 0; const L = new LiveLine([{ id: "o", role: "owner" }], () => now, { code: () => `C${++c}`, digest: (x) => `#${x}` }), v = (n: number) => L.addVehicle({ name: "V", owner: "A", seats: Array.from({ length: n }, (_, i) => ({ no: `${i + 1}`, kind: "normal" as const, add: 0 })), lift: false, hold_kg: 9 }, "o").id!;
  const line = (company: string, stops: [string, number][], price: number, rules = RULES) => L.addRoute({ name: company, company, currency: "RWF", stops: stops.map(([name, min]) => ({ name, min, zone: "Africa/Kigali" })), rules, fares: [{ from: 0, upto: stops.map((_, i) => price * i) }], papers: null }, "o").id!, trip = (route: string, minute: number, seats = 4) => L.addTrip({ route, vehicle: v(seats), driver: "d", date: "2026-12-08", minute }, "o").id!;
  return { L, line, trip, set: (t: number) => { now = t; }, room: (n = 1) => (l: { trip: string; from: number; to: number }) => L.free(l.trip, l.from, l.to).length >= n };
}
test("a way with a change: the earliest arrival first, never a worse one, time to change, and only companies that said yes", () => {
  const w = world(), a = w.line("Volta", [["A", 0], ["B", 60]], 1000), b = w.line("Boat", [["B", 0], ["C", 30]], 500), a1 = w.trip(a, 840), a0 = w.trip(a, 780), b1 = w.trip(b, 905), b2 = w.trip(b, 960), b3 = w.trip(b, 1110), legs = () => lwFind(w.L, "A", "C", "2026-12-08", w.room()).map((l) => l.map((x) => x.trip));
  assert.deepEqual(legs(), [[a0, b1], [a1, b2]], "15:00 to 15:05 is too short to change; from 14:00 the 16:00 boat; the 18:30 boat is never better"); void b3;
  assert.deepEqual(lwFind(w.L, "A", "C", "2026-12-08", w.room(5)), [], "five people have no seats"); assert.deepEqual(lwFind(w.L, "A", "B", "2026-12-08", w.room()), [], "a direct trip is no change"); w.L.setJoined(b, false, "o"); assert.deepEqual(legs(), []);
});
test("booked when every part is paid; a late bus gives the next boat; a bus that does not run gives the money for the rest", () => {
  const w = world(), a = w.line("Volta", [["A", 0], ["B", 60]], 1000), b = w.line("Boat", [["B", 0], ["C", 30]], 500), a1 = w.trip(a, 840); w.trip(b, 930); const b2 = w.trip(b, 1000), W = new LineWays(w.L, "me", "o"), legs = lwFind(w.L, "A", "C", "2026-12-08", w.room())[0]!, h = W.hold(legs, [{ who: "me", age: 30 }]) as { id: string }, way = () => { W.look(); return W.ways.get(h.id)!; }, [x, y] = way().legs.map((l) => l.order) as [string, string];
  w.L.paid(x, 1000, "p1"); assert.deepEqual([W.paid(h.id), way().state, w.L.orders.get(x)!.state], [{}, "held", "held"]); w.L.paid(y, 500, "p2"); assert.equal(Object.keys(W.paid(h.id)).length, 2); assert.equal(way().state, "confirmed"); assert.equal(way().wrong, null);
  w.L.late(a1, 25 * M, "o"); assert.deepEqual(way().wrong, { kind: "late", leg: 0, next: b2 }); assert.equal(Object.keys(W.next(h.id)!).length, 1); assert.equal(way().wrong, null); assert.equal(w.L.orders.get(y)!.owed_back, 0);
  w.L.cancelTrip(a1, "o"); w.L.cancel(w.L.orders.get(x)!.tickets[0]!, "operator", "o"); assert.equal(way().wrong!.kind, "failed"); assert.deepEqual(W.drop(h.id), [y]); assert.deepEqual([w.L.orders.get(x)!.owed_back, w.L.orders.get(y)!.owed_back, way().wrong], [1000, 500, null]);
});
test("a part nobody paid in time ends the journey, and full seats hold nothing", () => {
  const w = world(), a = w.line("Volta", [["A", 0], ["B", 60]], 1000), b = w.line("Boat", [["B", 0], ["C", 30]], 500); w.trip(a, 840); w.trip(b, 930, 1); const W = new LineWays(w.L, "me", "o"), legs = lwFind(w.L, "A", "C", "2026-12-08", w.room())[0]!; assert.deepEqual(W.hold(legs, [{ who: "me", age: 30 }, { who: "me-2", age: 30 }]), { why: "full" }); assert.equal(w.L.free(legs[0]!.trip, 0, 1).length, 4);
  const h = W.hold(legs, [{ who: "me", age: 30 }]) as { id: string }, x = W.ways.get(h.id)!.legs[0]!.order; w.L.paid(x, 1000, "p1"); w.set(T + 7200); W.look(); assert.equal(W.ways.get(h.id)!.state, "off"); assert.equal(w.L.orders.get(x)!.owed_back, 1000); assert.equal(w.L.free(legs[1]!.trip, 0, 1).length, 1);
});
