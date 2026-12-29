/** MED, Supply: ordering medicines, the supplier's answer, the count on arrival and a recall that nobody can forget. */
import test from "node:test";
import assert from "node:assert/strict";
import { LiveSupplyDesk, LiveSupplyPlace } from "../src/medsupply.js";
import type { MedSupplyItem, MedSupplyPlace } from "../src/medsupply.js";

const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => { assert.equal(r.ok, true, JSON.stringify(r)); return r as Extract<T, { ok: true }>; };
const why = (r: { ok: boolean; why?: string }): string => { assert.equal(r.ok, false); return r.why ?? ""; };
function desk(): { D: LiveSupplyDesk; go: (n: number) => void } {
  let day = 1000; const items = new Map<string, MedSupplyItem>([["para", { item: "para", cents: 20, cold: false, controlled: false }], ["insu", { item: "insu", cents: 900, cold: true, controlled: false }], ["morph", { item: "morph", cents: 500, cold: false, controlled: true }]]);
  const places = new Map<string, MedSupplyPlace>([["north", { place: "north", licence_to: 1400, controlled_to: 1200, min_days: 90 }], ["lake", { place: "lake", licence_to: 1300, controlled_to: null, min_days: 30 }], ["old", { place: "old", licence_to: 990, controlled_to: null, min_days: 0 }]]);
  const D = new LiveSupplyDesk("maker", [{ id: "tom", supplier: "maker", role: "orders" }, { id: "nils", supplier: "maker", role: "warehouse" }, { id: "ada", supplier: "maker", role: "warehouse" }, { id: "vera", supplier: "maker", role: "senior" }], items, places, () => day);
  for (const [batch, item, qty, expiry] of [["P-1", "para", 100, 1050], ["P-2", "para", 200, 1200], ["P-3", "para", 300, 1500], ["N-1", "insu", 50, 1300], ["M-1", "morph", 40, 1300]] as const) ok(D.receive("nils", { batch, item, qty, expiry }));
  return { D, go: (n) => { day += n; } };
}
const shipped = (D: LiveSupplyDesk, id: string, place: string, lines: { item: string; qty: number }[], second?: string): void => { ok(D.order({ id, place, lines })); ok(D.accept("tom", id, D.today() + 2)); ok(D.pack("nils", id, D.take(id).from.map((x) => x.batch), second)); ok(D.send("nils", id, { recorder: "R1" })); };

