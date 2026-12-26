/** LynkStock's receiving station: on its own, and joined with buying. Invented goods; every expected figure is worked by hand beside it. */
import { test } from "node:test"; import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js"; import { LiveStock } from "../src/stocklive.js"; import { LiveSuppliers } from "../src/suplive.js"; import { LiveProcure } from "../src/p2plive.js";
import { LiveGoodsIn, gdBuying, gdLabel, gdOwnList, type GdLine, type GdOrder } from "../src/goodsin.js";
const DAY = "2026-12-26", P = [{ id: "ana", role: "stock_staff" }, { id: "ben", role: "stock_staff" }, { id: "johnny", role: "manager" }];
const L = (sku: string, left: number, x: Partial<GdLine> = {}): GdLine => ({ sku, name: sku, code: sku, left, unit: "each", piece_g: 0, tracking: "none", expiry: false, bin: "", ...x });
const ORDER = (): GdOrder => ({ no: "PO-7", supplier: "Sample dairy", due: "2026-12-24", lines: [L("YOG", 48_000, { code: "4006381333931", piece_g: 125, tracking: "lot", expiry: true, bin: "C-01", warmest: 50 }), L("APP", 20_000, { unit: "kg", tracking: "lot" }), L("PHN", 3_000, { tracking: "serial" }), L("BOX", 10_000)] });
const make = (orders = [ORDER()], station = "R1"): { G: LiveGoodsIn; own: ReturnType<typeof gdOwnList> } => { const own = gdOwnList(orders); return { own, G: new LiveGoodsIn(own, P, () => DAY, () => 1_798_286_400, station) }; };

test("a trade label is read whole or not at all", () => {
  assert.deepEqual(gdLabel("(01)04006381333931(17)270131(10)L118"), { item: "4006381333931", expiry: "2027-01-31", lot: "L118" }); assert.deepEqual(gdLabel("]C1010400638133393117270131" + "10L118\x1d3012"), { item: "4006381333931", expiry: "2027-01-31", lot: "L118", qty: 12 });
  // 3103 000639: three decimals, 0.639 kg; day 00 means the last day of the month: February 2028 has 29 days.
  assert.deepEqual(gdLabel("(01)04006381333931(3103)000639(15)280200"), { item: "4006381333931", grams: 639, expiry: "2028-02-29" });
  for (const bad of ["(01)04006381333932", "(17)270131", "(01)04006381333931(17)271331", "0104006381333931172701", "(01)04006381333931(99)x", "4006381333931"]) assert.equal(gdLabel(bad), null, bad);
});

test("a cold delivery: scanned, weighed, set aside with its reason, and received once", () => {
  const { G, own } = make(), e = G.expected()[0]!; assert.equal(e.late, 2); const v = G.open("PO-7", "ana").id!; assert.equal(G.open("PO-7", "ben").id, v); assert.equal(G.open("PO-9", "ana").why, "gd_why_state"); assert.equal(G.open("PO-7", "eve").why, "gd_why_person");
  const r = G.read(v, "(01)04006381333931(17)270131(10)L118(30)12")!; assert.deepEqual(r, { sku: "YOG", code: "4006381333931", qty: 12_000, lot: "L118", expiry: "2027-01-31" }); assert.equal(G.read(v, "5901234123457"), null);
  // 31 January is 36 days on: 30 are enough. Two boxes of 12.
  assert.ok(G.add(v, { ...r, qty: 12_000 }, "ana").ok); assert.ok(G.add(v, { ...r, qty: 12_000 }, "ana").ok); assert.equal(G.add(v, { sku: "YOG", qty: 12_000, expiry: "2027-01-31" }, "ana").why, "gd_why_lot"); assert.equal(G.add(v, { sku: "YOG", qty: 12_000, lot: "L9" }, "ana").why, "gd_why_expiry");
  // 24 January is 29 days on: a manager says yes, the counter cannot.
  const soon = { sku: "YOG", qty: 6_000, lot: "L9", expiry: "2027-01-24" }; assert.equal(G.add(v, soon, "ana").needs, "short_life"); assert.equal(G.add(v, soon, "ana", "ana").why, "gd_why_short_life"); assert.ok(G.add(v, soon, "ana", "johnny").ok);
  assert.equal(G.add(v, { sku: "YOG", qty: 6_000, lot: "L1", expiry: "2026-12-25" }, "ana").aside, "expired"); assert.equal(G.add(v, { sku: "YOG", qty: 2_000, damaged: true }, "ana").aside, "damaged"); assert.equal(G.add(v, { sku: "TEA", qty: 1_000 }, "ana").aside, "wrong_item");
  // 48 ordered, 30 right so far; 24 more: 18 fit, 6 are too many.
  assert.equal(G.add(v, { ...r, qty: 24_000 }, "ana").aside, "too_many"); assert.equal(G.counted(v, "YOG"), 48_000); assert.deepEqual(G.result(v)[0]!.aside, { expired: 6_000, damaged: 2_000, too_many: 6_000 });
  // By weight: 2,950 g less a 450 g crate is 2,500 g of apples; ten yoghurts of 125 g are 1,250 g; 1,300 g is 10.4 pieces and refused, 1,281 g is a quarter of a piece over (31 g) and taken.
  assert.equal(G.weigh(v, "APP", 2_950, 450).qty, 2_500); assert.equal(G.weigh(v, "YOG", 1_281).qty, 10_000); assert.equal(G.weigh(v, "YOG", 1_300).why, "gd_why_weight"); assert.equal(G.weigh(v, "BOX", 900).why, "gd_why_no_weight"); assert.ok(G.add(v, { sku: "APP", qty: 2_500, lot: "A1" }, "ana").ok);
  assert.ok(G.add(v, { sku: "PHN", qty: 1_000, serial: "S1" }, "ana").ok); assert.equal(G.add(v, { sku: "PHN", qty: 1_000, serial: "S1" }, "ana").why, "gd_why_twice"); assert.equal(G.add(v, { sku: "PHN", qty: 2_000, serial: "S2" }, "ana").why, "gd_why_serial"); assert.ok(G.add(v, { sku: "PHN", qty: 1_000, serial: "S2" }, "ana").ok); assert.ok(G.undo(v).ok);
  // Cold: at most 5.0 degrees; 6.2 needs a manager.
  assert.equal(G.finish(v, "ana").why, "gd_why_measure"); assert.equal(G.warm(v, "YOG", 62).right, false); assert.equal(G.finish(v, "ana").why, "gd_why_warm"); assert.equal(G.agree(v, "ana").why, "gd_why_manager"); assert.ok(G.agree(v, "johnny").ok);
  assert.equal(G.labelOf(v, `${v}/1`)!.code, "(01)04006381333931(17)270131(10)L118"); assert.equal(G.labelOf(v, `${v}/5`), null);
  const f = G.finish(v, "ana"); assert.equal(f.id, "IN-00001"); assert.equal(G.finish(v, "ana").id, "IN-00001"); assert.equal(own.got.length, 1); assert.deepEqual(own.got[0]!.lines.map((x) => [x.sku, x.qty, x.lot]), [["YOG", 42_000, "L118"], ["YOG", 6_000, "L9"], ["APP", 2_500, "A1"], ["PHN", 1_000, undefined]]);
  assert.deepEqual(G.result(v).map((x) => [x.line.sku, x.got, x.missing]), [["YOG", 48_000, 0], ["APP", 2_500, 17_500], ["PHN", 1_000, 2_000], ["BOX", 0, 10_000]]); assert.equal(G.undo(v).why, "gd_why_state"); assert.deepEqual(own.orders()[0]!.lines.map((x) => x.left), [0, 17_500, 2_000, 10_000]);
});

