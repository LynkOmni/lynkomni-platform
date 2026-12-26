import assert from "node:assert/strict";
import { test } from "node:test";
import { ComingList } from "../src/noticekept.js";
import type { Due } from "../src/noticekept.js";

test("what is coming rings without internet, once, and only while it is worth it", () => {
  let now = 1_800_000_000; const got: Due[] = [];
  const l = new ComingList({ due: (d) => got.push(d), now: () => now });
  l.fromCloud([{ id: "b", kind: "booking_reminder", record: "B7", at: now + 60, until: now + 3600 }, { id: "a", kind: "personal_reminder", record: "R1", at: now + 30 }, { id: "far", kind: "booking_reminder", record: "B8", at: now + 20 * 86400 }]);
  assert.deepEqual(l.coming.map((c) => c.id), ["a", "b"]);
  now += 40; l.look(); assert.deepEqual(got[0]?.ring.map((c) => c.id), ["a"]);
  l.look(); assert.equal(got.length, 1, "once");
  now += 7200; l.look(); assert.deepEqual([got[1]?.ring.length, got[1]?.bell[0]?.id], [0, "b"], "over: only the bell");
});
test("done or cancelled elsewhere never rings, and nothing but references is kept", () => {
  let now = 1_800_000_000; const got: Due[] = [];
  const l = new ComingList({ due: (d) => got.push(d), now: () => now });
  l.fromCloud([{ id: "a", kind: "booking_reminder", record: "B7", at: now + 60, name: "Ama" } as never]);
  assert.deepEqual(Object.keys(l.coming[0]!), ["id", "kind", "record", "at"]);
  l.fromCloud([]); now += 100; l.look(); assert.equal(got.length, 0);
  l.add({ id: "x", kind: "personal_reminder", record: "R", at: now + 5 }); l.remove("x"); l.add({ id: "x", kind: "personal_reminder", record: "R", at: now + 5 }); now += 10; l.look(); assert.equal(got.length, 0);
});
