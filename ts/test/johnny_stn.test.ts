/** Johnny's LynkStation tasks (claude/lynkomni-lynkstation-tasks.md; master blueprint sections 88 and 112), for invented stations, on
 *  LynkStation alone. TST-001: every expected figure is worked by hand beside it. Money in cents, quantities in thousandths of a litre
 *  or gallon, prices in thousandths of a cent. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { FuNetwork, LiveStation } from "../src/stationlive.js";
import type { FuMode, FuPump, FuRes, FuSetup, FuWay } from "../src/stationlive.js";
import { FuCylinders, FuShifts, FuTanks } from "../src/stationstock.js";
import type { FuTank } from "../src/stationstock.js";
import { FuChargers } from "../src/stationcharge.js";
import type { FuCharge, FuPoint } from "../src/stationcharge.js";
import { FuFleet, fuPinCode } from "../src/stationfleet.js";
import type { FuFleetCard } from "../src/stationfleet.js";
import { FuBasket, FuHeadOffice } from "../src/stationbasket.js";
import type { FuBranch } from "../src/stationbasket.js";
import { LiveTill } from "../src/tilllive.js";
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

const FLAT = { bands: [{ from_min: 0, to_min: 0, kwh: 40_000 }], minute: 0, start: 0, idle_minute: 0, idle_free_s: 600 };
const points = (n: number, most: number, least?: number): FuPoint[] => Array.from({ length: n }, (_, i) => ({ id: `E${i + 1}`, most, ...(least ? { least } : {}) }));
/** A quarter of an hour: every car takes exactly the watts it was given; then the shares are looked at again. */
function quarter(c: FuChargers, go: (s: number) => void, at: Map<string, number>): void { go(900); for (const x of c.on()) { const wh = (at.get(x.point) ?? 0) + Math.floor(x.watts / 4); at.set(x.point, wh); must(c.meter(x.point, wh)); } c.turn(); }

test("STN-14: 20 chargers on power for 8", () => {
  const { s, go } = world(), c = new FuChargers(s, points(20, 7_400), 59_200, FLAT), at = new Map<string, number>();              // 8 x 7,400 W
  assert.equal(c.start("E1", { meter: 0, most: 7_400, seen: false }).why, "fu_why_price_first"); for (let i = 1; i <= 20; i++) must(c.start(`E${i}`, { meter: 0, most: 7_400, seen: true }));
  assert.deepEqual([...new Set(c.on().map((x) => x.watts))], [2_960]); assert.equal(c.used(), 59_200); const max = (): void => assert.ok(c.used() <= 59_200, String(c.used()));
  for (let q = 0; q < 4; q++) { quarter(c, go, at); max(); } for (let i = 1; i <= 10; i++) must(c.end(`E${i}`, at.get(`E${i}`)!)); assert.deepEqual([...new Set(c.on().map((x) => x.watts))], [5_920], "the ten left get the rest");
  for (let q = 0; q < 4; q++) { quarter(c, go, at); max(); } for (let i = 11; i <= 20; i++) must(c.end(`E${i}`, at.get(`E${i}`)!)); for (let i = 1; i <= 20; i++) must(c.leave(`E${i}`));
  // one hour at 2,960 W = 2.96 kWh = 1.18; the others 2.96 + 5.92 = 8.88 kWh = 3.55; all together 118.4 kWh = 59.2 kW for two hours
  assert.deepEqual(c.list.map((x) => x.bill!.total), [...Array<number>(10).fill(118), ...Array<number>(10).fill(355)]); assert.equal(sum(c.list.map((x) => c.given(x))), 118_400); for (const x of c.list) { must(c.pay(x.id, "cash", x.bill!.total, "cy")); assert.equal(c.due(x), 0); }
  // cars that need at least 4,140 W: 14 fit, 6 wait, and everybody gets a turn
  const w = world(), b = new FuChargers(w.s, points(20, 11_000, 4_140), 59_200, FLAT), m = new Map<string, number>(); for (let i = 1; i <= 20; i++) must(b.start(`E${i}`, { meter: 0, most: 11_000, seen: true })); assert.equal(b.on().filter((x) => x.state === "waiting_power").length, 6);
  for (let q = 0; q < 40; q++) { quarter(b, w.go, m); assert.ok(b.used() <= 59_200); assert.ok(b.on().every((x) => x.watts === 0 || x.watts >= 4_140)); } const got = b.on().map((x) => b.given(x)); assert.ok(Math.max(...got) - Math.min(...got) <= 1_057, "never further apart than one quarter of an hour: 59,200 / 14 / 4");
  must(b.power(30_000, "max")); assert.ok(b.used() <= 30_000, "less from the sun: less at once"); assert.equal(b.power(1, "cy").why, "fu_why_role");
});

