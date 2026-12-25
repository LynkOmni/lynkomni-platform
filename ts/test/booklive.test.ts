/** LynkBooking's engine (section 8): every figure below is worked out by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { LiveBooking, bkAt, bkDate, bkOffset, bkShare } from "../src/booklive.js";
import type { BkAsk } from "../src/booklive.js";

const Z = "Africa/Kigali", at = (d: string, h: number, m = 0, z = Z): number => bkAt(d, h * 60 + m, z);
const PEOPLE = [{ id: "o", role: "owner" }, { id: "m", role: "manager" }, { id: "m2", role: "manager" }, { id: "d", role: "desk" }, { id: "s", role: "staff" }];
function make(start = at("2027-03-01", 6)): { B: LiveBooking; go: (t: number) => void; codes: string[] } {
  let now = start, n = 0; const codes: string[] = [];
  const B = new LiveBooking(PEOPLE, () => now, { code: () => { const c = `CODE${++n}`; codes.push(c); return c; }, digest: (c) => `#${c}` });
  return { B, go: (t) => { now = t; }, codes };
}
const week = (a: number, b: number): [number, number][][] => [0, 1, 2, 3, 4, 5, 6].map((d) => (d === 6 ? [] : [[a, b]]));     // closed on Sunday
function salon() {
  const x = make(), pl = x.B.addPlace("Main street", Z, "o").id!;
  const ann = x.B.addUnit({ place: pl, name: "Ann", kind: "person", hours: week(540, 720), by: "o" }).id!, bob = x.B.addUnit({ place: pl, name: "Bob", kind: "person", hours: week(540, 720), by: "o" }).id!;
  return { ...x, pl, ann, bob };
}

test("a place's own clock: a day with a clock change is worked out right", () => {
  assert.equal(bkOffset(at("2027-03-01", 12), Z), 7200);
  // Berlin goes from UTC+1 to UTC+2 at 02:00 on 28 March 2027: that day is 23 hours long; on 31 October 25 hours
  const B = "Europe/Berlin"; assert.equal(at("2027-03-29", 0, 0, B) - at("2027-03-28", 0, 0, B), 23 * 3600); assert.equal(at("2027-11-01", 0, 0, B) - at("2027-10-31", 0, 0, B), 25 * 3600);
  assert.equal(at("2027-03-28", 2, 30, B), at("2027-03-28", 3, 30, B));                                    // 02:30 does not exist: it is moved on by the jump
  assert.equal(new Date(at("2027-10-31", 2, 30, B) * 1000).toISOString(), "2027-10-31T00:30:00.000Z");     // 02:30 comes twice: the first one
  assert.equal(bkDate(at("2027-03-01", 0, 30), Z), "2027-03-01"); assert.equal(bkShare(333, 1000), 33); assert.equal(bkShare(335, 1000), 34);
});

test("an appointment: free times, my person, breaks and time kept free around it", () => {
  const { B, pl, ann, bob } = salon();
  const s = B.addService({ place: pl, name: "Haircut", way: "time", kind: "appointment", price: 5000, currency: "RWF", minutes: 45, after: 15, step: 30, needs: [[ann, bob]], by: "o" }).id!;
  // open 09:00 to 12:00, 45 minutes, every 30: 09:00, 09:30, 10:00, 10:30, 11:00 (11:30 would end at 12:15)
  const hhmm = (l: number[]): string[] => l.map((t) => new Date((t + 7200) * 1000).toISOString().slice(11, 16));
  assert.deepEqual(hhmm(B.free(s, "2027-03-02", 1)), ["09:00", "09:30", "10:00", "10:30", "11:00"]); assert.deepEqual(B.free(s, "2027-03-07", 1), []);   // a Sunday
  const nine = at("2027-03-02", 9), a: BkAsk = { start: nine, guests: 1, prefer: ann }, h = B.hold(s, a, { customer: "c1", source: "qr" }); assert.ok(h.ok); assert.ok(B.book(h.id!).ok);
  assert.deepEqual(hhmm(B.free(s, "2027-03-02", 1, { prefer: ann })), ["10:00", "10:30", "11:00"]);        // 45 minutes and 15 to clean: Ann is free again at 10:00
  assert.deepEqual(hhmm(B.free(s, "2027-03-02", 1)), ["09:00", "09:30", "10:00", "10:30", "11:00"]);       // Bob still is
  assert.equal(B.hold(s, a, { customer: "c2", source: "qr" }).why, "full");
  assert.ok(B.block({ unit: bob, from: at("2027-03-02", 10), to: at("2027-03-02", 11), why: "break", by: "d" }).ok);
  assert.deepEqual(hhmm(B.free(s, "2027-03-02", 1, { prefer: bob })), ["09:00", "11:00"]);
  assert.deepEqual(B.block({ unit: ann, from: nine, to: nine + 3600, why: "ill", by: "d" }).clash, [h.id]);   // never dropped: a person moves it
  assert.equal(B.addUnit({ place: pl, name: "X", kind: "person", by: "d" }).why, "not_allowed"); assert.equal(B.hold(s, { start: at("2027-02-28", 9), guests: 1 }, { customer: "c", source: "qr" }).why, "past");
});

test("several things as one: a person, a room and a machine, all of them or none", () => {
  const { B, pl, ann, bob } = salon(), room = B.addUnit({ place: pl, name: "Room", kind: "room", by: "o" }).id!, m1 = B.addUnit({ place: pl, name: "Laser", kind: "thing", by: "o" }).id!;
  const s = B.addService({ place: pl, name: "Laser", way: "time", kind: "appointment", price: 100, currency: "USD", minutes: 60, needs: [[ann, bob], [room], [m1]], by: "o" }).id!, t = at("2027-03-02", 9);
  const two = B.addService({ place: pl, name: "Two people", way: "time", kind: "appointment", price: 100, currency: "USD", minutes: 60, needs: [[ann, bob], [ann]], by: "o" }).id!;
  assert.deepEqual(B.get(B.hold(two, { start: at("2027-03-03", 9), guests: 1 }, { customer: "x", source: "qr" }).id!)!.units, [bob, ann]);   // Ann is needed for the second, so Bob takes the first
  const h = B.hold(s, { start: t, guests: 1 }, { customer: "a", source: "qr" }); assert.equal(B.get(h.id!)!.units.length, 3);
  assert.equal(B.hold(s, { start: t + 1800, guests: 1 }, { customer: "b", source: "qr" }).why, "full"); assert.ok(B.hold(s, { start: t + 3600, guests: 1 }, { customer: "b", source: "qr" }).ok);
});

test("nights: seasons, the smallest room that fits, and no room twice in one night", () => {
  const { B, pl } = salon(), r2 = B.addUnit({ place: pl, name: "Double", kind: "room", fits: 2, by: "o" }).id!, r4 = B.addUnit({ place: pl, name: "Family", kind: "room", fits: 4, by: "o" }).id!;
  const s = B.addService({ place: pl, name: "Room", way: "nights", kind: "stay", price: 10000, currency: "USD", needs: [[r2, r4]], rule: "standard", late_bp: 5000, deposit_bp: 3000, seasons: [{ from: "2027-04-02", to: "2027-04-03", days: null, minutes: null, bp: 15000 }], by: "o" }).id!;
  const h = B.hold(s, { date: "2027-04-01", nights: 3, guests: 2 }, { customer: "a", source: "lynkbooking" });
  // 1 April 100.00, 2 and 3 April 150.00 each: 400.00; deposit 30% 120.00; late fee half, 200.00
  assert.deepEqual([h.quote!.total, h.quote!.deposit, h.quote!.late_fee, h.quote!.lines.length], [40000, 12000, 20000, 3]); assert.deepEqual(B.get(h.id!)!.units, [r2]);
  assert.equal(h.quote!.free_until, at("2027-04-01", 15) - 3 * 86400); assert.equal(B.book(h.id!).why, "pay_first");
  assert.ok(B.paid(h.id!, 12000, "p1").code); assert.ok(B.paid(h.id!, 12000, "p1").ok); assert.equal(B.paidIn(B.get(h.id!)!), 12000);
  assert.deepEqual(B.get(B.hold(s, { date: "2027-04-02", nights: 1, guests: 1 }, { customer: "b", source: "qr" }).id!)!.units, [r4]);
  assert.equal(B.hold(s, { date: "2027-04-02", nights: 1, guests: 1 }, { customer: "c", source: "qr" }).why, "full"); assert.ok(B.hold(s, { date: "2027-04-04", nights: 1, guests: 2 }, { customer: "c", source: "qr" }).ok);   // out by 11:00, in from 15:00
});

test("tables: the smallest that fits, two put together, and never more people than seats", () => {
  const { B, pl } = salon(), t = (n: string, f: number): string => B.addUnit({ place: pl, name: n, kind: "table", fits: f, by: "o" }).id!, a = t("A", 2), b = t("B", 4), c = t("C", 4);
  const s = B.addService({ place: pl, name: "Dinner", way: "table", kind: "table", price: 0, currency: "USD", minutes: 90, needs: [[a, b, c]], joins: [[b, c]], by: "o" }).id!, at7 = at("2027-03-05", 19);
  const u = (g: number, who: string): string[] | string => { const h = B.hold(s, { start: at7, guests: g }, { customer: who, source: "own_link" }); return h.ok ? B.get(h.id!)!.units : h.why!; };
  assert.deepEqual(u(2, "x"), [a]); assert.deepEqual(u(7, "y"), [b, c]); assert.equal(u(1, "z"), "full"); assert.equal(u(9, "z"), "full");
});

test("seats, groups, a code and a limit for each person", () => {
  const { B, pl, go } = salon();
  const s = B.addService({ place: pl, name: "Bus", way: "seats", kind: "transport", price: 3000, currency: "RWF", groups: { child: 5000 }, codes: { SPRING: 1000 }, per_person: 3, minutes: 180, by: "o" }).id!, x = B.addSession({ service: s, from: at("2027-03-10", 8), seats: ["1A", "1B", "2A", "2B"], by: "o" }).id!;
  assert.equal(B.hold(s, { session: x, guests: 2, seats: ["1A"] }, { customer: "a", source: "qr" }).why, "choose_seats");
  const h = B.hold(s, { session: x, guests: 3, seats: ["1A", "1B", "2A"], groups: { child: 1 }, code: "SPRING" }, { customer: "a", source: "qr" });
  assert.equal(h.quote!.total, 6750);                                                                      // 2 x 3000 + 1500 = 7500, less 10%
  assert.equal(B.hold(s, { session: x, guests: 1, seats: ["1A"] }, { customer: "b", source: "qr" }).why, "seat_taken"); assert.equal(B.hold(s, { session: x, guests: 1, seats: ["2B"] }, { customer: "a", source: "qr" }).why, "per_person");
  assert.equal(B.hold(s, { session: x, guests: 1, seats: ["2B"], code: "NOPE" }, { customer: "b", source: "qr" }).why, "code");
  assert.deepEqual(B.left(x), { room: 1, seats: ["2B"] }); go(at("2027-03-01", 6, 10)); assert.deepEqual(B.left(x), { room: 4, seats: ["1A", "1B", "2A", "2B"] });     // ten minutes later the hold is over
  assert.equal(B.book(h.id!).why, "hold_over");
});

test("paying: only the provider's answer counts, and a late one keeps the place or is owed back", () => {
  const { B, pl, ann, go } = salon(), s = B.addService({ place: pl, name: "Visit", way: "time", kind: "appointment", price: 8000, currency: "RWF", minutes: 60, needs: [[ann]], cash: false, by: "o" }).id!, t = at("2027-03-02", 9), t0 = at("2027-03-01", 6);
  const a = B.hold(s, { start: t, guests: 1 }, { customer: "a", source: "qr" }).id!; assert.equal(B.book(a).why, "pay_first");
  assert.equal(B.paid(a, 3000, "p1").code, undefined); assert.equal(B.get(a)!.state, "held"); go(t0 + 601); assert.ok(B.paid(a, 5000, "p2").code);     // late, but the place is still free
  const b = B.hold(s, { start: t + 3600, guests: 1 }, { customer: "b", source: "qr" }).id!; go(t0 + 1300);
  const c = B.hold(s, { start: t + 3600, guests: 1 }, { customer: "c", source: "qr" }).id!; const late = B.paid(b, 8000, "p3"); assert.deepEqual([late.why, late.owed_back], ["place_gone", 8000]);
  assert.equal(B.refunded(b, 8001, "r1").why, "too_much"); assert.ok(B.refunded(b, 8000, "r1").ok); assert.equal(B.get(b)!.owed_back, 0); assert.ok(B.paid(c, 9000, "p4").code); assert.equal(B.get(c)!.owed_back, 1000);
});

test("cancelling: the fee is the one shown, and nothing when the business cancels", () => {
  const { B, pl, ann, bob, go } = salon(), t = at("2027-03-10", 9);
  const mk = (rule: "flexible" | "standard" | "fixed"): string => B.addService({ place: pl, name: rule, way: "time", kind: "appointment", price: 10000, currency: "RWF", minutes: 60, needs: [[ann, bob]], rule, late_bp: 2500, by: "o" }).id!;
  const bk = (s: string, h: number, who: string): string => { const i = B.hold(s, { start: t + h * 3600, guests: 1 }, { customer: who, source: "qr" }).id!; B.paid(i, 10000, `p${who}`); return i; };
  const a = bk(mk("flexible"), 0, "a"), b = bk(mk("standard"), 0, "b"), c = bk(mk("fixed"), 1, "c"), d = bk(mk("standard"), 1, "d");
  assert.equal(B.cancel(a, "customer", "b").why, "not_allowed"); go(t - 86400);                              // exactly a day before: Flexible is still free, Standard is not
  assert.deepEqual([B.cancel(a, "customer", "a").fee, B.cancel(b, "customer", "b").fee], [0, 2500]); assert.deepEqual([B.get(a)!.owed_back, B.get(b)!.owed_back], [10000, 7500]);
  assert.deepEqual([B.cancel(c, "customer", "c").fee, B.get(c)!.owed_back], [10000, 0]); assert.deepEqual([B.cancel(d, "business", "d").fee, B.get(d)!.owed_back], [0, 10000]);
  assert.equal(B.cancel(a, "customer", "a").why, "state");
});

test("cash: asked the day before, freed without an answer, and the next person waiting is offered it", () => {
  const { B, pl, ann, go } = salon(), s = B.addService({ place: pl, name: "Visit", way: "time", kind: "appointment", price: 8000, currency: "RWF", minutes: 60, needs: [[ann]], by: "o" }).id!, t = at("2027-03-10", 9), ask = { start: t, guests: 1 };
  const a = B.hold(s, ask, { customer: "a", source: "qr" }).id!; const code = B.book(a).code!; assert.equal(B.wait(s, { start: t + 3600, guests: 1 }, "w1").why, "free_now");
  const w1 = B.wait(s, ask, "w1").id!, w2 = B.wait(s, ask, "w2").id!; assert.equal(B.wait(s, ask, "w1").why, "waiting_already");
  go(t - 86400); assert.deepEqual(B.tick().ask, [a]); assert.deepEqual(B.tick().ask, []); go(t - 43200 - 1); assert.deepEqual(B.tick().released, []);
  go(t - 43200); const x = B.tick(); assert.deepEqual([x.released, x.offers.map((o) => [o.wait, o.customer, o.until])], [[a], [[w1, "w1", t - 43200 + 1800]]]);
  assert.equal(B.hold(s, ask, { customer: "new", source: "qr" }).why, "full");                               // held for the person who waited
  go(t - 43200 + 1800); assert.equal(B.hold(s, ask, { customer: "new", source: "qr" }).why, "full"); const o2 = B.offers(); assert.deepEqual(o2.map((o) => o.wait), [w2]);
  assert.ok(B.book(o2[0]!.booking).ok); B.tick(); assert.equal(B.waits.find((w) => w.id === w2)!.ended, "booked"); assert.equal(B.door(code, pl, "d").answer, "not_valid");
});

test("the door: once, at the right place and time, and a passed-on ticket stops the old one", () => {
  const { B, pl, go, codes } = salon(), other = B.addPlace("Hall 2", Z, "o").id!, s = B.addService({ place: pl, name: "Concert", way: "tickets", kind: "event", price: 20000, currency: "RWF", per_person: 4, minutes: 120, by: "o" }).id!, x = B.addSession({ service: s, from: at("2027-03-10", 20), room: 100, by: "o" }).id!;
  const a = B.hold(s, { session: x, guests: 2 }, { customer: "a", source: "lynkbooking" }).id!, c1 = B.paid(a, 40000, "p").code!;
  assert.equal(B.passOn(a, "a", "z", 40001).why, "too_much"); const c2 = B.passOn(a, "a", "z", 40000).code!; assert.equal(B.get(a)!.customer, "z"); assert.deepEqual(codes, [c1, c2]);
  assert.equal(B.door(c2, pl, "d").answer, "early"); go(at("2027-03-10", 18)); assert.equal(B.door(c1, pl, "d").answer, "not_valid"); assert.equal(B.door(c2, other, "d").answer, "elsewhere"); assert.equal(B.door(c2, pl, "nobody").answer, "not_valid");
  assert.deepEqual(B.door(c2, pl, "d"), { answer: "ok", booking: a, guests: 2, to_pay: 0 }); assert.equal(B.door(c2, pl, "d").answer, "used"); assert.equal(B.door("FAKE", pl, "d").answer, "not_valid");
  assert.ok(!JSON.stringify(B.bookings).includes(`"${c2}"`));                                                // only the digest is kept
});

test("a no-show is marked by the desk, disputed by the customer and settled by someone else", () => {
  const { B, pl, ann, go } = salon(), s = B.addService({ place: pl, name: "Visit", way: "time", kind: "appointment", price: 8000, currency: "RWF", minutes: 60, needs: [[ann]], no_show_bp: 5000, by: "o" }).id!, t = at("2027-03-02", 9);
  const a = B.hold(s, { start: t, guests: 1 }, { customer: "a", source: "qr" }).id!; B.paid(a, 8000, "p"); go(t + 899); assert.equal(B.noShow(a, "m").why, "too_early"); go(t + 900); assert.equal(B.noShow(a, "s").why, "not_allowed");
  assert.equal(B.noShow(a, "m").fee, 4000); assert.equal(B.get(a)!.owed_back, 4000); assert.ok(B.dispute(a, "a").ok); assert.equal(B.settle(a, false, "m").why, "someone_else"); assert.ok(B.settle(a, false, "m2").ok); assert.deepEqual([B.get(a)!.fee, B.get(a)!.owed_back], [0, 8000]);
  assert.deepEqual(B.get(a)!.log.map((l) => l.what), ["held", "confirmed", "no_show", "disputed", "given_back"]);
});

test("without a network: the first one made stands, a clash waits for a manager, and the same list twice changes nothing", () => {
  const { B, pl, ann } = salon(), s = B.addService({ place: pl, name: "Visit", way: "time", kind: "appointment", price: 0, currency: "RWF", minutes: 60, needs: [[ann]], by: "o" }).id!, t = at("2027-03-02", 9), k = (key: string, made: number) => ({ key, service: s, ask: { start: t, guests: 1 }, customer: key, source: "front_desk" as const, t: made, digest: `#${key}` });
  const r = B.join([k("late", 200), k("first", 100)]); assert.deepEqual([r.added.length, r.clashes.length], [1, 1]); assert.equal(B.get(r.added[0]!)!.customer, "first"); assert.equal(B.join([k("first", 100)]).again, 1);
  const c = r.clashes[0]!; assert.equal(B.day(pl, "2027-03-02", "s")!.filter((x) => x.clash).length, 1); assert.equal(B.settleClash(c, "cancel", "d").why, "not_allowed"); assert.equal(B.settleClash(c, { move: { start: t } }, "m").why, "full");
  assert.ok(B.settleClash(c, { move: { start: t + 3600 } }, "m").code); assert.equal(B.get(c)!.clash, null); assert.equal(B.day(pl, "2027-03-02", "nobody"), null); assert.equal("customer" in B.statusFor(c)!, false);
});

test("a request, and another time for the same booking", () => {
  const { B, pl, ann, go } = salon(), s = B.addService({ place: pl, name: "Advice", way: "time", kind: "appointment", price: 6000, currency: "RWF", per: "hour", minutes: 60, needs: [[ann]], approve: true, late_bp: 10000, by: "o" }).id!, t = at("2027-03-05", 9);
  const h = B.hold(s, { start: t, guests: 1, minutes: 90 }, { customer: "a", source: "qr" }); assert.equal(h.quote!.total, 9000);          // an hour and a half
  assert.equal(B.book(h.id!).waits, "business"); assert.equal(B.answer(h.id!, true, "s").why, "not_allowed"); const c = B.answer(h.id!, true, "d").code!;
  const r = B.change(h.id!, { start: t + 1800, minutes: 60 }, "a"); assert.equal(r.more, -3000); assert.notEqual(r.code, c); assert.equal(B.get(h.id!)!.from, t + 1800);                // it may overlap its own old time
  go(t - 3600); assert.equal(B.change(h.id!, { start: t }, "a").why, "too_late"); assert.ok(B.change(h.id!, { start: t }, "d").ok);
});
