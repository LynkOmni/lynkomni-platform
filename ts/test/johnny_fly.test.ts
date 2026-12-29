// Johnny's flight tasks on sample suppliers (LynkBooking section 8; blueprint 64.12.7 and the 510 tasks). Every expected figure is worked by
// hand in the comment beside it. Names, airlines and prices are invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveFlights, tvAbroad, tvAdds, tvAge, tvDays, tvMayFix, tvMinutes, tvPassNo, tvPassWhy, tvPrice, tvAges, tvWarns, tvYears } from "../src/flightlive.js";
import { tvAskHelp, tvCheaper, tvHelpAnswer, tvHelpState, tvNewDate, tvRepair, tvRepaired, tvSplit } from "../src/flightcare.js";
import { tdCheckIn, TdGroups, tdNames, tdPriceWord } from "../src/flightday.js";
import type { TvOther } from "../src/flightcare.js";
import type { TvAirport, TvAsk, TvDoors, TvLeg, TvOffer, TvPerson, TvSlice, TvTerms } from "../src/flightlive.js";

const A: Record<string, TvAirport> = { NBO: { code: "NBO", zone: "Africa/Nairobi", country: "KE" }, DLA: { code: "DLA", zone: "Africa/Douala", country: "CM" }, ADD: { code: "ADD", zone: "Africa/Addis_Ababa", country: "ET" }, CDG: { code: "CDG", zone: "Europe/Paris", country: "FR" }, AKL: { code: "AKL", zone: "Pacific/Auckland", country: "NZ" }, HNL: { code: "HNL", zone: "Pacific/Honolulu", country: "US" }, LHR: { code: "LHR", zone: "Europe/London", country: "GB" } };
const at = (s: string): number => Date.parse(`${s}:00Z`) / 1000, T0 = at("2026-12-01T09:00");
const leg = (number: string, from: string, to: string, dep: string, arr: string, airline = "XA"): TvLeg => ({ airline, number, from: A[from]!, to: A[to]!, dep: at(dep), arr: at(arr) });
const fare = (a: [number, number], c: [number, number] = a, i: [number, number] = [0, 0]): TvSlice["fare"] => ({ adult: { base: a[0], tax: a[1] }, child: { base: c[0], tax: c[1] }, infant: { base: i[0], tax: i[1] } });
const TERMS: TvTerms = { cancel: "fee", cancel_fee: 5000, change: "fee", change_fee: 5000, free_s: 86_400, moved_min: 180, refund_days: 7, back_order: "card_first" };
const out = leg("204", "NBO", "DLA", "2027-02-10T06:00", "2027-02-10T10:30"), home = leg("205", "DLA", "NBO", "2027-02-20T12:00", "2027-02-20T16:20");
const offer = (x: Partial<TvOffer> = {}): TvOffer => ({ id: "f1", supplier: "S1", slices: [{ legs: [out], fare: fare([20_000, 4_000], [15_000, 4_000], [2_000, 500]) }, { legs: [home], fare: fare([18_000, 3_500], [13_500, 3_500], [1_800, 500]) }], currency: "USD", terms: TERMS, bags: 1, bag_price: 3_000, hold: null, ends: T0 + 3600, card: true, alone_age: null, ...x });
const grown = (n: number, k = 0): TvPerson[] => Array.from({ length: n }, (_, i) => ({ ref: `vault:p${i + k}`, born: "1990-05-05", passport: "KE" }));
function world(offers: TvOffer[], x: Partial<TvDoors> = {}): { F: LiveFlights; pass: (s: number) => void; to: (s: string) => void } {
  let now = T0; const F: LiveFlights = new LiveFlights({ now: () => now, reprice: (id) => F.offers.find((o) => o.id === id) ?? null, partner_pay: false, fee: () => 500, ...x }); F.offers = offers; return { F, pass: (s) => { now += s; }, to: (s) => { now = at(s); } };
}
function bought(o: TvOffer, ask: TvAsk = { people: grown(1), bags: 0 }): ReturnType<typeof world> & { id: string } {
  const w = world([o]), id = w.F.start(o.id, ask, "payer").id!, p = w.F.pay(id); w.F.paid(id, p.ask!, "prov1"); w.F.ticketed(id, "REF123", ask.people.map((q, i) => ({ who: q.ref, number: `T${i}` }))); return { ...w, id };
}

