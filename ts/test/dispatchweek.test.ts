import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveDispatch } from "../src/dispatchlive.js";
import { LiveDispatchDay } from "../src/dispatchmore.js";
import { LiveDispatchWeek } from "../src/dispatchweek.js";
import type { LocPlace } from "../src/location.js";
import { dwkType } from "../src/paperkind.js";

const T = Date.parse("2026-11-02T06:00:00Z") / 1000, D = 86_400, P: LocPlace = [1_000_000, 2_000_000];   // a Monday
const make = () => { const c = { t: T }, d = new LiveDispatch([{ id: "eva", role: "manager" }, { id: "dan", role: "driver" }, { id: "ada", role: "driver" }], () => c.t), w = new LiveDispatchWeek(new LiveDispatchDay(d)); return { c, d, w }; };
const row = (ref: string, from: number | null = 540, to: number | null = 660) => ({ ref, place: P, from, to, load: 2 });
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]);

test("a weekly plan makes its jobs once a day, on its own days, and its driver still answers", () => {
  const { c, d, w } = make(), base = { name: "Milk round", days: [1, 4, 1], driver: "dan", list: null, rows: [row("Shop A"), row("Shop B", null, null)] };
  assert.equal(w.addPlan("dan", base).why, "not_allowed"); assert.equal(w.addPlan("eva", { ...base, days: [8] }).why, "days"); assert.equal(w.addPlan("eva", { ...base, driver: "eva" }).why, "no_person"); assert.equal(w.addPlan("eva", { ...base, rows: [row("A", 600, 500)] }).why, "window"); assert.equal(w.addPlan("eva", { ...base, rows: [row("A"), row(" a ")] }).why, "already_there");
  const p = w.addPlan("eva", base).id!; assert.deepEqual(w.plans[0]!.days, [1, 4]); assert.equal(w.due().length, 1); const m = w.make("eva", p); assert.equal(m.jobs!.length, 2); assert.equal(w.make("eva", p).why, "made"); assert.equal(w.due().length, 0);
  const j = d.job(m.jobs![0]!)!; assert.deepEqual([j.ref, j.from, j.to, j.driver, j.state], ["Shop A · 2026-11-02", T + 3 * 3600, T + 5 * 3600, "dan", "offered"]); c.t = T + D; assert.equal(w.make("eva", p).why, "other_day"); c.t = T + 3 * D; assert.equal(w.make("eva", p).jobs!.length, 2); assert.equal(d.jobs.length, 4);
});
test("a task that must be done stays named until it is ticked, by the job's own driver and not while driving", () => {
  const { d, w } = make(); assert.equal(w.addList("eva", "Cold goods", [{ text: " ", must: true }]).why, "no_items"); assert.equal(w.addList("eva", "Cold goods", [{ text: "Call 0712 345 678", must: true }]).why, "contact"); const l = w.addList("eva", "Cold goods", [{ text: "Read the temperature", must: true }, { text: "Take back empty boxes", must: false }]).id!;
  const j = d.add({ ref: "A", place: P, proof: "code", by: "eva" }).id!; assert.ok(w.give("eva", j, l).ok); d.offer(j, "dan", "eva"); d.answer(j, "dan", true); assert.equal(w.tick("ada", j, 0).why, "not_yours"); d.mark({ job: j, driver: "dan", state: "on_the_way" }); assert.equal(w.tick("dan", j, 0).why, "driving"); d.mark({ job: j, driver: "dan", state: "arrived" });
  assert.deepEqual(w.open(j), ["Read the temperature"]); assert.ok(w.tick("dan", j, 0).ok); assert.deepEqual(w.open(j), []); assert.equal(w.give("eva", j, l).why, "started"); w.addPlan("eva", { name: "R", days: [1], driver: null, list: l, rows: [row("X")] }); assert.equal(w.dropList("eva", l).why, "in_use");
});
test("papers from the driver: by their bytes, once, seen by the office and the driver only, gone after a year", () => {
  const { c, d, w } = make(), j = d.add({ ref: "A", place: P, proof: "code", by: "eva" }).id!; d.offer(j, "dan", "eva"); assert.equal(w.send("dan", j, { kind: "receipt", name: "a.jpg", data: JPG, sha: "1" }).why, "state"); d.answer(j, "dan", true);
  assert.deepEqual([dwkType(JPG), dwkType(new Uint8Array([0x4d, 0x5a, 1])), dwkType(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]))], ["image/jpeg", null, "application/pdf"]); assert.equal(w.send("dan", j, { kind: "receipt", name: "a.jpg", data: new Uint8Array([0x4d, 0x5a]), sha: "1" }).why, "type");
  assert.ok(w.send("dan", j, { kind: "delivery_note", name: "a.jpg", data: JPG, sha: "1" }).ok); assert.equal(w.send("dan", j, { kind: "damage", name: "b.jpg", data: JPG, sha: "1" }).why, "already_there"); assert.equal(w.send("ada", j, { kind: "damage", name: "b.jpg", data: JPG, sha: "2" }).why, "not_yours"); assert.deepEqual([w.read("eva", j).length, w.read("dan", j).length, w.read("ada", j).length], [1, 1, 0]);
  d.mark({ job: j, driver: "dan", state: "on_the_way" }); d.mark({ job: j, driver: "dan", state: "failed", reason: "refused" }); c.t = T + 300 * D; assert.equal(w.tidy(), 0); c.t = T + 366 * D; assert.equal(w.tidy(), 1);
});
