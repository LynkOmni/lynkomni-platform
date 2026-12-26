import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveMotion } from "../src/motionlive.js";
import { LiveFleet, flBooksDoor, flMilli } from "../src/fleetlive.js";
import type { FlAsk, FlBooks } from "../src/fleetlive.js";
import { LiveBooks } from "../src/acclive.js";

const T0 = Date.parse("2026-11-20T10:00:00Z") / 1000, H = 3600, D = 86_400;
const WORDS: Record<FlAsk, string> = { cost_most: "Which vehicle cost the most?", cost_km: "Which vehicle costs the most a km?", fuel_high: "Which vehicle uses the most fuel?", check_fills: "Which fills should we check?", service: "Which vehicles need a service soon?", papers: "Which papers end soon?", unsafe: "Which vehicles are not safe to drive?", stood_still: "Which vehicles stood still the most?", drove_most: "Which vehicle drove the farthest?" };

function fleet(): { M: LiveMotion; F: LiveFleet; at: (t: number) => void; a: string; b: string; B: { sent: { amount: number; key: string }[]; st: Record<string, "posted" | "waiting" | "gone"> } } {
  let now = T0 - 19 * D;                                                                        // 1 November 2026, 10:00
  const people = [{ id: "grace", role: "owner" }, { id: "ama", role: "accountant" }, { id: "Paul", role: "driver" }], M = new LiveMotion(people, () => now);
  const B = { sent: [] as { amount: number; key: string }[], st: {} as Record<string, "posted" | "waiting" | "gone"> };
  const door: FlBooks = { currency: () => "USD", send: (o) => { B.sent.push({ amount: o.amount, key: o.key }); B.st[o.key] = "waiting"; return { ok: true }; }, state: (k) => B.st[k] ?? "gone" };
  const F = new LiveFleet(() => M, () => door), a = M.addUnit({ name: "Van 1", kind: "vehicle", tank: 60_000, by: "grace" }).id!, b = M.addUnit({ name: "Van 2", kind: "vehicle", tank: 60_000, by: "grace" }).id!;
  let n = 0;
  const trip = (unit: string, t: number, km: number): void => { M.trips.push({ id: `t${++n}`, unit, driver: "Paul", purpose: "business", claimed: null, differs_m: 0, start: t, end: t + H, distance_m: km * 1000, duration_s: H, stopped_s: 0, stops: 0, idle_s: 0, gaps: 0, top_mms: 0, open: false }); };
  const fill = (unit: string, amount: number, cost: number): void => { assert.ok(M.addFill({ unit, amount, cost, currency: "USD", full: true, by: "Paul" }).ok); };
  fill(a, 40_000, 6000); fill(b, 40_000, 6000);
  trip(a, now + H, 400); trip(b, now + H, 200);
  now += 2 * D; fill(a, 36_000, 5400); fill(b, 24_000, 3600);
  trip(a, now + H, 100); now = T0; fill(a, 11_000, 1650);
  return { M, F, at: (t) => { now = t; }, a, b, B };
}

test("a typed amount is whole thousandths or nothing", () => {
  assert.deepEqual(["42.5", "42,5", "40", "0.125", "1.2345", "-3", "4 2", ""].map(flMilli), [42_500, 42_500, 40_000, 125, null, null, null, null]);
});

test("the table: distance, costs, a kilometre's cost and fuel use, worked by hand", () => {
  const { F, a, b } = fleet(), s = F.span("this_month"), rows = F.table(s, "grace")!, x = rows.find((r) => r.unit === a)!, y = rows.find((r) => r.unit === b)!;
  assert.deepEqual(s, { from: "2026-11-01", to: "2026-11-20" });
  assert.equal(x.metres, 500_000);
  assert.deepEqual(x.costs, [{ currency: "USD", total: 13_050, kinds: { fuel: 13_050 }, per_km: 26 }]);   // 60.00 + 54.00 + 16.50 = 130.50; 13,050 / 500 = 26.1
  assert.equal(x.use, 9400);                                                                   // 36 l + 11 l on 400 + 100 km = 47 / 500 = 9.4 l for 100 km; the first fill never counts
  assert.equal(y.use, 12_000);                                                                 // 24 l on 200 km
  assert.equal(F.table(s, "Paul"), null);
  assert.equal(F.table({ from: "2026-11-10", to: "2026-11-20" }, "ama")!.find((r) => r.unit === a)!.use, 11_000);   // only the last stretch ends there: 11 l on 100 km
  assert.deepEqual(F.span("last_month"), { from: "2026-10-01", to: "2026-10-31" });
});

