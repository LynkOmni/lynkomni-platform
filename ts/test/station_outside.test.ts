/** Somebody else's customers at the station (ts/src/stationoutside.ts), and one card for one fuel. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { FuChargers } from "../src/stationcharge.js";
import { FuFleet, fuPinCode } from "../src/stationfleet.js";
import { LiveStation } from "../src/stationlive.js";
import { FuOutside } from "../src/stationoutside.js";

function world() {
  let t = 1_798_416_000; const s = new LiveStation({ id: "S1", unit: "litre", currency: "EUR", cash_step: 1, digits: 9, offset: 0, regulated: false, no_discount: false, prices: { petrol: 200_000, diesel: 180_000 }, people: [{ id: "cy", role: "cashier" }], pumps: ["P1", "P2"].map((id) => ({ id, mode: "card" as const, nozzles: [{ id: `${id}-1`, grade: "petrol" as const, tank: "T1", meter: 0 }, { id: `${id}-2`, grade: "diesel" as const, tank: "T2", meter: 0 }] })) }, "till", () => t);
  const ch = new FuChargers(s, [{ id: "E1", most: 50_000 }], 60_000, { bands: [{ from_min: 0, to_min: 0, kwh: 40_000 }], minute: 0, start: 0, idle_minute: 0, idle_free_s: 0 }), o = { on: true };
  return { s, ch, o, out: new FuOutside(s, ch, () => o.on), go: (n: number) => { t += n; }, said: (id: string, ok: boolean, most: number | null = null) => { s.write("outside.said", { id, ok, most }, "provider", `outside:${id}/said`); } };
}
test("another company's card: asked, answered, one fill of one fuel, and paid only when that company says so", () => {
  const { s, out, said } = world(), id = out.card("P1", "ref", "diesel", 5).id!; out.follow(); assert.equal(s.now_["P1"]!.held, 0, "no answer is no");
  assert.equal(out.card("P1", "ref", "diesel").why, "fu_why_busy"); said(id, true, 40_000); out.follow(); out.follow(); assert.equal(s.now_["P1"]!.stop, 40_000);
  assert.equal(s.up("P1", "P1-1", 0, 1).why, "fu_why_grade", "the card is for diesel"); assert.ok(s.up("P1", "P1-2", 0, 1).ok); s.down("P1", 30_000, 1);
  assert.equal(s.due(s.fills[0]!), 5_400, "30 litres at 1.80, not paid yet"); s.confirm(`${id}/pay`, true); assert.equal(s.due(s.fills[0]!), 0); assert.equal(out.get(id)!.state, "done"); assert.ok(out.card("P1", "ref", "petrol").ok);
});
test("a no, no answer in time, a yes nobody used, and no internet", () => {
  const { s, out, said, go, o } = world(); said(out.card("P1", "r", "petrol").id!, false); out.follow(); assert.equal(s.now_["P1"]!.held, 0);
  const late = out.card("P1", "r", "petrol").id!; go(181); out.follow(); said(late, true); out.follow(); assert.deepEqual([out.get(late)!.state, s.now_["P1"]!.held], ["ended", 0]);
  const c = out.driver("roaming", "E1", "r").id!; said(c, true); go(181); assert.equal(out.charge(c, { meter: 0, most: 11_000, seen: true }).why, "fu_why_charger"); out.follow(); assert.equal(out.get(c)!.state, "ended");
  o.on = false; assert.equal(out.card("P2", "r", "petrol").why, "fu_why_online"); assert.equal(out.card("P2", " ", "petrol").why, "fu_why_card");
});
test("a driver of another network pays nothing here", () => {
  const { s, ch, out, said, go } = world(), id = out.driver("plug_and_charge", "E1", "r").id!; assert.equal(out.charge(id, { meter: 0, most: 11_000, seen: true }).ok, false); said(id, true); assert.equal(out.charge(id, { meter: 0, most: 11_000, seen: false }).why, "fu_why_price_first");
  assert.ok(out.charge(id, { meter: 0, most: 11_000, seen: true }).ok); go(600); ch.end("E1", 10_000); assert.equal(out.finish(id).ok, false); ch.leave("E1"); assert.ok(out.finish(id).ok); assert.equal(out.finish(id).ok, false);
  assert.deepEqual(ch.list[0]!.pays.map((p) => [p.way, p.amount, p.state]), [["network", 400, "waiting"]]); s.confirm(ch.list[0]!.pays[0]!.id, true); assert.equal(ch.list[0]!.pays[0]!.state, "paid");
});
test("the station's own fleet card opens only the fuel it was asked for", () => {
  const { s } = world(), f = new FuFleet(s, [{ id: "x", customer: "c", vehicle: "v", pin: fuPinCode("x", "1"), offline: null, state: "on", grades: null, stations: null, days: null, from_min: null, to_min: null, fill: null, day: null, month: null, fuel: ["petrol"], tank: null }]);
  assert.ok(f.begin("P1", "x", { pin: "1", grade: "petrol" }).ok); assert.equal(s.up("P1", "P1-2", 0, 1).why, "fu_why_grade"); assert.ok(s.up("P1", "P1-1", 0, 1).ok);
});
