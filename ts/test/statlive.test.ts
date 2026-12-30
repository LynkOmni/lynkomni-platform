import test from "node:test"; import assert from "node:assert/strict";
import { LiveSheets, slNumber, slText, slTogether, slFormula, type SlReport } from "../src/statlive.js";
const P = [{ id: "own", role: "owner" }, { id: "man", role: "manager" }, { id: "ama", role: "cashier" }, { id: "kofi", role: "cashier" }];
const make = () => new LiveSheets(() => P, () => "2026-12-30");
const SALES = [["Day", "Branch", "Item", "Pieces", "Amount"], ["2026-10-05", "Kigali", "Tea", "2", "10.50"], ["2026-10-20", "Kigali", "Bread", "1", "4"], ["2026-11-02", "Huye", "Tea", "3", "15.75"], ["2026-11-02", "Huye", "Tea", "3", "15.75"], ["2026-12-01", "Kigali", " tea ", "4", "21"], ["2026-12-29", "Huye", "Milk", "", "1,200.25"]];
const rep = (o: Partial<SlReport>): Omit<SlReport, "id" | "by"> => ({ name: "R", shared: false, table: "T1", rows: [], cols: null, values: [{ col: "Amount", how: "sum" }], when: [], sort: "name", top: 0, pic: "table", goal: null, rules: [], ...o });

