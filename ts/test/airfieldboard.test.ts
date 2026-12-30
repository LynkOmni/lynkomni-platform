/** Flights on an airfield's big screen; every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { fbFacts, fbTrips } from "../src/airfieldboard.js";
import { LiveAir } from "../src/airlive.js";

test("an airfield's board: what comes, what leaves, and never who flies", () => {
  let now = 0; const H = 3600, A = new LiveAir([{ id: "own", role: "owner" }, { id: "paul", role: "pilot" }], () => now), a = A.addCraft({ name: "A", kind: "aircraft", by: "own" }).id!, b = A.addCraft({ name: "B", kind: "aircraft", by: "own" }).id!;
  const plan = (craft: string, ref: string, from: string, to: string, leave: number, deadline: number): string => A.plan({ craft, ref, pilot: "paul", from, to, leave, deadline, endurance_s: 5 * H, souls: 1, by: "own" }).id!;
  const f1 = plan(a, "1", "X", "Home", H, 3 * H), f2 = plan(a, "2", "Home", "X", 4 * H, 6 * H), f3 = plan(b, "3", "X", "Home", 5 * H, 7 * H); plan(b, "4", "X", "Home", 30 * H, 32 * H);
  assert.deepEqual(fbTrips(A, "home", 0, 24 * H).map((t) => [t.line, t.way, t.place, t.planned]), [["1", "in", "X", 3 * H * 1000], ["2", "out", "X", 4 * H * 1000], ["3", "in", "X", 7 * H * 1000]], "flight 4 is tomorrow");
  now = H + 600; A.start(f1, now, "own"); A.cancel(f3, "own"); assert.deepEqual(fbFacts(A, "Home").map((x) => [x.trip, x.what, x.time ?? null]), [[`${f1}:in`, "expected", 3 * H * 1000], [`${f3}:in`, "cancelled", null]], "no earlier flights on this way, so the time is the one it must be down by");
  now = 3 * H; A.land(f1, now, "own"); now = 4 * H; A.start(f2, now, "own"); assert.deepEqual(fbFacts(A, "Home").map((x) => [x.trip, x.what]), [[`${f1}:in`, "here"], [`${f2}:out`, "left"], [`${f3}:in`, "cancelled"]]); assert.ok(!JSON.stringify([fbFacts(A, "Home"), fbTrips(A, "Home", 0, 99 * H)]).includes("paul"));
});
