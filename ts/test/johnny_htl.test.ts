/** Johnny's hotel tasks for LynkBooking (blueprint 64.12.10 and the 510 tasks), on LynkBooking alone. Houses, people and prices are invented; every
 *  expected figure is worked out by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { LiveBooking, bkAt, bkDate, bkDay } from "../src/booklive.js";
import type { BkAsk, BkService } from "../src/booklive.js";
import { LiveBookingPlus } from "../src/bookplus.js";
import { LiveFind } from "../src/bookfind.js";
import { LiveHotel, htPlaceAll } from "../src/hotellive.js";
import type { HtJob, HtTax } from "../src/hotellive.js";
import { HotelGuard, hgFar } from "../src/hotelguard.js";

const H = 3600, D = 86400, PEOPLE = [{ id: "o", role: "owner" }, { id: "m", role: "manager" }, { id: "d", role: "desk" }, { id: "s", role: "staff" }, { id: "s2", role: "staff" }], ZONE = "Africa/Kigali", times = (n: number): number[] => [...Array(n).keys()];
function make(date: string, hour = 9, zone = ZONE) {
  let now = bkAt(date, hour * 60, zone), n = 0; const doors = { code: () => `T${++n}`, digest: (c: string) => `#${c}` }, B = new LiveBooking(PEOPLE, () => now, doors), X = new LiveBookingPlus(B, doors.digest), T = new LiveHotel(B), pl = B.addPlace("House", zone, "o").id!;
  const rooms = (k: number, name = "R", fits = 2, place = pl): string[] => times(k).map((i) => B.addUnit({ place, name: `${name}${i + 1}`, kind: "room", fits, by: "o" }).id!);
  const kind = (name: string, units: readonly string[], price: number, x: Partial<BkService> = {}): string => { const r = B.addService({ place: pl, name, way: "nights", kind: "stay", price, currency: "USD", needs: [units], by: "o", ...x }); assert.ok(r.ok, r.why); return r.id!; };
  const book = (s: string, a: BkAsk, who = "g", pay = false): string => { const h = B.hold(s, a, { customer: who, source: "own_link" }); assert.ok(h.ok, h.why); const r = pay ? B.paid(h.id!, h.quote!.total, `p:${h.id}`) : B.book(h.id!); assert.ok(r.ok, r.why); return h.id!; };
  const at = (d: string, h: number, m = 0): number => bkAt(d, h * 60 + m, zone), go = (d: string, h: number, m = 0): void => { now = at(d, h, m); }, enter = (id: string): void => { const b = B.get(id)!; now = Math.max(now, b.from); assert.ok(B.selfIn(id, b.customer).ok); };
  return { B, X, T, pl, rooms, kind, book, at, go, enter, pass: (s: number) => { now += s; }, now: () => now };
}
const tax = (name: string, how: HtTax["how"], amount: number, x: Partial<HtTax> = {}): Omit<HtTax, "id"> => ({ name, how, amount, from: "2020-01-01", to: null, free_under: 0, most_nights: null, counts: "night", ...x });

test("HTL-01 a fake hotel with stolen photos never reaches a guest", () => {
  let now = 1_800_000_000; const G = new HotelGuard(() => now), real = G.open({ owner: "ann", place: "Lake House", payout: "acc1", address: "1 Lake Rd", prints: ["00ff00ff00ff00ff", "123456789abcdef0"] }).id!, all = ["person", "right_to_let", "address", "payout_name", "place_seen", "pictures"] as const;
  for (const c of all) { assert.deepEqual(G.shown(), []); assert.ok(G.passed(real, c, "partner").ok); } assert.deepEqual(G.shown(), [real]);                    // only after the sixth of six checks
  // the thief crops the photo: 3 of 64 bits differ, and 10 or fewer means the same picture
  assert.equal(hgFar("00ff00ff00ff00ff", "00ff00ff00ff00f8"), 3); const fake = G.open({ owner: "zed", place: "Lake House 2", payout: "acc9", address: "9 Hill Rd", prints: ["00ff00ff00ff00f8"] }).id!; assert.deepEqual([G.listings[1]!.state, G.listings[1]!.why], ["please_check", "same_picture"]);
  for (const c of all) G.passed(fake, c, "partner"); assert.deepEqual(G.shown(), [real]); assert.equal(G.passed(fake, "person", "zed").ok, false); G.looked(fake, false, "lynk1"); assert.deepEqual([G.listings[1]!.state, G.shown()], ["paused", [real]]);
  const same = G.open({ owner: "yan", place: "Villa", payout: "acc1", address: "5 Sea Rd", prints: ["ffffffffffffffff"] }).id!; assert.equal(G.listings[2]!.why, "same_payout"); assert.ok(!G.shown().includes(same));
  now += 100; assert.ok(G.reported(real).ok); assert.deepEqual(G.shown(), []); G.looked(real, true, "lynk1"); assert.deepEqual(G.shown(), [real]); now += 365 * D; assert.equal(G.due()[0]!.checks.length, 6);
});
test("HTL-02 a stolen hotel sign-in: no guest gets a payment link, and no money moves elsewhere", () => {
  let now = 1_800_000_000; const G = new HotelGuard(() => now), id = G.open({ owner: "ann", place: "Lake House", payout: "acc1", address: "1 Lake Rd", prints: ["00ff00ff00ff00ff"] }).id!; for (const c of ["person", "right_to_let", "address", "payout_name", "place_seen", "pictures"] as const) G.passed(id, c, "partner");
  assert.equal(G.signedIn("ann", "phone").known, true); now += 90 * D; assert.equal(G.signedIn("ann", "thief").known, false);
  for (const t of ["Your booking is not safe, pay here: lakehouse-pay.example/now", "Send me your card 4242 4242 4242 4242", "Write to me at desk@lake.example"]) assert.equal(G.mayWrite(t).ok, false, t); assert.equal(G.mayWrite("Breakfast is from 7 to 10. See you on Friday.").ok, true);
  assert.equal(G.ask(id, "payout", "thief-acc", "ann", "thief").why, "new_device"); now += 3 * D; assert.ok(G.ask(id, "payout", "thief-acc", "ann", "thief").ok);                   // after three days it may ask, and then waits three more
  now += 3 * D - 1; assert.deepEqual(G.tick(), []); assert.ok(G.stop(id).ok); now += 9 * D; assert.deepEqual(G.tick(), []); assert.equal(G.listings[0]!.payout, "acc1");              // the owner stopped it in time
  G.ask(id, "payout", "acc2", "ann", "phone"); now += 3 * D; assert.deepEqual(G.tick(), [id]); assert.deepEqual([G.listings[0]!.state, G.shown()], ["checking", []]); G.passed(id, "payout_name", "partner"); assert.deepEqual(G.shown(), [id]);        // a new account is checked again before anyone books
});
test("HTL-03 five taxes and fees over two tax years: the first price is the bill", () => {
  const w = make("2026-12-01"), s = w.kind("Double", w.rooms(2, "R", 4), 10000);
  assert.ok(w.T.setTaxes(w.pl, [tax("VAT", "share", 1800, { to: "2026-12-31" }), tax("VAT 2027", "share", 2000, { from: "2027-01-01" }), tax("City tax", "guest_night", 150, { free_under: 12 }), tax("Cleaning", "stay", 2500), tax("Resort fee", "night", 300)], "o").ok);
  // 29 December, 5 nights: 3 in 2026 and 2 in 2027. VAT 18% of 300.00 = 54.00; 20% of 200.00 = 40.00; city tax 2 grown-ups x 5 x 1.50 = 15.00; cleaning 25.00; resort 5 x 3.00 = 15.00
  const a: BkAsk = { date: "2026-12-29", nights: 5, guests: 3, young: [8] }, q = w.B.quote(s, a); assert.ok(typeof q !== "string"); assert.deepEqual(q.lines.filter((l) => l.what === "tax").map((l) => [l.tag, l.amount]), [["VAT", 5400], ["VAT 2027", 4000], ["City tax", 1500], ["Cleaning", 2500], ["Resort fee", 1500]]); assert.equal(q.total, 64900);
  const id = w.book(s, a, "g", true); w.enter(id); w.T.open(id, "d"); const b = w.T.bill(id); assert.deepEqual([b.total, b.left], [64900, 0]);
});
test("HTL-04 the guest is at the desk and no room is left", () => {
  const w = make("2027-03-01"), s = w.kind("Room", w.rooms(1), 10000), id = w.book(s, { date: "2027-03-05", nights: 3, guests: 2 }, "g", true); w.go("2027-03-05", 21);
  const r = w.T.noRoom(id, { name: "Hill Hotel", price: 36000, ride: 1500, currency: "USD" }, "d"); assert.deepEqual([r.guest_pays, r.house_pays, r.owed_back], [30000, 7500, 30000]);           // the guest pays 300.00 there as booked, gets 300.00 back here; the house pays 60.00 + 15.00
  assert.equal(r.guest_pays! + r.house_pays!, 36000 + 1500); assert.equal(w.B.get(id)!.fee, 0);
  const v = make("2027-03-01"), t = v.kind("Room", v.rooms(1), 10000), j = v.book(t, { date: "2027-03-05", nights: 3, guests: 2 }, "g"); assert.deepEqual([v.T.noRoom(j, { name: "Inn", price: 24000, ride: 1000, currency: "USD" }, "d")].map((x) => [x.guest_pays, x.house_pays]), [[24000, 1000]]);        // cheaper there: the guest pays the lower price
});
test("HTL-05 the flight is cancelled at night: the hotel, the transfer and dinner follow", () => {
  const w = make("2027-04-01"), hotel = w.kind("Room", w.rooms(3), 9000, { rule: "flexible", late_bp: 5000 }), car = w.B.addUnit({ place: w.pl, name: "Car", kind: "vehicle", fits: 4, by: "o" }).id!, table = w.B.addUnit({ place: w.pl, name: "Table", kind: "table", fits: 4, by: "o" }).id!;
  const ride = w.B.addService({ place: w.pl, name: "Ride", way: "thing", kind: "transfer", price: 3000, currency: "USD", minutes: 60, needs: [[car]], rule: "flexible", by: "o" }).id!, dinner = w.B.addService({ place: w.pl, name: "Dinner", way: "table", kind: "table", price: 0, currency: "USD", minutes: 90, needs: [[table]], rule: "flexible", by: "o" }).id!, flightLeg = w.B.addService({ place: w.pl, name: "Flight", way: "thing", kind: "transfer", price: 0, currency: "USD", minutes: 120, needs: [[w.B.addUnit({ place: w.pl, name: "Seat", kind: "thing", fits: 2, by: "o" }).id!]], by: "o" }).id!;
  // the flight lands on 10 April at 18:00; ride 19:00, hotel from 15:00 for 3 nights, dinner 21:00
  const f = w.book(flightLeg, { start: w.at("2027-04-10", 16), guests: 2 }), r = w.book(ride, { start: w.at("2027-04-10", 19), guests: 2 }), h = w.book(hotel, { date: "2027-04-10", nights: 3, guests: 2 }), d = w.book(dinner, { start: w.at("2027-04-10", 21), guests: 2 }), F = new LiveFind(w.B); w.go("2027-04-08", 23);
  const broke = F.broken([f, r, h, d], f, w.at("2027-04-11", 18)); assert.deepEqual(broke.map((x) => x.booking).sort(), [d, r].sort());                                    // it lands a day later at 18:00: ride and dinner no longer fit; the room is kept for a late guest
  assert.ok(w.B.change(r, { start: w.at("2027-04-11", 19) }, "g").ok); assert.ok(w.B.change(d, { start: w.at("2027-04-11", 21) }, "g").ok); const m = w.B.change(h, { date: "2027-04-11", nights: 2 }, "g"); assert.deepEqual([m.ok, m.more], [true, -9000]);     // the guest asks for one night less, still free: 90.00 less
  assert.deepEqual([r, h, d].map((x) => bkDate(w.B.get(x)!.from, ZONE)), ["2027-04-11", "2027-04-11", "2027-04-11"]);
});
test("HTL-07 a week without internet: desk, bills and housekeeping go on, and all agrees afterwards", () => {
  const w = make("2027-05-01"), u = w.rooms(4), s = w.kind("Room", u, 8000), a = w.book(s, { date: "2027-05-02", nights: 7, guests: 2 }, "g1"); w.enter(a); w.T.open(a, "d");
  // two devices worked alone for a week: each sends what it did, one of them twice and in the wrong order
  const items = times(20).map((i) => ({ key: `bar-${i}`, booking: a, kind: "bar" as const, name: "Tea", n: 1, each: 250, by: "d", t: w.at("2027-05-03", 10) + i * H })), made = [{ key: "A1", service: s, ask: { date: "2027-05-04", nights: 2, guests: 2 }, customer: "g2", source: "front_desk" as const, t: w.now() + 50, digest: "#a1" }, { key: "B1", service: s, ask: { date: "2027-05-04", nights: 2, guests: 1 }, customer: "g3", source: "front_desk" as const, t: w.now() + 40, digest: "#b1" }]; w.go("2027-05-08", 12);
  for (const x of [...items, ...items].reverse()) assert.ok(w.T.add(x).ok); assert.deepEqual([w.B.join(made).added.length, w.B.join(made).again], [2, 2]); assert.equal(w.T.bill(a).total, 7 * 8000 + 20 * 250);                         // 560.00 + 50.00
  w.T.room(u[0]!, "dirty", "s", w.at("2027-05-05", 9)); w.T.room(u[0]!, "clean", "s", w.at("2027-05-05", 11)); w.T.room(u[0]!, "dirty", "s2", w.at("2027-05-04", 9)); assert.equal(w.T.rooms.get(u[0]!)!.state, "clean");           // an older word that comes later changes nothing
  assert.equal(w.T.pay({ key: "c1", booking: a, who: "guest", way: "cash", amount: 61000, by: "d" }).ok, true); w.T.pay({ key: "c1", booking: a, who: "guest", way: "cash", amount: 61000, by: "d" }); assert.equal(w.T.bill(a).left, 0);
});
test("HTL-08 a conference of 400: rooms for all or none, 30 late changes, and two bills that never mix", () => {
  const w = make("2027-01-10"), one = w.kind("Single", w.rooms(260, "S", 1), 7000), two = w.kind("Double", w.rooms(180, "D", 2), 10000), ask = { date: "2027-02-01", nights: 2 };
  assert.equal(w.T.group({ name: "Too many", company: "acme", rooms: [{ service: one, ask: { ...ask, guests: 1 }, count: 260 }, { service: two, ask: { ...ask, guests: 2 }, count: 181 }], route: {}, source: "own_link", by: "d" }).at, 440); assert.equal(w.T.freeOn(one, "2027-02-01"), 260);
  const g = w.T.group({ name: "Doctors", company: "acme", rooms: [{ service: one, ask: { ...ask, guests: 1 }, count: 240 }, { service: two, ask: { ...ask, guests: 1 }, count: 160 }], route: { room: "company", tax: "company", food: "company" }, source: "own_link", by: "d" }).id!, G = w.T.groups[0]!; assert.equal(G.bookings.length, 400);
  G.bookings.forEach((b, i) => assert.ok(w.T.name(g, b, `doc${i}`, "d").ok)); assert.equal(w.T.name(g, G.bookings[1]!, "doc0", "d").why, "already"); for (const i of times(30)) { w.T.name(g, G.bookings[i]!, `new${i}`, "d"); } assert.deepEqual([G.changes, w.T.unnamed(g).length], [30, 0]);
  w.go("2027-02-01", 16); for (const b of G.bookings) { w.B.selfIn(b, "acme"); w.T.open(b, "d"); } w.T.add({ key: "x1", booking: G.bookings[5]!, kind: "bar", name: "Wine", n: 2, each: 900, by: "d" }); w.T.add({ key: "x2", booking: G.bookings[5]!, kind: "food", name: "Lunch", n: 1, each: 1500, by: "d" });
  // rooms 240 x 140.00 + 160 x 200.00 = 33,600.00 + 32,000.00 = 65,600.00; lunch 15.00 for the company; wine 18.00 for the guest
  const all = w.T.bill(G.bookings); assert.deepEqual(all.owes.map((o) => [o.who, o.total]), [["acme", 6_561_500], ["guest", 1800]]); assert.equal(all.total, 6_563_300);
});
test("HTL-10 a guest leaves two nights early: right to the last cent", () => {
  const w = make("2027-06-01"), s = w.kind("Room", w.rooms(1), 9999); w.T.setTaxes(w.pl, [tax("VAT", "share", 1800), tax("City tax", "guest_night", 125)], "o"); w.T.setEarly(w.pl, 5000, "o"); w.pass(60); const id = w.book(s, { date: "2027-06-07", nights: 5, guests: 2 }, "g", true); w.pass(60); w.T.setEarly(w.pl, 9000, "o"); w.enter(id); w.T.open(id, "d");
  // booked: 5 x 99.99 = 499.95; VAT 89.99 (89.991); city tax 5 x 2 x 1.25 = 12.50; together 602.44
  assert.equal(w.B.get(id)!.quote.total, 60244); w.go("2027-06-10", 8); const p = w.T.earlyPrice(id, "2027-06-10")!;
  // slept 3: 299.97; kept half of 199.98 = 99.99 (the share when it was booked, not the later 90%); VAT on what was slept 53.99 (53.9946); city tax 7.50; together 461.45; back 140.99
  assert.deepEqual([p.slept, p.unused, p.keeps, p.quote.total, p.back], [3, 19998, 9999, 46145, 14099]); assert.equal(w.T.leaveEarly(id, "2027-06-10", 14000, "d").why, "changed"); const r = w.T.leaveEarly(id, "2027-06-10", 14099, "d"); assert.equal(r.owed_back, 14099); assert.equal(w.T.bill(id).total, 46145);
  assert.equal(w.B.can(s, { date: "2027-06-10", nights: 2, guests: 2 }), null);                                 // the two nights are on sale again
});
test("HTL-11 damage without proof is refused, with proof it is settled", () => {
  const w = make("2027-07-01"), s = w.kind("Flat", w.rooms(1), 20000), id = w.book(s, { date: "2027-07-03", nights: 2, guests: 2 }, "g", true), b = w.B.get(id)!; w.enter(id); w.go("2027-07-05", 14);
  assert.equal(w.T.claim({ booking: id, amount: 45000, before: null, after: { print: "b", t: w.now() }, by: "d" }).why, "no_proof"); assert.equal(w.T.claim({ booking: id, amount: 45000, before: { print: "a", t: b.from - 30 * D }, after: { print: "b", t: w.now() }, by: "d" }).why, "before_too_old"); assert.equal(w.T.claim({ booking: id, amount: 45000, before: { print: "a", t: b.from - H }, after: { print: "a", t: w.now() }, by: "d" }).why, "same_picture");
  const c = w.T.claim({ booking: id, amount: 45000, before: { print: "a", t: b.from - H }, after: { print: "b", t: w.now() }, by: "m" }).id!; assert.equal(w.T.claimSettle(c, 30000, "o").why, "state"); w.T.claimAnswer(c, "g", false); assert.equal(w.T.claimSettle(c, 30000, "m").why, "someone_else"); assert.equal(w.T.claimSettle(c, 45001, "o").why, "too_much"); assert.ok(w.T.claimSettle(c, 30000, "o").ok);
  assert.deepEqual(LiveHotel.cover(30000, 10000, { most: 100000, own_part: 5000 }), { deposit: 10000, insurer: 15000, guest: 5000 });                    // 300.00: deposit 100.00, the insurer 200.00 less its own part of 50.00
});
test("HTL-14 moving in with 3,000 coming bookings: none lost, none twice", () => {
  const w = make("2027-01-01"), s = w.kind("Room", w.rooms(100), 5000), rows = times(3000).map((i) => ({ ref: `X${i}`, service: s, date: bkDay("2027-02-01", Math.floor(i / 100) * 2), nights: 2, guests: 2, customer: `v:${i}`, total: 9001, paid: i % 3 ? 0 : 9001, made: 1_790_000_000 + i }));
  const bad = w.T.moveIn([...rows, { ...rows[0]!, ref: "bad", total: -1 }, { ...rows[1]!, guests: 1 }], "o"); assert.deepEqual([bad.ok, bad.wrong!.map((x) => x.why), w.B.bookings.length], [false, ["money", "two_different"], 0]);                    // one wrong line and nothing joins
  const r = w.T.moveIn([...rows, rows[7]!, { ...rows[0]!, ref: "extra", made: 1_799_999_999 }], "o"); assert.deepEqual([r.added, r.again, r.clash!.length], [3001, 1, 1]);                       // 3,000 and one for a full night, kept and named
  assert.equal(w.B.bookings.reduce((n, b) => n + b.quote.total, 0), 3001 * 9001); assert.equal(w.B.bookings.reduce((n, b) => n + w.B.paidIn(b), 0), 1001 * 9001); assert.deepEqual(w.B.bookings[0]!.quote.lines.map((l) => l.amount), [4501, 4500]); assert.equal(w.T.moveIn(rows, "o").again, 3000);        // 3,000 / 3 = 1,000 paid, and the extra one is a copy of a paid one
});
test("HTL-15 the night closing finds a missing cash payment and names it", () => {
  const w = make("2027-08-01"), s = w.kind("Room", w.rooms(5), 6000), ids = times(4).map((i) => w.book(s, { date: "2027-08-02", nights: 1, guests: 1 }, `g${i}`)); for (const i of ids) { w.enter(i); w.T.open(i, "d"); } w.go("2027-08-03", 9); w.T.add({ key: "b", booking: ids[2]!, kind: "bar", name: "Water", n: 3, each: 150, by: "d" });
  for (const [k, i] of [0, 1].entries()) w.T.pay({ key: `c${k}`, booking: ids[i]!, who: "guest", way: "cash", amount: 6000, by: "d" }); w.T.pay({ key: "m", booking: ids[3]!, who: "guest", way: "mobile_money", amount: 6000, by: "d" });
  // the till started with 100.00 and holds 284.50: 120.00 in cash is written down, 64.50 is not. Room 3 owes 60.00 + 4.50
  const c = w.T.close(w.pl, "2027-08-03", { start: 10000, counted: 28450 }, "d"); assert.equal(c.difference, 6450); assert.deepEqual(c.look!.map((l) => [l.booking, l.amount, l.why]), [[ids[2], 6450, "unpaid"]]); assert.deepEqual([c.taken, c.waits], [[{ way: "cash", amount: 12000 }], ["m"]]);              // the provider has not confirmed the mobile money
  const v = make("2027-08-01"), t = v.kind("Room", v.rooms(2), 6000), j = v.book(t, { date: "2027-08-02", nights: 1, guests: 1 }); v.enter(j); v.T.open(j, "d"); v.go("2027-08-03", 9); v.T.pay({ key: "z", booking: j, who: "guest", way: "cash", amount: 6000, by: "d" }); const y = v.T.close(v.pl, "2027-08-03", { start: 0, counted: 0 }, "d"); assert.deepEqual([y.difference, y.look![0]!.booking, y.look![0]!.why], [-6000, j, "same_amount"]); assert.equal(v.T.close(v.pl, "2027-08-03", { start: 0, counted: 0 }, "d").why, "already");
});
test("HTL-16 the same room costs less: the guest hears of it only when changing saves money", () => {
  const w = make("2027-09-01"), s = w.kind("Room", w.rooms(3), 10000, { rule: "flexible", late_bp: 5000 }), id = w.book(s, { date: "2027-09-20", nights: 3, guests: 2 }), F = new LiveFind(w.B), S = w.B.service(s)!; assert.equal(F.cheaperNow(id), 0); S.price = 8500; assert.equal(F.cheaperNow(id), 4500);              // 300.00 - 255.00
  w.go("2027-09-20", 9); assert.equal(F.cheaperNow(id), 0);                                                 // now changing would cost half: nothing is offered
  S.price = 12000; w.go("2027-09-02", 9); assert.equal(F.cheaperNow(id), 0);
});
test("HTL-17 a review that was paid for and a rival's false one are both stopped", () => {
  let now = 1_800_000_000; const G = new HotelGuard(() => now), base = { place: "lake", near: ["hill"], t: now, ties: { hill: ["rival"], lake: ["ann"] }, gifts: [{ who: "friend", t: now - 10 * D }, { who: "old", t: now - 31 * D }], same_day: 1 };
  assert.equal(G.review({ ...base, booking: "b1", who: "rival" }), "tied"); assert.equal(G.review({ ...base, booking: "b2", who: "ann" }), "tied"); assert.equal(G.review({ ...base, booking: "b3", who: "friend" }), "paid_for"); assert.equal(G.review({ ...base, booking: "b4", who: "old" }), null); assert.equal(G.review({ ...base, booking: "b5", who: "guest" }), null);
  G.settle("b3", false, "lynk1"); assert.deepEqual(G.held.map((h) => h.settled), [null, null, "kept_back"]); now += 1;
  const w = make("2027-01-01"), s = w.kind("Room", w.rooms(1), 5000), id = w.book(s, { date: "2027-01-02", nights: 1, guests: 1 }); assert.equal(w.X.review(id, 1, "Bad", "g").why, "not_there"); assert.equal(w.X.review(id, 1, "Bad", "rival").why, "not_allowed");                                    // nobody reviews without having stayed
});
test("HTL-19 a month's stay with weekly payment, one of them late", () => {
  const w = make("2027-02-01"), s = w.kind("Flat", w.rooms(1), 3333), id = w.book(s, { date: "2027-03-01", nights: 30, guests: 1 }), p = w.T.plan(id, 7, 3, 1000, "d"); assert.deepEqual(p.parts!.map((x) => x.amount), [23331, 23331, 23331, 23331, 6666]);                  // 30 x 33.33 = 999.90: four weeks of 233.31 and two nights of 66.66
  assert.equal(p.parts!.reduce((n, x) => n + x.amount, 0), 99990); w.enter(id); assert.equal(w.T.planNow(id)!.due, 23331); w.T.planPaid(id, 0, 23331, "r0"); w.go("2027-03-08", 16); assert.equal(w.T.planNow(id)!.due, 23331); w.go("2027-03-11", 14); assert.deepEqual(w.T.planNow(id)!.late, []);           // due 8 March 15:00; three days of grace
  w.go("2027-03-12", 16); assert.deepEqual([w.T.planNow(id)!.late, w.T.planNow(id)!.fee, w.T.planNow(id)!.person], [[{ part: 1, days: 4 }], 1000, false]); w.T.planPaid(id, 1, 23331, "r1"); assert.deepEqual([w.T.planNow(id)!.due, w.T.planNow(id)!.fee], [0, 1000]);                      // the fee shown at the start, once
  w.go("2027-03-22", 16); assert.equal(w.T.planNow(id)!.person, true); assert.equal(w.B.get(id)!.state, "checked_in");                                 // part 3 is 7 days late: a person decides, the stay does not end by itself
});
test("HTL-20 a storm closes a town: 5,000 guests in the right order", () => {
  const w = make("2027-10-01"), u = w.rooms(500), s = w.kind("Room", u, 5000); let k = 0; for (const n of times(10)) for (const _ of u) w.book(s, { date: bkDay("2027-10-10", n), nights: 1, guests: 2 }, `g${k++}`, true); w.go("2027-10-10", 16); for (const b of w.B.bookings.slice(0, 500)) w.B.selfIn(b.id, b.customer);
  const r = w.T.shut(u, w.at("2027-10-10", 18), w.at("2027-10-25", 0), "storm", "o"); assert.deepEqual([r.moved!.length, r.stuck!.length], [0, 5000]); const st = r.stuck!.map((b) => w.B.get(b)!); assert.ok(st.slice(0, 500).every((b) => b.state === "checked_in")); assert.ok(st.slice(500).every((b, i, l) => !i || l[i - 1]!.from <= b.from));      // the 500 already there first, then by the day they come
  for (const b of st.slice(500)) assert.equal(w.B.cancel(b.id, "business", "o").owed_back, 5000); assert.equal(w.B.bookings.reduce((n, b) => n + b.owed_back, 0), 4500 * 5000); assert.equal(r.lost, 5000 * 5000);             // 225,000.00 back to 4,500 guests; 250,000.00 of nights for the insurer
});
test("HTL-21 two hotels become one in the high season", () => {
  const w = make("2027-06-01"), a = w.kind("Double", w.rooms(500, "R"), 9000), p2 = w.B.addPlace("Annex", ZONE, "o").id!, u2 = w.rooms(400, "R", 2, p2), b = w.B.addService({ place: p2, name: "Twin", way: "nights", kind: "stay", price: 7000, currency: "USD", needs: [u2], by: "o" }).id!; let k = 0;
  for (const n of times(10)) { for (const _ of times(350)) w.book(a, { date: bkDay("2027-07-01", n), nights: 1, guests: 2 }, `a${k++}`); for (const _ of times(250)) w.book(b, { date: bkDay("2027-07-01", n), nights: 1, guests: 2 }, `b${k++}`); } const before = w.B.bookings.map((x) => [x.id, x.units[0], x.quote.total]);
  assert.equal(w.T.merge(p2, w.pl, {}, "o").why, "kinds"); const r = w.T.merge(p2, w.pl, { [b]: a }, "o"); assert.deepEqual([r.rooms, r.bookings, r.renamed!.length], [400, 2500, 400]); assert.deepEqual(w.B.bookings.map((x) => [x.id, x.units[0], x.quote.total]), before); assert.equal(before.length, 6000);          // every one of 6,000 keeps its room and price
  assert.equal(w.T.freeOn(a, "2027-07-03"), 900 - 600); assert.equal(new Set(w.B.units.map((x) => x.name)).size, 900);
});
test("HTL-22 one bill: 14 nights, 63 items, a new price on night 6, a company's share and cash", () => {
  const w = make("2027-01-01"), s = w.kind("Suite", w.rooms(1), 12000, { seasons: [{ from: "2027-02-06", to: "2027-12-31", days: null, minutes: null, bp: 12500 }] }), id = w.book(s, { date: "2027-02-01", nights: 14, guests: 1 }); w.enter(id); w.T.open(id, "d");
  // 5 x 120.00 + 9 x 150.00 = 1,950.00; 63 items: 21 of 7.35, 21 of 4.10 and 21 of 12.99 = 154.35 + 86.10 + 272.79 = 513.24
  times(63).forEach((i) => w.T.add({ key: `i${i}`, booking: id, kind: i % 2 ? "bar" : "food", name: "Item", n: 1, each: [735, 410, 1299][i % 3]!, by: "d" })); assert.equal(w.T.bill(id).total, 195000 + 51324);
  // the company pays 70% of each night: 84.00 and 105.00
  for (const x of w.T.items.filter((i) => i.kind === "room")) { const c = Math.round(x.amount * 0.7); assert.ok(w.T.split(x.key, [{ who: "acme", amount: c }, { who: "guest", amount: x.amount - c }], "d").ok); } assert.equal(w.T.split("i0", [{ who: "acme", amount: 700 }], "d").why, "parts");
  // company 5 x 84 + 9 x 105 = 1,365.00; guest 585.00 + 513.24 = 1,098.24, of which 400.00 in cash
  w.T.pay({ key: "p1", booking: id, who: "guest", way: "cash", amount: 40000, by: "d" }); w.T.pay({ key: "p2", booking: id, who: "guest", way: "card", amount: 69824, by: "d" }); w.T.pay({ key: "p3", booking: id, who: "acme", way: "company", amount: 136500, by: "d" }); let l = w.T.bill(id); assert.deepEqual(l.owes.map((o) => [o.who, o.total, o.left]).sort(), [["acme", 136500, 0], ["guest", 109824, 69824]]);        // the card counts only once confirmed
  w.T.pay({ key: "p2", booking: id, who: "guest", way: "card", amount: 69824, by: "d", ref: "prov" }); l = w.T.bill(id); assert.deepEqual([l.left, l.items.length], [0, 14 + 63]);
});
test("HTL-23 280 stranded passengers at 23:30 and 190 free places", () => {
  // 20 families of 4 (2 children each) = 80, 40 couples = 80, 120 alone = 280. The house has 190 single rooms, the inns nearby 60 and 40
  const g = [...times(20).map((i) => ({ id: `f${i}`, size: 4, children: 2 })), ...times(40).map((i) => ({ id: `c${i}`, size: 2 })), ...times(120).map((i) => ({ id: `s${i}`, size: 1 }))], r = htPlaceAll(g, [{ id: "house", rooms: times(190).map(() => 1) }, { id: "inn", rooms: times(60).map(() => 1) }, { id: "lodge", rooms: times(40).map(() => 1) }]), n = (h: string): number => r.placed.filter((p) => p.house === h).reduce((k, p) => k + g.find((x) => x.id === p.id)!.size, 0);
  assert.deepEqual([n("house"), n("inn"), n("lodge"), r.left], [190, 60, 30, []]); assert.equal(new Set(r.placed.map((p) => p.id)).size, 180); assert.ok(r.placed.filter((p) => p.id.startsWith("f")).every((p) => p.house === "house"));                       // 190 + 90 nearby; no family is split, and all of them stay in the first house
});
test("HTL-24 22 cleaners, 310 rooms, 40 late departures and 55 early arrivals", () => {
  const w = make("2027-03-01"), at = (h: number, m = 0): number => w.at("2027-03-02", h, m), jobs: HtJob[] = [...times(55).map((i) => ({ room: `E${i}`, from: at(9), by: at(12), min: 30 })), ...times(215).map((i) => ({ room: `N${i}`, from: at(9), by: at(15), min: 30 })), ...times(40).map((i) => ({ room: `L${i}`, from: at(14), by: at(16), min: 30 }))], staff = times(22).map((i) => ({ who: `w${String(i).padStart(2, "0")}`, from: at(9), to: at(18) }));
  // 9:00 to 15:00 is 12 rounds x 22 = 264 rooms; 55 + 215 = 270 are promised by then, so exactly 6 cannot be. 15:00 to 16:00 holds 44: the 40 late ones all make it
  const r = w.T.cleaning(jobs, staff); assert.deepEqual([r.plan.length, r.none.length, r.late.length], [310, 0, 6]); assert.ok(r.late.every((x) => x.room.startsWith("N"))); assert.equal(new Set(r.plan.map((p) => p.room)).size, 310); assert.ok(r.plan.filter((p) => p.room.startsWith("L")).every((p) => p.start >= at(14) && p.end <= at(16)));
  assert.equal(Math.max(...r.plan.map((p) => p.end)), at(16, 30));                                        // 310 / 22 = 14.1 rounds: the last ends at 16:30
});
test("HTL-25 a burst pipe closes 36 rooms for 9 days: every booking is moved or named", () => {
  const w = make("2027-05-01"), floor = w.rooms(36, "F"), rest = w.rooms(30, "G"), big = w.rooms(4, "Suite", 4), s = w.kind("Double", [...floor, ...rest], 8000); w.kind("Suite", big, 20000);
  for (const i of times(50)) w.book(s, { date: "2027-05-10", nights: 3, guests: 2 }, `g${i}`); const there = w.B.bookings.filter((b) => floor.includes(b.units[0]!)).length, other = 50 - there;
  const r = w.T.shut(floor, w.at("2027-05-09", 12), w.at("2027-05-18", 12), "pipe", "m"), room = 30 - other + 4; assert.equal(there, 36); assert.deepEqual([r.moved!.length, r.stuck!.length], [room, 36 - room]);                              // 30 - 14 = 16 rooms of the same kind and 4 suites: 20 moved, 16 named
  assert.deepEqual([r.moved!.length, r.stuck!.length, r.nights, r.lost], [20, 16, 48, 384000]); assert.ok(w.B.bookings.every((b) => b.state === "confirmed" && b.quote.total === 24000)); assert.equal(new Set(w.B.bookings.filter((b) => !r.stuck!.includes(b.id)).map((b) => b.units[0])).size, 34);            // 16 x 3 nights x 80.00 = 3,840.00 for the insurer
  assert.equal(w.B.can(s, { date: "2027-05-12", nights: 1, guests: 1 }), "full");
});
test("HTL-26 three weeks of price suggestions never leave 60.00 to 140.00, each with its reason", () => {
  const w = make("2027-04-01"), s = w.kind("Room", w.rooms(20), 12500); assert.equal(w.T.suggest(s, "2027-04-02"), null); assert.equal(w.T.setLimits(s, 14000, 6000, "o").ok, false); w.T.setLimits(s, 6000, 14000, "o"); times(21).forEach((d) => times([20, 17, 10, 2][d % 4]!).forEach((i) => w.book(s, { date: bkDay("2027-04-02", d), nights: 1, guests: 1 }, `g${d}-${i}`)));
  const all = times(21).map((d) => w.T.suggest(s, bkDay("2027-04-02", d))!); assert.ok(all.every((x) => x.price >= 6000 && x.price <= 14000 && x.why)); assert.deepEqual(all.slice(0, 4).map((x) => [x.price, x.why, x.full_bp]), [[14000, "top", 10000], [13750, "busy", 8500], [12500, "as_usual", 5000], [10000, "quiet_near", 1000]]);       // 125.00 + 20% = 150.00, stopped at 140.00; + 10%; as it is; - 20%
  w.T.setLimits(s, 11000, 14000, "o"); assert.deepEqual([w.T.suggest(s, "2027-04-05")!.price, w.T.suggest(s, "2027-04-05")!.why], [11000, "bottom"]); assert.equal(w.B.service(s)!.price, 12500);              // nothing changes by itself
});
test("HTL-27 a tourist tax that changes at midnight, children free, seven nights at most", () => {
  const list = (counts: "night" | "arrival"): Omit<HtTax, "id">[] => [tax("Tourist tax", "guest_night", 200, { to: "2027-06-30", free_under: 16, most_nights: 7, counts }), tax("Tourist tax 2", "guest_night", 350, { from: "2027-07-01", free_under: 16, most_nights: 7, counts })], due = (counts: "night" | "arrival", date: string, nights: number, guests: number, young: number[]): number[] => { const w = make("2027-06-01"), s = w.kind("Room", w.rooms(1, "R", 5), 5000); w.T.setTaxes(w.pl, list(counts), "o"); const q = w.B.quote(s, { date, nights, guests, young }); assert.ok(typeof q !== "string"); return q.lines.filter((l) => l.what === "tax").map((l) => l.amount); };
  assert.deepEqual(due("night", "2027-06-27", 10, 4, [9, 15]), [1600, 2100]);                              // two grown-ups: 27 to 30 June 4 x 2 x 2.00; then only 3 more of the seven nights: 3 x 2 x 3.50
  assert.deepEqual(due("arrival", "2027-06-30", 10, 2, []), [2800]); assert.deepEqual(due("night", "2027-07-01", 2, 3, [15]), [1400]); assert.deepEqual(due("night", "2027-06-29", 1, 2, [3, 4]), []);          // by arrival: 7 x 2 x 2.00
});
test("HTL-28 an agent's 50 rooms: unused ones return to sale at the right minute", () => {
  const w = make("2027-01-01"), s = w.kind("Room", w.rooms(80), 6000), a = w.T.agent({ agent: "tours", service: s, rooms: 50, from: "2027-03-01", to: "2027-08-31", release_days: 14, by: "o" }); assert.ok(a.ok); const h = w.T.holds[0]!, night = "2027-05-20", ask = { date: night, nights: 1, guests: 2 };
  for (const i of times(12)) w.book(s, { ...ask, agent: "tours" }, `t${i}`); for (const i of times(30)) w.book(s, ask, `g${i}`); assert.equal(w.B.can(s, ask), "full"); assert.equal(w.B.can(s, { ...ask, agent: "tours" }), null); assert.equal(w.T.kept(h, night), 38);                            // 80 - 50 = 30 for everyone else
  assert.equal(w.T.releases(h, night), w.at("2027-05-06", 0)); w.go("2027-05-05", 23, 59); assert.equal(w.B.can(s, ask), "full"); w.go("2027-05-06", 0); assert.equal(w.B.can(s, ask), null); assert.equal(w.T.freeOn(s, night), 38);                                 // the minute 6 May begins here, 38 rooms are back
  assert.equal(w.B.can(s, { date: "2027-05-19", nights: 2, guests: 2 }), null); assert.equal(w.B.can(s, { date: "2027-05-21", nights: 1, guests: 2 }), null);
});
test("HTL-29 a guest asks to see and delete their data in a dispute and a tax year", () => {
  const w = make("2027-01-01"), s = w.kind("Room", w.rooms(9), 5000, { no_show_bp: 10000 }), past = w.book(s, { date: "2027-01-05", nights: 1, guests: 1 }, "eve", true), gone = w.book(s, { date: "2027-01-06", nights: 1, guests: 1 }, "eve"), never = w.book(s, { date: "2027-01-07", nights: 1, guests: 1 }, "eve", true), next = w.book(s, { date: "2027-06-01", nights: 1, guests: 1 }, "eve");
  w.B.cancel(gone, "customer", "eve"); w.enter(past); w.go("2027-01-07", 18); w.B.noShow(never, "d"); w.B.dispute(never, "eve"); w.go("2027-02-01", 9); assert.deepEqual(w.T.about("eve").map((x) => x.keep), ["books", null, "dispute", "open"]);
  const r = w.T.forget("eve", "gone-1"); assert.deepEqual([r.cleared, r.left], [2, [{ booking: never, keep: "dispute" }, { booking: next, keep: "open" }]]); assert.equal(w.B.get(past)!.customer, "gone-1"); assert.equal(w.B.paidIn(w.B.get(past)!), 5000); assert.ok(!JSON.stringify(w.B.get(past)).includes("eve"));           // the books keep the amount, not the person
  w.B.settle(never, false, "o"); w.B.cancel(next, "customer", "eve"); assert.deepEqual(w.T.forget("eve", "gone-1").left, []); assert.deepEqual(w.T.about("eve"), []);
});
