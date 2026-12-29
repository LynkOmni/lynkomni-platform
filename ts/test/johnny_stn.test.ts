/** Johnny's LynkStation tasks (claude/lynkomni-lynkstation-tasks.md; master blueprint sections 88 and 112), for invented stations, on
 *  LynkStation alone. TST-001: every expected figure is worked by hand beside it. Money in cents, quantities in thousandths of a litre
 *  or gallon, prices in thousandths of a cent. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { FuNetwork, LiveStation } from "../src/stationlive.js";
import type { FuMode, FuPump, FuRes, FuSetup, FuWay } from "../src/stationlive.js";
import { FuCylinders, FuShifts, FuTanks } from "../src/stationstock.js";
import type { FuTank } from "../src/stationstock.js";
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

const TANKS: FuTank[] = [{ id: "T1", grade: "petrol", size: 40_000_000, level: 5_000_000, factor: 840, base: true, owner: "own" }, { id: "T2", grade: "diesel", size: 30_000_000, level: 4_000_000, factor: 820, base: true, owner: "own", chart: [[0, 0], [1_000, 12_000_000], [2_500, 30_000_000]] }];

test("STN-09 and STN-11: a tanker short in one of five compartments, warm fuel, and water in another", () => {
  const { s, go } = world(), t = new FuTanks(s, TANKS), at = (qty: number, tenths = 150): { qty: number; water: number; tenths: number } => ({ qty, water: 0, tenths });
  must(t.order("D-1", "Depot", [{ id: "1", tank: "T1", noted: 10_000_000, noted_tenths: 300 }, { id: "2", tank: "T1", noted: 8_000_000, noted_tenths: 300 }, { id: "3", tank: "T2", noted: 6_000_000, noted_tenths: 150 }, { id: "4", tank: "T2", noted: 5_000_000, noted_tenths: 150 }, { id: "5", tank: "T2", noted: 4_000_000, noted_tenths: 150 }], "max"));
  assert.equal(t.begin("D-1", "1", at(5_000_000), "max").why, "fu_why_quality", "never before the check"); for (const c of ["1", "2", "3", "4"]) assert.equal(must(t.quality("D-1", c, { water: 0, density_ok: true, colour_ok: true }, "cy")).passed, true);
  assert.equal(must(t.quality("D-1", "5", { water: 4, density_ok: true, colour_ok: true }, "cy")).passed, false); assert.equal(t.begin("D-1", "5", at(4_000_000), "max").why, "fu_why_quality", "STN-11: it never joins the tank"); assert.deepEqual(s.flags.at(-1), { t: T0, flag: "quality_failed", of: "D-1:5" });
  must(t.begin("D-1", "1", at(5_000_000), "max")); assert.equal(t.begin("D-1", "2", at(5_000_000), "max").why, "fu_why_busy"); must(s.up("P1", "P1-1", 1_000_000, 1)); s.down("P1", 1_045_000, 1); go(1800); must(t.end("D-1", "1", at(14_870_000, 250), "max"));
  must(t.begin("D-1", "2", at(14_870_000), "max")); must(t.end("D-1", "2", at(22_570_000, 250), "max")); assert.equal(t.finish("D-1", "max").why, "fu_why_open");
  assert.equal(t.begin("D-1", "3", { mm: 2_600, water: 0, tenths: 150 }, "max").why, "fu_why_reading", "outside the tank's chart: never made up"); must(t.begin("D-1", "3", at(4_000_000), "max")); must(t.end("D-1", "3", at(10_010_000), "max")); must(t.begin("D-1", "4", at(10_010_000), "max")); must(t.end("D-1", "4", at(14_990_000), "max")); must(t.finish("D-1", "max"));
  // 1: noted 10,000 at 30.0 degrees = 10,000 x (1 - 0.00084 x 15) = 9,874.000; came 9,870 + 45 sold = 9,915 at 25.0 = x 0.9916 = 9,831.714; 42.286 short, under 0.5 %
  // 2: noted 7,899.200; came 7,700 x 0.9916 = 7,635.320; 263.880 short: paid only for what came. 3: 10 litres more: the note is paid. 4: 20 short, under 25
  const r = t.trucks[0]!.result!; assert.deepEqual(r.parts.map((p) => [p.comp, p.short, p.check, p.pay]), [["1", 42_286, false, 9_874_000], ["2", 263_880, true, 7_635_320], ["3", -10_000, false, 6_000_000], ["4", 20_000, false, 5_000_000]]);
  assert.deepEqual([r.short, r.pay], [263_880, 28_509_320]); assert.equal(s.flags.at(-1)!.of, "D-1:2"); assert.equal(t.finish("D-1", "max").why, "fu_why_truck", "never paid twice"); assert.deepEqual([t.book("T1"), t.book("T2")], [22_570_000, 14_990_000]);
});

test("STN-10: a small loss every day for 30 days, told apart from normal differences", () => {
  const { s, go } = world({ pumps: pumps(1) }), t = new FuTanks(s, TANKS.map((x) => ({ ...x, level: 29_000_000, size: 100_000_000 }))), ways = [9_000, -11_000, 8_000, -9_000, 10_000, -12_000, 7_000]; let first = 0;
  // each day 900 litres of each are sold; both tanks read a few litres up or down, and T1 loses 9 litres more every day
  for (let d = 0; d < 30; d++) {
    go(86_000); for (const n of [1, 2]) { const m = s.meters[`P1-${n}`]!; must(s.up("P1", `P1-${n}`, m, d * 2 + n)); s.down("P1", (m + 900_000) % 1_000_000_000, d * 2 + n); } go(400);
    must(t.closeDay("T1", { qty: t.book("T1") + ways[d % 7]! - 9_000, water: 0, tenths: 150 }, "max")); must(t.closeDay("T2", { qty: t.book("T2") + ways[d % 7]!, water: 0, tenths: 150 }, "max")); if (!first && t.days.some((x) => x.leak)) first = d + 1;
  }
  assert.ok(t.days.every((x) => !x.check), "no single day is out of the ordinary: 20 litres and 0.5 % of 900"); assert.ok(first >= 14 && first <= 21, String(first)); assert.deepEqual(s.flags.map((f) => [f.flag, f.of]), [["leak", "T1"]], "one notice, for the right tank");
  assert.equal(t.days.filter((x) => x.tank === "T1").reduce((a, x) => a + x.diff, 0), -264_000);        // 4 weeks x 2 = 8, then 9 - 11 = -2: 6 litres up, less 30 x 9 = 270
  assert.ok(!t.days.some((x) => x.tank === "T2" && x.leak));
});

test("STN-16: 2,000 gas cylinders with deposits", () => {
  const { s, now } = world(), c = new FuCylinders(s, [{ id: "12kg", price: 1_500, deposit: 4_000 }]), ok = now() + 365 * 86_400, old = now() - 1; let n = 0; const add = (k: number, st: "full" | "empty", e: number): string[] => Array.from({ length: k }, () => { const id = `C${n++}`; must(c.add(id, "12kg", st, e, "max")); return id; });
  const full = add(1_700, "full", ok), badFull = add(100, "full", old), badEmpty = add(100, "empty", old); add(100, "empty", ok); assert.ok(badFull.every((x) => c.sell(x, "cy").why === "fu_why_expired")); assert.ok(badEmpty.every((x) => c.fill(x, "max").why === "fu_why_expired")); assert.equal(c.add("C0", "12kg", "full", ok, "max").why, "fu_why_twice");
  for (const x of full.slice(0, 1000)) assert.equal(must(c.sell(x, "cy")).pay, 5_500); assert.equal(c.held, 4_000_000); for (let i = 0; i < 600; i++) assert.equal(must(c.sell(full[1000 + i]!, "abe", full[i]!)).pay, 1_500, "an empty one back: only the gas"); assert.equal(c.held, 4_000_000);
  for (const x of full.slice(600, 800)) assert.equal(must(c.giveBack(x, "cy")).pay, 4_000); for (const x of full.slice(800, 810)) must(c.keep(x, "max")); assert.equal(c.giveBack(full[600]!, "cy").why, "fu_why_back", "a deposit goes back once"); assert.equal(c.sell(full[1600]!, "cy", "C1950").why, "fu_why_back");
  // held 4,000,000 - 200 x 4,000 - 10 x 4,000; sold 1,600 x 15.00; with customers 1,000 + 600 - 600 - 200 - 10
  assert.deepEqual([c.held, c.kept, c.sales, c.agrees()], [3_160_000, 40_000, 2_400_000, true]); assert.deepEqual(c.count(), { with_customer: 790, kept: 10, empty: 900, full: 100, expired: 200 });
  const other = new FuCylinders(s.takeOver("tab"), c.kinds); assert.deepEqual([other.held, other.count()], [c.held, c.count()], "the next keeper stands at the same place");
});

test("STN-17: old mechanical pumps and three shifts, from the meter readings", () => {
  const { s, go } = world({ pumps: pumps(1) }), h = new FuShifts(s), t = new FuTanks(s, TANKS), m = (a: number, b: number): Record<string, number> => ({ "P1-1": a, "P1-2": b });
  const one = must(h.open("abe", m(1_000_000, 999_900_000))).id; assert.equal(h.open("cy", m(1_000_000, 999_900_000)).why, "fu_why_busy"); go(8 * H); must(h.drop(one, 40_000, "abe")); assert.equal(h.close(one, { "P1-1": 1_250_000 }, 0, 0, "abe").why, "fu_why_reading"); must(h.close(one, m(1_250_000, 100_000), 25_500, 20_000, "abe"));
  // 250 litres at 2.00 and 200 at 1.80, over the last number of the meter: 500.00 + 360.00 = 860.00; 200.00 by phone, 660.00 due, 655.00 handed in
  assert.deepEqual([h.list[0]!.total, h.list[0]!.cash_due, h.list[0]!.diff], [86_000, 66_000, -500]); assert.deepEqual(s.flags, [{ t: T0 + 8 * H, flag: "cash_difference", of: one }]);
  const two = must(h.open("cy", m(1_250_000, 100_000))).id; go(H); must(h.priced(two, m(1_300_000, 100_000), { petrol: 200_000, diesel: 180_000 }, "cy")); must(s.plan("petrol", 210_000, s.clock(), "max")); go(7 * H); must(h.close(two, m(1_400_000, 160_000), 41_800, 0, "cy"));
  assert.deepEqual([h.list[1]!.total, h.list[1]!.diff], [41_800, 0]);                       // 50 x 2.00 + 100 x 2.10 + 60 x 1.80
  const three = must(h.open("abe", m(1_400_000, 160_000))).id; go(8 * H); must(h.close(three, m(1_401_000, 160_000), 300, 0, "abe")); assert.deepEqual([h.list[2]!.total, h.list[2]!.diff], [210, 90]);
  assert.deepEqual([t.book("T1"), t.book("T2")], [5_000_000 - 401_000, 4_000_000 - 260_000], "the tanks know it too"); assert.ok(s.check().every((x) => x.diff === 0));
});
