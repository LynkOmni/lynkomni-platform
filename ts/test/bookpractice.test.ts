/** The practice cloud inside LynkBooking's page (ts/src/bookpractice.ts): the page of a real business, tried without a server. Figures worked by hand. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { BfListing } from "../src/bookfind.js";
import { LiveBooking } from "../src/booklive.js";
import { LiveBookingPlus } from "../src/bookplus.js";
import { PracticeCloud } from "../src/bookpractice.js";

const T0 = Date.UTC(2026, 11, 29, 9) / 1000, wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
function town() {
  let t = T0, n = 0, on = true, no = false; const E = new LiveBooking([{ id: "o", role: "owner" }], () => t, { code: () => `CODE${++n}`, digest: (x) => `#${x}` }), P = new LiveBookingPlus(E, (x) => `#${x}`), place = E.addPlace("P", "UTC", "o").id!, room = E.addUnit({ place, name: "1", kind: "room", fits: 4, hours: null, by: "o" }).id!;
  const s = E.addService({ place, name: "House", way: "nights", kind: "stay", price: 6500, currency: "USD", needs: [[room]], by: "o" }).id!, L: BfListing = { id: "h", svc: "hotel", service: s, name: "House", handle: "h", metres: null, stars: { n: 0, tenths: null }, source: "direct", checked: true, needs: [] }, why: string[] = [], codes = new Map<string, string>(), heard: string[] = [];
  const V = new PracticeCloud(E, { me: "me", by: "o", hello: () => "Welcome", now: () => t, online: () => on, fails: () => no, code: () => `P${++n}`, digest: (x) => `#${x}`, plus: P, listings: [L, { ...L, id: "x", source: "partner" }], rooms: (b) => [{ name: "201", way: "third door", id: b.units[0]! }], keep: () => 5000, heard: (op, ok) => heard.push(`${op}:${ok}`), page: { me: "me", after: () => undefined, refused: (x) => why.push(x), code: (b, c) => void codes.set(b, c) } });
  return { E, V, why, codes, heard, go: (x: number) => { t = x; }, net: (x: boolean) => { on = x; }, fail: (x: boolean) => { no = x; } };
}
test("found, held, paid, a deposit set aside, checked in with the way to the room: each only as the cloud said", async () => {
  const w = town(), { C, F } = w.V; await C.seek("", F.listings); assert.deepEqual(F.listings.map((l) => l.id), ["h.h"], "only what is direct"); const s = F.listings[0]!.service; assert.equal(C.keepFor(s), 5000);
  const ask = { date: "2026-12-29", nights: 2, guests: 2 }, id = (await C.hold(s, ask))!; assert.equal(F.book.get(id)!.state, "held"); assert.equal(F.book.get(id)!.quote.total, 13000, "two nights at 65.00"); const p = await C.pay(id); assert.ok(p?.code); assert.equal(F.book.get(id)!.state, "held", "a payment page is not a payment");
  await w.V.paid(id, 13000, "prov_1"); assert.equal(F.book.get(id)!.state, "confirmed"); assert.ok(w.codes.get(id)); const d = (await C.deposit(id))!; assert.equal(d.amount, 5000); assert.equal(C.keepOf(id)!.now!.state, "asked"); await w.V.kept(d.code); assert.equal(C.keepOf(id)!.now!.state, "held");
  assert.deepEqual(C.roomsOf(id), []); w.go(F.book.get(id)!.from); await C.own_step("self_in", id); const unit = C.roomsOf(id)[0]!.id!; assert.deepEqual(C.roomsOf(id), [{ name: "201", way: "third door", id: unit, key: "ready" }]); assert.equal(await C.openRoom(id, unit), true); assert.equal(C.roomsOf(id)[0]!.key, "asked", "a tap is not an open door"); await wait(2600); assert.equal(C.roomsOf(id)[0]!.key, "open", "the lock said so"); assert.equal(await C.openRoom(id, "another"), false); assert.ok(w.heard.includes("hold:true"));
});
test("no internet, a partner that says no, a room that is taken, and friends who pay their own parts", async () => {
  const w = town(), { C, F } = w.V; await C.seek("hotel", F.listings); const s = F.listings[0]!.service, ask = { date: "2026-12-30", nights: 1, guests: 3 }; w.net(false); assert.equal(await C.hold(s, ask), null); assert.deepEqual(w.why, ["offline"]); assert.equal(w.E.bookings.length, 0); w.net(true);
  const id = (await C.hold(s, ask))!; w.fail(true); await w.V.paid(id, 6500, "prov_1"); assert.equal(F.book.get(id)!.state, "held"); w.fail(false); const r = (await C.pay(id, { share: 3 }))!; assert.deepEqual(r.parts.map((x) => x.amount), [2168, 2166, 2166], "65.00 by three: the odd cents with the first"); assert.equal(await w.V.partPaid(id, "a", true), true); await w.V.partPaid(id, "b"); assert.equal(F.book.get(id)!.state, "held"); await w.V.partPaid(id, "c"); assert.equal(F.book.get(id)!.state, "confirmed"); assert.equal(await w.V.partPaid(id, "d"), false);
  assert.equal(await C.hold(s, ask), null, "one room is one room"); await C.own_step("cancel", id); const owed = F.book.get(id)!.owed_back; await w.V.back(id); assert.equal(F.book.get(id)!.owed_back, 0); assert.ok(owed >= 0); await wait(1);
});
test("messages about a booking: one message once, an answer in the business's name, and what is new", async () => {
  const w = town(), { C, F } = w.V; await C.seek("", F.listings); const s = F.listings[0]!.service, id = (await C.hold(s, { date: "2026-12-29", nights: 1, guests: 1 }))!; await w.V.paid(id, 6500, "p"); assert.deepEqual(C.talkOf(id), { list: [], new: 0, open: true });
  assert.equal(await C.say(id, " May we come early? ", "k1", "en"), true); assert.equal(await C.say(id, "May we come early?", "k1", "en"), true); assert.deepEqual(C.talkOf(id).list.map((x) => [x.from, x.words]), [["guest", "May we come early?"]]); await wait(4500); const l = C.talkOf(id); assert.equal(l.new, 1); assert.deepEqual(l.list.map((x) => x.from), ["guest", "desk"]); await C.heard(id); await C.open("h"); assert.equal(C.talkOf(id).new, 0);
  w.net(false); assert.equal(await C.say(id, "Hello", "k2", "en"), false, "it waits on the phone");
});
