// Finding and booking a place to sleep (LynkBooking section 8). Every expected figure is worked by hand beside it. Names and prices are invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bkAt, LiveBooking } from "../src/booklive.js";
import { LiveStays, stFits, stGroups } from "../src/stayshop.js";
import { LiveStayMore } from "../src/staymore.js";
import type { StAsk, StHouse, StRoom } from "../src/stayshop.js";

const Z = "Africa/Nairobi", T0 = Date.parse("2027-03-01T09:00:00Z") / 1000, D = "2027-04-05";
const ask = (x: Partial<StAsk> = {}): StAsk => ({ date: D, nights: 2, rooms: 1, adults: 2, young: [], pets: false, ...x });
function world(): { S: LiveStays; B: LiveBooking; h: StHouse; to: (t: number) => void } {
  let now = T0, c = 0; const B = new LiveBooking([{ id: "desk", role: "owner" }], () => now, { code: () => `CODE${++c}`, digest: (x) => `d${x}` }), S = new LiveStays(B, "desk"), room = (id: string, fits: number, young: number, n: number, price: number) => ({ id, name: id, beds: [{ kind: "double" as const, n: 1 }], m2: 20, fits, young, view: "" as const, has: [], n, price }), rate = (r: string, board: "none" | "breakfast", cancel: "free" | "part" | "none", there: boolean, bp: number) => ({ room: r, board, meal: board === "none" ? 0 : 1_000, cancel, there, bp });
  const h = S.add({ id: "h", name: "Lake", kind: "hotel", stars: 4, city: "Town", area: "Centre", at: [0, 0], middle_m: 500, about: "", has: ["wifi"], checked: true, rules: { enter: 840, leave: 660, children: true, pets: false, smoking: false, parties: false, quiet: null, deposit: 0, cards: true }, score: null, said: [], near: [], asks: [], pics: [], extras: [{ kind: "parking", price: 500, per: "night", most: 2 }, { kind: "transfer", price: 1_500, per: "stay", most: 2 }], zone: Z, currency: "USD",
    taxes: [{ name: "City tax", how: "guest_night", amount: 200, from: "2020-01-01", to: null, free_under: 12, most_nights: null, counts: "night" }], rooms: [room("double", 2, 1, 2, 10_000), room("family", 4, 2, 1, 16_000)], rates: [rate("double", "none", "none", false, 9_000), rate("double", "none", "free", true, 10_000), rate("double", "breakfast", "free", true, 10_000), rate("family", "none", "part", true, 10_000)] });
  return { S, B, h, to: (t) => { now = t; } };
}
const booked = (w: ReturnType<typeof world>, picks: { rate: string; n: number }[], a = ask(), x: Partial<Parameters<LiveStays["start"]>[4]> = {}): string => { const r = w.S.start("h", a, picks, "me", { how: "now", ...x }); assert.equal(r.ok, true, r.why); w.S.paid(r.id!, w.S.pay(r.id!).ask!, `p${r.id}`); return r.id!; };

