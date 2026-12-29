#!/usr/bin/env node
// Writes contract/vectors/station-record.v1.json: five days of an invented station run through the real engines (stationlive.ts,
// stationstock.ts, stationfleet.ts), with everything that can happen in it, after `cd ts && npx tsc -p tsconfig.ci.json`.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = dirname(dirname(fileURLToPath(import.meta.url))), at = (x) => import(join(ROOT, "ts", "dist", "src", x));
const { LiveStation } = await at("stationlive.js"), { FuTanks, FuShifts } = await at("stationstock.js"), { FuFleet, fuPinCode } = await at("stationfleet.js"), { FuOrders } = await at("stationorders.js"), { FuHeadOffice } = await at("stationbasket.js"), { fuTruth } = await at("stationtruth.js"), { FuChargers } = await at("stationcharge.js"), { FuFood } = await at("stationfood.js"), { FuWash } = await at("stationwash.js"), { FuOutside } = await at("stationoutside.js");

function run(name, regulated, seed) {
  let t = 1_798_416_000, x = seed; const go = (n) => { t += n; }, r = (n) => { x = (x * 48271) % 2147483647; return x % n; }, must = (a) => { if (!a.ok) throw new Error(`${name}: ${a.why}`); return a; };
  const nozzle = (id, grade, tank, meter) => ({ id, grade, tank, meter });
  const setup = { id: name, unit: "litre", currency: "EUR", cash_step: 1, digits: 9, offset: 3600, regulated, no_discount: regulated, prices: { petrol: 200_000, diesel: 180_000 }, people: [["ona", "owner"], ["max", "manager"], ["cy", "cashier"], ["abe", "attendant"], ["dan", "driver"]].map(([id, role]) => ({ id, role })),
    pumps: [["P1", "postpay"], ["P2", "prepay"], ["P3", "card"], ["P4", "attendant"], ["M1", "attendant"]].map(([id, mode], i) => ({ id, mode, nozzles: [nozzle(`${id}-1`, "petrol", "T1", 1_000_000 * (i + 1)), nozzle(`${id}-2`, "diesel", "T2", 999_900_000)] })) };
  const tank = (id, grade, level) => ({ id, grade, size: 30_000_000, level, factor: 1_200, base: true, owner: "own" }), tanks = [tank("T1", "petrol", 9_000_000), tank("T2", "diesel", 25_000_000)];
  const s = new LiveStation(setup, "till", () => t), k = new FuTanks(s, tanks), sh = new FuShifts(s), card = (id, day) => ({ id, customer: "co", vehicle: `v-${id}`, pin: fuPinCode(id, "4321"), state: "on", grades: null, stations: null, days: null, from_min: null, to_min: null, fill: null, day, month: null, fuel: ["diesel"], tank: 80_000, offline: null }), cards = [card("C1", 200_000), card("C2", null)], fl = new FuFleet(s, cards);
  const orders = new FuOrders(s, { fuel: { diesel: { least: 10_000, most: 5_000_000 } }, gas: [{ id: "g13", price: 2_400, deposit: 1_500 }], fee: 500, free_from: null });
  const plan = { bands: [{ from_min: 0, to_min: 420, kwh: 25_000 }, { from_min: 420, to_min: 1_440, kwh: 41_000 }], minute: 2_000, start: 35, idle_minute: 10_000, idle_free_s: 300 }, ch = new FuChargers(s, [{ id: "E1", most: 50_000 }, { id: "E2", most: 22_000 }], 60_000, plan), food = new FuFood(s, [{ id: "tea", name: "Tea", price: 150 }, { id: "bun", name: "Bun", price: 235 }]), wash = new FuWash(s, [{ id: "w1", name: "Quick", price: 800, minutes: 5 }], ["B1"]);
  const out = new FuOutside(s, ch);
  let no = 0, days = 0; const pump = (p, n, q, wrap = 0) => { no += 1; const z = `${p}-${n}`, m = s.meters[z]; must(s.up(p, z, m + wrap, no)); s.flow(p, m + wrap + 1); go(60); s.down(p, (m + wrap + q) % 1e9, no); };
  for (let d = 0; d < 18; d++) {
    for (const f of s.unpaid()) { for (const p of f.pays) if (p.state === "waiting") s.confirm(p.id, true); if (s.asked(f) > 0) must(s.pay(f.id, "cash", s.asked(f), "cy")); }          // yesterday's are settled first
    const shift = must(sh.open("abe", { "M1-1": s.meters["M1-1"], "M1-2": s.meters["M1-2"] })).id, a = { ...s.meters };
    for (let i = 0; i < 6; i++) {
      go(600 + r(900)); const q = 5_000 + r(40_000);
      if (i === 0) { pump("P1", 1, q); const f = s.fills.at(-1); must(s.pay(f.id, "cash", 100, "cy")); must(s.pay(f.id, "card", f.amount - 100, "cy")); s.confirm(s.fills.at(-1).pays[1].id, r(4) > 0); }
      if (i === 1) { const way = r(2) ? "cash" : "card", p = must(s.prepay("P2", "diesel", 5_000, way, way === "cash" ? "cy" : "")); if (way === "card") s.confirm(p.id, true); pump("P2", 2, Math.min(q, 27_000)); const f = s.fills.at(-1); if (f.back && r(2)) must(s.giveBack(f.id, way === "cash" ? "cy" : "provider")); }
      if (i === 2) { const p = must(s.prepay("P3", "petrol", 3_000, "wallet", "")); s.confirm(p.id, d % 3 !== 0); if (d % 3) pump("P3", 1, d % 3 === 1 ? 0 : 9_000); }
      if (i === 3) { must(s.authorise("P4", "abe", { off: regulated ? 0 : 1_000 })); pump("P4", 2, q); const f = s.fills.at(-1); if (d % 6 === 5) must(s.driveOff(f.id, "cy")); else if (d % 6 === 3) must(s.testFill(f.id, "max")); else must(s.pay(f.id, "mobile_money", f.amount, "cy")); }
      if (i === 4 && d % 2) { must(fl.begin("P3", d % 4 === 1 ? "C1" : "C2", { pin: "4321", grade: "diesel", odometer: 1_000 + d * 100 })); pump("P3", 2, 30_000); }
      if (i === 5 && d === 6) { const m = s.meters["P1-1"]; must(s.up("P1", "P1-1", m, 9_999)); s.stop(null, "abe"); must(s.goOn("max")); must(s.powerBack({ ...s.meters, "P1-1": m + 4_000, "P4-1": s.meters["P4-1"] + 700 })); }
      if (i === 5 && d === 9) pump("P4", 1, 8_000, 250);
    }
    if (d === 4) { const id = must(s.plan("petrol", 210_000, t + 60, "max", "Order 1")).id; if (regulated) must(s.agree(id, "ona", 210_000)); must(sh.priced(shift, { "M1-1": a["M1-1"] + 1_000, "M1-2": a["M1-2"] }, { ...s.live }, "abe")); go(61); s.tick(); must(s.plan("petrol", 215_000, t + 40 * 86_400, "max", "Order 2")); }
    if (d === 2) fl.heard([{ id: "S9/x", card: "C1", vehicle: "v-C1", station: "S9", grade: "diesel", qty: 30_000, amount: 5_400, t: t - 50, odometer: null, allowed_by: null }]);
    if (d % 2 === 0) {
      must(ch.start("E1", { meter: d * 50_000, most: 40_000, seen: true })); go(700); must(ch.meter("E1", d * 50_000 + 6_100)); go(1_500); const c = must(ch.end("E1", d * 50_000 + 21_300)).id; go(400 * (d % 3)); must(ch.leave("E1")); const x = ch.list.find((y) => y.id === c), p = must(ch.pay(c, d % 4 ? "cash" : "card", ch.due(x), d % 4 ? "cy" : "")); if (d % 4 === 0 && d !== 8) s.confirm(p.id, true);
      must(food.order(`f${d}`, "c", { tea: 2, bun: 1 }, "P1")); if (d !== 14) food.answered(`f${d}`, d !== 4); if (![4, 14].includes(d)) { if (d % 6 === 0) { must(food.cannot(`f${d}`, "cy")); if (d) food.answered(`f${d}`, true); } else { must(food.ready(`f${d}`, "cy")); if (d !== 2) must(food.hand(`f${d}`, "abe")); } }
      must(wash.buy(`w${d}`, "B1", "w1")); wash.answered(`w${d}`, d !== 6); if (d !== 6) { wash.said("B1", "in"); if (d % 10 === 0) { wash.said("B1", "broke"); wash.said("B1", "works"); if (d) wash.answered(`w${d}`, true); } else wash.said("B1", "done"); }
    }
    if ([1, 5, 11, 13].includes(d)) {                       // another company's card: yes, no, no answer in time, a yes and nothing filled
      const id = must(out.card("P4", "ref-7", "diesel", 5_000 + d)).id; if (d !== 11) s.write("outside.said", { id, ok: d !== 5, most: 60_000, why: d === 5 ? "blocked" : "" }, "provider", `outside:${id}/said`); if (d === 11) go(181); out.follow();
      if (d === 1 || d === 13) pump("P4", 2, d === 1 ? 41_000 : 0); if (d === 1) s.confirm(`${id}/pay`, true);
    }
    if (d === 3) { const id = must(out.driver("roaming", "E2", "ref-8")).id; s.write("outside.said", { id, ok: true }, "provider", `outside:${id}/said`); out.follow(); must(out.charge(id, { meter: 100, most: 11_000, seen: true })); go(1_800); must(ch.end("E2", 5_600)); must(ch.leave("E2")); must(out.finish(id)); s.confirm(ch.list.at(-1).pays[0].id, true); }
    if (d === 8) {
      const day = Math.floor(t / 86_400); must(orders.place("o1", "c", "x", { kind: "fuel", grade: "diesel", qty: 500_000, day }, "123456")); must(orders.place("o2", "c", "x", { kind: "gas", gas: "g13", count: 2, empties: 2, day }, "123456")); must(orders.place("o3", "c", "x", { kind: "fuel", grade: "diesel", qty: 20_000, day }, "123456"));
      for (const o of ["o1", "o2"]) { must(orders.answer(o, true, "cy")); must(orders.leave(o, "van", "dan")); } must(orders.answer("o3", false, "cy", "Too far")); must(orders.deliver("o1", "123456", "dan", { from: 100, to: 480_100 })); must(orders.deliver("o2", "123456", "dan", { count: 2, empties: 1 })); orders.answered("o1", true); must(orders.cash("o2", 10_000, "dan"));
    }
    if (d === 7) must(orders.load("van", "P1-2", 1_500_000, "dan"));
    must(sh.drop(shift, 1_000, "abe")); go(60); must(sh.close(shift, { "M1-1": a["M1-1"] + 20_000 + r(9_000), "M1-2": (a["M1-2"] + 15_000) % 1e9 }, 5_000, 0, "abe"));
    if (d === 10) {
      must(k.order("D1", "Depot", [{ id: "1", tank: "T1", noted: 10_000_000, noted_tenths: 210 }, { id: "2", tank: "T2", noted: 1_000_000, noted_tenths: 180 }], "max")); must(k.quality("D1", "1", { water: 0, density_ok: true, colour_ok: true }, "max")); must(k.quality("D1", "2", { water: 4, density_ok: true, colour_ok: true }, "max"));
      const b = k.book("T1"); must(k.begin("D1", "1", { qty: b, water: 0, tenths: 180 }, "max")); go(300); pump("P1", 1, 20_000); must(k.end("D1", "1", { qty: b + 9_880_000 - 20_000, water: 0, tenths: 190 }, "max")); must(k.finish("D1", "max"));
    }
    go(3_600); days += 1; must(k.closeDay("T1", { qty: k.book("T1") - 9_000 - (r(5) - 2) * 100, water: d === 12 ? 30 : 0, tenths: 150 }, "max")); must(k.closeDay("T2", { qty: k.book("T2") + (d % 2 ? 1 : -1) * r(4_000) - (d === 15 ? 90_000 : 0), water: 0, tenths: 150 }, "max")); go(86_400 - 9_000);
  }
  pump("P1", 1, 7_000);
  const from = 1_798_416_000, to = k.days.at(-1).t, months = ["company", "dealer", "consignment"].map((kind) => {
    const terms = { kind, commission: 5_250, cost: { petrol: 131_000, diesel: 127_500 }, tax_bp: 1_925 }, hq = new FuHeadOffice([{ station: s, tanks: k, dealer: kind === "dealer" ? "d1" : null, ...terms }], ["ona"]); must(hq.close("m", from, to, "ona")); const { station, kind: _k, lines, ...rest } = hq.closed.get("m").rows[0];
    return { terms, from, to, row: { ...rest, lines: lines.map((l) => [l.account, l.debit - l.credit]) } };
  });
  return { setup: { ...setup, tanks }, cards, log: s.log, months, truth: fuTruth(s, k, fl, { charge: ch, food, wash, orders, outside: out }) };
}
const out = { about: "GENERATED by tools/station_record_vectors.mjs from the station's real engines. Never edit by hand.", cases: [run("S1", false, 11), run("S2", true, 77)] };
writeFileSync(join(ROOT, "contract/vectors/station-record.v1.json"), `${JSON.stringify(out)}\n`); console.log("wrote contract/vectors/station-record.v1.json", out.cases.map((c) => [c.log.length, c.truth.fills.length, c.truth.flags.length]));
