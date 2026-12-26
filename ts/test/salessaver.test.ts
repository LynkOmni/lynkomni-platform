import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { LiveStock } from "../src/stocklive.js";
import { TaxBook } from "../src/taxlive.js";
import { LiveSales } from "../src/saleslive.js";
import type { QLine } from "../src/saleslive.js";
import { LiveSaver, stStart } from "../src/savertool.js";
import type { SdFact } from "../src/saverdoor.js";
import { LiveInvoices } from "../src/invlive.js";
import { saverDoor } from "../src/saverdoor.js";

const PEOPLE = [{ id: "jo", role: "manager" }, { id: "owner", role: "owner" }], D = "2027-02-01", AREA = "lynkstock.orders";
function shop(cost = 4_000) {
  const books = new LiveBooks(PEOPLE as never), stock = new LiveStock(), tax = new TaxBook(), S = new LiveSales(PEOPLE, books, stock, tax, () => D); S.seller = { country: "US", business: true };
  assert.ok(tax.setCode({ code: "STD", kind: "standard", rates: [{ from: "2026-01-01", rate_bp: 1000 }], compound: false, account: "2100", box: "1" }).ok);
  for (const k of ["TEA", "RICE", "OIL"]) { stock.addItem(k, k); stock.receive({ sku: k, wh: "MAIN", qty: 100_000, unitCost: cost, ref: `G-${k}`, day: D }); books.stockIn({ date: D, ref: `G-${k}`, amount: cost * 100, way: "bank", by: "jo" }); S.setPrice({ sku: k, price: 10_000, taxCode: "STD", goods: true, wh: "MAIN" }); }
  S.setProfile({ name: "Kivu", limit: 50_000_000, terms: 30, shipTo: "Kivu", billTo: "Kivu", payer: "Kivu", country: "US" });
  const V = new LiveSaver({ country: "", tier: "pro", practice: true, role: () => "owner", ceiling: 2500 }); V.keep(D, "o", { ...stStart(AREA, "r1", "Three kinds"), steps: [[2, 500], [3, 1000]] }); V.effect(D, "o", "r1", []); assert.equal(V.switchOn(D, "o", "r1", V.fullRate(AREA)), ""); const told: SdFact[] = []; S.saver = saverDoor(() => V, AREA, (f) => { told.push(f); }); const L = new LiveInvoices(PEOPLE, () => D); L.link(books); S.numbers = L; S.ledger = L; L.onPaid = (no, cash) => S.paidUp(no, cash);
  const line = (sku: string, qty: number, discBp = 0): QLine => ({ sku, qty, price: 10_000, discBp });
  const sent = (lines: QLine[]): { no: string; inv: string } => { const no = S.order({ customer: "Kivu", lines, by: "jo" }).id!; const d = S.deliver(no, "jo"); assert.ok(d.ok, d.why); const i = S.invoice(no, "jo"); assert.ok(i.ok, i.why); return { no, inv: S.invoices.at(-1)!.no }; };
  return { S, L, told, line, sent };
}
test("several kinds of goods in one order cost less, in the quote, the order and the invoice alike", () => {
  // three at 100.00, 10% off = 270.00, tax 27.00
  const x = shop(), all = ["TEA", "RICE", "OIL"].map((k) => x.line(k, 1000)), q = x.S.quote({ customer: "Kivu", lines: all, by: "jo" }).id!; assert.equal(x.S.quoteNet(x.S.q(q)!), 27_000);
  const { inv } = x.sent(all), i = x.S.invoices.find((y) => y.no === inv)!; assert.deepEqual([i.net, i.tax, i.lines.map((l) => l.net)], [27_000, 2_700, [9_000, 9_000, 9_000]]);
});
test("a return pays back what all cost less the price of what is kept, exact to the end", () => {
  // one back: 270.00 less two at 5% off 190.00 = 80.00; the next: 190.00 less 100.00 = 90.00; the last 100.00: 270.00 in all, tax 27.00
  const x = shop(), { inv } = x.sent(["TEA", "RICE", "OIL"].map((k) => x.line(k, 1000))), back = [0, 1, 2].map((line) => { const r = x.S.returnGoods(inv, [{ line, qty: 1000, condition: "good", reason: "not_needed" }], "jo"); assert.ok(r.ok, r.why); const c = x.S.returns.at(-1)!; return [c.net, c.tax]; });
  assert.deepEqual(back, [[8_000, 800], [9_000, 900], [10_000, 1_000]]);
});
test("the bigger discount counts, never both, and never below the cost", () => {
  // 20% by hand on each of three: 240.00 is less than 270.00
  const x = shop(), o = x.S.order({ customer: "Kivu", lines: ["TEA", "RICE", "OIL"].map((k) => x.line(k, 1000, 2000)), by: "jo" }).id!; assert.equal(x.S.so(o)!.lines.some((l) => l.saver), false);
  // cost 98.00 each: with LynkOmni's 1% inside, no line may go under 98.00 / 0.99 = 98.99
  const y = shop(9_800), n = y.S.order({ customer: "Kivu", lines: ["TEA", "RICE", "OIL"].map((k) => y.line(k, 1000)), by: "jo" }).id!; assert.ok(y.S.so(n)!.lines.every((l) => y.S.lineNet(l, 0) >= 9_899));
});
test("the share counts when the invoice is paid, and a return after it is told", () => {
  // 270.00 and 27.00 tax in cash; then one comes back: 80.00
  const x = shop(), { inv } = x.sent(["TEA", "RICE", "OIL"].map((k) => x.line(k, 1000))); assert.equal(x.told.length, 0); assert.ok(x.L.receive({ customer: x.L.customers[0]!.id, currency: "USD", amount: 29_700, way: "cash", ref: "till" }, "jo").ok);
  assert.ok(x.S.returnGoods(inv, [{ line: 0, qty: 1000, condition: "good", reason: "not_needed" }], "jo").ok); assert.deepEqual(x.told.map((f) => [f.what, f.ref, f.things.length, f.pays, f.cash]), [["paid", inv, 3, 27_000, true], ["back", inv, 2, 8_000, false]]);
});
