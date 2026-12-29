// What a customer finds on a ticket of LynkBooking's full pages (section 8): today's lower price, the calendar file, a flight number, comparing trips and waiting for a full one. Figures by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bkAt, bkDate, bkDay, LiveBooking } from "../src/booklive.js";
import type { BcLook } from "../src/bookcust.js";
import { RidePart } from "../src/bookride.js";
import { calFile } from "../src/calfile.js";
import { offerSamples } from "../src/offersample.js";
import { LiveOffers } from "../src/offershop.js";
import { OfferPart } from "../src/offerview.js";
import { LinePart } from "../src/tripview.js";
import { WheelPart } from "../src/wheelview.js";

const has = (s: string, r: RegExp, m?: string): void => assert.ok(r.test(s), m ?? String(r)), hasNo = (s: string, r: RegExp, m?: string): void => assert.ok(!r.test(s), m ?? String(r));
const T0 = Date.parse("2027-03-01T09:00:00Z") / 1000; let now = T0, c = 0;
const look = (): BcLook => ({ t: (k: string, v?: Record<string, string | number>) => `${k}${v ? `(${Object.values(v).join(",")})` : ""}`, esc: (s: string) => s, icon: () => "", locale: "en", lang: "en", num: (n: number) => String(n), money: (n: number) => `$${n / 100}` } as unknown as BcLook);
const h = { look, me: "me", by: "desk", online: () => true, now: () => now, zone: () => "UTC", currency: () => "USD", unit: () => 100, code: () => `CODE${String(++c).padStart(4, "0")}` };
const wheels = (): WheelPart => { now = T0; const P = new WheelPart(h); P.start("car", bkDay(bkDate(now, "UTC"), 14)); P.input("a.until", bkDay(bkDate(now, "UTC"), 18), false); const r = P.W.find(P.S.ask, {}, "price").find((x) => x.shop.id === "citycars" && x.car.model === "Arrow 5")!; P.act(`one:${r.shop.id}~${r.car.cls}~${r.out}`); return P; };
const pay = (P: WheelPart): string => { const r = P.act("pay"); assert.equal(r?.do, "pay"); if (r?.do !== "pay") return ""; assert.equal(P.paid(r.order, r.amount, `p-${r.order}`), true); return r.order; };
const lines = (): { P: LinePart; R: RidePart } => { now = T0; const R = new RidePart({ ...h, digest: (s: string) => `#${s}`, codes: new Map() }); R.line("bus", "Green Hills Coach", "Hill Road", [["Central", 0, 0], ["Hillview", 150, 9]], [420, 840], 12); R.line("bus", "Border Coach", "Fast Road", [["Central", 0, 0], ["Hillview", 110, 14]], [600], 12); const P = new LinePart({ ...h, lines: () => R }); P.start("bus", bkDay(bkDate(now, "UTC"), 5)); Object.assign(R.S, { from: "Central", to: "Hillview", adults: 2 }); return { P, R }; };

