/** Taxis and transfers on the practice cloud inside LynkBooking's page (ts/src/cabpractice.ts). Figures worked by hand. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { kqOpen } from "../src/cabpractice.js";

const T0 = Date.UTC(2026, 11, 29, 9) / 1000;
function make(steps_ms = 0) { const w = { t: T0, on: true, no: false, n: 0, why: [] as string[] }, V = kqOpen({ me: "me", now: () => w.t, online: () => w.on, fails: () => w.no, code: () => `PAY${++w.n}XYZ`, after: () => undefined, refused: (x) => w.why.push(x), heard: () => undefined, zone: () => "UTC", currency: () => "USD", unit: () => 100, steps_ms }); return { w, V, C: V.C }; }
const mine = (C: ReturnType<typeof make>["C"], id: string) => C.shops.get("neighbour-taxi")!.C.rides.get(id)!;
test("a ride: the driver is sent only when the partner said it is paid, and each step is seen", async () => {
  const { w, V, C } = make(300); await C.seek(); const a = { from: "Nova Market", to: "Sola Hotel", area: "Nova Market", kind: "taxi" as const, people: 1 };
  w.on = false; assert.equal(await C.ride("neighbour-taxi", a, "online"), null); assert.deepEqual(w.why, ["offline"]); w.on = true; const r = (await C.ride("neighbour-taxi", a, "online"))!;
  assert.equal(r.amount, 510, "1.00 + 5 km at 0.60 + 11 minutes at 0.10"); assert.equal(mine(C, r.order).driver, null, "nobody is sent before it is paid"); w.no = true; await V.paid(r.order, 510, "x"); assert.equal(mine(C, r.order).driver, null); w.no = false;
  await V.paid(r.order, 510, "p1"); await V.paid(r.order, 510, "p1"); assert.equal(mine(C, r.order).state, "accepted"); assert.ok(mine(C, r.order).driver); assert.equal(C.money.get(r.order)!.paid, 510, "the same answer twice is one payment"); await new Promise((x) => setTimeout(x, 2600)); assert.equal(mine(C, r.order).state, "done"); assert.equal(C.money.get(r.order)!.due, 0);
});
test("cash, cancelled in time, and a transfer to a place at the right price", async () => {
  const { w, V, C } = make(); await C.seek(); const c = (await C.ride("neighbour-taxi", { from: "Nova Market", to: "Kigo Station", area: "Nova Market" }, "cash"))!; assert.equal(c.amount, 0); assert.equal(mine(C, c.order).state, "accepted"); assert.ok(await C.act(c.order, "cancel")); assert.equal(C.money.get(c.order)!.fee, 0);
  const ask = { way: "out" as const, airport: "Kigo Airport", place: "Sola Hotel", at: T0 + 7200, people: 2, bags: 2, needs: [] }; C.xOffer("neighbour-taxi", ask); await new Promise((x) => setTimeout(x, 400)); const o = C.xOffer("neighbour-taxi", ask); assert.ok(!("why" in o) && o.price === 1700, "4.00 and 13 km at 1.00");
  const x = (await C.transfer("neighbour-taxi", ask, "LK 412"))!; assert.equal(x.amount, 1700); const T = (): { paid: boolean; state: string } => C.shops.get("neighbour-taxi")!.T.trips.get(x.order)!; assert.equal(T().paid, false); await V.paid(x.order, 1700, "p2"); assert.equal(T().paid, true); w.t += 60; assert.ok(await C.act(x.order, "cancel")); await V.back(x.order); assert.equal(C.money.get(x.order)!.owed, 0);
  C.xOffer("neighbour-taxi", { ...ask, people: 12 }); await new Promise((y) => setTimeout(y, 400)); assert.deepEqual(C.xOffer("neighbour-taxi", { ...ask, people: 12 }), { why: "seats" });
});
test("the fare shared by three, stars, something extra, the same driver again and a place for next time", async () => {
  const { V, C } = make(); await C.seek(); const M = "neighbour-taxi", a = { from: "Nova Market", to: "Sola Hotel", area: "Nova Market", kind: "taxi" as const, people: 1 }, r = (await C.ride(M, a, "online"))!, m = (): NonNullable<ReturnType<typeof C.money.get>> => C.money.get(r.order)!;
  assert.equal(await C.act(r.order, "split", { n: 3 }), null, "nothing is shared before it is paid"); await V.paid(r.order, 510, "p1"); const x = (await C.act(r.order, "split", { n: 3 }))!; assert.deepEqual([x["each"], (x["codes"] as string[]).length], [170, 2]); assert.equal(await C.act(r.order, "split", { n: 2 }), null);
  await V.part(r.order, 2); assert.deepEqual([m().paid, m().owed, m().due], [510, 170, 0]); await new Promise((y) => setTimeout(y, 300)); await C.open(M); assert.deepEqual([m().paid, m().owed], [510, 0]); assert.deepEqual(mine(C, r.order).split!.in, [2]);
  const E = V.E, k = E.rides.get(r.order)!; E.start(k.id, k.driver!); E.end(k.id, k.driver!); assert.ok(await C.act(r.order, "rate", { stars: 5 })); const t = (await C.act(r.order, "thanks", { amount: 200 }))!; assert.equal(t["amount"], 200); await V.paid(r.order, 200, "p3"); assert.deepEqual([m().paid, m().due, m().owed], [710, 0, 0]);
  const who = E.drivers.get(k.driver!)!.name; assert.deepEqual(C.shops.get(M)!.liked, [{ ride: r.order, name: who }]); const b = (await C.ride(M, { ...a, again: r.order }, "cash"))!; assert.equal(E.rides.get(b.order)!.ask.again, k.driver);
  assert.ok(await C.spot("place_save", { kind: "home", place: "Mira School" })); await C.spot("place_save", { kind: "home", place: "Sola Hotel" }); assert.deepEqual(C.places.map((p) => [p.kind, p.place]), [["home", "Sola Hotel"]]); await C.spot("place_drop", { id: C.places[0]!.id }); assert.equal(C.places.length, 0);
});
test("a group of ten in two cars: one price, one payment, each car its own code", async () => {
  const { V, C } = make(); await C.seek(); const M = "neighbour-taxi", ask = { way: "out" as const, airport: "Kigo Airport", place: "Sola Hotel", at: T0 + 7200, people: 10, bags: 10, needs: [] }; C.xOffer(M, ask); await new Promise((x) => setTimeout(x, 400)); const o = C.xOffer(M, ask);
  assert.ok(!("why" in o)); assert.deepEqual([o.price, o.cars!.map((c) => [c.car, c.price, c.people, c.bags])], [3600, [["RAC 302 T", 1900, 7, 8], ["RAC 301 T", 1700, 3, 2]]], "6.00 and 4.00 to start, 13 km at 1.00 each");
  const x = (await C.transfer(M, ask, "LK 412"))!; assert.equal(x.amount, 3600); await V.paid(x.order, 3600, "g1"); const l = [...C.shops.get(M)!.T.trips.values()]; assert.deepEqual(l.map((t) => [t.paid, t.people, t.group, C.money.get(t.id)!.paid]), [[true, 7, x.order, 1900], [true, 3, x.order, 1700]]); assert.notEqual(l[0]!.code, l[1]!.code);
  assert.ok(await C.act(l[1]!.id, "cancel")); assert.deepEqual([...C.shops.get(M)!.T.trips.values()].map((t) => t.state), ["planned", "off"]);
});
