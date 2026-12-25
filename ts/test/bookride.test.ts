/** The traveller's side of a line with stops (ts/src/bookride.ts), each figure worked by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { RidePart } from "../src/bookride.js";
import type { BcLook } from "../src/bookcust.js";

const T0 = Date.parse("2027-03-01T06:00:00Z") / 1000;
function make() {
  let t = T0, n = 0, net = true; const codes = new Map<string, string>(), w = (k: string, v: Record<string, string | number> = {}): string => `${k}(${Object.values(v).join()})`;
  const look = { t: w, esc: (s: string) => s, icon: () => "", lang: "en", locale: "en", money: (x: number) => `$${(x / 100).toFixed(2)}`, num: (x: number) => String(x) } as unknown as BcLook;
  const P = new RidePart({ look: () => look, me: "me", by: "op", online: () => net, now: () => t, zone: () => "UTC", currency: () => "USD", unit: () => 100, code: () => `CODE${String(++n).padStart(4, "0")}`, digest: (s) => `d:${s}`, codes });
  P.line("bus", "Green Hills Coach", "Hill Road", [["Central", 0, 0], ["Market", 35, 2], ["Lakeside", 80, 4.5]], [600, 900], 12, 5); P.start("bus"); Object.assign(P.S, { from: "Central", to: "Lakeside", day: "2027-03-03", adults: 2 });
  return { P, codes, go: (d: string, m: number): void => { t = Date.parse(`${d}T00:00:00Z`) / 1000 + m * 60; }, off: (x: boolean): void => { net = !x; }, buy: (): string => { P.act(`trip:${P.found()[0]!.trip.id}`); const r = P.act("pay"); if (r?.do !== "pay") throw new Error("pay"); assert.ok(P.paid(r.order, r.amount, `p${++n}`)); P.act(`order:${r.order}`); return r.order; } };
}
test("a trip is found, two seats are paid and only then there are tickets", () => {
  const w = make(), P = w.P; assert.deepEqual(P.found().map((x) => x.seats), [8, 8]);   // 12 seats, less 1 for a wheelchair and 3 kept for women
  P.act(`trip:${P.found()[0]!.trip.id}`); P.act("seat:2C"); P.act("seat:2D"); assert.ok(P.html().includes("$9.00")); const r = P.act("pay"); assert.deepEqual([r?.do, r?.do === "pay" && r.amount, w.codes.size], ["pay", 900, 0]);   // 2 x 4.50
  P.paid((r as { order: string }).order, 900, "prov"); assert.equal(w.codes.size, 2); assert.deepEqual([...P.L.tickets.values()].map((x) => x.seat), ["2C", "2D"]); assert.equal(P.found()[0]!.seats, 6);
});
test("a child pays half, and without internet nothing is bought", () => {
  const w = make(), P = w.P; P.input("adults", "1"); P.input("kids", "1"); P.act(`trip:${P.found()[0]!.trip.id}`); w.off(true); assert.equal(P.act("pay"), null); assert.equal(P.L.orders.size, 0); w.off(false); const r = P.act("pay"); assert.equal(r?.do === "pay" && r.amount, 675);   // 4.50 + 2.25
});
test("cancelling gives luggage that was never handed in back too", () => {
  const w = make(), P = w.P, id = w.buy(); P.input("bag", "bicycle"); P.input("kg", "15"); P.act("bag"); P.act("bagok"); const rest = P.act("rest"); assert.equal(rest?.do === "pay" && rest.amount, 800); P.paid(id, 800, "prov2");   // a bicycle is 8.00
  P.act("cancelling"); assert.equal(P.act("cancel")?.do, "back"); assert.equal(P.L.orders.get(id)!.owed_back, 1700);   // free more than a day before: 9.00 + 8.00
});
test("less than a day before, the business keeps its share", () => {
  const w = make(), P = w.P, id = w.buy(); w.go("2027-03-02", 11 * 60); P.act("cancel"); assert.equal(P.L.orders.get(id)!.owed_back, 630);   // 30% of 9.00 is 2.70
});
test("a smaller bus: one answer for everyone, never an earlier trip, and the luggage goes along", () => {
  const w = make(), P = w.P, id = w.buy(); P.act("bagok"); const trip = P.L.tickets.get(P.L.orders.get(id)!.tickets[0]!)!.trip, v = P.L.addVehicle({ name: "small", owner: "x", lift: true, hold_kg: 100, seats: P.plan(1) }, "op").id!;
  P.swap(trip, v); assert.equal(P.told.size, 2); const h = P.html(); assert.ok(h.includes("ln_on_top($2.26)") && !h.includes("CODE"));   // 25% of 4.50 is 1.125, rounded to 1.13, twice
  P.act("yes"); assert.equal(P.told.size, 0); const now = P.L.orders.get(id)!.tickets.map((k) => P.L.tickets.get(k)!).filter((x) => x.state === "live"); assert.deepEqual(now.map((x) => P.L.at(x.trip, 0)), [Date.parse("2027-03-03T15:00:00Z") / 1000, Date.parse("2027-03-03T15:00:00Z") / 1000]); P.O.follow(); assert.ok(now.some((x) => x.id === [...P.O.bags.values()][0]!.ticket));
});
test("a trip that does not run gives a seat on the next one with a new code", () => {
  const w = make(), P = w.P, id = w.buy(), was = [...w.codes.values()]; P.callOff(P.L.tickets.get(P.L.orders.get(id)!.tickets[0]!)!.trip); const live = P.L.orders.get(id)!.tickets.map((k) => P.L.tickets.get(k)!).filter((x) => x.state === "live"); assert.equal(live.length, 2); assert.ok(live.every((x) => w.codes.has(x.id) && !was.includes(w.codes.get(x.id)!) && x.digest === `d:${w.codes.get(x.id)}`));
});
test("a closed stop: the other stop at no higher price, or the money back", () => {
  const w = make(), P = w.P, id = w.buy(), k = P.L.tickets.get(P.L.orders.get(id)!.tickets[0]!)!; P.close(k.trip, 2); assert.equal(P.told.size, 2); P.act("yes"); assert.equal(k.to, 1); assert.equal(P.L.orders.get(id)!.owed_back, 500);   // to Market it is 2.00, not 4.50, twice
});
