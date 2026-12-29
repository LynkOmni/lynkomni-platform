import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveCourseShop } from "../src/academyshop.js";
import { LiveSaver, stStart } from "../src/savertool.js";
import type { SdFact } from "../src/saverdoor.js";
import { saverDoor } from "../src/saverdoor.js";

const AREA = "lynkacademy.courses", D = "2027-02-01";
function shop(on = true) {
  const S = new LiveSaver({ country: "", tier: "pro", practice: true, role: () => "owner", ceiling: 2500 }), seen = new Map<string, number>();
  S.keep(D, "o", stStart(AREA, "r1", "Learn more")); S.effect(D, "o", "r1", []); if (on) assert.equal(S.switchOn(D, "o", "r1", S.fullRate(AREA)), "");                    // 2 = 10%, 3 = 15%
  const A = new LiveCourseShop({ open: () => ({ ok: true }), seen: (p, c) => seen.get(p + c) ?? 0, close: () => undefined });
  const told: SdFact[] = []; const door = saverDoor(() => S, AREA, (f) => { told.push(f); }); A.saver = () => door;
  const offer = (seller: string, title: string, price: number): string => { const id = A.list(seller, { course: title, title, about: "About it", currency: "EUR", price, previews: 9, words: true, rights: true }).id!; A.offer(id)!.state = "on_sale"; return id; };
  const buy = (who: string, id: string, day = D, o = {}): string => { const r = A.buy(who, id, A.price(who, id, day, (o as { kind?: "seats" }).kind, (o as { places?: number }).places).amount, day, o); assert.ok(r.ok, r.why); A.answer(r.id!, true, "p", day); return r.id!; };
  return { S, A, told, seen, offer, buy, amount: (id: string): number => A.order(id)!.amount };
}
test("the second and the third course of a month cost less, and next month starts again", () => {
  // 100.00 each: one 100.00; two 180.00, so 80.00 more; three 255.00, so 75.00 more; in March 100.00 again
  const x = shop(), [a, b, c] = ["Bread", "Cakes", "Pasta"].map((t) => x.offer("rosa", t, 10_000)) as [string, string, string];
  assert.deepEqual([x.buy("ben", a), x.buy("ben", b), x.buy("ben", c)].map(x.amount), [10_000, 8_000, 7_500]); assert.equal(x.A.price("ben", x.offer("rosa", "Soup", 10_000), "2027-03-01").amount, 10_000);
  assert.equal(x.A.price("ben", x.offer("omar", "Tea", 10_000), D).amount, 10_000); assert.equal(x.A.price("cara", a, D).amount, 10_000);                                                    // another seller or another buyer never counts
});
test("given back: what all cost less the price of what is kept, exact to the end", () => {
  // 255.00 paid; the first back leaves two at 180.00: 75.00; the next leaves one at 100.00: 80.00; the last 100.00: 255.00 in all
  const x = shop(), ids = ["Bread", "Cakes", "Pasta"].map((t) => x.buy("ben", x.offer("rosa", t, 10_000))), back = ids.map((id) => { const n = x.A.back(id, D); assert.ok(x.A.askBack("ben", id, D).ok); assert.equal(x.A.refunded(id)!.amount, n); return n; });
  assert.deepEqual(back, [7_500, 8_000, 10_000]); assert.deepEqual(x.A.earned("rosa"), [{ currency: "EUR", sold: 25_500, back: 25_500, share: 0, left: 0 }]);
});
test("seats for staff count one each, and unopened ones go back", () => {
  // four seats at 50.00 with 15% off: 170.00; one opened, three back: 170.00 less 50.00 = 120.00
  const x = shop(), id = x.buy("firm", x.offer("rosa", "Safety", 5_000), D, { kind: "seats", places: 4 }); assert.equal(x.amount(id), 17_000); assert.ok(x.A.giveSeat("firm", id, "p1", D).ok); assert.equal(x.A.back(id, D), 12_000); x.A.askBack("firm", id, D);
  assert.deepEqual(x.told.map((f) => [f.what, f.things.length, f.pays]), [["paid", 4, 17_000], ["back", 1, 12_000]]);
});
test("no rule, a gift, and an old total", () => {
  const x = shop(false), a = x.offer("rosa", "Bread", 10_000), b = x.offer("rosa", "Cakes", 10_000); x.buy("ben", a); assert.equal(x.A.price("ben", b, D).amount, 10_000);
  const y = shop(), c = y.offer("rosa", "Bread", 10_000), d = y.offer("rosa", "Cakes", 10_000); y.buy("ben", c); assert.equal(y.A.price("ben", d, D, "gift").amount, 10_000); assert.equal(y.A.buy("ben", d, 10_000, D).why, "price_changed");
});
