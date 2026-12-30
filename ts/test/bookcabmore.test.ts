/** A shared taxi, a ride the company pays, a stop on the way, the hotel's shuttle, an empty way back, a border and a car that breaks down (ts/src/bookcab.ts), worked by hand. */
import test from "node:test";
import assert from "node:assert/strict";
import { CabPart } from "../src/bookcab.js";
import type { BcLook } from "../src/bookcust.js";

const T0 = Date.parse("2027-03-01T08:00:00Z") / 1000;
function make() {
  let t = T0, net = true, n = 0; const w = (k: string, v: Record<string, string | number> = {}): string => `${k}(${Object.values(v).join()})`, look = { t: w, esc: (s: string) => s, icon: () => "", lang: "en", locale: "en", money: (x: number) => `$${(x / 100).toFixed(2)}`, num: (x: number) => String(x) } as unknown as BcLook;
  const P = new CabPart({ look: () => look, me: "me", name: "Maria Silva", by: "op", online: () => net, now: () => t, zone: () => "UTC", currency: () => "USD", unit: () => 100, code: () => `C${++n}` }); P.town();
  return { P, go: (s: number): void => { t = s; }, off: (x: boolean): void => { net = !x; }, pay: (a = "pay"): number => { const r = P.act(a); if (r?.do !== "pay") throw new Error(P.S.why); assert.ok(P.paid(r.order, r.amount, `p-${r.order}`)); return r.amount; } };
}
test("a shared taxi costs less, and nobody rides along who would make the first rider too late", () => {
  const w = make(), P = w.P; P.act("start:local"); P.input("share", "", true); assert.equal(P.found()[0]!.total, 353); assert.equal(P.found()[1]!.total, 302); P.act("offer:taxi"); assert.ok(P.html().includes("bc_y_share_how(08:26 AM)")); assert.equal(w.pay(), 353);   // 5.04 less 30%; the driver needs 11 minutes, and 1.5 x 625 s
  const r = P.C.rides.get(P.S.id)!; assert.ok(!P.html().includes("open:change")); assert.equal(P.joins(r.id, { who: "o", from: "lake", to: "airport", by: T0 + 99999 }), true); assert.equal(P.with_me.get(r.id), r.arrives! + 625);   // picked up after the first one is out
  assert.equal(P.joins(r.id, { who: "p", from: "market", to: "station", by: T0 + 99999 }), false); P.input("people", "3"); P.act("start:local"); P.input("share", "", true); P.input("people", "3"); assert.equal(P.found()[0]!.total, 504);
});
test("a company pays only from work, at its hours and to the address it was given", () => {
  const w = make(), P = w.P; w.go(Date.parse("2027-03-01T21:00:00Z") / 1000); P.act("start:local"); P.input("from", "hospital"); P.input("to", "hotel"); P.act("offer:taxi"); assert.ok(P.html().includes("tp:company")); P.input("to", "lake"); assert.ok(!P.html().includes("tp:company")); assert.equal(P.act("company"), null); assert.equal(P.C.rides.size, 0);
  P.input("to", "hotel"); w.go(Date.parse("2027-03-02T06:00:00Z") / 1000); assert.ok(!P.html().includes("tp:company")); w.go(Date.parse("2027-03-02T05:59:00Z") / 1000); assert.equal(P.act("company"), null); const id = P.S.id; assert.ok(P.html().includes("bc_y_company_paid(")); assert.deepEqual(P.made, [id]); w.go(Date.parse("2027-03-02T06:04:00Z") / 1000); assert.equal(P.act("cancel"), null); assert.equal(P.pays.get(id)!.fee, 0); P.act("start:local"); P.input("from", "hospital"); P.input("to", "hotel"); w.go(Date.parse("2027-03-03T03:00:00Z") / 1000); P.act("offer:taxi"); P.act("company"); assert.ok(!P.html().includes("open:change")); P.input("next", "lake"); P.act("price"); assert.equal(P.C.rides.get(P.S.id)!.next, null);
});
test("a stop on the way has its price before the yes", () => {
  const w = make(), P = w.P; P.act("start:local"); P.act("offer:taxi"); w.pay(); P.act("open:stop"); P.input("next", "school"); P.act("stop"); const r = P.C.rides.get(P.S.id)!; assert.ok(P.html().includes("bc_y_stop_price($5.04,$9.89,Mira School)")); P.act("no"); assert.equal(r.price.total, 504); P.act("stop"); P.act("yes"); assert.deepEqual([r.price.total, r.ask.stops], [989, ["school"]]); assert.ok(!P.html().includes("open:stop"));   // 7 + 4 km: 1.00 + 6.60 + 1375 s at 0.10 a minute is 9.89
});
test("the hotel's shuttle is free while it has places, and a later guest never takes an earlier one's", () => {
  const w = make(), P = w.P; P.act("start:transfer"); P.input("way", "in"); P.input("closes", "9"); P.input("people", "5"); assert.ok(P.html().includes("tp:shuttle")); w.off(true); P.act("shuttle"); assert.equal(P.shuttle.length, 0); w.off(false); P.act("shuttle"); const id = P.S.id, t = P.T.trips.get(id)!; assert.deepEqual([t.car, t.price, P.shuttle.length, P.made.length], ["RAC 310 S", 0, 5, 1]); assert.ok(!P.html().includes("bc_paid("));
  P.act("start:transfer"); P.input("way", "in"); P.input("closes", "9"); P.input("people", "4"); assert.ok(P.html().includes("bc_y_shuttle_full") && !P.html().includes("tp:shuttle")); P.input("people", "3"); assert.ok(P.html().includes("tp:shuttle")); P.S.id = id; P.S.at = "trip"; P.act("cancel"); assert.equal(P.shuttle.length, 0);   // eight seats
  P.act("start:transfer"); P.input("people", "12"); assert.deepEqual(P.asked(), { why: "seats" });
});
test("an empty way back is cheaper, a border needs a car with its papers, and a broken car is replaced only in time", () => {
  const w = make(), P = w.P; P.act("start:transfer"); assert.ok(P.html().includes("bc_y_empty_when(")); assert.equal(w.pay("empty"), 1020); const t = P.T.trips.get(P.S.id)!; assert.deepEqual([t.car, t.at], ["RAC 302 T", Date.parse("2027-03-02T14:00:00Z") / 1000]); P.act("start:transfer"); P.input("hour", "15"); assert.ok(!P.html().includes("tp:empty")); P.input("hour", "14"); assert.ok(!P.html().includes("tp:empty"));   // 60% of 17.00; the car is free from 13:57 until 14:57
  P.act("start:transfer"); P.input("to", "border"); P.input("hour", "18"); const a = P.asked(); assert.ok(!("why" in a) && a.car === "RAC 302 T"); w.pay(); assert.equal(P.T.trips.get(P.S.id)!.car, "RAC 302 T"); assert.ok(P.html().includes("bc_y_border")); P.T.cars.get("RAC 302 T")!.papers.car.pop(); P.act("start:transfer"); P.input("to", "border"); assert.deepEqual(P.asked(), { why: "border" });
  P.act("start:transfer"); P.input("way", "in"); P.input("closes", "9"); w.pay(); const x = P.T.trips.get(P.S.id)!, was = x.car; w.go(x.at); P.breaks(x.id, "station", x.at + 60); assert.ok(P.html().includes("bc_y_broke_none")); assert.equal(x.car, was); P.breaks(x.id, "station", x.at + 7200); assert.ok(P.html().includes("bc_y_broke(")); assert.notEqual(x.car, was);
});
