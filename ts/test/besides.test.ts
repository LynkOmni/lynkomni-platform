/** The cover, a lender, a gift and paying later beside an order, on the page (ts/src/moneycloud.ts, moneypractice.ts). Worked by hand: a walk for 2 costs 2 x 12.00 = 24.00; the boat 2 x 16.00
 *  = 32.00, its cover a twentieth, 1.60; three payments of 8.00; a gift of 50.00 leaves 26.00. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { BcLook } from "../src/bookcust.js";
import type { MpAsked } from "../src/bookmore.js";
import { OfferPractice } from "../src/offerpractice.js";
import { offerSamples } from "../src/offersample.js";
import { OfferPart } from "../src/offerview.js";

const look = (): BcLook => ({ t: (k: string, v?: Record<string, string | number>) => `${k}${v ? `(${Object.values(v).join(",")})` : ""}`, esc: (s: string) => s, icon: () => "", locale: "en", lang: "en", num: (n: number) => String(n), money: (n: number) => `$${n / 100}` } as unknown as BcLook);
const T0 = Date.UTC(2027, 0, 11, 9) / 1000, wait = (): Promise<void> => new Promise((r) => setTimeout(r, 60));
async function open(walk = "Old Town on foot", at = 540): Promise<{ P: OfferPart; V: OfferPractice; did: MpAsked[]; hold: () => Promise<string>; go: (d: number) => void }> {
  const did: MpAsked[] = [], codes = new Map<string, string>(); let now = T0, c = 0, V!: OfferPractice; const code = (): string => `C${++c}`; const P: OfferPart = new OfferPart({ look, me: "me", by: "desk", online: () => true, now: () => now, zone: () => "UTC", currency: () => "USD", unit: () => 100, code, keep: (b: string, x: string) => void codes.set(b, x), did: (r: MpAsked) => void did.push(r), offers: (L) => (V = new OfferPractice({ me: "me", unit: 100, now: () => now, online: () => true, fails: () => false, code, digest: (s) => `#${s}`, keep: (b, x) => void codes.set(b, x), codeOf: (b) => codes.get(b), after: () => undefined, refused: (w) => P.refusedBy(w), wait: 0 }, offerSamples({ unit: 100, zone: "UTC", currency: "USD", now: T0 }).filter((x) => x.svc === "tour"), L)).O }, ["tour"]);
  P.ready(); await V.seek(); P.start("tour", "2027-01-20"); const x = P.L.items.find((y) => y.name.includes(walk))!; const pick = (): void => { P.act(`one:${x.id}`); P.input("a.day", "2027-01-20", false); P.input("a.n", "2", false); P.act(`time:${at}`); }; pick();
  return { P, V, did, go: (d) => { now += d; }, hold: async () => { if (P.S.at !== "one") pick(); P.act("pay"); await wait(); return P.S.id; } };
}
test("OFL-07: the cover is chosen before paying, paid with it, and pays what the business keeps", async () => {
  const { P, V, did, hold } = await open("Sunset on the lake", 1020), id = await hold(), O = P.L.O, at = (): NonNullable<ReturnType<typeof O.get>> => O.get(id)!; assert.equal(did.some((x) => x?.do === "pay"), false, "there is something to choose first"); assert.ok(P.html().includes("bc_f_v_yes ($1.6)")); assert.ok(P.html().includes("bc_f_parts_each(3,$10.67)"));
  P.input("mncover", "yes", true); await wait(); assert.equal(O.total(at()), 3360); assert.ok(!P.html().includes("bc_f_parts_each"), "no loan beside a cover"); P.input("mncover", "no", true); await wait(); assert.equal(O.total(at()), 3200); P.input("mncover", "yes", true); await wait();
  P.act("again"); await wait(); assert.equal((did.at(-1) as { amount: number }).amount, 3360); V.paid(id, "p1"); await P.answered(id); assert.equal(at().state, "booked"); assert.equal(O.open(at()), 0); assert.ok(P.html().includes("bc_f_parts_wait(Sample insurer"));
  V.mon.insurer(id, true); await P.answered(id); assert.ok(P.html().includes("bc_bm_on(Sample insurer,$32")); P.act("open:cancel"); P.act("cancel:3200"); await wait(); assert.ok(P.html().includes("bc_bm_ended"), "free cancelling gives the cover back too"); assert.equal(at().owed, 3360); await V.back(id); assert.equal(at().owed, 0);
});
test("OFL-08: a lender pays, a no leaves the other ways, and a gift pays with the rest on a new code", async () => {
  const { P, V, did, hold } = await open(), O = P.L.O; let id = await hold(); P.act("mnlend:parts3"); await wait(); assert.ok(P.html().includes("bc_f_parts_wait(Sample lender)")); assert.ok(!P.html().includes("bc_pay_now"), "one way at a time"); V.mon.lender(id, false); await P.answered(id); assert.ok(P.html().includes("bc_bm_loan_no")); P.act("mnlend:parts3"); await wait(); V.mon.lender(id, true); await P.answered(id); assert.equal(O.get(id)!.state, "booked"); assert.ok(P.html().includes("bc_bm_loan_yes(Sample lender,3,$8)"));
  P.act("back"); P.start("tour", "2027-01-20"); P.act(`one:${P.L.items.find((y) => y.name.includes("Old Town on foot"))!.id}`); P.input("a.day", "2027-01-20", false); P.input("a.n", "2", false); P.act("time:540"); P.input("code", "wrong", false); P.act("code"); await wait(); assert.ok(P.html().includes("bc_gift_no")); P.input("code", "samplegift", false); P.act("code"); await wait(); assert.ok(P.html().includes("bc_f_cr_gift($24)"));
  did.length = 0; id = await hold(); assert.equal(O.get(id)!.state, "booked"); assert.equal(did.some((x) => x?.do === "pay"), false); assert.ok(P.html().includes("bc_gift_over($26)")); P.act("open:cancel"); P.act("cancel:2400"); await wait(); assert.equal(did.some((x) => x?.do === "back"), false, "a gift never becomes money"); assert.ok(P.html().includes("bc_bm_gift_back")); P.act("mnback"); await wait(); assert.ok(P.html().includes("bc_gift_over($24)")); assert.equal(O.get(id)!.owed, 0);
});
test("OFL-09: nothing today: it is due before free cancelling ends", async () => {
  const { P, hold } = await open(); if (!P.html().includes("bc_st_p_later")) return void assert.ok(false, "later is offered"); P.input("how", "later", true); const id = await hold(), o = P.L.O.get(id)!; assert.deepEqual([o.state, o.how, o.paid.length], ["booked", "later", 0]); assert.ok(P.html().includes("bc_st_due($24"));
});
test("OFL-10: no cover where cancelling is free until later than an insurer would pay", async () => {
  const { P, hold } = await open(); await hold(); assert.ok(P.html().includes("bc_f_parts_each")); assert.ok(!P.html().includes("bc_f_v_yes"));
});
