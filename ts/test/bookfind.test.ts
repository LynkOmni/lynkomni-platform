import { test } from "node:test";
import assert from "node:assert/strict";
import { BookFind, bfRisk, bfStars } from "../src/bookfind.js";
import type { BfAsk, BfHost } from "../src/bookfind.js";
import { BookHouse } from "../src/bookhouse.js";
import { bkAt } from "../src/booklive.js";

const DAY = "2026-12-24", W = (w: string): string => ({ bo_k_event: "Concert", bo_k_stay: "Séjour", bo_k_table: "Table", bo_k_tour: "Tour", bo_k_class: "Class", bo_k_appointment: "Appointment" })[w] ?? w;
function world(): { f: BookFind; go: (s: number) => void; T: () => number } {
  let t = Date.parse(`${DAY}T13:50:00Z`) / 1000, n = 0; const doors = { code: () => `C${++n}`, digest: (x: string) => `d${x}` }, P = [{ id: "o1", role: "owner" }];
  const a = new BookHouse(() => t, "UTC", "USD", doors, P, () => undefined), b = new BookHouse(() => t, "UTC", "USD", doors, P, () => undefined, false), c = new BookHouse(() => t, "UTC", "EUR", doors, P, () => undefined, false);
  const tab = b.B.addUnit({ place: b.place, name: "4", kind: "table", fits: 4, hours: Array.from({ length: 7 }, () => [[1080, 1320]] as [number, number][]), by: "o1" }).id!;
  b.B.addService({ place: b.place, name: "bo_k_table", way: "table", kind: "table", price: 0, currency: "USD", minutes: 90, step: 30, needs: [[tab]], by: "o1" });
  const r = c.B.addUnit({ place: c.place, name: "1", kind: "room", fits: 2, by: "o1" }).id!; c.B.addService({ place: c.place, name: "bo_k_stay", way: "nights", kind: "stay", price: 100, currency: "EUR", needs: [[r]], by: "o1" });
  const h = (id: string, name: string, metres: number | null, s: number, rv: number, house: BookHouse, access: BfHost["access"] = []): BfHost => ({ id, name, handle: id, checked: true, metres, stars_sum: s, reviews: rv, access, house });
  return { f: new BookFind([h("blue", "Blue Door", 900, 45, 10, a, ["step_free"]), h("corner", "Corner Table", 300, 48, 10, b), h("euro", "Casa", null, 0, 0, c, ["step_free", "quiet"])], "USD"), go: (s) => { t += s; }, T: () => t };
}
const ask = (x: Partial<BfAsk> = {}): BfAsk => ({ kind: "", text: "", day: DAY, nights: 1, guests: 2, most: null, access: [], sort: "soonest", ...x });
const words = (l: { word: string }[]): string => l.map((x) => x.word.slice(5)).join(",");

