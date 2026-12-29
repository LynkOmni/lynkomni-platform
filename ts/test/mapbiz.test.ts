import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveMap } from "../src/maplive.js";
import { mbFind, mbNow } from "../src/mapshops.js";
import { mbzCheck, mbzShops, mbzSpan, mbzWords } from "../src/mapbiz.js";

const T = Date.UTC(2026, 11, 28, 9, 0) / 1000;                                                                   // Monday 28 December 2026, 12:00 in Nairobi (+180 minutes)
test("a day's hours: into the next day, day and night, and what says nothing", () => {
  assert.deepEqual(mbzSpan(1, "08:00", "18:30"), { day: 1, open: 480, close: 1110 });
  assert.deepEqual(mbzSpan(5, "20:00", "02:00"), { day: 5, open: 1200, close: 1560 });
  assert.deepEqual(mbzSpan(0, "00:00", "00:00"), { day: 0, open: 0, close: 1440 });
  assert.equal(mbzSpan(1, "09:00", "09:00"), null); assert.equal(mbzSpan(1, "", "09:00"), null); assert.equal(mbzSpan(1, "25:00", "09:00"), null);
});
test("the words, and what is refused", () => {
  assert.deepEqual(mbzWords(" Bread, cakes ,, bread، milk、eggs"), ["bread", "cakes", "milk", "eggs"]);
  assert.equal(mbzCheck([], [], null), "words"); assert.equal(mbzCheck(["Bread"], [null], null), "time"); assert.equal(mbzCheck(["x".repeat(41)], [], null), "words");
  assert.equal(mbzCheck(["Bread"], [], { from: "2027-01-02", to: "2027-01-01" }), "days"); assert.equal(mbzCheck(["Bread"], [], { from: "2027-01-01", to: "2027-01-01" }), "");
});
test("days the business is closed", () => {
  const hours = [1, 2, 3, 4, 5, 6].map((day) => ({ day, open: 480, close: 1080 })), s = { hours, off: { from: "2026-12-28", to: "2027-01-02" } };
  assert.equal(mbNow({ hours }, T, 180).open, true);
  const n = mbNow(s, T, 180); assert.equal(n.open, false); assert.equal(n.opens, Date.UTC(2027, 0, 4, 5, 0) / 1000);                 // closed to Saturday, never open on Sunday: Monday 4 January, 8:00 there
  assert.equal(mbNow({ hours, off: { from: "2026-12-29", to: "2026-12-30" } }, T, 180).open, true);                                    // not yet
  assert.equal(mbNow({ hours: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, open: 0, close: 1440 })), off: s.off }, T, 180).opens, Date.UTC(2027, 0, 2, 21, 0) / 1000);
});
test("what a business wrote is on the map for everyone, and only that", () => {
  const L = new LiveMap([{ id: "me", role: "owner" }, { id: "Eve", role: "viewer" }], "max", () => T, { digest: (x) => x, code: () => "c" }), id = (L.add({ kind: "shop", name: "Safi", at: [-1_283_300, 36_830_400], landmark: "Blue door", note: "Key under the mat", by: "me" }) as { id: string }).id;
  assert.deepEqual(mbzShops(L.places), []); assert.equal(L.setBiz(id, { offers: ["Bread"] }, [], "Eve").ok, false);
  assert.equal(L.setBiz(id, { offers: ["Bread"], has: ["cash"], books: true, off: { from: "2026-12-28", to: "2026-12-28" } }, [{ day: 1, open: 480, close: 1080 }], "me").ok, true);
  const [s] = mbzShops(L.places); assert.deepEqual(s, { id, name: "Safi", at: [-1_283_300, 36_830_400], offers: ["Bread"], hours: [{ day: 1, open: 480, close: 1080 }], mine: true, books: true, has: ["cash"], off: { from: "2026-12-28", to: "2026-12-28" } });
  const ask = { at: T, offset: () => 180 }; assert.equal(mbFind([s!], [-1_283_000, 36_830_000], ask)[0]!.now.open, false); assert.equal(mbFind([s!], [-1_283_000, 36_830_000], { ...ask, open: true }).length, 0);
});
