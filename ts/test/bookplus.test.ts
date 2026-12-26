/** More of LynkBooking (section 8): every figure below is worked out by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { LiveBooking, bkAt } from "../src/booklive.js";
import { LiveBookingPlus, bpEvents } from "../src/bookplus.js";

const Z = "Africa/Kigali", at = (d: string, h: number, m = 0): number => bkAt(d, h * 60 + m, Z), H = 3600, D = 86400;
const PEOPLE = [{ id: "o", role: "owner" }, { id: "d", role: "desk" }, { id: "s", role: "staff" }];
function make(start = at("2027-03-01", 6)) {
  let now = start, n = 0;
  const B = new LiveBooking(PEOPLE, () => now, { code: () => `CODE${++n}`, digest: (c) => `#${c}` }), X = new LiveBookingPlus(B, (c) => `#${c}`), pl = B.addPlace("Main street", Z, "o").id!;
  const all = [0, 1, 2, 3, 4, 5, 6].map(() => [[540, 1080] as [number, number]]);                          // open 09:00 to 18:00 every day
  const ann = B.addUnit({ place: pl, name: "Ann", kind: "person", hours: all, by: "o" }).id!, room = B.addUnit({ place: pl, name: "Room", kind: "room", fits: 2, by: "o" }).id!;
  const cut = B.addService({ place: pl, name: "Haircut", way: "time", kind: "appointment", price: 1000, currency: "USD", minutes: 60, needs: [[ann]], by: "o" }).id!;
  const stay = B.addService({ place: pl, name: "Room", way: "nights", kind: "stay", price: 10000, currency: "USD", needs: [[room]], seasons: [{ from: "2027-04-02", to: "2027-04-03", days: null, minutes: null, bp: 15000 }], by: "o" }).id!;
  return { B, X, go: (t: number) => { now = t; }, pl, ann, room, cut, stay };
}

test("rules of a stay: shortest, longest, first day, notice, and how many may arrive at once", () => {
  const { B, X, stay, pl } = make(), h = (date: string, nights: number): string => { const r = B.hold(stay, { date, nights, guests: 1 }, { customer: "a", source: "qr" }); if (r.ok) B.cancel(r.id!, "customer", "a"); return r.ok ? "ok" : r.why!; };
  assert.equal(X.setRules(stay, { min_nights: 2 }, "d").why, "not_allowed"); assert.equal(X.setRules(stay, { min_nights: 4, max_nights: 3 }, "o").why, "rules");
  assert.ok(X.setRules(stay, { min_nights: 2, max_nights: 5, no_arrival: [6], ahead_days: 60 }, "o").ok);
  // 7 March 2027 is a Sunday; 60 days after 1 March is 30 April
  assert.deepEqual([h("2027-03-08", 1), h("2027-03-08", 6), h("2027-03-07", 2), h("2027-04-30", 2), h("2027-05-01", 2)], ["stay_too_short", "stay_too_long", "no_arrival", "ok", "too_far"]);
  const t = B.addUnit({ place: pl, name: "T1", kind: "table", fits: 4, by: "o" }).id!, t2 = B.addUnit({ place: pl, name: "T2", kind: "table", fits: 4, by: "o" }).id!;
  const dine = B.addService({ place: pl, name: "Dinner", way: "table", kind: "table", price: 0, currency: "USD", minutes: 90, needs: [[t, t2]], by: "o" }).id!, seven = at("2027-03-01", 19);
  assert.ok(X.setRules(dine, { arrive_max: 6, notice_s: 2 * H }, "o").ok);
  const w = (guests: number, start = seven): string => { const r = B.hold(dine, { start, guests }, { customer: "b", source: "qr" }); return r.ok ? "ok" : r.why!; };
  assert.deepEqual([w(4), w(3), w(2), w(1, at("2027-03-01", 7, 59))], ["ok", "too_many_at_once", "ok", "too_soon"]);   // 4 + 3 = 7 is more than 6; 4 + 2 = 6 is not
});

test("the price calendar, and a lower price for what is still empty", () => {
  const { B, X, stay, cut } = make(), c = X.prices(stay, "2027-03-31", 4, 2, 1);
  // two nights from 31 March 100+100, 1 April 100+150, 2 April 150+150, 3 April 150+100
  assert.deepEqual(c.days.map((d) => d.total), [20000, 25000, 30000, 25000]); assert.equal(c.cheapest, 20000);
  assert.ok(B.hold(stay, { date: "2027-04-01", nights: 1, guests: 1 }, { customer: "a", source: "qr" }).ok);
  assert.deepEqual(X.prices(stay, "2027-03-31", 3, 2, 1).days.map((d) => d.total), [null, null, 30000]);
  assert.ok(X.setLast(cut, 24 * H, 2500, "o").ok); assert.equal(X.setLast(cut, 24 * H, 9500, "o").why, "share");
  const q = B.quote(cut, { start: at("2027-03-01", 10), guests: 1 }); assert.ok(typeof q !== "string"); assert.deepEqual([q.total, q.lines[1]!.amount, q.lines[1]!.what], [750, -250, "offer"]);   // 25% off 10.00
  const far = B.quote(cut, { start: at("2027-03-02", 10), guests: 1 }); assert.ok(typeof far !== "string" && far.total === 1000);   // 28 hours away
});

test("the same time every week: what is free is held, the others are named; or all or none", () => {
  const { B, X, cut, ann } = make(), start = at("2027-03-02", 10);
  assert.ok(B.block({ unit: ann, from: at("2027-03-16", 9), to: at("2027-03-16", 12), why: "leave", by: "o" }).ok);
  const r = X.repeat(cut, { start, guests: 1 }, { every: 7, times: 4, customer: "a", source: "qr" });
  assert.equal(r.made!.length, 3); assert.deepEqual(r.missed, [{ start: start + 14 * D, why: "full" }]);
  const n = X.repeat(cut, { start: start + 2 * H, guests: 1 }, { every: 7, times: 3, customer: "b", source: "qr", all: true }); assert.ok(n.ok);   // 12:00 is free on the 16th
  assert.equal(X.repeat(cut, { start: start + H, guests: 1 }, { every: 7, times: 3, customer: "c", source: "qr", all: true }).why, "not_all_free");
  assert.equal(B.bookings.filter((b) => b.customer === "c" && b.state === "held").length, 0); assert.equal(X.repeat(cut, { start, guests: 1 }, { every: 5, times: 3, customer: "c", source: "qr" }).why, "times");
});

test("a pass of ten: a use is taken by a booking and comes back when it is cancelled for free, never as money", () => {
  const { B, X, go, cut, stay } = make(), p = X.sellPass({ name: "Three cuts", services: [cut], uses: 3, days: 30, price: 2700, currency: "USD", customer: "a", by: "d" }).id!;
  const h = (day: string, hour: number, who = "a"): string => B.hold(cut, { start: at(day, hour), guests: 1 }, { customer: who, source: "qr" }).id!;
  const one = h("2027-03-10", 9); assert.equal(X.usePass(one, p).why, "pay_first"); assert.equal(X.passPaid(p, 2600, "r").why, "amount"); assert.ok(X.passPaid(p, 2700, "r").ok); assert.ok(X.passPaid(p, 2700, "r").ok); assert.equal(X.usesLeft(p), 3);
  assert.ok(X.usePass(one, p).code); assert.equal(X.usesLeft(p), 2); assert.equal(X.usePass(h("2027-03-10", 11, "b"), p).why, "not_allowed");
  const c = B.cancel(one, "customer", "a"); assert.deepEqual([c.ok, c.owed_back, X.usesLeft(p)], [true, 0, 3]);
  for (const x of [9, 10, 12]) assert.ok(X.usePass(h("2027-03-11", x), p).ok); assert.equal(X.usePass(h("2027-03-11", 14), p).why, "no_uses");
  const q = X.sellPass({ name: "More", services: [cut], uses: 5, days: 30, price: 0, currency: "USD", customer: "a", by: "d" }).id!;
  assert.equal(X.usePass(h("2027-03-31", 9), q).why, "over"); assert.ok(X.usePass(h("2027-03-30", 9), q).ok);     // 30 days from 1 March 06:00 end on 31 March 06:00
  assert.equal(X.usePass(B.hold(stay, { date: "2027-03-12", nights: 1, guests: 1 }, { customer: "a", source: "qr" }).id!, q).why, "no_service"); go(at("2027-03-01", 7));
  assert.equal(X.sellPass({ name: "x", services: [cut], uses: 1, days: 1, price: 1, currency: "RWF", customer: "a", by: "d" }).why, "no_service");
});

test("a gift pays for a booking once; what is over stays a gift with the same last day", () => {
  const { B, X, go, cut } = make(), h = (hour: number, day = "2027-03-10"): string => B.hold(cut, { start: at(day, hour), guests: 1 }, { customer: "a", source: "qr" }).id!;
  const g = X.gift({ amount: 1500, currency: "USD", days: 30, code: "GIFT" }); assert.ok(g.ok); assert.equal(X.gift({ amount: 1, currency: "USD", days: 1, code: "GIFT" }).why, "code");
  assert.equal(X.useGift(h(9), "GIFT", "REST").why, "no_gift"); assert.ok(X.giftPaid(g.id!, 1500, "r").ok); const b = h(10);
  assert.equal(X.useGift(b, "GIFT").why, "code"); const u = X.useGift(b, "GIFT", "REST"); assert.deepEqual([u.ok, u.rest, !!u.code], [true, 500, true]); assert.equal(X.useGift(h(11), "GIFT", "Z").why, "used");
  const n = h(12), v = X.useGift(n, "REST"); assert.deepEqual([v.ok, v.rest, B.get(n)!.quote.total - B.paidIn(B.get(n)!)], [true, 0, 500]);   // 10.00 less the 5.00 left
  assert.ok(B.cancel(n, "business", "o").ok); const back = X.giftBack(n, "NEW"); assert.deepEqual([back.ok, X.gifts.at(-1)!.amount, B.get(n)!.owed_back], [true, 500, 0]); assert.equal(X.giftBack(n, "NEW2").why, "nothing_owed");
  assert.ok(!JSON.stringify(X.gifts).includes('"GIFT"')); X.giftPaid(X.gift({ amount: 1000, currency: "USD", days: 2, code: "OLD" }).id!, 1000, "r2"); go(at("2027-03-03", 7)); assert.equal(X.useGift(h(9, "2027-03-12"), "OLD").why, "over");
});

test("sharing the cost adds up exactly and books once everybody's part is confirmed", () => {
  const { B, X, stay } = make(), h = B.hold(stay, { date: "2027-03-10", nights: 1, guests: 2 }, { customer: "a", source: "qr" }).id!, s = X.share(h, ["a", "b", "c"]);
  assert.deepEqual(s.parts!.map((p) => p.amount), [3334, 3333, 3333]); assert.equal(X.sharePaid(s.id!, "b", 3334, "p").why, "amount"); assert.equal(X.sharePaid(s.id!, "z", 1, "p").why, "not_allowed");
  assert.equal(X.sharePaid(s.id!, "a", 3334, "p1").left, 2); assert.equal(X.sharePaid(s.id!, "b", 3333, "p2").left, 1); const last = X.sharePaid(s.id!, "c", 3333, "p3"); assert.equal(last.left, 0); assert.equal(B.get(h)!.state, "confirmed"); assert.equal(B.paidIn(B.get(h)!), 10000);
});

test("several bookings made as one: all or none, one timeline, what is too tight is named", () => {
  const { B, X, stay, cut, pl } = make(), van = B.addUnit({ place: pl, name: "Van", kind: "thing", by: "o" }).id!;
  const ride = B.addService({ place: pl, name: "Ride", way: "time", kind: "appointment", price: 3000, currency: "RWF", minutes: 45, needs: [[van]], by: "o" }).id!;
  const o = X.order([{ service: ride, ask: { start: at("2027-03-10", 14), guests: 1 } }, { service: stay, ask: { date: "2027-03-10", nights: 2, guests: 1 } }, { service: cut, ask: { start: at("2027-03-11", 10), guests: 1 } }], "a", "lynkbooking");
  assert.deepEqual(o.totals, [{ currency: "RWF", total: 3000 }, { currency: "USD", total: 21000 }]);        // never added together
  const t = X.timeline(o.id!)!; assert.deepEqual(t.trouble.map((x) => [x.why, x.short_min]), [["tight", 15]]);     // the ride ends 14:45, the room opens 15:00: 15 of 30 minutes; the haircut during the stay is fine
  B.cancel(t.parts[0]!.booking, "customer", "a"); assert.deepEqual(X.timeline(o.id!)!.trouble.map((x) => x.why), ["part_before_gone"]);
  const before = B.bookings.filter((b) => b.state === "held").length, bad = X.order([{ service: ride, ask: { start: at("2027-03-12", 9), guests: 1 } }, { service: stay, ask: { date: "2027-03-11", nights: 1, guests: 1 } }], "b", "qr");
  assert.deepEqual([bad.why, bad.at, B.bookings.filter((b) => b.state === "held").length], ["full", 1, before]);
});

test("forms before the visit and reviews after it", () => {
  const { B, X, go, cut, pl } = make(), h = B.hold(cut, { start: at("2027-03-02", 10), guests: 1 }, { customer: "a", source: "qr" }).id!, code = B.book(h).code!;
  assert.ok(X.setForm(cut, [{ q: "Any allergy?", must: true }, { q: "Music?", must: false }], "o").ok); assert.deepEqual(X.missing(h), [0]); assert.equal(X.answer(h, 0, "vault:1", "z").why, "not_allowed"); assert.ok(X.answer(h, 0, "vault:1", "a").ok); assert.deepEqual(X.missing(h), []);
  assert.equal(X.review(h, 5, null, "a").why, "not_there"); go(at("2027-03-02", 10)); assert.equal(B.door(code, pl, "d").answer, "ok"); assert.equal(X.review(h, 6, null, "a").why, "stars"); assert.ok(X.review(h, 4, "vault:2", "a").ok); assert.equal(X.review(h, 1, null, "a").why, "already");
  assert.deepEqual(X.stars(cut), { n: 1, tenths: 40 }); assert.equal(X.reply(h, "vault:3", "s").why, "not_allowed"); assert.ok(X.reply(h, "vault:3", "d").ok);
});

test("booking for work: free inside the rules, someone else's yes above them, and a month to bill", () => {
  const { B, X, stay, cut } = make(), co = X.addCompany({ name: "Kivu Ltd", people: ["a", "b"], approvers: ["b"], free_to: 10000, most: 30000, currency: "USD", kinds: ["stay"] }).id!;
  const h = (date: string, nights: number, who: string): string => B.hold(stay, { date, nights, guests: 1 }, { customer: who, source: "lynkbooking" }).id!;
  const one = h("2027-03-10", 1, "a"), three = h("2027-03-12", 3, "b"), four = h("2027-03-20", 4, "a"), two = h("2027-03-26", 2, "a");
  assert.equal(X.forWork(co, one, "a", "").state, "approved"); assert.equal(X.forWork(co, four, "a", "x").why, "too_much"); assert.equal(X.forWork(co, three, "b", "").why, "reason");
  const t = X.forWork(co, three, "b", "Fair").id!; assert.equal(X.decide(t, true, "b").why, "someone_else"); const u = X.forWork(co, two, "a", "Visit").id!; assert.ok(X.decide(u, false, "b").ok); assert.equal(B.get(two)!.state, "released");
  assert.equal(X.forWork(co, B.hold(cut, { start: at("2027-03-10", 10), guests: 1 }, { customer: "a", source: "qr" }).id!, "a", "").why, "kind");
  B.paid(one, 10000, "p"); assert.deepEqual(X.companyMonth(co, "2027-03"), [{ booking: one, who: "a", amount: 10000 }]);
});

test("calendars kept in step: read once, freed when gone, and only 'Busy' is ever shown", () => {
  const { B, X, room, stay } = make(), cal = (...e: string[]): string => ["BEGIN:VCALENDAR", ...e.flatMap((x) => ["BEGIN:VEVENT", ...x.split("|"), "END:VEVENT"]), "END:VCALENDAR"].join("\r\n");
  const a = "UID:1|DTSTART;VALUE=DATE:20270310|DTEND;VALUE=DATE:20270312|SUMMARY:Jane, a guest", b = "UID:2|DTSTART:20270315T130000Z|DURATION:PT2H", c = "UID:3|DTSTART;VALUE=DATE:20270320|DTEND;VALUE=DATE:20270321|STATUS:CANCELLED", d = "UID:4|DTSTART:20270230T100000Z|DTEND:20270230T110000Z";
  const r = X.readCalendar(room, "othersite", cal(a, b, c, d), "o"); assert.deepEqual([r.added, r.bad, r.gone], [2, 1, 0]);
  assert.equal(X.readCalendar(room, "othersite", cal(a, b), "o").added, 0); assert.equal(B.hold(stay, { date: "2027-03-11", nights: 1, guests: 1 }, { customer: "z", source: "qr" }).why, "full");
  const h = B.hold(stay, { date: "2027-03-15", nights: 1, guests: 1 }, { customer: "z", source: "qr" }); assert.equal(h.why, "full");   // 13:00 to 15:00 UTC is 15:00 to 17:00 here
  assert.equal(X.readCalendar(room, "othersite", cal(a), "o").gone, 1); const k = B.hold(stay, { date: "2027-03-15", nights: 1, guests: 1 }, { customer: "z", source: "qr" }).id!; B.paid(k, 10000, "p");
  const out = X.writeCalendar(room), ev = [...bpEvents(out, Z)]; assert.equal(ev.length, 2); assert.ok(!/Jane|othersite|:z/.test(out)); assert.deepEqual(ev[1], { uid: `${k}-${room}@lynkomni.com`, from: at("2027-03-15", 15), to: at("2027-03-16", 11) });
  assert.equal([...bpEvents(X.writeCalendar(room, "othersite"), Z)].length, 1); assert.equal(X.readCalendar(room, "x", "hello", "o").why, "file");
});

test("a part-paid place that is given up owes the money back, and is not taken again once it went back", () => {
  const { B, stay, go } = make(), h = (d: string): string => B.hold(stay, { date: d, nights: 1, guests: 1 }, { customer: "a", source: "qr" }).id!, one = h("2027-03-10"), two = h("2027-03-11");
  B.paid(one, 4000, "p1"); assert.equal(B.cancel(one, "customer", "a").owed_back, 4000); B.paid(two, 3000, "p2"); go(at("2027-03-01", 8)); B.tick(); assert.deepEqual([B.get(two)!.state, B.get(two)!.owed_back], ["released", 3000]);
  assert.ok(B.paid(two, 7000, "p3").code); assert.equal(B.get(two)!.owed_back, 0);                         // the rest came late and the room is still free: 30 + 70 = 100
  assert.ok(B.refunded(one, 4000, "r1").ok); const late = B.paid(one, 6000, "p4"); assert.deepEqual([late.why, late.owed_back], ["place_gone", 6000]);
});
test("a pass sold on the page: made by a manager, bought by a customer, worth nothing before it is paid", () => {
  const { B, X, cut } = make(), k = { name: "Ten", services: [cut], uses: 10, days: 90, price: 9000, currency: "USD" }; assert.equal(X.setKind(k, "d").why, "not_allowed"); assert.equal(X.setKind({ ...k, price: 0 }, "o").why, "not_whole"); const id = X.setKind(k, "o").id!, p = X.buyKind(id, "cu").id!;
  assert.equal(X.usesLeft(p), 0); assert.equal(X.passPaid(p, 8999, "r").why, "amount"); assert.ok(X.passPaid(p, 9000, "r").ok); assert.equal(X.usesLeft(p), 10); assert.ok(X.endKind(id, "o").ok); assert.equal(X.buyKind(id, "cu").why, "no_pass"); assert.equal(X.usesLeft(p), 10); assert.equal(B.bookings.length, 0);
});