test("FLY-01 a family of five with an infant and bags: the first price is the price paid", () => {
  const people: TvPerson[] = [...grown(2), { ref: "c1", born: "2018-03-01" }, { ref: "c2", born: "2020-07-07" }, { ref: "i1", born: "2026-01-15" }], w = world([offer()]), row = w.F.find({ people, bags: 6 })[0]!;
  // adults 2 x (24,000 + 21,500) = 91,000; children 2 x (19,000 + 17,000) = 72,000; infant 2,500 + 2,300 = 4,800
  // four people have a bag in the price, so 6 - 4 = 2 more bags x 3,000 x 2 directions = 12,000; LynkOmni's fee 500
  assert.equal(row.price.total, 91_000 + 72_000 + 4_800 + 12_000 + 500); assert.equal(row.price.total, 180_300);
  const id = w.F.start("f1", { people, bags: 6 }, "payer").id!; assert.equal(w.F.pay(id).ask, 180_300);
  assert.equal(w.F.can(offer(), { people: [people[0]!, people[4]!, { ref: "i2", born: "2026-02-02" }], bags: 0 }), "infants");     // two infants, one lap
});
test("FLY-02 paid and no ticket: owed back in full, never confirmed", () => {
  const w = world([offer()]), id = w.F.start("f1", { people: grown(1), bags: 0 }, "payer").id!; w.F.pay(id); w.F.paid(id, 46_000, "prov1");      // 24,000 + 21,500 + 500
  const o = w.F.get(id)!; assert.equal(o.state, "ticketing"); w.pass(1800); assert.deepEqual(w.F.tick().refund_due, []); w.pass(1); assert.deepEqual(w.F.tick().refund_due, [id]);
  assert.equal(o.state, "refund_due"); assert.deepEqual([o.owed!.card, o.owed!.who], [46_000, "airline"]); assert.equal(w.F.ticketed(id, "LATE", [{ who: "vault:p0", number: "T" }]).ok, false);
  assert.equal(w.F.refunded(id, 46_001, "b0").ok, false); w.F.refunded(id, 46_000, "b1"); assert.equal(o.state, "refunded");
});
test("FLY-03 every answer comes twice: one payment, one ticket, one refund", () => {
  const w = world([offer()]), id = w.F.start("f1", { people: grown(1), bags: 0 }, "payer").id!, o = w.F.get(id)!; w.F.pay(id); assert.equal(w.F.pay(id).why, "waits");
  for (let i = 0; i < 2; i++) assert.equal(w.F.paid(id, 46_000, "prov1").ok, true); assert.equal(w.F.paidIn(o), 46_000);
  for (let i = 0; i < 2; i++) assert.equal(w.F.ticketed(id, "REF123", [{ who: "vault:p0", number: "T1" }]).ok, true);
  assert.equal(w.F.ticketed(id, "OTHER", [{ who: "vault:p0", number: "T2" }]).why, "second_answer"); assert.equal(o.tickets.length, 1);
});
test("FLY-04 the price rises during checkout: nothing is asked of the provider before a new yes", () => {
  const w = world([offer()]), id = w.F.start("f1", { people: grown(1), bags: 0 }, "payer").id!; w.F.offers = [offer({ slices: [{ legs: [out], fare: fare([23_100, 4_000]) }, offer().slices[1]!] })];
  const r = w.F.pay(id); assert.equal(r.why, "price_changed"); assert.equal(r.ask, undefined); assert.equal(w.F.get(id)!.state, "asks_yes");
  assert.equal(w.F.accept(id, 46_000).ok, false); assert.equal(w.F.accept(id, 49_100).ok, true);                     // 46,000 + 3,100
  assert.equal(w.F.pay(id).ask, 49_100);
  w.F.offers = []; const v = world([offer()]), k = v.F.start("f1", { people: grown(1), bags: 0 }, "p").id!; v.F.offers = []; assert.equal(v.F.pay(k).why, "gone"); assert.equal(v.F.get(k)!.state, "ended");
});
test("FLY-05 a hold keeps the seat; the price only where the airline says so", () => {
  const seat = world([offer({ hold: { until: T0 + 7200, price_kept: false }, ends: T0 + 9000 })]), a = seat.F.start("f1", { people: grown(1), bags: 0 }, "p").id!; seat.F.offers[0] = { ...seat.F.offers[0]!, bag_price: 1, slices: [{ legs: [out], fare: fare([25_000, 4_000]) }, offer().slices[1]!] };
  assert.equal(seat.F.pay(a).why, "price_changed"); assert.equal(seat.F.get(a)!.next!.total, 51_000);                // 46,000 + 5,000
  const kept = world([offer({ hold: { until: T0 + 7200, price_kept: true }, ends: T0 + 9000 })]), b = kept.F.start("f1", { people: grown(1), bags: 0 }, "p").id!; kept.F.offers = seat.F.offers; assert.equal(kept.F.pay(b).ask, 46_000);
  const late = world([offer({ hold: { until: T0 + 7200, price_kept: true }, ends: T0 + 9000 })]), c = late.F.start("f1", { people: grown(1), bags: 0 }, "p").id!; late.pass(7200); assert.deepEqual(late.F.tick().ended, [c]); assert.equal(late.F.pay(c).ok, false);
});
test("FLY-06 over the date line and a clock change: local days and hours are right", () => {
  // Auckland 13 Feb 2027 22:00 local (UTC+13) is 09:00 UTC; Honolulu 07:30 local (UTC-10) is 17:30 UTC on 13 Feb: it lands on the morning of the same date it left at night
  const l = leg("9", "AKL", "HNL", "2027-02-13T09:00", "2027-02-13T17:30"); assert.equal(tvMinutes({ legs: [l], fare: fare([1, 1]) }), 510); assert.equal(tvDays(l), 0);
  const back = leg("10", "HNL", "AKL", "2027-02-15T20:00", "2027-02-16T05:00"); assert.equal(tvDays(back), 1);        // leaves 15 Feb 10:00 local, lands 16 Feb 18:00 local
  const over = leg("11", "AKL", "HNL", "2027-02-13T20:00", "2027-02-14T04:30"); assert.equal(tvDays(over), -1);      // leaves 14 Feb 09:00, lands 13 Feb 18:30: the day before
  // Paris goes from 02:00 to 03:00 on 28 March 2027. A night flight from Douala 27 March 23:00 UTC to 28 March 05:30 UTC takes 390 minutes, though the clocks say 00:00 to 07:30
  const dst = leg("12", "DLA", "CDG", "2027-03-27T23:00", "2027-03-28T05:30"); assert.equal(tvMinutes({ legs: [dst], fare: fare([1, 1]) }), 390); assert.equal(tvDays(dst), 0);
});
test("FLY-08 separate tickets with a short connection: named, measured and marked", () => {
  const o = offer({ slices: [{ legs: [leg("1", "NBO", "ADD", "2027-02-10T06:00", "2027-02-10T08:00")], fare: fare([9_000, 1_000]), separate: true }, { legs: [leg("77", "ADD", "CDG", "2027-02-10T10:10", "2027-02-10T17:30", "XB")], fare: fare([30_000, 6_000]), separate: true }] });
  assert.deepEqual(tvWarns(o, grown(1)).map((w) => [w.what, w.at, w.min]), [["separate", "ADD", 130], ["short", "ADD", 130]]);          // 08:00 to 10:10 is 130, under 180
  // the first flight lands 140 minutes late, at 10:20: ten minutes after the second left. The second ticket is its own, so it is cancelled by its own rule: 30,000 + 6,000 - 5,000
  const w = bought(o); w.F.moved(w.id, 0, 0, at("2027-02-10T08:20"), at("2027-02-10T10:20")); assert.deepEqual(w.F.missed(w.id), [{ slice: 1, leg: 0, short_min: 10, who: "traveller" }]); w.to("2027-02-10T10:20"); w.F.flew(w.id, 0); assert.equal(w.F.cancelling(w.id)!.back, 31_000);
  const one = bought(offer({ slices: [{ legs: [...o.slices[0]!.legs, ...o.slices[1]!.legs], fare: fare([39_000, 7_000]) }] })); one.F.moved(one.id, 0, 0, at("2027-02-10T08:20"), at("2027-02-10T10:20")); assert.equal(one.F.missed(one.id)[0]!.who, "airline");
  assert.equal(tvWarns(offer(), grown(1)).length, 0);                                                                 // a return ten days later is no connection
});
test("FLY-09 a transit visa is said before paying, and an unknown one is said to be unknown", () => {
  const o = offer({ slices: [{ legs: [leg("1", "NBO", "LHR", "2027-02-10T06:00", "2027-02-10T14:30"), leg("2", "LHR", "CDG", "2027-02-10T16:30", "2027-02-10T17:50")], fare: fare([30_000, 6_000]) }] });
  assert.deepEqual(tvWarns(o, grown(1), (p, place, transit) => (p === "KE" && place.country === "GB" && transit ? "needed" : "not_needed")).map((w) => [w.what, w.at]), [["visa_needed", "LHR"]]);
  assert.deepEqual(tvWarns(o, grown(1), () => "unknown").map((w) => w.what), ["visa_unknown"]); assert.deepEqual(tvWarns(o, [{ ref: "x", born: "1990-01-01" }], () => "not_needed").map((w) => w.what), ["visa_unknown"]);
});
test("FLY-10 a flight abroad takes the passport number, its country and its last day; the passport itself is for the airport", () => {
  const o = offer(), p = { no: "ab 123-4567", from: "KE", until: "2027-02-20" }; assert.equal(tvAbroad(o), true, "Kenya to Cameroon"); assert.equal(tvAbroad(offer({ slices: [{ legs: [leg("9", "NBO", "NBO", "2027-02-10T06:00", "2027-02-10T07:00")], fare: fare([1, 1]) }] })), false, "inside one country none is asked");
  assert.equal(tvPassNo(p.no), "AB1234567"); assert.equal(tvPassWhy(p, o), null, "good on the last day of the trip, 20 February"); assert.equal(tvPassWhy({ ...p, until: "2027-02-19" }, o), "old"); assert.equal(tvPassWhy({ ...p, no: "AB1" }, o), "no"); assert.equal(tvPassWhy({ ...p, no: "AB12*4567" }, o), "no"); assert.equal(tvPassWhy({ ...p, from: "" }, o), "from"); assert.equal(tvPassWhy({ ...p, until: "2027-02-30" }, o), "until");
  const w = world([o]), r = w.F.start("f1", { people: [grown(1)[0]!], bags: 0 }, "x"); assert.equal(r.ok, true, "it can be booked before the passport is there"); assert.equal(JSON.stringify(w.F.get(r.id!)).includes("AB1234567"), false, "no number is in an order");
});
test("FLY-11 six friends share and one does not pay: no ticket, and every part is owed back", () => {
  const people = grown(6), w = world([offer()]), id = w.F.start("f1", { people, bags: 0 }, "p0").id!, o = w.F.get(id)!, who = ["a", "b", "c", "d", "e", "f"]; assert.equal(o.price.total, 273_500);      // 6 x 45,500 + 500
  w.F.share(id, who); assert.deepEqual(o.parts.map((p) => p.amount), [45_584, 45_584, 45_583, 45_583, 45_583, 45_583]);  // 273,500 / 6 = 45,583 and 2 over
  o.parts.slice(0, 5).forEach((p, i) => assert.equal(w.F.paid(id, p.amount, `r${i}`, { who: p.who }).ok, true)); assert.equal(o.state, "ready"); assert.equal(w.F.pay(id).why, "shared"); assert.equal(w.F.paid(id, 45_583, "x", { who: "a" }).why, "part");
  w.pass(3600); assert.deepEqual(w.F.tick().ended, [id]); assert.equal(o.state, "refund_due"); assert.equal(o.owed!.card, 227_917);             // 273,500 - 45,583
  assert.equal(o.tickets.length, 0);
});
test("FLY-12 a return ticket used one way: the money back to the last cent", () => {
  const w = bought(offer(), { people: grown(2), bags: 3 }), o = w.F.get(w.id)!; assert.equal(o.price.total, 2 * 45_500 + 6_000 + 500);                      // one bag more, both ways: 3,000 x 2
  w.to("2027-02-12T09:00"); w.F.flew(w.id, 0); const c = w.F.cancelling(w.id)!;
  // the way home for two: 2 x 18,000 base + 2 x 3,500 taxes + 3,000 bag - 2 x 5,000 = 36,000
  assert.deepEqual(c.lines, [{ what: "fare", amount: 36_000 }, { what: "tax", amount: 7_000 }, { what: "bags", amount: 3_000 }, { what: "airline_fee", amount: -10_000 }]); assert.equal(c.back, 36_000); assert.equal(c.kept, 97_500 - 36_000);
  assert.equal(w.F.cancel(w.id, 36_001).ok, false); w.F.cancel(w.id, 36_000); assert.equal(o.state, "refund_due"); assert.equal(o.owed!.by, at("2027-02-12T09:00") + 7 * 86_400);
  w.pass(7 * 86_400 + 1); assert.deepEqual(w.F.late().map((x) => x.id), [w.id]);
  const none = bought(offer({ terms: { ...TERMS, cancel: "taxes" } })); none.to("2027-01-10T09:00"); assert.equal(none.F.cancelling(none.id)!.back, 7_500);     // only the taxes: 4,000 + 3,500
  const quick = bought(offer({ terms: { ...TERMS, cancel: "taxes" } })); quick.pass(86_399); assert.equal(quick.F.cancelling(quick.id)!.back, 46_000); quick.pass(1); assert.equal(quick.F.cancelling(quick.id)!.back, 7_500);      // free for a day, with LynkOmni's fee
});
test("FLY-22 moved by 95 minutes, moved back, then cancelled: one story and the right to all the money", () => {
  const w = bought(offer({ terms: { ...TERMS, cancel: "taxes" } })), F = w.F; w.to("2027-01-10T09:00"); F.moved(w.id, 0, 0, out.dep + 95 * 60, out.arr + 95 * 60);
  assert.deepEqual(F.story(w.id).map((x) => x.min), [95]); assert.equal(F.get(w.id)!.right, false); assert.equal(F.cancelling(w.id)!.back, 7_500);
  F.moved(w.id, 0, 0, out.dep, out.arr); assert.deepEqual(F.story(w.id), []); F.moved(w.id, 0, 0, null, null); assert.equal(F.get(w.id)!.right, true); assert.equal(F.story(w.id)[0]!.now, null);
  F.moved(w.id, 0, 0, out.dep, out.arr); assert.equal(F.get(w.id)!.right, true); assert.equal(F.cancelling(w.id)!.back, 46_000);                        // back again, and the right stays
  assert.equal(F.get(w.id)!.changes.length, 4); F.keep(w.id); assert.equal(F.cancelling(w.id)!.back, 7_500); assert.equal(F.keep(w.id).ok, false);
});
test("FLY-23 the same flight from two suppliers: the truly cheaper one, with the reason", () => {
  // S2 asks 1,000 less but has no bag in the price: with one bag it is 45,500 - 1,000 + 2 x 3,000 = 50,500 and dearer than 45,500
  const cheap = offer({ id: "f2", supplier: "S2", bags: 0, slices: [{ legs: [out], fare: fare([19_000, 4_000]) }, offer().slices[1]!] }), w = world([cheap, offer()]);
  const one = w.F.find({ people: grown(1), bags: 1 }); assert.equal(one.length, 1); assert.equal(one[0]!.offer.supplier, "S1"); assert.deepEqual(one[0]!.beats, [{ supplier: "S2", more: 5_000, why: "cheaper" }]);
  assert.equal(w.F.find({ people: grown(1), bags: 0 })[0]!.offer.supplier, "S2");
  const same = world([offer({ id: "f3", supplier: "S3", terms: { ...TERMS, cancel: "taxes" } }), offer()]).F.find({ people: grown(1), bags: 0 })[0]!; assert.equal(same.offer.supplier, "S1"); assert.equal(same.beats[0]!.why, "refund");
});
test("FLY-24 a child of 11 alone: only where the airline takes one, and with both adults named", () => {
  const kid: TvPerson = { ref: "k", born: "2015-06-01" }, w = world([]), a = (p: TvPerson): TvAsk => ({ people: [p], bags: 0 }), eight = offer({ alone_age: 8 });
  assert.equal(w.F.can(offer(), a(kid)), "alone_no"); assert.equal(w.F.can(offer({ alone_age: 12 }), a(kid)), "alone_young"); assert.equal(w.F.can(eight, a(kid)), "alone_adults"); assert.equal(w.F.can(eight, a({ ...kid, brings: "vault:x" })), "alone_adults");
  assert.equal(w.F.can(eight, a({ ...kid, brings: "vault:x", meets: "vault:y" })), null); assert.equal(w.F.can(eight, a({ ref: "b", born: "2026-06-01" })), "alone_infant");
});
test("FLY-25 a child who turns 2 during the trip pays the infant fare going and the child fare coming back", () => {
  const p: TvPerson[] = [...grown(1), { ref: "b", born: "2025-02-15" }], g = tvAges(offer(), p); assert.deepEqual(g[1], ["infant", "child"]);
  assert.equal(tvPrice(offer(), g, 0, 0).total, 45_500 + 2_500 + 17_000); assert.equal(tvYears("2024-02-29", "2026-02-28"), 1); assert.equal(tvAge("2024-02-29", "2026-03-01"), "child");
});
test("FLY-26 $412.60 of airline credit and a card pay $655.15: each gets back what the rule says", () => {
  const o = offer({ slices: [{ legs: [out], fare: fare([60_015, 5_000]) }], terms: { ...TERMS, back_order: "credit_first" } }), w = world([o]), id = w.F.start("f1", { people: grown(1), bags: 0 }, "p").id!; assert.equal(w.F.pay(id).ask, 65_515);
  w.F.paid(id, 41_260, "cr", { how: "credit" }); assert.equal(w.F.get(id)!.state, "paying"); w.F.paid(id, 24_255, "ca"); w.F.ticketed(id, "R", [{ who: "vault:p0", number: "T" }]); w.to("2027-01-10T09:00");
  // 60,015 + 5,000 - 5,000 = 60,015 back; credit first 41,260, the card 18,755; LynkOmni's 500 and the airline's 5,000 stay
  const c = w.F.cancelling(id)!; assert.deepEqual([c.back, c.credit, c.card, c.kept], [60_015, 41_260, 18_755, 5_500]); w.F.cancel(id, 60_015); assert.equal(w.F.refunded(id, 41_261, "x", "credit").ok, false);
  w.F.refunded(id, 41_260, "x", "credit"); w.F.refunded(id, 18_755, "y"); assert.equal(w.F.get(id)!.state, "refunded");
});
test("no licensed way to take the money: not sold; with a partner that holds it, the partner owes the refund", () => {
  const o = offer({ card: false }); assert.equal(world([o]).F.can(o, { people: grown(1), bags: 0 }), "no_money_route"); assert.equal(world([o]).F.find({ people: grown(1), bags: 0 }).length, 0);
  const w = world([o], { partner_pay: true }), id = w.F.start("f1", { people: grown(1), bags: 0 }, "p").id!; w.F.pay(id); w.F.paid(id, 46_000, "z"); w.F.noTicket(id, "sold_out"); assert.equal(w.F.get(id)!.owed!.who, "partner");
});
test("the order of the list never looks at what LynkOmni earns", () => {
  const list = [offer({ id: "a" }), offer({ id: "b", slices: [{ legs: [leg("7", "NBO", "DLA", "2027-02-10T07:00", "2027-02-10T11:30")], fare: fare([19_000, 4_000]) }, offer().slices[1]!] })], ids = (fee: (o: TvOffer) => number): string[] => world(list, { fee }).F.find({ people: grown(1), bags: 0 }).map((r) => r.offer.id);
  assert.deepEqual(ids(() => 0), ["b", "a"]); assert.deepEqual(ids(() => 900), ["b", "a"]);
});

