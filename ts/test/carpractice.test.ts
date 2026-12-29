/** Rented vehicles on the practice cloud inside LynkBooking's page (ts/src/carpractice.ts). Figures worked by hand. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { cpOpen } from "../src/bookcar.js";
import type { CpHost } from "../src/bookcar.js";
import { bkAt } from "../src/booklive.js";
import { PracticeCars } from "../src/carpractice.js";

const T0 = Date.UTC(2026, 11, 29, 9) / 1000, Z = "UTC";
test("a car found, held, paid, its deposit set aside by the partner, kept longer and cancelled: each only as the cloud said", async () => {
  let n = 0, on = true, no = false; const why: string[] = [], host = { look: () => ({ t: (k: string) => k }), me: "me", by: "o", online: () => on, now: () => T0, zone: () => Z, country: () => "RW", currency: () => "USD", unit: () => 100 } as unknown as CpHost, own = cpOpen(host); own.fleet("RW", Z);
  const V = new PracticeCars([{ m: "city-cars", name: "City Cars", handle: "city.cars", E: own.C, W: own.W }], { me: "me", now: () => T0, online: () => on, fails: () => no, code: () => `P${++n}`, after: () => undefined, refused: (x) => why.push(x), heard: () => undefined }), C = V.C; await C.seek(); assert.equal(C.state, "here"); const shop = C.shops.get("city-cars")!; assert.ok([...shop.C.cars.values()].every((c) => c.plate === ""), "no plate before the keys");
  const ask = { cls: 1, kind: "car" as const, out: "city", back: "city", from: bkAt("2026-12-30", 540, Z), to: bkAt("2027-01-01", 540, Z), drivers: [{ who: "me", age: 30, licence: { kinds: ["B"], ends: "2030-01-01", abroad: false }, checked: null }] };
  on = false; assert.equal(await C.hold("city-cars", ask), null); assert.deepEqual(why, ["offline"]); on = true; const h = (await C.hold("city-cars", ask))!; const inside = own.C.rentals.get(h.order.slice(10))!; assert.equal(h.total, inside.quote.total); const mine = (): string => C.shops.get("city-cars")!.C.rentals.get(h.order)!.state; assert.equal(mine(), "held");
  no = true; await V.paid(h.order, h.total, "x"); assert.equal(mine(), "held", "the partner said no"); no = false; const p = (await C.pay(h.order))!; assert.equal(p.amount, h.total); await V.paid(h.order, p.amount, "prov_1"); assert.equal(mine(), "confirmed");
  const d = (await C.deposit(h.order))!; assert.equal(d.amount, 20000, "200.00 for a car of 30 a day"); assert.equal(C.cards.get(h.order)!.now!.state, "asked"); await V.kept(d.code); assert.equal(C.cards.get(h.order)!.now!.state, "held"); assert.equal(inside.deposits[0]!.amount, 20000);
  assert.ok(await C.act(h.order, "cancel")); await V.back(h.order); assert.equal(C.shops.get("city-cars")!.C.rentals.get(h.order)?.owed_back ?? 0, 0);
});
