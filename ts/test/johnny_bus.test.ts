/** Johnny's tasks for buses and coaches in LynkBooking (blueprint 64.12.12 and the 510 tasks, BUS-01 to BUS-30). On LynkBooking alone. Companies, people,
 *  roads and prices are invented; every expected figure is worked out by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { bkAt, bkDate, bkMinute } from "../src/booklive.js";
import { LineRush, LiveLine, lnShares } from "../src/linelive.js";
import type { LnPerson, LnRoute, LnRules, LnSeat, LnVehicle } from "../src/linelive.js";
import { LineOps } from "../src/lineops.js";
import { sha256, shaHex, shaUtf8 } from "../src/sha256.js";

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

test("BUS-01 a seat sold in three parts of a 14-stop road: no overlap and no gap that could have been sold", () => {
  const w = make(), t = w.trip(w.line(14), w.bus(49)); for (const [a, z] of [[0, 3], [3, 7], [7, 13]] as const) w.book(t, a, z, [{ seat: "12" }]); assert.equal(w.L.hold(t, 2, 4, [{ who: "x", age: 30, seat: "12" }], { customer: "x", key: "x", source: "own_link" }).why, "taken");
  for (const [a, z] of [[7, 13], [0, 3], [3, 7]] as const) for (const _ of times(48)) w.book(t, a, z);                                                              // 48 more of each part, whichever came first: 3 x 49 = 147 people on 49 seats
  assert.equal(w.L.aboard(t).length, 147); for (const i of times(13)) assert.equal(w.L.free(t, i, i + 1).length, 0); for (const s of times(49)) { const l = [...w.L.onSeat(t, String(s + 1))].sort((x, y) => x.from - y.from); assert.deepEqual(l.map((x) => [x.from, x.to]), [[0, 3], [3, 7], [7, 13]]); }
});
test("BUS-02 eighteen sellers and four seats, two of them without a network: four tickets stand, the rest are helped", () => {
  const w = make(), r = w.line(4), v = w.bus(10), t = w.trip(r, v), later = w.trip(r, w.bus(10), "2027-03-01", 840); for (const _ of times(6)) w.book(t, 0, 3); const at = w.now(); w.pass(60); const got = times(16).map((i) => w.L.hold(t, 0, 3, [{ who: `a${i}`, age: 30 }], { customer: `a${i}`, key: `a${i}`, source: "agent" })); assert.equal(got.filter((x) => x.ok).length, 4); for (const g of got) if (g.ok) w.L.paid(g.id!, g.total!, `c${g.id}`);
  const j = w.L.joinSales(["y", "z"].map((k, i) => ({ key: k, trip: t, from: 0, to: 3, people: [{ who: k, age: 30, seat: String(7 + i) }], customer: k, t: at + i, amount: 300 }))); assert.deepEqual([j.stand, j.other_seat, j.told], [[], [], [{ key: "y", next: later }, { key: "z", next: later }]]);   // 6 + 4 = 10 seats
  assert.equal(w.L.aboard(t).length, 10); assert.equal(w.L.aboard(t).length + w.L.free(t, 0, 3).length, 10);
});
test("BUS-03 a holiday rush: a fair order anyone can work out again, and nothing for machines", () => {
  const d = (s: string): string => shaHex(sha256(shaUtf8(s))), a = new LineRush(1000, "seed-7", d), b = new LineRush(1000, "seed-7", d), people = times(3000).map((i) => `p${i}`);
  for (const p of people) a.come(p, `phone-${p}`, 900 + (Number(p.slice(1)) % 90), 2500); for (const p of [...people].reverse()) b.come(p, `phone-${p}`, 990, 2500); for (const i of times(500)) a.come(`bot${i}`, "farm", 990, 2500); assert.equal(a.come("quick", "q", 995, 40), "please_check");
  assert.deepEqual(a.draw(), b.draw()); const first = a.turn(1000); assert.ok(first.every((x) => x.startsWith("p"))); assert.equal(a.look.length, 501); assert.notDeepEqual(first.slice(0, 5), people.slice(0, 5));                                            // 500 on one device and one too fast
  a.come("late", "own", 1001, 2000); assert.equal(a.before("late"), 2000); a.real("quick"); assert.equal(a.before("quick"), 2001);                                                       // 3,000 less the 1,000 served
});
test("BUS-04 a bus breaks down with 47 on board and 9 waiting, and the new one has 45 seats: a rule anyone can read", () => {
  const w = make(), r = w.line(4), t = w.trip(r, w.bus(56)), next = w.trip(r, w.bus(60), "2027-03-01", 840), fam = w.book(t, 0, 3, [{}, { age: 6 }]), rest = times(45).map(() => w.book(t, 0, 3)), wait = times(9).map(() => w.book(t, 1, 3)); w.go("2027-03-01", 720); for (const x of [fam, ...rest]) for (const c of x.codes) assert.equal(w.on(t, c), "ok");
  w.pass(40 * 60); const s = w.L.swap(t, w.bus(45), "d", 1); assert.ok(s.ok, s.why); assert.equal(s.kept!.length, 45); assert.ok(fam.ids.every((i) => s.kept!.includes(i)));                    // the family first, then those on board by who booked first: 2 + 43
  assert.deepEqual(s.left!.map((x) => x.ticket), [...rest.slice(43).flatMap((x) => x.ids), ...wait.flatMap((x) => x.ids)]); assert.ok(s.left!.every((x) => x.next === next)); for (const x of s.left!) assert.ok(w.L.leftOut(x.ticket, "next", "d").ok); assert.equal(w.L.aboard(next).length, 11); assert.equal(w.L.aboard(t).length, 45); assert.ok(w.L.aboard(next).every((x) => x.from === 1));
});
test("BUS-05 53 seats become 49: the last four who booked move, and get what the rule says", () => {
  const w = make(), r = w.line(4, { fares: [{ from: 0, upto: [0, 500, 1200, 2000] }] }), t = w.trip(r, w.bus(53)), all = times(53).map((i) => { w.pass(1); return w.book(t, 0, 3, [{}], `q${i}`); }); w.trip(r, w.bus(20), "2027-03-01", 900); w.go("2027-03-01", 660); const s = w.L.swap(t, w.bus(49), "d");
  assert.deepEqual(s.left!.map((x) => [x.ticket, x.on_top]), all.slice(49).map((x) => [x.ids[0], 500])); const a = w.L.leftOut(s.left![0]!.ticket, "next", "d"), b = w.L.leftOut(s.left![1]!.ticket, "back", "d"); assert.deepEqual([a.ok, a.on_top, b.owed_back, b.on_top], [true, 500, 2000, 500]);      // a quarter of 20.00
});
test("BUS-06 a border bus with 12 nations: papers named before paying, the same list on both sides", () => {
  const w = make(), nations = times(12).map((i) => `N${i}`), papers = Object.fromEntries(nations.map((n, i) => [n, i < 6 ? ["id"] : i < 10 ? ["passport"] : ["passport", "visa"]])), t = w.trip(w.line(4, { papers, stops: times(4).map((i) => ({ name: `S${i}`, min: i * 30, zone: Z, country: i < 2 ? "X" : "Y" })) }), w.bus(49));
  const ask = (nation: string, have: string[], z = 3) => w.L.hold(t, 0, z, [{ who: nation, age: 40, nation, papers: have }], { customer: nation, key: `${nation}${have.length}${z}`, source: "own_link" }); assert.deepEqual([ask("N11", ["passport"]).missing, ask("N7", ["id"]).missing, ask("", []).missing], [["visa"], ["passport"], ["nation"]]); assert.ok(ask("N11", ["passport"], 1).ok);   // a stretch inside one country needs none
  for (const [i, n] of nations.entries()) { const h = ask(n, papers[n]!); assert.ok(h.ok, h.why); w.L.paid(h.id!, 300, `b${i}`); } assert.deepEqual(w.O.border(t, 1), w.O.border(t, 2)); assert.equal(new Set(w.O.border(t, 1).map((x) => x.nation)).size, 12);
});
test("BUS-07 fares rise by 8% at midnight: sold tickets and running holds keep their price", () => {
  const w = make("2027-03-01", 23), r = w.line(2, { fares: [{ from: 0, upto: [0, 2500] }] }), t = w.trip(r, w.bus(49), "2027-03-05"), sold = w.book(t, 0, 1); w.go("2027-03-01", 23 * 60 + 55); const mid = bkAt("2027-03-02", 0, Z); assert.ok(w.L.setFares(r, mid, [0, 2700], "m").ok);                       // 25.00 x 1.08 = 27.00
  const h = w.L.hold(t, 0, 1, [{ who: "x", age: 30 }], { customer: "x", key: "x", source: "own_link" }); w.go("2027-03-02", 3); assert.ok(w.L.paid(h.id!, 2500, "p").codes); assert.equal(w.L.price(t, 0, 1, { age: 30 }, 0).total, 2700); assert.equal(w.L.tickets.get(sold.ids[0]!)!.price, 2500); assert.equal(w.L.setFares(r, 5, [0, 1], "m").why, "fare");
});
test("BUS-08 a mother, a baby on her lap, two children, and a father abroad who pays", () => {
  const w = make(), t = w.trip(w.line(2, { fares: [{ from: 0, upto: [0, 3000] }] }), w.bus(49)), b = w.book(t, 0, 1, [{ age: 34 }, { age: 1, lap: true }, { age: 4 }, { age: 8 }], "mother", { payer: "father" }), o = w.L.orders.get(b.order)!;
  assert.deepEqual(o.tickets.map((k) => w.L.tickets.get(k)!.price).sort((x, y) => y - x), [3000, 1500, 1500, 0]); assert.deepEqual([o.total, o.payer, o.customer, w.L.free(t, 0, 1).length], [6000, "father", "mother", 46]);                                      // 30.00 + 2 x 15.00; three seats, not four
  assert.equal(w.L.hold(t, 0, 1, [{ who: "b", age: 1, lap: true }], { customer: "b", key: "b", source: "own_link" }).why, "lap");
});
test("BUS-09 nine hours without a network: every ticket checked once, copies refused", () => {
  const w = make(), t = w.trip(w.line(12, {}, {}, 45), w.bus(49)), all = times(11).map((i) => w.book(t, i, i + 1)), pocket = w.L.pocket(t); assert.equal(pocket.length, 11); assert.ok(pocket.every((p) => Object.keys(p).join() === "digest,from,to,seat"));
  const looks = all.map((b, i) => ({ digest: `#${b.codes[0]}`, trip: t, stop: i, by: "driver", t: w.now() + i * 2700 })), copy = { ...looks[4]!, by: "second", t: looks[4]!.t + 60 }; const r = w.L.join([copy, ...looks].reverse()); assert.deepEqual([r.ok, r.copies, r.other], [11, [copy], []]); assert.equal(w.L.join(looks).ok, 11);   // the same list again changes nothing
});
test("BUS-10 a stop closed by a flood: all 63 are told and choose", () => {
  const w = make(), r = w.line(5), trips = [600, 720, 840].map((m) => w.trip(r, w.bus(49), "2027-03-02", m)), all = trips.flatMap((t) => [...times(14).map(() => w.book(t, 0, 2)), ...times(7).map(() => w.book(t, 2, 4))]); for (const t of trips) w.book(t, 0, 4);
  const c = w.L.closeStop(r, 2, bkAt("2027-03-02", 0, Z), bkAt("2027-03-03", 0, Z), "d"); assert.equal(c.told!.length, 63); assert.equal(all.length, 63); assert.deepEqual([...new Set(c.told!.map((x) => `${x.end}${x.other}`))].sort(), ["from3", "to3"]); assert.equal(w.L.hold(trips[0]!, 0, 2, [{ who: "x", age: 30 }], { customer: "x", key: "x", source: "own_link" }).why, "stop_closed");
  const [a, b] = [c.told!.find((x) => x.end === "to")!, c.told!.find((x) => x.end === "from")!]; assert.ok(w.L.otherStop(a.ticket, 3, "d").ok); assert.deepEqual([w.L.tickets.get(a.ticket)!.to, w.L.tickets.get(a.ticket)!.price], [3, 200]);                                               // a stop further costs nothing more
  assert.equal(w.L.otherStop(b.ticket, 3, "d").owed_back, 100); assert.equal(w.L.otherStop(c.told![5]!.ticket, null, "d").owed_back, 200);                                                                                                                                          // one stop less gives 1.00 back; the other gets all of it
});
test("BUS-11 120 buses of 8 owners settled the same night", () => {
  const w = make(), r = w.line(2, { fares: [{ from: 0, upto: [0, 1500] }] }); for (const i of times(120)) { const t = w.trip(r, w.bus(49, { owner: `own${i % 8}` })); for (const k of times(4)) w.book(t, 0, 1, times(10).map(() => ({})), `g${i}.${k}`, k ? {} : { source: "lynkbooking" }); w.O.setCosts(t, { fuel: 12000, tolls: 1500, driver: 5000, other: 0 }, "d"); }
  const n = w.O.night("2027-03-01"); assert.equal(n.length, 8); for (const x of n) assert.deepEqual(x, { owner: x.owner, trips: 15, income: 900000, commission: 6750, costs: 277500, owner_gets: 615750 });                       // 15 x 40 x 15.00; 3% of 15 x 10 x 15.00 = 67.50; 15 x 185.00; the rest 6,157.50
});
test("BUS-12 six people without a ticket: the gap is shown and nobody is accused", () => {
  const w = make(), t = w.trip(w.line(4), w.bus(49)), all = times(20).map(() => w.book(t, 0, 3)); w.go("2027-03-01", 720); for (const b of all) w.on(t, b.codes[0]!); const c = w.O.count(t, [20, 26, 26], 5000, 5600); assert.deepEqual([c.parts.map((p) => p.more), c.most, c.cash_gap, c.please_check], [[0, 6, 6], 6, 600, true]);
  assert.deepEqual(w.O.count(t, [20, 20, 20], 5600, 5600).please_check, false); assert.doesNotMatch(JSON.stringify(c), /theft|stole|fraud/);
});
test("BUS-13 the first bus is late: with one ticket the next seat is free, with two it is not owed", () => {
  const w = make("2027-03-01", 4), a = w.line(2, { stops: [{ name: "A", min: 0, zone: Z }, { name: "B", min: 60, zone: Z }] }), b = w.line(2, { stops: [{ name: "B", min: 0, zone: Z }, { name: "C", min: 60, zone: Z }] }), t1 = w.trip(a, w.bus(9), "2027-03-01", 330), t2 = w.trip(b, w.bus(9), "2027-03-01", 420), t3 = w.trip(b, w.bus(9), "2027-03-01", 540);
  const one = w.book(t1, 0, 1), two = w.book(t2, 0, 1), alone = w.book(t2, 0, 1); assert.ok(w.L.oneTicket(one.ids[0]!, two.ids[0]!).ok); assert.equal(w.L.missed(two.ids[0]!, "d").why, "not_gone"); w.L.trips.get(t1)!.late_s = 45 * 60; w.go("2027-03-01", 435);                            // arrives 07:15 for the 07:00
  const m = w.L.missed(two.ids[0]!, "d"); assert.ok(m.ok, m.why); assert.equal(w.L.tickets.get(m.id!)!.trip, t3); assert.equal(w.L.due(w.L.orders.get(two.order)!), 100); assert.equal(w.L.missed(alone.ids[0]!, "d").why, "not_ours");
});
test("BUS-14 a night bus over midnight and a clock change: the right date and hour everywhere", () => {
  const P = "Europe/Paris", w = make("2027-03-20"), t = w.trip(w.line(3, { stops: [{ name: "Lyon", min: 0, zone: P }, { name: "Dijon", min: 200, zone: P }, { name: "London", min: 600, zone: "Europe/London" }] }, { drive_max_min: 700 }), w.bus(49), "2027-03-27", 23 * 60);
  assert.deepEqual(times(3).map((i) => { const z = i < 2 ? P : "Europe/London"; return [bkDate(w.L.at(t, i), z), bkMinute(w.L.at(t, i), z)]; }), [["2027-03-27", 1380], ["2027-03-28", 200], ["2027-03-28", 540]]);   // 23:00 + 3 h 20 is 02:20, which does not exist that night: 03:20. 23:00 in Paris is 22:00 UTC; + 10 h = 08:00 UTC = 09:00 in London, on summer time since 01:00
});
test("BUS-15 a school contract: 1,200 pupils, one bill, passes for their own lines and days", () => {
  const w = make("2027-05-20"), r = w.line(2), other = w.line(2), c = w.O.contract({ company: "School", routes: [r], weekdays: [0, 1, 2, 3, 4], off: ["2027-06-10", "2027-06-11"], from: "2027-06-01", to: "2027-07-31", day_price: 50, people: times(1200).map((i) => `s${i}`) }, "m").id!;
  assert.deepEqual(w.O.bill(c, "2027-06"), { days: 20, people: 1200, amount: 1_200_000 });                                                                                                                                                               // June 2027 has 22 weekdays, 2 are off; 20 x 1,200 x 0.50
  assert.ok(w.O.ride(c, "s7", w.trip(r, w.bus(9), "2027-06-02")).ok); assert.deepEqual([w.O.ride(c, "s7", w.trip(other, w.bus(9), "2027-06-02")).why, w.O.ride(c, "s7", w.trip(r, w.bus(9), "2027-06-05")).why, w.O.ride(c, "s7", w.trip(r, w.bus(9), "2027-06-10")).why, w.O.ride(c, "x", w.trip(r, w.bus(9), "2027-06-03")).why], ["other_route", "not_today", "not_today", "not_valid"]);
});
test("BUS-16 two bags free, seven more, a motorbike and a fridge: the bus is never overloaded", () => {
  const w = make(), t = w.trip(w.line(3), w.bus(49, { hold_kg: 480 })), b = w.book(t, 0, 2), id = b.ids[0]!, bags = times(9).map(() => w.O.addBag(id, "bag", 20, "d")); assert.deepEqual(bags.map((x) => x.price), [0, 0, 300, 300, 300, 300, 300, 300, 300]);
  assert.equal(w.O.addBag(id, "bag", 31, "d").why, "too_heavy"); assert.equal(w.O.addBag(id, "motorbike", 150, "d").price, 4000); assert.equal(w.O.addBag(id, "goods", 80, "d").price, 2500); assert.equal(w.O.load(t, 0, 2), 410);                                                   // 9 x 20 + 150 + 80
  assert.equal(w.O.addBag(id, "goods", 71, "d").why, "no_room"); assert.equal(w.L.due(w.L.orders.get(b.order)!), 200 + 2100 + 4000 + 2500); assert.equal(new Set([...w.O.bags.values()].map((x) => x.tag)).size, 11);
});
test("BUS-17 a bag lost between three buses: who had it last, and a claim with a second person", () => {
  const w = make(), t = w.trip(w.line(3), w.bus(49)), b = w.O.addBag(w.book(t, 0, 2).ids[0]!, "big", 40, "d").id!; assert.equal(w.O.hand(b, "loaded", "s", "A").why, "step"); for (const [s, p] of [["taken", "A"], ["loaded", "A"], ["moved", "B"], ["loaded", "B"], ["moved", "C"]] as const) { w.pass(600); assert.ok(w.O.hand(b, s, "s", p).ok, s); }
  assert.deepEqual([w.O.lastHand(b)!.step, w.O.lastHand(b)!.place, w.O.lastHand(b)!.by], ["moved", "C", "s"]); assert.equal(w.O.claim(b, 65000, "d").pays, 40800); assert.equal(w.O.claimYes(b, "d").why, "not_allowed"); assert.ok(w.O.claimYes(b, "m").ok); assert.equal(w.O.claim(b, 1, "d").ok, false);   // at most 400.00, and the 8.00 paid for the bag
});
test("BUS-18 a wheelchair user keeps the lift: a bus without one is refused before the change", () => {
  const w = make(), r = w.line(3), t = w.trip(r, w.bus(20, { lift: true }, { 1: { kind: "wheelchair" } })), b = w.book(t, 0, 2, [{ chair: true }]); w.book(t, 0, 2); assert.equal(w.L.tickets.get(b.ids[0]!)!.seat, "1"); const before = w.L.trips.get(t)!.vehicle, s = w.L.swap(t, w.bus(49), "d"); assert.deepEqual([s.why, s.who], ["no_lift", b.ids]); assert.equal(w.L.trips.get(t)!.vehicle, before); assert.equal(w.L.aboard(t).length, 2);
  assert.ok(w.L.swap(t, w.bus(15, { lift: true }, { 3: { kind: "wheelchair" } }), "d").ok); assert.equal(w.L.tickets.get(b.ids[0]!)!.seat, "3"); assert.equal(w.L.hold(t, 0, 2, [{ who: "z", age: 40, chair: true }], { customer: "z", key: "z", source: "own_link" }).why, "needs_place");
});
test("BUS-19 seats for women: by law never open to men, by choice only half an hour before", () => {
  const at = (women: "law" | "choice") => { const w = make(), t = w.trip(w.line(2, {}, { women }), w.bus(4, {}, { 1: { kind: "women" }, 2: { kind: "women" } })); w.book(t, 0, 1); w.book(t, 0, 1); const man = (k: string, seat?: string) => w.L.hold(t, 0, 1, [{ who: k, age: 30, ...(seat ? { seat } : {}) }], { customer: k, key: k, source: "own_link" }); return { w, t, man }; };
  const law = at("law"), own = at("choice"); assert.deepEqual([law.man("a", "1").why, law.man("b").why, own.man("a").why], ["women", "full", "full"]); law.w.book(law.t, 0, 1, [{ woman: true }, { woman: true }]); own.w.book(own.t, 0, 1, [{ woman: true }]); law.w.go("2027-03-01", 700); own.w.go("2027-03-01", 700); assert.equal(law.man("c").why, "full"); assert.ok(own.man("c").ok);   // 11:40 for 12:00
});
test("BUS-20 a strike stops 210 trips: other companies' seats go first to those who must travel today", () => {
  const w = make(), r = w.line(2), q = w.line(2, { company: "Lakes" }), stopped = times(210).map((i) => w.trip(r, w.bus(4), "2027-03-01", 600 + i)), all = stopped.map((t) => w.book(t, 0, 1).ids[0]!), other = times(3).map((i) => w.trip(q, w.bus(20), "2027-03-01", 1000 + i * 10)); for (const t of stopped) assert.equal(w.L.cancelTrip(t, "m").people!.length, 1);
  const must = new Set(all.slice(150, 190)), out = w.L.rescue(all, must, bkAt("2027-03-02", 0, Z), "d"); assert.equal(out.placed.length, 60); assert.equal(out.waiting.length, 150); assert.ok([...must].every((k) => out.placed.some((p) => p.ticket === k))); assert.deepEqual(out.placed.slice(40).map((p) => p.ticket), all.slice(0, 20)); assert.ok(other.every((t) => w.L.aboard(t).length === 20));   // 40 who must, then the first 20 who booked
});
test("BUS-21 one pass, two brothers, two buses, one without a network: one trip each and never below nothing", () => {
  const w = make(), r = w.line(2), [a, b, c] = [1, 2, 3].map((i) => w.trip(r, w.bus(9), "2027-03-01", 700 + i * 60)) as [string, string, string], p = w.L.sellPass("ann", 10, 5000, "d").id!; assert.equal(w.L.usePass(p, a, "one").left, 9); assert.equal(w.L.usePass(p, b, "two").left, 8); assert.equal(w.L.usePass(p, a, "one").left, 8);                     // the same look sent twice
  w.L.passes.get(p)!.left = 1; assert.ok(w.L.usePass(p, c, "one").ok); assert.deepEqual([w.L.usePass(p, c, "two").why, w.L.passes.get(p)!.left, w.L.passes.get(p)!.over.length], ["empty", 0, 1]);
});
test("BUS-22 a pilgrimage: 85 buses from 19 towns, every group whole", () => {
  const towns = times(19).map((i) => ({ town: `T${i}`, groups: times(i < 9 ? 5 : 4).flatMap((k) => [{ name: `T${i}a${k}`, n: 30 }, { name: `T${i}b${k}`, n: 19 }]) })), g = LineOps.groups(towns, 49); assert.equal(g.buses.length, 85); assert.ok(g.buses.every((b) => b.n === 49 && b.groups.every((x) => x.startsWith(b.town))));                            // 9 x 5 + 10 x 4 = 85, each 30 + 19
  assert.equal(g.buses.flatMap((b) => b.groups).length, 170); assert.deepEqual(LineOps.groups([{ town: "X", groups: [{ name: "big", n: 50 }] }], 49).too_large, ["big"]);
});
test("BUS-23 two companies take each other's tickets: the month settled to the cent", () => {
  const w = make(), l = [...times(311).map(() => ({ sold_by: "A", carried_by: "B", price: 1250, travelled: true })), ...times(207).map(() => ({ sold_by: "B", carried_by: "A", price: 1390, travelled: true })), { sold_by: "A", carried_by: "B", price: 1250, travelled: false }, { sold_by: "A", carried_by: "A", price: 900, travelled: true }];
  assert.deepEqual(w.O.between("A", "B", l, 500), { a_owes: 369157, b_owes: 273240, net: { from: "A", to: "B", amount: 95917 } });                                                                                                      // 5% of 12.50 is 0.63 (0.625 up): 311 x 11.87; 5% of 13.90 is 0.70: 207 x 13.20
});
test("BUS-24 a traveller dies on the way: care, no message ever, the rest of the fare to whoever paid", () => {
  const w = make(), t = w.trip(w.line(5), w.bus(1)), b = w.book(t, 0, 4, [{ who: "gran", age: 80 }], "son"), tag = w.O.addBag(b.ids[0]!, "bag", 12, "d").tag!; w.go("2027-03-01", 720); w.on(t, b.codes[0]!); const r = w.O.died(b.ids[0]!, 1, "m"); assert.deepEqual([r.owed_back, r.luggage, w.O.mayWrite("gran"), w.O.mayWrite("son")], [300, [tag], false, true]);   // three of four stops
  assert.equal(w.L.free(t, 1, 4).length, 1); assert.equal(w.O.died(b.ids[0]!, 1, "d").ok, false);
});
test("BUS-25 the police ask for one record: only that one, with a paper and a second person", () => {
  const w = make(), t = w.trip(w.line(3), w.bus(9)), a = w.book(t, 0, 2, [{ who: "ann" }]), b = w.book(t, 0, 2, [{ who: "bob" }]); assert.equal(w.O.ask("Police", "", a.ids[0]!, "d").why, "no_paper"); const id = w.O.ask("Police", "order 88", a.ids[0]!, "d").id!; assert.equal(w.O.open(id, "d"), null); assert.equal(w.O.askYes(id, "d").ok, false); assert.ok(w.O.askYes(id, "m").ok);
  const x = w.O.open(id, "d")!; assert.deepEqual([x.who, x.from, x.to], ["ann", "A", "C"]); assert.doesNotMatch(JSON.stringify(x), /bob/); assert.equal(w.O.asked.get(id)!.opened.length, 1); void b;
});
test("BUS-26 a bus leaves 20 minutes early: 14 people left behind are named and made whole", () => {
  const w = make(), r = w.line(3), t = w.trip(r, w.bus(49)), later = w.trip(r, w.bus(49), "2027-03-01", 800), on = times(10).map(() => w.book(t, 0, 2)), off = times(14).map(() => w.book(t, 0, 2)); w.go("2027-03-01", 700); for (const b of on) w.on(t, b.codes[0]!); const x = w.O.leftAt(t, 0, w.now(), "s"); assert.deepEqual([x.early_min, x.behind], [20, off.flatMap((b) => b.ids)]);
  const a = w.O.makeWhole(x.behind![0]!, "next", "d"), b = w.O.makeWhole(x.behind![1]!, "back", "d"); assert.deepEqual([w.L.tickets.get(a.id!)!.trip, a.on_top, b.owed_back, b.on_top], [later, 50, 200, 50]); assert.equal(w.O.makeWhole(on[0]!.ids[0]!, "back", "d").ok, false);
});
test("BUS-27 a basic phone loses the network and tries twice more: one seat, one payment", () => {
  const w = make(), t = w.trip(w.line(2), w.bus(9)), ask = () => w.L.hold(t, 0, 1, [{ who: "u", age: 30 }], { customer: "u", key: "ussd-1", source: "lynkbooking" }), ids = [ask().id, ask().id, ask().id]; assert.equal(new Set(ids).size, 1); for (const _ of times(3)) assert.ok(w.L.paid(ids[0]!, 100, "momo-9").ok); const o = w.L.orders.get(ids[0]!)!; assert.deepEqual([w.L.paidIn(o), o.owed_back, w.L.aboard(t).length], [100, 0, 1]);
});
test("BUS-28 season, day, seat, age, early booking and a code on one ticket: rounded once", () => {
  const w = make("2027-07-01"), t = w.trip(w.line(2, { fares: [{ from: 0, upto: [0, 3750] }] }, { seasons: [{ from: "2027-08-01", to: "2027-08-31", bp: 12500 }], weekdays: { 4: 11000 }, early: { days: 21, bp: 1000 }, codes: { SUN: 1500 } }), w.bus(9, {}, { 1: { add: 450 } }), "2027-08-06"), p = w.L.price(t, 0, 1, { age: 9 }, 450, "SUN");
  assert.deepEqual([p.base, p.shares.map((s) => s.what), p.total], [4200, ["season", "day", "age", "early", "code"], 2209]);                                                                     // 42.00 x 1.25 x 1.10 x 0.50 x 0.90 x 0.85 = 22.0894 (6 August 2027 is a Friday)
  assert.equal(lnShares(1, [5000]), 1); assert.equal(lnShares(3333, [3333, 3333]), 370);                                                                                                         // 3,333 x 0.11108889 = 370.26
});
test("BUS-29 two half-empty buses made one, or refused with the reason", () => {
  const w = make(), r = w.line(4), a = w.trip(r, w.bus(20), "2027-03-01", 740), b = w.trip(r, w.bus(20), "2027-03-01", 720); for (const _ of times(8)) w.book(a, 0, 3); const nine = times(9).map(() => w.book(b, 0, 3)); assert.equal(w.O.joinTrips(a, b, 10, "d").why, "too_far");
  const q = w.line(2, { stops: [{ name: "D", min: 0, zone: Z }, { name: "E", min: 60, zone: Z }] }), on = w.trip(q, w.bus(9), "2027-03-01", 820), link = w.book(on, 0, 1); w.L.oneTicket(nine[0]!.ids[0]!, link.ids[0]!); const no = w.O.joinTrips(a, b, 30, "d"); assert.deepEqual([no.why, no.who], ["connection", nine[0]!.ids]);   // arriving 13:50 for the 13:40
  w.L.cancel(link.ids[0]!, "operator", "d"); const j = w.O.joinTrips(a, b, 30, "d"); assert.ok(j.ok, j.why); assert.deepEqual([w.L.aboard(a).length, w.L.aboard(b).length, w.L.trips.get(b)!.state], [17, 0, "joined"]); const c = w.trip(r, w.bus(9), "2027-03-01", 730); for (const _ of times(4)) w.book(c, 0, 3); assert.equal(w.O.joinTrips(a, c, 30, "d").why, "full"); assert.equal(w.L.aboard(c).length, 4);
  assert.equal(w.L.addTrip({ route: w.line(2, {}, {}, 400), vehicle: w.bus(9), driver: "dd", date: "2027-03-01", minute: 0 }, "o").ok, true); assert.equal(w.L.addTrip({ route: w.line(2, {}, {}, 150), vehicle: w.bus(9), driver: "dd", date: "2027-03-01", minute: 700 }, "o").why, "driver_hours");              // 400 + 150 is over 540
});
test("BUS-30 a year of tickets agrees with the partner's statement, and one wrong line is named", () => {
  const w = make("2027-01-01"), r = w.line(2, { fares: [{ from: 0, upto: [0, 1250] }] }), st = new Map<string, { paid: number; back: number }>(); for (const m of times(12)) for (const k of times(4)) { const t = w.trip(r, w.bus(50), `2027-${String(m + 1).padStart(2, "0")}-15`, 720 + k); for (const g of times(5)) { const b = w.book(t, 0, 1, times(10).map(() => ({})), `y${m}.${k}.${g}`, g < 2 ? { source: "lynkbooking" } : {}); st.set(b.order, { paid: 12500, back: 0 }); if (g === 4 && m) { const c = w.L.cancel(b.ids[0]!, "customer", `y${m}.${k}.${g}`); w.L.refunded(b.order, c.owed_back!, `r${b.order}`); st.set(b.order, { paid: 12500, back: 1250 }); } } }
  const y = w.O.year(st); assert.deepEqual([y.tickets, y.income, y.commission, y.back, y.differ], [2400, 2_945_000, 36_480, 55_000, []]);                                                          // 48 trips x 50 x 12.50 = 30,000.00 less 44 x 12.50; 3% of 12.50 is 0.38 (0.375 up) on 48 x 20 tickets; back 44 x 12.50
  const one = [...st.keys()][7]!; st.set(one, { paid: 12400, back: 0 }); assert.deepEqual(w.O.year(st).differ, [{ order: one, ours: 12500, theirs: 12400 }]);
});