test("each cost goes to LynkAcc once, and waits again when the books let it go", () => {
  const { M, F, a, B } = fleet();
  M.addCost({ unit: a, day: "2026-11-12", kind: "repair", amount: 9000, currency: "USD", ref: "G-88", by: "grace" });
  M.addCost({ unit: a, day: "2026-11-13", kind: "toll", amount: 700, currency: "EUR", ref: "T-1", by: "grace" });
  const repair = M.costs.find((c) => c.ref === "G-88")!, toll = M.costs.find((c) => c.ref === "T-1")!;
  assert.equal(F.stateOf(toll), "other_currency");
  assert.equal(F.alreadyThere(repair.id, " ", "grace").why, "ref_missing"); assert.equal(F.alreadyThere(repair.id, "B-12", "Paul").why, "not_allowed");
  assert.ok(F.alreadyThere(repair.id, "B-12", "grace").ok); assert.equal(F.stateOf(repair), "there");
  assert.equal(F.send("2026-11", "Paul").why, "not_allowed");
  const r = F.send("2026-11", "ama"); assert.equal(r.amount, 22_650);                          // 6000 + 6000 + 5400 + 3600 + 1650
  assert.equal(F.send("2026-11", "ama").why, "nothing_to_send"); assert.deepEqual(B.sent, [{ amount: 22_650, key: "fleet:2026-11:1" }]);
  B.st["fleet:2026-11:1"] = "gone"; assert.equal(F.toSend("2026-11", "ama").length, 5);
  assert.equal(F.send("2026-11", "ama").id, "fleet:2026-11:2");
  B.st["fleet:2026-11:2"] = "posted"; assert.equal(F.stateOf(M.costs[0]!), "posted"); assert.equal(F.alreadyThere(M.costs[0]!.id, "x", "grace").why, "state");
});

test("on real books: one journal, a second person approves it, never twice", () => {
  const { M, F: _, a } = fleet(); void _;
  const books = new LiveBooks([{ id: "ama", role: "accountant" }, { id: "grace", role: "owner" }] as unknown as ConstructorParameters<typeof LiveBooks>[0]); books.startIn("US");
  const F = new LiveFleet(() => M, () => flBooksDoor(() => books)); assert.ok(a);
  assert.ok(F.send("2026-11", "ama").ok); assert.equal(F.stateOf(M.costs[0]!), "waiting");
  const p = books.pending.at(-1)!; assert.equal(books.approvePending(p.id, "ama").ok, false); assert.ok(books.approvePending(p.id, "grace").ok);
  assert.equal(F.stateOf(M.costs[0]!), "posted"); assert.equal(F.send("2026-11", "ama").why, "nothing_to_send");
  const e = books.entries.at(-1)!; assert.deepEqual(e.lines.map((l) => [l[0], l[1], l[2]]), [["6350", 22_650, 0], ["2010", 0, 22_650]]);
});

test("questions are answered from the records, and never about a driver", () => {
  const { M, F, a, b } = fleet(), s = F.span("this_month"), w = (q: FlAsk): string => WORDS[q], ask = (x: string, by = "grace") => F.ask(x, w, s, by);
  for (const q of Object.keys(WORDS) as FlAsk[]) { const r = F.read(WORDS[q], w); assert.equal(r.ask, q, WORDS[q]); }
  for (const [x, q] of [["what van cost most", "cost_most"], ["most fuel", "fuel_high"], ["needs service", "service"], ["safe to drive?", "unsafe"], ["who drove the farthest", "drove_most"]] as const) assert.equal(F.read(x, w).ask, q, x);
  type R = ReturnType<typeof ask>; const L = (x: R) => (x.ok ? x.lines : []), W = (x: R) => (x.ok ? "" : x.why); let r = ask("Which vehicle cost the most?"); assert.ok(L(r)[0]!.unit === a && L(r)[0]!.value === 13_050 && L(r)[0]!.records === 3);
  r = ask("Which vehicle costs the most a km?"); assert.ok(L(r)[0]!.unit === b && L(r)[0]!.value === 48);    // 96.00 / 200 km
  r = ask("Which vehicle uses the most fuel? Van 1"); assert.ok((r as { about: string }).about === a && L(r).length === 1 && L(r)[0]!.value === 9400);
  r = ask("Which vehicles stood still the most?"); assert.ok(L(r)[0]!.unit === b && L(r)[0]!.value === 19 && L(r)[1]!.value === 18);   // 20 days, less 1 and 2
  assert.deepEqual(["Is Paul the worst driver?", "Should we fire Paul"].map((x) => { const y = ask(x); return y.ok ? "" : y.why; }), ["about_a_driver", "about_a_driver"]);
  r = ask("zzz qqq"); assert.ok(W(r) === "not_understood" && (r as { near: string[] }).near.length === 3);
  r = ask("Which vehicle cost the most?", "Paul"); assert.ok(W(r) === "not_allowed");
  M.addPlan({ unit: b, name: "Oil", days: 10, by: "grace" }); M.addDoc({ of: a, kind: "insurance", ends: "2026-11-25", by: "grace" }); M.addDoc({ of: b, kind: "permit", ends: "2027-05-01", by: "grace" });
  M.check(b, "Paul", [{ item: "brakes", fault: "unsafe", note: "Soft pedal" }]);
  r = ask("Which vehicles need a service soon?"); assert.ok(L(r)[0]!.value === 10 && L(r)[0]!.note === "Oil");
  r = ask("Which papers end soon?"); assert.ok(L(r).length === 1 && L(r)[0]!.value === 5);
  r = ask("Which vehicles are not safe to drive?"); assert.ok(L(r)[0]!.unit === b && L(r)[0]!.note === "Soft pedal");
});

test("without a full fill before it, fuel use is not said", () => {
  const { M, F } = fleet(), c = M.addUnit({ name: "Van 3", kind: "vehicle", by: "grace" }).id!;
  M.addFill({ unit: c, amount: 30_000, cost: 4500, currency: "USD", full: true, by: "Paul" });
  assert.equal(F.table(F.span("this_month"), "grace")!.find((r) => r.unit === c)!.use, null);
});
