import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooking, bkAt } from "../src/booklive.js";
import { LiveSaver, stStart } from "../src/savertool.js";
import type { SdFact } from "../src/saverdoor.js";
import { saverDoor } from "../src/saverdoor.js";

const AREA = "lynkbooking.visit", Z = "Africa/Kigali", at = (d: string, h: number): number => bkAt(d, h * 60, Z), D = "2027-03-01";
function place(on = true) {
  let n = 0; const B = new LiveBooking([{ id: "o", role: "owner" }], () => at(D, 6), { code: () => `C${++n}`, digest: (c) => `#${c}` });
  const S = new LiveSaver({ country: "", tier: "pro", practice: true, role: () => "owner", ceiling: 2500 }); S.keep(D, "o", stStart(AREA, "r1", "Whole visit")); S.effect(D, "o", "r1", []); if (on) assert.equal(S.switchOn(D, "o", "r1", S.fullRate(AREA)), "");      // 2 = 5%, 3 = 10%
  const told: SdFact[] = []; B.saver = saverDoor(() => S, AREA, (f) => { told.push(f); });
  const pl = B.addPlace("Lake House", Z, "o").id!, room = (name: string): string => B.addUnit({ place: pl, name, kind: "person", hours: [0, 1, 2, 3, 4, 5, 6].map(() => [[480, 1200]]), by: "o" }).id!;
  const svc = (name: string, price: number, more = {}): string => { const r = B.addService({ place: pl, name, way: "time", kind: "appointment", price, currency: "EUR", needs: [[room(name)]], by: "o", ...more }); assert.ok(r.ok, r.why); return r.id!; };
  const book = (s: string, day: string, h: number, who = "ama", code?: string): string => { const x = B.hold(s, { start: at(day, h), guests: 1, ...(code ? { code } : {}) }, { customer: who, source: "own_link" }); assert.ok(x.ok, x.why); const y = B.paid(x.id!, x.quote!.total, `p-${x.id}`); assert.ok(y.ok, y.why); return x.id!; };
  return { B, told, svc, book, total: (id: string): number => B.get(id)!.quote.total };
}
test("the parts of one visit cost less together, and another day or another customer never counts", () => {
  // 100.00 each: 100.00; two at 5% off are 190.00, so 90.00; three at 10% off are 270.00, so 80.00
  const x = place(), [a, b, c] = [x.svc("Massage", 10_000), x.svc("Sauna", 10_000), x.svc("Lunch", 10_000)], ids = [x.book(a!, "2027-03-02", 9), x.book(b!, "2027-03-02", 11), x.book(c!, "2027-03-02", 13)];
  assert.deepEqual(ids.map(x.total), [10_000, 9_000, 8_000]); const l = x.B.get(ids[2]!)!.quote.lines.at(-1)!; assert.deepEqual([l.what, l.n, l.amount], ["saver", 3, -2_000]);
  assert.equal(x.total(x.book(a!, "2027-03-05", 9)), 10_000); assert.equal(x.total(x.book(b!, "2027-03-02", 14, "ben")), 10_000);
});
test("giving back a part: the parts that stay cost more, exact to the end", () => {
  // 270.00 paid; two that stay cost 190.00: 80.00 back; then one stays at 100.00: 90.00; then 100.00: 270.00 in all
  const x = place(), ids = ["Massage", "Sauna", "Lunch"].map((n, i) => x.book(x.svc(n, 10_000), "2027-03-02", 9 + 2 * i)), back = ids.map((id) => { const kept = x.B.keptNow(x.B.get(id)!), paid = x.B.paidIn(x.B.get(id)!), r = x.B.cancel(id, "customer", "ama"); assert.equal(r.owed_back, paid - kept); return r.owed_back!; });
  assert.deepEqual(back, [8_000, 9_000, 10_000]);
});
test("when the business cancels, everything paid goes back; a full fee is never more than the price", () => {
  const x = place(), a = x.book(x.svc("Massage", 10_000), "2027-03-02", 9); x.book(x.svc("Sauna", 10_000), "2027-03-02", 11); assert.equal(x.B.cancel(a, "business", "o").owed_back, 10_000);
  const y = place(), s = y.book(y.svc("Show", 10_000, { rule: "fixed" }), "2027-03-02", 9); y.book(y.svc("Sauna", 10_000), "2027-03-02", 11); assert.equal(y.B.cancel(s, "customer", "ama").owed_back, 0);
});
test("a bigger code wins, never both; without a rule nothing changes", () => {
  const x = place(), codes = { codes: { SPRING: 2000 } }; x.book(x.svc("Massage", 10_000), "2027-03-02", 9); assert.equal(x.total(x.book(x.svc("Sauna", 10_000, codes), "2027-03-02", 11, "ama", "SPRING")), 8_000);          // 20% is more than 5% of two
  const y = place(false); y.book(y.svc("Massage", 10_000), "2027-03-02", 9); assert.equal(y.total(y.book(y.svc("Sauna", 10_000), "2027-03-02", 11)), 10_000);
});
test("the cloud hears what was paid and what came back, each once, with the parts it belongs with", () => {
  const x = place(), a = x.book(x.svc("Massage", 10_000), "2027-03-02", 9), b = x.book(x.svc("Sauna", 10_000), "2027-03-02", 11); x.B.cancel(a, "customer", "ama");
  assert.deepEqual(x.told.map((f) => [f.what, f.ref, f.rest, f.things.map((y) => y.price), f.pays, f.saver]), [["paid", a, [], [10_000], 10_000, false], ["paid", b, [a], [10_000], 9_000, true], ["back", a, [b], [], 9_000, false]]);
});
