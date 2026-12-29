/** Johnny's tasks for trains in LynkBooking (blueprint 64.12.12 and the 510 tasks, TRN-01 to TRN-30). On LynkBooking alone. Companies, people, stations
 *  and prices are invented; every expected figure is worked out by hand beside it. */
import test from "node:test";
import assert from "node:assert/strict";
import { bkAt } from "../src/booklive.js";
import { LiveLine } from "../src/linelive.js";
import type { LnPerson, LnRoute, LnRules, LnSeat, LnVehicle } from "../src/linelive.js";
import { LineOps } from "../src/lineops.js";
import { LiveRail, PlaceStock, PriceGuard, RailMoveIn, RailOrders } from "../src/raillive.js";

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
  const R = new LiveRail(L); return { L, O, R, line, bus, trip, book, on, now: () => now, go: (d: string, minute: number): void => { now = bkAt(d, minute, Z); }, pass: (s: number): void => { now += s; } };
}

const stopsOf = (...n: string[]): LnRoute["stops"] => n.map((name, i) => ({ name, min: i * 30, zone: Z })), upto = (n: number): number[] => times(n).map((i) => i * 100);

test("TRN-01 a train that divides: everyone sits in the part that goes to their town", () => {
  const w = make(), a = w.trip(w.line(5, { stops: stopsOf("A", "B", "J", "X1", "X2") }), w.bus(80)), b = w.trip(w.line(5, { stops: stopsOf("A", "B", "J", "Y1", "Y2") }), w.bus(80)); w.R.train("t", "16", [a, b]);   // 16 coaches of 10: 8 for each town
  const go = (to: string, n: number, k: string): string => { const r = w.R.seat("t", "A", to, times(n).map((i) => ({ who: `${k}${i}`, age: 30 })), k, k); assert.ok(r.ok, r.why); w.L.paid(r.id!, r.total!, k); return r.trip!; };
  for (const i of times(12)) assert.equal(go("X2", 5, `x${i}`), a); for (const i of times(14)) assert.equal(go("Y2", 5, `y${i}`), b); for (const i of times(30)) go("J", 1, `j${i}`);                              // 60 + 70 + 30 = 160 people on 160 seats
  assert.equal(w.R.seat("t", "A", "J", [{ who: "z", age: 30 }], "z", "z").why, "full"); assert.deepEqual([w.L.aboard(a).length, w.L.aboard(b).length], [80, 80]); assert.equal(w.R.seat("t", "A", "Nowhere", [{ who: "z", age: 30 }], "z", "z2").why, "stops");
});
test("TRN-02 three companies with three rules: one clear list of who owes what", () => {
  const l = [{ company: "North", price: 8000, keeps_bp: 1000 }, { company: "Middle", price: 12000, keeps_bp: 5000 }, { company: "South", price: 5000, keeps_bp: 10000 }], sum = (x: { pays: number }[]): number => x.reduce((n, y) => n + y.pays, 0);
  const mid = LiveRail.fails(l, 1, true); assert.deepEqual(mid, [{ company: "Middle", leg: 1, pays: 12000, why: "failed" }, { company: "Middle", leg: 2, pays: 5000, why: "caused" }]);                               // South keeps all of its 50.00, so Middle pays it
  const first = LiveRail.fails(l, 0, true); assert.equal(sum(first), 25000); assert.deepEqual(["North", "Middle", "South"].map((c) => sum(first.filter((x) => x.company === c))), [19000, 6000, 0]);                    // 80 + 60 + 50; 60; 0
  assert.equal(sum(LiveRail.fails(l, 0, false)), 14000);                                                                                                                                                               // three single tickets: 80 + 60, the rest is lost and said so
});
test("TRN-03 a late train and a short connection: moved before arriving, with a seat", () => {
  const w = make(), one = w.line(2, { stops: stopsOf("X", "H") }), two = w.line(2, { stops: stopsOf("H", "Y") }), t = w.trip(one, w.bus(50), "2027-03-01", 720), c = [775, 835, 895].map((m, i) => w.trip(two, w.bus(i === 1 ? 1 : 50), "2027-03-01", m)); w.book(c[1]!, 0, 1);   // arrives 12:30, goes on at 12:55; the 13:55 has one seat, taken
  const a = w.book(t, 0, 1, [{}], "me"), b = w.book(c[0]!, 0, 1, [{}], "me"); w.L.oneTicket(a.ids[0]!, b.ids[0]!); w.go("2027-03-01", 740); w.L.trips.get(t)!.late_s = 10 * 60; assert.equal(w.R.connect(a.ids[0]!, b.ids[0]!, "d").kept, true);   // 12:40 and 8 minutes to change: in time
  w.L.trips.get(t)!.late_s = 34 * 60; const r = w.R.connect(a.ids[0]!, b.ids[0]!, "d"); assert.ok(r.ok && r.code); assert.equal(w.L.tickets.get(r.id!)!.trip, c[2]); assert.equal(w.L.tickets.get(r.id!)!.price, 100);                                             // 13:04 + 8 is too late for 12:55, 13:55 is full, so 14:55
});
test("TRN-04 a sleeper with nine cabins of four beds: no wrong mix and the fewest empty beds", () => {
  const p = [["f1", 4, "family"], ["f2", 3, "family"], ["f3", 2, "family"], ["w1", 2, "women"], ["w2", 1, "women"], ["w3", 1, "women"], ["w4", 3, "women"], ["w5", 1, "women"], ["a1", 4, "any"], ["a2", 3, "any"], ["a3", 2, "any"], ["a4", 2, "any"], ["a5", 1, "any"], ["a6", 1, "any"], ["a7", 1, "any"], ["a8", 1, "any"], ["a9", 1, "any"]].map(([ref, n, kind]) => ({ ref, n, kind }) as { ref: string; n: number; kind: "family" | "women" | "any" }), r = LiveRail.cabins(p, 9);
  assert.deepEqual([r.ok, r.cabins.length, r.empty], [true, 9, 3]);                                                                                                                                                      // families 3 cabins with 0 + 1 + 2 empty; 8 women in 2; 16 others in 4
  for (const c of r.cabins) assert.ok(c.n <= 4 && c.who.every((x) => p.find((y) => y.ref === x)!.kind === c.kind) && (c.kind !== "family" || c.who.length === 1)); assert.deepEqual(LiveRail.cabins([...p, { ref: "late", n: 1, kind: "any" }], 9).without, ["late"]);
});
test("TRN-05 six hundred seats over 21 stations with 74 groups: no seat is held twice at any moment", () => {
  const w = make(), t = w.trip(w.line(21, {}, {}, 10), w.bus(600)); let x = 7, held = 0; const next = (n: number): number => (x = (x * 48271) % 2147483647) % n; for (const g of times(74)) { const a = next(20), z = a + 1 + next(20 - a); w.book(t, a, z, times(3 + (g % 8)).map(() => ({}))); held += 3 + (g % 8); } for (const _ of times(900)) { const a = next(20), z = a + 1 + next(20 - a); w.book(t, a, z); held++; }
  assert.equal(w.L.aboard(t).length, held); let parts = 0; for (const s of times(600)) { const l = [...w.L.onSeat(t, String(s + 1))].sort((p, q) => p.from - q.from); l.forEach((k, i) => { parts += k.to - k.from; assert.ok(i === 0 || l[i - 1]!.to <= k.from); }); } assert.equal(parts, w.L.aboard(t).reduce((n, k) => n + k.to - k.from, 0)); assert.equal(times(74).reduce((n, g) => n + 3 + (g % 8), 0), 475);   // nine rounds of 3 to 10 make 9 x 52 = 468, and groups 73 and 74 have 3 + 4 = 7 people
});
test("TRN-06 a price by how full the train is, inside the operator's limits, the same for two people in the same second", () => {
  const w = make(), t = w.trip(w.line(2, {}, { full: { steps: [{ from_bp: 0, bp: 8000 }, { from_bp: 5000, bp: 10000 }, { from_bp: 8000, bp: 14000 }], least_bp: 9000, most_bp: 12000 } }), w.bus(10)), p = (): number => w.L.price(t, 0, 1, { age: 30 }, 0).total;
  assert.equal(p(), 90); w.book(t, 0, 1, times(5).map(() => ({}))); assert.equal(p(), 90);                        // 80% is below the least, so 90%; half the seats go in this very second and the price stays
  w.pass(1); assert.equal(p(), 100); w.book(t, 0, 1, times(3).map(() => ({}))); w.pass(1); assert.equal(p(), 120);   // half full: 100%; 8 of 10: 140% is above the most, so 120%
});
test("TRN-07 paid, and the ticket comes 40 minutes later: the true state all the time", () => {
  let t = 0; const o = new RailOrders(() => t); o.place("a", 4000); o.send("a"); assert.equal(o.shown("a").state, "paying"); o.paid("a", "r1"); o.paid("a", "r1"); t = 2400; assert.deepEqual(o.shown("a"), { state: "making", waits_min: 40 }); o.ticket("a", "T-1"); assert.deepEqual(o.shown("a"), { state: "booked", waits_min: 0 });
  o.place("b", 4000); o.send("b"); o.paid("b", "r2"); o.failed("b"); assert.deepEqual([o.shown("b").state, o.orders.get("b")!.owed_back], ["failed", 4000]); o.ticket("b", "late"); assert.equal(o.shown("b").state, "failed"); o.failed("a"); assert.equal(o.shown("a").state, "booked");
});
test("TRN-08 three tickets on one booking and the return is changed: each by its own rule", () => {
  const free = { change: "free", fee_bp: 0 } as const, fee = { change: "fee", fee_bp: 2000 } as const, never = { change: "never", fee_bp: 0 } as const;
  assert.deepEqual(LiveRail.change(free, 4000, 4500), { ok: true, pays: 500, back: 0 }); assert.deepEqual(LiveRail.change(free, 4000, 3000), { ok: true, pays: 0, back: 1000 }); assert.deepEqual(LiveRail.change(fee, 4000, 3500), { ok: true, pays: 300, back: 0 }); assert.equal(LiveRail.change(never, 4000, 100).why, "fixed");   // 35.00 + 8.00 fee - 40.00 = 3.00
});
test("TRN-09 a heatwave drops 11% of trains: 46,000 people get a new plan, those with the fewest ways first", () => {
  const all = times(300).map((i) => ({ id: `t${i}`, leaves: times(10).map((s) => i * 24 + s), seats: 400 })), left = all.filter((_, i) => i % 9 !== 4 || i >= 297), parties = times(23000).map((i) => ({ ref: `p${i}`, n: 2, from: i % 9, to: (i % 9) + 1 + (i % (9 - (i % 9))), after: (i * 13) % 7000, booked: i }));
  assert.deepEqual([all.length - left.length, parties.reduce((n, p) => n + p.n, 0)], [33, 46000]); const r = LiveRail.replan(parties, left), load = new Map<string, number[]>(); for (const p of parties) { const id = r.plan.get(p.ref); if (!id) continue; const t = left.find((x) => x.id === id)!; assert.ok(t.leaves[p.from]! >= p.after); const l = load.get(id) ?? times(9).map(() => 0); for (let s = p.from; s < p.to; s++) l[s]! += 2; load.set(id, l); }   // 33 of 300 is 11%
  for (const l of load.values()) assert.ok(Math.max(...l) <= 400); assert.equal(r.plan.size + r.without.length, 23000); for (const w of r.without) { const p = parties.find((x) => x.ref === w)!; assert.ok(left.filter((t) => t.leaves[p.from]! >= p.after).every((t) => { const l = load.get(t.id) ?? times(9).map(() => 0); return l.slice(p.from, p.to).some((n) => n + 2 > 400); })); }
  const two = [{ id: "early", leaves: [0, 1], seats: 300 }, { id: "last", leaves: [10, 11], seats: 300 }], q = LiveRail.replan([...times(300).map((i) => ({ ref: `many${i}`, n: 1, from: 0, to: 1, after: 0, booked: i })), ...times(300).map((i) => ({ ref: `one${i}`, n: 1, from: 0, to: 1, after: 5, booked: 1000 + i }))], two); assert.ok(times(300).every((i) => q.plan.get(`one${i}`) === "last" && q.plan.get(`many${i}`) === "early"));   // they booked last, but have only the last train
});
test("TRN-10 a pass of seven days: a night train uses the day it starts, a late evening train past midnight two", () => {
  const at = (d: string, m: number): number => bkAt(d, m, Z), night = { start: at("2027-03-02", 1320), end: at("2027-03-03", 420) }, l = [{ start: at("2027-03-01", 600), end: at("2027-03-01", 700) }, night, { start: at("2027-03-05", 1020), end: at("2027-03-06", 60) }];
  assert.deepEqual(LiveRail.passDays(l, Z), ["2027-03-01", "2027-03-02", "2027-03-05", "2027-03-06"]); assert.equal(LiveRail.passDays([...l, { start: at("2027-03-03", 600), end: at("2027-03-03", 660) }], Z).length, 5);                                                    // another train after waking up uses that day too
});
test("TRN-11 a platform changes three minutes before: phone, board and voice agree, and a blind passenger gets a person", () => {
  const w = make(), t = w.trip(w.line(3), w.bus(20)), b = w.book(t, 0, 2, [{ who: "blind" }]); w.book(t, 0, 2); w.R.helped.add("blind"); w.R.platform(t, 0, "4", "s"); w.go("2027-03-01", 717); const r = w.R.platform(t, 0, "9", "s"); assert.deepEqual(r.help, b.ids);
  const say = (["phone", "board", "voice"] as const).map((x) => { const { way: _w, ...y } = w.R.say(t, 0, x)!; return y; }); assert.deepEqual(say[0], { platform: "9", was: "4", leaves: bkAt("2027-03-01", 720, Z), version: 2 }); assert.deepEqual(say[1], say[0]); assert.deepEqual(say[2], say[0]); assert.equal(w.R.platform(t, 0, "9", "s").help!.length, 0); assert.equal(w.R.say(t, 0, "voice")!.version, 2);
});
test("TRN-12 nine hundred tickets checked in a tunnel, six of them copied: all six are found", () => {
  const w = make(), t = w.trip(w.line(3), w.bus(900)), codes = times(90).flatMap(() => w.book(t, 0, 2, times(10).map(() => ({}))).codes), at = bkAt("2027-03-01", 725, Z), look = (c: string, by: string, i: number) => ({ digest: `#${c}`, trip: t, stop: 0, by, t: at + i }); assert.equal(new Set(w.L.pocket(t).map((x) => x.digest)).size, 900);
  const r = w.L.join([...codes.map((c, i) => look(c, "s", i)), ...[5, 100, 333, 512, 700, 899].map((i, k) => look(codes[i]!, "s2", 1000 + k))]); assert.deepEqual([r.ok, r.copies.length, r.other.length], [900, 6, 0]); assert.deepEqual(r.copies.map((x) => x.digest), [5, 100, 333, 512, 700, 899].map((i) => `#${codes[i]}`));
});
test("TRN-13 a student card ends between the way out and the way back", () => { assert.deepEqual(LiveRail.withCard([{ price: 4000, date: "2027-03-08" }, { price: 4000, date: "2027-03-12" }], { bp: 2500, until: "2027-03-10" }), [{ price: 3000, off: 1000 }, { price: 4000, off: 0 }]); });
test("TRN-14 four thousand commuters, half paid by the employer, some for a part of the month", () => {
  const m = LiveRail.month("2027-04", 9000, 5000, [...times(3700).map((i) => ({ who: `a${i}`, from: "2026-01-01", to: null })), ...times(200).map((i) => ({ who: `b${i}`, from: "2027-04-16", to: null })), ...times(100).map((i) => ({ who: `c${i}`, from: "2026-01-01", to: "2027-04-10" })), { who: "gone", from: "2026-01-01", to: "2027-03-31" }]);
  assert.deepEqual([m.people, m.total, m.employer, m.staff], [4000, 34500000, 17250000, 17250000]); assert.deepEqual([m.each.get("b0"), m.each.get("c0")!.price], [{ days: 15, price: 4500, employer: 2250 }, 3000]);   // 3,700 x 90.00 + 200 x 45.00 + 100 x 30.00
});
test("TRN-15 money for a delay: 25% at 61 minutes, 50% at 121, by itself and never twice", () => {
  const w = make(), t = w.trip(w.line(21, {}, {}, 10), w.bus(400)); for (const _ of times(38)) w.book(t, 0, 20, times(10).map(() => ({}))); assert.equal(w.R.delay(t, 59, "d").made!.length, 0); const a = w.R.delay(t, 61, "d").made!; assert.deepEqual([a.length, a[0]!.amount], [380, 500]); assert.equal(w.R.delay(t, 61, "d").made!.length, 0);   // a ticket is 20.00
  const owed = (): number => [...w.L.orders.values()].reduce((n, o) => n + o.owed_back, 0); assert.equal(owed(), 190000); assert.equal(w.R.delay(t, 121, "d").made![0]!.amount, 500); assert.equal(owed(), 380000); assert.equal(w.R.delay(t, 200, "d").made!.length, 0);
});
test("TRN-16 a wheelchair place, a ramp and help at both ends, or nothing is confirmed", () => {
  const w = make(), t = w.trip(w.line(3), w.bus(10, { lift: true }, { 1: { kind: "wheelchair" }, 2: { kind: "wheelchair" } })); w.R.setHelp("A", "2027-03-01", 1, true); w.R.setHelp("C", "2027-03-01", 1, false); const no = w.R.withHelp(t, 0, 2, "ann", "k1"); assert.deepEqual([no.ok, no.missing, w.L.orders.size], [false, ["ramp:C"], 0]);
  w.R.setHelp("C", "2027-03-01", 1, true); const yes = w.R.withHelp(t, 0, 2, "ann", "k2"); assert.ok(yes.ok); assert.ok(w.L.paid(yes.id!, yes.total!, "r").codes); assert.deepEqual(w.R.withHelp(t, 0, 2, "ben", "k3").missing, ["help:A", "help:C"]);                               // the one helper at each end is with Ann
});
test("TRN-17 eight places for bicycles: a family of five gets all five or a clear no", () => {
  const b = new PlaceStock(8, 5); assert.ok(b.take("x", 0, 3, 4).ok); assert.equal(b.take("family", 2, 5, 5).why, "full"); assert.equal(b.free(2, 5), 4); assert.ok(b.take("family", 3, 5, 5).ok); b.give("family"); b.give("x"); b.take("y", 0, 3, 3); assert.ok(b.take("family", 0, 5, 5).ok); assert.equal(b.free(0, 5), 0); assert.ok(b.take("family", 0, 5, 5).ok); assert.equal(b.free(0, 5), 0);
});
test("TRN-18 a new timetable with 3,100 changes: every ticket is checked and only those affected are told", () => {
  const was = new Map(times(10000).map((i) => [`t${i}`, new Map([["A", 600], ["B", 660]])])), now = new Map(times(10000).filter((i) => i < 3000 || i >= 3100).map((i) => { const d = i < 1000 ? 1 : i < 2000 ? 10 : i < 3000 ? -3 : 0; return [`t${i}`, new Map([["A", 600 + d], ["B", 660 + d]])]; })), tickets = times(10000).flatMap((i) => [0, 1].map((k) => ({ id: `${i}.${k}`, who: `p${i}`, trip: `t${i}`, from: "A", to: "B" })));
  const r = LiveRail.retimed(tickets, was, now); assert.equal(r.told.size, 2100); assert.equal(r.same, 2 * 7900); assert.ok([...r.told.values()].every((l) => l.length === 1)); assert.deepEqual([r.told.get("p1500"), r.told.get("p2500"), r.told.get("p3050")], [[{ trip: "t1500", what: "later", min: 10 }], [{ trip: "t2500", what: "earlier", min: 3 }], [{ trip: "t3050", what: "gone", min: 0 }]]);   // one minute later is not felt; two tickets of one person are one message
});
test("TRN-19 two tickets that are 22% cheaper: only where the train stops, and with the risk named", () => {
  const f: Record<string, number> = { AD: 10000, AB: 3000, BD: 5500, AC: 4300, CD: 3500, AE: 1000, ED: 1000 }, fare = (a: string, b: string): number | null => f[a + b] ?? null; assert.deepEqual(LiveRail.split(["A", "B", "C", "D"], "A", "D", fare), { at: "C", price: 7800, saves_bp: 2200, risk: "two_contracts" }); assert.equal(LiveRail.split(["A", "D"], "A", "D", fare), null);   // E would be cheaper, but this train does not stop there
});
test("TRN-20 someone gets on one station later: the seat is kept as long as the rule says", () => {
  const w = make(), t = w.trip(w.line(5), w.bus(2)), a = w.book(t, 0, 4, [{ seat: "1" }]), b = w.book(t, 0, 4, [{ seat: "2" }]); w.go("2027-03-01", 725); assert.deepEqual(w.R.left(t, 0, "s"), []); assert.equal(w.R.boardLate(a.ids[0]!, 1, "s").seat, "1");
  assert.deepEqual(w.R.left(t, 1, "s"), b.ids); assert.ok(w.L.seatFree(t, "2", 1, 4)); assert.deepEqual(w.R.boardLate(b.ids[0]!, 2, "s"), { ok: true, seat: "2" });                                                                       // kept until the second station, then free, and theirs again because nobody took it
});
test("TRN-21 buses with fewer places: people are asked, never guessed", () => {
  const p = [{ ref: "a", n: 60, booked: 1 }, { ref: "b", n: 30, booked: 2 }, { ref: "c", n: 20, booked: 3 }, { ref: "d", n: 10, booked: 4 }]; assert.deepEqual(LiveRail.buses(p, 100, false), { ask: ["a", "b", "c", "d"], first: [], next: [] });
  const r = LiveRail.buses([{ ...p[0]!, answer: "none" }, p[1]!, { ...p[2]!, answer: "baby" }, { ...p[3]!, answer: "flight" }], 100, true); assert.deepEqual(r, { ask: [], first: ["c", "d", "a"], next: ["b"] });                                          // 20 + 10 + 60 = 90; 30 more do not fit
});
test("TRN-22 two trains with one number on one day after a delay across midnight", () => {
  const w = make(), l = w.line(3), a = w.trip(l, w.bus(9), "2027-03-01", 1410), b = w.trip(l, w.bus(9), "2027-03-02", 1410); w.R.train("a", "N5", [a]); w.R.train("b", "N5", [b]); const x = w.book(a, 0, 2), y = w.book(b, 0, 2); w.L.trips.get(a)!.late_s = 2 * H; assert.deepEqual(w.R.byNumber("N5", "2027-03-02").map((t) => t.id), ["a", "b"]);   // 23:30 runs at 01:30 the next day
  w.go("2027-03-02", 90); assert.deepEqual([w.on(b, x.codes[0]!), w.on(a, x.codes[0]!), w.on(a, y.codes[0]!), w.on(b, y.codes[0]!)], ["other_trip", "ok", "other_trip", "ok"]);
});
test("TRN-23 first class is withdrawn: the exact difference is owed back, and dinner that is not served", () => {
  const w = make(), t = w.trip(w.line(5), w.bus(6, {}, { 1: { add: 3000 }, 2: { add: 3000 } })), p = w.book(t, 0, 4, [{ seat: "1" }, { seat: "2", age: 8 }]), o = w.L.orders.get(p.order)!; assert.equal(o.total, 5100);                                       // 34.00 + half of 34.00
  w.R.extra(p.ids[0]!, "dinner", 1500); w.L.paid(p.order, 1500, "x"); const r = w.R.noFirst(t, (k) => (k.id === p.ids[1] ? 8 : 30), "d"); assert.deepEqual(r.map((x) => x.back).sort((a, b) => a - b), [1500, 3000]); assert.equal(o.owed_back, 4500); assert.ok(r.every((x) => Number(x.seat) > 2));
  assert.deepEqual(w.R.noExtra(t, "dinner", "d"), [{ ticket: p.ids[0], back: 1500 }]); assert.equal(o.owed_back, 6000); assert.equal(w.R.noExtra(t, "dinner", "d").length, 0);
});
test("TRN-24 220 pupils and 18 teachers: names come late, nine change, and the free places are right", () => {
  const w = make(), t = w.trip(w.line(5), w.bus(240)), h = w.L.hold(t, 0, 4, times(238).map((i) => ({ who: `place ${i + 1}`, age: i < 220 ? 10 : 40 })), { customer: "school", key: "g", source: "own_link" }); assert.equal(h.total, 51200);                       // 220 x 2.00 + 18 x 4.00
  assert.deepEqual([LiveRail.freeLeaders(179, 18), LiveRail.freeLeaders(220, 18)], [17, 18]); const f = w.R.leadersFree(h.id!, "d"); assert.deepEqual([f.free, f.total], [18, 44000]); assert.ok(w.L.paid(h.id!, 44000, "r").codes); const k = w.L.orders.get(h.id!)!.tickets;
  k.forEach((id, i) => assert.ok(w.R.name(id, `name ${i}`, "school").ok)); for (const i of times(9)) assert.ok(w.R.name(k[i * 20]!, `new ${i}`, "school").ok); assert.equal(w.L.aboard(t).filter((x) => x.who.startsWith("new")).length, 9); assert.equal(w.R.name(k[0]!, "x", "stranger").why, "not_allowed"); w.go("2027-03-01", 721); assert.equal(w.R.name(k[0]!, "x", "school").why, "past");
});
test("TRN-25 the border closes while the train moves: a safe stop, money for the rest and a way home", () => {
  const w = make(), t = w.trip(w.line(5), w.bus(9)), back = w.trip(w.line(5, { stops: stopsOf("E", "D", "C", "B", "A") }), w.bus(9), "2027-03-01", 840), a = w.book(t, 0, 4), b = w.book(t, 0, 2), c = w.book(t, 3, 4); w.go("2027-03-01", 745);
  const r = w.R.endAt(t, 2, "m"); assert.deepEqual(r.people, [{ ticket: a.ids[0], back: 200, home: back }, { ticket: c.ids[0], back: 100, home: null }]); assert.equal(w.L.orders.get(b.order)!.owed_back, 0); assert.equal(w.L.hold(t, 3, 4, [{ who: "z", age: 30 }], { customer: "z", key: "z", source: "own_link" }).why, "stop_closed"); assert.equal(w.R.endAt(t, 2, "s").why, "not_allowed");   // two of four parts; the other never got on
});
test("TRN-26 a machine without a network sells 140 tickets and meets the online sales: no clash is hidden", () => {
  const w = make(), l = w.line(2), t = w.trip(l, w.bus(150)), n = w.trip(l, w.bus(150), "2027-03-01", 900); for (const i of times(20)) w.book(t, 0, 1, [{ seat: String(131 + i) }]); const r = w.L.joinSales(times(140).map((i) => ({ key: `m${i}`, trip: t, from: 0, to: 1, people: [{ who: `m${i}`, age: 30, seat: String(i + 1) }], customer: `m${i}`, t: w.now() + i, amount: 100 })));
  assert.deepEqual([r.stand.length, r.other_seat.length, r.told.length], [130, 0, 10]); assert.ok(r.told.every((x) => x.next === n)); assert.equal(w.L.aboard(t).length, 150);                                                                               // seats 131 to 140 were sold online, and nothing else is free
});
test("TRN-27 yesterday's prices for 20 minutes: seen, stopped, and honest buyers are treated well", () => {
  let t = bkAt("2027-03-02", 10, Z); const g = new PriceGuard(() => t, Z); assert.ok(g.answer(4000, t - 60).ok); assert.ok(g.sell("a", 4000).ok); assert.ok(g.sell("b", 4000).ok); assert.equal(g.answer(4000, t - 660).why, "stale"); assert.equal(g.sell("c", 4000).why, "stale"); t += 1200; assert.ok(g.answer(4600, t).ok); assert.ok(g.sell("d", 4600).ok);
  assert.deepEqual([g.right("a", 4600), g.right("b", 3500)], [{ back: 0, supplier_owes: 600 }, { back: 500, supplier_owes: 0 }]); assert.equal(g.answer(4000, bkAt("2027-03-01", 1439, Z)).ok, false);                                                       // made at 23:59 the day before
});
test("TRN-28 a reservation fee taken twice by two companies: the right one gives it back", () => {
  const p = [{ company: "North", trip: "t", seat: "5A", amount: 400, ref: "n1" }, { company: "South", trip: "t", seat: "5A", amount: 450, ref: "s1" }, { company: "South", trip: "t", seat: "5B", amount: 450, ref: "s2" }]; assert.deepEqual(LiveRail.twice(p, "South"), [{ company: "North", amount: 400, ref: "n1" }]); assert.deepEqual(LiveRail.twice([p[0]!, p[0]!], "South"), []);
});
test("TRN-29 the cheapest, fastest, greenest and the one with the fewest changes", () => {
  const o = (id: string, price: number, minutes: number, changes: number, grams: number | null, source = "") => ({ id, price, minutes, changes, grams, source }), l = [o("a", 2000, 500, 3, 9000, "Rail body 2026"), o("b", 9000, 120, 1, 20000, "Rail body 2026"), o("c", 5000, 300, 0, 12000, "Rail body 2026"), o("d", 4000, 350, 2, 4000, "Rail body 2026"), o("e", 9500, 400, 2, 1, "")];
  assert.deepEqual(LiveRail.best(l), { cheapest: "a", fastest: "b", fewest: "c", greenest: { id: "d", source: "Rail body 2026" } }); assert.equal(LiveRail.best([o("x", 1, 1, 0, null)]).greenest, null);                                                       // e has a figure and no source, so it does not count
});
test("TRN-30 a railway with 90 stations moves in with 1.1 million journeys, and every total is equal", () => {
  const m = new RailMoveIn(90, 1100, 500), old = new Map<number, { n: number; money: number }>(); let i = 0; for (let t = 0; t < 1100; t++) for (let s = 0; s < 500; s++) for (const [a, z, p] of [[0, 45, 450], [45, 89, 440]] as const) { const r = t % 11, x = old.get(r) ?? { n: 0, money: 0 }; x.n++; x.money += p; old.set(r, x); m.row(i++, r, t, s, a, z, p); }
  assert.deepEqual([m.rows, m.money, m.clash.length, m.bad.length], [1100000, 489500000, 0, 0]); assert.deepEqual(m.differ(old), []);                                                                                                             // 550,000 x 4.50 + 550,000 x 4.40
  m.row(i++, 0, 3, 3, 44, 46, 20); m.row(i++, 0, 3, 3, 50, 50, 20); assert.deepEqual([m.clash, m.bad, m.rows], [[1100000], [1100001], 1100000]); old.get(4)!.money += 1; assert.deepEqual(m.differ(old), [4]);
});