test("STN-15: a charge over midnight at two prices, and a car that stays", () => {
  const { s, go } = world({ offset: H }), c = new FuChargers(s, points(2, 11_000), 22_000, { bands: [{ from_min: 360, to_min: 1320, kwh: 45_000 }, { from_min: 1320, to_min: 360, kwh: 25_000 }], minute: 0, start: 50, idle_minute: 30_000, idle_free_s: 600 });
  go(14 * H); must(c.hold("E1", "car-7", s.clock(), s.clock() + H, "cy")); assert.equal(c.start("E1", { meter: 0, most: 11_000, seen: true }).why, "fu_why_reserved"); must(c.start("E1", { meter: 500_000, most: 11_000, seen: true, who: "car-7" }));        // 21:00 here
  c.plan = { ...c.plan, bands: [{ from_min: 0, to_min: 0, kwh: 99_000 }] }; for (const wh of [11_000, 22_000, 30_000]) { go(H); must(c.meter("E1", 500_000 + wh)); } assert.equal(c.meter("E1", 500_001).why, "fu_why_reading"); go(H); must(c.end("E1", 536_000)); go(1_500); const b = must(c.leave("E1")).bill!;
  // 21 to 22: 11 kWh at 0.45 = 4.95; 22 to 1: 25 kWh at 0.25 = 6.25; start 0.50; stayed 25 minutes, 10 of them free: 15 x 0.30 = 4.50
  assert.deepEqual([b.lines.map((l) => [l.wh, l.amount]), b.start, b.idle_minutes, b.idle, b.total, b.worked_out], [[[11_000, 495], [25_000, 625]], 50, 15, 450, 1_620, false]);
  const p = must(c.pay(c.list[0]!.id, "card", 1_620, "")).id; assert.equal(c.list[0]!.pays[0]!.state, "waiting"); s.confirm(p, false); assert.equal(c.due(c.list[0]!), 1_620, "refused: still to pay"); must(c.pay(c.list[0]!.id, "cash", 1_620, "cy")); assert.equal(c.due(c.list[0]!), 0);
});

test("STN-04 and STN-05 (chargers): a power cut and the emergency stop", () => {
  const { s, go } = world(), c = new FuChargers(s, points(3, 7_400), 22_200, FLAT); must(c.start("E1", { meter: 1_000, most: 7_400, seen: true })); go(H); must(c.meter("E1", 8_400)); s.stop();
  assert.deepEqual([c.list[0]!.state, c.used()], ["stopped", 0]); assert.equal(c.start("E2", { meter: 0, most: 7_400, seen: true }).why, "fu_why_stopped"); must(s.goOn("max")); assert.equal(c.list[0]!.watts, 7_400);
  go(600); const b = new FuChargers(s.takeOver("tab"), c.points, 22_200, FLAT); assert.deepEqual(b.list, c.list as FuCharge[]); must(b.end("E1", 9_000)); assert.equal(must(b.leave("E1")).bill!.total, 320, "8 kWh by its own meter, after the cut: 8 x 0.40");
});

const fc = (id: string, o: Partial<FuFleetCard> = {}): FuFleetCard => ({ id, customer: "Haul", vehicle: `v-${id}`, pin: fuPinCode(id, "p"), offline: 200_000, state: "on", grades: null, stations: null, days: null, from_min: null, to_min: null, fill: null, day: null, month: null, fuel: ["diesel"], tank: null, ...o });
const drive = (s: LiveStation, p: string, nz: number, qty: number, no: number): void => { const n = `${p}-${nz}`, m = s.meters[n]!; must(s.up(p, n, m, no)); s.flow(p, (m + 10) % 1_000_000_000); s.down(p, (m + qty) % 1_000_000_000, no); };

