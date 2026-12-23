/** LynkAttend on the device (section 6, found by Johnny's tasks ATT-01 and ATT-07): a night shift, and one person registered once. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { AttendDesk } from "../src/attenddesk.js";
import type { AtPlan, AtTier } from "../src/attenddesk.js";

const plan: AtPlan = { price_usd: 0, people_included: 50, extra_person_cents: 150, branches: null, managers: null, door_devices: null }, plans: Record<AtTier, AtPlan> = { free: plan, plus: plan, pro: plan, max: plan };

test("a night shift is marked two hours after it ends the next day, and put right to 06:00", () => {
  let now = new Date(2027, 2, 1, 22, 0).getTime(); const d = new AttendDesk(() => {}, plans, () => now); d.shiftEnd = 6 * 60;
  const p = d.people[0]!; assert.ok(d.byHand(p.id, "device_broken"));
  assert.equal(d.markNoCheckOut(1440), 0, "midnight: still working"); assert.equal(d.markNoCheckOut(1440 + 479), 0); assert.equal(d.markNoCheckOut(1440 + 480), 1);       // 06:00 + 2 h = 08:00
  now = new Date(2027, 2, 2, 9, 0).getTime(); const rec = d.recs[0]!; assert.ok(d.fixCheckOut(rec.id)); assert.equal((rec.outAt! - rec.inAt) / 60_000, 480);
});

test("the same ID document is refused, however it is typed; another kind of document is not the same", () => {
  const d = new AttendDesk(() => {}, plans); d.startDraft(); Object.assign(d.draft!, { name: "Another name", idNumber: " 305-571 ", idDoc: "work" });
  assert.equal(d.register(), false); assert.equal(d.note, "ppl_at_id_twice"); assert.equal(d.people.length, 4);
  d.draft!.idDoc = "official"; assert.ok(d.register()); assert.equal(d.people.length, 5);
});