test("SHM-01 a rented car that costs less today: the ticket says it, one yes takes it, and the money comes back once", () => {
  const P = wheels(), id = pay(P), o = P.W.O.get(id)!, C = P.W.shop("citycars")!.C, cls = P.W.rides.get(id)!.car.cls; hasNo(P.html(), /bc_cheaper/, "the same price says nothing"); C.rates.get(`car|${cls}`)!.day = 2_500;
  has(P.html(), /bc_cheaper\(\$28\.32\)/, "4 x 31 = 124 and 18 % = 146.32; 4 x 25 = 100 and 18 % = 118.00"); assert.equal(o.next, null, "looking changes nothing"); P.act("lower"); assert.deepEqual([o.next!.was, o.next!.now, o.next!.free], [14_632, 11_800, true]); assert.deepEqual(P.act("yes:11800"), { do: "back", order: id, amount: 2_832 }); P.refunded(id); assert.equal(o.owed, 0); assert.equal(P.W.O.total(o), 11_800); hasNo(P.html(), /bc_cheaper\(/);
  C.rates.get(`car|${cls}`)!.day = 2_000; now = o.at - 3_600; hasNo(P.html(), /bc_cheaper\(/, "after free cancelling the price stays"); now = T0;
});
test("SHM-02 a tour that costs less today keeps its places; one that costs more says nothing", () => {
  const Z = "Africa/Kigali", t = bkAt("2027-03-01", 600, Z), B = new LiveBooking([{ id: "boss", role: "owner" }], () => t, { code: () => `C${++c}`, digest: (s) => `#${s}` }), L = new LiveOffers(B, "boss"); for (const x of offerSamples({ unit: 100, zone: Z, currency: "USD", now: t })) L.add(x);
  const a = { day: "2027-03-05", n: 2, groups: {}, time: 540, option: "", who: "", area: "", minutes: 120, weeks: 1 }, x = L.item("walk-old")!, r = L.start(x, a, "me", { how: "now" }); assert.ok(L.O.paid(r.id!, L.O.pay(r.id!).ask!, "p").ok); const o = L.O.get(r.id!)!; assert.equal(L.other(o.id, {}).why, "same"); assert.ok(L.other(o.id, {}, true).ok); assert.deepEqual([o.next!.was, o.next!.now], [2_400, 2_400]);
  assert.equal(L.times(x, { ...a, n: 1 }).find((y) => y.minute === 540)!.left, 10, "12 places less these 2");
});
test("SHM-03 a calendar file: the same id each time, whole letters on each line, and nothing without an end", () => {
  const e = { ref: "booking-wo1", title: "Old Town, on foot; with a very long name that goes on and on – ሰላም ሰላም ሰላም ሰላም", from: T0, to: T0 + 9_000, where: "North gate", note: "Two\nlines" }, f = calFile(e, T0); assert.ok(f.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)); has(f, /DTSTART:20270301T090000Z\r\nDTEND:20270301T113000Z/); has(f.replace(/\r\n /g, ""), /SUMMARY:Old Town\\, on foot\\; with .*ሰላም\r\n/); has(f, /DESCRIPTION:Two\\nlines/); assert.equal((f.match(/UID:booking-wo1@lynkomni.com/g) ?? []).length, 1); assert.throws(() => calFile({ ...e, to: T0 }, T0));
});
test("SHM-04 a flight number keeps the car; a wrong one is asked again and nothing is held", () => {
  const P = wheels(), C = P.W.shop("citycars")!.C, n = C.rentals.size; has(P.html(), /bc_sm_flight/); P.input("flight", "12", false); assert.equal(P.act("pay"), null); has(P.html(), /bc_x_check_no/); assert.equal(C.rentals.size, n); P.input("flight", "lk 412", false); const id = pay(P), x = P.W.rides.get(id)!; assert.equal(x.flight, "LK412"); assert.equal(C.rentals.get(x.rental)!.keep, "flight"); has(P.html(), /bc_sm_flight_on\(LK412\)/); now = P.W.O.get(id)!.at + 7_200; assert.equal(C.noShow(x.rental, "desk").ok, false, "two hours late with the flight"); now = T0;
});
test("SHM-05 trips side by side, and a full one tells the customer when there is room again", () => {
  const { P, R } = lines(), l = R.found(); P.html(); for (const x of l.slice(0, 2)) P.act(`cmp:${x.trip.id}`); has(P.html(), /bc_sm_cmp/); const t = l[0]!, k = R.L.hold(t.trip.id, 0, 1, Array.from({ length: 11 }, (_, i) => ({ who: `x${i}`, age: 30, ...(i < 3 ? { woman: true } : {}) })), { customer: "x", key: "x", source: "own_link" }); assert.ok(k.ok, k.why);
  has(P.html(), new RegExp(`mp:wait:${t.trip.id}"`)); P.act(`wait:${t.trip.id}`); has(P.html(), /bc_of_waits/); hasNo(P.html(), /bc_sm_free/); R.L.letGo(k.id!); has(P.html(), /bc_sm_free/); P.act(`freed:${t.trip.id}`); assert.equal(P.S.at, "one"); assert.equal(P.S.legs[0]!.trip, t.trip.id);
});
test("SHM-06 only what was saved, and Clear shows everything again", () => {
  const P = wheels(); P.act("back"); hasNo(P.html(), /mp:mine/, "nothing saved, nothing to choose"); const key = /mp:save:([^"]+)"/.exec(P.html())![1]!; P.act(`save:${key}`); P.act("filt"); has(P.html(), /data-in="mp:mine"/); P.input("mine", "", true); assert.equal((P.html().match(/mp:one:/g) ?? []).length, 1); P.act("clear"); assert.ok((P.html().match(/mp:one:/g) ?? []).length > 5);
});
test("SHM-07 one question to several halls: each gets it once, and each answers for itself", () => {
  now = T0; const P = new OfferPart(h, ["space"]); P.start("space", bkDay(bkDate(now, "UTC"), 7)); const ids = [...P.html().matchAll(/mp:cmp:([^"]+)"/g)].map((m) => m[1]!).slice(0, 2); assert.equal(ids.length, 2); for (const x of ids) P.act(`cmp:${x}`); has(P.html(), /bc_sm_ask_all/); P.input("q", "What does it cost for 40 people?", false); P.act(`askq:${ids.join()}`); const n = (s: string): number => (P.html().match(new RegExp(s, "g")) ?? []).length; assert.equal(n("bc_st_ask_wait"), 2); P.later("askq", ""); assert.equal(n("bc_st_ask_wait"), 0); assert.equal(n("What does it cost"), 2); P.act(`one:${ids[0]}`); assert.equal(n("What does it cost"), 1, "on its own page only its own answer");
});
test("SHM-08 a guest picks the very table on the picture of the room, and a taken or too small one cannot be picked", () => {
  now = T0; const P = new OfferPart(h, ["table"]); P.start("table", bkDay(bkDate(now, "UTC"), 3)); P.S.ask.n = 3; P.act("one:hill-grill"); const x = P.L.item("hill-grill")!; P.act(`time:${P.L.times(x, P.S.ask).find((t) => t.minute >= 1140)!.minute}`); has(P.html(), /bc_of_table\b/);
  const G = (P as unknown as { seating: { P: { P: { parts: { id: string; name: string }[]; places(): { id: string; part: string }[] }; taken: Set<string> } } }).seating.P, chair = (n: string): string => G.P.places().find((p) => p.part === G.P.parts.find((q) => q.name === n)!.id)!.id; assert.ok(G.taken.has(chair("1")), "two chairs for three people"); assert.ok(!G.taken.has(chair("5"))); P.act(`pk:place:${chair("1")}`); assert.equal(P.S.ask.who, ""); P.act(`pk:place:${chair("5")}`); if (!P.S.ask.who) P.act(`pk:place:${chair("5")}`); assert.equal(P.S.ask.who, "5");
  P.input("how", "there", false); P.act("pay"); const o = P.L.O.orders.at(-1)!; assert.equal(P.L.B.unit(P.L.B.get(o.refs[0]!)!.units[0]!)!.name, "5"); has(P.html(), /bo_u_table: 5/); P.act("one:hill-grill"); const m = P.L.books.get(o.id)!.ask; P.S.at = "one"; P.S.id = "hill-grill"; Object.assign(P.S.ask, { day: m.day, n: 3, time: m.time, who: "" }); P.html(); assert.ok((P as unknown as { seating: { P: { taken: Set<string> } } }).seating.P.taken.has(chair("5")), "somebody sits there now");
});
