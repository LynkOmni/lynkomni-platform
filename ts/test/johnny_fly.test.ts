// Johnny's flight tasks on sample suppliers (LynkBooking section 8; blueprint 64.12.7 and the 510 tasks). Every expected figure is worked by
// hand in the comment beside it. Names, airlines and prices are invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveFlights, tvAge, tvDays, tvLine, tvMinutes, tvNameFits, tvPrice, tvAges, tvWarns, tvYears } from "../src/flightlive.js";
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
test("FLY-10 the passport's name and the ticket's name", () => {
  const line = (fam: string, giv: string): string => `P<CMR${`${fam}<<${giv}`.padEnd(39, "<")}`; const L = line("NGONO<MBARGA", "MARIE<CLAIRE<ESTELLE");
  assert.equal(L.length, 44); assert.equal(tvNameFits("Marie Claire", "Ngono-Mbarga", L), "fits"); assert.equal(tvNameFits("Marie-Estelle", "Ngono Mbarga", L), "fits");
  assert.equal(tvNameFits("Claire Marie", "Ngono Mbarga", L), "given"); assert.equal(tvNameFits("Marie", "Ngono", L), "family"); assert.equal(tvNameFits("Mary", "Ngono Mbarga", L), "given"); assert.equal(tvNameFits("Marie", "Ngono Mbarga", "P<CMR"), "unreadable");
  const w = world([offer({ needs_passport: true })]), p = grown(1)[0]!; assert.equal(w.F.start("f1", { people: [{ ...p, name: "family" }], bags: 0 }, "x").why, "name"); assert.equal(w.F.start("f1", { people: [p], bags: 0 }, "x").why, "name"); assert.equal(w.F.start("f1", { people: [{ ...p, name: "fits" }], bags: 0 }, "x").ok, true);      // stopped long before a ticket
  assert.equal(tvLine("Øyvind Þór O’Brien"), "OEYVIND<THOR<O<BRIEN"); assert.equal(tvLine("Straße"), "STRASSE");
  const long = `P<LKA${"WICKRAMASINGHE<ARACHCHIGE<DONA<ANURADHA".slice(0, 39)}`; assert.equal(tvNameFits("Nimali", "Wickramasinghe Arachchige Dona Anuradhani", long), "cut");      // the passport itself shortened it: a person looks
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
