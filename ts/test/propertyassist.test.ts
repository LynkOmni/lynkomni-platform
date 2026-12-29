/** LynkAssist in LynkProperty: every figure is worked by hand beside it, and nothing private comes out. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveProperty } from "../src/propertylive.js";
import { LiveUpkeep } from "../src/propertycare.js";
import { paAnswer, paMay, paToday } from "../src/propertyassist.js";
import type { PaAsk } from "../src/propertyassist.js";

const make = () => {
  const c = { day: "2025-12-20" }, H = new LiveProperty([["own", "owner"], ["man", "manager"], ["acc", "accountant"], ["let", "letting"], ["car", "caretaker"]].map(([id, role]) => ({ id: id!, name: id!, role: role as "owner" })), () => c.day, () => null);
  const K = new LiveUpkeep(H, () => Date.parse(`${c.day}T09:00:00Z`) / 1000), place = (name: string, currency: string): string => H.addPlace("man", { name, kind: "building", currency, country: "XX", owners: [{ owner: "ann", bp: 10000 }], from: "2025-01-01", fee_bp: 800, keep: 0, cost_limit: 0 }).id!;
  const unit = (p: string, name: string): string => H.addUnit("man", { place: p, name, kind: "home", area: 5000 }).id!;
  const lease = (u: string, who: string, rent: number, from: string, to: string | null): string => { const id = H.write("let", { unit: u, tenants: [who], kind: "home", from, to, rent, every: "month", align: "start", due_in: 4, extras: [], steps: [], free: [], deposit: 50000, notice_days: 30, rise: { kinds: ["percent"], told_days: 60, months_between: 12, cap_bp: 500 }, late: null, words: "Standard" }).id!; H.agree(id, "man"); H.sign(id, who, H.hash(H.lease(id)!)); return id; };
  const p1 = place("River House", "USD"), p2 = place("Sea House", "EUR"), a1 = unit(p1, "A1"), a2 = unit(p1, "A2"), a3 = unit(p1, "A3"), b1 = unit(p2, "B1");
  return { c, H, K, p1, p2, a1, a2, a3, b1, l1: lease(a1, "Tom Secret", 100000, "2026-01-01", "2026-04-30"), l2: lease(a2, "Zoe Secret", 80000, "2026-01-01", null), l3: lease(b1, "Kim Secret", 60000, "2026-01-01", null) };
};

test("rent that is late, to come and in: exact, by unit and day, and two currencies are never added", () => {
  const { c, H, K, p1, p2, a1, a2, b1, l1, l2 } = make(); c.day = "2026-02-10"; H.billAll("acc", "2026-03-31");
  H.pay("acc", l1, 150000, "cash");                                                  // January 1,000.00 and half of February
  H.pay("acc", l2, 80000, "cash");                                                   // January only
  const due = (id: string): string[] => H.bills.filter((b) => b.lease === id && H.open(b) > 0 && b.due < c.day).map((b) => b.due).sort();
  const late = paAnswer(H, K, "acc", "rent_late")!;
  assert.deepEqual(new Set(late.rows.map((r) => `${r.unit} ${r.n} ${r.currency}`)), new Set([`${a1} 50000 USD`, `${a2} 80000 USD`, `${b1} 120000 EUR`]));
  assert.equal(late.rows[0]!.unit, b1); assert.equal(late.rows[0]!.more, due("" + H.leases[2]!.id)[0]);      // the oldest first, with the first day it was late
  assert.deepEqual(late.totals, [{ currency: "EUR", n: 120000, of: null }, { currency: "USD", n: 130000, of: null }]);
  const soon = paAnswer(H, K, "own", "rent_soon")!; assert.deepEqual(soon.totals.map((x) => [x.currency, x.n]), [["EUR", 60000], ["USD", 180000]]); assert.ok(soon.rows.every((r) => r.unit === null && r.more > c.day));   // March
  const came = paAnswer(H, K, "man", "rent_in")!;                                    // February: 500.00 of 1,800.00 is 27.77 percent; nothing of 600.00
  assert.deepEqual(came.totals, [{ currency: "EUR", n: 0, of: 60000 }, { currency: "USD", n: 50000, of: 180000 }]); assert.deepEqual(came.rows.map((r) => [r.place, r.n]), [[p1, 2777], [p2, 0]]);
});

test("empty homes, agreements that end, deposits, repairs and papers", () => {
  const { c, H, K, a1, a2, a3, p1, l1 } = make(); H.takeDeposit("acc", l1, 50000, "scheme", "S-1");
  c.day = "2026-03-01"; assert.deepEqual(paAnswer(H, K, "let", "ending_soon")!.rows.map((r) => [r.unit, r.more, r.n]), [[a1, "2026-04-30", 60]]);   // 30 in March, 30 in April
  assert.deepEqual(paAnswer(H, K, "let", "homes_empty")!.rows.map((r) => [r.unit, r.n]), [[a3, -1]]); assert.deepEqual(paAnswer(H, K, "acc", "deposits_back")!.rows, []);
  c.day = "2026-05-10"; const e = paAnswer(H, K, "let", "homes_empty")!.rows; assert.deepEqual(e.map((r) => [r.unit, r.more, r.n]), [[a1, "2026-05-01", 10], [a3, "", -1]]);
  assert.deepEqual(paAnswer(H, K, "acc", "deposits_back")!.totals, [{ currency: "USD", n: 50000, of: null }]);
  const j = K.report("man", { place: p1, unit: a2, kind: "plumbing", what: "Tap drips at Zoe Secret's" }).id!; K.paper("man", { place: p1, unit: null, what: "Lift check", ref: "L-1", ends: "2026-05-08" }); K.paper("man", { place: p1, unit: null, what: "Fire check", ref: "F-1", ends: "2026-06-09" }); K.paper("man", { place: p1, unit: null, what: "Roof", ref: "R-1", ends: "2027-01-01" });
  c.day = "2026-05-13"; assert.deepEqual(paAnswer(H, K, "car", "repairs_open")!.rows.map((r) => [r.unit, r.more, r.n]), [[a2, "plumbing", 3]]); assert.equal(K.jobs.find((x) => x.id === j)!.state, "new");
  assert.deepEqual(paAnswer(H, K, "car", "papers_ending")!.rows.map((r) => [r.more, r.n]), [["Lift check", -5], ["Fire check", 27]]);
});

test("each role asks only its own questions, no tenant is ever named, and nothing changes", () => {
  const { c, H, K, p1 } = make(); c.day = "2026-02-10"; H.billAll("acc", "2026-02-28"); K.report("man", { place: p1, kind: "gas", what: "Smell" });
  assert.deepEqual(paMay(H, "car"), ["repairs_open", "papers_ending"]); assert.equal(paAnswer(H, K, "car", "rent_late"), null); assert.deepEqual(paMay(H, "stranger"), []); assert.equal(paMay(H, "own").length, 8);
  const was = JSON.stringify([H.leases, H.bills, H.pays, K.jobs]), said = JSON.stringify((paMay(H, "own") as PaAsk[]).map((q) => paAnswer(H, K, "own", q)));
  assert.ok(!/Secret/.test(said)); assert.equal(JSON.stringify([H.leases, H.bills, H.pays, K.jobs]), was);
});

test("what waits for a yes is told only to those who may give it", () => {
  const { H, K, a3, p1 } = make(); assert.deepEqual(paToday(H, K, "own"), []);
  H.write("let", { unit: a3, tenants: ["Ola"], kind: "home", from: "2026-01-01", to: null, rent: 1000, every: "month", align: "start", due_in: 4, extras: [], steps: [], free: [], deposit: 0, notice_days: 30, rise: { kinds: ["percent"], told_days: 60, months_between: 12, cap_bp: 500 }, late: null, words: "Standard" }); H.cost("acc", { place: p1, kind: "repair", what: "Door", amount: 900, day: H.today() });
  assert.deepEqual(paToday(H, K, "man"), [{ what: "agreements", n: 1 }, { what: "costs", n: 1 }]); assert.deepEqual(paToday(H, K, "car"), []); assert.deepEqual(paToday(H, K, "acc"), []);
});
