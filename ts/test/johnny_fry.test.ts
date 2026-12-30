/** Johnny's tasks for ferries and boats in LynkBooking (blueprint 64.12.12 and the 510 tasks, FRY-01 to FRY-30). On LynkBooking alone. Companies, people, harbours
 *  and prices are invented; every expected figure is worked out by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { bkAt, bkDate, bkMinute } from "../src/booklive.js";
import { LiveLine } from "../src/linelive.js";
import type { LnPerson, LnRoute, LnRules, LnSeat, LnVehicle } from "../src/linelive.js";
import { LineOps } from "../src/lineops.js";
import { sha256, shaHex, shaUtf8 } from "../src/sha256.js";
import { Berths, LiveBoat, btDays, btJoin, btOrder } from "../src/boatlive.js";
import type { BtItem, BtKind, BtShip } from "../src/boatlive.js";

const Z = "Africa/Kigali", PEOPLE = [{ id: "o", role: "owner" }, { id: "m", role: "manager" }, { id: "d", role: "desk" }, { id: "s", role: "staff" }], times = (n: number): number[] => [...Array(n).keys()], H = 3600;
const RULES: LnRules = { cancel: "flexible", late_bp: 5000, moved_bp: 2500, ages: { baby: 0, child: 5000 }, early: null, seasons: [], weekdays: {}, codes: {}, women: "choice", per_person: null, drive_max_min: 540, bags: { free: 2, free_kg: 23, price: { bag: 300, big: 800, bicycle: 1000, motorbike: 4000, goods: 2500 }, most_kg: { bag: 30, big: 60, bicycle: 25, motorbike: 160, goods: 90 }, lost_most: 40000 } };
const seats = (n: number, x: Partial<Record<number, Partial<LnSeat>>> = {}): LnSeat[] => times(n).map((i) => ({ no: String(i + 1), kind: "normal", add: 0, ...x[i + 1] }));
function make(date = "2027-03-01", hour = 6) {
  let now = bkAt(date, hour * 60, Z), n = 0; const L = new LiveLine(PEOPLE, () => now, { code: () => `C${++n}`, digest: (c) => `#${c}` }), O = new LineOps(L);
  /** A line of so many stops, half an hour apart, at 1.00 a stop unless said otherwise. */
  const line = (stops: number, x: Partial<LnRoute> = {}, rules: Partial<LnRules> = {}, gap = 30): string => { const r = L.addRoute({ name: "Line", company: "Hills", currency: "USD", stops: times(stops).map((i) => ({ name: String.fromCharCode(65 + i), min: i * gap, zone: Z })), rules: { ...RULES, ...rules }, fares: [{ from: 0, upto: times(stops).map((i) => i * 100) }], papers: null, ...x }, "o"); assert.ok(r.ok, r.why); return r.id!; };
  const bus = (k: number, x: Partial<LnVehicle> = {}, s: Partial<Record<number, Partial<LnSeat>>> = {}): string => { const r = L.addVehicle({ name: "Bus", owner: "own", seats: seats(k, s), lift: false, hold_kg: 2000, ...x }, "o"); assert.ok(r.ok, r.why); return r.id!; };
  const trip = (route: string, vehicle: string, d = date, minute = 720, driver = `dr${++n}`): string => { const r = L.addTrip({ route, vehicle, driver, date: d, minute }, "o"); assert.ok(r.ok, r.why); return r.id!; };
  /** One booking, paid. Gives the tickets and their codes. */
  const book = (t: string, a: number, z: number, p: readonly Partial<LnPerson>[] = [{}], who = `p${++n}`, x: { source?: "lynkbooking" | "own_link"; payer?: string } = {}): { order: string; ids: string[]; codes: string[] } => { const h = L.hold(t, a, z, p.map((y, i) => ({ who: `${who}.${i}`, age: 30, ...y })), { customer: who, key: `k${++n}`, source: x.source ?? "own_link", ...(x.payer ? { payer: x.payer } : {}) }); assert.ok(h.ok, h.why); const r = h.total ? L.paid(h.id!, h.total, `ref${n}`) : L.agree(h.id!, "d"); assert.ok(r.ok && r.codes, r.why); const ids = L.orders.get(h.id!)!.tickets; return { order: h.id!, ids, codes: ids.map((i) => r.codes![i]!) }; };
  const on = (t: string, code: string, stop = 0): string => L.look({ digest: `#${code}`, trip: t, stop, by: "s", t: now });
  return { L, O, line, bus, trip, book, on, now: () => now, go: (d: string, minute: number): void => { now = bkAt(d, minute, Z); }, pass: (s: number): void => { now += s; } };
}

