/** Buses, trains and boats on the practice cloud (ts/src/linepractice.ts), as a traveller's page sees them. Figures worked by hand from the sample prices. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { bkDate } from "../src/booklive.js";
import { RidePart } from "../src/bookride.js";
import type { LrHost } from "../src/bookride.js";
import { PracticeLines } from "../src/linepractice.js";

const T0 = Date.UTC(2026, 11, 29, 5) / 1000, tick = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
async function town() {
  let t = T0, n = 0, on = true, no = false; const why: string[] = [], codes = new Map<string, string>(), pays: { order: string; amount: number }[] = [], heard: string[] = [], look = (() => ({ t: (k: string) => k, esc: (x: string) => x, num: String, money: (c: number, k: string) => `${k} ${c / 100}`, icon: () => "", locale: "en", lang: "en" })) as unknown as LrHost["look"];
  const host: LrHost = { look, me: "me", by: "desk", online: () => on, now: () => t, zone: () => "UTC", currency: () => "USD", unit: () => 100, code: () => `C${++n}`, digest: (x) => `#${x}`, codes: new Map() }, S = new RidePart(host);
  S.line("bus", "Hill Bus", "Hill Road", [["Central", 0, 0], ["Market", 35, 2], ["Hillview", 150, 9]], [420, 600], 8, 3); S.line("ferry", "Island Boat", "Pine", [["Harbour", 0, 0], ["Pine Island", 45, 7]], [720], 12, 3); S.beds.set(S.line("train", "City Rail", "Night 7", [["Central", 0, 0], ["Far Coast", 560, 30]], [1290], 12, 3), { cabins: 1, price: 1500, parties: new Map() }); S.line("bus", "Lake Bus", "Lake", [["Hillview", 0, 0], ["Lakeside", 30, 4]], [780], 8, 3);
  const Q = new PracticeLines(S, { me: "me", by: "desk", unit: 100, now: () => t, online: () => on, fails: () => no, code: () => `P${++n}`, after: () => undefined, refused: (x) => why.push(x), ticket: (k, c) => codes.set(k, c), heard: (o, ok) => heard.push(`${o}:${ok}`) });
  const V = new RidePart({ ...host, codes, live: { C: Q.C, paying: (order, amount) => pays.push({ order, amount }), draw: () => undefined } }); await Q.C.seek(); const day = bkDate(t + 86400, "UTC"), idle = async (): Promise<void> => { await tick(20); while (Q.C.busy) await tick(20); await tick(160); while (Q.C.busy) await tick(20); };
  return { S, Q, V, why, codes, pays, heard, day, idle, trip: (route: string, d = day) => [...V.L.trips.values()].find((x) => V.L.route(x).name === route && bkDate(x.start, "UTC") === d)!, go: (x: number) => { t = x; }, net: (x: boolean) => { on = x; }, fail: (x: boolean) => { no = x; } };
}
test("two people on a bus: held, booked only on the partner's answer, cancelled, the money comes back", async () => {
  const w = await town(), { V, Q } = w; assert.equal(Q.C.state, "here"); Object.assign(V.S, { svc: "bus", from: "Central", to: "Hillview", day: w.day, adults: 2 }); assert.equal(V.found().length, 2); V.act(`trip:${w.trip("Hill Road").id}`); V.act("pay"); await w.idle();
  assert.deepEqual(w.pays, [{ order: w.pays[0]!.order, amount: 1800 }], "twice 9.00"); const id = w.pays[0]!.order; assert.equal(V.L.orders.get(id)!.state, "held"); w.fail(true); assert.equal(await Q.paid(id, 1800, "r0"), false); assert.equal(V.L.orders.get(id)!.state, "held"); w.fail(false); assert.equal(await Q.paid(id, 1800, "r1"), true); assert.equal(V.L.orders.get(id)!.state, "confirmed"); assert.equal(w.codes.size, 2);
  assert.equal(await Q.paid(id, 1800, "r1"), true); assert.equal(V.L.paidIn(V.L.orders.get(id)!), 1800, "the same answer twice counts once"); V.act(`order:${id}`); V.act("cancel"); await w.idle(); const owed = V.L.orders.get(id)!.owed_back; assert.ok(owed > 0 && owed <= 1800); await Q.back(id); assert.equal(V.L.orders.get(id)!.owed_back, 0);
  w.net(false); assert.equal(await Q.C.hold(w.trip("Hill Road").id, 0, 1, [{ who: "me", age: 30 }]), null); assert.equal(w.why.at(-1), "offline");
});
test("a car on the boat, a bed and dinner on the night train, and a line of another day with no cabin left", async () => {
  const w = await town(), { V, Q } = w, me = [{ who: "me", age: 30 }], sail = w.trip("Pine"); assert.equal(V.L.carPrice(sail.route, "car", 450), 1800, "nine half metres at 2.00");
  const h = (await Q.C.hold(sail.id, 0, 1, me, "", { kind: "car", cm: 450 }))!; assert.equal(h.total, 700 + 1800); await Q.paid(h.order, 2500, "r"); assert.equal(V.L.tickets.get(V.L.orders.get(h.order)!.tickets[0]!)!.car!.cm, 450);
  const night = w.trip("Night 7"), b = (await Q.C.hold(night.id, 0, 1, me, "", null, "any"))!; assert.equal(b.total, 3000 + 1500); await Q.paid(b.order, 4500, "r2"); assert.equal(await Q.C.meal(b.order), true); const p = (await Q.C.pay(b.order))!; assert.equal(p.amount, 1200, "dinner is due"); await Q.paid(b.order, 1200, "r3"); assert.equal((await Q.C.pay(b.order)), null);
  assert.equal(await Q.C.hold(night.id, 0, 1, Array.from({ length: 4 }, (_, i) => ({ who: `x${i}`, age: 30 })), "", null, "family"), null, "one cabin is one cabin"); assert.equal(w.why.at(-1), "beds");
});
test("a pass for ten trips: paid once, used, given back in time, and the rest paid back", async () => {
  const w = await town(), { V, Q } = w, trip = w.trip("Hill Road"), pass = (await Q.C.passBuy(trip.id, 0, 2))!, r = (await Q.C.pay(pass))!; assert.equal(r.amount, 7200, "eight times 9.00"); assert.equal(await Q.C.passUse(pass, trip.id, 0, 2), null, "not before it is paid"); await Q.paid(pass, 7200, "r"); assert.equal(Q.C.packs.get(pass)!.paid, 7200);
  const o = (await Q.C.passUse(pass, trip.id, 0, 2))!; assert.equal(V.L.orders.get(o)!.state, "confirmed"); assert.equal(V.L.orders.get(o)!.total, 0); assert.equal(V.L.passes.get(Q.C.packs.get(pass)!.pass)!.left, 9); assert.equal(await Q.C.passUse(pass, trip.id, 0, 2), null, "one trip once"); await Q.C.cancel(o); assert.equal(V.L.passes.get(Q.C.packs.get(pass)!.pass)!.left, 10);
  await Q.C.passUse(pass, trip.id, 0, 2); await Q.C.passOff(pass); assert.equal(Q.C.packs.get(pass)!.owed, 6480, "nine of ten trips"); await Q.back(pass); assert.equal(Q.C.packs.get(pass)!.owed, 0); assert.equal(Q.C.packs.get(pass)!.back, 6480);
});
test("one journey with two companies: nothing is booked before both are paid, and a boat that is called off is told", async () => {
  const w = await town(), { V, Q, S } = w; Object.assign(V.S, { svc: "bus", from: "Central", to: "Lakeside", day: w.day }); const hill = w.trip("Hill Road"), lake = w.trip("Lake"), way = (await Q.C.wayHold([{ trip: [...V.L.trips.values()].find((t) => t.route === hill.route && t.start === lake.start - 180 * 60)!.id, from: 0, to: 2 }, { trip: lake.id, from: 0, to: 1 }], [{ who: "me", age: 30 }]))!, l = Q.C.ways.get(way)!.legs.map((x) => x.order);
  await Q.paid(l[0]!, 900, "a"); assert.equal(Q.C.ways.get(way)!.state, "held"); assert.equal(V.L.orders.get(l[0]!)!.state, "held"); await Q.paid(l[1]!, 400, "b"); assert.equal(Q.C.ways.get(way)!.state, "confirmed"); assert.equal(V.L.orders.get(l[1]!)!.state, "confirmed");
  const sail = w.trip("Pine"), h = (await Q.C.hold(sail.id, 0, 1, [{ who: "me", age: 30 }]))!; await Q.paid(h.order, 700, "c"); S.callOff(sail.id.slice(5)); await Q.C.open("town"); const o = V.L.orders.get(h.order)!, t = o.tickets.map((k) => V.L.tickets.get(k)!).find((x) => x.state === "live")!; assert.equal(Q.C.told.get(t.id)?.kind, "moved"); assert.ok(V.L.at(t.trip, 0) > V.L.at(sail.id, 0));
});