test("STN-12: a fleet of 500 vehicles, limits, two stations that cannot hear each other, and one invoice", () => {
  const { s } = world(), cards = Array.from({ length: 500 }, (_, i) => fc(`c${i}`, { day: 300_000 })), f = new FuFleet(s, cards);
  for (let r = 0; r < 2; r++) for (let v = 0; v < 500; v++) { const p = `P${(v % 4) + 1}`; must(f.begin(p, `c${v}`, { pin: "p", grade: "diesel" })); drive(s, p, 2, 100_000 + 100 * v, r * 500 + v); }
  const inv = f.invoice("Haul", "2026-12"); assert.deepEqual([inv.lines.length, inv.qty, inv.total], [1_000, 124_950_000, 22_491_000]);       // 2 x (500 x 100 + 0.1 x 124,750) litres at 1.80
  assert.equal(s.takings()["account"], 22_491_000); assert.equal(s.unpaid().length, 0); assert.equal(new Set(inv.lines.map((l) => l.id)).size, 1_000);
  assert.equal(must(f.begin("P1", "c0", { pin: "p", grade: "diesel" })).ok, true); assert.equal(s.now_["P1"]!.stop, 100_000, "300 a day, 200 used"); drive(s, "P1", 2, 100_000, 5_000); assert.deepEqual(f.begin("P1", "c0", { pin: "p", grade: "diesel" }).all, ["day_limit"]); assert.equal(f.begin("P1", "c1", { pin: "x", grade: "diesel" }).why, "fu_why_pin");
  const a = world({ id: "A" }), b = world({ id: "B" }), fa = new FuFleet(a.s, [fc("x", { day: 300_000 })], () => false), fb = new FuFleet(b.s, [fc("x", { day: 300_000 })], () => false);
  for (const [w, g] of [[a.s, fa], [b.s, fb]] as const) { must(g.begin("P1", "x", { pin: "p", grade: "diesel" })); assert.equal(w.now_["P1"]!.stop, 200_000, "without the internet only the card's offline part"); drive(w, "P1", 2, 200_000, 1); assert.equal(w.flags.length, 0); }
  fa.heard(fb.uses); fb.heard(fa.uses); fa.heard(fb.uses); assert.deepEqual([a.s.flags.map((x) => x.flag), b.s.flags.map((x) => x.flag)], [["offline_over_limit"], ["offline_over_limit"]], "400 of 300: said once, on both sides"); assert.deepEqual(fa.uses, fb.uses); assert.equal(fa.invoice("Haul", "2026-12").total, 72_000);
});

test("STN-13: diesel for a petrol car, and more than the tank holds", () => {
  const { s, go } = world(), f = new FuFleet(s, [fc("car", { fuel: ["petrol", "premium_petrol"], tank: 60_000 })]), no = f.begin("P1", "car", { pin: "p", grade: "diesel", odometer: 10_000 }); assert.deepEqual([no.why, no.right], ["fu_why_wrong_fuel", ["petrol", "premium_petrol"]]); assert.equal(s.now_["P1"]!.held, 0, "nothing started");
  assert.equal(f.begin("P1", "car", { pin: "p", grade: "diesel", allow: { by: "cy", why: "says so" } }).why, "fu_why_wrong_fuel"); must(f.begin("P1", "car", { pin: "p", grade: "diesel", odometer: 10_000, allow: { by: "max", why: "heater tank" } })); assert.equal(s.now_["P1"]!.stop, 60_000); drive(s, "P1", 2, 5_000, 1); assert.equal(f.uses[0]!.allowed_by, "max");
  go(H); must(f.begin("P1", "car", { pin: "p", grade: "petrol", odometer: 9_990 })); drive(s, "P1", 1, 75_000, 2); assert.deepEqual(s.flags.map((x) => x.flag), ["over_tank", "odometer_back"]); assert.equal(s.fills.length, 2, "the sale stands; a person looks at it");
});

