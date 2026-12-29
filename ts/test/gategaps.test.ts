/** LynkGate: vehicle kinds by camera and sensor, distance by the driver's own phone, and spaces, charging bays and finding a car.
 *  Every figure is worked by hand beside it; money is in cents. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gtSort } from "../src/gate.js";
import { LiveGate } from "../src/gatelive.js";
import type { GtAnswer, GtRes } from "../src/gatelive.js";
import { LiveRoadCharge, grStretches } from "../src/gateroadlive.js";
import { LiveGateSpots } from "../src/gatespotslive.js";
import type { LocKept } from "../src/location.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/gate.v1.json", import.meta.url).pathname, "utf8"));
const H = 3_600, D = 86_400, MON = Date.UTC(2026, 10, 9) / 1000, PEOPLE = [{ id: "olu", role: "owner" }, { id: "mia", role: "manager" }, { id: "cat", role: "cashier" }, { id: "gus", role: "guard" }, { id: "acc", role: "accountant" }];
const must = <T extends GtRes>(r: T): T & { id: string } => { assert.ok(r.ok, r.why); return r as T & { id: string }; };
const ans = (r: GtAnswer | GtRes): GtAnswer => { assert.ok("answer" in r, JSON.stringify(r)); return r as GtAnswer; };

test("the camera and the sensor give the same kind here and in the reference", () => { assert.equal(V.sorts.length, 70); for (const c of V.sorts) assert.deepEqual(gtSort(c.camera, c.sensor), c.out, JSON.stringify(c)); });

test("at a toll lane the kind sets the price, and a person decides when the readers do not agree", () => {
  const g = new LiveGate(PEOPLE, "k", () => MON + 12 * H), site = must(g.addSite({ name: "Bridge", kind: "toll", currency: "USD", toll: { classes: { car: 200, van: 300, truck_5: 1_500 }, trailer_bp: 15_000 } }, "olu")).id, lane = must(g.addLane({ site, name: "1", dir: "in", types: ["plate", "manual"] }, "olu")).id;
  const car = { axles: 2, height_mm: 800, length_mm: 4_400 };
  assert.equal(ans(g.arrive(lane, { plate: "AB 1", camera: { cls: "car", sure: 97 }, sensor: car })).price, 200);
  assert.equal(ans(g.arrive(lane, { plate: "AB 1", camera: { cls: "car", sure: 97 }, sensor: { axles: 3, height_mm: 800, length_mm: 4_400, trailer_axles: 1 } })).price, 300);          // 200 x 1.5
  assert.equal(ans(g.arrive(lane, { plate: "AB 1", camera: { cls: "truck_3", sure: 95 }, sensor: { axles: 5, height_mm: 1_600, length_mm: 16_500 } })).price, 1_500);                         // the sensor counts the axles
  const odd = ans(g.arrive(lane, { plate: "AB 1", camera: { cls: "truck_5", sure: 95 }, sensor: car })); assert.deepEqual([odd.answer, odd.why, odd.price, odd.due], ["check", "class_differs", 0, 0]);
  assert.equal((g.setKind(lane, "tank", false, "cat") as GtRes).why, "class_unknown"); assert.equal((g.setKind(lane, "van", false, "acc") as GtRes).why, "not_allowed");
  const now = ans(g.setKind(lane, "van", true, "cat")); assert.deepEqual([now.answer, now.price], ["pay", 450]); assert.deepEqual(g.sorted.map((s) => [s.from, s.to, s.by]), [[null, "van", "cat"]]);  // 300 x 1.5
  must(g.openDrawer(site, "cat", 0)); must(g.payHere(lane, "cash", "cat", 450)); assert.equal((g.setKind(lane, "car", false, "cat") as GtRes).why, "paid_already");
});

// ---- the road, driven north along one meridian: 0.01 degree is about 1 113 m on this sphere-like line
const fix = (seq: number, t: number, lat: number, lon = 30_000_000, state: LocKept["state"] = "ok"): LocKept => ({ device: "d", seq, t, lat, lon, acc_m: 5, state });
const ROAD = [{ id: "A", points: [[0, 30_000_000], [100_000, 30_000_000]] as const, width_m: 60, metres: 11_132 }, { id: "B", points: [[100_000, 30_000_000], [200_000, 30_000_000]] as const, width_m: 60, metres: 11_132 }];
const drive = (from: number, to: number, t: number, step = 4_000, lon = 30_000_000): LocKept[] => { const out: LocKept[] = []; for (let lat = from, i = 0; lat <= to; lat += step, i++) out.push(fix(i, t + i * 15, lat, lon)); return out; };

test("the phone counts a stretch only when it was driven whole, and never sends where it was", () => {
  assert.deepEqual(grStretches(drive(-8_000, 208_000, 1_000), ROAD).map((x) => [x.stretch, x.sure]), [["A", true], ["B", true]]);
  assert.deepEqual(grStretches(drive(-8_000, 60_000, 1_000), ROAD), []);                                              // turned off half way
  assert.deepEqual(grStretches(drive(-8_000, 208_000, 1_000, 4_000, 30_002_000), ROAD), []);                          // a road beside it, about 220 m away
  assert.deepEqual(grStretches([...drive(-8_000, 208_000, 1_000)].reverse().map((f, i) => ({ ...f, seq: i, t: 1_000 + i * 15 })), ROAD), []); // the other way
  const quiet = drive(-8_000, 108_000, 1_000).filter((f) => f.lat < 20_000 || f.lat > 80_000); assert.deepEqual(grStretches(quiet, ROAD).map((x) => [x.stretch, x.sure]), [["A", false]]); // 16 steps x 15 s = 240 s of silence, more than 180
  assert.deepEqual(Object.keys(grStretches(drive(-8_000, 108_000, 1_000), ROAD)[0]!).sort(), ["end", "stretch", "sure", "t"]);
});

test("the road is charged once however it was seen, only with the driver's yes, and a sent bill never changes", () => {
  let t = MON; const c = new LiveRoadCharge(ROAD.map(({ id, metres }) => ({ id, metres })), { classes: { car: 0 }, per_km: { car: 10 } }, PEOPLE, () => t), join = { vehicle: "v1", driver: "dee", cls: "car", reader: "phone" as const, device: "d1", yes: true };
  assert.equal(c.join({ ...join, yes: false }).why, "consent"); t += H; assert.equal(c.driven({ device: "d1", seq: 1, stretch: "A", t: MON, sure: true }).why, "consent"); must(c.join(join)); const go = t; t += H;
  const a = must(c.driven({ device: "d1", seq: 1, stretch: "A", t: go + 60, sure: true })); assert.equal(c.lines[0]!.price, 111);          // 11.132 km x 10 = 111.32
  c.driven({ device: "d1", seq: 1, stretch: "A", t: go + 60, sure: true }); assert.equal(must(c.gantry("v1", "A", go + 300, "car")).id, a.id); assert.equal(c.lines.length, 1);   // sent twice, and read by the gantry: one drive
  must(c.driven({ device: "d1", seq: 4, stretch: "B", t: go + 900, sure: false })); assert.equal(c.lines[1]!.state, "look"); assert.deepEqual(c.missing("d1"), [2, 3]);
  assert.equal(c.bill("v1", t + 1, "acc").why, "not_over"); must(c.bill("v1", t, "acc")); assert.deepEqual([c.bills[0]!.lines, c.bills[0]!.total, c.bills[0]!.metres], [1, 111, 11_132]);
  assert.equal(c.answer(c.lines[1]!.id, true, "olu").why, "not_yours"); must(c.answer(c.lines[1]!.id, true, "dee")); assert.equal(c.bills[0]!.total, 111); must(c.bill("v1", t, "acc")); assert.equal(c.bills[1]!.total, 111); assert.equal(c.bill("v1", t, "acc").why, "nothing_due");
  assert.equal(c.mine("v1", "olu").length, 0); assert.equal(c.mine("v1", "dee").length, 2); assert.deepEqual(c.looks.map((l) => l.ok), [false, true]);
  must(c.stop("v1", "dee")); t += H; assert.equal(c.driven({ device: "d1", seq: 5, stretch: "A", t: t - 60, sure: true }).why, "consent"); assert.equal(c.missing("d1").length, 2);
  t += 60 * D; assert.equal(c.forget(), 2); assert.equal(c.lines.length, 0); assert.equal(c.bills.length, 2);
});

test("a road charge the driver says is wrong waits for the operator, and only that one stretch is shown", () => {
  let t = MON; const c = new LiveRoadCharge(ROAD.map(({ id, metres }) => ({ id, metres })), { classes: { car: 0 }, per_km: { car: 10 } }, PEOPLE, () => t); must(c.join({ vehicle: "v1", driver: "dee", cls: "car", reader: "phone", device: "d1", yes: true })); t += H;
  for (const [seq, stretch] of [[1, "A"], [2, "B"]] as const) must(c.driven({ device: "d1", seq, stretch, t: MON + seq * 600, sure: true })); const [a, b] = c.lines.map((l) => l.id) as [string, string];
  must(c.driven({ device: "d1", seq: 3, stretch: "A", t: t - 60, sure: false })); assert.equal(c.cost(c.lines[2]!.id), 111); assert.equal(c.wrong(c.lines[2]!.id, "x", "dee").why, "nothing_due");
  assert.equal(c.wrong(a, "x", "olu").why, "not_yours"); assert.equal(c.wrong(a, " ", "dee").why, "reason_missing"); must(c.wrong(a, "I was at home", "dee")); assert.equal(c.wrong(a, "again", "dee").why, "already");
  assert.deepEqual([c.asked("mia").map((l) => l.stretch), c.asked("gus").length], [["A"], 0]);
  must(c.bill("v1", t, "acc")); assert.deepEqual([c.bills[0]!.lines, c.bills[0]!.total], [1, 111]);                                      // B only: A waits for its answer
  assert.equal(c.settle(a, true, "The plate was another car", "gus").why, "needs_manager"); assert.equal(c.settle(a, true, "", "mia").why, "reason_missing"); must(c.settle(a, true, "The plate was another car", "mia")); assert.equal(c.lines[0]!.state, "left_out"); assert.equal(c.bill("v1", t, "acc").why, "nothing_due");
  must(c.wrong(b, "Not me", "dee")); must(c.settle(b, true, "The plate was another car", "mia")); assert.deepEqual([c.lines[1]!.state, c.lines[1]!.asked!.back, c.bills[0]!.total], ["counted", 111, 111]);  // billed: given back, the bill stays
  assert.equal(c.settle(b, false, "x", "mia").why, "already"); t += 61 * D; must(c.answer(c.lines[2]!.id, true, "dee")); assert.equal(c.wrong(c.lines[2]!.id, "late", "dee").why, "too_late");
});

function park() {
  let t = MON + 8 * H; const g = new LiveGate(PEOPLE, "k", () => t), site = must(g.addSite({ name: "Mall", kind: "parking", currency: "USD", parking: { free_s: 0, steps: [{ up_to_s: H, price: 200 }], block_s: H, block: 100, day_max: 1_500 } }, "olu")).id, lin = must(g.addLane({ site, name: "1", dir: "in", types: ["plate", "manual"] }, "olu")).id, p = new LiveGateSpots(g);
  must(p.addRow({ site, level: "1", row: "A", first: 1, count: 2, kind: "any", walk_m: 20 }, "olu") as GtRes & { id: string }); must(p.addRow({ site, level: "2", row: "A", first: 1, count: 1, kind: "any", walk_m: 90 }, "olu") as GtRes & { id: string }); must(p.addRow({ site, level: "1", row: "W", first: 1, count: 1, kind: "wide", walk_m: 5 }, "olu") as GtRes & { id: string }); must(p.addRow({ site, level: "1", row: "C", first: 1, count: 1, kind: "charging", walk_m: 40 }, "olu") as GtRes & { id: string });
  const all = (): void => { for (const s of p.spots) p.seen(s.id, false, t); }; all(); return { g, p, site, lin, all, at: () => t, add: (x: number) => { t += x; } };
}

test("booked spaces are never more than there are, are kept while the driver is on the way, and go back when nobody comes", () => {
  const w = park(), b = { site: w.site, kind: "any" as const, from: w.at() + H, until: w.at() + 3 * H }; const first = must(w.p.book({ ...b, plate: "A 1", who: "ama" })); must(w.p.book({ ...b, from: b.from + H, until: b.until + H, plate: "B 2", who: "ben" })); must(w.p.book({ ...b, plate: "C 3", who: "cy" }));
  assert.equal(w.p.book({ ...b, plate: "D 4", who: "dee" }).why, "full"); must(w.p.book({ ...b, from: b.until + H, until: b.until + 2 * H, plate: "D 4", who: "dee" })); assert.equal(w.p.book({ ...b, plate: "a-1", who: "eve" }).why, "already"); assert.equal(w.p.book({ ...b, kind: "wide", plate: "E 5", who: "eve" }).why, "needs_permit");
  assert.equal(w.p.free(w.site, "any"), 3); w.add(1_800); w.all(); assert.equal(w.p.free(w.site, "any"), 1); assert.deepEqual(w.p.levels(w.site), [{ level: "1", free: 0 }, { level: "2", free: 1 }]);   // two kept from half an hour before
  const walkIn = w.p.guide(w.site, "Z 9"); assert.deepEqual([walkIn.spot?.level, walkIn.booked], ["2", false]); w.p.seen(walkIn.id!, true, w.at(), "Z 9"); assert.equal(w.p.guide(w.site, "Y 8").why, "full");
  w.add(900); w.all(); w.p.seen(walkIn.id!, true, w.at(), "Z 9"); const ama = w.p.guide(w.site, "A 1"); assert.deepEqual([ama.spot?.row, ama.spot?.no, ama.booked], ["A", 1, true]); w.p.seen(ama.id!, true, w.at(), "A 1");
  w.add(900 + 1_799); w.p.tick(); assert.equal(w.p.bookings[2]!.state, "booked"); w.add(1); w.p.tick(); assert.equal(w.p.bookings[2]!.state, "not_come"); assert.equal(w.p.cancel(first.id, "ama").why, "no_booking");
  w.add(2 * H); assert.deepEqual(w.p.over(w.site), [first.id]);
});

test("a sensor that went quiet is never a free space, and a wide space is for those with a permit", () => {
  const w = park(); assert.equal(w.p.free(w.site, "any"), 3); w.add(600); assert.equal(w.p.free(w.site, "any"), 3); w.add(1); assert.equal(w.p.free(w.site, "any"), 0); w.all();
  const wide = w.p.spots.find((s) => s.kind === "wide")!; assert.equal(w.p.guide(w.site, "A 1", "wide").why, "needs_permit"); must(w.p.allowWide("A 1", "mia")); assert.equal(w.p.guide(w.site, "A 1", "wide").id, wide.id);
  w.p.seen(wide.id, true, w.at(), "A 1"); assert.deepEqual(w.p.lookAt(w.site), []); w.p.seen(wide.id, true, w.at(), "B 2"); assert.deepEqual(w.p.lookAt(w.site), [wide.id]); w.p.seen(wide.id, false, w.at() - 5); assert.equal(wide.state, "taken");
  must(w.p.use(wide.id, false, "mia")); w.p.seen(wide.id, false, w.at()); assert.equal(wide.state, "out");
});

test("a charging bay costs nothing until the car was done and had time to be moved", () => {
  const w = park(), bay = w.p.spots.find((s) => s.kind === "charging")!; must(w.p.bayRule(w.site, { back_s: 900, block_s: 600, price: 50, most: 120, gift_s: H }, "mia") as GtRes & { id: string }); w.g.arrive(w.lin, { plate: "A 1" }); const stay = must(w.g.open(w.lin, "gus")).ticket!;
  const c = must(w.p.charger(bay.id, "began", stay)); assert.equal(w.p.charger(bay.id, "began").why, "already"); w.add(2 * H); assert.equal(w.p.staying(c.id).price, 0); must(w.p.charger(bay.id, "done")); must(w.p.charger(bay.id, "done"));
  assert.equal(w.g.owed(stay).due, 200);                                                                   // two hours less the hour charging gives: one hour, 200
  w.add(900); assert.equal(w.p.staying(c.id).price, 0); w.add(1); assert.equal(w.p.staying(c.id).price, 50); w.add(600); assert.equal(w.p.staying(c.id).price, 100); w.add(6_000); assert.equal(w.p.staying(c.id).price, 120);
  must(w.p.charger(bay.id, "gone")); w.add(D); assert.equal(w.p.staying(c.id).price, 120);
});

test("a car is found with its ticket or with when it came, and nobody can guess for another person's car", () => {
  const w = park(); w.g.arrive(w.lin, { plate: "LK 204 A" }); const ticket = must(w.g.open(w.lin, "gus")).ticket!, came = w.at(), spot = w.p.spots[1]!; w.p.seen(spot.id, true, w.at(), "LK 204 A"); w.add(5 * H);
  assert.deepEqual([w.p.where({ site: w.site, ticket }, "k1").level, w.p.where({ site: w.site, ticket }, "k1").no], ["1", 2]); assert.equal(w.p.where({ site: w.site, plate: "lk204a", came: came + 1_800 }, "k1").row, "A");
  assert.equal(w.p.where({ site: w.site, plate: "LK 204 A", came: came + 3 * H }, "k1").why, "not_found"); w.p.where({ site: w.site, plate: "LK 204 A", came: came + 4 * H }, "k1"); w.p.where({ site: w.site, plate: "LK 204 A", came: came + 5 * H }, "k1"); assert.equal(w.p.where({ site: w.site, ticket }, "k1").why, "wait"); w.add(600); assert.ok(w.p.where({ site: w.site, ticket }, "k1").ok);
  assert.ok(!JSON.stringify(w.p.looks).includes("204"));
});
