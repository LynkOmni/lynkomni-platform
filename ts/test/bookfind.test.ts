import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooking, bkAt } from "../src/booklive.js";
import { LiveFind, bfAmount, bfDigits, bfMessage, bfRead, bfSeats, bfWeekend } from "../src/bookfind.js";
import type { BfAsk, BfListing } from "../src/bookfind.js";
// Monday 11 January 2027, 08:00 in Kigali.
const DAY = "2027-01-11", ZONE = "Africa/Kigali";
function world(): { B: LiveBooking; F: LiveFind; go: (s: number) => void; id: Record<string, string>; at: (h: number, m?: number, d?: string) => number } {
  let t = bkAt(DAY, 480, ZONE), n = 0; const id: Record<string, string> = {};
  const B = new LiveBooking([{ id: "o", role: "owner" }], () => t, { code: () => `C${++n}`, digest: (c) => `d:${c}` }), pl = B.addPlace("Town", ZONE, "o").id!, F = new LiveFind(B);
  const unit = (kind: "person" | "room" | "table" | "vehicle", fits = 1): string => B.addUnit({ place: pl, name: `${kind}`, kind, fits, by: "o" }).id!;
  const sv = (k: string, x: object): string => (id[k] = B.addService({ place: pl, name: k, currency: "USD", by: "o", price: 0, ...x } as Parameters<LiveBooking["addService"]>[0]).id!);
  sv("hotelA", { way: "nights", kind: "stay", price: 5000, needs: [[unit("room", 2)]], rule: "flexible", late_bp: 5000 }); sv("hotelB", { way: "nights", kind: "stay", price: 3000, needs: [[unit("room", 2)]], rule: "flexible" });
  sv("bus", { way: "seats", kind: "transport", price: 800, minutes: 120 }); sv("table", { way: "table", kind: "table", price: 1000, minutes: 90, step: 30, needs: [[unit("table", 4)]], rule: "flexible" }); sv("tour", { way: "tickets", kind: "tour", price: 2000, minutes: 120 });
  const at = (h: number, m = 0, d = DAY): number => bkAt(d, h * 60 + m, ZONE), ss = (k: string, from: number, x: object): string => B.addSession({ service: id[k]!, from, by: "o", ...x }).id!;
  id["bus10"] = ss("bus", at(10), { seats: ["1A", "1B", "2A", "2B"] }); id["bus14"] = ss("bus", at(14), { seats: ["1A", "1B", "2A", "2B"] });
  id["tour13"] = ss("tour", at(13), { room: 5 }); id["tour16"] = ss("tour", at(16), { room: 5 });
  const l = (lid: string, svc: BfListing["svc"], k: string, x: Partial<BfListing> = {}): void => { F.listings.push({ id: lid, svc, service: id[k]!, name: lid, handle: lid, metres: 500, stars: { n: 9, tenths: 45 }, source: "direct", checked: true, needs: [], ...x }); };
  l("hA", "hotel", "hotelA", { metres: 900, needs: ["step_free"] }); l("hB", "hotel", "hotelB", { metres: 8000 }); l("bus", "bus", "bus"); l("tab", "table", "table"); l("tour", "tour", "tour");
  return { B, F, go: (s) => { t += s; }, id, at };
}
const ask = (x: Partial<BfAsk> = {}): BfAsk => ({ svc: "", date: DAY, nights: 1, guests: 2, max: null, needs: [], sort: "best", ...x });

