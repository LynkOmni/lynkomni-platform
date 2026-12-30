/** The full pages with every step asked of a cloud (ts/src/offerview.ts on ts/src/offercloud.ts and the practice cloud of ts/src/offerpractice.ts). Figures by hand. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { bkDate, bkDay } from "../src/booklive.js";
import type { BcLook } from "../src/bookcust.js";
import type { MpAsked } from "../src/bookmore.js";
import { OfferPractice } from "../src/offerpractice.js";
import { offerSamples } from "../src/offersample.js";
import { OfferPart } from "../src/offerview.js";

const has = (s: string, r: RegExp, m?: string): void => assert.ok(r.test(s), m ?? String(r)), hasNo = (s: string, r: RegExp, m?: string): void => assert.ok(!r.test(s), m ?? String(r)), T0 = Date.parse("2027-03-01T09:00:00Z") / 1000, soon = async (): Promise<void> => { for (let i = 0; i < 12; i++) await new Promise((r) => setTimeout(r, 1)); };
const look = (): BcLook => ({ t: (k: string, v?: Record<string, string | number>) => `${k}${v ? `(${Object.values(v).join(",")})` : ""}`, esc: (s: string) => s, icon: () => "", locale: "en", lang: "en", num: (n: number) => String(n), money: (n: number) => `$${n / 100}` } as unknown as BcLook);
async function world(svcs: ConstructorParameters<typeof OfferPart>[1]): Promise<{ P: OfferPart; V: () => OfferPractice; did: MpAsked[]; W: { now: number; on: boolean; no: boolean }; codes: Map<string, string> }> {
  const W = { now: T0, on: true, no: false }, did: MpAsked[] = [], codes = new Map<string, string>(); let V: OfferPractice | null = null, c = 0; const h = { look, me: "me", by: "desk", online: () => W.on, now: () => W.now, zone: () => "UTC", currency: () => "USD", unit: () => 100, code: () => `C${String(++c).padStart(5, "0")}`, keep: (b: string, x: string) => void codes.set(b, x), did: (r: MpAsked) => void did.push(r) };
  const P: OfferPart = new OfferPart({ ...h, offers: (L) => (V = new OfferPractice({ me: "me", now: h.now, online: h.online, fails: () => W.no, code: h.code, digest: (s) => `#${s}`, keep: h.keep, codeOf: (b) => codes.get(b), after: () => undefined, refused: (w) => P.refusedBy(w), wait: 0 }, offerSamples({ unit: 100, zone: "UTC", currency: "USD", now: T0 }).filter((x) => (svcs as readonly string[]).includes(x.svc)), L)).O }, svcs);
  P.start(svcs[0]!, bkDay(bkDate(T0, "UTC"), 5)); P.act("save:none"); await V!.seek(); return { P, V: () => V!, did, W, codes };
}
const asks = (l: readonly MpAsked[]): { order: string; amount: number } => { const r = l.at(-1); if (r?.do !== "pay") throw new Error("nothing was asked for"); return r; };
const walk = (P: OfferPart): void => { const x = P.L.items.find((y) => y.name.startsWith("Old Town on foot: With the group"))!; P.act(`one:${x.id}`); const t = P.L.times(x, P.S.ask)[0]!; P.act(`time:${t.minute}`); };
test("OFL-01 a tour from finding to the ticket: nothing is booked before the partner said yes", async () => {
  const { P, V, did, W, codes } = await world(["tour"]); has(P.html(), /Old Town on foot: With a tasting/); walk(P); hasNo(P.html(), /bc_st_cover_how|bc_f_parts_who|bc_st_p_later/, "what needs a partner that is not signed is not offered"); has(P.html(), /\$24/);
  assert.equal(P.act("pay"), null); await soon(); const p = asks(did); assert.equal(p.amount, 2_400); assert.equal(P.L.O.get(p.order)!.state, "held"); W.no = true; assert.equal(V().paid(p.order, "r0"), false); assert.equal(P.L.O.get(p.order)!.state, "held", "the partner said no"); W.no = false; V().paid(p.order, "r1"); assert.ok(await P.answered(p.order)); has(P.html(), /bc_ticket/); assert.equal(codes.size, 1); has(P.html(), new RegExp([...codes.values()][0]!));
  // More people: the new price first, then the money, then the change.
  P.act("open:time"); P.input("t.n", "3", false); P.act("see:time"); await soon(); has(P.html(), /bc_st_n_title/); assert.equal(P.L.O.get(p.order)!.next!.now, 3_600); P.act("yes:3600"); await soon(); assert.equal(asks(did).amount, 1_200); assert.equal(P.L.books.get(p.order)!.ask.n, 2, "not before it is paid"); V().paid(p.order, "r2"); await P.answered(p.order); assert.equal(P.L.books.get(p.order)!.ask.n, 3); has(P.html(), /bc_st_n_done/);
  P.act("open:cancel"); has(P.html(), /cancel:3600/); P.act("cancel:3600"); await soon(); assert.deepEqual(did.at(-1), { do: "back", order: p.order, amount: 3_600 }); await V().back(p.order); assert.equal(P.L.O.get(p.order)!.owed, 0);
});
test("OFL-02 a code, friends who pay their parts, and something extra afterwards", async () => {
  const { P, V, did, W } = await world(["tour"]); walk(P); P.input("code", "WELCOME", false); P.act("code"); await soon(); assert.deepEqual(P.S.off, { ref: "WELCOME", amount: 240 }); P.input("code", "NOPE", false); P.act("code"); await soon(); assert.equal(P.S.noCode, true); P.input("code", "WELCOME", false); P.act("code"); await soon(); P.act("pay"); await soon(); const p = asks(did); assert.equal(p.amount, 2_160, "2,400 less a tenth"); P.input("people", "3", false); P.act("share"); await soon(); const o = (): ReturnType<typeof P.L.O.get> => P.L.O.get(p.order); assert.deepEqual(o()!.parts.map((x) => x.amount), [720, 720, 720]);
  V().others(p.order); await P.answered(p.order); assert.equal(o()!.state, "booked"); W.now = o()!.at - 60; assert.ok(V().came(p.order)); W.now = o()!.at + 7_200; await V().O.paid(p.order); has(P.html(), /mp:thanks:108/, "5 % of 2,160"); P.act("thanks:108"); await soon(); assert.equal(asks(did).amount, 108); V().paid(p.order, "t1"); await P.answered(p.order); assert.deepEqual([P.L.O.total(o()!), o()!.owed], [2_268, 0]); has(P.html(), /bc_of_thanked/); hasNo(P.html(), /mp:thanks:/);
});
test("OFL-03 without a connection nothing is asked; a question comes back answered; what was saved stays in the account", async () => {
  const { P, V, W, did } = await world(["appointment"]); const x = P.L.items[0]!; W.on = false; P.act(`one:${x.id}`); P.S.ask.time = P.L.times(x, P.S.ask)[0]!.minute; P.act("pay"); await soon(); assert.equal(did.length, 0); assert.equal(P.L.O.orders.length, 0); W.on = true;
  P.input("q", "Is there parking?", false); P.act(`askq:${x.id}`); await soon(); has(P.html(), /bc_st_ask_wait/); P.input("q", "Call me: +250 788 123 456", false); P.act(`askq:${x.id}`); assert.equal(P.S.bad, true); await V().says("Yes, behind the house."); await V().O.read(x); assert.ok(x.asks.some((q) => q.a === "Yes, behind the house."));
  P.act(`save:${x.id}`); await soon(); assert.ok(V().O.saved.has(x.id)); P.act(`save:${x.id}`); await soon(); assert.equal(V().O.saved.size, 0);
});
test("OFL-04 paid there is booked at once; a ride tells its driver where to come", async () => {
  const { P, codes } = await world(["ride"]); const x = P.L.items[0]!; P.act(`one:${x.id}`); P.act(`time:${P.L.times(x, P.S.ask)[0]!.minute}`); P.input("how", "there", false); P.act("pay"); await soon(); assert.equal(P.S.noSpot, true); P.input("spot", "Hotel Lakeside", false); P.act("pay"); await soon(); const o = P.L.O.orders[0]!; assert.equal(o.state, "booked"); assert.equal(codes.size, 1);
});
test("OFL-90 a tour's price is followed for a day and a party, children at their own price", async () => {
  const { P, V } = await world(["tour"]); hasNo(P.html(), /undefined/); P.input("a.day", "", false); hasNo(P.html(), /mp:follow:/, "a price is followed for a day"); P.start("tour", bkDay(bkDate(T0, "UTC"), 5)); P.input("a.n", "2", false); const low = Number(/mp:follow:(\d+)/.exec(P.html())![1]!); assert.equal(P.act(`follow:${low}`), null); await soon(); has(P.html(), new RegExp(`bc_f_followed\\(\\$${low / 100}\\)`)); const f = (V() as unknown as { follows: { l: { list: { in: string }[]; under: number }[]; low(l: object[]): number } }).follows; assert.ok(f.l[0]!.list.every((x) => x.in === "listing")); assert.equal(f.low(f.l[0]!.list), low, "the cloud and the page name the same lowest price"); assert.equal(f.l[0]!.under, low - 1);
});
test("OFL-05 a business asks before the visit: the page keeps no answer, and what is needed cannot be left out", async () => {
  const { P, V, did } = await world(["appointment"]); const x = P.L.items.find((y) => y.name.startsWith("Bright Hair"))!; P.act(`one:${x.id}`); P.act(`time:${P.L.times(x, P.S.ask)[0]!.minute}`); P.act("pay"); await soon(); const p = asks(did); V().paid(p.order, "f1"); await P.answered(p.order); has(P.html(), /How long is your hair now\?<\/span> \(bc_fm_must\)/);
  P.input("form.1", "No", false); P.act("form"); await soon(); has(P.html(), /bc_fm_no/); P.input("form.0", "To the shoulder", false); P.act("form"); await soon(); has(P.html(), /bc_fm_sent/); hasNo(P.html(), /To the shoulder/); assert.deepEqual([...V().O.form(P.L.O.get(p.order)!.refs[0]!).got], [0, 1]);
});
