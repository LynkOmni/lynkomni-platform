// The pages of places to sleep (LynkBooking section 8, ts/src/stayshopview.ts). Every expected figure is worked by hand beside it. Names and prices are invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bkDate, bkDay } from "../src/booklive.js";
import type { BcLook } from "../src/bookcust.js";
import { SleepPart } from "../src/stayshopview.js";

let now = Date.parse("2027-03-01T09:00:00Z") / 1000, c = 0;                                   // a Monday
const look = (): BcLook => ({ t: (k: string, v?: Record<string, string | number>) => `${k}${v ? `(${Object.values(v).join(",")})` : ""}`, esc: (s: string) => s, icon: () => "", locale: "en", lang: "en", num: (n: number) => String(n), money: (n: number) => `$${n / 100}` } as unknown as BcLook);
const part = (): SleepPart => new SleepPart({ look, me: "me", by: "desk", online: () => true, now: () => now, zone: () => "UTC", currency: () => "USD", unit: () => 100, code: () => `C${++c}` });
const first = (n = 7): string => bkDay(bkDate(now, "UTC"), n);                                 // the Monday after

test("SLP-01 from the list to a booked room: one whole price everywhere", () => {
  const P = part(); P.start("hotel", first()); assert.match(P.html(), /Lake View Hotel/); P.act("one:lakeview"); P.act("take:lakeview-2"); P.input("x.parking", "1", false);
  // 2 nights x $65 + city tax 2 people x 2 nights x $1.50 + parking 2 x $4 = 130 + 6 + 8
  const r = P.act("pay"); assert.deepEqual(r && { ...r, order: "" }, { do: "pay", order: "", amount: 14_400 }); const id = P.S.id; assert.equal(P.orders.get(id)!.state, "held"); assert.equal(P.paid(id, 14_400, "p1"), true); assert.equal(P.orders.get(id)!.state, "booked"); assert.equal(P.orders.get(id)!.codes.length, 1); assert.match(P.html(), /\$144/);
});
test("SLP-02 nothing is chosen for the guest: no cover, no extra, no wish, and paying now is only the way shown first", () => {
  const P = part(); P.start("hotel", first()); P.act("one:lakeview"); P.act("take:lakeview-2"); assert.equal(P.S.cover, null); const h = P.html(); assert.equal((h.match(/type="checkbox"[^>]* checked/g) ?? []).length, 0); assert.equal(/name="slcover"[^>]* checked/.test(h), false);
  const r = P.act("pay"); assert.equal(r?.do === "pay" && r.amount, 13_600, "130 + 6");
});
test("SLP-03 pay later books at once and says when the money is due", () => {
  const P = part(); P.start("hotel", first(12)); P.act("one:lakeview"); P.act("take:lakeview-2"); P.input("how", "later", true); assert.equal(P.act("pay"), null); assert.equal(P.made.length, 1); const o = P.orders.get(P.S.id)!; assert.deepEqual([o.state, o.paid], ["booked", 0]); assert.match(P.html(), /bc_st_due/);
  const r = P.act("rest"); assert.equal(r?.do === "pay" && r.amount, o.total);
});
test("SLP-04 one more night: the difference is paid first, and only then it is the booking", () => {
  const P = part(); P.start("hotel", first()); P.act("one:lakeview"); P.act("take:lakeview-2"); P.act("pay"); const id = P.S.id; P.paid(id, 13_600, "a"); P.act("open:nights"); P.input("t.nights", "3", false); P.act("see:nights");
  const r = P.act("yes:20400"); assert.equal(r?.do === "pay" && r.amount, 6_800, "3 x 68 less 2 x 68"); assert.equal(P.E.get(id)!.ask.nights, 2); P.paid(id, 6_800, "b"); assert.equal(P.E.get(id)!.ask.nights, 3); assert.equal(P.orders.get(id)!.total, 20_400);
});
test("SLP-05 two rooms for five: chosen by hand, a grown-up and a bed for everyone", () => {
  const P = part(); P.start("hotel", first()); P.input("adults", "5", false); P.input("rooms", "2", false); P.act("one:lakeview"); P.input("rate.lakeview-2", "2", false); assert.match(P.html(), /bc_st_w_small/, "two double rooms sleep four"); P.input("rate.lakeview-2", "1", false); P.input("rate.lakeview-8", "1", false); P.act("extras"); const r = P.act("pay");
  // double 130 + family with breakfast and dinner 2 x 118 + 3 people x 2 nights x 20 + tax 5 x 2 x 1.5
  assert.equal(r?.do === "pay" && r.amount, 13_000 + 23_600 + 12_000 + 1_500);
});
test("SLP-06 cancelling shows the exact money and gives it back once", () => {
  const P = part(); P.start("hotel", first()); P.act("one:lakeview"); P.act("take:lakeview-2"); P.act("pay"); const id = P.S.id; P.paid(id, 13_600, "a"); P.act("open:cancel"); assert.match(P.html(), /bc_cancel_free\(\$136\)/); const r = P.act("cancel:13600"); assert.deepEqual(r, { do: "back", order: id, amount: 13_600 }); P.refunded(id); P.refunded(id); const o = P.orders.get(id)!; assert.deepEqual([o.state, o.back, o.back_done], ["cancelled", 13_600, true]);
});
test("SLP-07 a room that gives no money back: a change waits for the house", () => {
  const P = part(); P.start("hotel", first()); P.act("one:lakeview"); P.act("take:lakeview-1"); const r = P.act("pay"); assert.equal(r?.do === "pay" && r.amount, 12_300, "2 x 58.50 + 6"); const id = P.S.id; P.paid(id, 12_300, "a"); P.act("open:nights"); P.input("t.nights", "1", false); P.act("see:nights"); assert.equal(P.act("yes:6150"), null); assert.equal(P.E.get(id)!.ask.nights, 2); const b = P.later("yes", id); assert.equal(P.E.get(id)!.ask.nights, 1); assert.deepEqual(b, { do: "back", order: id, amount: 6_150 });
});
test("SLP-08 a failed payment keeps the room for the time that was said, and a late one comes back in full", () => {
  const P = part(); P.start("hotel", first()); P.act("one:lakeview"); P.act("take:lakeview-2"); P.act("pay"); const id = P.S.id; P.act(`back`); P.S.id = id; P.S.at = "order"; const again = P.act("again"); assert.equal(again?.do === "pay" && again.amount, 13_600); const was = now; now = P.E.get(id)!.until + 1; assert.match(P.html(), /bo_s_cancelled/); assert.equal(P.paid(id, 13_600, "late"), false); const o = P.E.get(id)!; assert.deepEqual([o.owed, o.back[0]!.amount], [0, 13_600]); now = was;
});
test("SLP-09 filters only show what is true for the guest", () => {
  const P = part(); P.start("hotel", first()); P.input("has.pool", "", true); let h = P.html(); assert.match(h, /Palm Bay/); assert.doesNotMatch(h, /Hilltop/); P.act("clear"); P.input("pets", "", true); h = P.html(); assert.match(h, /Hilltop/); assert.doesNotMatch(h, /Palm Bay/); P.input("pets", "", false); P.input("kids", "1", false); assert.doesNotMatch(P.html(), /City Hostel/, "only for adults"); P.start("accommodation", ""); assert.match(P.html(), /River House/); assert.doesNotMatch(P.html(), /Palm Bay/);
});
test("SLP-11 three share the cost: every part is exact, and the room is booked when the last one is in", () => {
  const P = part(); P.start("hotel", first()); P.act("one:lakeview"); P.act("take:lakeview-2"); P.act("pay"); const id = P.S.id; P.act("open:share"); P.input("t.people", "3", false); assert.equal(P.act("share"), null); // 13,600 over 3: 4,534 + 4,533 + 4,533
  assert.deepEqual(P.E.get(id)!.parts.map((p) => p.amount), [4_534, 4_533, 4_533]); const r = P.act("part"); assert.equal(r?.do === "pay" && r.amount, 4_534); P.paid(id, 4_534, "mine"); assert.equal(P.orders.get(id)!.state, "held"); P.later("share", id); assert.equal(P.orders.get(id)!.state, "booked");
});
test("SLP-12 a code and a gift card: the code lowers the price, the gift pays first, and a wrong code changes nothing", () => {
  const P = part(); P.start("hotel", first()); P.act("one:lakeview"); P.act("take:lakeview-2"); P.input("code", "WRONG", false); P.act("code"); assert.match(P.html(), /bc_gift_no/); P.input("code", "sample20", false); P.act("code"); const r = P.act("pay"); assert.equal(r?.do === "pay" && r.amount, 11_600, "13,600 less 2,000");
  const G = part(); G.start("hotel", first()); G.act("one:lakeview"); G.act("take:lakeview-2"); G.input("code", "SAMPLEGIFT", false); G.act("code"); const g = G.act("pay"); assert.equal(g?.do === "pay" && g.amount, 8_600, "13,600 less the 5,000 of the card"); G.paid(G.S.id, 8_600, "rest"); const o = G.orders.get(G.S.id)!; assert.deepEqual([o.state, o.total, o.paid], ["booked", 13_600, 13_600]);
});
test("SLP-13 a lender pays the whole price once it said yes, and small stays are not lent for", () => {
  const P = part(); P.start("hotel", first(12)); P.input("nights", "3", false); P.act("one:lakeview"); P.act("take:lakeview-2"); P.act("pay"); const id = P.S.id, total = P.orders.get(id)!.total; assert.ok(total >= 15_000); assert.match(P.html(), /bc_f_parts_each/); assert.equal(P.act("lend:loan6"), null); assert.equal(P.orders.get(id)!.state, "held"); P.later("lend", id); assert.deepEqual([P.orders.get(id)!.state, P.orders.get(id)!.paid], ["booked", total]);
  const S = part(); S.start("hotel", first()); S.act("one:hostel"); S.act("take:hostel-1"); S.act("pay"); assert.doesNotMatch(S.html(), /bc_f_parts_each/);
});
test("SLP-10 every page of the review panel draws, and none shows a raw state", () => {
  for (const k of ["house", "house_filters", "house_compare", "house_none", "house_one", "house_rooms", "house_extras", "house_pay", "house_later", "house_there", "house_booked", "house_nights", "house_asked", "house_room", "house_more", "house_cancel", "house_cancelled"]) { const P = part(); P.start("hotel", ""); P.sample(k); assert.ok(P.html().length > 400, k); assert.doesNotMatch(P.html(), /undefined|NaN/, k); }
});
test("SLP-14 the list as a map, a price that is followed, and a question to the house", () => {
  const P = part(); P.start("hotel", first()); assert.equal(P.pins().length, 0); P.act("map"); const l = P.pins(); assert.ok(l.length >= 5); assert.equal(l[0]!.no, "1"); const low = Number(/mp:follow:(\d+)/.exec(P.html())![1]); P.act(`follow:${low}`); assert.match(P.html(), /bc_f_followed/); assert.doesNotMatch(P.html(), /mp:follow:/); P.act("one:lakeview"); P.input("q", "Write to me at a@b.com", false); P.act("askq"); assert.match(P.html(), /bc_st_ask_no/); P.input("q", "Is it quiet?", false); P.act("askq"); assert.match(P.html(), /bc_st_ask_wait/); P.later("askq", ""); assert.doesNotMatch(P.html(), /bc_st_ask_wait/);
});
test("SLP-15 a room for the day, paid, with its own code, and given back in full in time", () => {
  const P = part(); P.start("hotel", first()); P.input("dayonly", "", true); const s = /mp:dayone:([\w-]+)/.exec(P.html())![1]!, r = P.act(`dayone:${s}`); assert.equal(r?.do, "pay"); if (r?.do !== "pay") return; assert.equal(P.paid(r.order, r.amount, "d1"), true); assert.equal(P.orders.get(r.order)!.codes.length, 1); assert.match(P.html(), /bc_ticket/); P.act("open:cancel"); const b = P.act("cancel"); assert.deepEqual(b, { do: "back", order: r.order, amount: r.amount });
});
test("SLP-16 a group is asked, offered, paid in two parts and shown", () => {
  const P = part(); P.start("hotel", first(60)); P.act("groups"); P.input("g.house", "palm", false); P.input("g.people", "24", false); P.act("askgroup"); assert.match(P.html(), /bc_st_n_asked/); P.later("askgroup", ""); const g = P.M.groups[0]!, r = P.act(`gpay:${g.id}`); assert.equal(r?.do === "pay" && r.amount, g.first); P.paid(g.id, g.first, "g1"); assert.match(P.html(), /bc_st_g_rest/); const k = P.act(`gpay:${g.id}`); assert.equal(k?.do === "pay" && k.amount, g.total - g.first);
});
test("SLP-17 in the room: more nights, leaving early and what is wrong are one tap away", () => {
  const P = part(); P.sample("house_wrong_told"); const h = P.html(); assert.match(h, /bc_st_i_still/); P.act("still"); assert.match(P.html(), /bc_st_i_go/); P.act("open:early"); const back = /mp:leave:(\d+)/.exec(P.html())!; assert.ok(Number(back[1]) > 0); const r = P.act(`leave:${back[1]}`); assert.equal(r?.do, "back");
});
test("SLP-18 the same nights cost less today: the ticket says so, one yes takes it, and the money comes back once", () => {
  const P = part(); P.start("hotel", first()); P.act("one:lakeview"); P.act("take:lakeview-2"); P.act("pay"); const id = P.S.id; P.paid(id, 13_600, "a"); assert.equal(/bc_cheaper/.test(P.html()), false, "the same price says nothing"); assert.match(P.html(), /mp:cal"/);
  const B = (P.E as unknown as { B: { get(b: string): { service: string }; service(s: string): { price: number } } }).B, s = B.service(B.get(P.E.get(id)!.rooms[0]!.booking).service); assert.equal(s.price, 6_500); s.price = 5_500;
  assert.match(P.html(), /bc_cheaper\(\$20\)/, "2 x 55 + 6 = 116, and it was 136"); assert.equal(P.E.get(id)!.next, null, "looking changes nothing"); P.act("lower"); assert.deepEqual(P.act("yes:11600"), { do: "back", order: id, amount: 2_000 }); assert.equal(P.orders.get(id)!.total, 11_600); assert.equal(/bc_cheaper\(/.test(P.html()), false);
});
