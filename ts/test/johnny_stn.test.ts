/** Johnny's LynkStation tasks (claude/lynkomni-lynkstation-tasks.md; master blueprint sections 88 and 112), for invented stations, on
 *  LynkStation alone. TST-001: every expected figure is worked by hand beside it. Money in cents, quantities in thousandths of a litre
 *  or gallon, prices in thousandths of a cent. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { FuNetwork, LiveStation } from "../src/stationlive.js";
import type { FuMode, FuPump, FuRes, FuSetup, FuWay } from "../src/stationlive.js";
import { fuAmount, fuStopAt } from "../src/station.js";

const T0 = Date.UTC(2026, 11, 28, 6) / 1000, H = 3_600;
const PEOPLE: FuSetup["people"] = [{ id: "ona", role: "owner" }, { id: "max", role: "manager" }, { id: "cy", role: "cashier" }, { id: "abe", role: "attendant" }];
const pumps = (n: number, mode: (i: number) => FuMode = () => "postpay"): FuPump[] => Array.from({ length: n }, (_, i) => ({ id: `P${i + 1}`, mode: mode(i), nozzles: [{ id: `P${i + 1}-1`, grade: "petrol", tank: "T1", meter: 1_000_000 }, { id: `P${i + 1}-2`, grade: "diesel", tank: "T2", meter: 999_900_000 }] }));
const setup = (o: Partial<FuSetup> = {}): FuSetup => ({ id: "S1", unit: "litre", currency: "EUR", cash_step: 1, digits: 9, offset: 0, regulated: false, no_discount: false, pumps: pumps(4), prices: { petrol: 200_000, diesel: 180_000 }, people: PEOPLE, ...o });
function world(o: Partial<FuSetup> = {}, dev = "till"): { s: LiveStation; go: (sec: number) => void; now: () => number } { let t = T0; const now = (): number => t; return { s: new LiveStation(setup(o), dev, now), go: (x) => { t += x; }, now }; }
const must = <T extends FuRes>(r: T): T & { id: string } => { assert.ok(r.ok, r.why); return r as T & { id: string }; };
const sum = (x: readonly number[]): number => x.reduce((a, b) => a + b, 0);

test("STN-01: 1,200 fills on 24 pumps at rush hour, paid three ways at the same time", () => {
  const { s, go } = world({ pumps: pumps(24, (i) => (["postpay", "prepay", "card"] as const)[i % 3]!) });
  // fill k (0 to 1,199) is on pump k mod 24 and takes 20.000 + 0.010 k litres of petrol at 2.00: 4,000 + 2 k cents
  const qty = (k: number): number => 20_000 + 10 * k, no = (k: number): number => Math.floor(k / 24) + 1;
  for (let r = 0; r < 50; r++) {
    const ks = Array.from({ length: 24 }, (_, i) => r * 24 + i), at = (k: number): string => `P${(k % 24) + 1}`, m = (k: number): number => s.meters[`${at(k)}-1`]!, open: string[] = [];
    for (const k of ks) { if (k % 3 === 1) must(s.prepay(at(k), "petrol", 10_000, "cash", "cy")); if (k % 3 === 2) open.push(must(s.prepay(at(k), "petrol", 10_000, "card", "")).id); }
    if (r === 0) assert.equal(s.mayGive("P3"), 0, "the card is not confirmed yet");
    for (const p of open) { s.confirm(p, true); s.confirm(p, true); }                                                                         // the provider says it twice
    const from = new Map(ks.map((k) => [k, m(k)]));
    for (const k of ks) must(s.up(at(k), `${at(k)}-1`, from.get(k)!, no(k)));
    if (r === 0) assert.equal(s.mayGive("P2"), 50_002, "100.00 at 2.00: 50.002 litres still round to 100.00");
    for (const k of ks) s.flow(at(k), from.get(k)! + 5_000);
    go(90); for (const k of [...ks].reverse()) { s.down(at(k), from.get(k)! + qty(k), no(k)); s.down(at(k), from.get(k)! + qty(k), no(k)); }     // and every pump too
    for (const f of s.unpaid()) must(s.pay(f.id, f.pump === "P1" ? "voucher" : "cash", f.amount, "cy", f.amount));
  }
  assert.equal(s.fills.length, 1200); assert.equal(s.unpaid().length, 0);
  for (const f of s.fills) { assert.equal(f.pays.length, 1, "paid once"); assert.equal(f.pays[0]!.amount, f.amount); assert.equal((f.prepaid || f.amount) - f.amount, f.back?.amount ?? 0); }
  assert.equal(sum(s.fills.map((f) => f.qty)), 31_194_000);          // 1,200 x 20,000 + 10 x (1,199 x 1,200 / 2)
  assert.equal(sum(s.fills.map((f) => f.amount)), 6_238_800);        // 31,194 litres at 2.00
  // prepaid in cash are k = 1, 4 ... 1,198: 400 fills, their k add up to 400 x 1,199 / 2 = 239,800; amounts 1,600,000 + 479,600
  const cash = s.fills.filter((f) => f.prepaid && f.pays[0]!.way === "cash"); assert.equal(sum(cash.map((f) => f.amount)), 2_079_600); assert.equal(sum(cash.map((f) => f.back!.amount)), 4_000_000 - 2_079_600);
  assert.ok(s.check().every((c) => c.diff === 0)); assert.equal(sum(s.check().map((c) => c.meter)), 31_194_000); assert.equal(sum(Object.values(s.takings())), 6_238_800);
  assert.equal(s.giveBack(cash[0]!.id, "provider").why, "fu_why_role"); must(s.giveBack(cash[0]!.id, "cy")); assert.equal(s.giveBack(cash[0]!.id, "cy").why, "fu_why_fill");
});

test("STN-02 (pumps): three days without the internet, and everything arrives once and in order", () => {
  const { s, go, now } = world(), cloud = new LiveStation(setup(), "cloud", now);
  for (let k = 0; k < 300; k++) { const p = `P${(k % 4) + 1}`, m = s.meters[`${p}-2`]!; must(s.up(p, `${p}-2`, m, k)); s.down(p, (m + 30_000) % 1_000_000_000, k); must(s.pay(s.fills.at(-1)!.id, "cash", 5_400, "abe", 6_000)); go(864); }        // 30 litres at 1.80
  assert.equal(now() - T0, 3 * 86_400); assert.equal(cloud.log.length, 0);
  must(s.up("P1", "P1-1", 1_000_000, 900)); s.down("P1", 1_010_000, 900); const card = must(s.pay(s.fills.at(-1)!.id, "card", 2_000, "cy")); assert.equal(s.due(s.fills.at(-1)!), 2_000, "a card is not paid before the provider says so");
  const all = s.after(cloud.have()), parts = [all.slice(400), all.slice(0, 250), all.slice(200, 400), all.slice(0, 600)];                     // late, twice and out of order
  assert.equal(cloud.join(parts[0]!), 0); assert.equal(cloud.waiting(), all.length - 400); for (const p of parts.slice(1)) cloud.join(p); assert.equal(cloud.waiting(), 0);
  assert.deepEqual(cloud.fills, s.fills); assert.deepEqual(cloud.log.map((e) => e.n), all.map((e) => e.n)); assert.equal(cloud.takings()["cash"], 1_620_000);       // 300 x 54.00
  cloud.confirm(card.id, true); s.join(cloud.after(s.have())); assert.equal(s.unpaid().length, 0); assert.deepEqual(s.fills, cloud.fills);
  assert.equal(s.check().find((c) => c.nozzle === "P1-2")!.meter, 2_250_000, "75 fills of 30 litres, over the meter's last number");
});

test("STN-03: the keeper dies in the middle of 12 fills, and another device takes over", () => {
  const { s, go } = world({ pumps: pumps(12) });
  for (let i = 1; i <= 12; i++) { must(s.up(`P${i}`, `P${i}-1`, 1_000_000, 1)); s.flow(`P${i}`, 1_000_000 + i * 1000); }
  const b = s.takeOver("tab"); go(20);
  s.down("P1", 1_005_000, 1);                                                                                                                 // the last thing the old keeper heard, sent to nobody
  for (let i = 1; i <= 12; i++) { b.up(`P${i}`, `P${i}-1`, 1_000_000, 1); b.down(`P${i}`, 1_005_000 * 1 + (i - 1) * 1000, 1); }                 // every pump says its own again: 5, 6 ... 16 litres
  assert.equal(b.fills.length, 12); assert.equal(sum(b.fills.map((f) => f.qty)), 126_000);                                                     // (5 + 16) x 12 / 2 = 126 litres
  for (const f of b.unpaid()) must(b.pay(f.id, "cash", f.amount, "abe")); b.join(s.after(b.have())); assert.equal(b.fills.length, 12, "the old keeper comes back and adds nothing twice");
  s.join(b.after(s.have())); assert.equal(s.fills.length, 12); assert.equal(s.takings()["cash"], 25_200); assert.equal(s.unpaid().length, 0); assert.ok(b.check().every((c) => c.diff === 0) && s.check().every((c) => c.diff === 0));
});

test("STN-04 (pumps): a power cut in the middle of fills", () => {
  const { s } = world(); must(s.prepay("P1", "petrol", 3_000, "cash", "cy")); must(s.up("P1", "P1-1", 1_000_000, 1)); s.flow("P1", 1_004_000); must(s.up("P2", "P2-1", 1_000_000, 1)); s.flow("P2", 1_002_000); must(s.prepay("P4", "petrol", 2_000, "cash", "cy")); must(s.up("P4", "P4-1", 1_000_000, 1));
  must(s.powerBack({ "P1-1": 1_006_500, "P2-1": 1_002_345, "P3-2": 999_900_500, "P4-1": 1_000_000 }));
  // P1: 6.500 litres = 13.00 of 30.00 paid; P2: 2.345 litres = 4.69; P3: half a litre nobody told us of = 0.90; P4: nothing given, all goes back
  const [a, b, c, d] = ["P1", "P2", "P3", "P4"].map((p) => s.fills.find((f) => f.pump === p)!); assert.deepEqual([a!.amount, a!.back!.amount, b!.amount, c!.amount, c!.flags, d!.amount, d!.back!.amount], [1_300, 1_700, 469, 90, ["meter_gap"], 0, 2_000]);
  assert.ok(s.check().every((x) => x.diff === 0)); assert.deepEqual(s.s.pumps.map((p) => s.now_[p.id]!.state), ["free", "free", "free", "free"]);
});

test("STN-05 (pumps): the emergency stop, offline, with nobody signed in", () => {
  const { s } = world(); must(s.up("P1", "P1-1", 1_000_000, 1)); must(s.prepay("P2", "petrol", 1_000, "cash", "cy")); s.stop();
  assert.ok(s.s.pumps.every((p) => s.now_[p.id]!.state === "stopped" && s.mayGive(p.id) === 0)); assert.deepEqual(s.stops, [{ t: T0, by: "", pump: null }]);
  assert.equal(s.authorise("P3", "cy").why, "fu_why_busy"); must(s.up("P2", "P2-1", 1_000_000, 1)); assert.equal(s.mayGive("P2"), 0, "lifting a nozzle starts nothing"); s.down("P2", 1_000_000, 1);
  s.down("P1", 1_003_000, 1); assert.equal(s.now_["P1"]!.state, "stopped"); assert.equal(s.fills.find((f) => f.pump === "P1")!.amount, 600, "what flowed before the stop"); assert.equal(s.goOn("cy").why, "fu_why_role"); must(s.goOn("max")); assert.equal(s.now_["P1"]!.state, "free"); must(s.up("P1", "P1-1", 1_003_000, 2)); assert.equal(s.mayGive("P1"), null);
});

test("STN-06: one price change at midnight for 300 stations, 40 of them offline", () => {
  let t = T0; const now = (): number => t, net = new FuNetwork(), midnight = T0 + 18 * H;
  for (let i = 0; i < 300; i++) net.add(new LiveStation(setup({ id: `S${i}` }), `till-${i}`, now)); for (let i = 0; i < 40; i++) net.offline.add(`S${i}`);
  const told = net.price("NP-1", "petrol", 209_900, midnight, "ona"); assert.equal(Object.values(told).filter((x) => x === "waiting").length, 40); assert.equal(net.stations.get("S99")!.live.petrol, 200_000);
  const s = net.stations.get("S200")!; t = midnight - 60; must(s.up("P1", "P1-1", 1_000_000, 1)); must(s.prepay("P2", "petrol", 2_000, "cash", "cy")); t = midnight; for (const x of net.stations.values()) x.tick();
  assert.equal(net.without("NP-1").length, 40); assert.deepEqual(s.shown("petrol"), { sign: 209_900, pumps: { P1: { price: 200_000, until_free: true }, P2: { price: 200_000, until_free: true }, P3: { price: 209_900, until_free: false }, P4: { price: 209_900, until_free: false } } });
  s.down("P1", 1_010_000, 1); assert.equal(s.fills.at(-1)!.amount, 2_000, "10 litres at the price it began with"); assert.equal(s.shown("petrol").pumps["P1"]!.price, 209_900); must(s.up("P2", "P2-1", 1_000_000, 1)); s.down("P2", 1_010_000, 1); assert.equal(s.fills.at(-1)!.amount, 2_000);
  t += 2 * H; for (let i = 0; i < 40; i++) net.back(`S${i}`); assert.equal(net.without("NP-1").length, 0); const late = net.stations.get("S0")!.prices[0]!; assert.equal(late.live_t, midnight + 2 * H, "never backdated");
  for (const x of net.stations.values()) { const v = x.shown("petrol"); assert.ok(Object.values(v.pumps).every((p) => p.price === v.sign && v.sign === x.live.petrol)); }
});

test("STN-07: a regulated price needs two people and its reference, and no discount goes below it", () => {
  const { s, go } = world({ regulated: true, no_discount: true }), at = T0 + H;
  assert.equal(s.plan("petrol", 1_950_000, at, "max").why, "fu_why_ref"); assert.equal(s.plan("petrol", 1_950_000, at, "cy", "Order 12/2026").why, "fu_why_role");
  const wrong = must(s.plan("petrol", 1_950_000, at, "max", "Order 12/2026")).id; assert.equal(s.agree(wrong, "max", 1_950_000).why, "fu_why_second"); assert.equal(s.agree(wrong, "ona", 195_000).why, "fu_why_differs", "the owner types what the order says: ten times less");
  go(2 * H); s.tick(); assert.equal(s.live.petrol, 200_000, "it never went live"); const right = must(s.plan("petrol", 195_000, T0 + 3 * H, "max", "Order 12/2026")).id; must(s.agree(right, "ona", 195_000)); go(H); s.tick(); assert.equal(s.live.petrol, 195_000); assert.deepEqual([s.prices[1]!.by, s.prices[1]!.second, s.prices[1]!.ref], ["max", "ona", "Order 12/2026"]);
  s.s.pumps; must(s.authorise("P1", "abe", { off: 5_000 })); must(s.up("P1", "P1-1", 1_000_000, 1)); s.down("P1", 1_010_000, 1); assert.equal(s.fills.at(-1)!.amount, 1_950, "10 litres, no discount below the legal price");
  const free = world().s; must(free.authorise("P1", "abe", { off: 5_000 })); must(free.up("P1", "P1-1", 1_000_000, 1)); free.down("P1", 1_010_000, 1); assert.equal(free.fills.at(-1)!.amount, 1_950, "where discounts are free: 2.00 less 0.05");
});

test("STN-08: prices with three decimals in three units, and no cent lost over 10,000 sales", () => {
  assert.equal(fuAmount(10_000, 349_900), 3_499);                     // 10 US gallons at $3.499
  assert.equal(fuAmount(7_777, 652_900), 5_078);                      // 7.777 imperial gallons at £6.529: 5,077.6033 pence
  assert.equal(fuAmount(33_333, 184_900), 6_163);                     // 33.333 litres at 1.849: 6,163.2717 cents
  assert.equal(fuAmount(500, 1_000), 1); assert.equal(fuAmount(499, 1_000), 0);      // half a cent goes up, less goes down
  const { s } = world({ unit: "us_gallon", currency: "USD", prices: { petrol: 349_900, diesel: 399_900 }, digits: 9 }); let kept = 0n;
  for (let k = 0; k < 10_000; k++) { const p = `P${(k % 4) + 1}`, m = s.meters[`${p}-1`]!, q = 1_000 + (k * 37) % 19_000; must(s.up(p, `${p}-1`, m, k)); s.down(p, m + q, k); const f = s.fills.at(-1)!; kept += BigInt(q) * 349_900n; must(s.pay(f.id, "cash", f.amount, "cy")); }
  const total = sum(s.fills.map((f) => f.amount)); assert.equal(s.takings()["cash"], total); assert.equal(s.unpaid().length, 0); assert.ok(s.check().every((c) => c.diff === 0));
  assert.ok(s.fills.every((f) => { const d = BigInt(f.amount) * 1_000_000n - BigInt(f.qty) * 349_900n; return d > -500_000n && d <= 500_000n; }), "no sale is out by more than half a cent"); assert.ok(Math.abs(total - Number(kept / 1_000_000n)) < 200, "and the halves even out");
  const q = fuStopAt(2_000, 349_900); assert.deepEqual([q, fuAmount(q, 349_900)], [5_717, 2_000]);       // $20.00 first: 5.717 gallons
});
