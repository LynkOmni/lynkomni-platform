/** LynkQueue on the device (section 6, found by Johnny's tasks): night sections, one day's tickets, codes never reused, learning. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { QueueDesk } from "../src/queuedesk.js";
import type { QuPlan } from "../src/queuedesk.js";
import { index } from "../src/queue.js";

type Plans = ConstructorParameters<typeof QueueDesk>[1];
const plan = { price_usd: 0, places_included: 5, extra_place_cents: 1000, max_places: 10, tickets_per_place_month: 3000, sections_per_place: null, counters_per_place: 15, staff_accounts: 15, basic_phone: true, lynkchat_way: true, send_to: true, own_hardware: true, busy_forecast: true } as unknown as QuPlan;
const at = (d: number, h: number, m = 0): number => new Date(2027, 2, d, h, m).getTime();
function desk(start: number) { const clock = { t: start }, d = new QueueDesk(() => {}, { free: plan, plus: plan, pro: plan, max: plan } as unknown as Plans, () => clock.t); for (const t of d.tickets) t.state = "served"; return { d, clock }; }

test("a night section is open past midnight, stops before closing, and yesterday's ticket is gone when it opens again", () => {
  const { d, clock } = desk(at(1, 21)); d.setHours("SRV", "opens", 1200); d.setHours("SRV", "closes", 360); d.setHours("SRV", "lastBefore", 30);
  const a = d.issue("SRV", false, "reception")!; clock.t = at(2, 2); assert.equal(d.closedWhy("SRV"), ""); const b = d.issue("SRV", false, "reception")!; assert.ok(a && b);
  clock.t = at(2, 5, 31); assert.equal(d.closedWhy("SRV"), "after_last_ticket_time"); clock.t = at(2, 6); assert.equal(d.closedWhy("SRV"), "section_closed"); assert.equal(a.state, "waiting");
  clock.t = at(2, 20); const c = d.issue("SRV", false, "reception")!; assert.deepEqual([a.state, b.state, c.state], ["not_served_today", "not_served_today", "waiting"]); assert.equal(d.placeOf(c), 1);
});

test("missed at 23:55 can be put back at 00:05 and not at 00:11", () => {
  const { d, clock } = desk(at(1, 23, 50)); d.issue("SRV", false, "reception"); const c = d.counters[0]!.id, tk = d.callNext(c)!; d.callAgain(c); d.callAgain(c); clock.t = at(1, 23, 55); d.finish(c, "missed");
  clock.t = at(2, 0, 11); assert.equal(d.canPutBack(tk), false); clock.t = at(2, 0, 5); assert.ok(d.canPutBack(tk)); d.putBack(tk.id); assert.equal(tk.state, "waiting");
});

test("a section code used again goes on from its last block, and the usual time really learns", () => {
  const { d, clock } = desk(at(1, 9)); const last = d.devices.find((x) => x.standby)!.standby!.last;      // the spare tablet holds the block after this one
  d.removeSection("CLT"); d.draft = { code: "CLT", name: "Clothes" }; d.addSection();
  assert.equal(index(d.issue("CLT", false, "reception")!.code), index(last) + 1);
  const c = d.counters[0]!.id, seen: number[] = []; for (let i = 0; i < 20; i++) { d.issue("SRV", false, "reception"); d.callNext(c); clock.t += 8 * 60_000; d.finish(c, "served"); seen.push(d.sec("SRV")!.avg); }
  // 8 minutes each time from a usual 4: 4.00, 4.40, 4.76 ... each step closes a tenth of what is left; after 20 it is 8 - 4 x 0.9^20 = 7.5, shown as 8
  assert.equal(seen[0], 4); assert.equal(seen[1], 5); assert.equal(seen[19], 8);
});
