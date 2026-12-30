import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveTrace } from "../src/tracelive.js";
import { LiveTracePlus } from "../src/traceplus.js";
import { LiveTraceViews } from "../src/traceviews.js";
import type { TwvAsk } from "../src/traceviews.js";

const T = Date.parse("2026-11-02T06:00:00Z") / 1000, H = 3600, D = 86_400;
const ask = (o: Partial<TwvAsk> = {}): TwvAsk => ({ state: "", carrier: "", text: "", days: null, ...o });
const make = () => { const c = { t: T }, L = new LiveTrace([{ id: "eva", role: "manager" }, { id: "acc", role: "accountant" }, { id: "hub", role: "hub" }], () => c.t), P = new LiveTracePlus(L); return { c, L, P, V: new LiveTraceViews(L, P) }; };
const leg = (o: Partial<{ carrier: string; from: string; to: string; leave: number; arrive: number }> = {}) => ({ mode: "road" as const, carrier: "RoadCo", from: "Lagos", to: "Accra", leave: T + H, arrive: T + 5 * H, cost: 100, currency: "EUR", ...o });
const send = (L: LiveTrace, ref: string, o: Parameters<typeof leg>[0] = {}, promised?: number) => L.send({ ref, weights: [1000, 2000], legs: [leg(o)], by: "eva", ...(promised === undefined ? {} : { promised }) }).id!;

test("a view finds by state, carrier, words and days, and always as things stand now", () => {
  const { c, L, V } = make(), a = send(L, "S-1", {}, T + 6 * H), b = send(L, "S-2", { carrier: "SeaCo", to: "Douala", arrive: T + 10 * D }); const refs = (q: Partial<TwvAsk>) => V.find(ask(q)).map((s) => s.ref);
  assert.deepEqual(refs({ carrier: "SeaCo" }), ["S-2"]); assert.deepEqual(refs({ text: "accra" }), ["S-1"]); assert.deepEqual(refs({ days: 1 }), ["S-1"]); assert.deepEqual(refs({ state: "waiting" }), ["S-1", "S-2"]);
  L.problem(b, "damaged", "hub", c.t); assert.deepEqual(refs({ state: "problem" }), ["S-2"]); const v = V.save("hub", { name: "To Accra", shared: false, ask: ask({ text: "Accra" }) }).id!; send(L, "S-3"); assert.deepEqual(V.find(V.views.find((x) => x.id === v)!.ask).map((s) => s.ref), ["S-1", "S-3"], "a shipment made later is in it"); assert.ok(a);
});
test("a view belongs to its maker; only a manager shares one; an empty one and a name twice are refused", () => {
  const { V } = make(); assert.equal(V.save("hub", { name: "All", shared: false, ask: ask() }).why, "view_all"); assert.equal(V.save("hub", { name: "x", shared: true, ask: ask({ state: "late" }) }).why, "not_allowed"); assert.equal(V.save("nobody", { name: "x", shared: false, ask: ask({ state: "late" }) }).why, "not_allowed"); assert.equal(V.save("hub", { name: "x", shared: false, ask: ask({ days: 91 }) }).why, "view_days");
  const m = V.save("hub", { name: "Late", shared: false, ask: ask({ state: "late" }) }).id!; assert.equal(V.save("hub", { name: "late", shared: false, ask: ask({ state: "late" }) }).why, "view_name"); assert.equal(V.viewsFor("eva").length, 0); assert.equal(V.drop("eva", m).why, "not_allowed"); assert.ok(V.save("eva", { name: "Problems", shared: true, ask: ask({ state: "problem" }) }).ok); assert.deepEqual(V.viewsFor("hub").map((v) => v.name), ["Late", "Problems"]); assert.ok(V.drop("hub", m).ok);
});
test("a board counts now, keeps currencies apart, hides costs and says too few", () => {
  const { c, L, P, V } = make(), one = send(L, "S-1", { carrier: "SeaCo" }), two = send(L, "S-2", { carrier: "SkyCo" }); P.setRate("eva", { carrier: "SeaCo", free_s: 0, steps: [{ after_s: 0, day: 500 }], currency: "EUR" }); P.setRate("eva", { carrier: "SkyCo", free_s: 0, steps: [{ after_s: 0, day: 700 }], currency: "USD" });
  const own = V.save("eva", { name: "Mine", shared: false, ask: ask({ text: "accra" }) }).id!, all = V.save("eva", { name: "Accra", shared: true, ask: ask({ text: "accra" }) }).id!, b = V.addBoard("eva", "Morning", true).id!; assert.equal(V.tile("eva", b, own, "count").why, "view_shared"); for (const f of ["count", "pieces", "on_time", "co2", "waiting_cost"] as const) assert.ok(V.tile("eva", b, all, f).ok); assert.equal(V.tile("eva", b, all, "count").why, "view_many"); assert.equal(V.tile("hub", b, all, "late").why, "not_allowed");
  for (const s of [one, two]) L.leg(s, 0, "left", T, "eva"); c.t = T + 4 * H; for (const s of [one, two]) L.leg(s, 0, "came", c.t, "eva"); c.t += D + H;
  // Two days begun: 2 x 5.00 EUR and 2 x 7.00 USD. Two journeys are too few for on time; two shipments of two pieces are four.
  assert.deepEqual(V.show("eva", b)!.map((t) => [t.figure, t.value, t.money]), [["count", 2, []], ["pieces", 4, []], ["on_time", null, []], ["co2", null, []], ["waiting_cost", null, [{ amount: 1_000, currency: "EUR" }, { amount: 1_400, currency: "USD" }]]]);
  assert.deepEqual(V.show("hub", b)!.map((t) => t.figure), ["count", "pieces", "on_time", "co2"], "no costs for the hub");
  P.setKm("eva", one, 0, 100); P.setFactor("eva", "road", 100_000, "Our carrier"); const g = V.show("eva", b)!.find((t) => t.figure === "co2")!; assert.deepEqual([g.value, g.part], [30, true], "3 kg over 100 km at 100 g; the other has no distance");
  for (let i = 0; i < 3; i++) { const s = send(L, `T-${i}`, { leave: c.t, arrive: c.t + H }); L.leg(s, 0, "left", c.t, "eva"); const t = c.t; c.t += (i === 0 ? 2 : 1) * H; L.leg(s, 0, "came", c.t, "eva"); assert.ok(t); } assert.equal(V.show("eva", b)!.find((t) => t.figure === "on_time")!.value, 8_000, "four of five");
  V.drop("eva", all); assert.deepEqual(V.show("eva", b), []);
});