test("numbers are whole ten-thousandths and days are put together", () => {
  assert.equal(slNumber("1,200.25"), 12002500); assert.equal(slNumber("-3"), -30000); assert.equal(slNumber("12%"), 120000); assert.equal(slNumber("abc"), null); assert.equal(slNumber("1.23456"), null);
  assert.equal(slText(12002500), "1200.25"); assert.equal(slText(-5000), "-0.5");
  assert.equal(slTogether("2026-12-30", "week"), "2026-12-28"); assert.equal(slTogether("2026-12-30", "quarter"), "2026-Q4"); assert.equal(slTogether("2026-01-01", "week"), "2025-12-29");
  // (2 × 3) + (1 ÷ 4) = 6.25; dividing by nothing gives nothing
  assert.equal(slFormula("c1*c2+1/4", ["c1", "c2"], { c1: 20000, c2: 30000 }), 62500); assert.equal(slFormula("c1/c2", ["c1", "c2"], { c1: 20000, c2: 0 }), null); assert.equal(slFormula("-(c1-c2)", ["c1", "c2"], { c1: 20000, c2: 30000 }), 10000);
});
test("a table comes in, its columns are found, and the steps are kept for a newer file", () => {
  const T = make(); assert.equal(T.bring("Sales", SALES, "man").id, "T1"); assert.deepEqual(T.view("T1", "man")!.cols.map((c) => c.kind), ["day", "text", "text", "number", "number"]);
  assert.equal(T.bring("sales", SALES, "man").why, "slt_why_same"); assert.equal(T.bring("X", [["a"]], "man").why, "slt_why_rows"); assert.equal(T.doubles("T1", "man"), 1);
  assert.ok(T.addStep("T1", { do: "tidy", col: "Item" }, "man").ok); assert.ok(T.addStep("T1", { do: "replace", col: "Item", from: "tea", to: "Tea" }, "man").ok); assert.ok(T.addStep("T1", { do: "once", cols: [] }, "man").ok); assert.ok(T.addStep("T1", { do: "fill", col: "Pieces", value: "1" }, "man").ok);
  assert.ok(T.addStep("T1", { do: "formula", name: "Each", expr: "[Amount] / [Pieces]" }, "man").ok); assert.equal(T.addStep("T1", { do: "formula", name: "No", expr: "[Item] * 2" }, "man").why, "slt_why_formula"); assert.equal(T.addStep("T1", { do: "formula", name: "No", expr: "alert(1)" }, "man").why, "slt_why_formula");
  let v = T.view("T1", "man")!; assert.equal(v.rows.length, 5); assert.equal(v.rows[0]![5], 52500); assert.equal(v.rows[4]![3], 10000);
  assert.equal(T.addStep("T1", { do: "tidy", col: "Item" }, "ama").why, "slt_why_maker"); assert.deepEqual(T.renew("T1", [["Day", "Branch"], ["2026-12-30", "Huye"]], "man").missing, ["Item", "Pieces", "Amount"]);
  assert.ok(T.renew("T1", [["Amount", "Item", "Pieces", "Branch", "Day"], ["9", " tea ", "", "Kigali", "2026-12-30"], ["oops", "Milk", "2", "Huye", "2026-12-30"]], "man").ok); v = T.view("T1", "man")!; assert.deepEqual(v.rows[0], ["2026-12-30", "Kigali", "Tea", 10000, 90000, 90000]); assert.equal(v.unread[4], 1); assert.equal(v.rows[1]![4], null); assert.equal(v.rows[1]![5], null);
});
test("columns are split, joined together, and taken from another table without going in a circle", () => {
  const T = make(); T.bring("Sales", SALES, "man"); T.bring("Branches", [["Name", "Region", "Rent"], ["kigali", "Centre - A", "100"], ["Huye", "South - B", "50"]], "man");
  assert.ok(T.addStep("T2", { do: "split", col: "Region", by: "-", names: ["Part", "Letter"] }, "man").ok); assert.ok(T.addStep("T1", { do: "join", table: "T2", col: "Branch", other: "Name", take: ["Part", "Rent"] }, "man").ok); assert.equal(T.addStep("T2", { do: "join", table: "T1", col: "Name", other: "Branch", take: ["Item"] }, "man").why, "slt_why_join");
  assert.ok(T.addStep("T1", { do: "merge", cols: ["Branch", "Item"], by: " / ", name: "Both" }, "man").ok); assert.ok(T.addStep("T1", { do: "formula", name: "Twice", expr: "[Rent]*2" }, "man").ok);
  const r = T.view("T1", "man")!.rows[0]!; assert.deepEqual(r.slice(5), ["Centre", 1000000, "Kigali / Tea", 2000000]); assert.equal(T.drop("T2", "man").why, "slt_why_used");
  // somebody who may not open the other table sees its columns empty, and the rest stays in its place
  T.setSeen("T2", { seen: ["man"], rows: null, kept: {} }, "man"); assert.deepEqual(T.view("T1", "ama")!.rows[0]!.slice(5), [null, null, "Kigali / Tea", null]);
});
test("a report: rows, columns, every sum, filters, sorting, the first few and the rows behind", () => {
  const T = make(); T.bring("Sales", SALES, "man"); T.addStep("T1", { do: "once", cols: [] }, "man");
  // October 14.50, November 15.75, December 1,221.25; all 1,251.50
  const m = T.run(rep({ rows: [{ col: "Day", every: "month" }], values: [{ col: "Amount", how: "sum" }, { col: "Amount", how: "running" }, { col: "Amount", how: "change" }, { col: "", how: "count" }, { col: "Item", how: "distinct" }] }), "man")!;
  assert.deepEqual(m.lines.map((l) => [l.key[0], ...l.cells[0]!]), [["2026-10", 145000, 145000, null, 20000, 20000], ["2026-11", 157500, 302500, 12500, 10000, 10000], ["2026-12", 12212500, 12515000, 12055000, 20000, 20000]]); assert.deepEqual(m.total[0]!.slice(0, 3), [12515000, null, null]);
  const x = T.run(rep({ rows: [{ col: "Branch", every: "" }], cols: { col: "Day", every: "month" } }), "man")!; assert.deepEqual(x.across, ["2026-10", "2026-11", "2026-12"]); assert.deepEqual(x.lines.map((l) => [l.key[0], ...l.cells.map((c) => c[0])]), [["Huye", null, 157500, 12002500], ["Kigali", 145000, null, 210000]]);
  const t = T.run(rep({ rows: [{ col: "Item", every: "" }], values: [{ col: "Amount", how: "highest" }, { col: "Amount", how: "average" }, { col: "Amount", how: "lowest" }], sort: "down", top: 2, when: [{ col: "Amount", op: "more", value: "4" }] }), "man")!; assert.equal(t.used, 4); assert.deepEqual(t.lines.map((l) => l.cells[0]), [[12002500, 12002500, 12002500], [210000, 157500, 105000]]);
  // shares in hundredths of a per cent, whole: 145000/12515000 = 1.1586 %
  assert.equal(T.run(rep({ rows: [{ col: "Day", every: "month" }], values: [{ col: "Amount", how: "share" }] }), "man")!.lines[0]!.cells[0]![0], 11586);
  assert.deepEqual(T.behind("T1", m.lines[0]!.from, "man")!.rows.map((r) => r[4]), [105000, 40000]); assert.equal(T.run(rep({ when: [{ col: "Day", op: "last", value: "30" }] }), "man")!.used, 2); assert.equal(T.run(rep({ values: [{ col: "Item", how: "sum" }] }), "man"), null);
});
test("who sees what holds in every report, and only the maker or a manager changes one", () => {
  const T = make(); T.bring("Sales", SALES, "man"); assert.ok(T.setSeen("T1", { seen: ["ama"], rows: { col: "Branch", only: { ama: ["huye"] } }, kept: { Pieces: ["ama"] } }, "man").ok);
  const v = T.view("T1", "ama")!; assert.equal(v.rows.length, 3); assert.ok(!v.cols.some((c) => c.name === "Pieces")); assert.equal(T.view("T1", "kofi"), null); assert.equal(T.view("T1", "own")!.rows.length, 6);
  const k = T.keep(rep({ shared: true, rows: [{ col: "Branch", every: "" }] }), "man"); assert.ok(k.ok); assert.equal(T.reportsFor("ama").length, 1); assert.equal(T.run(T.reports[0]!, "ama")!.lines.length, 1); assert.equal(T.reportsFor("kofi").length, 0); assert.equal(T.dropReport(k.id!, "ama").why, "slt_why_maker");
  assert.equal(T.keep(rep({ name: "Pieces", values: [{ col: "Pieces", how: "sum" }] }), "ama").why, "slt_why_values"); assert.equal(T.drop("T1", "man").why, "slt_why_used"); assert.ok(T.keep(rep({ name: "Mine" }), "ama").ok); assert.equal(T.reportsFor("own").length, 1);
  assert.equal(T.suggest("T1", "man")!.pic, "line"); assert.equal(T.look("T1", "man")[3]!.empty, 1);
});
