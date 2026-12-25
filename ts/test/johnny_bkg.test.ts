/** Johnny's twenty tasks for LynkBooking (BKG-01 to BKG-20): one business or traveller's hard day each, on LynkBooking alone. Sample
 *  figures are invented; every expected figure is worked out by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { LiveBooking, bkAt, bkDate, bkDay, bkMinute } from "../src/booklive.js";
import type { BkAsk, BkService } from "../src/booklive.js";
import { LiveBookingPlus, bpEvents } from "../src/bookplus.js";

const H = 3600, D = 86400, PEOPLE = [{ id: "o", role: "owner" }, { id: "m", role: "manager" }, { id: "d", role: "desk" }, { id: "s", role: "staff" }];
function make(zone: string, date: string, hour = 6) {
  const at = (d: string, h: number, m = 0, z = zone): number => bkAt(d, h * 60 + m, z);
  let now = at(date, hour), n = 0; const codes: string[] = [];
  const doors = { code: () => { const c = `T${++n}`; codes.push(c); return c; }, digest: (c: string) => `#${c}` };
  const B = new LiveBooking(PEOPLE, () => now, doors), X = new LiveBookingPlus(B, doors.digest), pl = B.addPlace("Main", zone, "o").id!;
  const every = (a: number, b: number): [number, number][][] => [0, 1, 2, 3, 4, 5, 6].map(() => [[a, b]]);
  const unit = (name: string, kind: "person" | "room" | "table" | "thing" | "vehicle", fits = 1, h: [number, number][][] | null = null): string => B.addUnit({ place: pl, name, kind, fits, hours: h, by: "o" }).id!;
  const svc = (x: Partial<BkService> & Pick<BkService, "name" | "way" | "kind" | "price">): string => { const r = B.addService({ place: pl, currency: "USD", by: "o", ...x }); assert.ok(r.ok, r.why); return r.id!; };
  const pay = (id: string, ref = `p:${id}`): string | undefined => { const r = B.paid(id, B.get(id)!.quote.total - B.paidIn(B.get(id)!), ref); assert.ok(r.ok, r.why); return r.code; };
  return { B, X, pl, at, every, unit, svc, pay, codes, doors, now: () => now, go: (t: number) => { now = t; } };
}
const src = "own_link" as const, times = (n: number): number[] => [...Array(n).keys()];

test("BKG-01 a wedding party's 18 rooms over a weekend: all of them or none, at the weekend's price", () => {
  const { B, X, unit, svc } = make("Africa/Kigali", "2027-05-01"), rooms = times(20).map((i) => unit(`R${i}`, "room", 2));
  // 11 June 2027 is a Friday; a Saturday night costs half as much again
  const s = svc({ name: "Room", way: "nights", kind: "stay", price: 12000, needs: [rooms], seasons: [{ from: "2027-06-01", to: "2027-08-31", days: [5], minutes: null, bp: 15000 }] });
  const party = X.order(times(18).map(() => ({ service: s, ask: { date: "2027-06-11", nights: 2, guests: 2 } })), "wedding", src);
  assert.deepEqual(party.totals, [{ currency: "USD", total: 540000 }]);                                  // (120.00 + 180.00) x 18 = 5,400.00
  assert.equal(new Set(X.orders[0]!.bookings.flatMap((b) => B.get(b)!.units)).size, 18);
  const other = X.order(times(3).map(() => ({ service: s, ask: { date: "2027-06-12", nights: 1, guests: 1 } })), "club", src); assert.deepEqual([other.why, other.at], ["full", 2]);      // 20 less 18 leaves 2
  assert.equal(B.bookings.filter((b) => b.customer === "club" && b.state === "held").length, 0); assert.ok(X.order(times(2).map(() => ({ service: s, ask: { date: "2027-06-12", nights: 1, guests: 1 } })), "club", src).ok);
});

test("BKG-02 a clinic: doctor, room and machine at once, with cleaning after and a doctor who falls ill", () => {
  const { B, unit, svc, at, every } = make("Africa/Kigali", "2027-03-01"), a = unit("Dr A", "person", 1, every(480, 720)), b = unit("Dr B", "person", 1, every(600, 840)), r1 = unit("Room 1", "room"), r2 = unit("Room 2", "room"), scan = unit("Scanner", "thing");
  const s = svc({ name: "Scan", way: "time", kind: "appointment", price: 9000, minutes: 40, after: 20, step: 20, needs: [[a, b], [r1, r2], [scan]] }), day = "2027-03-02", free = (): string[] => B.free(s, day, 1).map((t) => `${Math.floor(bkMinute(t, "Africa/Kigali") / 60)}:${String(bkMinute(t, "Africa/Kigali") % 60).padStart(2, "0")}`);
  // Dr A 8:00-12:00, Dr B 10:00-14:00: a scan of 40 minutes can start every 20 minutes from 8:00 to 13:20 = 17 starts
  assert.equal(free().length, 17); assert.equal(free().at(-1), "13:20");
  for (const h of [8, 9, 10]) assert.ok(B.book(B.hold(s, { start: at(day, h), guests: 1 }, { customer: `p${h}`, source: src }).id!).ok);
  // one scanner, 40 + 20 minutes each: 8:00 to 11:00 is taken, so the first free start is 11:00: 11:00 to 13:20 = 8 starts
  assert.deepEqual([free().length, free()[0]], [8, "11:00"]);
  const ill = B.block({ unit: a, from: at(day, 8), to: at(day, 12), why: "ill", by: "d" }); assert.equal(ill.clash!.length, B.bookings.filter((x) => x.units.includes(a)).length);
  assert.ok(ill.clash!.length >= 2); const first = ill.clash![0]!, moved = B.change(first, { start: at(day, 12) }, "d"); assert.ok(moved.ok); assert.ok(B.get(first)!.units.includes(b)); assert.ok(free()[0] === "11:00" && !free().includes("12:00"));
});

test("BKG-03 the night the clocks change: a day of 23 hours has 23 starts, one of 25 has 25, and nights still count as nights", () => {
  const { B, unit, svc, at } = make("Europe/Berlin", "2027-03-01"), court = unit("Court", "thing"), room = unit("Room", "room", 2);
  const s = svc({ name: "Hour", way: "thing", kind: "space", price: 100, minutes: 60, step: 60, needs: [[court]] }), n = svc({ name: "Room", way: "nights", kind: "stay", price: 5000, needs: [[room]] });
  assert.equal(B.free(s, "2027-03-28", 1).length, 23); assert.equal(B.free(s, "2027-03-27", 1).length, 24);
  const h = B.hold(n, { date: "2027-03-27", nights: 2, guests: 2 }, { customer: "a", source: src }), b = B.get(h.id!)!; assert.equal(h.quote!.total, 10000);
  assert.equal(b.to - b.from, (2 * 24 - 4 - 1) * H);                                                       // from 15:00 to 11:00 two days later is 44 hours, less the lost one: 43
  assert.equal(at("2027-03-28", 12) - at("2027-03-27", 12), 23 * H); assert.equal(bkDate(b.to, "Europe/Berlin"), "2027-03-29");
});

test("BKG-04 two desks without a network sell the last room twice: the first keeps it, the other is moved, nothing is lost", () => {
  const { B, unit, svc, doors } = make("Africa/Kigali", "2027-03-01"), a = unit("A", "room", 2), c = unit("B", "room", 2), s = svc({ name: "Room", way: "nights", kind: "stay", price: 8000, needs: [[a, c]] }), t0 = B.now();
  const row = (key: string, t: number, date = "2027-03-05"): { key: string; service: string; ask: BkAsk; customer: string; source: "front_desk"; t: number; digest: string } => ({ key, service: s, ask: { date, nights: 1, guests: 1 }, customer: key, source: "front_desk", t: t0 + t, digest: doors.digest(`off-${key}`) });
  const one = B.join([row("east-2", 300), row("east-1", 100)]), two = B.join([row("west-1", 200), row("west-2", 400)]);
  assert.deepEqual([one.added.length, one.clashes.length, two.added.length, two.clashes.length], [2, 0, 0, 2]);
  assert.equal(B.join([row("west-1", 200), row("east-1", 100)]).again, 2); assert.equal(B.door("off-west-1", B.places[0]!.id, "d").answer, "not_valid");
  assert.equal(B.settleClash(two.clashes[0]!, { move: { date: "2027-03-06" } }, "d").why, "not_allowed"); const m = B.settleClash(two.clashes[0]!, { move: { date: "2027-03-06" } }, "m"); assert.ok(m.ok && m.code);
  assert.ok(B.settleClash(two.clashes[1]!, "cancel", "m").ok); assert.equal(B.bookings.filter((b) => b.clash).length, 0); assert.equal(B.bookings.filter((b) => b.state === "confirmed").length, 3); assert.equal(B.door("off-west-1", B.places[0]!.id, "d").answer, "not_valid");   // the code written offline stopped with the move
});

test("BKG-05 a full Saturday: silent guests are freed, and the place goes down the waiting list one by one", () => {
  const { B, unit, svc, at, go } = make("Africa/Kigali", "2027-03-01"), t = unit("Table", "table", 4), s = svc({ name: "Dinner", way: "table", kind: "table", price: 2000, minutes: 90, needs: [[t]] }), eve = at("2027-03-06", 19);
  const h = B.hold(s, { start: eve, guests: 4 }, { customer: "silent", source: src }).id!; assert.ok(B.book(h).ok);
  for (const c of ["w1", "w2", "w3"]) assert.ok(B.wait(s, { start: eve, guests: 2 }, c).ok); assert.equal(B.wait(s, { start: eve, guests: 2 }, "w2").why, "waiting_already");
  go(eve - 24 * H); assert.deepEqual(B.tick().ask, [h]);                                                   // asked a day before, at 19:00 on Friday
  go(eve - 13 * H); assert.equal(B.tick().released.length, 0);                                             // eleven hours without an answer
  go(eve - 12 * H); const a = B.tick(); assert.deepEqual([a.released, a.offers.map((o) => o.customer)], [[h], ["w1"]]); assert.equal(a.offers[0]!.until, eve - 12 * H + 1800);
  go(eve - 12 * H + 1800); const b = B.tick(); assert.deepEqual(b.offers.map((o) => o.customer), ["w2"]); assert.ok(B.leaveWait(B.waits[1]!.id, "w2").ok);
  const c = B.tick(); assert.deepEqual(c.offers.map((o) => o.customer), ["w3"]); assert.equal(B.hold(s, { start: eve, guests: 2 }, { customer: "new", source: src }).why, "full"); assert.ok(B.book(c.offers[0]!.booking).code);
});

test("BKG-06 a sold-out concert: a limit for each person, honest resale, and a chain of tickets where only the last one works", () => {
  const { B, svc, at, pay, pl, go } = make("Africa/Kigali", "2027-03-01"), s = svc({ name: "Concert", way: "tickets", kind: "event", price: 4000, per_person: 4, cash: false }), show = B.addSession({ service: s, from: at("2027-03-20", 20), minutes: 180, room: 10, by: "o" }).id!;
  const buy = (c: string, g: number): string => { const r = B.hold(s, { session: show, guests: g }, { customer: c, source: src }); return r.ok ? r.id! : r.why!; };
  const a = buy("a", 4), c1 = pay(a)!; assert.equal(buy("a", 1), "per_person"); const b = buy("b", 4); pay(b); assert.equal(buy("c", 3), "full"); const c = buy("c", 2); pay(c); assert.equal(B.left(show).room, 0);
  assert.equal(B.passOn(a, "a", "x", 16001).why, "too_much");                                              // 4 x 40.00 = 160.00 was paid
  assert.equal(B.passOn(a, "a", "b", 0).why, "per_person"); const c2 = B.passOn(a, "a", "x", 16000).code!, c3 = B.passOn(a, "x", "y", 10000).code!; assert.equal(B.passOn(a, "x", "z", 1).why, "not_allowed");
  go(at("2027-03-20", 19)); assert.deepEqual([c1, c2, c3].map((k) => B.door(k, pl, "d").answer), ["not_valid", "not_valid", "ok"]); assert.equal(B.door(c3, pl, "d").answer, "used");
});

test("BKG-07 a company's month: what is inside the rules goes, what is above waits, and the bill holds only what is owed", () => {
  const { B, X, unit, svc, pay, at, go } = make("Africa/Kigali", "2027-03-01"), rooms = times(4).map((i) => unit(`R${i}`, "room")), s = svc({ name: "Room", way: "nights", kind: "stay", price: 9000, needs: [rooms], rule: "standard", late_bp: 5000 });
  const co = X.addCompany({ name: "Kivu Ltd", people: ["ann", "ben", "boss"], approvers: ["boss"], free_to: 20000, most: 60000, currency: "USD", kinds: ["stay"] }).id!, h = (who: string, date: string, nights: number): string => B.hold(s, { date, nights, guests: 1 }, { customer: who, source: src }).id!;
  const a = h("ann", "2027-03-10", 2), b = h("ben", "2027-03-15", 3), c = h("ann", "2027-03-20", 1), d = h("boss", "2027-03-25", 3), e = h("ann", "2027-04-02", 1);
  assert.deepEqual([X.forWork(co, a, "ann", "").state, X.forWork(co, c, "ann", "").state, X.forWork(co, e, "ann", "").state], ["approved", "approved", "approved"]);   // 180.00, 90.00, 90.00
  const tb = X.forWork(co, b, "ben", "Site visit"), td = X.forWork(co, d, "boss", "Fair"); assert.deepEqual([tb.state, td.state], ["asked", "asked"]);   // 270.00 each is above 200.00
  assert.ok(X.decide(tb.id!, true, "boss").ok); assert.equal(X.decide(td.id!, true, "boss").why, "someone_else"); for (const x of [a, b, c, e]) pay(x);
  go(at("2027-03-19", 9)); const late = B.cancel(c, "customer", "ann"); assert.deepEqual([late.fee, late.owed_back], [4500, 4500]);
  assert.deepEqual(X.companyMonth(co, "2027-03").map((x) => x.amount), [18000, 4500, 27000]); assert.equal(X.companyMonth(co, "2027-03").reduce((n, x) => n + x.amount, 0), 49500);   // 180.00 + 45.00 + 270.00; April's night is not here, the unanswered trip neither
});

test("BKG-08 a restaurant's evening: the smallest table that fits, two put together, and a kitchen that takes 12 guests at a time", () => {
  const { B, X, unit, svc, at } = make("Africa/Kigali", "2027-03-01"), t2 = times(3).map((i) => unit(`2-${i}`, "table", 2)), t4 = times(2).map((i) => unit(`4-${i}`, "table", 4)), six = unit("6", "table", 6);
  const s = svc({ name: "Dinner", way: "table", kind: "table", price: 0, minutes: 120, step: 30, needs: [[...t2, ...t4, six]], joins: [[t4[0]!, t4[1]!]] }); X.setRules(s, { arrive_max: 12 }, "o");
  const seat = (g: number, h: number, m = 0): string => { const r = B.hold(s, { start: at("2027-03-06", h, m), guests: g }, { customer: `g${B.bookings.length}`, source: src }); return r.ok ? B.get(r.id!)!.units.map((u) => B.unit(u)!.name).join("+") : r.why!; };
  assert.deepEqual([seat(2, 19), seat(8, 19), seat(3, 19)], ["2-0", "4-0+4-1", "too_many_at_once"]);      // 2 + 8 = 10; 3 more would be 13
  assert.deepEqual([seat(2, 19), seat(1, 19)], ["2-1", "too_many_at_once"]);                               // now 12
  assert.deepEqual([seat(3, 19, 30), seat(4, 19, 30), seat(2, 19, 30), seat(1, 20)], ["6", "full", "2-2", "full"]); assert.equal(seat(8, 21), "4-0+4-1");   // the first ones leave at 21:00
});

test("BKG-09 seven friends share a house: parts add up exactly, and when one pays too late everybody's money is owed back", () => {
  const { B, X, unit, svc, go } = make("Africa/Kigali", "2027-03-01"), house = unit("House", "room", 8), s = svc({ name: "House", way: "nights", kind: "stay", price: 100000, needs: [[house]], cash: false }), who = ["a", "b", "c", "d", "e", "f", "g"];
  const h = B.hold(s, { date: "2027-04-01", nights: 1, guests: 7 }, { customer: "a", source: src }).id!, sh = X.share(h, who);
  assert.deepEqual(sh.parts!.map((p) => p.amount), [14286, 14286, 14286, 14286, 14286, 14285, 14285]);     // 1,000.00 / 7 = 142.85 and 5 left over
  for (const p of sh.parts!.slice(0, 6)) assert.ok(X.sharePaid(sh.id!, p.who, p.amount, `r${p.who}`).ok); assert.equal(B.get(h)!.state, "held");
  go(B.now() + 601); B.tick(); const other = B.hold(s, { date: "2027-04-01", nights: 1, guests: 2 }, { customer: "z", source: src }).id!; B.paid(other, 100000, "z1");
  const late = X.sharePaid(sh.id!, "g", 14285, "rg"); assert.deepEqual([late.ok, late.why], [false, "place_gone"]); assert.equal(B.get(h)!.owed_back, 100000); assert.equal(B.get(other)!.state, "confirmed");
  for (const p of sh.parts!) assert.ok(B.refunded(h, p.amount, `back:${p.who}`).ok); assert.equal(B.get(h)!.owed_back, 0); assert.equal(B.refunded(h, 1, "more").why, "too_much");
});

test("BKG-10 one price with everything in it: groups, season, last minute and a code, rounded the same way every time", () => {
  const { B, X, svc, at } = make("Africa/Kigali", "2027-03-01"), s = svc({ name: "Boat", way: "tickets", kind: "tour", price: 3333, groups: { child: 5000, student: 7500 }, seasons: [{ from: "2027-03-01", to: "2027-03-31", days: null, minutes: null, bp: 11000 }], codes: { SPRING: 1000 }, deposit_bp: 2500, late_bp: 5000 });
  X.setLast(s, 2 * D, 1500, "o"); const x = B.addSession({ service: s, from: at("2027-03-02", 10), room: 50, by: "o" }).id!, q = B.quote(s, { session: x, guests: 7, groups: { child: 2, student: 1 }, code: "SPRING" });
  assert.ok(typeof q !== "string");
  // 33.33 x 1.1 = 36.663 -> 36.66; adults 4 x 36.66 = 146.64; child 18.33 x 2 = 36.66; student 27.495 -> 27.50; together 210.80
  // 15% off: 31.62 -> 179.18; 10% off: 17.918 -> 17.92 -> 161.26; deposit 25%: 40.315 -> 40.32; late fee 80.63
  assert.deepEqual(q.lines.map((l) => [l.what, l.amount]), [["guest", 14664], ["guest", 3666], ["guest", 2750], ["offer", -3162], ["code", -1792]]); assert.deepEqual([q.total, q.deposit, q.late_fee], [16126, 4032, 8063]);
  assert.equal(q.lines.reduce((n, l) => n + l.amount, 0), q.total); assert.equal(B.quote(s, { session: x, guests: 2, groups: { child: 3 } }), "groups"); assert.equal(B.quote(s, { session: x, guests: 2, code: "FREE" }), "code");
});

test("BKG-11 the business makes its rules harder: nobody who booked before pays more than was shown", () => {
  const { B, unit, svc, pay, at, go } = make("Africa/Kigali", "2027-03-01"), r = unit("R", "room"), s = svc({ name: "Room", way: "nights", kind: "stay", price: 10000, needs: [[r]], rule: "flexible", late_bp: 2000 }), h = (date: string, c: string): string => { const id = B.hold(s, { date, nights: 1, guests: 1 }, { customer: c, source: src }).id!; pay(id); return id; };
  const before = h("2027-03-10", "a"); Object.assign(B.service(s)!, { rule: "fixed", price: 15000, late_bp: 10000 }); const after = h("2027-03-12", "b");
  go(at("2027-03-09", 14)); assert.deepEqual([B.feeNow(B.get(before)!), B.feeNow(B.get(after)!)], [0, 15000]);   // a day and an hour before 15:00 on the 10th
  go(at("2027-03-09", 16)); assert.deepEqual([B.cancel(before, "customer", "a").fee, B.get(before)!.owed_back], [2000, 8000]); const c = B.cancel(after, "business", "d"); assert.deepEqual([c.fee, c.owed_back], [0, 15000]);
});

test("BKG-12 a journey in four parts: one timeline, the tight change named, and what breaks when the first part falls", () => {
  const { B, X, unit, svc, at } = make("Africa/Kigali", "2027-03-01"), bus = unit("Bus", "vehicle", 40), boat = unit("Boat", "vehicle", 20), room = unit("Room", "room", 2), guide = unit("Guide", "person", 1);
  const ride = svc({ name: "Bus", way: "thing", kind: "transfer", price: 1500, minutes: 150, needs: [[bus]] }), ferry = svc({ name: "Boat", way: "thing", kind: "transfer", price: 2500, minutes: 60, needs: [[boat]] }), stay = svc({ name: "Room", way: "nights", kind: "stay", price: 7000, needs: [[room]] }), walk = svc({ name: "Walk", way: "time", kind: "appointment", price: 3000, minutes: 180, needs: [[guide]] });
  const o = X.order([{ service: ride, ask: { start: at("2027-03-10", 9), guests: 2 } }, { service: ferry, ask: { start: at("2027-03-10", 11, 45), guests: 2 } }, { service: stay, ask: { date: "2027-03-10", nights: 2, guests: 2 } }, { service: walk, ask: { start: at("2027-03-11", 8), guests: 1 } }], "a", "lynkbooking");
  assert.deepEqual(o.totals, [{ currency: "USD", total: 21000 }]);                                         // 15 + 25 + 2 x 70 + 30 = 210.00
  const [b1, b2] = X.orders[0]!.bookings; assert.deepEqual(X.timeline(o.id!)!.trouble, [{ booking: b2, why: "tight", short_min: 15 }]);   // the bus is there at 11:30, the boat leaves 11:45
  assert.deepEqual(X.timeline(o.id!, { [b2!]: 10 })!.trouble, []); B.cancel(b1!, "customer", "a"); assert.deepEqual(X.timeline(o.id!, { [b2!]: 10 })!.trouble.map((t) => [t.booking, t.why]), [[b2, "part_before_gone"]]);
});

test("BKG-13 a pass of ten through a busy month: used, given back, lost to a no-show, and over on its last day", () => {
  const { B, X, unit, svc, at, go } = make("Africa/Kigali", "2027-03-01", 8), c = unit("Coach", "person"), s = svc({ name: "Training", way: "time", kind: "appointment", price: 2000, needs: [[c]], late_bp: 10000, no_show_bp: 10000 }), p = X.sellPass({ name: "Ten", services: [s], uses: 10, days: 30, price: 15000, currency: "USD", customer: "a", by: "d" }).id!; X.passPaid(p, 15000, "r");
  const use = (d: number): string => { const id = B.hold(s, { start: at(bkDay("2027-03-01", d), 10), guests: 1 }, { customer: "a", source: src }).id!; assert.ok(X.usePass(id, p).ok); return id; };
  const l = [1, 2, 3, 4, 5].map(use); assert.equal(X.usesLeft(p), 5); B.cancel(l[4]!, "customer", "a"); assert.equal(X.usesLeft(p), 6);                      // four days before: free, so it comes back
  go(at("2027-03-01", 11)); const late = B.cancel(l[0]!, "customer", "a"); assert.deepEqual([late.fee, late.owed_back, X.usesLeft(p)], [2000, 0, 6]);          // 23 hours before: the use is lost, no money moves
  go(at("2027-03-03", 10, 16)); assert.ok(B.noShow(l[1]!, "d").ok); assert.equal(X.usesLeft(p), 6); go(at("2027-03-03", 11)); const last = B.hold(s, { start: at("2027-03-31", 10), guests: 1 }, { customer: "a", source: src }).id!; assert.equal(X.usePass(last, p).why, "over");   // 30 days from 1 March 8:00 end on 31 March 8:00
  assert.ok(X.usePass(B.hold(s, { start: at("2027-03-30", 10), guests: 1 }, { customer: "a", source: src }).id!, p).ok); assert.equal(X.usesLeft(p), 5); assert.ok(B.bookings.every((b) => b.owed_back === 0));
});

test("BKG-14 a gift of 100.00 spent over three visits and given back once, to the last cent", () => {
  const { B, X, unit, svc, at } = make("Africa/Kigali", "2027-03-01"), c = unit("Spa", "person"), s = svc({ name: "Massage", way: "time", kind: "appointment", price: 3799, needs: [[c]] }), g = X.gift({ amount: 10000, currency: "USD", days: 365, code: "G0" }); X.giftPaid(g.id!, 10000, "r");
  const h = (d: string): string => B.hold(s, { start: at(d, 10), guests: 1 }, { customer: "a", source: src }).id!, a = h("2027-03-02"), b = h("2027-03-10"), d = h("2027-03-11");
  assert.equal(X.useGift(a, "G0", "G1").rest, 6201); assert.equal(X.useGift(b, "G1", "G2").rest, 2402); const last = X.useGift(d, "G2"); assert.deepEqual([last.rest, last.code], [0, undefined]);   // 100.00 - 37.99 = 62.01; - 37.99 = 24.02; 13.97 is still to pay
  assert.equal(B.get(d)!.quote.total - B.paidIn(B.get(d)!), 1397); assert.ok(B.paid(d, 1397, "card").code); assert.equal(B.cancel(d, "customer", "a").owed_back, 3799);
  assert.ok(X.giftBack(d, "G3").ok); assert.equal(X.gifts.at(-1)!.amount, 2402); assert.equal(B.get(d)!.owed_back, 1397); assert.ok(B.refunded(d, 1397, "card-back").ok); assert.equal(X.giftBack(d, "G4").why, "nothing_owed"); assert.equal(X.gifts.filter((x) => x.paid && !x.used).reduce((n, x) => n + x.amount, 0), 2402);
});

test("BKG-15 one company, places in three time zones: each keeps its own day and its own opening hours", () => {
  const { B, go } = make("Africa/Kigali", "2027-03-01"), z: [string, string][] = [["Tokyo", "Asia/Tokyo"], ["Lagos", "Africa/Lagos"], ["New York", "America/New_York"]], hours = times(7).map(() => [[540, 1080] as [number, number]]);
  const made = z.map(([name, zone]) => { const pl = B.addPlace(name, zone, "o").id!, u = B.addUnit({ place: pl, name: `P ${name}`, kind: "person", hours, by: "o" }).id!, s = B.addService({ place: pl, name, way: "time", kind: "appointment", price: 100, currency: "USD", minutes: 60, step: 60, needs: [[u]], by: "o" }).id!; const f = B.free(s, "2027-03-03", 1); assert.equal(f.length, 9); assert.ok(B.book(B.hold(s, { start: f[0]!, guests: 1 }, { customer: "a", source: src }).id!).ok); return { pl, start: f[0]! }; });
  // 9:00 in Tokyo is 0:00 UTC, in Lagos 8:00 UTC, in New York 14:00 UTC
  assert.deepEqual(made.map((m) => new Date(m.start * 1000).toISOString().slice(0, 16)), ["2027-03-03T00:00", "2027-03-03T08:00", "2027-03-03T14:00"]);
  for (const m of made) { assert.equal(B.day(m.pl, "2027-03-03", "d")!.length, 1); assert.equal(B.day(m.pl, "2027-03-02", "d")!.length, 0); } go(made[0]!.start + 4 * H); const ny = B.services[2]!.id; assert.equal(B.free(ny, "2027-03-02", 1).length, 0);   // it is 23:00 on the 2nd in New York
});

test("BKG-16 one flat on three sites: every calendar is read once, nothing echoes, and no name ever leaves", () => {
  const { B, X, unit, svc, pay } = make("Europe/Paris", "2027-03-01"), flat = unit("Flat", "room", 4), s = svc({ name: "Flat", way: "nights", kind: "stay", price: 9000, needs: [[flat]] });
  const day = (uid: string, a: string, b: string, more = ""): string => `BEGIN:VEVENT\r\nUID:${uid}\r\nDTSTART;VALUE=DATE:${a}\r\nDTEND;VALUE=DATE:${b}\r\nSUMMARY:Marie Dupont\r\n${more}END:VEVENT\r\n`, cal = (x: string): string => `BEGIN:VCALENDAR\r\n${x}END:VCALENDAR\r\n`;
  assert.equal(X.readCalendar(flat, "site-a", cal(day("a1", "20270310", "20270313") + day("a2", "20270320", "20270322")), "d").added, 2); assert.equal(X.readCalendar(flat, "site-b", cal(day("b1", "20270315", "20270317")), "d").added, 1);
  const mine = B.hold(s, { date: "2027-03-25", nights: 2, guests: 2 }, { customer: "Paul Martin", source: src }).id!; pay(mine); const forA = X.writeCalendar(flat, "site-a"), ev = [...bpEvents(forA, "Europe/Paris")];
  assert.equal(ev.length, 2); assert.ok(!/Marie|Paul|site-/.test(forA));                                   // site A is told of B's stay and of ours, never of its own
  const back = X.readCalendar(flat, "site-a", cal(day("a1", "20270310", "20270313") + day("a3", "20270326", "20270327")), "d"); assert.deepEqual([back.added, back.gone, back.clash], [1, 1, [mine]]);   // a2 was cancelled there; a3 lies on our stay and is named
  assert.ok(B.hold(s, { date: "2027-03-20", nights: 1, guests: 1 }, { customer: "x", source: src }).ok); assert.equal(B.hold(s, { date: "2027-03-12", nights: 1, guests: 1 }, { customer: "x", source: src }).why, "full"); assert.equal(B.get(mine)!.state, "confirmed");
});

test("BKG-17 at the door of a stadium: copies, guesses, wrong gates and cancelled tickets all stay outside", () => {
  const { B, svc, at, pay, pl, go } = make("Africa/Kigali", "2027-03-01"), other = B.addPlace("Other gate", "Africa/Kigali", "o").id!, s = svc({ name: "Match", way: "seats", kind: "event", price: 1000 }), seats = times(200).map((i) => `A${i + 1}`), x = B.addSession({ service: s, from: at("2027-03-06", 18), minutes: 120, seats, by: "o" }).id!;
  const t = times(50).map((i) => { const id = B.hold(s, { session: x, seats: [`A${i * 2 + 1}`, `A${i * 2 + 2}`], guests: 2 }, { customer: `c${i}`, source: src }).id!; return { id, code: pay(id)! }; });
  assert.equal(B.hold(s, { session: x, seats: ["A1", "A150"], guests: 2 }, { customer: "z", source: src }).why, "seat_taken"); B.cancel(t[0]!.id, "customer", "c0");
  go(at("2027-03-06", 15, 59)); assert.equal(B.door(t[1]!.code, pl, "d").answer, "early"); go(at("2027-03-06", 17)); assert.equal(B.door(t[1]!.code, other, "d").answer, "elsewhere"); assert.equal(B.door(t[1]!.code, pl, "s").answer, "not_valid");
  let in2 = 0; for (const y of t) for (let k = 0; k < 2; k++) { const d = B.door(y.code, pl, "d"); if (d.answer === "ok") in2 += d.guests!; } assert.equal(in2, 98);   // 49 tickets of 2, each once although each was shown twice
  assert.ok(times(5000).every((i) => B.door(`GUESS${i}`, pl, "d").answer === "not_valid")); go(at("2027-03-06", 20)); assert.equal(B.door(t[2]!.code, pl, "d").answer, "used");
});

test("BKG-18 every Tuesday at 18:00 for a year: the hour stays 18:00 through both clock changes", () => {
  const { B, X, unit, svc, at } = make("Europe/Berlin", "2027-01-04"), c = unit("Teacher", "person"), s = svc({ name: "Lesson", way: "time", kind: "appointment", price: 2500, needs: [[c]] }), hol = B.block({ unit: c, from: at("2027-07-01", 0), to: at("2027-08-01", 0), why: "holiday", by: "o" }); assert.ok(hol.ok);
  const r = X.repeat(s, { start: at("2027-01-05", 18), guests: 1 }, { every: 7, times: 52, customer: "a", source: src });                                       // 5 January 2027 is a Tuesday
  assert.equal(r.missed!.length, 4); assert.equal(r.made!.length, 48);                                     // Tuesdays in July: 6, 13, 20, 27
  const l = r.made!.map((id) => B.get(id)!); assert.ok(l.every((b) => bkMinute(b.from, "Europe/Berlin") === 1080)); assert.equal(l.filter((b) => new Date(b.from * 1000).getUTCHours() === 16).length, 27);   // summer time from 30 March to 26 October: 31 Tuesdays, less 4 on holiday = 27
});

test("BKG-19 a no-show that was not one: disputed, settled by someone else, and paid back exactly once", () => {
  const { B, unit, svc, at, pay, go } = make("Africa/Kigali", "2027-03-01"), c = unit("Chair", "person"), s = svc({ name: "Cut", way: "time", kind: "appointment", price: 5000, needs: [[c]], no_show_bp: 6000 }), start = at("2027-03-02", 10), id = B.hold(s, { start, guests: 1 }, { customer: "a", source: src }).id!; pay(id);
  go(start + 899); assert.equal(B.noShow(id, "m").why, "too_early"); go(start + 900); assert.equal(B.noShow(id, "m").fee, 3000); assert.equal(B.get(id)!.owed_back, 2000); assert.ok(B.refunded(id, 2000, "r1").ok);
  assert.equal(B.dispute(id, "b").why, "not_allowed"); go(start + 900 + 14 * D); assert.ok(B.dispute(id, "a").ok); assert.equal(B.settle(id, false, "m").why, "someone_else"); assert.equal(B.settle(id, false, "d").why, "not_allowed"); assert.ok(B.settle(id, false, "o").ok);
  assert.equal(B.get(id)!.owed_back, 3000); for (let i = 0; i < 3; i++) assert.ok(B.refunded(id, 3000, "r2").ok); assert.deepEqual([B.get(id)!.owed_back, B.get(id)!.back.length], [0, 2]); assert.equal(B.settle(id, true, "o").why, "state"); assert.deepEqual(B.get(id)!.log.map((x) => x.what).slice(-3), ["no_show", "disputed", "given_back"]);
});

test("BKG-20 a chain's 500 rooms and 10,000 requests: no room is ever sold twice in one night, and it stays fast", () => {
  const { B, unit, svc } = make("Africa/Kigali", "2027-01-01"), rooms = times(500).map((i) => unit(`R${i}`, "room", i % 5 === 0 ? 4 : 2)), s = svc({ name: "Room", way: "nights", kind: "stay", price: 100, needs: [rooms] });
  let seed = 7; const rnd = (n: number): number => { seed = (seed * 48271) % 2147483647; return seed % n; }, t0 = performance.now(); let sold = 0, full = 0;
  for (let i = 0; i < 10_000; i++) { const r = B.hold(s, { date: bkDay("2027-06-01", rnd(60)), nights: 1 + rnd(6), guests: 1 + rnd(4) }, { customer: `c${i}`, source: src }); if (r.ok) { sold++; if (i % 10 === 0) B.cancel(r.id!, "customer", `c${i}`); else B.book(r.id!); } else { assert.equal(r.why, "full"); full++; } }
  const ms = performance.now() - t0, taken = new Map<string, string>(); let nights = 0;
  // counted again without the engine: each room and night at most once, and never more guests than the room holds
  for (const b of B.bookings) if (b.state === "confirmed") { assert.ok(B.unit(b.units[0]!)!.fits >= b.guests); for (let k = 0; k < b.ask.nights!; k++) { const key = `${b.units[0]}|${bkDay(b.ask.date!, k)}`; assert.ok(!taken.has(key), key); taken.set(key, b.id); nights++; } }
  assert.equal(sold + full, 10_000); assert.ok(full > 0 && nights > 20_000 && nights <= 500 * 65); assert.ok(ms < 10_000, `${Math.round(ms)} ms`);
});