test("a delivery is open at one station at a time, and a blind one starts empty", () => {
  const own = gdOwnList([ORDER()]), a = new LiveGoodsIn(own, P, () => DAY, () => 0, "R1"), b = new LiveGoodsIn(own, P, () => DAY, () => 0, "R2"); const v = a.open("PO-7", "ana", true).id!; b.visits = a.visits; assert.equal(b.open("PO-7", "ben").why, "gd_why_open"); assert.equal(a.visit(v)!.blind, true); assert.equal(a.finish(v, "ana").why, "gd_why_nothing");
  a.add(v, { sku: "TEA", qty: 1_000 }, "ana"); assert.equal(a.finish(v, "ana").id, v); assert.equal(own.got.length, 0); assert.ok(b.open("PO-7", "ben").ok);
});

test("joined with buying: the receipt is that service's own, the lots reach the stock, and nothing beyond the order", () => {
  const people = [{ id: "johnny", role: "manager" }, { id: "owner", role: "owner" }, { id: "ana", role: "staff" }], books = new LiveBooks(people as never), stock = new LiveStock(), sups = new LiveSuppliers(people, books, () => DAY), proc = new LiveProcure(people, books, stock, sups, () => DAY);
  stock.addItem("YOG", "Yoghurt", { tracking: "lot", expiry: true } as never); const it = stock.item("YOG")!; assert.equal(it.tracking, "lot");
  const added = sups.add({ name: "Sample dairy", legal_name: "Sample Dairy Ltd", tax_id: "GB123456789", country: "GB", currency: "USD", terms: 30, bank: { iban: "GB82 WEST 1234 5698 7654 32", holder: "Sample Dairy Ltd" } }, "ana"); assert.ok(added.ok, added.why); assert.ok(sups.approve(added.id!, "owner").ok);
  assert.ok(books.reps.setBudget("2026", "1200", 1_000_000).ok); const req = proc.request({ supplier: "Sample dairy", lines: [{ sku: "YOG", text: "Yoghurt", account: "1200", qty: 48_000, price: 80, wh: "MAIN" }] }, "ana"); assert.ok(req.ok, req.why); assert.ok(proc.submit(req.id!).ok); const y = proc.approve(req.id!, "owner"); assert.ok(y.ok, y.why); const po = proc.order(req.id!, "johnny"); assert.ok(po.ok, po.why);
  const G = new LiveGoodsIn(gdBuying(proc, (k) => stock.item(k) ?? null, () => ({ code: "4006381333931", due: "2026-12-24" })), [{ id: "ana", role: "stock_staff" }], () => DAY, () => 0), v = G.open(po.id!, "ana").id!; assert.equal(G.expected()[0]!.order.lines[0]!.left, 48_000);
  G.add(v, { sku: "YOG", qty: 30_000, lot: "L118", expiry: "2027-01-31" }, "ana"); G.add(v, { sku: "YOG", qty: 10_000, lot: "L119", expiry: "2027-02-28" }, "ana"); const f = G.finish(v, "ana"); assert.ok(f.ok, f.why); assert.match(f.id!, /^GRN/); assert.equal(G.finish(v, "ana").id, f.id);
  // 40 pieces at 0.80 are 32.00 of stock; 8 stay open.
  assert.equal(proc.receipts.length, 1); assert.equal(proc.receipts[0]!.lines.reduce((a, l) => a + l.value, 0), 3_200); assert.equal(stock.layers.filter((l) => l.sku === "YOG").reduce((a, l) => a + l.qty, 0), 40_000); assert.equal(G.expected()[0]!.order.lines[0]!.left, 8_000);
});
