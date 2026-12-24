/** Johnny's twenty LynkMap tasks (MAP, owner 24 December 2026), on LynkMap alone for invented sample companies, with no internet: no
 *  test here opens a connection. TST-001: every expected figure is worked by hand beside it.
 *  Planning speeds, millimetres a second: car on a main road 16 666, secondary 13 888, street 8 333, motorway 30 555; truck and bus on
 *  a main road 13 888; motorbike on a path 4 166. So 1 000 m take a car 60 003 ms, 72 005 ms and 120 005 ms (each rounded up).
 *  On the equator 1 000 m are about 8 983 micro-degrees east and 9 044 north. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { MpNet, MpGuide, mpNews } from "../src/mapnet.js";
import type { MpNode, MpRoad, MpRoute } from "../src/mapnet.js";
import { LiveMap } from "../src/maplive.js";
import type { MpRole } from "../src/maplive.js";
import { mpArrive, mpMarks, mpPlan, mpReplay, mpTellLate, mpText, mpUnusual, mpWasThere } from "../src/mapwork.js";
import { mpBearing, mpBorder, mpClock, mpDecimal, mpDegrees, mpGrid, mpGridPlace, mpHere, mpPlus, mpPlusPlace, mpRead, mpSpoken } from "../src/mapgeo.js";
import type { MpWorld } from "../src/mapgeo.js";
import { locDistanceMm } from "../src/location.js";
import type { LocPlace } from "../src/location.js";
import { LiveTrace } from "../src/tracelive.js";

const E = 8_983, N = 9_044, T = Date.UTC(2026, 10, 9, 6) / 1000, H = 3_600;           // Monday 9 November 2026, 06:00 UTC
const n = (id: number, x: number, y: number, more: Partial<MpNode> = {}): MpNode => ({ id, at: [y * N, x * E], ...more });
const r = (a: number, b: number, kind: MpRoad["kind"], name: string, more: Partial<MpRoad> = {}): MpRoad => ({ id: `${a}-${b}`, a, b, m: 1000, kind, name, ...more });
const good = (x: ReturnType<MpNet["route"]>): MpRoute => { assert.ok(x.ok, JSON.stringify(x)); return x as MpRoute; };
const roads = (x: MpRoute): string => x.legs.map((l) => l.road).join(" ");
const TEAM = (): { id: string; role: MpRole }[] => [{ id: "johnny", role: "owner" }, { id: "mia", role: "manager" }, { id: "sam", role: "staff" }, { id: "dee", role: "driver" }];
function world(tier: "free" | "plus" | "pro" | "max" = "pro"): { l: LiveMap; at: (t: number) => void } { let t = T, k = 0; return { l: new LiveMap(TEAM(), tier, () => t, { digest: (s) => createHash("sha256").update(s).digest("hex"), code: () => `code-${++k}` }), at: (x) => { t = x; } }; }

// Crossings 0 to 2 on Market Road, 10 to 12 above them, 20 to 22 on North Road.
const CITY = (): MpNet => new MpNet([n(0, 0, 0), n(1, 1, 0), n(2, 2, 0), n(10, 0, 1), n(11, 1, 1), n(12, 2, 1), n(20, 0, 2), n(21, 1, 2), n(22, 2, 2, { landmark: "Clock tower" })],
  [r(0, 1, "main", "Market Road"), r(1, 2, "main", "Market Road"), r(2, 12, "street", "Hill Street"), r(12, 22, "street", "Hill Street"), r(0, 10, "street", "Gate Lane"), r(10, 20, "street", "Gate Lane"), r(20, 21, "secondary", "North Road"), r(21, 22, "secondary", "North Road"), r(1, 11, "street", "School Street"), r(11, 21, "street", "School Street"), r(11, 12, "street", "Cross Street")], T - 40 * 86_400);

test("MAP-01: across a city with no internet, a wrong turn, and the map says how old it is", () => {
  const net = CITY(), q = { from: 0, to: 22, mode: "car" as const, at: T }, way = good(net.route(q));
  // 2 x 60 003 + a left turn 4 000 + 2 x 120 005 = 364 016 ms. By Gate Lane: 240 010 + 2 000 + 144 010 = 386 020.
  assert.equal(roads(way), "0-1 1-2 2-12 12-22"); assert.deepEqual([way.m, way.s, way.arrive], [4_000, 365, T + 365]);
  const g = new MpGuide(net, q);
  assert.deepEqual(g.steps.map((s) => [s.do, s.name, s.m, s.at]), [["start", "Market Road", 2_000, null], ["left", "Hill Street", 2_000, null], ["arrive", "Hill Street", 0, "Clock tower"]]);
  assert.deepEqual([g.steps[0]!.toward, g.steps[1]!.toward], ["e", "n"]);
  const fix = (s: number, x: number, y: number) => g.fix({ t: T + s, at: [Math.round(y * N), Math.round(x * E)], acc_m: 5, speed_mms: 16_000 });
  const a = fix(30, 0.5, 0);
  assert.ok(Math.abs(a.next_m - 1_500) <= 2 && a.say === null); assert.equal(a.state, "on_route"); assert.equal(a.locked, true, "typing locks while driving");
  assert.equal(fix(61, 1.05, 0).say, 1_000, "told a kilometre before the turn");
  assert.equal(fix(90, 1, 0.5).state, "on_route"); assert.equal(g.rerouted, 0, "one odd position changes nothing");
  // The second one at (1, 0.6) does: from School Street's upper crossing, 120 005 + 2 000 + 72 005 = 194 010 ms.
  fix(101, 1, 0.6);
  assert.equal(g.rerouted, 1); assert.equal(roads(g.route), "11-21 21-22"); assert.equal(g.route.s, 195);
  assert.deepEqual([net.ageDays(T), net.old(T)], [40, true]);
  // A city of 10 000 crossings and 19 800 roads: a route in well under a second.
  const big: MpNode[] = [], more: MpRoad[] = [];
  for (let y = 0; y < 100; y++) for (let x = 0; x < 100; x++) { const id = y * 100 + x; big.push(n(id, x, y)); if (x) more.push(r(id - 1, id, "street", `Row ${y}`)); if (y) more.push(r(id - 100, id, "street", `Column ${x}`)); }
  const huge = new MpNet(big, more), t0 = performance.now(), far = good(huge.route({ from: 0, to: 9_999, mode: "car", at: T }));
  assert.ok(performance.now() - t0 < 1_000, "under a second"); assert.deepEqual([far.m, more.length], [198_000, 19_800]);        // 99 + 99 streets
  assert.equal(far.s, Math.ceil((198 * 120_005 + 2_000) / 1000));                                                             // and one right turn, the cheaper side
});

test("MAP-02: a house with no street name", () => {
  const { l, at } = world(), here: LocPlace = [-1_944_000, 30_062_000];
  const id = l.add({ kind: "home", name: "Grace's house", at: here, gate: [-1_944_180, 30_062_000], landmark: "Behind the blue church", nicknames: ["Mama Grace"], note: "Green gate, ring twice", by: "sam" }).id!;
  const pin = l.add({ kind: "home", name: "Only a pin", at: [-1_950_000, 30_070_000], by: "sam" }).id!;
  // "blu" begins "blue": 85; "chruch" is one swap from "church": 70. Together 77, less 10 for a landmark.
  assert.deepEqual(l.search("blu chruch", here).map((x) => [x.place!.id, x.how, x.score]), [[id, "landmark", 67]]);
  assert.deepEqual(l.search("mama grase", here).map((x) => [x.how, x.score]), [["nickname", 85]]);                             // 100 and 70
  assert.equal(l.search("nowhere at all", here).length, 0);
  const d = l.doorway(id)!;
  assert.equal(d.gate_m, 20);                                                                                                  // 180 micro-degrees of latitude x 0.11057 m
  assert.equal(mpPlusPlace(d.code)!.every(Number.isSafeInteger), true); assert.ok(locDistanceMm(mpPlusPlace(d.code)!, d.at) < 3_000);
  // Said by phone in the same town: the short code alone finds the same door.
  const said = l.search(mpSpoken(d.at), here)[0]!; assert.equal(said.how, "plus"); assert.ok(locDistanceMm(said.at, d.at) < 10_000);
  assert.equal(l.share(pin, "sam").why, "nothing_to_look_for");
  const s = l.share(id, "sam", 2); assert.equal(s.ends, T + 172_800);
  const open = l.openLink(s.code!); assert.ok(open.ok && open.door.landmark === "Behind the blue church");
  assert.equal(JSON.stringify(l).includes(s.code!), false, "the code itself is never kept");
  at(T + 172_800); assert.equal(l.openLink(s.code!).ok, false);
  assert.equal(l.place(id)!.public, false);
});

test("MAP-03: a 40 ton truck, a low bridge and a weak one", () => {
  // Straight on is a 4.00 m bridge; the first way round is a bridge for 30 tons; the second is 5 km of good road.
  const net = new MpNet([n(1, 0, 0), n(2, 1, 0), n(3, 0, 1), n(4, 1, 1), n(5, 0, -2), n(6, 1, -2)], [r(1, 2, "main", "Low Bridge", { h_cm: 400 }), r(1, 3, "main", "Mill Road"), r(3, 4, "main", "Old Bridge", { kg: 30_000 }), r(4, 2, "main", "Mill Road"), r(1, 5, "main", "Port Road", { m: 2_000 }), r(5, 6, "main", "Dock Road"), r(6, 2, "main", "Port Road", { m: 2_000 })]);
  const q = { from: 1, to: 2, mode: "truck" as const, at: T };
  assert.equal(roads(good(net.route({ ...q, vehicle: { h_cm: 399, kg: 40_000 } }))), "1-2");
  const big = good(net.route({ ...q, vehicle: { h_cm: 420, kg: 40_000 } }));
  // 144 010 + 72 005 + 144 010 = 360 025 ms at 13 888 mm/s (2 000 m: 144 009.2, rounded up), and two left turns, 8 000: 368 025.
  assert.equal(roads(big), "1-5 5-6 6-2"); assert.deepEqual([big.m, big.s], [5_000, 369]);
  assert.equal(roads(good(net.route({ ...q, vehicle: { h_cm: 400, kg: 20_000 } }))), "1-3 3-4 4-2", "as high as the bridge is too high; 20 tons may use the old bridge");
  assert.deepEqual(net.route({ ...q, vehicle: { h_cm: 420, kg: 40_000 }, avoid: ["5-6"] }), { ok: false, why: "no_way" }, "never sent under the bridge");
});

test("MAP-04: a motorbike way that a car cannot take", () => {
  const net = new MpNet([n(1, 0, 0), n(2, 0.5, 0), n(3, 0, 1), n(4, 0.5, 1)], [r(1, 2, "path", "River Path", { m: 500, surface: "paved" }), r(1, 3, "main", "Ring Road"), r(3, 4, "main", "Ring Road", { m: 500 }), r(4, 2, "main", "Ring Road")]);
  const moto = good(net.route({ from: 1, to: 2, mode: "motorbike", at: T })), car = good(net.route({ from: 1, to: 2, mode: "car", at: T }));
  assert.deepEqual([roads(moto), moto.s], ["1-2", 121]);                                                                      // 500 m at 4 166 mm/s: 120 020 ms
  // 60 003 + 30 002 + 60 003 and two right turns of 2 000: 154 008.
  assert.deepEqual([roads(car), car.m, car.s], ["1-3 3-4 4-2", 2_500, 155]);
});

test("MAP-05: the road floods during the trip", () => {
  const { l, at } = world(), net = CITY(), g = new MpGuide(net, { from: 0, to: 22, mode: "car", at: T });
  g.fix({ t: T + 6, at: [0, Math.round(0.1 * E)], acc_m: 5, speed_mms: 16_000 });
  at(T + 60); l.report({ road: "12-22", kind: "flood", by: "rider-1" });
  assert.equal(l.news()[0]!.state, "warns"); assert.equal(g.hear(l.news(), T + 60), null, "one person warns, nobody is turned round yet");
  assert.equal(good(net.route({ from: 0, to: 22, mode: "car", at: T, news: l.news() })).warned.length, 1);
  l.report({ road: "12-22", kind: "flood", by: "rider-1", t: T + 30 }); assert.equal(l.news()[0]!.state, "warns", "the same person twice is still one");
  at(T + 120); l.report({ road: "12-22", kind: "flood", by: "rider-2" }); assert.equal(l.news()[0]!.state, "stands");
  // Before: 364 016 - 0.1 x 60 003. After: at crossing 1 by School Street and North Road, 60 003 + 240 010 + 2 000 + 72 005 (+ 4 000 at the turn).
  const more = g.hear(l.news(), T + 120)!;
  assert.equal(roads(g.route), "0-1 1-11 11-21 21-22"); assert.ok(more >= 9 && more <= 15, String(more));                    // 378 018 - 364 016 is 14 s, less the turn not counted at the join
  at(T + 120 + 6 * H); assert.equal(l.news().length, 0, "six hours later it has faded out by itself");
  at(T + 200); l.report({ road: "12-22", kind: "flood", by: "rider-3", gone: true }); assert.equal(l.news().length, 1); l.report({ road: "12-22", kind: "flood", by: "rider-4", gone: true }); assert.equal(l.news().length, 0);
});

test("MAP-06: sixty stops, three vans, time windows", () => {
  // Three straight roads from the depot (0), twenty doors on each, a kilometre apart, 60 s a kilometre. Door k of road a is a x 100 + k.
  const way = (a: number, b: number) => { const A = Math.floor(a / 100), B = Math.floor(b / 100), x = a % 100, y = b % 100, m = (a === 0 || b === 0 || A === B ? Math.abs(x - y) : x + y) * 1000; return { m, s: (m / 1000) * 60 }; };
  const stops = [1, 2, 3].flatMap((a) => Array.from({ length: 20 }, (_, i) => ({ id: `${a}-${String(i + 1).padStart(2, "0")}`, at: a * 100 + i + 1, stay_s: 60, load: 1 })));
  // The first door of road 1 can only be served after 08:58 (58 minutes from the start): on the way back.
  const start = T, first = { ...stops[0]!, from: start + 58 * 60 }, all = [first, ...stops.slice(1)];
  const vans = ["A", "B", "C"].map((id) => ({ id, start: 0, end: 0, room: 20, from: start, to: start + 2 * H }));
  const plan = mpPlan(vans, [...all, { id: "too late", at: 105, stay_s: 60, load: 1, to: start + 60 }], way);
  assert.deepEqual(plan.left_out, ["too late"], "5 km away in one minute cannot be, and it is named");
  assert.equal(plan.days.reduce((s, d) => s + d.stops.length, 0), 60); assert.equal(new Set(plan.days.flatMap((d) => d.stops.map((s) => s.id))).size, 60);
  assert.equal(plan.m, 120_000, "each road once out and once back: 3 x 2 x 20 km, the least there can be");
  for (const d of plan.days) assert.deepEqual([d.m, d.load], [40_000, 20]);
  const one = plan.days.find((d) => d.stops.some((s) => s.id === "1-01"))!, last = one.stops.at(-1)!;
  // Nineteen doors and 39 km first: 19 x 60 + 39 x 60 = 3 480 s, exactly 58 minutes; then a minute at the door and a minute home.
  assert.deepEqual([last.id, last.start - start, one.back - start], ["1-01", 3_480, 3_600]);
});

test("MAP-07: an electric van that must charge once", () => {
  const net = new MpNet([n(1, 0, 0), n(2, 100, 0), n(3, 200, 0), n(4, 60, 5)], [r(1, 2, "motorway", "M1", { m: 100_000 }), r(2, 3, "motorway", "M1", { m: 100_000 }), r(1, 4, "main", "Side", { m: 65_000 })]);
  const q = { from: 1, to: 3, mode: "car" as const, at: T, vehicle: { wh_km: 180 } }, chargers = [{ node: 2, kw: 50 }, { node: 4, kw: 150 }];
  const e = net.electric(q, { wh: 60_000, now_wh: 30_000 }, chargers);
  assert.ok(e.ok && "stops" in e);
  // 200 km need 36 000 Wh; there are 30 000 and 6 000 must stay. At 100 km: 30 000 - 18 000 = 12 000; the rest needs 18 000 + 6 000.
  // 12 000 Wh at 50 kW are 864 s, and 300 s to stop and plug in. Each half: 100 km at 30 555 mm/s, 3 273 s.
  assert.deepEqual(e.stops, [{ node: 2, in_wh: 12_000, out_wh: 24_000, charge_s: 1_164 }]);
  assert.deepEqual([e.m, e.s, e.left_wh], [200_000, 3_273 + 1_164 + 3_273, 6_000]);
  const full = net.electric(q, { wh: 60_000, now_wh: 42_000 }, chargers); assert.ok(full.ok && "stops" in full && full.stops.length === 0 && full.left_wh === 6_000);
  assert.deepEqual(net.electric(q, { wh: 60_000, now_wh: 30_000 }, []), { ok: false, why: "battery" }, "told before leaving, not on the road");
});

const LONG = (): MpGuide => new MpGuide(new MpNet([n(1, 0, 0), n(2, 1, 0), n(3, 3, 0)], [r(1, 2, "main", "Lake Road"), r(2, 3, "main", "Lake Tunnel", { m: 2_000, tunnel: true })]), { from: 1, to: 3, mode: "car", at: T });
test("MAP-08: a tunnel and a covered car park", () => {
  const g = LONG(); g.fix({ t: T, at: [0, Math.round(0.9 * E)], acc_m: 5, speed_mms: 16_000 });
  assert.equal(g.quiet(T + 3).state, "on_route", "three seconds are nothing");
  const in40 = g.quiet(T + 40);                                                                                               // 900 m + 40 s x 16 m = 1 540 m
  assert.equal(in40.state, "estimated"); assert.ok(Math.abs(in40.left_m - 1_460) <= 2, String(in40.left_m));
  assert.ok(Math.abs(locDistanceMm(in40.at, [0, 0]) / 1000 - 1_540) < 4);
  assert.equal(g.quiet(T + 601).state, "lost", "after ten minutes nothing is guessed");
  const out = g.fix({ t: T + 120, at: [0, Math.round(2.8 * E)], acc_m: 15, speed_mms: 16_000 });
  assert.equal(out.state, "on_route"); assert.ok(Math.abs(out.left_m - 200) <= 3);
  assert.equal(g.fix({ t: T + 135, at: [0, Math.round(2.99 * E)], acc_m: 5, speed_mms: 3_000 }).state, "arrived");
});

test("MAP-09: a jammed position, and a phone pretending to be elsewhere", () => {
  const g = LONG(); g.fix({ t: T, at: [0, Math.round(0.5 * E)], acc_m: 5, speed_mms: 10_000 });
  const far: LocPlace = [500_000, 0], here: LocPlace = [0, Math.round(0.6 * E)];                                              // 55 km away in ten seconds
  const bad = g.fix({ t: T + 10, at: far, acc_m: 5, satellites: 2, moving: false, network: here });
  assert.deepEqual(bad.doubts, ["too_few_satellites", "network_elsewhere", "moves_but_phone_still", "jump"]);
  assert.equal(bad.state, "estimated"); assert.ok(Math.abs(bad.left_m - 2_400) <= 2, "500 m and 10 s x 10 m: 2 400 m are left, from the road and not from the false place");
  assert.equal(g.rerouted, 0); assert.deepEqual(g.fix({ t: T + 12, at: [0, 0], acc_m: 5 }).doubts, ["no_position"]);
  const ok = g.fix({ t: T + 20, at: [0, Math.round(0.7 * E)], acc_m: 5, satellites: 9, moving: true, network: here, speed_mms: 10_000 });
  assert.deepEqual([ok.doubts, ok.state], [[], "on_route"]);
});

test("MAP-10: coordinates in four forms agree to one metre", () => {
  const spots: LocPlace[] = [[-1_944_000, 30_062_000], [4_051_056, 9_767_869], [60_391_262, 5_322_054], [78_223_172, 15_646_366], [-54_801_912, -68_302_951], [-18_141_600, 178_441_900], [51_477_928, -1_545], [89_999, -179_999_999], [35_689_487, 139_691_706]];
  for (const p of spots) for (const q of [mpRead(mpDecimal(p))?.place, mpRead(mpDegrees(p))?.place, mpRead(mpPlus(p, 12))?.place, mpRead(mpGrid(p)!)?.place]) { assert.ok(q); assert.ok(locDistanceMm(p, q) <= 1_000, `${p}: ${locDistanceMm(p, q)}`); }
  // By hand: the middle of zone 31 on the equator is 500 000 m east and 0 m north; -1.944 is 1 degree and 0.944 x 60 = 56.64 minutes, 38.40 seconds.
  assert.equal(mpGrid([0, 3_000_000]), "31N EA 00000 00000"); assert.equal(mpDegrees([-1_944_000, 30_062_000]), "1°56′38.40″S 30°03′43.20″E");
  assert.equal(mpPlus([47_365_590, 8_524_997]), "8FVC9G8F+6X", "the open standard's own example"); assert.equal(mpGrid([85_000_000, 0]), null);
  assert.deepEqual(mpRead("١٫٩٤٤، ٣٠٫٠٦٢")?.place, [1_944_000, 30_062_000], "a person's own digits"); assert.deepEqual(mpRead("30.062E 1.944S")?.place, [-1_944_000, 30_062_000]);
  for (const bad of ["91, 0", "hello", "8FVC9G8F+", "1", "31N EO 00000 00000"]) assert.equal(mpRead(bad) === null || bad.endsWith("+"), true, bad);
  assert.ok(mpGridPlace("31NEA0000000000"));
});

test("MAP-11: a road over a border that closes at night", () => {
  const net = new MpNet([n(1, 0, 0), n(2, 50, 0), n(3, 50.1, 0), n(4, 60, 0)], [r(1, 2, "main", "N1", { m: 50_000 }), r(2, 3, "main", "Border", { m: 100, hours: { open_s: 6 * H, close_s: 18 * H, offset_min: 120, wait_s: 1_800 } }), r(3, 4, "main", "A2", { m: 10_000 })]);
  const at = (h: number) => good(net.route({ from: 1, to: 4, mode: "car", at: Date.UTC(2026, 10, 9, h) / 1000 }));
  // 50 km: 3 000 121 ms. Leaving 08:00 UTC is 10:00 there: open, so only the usual half hour.
  assert.equal(at(8).wait_s, 1_800);
  // Leaving 16:00 UTC, 18:00 there: at the border 50 minutes later, 18:50. It opens at 06:00: 11 h 10 min, and then the half hour.
  const late = at(16); assert.equal(late.wait_s, 11 * H + 10 * 60 + 1_800);
  // 3 000 121 + 6 001 (100 m) + 600 025 (10 km) ms on the road, rounded up with the waits.
  assert.equal(late.s, Math.ceil((3_000_121 + 6_001 + 600_025) / 1000) + late.wait_s);
});

test("MAP-12: a trip over the date line", () => {
  const w: MpWorld = { country: (p) => (p[1] > -171_300_000 && p[1] < 0 ? "AS" : "WS"), zone: (p) => (p[1] > -171_300_000 && p[1] < 0 ? "Pacific/Pago_Pago" : "Pacific/Apia") };
  const apia: LocPlace = [-13_833_000, -171_767_000], pago: LocPlace = [-14_279_000, -170_700_000], me = { locale: "en-GB" }, packs = (c: string) => ({ currency: c === "AS" ? "USD" : "WST" });
  const a = mpHere(apia, T, me, w, packs), b = mpHere(pago, T, me, w, packs), x = mpBorder(a, b)!;
  assert.deepEqual([a.offset_min, b.offset_min, x.clock_min], [780, -660, -1_440], "+13 and -11 hours: the same clock, one day earlier");
  assert.deepEqual([a.local, b.local, a.money, x.money], ["19:00", "19:00", "WST", "USD"]);
  assert.deepEqual([a.left, b.left, x.side, a.sign_unit, b.sign_unit], [true, false, "right", "mi", "mi"]);
  assert.equal(a.emergency, null); assert.ok(a.not_confirmed.includes("emergency"), "an unconfirmed number is never shown");
  // And a road straight over the line: one degree on the equator is 111 319 m, not three hundred and fifty-nine of them.
  const net = new MpNet([{ id: 1, at: [0, 179_500_000] }, { id: 2, at: [0, -179_500_000] }], [{ id: "x", a: 1, b: 2, kind: "main", name: "Line Road" }]);
  const g = new MpGuide(net, { from: 1, to: 2, mode: "car", at: T }); assert.equal(g.route.m, 111_319); assert.equal(g.steps[0]!.toward, "e");
  const half = g.fix({ t: T + 3_300, at: [0, 180_000_000], acc_m: 5, speed_mms: 16_000 }); assert.ok(Math.abs(half.left_m - 55_660) <= 2, String(half.left_m));
});

test("MAP-13: 100,000 units on one screen", () => {
  const K = 100_000, lat = new Int32Array(K), lon = new Int32Array(K);
  for (let i = 0; i < K; i++) { lat[i] = -2_000_000 + ((i * 7_919) % 1_000) * 1_000; lon[i] = 29_500_000 + Math.floor(i / 1_000) * 10_000; }   // one hundred columns of a thousand, over a square degree
  const view = { south: -2_000_000, west: 29_500_000, north: -1_000_000, east: 30_500_000, w: 1_280, h: 1_280 }, t0 = performance.now(), m = mpMarks(lat, lon, view), ms = performance.now() - t0;
  assert.deepEqual([m.seen, m.outside, m.marks.reduce((s, x) => s + x.n, 0)], [K, 0, K], "every unit counted exactly once"); assert.equal(m.marks.length, 400);   // 20 x 20 cells of 64 px
  assert.ok(ms < 500, `${ms} ms`);
  const half = mpMarks(lat, lon, { ...view, east: 30_000_000 }); assert.deepEqual([half.seen, half.outside], [50_000, 50_000]);
  const line = mpMarks(Int32Array.of(0, 0, 0), Int32Array.of(179_900_000, -179_900_000, 0), { south: -1_000_000, north: 1_000_000, west: 179_000_000, east: -179_000_000, w: 640, h: 640 }); assert.deepEqual([line.seen, line.marks.map((k) => k.x)], [2, [288, 352]], "a view over the date line: 0.9 and 1.1 of 2 degrees on 640 px");
});

test("MAP-14: replay of a disputed delivery", () => {
  const door: LocPlace = [0, 0], away = (m: number): LocPlace => [0, Math.round((m * E) / 1000)];
  // The customer says nobody came. 500 m at 10:00, 20 m from 10:05 to 10:09, 800 m at 10:14; then nothing for 20 minutes.
  const t = (min: number): number => T + min * 60, track = [[0, 500], [5, 20], [7, 18], [9, 20], [14, 800], [34, 5_000]].map(([min, m]) => ({ t: t(min!), at: away(m!), acc_m: 5 })), marks = [{ t: t(6), what: "called" }, { t: t(8), what: "photo" }];
  assert.deepEqual(mpWasThere(track, door, 50), { nearest_m: 18, at: t(7), from: t(5), to: t(9), stay_s: 240 });
  const x = mpReplay(track, marks, t(8)); assert.deepEqual([x.between, x.age_s, x.marks.map((k) => k.what)], [true, 60, ["called", "photo"]]); assert.ok(Math.abs(locDistanceMm(x.at!, door) - 19_000) < 200, "half way between 18 and 20 m, and said to be worked out");
  const gap = mpReplay(track, marks, t(24)); assert.deepEqual([gap.at, gap.age_s], [null, 600], "in a gap of twenty minutes the place is unknown, never drawn as if it were known");
  assert.equal(mpReplay(track, marks, T - 1).at, null);
});

test("MAP-15: late by twenty minutes, and told before the customer asks", () => {
  // Planned 60 minutes; the last ten trips here took 95 to 113 parts in a hundred. Sorted: 10th, 50th and 90th of a hundred.
  const past = [9_500, 9_700, 9_900, 10_000, 10_100, 10_300, 10_500, 10_800, 11_000, 11_300], promised = T + H;
  const on = mpArrive(T, H, past); assert.deepEqual([on.early - T, on.likely - T, on.late - T, on.from, on.trips], [3_492, 3_708, 3_960, "trips", 10]);   // 0.97, 1.03 and 1.10 of 3 600
  assert.equal(mpTellLate(promised, on, null).tell, false, "108 s are not worth a message");
  const late = mpArrive(T, H, past, [{ why: "closed_road", s: 1_092 }]); assert.equal(late.likely - promised, 1_200); assert.deepEqual(late.why, ["closed_road"]);
  assert.deepEqual(mpTellLate(promised, late, null), { tell: true, late_s: 1_200 });
  assert.equal(mpTellLate(promised, late, late.likely).tell, false, "said once"); assert.equal(mpTellLate(promised, { ...late, likely: late.likely + 600 }, late.likely).tell, true, "and again when it moves by ten minutes");
  assert.deepEqual([mpArrive(T, H, past.slice(0, 4)).from, mpArrive(T, H, []).late - T], ["road", 4_320], "fewer than five trips teach nothing");
});

test("MAP-16: one parcel by truck, plane and motorbike, with LynkTrace beside it", () => {
  // Douala (UTC+1) by truck, by air to Kigali (UTC+2), by motorbike to the door. The road times come from LynkMap.
  const dla = new MpNet([n(1, 0, 0), n(2, 12, 0)], [r(1, 2, "main", "Airport Road", { m: 12_000 })]), kgl = new MpNet([n(1, 0, 0), n(2, 5, 0), n(3, 5.5, 0)], [r(1, 2, "main", "KN 5", { m: 5_000 }), r(2, 3, "path", "To the gate", { m: 500 })]);
  const a = good(dla.route({ from: 1, to: 2, mode: "truck", at: T })), fly = { leave: T + 2 * H, arrive: T + 2 * H + 16_200 }, c = good(kgl.route({ from: 1, to: 3, mode: "motorbike", at: fly.arrive + H }));
  assert.equal(a.s, 865);                                                                                                     // 12 000 m at 13 888 mm/s: 864 056 ms
  assert.equal(c.s, 421);                                                                                                     // 5 000 m: 300 013 ms; 500 m of path: 120 020
  assert.deepEqual([mpClock("Africa/Douala", fly.leave, "en-GB"), mpClock("Africa/Kigali", fly.arrive, "en-GB")], ["09:00", "14:30"], "four and a half hours in the air, and an hour on the clock");
  const l = new LiveTrace([{ id: "johnny", role: "manager" }], () => T), leg = (mode: "road" | "air", carrier: string, from: string, to: string, leave: number, arrive: number) => ({ mode, carrier, from, to, leave, arrive, cost: 0, currency: "USD" });
  const s = l.send({ ref: "P-16", weights: [3_000], legs: [leg("road", "Own", "shop", "DLA", T, T + a.s), leg("air", "SkyCo", "DLA", "KGL", fly.leave, fly.arrive), leg("road", "Moto", "KGL", "door", fly.arrive + H, fly.arrive + H + c.s)], by: "johnny" });
  assert.ok(s.ok, s.why); assert.equal(fly.arrive + H + c.s - T, 7_200 + 16_200 + 3_600 + 421);
});

test("MAP-17: fuel gone at a stop nobody knows", () => {
  const at = (km: number): LocPlace => [0, km * E], x = (min: number, km: number, fuel: number) => ({ t: T + min * 60, at: at(km), acc_m: 5, fuel });
  // A 400 l tank. At 20 km it stands 12 minutes and 60 l go (15 in a hundred); at the depot 50 l go too, but that is a known place.
  const track = [x(0, 0, 350_000), x(10, 0, 300_000), x(30, 20, 294_000), x(42, 20, 234_000), x(60, 40, 228_000), x(63, 40, 180_000)];
  const got = mpUnusual(track, [at(0)], 400_000);
  assert.deepEqual(got, [{ what: "fuel_drop", from: T + 1_800, to: T + 2_520, at: at(20), ml: 60_000, please_check: true }], "three minutes at 40 km are too short to say anything");
  assert.deepEqual(mpUnusual(track, [at(0), at(20)], 400_000), []);
});

test("MAP-18: a blind person walks by voice, and a wheelchair is never sent to steps", () => {
  const net = new MpNet([n(1, 0, 0, { landmark: "Bus stop" }), n(2, 0.1, 0, { crossing: true, light: true, landmark: "Bank" }), n(3, 0.2, 0, { landmark: "Bakery" }), n(4, 0.2, 0.1, { landmark: "Clinic door" }), n(5, 0.4, 0), n(6, 0.4, 0.1)], [r(1, 2, "footway", "Union Walk", { m: 100 }), r(2, 3, "footway", "Union Walk", { m: 100 }), r(3, 4, "steps", "Clinic steps", { m: 50 }), r(3, 5, "footway", "Union Walk", { m: 200 }), r(5, 6, "footway", "Ramp", { m: 100 }), r(6, 4, "footway", "Ramp", { m: 200 })]);
  const g = new MpGuide(net, { from: 1, to: 4, mode: "walk", at: T });
  assert.deepEqual(g.steps.map((s) => [s.do, s.toward, s.at, s.m, s.light]), [["start", "e", null, 100, false], ["cross", "e", "Bank", 100, true], ["steps", "n", "Bakery", 50, false], ["arrive", null, "Clinic door", 0, false]]);
  assert.ok(g.steps.slice(1).every((s) => s.at), "every step after the start names something to find, never only 'look at the map'");
  assert.equal(g.route.s, Math.ceil(72_047 * 2 / 1000 + 90_091 / 1000 + 15));                                                // 100 m at 1 388 mm/s, 50 m of steps at 555, and the light
  assert.equal(roads(good(net.route({ from: 1, to: 4, mode: "wheelchair", at: T }))), "1-2 2-3 3-5 5-6 6-4");
});

test("MAP-19: a basic phone finds a clinic", () => {
  const { l } = world(), here: LocPlace = [0, 0], day = [1, 2, 3, 4, 5].map((d) => ({ day: d, open: 8 * 60, close: 17 * 60 }));
  l.add({ kind: "clinic", name: "Hill Clinic", at: [Math.round(1.2 * N), 0], hours: day, by: "sam" });
  l.add({ kind: "clinic", name: "Night Clinic", at: [0, Math.round(3.45 * E)], hours: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ day: d, open: 18 * 60, close: 32 * 60 })), by: "sam" });
  l.add({ kind: "clinic", name: "Lake Clinic", at: [0, Math.round(-0.8 * E)], by: "sam" });
  // Monday 06:00 UTC is 07:00 in Douala: Hill opens at 08:00, Night is open from Sunday 18:00 to 08:00, Lake has not said.
  const got = l.help("clinic", here, 60); assert.deepEqual(got.map((x) => [x.place.name, x.open, x.m]), [["Night Clinic", true, 3_450], ["Lake Clinic", null, 800], ["Hill Clinic", false, 1_200]]);
  const pages = mpText(got.map((x) => ({ name: x.place.name, m: x.m, toward: ["north", "east", "south", "west"][Math.round(mpBearing(here, x.place.at) / 90) % 4]!, open: x.open, code: mpSpoken(x.place.at) })), { open: "open", closed: "closed", unknown: "hours unknown", km: "km", m: "m" });
  assert.equal(pages.length, 1); assert.ok(pages[0]!.length <= 160); assert.ok(pages[0]!.startsWith("1 Night Clinic, 3.4 km east, open, ")); assert.ok(pages[0]!.includes("\n2 Lake Clinic, 800 m west, hours unknown, "));
});

test("MAP-20: a wrong road is reported, checked by someone else, corrected, and can be undone", () => {
  const { l, at } = world(), id = l.add({ kind: "clinic", name: "Hill Clinik", at: [0, 0], by: "sam" }).id!;
  const c = l.correct({ kind: "name", target: id, say: "The sign says Hill Clinic", change: { name: "Hill Clinic" }, by: "mia" }).id!;
  assert.equal(l.decide(c, true, "mia").why, "own_correction"); assert.equal(l.decide(c, true, "sam").why, "not_allowed"); assert.equal(l.decide(c, false, "johnny").why, "reason_missing"); assert.equal(l.place(id)!.name, "Hill Clinik");
  at(T + 600); assert.ok(l.decide(c, true, "johnny").ok); assert.deepEqual([l.place(id)!.name, l.fixes[0]!.decided_at, l.fixes[0]!.t], ["Hill Clinic", T + 600, T]);
  assert.ok(l.undo(c, "johnny").ok); assert.equal(l.place(id)!.name, "Hill Clinik"); assert.equal(l.undo(c, "johnny").why, "nothing_to_undo");
  // Twenty changes from one person within the hour are held together, the nineteen before included.
  const many = Array.from({ length: 20 }, (_, i) => l.correct({ kind: "place_gone", target: `x${i}`, say: "Closed", by: "dee" }).id!);
  assert.equal(l.fixes.filter((f) => f.by === "dee" && f.held).length, 20); assert.equal(l.decide(many[0]!, true, "johnny").why, "held_burst"); assert.ok(l.decide(many[0]!, true, "johnny", null, true).ok);
});
