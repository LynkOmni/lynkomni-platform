/** Rented vehicles: the page and the cloud answer every act alike and end with the same rentals, plan and vehicles (contract/vectors/cars.v1.json, core/cars.py). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CarCare } from "../src/carcare.js";
import { LiveCars } from "../src/carlive.js";
import type { CrCar } from "../src/carlive.js";

type Any = Record<string, unknown>;
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/cars.v1.json", import.meta.url).pathname, "utf8")) as { people: Record<string, string>; days: { zone: string; steps: { t: number; op: string; a: never[]; out: unknown }[]; end: Any }[] };
for (const [n, d] of V.days.entries()) test(`day ${n + 1} of a rental desk in ${d.zone}`, () => {
  let now = 0; const C = new LiveCars(Object.entries(V.people).map(([id, role]) => ({ id, role })), () => now, { currency: "", tax_bp: 0, young_day: 0, seat_day: 0, seat_most: 0, seasons: [], fuel_litre: 0, charge_percent: 0, clean_most: 0, late_grace_min: 30, cancel_free_h: 24, late_fee_bp: 0 }), W = new CarCare(C), no = { ok: false, why: "not_allowed" }, desk = (by: string, f: () => unknown): unknown => (C.may(by, "desk") ? f() : no);
  const some = (o: object, ...k: string[]): Any => Object.fromEntries(Object.entries(o).filter(([x]) => !k.includes(x)));
  const door: Record<string, (...a: never[]) => unknown> = {
    set_branch: C.setBranch, set_rules: C.setRules, set_rate: C.setRate, fixed: C.fixed, free: C.free, book: C.book, paid: C.paid, cancel: C.cancel, no_show: C.noShow, refunded: C.refunded, deposit: C.deposit, released: C.released, seen: C.seen, again: C.again,
    set_shop: C.setShop, promise: C.promise, change: C.change, wants: C.wants, ready: C.ready,
    add_car: (x: CrCar & { fitted?: Record<string, string> }, by: string) => C.addCar({ ...x, ...(x.fitted ? { fitted: new Map(Object.entries(x.fitted)) } : {}) } as never, by), out: (i: string, m: never, by: string, car: string | null) => C.out(i, m, by, car ? { car } : {}), back: (i: string, m: never, by: string) => C.back(i, m, by),
    late: (i: string, u: number, by: string) => desk(by, () => W.late(i, u)), longer: W.longer.bind(W), extend: (i: string, to: number, car: string | null) => W.extend(i, to, car ? { car } : {}), flight: W.flight.bind(W), add_driver: W.addDriver.bind(W), damage: (i: string, s: string, m: string, c: number, by: string) => desk(by, () => W.damage(i, s, m, c)), cleaning: (i: string, c: number, p: never[], by: string) => desk(by, () => W.cleaning(i, c, p)),
    toll: (l: never[], by: string) => desk(by, () => ({ ok: true, ...W.toll(l) })), stolen: W.theft.bind(W), recall: (m: string, by: string) => (C.may(by, "set_up") ? { ok: true, ...W.recall(m, null, (c) => c.id, by) } : no), swap: W.swap.bind(W), accident: (i: string, s: never) => some(W.accident(i, s, ""), "asks_money"),
  };
  d.steps.forEach((s, i) => { now = s.t; const f = door[s.op]!, r = f.apply(C, structuredClone(s.a)); assert.deepEqual(JSON.parse(JSON.stringify(r)), s.out, `${i} ${s.op} ${JSON.stringify(s.a).slice(0, 300)}`); });
  C.free({ cls: 1, out: "b1", back: "b1", from: now, to: now + 1, drivers: [] });
  assert.deepEqual(JSON.parse(JSON.stringify({ rentals: [...C.rentals.values()].map((r) => [r.id, r.state, r.quote.total, r.owed_back, r.car, r.due, r.home, r.used.map((u) => [u.what, u.amount, u.proof])]), plan: [...C.plan].sort((a, b) => (a[0] < b[0] ? -1 : 1)), cars: [...C.cars.values()].map((c) => [c.id, c.state, c.km, c.charge]) })), d.end);
});