const SHIP: BtShip = { people: 100, jackets: 1000, infant_jackets: 50, deck_cm: 100000, weight_kg: 1000000, lift: true, cabins: {}, kept: 0 }, T0 = bkAt("2027-03-01", 480, Z);
const item = (ref: string, kind: BtKind = "foot", x: Partial<BtItem> = {}): BtItem => ({ ref, kind, people: 1, infants: 0, cm: 0, kg: 0, ...x });
function sea(t = T0) { let now = t; const S = new LiveBoat(PEOPLE, () => now); return { S, go: (x: number): void => { now = x; }, sail: (id: string, h = 12, ship: Partial<BtShip> = {}, residents = 0) => S.sail(id, { ...SHIP, ...ship }, bkAt("2027-03-01", h * 60, Z), Z, residents) }; }

test("FRY-01 420 people, 62 cars and 9 trucks: inside every limit at once, and nothing above any", () => {
  const w = sea(), full = { people: 420, deck_cm: 42750, weight_kg: 369200 }, a = w.sail("a", 12, full), put = (id: string): void => { for (const i of times(62)) assert.ok(w.S.add(id, item(`c${i}`, "car", { people: 3, cm: 450, kg: 1600 })).ok); for (const i of times(9)) assert.ok(w.S.add(id, item(`t${i}`, "truck", { cm: 1650, kg: 30000 })).ok); for (const i of times(225)) assert.ok(w.S.add(id, item(`f${i}`)).ok); };
  put("a"); assert.deepEqual(w.S.used(a), { people: 420, infants: 0, cm: 42750, kg: 369200, residents: 0 });                                                                       // 62 x 3 + 9 + 225; 279.0 + 148.5 m; 99.2 + 270 t
  assert.equal(w.S.add("a", item("x")).why, "people"); assert.equal(w.S.add("a", item("x", "car", { people: 0, cm: 450, kg: 1600 })).why, "deck"); w.sail("b", 13, { ...full, deck_cm: 99999 }); put("b"); assert.equal(w.S.add("b", item("x", "car", { people: 0, cm: 450, kg: 1600 })).why, "weight");
});
test("FRY-02 two days of storm: 5,300 people and 700 vehicles on later sailings, medicine and food first", () => {
  const w = sea(), gone = times(10).map((i) => `g${i}`); gone.forEach((g, k) => { const s = w.sail(g, 9 + k, { people: 600, deck_cm: 36000 }); for (const i of times(70)) s.items.set(`${g}c${i}`, item(`${g}c${i}`, "car", { people: 3, cm: 450, kg: 1600 })); for (const i of times(320)) s.items.set(`${g}f${i}`, item(`${g}f${i}`)); });
  for (const k of times(10)) w.sail(`n${k}`, 60 + k, { people: 600, deck_cm: 36000 }); const med = new Set(["g9c1", "g9c2", "g8c5"]), r = w.S.storm(gone, (x) => (med.has(x.ref) ? 0 : 1), (x) => Number(x.ref.slice(1).replace(/[cf]/, "0")), "m"); assert.equal(r.without!.length, 0); assert.ok([...med].every((x) => r.plan!.get(x) === "n0"));
  const on = times(10).map((k) => w.S.used(w.S.sailings.get(`n${k}`)!)); assert.deepEqual([on.reduce((n, u) => n + u.people, 0), on.reduce((n, u) => n + u.cm, 0) / 450], [5300, 700]); assert.ok(on.every((u) => u.people <= 600 && u.cm <= 36000)); assert.equal(w.S.storm(gone, () => 1, () => 1, "s").why, "not_allowed");                         // 10 x (70 x 3 + 320) people
});
test("FRY-03 two people more and one missing are found before the ramp closes", () => {
  const w = sea(); w.sail("a"); const list = times(200).map((i) => `p${i}`), on = [...list.slice(1), "x", "y"], r = w.S.closeRamp("a", list, on, "s"); assert.deepEqual([r.ok, r.missing, r.more], [false, ["p0"], ["x", "y"]]); assert.equal(w.S.closeRamp("a", list, on, "s", "go").ok, false); assert.ok(w.S.closeRamp("a", list, list, "s").ok); assert.ok(w.S.closeRamp("a", list, on, "m", "Checked by hand").ok); assert.equal(w.S.log.at(-1)!.why, "Checked by hand");
});
test("FRY-04 the tide moves the arrival by 70 minutes: only what really breaks is asked", () => {
  const at = (h: number, m: number): number => bkAt("2027-03-01", h * 60 + m, Z), plan = [{ ref: "bus", kind: "bus", starts: at(12, 45), needs_min: 15 }, { ref: "ride", kind: "transfer", starts: at(13, 30), needs_min: 10 }, { ref: "hotel", kind: "hotel", starts: at(15, 0), needs_min: 30 }]; assert.deepEqual(LiveBoat.hangs(plan, at(12, 0)), []); assert.deepEqual(LiveBoat.hangs(plan, at(13, 10)), [{ ref: "bus", kind: "bus", by_min: 40 }]);   // 13:10 + 15 is 40 minutes after 12:45
});
test("FRY-05 a car booked as 4.2 m measures 7.9 m at the gate", () => {
  const w = sea(), p = (cm: number): number => cm * 10; w.sail("a", 12, { deck_cm: 1000 }); w.sail("b", 14, { deck_cm: 700 }); w.sail("c", 16, { deck_cm: 1000 }); w.S.add("a", item("car", "car", { cm: 420, kg: 1500 })); assert.deepEqual(w.S.measure("a", "car", 790, p, "s"), { ok: true, pays: 3500, back: 0 });                                       // steps of 50 cm: 8.0 m is 80.00, 4.5 m was 45.00
  w.S.add("a", item("small", "car", { cm: 200, kg: 900 })); const r = w.S.measure("a", "small", 790, p, "s"); assert.deepEqual([r.ok, r.why, r.next], [false, "deck", "c"]); assert.equal(w.S.sailings.get("a")!.items.get("small")!.cm, 200);
});
test("FRY-06 the spare boat has no lift: wheelchair users are named first, with a real other sailing", () => {
  const w = sea(); w.sail("a"); w.sail("near", 13, { lift: false }); w.sail("b", 15); for (const i of times(10)) w.S.add("a", item(`p${i}`)); w.S.add("a", item("w1", "foot", { chair: true })); w.S.add("a", item("w2", "foot", { chair: true })); const r = w.S.swap("a", { ...SHIP, lift: false, people: 9 }, "m"); assert.deepEqual(r.out, [{ ref: "w1", why: "no_lift", other: "b" }, { ref: "w2", why: "no_lift", other: "b" }, { ref: "p9", why: "people", other: "near" }]);
});
test("FRY-07 dangerous goods, animals and people: a forbidden mix is refused at booking", () => {
  const w = sea(); w.sail("a"); w.sail("b"); assert.ok(w.S.add("a", item("gas", "danger", { people: 1, cm: 900, kg: 9000 })).ok); assert.equal(w.S.add("a", item("goat", "animal", { people: 0 })).why, "mix"); assert.ok(w.S.add("b", item("goat", "animal", { people: 1 })).ok); assert.equal(w.S.add("b", item("gas", "danger")).why, "mix"); for (const i of times(24)) assert.ok(w.S.add("a", item(`p${i}`)).ok); assert.equal(w.S.add("a", item("p24")).why, "danger_people");   // at most 25 with dangerous goods
});
test("FRY-08 three thousand residents prove it once, and visitors never take their places", () => {
  const w = sea(bkAt("2027-02-20", 480, Z)); w.sail("a", 12, { people: 300 }, 200); for (const i of times(3000)) w.S.prove(`r${i}`, "2028-02-20", "d"); for (const i of times(100)) assert.ok(w.S.add("a", item(`v${i}`)).ok); assert.equal(w.S.add("a", item("v100")).why, "residents_first"); assert.equal(w.S.add("a", item("v101", "foot", { resident: true })).why, "prove");
  for (const i of times(150)) assert.ok(w.S.add("a", item(`r${i}`, "foot", { resident: true })).ok); w.go(bkAt("2027-02-27", 720, Z)); for (const i of times(50)) assert.ok(w.S.add("a", item(`l${i}`)).ok); assert.equal(w.S.add("a", item("x")).why, "people");                                                                                                  // 100 + 150 + the 50 open two days before = 300
});
test("FRY-09 a fishing village's boat for 12: a right list, a limit and life jackets counted", () => {
  const w = sea(); w.sail("a", 12, { people: 12, jackets: 10, infant_jackets: 0 }); for (const i of times(10)) assert.ok(w.S.add("a", item(`p${i}`)).ok); assert.equal(w.S.add("a", item("p10")).why, "jackets"); w.S.sailings.get("a")!.ship.jackets = 14; w.S.add("a", item("p10")); w.S.add("a", item("p11")); assert.equal(w.S.add("a", item("p12")).why, "people"); assert.equal(w.S.add("a", item("baby", "foot", { people: 0, infants: 1 })).ok, false); assert.equal([...w.S.sailings.get("a")!.items.keys()].length, 12);
});
test("FRY-10 another ship at night: 180 cabins and 90 chairs, everyone the same or better", () => {
  const ranks = ["chair", "inside", "window", "suite"], had = [["chair", 90], ["inside", 100], ["window", 60], ["suite", 20]].flatMap(([k, n]) => times(n as number).map((i) => ({ ref: `${k}${i}`, kind: k as string }))), r = LiveBoat.cabins(had, ranks, { chair: 60, inside: 120, window: 80, suite: 20 }), up = had.filter((x) => r.given.get(x.ref) !== x.kind);
  assert.deepEqual([r.given.size, r.without.length, up.length], [270, 0, 30]); assert.deepEqual([up.filter((x) => r.given.get(x.ref) === "inside").length, up.filter((x) => r.given.get(x.ref) === "window").length], [20, 10]); assert.ok(had.every((x) => ranks.indexOf(r.given.get(x.ref)!) >= ranks.indexOf(x.kind))); assert.equal(LiveBoat.cabins(had, ranks, { chair: 90, inside: 100, window: 60, suite: 19 }).without.length, 1);
});
test("FRY-11 a crossing over the date line: ticket, board and captain read the same", () => {
  const l = bkAt("2027-03-02", 600, "Pacific/Apia"); assert.deepEqual(btDays(l, l + 8 * H, "Pacific/Apia", "Pacific/Pago_Pago"), { leaves: "2027-03-02", arrives: "2027-03-01" }); const w = make("2027-02-20"), t = w.trip(w.line(2, { stops: [{ name: "Apia", min: 0, zone: "Pacific/Apia" }, { name: "Pago Pago", min: 480, zone: "Pacific/Pago_Pago" }] }, { drive_max_min: 900 }), w.bus(20), "2027-03-02", 600);
  assert.equal(w.L.at(t, 0), l); assert.equal(bkDate(w.L.at(t, 1), "Pacific/Pago_Pago"), "2027-03-01"); assert.equal(bkMinute(w.L.at(t, 1), "Pacific/Pago_Pago"), 18 * 60);                                                                                                                                                                                          // 10:00 at +13 is 21:00 the day before in UTC; 8 hours on is 05:00, at -11 it is 18:00
});
test("FRY-12 two berths and three operators: a delay never lets another sell a sailing that cannot leave", () => {
  const b = new Berths(2); for (const [s, f, t] of [["A", 600, 660], ["B", 600, 660], ["C", 660, 720], ["D", 660, 720], ["E", 780, 840]] as const) assert.ok(b.take(s, f, t).ok); assert.equal(b.take("F", 630, 700).why, "no_berth"); assert.deepEqual(b.longer("A", 690), { moved: [], stop: ["C"] }); assert.deepEqual([b.sells("C"), b.sells("D"), b.sells("E")], [false, true, true]); assert.ok(b.take("C", 720, 780).ok); assert.ok(b.sells("C")); const q = new Berths(2); q.take("A", 0, 60); q.take("B", 0, 30); q.take("C", 60, 90); assert.deepEqual(q.longer("A", 70), { moved: ["C"], stop: [] });
});
test("FRY-13 the ship turns back for a sick passenger: every plan is repaired and nobody reads who was ill", () => {
  const w = sea(); w.sail("a"); w.sail("b", 15); for (const i of times(40)) w.S.add("a", item(`p${i}`)); assert.deepEqual(w.S.turnBack("a", "m", "p7 has chest pain"), { ok: true, shown: "turned_back" }); assert.ok(!JSON.stringify(w.S.log).includes("p7") && !JSON.stringify(w.S.log).includes("chest")); const r = w.S.storm(["a"], () => 1, (x) => Number(x.ref.slice(1)), "m"); assert.deepEqual([r.plan!.size, r.without!.length, w.S.used(w.S.sailings.get("b")!).people], [40, 0, 40]);
});
test("FRY-14 a child is still in the waiting hall: the ramp stays open, and crew, hall and family know at once", () => {
  const w = sea(); w.sail("a"); assert.deepEqual(w.S.closeRamp("a", ["mum", "child"], ["mum"], "s").missing, ["child"]); assert.deepEqual(w.S.ashore("a", "child", ["mum"], "s").told, ["crew", "hall", "mum"]); assert.ok(!JSON.stringify(w.S.log).includes("child")); assert.ok(w.S.found("a", "child", "s")); assert.equal(w.S.found("a", "child", "s"), false); assert.ok(w.S.closeRamp("a", ["mum", "child"], ["mum", "child"], "s").ok);
});
test("FRY-15 a day without a network: tickets, weights and lists agree afterwards", () => {
  const r = [...times(300).map((i) => ({ device: `d${i % 3}`, seq: i, what: "ticket" as const, ref: `t${i}`, n: 1, t: i })), ...times(300).map((i) => ({ device: `d${i % 3}`, seq: 1000 + i, what: "aboard" as const, ref: `t${i}`, n: 1, t: 400 + i })), { device: "d0", seq: 2000, what: "weight" as const, ref: "truck", n: 29000, t: 900 }, { device: "d1", seq: 2000, what: "weight" as const, ref: "truck", n: 31000, t: 901 }], j = btJoin([...r, ...r.slice(0, 50)]);
  assert.deepEqual([j.tickets, j.aboard.size, j.weights.get("truck"), j.differ, j.twice], [300, 300, 31000, ["truck"], 50]);
});
test("FRY-16 a truck company's week: 40 places, 31 used, number plates swapped", () => {
  const c = { places: 40, price: 20000, free_bp: 1000, empty_bp: 5000 }, came = [...times(31).map((i) => ({ place: i + 1, plate: `P${i}` })), { place: 3, plate: "OTHER" }, { place: 9, plate: "OTHER2" }]; assert.deepEqual(LiveBoat.week(c, came), { used: 31, empty: 9, free: 4, amount: 670000 });                                                                    // 31 x 200.00 + 5 x 100.00; 10% of 40 may stay empty for free
});
test("FRY-17 tourist tax, harbour fee and fuel charge: the first price holds them all", () => {
  const p = LiveBoat.price({ adults: 2, children: 1, vehicles: 1 }, { adult: 1000, child: 500, vehicle: 4000 }, [{ name: "tax", adult: 200, child: 0, vehicle: 0 }, { name: "harbour", adult: 100, child: 100, vehicle: 500 }, { name: "fuel", adult: 0, child: 0, vehicle: 700 }]); assert.deepEqual([p.lines.map((l) => l.amount), p.total], [[6500, 400, 800, 700], 8400]);
});
test("FRY-18 bought for the wrong direction: turned round, and the freed place goes on sale", () => {
  const w = make(), there = w.trip(w.line(2), w.bus(1)), back = w.trip(w.line(2, { stops: [{ name: "B", min: 0, zone: Z }, { name: "A", min: 30, zone: Z }] }), w.bus(1)), x = w.book(there, 0, 1); assert.equal(w.L.free(there, 0, 1).length, 0); const r = w.L.moveTo(x.ids[0]!, { trip: back, from: 0, to: 1 }, "d"); assert.ok(r.ok && r.code); assert.equal(w.L.free(there, 0, 1).length, 1); assert.deepEqual([w.on(there, x.codes[0]!), w.on(back, r.code!)], ["not_valid", "ok"]); assert.equal(w.L.orders.get(x.order)!.owed_back, 0);
});
test("FRY-19 low water cuts a river route: the part still possible, and a bus for the rest", () => {
  const s = ["A", "B", "C", "D", "E"], u = [0, 300, 700, 1200, 1500]; assert.deepEqual(LiveBoat.lowWater(s, u, 2, "A", "E", 500), { boat: { from: "A", to: "C", price: 700 }, bus: { from: "C", to: "E", price: 500 } }); assert.deepEqual(LiveBoat.lowWater(s, u, 2, "D", "E", 200), { boat: null, bus: { from: "D", to: "E", price: 200 } }); assert.deepEqual(LiveBoat.lowWater(s, u, 2, "A", "B", 500), { boat: { from: "A", to: "B", price: 300 }, bus: null }); assert.deepEqual(LiveBoat.lowWater(s, u, 2, "A", "E", null)!.bus, null);
});
test("FRY-20 a wedding wants the whole boat, and 80 places are sold already", () => {
  const w = sea(); w.sail("a"); for (const i of times(80)) w.S.add("a", item(`p${i}`)); const m = new Map(times(79).map((i) => [`p${i}`, i % 2 ? "moved" as const : "back" as const])); assert.deepEqual(w.S.hire("a", new Map(), "m"), { ok: false, why: "sold", open: 80 }); assert.equal(w.S.hire("a", m, "m").open, 1); assert.equal(w.S.sailings.get("a")!.items.size, 80); m.set("p79", "moved"); assert.ok(w.S.hire("a", m, "m").ok); assert.equal(w.S.add("a", item("x")).why, "hired");
});
test("FRY-21 a light knock between two boats: the records are sealed and no word blames anyone", () => {
  const w = sea(), d = (s: string): string => shaHex(sha256(shaUtf8(s))); w.sail("a"); w.sail("b"); w.S.closeRamp("a", ["x"], ["x"], "s"); const r = w.S.inspect(["a", "b"], d, "m"), n = w.S.log.length; assert.equal(r.shown, "inspection"); assert.equal(w.S.add("b", item("x")).why, "inspection"); w.S.note("found", "a", "s"); assert.equal(w.S.seal(d, n), r.seal); w.S.log[0]!.by = "someone"; assert.notEqual(w.S.seal(d, n), r.seal);
});
test("FRY-22 six whale trips by weather: people move only to days that truly have places", () => {
  const w = sea(); for (const k of times(6)) w.sail(`d${k}`, 12 + 24 * k, { people: 40 }); const fill = (k: number, n: number): void => { for (const i of times(n)) w.S.add(`d${k}`, item(`o${k}.${i}`)); }; for (const i of times(20)) w.S.add("d1", item(`g${i}`, "foot", { people: 2 })); fill(2, 30); fill(3, 40); const r = w.S.storm(["d1"], () => 1, (x) => Number(x.ref.slice(1)), "m"), to = [...r.plan!.values()];
  assert.deepEqual([to.filter((x) => x === "d2").length, to.filter((x) => x === "d3").length, to.filter((x) => x === "d4").length, r.without!.length], [5, 0, 15, 0]);                                                                                                                                                                                            // ten places are five pairs; the next day is full
});
test("FRY-23 a water taxi with 23 stops and nine people: every promised time is kept", () => {
  const min = (a: number, b: number): number => Math.abs(a - b) * 3, rides = times(9).map((i) => ({ ref: `p${i}`, from: i * 2, to: i * 2 + 6, ready: 0, by: (i * 2 + 6) * 3 + 5 })), r = btOrder(rides, 0, 0, 9, min)!; assert.equal(r.ends, 66); for (const x of rides) assert.ok(r.stops.find((s) => s.off.includes(x.ref))!.t <= x.by && r.stops.findIndex((s) => s.on.includes(x.ref)) < r.stops.findIndex((s) => s.off.includes(x.ref)));     // 22 stops of 3 minutes, one way
  assert.equal(btOrder([...rides, { ref: "new", from: 22, to: 0, ready: 0, by: 100 }], 0, 0, 9, min), null); assert.equal(btOrder(rides, 0, 0, 2, min), null);                                                                                                                                                                                                     // the way back alone ends at minute 132; with two places the others would be late
});
test("FRY-24 the tenth crossing in a month costs half: crossings given back leave the count", () => {
  const l = (back: number[]) => times(12).map((i) => ({ ref: `c${i + 1}`, price: 1000, back: back.includes(i + 1) })), a = LiveBoat.tenth(l([3]), 10, 5000), b = LiveBoat.tenth(l([1, 2, 3]), 10, 5000); assert.deepEqual([a.back, a.price.get("c10"), a.price.get("c11")], [1000, 1000, 500]); assert.deepEqual([b.back, [...b.price.values()].filter((p) => p === 500).length], [2500, 0]);                                             // nine are left, so the lower price was not earned: 30.00 - 5.00
});
test("FRY-25 someone books 60 car places to sell them on: seen, and families keep theirs", () => {
  const w = sea(); w.sail("a", 12, { people: 300, deck_cm: 45 * 60 * 10 }); const got = times(60).map((i) => w.S.add("a", item(`r${i}`, "car", { cm: 450, buyer: "one" }))); assert.deepEqual([got.filter((x) => x.ok).length, got.filter((x) => x.why === "please_check").length, w.S.check.get("one")!.length], [4, 56, 56]); for (const i of times(56)) assert.ok(w.S.add("a", item(`f${i}`, "car", { cm: 450, buyer: `family${i}` })).ok); assert.equal(w.S.add("a", item("z", "car", { cm: 450, buyer: "z" })).why, "deck");
});
test("FRY-26 a medical journey on a full ferry: the kept place, the operator's yes and a record", () => {
  const w = sea(); w.sail("a", 12, { people: 50, kept: 2 }); for (const i of times(48)) assert.ok(w.S.add("a", item(`p${i}`)).ok); assert.equal(w.S.add("a", item("x")).why, "people"); assert.equal(w.S.urgent("a", item("ill"), "d", "Doctor's letter").why, "not_allowed"); assert.equal(w.S.urgent("a", item("ill"), "m", " ").why, "reason"); assert.ok(w.S.urgent("a", item("ill", "foot", { people: 2 }), "m", "Doctor's letter").ok); assert.equal(w.S.log.at(-1)!.what, "urgent"); assert.equal(w.S.urgent("a", item("more"), "m", "Again").why, "people");
});
test("FRY-27 fewer life jackets for infants than infants: sales stop at that number", () => {
  const w = sea(); w.sail("a", 12, { infant_jackets: 5 }); for (const i of times(5)) assert.ok(w.S.add("a", item(`f${i}`, "foot", { people: 2, infants: 1 })).ok); assert.equal(w.S.add("a", item("f5", "foot", { people: 2, infants: 1 })).why, "jackets"); assert.ok(w.S.add("a", item("f6", "foot", { people: 2 })).ok);
});
test("FRY-28 a route closes for good: 8,700 tickets back from whoever holds the money", () => {
  const l = [...times(5000).map((i) => ({ ref: `a${i}`, amount: 1200, holder: "operator's partner" })), ...times(3700).map((i) => ({ ref: `b${i}`, amount: 1500, holder: "travel agent" }))], r = LiveBoat.closeRoute([...l, l[0]!]); assert.deepEqual([r.trackers.size, r.by_holder.get("operator's partner"), r.by_holder.get("travel agent")], [8700, { n: 5000, amount: 6000000 }, { n: 3700, amount: 5550000 }]);
});
test("FRY-29 one ticket at three ramps at once, two of them without a network: one gets on", () => {
  const w = make(), t = w.trip(w.line(2), w.bus(9)), c = w.book(t, 0, 1).codes[0]!, look = (by: string, s: number) => ({ digest: `#${c}`, trip: t, stop: 0, by, t: w.now() + s }); const r = w.L.join([look("ramp3", 4), look("ramp1", 2), look("ramp2", 3)]); assert.deepEqual([r.ok, r.copies.map((x) => x.by), r.other.length], [1, ["ramp2", "ramp3"], 0]);
});
test("FRY-30 a season of nine ships and fourteen routes: every total agrees", () => {
  const w = make("2027-02-20"), ship = times(9).map((i) => w.bus(20, { owner: `ship${i}` })), route = times(14).map(() => w.line(2, { fares: [{ from: 0, upto: [0, 1000] }] })), says = new Map<string, { paid: number; back: number }>(); let n = 0;
  for (const d of times(30)) route.forEach((r, k) => { const t = w.trip(r, ship[k % 9]!, `2027-04-${String(d + 1).padStart(2, "0")}`, k < 9 ? 480 : 780); w.O.setCosts(t, { fuel: 1500, tolls: 0, driver: 0, other: 0 }, "d"); for (const i of times(10)) { const b = w.book(t, 0, 1, [{}], `c${n++}`, { source: "lynkbooking" }), o = w.L.orders.get(b.order)!; if (d === 3 && i === 0) { w.L.cancel(b.ids[0]!, "operator", "d"); w.L.refunded(o.id, 1000, `b${n}`); } says.set(o.id, { paid: 1000, back: d === 3 && i === 0 ? 1000 : 0 }); } });
  const y = w.O.year(says), nights = times(30).flatMap((d) => w.O.night(`2027-04-${String(d + 1).padStart(2, "0")}`)), sum = (k: "trips" | "income" | "commission" | "costs" | "owner_gets"): number => nights.reduce((a, x) => a + x[k], 0); assert.deepEqual([y.tickets, y.income, y.commission, y.paid, y.back, y.differ.length], [4200, 4186000, 125580, 4200000, 14000, 0]);   // 30 x 14 x 10 tickets of 10.00, 14 given back; 3% of 41,860.00
  assert.deepEqual([sum("trips"), sum("income"), sum("commission"), sum("costs"), sum("owner_gets")], [420, 4186000, 125580, 630000, 3430420]); assert.equal(new Set(nights.map((x) => x.owner)).size, 9);                                                                                                                                                           // 420 x 15.00 fuel; 41,860.00 - 1,255.80 - 6,300.00
});
