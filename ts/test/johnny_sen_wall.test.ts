/** Johnny looks up at the monitoring wall of the invented sample company Contoso Yards (LynkSentry, section 7B). TST-001: every order
 *  and time is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveSentry } from "../src/sentrylive.js";
import { WlBell, wlStale, wlView } from "../src/sentrywall.js";
import type { GdAlarmName } from "../src/guardlive.js";
import { GUARDING } from "../src/guarding.generated.js";

const T = Date.UTC(2026, 10, 3, 22) / 1000;
function made(): { s: LiveSentry; up: (id: string, about: string, a: GdAlarmName) => string; at: (n: number) => void } {
  let t = T; const s = new LiveSentry([{ id: "omar", role: "owner" }, { id: "gina", role: "operator" }, { id: "dee", role: "driver" }], () => t);
  return { s, at: (n) => { t = T + n; }, up: (id, about, alarm) => s.raise({ id, about, alarm, level: GUARDING.alarms[alarm].level, t }).id! };
}

test("Wall: waiting before taken, urgent before warning, oldest first, and what does not fit is counted", () => {
  const { s, up, at } = made();
  up("1", "van1", "door_opened"); at(10); const b = up("2", "van2", "tamper"); at(20); up("3", "van3", "moved_without_owner"); at(30); up("4", "van4", "zone_breach"); at(40); up("5", "van5", "seal_broken");
  s.hasIt(b, "gina");
  // waiting urgent: van3 (20 s), van5 (40 s); waiting warning: van1 (0 s), van4 (30 s); taken: van2 does not fit in four rows
  const v = wlView(s.incidents);
  assert.deepEqual(v.rows.map((r) => [r.about, r.kind, r.has]), [["van3", "theft", false], ["van5", "custody", false], ["van1", "other", false], ["van4", "other", false]]);
  assert.deepEqual([v.more, v.waiting, v.taken], [1, 4, 1]);
  assert.deepEqual([wlView(s.incidents, 2).rows.length, wlView(s.incidents, 2).more], [2, 3]);                        // a smaller screen: 5 in all
  s.close(b, "gina", "false_alarm", "Checked"); assert.deepEqual([wlView(s.incidents).more, wlView(s.incidents).taken], [0, 0]);
});

test("Wall: a call for help never shows who, nor that anyone called, also when it joined another alarm", () => {
  const { s, up } = made();
  up("1", "dee", "crash"); up("2", "dee", "sos"); up("3", "omar", "sos");
  const v = wlView(s.incidents), text = JSON.stringify(v);
  assert.deepEqual(v.rows.map((r) => [r.kind, r.about]), [["urgent", null], ["urgent", null]]);
  for (const w of ["dee", "omar", "sos", "crash"]) assert.ok(!text.includes(w), w);
});

test("Wall: it says when it stands still; the bell rings at once, every two minutes, and stops when someone has it", () => {
  const { s, up, at } = made(), bell = new WlBell();
  assert.equal(wlStale(T, T + 60), false); assert.equal(wlStale(T, T + 61), true);
  up("1", "van1", "door_opened"); assert.equal(bell.due(s.incidents, T), false, "a warning does not ring");
  const b = up("2", "van2", "tamper"); assert.equal(bell.due(s.incidents, T), true); assert.equal(bell.due(s.incidents, T + 119), false);
  assert.equal(bell.due(s.incidents, T + 120), true);
  at(130); up("3", "van3", "seal_broken"); assert.equal(bell.due(s.incidents, T + 130), true, "a new one rings by itself");
  s.hasIt(b, "gina"); assert.equal(bell.due(s.incidents, T + 249), false); assert.equal(bell.due(s.incidents, T + 250), true);   // van3: 130 + 120
});
