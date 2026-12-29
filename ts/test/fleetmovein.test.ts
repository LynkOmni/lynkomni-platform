/** A fleet from another system. Johnny's MOT-30; every expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveFleetIn } from "../src/fleetmovein.js";
import { LiveMotion } from "../src/motionlive.js";

const NOW = Date.UTC(2026, 11, 29, 10) / 1000, DEC: Record<string, number> = { RWF: 0, USD: 2, TND: 3 };
const V = ["ref", "name", "energy", "tank", "reading_km"], P = ["vehicle_ref", "name", "every_km", "every_days", "last_done_on", "last_km"], D = ["vehicle_ref", "kind", "ends_on"], C = ["vehicle_ref", "paid_on", "kind", "amount", "currency", "reference"];

test("MOT-30 500 vehicles, their services, papers and costs from another system, with seven mistakes in the files", () => {
  const m = new LiveMotion([{ id: "owe", role: "owner" }, { id: "dan", role: "driver" }], () => NOW), x = new LiveFleetIn(m, (c) => DEC[c] ?? 2, () => "2026-12-29");
  const cars = Array.from({ length: 500 }, (_, i) => [`F${i + 1}`, `Truck ${i + 1}`, i % 10 ? "liquid" : "electric", "80", String(100_000 + i)]);
  const spoilt = cars.map((r) => [...r]); spoilt[9]![0] = "F1"; spoilt[99]![1] = "truck 1"; spoilt[499]![2] = "steam";                 // rows 10, 100 and 500
  const bad = x.moveIn("owe", "vehicles", V, spoilt); assert.equal(bad.why, "report_has_errors");
  assert.deepEqual(bad.errors!.map((e) => [e.row, e.column, e.issue]), [[10, "ref", "duplicate_ref"], [100, "name", "duplicate_ref"], [500, "energy", "unknown_type"]]); assert.equal(m.units.length, 0, "nothing joins while a row has a mistake");
  assert.equal(x.moveIn("dan", "vehicles", V, cars).why, "not_allowed"); assert.equal(x.moveIn("owe", "vehicles", V, cars).n, 500);
  assert.deepEqual([m.units[0]!.reading_m, m.units[0]!.tank, m.units[499]!.reading_m], [100_000_000, 80_000, 100_499_000]);
  assert.equal(x.check("vehicles", V, cars).errors.length, 1000, "the same file twice is refused, for its reference and its name");

  // Every 20,000 km or 180 days, last done at 85,000 km on 2 July 2026: 5,000 km are left (100,000 - 85,000 = 15,000 driven) and
  // 2 July + 180 days is 29 December, today: due.
  const plans = [["F1", "Oil", "20000", "180", "02/07/2026", "85000"], ["F2", "Brakes", "40000", "", "", "70001"]];
  assert.deepEqual(x.check("service_plans", P, [...plans, ["F3", "Oil", "", "", "", ""], ["F4", "Oil", "10000", "", "31/12/2026", "200000"], ["F999", "Oil", "1", "", "", ""]], "day_first").errors.map((e) => [e.row, e.column, e.issue]),
    [[3, "every_km", "required_empty"], [4, "last_done_on", "bad_date"], [4, "last_km", "bad_number"], [5, "vehicle_ref", "unknown_ref"]]);
  assert.equal(x.moveIn("owe", "service_plans", P, plans, "day_first").n, 2);
  const due = m.due(m.units[0]!.id)[0]!; assert.deepEqual([due.state, due.left_m, due.left_days], ["due", 5_000_000, 0]);
  assert.deepEqual([m.due(m.units[1]!.id)[0]!.left_m, m.due(m.units[1]!.id)[0]!.state], [10_000_000, "ok"]);                             // 70,001 + 40,000 - 100,001; a tenth of 40,000 is 4,000

  assert.equal(x.check("vehicle_papers", D, [["F1", "driver_licence", "2027-02-30"]]).errors.length, 2);
  assert.equal(x.moveIn("owe", "vehicle_papers", D, [["F1", "insurance", "2027-01-05"], ["Truck 2", "inspection", "2026-12-01"]]).n, 2);
  assert.deepEqual(m.remind().map((r) => [r.kind, r.left_days]), [["insurance", 7]]); assert.equal(m.blocks(m.units[1]!.id, "").expired.length, 1);
  assert.equal(x.moveIn("owe", "vehicle_papers", D, [["F1", "insurance", "2027-01-05"]]).errors![0]!.issue, "duplicate_ref");

  // 12.5 is no amount in a currency without parts; 12.345 is one in a currency with three decimals.
  const costs = [["F1", "2025-03-01", "repair", "125000", "RWF", "A1"], ["F1", "2025-04-01", "toll", "12.50", "USD", "A2"], ["F1", "2025-05-01", "toll", "12.345", "TND", "A3"], ["F1", "2025-06-01", "toll", "7.5", "USD", "A4"]];
  assert.deepEqual(x.check("vehicle_costs", C, [...costs, ["F1", "2025-03-01", "toll", "12.5", "RWF", "A5"], ["F1", "2025-03-01", "toll", "0", "USD", "A6"], ["F1", "2027-03-01", "toll", "1", "USD", "A2"]]).errors.map((e) => [e.row, e.column, e.issue]),
    [[5, "amount", "bad_amount"], [6, "amount", "bad_amount"], [7, "paid_on", "bad_date"], [7, "reference", "duplicate_ref"]]);
  assert.equal(x.moveIn("owe", "vehicle_costs", C, costs).n, 4);
  assert.deepEqual(m.costOf(m.units[0]!.id, "2025-01-01", "2026-12-31", "owe")!.map((c) => [c.currency, c.total]).sort(), [["RWF", 125_000], ["TND", 12_345], ["USD", 2_000]]);
  assert.equal(x.check("vehicle_costs", ["vehicle_ref", "amount"], [["F1", "1"]]).errors.every((e) => e.issue === "missing_column"), true);
});
