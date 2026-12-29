// ts/src/flightlive.ts and flightcare.ts agree with core/travel.py on every shared case (tools/travel_vectors.py).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LiveFlights, tvAges, tvPrice } from "../src/flightlive.js";
import type { TvOffer, TvOrder } from "../src/flightlive.js";
import { tvCheaper } from "../src/flightcare.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/travel.v1.json", import.meta.url).pathname, "utf8"));
interface Case { order: Pick<TvOrder, "offer" | "ages" | "bags" | "made" | "right" | "flown" | "paid">; fee: number; now: number }
function held(c: Case): { F: LiveFlights; o: TvOrder } {
  const F = new LiveFlights({ now: () => c.now, reprice: () => null, partner_pay: false, fee: () => c.fee });
  F.orders.push({ ...c.order, id: "x", price: tvPrice(c.order.offer, c.order.ages, c.order.bags, c.fee), people: c.order.ages.map((_, i) => `p${i}`), state: "ticketed", changes: [], back: [], parts: [], tickets: [], adds: [], covers: [], log: [] } as unknown as TvOrder); return { F, o: F.orders[0]! };
}
test("ages and whole prices agree", () => { assert.ok(V.prices.length > 60); for (const c of V.prices as { offer: TvOffer; borns: string[]; bags: number; fee: number; ages: unknown; price: unknown }[]) { const a = tvAges(c.offer, c.borns.map((born, i) => ({ ref: `p${i}`, born }))); assert.deepEqual(a, c.ages); assert.deepEqual(tvPrice(c.offer, a, c.bags, c.fee), c.price); } });
test("what comes back agrees", () => { assert.ok(V.cancelling.length > 40); for (const c of V.cancelling as (Case & { out: unknown })[]) { const { F } = held(c); assert.deepEqual(F.cancelling("x"), c.out); } });
test("a cheaper price agrees", () => { let yes = 0; for (const c of V.cheaper as (Case & { cheaper: unknown; offer: TvOffer })[]) { const { F, o } = held(c); assert.deepEqual(tvCheaper(F, o, c.offer, c.fee), c.cheaper); yes += c.cheaper ? 1 : 0; } assert.ok(yes > 10 && yes < V.cheaper.length); });
