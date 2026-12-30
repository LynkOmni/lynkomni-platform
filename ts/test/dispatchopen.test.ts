/** Jobs a driver takes themself, stops out of order, and the garage book (catalog/motion.v1.json open and book). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveDispatch } from "../src/dispatchlive.js";
import type { DsDriver } from "../src/dispatchlive.js";
import { LiveDispatchDay } from "../src/dispatchmore.js";
import { LiveOpenJobs } from "../src/dispatchopen.js";
import { LiveFleetMore } from "../src/fleetmore.js";
import { LiveGarageBook } from "../src/garagebook.js";
import { LiveMotion } from "../src/motionlive.js";

const T0 = Date.parse("2026-12-01T08:00:00Z") / 1000, PEOPLE = [{ id: "o", role: "owner" }, { id: "x", role: "dispatcher" }, { id: "d1", role: "driver" }, { id: "d2", role: "driver" }];
const drv = (id: string, o: Partial<DsDriver> = {}): DsDriver => ({ id, on_duty: true, place: [0, 0], room: 100, skills: [], ...o });
test("a driver takes an open job: the first has it, only online, only what fits, three at most", () => {
  const c = { t: T0 }, D = new LiveDispatch(PEOPLE, () => c.t), X = new LiveDispatchDay(D), O = new LiveOpenJobs(D, X), add = (ref: string, km: number, more = {}): string => D.add({ ref, place: [0, km * 10_000], by: "x", ...more }).id!;
  const far = add("a", 5), near = add("b", 1), cold = add("c", 2, { skills: ["cold"] }), big = add("d", 3, { load: 200 }), extra = add("e", 4); assert.equal(O.share("d1", far, true).why, "not_allowed"); for (const j of [far, near, cold, big]) assert.ok(O.share("x", j, true).ok);
  assert.deepEqual(O.list(drv("d1")).map((x) => x.job), [near, far]); assert.deepEqual(O.list(drv("d1", { on_duty: false })), []); assert.equal(O.take(near, drv("d1"), false).why, "online"); assert.equal(O.take(big, drv("d1"), true).why, "does_not_fit"); assert.ok(O.take(near, drv("d1"), true).ok); assert.equal(D.job(near)!.driver, "d1"); assert.equal(D.job(near)!.state, "accepted"); assert.equal(O.take(near, drv("d2"), true).why, "gone");
  O.share("x", far, false); assert.deepEqual(O.list(drv("d2")), []); for (const j of [far, extra]) { O.share("x", j, true); assert.ok(O.take(j, drv("d1"), true).ok); } O.share("x", cold, true); assert.equal(O.take(cold, drv("d1", { skills: ["cold"] }), true).why, "too_many"); assert.ok(O.take(cold, drv("d2", { skills: ["cold"] }), true).ok);
  D.change(cold, "waiting", "x", "sick"); assert.equal(O.isOpen(cold), false);
});
test("a stop before an earlier one is told with what is still to do", () => {
  const c = { t: T0 }, D = new LiveDispatch(PEOPLE, () => c.t), X = new LiveDispatchDay(D), O = new LiveOpenJobs(D, X), js = [1, 2, 3].map((n) => D.add({ ref: `r${n}`, place: [0, n], by: "x" }).id!); for (const j of js) { D.offer(j, "d1", "x"); D.answer(j, "d1", true); }
  X.agree("x", "d1", { stops: js.map((job, i) => ({ job, arrive: T0 + i * 600, start: 0, leave: 0, late_s: 0, metres: 0 })), metres: 0, late_s: 0, ends: 0, left_out: [], tolls: [], estimate: true }); assert.equal(O.ahead("x", "d1"), null);
  const go = (j: string): void => { c.t += 60; D.mark({ job: j, driver: "d1", state: "on_the_way" }); c.t += 60; D.mark({ job: j, driver: "d1", state: "arrived" }); }; go(js[1]!); assert.deepEqual(O.ahead("x", "d1"), { job: js[1], still: [js[0]] }); assert.equal(O.ahead("d2", "d1"), null); go(js[0]!); assert.equal(O.ahead("x", "d1"), null);
});
test("parts, ready work, a service put off and a receipt", () => {
  const c = { t: T0 }, M = new LiveMotion(PEOPLE as never, () => c.t), E = new LiveFleetMore(M), B = new LiveGarageBook(E, () => new Date(c.t * 1000).toISOString().slice(0, 10)), v = M.addUnit({ name: "Van", kind: "vehicle", tank: 60_000, reading_m: 0, by: "o" }).id!, w = E.addWork("o", { unit: v, what: "Service", garage: "", currency: "EUR" }).id!;
  assert.equal(B.setPart("d1", { name: "Filter", number: "7", price: 900, currency: "EUR", left: 3 }).why, "not_allowed"); const p = B.setPart("o", { name: "Filter", number: "7", price: 900, currency: "EUR", left: 3 }).id!; assert.equal(B.usePart("o", w, p, 4).why, "too_few"); assert.ok(B.usePart("o", w, p, 2).ok); assert.equal(B.parts[0]!.left, 1); assert.equal(E.work[0]!.lines[0]!.amount, 1800); assert.equal(B.setPart("o", { name: "filter", number: "8", price: 950, currency: "USD", left: 5 }).id, p); assert.equal(B.usePart("o", w, p, 1).why, "currency"); assert.equal(B.parts[0]!.left, 5);
  const k = B.saveTask("o", "Yearly", w).id!, w2 = E.addWork("o", { unit: v, what: "Next", garage: "", currency: "EUR" }).id!; assert.ok(B.useTask("o", w2, k).ok); E.work[1]!.lines[0]!.amount = 1; assert.equal(B.tasks[0]!.lines[0]!.amount, 1800); assert.equal(B.addGarage("o", "City").ok, true); assert.equal(B.addGarage("o", " city ").why, "name_taken");
  const s = M.addPlan({ unit: v, name: "Oil", days: 20, by: "o" }).id!; assert.equal(B.putOff("o", s, 5, "busy").why, "state"); c.t += 15 * 86_400; assert.equal(B.putOff("o", s, 31, "busy").why, "day"); assert.equal(B.putOff("o", s, 5, " ").why, "reason_missing"); assert.ok(B.putOff("o", s, 5, "busy").ok); assert.equal(B.off(s)!.until, "2026-12-21"); assert.equal(M.due(v)[0]!.state, "soon"); c.t += 5 * 86_400; assert.equal(B.off(s), null); B.putOff("o", s, 5, "busy"); M.serviced(s, "o"); assert.equal(B.off(s), null);
  const f = M.addFill({ unit: v, amount: 40_000, cost: 6000, currency: "EUR", full: true, by: "d1" }).id!, png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]); assert.equal(B.receipt("d2", f, { name: "r.png", data: png }).why, "not_allowed"); assert.equal(B.receipt("d1", f, { name: "r.png", data: new TextEncoder().encode("MZ program") }).why, "type"); assert.ok(B.receipt("d1", f, { name: "r.png", data: png }).ok); assert.equal(B.receiptOf("d2", f), null); assert.ok(B.receiptOf("o", f)); c.t += 366 * 86_400; assert.equal(B.tidy(), 1);
});
