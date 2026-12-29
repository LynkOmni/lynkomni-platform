/** LynkMap beyond Johnny's twenty tasks (MAP; catalog/map.v1.json): the ten trips of the geo rules, road news with no internet, roads and
 *  speeds learned from enough vehicles, shared taxis, files, areas, sharing, claims, protected places, plans, styles and history. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { mpAreaM2, mpBorder, mpHere, mpMinorRate, mpMoney, mpSun } from "../src/mapgeo.js";
import type { MpWorld } from "../src/mapgeo.js";
import { LiveMap, MpHistory, mpDiffer, mpOpen } from "../src/maplive.js";
import { mpFold } from "../src/mapgeo.js";
import { MpGuide, MpNet, mpNews } from "../src/mapnet.js";
import { mpFlow } from "../src/maptraffic.js";
import { mpIn, mpNewRoads, mpOut, mpPass, mpRideTo, mpSay, mpUsual } from "../src/mapwork.js";
import { MAP_REG } from "../src/map.generated.js";
import type { LocPlace } from "../src/location.js";

const T = Date.UTC(2026, 10, 9, 6) / 1000, E = 8_983;
// A small world of boxes for these tests: country, time zone, south, west, north, east (whole degrees). The app reads its own from the phone.
const BOX: [string, string, number, number, number, number][] = [["CM", "Africa/Douala", 2, 8, 6, 12], ["RW", "Africa/Kigali", -3, 29, -1, 30.8], ["UG", "Africa/Kampala", -1, 30, 2, 34], ["NG", "Africa/Lagos", 6, 3, 13, 14], ["CD", "Africa/Kinshasa", -6, 14, -4, 17], ["CD", "Africa/Lubumbashi", -13, 26, -10, 29], ["GB", "Europe/London", 51, -1, 52, 0.5], ["FR", "Europe/Paris", 48, 2, 49, 3], ["US", "America/Los_Angeles", 32.6, -118, 34, -116], ["MX", "America/Tijuana", 32, -118, 32.6, -116], ["AE", "Asia/Dubai", 25, 55, 26, 56], ["KE", "Africa/Nairobi", -2, 36, 0, 38], ["FJ", "Pacific/Fiji", -19, 177, -17, 180], ["WS", "Pacific/Apia", -14.2, -173, -13, -171.3]];
const find = (p: LocPlace) => BOX.find((b) => p[0] >= b[2] * 1e6 && p[0] < b[4] * 1e6 && p[1] >= b[3] * 1e6 && p[1] < b[5] * 1e6);
const W: MpWorld = { country: (p) => find(p)?.[0] ?? null, zone: (p) => find(p)?.[1] ?? "UTC" };
const MONEY: Record<string, string> = { CM: "XAF", RW: "RWF", UG: "UGX", NG: "NGN", CD: "CDF", GB: "GBP", FR: "EUR", US: "USD", MX: "MXN", AE: "AED", KE: "KES", FJ: "FJD", WS: "WST" };
const PACK = (c: string) => ({ currency: MONEY[c]!, weekend: c === "AE" ? [6, 0] : c === "GB" ? [6, 0] : null });
const at = (lat: number, lon: number): LocPlace => [Math.round(lat * 1e6), Math.round(lon * 1e6)];
const go = (a: LocPlace, b: LocPlace, t = T) => { const me = { locale: "en-GB" }, x = mpHere(a, t, me, W, PACK), y = mpHere(b, t, me, W, PACK); return { x, y, b: mpBorder(x, y) }; };

test("the ten trips of the geo rules", () => {
  const D = at(4.05, 9.77), K = at(-1.94, 30.06), P = at(0.31, 32.58);
  let r = go(D, K); assert.deepEqual([r.b!.clock_min, r.x.local, r.y.local, r.b!.money, r.b!.side], [60, "07:00", "08:00", "RWF", null]);
  r = go(K, P); assert.deepEqual([r.b!.clock_min, r.b!.side, r.b!.money], [60, "left", "UGX"]);
  r = go(D, at(6.45, 3.4)); assert.deepEqual([r.b!.clock_min, r.b!.money, r.b!.side], [0, "NGN", null]);
  r = go(at(-4.32, 15.3), at(-11.66, 27.48)); assert.deepEqual([r.b!.from, r.b!.to, r.b!.clock_min, r.b!.money], ["CD", "CD", 60, null], "one country, two clocks");
  r = go(at(51.5, -0.12), at(48.86, 2.35)); assert.deepEqual([r.b!.clock_min, r.b!.side, r.b!.sign_unit, r.b!.money], [60, "right", "km", "EUR"]);
  r = go(at(32.72, -117.16), at(32.51, -117.04)); assert.deepEqual([r.b!.clock_min, r.b!.sign_unit, r.b!.money, r.b!.side], [0, "km", "MXN", null]);
  const dubai = mpHere(at(25.2, 55.3), Date.UTC(2026, 10, 13, 8) / 1000, { locale: "en-GB" }, W, PACK); assert.deepEqual([dubai.local, dubai.weekend], ["12:00", false], "the weekend there comes from its pack, not from ours");
  const july = Date.UTC(2026, 6, 1, 6) / 1000, nbo = at(-1.29, 36.82), lon = at(51.5, -0.12); assert.deepEqual([go(nbo, lon, july).b!.clock_min, go(nbo, lon).b!.clock_min], [-120, -180], "summer time in London");
  r = go(at(-18.14, 178.44), at(-13.83, -171.77)); assert.equal(r.b!.clock_min, 60, "over the date line, an hour and not a day");
  const legs = [go(D, at(6.6, 11)), go(at(6.6, 11), D)]; assert.equal(legs[0]!.b!.clock_min + legs[1]!.b!.clock_min, 0); assert.equal(go(D, D).b, null);
  assert.equal(mpHere(at(-40, -100), T, { locale: "en-GB" }, W, PACK).country, null, "at sea no country is invented");
  assert.ok(r.b!.not_confirmed.length > 0);
});

test("money stays what is paid; a second amount only with a fresh rate", () => {
  const rate = { num: 45, den: 100, t: T - 3_600, source: "Sample" };
  assert.deepEqual(mpMoney(1_500, "RWF", "XAF", rate, T), { minor: 1_500, currency: "RWF", mine: { minor: 675, currency: "XAF", source: "Sample", t: T - 3_600 } });
  assert.equal(mpMoney(1_500, "RWF", "XAF", { ...rate, t: T - 90_000 }, T).mine, null); assert.equal(mpMoney(1_500, "RWF", "XAF", null, T).mine, null);
});

test("sun, size and spelling", () => {
  assert.ok(mpSun(at(0, 0), Date.UTC(2026, 2, 20, 12) / 1000) >= 87, "overhead at noon on the equinox"); assert.ok(mpSun(at(0, 0), Date.UTC(2026, 2, 20, 0) / 1000) < -80);
  assert.ok(Math.abs(mpAreaM2([[0, 0], [0, 8_993], [8_993, 8_993], [8_993, 0]]) - 1_000_000) < 1_000, "a kilometre square");
  assert.deepEqual([mpFold("  Église  Saint-Paul "), mpDiffer("church", "chruch", 2), mpDiffer("bank", "clinic", 2)], ["eglise saint paul", 1, 3]);
  const night = [{ day: 0, open: 1_080, close: 1_920 }], sunday = Date.UTC(2026, 10, 8) / 1000;
  assert.deepEqual([18, 31, 32, 12].map((h) => mpOpen(night, sunday + h * 3_600, 0)), [true, true, false, false]); assert.equal(mpOpen(null, T, 0), null);
});

test("road news passes from phone to phone, and cannot be changed on the way", () => {
  const sign = (s: string) => createHmac("sha256", "k1").update(s).digest("hex"), check = (_k: string, b: string, s: string) => sign(b) === s;
  let w = mpSay("bridge-7", "flood", T, "k1", sign);
  assert.ok(!/lat|lon|place|who/.test(Object.keys(w).join())); assert.equal(mpPass([], { ...w, kind: "jam" }, T, check).why, "changed");
  assert.equal(mpPass([], w, T + 21_600, check).why, "old"); for (let i = 0; i < MAP_REG.mesh.max_hops; i++) w = mpPass([], w, T + i, check).keep!;
  assert.equal(w.hops, 8); assert.equal(mpPass([], w, T + 9, check).why, "too_far"); assert.equal(mpPass([w], { ...w, hops: 1 }, T, check).why, "known");
});

test("nothing is learned from fewer than five vehicles", () => {
  const pass = [8, 9, 10, 12, 20].map((s, i) => ({ road: "r", vehicle: `v${i}`, t: T - i * 60, mms: s * 1_000 }));
  assert.deepEqual(mpFlow(pass, "r", T), { mms: 10_000, vehicles: 5, age_s: 0 }); assert.equal(mpFlow([...pass.slice(1), { ...pass[1]!, t: T }], "r", T), null, "the same one twice is still one");
  assert.equal(mpFlow(pass, "r", T + 900), null);
  const line = Array.from({ length: 11 }, (_, i) => [1_000, i * 900] as LocPlace), drawn = [[0, 0], [0, 9_000]] as LocPlace[], trips = (k: number) => Array.from({ length: k }, (_, i) => ({ vehicle: `v${i}`, line }));
  assert.deepEqual(mpNewRoads(trips(4), [drawn]), []); const found = mpNewRoads(trips(5), [drawn]);
  assert.equal(found.length, 1); assert.deepEqual([found[0]!.vehicles, found[0]!.line.length], [5, 11]); assert.deepEqual(mpNewRoads(trips(9), [line]), [], "a drawn road is not new");
});

test("shared taxis: the usual fare, and where to change", () => {
  const s = (id: string, x: number) => ({ id, at: [0, x * E] as LocPlace }), lines = [{ id: "A", kind: "minibus" as const, name: "A", both_ways: true, stops: [s("x", 0), s("m", 2), s("y", 4)] }, { id: "B", kind: "shared_taxi" as const, name: "B", both_ways: false, stops: [s("m", 2), s("z", 6)] }];
  assert.deepEqual(mpRideTo(lines, "y", "z"), [{ line: "A", from: "y", to: "m", stops: 1 }, { line: "B", from: "m", to: "z", stops: 1 }]); assert.equal(mpRideTo(lines, "z", "x"), null, "B never comes back");
  const rides = [300, 300, 350, 400, 900].map((fare, i) => ({ line: "A", from: "x", to: "y", fare, currency: "XAF", wait_s: i * 60, ride_s: 600, by: `r${i}` }));
  assert.deepEqual(mpUsual(rides, "A", "x", "y", "XAF"), { fare: 350, currency: "XAF", wait_s: 120, ride_s: 600, riders: 5 }); assert.equal(mpUsual(rides.slice(1), "A", "x", "y", "XAF"), null);
});

test("files go out and come back the same, and a bad row is named", () => {
  const rows = [{ name: 'Mama "G" & Co <1>', at: [-1_944_000, 30_062_000] as LocPlace, note: "=2+2" }, { name: "Port", at: [4_051_056, -9_767_869] as LocPlace, note: "a, b\nc" }];
  for (const k of ["csv", "geojson", "gpx", "kml"] as const) assert.deepEqual(mpIn(k, mpOut(k, rows)), { rows, bad: [] }, k);
  assert.ok(mpOut("csv", rows).includes(`"'=2+2"`), "no cell runs as a formula");
  const line = [{ name: "Way", note: "", at: [0, 0] as LocPlace, line: [[0, 0], [1_000, 2_000]] as LocPlace[] }]; for (const k of ["geojson", "gpx", "kml"] as const) assert.deepEqual(mpIn(k, mpOut(k, line)).rows, line, k);
  assert.deepEqual(mpIn("csv", "Name;Lat;Lon\nA;1,5;2,5\nB;95;1\n;1;1\n"), { rows: [{ name: "A", at: [1_500_000, 2_500_000], note: "" }], bad: [{ row: 2, why: "place" }, { row: 3, why: "name" }] });
  assert.equal(mpIn("csv", "a,b\n1,2").why, "columns"); assert.equal(mpIn("geojson", "{").why, "unreadable"); assert.equal(mpIn("kml", "<html>").why, "unreadable");
});

const team = [{ id: "ann", role: "owner" as const }, { id: "bo", role: "staff" as const }];
const live = (tier: "free" | "pro" = "pro", says: "passed" | "please_check" = "passed") => { let t = T, k = 0; const l = new LiveMap([...team], tier, () => t, { digest: (s) => createHash("sha256").update(s).digest("hex"), code: () => `c${++k}`, checked: () => says }); return { l, at: (x: number) => { t = x; } }; };

test("areas: the cheaper price, no-go wins, and nothing is guessed outside", () => {
  const { l } = live(), sq = (a: number, b: number): LocPlace[] => [[a, a], [a, b], [b, b], [b, a]];
  assert.equal(l.addArea({ name: "Near", kind: "delivery", points: sq(0, 100_000), by: "ann" }).why, "price"); assert.equal(l.addArea({ name: "Near", kind: "delivery", points: sq(0, 100_000), price: { minor: 500, currency: "RWF" }, by: "bo" }).why, "not_allowed");
  l.addArea({ name: "Far", kind: "delivery", points: sq(0, 200_000), price: { minor: 1_200, currency: "RWF" }, by: "ann" }); l.addArea({ name: "Near", kind: "delivery", points: sq(0, 100_000), price: { minor: 500, currency: "RWF" }, by: "ann" }); l.addArea({ name: "Base", kind: "no_go", points: sq(10_000, 20_000), by: "ann" });
  const d = (a: number, c = "RWF") => { const x = l.deliverTo([a, a], c); return x.ok ? [x.name, x.minor] : x.why; };
  assert.deepEqual([d(50_000), d(150_000), d(15_000), d(300_000), d(50_000, "USD")], [["Near", 500], ["Far", 1_200], "no_go", "outside", "outside"]);
});

test("sharing ends by itself, stops in one tap, and a meeting needs every yes", () => {
  const { l, at } = live(), s = l.shareMe("ann", 3_600).id!; assert.equal(l.whereIs(s), null); assert.equal(l.iAm(s, "bo", [1, 1]).why, "ended"); l.iAm(s, "ann", [1, 1]); at(T + 60); assert.equal(l.whereIs(s)!.age_s, 60);
  at(T + 3_600); assert.equal(l.whereIs(s), null); assert.ok(!JSON.stringify(l).includes('"at":[1,1]'), "the place is gone too"); assert.equal(l.shareMe("ann", 90_000).why, "how_long");
  const b = l.shareMe("ann", 600).id!; l.iAm(b, "ann", [2, 2]); assert.equal(l.stopMe(b, "bo"), false); assert.ok(l.stopMe(b, "ann")); assert.equal(l.whereIs(b), null);
  const m = l.meet("ann", ["bo", "cy"], 3_600).id!, spots = [{ id: "p", seconds: { ann: 0, bo: 1_500, cy: 1_500 } }, { id: "q", seconds: { ann: 900, bo: 900, cy: 1_000 } }];
  l.meetYes(m, "bo", true); assert.equal(l.meetAt(m, spots).why, "waiting_for_yes"); l.meetYes(m, "cy", true); assert.deepEqual(l.meetAt(m, spots), { ok: true, id: "q", longest_s: 1_000 }); at(T + 7_300); assert.equal(l.meetAt(m, spots).why, "ended");
});

test("claims, protected places, plans, styles, gates and history", () => {
  const { l } = live(), id = l.add({ kind: "shop", name: "Contoso", at: [0, 0], landmark: "Market", by: "bo" }).id!;
  assert.ok(l.claim(id, "contoso", "ann").ok); const w = live("pro", "please_check"); w.l.add({ kind: "shop", name: "X", at: [0, 0], by: "bo" }); assert.equal(w.l.claim("p1", "x", "ann").why, "please_check");
  const code = l.share(id, "ann").code!; l.hide(id, "shelter", "ann"); assert.deepEqual([l.search("contoso", null).length, l.shown().length, l.openLink(code).ok], [0, 0, false]);
  const f = live("free").l; for (let i = 0; i < 250; i++) assert.ok(f.add({ kind: "customer", name: `C${i}`, at: [i * 1_000, 0], by: "bo" }).ok); assert.equal(f.add({ kind: "customer", name: "one more", at: [0, 9_000], by: "bo" }).why, "plan_places");
  assert.ok(f.addPerson("cy", "driver", "ann").ok); assert.equal(f.addPerson("di", "driver", "ann").why, "plan_people"); assert.equal(f.addPerson("di", "driver", "bo").why, "not_allowed");
  assert.deepEqual([f.styleFor(false), f.styleFor(true)], ["standard", "dark"]); f.style.choice = "satellite"; assert.equal(f.styleFor(true), "satellite"); assert.equal(MAP_REG.styles.length, 5);
  const g = live().l; g.add({ kind: "customer", name: "Door", at: [0, 0], by: "bo" }); const near = [0, 90, 100, 110, 5_000].map((x) => [0, x] as LocPlace);
  assert.equal(g.learnGate("p1", near, false).why, "no_consent"); assert.equal(g.learnGate("p1", near, true).why, "not_enough", "one was half a kilometre away"); assert.ok(g.learnGate("p1", [...near, [0, 120]], true).ok); assert.deepEqual(g.place("p1")!.gate, [0, 100]);
  assert.equal(g.change("p1", { name: "New" }, "bo", 1).why, "changed_meanwhile");
  const h = new MpHistory(), day = 86_400; assert.equal(h.keep({ t: 1, place: "a", at: [0, 0] }), false); h.on = true; for (const t of [1, 2, day, day + 5]) h.keep({ t, place: "a", at: [0, 0] }); assert.deepEqual([h.forget({ t: 1 }), h.forget({ day: 1 }), h.items.length, h.forget("all")], [1, 2, 1, 1]);
});

test("one way roads, turns that are not allowed, night, paved only and three ways explained", () => {
  const p = (id: number, x: number, y: number) => ({ id, at: [y * 9_044, x * E] as LocPlace }), net = new MpNet([p(1, 0, 0), p(2, 1, 0), p(3, 1, 1), p(4, 0, 1)], [{ id: "a", a: 2, b: 1, m: 1_000, kind: "street", oneway: true }, { id: "b", a: 1, b: 4, m: 1_000, kind: "street", surface: "dirt" }, { id: "c", a: 4, b: 3, m: 1_000, kind: "street", lit: false, bans: ["d"] }, { id: "d", a: 3, b: 2, m: 1_000, kind: "street" }]);
  const q = { from: 1, to: 2, mode: "car" as const, at: T }; assert.deepEqual(net.route(q), { ok: false, why: "no_way" }, "the last turn is not allowed"); const foot = net.route({ ...q, mode: "walk" }); assert.ok(foot.ok && foot.legs[0]!.road === "a", "on foot against a one way street is fine");
  assert.deepEqual(net.route({ ...q, to: 4, choice: "paved_only" }), { ok: false, why: "no_way" }); assert.ok(net.route({ ...q, to: 4 }).ok); assert.deepEqual(net.route({ ...q, to: 1 }), { ok: false, why: "same_place" }); assert.deepEqual(net.route({ ...q, to: 9 }), { ok: false, why: "no_place" });
  const two = new MpNet([p(1, 0, 0), p(2, 2, 0), p(3, 1, 1)], [{ id: "toll", a: 1, b: 2, m: 2_000, kind: "main", toll: { minor: 100_000, currency: "XAF" } }, { id: "up", a: 1, b: 3, m: 1_400, kind: "main" }, { id: "down", a: 3, b: 2, m: 1_400, kind: "main" }]), ways = two.ways({ ...q, vehicle: { fuel_minor_l: 84_000, currency: "XAF" } });
  // 2 km and 2.8 km at 80 ml a km: 160 and 224 ml at 840 a litre are 13 440 and 18 816; the toll adds 100 000.
  assert.deepEqual(ways.map((w) => [w.legs.length, w.cost!.minor, w.why.includes("fastest"), w.why.includes("cheapest")]), [[1, 113_440, true, false], [2, 18_816, false, true]]);
  assert.deepEqual([...two.reach(1, "car", 90)], [[1, 0], [3, 85]]);                                                         // 1 400 m at 16 666 mm/s: 84 004 ms
  assert.equal(mpNews([{ road: "x", kind: "closed", t: T, by: "boss", checker: true }], T + 1)[0]!.state, "stands");
});

test("a roundabout is one step with its exit, never two small turns", () => {
  const c = (id: number, x: number, y: number) => ({ id, at: [y * 90, x * 90] as LocPlace }), ring = (a: number, b: number) => ({ id: `o${a}`, a, b, m: 30, kind: "main" as const, oneway: true, ring: true }), arm = (a: number, b: number, name: string, more = {}) => ({ id: name, a, b, m: 200, kind: "main" as const, name, ...more });
  // Driving on the left, clockwise from the south: west is the first exit, north the second, east the third.
  const net = new MpNet([c(1, 0, -2), c(2, -2, 0), c(3, 0, 2), c(4, 2, 0), c(11, 0, -20), c(12, -20, 0), c(13, 0, 20), c(14, 20, 0)], [ring(1, 2), ring(2, 3), ring(3, 4), ring(4, 1), arm(11, 1, "South"), arm(2, 12, "West"), arm(3, 13, "North"), arm(4, 14, "East")]), way = (to: number) => { const r = net.route({ from: 11, to, mode: "car", at: T }); assert.ok(r.ok); return net.steps(r).map((s) => [s.do, s.name, s.exit ?? null, s.m]); };
  assert.deepEqual(way(12), [["start", "South", null, 200], ["roundabout", "West", 1, 230], ["arrive", "West", null, 0]]);
  assert.deepEqual(way(14)[1], ["roundabout", "East", 3, 290]);
  const no = new MpNet([...net.nodes.values()], [...net.roads.values()].map((r) => (r.id === "West" ? { ...r, no: ["car" as const] } : r))), r = no.route({ from: 11, to: 13, mode: "car", at: T }); assert.ok(r.ok); assert.equal(no.steps(r, "car")[1]!.exit, 1, "a road a car may not take is not counted");
});

test("a real jump is believed after three positions that agree, a stray one never", () => {
  const net = new MpNet([0, 1, 2, 3].map((i) => ({ id: i, at: [0, i * 40 * E] as LocPlace })), [0, 1, 2].map((i) => ({ id: `r${i}`, a: i, b: i + 1, m: 40_000, kind: "main" as const, name: "Coast Road" }))), g = new MpGuide(net, { from: 0, to: 3, mode: "car", at: T }), fix = (s: number, km: number) => g.fix({ t: T + s, at: [0, Math.round(km * E)], acc_m: 5, speed_mms: 15_000 });
  fix(0, 1); assert.deepEqual(fix(2, 70).doubts, ["jump"]); assert.deepEqual(fix(4, 1.06).doubts, []); assert.ok(Math.abs(fix(6, 1.09).left_m - 118_910) <= 5, "one stray position changes nothing");
  assert.deepEqual([fix(8, 70).doubts, fix(10, 70.03).doubts, fix(12, 70.06).doubts], [["jump"], ["jump"], []]); assert.ok(Math.abs(fix(14, 70.09).left_m - 49_910) <= 10, "120 km less 70.09");
});

test("a rate as people read it becomes right between currencies with and without cents", () => {
  // 1 KES is 11.24 RWF; KES has two digits behind the comma and RWF none. 1,000 KES is 100,000 cents: 100,000 x 11.24 / 100 = 11,240 RWF.
  const r = { num: 1_124, den: 100, t: 1_000, source: "S" };
  assert.equal(mpMoney(100_000, "KES", "RWF", mpMinorRate(r, "KES", "RWF"), 1_000).mine!.minor, 11_240);
  // The other way: 1 RWF is 0.09 KES, so 11,240 RWF is 1,011.60 KES, which is 101,160 cents.
  assert.equal(mpMoney(11_240, "RWF", "KES", mpMinorRate({ ...r, num: 9 }, "RWF", "KES"), 1_000).mine!.minor, 101_160);
  // Dinars have three digits: 1 USD is 0.31 KWD, so 20.00 USD is 6.200 KWD, 6,200 thousandths.
  assert.equal(mpMoney(2_000, "USD", "KWD", mpMinorRate({ ...r, num: 31 }, "USD", "KWD"), 1_000).mine!.minor, 6_200);
});
