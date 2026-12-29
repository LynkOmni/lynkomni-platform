/** A day of a taxi business: two desks, one of them without internet for a while, and two riders on their phones (ts/src/cabcloud.ts). tools/cabs_play_vectors.py plays it against the
 *  real cloud and writes down every answer; ts/test/cabcloud.test.ts plays it again against what was written down. Every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { tpOpen } from "../src/bookcab.js";
import type { BdAnswer } from "../src/bookcloud.js";
import type { BcLook } from "../src/bookcust.js";
import { CabDesk, CabRide } from "../src/cabcloud.js";
import type { CbRules } from "../src/cablive.js";

export interface CgSetup { business: string; t: number; people: { id: string; role: string }[] }
export type CgAskIt = (who: string, m: string, op: string, a: Record<string, unknown>, t: number) => Promise<BdAnswer>;
const RULES: CbRules = { currency: "RWF", fares: [{ from: 0, base: 1000, km: 600, minute: 100, least: 1500 }], law_most_bp: null, own_most_bp: 0, detour_most_bp: 2000, free_cancel_s: 120, cancel_fee: 800, kind_bp: { moto: 6000 }, share_bp: 0, airports: ["Kigo Airport"], xfer: { base: 4000, big: 6000, km: 1000, step: 2000 } };

export async function cabPlay(s: CgSetup, ask: CgAskIt): Promise<void> {
  let now = s.t, k = 0; const no: string[] = [], net = new Map<string, boolean>(), box = new Map<string, string | null>(), quiet = async (): Promise<void> => { for (let i = 0; i < 60; i++) await new Promise((r) => setTimeout(r, 0)); }, copy = (a: unknown): Record<string, unknown> => JSON.parse(JSON.stringify(a)) as Record<string, unknown>;
  const desk = (dev: string, by: string, run = 1) => { net.set(dev, true); const X = new CabDesk(s.people.map((p) => ({ ...p })), () => "0000", async (op, a) => { if (!net.get(dev)) throw new Error("no net"); return ask(by, s.business, op, copy(a), now); }, { now: () => now, after: () => undefined, refused: (op, why) => no.push(`${dev}:${op}:${why}`), key: () => `${dev}${run}k${++k}`, device: () => `device-${dev}`, keep: (x) => void box.set(dev, x), kept: () => box.get(dev) ?? null }); X.who(by); return { X, C: X.C, T: X.T, sync: async (): Promise<void> => { while (!(await X.flush())) await quiet(); }, net: async (on: boolean): Promise<void> => { net.set(dev, on); await quiet(); } }; };
  const w = (x: string, v: Record<string, string | number> = {}): string => `${x}(${Object.values(v).join("|")})`, look = { t: w, esc: (x: string) => x, icon: () => "", lang: "en", locale: "en", money: (n: number, c: string) => `${c}${n}`, num: (n: number) => String(n) } as unknown as BcLook;
  const phone = (me: string) => {
    const paid: { order: string; amount: number; code: string }[] = []; let P: ReturnType<typeof tpOpen>; const R = new CabRide(async (m, op, a) => { if (net.get(me) === false) throw new Error("no net"); return ask(me, m, op, copy(a), now); }, { me, now: () => now, after: () => undefined, refused: (x) => P.refused(x), key: () => `${me}-${++k}` });
    P = tpOpen({ look: () => look, me, name: "Ann Moe", by: "", online: () => net.get(me) ?? true, now: () => now, zone: () => "UTC", currency: () => "USD", unit: () => 100, code: () => "", live: { C: R, paying: (order, amount, code) => void paid.push({ order, amount, code }), draw: () => undefined } }); const html = (): string => { const x = P.html(); assert.ok(!/undefined|NaN/.test(x), x.match(/.{40}(undefined|NaN)/)?.[0]); return x; };
    return { P, R, paid, html, seen: async (): Promise<string> => { html(); await quiet(); return html(); }, again: async (): Promise<void> => { await R.open(s.business); }, go: async (a: string): Promise<void> => { P.act(a); await quiet(); }, pays: async (): Promise<void> => { const x = paid.at(-1)!; assert.ok((await ask("", s.business, "paid", { order: x.order, amount: x.amount, ref: `pay_${++k}` }, now)).ok); await R.open(s.business); } };
  };
  const A = desk("A", "dee"), B = desk("B", "max"); await B.sync();

  // the manager sets up prices, ways, drivers and a transfer car; the front desk has it after its next turn
  assert.equal(B.C.rules.currency, "RWF"); B.X.M.set("Nova Market", "Sola Hotel", 5000, 600); B.X.M.set("Sola Hotel", "Kigo Airport", 10000, 1200); assert.ok(B.C.setRules(RULES, "max").ok); const [ama, jean] = ([["Ama", "Sola Hotel"], ["Jean", "Kigo Airport"]] as const).map(([name, at]) => { const i = B.C.addDriver({ name, plate: `RAC ${name[0]}`, at, seats: 4 }); assert.ok(B.C.looked(i, "max", true).ok); assert.ok(B.C.face(i, true, "Africa/Kigali").ok); return i; }); B.T.addCar({ id: "RAC 301 T", driver: "Grace", at: "Kigo Airport", seats: 4, bags: 4 });
  await B.sync(); assert.deepEqual(no, []); assert.ok(Number(ama!.slice(1)) > 1_000_000, "names from the desk's own block"); await A.sync(); assert.deepEqual([...A.C.drivers.values()].map((d) => [d.id, d.name, A.C.can(d.id).ok]), [[ama, "Ama", true], [jean, "Jean", true]]); assert.equal(A.X.M.way("Nova Market", "Kigo Airport")!.m, 15000); assert.equal(A.T.cars.get("RAC 301 T")!.driver, "Grace");

  // Ann reads one whole price and the true waiting time, and pays on LynkCart's page; only then somebody comes
  const ann = phone("ann"), bob = phone("bob"); assert.ok(ann.html().includes("data-wait-area")); await ann.go("start:local"); Object.assign(ann.P.S, { from: "Nova Market", to: "Sola Hotel" }); let h = await ann.seen(); assert.ok(h.includes("Neighbour Taxi") && h.includes("RWF5000") && h.includes("bc_x_comes(10)"), "1 000 + 5 km at 600 + 10 minutes at 100; Ama is 10 minutes away"); assert.ok(!h.includes("Ama") && !h.includes("bc_x_other()") && !h.includes("bc_y_share()"));
  await ann.go(`offer:taxi:${s.business}`); assert.ok(ann.html().includes("Neighbour Taxi")); await ann.go("pay"); assert.equal(ann.paid[0]!.amount, 5000); h = ann.html(); assert.ok(h.includes("bc_held(") && !h.includes("Ama")); const ride = ann.paid[0]!.order; await ann.pays(); h = ann.html(); assert.ok(h.includes("Ama") && h.includes("RAC A") && h.includes("bc_x_comes(10)")); assert.ok(ann.P.trips().includes("Nova Market – Sola Hotel"));
  // elsewhere costs more, and only after her yes
  await ann.go("open:change"); ann.P.input("next", "Kigo Airport"); await ann.go("price"); h = ann.html(); assert.ok(h.includes("bc_x_new_price(RWF5000|RWF13000|Kigo Airport)"), "15 km and 30 minutes"); await ann.go("yes"); assert.equal(ann.paid.at(-1)!.amount, 8000); await ann.pays(); assert.ok(!ann.html().includes("bc_c_open("));

  // the front desk loses the internet: a ride is called in and driven for cash, and none of it is lost
  await A.sync(); await A.net(false); now += 60; const r = A.C.ask({ from: "Kigo Airport", to: "Sola Hotel" }, { customer: "Rosa Diaz", key: "x" }); assert.ok(r.ok, r.why); assert.deepEqual(A.C.match().map((m) => [m.ride, m.driver, m.wait_s]), [[r.id, jean, 0]]); for (const f of ["atDoor", "start", "end"] as const) { assert.ok(A.C[f](r.id!, jean!).ok); now += f === "start" ? 1200 : 30; } assert.equal(A.C.cash(r.id!, 10000, 0).kept, 1000, "1 000 + 6 000 + 2 000 = 9 000"); assert.equal(A.X.waits, 6);
  // meanwhile Bob books a transfer on his phone
  await bob.go("start:transfer"); Object.assign(bob.P.S, { way: "out", to: "Sola Hotel", day: "2026-12-10", hour: 14, people: 2, bags: 2, flight: "lk 412" }); h = await bob.seen(); assert.equal(bob.P.S.air, "Kigo Airport"); assert.ok(h.includes("RWF14000") && !h.includes("bc_x_city()"), "4 000 and 10 km at 1 000"); await bob.go(`offer:x:${s.business}`); assert.ok(bob.html().includes("RWF2000"), "a step of waiting"); await bob.go("pay"); assert.equal(bob.paid[0]!.amount, 14000); assert.ok(bob.html().includes("bc_held(")); await bob.pays(); h = bob.html(); assert.ok(h.includes("Grace") && h.includes("RAC 301 T") && h.includes("AM ")); const trip = bob.paid[0]!.order;
  await A.net(true); await A.sync(); assert.deepEqual(no, []); const rosa = A.C.rides.get(r.id!)!; assert.deepEqual([rosa.customer, rosa.state, A.X.money.get(r.id!)!.due], ["Rosa Diaz", "done", 0]); const x = [...A.T.trips.values()][0]!; assert.deepEqual([x.people, x.flight, x.paid, x.car], [2, "LK 412", true, "RAC 301 T"]);
  // his flight comes three hours later, and the car with it; another booking for that hour finds none
  await bob.go("open:flight"); bob.P.input("lands", "3"); await bob.go("flight"); assert.equal(bob.P.T.trips.get(trip)!.at, Date.parse("2026-12-10T15:00:00Z") / 1000, "14:00 in Kigali is 12:00, and three hours more"); await bob.go("start:transfer"); Object.assign(bob.P.S, { way: "out", to: "Sola Hotel", day: "2026-12-10", hour: 17, people: 2, bags: 2 }); assert.ok((await bob.seen()).includes("bo_why_full()"));

  // Ann is driven; nobody at the back desk hears her quiet call but those who must
  const mine = [...A.C.rides.values()].find((y) => y.price.total === 13000)!; assert.ok(A.C.atDoor(mine.id, ama!).ok); assert.ok(A.C.start(mine.id, ama!).ok); await A.sync(); await ann.again(); await ann.go("quiet"); assert.ok(ann.html().includes("bc_x_quiet_done()")); await A.sync(); assert.deepEqual(A.C.help.map((y) => y.ride), [mine.id]); now += 1800; assert.ok(A.C.end(mine.id, ama!).ok); await A.sync(); await ann.again(); h = ann.html(); assert.ok(h.includes("done()") && !h.includes("bc_x_lost()")); assert.deepEqual(A.C.help, []);
  // Bob gives his transfer back in time: all of it is owed to him
  await bob.go(`trip:transfer:${trip}`); await bob.go("open:cancel"); await bob.go("cancel"); h = bob.html(); assert.ok(h.includes("bo_s_cancelled()") && h.includes("bc_back_waits(RWF14000)"));
  // without internet his phone still shows it, asks nobody, and says so
  net.set("bob", false); await bob.go("start:local"); h = await bob.seen(); assert.ok(h.includes("bc_offline()")); net.set("bob", true);
  // called in for cash, the driver goes; then the desk takes it back at no cost to the rider
  await bob.go("start:local"); Object.assign(bob.P.S, { from: "Sola Hotel", to: "Nova Market" }); now += 60; await bob.seen(); await bob.go(`offer:taxi:${s.business}`); await bob.seen(); await bob.go("cash"); h = bob.html(); assert.ok(h.includes("bc_x_cash_due(RWF5000)"), h); assert.equal(bob.paid.length, 1); await A.sync(); const c = [...A.C.rides.values()].find((y) => y.state === "accepted")!; now += 300; assert.ok(A.C.cancel(c.id, c.customer).ok); await A.sync(); await bob.again(); h = bob.html(); assert.ok(h.includes("bo_s_cancelled()") && !h.includes("bc_l_fee("));
  // a desk that is started again goes on where it was
  const more = desk("A", "dee", 2); await more.sync(); assert.equal(more.C.rides.size, A.C.rides.size); assert.equal(more.X.waits, 0); assert.deepEqual(no, []);
}
