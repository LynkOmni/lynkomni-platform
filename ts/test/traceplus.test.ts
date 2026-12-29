import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveTrace } from "../src/tracelive.js";
import { LiveTracePlus } from "../src/traceplus.js";

const T = Date.parse("2026-11-02T06:00:00Z") / 1000, H = 3600, D = 86_400;
const make = () => { const c = { t: T }, L = new LiveTrace([{ id: "eva", role: "manager" }, { id: "acc", role: "accountant" }, { id: "hub", role: "hub" }], () => c.t), P = new LiveTracePlus(L); return { c, L, P }; };
const leg = (o: Partial<{ mode: "road" | "sea"; carrier: string; from: string; to: string; leave: number; arrive: number }> = {}) => ({ mode: "road" as const, carrier: "RoadCo", from: "A", to: "B", leave: T + H, arrive: T + 5 * H, cost: 100, currency: "EUR", ...o });
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);

test("people outside hear only after their own yes, what they chose, and each thing once", () => {
  const { c, L, P } = make(), s = L.send({ ref: "S-1", weights: [1000], legs: [leg()], by: "eva", promised: T + 6 * H }).id!; assert.equal(P.invite("eva", s, { name: "Kim", contact: "kim@shop.com", about: ["late"] }).why, "contact"); assert.equal(P.invite("eva", s, { name: "Kim", contact: "vault:7", about: [] }).why, "about"); const k = P.invite("eva", s, { name: "Kim", contact: "vault:7", about: ["problem", "late"] }).id!;
  L.problem(s, "damaged", "hub", c.t); assert.equal(P.tell().length, 0, "no yes yet"); c.t += 60; P.answer(k, ["problem"]); assert.equal(P.tell().length, 0, "what happened before the yes is not told"); c.t += 60; L.problem(s, "weather", "hub", c.t);
  assert.deepEqual(P.tell().map((n) => [n.about, n.kind]), [["problem", "tracking_needs_you"]]); assert.equal(P.tell().length, 0); P.answer(k, []); c.t += 60; L.problem(s, "refused", "hub", c.t); assert.equal(P.tell().length, 0, "an empty choice is a no");
});
test("papers by their bytes and once; emissions only from a figure with its source", () => {
  const { L, P } = make(), s = L.send({ ref: "S-1", weights: [600_000, 400_000], legs: [leg(), leg({ mode: "sea", from: "B", to: "C", leave: T + 6 * H, arrive: T + 60 * H })], by: "eva" }).id!;
  assert.ok(P.file("hub", s, { kind: "waybill", name: "w.jpg", data: JPG, sha: "1" }).ok); assert.equal(P.file("hub", s, { kind: "invoice", name: "x", data: JPG, sha: "1" }).why, "already_there"); assert.equal(P.file("hub", s, { kind: "invoice", name: "x", data: new Uint8Array([1]), sha: "2" }).why, "type"); assert.equal(P.file("acc", s, { kind: "invoice", name: "x", data: JPG, sha: "3" }).why, "not_allowed");
  assert.equal(P.setFactor("eva", "road", 100_000, " ").why, "source"); P.setFactor("eva", "road", 100_000, "Our carrier, 2026"); P.setKm("eva", s, 0, 250);
  // One tonne over 250 km at 100 g for a tonne-kilometre is 25 kg.
  let e = P.emissions(s)!; assert.deepEqual([e.grams, e.whole, e.legs[1]!.grams], [25_000, false, null]); P.setKm("eva", s, 1, 2_000); P.setFactor("eva", "sea", 12_500, "The line's own figure"); e = P.emissions(s)!; assert.deepEqual([e.grams, e.whole], [50_000, true]);
});
test("waiting costs: free days first, told a day before, a day that began counts whole, and dearer later", () => {
  const { c, L, P } = make(), s = L.send({ ref: "S-1", weights: [1000], legs: [leg({ carrier: "SeaCo" })], by: "eva" }).id!; assert.equal(P.setRate("eva", { carrier: "SeaCo", free_s: 3 * D, steps: [{ after_s: D, day: 5 }], currency: "EUR" }).why, "amount"); assert.ok(P.setRate("eva", { carrier: "SeaCo", free_s: 3 * D, steps: [{ after_s: 0, day: 5_000 }, { after_s: 2 * D, day: 9_000 }], currency: "EUR" }).ok);
  assert.equal(P.waits().length, 0); L.leg(s, 0, "left", T, "eva"); c.t = T + 6 * H; L.leg(s, 0, "came", c.t, "eva"); const came = c.t; assert.equal(P.waits()[0]!.state, "free"); c.t = came + 2 * D; assert.equal(P.waits()[0]!.state, "soon"); c.t = came + 3 * D + 60; assert.deepEqual([P.waits()[0]!.state, P.waits()[0]!.over_days, P.waits()[0]!.cost], ["costs", 1, 5_000]);
  // Three days begun: two at 50.00 and the third at 90.00.
  c.t = came + 5 * D + 60; assert.equal(P.waits()[0]!.cost, 19_000); assert.ok(P.collect("hub", s, 0).ok); c.t += 5 * D; assert.deepEqual([P.waits()[0]!.cost, P.waits()[0]!.ended], [19_000, true]); assert.equal(P.collect("hub", s, 0).why, "state");
});
test("figures by carrier, road and month, with nothing on time shown below five", () => {
  const { c, L, P } = make(); for (let i = 0; i < 6; i++) { const s = L.send({ ref: `S-${i}`, weights: [1000], legs: [leg({ carrier: i < 5 ? "RoadCo" : "SkyCo" })], by: "eva" }).id!; L.leg(s, 0, "left", T, "eva"); c.t = T + (i === 0 ? 7 : 5) * H; L.leg(s, 0, "came", c.t, "eva"); }
  assert.deepEqual(P.figures("acc", "carrier"), [{ key: "RoadCo", n: 5, on_time_bp: 8000, late_s: 2 * H }, { key: "SkyCo", n: 1, on_time_bp: null, late_s: null }]); assert.equal(P.figures("hub", "carrier"), null); assert.deepEqual(P.figures("acc", "month")!.map((g) => [g.key, g.n]), [["2026-11", 6]]);
});