test("STN-19: a shortage, with the same daily limit for each vehicle at every pump and station", () => {
  const a = world({ id: "A" }), b = world({ id: "B" }), fa = new FuFleet(a.s, []), fb = new FuFleet(b.s, []), rule = { grades: ["petrol", "diesel"] as const, qty: 20_000, ref: "Order 7" };
  assert.equal(fa.setRation(rule, "cy").why, "fu_why_role"); assert.equal(fa.setRation({ ...rule, ref: "" }, "max").why, "fu_why_ref"); must(fa.setRation(rule, "max")); must(fb.setRation(rule, "max"));
  must(fa.rationed("P1", "code-1", "petrol", "abe")); assert.equal(a.s.now_["P1"]!.stop, 20_000); drive(a.s, "P1", 1, 12_000, 1); must(fa.rationed("P3", "code-1", "diesel", "abe")); assert.equal(a.s.now_["P3"]!.stop, 8_000, "another pump, another fuel, the same limit"); drive(a.s, "P3", 2, 8_000, 1); assert.equal(fa.rationed("P2", "code-1", "petrol", "abe").why, "fu_why_limit");
  fb.heard(fa.uses); assert.equal(fb.rationed("P1", "code-1", "petrol", "abe").why, "fu_why_limit", "the next station knows"); must(fb.rationed("P1", "code-2", "petrol", "abe")); drive(b.s, "P1", 1, 20_000, 1); must(fa.rationed("P1", "code-2", "petrol", "abe")); drive(a.s, "P1", 1, 5_000, 2); assert.equal(a.s.flags.length, 0);
  fa.heard(fb.uses); fb.heard(fa.uses); assert.deepEqual([a.s.flags.map((x) => x.flag), b.s.flags.map((x) => x.flag)], [["ration_over"], ["ration_over"]], "25 of 20, sold while they could not hear each other"); a.go(86_400); must(fa.rationed("P2", "code-1", "petrol", "abe")); assert.equal(a.s.now_["P2"]!.stop, 20_000, "a new day");
});

const SHOP = { labels: [], id: "S1", currency: "EUR", cash_step: 1, taxes: { included: true, bp: { full: 2_000, food: 1_000 } }, offers: [], offset_min: 0, people: [{ id: "cy", role: "cashier" as const }, { id: "max", role: "manager" as const }],
  items: [{ sku: "fuel", name: "Petrol", tax: "full" }, { sku: "diesel", name: "Diesel", tax: "full" }, { sku: "coffee", name: "Coffee", tax: "food" }, { sku: "wash", name: "Wash", tax: "full" }, { sku: "smoke", name: "Cigarettes", tax: "full", age: 18 }], prices: [["coffee", 350], ["wash", 1_200], ["smoke", 1_000]].map(([sku, price]) => ({ sku: String(sku), price: Number(price), from: 0 })) };

test("STN-18: fuel, a coffee, a wash and something age-checked in one basket, then a part of it back", () => {
  const { s, now } = world(), till = new LiveTill(SHOP, "K1", now), b = new FuBasket(s, till, { petrol: "fuel", diesel: "diesel" }, { unit: 2, money: 100 }, ["smoke"]); must(till.start("cy", 10_000) as FuRes);
  drive(s, "P1", 1, 40_000, 1); const f = s.fills[0]!, sale = must(till.open("cy")  as FuRes).id; must(b.add(sale, f.id)); assert.equal(b.add(sale, f.id).why, "fu_why_twice"); const line: Record<string, string> = {}; for (const [k, n] of [["coffee", 2], ["wash", 1], ["smoke", 1]] as const) line[k] = must(till.add(sale, k, n * 1000) as FuRes).id;
  assert.equal(till.total(sale).total, 10_900);            // 80.00 + 7.00 + 12.00 + 10.00
  assert.equal(till.pay(sale, "cash", 10_900).why, "tl_why_age"); must(till.age(sale, "id_seen", "cy") as FuRes); const card = must(till.pay(sale, "card", 9_000) as FuRes).id; assert.deepEqual(b.settle(sale), [], "the card is not confirmed yet"); assert.equal(s.due(f), 8_000);
  must(till.answer(sale, card, "confirmed") as FuRes); must(till.pay(sale, "cash", 1_900, { given: 2_000 }) as FuRes); assert.deepEqual(b.settle(sale), [f.id]); assert.deepEqual(b.settle(sale), []); assert.equal(s.due(f), 0);
  // tax inside: 102.00 at 20 % = 17.00; 7.00 at 10 % = 0.6364. Points: 40 litres x 2 = 80, and 29.00 in the shop = 29
  assert.deepEqual([b.tax(sale), b.earned(sale), b.left(sale)], [{ full: 1_700, food: 64 }, 109, { coffee: 2_000, wash: 1_000, smoke: 1_000 }]);
  const back = till.giveBack(sale, { [line["coffee"]!]: 1000, [line["smoke"]!]: 1000 }, "max", "changed his mind"); assert.deepEqual([back.ok, back.amount, back.ways!.map((w) => [w.way, w.amount])], [true, 1_350, [["card", 1_350]]]);
  // left: 80.00 + 3.50 + 12.00; tax 92.00 / 6 = 15.3333 and 3.50 / 11 = 0.3182; points 80 + 15; the coffee was drunk, the packet is back on the shelf
  assert.deepEqual([b.tax(sale), b.earned(sale), b.left(sale)], [{ full: 1_533, food: 32 }, 95, { coffee: 2_000, wash: 1_000 }]); assert.equal(s.fills[0]!.amount, 8_000, "the fill itself never changes");
});