// ---- after booking (ts/src/flightcare.ts)
test("FLY-07 four cities on three airlines, one flight cancelled: the whole trip is put right", () => {
  const S = (l: TvLeg): TvSlice => ({ legs: [l], fare: fare([10_000, 2_000]) }), l1 = leg("1", "NBO", "ADD", "2027-03-01T06:00", "2027-03-01T08:10", "XA"), l2 = leg("2", "ADD", "CDG", "2027-03-04T20:00", "2027-03-05T04:00", "XB"), l3 = leg("3", "CDG", "DLA", "2027-03-05T14:00", "2027-03-05T20:30", "XC"), l4 = leg("4", "DLA", "NBO", "2027-03-09T10:00", "2027-03-09T14:20", "XA");
  const w = bought(offer({ slices: [S(l1), S(l2), S(l3), S(l4)] }), { people: grown(2), bags: 0 }), o = w.F.get(w.id)!; w.F.moved(w.id, 1, 0, null, null); assert.equal(o.right, true);
  const x = (id: string, dep: string, arr: string, seats: number, extra = 0): TvOther => ({ id, legs: [leg(id, "ADD", "CDG", dep, arr, "XB")], seats, extra });
  // two travellers, three hours before the next flight at 14:00: one that lands at 11:30 is too late, one seat is too few, 85.00 more comes after a free one
  const all = [x("late", "2027-03-05T03:00", "2027-03-05T11:30", 9), x("one", "2027-03-04T18:00", "2027-03-05T02:00", 1), x("dear", "2027-03-04T21:00", "2027-03-05T05:00", 9, 8_500), x("free", "2027-03-04T08:00", "2027-03-04T16:00", 4), x("near", "2027-03-05T01:00", "2027-03-05T09:00", 2)];
  const r = tvRepair(w.F, o, 1, all); assert.deepEqual(r.fits.map((f) => f.id), ["near", "free", "dear"]);              // near lands 5 hours from the first time, free 12 hours
  assert.equal(tvRepair(w.F, o, 1, [all[0]!]).stuck, "after"); assert.equal(tvRepair(w.F, o, 1, [all[1]!]).stuck, "seats"); assert.equal(tvRepair(w.F, o, 1, [{ ...x("b", "2027-03-01T10:00", "2027-03-01T18:00", 5) }]).stuck, "before");
  assert.equal(tvRepaired(w.F, o, 1, all[4]!, T0).ok, true); assert.deepEqual([o.right, w.F.story(w.id), w.F.missed(w.id)], [false, [], []]); assert.deepEqual(o.offer.slices.map((s) => s.legs[0]!.number), ["1", "near", "3", "4"]);
  assert.equal(w.F.paidIn(o), 2 * 4 * 12_000 + 500);                                                              // 96,500: nothing more was paid
});
test("FLY-13 the price drops after booking: a change is offered only when it saves money after fees", () => {
  const w = bought(offer()), o = w.F.get(w.id)!, at2 = (a: number): TvOffer => offer({ slices: [{ legs: [out], fare: fare([a, 4_000]) }, offer().slices[1]!] }); w.pass(2 * 86_400);
  // cancelling now gives 45,500 - 5,000 = 40,500; the new one costs a + 4,000 + 21,500 + 500
  assert.equal(tvCheaper(w.F, o, at2(15_000), 500), null);                                                         // 41,000: 45.00 cheaper on the screen, 5.00 dearer in truth
  assert.equal(tvCheaper(w.F, o, at2(14_500), 500), null);                                                         // 40,500: saves nothing
  assert.deepEqual(tvCheaper(w.F, o, at2(12_000), 500), { pay: 38_000, back: 40_500, saves: 2_500 });
  assert.equal(tvCheaper(w.F, o, { ...at2(12_000), bags: 0 }, 500), null); assert.equal(tvCheaper(w.F, o, { ...at2(12_000), terms: { ...TERMS, cancel: "taxes" } }, 500), null);      // fewer bags or a weaker right to cancel is not the same thing
  assert.equal(tvCheaper(w.F, o, offer({ slices: [{ legs: [{ ...out, dep: out.dep + 3600 }], fare: fare([12_000, 4_000]) }, offer().slices[1]!] }), 500), null);
  const v = bought(offer()), q = v.F.get(v.id)!; assert.deepEqual(tvCheaper(v.F, q, at2(15_000), 500), { pay: 41_000, back: 46_000, saves: 5_000 });         // inside the free hours everything comes back
});
test("FLY-19 help on every flight: confirmed, or clearly not yet", () => {
  const w = bought(offer({ slices: [{ legs: [leg("1", "NBO", "ADD", "2027-02-10T06:00", "2027-02-10T08:00", "XA"), leg("2", "ADD", "DLA", "2027-02-10T11:00", "2027-02-10T15:00", "XB")], fare: fare([20_000, 4_000]) }] })), o = w.F.get(w.id)!;
  let h = tvAskHelp(o, "vault:p0", "wheelchair"); assert.deepEqual(h.map((x) => [x.airline, x.state]), [["XA", "sent"], ["XB", "sent"]]);
  h = tvHelpAnswer(h, 0, 0, true); let s = tvHelpState(w.F, o, h, T0); assert.deepEqual([s.state, s.open.map((x) => x.airline), s.person], ["sent", ["XB"], false]);              // one of two: not confirmed
  s = tvHelpState(w.F, o, h, at("2027-02-08T11:00")); assert.equal(s.person, true);                                // 48 hours before the second flight, still no answer
  assert.equal(tvHelpState(w.F, o, h, at("2027-02-08T10:59")).person, false);
  s = tvHelpState(w.F, o, tvHelpAnswer(h, 0, 1, false), T0); assert.deepEqual([s.state, s.person], ["failed", true]); s = tvHelpState(w.F, o, tvHelpAnswer(h, 0, 1, true), T0); assert.deepEqual([s.state, s.open.length], ["confirmed", 0]);
});
test("FLY-21 nine on one booking: three take another date and one cancels", () => {
  const w = bought(offer(), { people: grown(9), bags: 11 }), o = w.F.get(w.id)!; w.pass(2 * 86_400);
  // 9 x 45,500 = 409,500; two more bags x 3,000 x 2 directions = 12,000; fee 500: 422,000
  assert.equal(o.price.total, 422_000); const who = ["vault:p0", "vault:p1", "vault:p2"], a = tvSplit(w.F, w.id, who, 1, T0).id!, b = tvSplit(w.F, w.id, ["vault:p3"], 1, T0).id!;
  const A1 = w.F.get(a)!, B1 = w.F.get(b)!; assert.deepEqual([A1.price.total, B1.price.total, o.price.total], [142_500, 51_500, 228_000]);      // 136,500 + 6,000; 45,500 + 6,000; 5 x 45,500 + 500
  assert.equal(142_500 + 51_500 + 228_000, 422_000); assert.deepEqual([A1.bags, B1.bags, o.bags], [4, 2, 5]); assert.deepEqual([A1, B1, o].map((x) => x.tickets.map((t) => t.number)), [["T0", "T1", "T2"], ["T3"], ["T4", "T5", "T6", "T7", "T8"]]);
  const later = offer({ slices: [{ legs: [{ ...out, dep: out.dep + 86_400, arr: out.arr + 86_400 }], fare: fare([21_500, 4_000]) }, offer().slices[1]!] }); assert.deepEqual(tvNewDate(A1, later), { fare: 4_500, fee: 15_000, ask: 19_500 });       // 3 x 1,500 and 3 x 5,000
  assert.equal(tvNewDate(A1, offer({ slices: [{ legs: [out], fare: fare([10_000, 4_000]) }, offer().slices[1]!] }))!.ask, 15_000);                // cheaper: only the airline's fee
  assert.equal(w.F.cancelling(b)!.back, 46_500); w.F.cancel(b, 46_500); assert.equal(B1.state, "refund_due"); assert.deepEqual([A1.state, o.state], ["ticketed", "ticketed"]);      // 51,500 - 5,000: only the one who left
  assert.equal(tvSplit(w.F, w.id, ["vault:p9"], 0, T0).ok, false);
});
const EXTRA = { brand: "standard" as const, cabin: "economy" as const, adds: [{ kind: "bag" as const, price: 3500 }, { kind: "meal" as const, price: 1200 }, { kind: "priority" as const, price: 900 }], covers: [{ kind: "bags" as const, price: 900, most: 120_000, insurer: "Sample Cover" }] };
const SEATS = (taken: string[] = []) => () => ({ across: 6, walks: [3], rows: [{ from: 1, to: 4, price: 2200, kind: "front" as const }, { from: 5, to: 28, price: 800, kind: "usual" as const }], taken });
test("FLY-31 seats, meals and cover: every price is the airline's own, and one total is asked", () => {
  const w = world([offer(EXTRA)], { seats: SEATS(["6C"]) }), two = { people: grown(2), bags: 0 }, seat = (who: number, slice: number, label: string) => ({ kind: "seat" as const, who, slice, leg: 0, label });
  assert.equal(w.F.start("f1", two, "x", [seat(0, 0, "6C")]).why, "seat_taken"); assert.equal(w.F.start("f1", two, "x", [seat(0, 0, "6A"), seat(1, 0, "6A")]).why, "seat_taken"); assert.equal(w.F.start("f1", two, "x", [seat(0, 0, "29A")]).why, "seat_taken", "no such row");
  const r = w.F.start("f1", two, "x", [seat(0, 0, "2A"), seat(1, 0, "6B"), { kind: "meal", who: 0, slice: 0, leg: 0, label: "halal" }, { kind: "priority", who: 1, slice: 1, leg: 0 }], ["bags"]), o = w.F.get(r.id!)!;
  // fares 2 x (24,000 + 21,500) = 91,000; seats 2,200 + 800; meal 1,200; board first 900; cover 2 x 900 = 1,800; LynkOmni's fee 500
  assert.equal(o.price.total, 91_000 + 3_000 + 1_200 + 900 + 1_800 + 500); assert.equal(o.price.total, 98_400); assert.equal(o.price.cover, 1_800); assert.equal(o.price.fare, 96_100, "the airline's part");
  assert.equal(w.F.pay(o.id).ask, 98_400); w.F.paid(o.id, 98_400, "p1"); w.F.ticketed(o.id, "R1", o.people.map((who, i) => ({ who, number: `T${i}` }))); assert.equal(w.F.cancelling(o.id)!.back, 98_400, "all of it while cancelling is free");
  w.pass(86_401); // after a day: fares 91,000 less 2 x 5,000; seats and extras stay with the airline; cover 1,800 comes back for 14 days
  assert.equal(w.F.cancelling(o.id)!.back, 91_000 - 10_000 + 1_800); w.pass(14 * 86_400); assert.equal(w.F.cancelling(o.id)!.back, 81_000);
});
test("FLY-32 a better seat after booking: only the difference, the ticket stays when the airline says no", () => {
  const w = world([offer(EXTRA)], { seats: SEATS() }), id = w.F.start("f1", { people: grown(1), bags: 0 }, "x", [{ kind: "seat", who: 0, slice: 0, leg: 0, label: "6A" }]).id!, o = w.F.get(id)!; w.F.pay(id); w.F.paid(id, 46_800, "p1"); w.F.ticketed(id, "R", [{ who: o.people[0]!, number: "T" }]);   // 24,000 + 21,500 + 800 + 500
  const front = [{ kind: "seat" as const, who: 0, slice: 0, leg: 0, label: "2A" }]; w.F.more(id, front); assert.equal(o.later!.ask, 1_400, "2,200 less the 800 already paid"); assert.equal(w.F.laterPay(id, 1_300).why, "changed"); w.F.laterPay(id, 1_400); w.F.paid(id, 1_400, "p2"); assert.equal(o.adds[0]!.label, "6A", "not theirs yet");
  w.F.laterAnswer(id, false); assert.deepEqual([o.later!.state, o.adds[0]!.label, o.state, o.price.total], ["owed", "6A", "ticketed", 46_800]); w.F.laterBack(id, 1_400); assert.equal(o.later!.state, "back");
  w.F.more(id, front); w.F.laterPay(id, 1_400); w.F.paid(id, 1_400, "p3"); w.F.paid(id, 1_400, "p3"); w.F.laterAnswer(id, true); assert.deepEqual([o.adds.length, o.adds[0]!.label, o.price.total, w.F.paidIn(o)], [1, "2A", 48_200, 48_200]);
});
test("FLY-33 another date: the dearer fare and the change fee, shown first and paid once", () => {
  const later = (n: number): TvOffer => ({ ...offer(EXTRA), id: "f2", slices: [{ legs: [{ ...out, dep: out.dep + 86_400, arr: out.arr + 86_400 }], fare: fare([20_000 + n, 4_000]) }, offer().slices[1]!] }), w = world([offer(EXTRA)], { seats: SEATS() }), id = w.F.start("f1", { people: grown(2), bags: 0 }, "x", [{ kind: "seat", who: 0, slice: 0, leg: 0, label: "6A" }]).id!, o = w.F.get(id)!; w.F.pay(id); w.F.paid(id, 92_300, "p1"); w.F.ticketed(id, "R", o.people.map((who, i) => ({ who, number: `T${i}` })));
  assert.equal(w.F.move(id, { ...later(0), brand: "light" }).why, "other_trip"); w.F.move(id, later(3_000)); assert.deepEqual([o.later!.fare, o.later!.fee, o.later!.ask], [6_000, 10_000, 16_000], "2 x 3,000 and 2 x 5,000"); w.F.laterPay(id, 16_000); w.F.paid(id, 16_000, "p2"); w.F.laterAnswer(id, true);
  assert.equal(o.offer.id, "f2"); assert.equal(o.adds[0]!.label, "", "a seat is chosen again on the new flight"); assert.deepEqual([o.price.total, w.F.paidIn(o)], [108_300, 108_300]); w.pass(86_401); assert.equal(w.F.cancelling(id)!.back, 97_000 - 10_000);   // fares 91,000 + 6,000 less 2 x 5,000
  w.F.move(id, later(-9_000)); assert.deepEqual([o.later!.fare, o.later!.ask], [0, 10_000], "a cheaper fare gives nothing back; the fee stays"); const fixed = world([offer({ ...EXTRA, brand: "light", terms: { ...TERMS, change: "no" } })]), f = fixed.F.start("f1", { people: grown(1), bags: 0 }, "x").id!; fixed.F.pay(f); fixed.F.paid(f, 46_000, "p"); fixed.F.ticketed(f, "R", [{ who: "vault:p0", number: "T" }]); assert.equal(fixed.F.move(f, later(0)).why, "no_change");
});
test("FLY-34 three fares of one flight are one row, and a baby has no seat of its own", () => {
  const w = world([offer(EXTRA), offer({ ...EXTRA, id: "f1l", brand: "light", bags: 0, slices: offer().slices.map((s) => ({ ...s, fare: fare([10_000, 4_000]) })) }), offer({ ...EXTRA, id: "f1f", brand: "flex", slices: offer().slices.map((s) => ({ ...s, fare: fare([30_000, 4_000]) })) })]), l = w.F.find({ people: grown(1), bags: 0 }); assert.equal(l.length, 1); assert.deepEqual(l[0]!.fares.map((r) => [r.offer.brand, r.price.total]), [["light", 28_500], ["standard", 46_000], ["flex", 68_500]]);
  const x = tvAdds(offer(EXTRA), [["adult", "adult"], ["infant", "infant"]], [{ kind: "seat", who: 1, slice: 0, leg: 0, label: "6A" }], SEATS()); assert.equal("why" in x && x.why, "lap");
});
test("FLY-35 credit instead of money back, used on the next flight of the same airline", () => {
  const w = world([offer()]), buy = (n: number): string => { const id = w.F.start("f1", { people: grown(1), bags: 0 }, "x").id!; w.F.pay(id); w.F.paid(id, 46_000, `p${n}`); w.F.ticketed(id, `R${n}`, [{ who: "vault:p0", number: `T${n}` }]); return id; };
  const taxes = world([offer({ terms: { ...TERMS, cancel: "taxes" } })]), id = taxes.F.start("f1", { people: grown(1), bags: 0 }, "x").id!; taxes.F.pay(id); taxes.F.paid(id, 46_000, "p"); taxes.F.ticketed(id, "R", [{ who: "vault:p0", number: "T" }]); assert.equal(taxes.F.creditOf(id), null, "all the money comes back in the first day"); taxes.pass(86_401);
  // money back: taxes 4,000 + 3,500 = 7,500; credit: 45,500 less the change fee 5,000 = 40,500
  assert.equal(taxes.F.cancelling(id)!.back, 7_500); assert.equal(taxes.F.creditOf(id)!.amount, 40_500); assert.equal(taxes.F.keepCredit(id, 40_000).why, "changed"); taxes.F.keepCredit(id, 40_500); taxes.F.offers = [offer({ ends: T0 + 200_000 })];
  const two = taxes.F.start("f1", { people: grown(1, 5), bags: 0 }, "x").id!, o = taxes.F.get(two)!; taxes.F.useCredit(two); assert.equal(taxes.F.pay(two).ask, 5_500, "46,000 less 40,500"); taxes.F.paid(two, 5_500, "q"); assert.equal(o.state, "ticketing"); assert.equal(taxes.F.credits[0]!.left, 0);
  taxes.F.noTicket(two, "sold_out"); assert.deepEqual([o.owed!.card, o.owed!.credit], [5_500, 40_500]); taxes.F.refunded(two, 40_500, "c", "credit"); assert.equal(taxes.F.credits[0]!.left, 40_500, "the credit is there again"); assert.ok(buy(1));
});
test("FLY-36 a spelling mistake is put right, another person never", () => {
  assert.equal(tvMayFix("Amina Otieno", "Ameena Otieno"), true); assert.equal(tvMayFix("Jose Nunez", "José Núñez"), false, "the same letters: nothing to do"); assert.equal(tvMayFix("Amina Otieno", "Daniel Otieno"), false); assert.equal(tvMayFix("Li", "Wu"), false); assert.equal(tvMayFix("Amina Otieno", "Amina Uwase"), false);
});
test("FLY-37 check-in opens a day before and closes an hour before; a group pays nothing before its yes", () => {
  const w = bought(offer()), o = w.F.get(w.id)!, dep = out.dep; assert.equal(tdCheckIn(w.F, o, dep - 86_401)!.state, "early"); assert.equal(tdCheckIn(w.F, o, dep - 86_400)!.state, "open"); assert.equal(tdCheckIn(w.F, o, dep - 3_600)!.state, "closed"); w.F.flew(w.id, 0); assert.equal(tdCheckIn(w.F, o, dep)!.slice, 1);
  let now = T0; const G = new TdGroups(() => now), x = { from: "NBO", to: "DLA", out: "2027-02-10", back: "" }; assert.equal(G.ask({ ...x, n: 9 }), null); const g = G.ask({ ...x, n: 45 })!; assert.equal(G.keep(g.id, 0), false); G.answer(g.id, { each: 44_691, currency: "USD", until: T0 + 100, names_by: T0 + 50, offer: offer() }); assert.equal(g.total, 2_011_095, "45 x 446.91"); assert.equal(G.keep(g.id, 2_011_094), false); assert.equal(G.keep(g.id, 2_011_095), true);
  const h = G.ask({ ...x, n: 10 })!; G.answer(h.id, { each: 100, currency: "USD", until: T0 + 100, names_by: T0 + 50, offer: offer() }); now = T0 + 100; assert.equal(G.keep(h.id, 1_000), false); assert.equal(h.state, "ended");
});
test("FLY-38 a code takes its amount off the fares, never off the taxes, and comes off the money back too", () => {
  const w = world([offer({ ends: T0 + 1e6 })]); w.F.promo("f1", { ref: "c1", amount: 5_000 }); const id = w.F.start("f1", { people: grown(1), bags: 0 }, "x").id!, o = w.F.get(id)!; assert.equal(o.price.total, 41_000, "46,000 less 5,000");
  w.F.pay(id); w.F.paid(id, 41_000, "p"); w.F.ticketed(id, "R", [{ who: "vault:p0", number: "T" }]); w.pass(86_401); // 38,000 - 5,000 fares, 7,500 taxes, less the airline's 5,000
  assert.equal(w.F.cancelling(id)!.back, 35_500); w.F.flew(id, 0); assert.equal(w.F.cancelling(id)!.back, 14_000, "18,000 - 2,500 + 3,500 - 5,000");
  const big = world([offer()]); big.F.promo("f1", { ref: "c", amount: 99_000 }); assert.equal(big.F.find({ people: grown(1), bags: 0 })[0]!.price.total, 8_000, "only taxes 7,500 and the fee 500"); assert.equal(big.F.promo("f1", { ref: "", amount: 5 }).ok, false);
});
test("FLY-39 a gift card and points pay first, and each gets its own part back", () => {
  const w = world([offer({ ends: T0 + 1e6 })]), id = w.F.start("f1", { people: grown(1), bags: 0 }, "x").id!, o = w.F.get(id)!, g = { id: "gift1", kind: "gift" as const, airline: "", left: 10_000, currency: "USD", until: T0 + 500_000 };
  w.F.addValue(g); w.F.addValue(g); w.F.addValue({ id: "pt1", kind: "points", airline: "XA", left: 3_000, currency: "USD", until: T0 + 900_000 }); w.F.addValue({ id: "pt2", kind: "points", airline: "XB", left: 9_000, currency: "USD", until: T0 + 900_000 }); assert.equal(w.F.credits.length, 3); assert.equal(w.F.creditFor(o.offer).length, 2, "another airline's points do not count");
  w.F.useCredit(id, ["gift", "points"]); assert.equal(w.F.pay(id).ask, 33_000, "46,000 - 10,000 - 3,000"); assert.equal(w.F.notPaid(id).ok, true, "the card said no: it can be tried again"); assert.equal(w.F.pay(id).ask, 33_000);
  w.F.paid(id, 33_000, "card"); assert.equal(o.state, "ticketing"); w.F.noTicket(id, "sold_out"); assert.deepEqual([o.owed!.card, o.owed!.credit], [33_000, 13_000]); w.F.refunded(id, 13_000, "b", "credit"); assert.deepEqual(w.F.credits.map((c) => c.left), [10_000, 3_000, 9_000]);
});
test("FLY-40 a licensed lender pays: a no takes nothing, a yes is one payment", () => {
  const w = world([offer()]), id = w.F.start("f1", { people: grown(2), bags: 0 }, "x").id!, o = w.F.get(id)!; assert.equal(w.F.lend(id, " ").ok, false); assert.equal(w.F.lend(id, "Lender").ask, 91_500, "2 x 45,500 + 500"); w.F.lent(id, false, "l1"); assert.deepEqual([o.state, w.F.paidIn(o), o.lender], ["ready", 0, undefined]);
  w.F.lend(id, "Lender"); w.F.lent(id, true, "l2"); assert.equal(o.state, "ticketing"); assert.equal(w.F.lent(id, true, "l3").ok, false); w.F.ticketed(id, "R", o.people.map((who) => ({ who, number: who }))); assert.equal(tvSplit(w.F, id, [o.people[0]!], 0, T0).ok, false, "a loan is for the whole booking");
});
test("FLY-41 another city on the same ticket: the difference and the airline's fee, once", () => {
  const w = bought(offer()), to = offer({ id: "f9", slices: [{ legs: [leg("300", "NBO", "CDG", "2027-02-10T06:00", "2027-02-10T14:30")], fare: fare([25_000, 4_000]) }, { legs: [leg("301", "CDG", "NBO", "2027-02-20T12:00", "2027-02-20T20:00")], fare: fare([25_000, 4_000]) }] });
  assert.equal(w.F.move(w.id, to).why, "other_trip"); assert.equal(w.F.move(w.id, { ...to, slices: [to.slices[0]!] }, true).why, "other_trip", "as many ways as before"); w.F.move(w.id, to, true); const l = w.F.get(w.id)!.later!; assert.deepEqual([l.fare, l.fee, l.ask], [12_500, 5_000, 17_500]); // 58,000 - 45,500
  w.F.laterPay(w.id, 17_500); w.F.paid(w.id, 17_500, "p2"); w.F.laterAnswer(w.id, true); assert.equal(w.F.get(w.id)!.offer.slices[0]!.legs[0]!.to.code, "CDG");
});
test("FLY-42 a group of 45: every name, one payment at the agreed price, one ticket each", () => {
  let now = T0; const G = new TdGroups(() => now), w = world([]), g = G.ask({ from: "NBO", to: "DLA", out: "2027-02-10", back: "2027-02-20", n: 45 })!; G.answer(g.id, { each: 44_691, currency: "USD", until: T0 + 100, names_by: T0 + 1000, offer: offer() }); assert.equal(G.named(g.id, w.F, "x").ok, false, "not before the yes"); G.keep(g.id, 2_011_095);
  const text = Array.from({ length: 45 }, (_, i) => `Person${"abcdefghi"[i % 9]} Family`).join("\n"); assert.deepEqual([tdNames(text).names.length, tdNames(text).bad], [45, 0]); assert.equal(tdNames("Amina Otieno\n\nDaniel\n").bad, 2); assert.equal(tdNames("Amina\tOtieno").names[0], "Amina Otieno");
  const r = G.named(g.id, w.F, "x"), o = w.F.get(r.id!)!; assert.equal(o.price.total, 2_011_095); assert.deepEqual(o.offer.slices.map((s) => s.fare.adult.base), [22_346, 22_345]); assert.equal(G.named(g.id, w.F, "x").ok, false, "once"); w.F.pay(o.id); w.F.paid(o.id, 2_011_095, "p"); assert.equal(w.F.ticketed(o.id, "R", o.people.slice(1).map((who) => ({ who, number: who }))).ok, false, "a name without a ticket"); assert.equal(w.F.ticketed(o.id, "R", o.people.map((who) => ({ who, number: who }))).ok, true);
  const h = G.ask({ from: "NBO", to: "DLA", out: "2027-02-10", back: "", n: 10 })!; G.answer(h.id, { each: 100, currency: "USD", until: T0 + 100, names_by: T0 + 1000, offer: offer() }); G.keep(h.id, 1_000); now = T0 + 1000; assert.equal(G.named(h.id, w.F, "x").why, "over"); assert.equal(h.state, "ended");
});
test("FLY-43 a price is called low, usual or high only from enough days that really were", () => {
  const past = Array.from({ length: 60 }, (_, i) => (i + 1) * 100); assert.equal(tdPriceWord(past.slice(0, 27), 1), null); // a quarter below 1,500 and a quarter above 4,500
  assert.deepEqual(tdPriceWord(past, 1_499), { word: "low", from: 1_500, to: 4_500, days: 60 }); assert.equal(tdPriceWord(past, 1_500)!.word, "usual"); assert.equal(tdPriceWord(past, 4_501)!.word, "high");
});
