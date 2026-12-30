/** What the house does for its guests beside a booking (ts/src/stayask.ts, stayaskview.ts, houseedit.ts): the desk works out the same price as the cloud (tests/test_booking_stay.py). Twelve
 *  doubles; the group's price of 80.00 a night and breakfast for two at 15.00 each: 110.00 a room and night. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveBooking } from "../src/booklive.js";
import type { BdHouse } from "../src/bookcloud.js";
import { skFree, skPrice, skSpread } from "../src/stayask.js";

function world(): { B: LiveBooking; H: BdHouse; s: string; g: { date: string; nights: number; rooms: number; people: number } } {
  const now = Date.parse("2026-12-10T12:00:00Z") / 1000, B = new LiveBooking([{ id: "o", role: "owner" }], () => now, { code: () => "C", digest: (x) => x }), place = B.addPlace("Inn", "UTC", "o").id!, u = Array.from({ length: 12 }, (_, i) => B.addUnit({ place, name: `G${i}`, kind: "room", fits: 3, by: "o" }).id!), s = B.addService({ place, name: "Double", way: "nights", kind: "stay", price: 10_000, currency: "USD", needs: [u], by: "o" }).id!;
  B.taxesOn.push((_s, a, _t, net) => net.length ? [{ tag: "meal:breakfast", n: net.length, each: 1_500 * a.guests, amount: 1_500 * a.guests * net.length }] : []); return { B, s, H: { rates: [{ room: "r", service: s, board: "breakfast", meal: 1_500 }] } as unknown as BdHouse, g: { date: "2027-02-10", nights: 2, rooms: 10, people: 20 } };
}
test("the whole price of a group: 10 × 2 × 110.00, a fifth with the yes, the rest two weeks before", () => {
  const { B, H, s, g } = world(); assert.deepEqual(skPrice(B, H, g, 8_000, [{ service: s, n: 10 }]), { total: 220_000, first: 44_000, due: "2027-01-27" }); assert.deepEqual(skPrice(B, H, { ...g, date: "2026-12-20" }, 8_000, [{ service: s, n: 10 }]), { total: 220_000, first: 220_000, due: "" }, "less than two weeks: all of it now");
  assert.equal(skPrice(B, H, g, 8_000, [{ service: s, n: 9 }]), "group_rooms"); assert.equal(skPrice(B, H, { ...g, people: 31 }, 8_000, [{ service: s, n: 10 }]), "group_people", "30 beds"); assert.equal(skPrice(B, H, g, 0, [{ service: s, n: 10 }]), "number"); assert.equal(skPrice(B, { ...H, rates: [] }, g, 8_000, [{ service: s, n: 10 }]), "group_rooms", "only rooms of the house");
});
test("who sleeps where, and what is free", () => {
  assert.deepEqual(skSpread(7, [2, 4, 2]), [2, 4, 1]); assert.equal(skSpread(9, [2, 4, 2]), null); const { B, H, s, g } = world(); assert.deepEqual(skFree(B, H, g), [{ service: s, n: 12 }]); assert.ok(B.hold(s, { date: "2027-02-11", nights: 1, guests: 2 }, { customer: "x", source: "own_link" }).ok); assert.deepEqual(skFree(B, H, g), [{ service: s, n: 11 }]);
});