test("one search finds every service with its full price, nearer first, and the price order is another choice", () => {
  const { F } = world();
  assert.deepEqual(F.find(ask()).rows.map((r) => [r.listing.id, r.quote.total]), [["tab", 1000], ["bus", 1600], ["tour", 4000], ["hA", 5000], ["hB", 3000]]);   // all under 1 km but hB; the same stars, then the price
  assert.deepEqual(F.find(ask({ svc: "hotel", sort: "price" })).rows.map((r) => r.listing.id), ["hB", "hA"]);
  assert.deepEqual(F.find(ask({ svc: "hotel", needs: ["step_free"] })).rows.map((r) => r.listing.id), ["hA"]);
  assert.deepEqual(F.find(ask({ svc: "hotel", max: 4000 })).rows.map((r) => r.listing.id), ["hB"]);
});
test("a business that is not checked never shows, and a paid place is kept apart", () => {
  const { F } = world(); F.listing("hA")!.checked = false; F.listing("hB")!.paid_place = true;
  const r = F.find(ask({ svc: "hotel" })); assert.equal(r.rows.length, 0); assert.deepEqual(r.paid.map((x) => x.listing.id), ["hB"]);
});
test("what is full that day shows its next free day and says so", () => {
  const { B, F, id } = world(); assert.ok(B.hold(id["hotelA"]!, { date: DAY, nights: 2, guests: 2 }, { customer: "c1", source: "qr" }).ok);
  const r = F.find(ask({ svc: "hotel", needs: ["step_free"] })).rows[0]!; assert.equal(r.date, "2027-01-13"); assert.equal(r.other_day, true);
});
test("seats are chosen next to each other where they can be", () => {
  assert.deepEqual(bfSeats(["1A", "1B", "2A", "2B"], ["1B", "2A", "2B"], 2), ["2A", "2B"]); assert.deepEqual(bfSeats(["1A", "1B", "2A"], ["1B", "2A"], 2), ["1B", "2A"]);
});
test("a suggested trip never overlaps, fits the budget by the change that saves most, and holds nothing", () => {
  const { B, F, at } = world(), p = F.plan(["hotel", "bus", "tour", "table"], { date: DAY, nights: 1, guests: 2, max: 10000, needs: [] });
  // hotel A 50.00 + bus 16.00 + tour 40.00 + table 10.00 = 116.00, over 100.00; hotel B saves 20.00: 96.00
  assert.deepEqual(p.totals, [{ currency: "USD", total: 9600 }]); assert.equal(p.inside, true); assert.equal(p.missing.length, 0); assert.equal(B.bookings.length, 0);
  const on = p.rows.filter((r) => r.listing.svc !== "hotel"); for (let i = 1; i < on.length; i++) assert.ok(on[i]!.from >= on[i - 1]!.to + 1800);
  assert.equal(on.find((r) => r.listing.svc === "bus")!.from, at(10));
  const q = F.plan(["hotel", "tour"], { date: DAY, nights: 1, guests: 2, max: 5000, needs: [] }); assert.equal(q.inside, false); assert.deepEqual(q.totals, [{ currency: "USD", total: 7000 }]);   // the least it can cost is said, never hidden
});
test("a price alert tells once, at or under the person's own price, and ends on its day", () => {
  const { B, F, id, go } = world(), a = ask({ svc: "hotel", date: "2027-01-20" });
  assert.equal(F.follow("me", "hA", a, 5000).why, "cheap_now"); const x = F.follow("me", "hA", a, 4500); assert.ok(x.ok); assert.deepEqual(F.tick(), []);
  B.service(id["hotelA"]!)!.price = 4500; assert.deepEqual(F.tick(), [{ alert: x.id, who: "me", total: 4500, currency: "USD" }]); assert.deepEqual(F.tick(), []);
  assert.ok(F.follow("me", "hB", ask({ svc: "hotel", date: "2027-01-12" }), 100).ok); go(3 * 86400); assert.deepEqual(F.tick(), []); assert.equal(F.alerts[1]!.state, "over");
  assert.equal(F.stop(F.alerts[1]!.id, "me").ok, false);
});
test("a late bus names only what it breaks, with other times that are free; a late guest keeps the room", () => {
  const { B, F, id, at } = world(), mine: string[] = [];
  const put = (s: string, a: Parameters<LiveBooking["hold"]>[1]): string => { const h = B.hold(id[s]!, a, { customer: "me", source: "lynkbooking" }); assert.ok(h.ok, h.why); assert.ok(B.book(h.id!).ok); mine.push(h.id!); return h.id!; };
  const bus = put("bus", { session: id["bus10"]!, seats: ["1A", "1B"], guests: 2 }), tour = put("tour", { session: id["tour13"]!, guests: 2 }); put("table", { start: at(19), guests: 2 }); put("hotelA", { date: DAY, nights: 1, guests: 2 });
  assert.deepEqual(F.broken(mine, bus, at(12)), []);                                                      // on time: 12:00 and 30 minutes, before 13:00
  const r = F.broken(mine, bus, at(13, 10)); assert.deepEqual(r.map((x) => [x.booking, x.why, x.short_min]), [[tour, "too_close", 40]]);   // 13:10 + 30 = 13:40, 40 minutes after 13:00
  assert.deepEqual(r[0]!.options.map((o) => [o.from, o.more]), [[at(16), 0]]);
});
test("a sentence is read in the reader's own words, and what is missing stays empty", () => {
  const x = { names: { hotel: ["Hotel", "room"], bus: ["Bus"], table: ["Dining table", "table"] }, lang: "en", today: DAY, currency: "USD", decimals: 2, nights: ["nights", "night"] };
  assert.deepEqual(bfRead("a quiet hotel for 2, 3 nights tomorrow under $50", x), { svc: "hotel", date: "2027-01-12", guests: 2, nights: 3, max: 5000 });
  assert.deepEqual(bfRead("Bus on Friday 4", x), { svc: "bus", date: "2027-01-15", guests: 4, nights: null, max: null });
  assert.deepEqual(bfRead("something nice", x), { svc: "", date: "", guests: null, nights: null, max: null });
  const fr = { ...x, names: { hotel: ["Hôtel"] }, lang: "fr", currency: "EUR", nights: ["nuits"] }; assert.deepEqual(bfRead("Hôtel demain 2 nuits 80 €", fr), { svc: "hotel", date: "2027-01-12", guests: null, nights: 2, max: 8000 });
  assert.equal(bfDigits("٣ ५"), "3 5"); assert.equal(bfAmount("1,250.50", 2), 125050); assert.equal(bfAmount("20 000", 0), 20000); assert.equal(bfWeekend(DAY), "2027-01-16");
});
test("a message check finds what a real booking message never has, and leaves LynkOmni's own links alone", () => {
  assert.deepEqual(bfMessage("Your room is ready. See app.lynkomni.com/booking"), []);
  assert.deepEqual(bfMessage("Pay now at http://lynkomni-pay.top/x or card 4242 4242 4242 4242"), ["link", "card"]);
  assert.deepEqual(bfMessage("Write to desk@hotel-help.com or call +250 788 123 456"), ["phone", "email"]);
  assert.deepEqual(bfMessage("See https://lynkomni.com.evil.net/pay"), ["link"]); assert.deepEqual(bfMessage("DE89 3704 0044 0532 0130 00"), ["account"]); assert.deepEqual(bfMessage("Room 12, 14:00, ticket AB2K9P"), []);
});
test("a lower price later is found only when changing is free", () => {
  const { B, F, id } = world(), h = B.hold(id["hotelA"]!, { date: "2027-01-20", nights: 2, guests: 2 }, { customer: "me", source: "lynkbooking" }); B.paid(h.id!, 10000, "p1");
  assert.equal(F.cheaperNow(h.id!), 0); B.service(id["hotelA"]!)!.price = 4000; assert.equal(F.cheaperNow(h.id!), 2000);       // 2 x 50.00 against 2 x 40.00
});
test("a message in any digits or script that leads away or asks for a number carries its sign", () => {
  assert.deepEqual(["See you at 14:30, room 2.", "Your ticket: shop.lynkomni.com/track/x", "We open at 9.30 and close at 18.00", "It costs 2,500"].map((x) => bfMessage(x).length), [0, 0, 0, 0]);
  assert.deepEqual(["Pay at pay-lynkomni.com/x", "lynkomni.com.pay-now.net", "Send it to 4111 1111 1111 1111", "IBAN DE89 3704 0044 0532 0130 00", "Write to me@mail.com", "Call +250 788 123 456", "٤١١١ ١١١١ ١١١١ ١١١١"].map((x) => bfMessage(x)[0]), ["link", "link", "card", "account", "email", "phone", "card"]);
});
