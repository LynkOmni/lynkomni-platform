/** The full pages against the cloud (ts/src/offercloud.ts): every call and every answer is that of services/booking_orders.py (contract/vectors/booking-door.v1.json). Worked by hand: a walk costs
 *  3,000 and half for a child, a photo 1,500; two adults and a child on two days with one photo are 2 x 7,500 + 1,500 = 16,500. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BookCloud } from "../src/bookcloud.js";
import type { BdAnswer } from "../src/bookcloud.js";
import { LiveBooking } from "../src/booklive.js";
import { OfferCloud } from "../src/offercloud.js";
import { LiveOffers } from "../src/offershop.js";
import type { OfAsk } from "../src/offershop.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/booking-door.v1.json", import.meta.url).pathname, "utf8")) as { business: string; t: number; services: { tour: string }; days: string[]; steps: { op: string; a: object; out: BdAnswer }[] };
test("OFC-01: finding, two days in one order, paying, adding, moving and cancelling, all as the cloud says", async () => {
  const l = V.steps.slice(V.steps.findIndex((x) => x.op === "shelf"), V.steps.findIndex((x) => x.op === "save") + 1), why: string[] = [], codes = new Map<string, string>(), B = new LiveBooking([], () => V.t, { code: () => { throw new Error("no code is made on the page"); }, digest: (c) => c }), put = (b: string, c: string): void => void codes.set(b, c);
  const C = new BookCloud(async (_m, op, a) => { const n = l.findIndex((x) => x.op === op), s = l[n]!; assert.ok(n >= 0 && n < 2, `${op} is not what comes next: ${l.slice(0, 3).map((x) => x.op).join()}`); l.splice(n, 1); assert.deepEqual(JSON.parse(JSON.stringify(a)), s.a, op); return structuredClone(s.out); }, { me: "me", after: () => undefined, refused: (w) => why.push(w), code: put, key: () => "k" }, B);
  const L = new LiveOffers(B, "nobody"); let k = 3; const O = new OfferCloud(C, L, { me: "me", code: (b) => codes.get(b), key: () => `k${++k}`, metres: () => 1200 });
  const said = C.said.bind(C); C.said = (s) => (void said, void s, []);
  const got = await C.shelf("tour"); O.fill(got!.listings); const x = L.items[0]!; assert.equal(L.items.length, 1); assert.deepEqual([x.name, x.by, x.area, x.facts, x.bring, x.on!.length], ["Old town walk", "Salon", "Old town", ["guide"], ["Water"], 3]);
  const ask: OfAsk = { day: x.on![0]!, n: 2, groups: {}, time: x.times![0]!, option: "", who: "", area: "", minutes: 0, weeks: 1 }; const rows = L.find("tour", ask); assert.deepEqual([rows.length, rows[0]!.low, rows[0]!.times[0]!.left], [1, 6000, 6]);
  assert.equal(await O.code(x, ask, "TEN"), 600);
  const three = { ...ask, groups: { child: 1 }, weeks: 2 }, p = L.price(x, three, { extras: [{ kind: "photo", n: 1 }] }); assert.equal(typeof p === "string" ? p : p.total, 16500);
  const id = (await O.start(x, three, [{ kind: "photo", n: 1 }]))!; let o = L.O.get(id)!; assert.deepEqual([o.state, L.O.total(o), o.refs.length, o.extras], ["held", 16500, 2, [{ kind: "photo", n: 1, amount: 1500 }]]);
  const pay = (await O.pay(id))!; assert.deepEqual([pay.amount, pay.code], [16500, "PAYCODE"]); assert.equal(L.O.get(id)!.state, "held", "asking is not paying"); o = (await O.paid(id))!; assert.deepEqual([o.state, L.O.paidIn(o), o.codes.length, new Set(o.codes.map((c) => c.code)).size], ["booked", 16500, 2, 2]);
  assert.ok(await O.look(id, { adds: [{ kind: "photo", n: 2 }] })); assert.deepEqual([L.O.get(id)!.next!.now, L.O.get(id)!.next!.ask, L.O.total(L.O.get(id)!)], [18000, 1500, 16500]); const more = await O.yes(id, 18000); assert.ok(more && more !== "done" && more.amount === 1500); assert.equal(L.O.total(L.O.get(id)!), 16500, "nothing is added before it is paid");
  o = (await O.paid(id))!; assert.deepEqual([L.O.total(o), o.next], [18000, null]);
  assert.ok(await O.look(id, { time: { ...ask, day: x.on![1]!, weeks: 2 } })); assert.equal(L.O.get(id)!.next!.now, 15000); assert.equal(await O.yes(id, 15000), "done"); o = L.O.get(id)!; assert.deepEqual([L.O.total(o), o.owed, L.books.get(id)!.ask.day, L.books.get(id)!.ask.groups], [15000, 3000, x.on![1], {}]);
  const c = (await O.cost(id))!; assert.deepEqual(c, { fee: 0, back: 18000 }); assert.equal(await O.cancel(id, 18001), false); assert.deepEqual(why, ["changed"]); assert.ok(await O.cancel(id, 18000)); assert.equal(L.O.get(id)!.state, "cancelled"); assert.equal(L.O.get(id)!.owed, 18000);
  assert.ok(await O.ask(x, "Is it flat?", "en")); assert.deepEqual([O.questions(Object.values(x.service)[0]!).length, x.asks.length], [1, 0]); await O.save(x, true); assert.ok(O.saved.has(x.id)); assert.equal(l.length, 0);
});
test("OFC-02 a hotel's first price on the page is the cloud's whole price: the town's tax for each grown-up and night, and a tenth off from a week on", async () => {
  const V2 = V as unknown as { services: { room: string } } & typeof V, l = V.steps.slice(V.steps.findIndex((x) => x.op === "save") + 1), B = new LiveBooking([], () => V.t, { code: () => "", digest: (c) => c }), C = new BookCloud(async (_m, op) => structuredClone(l.find((x) => x.op === op)!.out), { me: "me", after: () => undefined, refused: () => undefined, code: () => undefined }, B); await C.open(V.business);
  const q = l.filter((x) => x.op === "price"), room = `${V.business}.${V2.services.room}`; assert.equal(q.length, 2); for (const x of q) assert.deepEqual(B.quote(room, (x.a as { ask: Parameters<LiveBooking["quote"]>[1] }).ask), (x.out as unknown as { quote: object }).quote);
  assert.deepEqual(q.map((x) => (x.out as unknown as { quote: { total: number } }).quote.total), [21_000, 75_500], "2 x 10,000 and 2 x 2 x 250; 80,000 less a tenth, and 7 nights x 2 x 250");
});
