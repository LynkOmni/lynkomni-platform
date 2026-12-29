/** Rented vehicles with every step asked of a cloud (ts/src/wheelview.ts on ts/src/wheelcloud.ts and the practice cloud of ts/src/carpractice.ts). Figures by hand: City Cars asks 24.00 a day
 *  for its smallest car and 18 % tax; the full cover is 14.00 and a child seat 3.00 a day; its cars cost nothing to cancel until a day before, then 30 %. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { BcLook } from "../src/bookcust.js";
import type { MpAsked } from "../src/bookmore.js";
import { cqOpen } from "../src/carpractice.js";
import type { CqOpen } from "../src/carpractice.js";
import type { SoOrder } from "../src/shoporder.js";

const has = (s: string, r: RegExp, m?: string): void => assert.ok(r.test(s), m ?? `${r} in ${s.slice(0, 4000)}`), hasNo = (s: string, r: RegExp, m?: string): void => assert.ok(!r.test(s), m ?? String(r)), T0 = Date.parse("2027-03-01T09:00:00Z") / 1000, soon = async (): Promise<void> => { for (let i = 0; i < 25; i++) await new Promise((r) => setTimeout(r, 1)); };
const look = (): BcLook => ({ t: (k: string, v?: Record<string, string | number>) => `${k}${v ? `(${Object.values(v).join(",")})` : ""}`, esc: (s: string) => s, icon: () => "", locale: "en", lang: "en", num: (n: number) => String(n), money: (n: number) => `$${n / 100}` } as unknown as BcLook);
async function world(): Promise<{ X: CqOpen; did: MpAsked[]; W: { now: number; on: boolean; no: boolean }; why: string[]; act: (a: string) => Promise<void>; o: () => SoOrder; ask: () => { order: string; amount: number }; pay: (ref: string) => Promise<void>; one: (model: string) => Promise<void> }> {
  const W = { now: T0, on: true, no: false }, did: MpAsked[] = [], why: string[] = []; let c = 0; const h = { look, me: "me", by: "desk", online: () => W.on, now: () => W.now, zone: () => "UTC", currency: () => "USD", unit: () => 100, code: () => `C${String(++c).padStart(5, "0")}`, did: (r: MpAsked) => void did.push(r) };
  const X = cqOpen({ me: "me", now: h.now, online: h.online, fails: () => W.no, code: h.code, after: () => undefined, also: (w) => void why.push(w), heard: () => undefined, wait: 0 }, h); X.part.start("car", "2027-03-08"); await X.Q.C.seek();
  const ask = (): { order: string; amount: number } => { const r = did.at(-1); if (r?.do !== "pay") throw new Error("nothing was asked for"); return r; }, act = async (a: string): Promise<void> => { assert.equal(X.part.act(a), null, a); await soon(); };
  return { X, did, W, why, act, o: () => X.part.W.O.get(X.part.S.id)!, ask, pay: async (ref) => { const p = ask(); X.V.paid(p.order, ref); await X.part.answered(p.order); }, one: async (model) => { const r = X.part.W.find(X.part.S.ask).find((y) => y.car.model === model)!; await act(`one:${r.shop.id}~${r.car.cls}~${r.out}`); } };
}
test("WCL-01 a car from finding to the desk: covers, extras and a code in one price, each change at the price seen, and the money back", async () => {
  const { X, did, W, act, o, ask, pay, one } = await world(), P = X.part; assert.equal(P.shops.length, 4); has(P.html(), /City Cars/); hasNo(P.html(), /mp:follow/, "what the cloud does not do yet is not shown");
  await one("Kite 3"); has(P.html(), /Can I pay the deposit/); hasNo(P.html(), /bc_st_cover_how|value="later"/); has(P.html(), /\$84\.96/, "3 × 24.00 and 12.96 tax"); P.input("protect", "full", true); P.input("x.child_seat", "1", false); has(P.html(), /\$135\.96/, "42.00 and 9.00 more");
  P.input("code", "NOPE", false); await act("code"); has(P.html(), /bc_gift_no/); P.input("code", "welcome", false); await act("code"); has(P.html(), /\$127\.46/, "10 % of 84.96 is 8.50");
  await act("pay"); assert.equal(ask().amount, 12_746); assert.equal(o().state, "held"); has(P.html(), /bc_held/); W.no = true; assert.equal(X.V.paid(o().id, "r0"), false); await P.answered(o().id); assert.equal(o().state, "held", "the partner said no"); W.no = false; await pay("r1"); assert.equal(o().state, "booked"); assert.deepEqual(P.made, [o().id]); has(P.html(), /bc_wh_zero/); has(P.html(), /CITYCARS-R\d+/);
  await act("open:days"); P.input("t.until", "2027-03-12", false); await act("see:days"); assert.deepEqual([o().next!.was, o().next!.now, o().next!.ask], [12_746, 16_995, 4_249], "96.00 + 17.28 tax, 56.00 cover, 12.00 seat, less 11.33"); await act("yes:16995"); assert.equal(ask().amount, 4_249); assert.equal(P.W.O.total(o()), 12_746, "not before it is paid"); await pay("r2"); assert.equal(P.W.O.total(o()), 16_995); has(P.html(), /bc_st_n_done/);
  await act("open:cancel"); has(P.html(), /cancel:16995/); await act("cancel:16995"); assert.deepEqual(did.at(-1), { do: "back", order: o().id, amount: 16_995 }); assert.equal(o().state, "cancelled"); await X.V.back(o().id); assert.equal(o().owed, 0);
});
test("WCL-02 brought to the door: where to is asked first, and a change put aside costs nothing", async () => {
  const { X, act, o, ask, pay, one } = await world(), P = X.part; await one("Kite 3"); P.input("x.deliver", "1", false); has(P.html(), /mpspot/); await act("pay"); has(P.html(), /bc_of_spot_no/); assert.equal(P.S.at, "one"); P.input("spot", "Hotel, main door", false); P.input("flight", "LK412", false); await act("pay"); assert.equal(ask().amount, 8_496 + 1_500); await pay("r1"); has(P.html(), /Hotel, main door/); has(P.html(), /LK412/);
  await act("open:car"); P.input("t.model", "Ridge 4", false); await act("see:car"); assert.deepEqual([o().next!.now, o().next!.ask], [Math.round(15_600 * 1.18) + 1_500, 9_912], "3 × 52.00 and tax, brought 15.00"); await act(`yes:${o().next!.now}`); assert.equal(o().next!.paying, true); await act("drop"); assert.equal(o().next, null); assert.equal(P.W.rides.get(o().id)!.car.model, "Kite 3");
  await act("open:more"); P.input("t.full", "", true); await act("see:more"); assert.equal(o().next!.ask, 4_200); await act(`yes:${o().next!.now}`); await pay("r2"); assert.equal(P.W.rides.get(o().id)!.protect, "full"); await act("open:more"); await act("see:more"); has(P.html(), /bc_st_w_same/);
});
test("WCL-03 paid at the desk, checked in from home, and a late cancellation by the rule that was shown", async () => {
  const { X, did, W, act, o, pay, one } = await world(), P = X.part; await one("Pico"); P.input("how", "there", true); await act("pay"); assert.equal(did.at(-1), null); assert.equal(o().state, "booked"); has(P.html(), /bc_pay_there/); await act("open:ready"); W.now = o().at - 2 * 86_400; await act("ready"); has(P.html(), /bc_wh_read_first/); P.input("terms", "", true); await act("ready"); has(P.html(), /bc_wh_is_box/);
  await act("again"); await pay("d1"); assert.equal(P.W.O.open(o()), 0); W.now = o().at - 20 * 3600; const all = P.W.O.total(o()), fee = Math.round(all * 0.3); await act("open:cancel"); has(P.html(), new RegExp(`cancel:${all - fee}`)); await act(`cancel:${all - fee}`); assert.deepEqual(did.at(-1), { do: "back", order: o().id, amount: all - fee });
});
test("WCL-04 three friends pay, a question gets its answer, and what was saved stays with the person", async () => {
  const { X, act, o, one, ask, W, why } = await world(), P = X.part; await one("Kite 3"); P.input("q", "Is there a car seat for a baby?", false); await act("askq:citycars"); await soon(); has(P.html(), /Is there a car seat/); has(P.html(), /We are happy to help/); await act(`save:${P.S.id}`); has(P.html(), /bc_st_saved_one/);
  await act("pay"); await act("open:share"); P.input("people", "3", false); await act("share"); has(P.html(), /bc_share_paid\(0,3\)/); assert.deepEqual(o().parts.map((p) => p.amount), [2_832, 2_832, 2_832]); await act("part").catch(() => undefined); assert.equal(ask().amount, 2_832); X.V.paid(o().id, "m1"); await P.answered(o().id); assert.equal(o().state, "held"); has(P.html(), /bc_share_paid\(1,3\)/); await soon(); await soon(); assert.equal(o().state, "booked");
  W.on = false; await act("open:days"); await act("see:days"); assert.equal(o().next, null); assert.deepEqual(why, []);
});