test("STN-02 (shop): the till next to the pumps goes on without the internet too", () => {
  const { s, now } = world(), till = new LiveTill(SHOP, "K1", now), b = new FuBasket(s, till, { petrol: "fuel" }, { unit: 1, money: 100 }); must(till.start("cy", 0) as FuRes); for (let k = 0; k < 100; k++) { drive(s, "P2", 1, 10_000, k); const x = must(till.open("cy") as FuRes).id; must(b.add(x, s.fills.at(-1)!.id)); must(till.add(x, "coffee") as FuRes); must(till.pay(x, "cash", 2_350) as FuRes); assert.equal(b.settle(x).length, 1); }
  const cloud = new LiveStation(setup(), "cloud", now); cloud.join(s.log); assert.deepEqual([cloud.fills.length, cloud.unpaid().length, cloud.takings()["basket"]], [100, 0, 200_000]); assert.equal(till.count(235_000, "cy").diff, 0);       // 100 x (20.00 + 3.50)
});

test("STN-20: head office closes a month: 300 stations, own, dealer and consignment fuel", () => {
  let t = T0; const now = (): number => t, kinds = ["company", "dealer", "consignment"] as const, br: FuBranch[] = Array.from({ length: 300 }, (_, i) => { const s = new LiveStation(setup({ id: `S${i}`, pumps: pumps(1) }), `k${i}`, now), kind = kinds[i % 3]!; return { station: s, tanks: new FuTanks(s, [{ id: "T2", grade: "diesel", size: 60_000_000, level: 30_000_000, factor: null, base: false, owner: kind === "consignment" ? "consignment" : "own" }]), kind, dealer: kind === "dealer" ? `d${i}` : null, commission: 5_000, cost: { diesel: 120_000 }, tax_bp: 2_000 }; });
  // station i sells 1,000 + i litres a week at 1.80 and loses one litre a week; 2,000 litres come in the second week
  const posted: string[] = [], hq = new FuHeadOffice(br, ["ona"], (k, l) => { posted.push(k); return { ok: l.reduce((a, x) => a + x.debit - x.credit, 0) === 0 }; });
  for (let w = 0; w < 4; w++) { t = T0 + (w + 1) * 7 * 86_400; br.forEach((b, i) => { drive(b.station, "P1", 2, 1_000_000 + 1_000 * i, w); if (w === 1) { const q = (n: number): { qty: number; water: number; tenths: number } => ({ qty: n, water: 0, tenths: 150 }), v = b.tanks.book("T2"); must(b.tanks.order("D", "Depot", [{ id: "1", tank: "T2", noted: 2_000_000, noted_tenths: 150 }], "max")); must(b.tanks.quality("D", "1", { water: 0, density_ok: true, colour_ok: true }, "max")); must(b.tanks.begin("D", "1", q(v), "max")); must(b.tanks.end("D", "1", q(v + 2_000_000), "max")); must(b.tanks.finish("D", "max")); } if (w < 3 || i !== 7) must(b.tanks.closeDay("T2", { qty: b.tanks.book("T2") - 1_000, water: 0, tenths: 150 }, "max")); }); }
  assert.deepEqual(hq.close("2027-01", T0, t, "ona").open, ["S7"], "one station is still open: named, never guessed"); must(br[7]!.tanks.closeDay("T2", { qty: br[7]!.tanks.book("T2") - 1_000, water: 0, tenths: 150 }, "max")); assert.equal(hq.close("2027-01", T0, t, "d1").why, "fu_why_role"); must(hq.close("2027-01", T0, t, "ona")); assert.equal(hq.close("2027-01", T0, t, "ona").why, "fu_why_twice"); assert.deepEqual(posted, ["station:2027-01"]);
  const m = hq.closed.get("2027-01")!;
  // litres: 4 x (300,000 + 44,850) = 1,379,400; at 1.80 = 2,482,920.00; five sixths without tax = 2,069,100.00
  assert.deepEqual([m.sold, m.gross, m.net, m.tax], [1_379_400_000, 248_292_000, 206_910_000, 41_382_000]);
  // dealers (i = 1, 4 ... 298, together 14,950): 4 x (100,000 + 14,950) x 0.05 = 22,990.00. Own fuel left: 200 x 27,996 - 4 x (14,850 + 14,950) = 5,480,000 litres at 1.20
  assert.deepEqual([m.commission, m.stock], [2_299_000, 657_600_000]); const j = Object.fromEntries(m.journal.map((l) => [l.account, l.debit - l.credit]));
  // cost: 1,379,400 x 1.20; lost: 300 x 4 litres x 1.20; the supplier is owed for the third group: 460,200 x 1.20 + 100 x 4.80; dealers owe their takings: 459,800 x 1.80
  assert.deepEqual(j, { "1000": 165_528_000, "1100": 82_764_000, "1200": -110_400_000, "2000": -55_272_000, "2100": -41_382_000, "2460": -2_299_000, "4000": -206_910_000, "5000": 165_528_000, "5010": 144_000, "6370": 2_299_000 });
  // the stock account moved by what came (200 x 2,000 x 1.20) less this: 720,000,000 opening + 48,000,000 - 110,400,000
  assert.equal(200 * 30_000 * 120 + 200 * 2_000 * 120 - 110_400_000, m.stock);
  assert.deepEqual(hq.see("2027-01", "d1").map((r) => r.station), ["S1"]); assert.deepEqual(hq.see("2027-01", "d1", "S4"), []); assert.deepEqual(hq.see("2027-01", "nobody"), []); assert.equal(hq.see("2027-01", "ona").length, 300); assert.deepEqual(hq.looks.map((l) => l.ok), [true, false, false, true]);
});

