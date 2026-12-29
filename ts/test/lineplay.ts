/** A day of a coach company: two desks, one of them without internet for a while, and two travellers on their phones (ts/src/linecloud.ts). tools/lines_play_vectors.py plays it against the
 *  real cloud and writes down every answer; ts/test/linecloud.test.ts plays it again against what was written down. Every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import type { BdAnswer } from "../src/bookcloud.js";
import { LineDesk, LineRide } from "../src/linecloud.js";
import { LiveLine } from "../src/linelive.js";
import type { LnPerson, LnRules } from "../src/linelive.js";
import { LineOps } from "../src/lineops.js";

export interface LpSetup { business: string; t: number; people: { id: string; role: string }[] }
export type LpAsk = (who: string, m: string, op: string, a: Record<string, unknown>, t: number) => Promise<BdAnswer>;
const M = 60, H = 3600, ZONE = "Africa/Kigali";
const RULES: LnRules = { cancel: "flexible", late_bp: 5000, moved_bp: 1000, ages: { child: 5000 }, early: null, seasons: [], weekdays: {}, codes: { student: 2500, SECRET: 9000 }, women: "choice", per_person: 6, drive_max_min: 900, bags: { free: 1, free_kg: 20, price: { bag: 500, big: 900 }, most_kg: { bag: 30 }, lost_most: 20000 } };

export async function linePlay(s: LpSetup, ask: LpAsk): Promise<void> {
  let now = s.t, k = 0; const no: string[] = [], net = new Map<string, boolean>(), box = new Map<string, string | null>(), quiet = async (): Promise<void> => { for (let i = 0; i < 100; i++) await new Promise((r) => setTimeout(r, 0)); };
  const desk = (dev: string, by: string, run = 1) => { net.set(dev, true); const D: LineDesk = new LineDesk(s.business, s.people.map((p) => ({ ...p })), () => `${dev}${run}TK${String(++k).padStart(5, "0")}`, async (op, a) => { if (!net.get(dev)) throw new Error("no net"); return ask(by, s.business, op, JSON.parse(JSON.stringify(a)) as Record<string, unknown>, now); }, { now: () => now, after: () => undefined, refused: (op, why) => no.push(`${dev}:${op}:${why}`), key: () => `${dev}${run}k${++k}`, device: () => `device-${dev}`, keep: (x) => void box.set(dev, x), kept: () => box.get(dev) ?? null }); D.who(by); return { D, L: D.L, O: D.O, by, sync: async (): Promise<void> => { while (!(await D.flush())) await quiet(); }, net: async (on: boolean): Promise<void> => { net.set(dev, on); await quiet(); } }; };
  const phone = (me: string) => { const codes = new Map<string, string>(), said: string[] = [], L = new LiveLine([], () => now, { code: () => "", digest: (x) => x }), O = new LineOps(L), R = new LineRide((m, op, a) => ask(me, m, op, JSON.parse(JSON.stringify(a)) as Record<string, unknown>, now), { me, after: () => undefined, refused: (w) => said.push(w), code: (t, c) => void codes.set(t, c), key: () => `${me}-${++k}` }, L, O); return { R, L, O, codes, said }; };
  const A = desk("A", "dee"), B = desk("B", "max"); await B.sync();

  // the manager puts up a line, two vehicles and three trips; the front desk has them after its next turn
  const stops = ["Kigali", "Muhanga", "Huye"].map((name, i) => ({ name, min: i * 60, zone: ZONE })), seats = (n: number) => Array.from({ length: n }, (_, i) => ({ no: `${i + 1}`, kind: "normal" as const, add: 0 }));
  const route = B.L.addRoute({ svc: "bus", name: "South Road", company: "Volta", currency: "RWF", stops, rules: RULES, fares: [{ from: 0, upto: [0, 2000, 5000] }], papers: null }, "max").id!, big = B.L.addVehicle({ name: "Big", owner: "Ada", seats: seats(4), lift: false, hold_kg: 200 }, "max").id!, small = B.L.addVehicle({ name: "Small", owner: "Ada", seats: seats(2), lift: false, hold_kg: 200 }, "max").id!;
  const trip = (minute: number, vehicle: string): string => { const r = B.L.addTrip({ route, vehicle, driver: "Eric", date: "2026-12-08", minute }, "max"); assert.ok(r.ok, r.why); return r.id!; }, t1 = trip(14 * 60, big), t2 = trip(17 * 60, big); await B.sync(); assert.ok(Number(route.slice(2)) > 1_000_000, "names from the desk's own block"); await A.sync(); assert.deepEqual([...A.L.trips.keys()], [t1, t2]);

  // two travellers find it, and the last seats are sold once
  const ann = phone("ann"), bob = phone("bob"), T = (i: string): string => `${s.business}.${i}`, one: LnPerson[] = [{ who: "x", age: 30 }]; await ann.R.seek("bus"); await bob.R.seek(); assert.equal(ann.R.rows[0]!.line, "South Road"); assert.equal(ann.L.free(T(t1), 0, 2).length, 4); assert.deepEqual(ann.L.route(ann.L.trips.get(T(t1))!).rules.codes, { student: 2500 }, "a discount code is not shown to everybody");
  const h = (await ann.R.hold(T(t1), 0, 2, [{ who: "", age: 30, seat: "1" }, { who: "", age: 8, seat: "2" }]))!; assert.equal(h.total, 7500, "50.00 and half of it for a child"); assert.equal(await bob.R.hold(T(t1), 1, 2, [{ who: "", age: 30, seat: "1" }]), null); assert.deepEqual(bob.said, ["taken"]); assert.equal(bob.L.seatFree(T(t1), "1", 1, 2), false);
  const pay = (await ann.R.pay(h.order))!; assert.equal(pay.amount, 7500); assert.ok(pay.code); assert.equal(await ann.R.codes(h.order), false, "no tickets before the payment partner said yes"); assert.ok((await ask("", s.business, "paid", { order: h.order, amount: 7500, ref: "pay_1" }, now)).ok); assert.ok(await ann.R.codes(h.order)); assert.equal(ann.codes.size, 2);

  // the front desk loses the internet and sells two seats; meanwhile bob takes one of them on his phone
  await A.sync(); await A.net(false); now += 5 * M; const sell = (seat: string, who: string): { id: string; code: string } => { const x = A.L.hold(t1, 0, 2, [{ who, age: 30, seat }], { customer: who, key: A.L.id("desk"), source: "front_desk" }); assert.ok(x.ok, x.why); const p = A.L.paid(x.id!, x.total!, `cash:${x.id}`); return { id: Object.keys(p.codes!)[0]!, code: Object.values(p.codes!)[0]! }; };
  const rosa = sell("3", "Rosa Diaz"), leo = sell("4", "Leo Park"); assert.equal(A.D.waits, 2); const hb = (await bob.R.hold(T(t1), 0, 1, [{ who: "", age: 30, seat: "4" }]))!; assert.equal(hb.total, 2000); assert.ok((await ask("", s.business, "paid", { order: hb.order, amount: 2000, ref: "pay_2" }, now)).ok); assert.ok(await bob.R.codes(hb.order));
  now += 5 * M; const bag = A.O.addBag(rosa.id, "big", 22, "dee"); assert.deepEqual([bag.ok, bag.price], [true, 900]); await A.net(true); await A.sync(); assert.deepEqual(no, ["A:sell:left"], "Leo has a ticket and no seat: the desk is told"); assert.deepEqual(A.D.told[leo.id], { kind: "left", next: t2, on_top: 500 }); assert.equal(A.L.tickets.get(rosa.id)!.who, "Rosa Diaz"); assert.equal(A.L.tickets.get(rosa.id)!.seat, "3"); assert.equal(A.L.orders.get(A.L.tickets.get(rosa.id)!.order)!.extra, 900);
  const nx = A.L.leftOut(leo.id, "next", "dee"); assert.ok(nx.ok && nx.code); await A.sync(); await B.sync(); assert.equal(B.L.tickets.get(nx.id!)!.trip, t2); assert.equal(B.L.tickets.get(nx.id!)!.who, "Leo Park"); assert.equal(Object.keys(B.D.told).length, 0);

  // the bus breaks down: a smaller one comes. Ann's family goes first, bob and Rosa choose on their own
  const sw = B.L.swap(t1, small, "max"); assert.equal(sw.kept!.length, 2); assert.equal(sw.left!.length, 2); await B.sync(); await bob.R.open(s.business); const mine = [...bob.L.tickets.values()][0]!; assert.equal(bob.R.told.get(mine.id)!.kind, "left"); const old = bob.codes.get(mine.id)!; assert.ok(await bob.R.say(hb.order, true)); const nw = [...bob.L.tickets.values()].find((x) => x.state === "live")!; assert.equal(nw.trip, T(t2)); assert.notEqual(bob.codes.get(nw.id), old);
  await A.sync(); const back = A.O.leftOut(rosa.id, "dee"); assert.deepEqual([back.ok, back.owed_back], [true, 5000], "her fare; the bag was never paid and costs nothing now"); await A.sync();

  // at the door: a code from ann's phone opens once, also without internet
  now = s.t + 5 * H - 20 * M; await A.sync(); await A.net(false); const see = (c: string, trip_: string): string => A.L.look({ digest: (A.L as unknown as { d: { digest: (x: string) => string } }).d.digest(c), trip: trip_, stop: 0, by: "dee", t: now }), [c1, c2] = [...ann.codes.values()] as [string, string]; assert.equal(see(c1, t1), "ok"); now += 9; assert.equal(see(c1, t1), "used"); assert.equal(see(old, t1), "not_valid"); assert.equal(see(c2, t2), "other_trip"); await A.net(true); await A.sync(); await B.sync(); assert.equal([...B.L.tickets.values()].filter((x) => x.state === "boarded").length, 1);
  await ann.R.open(s.business); assert.equal([...ann.L.tickets.values()].filter((x) => x.state === "boarded").length, 1);

  // the evening trip does not run: bob's money is owed back, and he cancels nothing himself
  now += M; const off = B.L.cancelTrip(t2, "max"), out = B.L.rescue(off.people!, new Set(), now + 2 * 86_400, "max"); assert.equal(out.waiting.length, 2); for (const x of out.waiting) B.O.cancel(x, "operator", "max"); await B.sync(); await bob.R.open(s.business); const o = bob.L.orders.get(hb.order)!; assert.equal(o.owed_back, 2000); assert.ok((await ask("", s.business, "refunded", { order: hb.order, amount: 2000, ref: "back_1" }, now)).ok); await bob.R.open(s.business); assert.equal(bob.L.orders.get(hb.order)!.owed_back, 0);

  // a closed browser loses nothing, and what the desk makes next has a name of its own
  await A.net(false); A.L.late(t1, 1500, "dee"); await quiet(); const A2 = desk("A", "dee", 2); assert.equal(A2.D.waits, 1); await A2.sync(); await B.sync(); assert.equal(B.L.trips.get(t1)!.late_s, 1500); assert.ok(Number(A2.L.id("x").slice(1)) > Number(nx.id!.slice(2))); assert.equal(no.length, 1, no.join()); void one;
}
