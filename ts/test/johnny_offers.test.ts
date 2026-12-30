/** Johnny's tasks for LynkBooking's full pages of tours, tables, visits, classes and places to hire (OFR-01 to 14), every figure worked by hand. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { bkAt, LiveBooking } from "../src/booklive.js";
import { OFFERS } from "../src/offers.generated.js";
import { offerSamples } from "../src/offersample.js";
import { LiveOffers } from "../src/offershop.js";
import type { OfAsk } from "../src/offershop.js";

const real = <T>(x: T | string): T => { if (typeof x === "string") throw new Error(x); return x; };
const ZONE = "Africa/Kigali", T0 = bkAt("2027-03-01", 600, ZONE);   // a Monday
const world = (): { L: LiveOffers; B: LiveBooking; go: (s: number) => void } => { let t = T0, c = 0; const B = new LiveBooking([{ id: "boss", role: "owner" }], () => t, { code: () => `C${++c}`, digest: (s) => `#${s}` }), L = new LiveOffers(B, "boss"); for (const x of offerSamples({ unit: 100, zone: ZONE, currency: "USD", now: T0 })) L.add(x); return { L, B, go: (s) => { t += s; } }; };
const ask = (o: Partial<OfAsk> = {}): OfAsk => ({ day: "2027-03-05", n: 2, groups: {}, time: -1, option: "", who: "", area: "", minutes: 120, weeks: 1, ...o });
const buy = (L: LiveOffers, id: string, a: OfAsk, extras: { kind: string; n: number }[] = [], who = "me"): string => { const r = L.start(L.item(id)!, a, who, { how: "now", extras }); assert.ok(r.ok, r.why); const p = L.O.pay(r.id!); assert.ok(L.O.paid(r.id!, p.ask!, `ref-${r.id}`).ok); return r.id!; };

test("OFR-01 a tour for two adults, a child and a senior with a tasting: the whole price, line by line", () => {
  const { L } = world(), x = L.item("walk-old")!, p = real(L.price(x, ask({ groups: { child: 1, senior: 1 }, time: 540, option: "tasting" }), { extras: [{ kind: "photos", n: 4 }] }));
  // Adults 2 x 12.00 = 24.00, child half 6.00, senior 80% 9.60; the tasting costs 7.00 more for each of 4 = 28.00; photos 4 x 4.00 = 16.00.
  assert.equal(p.base.reduce((n, l) => n + l.amount, 0), 2400 + 600 + 960 + 2800); assert.equal(p.total, 6760 + 1600);
});
test("OFR-02 the last places of a boat: the true number is shown, one too many is refused, and somebody waits", () => {
  const { L } = world(), x = L.item("lake-boat")!; buy(L, "lake-boat", ask({ n: 12, time: 1020 })); assert.equal(L.times(x, ask())[0]!.left, 2); assert.equal(L.quote(x, ask({ n: 3, time: 1020 })), "full"); assert.ok(L.wait(x, ask({ n: 3, time: 1020 }), "me").ok); assert.equal(L.find("tour", ask({ n: 3 }), { cat: "water" }).length, 0);
});
test("OFR-03 a table on the terrace: the areas are counted apart, and a table for two never takes a table for eight from a party", () => {
  const { L } = world(), x = L.item("hill-grill")!, a = ask({ n: 4, time: 1140, area: "Terrace" }); for (const w of ["a", "b", "c"]) buy2(L, x.id, a, w); assert.equal(L.quote(x, a) === "full" || L.quote(x, a) === "not_free", true, String(L.quote(x, a))); assert.notEqual(typeof L.quote(x, { ...a, area: "Inside" }), "string");
});
const buy2 = (L: LiveOffers, id: string, a: OfAsk, who: string): string => { const r = L.start(L.item(id)!, a, who, { how: "now" }); assert.ok(r.ok, r.why); assert.ok(L.O.book(r.id!).ok); return r.id!; };
test("OFR-04 a visit with the person the customer likes: another length keeps the same person, and nobody is booked twice", () => {
  const { L, B } = world(), x = L.item("bright-hair")!, a = ask({ n: 1, time: 840, who: "Aline", option: "braids" }); const id = buy(L, x.id, a), b = B.get(L.O.get(id)!.refs[0]!)!; assert.ok(b.units.includes(x.unitIds["Aline"]!)); assert.equal(b.to - b.from, 180 * 60);
  const t = L.times(x, { ...a, option: "trim" }).map((y) => y.minute); assert.ok(!t.includes(840) && !t.includes(1005) && t.includes(1020)); assert.equal(typeof L.quote(x, { ...a, option: "trim", who: "Marc", time: 900 }), "object");
});
test("OFR-05 quiet morning hours cost less, as the business wrote it", () => {
  const { L } = world(), x = L.item("bright-hair")!, at = (m: number): number => { const q = real(L.quote(x, ask({ n: 1, time: m, option: "colour" }))); return q.total; };   // 46.00 less 15% = 39.10
  assert.equal(at(600), 3910); assert.equal(at(840), 4600);
});
test("OFR-06 the same class for four weeks is one order with four codes, and one full week stops all of it", () => {
  const { L, B } = world(), x = L.item("morning-yoga")!, a = ask({ n: 1, time: 480, weeks: 4 }), id = buy(L, x.id, a); assert.equal(L.O.get(id)!.codes.length, 4); assert.equal(L.O.total(L.O.get(id)!), 4 * 800);
  buy(L, x.id, ask({ n: 15, day: "2027-03-12", time: 480 }), [], "other"); const n = B.bookings.filter((b) => b.state === "held").length; const r = L.start(x, a, "third", { how: "now" }); assert.equal(r.ok, false); assert.equal(r.why, "week"); assert.equal(B.bookings.filter((b) => b.state === "held").length, n);
});
test("OFR-07 a hall by the hour with sound: five hours, and the next party waits for the room", () => {
  const { L } = world(), x = L.item("lantern-hall")!, a = ask({ n: 120, time: 1020, minutes: 300 }); assert.equal(real(L.price(x, a, { extras: [] })).total, 5 * 6000, "a hall for 180"); assert.equal(typeof L.quote(x, { ...a, n: 200 }), "string"); assert.equal(L.quote(x, { ...a, n: 501 }), "people"); const b = { ...a, n: 20 }, p = real(L.price(x, b, { extras: [{ kind: "sound", n: 1 }] })); assert.equal(p.total, 5 * 6000 + 4500); buy(L, x.id, b); assert.equal(typeof L.quote(x, { ...b, time: 1200, minutes: 60 }), "string"); assert.equal(typeof L.quote(x, { ...b, time: 900, minutes: 120 }), "object");
});
test("OFR-08 more people and another day: the new price first, only the difference is asked, and nothing moves before the money", () => {
  const { L, B } = world(), id = buy(L, "walk-old", ask({ time: 540 })), o = L.O.get(id)!, was = B.get(o.refs[0]!)!.from; const r = L.other(id, { n: 3, day: "2027-03-06", time: 840 }); assert.ok(r.ok, r.why); assert.equal(o.next!.was, 2400); assert.equal(o.next!.now, 3600); const y = L.O.yes(id, 3600); assert.equal(y.ask, 1200); assert.equal(B.get(o.refs[0]!)!.from, was);
  assert.ok(L.O.paid(id, 1200, "more").ok); assert.equal(B.get(o.refs[0]!)!.from, bkAt("2027-03-06", 840, ZONE)); assert.equal(L.people(L.books.get(id)!.ask), 3);
});
test("OFR-09 cancelling: everything back while it is free, what the rule says after that, and the place is free again", () => {
  const { L, go } = world(), x = L.item("walk-old")!, a = buy(L, x.id, ask({ time: 540 })); assert.deepEqual([L.O.cancelling(a)!.fee, L.O.cancelling(a)!.back], [0, 2400]); assert.ok(L.O.cancel(a, 2400).ok); assert.equal(L.times(x, ask())[0]!.left, 12);
  const b = buy(L, x.id, ask({ time: 540 })); go(3 * 86400 + 20 * 3600); const c = L.O.cancelling(b)!; assert.equal(c.fee, 1200); assert.equal(c.back, 1200);   // less than a day before, half
});
test("OFR-10 a session is the same one for everybody, and a day without it says so", () => {
  const { L } = world(), x = L.item("museum-story")!; buy(L, x.id, ask({ time: 600 })); assert.equal(L.times(x, ask({ n: 1 })).find((t) => t.minute === 600)!.left, 23); assert.equal(L.times(x, ask({ day: "2027-03-08" })).length, 0);   // closed on Mondays
});
test("OFR-11 finding: kind, what it has, price for each person, distance and time of day all count, and money never moves the order", () => {
  const { L } = world(), a = ask({ n: 2 }), all = L.find("tour", a); assert.ok(all.length >= 5); assert.ok(L.find("tour", a, { facts: ["step_free", "indoor"] }).every((r) => r.item.id === "museum-story")); assert.ok(L.find("tour", a, { most: 1200 }).every((r) => r.low <= 2400)); assert.ok(L.find("tour", a, { near: 1000 }).every((r) => r.item.metres <= 1000)); assert.ok(L.find("tour", a, { part: "evening" }).every((r) => r.times.every((t) => t.minute >= 1080)));
  const p = L.find("tour", a, {}, "price").map((r) => r.low); assert.deepEqual(p, [...p].sort((x, y) => x - y)); assert.ok(!(OFFERS.sorts as readonly string[]).includes("paid"));
});
test("OFR-12 what is added later is paid alone, and a guest's thing is never more than the guests", () => {
  const { L } = world(), id = buy(L, "walk-old", ask({ time: 540 })); assert.equal(L.extra(L.item("walk-old")!, "photos", 3, 2), null); const r = L.add2(id, [{ kind: "photos", n: 2 }]); assert.ok(r.ok, r.why); assert.equal(L.O.get(id)!.next!.ask, 800); assert.ok(L.O.yes(id, 3200).ok); assert.ok(L.O.paid(id, 800, "p2").ok); assert.equal(L.O.total(L.O.get(id)!), 3200);
});
test("OFR-13 a free table is booked without money, and a fixed menu for each person is paid", () => {
  const { L } = world(), x = L.item("hill-grill")!, p = real(L.price(x, ask({ time: 1140 }), { extras: [] })), q = real(L.price(x, ask({ time: 1140, option: "menu" }), { extras: [{ kind: "cake", n: 1 }] })); assert.equal(p.total, 0); assert.equal(q.total, 2 * 2600 + 1400); assert.ok(L.O.book(L.start(x, ask({ time: 1140 }), "me", { how: "now" }).id!).ok);
});
test("OFR-14 every sample offer follows the register: its kind, its facts and its parts of the score are known, and no name is used twice", () => {
  const { L } = world(); assert.equal(new Set(L.items.map((x) => x.id)).size, L.items.length); for (const x of L.items) { assert.ok((OFFERS.cats[x.svc] as readonly string[]).includes(x.cat), x.id); for (const f of x.facts) assert.ok((OFFERS.facts[x.svc] as readonly string[]).includes(f), `${x.id}: ${f}`); for (const k of Object.keys(x.score!.parts)) assert.ok((OFFERS.scores[x.svc] as readonly string[]).includes(k)); }
});
test("OFR-15 a hall: seats in the cheapest part first, a dearer seat costs its part's price, and nobody gets a taken one", () => {
  const { L } = world(), x = L.item("lantern-night")!, d = x.on![0]!, a = ask({ day: d, time: 1170 }); assert.deepEqual([...L.seats(x, a)], ["G1", "G2"], "front A-B, middle C-F, back from G"); assert.equal(real(L.quote(x, a)).total, 4_000, "2 x $20"); const b = { ...a, seats: ["A1", "C1"] }; assert.equal(real(L.quote(x, b)).total, 7_700, "$45 and $32"); buy(L, x.id, b); assert.deepEqual([...L.seats(x, b)], ["G1", "G2"], "both are gone, so others are found"); assert.equal(L.times(x, a)[0]!.left, 138);
});
test("OFR-16 other seats or another evening: the price first, the own seats stay usable, and the old ones are free again", () => {
  const { L } = world(), x = L.item("lantern-night")!, [d1, d2] = x.on as [string, string], id = buy(L, x.id, ask({ day: d1, time: 1170, seats: ["G1", "G2"] })); let r = L.other(id, { seats: ["G2", "F1"] }); assert.ok(r.ok, r.why); assert.equal(L.O.get(id)!.next!.ask, 1_200, "32 - 20"); assert.ok(L.O.yes(id, 5_200).ok); assert.ok(L.O.paid(id, 1_200, "m").ok); assert.deepEqual(L.books.get(id)!.ask.seats, ["G2", "F1"]);
  r = L.other(id, { day: d2 }); assert.ok(r.ok, r.why); assert.equal(L.O.get(id)!.next!.now, 4_000); assert.ok(L.O.yes(id, 4_000).ok); assert.equal(L.O.get(id)!.owed, 1_200); assert.equal(L.times(x, ask({ day: d1, time: 1170 }))[0]!.left, 140);
});
test("OFR-17 any day: an event shows its next day, and a day without it does not", () => { const { L } = world(), r = L.find("event", ask({ day: "" })); assert.equal(r.length, 6); for (const y of r) assert.equal(y.day, y.item.on![0]); assert.equal(L.find("event", ask({ day: r[0]!.day })).every((y) => y.item.on!.includes(r[0]!.day)), true); });
