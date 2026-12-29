/** Rent paid at LynkKiosk (build section 13, row 69.14; ts/src/rentkiosk.ts), on LynkProperty's real records. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveProperty } from "../src/propertylive.js";
import { LiveRentKiosk, rkDoorFor } from "../src/rentkiosk.js";
import { RentKioskView, rkSample } from "../src/rentkioskview.js";
import type { RkLook } from "../src/rentkioskview.js";

const pick = (n: number): number => Math.floor(Math.random() * n), L: RkLook = { t: (k, v = {}) => [k, ...Object.values(v)].join(" "), esc: (s) => s, icon: () => "", money: (n, c) => `${n} ${c}`, time: String, online: true };
function setup(): { H: LiveProperty; K: LiveRentKiosk; lease: string; day: { v: string }; clock: { v: number } } {
  const day = { v: "2027-03-10" }, clock = { v: 1_000_000 }, H = new LiveProperty([{ id: "mia", name: "Mia", role: "manager" }, { id: "leo", name: "Leo", role: "letting" }], () => day.v);
  const place = H.addPlace("mia", { name: "River House", kind: "building", currency: "EUR", country: "DE", owners: [{ owner: "Ann", bp: 10_000 }], from: "2027-01-01" }).id!, unit = H.addUnit("mia", { place, name: "A1", kind: "home", area: 5200 }).id!;
  const lease = H.write("leo", { unit, tenants: ["Nadia"], kind: "home", from: "2027-03-01", to: null, rent: 90_000, every: "month", align: "calendar", due_in: 4, extras: [], steps: [], free: [], deposit: 0, notice_days: 30, rise: null, late: null, words: "-" }).id!;
  assert.ok(H.agree(lease, "mia").ok); assert.ok(H.sign(lease, "Nadia", H.hash(H.lease(lease)!)).ok); assert.ok(H.billAll("mia").ok); return { H, K: new LiveRentKiosk(rkDoorFor(H), () => clock.v, pick, "salt"), lease, day, clock };
}
test("one month of rent, paid once, and only when the partner confirms", () => {
  const { H, K, lease } = setup(); assert.equal(H.owed(lease), 90_000); assert.equal(K.pass("Zed", lease).why, "not_allowed"); const code = K.pass("Nadia", lease).code!; assert.match(code, /^\d{8}$/);
  assert.equal(K.enter(code).why, "closed"); assert.equal(K.open("Nadia").why, "not_allowed"); K.open("mia"); assert.ok(K.enter(code).ok); assert.deepEqual(K.shows(), { place: "River House · A1", currency: "EUR", due: 90_000, state: null, paid: 0 });
  assert.equal(K.pay(false).why, "offline"); const id = K.pay(true).id!; assert.equal(K.pay(true).why, "already"); assert.ok(K.busy()); assert.equal(H.owed(lease), 90_000, "nothing counts before the partner's yes");
  H.answer(id, true); assert.equal(K.shows()!.state, "confirmed"); assert.equal(H.owed(lease), 0); assert.equal(K.pay(true).why, "nothing"); K.end(); assert.equal(K.shows(), null); assert.equal(K.enter(code).why, "code", "a code works once");
});
test("a refused payment can be tried again; a code ends with its day and when a new one is made; guessing is stopped", () => {
  const { H, K, lease, day, clock } = setup(); K.open("mia"); const old = K.pass("Nadia", lease).code!, code = K.pass("Nadia", lease).code!; if (old !== code) assert.equal(K.enter(old).why, "code"); assert.ok(K.enter(code).ok); H.answer(K.pay(true).id!, false); assert.equal(K.shows()!.state, "failed"); assert.ok(K.pay(true).ok); K.end();
  const next = K.pass("Nadia", lease).code!; day.v = "2027-03-11"; assert.equal(K.enter(next).why, "closed", "staff open it each day"); K.open("mia"); assert.equal(K.enter(next).why, "code"); for (let i = 0; i < 3; i++) K.enter("00000000"); assert.equal(K.enter("00000000").why, "wait"); const good = K.pass("Nadia", lease).code!; assert.equal(K.enter(good).why, "wait"); clock.v += 61_000; assert.ok(K.enter(good).ok);
});
test("the screen and the paper never show a name", () => {
  const s = rkSample(() => 1_000_000, pick, "Sample place", "EUR", 100), V = new RentKioskView(s.K, () => 1_000_000); V.input("rk:code", s.pass()); V.act("rk:go", true); let h = V.html(L); assert.match(h, /45000 EUR/); assert.match(V.html({ ...L, online: false }), /disabled/); V.act("rk:pay", true); assert.match(V.html(L), /kg_rent_tap/); assert.equal(V.slip(L, "x"), null);
  s.answer(true); h = V.html(L) + V.slip(L, "x")!.join(" "); assert.match(h, /kg_rent_paid 45000 EUR/); assert.ok(!/leo|mia/i.test(h)); V.clear(); assert.match(V.html(L), /rk-code/);
});
