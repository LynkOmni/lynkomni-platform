/** The links between the location products and their neighbours (section 7B; ts/src/movelinks.ts). Every figure is worked by hand;
 *  on the equator 0.01 degree is 1 113.195 m. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mlAir, mlCrash, mlDecide, mlGuardAlarms, mlJobs, mlLegs, mlMileage, mlOverdue, mlProtect, mlSea, mlWatch } from "../src/movelinks.js";
import { LiveAir } from "../src/airlive.js";
import { LiveCRM } from "../src/crmlive.js";
import { LiveDispatch } from "../src/dispatchlive.js";
import { ExpList, LiveExpenses } from "../src/explive.js";
import { LiveGuard } from "../src/guardlive.js";
import { LiveMotion } from "../src/motionlive.js";
import { LiveSea } from "../src/sealive.js";
import { LiveSentry } from "../src/sentrylive.js";
import { LiveTrace } from "../src/tracelive.js";
import type { MoTrip } from "../src/motionlive.js";
import type { LocKept } from "../src/location.js";

const T = Date.UTC(2026, 10, 9, 6) / 1000, H = 3_600, DAY = 86_400;
const PEOPLE = [{ id: "omar", role: "owner" }, { id: "johnny", role: "manager" }, { id: "dee", role: "driver" }, { id: "op1", role: "operator" }, { id: "fin", role: "accountant" }, { id: "sky", role: "skipper" }, { id: "pia", role: "pilot" }, { id: "ops", role: "ops" }];
let now = T, seq = 0;
const clock = (): number => now;
const at = (t: number, lon: number): LocKept => ({ device: "p", seq: ++seq, t: T + t, lat: 0, lon, acc_m: 5, state: "ok" });
const trip = (id: string, unit: string, start: number, end: number, metres: number, purpose: MoTrip["purpose"] = "business", driver = "dee"): MoTrip => ({ id, unit, driver, purpose, claimed: null, differs_m: 0, start: T + start, end: T + end, distance_m: metres, duration_s: end - start, stopped_s: 0, stops: 0, idle_s: 0, gaps: 0, top_mms: 0, open: false });
const van = (m: LiveMotion, name = "Van 7"): string => m.addUnit({ name, kind: "vehicle", by: "johnny" }).id!;

test("motion-acc: a driver's own business trips become one draft claim, a line a day, and nothing is lost when a rate is missing", () => {
  now = T + 3 * DAY;
  const m = new LiveMotion(PEOPLE, clock), v = van(m), people = new ExpList();
  people.list = [{ id: "johnny", name: "Johnny", manager: null, cc: "", payroll: true }, { id: "dee", name: "Dee", manager: "johnny", cc: "", payroll: true }];
  m.trips = [trip("t1", v, 0, H, 10_500), trip("t2", v, 2 * H, 3 * H, 4_250), trip("t3", v, DAY, DAY + H, 7_001), trip("t4", v, DAY + 2 * H, DAY + 3 * H, 9_000, "private"), trip("t5", v, DAY + 4 * H, DAY + 5 * H, 9_000, null)];
  const e = new LiveExpenses(people, () => "2026-11-12"), ask = { driver: "dee", from: T, to: T + 2 * DAY, vehicle: "car" as const, title: "Deliveries", by: "dee" };
  assert.equal(mlMileage(m, e, { ...ask, by: "johnny" }).why, "not_allowed");
  assert.equal(mlMileage(m, e, ask).why, "no_rate");
  assert.ok(m.trips.every((t) => !t.claimed) && !e.claims.length, "nothing marked, no empty claim");
  e.policies.push({ id: "P1", by: "fin", from: "2026-01-01", currency: "EUR", receiptOver: 2500, limits: {}, mileage: { car: 30 }, perDiem: {}, travelDayBp: 7500, mealBp: { breakfast: 0, lunch: 0, dinner: 0 }, financeOver: 100_000, lateDays: 60 });
  const r = mlMileage(m, e, ask);
  // 9 November: 14 750 m x 30 / 1 000 = 442.5, half away from zero 443. 10 November: 7 001 x 30 / 1 000 = 210.03, so 210. 443 + 210 = 653.
  assert.deepEqual([r.ok, r.metres, r.amount], [true, 21_751, 653]);
  assert.deepEqual(e.claim(r.id!)!.lines.map((l) => [l.day, l.metres, l.amount]), [["2026-11-09", 14_750, 443], ["2026-11-10", 7_001, 210]]);
  assert.equal(e.claim(r.id!)!.state, "draft");
  assert.deepEqual(m.trips.map((t) => t.claimed), [r.id, r.id, r.id, null, null]);
  assert.equal(mlMileage(m, e, ask).why, "nothing_to_claim", "each trip once");
});

test("guard-crm: each visit goes on the customer's timeline once, the failed one too, and never where it was", () => {
  now = T;
  const d = new LiveDispatch(PEOPLE, clock), crm = new LiveCRM(PEOPLE, () => "2026-11-09"), acc = crm.addAccount({ name: "Contoso", country: "RW" }, "johnny").id!;
  const j = d.add({ ref: "SO-1", place: [0, 123_456], by: "johnny" }).id!;
  d.add({ ref: "SO-2", place: [0, 1], by: "johnny" });
  const go = (state: "on_the_way" | "arrived" | "failed" | "done", t: number): void => { now = T + t; assert.ok(d.mark({ job: j, driver: "dee", state, ...(state === "failed" ? { reason: "nobody_there" as const } : {}) }).ok, state); };
  const start = (): void => { d.offer(j, "dee", "johnny"); d.answer(j, "dee", true); };
  start(); go("on_the_way", 60); go("arrived", 120); go("failed", 180);
  now += 1; d.change(j, "waiting", "johnny", "Try again");
  start(); go("on_the_way", 600); go("arrived", 660);
  const who = (ref: string): string | null => (ref === "SO-1" ? acc : null);
  assert.equal(mlJobs(d, crm, who), 1);
  go("done", 720);
  assert.deepEqual([mlJobs(d, crm, who), mlJobs(d, crm, who)], [1, 0]);
  assert.deepEqual(crm.timeline(acc).map((e) => [e.kind, e.who]).slice(0, 2), [["job_done", "dee"], ["job_failed", "dee"]]);
  assert.ok(!JSON.stringify(crm.log).includes("123456"));
});

test("motion-trace: a leg leaves with the first trip and arrives only inside the place it goes to", () => {
  now = T;
  const l = new LiveTrace(PEOPLE, clock), m = new LiveMotion(PEOPLE, clock), v = van(m);
  const leg = (from: string, to: string, a: number, b: number) => ({ mode: "road" as const, carrier: "Own", from, to, leave: T + a * H, arrive: T + b * H, cost: 0, currency: "USD" });
  const id = l.send({ ref: "V-1", weights: [5_000], legs: [leg("depot", "clinic", 1, 3)], by: "johnny" }).id!;
  const carry = [{ shipment: id, leg: 0, unit: v, from: T + H / 2, dest: { shape: "circle" as const, lat: 0, lon: 50_000, radius_m: 200 }, by: "johnny" }];
  now = T + 5 * H;
  m.trips = [trip("t0", v, 0, 600, 1_000), trip("t1", v, H + 300, 2 * H, 3_000), trip("t2", v, 2 * H + 600, 3 * H, 3_000)];
  // It stops for fuel at 2 h, passes one stray point inside at 2 h 20, and is really there from 2 h 50.
  const seen = [at(H + 300, 0), at(2 * H, 25_000), at(2 * H + 1_200, 50_000), at(2 * H + 1_260, 40_000), at(2 * H + 3_000, 50_001), at(2 * H + 3_060, 50_002)];
  assert.deepEqual(mlLegs(m, l, carry, () => seen.slice(0, 4)), [{ shipment: id, leg: 0, what: "left", t: T + H + 300 }], "the trip before loading does not count, a fuel stop is no arrival");
  assert.deepEqual(mlLegs(m, l, carry, () => seen), [{ shipment: id, leg: 0, what: "came", t: T + 2 * H + 3_000 }]);
  assert.deepEqual(mlLegs(m, l, carry, () => seen), []);
  assert.equal(l.receiverView(id)!.arrival.arrive, T + 2 * H + 3_000);
});

test("motion-guard: the kind comes from LynkMotion, and the watch follows who has the unit but never quiets an alarm", () => {
  now = T;
  const m = new LiveMotion(PEOPLE, clock), g = new LiveGuard(PEOPLE, clock), v = van(m), on = [{ unit: v, by: "johnny" }];
  assert.equal(mlProtect(m, g, { unit: "nobody", by: "omar" }).why, "no_unit");
  assert.ok(mlProtect(m, g, { unit: v, by: "omar" }).ok);
  assert.equal(g.item(v)!.kind, "vehicle");
  assert.deepEqual(mlWatch(m, g, on, () => null), [], "with no known place there is nothing to watch from");
  assert.deepEqual(mlWatch(m, g, on, () => [0, 1]), [{ unit: v, watched: true }]);
  assert.deepEqual(mlWatch(m, g, on, () => [0, 1]), []);
  now += 60; assert.ok(m.give(v, "dee", "johnny").ok);
  assert.deepEqual(mlWatch(m, g, on, () => [0, 1]), [{ unit: v, watched: false }]);
  now += 60; assert.ok(m.takeBack(v, "johnny").ok); mlWatch(m, g, on, () => [0, 1]);
  assert.equal(g.watch(v, [at(180, 5_000), at(240, 9_000)]).length, 1);
  now += 180; assert.ok(m.give(v, "dee", "johnny").ok);
  assert.deepEqual(mlWatch(m, g, on, () => [0, 1]), [], "an open alarm waits for a person");
  assert.ok(g.item(v)!.armed);
});

test("motion-sentry: only a shared plan, only when nobody checked in; a crash answered with yes raises nothing", () => {
  now = T + H;
  const told: string[] = [], s = new LiveSentry(PEOPLE, clock, (to) => told.push(to)), p = { id: "p1", person: "dee", due: T, shared: true, checked_in: null };
  mlOverdue(s, [{ ...p, id: "own", shared: false }, { ...p, id: "in", checked_in: T - 5 }, { ...p, id: "later", due: T + 2 * H }]);
  mlCrash(s, { id: "c0", about: "van", t: T, answered_ok: true });
  assert.equal(s.incidents.length, 0);
  mlOverdue(s, [p]); mlOverdue(s, [p]);
  assert.deepEqual(s.incidents.map((i) => [i.about, i.level, i.alarms.length]), [["dee", "urgent", 1]]);
  mlCrash(s, { id: "c1", about: "van", t: now, answered_ok: false });
  assert.deepEqual([s.incidents[1]!.kind, told], ["crash", ["omar", "omar"]]);
});

test("motion-sea-sentry and motion-air-sentry: overboard tells everyone, a dragging anchor and a late flight are each one incident", () => {
  now = T;
  const told: string[] = [], s = new LiveSentry(PEOPLE, clock, (to) => told.push(to)), sea = new LiveSea(PEOPLE, clock), v = sea.addVessel({ name: "Star", usual_mms: 5_000, by: "omar" }).id!;
  s.chain = ["op1", "johnny"];
  const w = sea.startWatch({ vessel: v, kind: "anchor", place: [0, 500_000], radius_m: 50, by: "sky" }).id!;
  now = T + 120; sea.readWatch(w, [at(60, 501_000), at(120, 501_000)]);                 // 111 m out, twice
  assert.equal(mlSea(sea, s).length, 1);
  assert.deepEqual([s.incidents.length, s.incidents[0]!.alarms[0]!.alarm, told], [1, "zone_breach", ["op1"]]);
  sea.overboard(v, []); mlSea(sea, s); mlSea(sea, s);
  assert.deepEqual([s.incidents.length, s.incidents[0]!.kind, s.incidents[0]!.alarms.length, told], [1, "sos", 2, ["op1", "op1", "johnny"]]);

  const a = new LiveAir(PEOPLE, clock), c = a.addCraft({ name: "One", kind: "aircraft", engines: [0], by: "omar" }).id!, f = a.plan({ craft: c, ref: "F1", pilot: "pia", from: "N", to: "S", leave: now, deadline: now + H, endurance_s: 4 * H, souls: 2, by: "ops" }).id!;
  assert.ok(a.start(f, now, "pia").ok);
  now += H - 1; assert.deepEqual(mlAir(a, s, a.overdue()), []);
  now += 3 * H; mlAir(a, s, a.overdue()); mlAir(a, s, a.overdue());
  const late = s.incidents.filter((i) => i.about === c);
  assert.deepEqual([late.length, late[0]!.level, late[0]!.alarms.map((x) => x.level)], [1, "urgent", ["warning", "urgent", "urgent"]]);
});

test("guard-sentry and sentry-guard: one alarm, one incident, and the owner's decision goes back by LynkGuard's own rules", () => {
  now = T;
  const g = new LiveGuard(PEOPLE, clock), s = new LiveSentry(PEOPLE, clock), heard: string[] = [];
  g.onAlarm = (a) => { heard.push(a.alarm); };
  mlGuardAlarms(g, s);
  g.protect({ unit: "bike", kind: "vehicle", by: "omar", certified_stop: true }); g.arm("bike", [0, 0], "omar");
  now = T + 200; g.watch("bike", [at(60, 5_000), at(120, 9_000)], [{ alarm: "tamper", t: T + 90 }]);
  assert.deepEqual([heard, s.incidents.length, s.incidents[0]!.alarms.length], [["tamper", "moved_without_owner"], 1, 2]);
  const id = s.incidents[0]!.id, live = { online: true, speed_mms: 0, speed_t: now }, stop = { what: "stop" as const, pin_ok: true, reason: "Stolen", live };
  assert.equal(mlDecide(s, g, id, "op1", { what: "theft", on: true }, "Theft mode is on").why, "not_allowed", "the control room does not decide for the owner");
  assert.ok(mlDecide(s, g, id, "omar", { what: "theft", on: true }, "Theft mode is on").ok);
  assert.ok(g.item("bike")!.theft);
  assert.ok(mlDecide(s, g, id, "omar", { what: "link", hours: 24, to: "Police", secret: "k".repeat(32) }, "Recovery link made").ok);
  assert.deepEqual(mlDecide(s, g, id, "omar", { ...stop, live: { ...live, online: false } }, "Stop asked").problems, ["offline"]);
  assert.equal(mlDecide(s, g, id, "johnny", stop, "Stop asked").why, "not_allowed");
  assert.ok(mlDecide(s, g, id, "omar", stop, "Stop asked").ok);
  assert.equal(g.stops[0]!.state, "asked", "a second person still has to agree");
  assert.deepEqual(s.incidents[0]!.steps.filter((x) => x.what === "note").map((x) => x.text), ["Theft mode is on", "Recovery link made", "Stop asked"]);
  assert.ok(!JSON.stringify(s.incidents).includes("kkkk"), "the link's secret is never in the record");
  s.close(id, "omar", "found", "Back home");
  assert.equal(mlDecide(s, g, id, "omar", stop, "Stop asked").why, "closed");
});
