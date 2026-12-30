/** Places to sleep with every step asked of a cloud (ts/src/stayshopview.ts on ts/src/staycloud.ts and the practice cloud of ts/src/staypractice.ts). Figures by hand: a Double Room at 65.00
 *  a night from Monday, a town tax of 1.50 for each guest and night, parking 4.00 a night, breakfast 8.00 each. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { BcLook } from "../src/bookcust.js";
import type { MpAsked } from "../src/bookmore.js";
import type { StOrder } from "../src/stayshop.js";
import { ypOpen } from "../src/staypractice.js";
import type { YpOpen } from "../src/staypractice.js";

const has = (s: string, r: RegExp, m?: string): void => assert.ok(r.test(s), m ?? String(r)), hasNo = (s: string, r: RegExp, m?: string): void => assert.ok(!r.test(s), m ?? String(r)), T0 = Date.parse("2027-03-01T09:00:00Z") / 1000, soon = async (): Promise<void> => { for (let i = 0; i < 25; i++) await new Promise((r) => setTimeout(r, 1)); };
const look = (): BcLook => ({ t: (k: string, v?: Record<string, string | number>) => `${k}${v ? `(${Object.values(v).join(",")})` : ""}`, esc: (s: string) => s, icon: () => "", locale: "en", lang: "en", num: (n: number) => String(n), money: (n: number) => `$${n / 100}` } as unknown as BcLook);
async function world(): Promise<{ X: YpOpen; did: MpAsked[]; W: { now: number; on: boolean; no: boolean }; codes: Map<string, string>; act: (a: string) => Promise<void>; o: () => StOrder; ask: () => { order: string; amount: number }; pay: (ref: string) => Promise<void> }> {
  const W = { now: T0, on: true, no: false }, did: MpAsked[] = [], codes = new Map<string, string>(); let c = 0; const h = { look, me: "me", by: "desk", online: () => W.on, now: () => W.now, zone: () => "UTC", currency: () => "USD", unit: () => 100, code: () => `C${String(++c).padStart(5, "0")}`, keep: (b: string, x: string) => void codes.set(b, x), did: (r: MpAsked) => void did.push(r) };
  const X = ypOpen({ me: "me", now: h.now, online: h.online, fails: () => W.no, code: h.code, digest: (s) => `#${s}`, after: () => undefined, wait: 0 }, h, (b) => codes.get(b)); X.part.start("hotel", "2027-03-08"); await X.V.seek();
  const ask = (): { order: string; amount: number } => { const r = did.at(-1); if (r?.do !== "pay") throw new Error("nothing was asked for"); return r; }; return { X, did, W, codes, act: async (a) => { assert.equal(X.part.act(a), null); await soon(); }, o: () => X.part.E.get(X.part.S.id)!, ask, pay: async (ref) => { const p = ask(); X.V.paid(p.order, ref); await X.part.answered(p.order); } };
}
const house = (X: YpOpen, name: string): string => X.part.E.houses.find((h) => h.name === name)!.id, rate = (X: YpOpen, name: string, n: number): string => `${house(X, name)}-${n}`;
test("YCL-01 a room from finding to the ticket and back: extras, other nights and cancelling, each at the price seen", async () => {
  const { X, did, W, codes, act, o, ask, pay } = await world(), P = X.part; assert.equal(P.E.houses.length, 9); has(P.html(), /Lake View Hotel/); hasNo(P.html(), /mp:groups|dayonly/, "what the cloud does not do yet is not shown");
  await act(`one:${house(X, "Lake View Hotel")}`); has(P.html(), /Can we leave our bags/); await act(`take:${rate(X, "Lake View Hotel", 2)}`); has(P.html(), /\$136/, "2 × 65.00 and 6.00 tax in the first price"); hasNo(P.html(), /bc_st_cover_how/); P.input("x.parking", "1", false); P.input("want.quiet", "", true); has(P.html(), /\$144/);
  await act("pay"); assert.equal(ask().amount, 14_400); assert.equal(o().state, "held"); W.no = true; X.V.paid(o().id, "r0"); await P.answered(o().id); assert.equal(o().state, "held", "the partner said no"); W.no = false; await pay("r1"); assert.equal(o().state, "booked"); assert.equal(codes.size, 1); has(P.html(), new RegExp([...codes.values()][0]!)); assert.deepEqual([P.E.total(o()), P.E.paidIn(o())], [14_400, 14_400]);
  await act("open:nights"); P.input("t.nights", "3", false); await act("see:nights"); assert.deepEqual([o().next!.was, o().next!.now, o().next!.ask], [14_400, 21_600, 7_200], "3 × 65.00, 9.00 tax, 12.00 parking"); await act("yes:21600"); assert.equal(ask().amount, 7_200); assert.equal(o().ask.nights, 2, "not before it is paid"); await pay("r2"); assert.equal(o().ask.nights, 3); has(P.html(), /bc_st_n_done/);
  await act("open:cancel"); has(P.html(), /cancel:21600/); await act("cancel:21600"); assert.deepEqual(did.at(-1), { do: "back", order: o().id, amount: 21_600 }); assert.equal(o().state, "cancelled"); await X.V.back(o().id); assert.equal(o().owed, 0);
});
test("YCL-02 another room, one more and one less stay one order", async () => {
  const { X, did, act, o, ask, pay } = await world(), P = X.part, H = "Lake View Hotel"; await act(`one:${house(X, H)}`); await act(`take:${rate(X, H, 2)}`); await act("pay"); await pay("r1"); const b = o().rooms[0]!.booking;
  await act("open:room"); P.input("t.rate", rate(X, H, 5), false); await act("see:room"); assert.deepEqual([o().next!.was, o().next!.now], [13_600, 17_400], "the Lake Room: 2 × 84.00 and 6.00"); await act("yes:17400"); assert.equal(ask().amount, 3_800); await pay("r2"); assert.deepEqual([o().rooms[0]!.booking, o().rooms[0]!.rate, P.E.total(o()), o().owed], [b, rate(X, H, 5), 17_400, 0]);
  await act("open:more"); P.input("t.adults", "1", false); P.input("t.rate", rate(X, H, 2), false); await act("see:more"); assert.equal(o().next!.now, 17_400 + 13_300, "2 × 65.00 and 3.00"); await act("yes:30700"); assert.equal(ask().amount, 13_300); assert.equal(o().rooms.length, 1); await pay("r3"); assert.equal(o().rooms.length, 2); assert.equal(P.E.total(o()), 30_700);
  await act("open:cancel"); P.input("t.index", "1", false); await soon(); has(P.html(), /cancel:13300/); await act("cancel:13300"); assert.deepEqual(did.at(-1), { do: "back", order: o().id, amount: 13_300 }); assert.deepEqual([o().state, o().rooms.length, o().owed, P.E.total(o())], ["booked", 1, 13_300, 17_400]);
});
test("YCL-03 paid there is booked at once; more nights while there, and home early for the exact amount", async () => {
  const { X, W, codes, act, o, ask, pay } = await world(), P = X.part, H = "Lake View Hotel"; await act(`one:${house(X, H)}`); P.input("code", "", false); await act(`take:${rate(X, H, 3)}`); P.input("how", "there", false); await act("pay"); assert.equal(o().state, "booked"); assert.equal(codes.size, 1); assert.equal(o().how, "there");
  await act("rest"); assert.equal(ask().amount, 16_800, "with two breakfasts of 8.00 a night"); await pay("r1"); assert.equal(P.E.paidIn(o()), 16_800); const id = o().id; W.now = P.E.begins(o()) + 60; assert.ok(X.V.came(id)); await X.V.O.paid(id); has(P.html(), /open:longer/); hasNo(P.html(), /open:wrong/);
  await act("open:early"); has(P.html(), /\$84/, "slept: 65.00, 3.00 tax, 16.00 breakfast"); has(P.html(), /leave:1900/, "168.00 less 84.00 and one night kept of 65.00"); await act("leave:1900"); assert.deepEqual([o().owed, P.E.total(o())], [1_900, 14_900]);
});
test("YCL-04 a code, friends, a question and without a connection", async () => {
  const { X, W, did, act, o, pay } = await world(), P = X.part, H = "Old Town Guest House", id = house(X, H); await act(`one:${id}`); P.input("q", "Is the yard quiet?", false); await act("askq"); has(P.html(), /bc_st_ask_wait/); await X.V.says("Yes, very."); has(P.html(), /Yes, very\./);
  await act(`save:${id}`); assert.ok(X.V.O.saved.has(id)); await act(`take:${rate(X, H, 2)}`); P.input("code", "WELCOME", false); await act("code"); assert.deepEqual(P.S.off, { ref: "WELCOME", amount: 1_040 }, "a tenth of 2 × 52.00"); W.on = false; await act("pay"); assert.equal(did.filter((x) => x).length, 0); W.on = true;
  await act("pay"); assert.equal(did.at(-1)?.do === "pay" ? P.E.total(o()) : 0, 9_960, "104.00 less 10.40 and 6.00 tax"); P.input("t.people", "2", false); await act("share"); assert.deepEqual(o().parts.map((x) => x.amount), [4_980, 4_980]); X.V.others(o().id); await P.answered(o().id); assert.equal(o().state, "booked"); void pay;
});
test("YCL-05 a deposit counts once the bank blocked it; the guest checks in and opens the room, and the house answers", async () => {
  const { X, W, act, o, pay } = await world(), P = X.part, C = X.V.C; await act(`one:${house(X, "Palm Bay Resort")}`); has(P.html(), /bc_st_ru_deposit\(\$100\)/); await act(`take:${rate(X, "Palm Bay Resort", 2)}`); await act("pay"); await pay("r1"); const b = o().rooms[0]!.booking, d = await C.deposit(b); assert.equal(d!.amount, 10_000); assert.equal(C.keepOf(b)!.now!.state, "asked"); await X.V.kept(d!.code); assert.equal(C.keepOf(b)!.now!.state, "held");
  assert.ok(await C.say(b, "Is there a lift?", "m1", "en")); assert.equal(C.talkOf(b).list.length, 1); assert.equal(await C.own_step("self_in", b), null, "not days before"); W.now = P.E.begins(o()) + 60; assert.ok(await C.own_step("self_in", b)); const r = C.roomsOf(b)[0]!; assert.equal(r.name, "Sea Room 1"); assert.equal(r.key, "ready"); await C.openRoom(b, r.id!); assert.equal(C.roomsOf(b)[0]!.key, "asked", "only the lock says that it is open");
});
test("YCL-06 a price that is followed is kept by the cloud, with the rooms of the party", async () => {
  const { X, act } = await world(), P = X.part, low = /mp:follow:(\d+)/.exec(P.html())![1]!; await act(`follow:${low}`); await soon(); has(P.html(), new RegExp(`bc_f_followed\\(\\$${Number(low) / 100}\\)`)); hasNo(P.html(), /mp:follow:/); const f = (X.V as unknown as { follows: { l: { list: { in: string; ask: { list: object[] } }[] }[] } }).follows.l[0]!; assert.ok(f.list.length > 1 && f.list.every((x) => x.in === "bookings" && x.ask.list.length === 1));
  const id = /mp:unfollow:([^"]+)"/.exec(P.html())![1]!; await act(`unfollow:${id}`); hasNo(P.html(), /bc_f_followed/);
});
