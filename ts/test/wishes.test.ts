/** A price of its own and a look at the place first, on the page (ts/src/offerview.ts, offercloud.ts, offerpractice.ts) and at the desk (ts/src/bookplus.ts). Worked by hand: two meeting rooms are asked for
 *  the same evening; one answers 150.00, and that whole price is what is paid. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveBooking } from "../src/booklive.js";
import { LiveBookingPlus } from "../src/bookplus.js";
import type { MpAsked } from "../src/bookmore.js";
import { OfferPractice } from "../src/offerpractice.js";
import { offerSamples } from "../src/offersample.js";
import { OfferPart } from "../src/offerview.js";
import type { BcLook } from "../src/bookcust.js";

const look = (): BcLook => ({ t: (k: string, v?: Record<string, string | number>) => `${k}${v ? `(${Object.values(v).join(",")})` : ""}`, esc: (s: string) => s, icon: () => "", locale: "en", lang: "en", num: (n: number) => String(n), money: (n: number) => `$${n / 100}` } as unknown as BcLook);
const T0 = Date.UTC(2027, 0, 11, 9) / 1000, wait = (): Promise<void> => new Promise((r) => setTimeout(r, 120));
test("OFL-06: several halls asked at once, one price held and paid, and a free look first", async () => {
  const did: MpAsked[] = [], codes = new Map<string, string>(); let now = T0, c = 0, V!: OfferPractice; const code = (): string => `C${++c}`; const P: OfferPart = new OfferPart({ look, me: "me", by: "desk", online: () => true, now: () => now, zone: () => "UTC", currency: () => "USD", unit: () => 100, code, keep: (b: string, x: string) => void codes.set(b, x), did: (r: MpAsked) => void did.push(r), offers: (L) => (V = new OfferPractice({ me: "me", now: () => now, online: () => true, fails: () => false, code, digest: (s) => `#${s}`, keep: (b, x) => void codes.set(b, x), codeOf: (b) => codes.get(b), after: () => undefined, refused: (w) => P.refusedBy(w), wait: 0 }, offerSamples({ unit: 100, zone: "UTC", currency: "USD", now: T0 }).filter((x) => x.svc === "space"), L)).O }, ["space"]);
  P.ready(); await V.seek(); P.start("space", "2027-02-10"); const l = P.L.items; assert.ok(l.length >= 2); P.act("wish"); assert.ok(P.html().includes("bc_wi_none")); for (const x of l.slice(0, 2)) P.input(`wi.id:${x.id}`, "", true); P.input("wi.words", "A board dinner", false); P.input("wi.time", "1080", false); P.input("wi.minutes", "120", false); P.input("wi.n", "8", false); P.act("wish"); await wait(); assert.equal(V.O.wishes().length, 2, P.html().match(/bc_wi_not[^<]*|bc_[a-z_]*why[^<]*/)?.[0] + P.S.why); assert.ok(P.html().includes("bc_wi_s_asked")); assert.ok(P.html().includes("bc_wi_sent"));
  P.input(`wi.id:${l[0]!.id}`, "", true); P.act("wish"); await wait(); assert.equal(V.O.wishes().length, 2, "asked once"); const w = V.O.wishes()[0]!; assert.equal(await V.wishYes(w.w.id, 15_000), true); const on = V.O.wishes()[0]!; assert.deepEqual([on.w.state, on.w.total], ["offered", 15_000]); P.act(`wishgo:${on.w.order}`); assert.equal(P.S.at, "order"); assert.equal(P.L.O.total(P.L.O.get(on.w.order)!), 15_000);
  did.length = 0; P.act("again"); await wait(); const pay = did.find((x) => x?.do === "pay") as { order: string; amount: number }; assert.equal(pay.amount, 15_000); assert.ok(V.paid(pay.order, "p1")); await P.answered(pay.order); assert.equal(P.L.O.get(pay.order)!.state, "booked"); assert.equal(V.O.wishes().find((y) => y.w.id === on.w.id)!.w.state, "booked");
  const rest = V.O.wishes().find((y) => y.w.state === "asked")!; P.start("space", "2027-02-10"); P.act(`wishoff:${rest.w.id}`); await wait(); assert.equal(V.O.wishes().find((y) => y.w.id === rest.w.id)!.w.state, "cancelled");
  P.act(`one:${l[1]!.id}`); P.input("wi.kind", "visit", false); P.input("wi.time", "600", false); P.act("wish"); await wait(); const v = V.O.wishes().find((y) => y.w.kind === "visit")!; assert.ok(await V.wishYes(v.w.id)); const o = P.L.O.get(v.w.id)!; assert.deepEqual([o.state, P.L.O.total(o)], ["booked", 0]); now += 86_400 * 40; assert.ok(P.html());
});
test("the desk: a price needs a number, a taken time is refused, and the answer is given once", () => {
  const B = new LiveBooking([{ id: "o", role: "owner" }], () => T0, { code: () => "X", digest: (s) => s }), X = new LiveBookingPlus(B, (s) => s), w = { id: "w", service: "s", kind: "price" as const, start: T0 + 9e5, minutes: 60, guests: 2, t: T0, total: 0, until: 0, state: "asked" as const, words: "", word: "", order: "", free: true }; X.wishes.push({ ...w }, { ...w, id: "x", free: false }, { ...w, id: "v", kind: "visit" });
  assert.equal(X.wishYes("w", 0, "", "o").why, "number"); assert.equal(X.wishYes("w", 500, "", "nobody").why, "not_allowed"); assert.ok(X.wishYes("w", 500, " Yes ", "o").ok); assert.equal(X.wishNo("w", "", "o").why, "state"); assert.equal(X.wishYes("x", 500, "", "o").why, "full"); assert.ok(X.wishNo("x", "Sorry", "o").ok); assert.ok(X.wishYes("v", 0, "", "o").ok); assert.deepEqual(X.wishes.map((y) => [y.state, y.total, y.word]), [["offered", 500, "Yes"], ["no", 0, "Sorry"], ["booked", 0, ""]]);
});