test("one search over every kind: only what is free, the soonest first, with the full price", () => {
  const { f } = world(), l = f.search(ask(), W);
  assert.equal(words(l), "appointment,event,class,stay,stay,table");                       // 14:00, 14:20, 15:00, 15:00 (euros after dollars), 18:00; the 16:00 tour is full
  assert.deepEqual(l.map((x) => x.low), [2000, 2400, 1000, 4500, 100, 0]);
});
test("sorted by price another currency comes last; near and rated put the unknown last", () => {
  const { f } = world();
  assert.deepEqual(f.search(ask({ sort: "price" }), W).map((x) => `${x.low} ${x.currency}`), ["0 USD", "1000 USD", "2000 USD", "2400 USD", "4500 USD", "100 EUR"]);
  assert.deepEqual([f.search(ask({ sort: "near" }), W)[0]!.host.id, f.search(ask({ sort: "near" }), W).at(-1)!.host.id], ["corner", "euro"]);
  assert.equal(f.search(ask({ sort: "rated" }), W)[0]!.host.id, "corner"); assert.equal(bfStars(f.hosts[0]!), 45); assert.equal(bfStars(f.hosts[2]!), null);
});
test("words, kind, price and access narrow it, without accents or capitals", () => {
  const { f } = world();
  assert.equal(words(f.search(ask({ text: "SEJOUR blue" }), W)), "stay"); assert.equal(f.search(ask({ text: "nothing" }), W).length, 0);
  assert.equal(words(f.search(ask({ kind: "table" }), W)), "table"); assert.equal(words(f.search(ask({ most: 1500 }), W)), "class,table", "a price in euros is not compared by guess");
  assert.deepEqual(f.search(ask({ access: ["step_free", "quiet"] }), W).map((x) => x.host.id), ["euro"]);
});
test("a day over, too far, no guests or too many nights are said, not searched", () => {
  const { f } = world();
  assert.deepEqual([ask({ day: "2026-12-23" }), ask({ day: "2027-12-25" }), ask({ day: "x" }), ask({ guests: 0 }), ask({ nights: 31 }), ask({ day: "2027-12-24" })].map((a) => f.wrong(a)), ["past", "ahead", "day", "guests", "nights", null]);
  assert.equal(f.search(ask({ day: "2026-12-23" }), W).length, 0);
});
test("when a day is full the next free days are named", () => { const { f } = world(); assert.deepEqual(f.otherDays(ask({ kind: "event" }), W), []); assert.deepEqual(f.otherDays(ask({ kind: "table" }), W), ["2026-12-25", "2026-12-26", "2026-12-27"]); });
test("a followed price is told at the person's own limit, once a day, and only when lower again", () => {
  const { f, go, T } = world(), h = f.hosts[0]!, stay = h.house.B.services.find((s) => s.name === "bo_k_stay")!, x = { host: "blue", service: stay.id, guests: 2, day: "2026-12-27", nights: 2, currency: "USD" };
  assert.equal(f.follow({ ...x, below: 0 }).why, "amount"); assert.ok(f.follow({ ...x, below: 8000 }).ok); assert.equal(f.due(T()).length, 0, "two nights cost 9,000");
  stay.price = 4000; assert.deepEqual(f.due(T()).map((d) => d.price), [8000]); assert.equal(f.due(T()).length, 0);
  stay.price = 3500; go(3600); assert.equal(f.due(T()).length, 0, "not twice in a day"); go(82_800); assert.deepEqual(f.due(T()).map((d) => d.price), [7000]);
  go(86_400); assert.equal(f.due(T()).length, 0, "the same price is no news");
  assert.equal(f.follow({ ...x, below: 6000 }).id, "f1", "the same thing is followed once"); go(3 * 86_400); f.due(T()); assert.equal(f.follows.length, 0, "the day is over");
  for (let i = 0; i < 10; i++) assert.ok(f.follow({ ...x, day: "2027-01-10", guests: 1, nights: i + 1, below: 1 }).ok); assert.equal(f.follow({ ...x, day: "2027-01-11", below: 1 }).why, "too_many");
});
test("a guest checks in on their own phone where nobody checks tickets, in time, and only their own", () => {
  const { f, go } = world(), B = f.hosts[0]!.house.B, of = (n: string): string => B.bookings.find((b) => b.customer === n)!.id;
  assert.equal(B.selfIn(of("Aline"), "Aline").why, "at_the_door"); assert.equal(B.selfIn(of("Marie"), "Jean").why, "no_booking");
  assert.ok(B.selfIn(of("Marie"), "Marie").ok); assert.equal(B.get(of("Marie"))!.state, "checked_in"); assert.ok(B.selfIn(of("Marie"), "Marie").ok);
  go(20 * 3600); assert.equal(B.selfIn(of("Tom"), "Tom").why, "over");
});
test("a message that asks for money elsewhere carries the note; an ordinary one does not", () => {
  assert.deepEqual(["See you at 14:30, room 2.", "Your ticket: shop.lynkomni.com/track/x", "We open at 9.30 and close at 18.00", "It costs 2,500"].map(bfRisk), [null, null, null, null]);
  assert.deepEqual(["Pay at pay-lynkomni.com/x", "lynkomni.com.pay-now.net", "Send it to 4111 1111 1111 1111", "IBAN DE89 3704 0044 0532 0130 00", "Write to me@mail.com", "Call +250 788 123 456", "٤١١١ ١١١١ ١١١١ ١١١١"].map(bfRisk), ["outside", "outside", "number", "number", "elsewhere", "elsewhere", "number"]);
});
test("the name goes on a held place just before booking, and one person cannot go past the most by leaving it out", () => {
  const { f, go } = world(), B = f.hosts[0]!.house.B, s = B.services.find((x) => x.name === "bo_k_event")!, x = B.sessions.find((y) => y.service === s.id)!; s.per_person = 3;
  const h = B.hold(s.id, { session: x.id, guests: 2 }, { customer: "-", source: "lynkbooking" }).id!;
  assert.equal(B.nameHold(h, " ").why, "customer"); assert.equal(B.nameHold(h, "Aline").why, "per_person", "Aline has two already"); assert.ok(B.nameHold(h, "Nadia").ok); assert.equal(B.get(h)!.customer, "Nadia");
  go(700); assert.equal(B.nameHold(h, "Nadia").why, "hold_over");
});
