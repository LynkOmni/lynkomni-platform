import { test } from "node:test";
import assert from "node:assert/strict";
import { BookHouse, BH_TRIES, BH_WAIT_S } from "../src/bookhouse.js";
import type { BhEvent } from "../src/bookhouse.js";
const PEOPLE = [{ id: "o1", role: "owner" }, { id: "g1", role: "desk" }, { id: "s1", role: "staff" }];
function house(): { h: BookHouse; ev: BhEvent[]; go: (s: number) => void } {
  let t = Date.parse("2026-12-24T14:00:00Z") / 1000, n = 0; const ev: BhEvent[] = [];
  const h = new BookHouse(() => t, "UTC", "USD", { code: () => `CODE${String(++n).padStart(4, "0")}`, digest: (x) => `d:${x}` }, PEOPLE, (e) => ev.push(e));
  return { h, ev, go: (s) => { t += s; } };
}
test("the door: every sample ticket gives its own answer, and a ticket lets in once", () => {
  const { h, ev } = house();
  assert.deepEqual(h.samples.map((s) => h.check(s.code, "g1", true, "hardware").answer), ["ok", "ok", "ok", "used", "early", "over", "elsewhere"]);
  assert.equal(h.check(h.samples[0]!.code, "g1", true, "hardware").answer, "used");
  assert.deepEqual(ev.map((e) => e.type), ["BookingCheckedIn", "BookingCheckedIn", "BookingCheckedIn"]);
  assert.ok(!JSON.stringify(ev).match(/CODE|Aline|Jean|Marie/));
});
test("someone without the desk's right opens nothing", () => { const { h } = house(); assert.equal(h.check(h.samples[0]!.code, "s1", true, "by_hand").answer, "not_valid"); });
test("wrong codes in a row make the device wait, even for a good code, then it works again", () => {
  const { h, go } = house();
  for (let i = 0; i < BH_TRIES; i++) assert.equal(h.check(`WRONG${i}`, "g1", true, "by_hand").answer, "not_valid");
  assert.deepEqual(h.check(h.samples[0]!.code, "g1", true, "by_hand"), { answer: "wait", wait_s: BH_WAIT_S });
  go(BH_WAIT_S); assert.equal(h.check(h.samples[0]!.code, "g1", true, "by_hand").answer, "ok");
});
test("inside: 4 of 7 guests of the 14:20 show, then 6", () => {                      // 2 + 1 + 4 booked, Paul's 4 are in
  const { h } = house(); let x = h.inside()!; assert.deepEqual([x.word, x.in, x.of], ["bo_k_event", 4, 7]);
  h.check(h.samples[0]!.code, "g1", true, "hardware"); x = h.inside()!; assert.equal(x.in, 6);
});
test("the board names no person and says what to do", () => {
  const { h } = house(), b = h.board();
  assert.deepEqual(b.map((r) => r.shows), ["started", "open", "later", "full", "stopped", "later"]);
  assert.deepEqual(b.map((r) => r.left), [10, 33, 9, 0, 0, 38]);
  assert.deepEqual(Object.keys(b[0]!).sort(), ["from", "id", "left", "shows", "word"]);
});
test("the desk offers only what is free, and a walk-in offline waits for the cloud", () => {
  const { h, ev } = house(), all = h.offers(2);
  assert.ok(!all.some((o) => o.ask.session && h.board().find((r) => r.id === o.ask.session)!.left < 2));
  const show = all.find((o) => o.word === "bo_k_event")!, r = h.walkIn(show.key, 2, "Kofi", false);
  assert.ok(r.ok && r.code); assert.equal(ev.length, 0); assert.ok(h.waiting(r.id!));
  assert.equal(h.due(r.id!), 2400); assert.ok(h.cash(r.id!, false).ok); assert.equal(h.due(r.id!), 0); assert.equal(h.cash(r.id!, false).ok, false);
  h.back(); assert.deepEqual(ev.map((e) => e.type), ["PaymentRecorded", "BookingConfirmed"]); assert.ok(!h.waiting(r.id!)); assert.ok(!JSON.stringify(ev).includes("Kofi"));
  assert.equal(h.walkIn("nothing", 1, "Kofi", true).why, "full"); assert.equal(h.walkIn(show.key, 1, " ", true).why, "customer");
});
test("rooms: two are left tonight for two people, then none; three people never fit", () => {
  const { h } = house(), room = (): string | undefined => h.offers(2).find((o) => o.word === "bo_k_stay")?.key;
  assert.equal(h.offers(3).some((o) => o.word === "bo_k_stay"), false);
  assert.ok(h.walkIn(room()!, 2, "A", true).ok); assert.ok(h.walkIn(room()!, 2, "B", true).ok); assert.equal(room(), undefined);
});
test("not coming: David at 13:30 after a quarter of an hour, half the price; Sara at 14:30 not yet", () => {
  const { h, ev } = house(), id = (n: string): string => h.B.bookings.find((b) => b.customer === n)!.id;
  assert.equal(h.absent(id("Sara"), "g1", true).why, "too_early"); assert.ok(h.absent(id("David"), "g1", true).ok);
  assert.deepEqual(ev.at(-1), { type: "BookingNoShow", origin: "server", payload: { booking_id: id("David"), fee: 1000, currency: "USD" } });
  assert.ok(h.cancel(id("Sara"), "g1", true).ok); assert.equal(ev.at(-1)!.payload["fee"], 0);
});