test("STN-02 and STN-04 (chargers): what a charger did while nobody listened comes in with its own times", () => {
  const { s, go } = world(), c = new FuChargers(s, points(2, 11_000), 22_000, FLAT), at = { 1: "E1", 2: "E2" }; go(24 * H);
  const facts = [{ kind: "start", t: T0 + H, point: 1, charge: "7", wh: 1_000 }, { kind: "meter", t: T0 + 2 * H, point: 1, charge: "7", wh: 9_000 }, { kind: "end", t: T0 + 3 * H, point: 1, charge: "7", wh: 16_000 }, { kind: "state", t: T0 + 3 * H + 300, point: 1, state: "free" }, { kind: "start", t: T0 + 4 * H, point: 2, charge: "tx-9", wh: null }, { kind: "meter", t: T0 + 4 * H + 60, point: 2, charge: "tx-9", wh: 500 }, { kind: "unknown_end", t: T0, charge: "99", wh: 5 }];
  c.hear(facts, at, 11_000); c.hear(facts.slice(0, 6), at, 11_000); assert.deepEqual([c.list.length, c.list[0]!.readings.map((r) => r[0] - T0), c.list[0]!.state, c.list[0]!.bill!.total, c.list[0]!.left], [2, [H, 2 * H, 3 * H], "done", 600, T0 + 3 * H + 300]);       // 15 kWh at 0.40, said twice and billed once
  assert.deepEqual([c.list[1]!.readings[0], c.list[1]!.state, c.unplaced.map((x) => x.charge)], [[T0 + 4 * H, 500], "charging", ["99"]]);
});
