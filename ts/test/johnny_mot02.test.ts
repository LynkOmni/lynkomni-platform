/** Johnny's LynkMotion task MOT-02 (section 7B): "Dispatch a delivery morning". For the invented sample company Contoso Deliveries,
 *  on LynkMotion alone: the right driver is suggested with the reasons, offers come back, marks made offline count at their own time,
 *  a cancelled job that was delivered anyway goes to a person, and a route of stops keeps its windows, load and hours.
 *
 *  TST-001: figures are worked by hand. Along the equator 0.01 degree is 1 113.1949 m; by road (three tenths more) 1 447.15 m, shown as
 *  1 447 m; at 8.3 m a second that is 174.3 s, counted as 175 s. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveDispatch, dsRoute, dsWay } from "../src/dispatchlive.js";
import type { DsDriver } from "../src/dispatchlive.js";
import type { LocPlace } from "../src/location.js";

const T = Date.UTC(2026, 10, 3, 8) / 1000;
const PEOPLE = [{ id: "johnny", role: "manager" }, { id: "dee", role: "driver" }, { id: "sam", role: "driver" }, { id: "ada", role: "driver" }, { id: "lee", role: "staff" }];
const east = (hundredths: number): LocPlace => [0, hundredths * 10_000];
function world(): { d: LiveDispatch; at: (t: number) => void } { let t = T; return { d: new LiveDispatch(PEOPLE, () => t), at: (x) => { t = x; } }; }
const crew = (over: Partial<Record<string, Partial<DsDriver>>> = {}): DsDriver[] => ["dee", "sam", "ada"].map((id, i) => ({ id, on_duty: true, place: east(i + 1), room: 100, skills: [], ...over[id] }));

test("MOT-02: who could take it, and why the others cannot", () => {
  const { d } = world();
  assert.equal(d.add({ ref: "SO-1", place: east(0), by: "lee" }).why, "not_allowed");
  const j = d.add({ ref: "SO-1", place: east(0), load: 40, skills: ["cold"], by: "johnny" }).id!;
  assert.equal(d.add({ ref: "SO-1", place: east(0), by: "johnny" }).why, "already_there");
  const s = d.suggest(j, crew({ dee: { skills: ["cold"], room: 30 }, sam: { skills: ["cold"] }, ada: {} }));
  assert.deepEqual(s, { can: [{ driver: "sam", metres: 2_894, open: 0 }], cannot: [{ driver: "dee", why: "room" }, { driver: "ada", why: "skill" }] });   // 2 x 1 447.15 = 2 894.3
});

test("MOT-02: an offer nobody answers comes back, and a no is never held against anyone", () => {
  const { d, at } = world();
  const j = d.add({ ref: "SO-2", place: east(0), by: "johnny" }).id!;
  assert.ok(d.offer(j, "dee", "johnny").ok);
  at(T + 119); assert.deepEqual(d.tick(), []);
  at(T + 120); assert.equal(d.answer(j, "dee", true).why, "offer_gone");
  assert.equal(d.job(j)!.state, "waiting");
  assert.deepEqual(d.suggest(j, crew()).can.map((c) => c.driver), ["sam", "ada"]);
  d.offer(j, "sam", "johnny"); assert.ok(d.answer(j, "sam", false).ok);
  const next = d.add({ ref: "SO-3", place: east(0), by: "johnny" }).id!;
  assert.deepEqual(d.suggest(next, crew()).can.map((c) => c.driver), ["dee", "sam", "ada"], "only the distance counts for the next job");
});

test("MOT-02: marks made offline count at their own time, need proof, and never overwrite a decision", () => {
  const { d, at } = world();
  const j = d.add({ ref: "SO-4", place: east(0), proof: "code", by: "johnny" }).id!;
  d.offer(j, "dee", "johnny"); d.answer(j, "dee", true);
  at(T + 7_200);                                                                             // back in the network two hours later
  assert.equal(d.mark({ job: j, driver: "dee", state: "done", t: T + 900 }).why, "out_of_order");
  assert.ok(d.mark({ job: j, driver: "dee", state: "on_the_way", t: T + 300 }).ok);
  assert.ok(d.mark({ job: j, driver: "dee", state: "arrived", t: T + 900 }).ok);
  assert.ok(d.mark({ job: j, driver: "dee", state: "arrived", t: T + 900 }).ok, "the same mark twice changes nothing");
  assert.equal(d.mark({ job: j, driver: "dee", state: "done", t: T + 960, proof: { kind: "photo", ok: true } }).why, "proof_missing");
  assert.equal(d.mark({ job: j, driver: "sam", state: "done", t: T + 960 }).why, "not_yours");
  assert.ok(d.mark({ job: j, driver: "dee", state: "done", t: T + 960, proof: { kind: "code", ok: true } }).ok);
  assert.deepEqual(d.statusFor("SO-4"), { ref: "SO-4", state: "done", since: T + 960 });
  assert.equal(d.change(j, "cancelled", "johnny", "Too late").why, "out_of_order");

  const k = d.add({ ref: "SO-5", place: east(0), by: "johnny" }).id!;
  d.offer(k, "sam", "johnny"); d.answer(k, "sam", true);
  d.mark({ job: k, driver: "sam", state: "on_the_way" });
  assert.equal(d.change(k, "cancelled", "johnny", " ").why, "reason_missing");
  assert.ok(d.change(k, "cancelled", "johnny", "Customer rang").ok);
  at(T + 7_300);
  assert.equal(d.mark({ job: k, driver: "sam", state: "arrived", t: T + 7_250 }).why, "clash");
  assert.equal(d.job(k)!.state, "cancelled");
  assert.equal(d.settle(k, "driver", "sam", "I was there").why, "not_allowed");
  assert.ok(d.settle(k, "driver", "johnny", "Sam was at the door already").ok);
  assert.equal(d.job(k)!.state, "arrived");
  assert.equal(d.mark({ job: k, driver: "sam", state: "failed" }).why, "reason_missing");
  assert.ok(d.mark({ job: k, driver: "sam", state: "failed", reason: "nobody_there" }).ok);
  assert.ok(d.change(k, "waiting", "johnny", "Try tomorrow").ok);
});

const stop = (id: string, h: number, more: object = {}) => ({ id, place: east(h), from: null, to: null, stay_s: 0, load: 1, ...more });
const ask = (stops: ReturnType<typeof stop>[], more: object = {}) => ({ start: east(0), leave: T, speed: "vehicle" as const, room: 100, hours_s: 86_400, stops, ...more });

test("MOT-02: a route in the shortest order, worked by hand", () => {
  assert.equal(dsWay(east(0), east(1)), 1_447);
  // Given 3, 1, 4, 2 along one road: the best way is straight out, 1, 2, 3, 4: four legs of 1 447 m = 5 788 m and 4 x 175 = 700 s.
  const p = dsRoute(ask([stop("c", 3), stop("a", 1), stop("d", 4), stop("b", 2)]));
  assert.deepEqual([p.stops.map((s) => s.job), p.metres, p.ends - T, p.late_s, p.estimate], [["a", "b", "c", "d"], 5_788, 700, 0, true]);
});

test("MOT-02: a promise to a customer comes before a shorter way", () => {
  // d at 4 must be reached by 720 s. Straight there is 4 x 1 447.15 = 5 789 m (5 788.6), 697.5 so 698 s: on time. Stopping 60 s at a first would
  // arrive at 175 + 60 + 524 = 759 s, 39 s late. So d comes first although it is longer.
  const p = dsRoute(ask([stop("a", 1, { stay_s: 60 }), stop("d", 4, { to: T + 720 })]));
  assert.deepEqual([p.stops.map((s) => s.job), p.stops[0]!.arrive - T, p.late_s], [["d", "a"], 698, 0]);
  // Too early means waiting: a opens at 1 000 s, so work starts then and not at 175 s.
  const w = dsRoute(ask([stop("a", 1, { from: T + 1_000, stay_s: 60 })]));
  assert.deepEqual([w.stops[0]!.arrive - T, w.stops[0]!.start - T, w.ends - T], [175, 1_000, 1_060]);
});

test("MOT-02: load and hours are kept, and what does not fit is listed", () => {
  const p = dsRoute(ask([stop("a", 1, { load: 60 }), stop("b", 2, { load: 50 }), stop("c", 3, { load: 40 })]));
  assert.deepEqual([p.stops.map((s) => s.job), p.left_out], [["a", "c"], [{ job: "b", why: "load" }]]);
  // An hour and back to the depot: 1 out and back is 2 x 175 = 350 s. 40 needs 57 886 m each way, 6 975 s: it stays behind.
  const h = dsRoute(ask([stop("far", 40), stop("near", 1)], { hours_s: 3_600, back: east(0) }));
  assert.deepEqual([h.stops.map((s) => s.job), h.left_out, h.ends - T], [["near"], [{ job: "far", why: "hours" }], 350]);
});

test("MOT-02: never worse than the order given, for a hundred made-up mornings", () => {
  let seed = 7;
  const next = (n: number): number => { seed = (seed * 48_271) % 2_147_483_647; return seed % n; };
  for (let r = 0; r < 100; r++) {
    const stops = Array.from({ length: 3 + next(8) }, (_, i) => ({ id: `s${i}`, place: [next(60_000), next(60_000)] as LocPlace, from: null, to: next(3) ? null : T + next(6_000), stay_s: next(300), load: 1 }));
    let at: LocPlace = east(0), t = T, metres = 0, late = 0;
    for (const s of stops) { const w = dsWay(at, s.place); metres += w; t += Math.ceil((w * 1000) / 8_300); late += s.to === null ? 0 : Math.max(0, t - s.to); t += s.stay_s; at = s.place; }
    const p = dsRoute(ask(stops as unknown as ReturnType<typeof stop>[]));
    assert.equal(p.stops.length, stops.length);
    assert.ok(p.late_s < late || (p.late_s === late && p.metres <= metres), `morning ${r}`);
    assert.deepEqual(p, dsRoute(ask(stops as unknown as ReturnType<typeof stop>[])));
  }
});

test("MOT-02: a hundred stops are planned while a dispatcher waits", () => {
  const stops = Array.from({ length: 101 }, (_, i) => stop(`s${i}`, (i * 37) % 101 + 1));
  const from = performance.now(), p = dsRoute(ask(stops, { room: 1_000 }));
  // The 101st is beyond the register's hundred: 37 x 100 mod 101 + 1 = 65, so stop 65 is left out and the farthest is still 101.
  assert.deepEqual([p.stops.length, p.left_out], [100, [{ job: "s100", why: "too_many" }]]);
  const places = p.stops.map((s) => (Number(s.job.slice(1)) * 37) % 101 + 1);
  assert.deepEqual(places, [...places].sort((a, b) => a - b), "straight out along the road, never back and forth");
  assert.ok(performance.now() - from < 10_000);
});