test("STY-101 people over rooms: a grown-up in each, children where there is room", () => {
  assert.deepEqual(stGroups({ rooms: 2, adults: 3, young: [4, 9] })!.map((g) => [g.guests, g.young]), [[2, [4]], [1, [9]]]); assert.equal(stGroups({ rooms: 3, adults: 2, young: [] }), null, "a room without a grown-up"); assert.equal(stGroups({ rooms: 1, adults: 1, young: [18] }), null);
  const r = { fits: 2, young: 1 } as StRoom; assert.equal(stFits(r, { guests: 2, young: [1] }), true, "a baby in a cot"); assert.equal(stFits(r, { guests: 2, young: [8, 9] }), false); assert.equal(stFits(r, { guests: 3, young: [] }), false, "a bed put in is for a child");
});
test("STY-102 the first price is the whole price: nights, meals and tax", () => {
  const { S } = world(); // breakfast room: 2 x 10,000 + meals 2 people x 1,000 x 2 nights + tax 2 x 200 x 2
  const q = S.quote("h-3", ask(), { guests: 2, young: [] }); assert.equal(typeof q !== "string" && q.total, 20_000 + 4_000 + 800); const k = S.quote("h-3", ask(), { guests: 2, young: [8] }); // the child eats for half: 500 x 2, and pays no tax under 12
  assert.equal(typeof k !== "string" && k.total, 25_800); assert.equal(S.find("Town", ask())[0]!.best.total, 18_800, "the cheapest way: 2 x 9,000 + 800"); assert.equal(S.find("Town", ask(), { free: true })[0]!.best.total, 20_800); assert.equal(S.find("Town", ask(), { board: true })[0]!.best.total, 24_800); assert.equal(S.find("Town", ask({ pets: true })).length, 0); assert.equal(S.find("Town", ask(), { most: 9_300 }).length, 0, "9,400 a night"); assert.equal(S.find("Town", ask(), { most: 9_400 }).length, 1);
});
test("STY-103 two ways to sell one room share it: nothing is sold twice", () => {
  const w = world(); booked(w, [{ rate: "h-1", n: 1 }]); assert.equal(w.S.left(w.h, "double", ask()), 1); booked(w, [{ rate: "h-3", n: 1 }]); assert.equal(w.S.left(w.h, "double", ask()), 0); assert.equal(w.S.quote("h-2", ask(), { guests: 2, young: [] }), "full"); assert.equal(w.S.find("Town", ask())[0]!.best.rooms[0]!.rate, "h-4", "only the family room is left");
  assert.equal(w.S.find("Town", ask({ adults: 5 })).length, 0); assert.equal(w.S.find("Town", ask({ rooms: 2, adults: 4 }), {}, "best", 3)[0]!.date, "2027-04-07", "both doubles are free two days later"); assert.equal(w.S.start("h", ask({ rooms: 2, adults: 4 }), [{ rate: "h-2", n: 2 }], "x", { how: "now" }).why, "full");
});
test("STY-104 several rooms: all of them or none, one payment, a code for each", () => {
  const w = world(), r = w.S.start("h", ask({ rooms: 2, adults: 5, young: [6] }), [{ rate: "h-2", n: 1 }, { rate: "h-4", n: 1 }], "me", { how: "now", extras: [{ kind: "parking", n: 1 }] }), o = w.S.get(r.id!)!; assert.deepEqual(o.rooms.map((x) => x.rate), ["h-4", "h-2"]);
  // 32,000 + 20,000 rooms, tax 5 x 200 x 2 = 2,000, parking 500 x 2
  assert.equal(w.S.total(o), 55_000); assert.equal(w.S.pay(o.id).ask, 55_000); assert.equal(w.S.paid(o.id, 54_999, "a").ok, true); assert.equal(o.state, "paying", "not all of it"); w.S.paid(o.id, 1, "b"); assert.equal(o.state, "booked"); w.S.paid(o.id, 1, "b"); assert.equal(o.owed, 0, "the same answer twice"); assert.equal(new Set(o.rooms.map((x) => x.code)).size, 2);
  assert.equal(w.S.chosen(w.h, ask({ adults: 5 }), [{ rate: "h-2", n: 1 }]), "too_small"); assert.equal(w.S.chosen(w.h, ask({ adults: 1 }), [{ rate: "h-2", n: 2 }]), "too_many_rooms");
});
test("STY-105 pay later: nothing today, due two days before free cancelling ends, and it ends at no cost", () => {
  const w = world(), r = w.S.start("h", ask(), [{ rate: "h-2", n: 1 }], "me", { how: "later" }), o = w.S.get(r.id!)!, arrive = bkAt(D, 840, Z); assert.equal(o.due, arrive - 86_400 - 172_800); assert.equal(w.S.book(o.id).ok, true); assert.equal(o.state, "booked"); w.to(o.due! - 1); assert.deepEqual(w.S.tick(), []); w.to(o.due!); assert.deepEqual(w.S.tick(), [o.id]); assert.deepEqual([o.state, o.owed], ["cancelled", 0]); assert.equal(w.S.left(w.h, "double", ask()), 2);
  assert.equal(w.S.start("h", ask(), [{ rate: "h-1", n: 1 }], "me", { how: "later" }).why, "pay_first"); assert.equal(w.S.start("h", ask(), [{ rate: "h-1", n: 1 }], "me", { how: "there" }).why, "pay_first"); assert.equal(w.S.start("h", ask(), [{ rate: "h-2", n: 1 }], "me", { how: "later" }).why, "too_near");
});
test("STY-106 other nights: dearer is paid, cheaper gives the difference back", () => {
  const w = world(), id = booked(w, [{ rate: "h-2", n: 1 }], ask(), { extras: [{ kind: "parking", n: 1 }] }), o = w.S.get(id)!; assert.equal(w.S.total(o), 21_800); // 20,000 + 800 + 1,000
  w.S.otherNights(id, D, 3); assert.deepEqual([o.next!.was, o.next!.now, o.next!.ask], [21_800, 32_700, 10_900]); assert.equal(w.S.yes(id, 32_699).why, "changed"); assert.equal(w.S.yes(id, 32_700).ask, 10_900); assert.equal(o.ask.nights, 2, "not before it is paid"); w.S.paid(id, 10_900, "m1"); assert.equal(o.ask.nights, 3); assert.equal(o.owed, 0);
  w.S.otherNights(id, "2027-04-06", 1); w.S.yes(id, 10_900); assert.equal(o.owed, 21_800, "32,700 less 10,900"); assert.equal(w.S.refunded(id, 21_801, "r").ok, false); w.S.refunded(id, 21_800, "r"); assert.equal(o.owed, 0); assert.deepEqual(w.S.days(o), { from: "2027-04-06", to: "2027-04-07" });
});
test("STY-107 another room and one more room", () => {
  const w = world(), id = booked(w, [{ rate: "h-2", n: 1 }]), o = w.S.get(id)!, was = o.rooms[0]!.booking; w.S.otherRoom(id, 0, "h-4"); assert.equal(o.next!.ask, 12_000, "32,800 less 20,800"); w.S.yes(id, 32_800); w.S.paid(id, 12_000, "m"); assert.equal(o.rooms[0]!.rate, "h-4"); assert.equal(w.B.get(was)!.state, "cancelled"); assert.equal(w.S.total(o), 32_800); assert.equal(o.owed, 0);
  w.S.oneMore(id, "h-2", { guests: 1, young: [] }); assert.equal(o.next!.ask, 20_400, "20,000 and tax for one: 400"); w.S.yes(id, 53_200); w.S.paid(id, 20_400, "n"); assert.equal(o.rooms.length, 2); assert.equal(w.S.total(o), 53_200); const c = w.S.cancelling(id, 1)!; assert.equal(c.back, 20_400); w.S.cancel(id, 20_400, 1); assert.deepEqual([o.rooms.length, o.owed, o.state], [1, 20_400, "booked"]);
});
test("STY-108 cancelling: free until the day before, then the house's share, and never the extras' day-before money", () => {
  const w = world(), id = booked(w, [{ rate: "h-2", n: 1 }], ask(), { extras: [{ kind: "transfer", n: 1 }], cover: { amount: 900, insurer: "I" } }), o = w.S.get(id)!, arrive = bkAt(D, 840, Z); assert.equal(w.S.total(o), 23_200, "20,800 + 1,500 + 900"); assert.equal(w.S.cancelling(id)!.back, 23_200);
  w.to(arrive - 80_000); const c = w.S.cancelling(id)!; assert.deepEqual([c.fee, c.extras, c.cover, c.back], [10_400, 0, 0, 10_400], "half of 20,800 is kept, with the transfer and the cover: 23,200 - 10,400 - 1,500 - 900"); assert.equal(w.S.cancel(id, 10_401).why, "changed"); w.S.cancel(id, 10_400); assert.deepEqual([o.state, o.owed], ["cancelled", 10_400]);
  const f = world(), fixed = booked(f, [{ rate: "h-1", n: 1 }]); assert.equal(f.S.cancelling(fixed)!.back, 0, "this way gives nothing back"); assert.equal(f.S.cancelling(fixed)!.until, null);
});
test("STY-109 a change after free cancelling waits for the house", () => {
  const w = world(), id = booked(w, [{ rate: "h-1", n: 1 }]), o = w.S.get(id)!; w.S.otherNights(id, "2027-04-12", 2); assert.equal(o.next!.free, false); assert.equal(w.S.yes(id, 18_800).house, true); assert.equal(o.ask.date, D); w.S.houseSays(id, false); assert.deepEqual([o.asked, o.next, o.ask.date], ["no", null, D]); w.S.otherNights(id, "2027-04-12", 2); w.S.yes(id, 18_800); w.S.houseSays(id, true); assert.equal(o.ask.date, "2027-04-12");
});
test("STY-110 friends, a lender and a gift card pay the same whole price", () => {
  const w = world(), r = w.S.start("h", ask(), [{ rate: "h-2", n: 1 }], "me", { how: "now" }), o = w.S.get(r.id!)!; w.S.share(o.id, ["me", "a", "b"]); assert.deepEqual(o.parts.map((p) => p.amount), [6_934, 6_933, 6_933]); for (const p of o.parts) w.S.paid(o.id, p.amount, `s${p.who}`, { who: p.who }); assert.equal(o.state, "booked");
  const l = world(), q = l.S.start("h", ask(), [{ rate: "h-2", n: 1 }], "me", { how: "now" }).id!; l.S.lend(q, "Lender"); l.S.lent(q, false, "x"); assert.equal(l.S.get(q)!.state, "held"); l.S.lend(q, "Lender"); l.S.lent(q, true, "y"); assert.equal(l.S.get(q)!.state, "booked");
  const g = world(), k = g.S.start("h", ask(), [{ rate: "h-2", n: 1 }], "me", { how: "now", off: { ref: "c", amount: 800 } }).id!; g.S.paid(k, 5_000, "gift", { how: "gift" }); assert.equal(g.S.pay(k).ask, 15_000, "20,800 - 800 - 5,000"); g.S.paid(k, 15_000, "card"); assert.equal(g.S.get(k)!.state, "booked");
});
test("STY-111 a payment that comes too late is owed back in full, and the room is free again", () => {
  const w = world(), id = w.S.start("h", ask(), [{ rate: "h-2", n: 1 }], "me", { how: "now" }).id!, o = w.S.get(id)!; w.to(o.until); assert.deepEqual(w.S.tick(), [id]); w.S.paid(id, 20_800, "late"); assert.deepEqual([o.state, o.owed], ["ended", 20_800]); assert.equal(w.S.left(w.h, "double", ask()), 2); assert.equal(w.S.addWish(id, "quiet").ok, false);
  const v = booked(world(), [{ rate: "h-2", n: 1 }]); assert.ok(v); const z = world(), y = booked(z, [{ rate: "h-2", n: 1 }], ask(), { wants: ["quiet"] }); assert.equal(z.S.get(y)!.wants[0]!.answer, "asked"); z.S.wish(y, "quiet", false); assert.equal(z.S.get(y)!.wants[0]!.answer, "no");
});
const inside = (w: ReturnType<typeof world>, id: string): void => { const o = w.S.get(id)!; w.to(bkAt(D, 850, Z)); for (const b of w.S.bookings(o)) assert.equal(w.B.selfIn(b.id, "me").ok, true); };
test("STY-112 more nights while the guest is there: the same rooms when they are free, otherwise others of the same kind, or none", () => {
  const w = world(), id = booked(w, [{ rate: "h-2", n: 1 }]), o = w.S.get(id)!; assert.equal(w.S.longerPrice(id, 1), "not_now", "not there yet"); inside(w, id); const p = w.S.longerPrice(id, 2); // 2 x 10,000 + tax 2 x 200 x 2
  assert.deepEqual(typeof p !== "string" && [p.total, p.same], [20_800, true]); assert.equal(w.S.longer(id, 2, 1).why, "changed"); const r = w.S.longer(id, 2, 20_800); w.S.paid(r.id!, w.S.pay(r.id!).ask!, "more"); const q = w.S.get(r.id!)!; assert.deepEqual([q.state, q.ask.date, w.B.get(q.rooms[0]!.booking)!.units[0]], ["booked", "2027-04-07", w.B.get(o.rooms[0]!.booking)!.units[0]]);
  assert.equal(w.S.total(o), 20_800, "the first booking is as it was");
});
test("STY-113 leaving early: the nights slept, what the house keeps, and the tax of nights not slept goes back", () => {
  const w = world(), id = booked(w, [{ rate: "h-2", n: 1 }], ask({ nights: 4 })); inside(w, id); assert.deepEqual(w.S.lastDays(id), ["2027-04-06", "2027-04-07", "2027-04-08"]);
  // paid 4 x 10,000 + 1,600 tax = 41,600; one night slept 10,000 + 400; one more kept 10,000; back 21,200
  assert.deepEqual(w.S.leaving(id, "2027-04-06"), { slept: 10_400, keeps: 10_000, back: 21_200 }); assert.deepEqual(w.S.leaving(id, "2027-04-06", true), { slept: 10_400, keeps: 0, back: 31_200 }); assert.equal(w.S.leave(id, "2027-04-06", 1).why, "changed"); assert.equal(w.S.leave(id, "2027-04-06", 21_200).ok, true); const o = w.S.get(id)!; assert.deepEqual([o.owed, w.S.total(o), o.ask.nights], [21_200, 20_400, 1]); w.S.refunded(id, 21_200, "b1"); assert.equal(o.owed, 0);
  assert.equal(w.S.left(w.h, "double", { date: "2027-04-07", nights: 1 }), 2, "the room is free again at once");
  const v = world(), n = booked(v, [{ rate: "h-1", n: 1 }], ask({ nights: 3 })); inside(v, n); assert.equal(v.S.leaving(n, "2027-04-06")!.back, 800, "a price without cancelling: only the tax of two nights");
});
test("STY-114 something is wrong: two hours for the house, then the guest may go and pays only the nights slept", () => {
  const w = world(), M = new LiveStayMore(w.S), id = booked(w, [{ rate: "h-1", n: 1 }]); assert.equal(M.wrong(id, "loud").why, "not_now"); inside(w, id); const t = bkAt(D, 850, Z); assert.equal(M.wrong(id, "loud").ok, true); assert.equal(M.wrong(id, "broken").why, "same"); assert.equal(M.fixed(id, false).why, "wait"); assert.equal(M.mayGo(id), false); M.answer(id, "On our way"); w.to(t + 7_200); assert.equal(M.mayGo(id), true);
  assert.equal(w.S.leaving(id, D, true)!.back, 18_800, "gone on the first evening: everything goes back"); M.fixed(id, true); assert.equal(M.mayGo(id), false); M.wrong(id, "unsafe"); assert.equal(M.mayGo(id), true, "feeling unsafe never waits");
});
test("STY-115 a group: one price from the house, a first part with the yes, the rest later, and the exact money back", () => {
  const w = world(), M = new LiveStayMore(w.S), g = { house: "h", date: "2027-06-10", nights: 3, rooms: 12, people: 20, kind: "wedding" as const, meals: true, hall: false }; assert.equal(M.askGroup({ ...g, rooms: 9 }).why, "rooms"); assert.equal(M.askGroup({ ...g, people: 11 }).why, "people"); const id = M.askGroup(g).id!, x = M.group(id)!; assert.equal(M.askGroup(g).why, "same"); assert.equal(M.groupAsk(x), 0); M.offer(id, 8_500);
  assert.deepEqual([x.total, x.first, x.due], [306_000, 61_200, "2027-05-27"], "12 x 3 x 8,500; a fifth; two weeks before"); assert.equal(M.groupPaid(id, 61_200, "a", "GR1").ok, true); assert.equal(M.groupPaid(id, 61_200, "a", "").ok, true, "the same answer twice"); assert.deepEqual([x.state, x.paid, M.groupAsk(x)], ["first", 61_200, 244_800]); assert.equal(M.groupNames(id, "Ama Mensah\n7").line, 2); assert.equal(M.groupNames(id, "Ama Mensah\n\n Kofi  Boateng ").ok, true); assert.deepEqual(x.names, ["Ama Mensah", "Kofi Boateng"]);
  assert.equal(M.groupBack(x), 61_200); M.groupPaid(id, 244_800, "b", ""); assert.equal(x.state, "paid"); w.to(Date.parse("2027-05-28T09:00:00Z") / 1000); assert.equal(M.groupBack(x), 244_800, "after the due day the first part stays"); assert.equal(M.groupCancel(id, 1).why, "changed"); M.groupCancel(id, 244_800); M.groupRefunded(id, "c"); assert.deepEqual([x.state, x.owed, x.back], ["cancelled", 0, 244_800]);
  const late = M.askGroup({ ...g, date: "2027-06-20", nights: 1 }).id!; M.offer(late, 5_000); w.to(Date.parse("2027-06-01T09:00:00Z") / 1000); assert.equal(M.groupPaid(late, 12_000, "d", "").why, "over"); assert.deepEqual([M.group(late)!.state, M.group(late)!.owed], ["ended", 12_000]);
});
test("STY-116 the day and the night are one room; a question carries no contact; a followed price is told once", () => {
  const w = world(), M = new LiveStayMore(w.S), d = M.addDay("h", "family", 6_000, "USD", "desk")!; assert.equal(M.dayFree(d, D, 2), true); assert.equal(M.dayFree(d, D, 5), false, "four fit"); const b = w.B.hold(d.service, { start: M.dayStart(d, D), guests: 2 }, { customer: "x", source: "lynkbooking" }); assert.equal(b.ok, true); assert.equal(M.dayFree(d, D, 2), false); assert.equal(w.S.left(w.h, "family", { date: D, nights: 1 }), 0, "taken until five, the night begins at two"); assert.equal(w.S.left(w.h, "family", { date: "2027-04-04", nights: 1 }), 0, "and the night before ends at eleven");
  for (const q of ["Call me on 0700 123 456", "a@b.com?", "See www.lake.example", "?"]) assert.equal(M.ask("h", q).ok, false, q); const q = M.ask("h", "Is there a quiet room for 2 people on floor 3?"); assert.equal(q.ok, true); M.reply(q.id!, "Yes"); assert.equal(M.reply(q.id!, "No").ok, false);
  M.follow("", ask({ nights: 1 }), ["hotel"], 9_000); assert.equal(M.watch("2027-03-01").length, 0, "9,400 now"); w.B.service(w.h.rates[0]!.service)!.price = 8_000; assert.deepEqual(M.watch("2027-03-01").map((f) => f.told), [8_400]); assert.equal(M.watch("2027-03-01").length, 0, "told once"); M.watch(D); assert.equal(M.follows.length, 0, "over");
  w.h.regular_bp = 500; assert.equal(w.S.regular(w.h, "me", 18_801), null); w.S.regulars.set("h", new Set(["me"])); assert.deepEqual(w.S.regular(w.h, "me", 18_801), { ref: "regular", amount: 940 });
});