test("the supplier never sees a patient, a prescriber or a reason, and an order counts once", () => {
  const { D } = desk(); for (const k of ["patient", "prescriber", "reason"]) assert.equal(why(D.order({ id: "X", place: "north", lines: [{ item: "para", qty: 1 }], [k]: "v" })), "private");
  assert.equal(ok(D.order({ id: "A", place: "north", lines: [{ item: "para", qty: 5 }, { item: "para", qty: 7 }] })).again, false); assert.equal(ok(D.order({ id: "A", place: "north", lines: [{ item: "para", qty: 5 }] })).again, true);
  assert.deepEqual(D.L.orders.get("A")!.lines, [{ item: "para", qty: 12 }], "one item on two lines is one amount"); assert.equal(D.todo().length, 1); assert.equal(why(D.order({ id: "B", place: "nowhere", lines: [{ item: "para", qty: 1 }] })), "place"); assert.equal(why(D.order({ id: "B", place: "north", lines: [{ item: "tea", qty: 1 }] })), "item");
});
test("a licence that has ended stops; every other mark is only a question", () => {
  const { D } = desk(); ok(D.order({ id: "A", place: "old", lines: [{ item: "para", qty: 5 }] })); assert.deepEqual(D.flags("A"), ["place_licence"]); assert.equal(why(D.accept("tom", "A", 1002)), "place_licence");
  ok(D.order({ id: "B", place: "lake", lines: [{ item: "morph", qty: 5 }] })); assert.deepEqual(D.flags("B"), ["controlled_licence"]); assert.equal(why(D.accept("vera", "B", 1002)), "controlled_licence"); assert.equal(why(D.refuse("tom", "B", " ")), "reason"); ok(D.refuse("tom", "B", "No licence for this"));
  for (const [i, q] of [10, 12, 9].entries()) ok(D.order({ id: `L${i}`, place: "lake", lines: [{ item: "para", qty: q }] })); ok(D.order({ id: "L3", place: "lake", lines: [{ item: "para", qty: 40 }] })); assert.deepEqual(D.flags("L3"), ["more_than_usual"]); ok(D.accept("tom", "L3", 1002));
  ok(D.order({ id: "L4", place: "lake", lines: [{ item: "para", qty: 9 }] })); assert.deepEqual(D.flags("L4"), ["likely_double"]);
});
test("a yes to part of it says why, and nothing is promised twice", () => {
  const { D } = desk(); assert.equal(D.free("para", "north"), 500, "the pack that ends in 50 days is no use to a place that asks for 90"); assert.equal(D.free("para", "lake"), 600);
  ok(D.order({ id: "A", place: "north", lines: [{ item: "para", qty: 400 }] })); ok(D.order({ id: "B", place: "north", lines: [{ item: "para", qty: 200 }, { item: "insu", qty: 10 }] })); ok(D.accept("tom", "A", 1002)); assert.deepEqual(D.flags("B"), ["not_enough"]); assert.equal(why(D.accept("tom", "B", 1002)), "not_enough");
  const part = [{ item: "para", qty: 100 }, { item: "insu", qty: 10 }]; assert.equal(why(D.accept("tom", "B", 1002, { lines: part })), "reason"); assert.equal(why(D.accept("tom", "B", 999, { lines: part, why: "x" })), "day"); assert.equal(why(D.accept("tom", "B", 1002, { lines: [{ item: "insu", qty: 11 }], why: "x" })), "more_than_asked"); assert.equal(why(D.accept("nils", "B", 1002)), "role");
  ok(D.accept("tom", "B", 1002, { lines: part, why: "The rest comes in June" })); assert.equal(D.free("para", "north"), 0); assert.equal(D.cents("B"), 100 * 20 + 10 * 900);
});
test("the pack that ends first leaves first, every batch is read, and a controlled medicine needs two people", () => {
  const { D } = desk(); ok(D.order({ id: "A", place: "north", lines: [{ item: "para", qty: 250 }, { item: "morph", qty: 5 }] })); ok(D.accept("tom", "A", 1002)); assert.deepEqual(D.take("A").from.map((x) => [x.batch, x.qty]), [["P-2", 200], ["P-3", 50], ["M-1", 5]]);
  assert.equal(why(D.pack("nils", "A", ["P-2", "P-3"], "ada")), "not_read"); assert.equal(why(D.pack("nils", "A", ["P-2", "P-3", "M-1"])), "second_person"); assert.equal(why(D.pack("nils", "A", ["P-2", "P-3", "M-1"], "nils")), "second_person"); assert.equal(why(D.pack("nils", "A", ["P-2", "P-3", "M-1"], "tom")), "second_person");
  ok(D.pack("nils", "A", ["P-2", "P-3", "M-1"], "ada")); assert.equal(D.shelf.get("P-2")!.qty, 0); assert.equal(why(D.pack("nils", "A", ["P-2", "P-3", "M-1"], "ada")), "unknown", "never packed twice"); ok(D.unpack("nils", "A")); assert.equal(D.shelf.get("P-2")!.qty, 200);
});
test("a cold parcel carries a recorder and the courier never learns what is inside", () => {
  const { D } = desk(); ok(D.order({ id: "A", place: "north", lines: [{ item: "insu", qty: 5 }] })); ok(D.accept("tom", "A", 1002)); assert.equal(why(D.send("nils", "A")), "unknown", "nothing is sent before it is packed"); ok(D.pack("nils", "A", ["N-1"])); assert.equal(why(D.send("nils", "A")), "recorder"); const r = ok(D.send("nils", "A", { recorder: "R7" })); assert.deepEqual(r, { ok: true, parcel: "P-A" });
});
test("what arrives is counted once, and short, damaged, warm or too many each get an answer", () => {
  const { D } = desk(); shipped(D, "A", "north", [{ item: "para", qty: 250 }, { item: "insu", qty: 10 }]); assert.equal(why(D.arrive("lake", "A", {})), "unknown"); assert.equal(why(D.arrive("north", "A", { "P-2": { counted: 200 } })), "count_all"); assert.equal(why(D.arrive("north", "A", { "P-2": { counted: 2, damaged: 3 }, "P-3": { counted: 50 }, "N-1": { counted: 10 } })), "count_all");
  const c = { "P-2": { counted: 190, damaged: 4 }, "P-3": { counted: 51 }, "N-1": { counted: 10, too_warm: true } }, r = ok(D.arrive("north", "A", c)); assert.deepEqual(r.good.map((x) => [x.batch, x.qty, x.held]), [["P-2", 186, false], ["P-3", 51, false], ["N-1", 10, true]]); assert.deepEqual(r.problems.map((p) => [p.kind, p.qty]), [["short", 10], ["damaged", 4], ["too_many", 1], ["too_warm", 10]]);
  assert.equal(ok(D.arrive("north", "A", c)).good.length, 0, "counted twice, it is on the shelf once"); assert.equal(D.openProblems().length, 4);
  assert.equal(why(D.answer("nils", "A/P-2/short", "send_again")), "role"); assert.equal(why(D.answer("tom", "A/P-3/too_many", "send_again")), "nothing_missing"); assert.equal(why(D.answer("tom", "A/P-3/too_many", "no")), "reason"); const again = ok(D.answer("tom", "A/P-2/short", "send_again")); assert.equal(again.order, "A-R1"); assert.equal(D.L.orders.get("A-R1")!.state, "accepted"); assert.equal(why(D.answer("tom", "A/P-2/short", "money_back")), "unknown", "answered once");
  ok(D.answer("tom", "A/P-2/damaged", "money_back")); assert.equal(D.openProblems().length, 2); const p = D.report(0); assert.deepEqual([p.orders, p.arrived, p.on_time, p.whole], [1, 1, 1, 0]);
});
test("a recall holds the batch, opens what is packed, and stays open until every place has answered", () => {
  const { D } = desk(); shipped(D, "A", "north", [{ item: "para", qty: 50 }]); shipped(D, "B", "lake", [{ item: "para", qty: 150 }]); ok(D.order({ id: "C", place: "north", lines: [{ item: "para", qty: 20 }] })); ok(D.accept("tom", "C", 1003)); ok(D.pack("nils", "C", ["P-2"]));
  assert.equal(why(D.recall("nils", "P-2", "x")), "role"); assert.equal(why(D.recall("vera", "P-2", "")), "reason"); assert.equal(ok(D.recall("vera", "P-2", "Wrong label")).places, 2); assert.equal(ok(D.recall("vera", "P-2", "Wrong label")).places, 2); assert.equal(D.notices.length, 2);
  assert.equal(D.work.get("C")!.packed.length, 0); assert.deepEqual(D.take("C").from.map((x) => x.batch), ["P-3"]); assert.equal(D.recalls()[0]!.here, 100);
  assert.deepEqual(D.recalls()[0]!.waiting, ["north", "lake"].sort((a, b) => (a < b ? -1 : 1))); ok(D.kept("north", "P-2", 30)); ok(D.kept("north", "P-2", 5)); assert.equal(D.notices.find((n) => n.place === "north")!.kept, 30, "the first answer stays"); assert.deepEqual(D.recalls()[0]!.waiting, ["lake"]);
  assert.equal(ok(D.arrive("lake", "B", { "P-1": { counted: 100 }, "P-2": { counted: 50 } })).good.find((x) => x.batch === "P-2")!.held, true, "a recalled pack that arrives late is held at once");
});
test("late orders are shown, oldest promise first", () => { const { D, go } = desk(); ok(D.order({ id: "A", place: "north", lines: [{ item: "para", qty: 5 }] })); ok(D.accept("tom", "A", 1001)); assert.equal(D.late().length, 0); go(2); assert.deepEqual(D.late().map((o) => o.id), ["A"]); });
test("with no internet the clinic's order, count and recall answer wait and go once", () => {
  const { D } = desk(); let on = false; const P = new LiveSupplyPlace(D, "north", () => on); assert.equal(P.order("A", [{ item: "para", qty: 50 }]), "queued"); assert.equal(P.order("A", [{ item: "para", qty: 50 }]), "queued"); assert.equal(D.L.orders.size, 0); assert.equal(P.state("A"), null); on = true; assert.equal(P.flush(), 1); assert.equal(D.todo().length, 1); assert.equal(P.state("A")!.state, "ordered");
  ok(D.accept("tom", "A", 1002)); ok(D.pack("nils", "A", ["P-2"])); ok(D.send("nils", "A")); on = false; assert.deepEqual(P.state("A"), { state: "ordered", day: 1000, fresh: false }, "the last answer keeps its day"); assert.equal(P.arrive("A", { "P-2": { counted: 50 } }), "queued"); on = true; P.flush(); assert.equal(P.state("A")!.state, "delivered"); ok(D.recall("vera", "P-2", "x")); assert.equal(P.answerRecall("P-2", 12), "sent"); assert.equal(D.noticesFor("north").length, 0);
});
