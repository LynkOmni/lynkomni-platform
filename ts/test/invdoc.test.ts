/** LynkInv, every option the leaders have, piece 1: the invoice itself. Every expected figure is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveInvoices } from "../src/invlive.js";
import type { IvLine } from "../src/invlive.js";
import { ivLine, ivPaperHtml, ivTaxes } from "../src/invdoc.js";
import { ivdLine, ivdPaper, ivdPlain } from "../src/invdocview.js";
import { TaxBook } from "../src/taxlive.js";
import { LiveBooks } from "../src/acclive.js";

const people = [{ id: "o", role: "owner" }, { id: "s", role: "staff" }, { id: "m", role: "manager" }];
const start = (day = "2026-12-10"): { L: LiveInvoices; at: (d: string) => void } => { let d = day; const L = new LiveInvoices(people, () => d); L.addCustomer({ name: "Kofi", currency: "USD", terms: "net_14", channels: ["email"], address: "1 Hill Road" }); return { L, at: (x) => { d = x; } }; };
const line = (o: Partial<IvLine> = {}): IvLine => ({ text: "Work", qty: 3000, unit: 1999, tax_bp: 1800, ...o });

test("A line: discount on it and on the whole, two taxes, a tax on top of another, and a price that holds its tax", () => {
  // 3 x 19.99 = 59.97; less 10 % (5.997 -> 6.00) = 53.97; less 5 % (2.6985 -> 2.70) = 51.27; 18 % = 9.2286 -> 9.23
  assert.deepEqual(ivLine(line({ off_bp: 1000 }), { off_bp: 500 }), { net: 5127, tax: 923, each: [923] });
  // 100.00 with 10 % and, on top of it, 5 %: 10.00 and 5 % of 110.00 = 5.50
  assert.deepEqual(ivLine({ qty: 1000, unit: 10000, tax_bp: 0, taxes: [{ name: "A", bp: 1000 }, { name: "B", bp: 500, on_top: true }] }), { net: 10000, tax: 1550, each: [1000, 550] });
  // 118.00 holding 18 %: 100.00 and 18.00; 10.00 holding 18 %: 8.47 and 1.53, together exactly 10.00 (8.4746, tax 1.5246 -> 1.52, the net takes the rest: 8.48)
  assert.deepEqual(ivLine({ qty: 1000, unit: 11800, tax_bp: 1800 }, { included: true }), { net: 10000, tax: 1800, each: [1800] });
  const x = ivLine({ qty: 1000, unit: 1000, tax_bp: 1800 }, { included: true }); assert.equal(x.net + x.tax, 1000); assert.equal(x.tax, 152);
});
test("A tax is typed as a percentage, two of them, or by code; anything else is not guessed", () => {
  const B = new TaxBook(); assert.ok(B.setCode({ code: "VAT", kind: "standard", rates: [{ from: "2026-01-01", rate_bp: 1800 }], compound: false, account: "2100", box: "1" }).ok);
  assert.deepEqual(ivTaxes("18", null, "2026-12-10"), [{ name: "", bp: 1800 }]); assert.deepEqual(ivTaxes("18 + 2.5%", null, "2026-12-10"), [{ name: "", bp: 1800 }, { name: "", bp: 250 }]); assert.deepEqual(ivTaxes("", null, "2026-12-10"), []);
  assert.deepEqual(ivTaxes("vat", B, "2026-12-10"), [{ name: "VAT", bp: 1800, account: "2100" }]); assert.equal(ivTaxes("vat", B, "2025-12-10"), null); assert.equal(ivTaxes("GST", B, "2026-12-10"), null); assert.equal(ivTaxes("1+2+3", null, "2026-12-10"), null); assert.equal(ivTaxes("101", null, "2026-12-10"), null);
});
test("Its own date and last day; a draft is changed; a sent invoice keeps its look", () => {
  const { L } = start(), c = L.customers[0]!.id;
  assert.equal(L.draft({ customer: c, lines: [line()], more: { date: "2026-12-11" } }, "o").why, "ivd_why_date"); assert.equal(L.draft({ customer: c, lines: [line()], more: { date: "2026-12-05", due: "2026-12-04" } }, "o").why, "ivd_why_due"); assert.equal(L.draft({ customer: c, lines: [line()], more: { off_bp: 10000 } }, "o").why, "ivd_why_off");
  const id = L.draft({ customer: c, lines: [line()], more: { date: "2026-12-05", note: "Thank you" } }, "o").id!; assert.ok(L.change(id, { customer: c, lines: [line({ qty: 1000 })], more: { date: "2026-12-05", due: "2026-12-20" } }, "o").ok); assert.equal(L.invoices.length, 1);
  L.look.layout = "classic"; assert.ok(L.issue(id, "o").ok); const i = L.inv(id)!; assert.deepEqual([i.issued, i.due, i.total, i.lines[0]!.net, i.lines[0]!.tax], ["2026-12-05", "2026-12-20", 2359, 1999, 360]);   // 19.99 + 3.60
  L.look.layout = "compact"; assert.equal(i.look!.layout, "classic"); assert.equal(L.change(id, { customer: c, lines: [line()] }, "o").why, "iv_why_state");
});
test("Sent by itself on its day, once; above the limit the second person is asked at once, not on the day", () => {
  const { L, at } = start(), c = L.customers[0]!.id, a = L.draft({ customer: c, lines: [line()] }, "s").id!, big = L.draft({ customer: c, lines: [line({ unit: 900_000 })] }, "s").id!;
  assert.equal(L.sendLater(a, "2026-12-10", "s").why, "ivd_why_later"); assert.ok(L.sendLater(a, "2026-12-15", "s").ok); assert.equal(L.sendLater(big, "2026-12-15", "s").id, "awaiting_approval"); assert.equal(L.approve(big, "s").why, "iv_why_own"); assert.equal(L.approve(big, "m").id, "later"); assert.equal(L.inv(big)!.no, null);
  assert.deepEqual(L.sendPlanned(), { sent: [], held: [] }); at("2026-12-15"); assert.deepEqual(L.sendPlanned().sent, ["INV-1001", "INV-1002"]); assert.deepEqual(L.sendPlanned().sent, []); assert.equal(L.inv(a)!.issued, "2026-12-15");
});
test("Numbers: own beginning and digits, only ever higher, never used twice", () => {
  const { L } = start(), c = L.customers[0]!.id, send = (): string => L.issue(L.draft({ customer: c, lines: [line()] }, "o").id!, "o").id!;
  assert.equal(send(), "INV-1001"); assert.equal(L.setNumbering("INV", { front: "2026/", digits: 4, next: 7 }).id, "2026/0007"); assert.equal(send(), "2026/0007"); assert.equal(send(), "2026/0008");
  assert.equal(L.setNumbering("INV", { front: "2026/", digits: 4, next: 8 }).why, "ivd_why_next"); assert.equal(L.setNumbering("INV", { front: "INV-", digits: 0, next: 1001 }).why, "ivd_why_next"); assert.ok(L.setNumbering("INV", { front: "INV-", digits: 0, next: 1002 }).ok); assert.equal(L.setNumbering("CN", { front: "INV-", digits: 0, next: 1 }).why, "ivd_why_front_taken"); assert.equal(L.setNumbering("INV", { front: "a b", digits: 0, next: 1 }).why, "ivd_why_front");
  assert.deepEqual(L.numbers("INV"), ["2026/0007", "2026/0008", "INV-1001"]);
});
test("Goods and services are kept once by name and currency; a row says what is wrong", () => {
  const { L } = start(); assert.ok(L.keepItem({ text: "Hour of work", price: 5000, currency: "USD", per: "hour", tax: "18" }).ok); assert.ok(L.keepItem({ text: "hour of work", price: 6000, currency: "USD", per: "hour", tax: "18" }).ok); assert.equal(L.items.length, 1); assert.equal(L.items[0]!.price, 6000); assert.equal(L.keepItem({ text: " ", price: 1, currency: "USD", per: "", tax: "" }).why, "ivd_why_item"); assert.ok(L.dropItem("G1").ok); assert.equal(L.dropItem("G1").ok, false);
  assert.deepEqual(ivdLine({ text: "Work", qty: "2.5", per: "hour", price: "40", off: "", tax: "18" }, 2, null, "2026-12-10"), { text: "Work", qty: 2500, unit: 4000, tax_bp: 1800, per: "hour" });
  assert.equal(ivdLine({ text: "Work", qty: "2", price: "x" }, 2, null, "2026-12-10"), "iv_why_amount"); assert.equal(ivdLine({ text: "Work", qty: "2", price: "1", tax: "much" }, 2, null, "2026-12-10"), "ivd_why_tax"); assert.deepEqual([ivdPlain(2500, 3), ivdPlain(1800, 2), ivdPlain(-5, 2), ivdPlain(700, 0)], ["2.5", "18", "-0.05", "700"]);
});
test("LynkAcc gets each tax on the account its code names, together exactly the tax, and a credit note takes it back the same way", () => {
  const { L } = start(), B = new LiveBooks([{ id: "o", name: "O", role: "owner" }, { id: "m", name: "M", role: "manager" }] as never); B.startIn("US"); L.link(B); const c = L.customers[0]!, taxes = [{ name: "STATE", bp: 1000, account: "2100" }, { name: "CITY", bp: 500, account: "2300" }];
  assert.ok(B.isAccount("2300")); const r = L.issue(L.draft({ customer: c.id, lines: [{ text: "Work", qty: 1000, unit: 9999, tax_bp: 1500, taxes }] }, "o").id!, "o"); assert.ok(r.ok, r.why);   // 99.99: 10 % 10.00, 5 % 5.00
  const e = B.entries.find((x) => x.ref === r.id)!; assert.deepEqual(e.lines.map(([a, d, k]) => [a, d, k]), [["1100", 11499, 0], ["4000", 0, 9999], ["2100", 0, 1000], ["2300", 0, 500]]);
  assert.ok(L.creditNote(r.id!, 11499, "Not done", "o").ok); const cn = B.entries[B.entries.length - 1]!; assert.equal(cn.lines.filter(([a]) => a === "2100" || a === "2300").reduce((s, [, d]) => s + d, 0), 1500);
});
test("The paper: what is hidden is not on it, a delivery note has no price, a pro forma says it is no invoice, a receipt says what was paid", () => {
  const { L } = start(), c = L.customers[0]!, t = (k: string): string => k, ctx = { t, money: (n: number, cur: string) => `${n} ${cur}`, inv: () => L, seller: () => "Yaa's shop" };
  const id = L.draft({ customer: c.id, ref: "PO 7", lines: [line({ per: "hour" })], more: { fields: [{ name: "Project", value: "Roof" }], to: "Site 4" } }, "o").id!, pf = ivdPaper(ctx, L.inv(id)!, "pro_forma"); assert.equal(pf.draft, "ivd_not_invoice");
  L.look.bank = "Bank 1"; L.look.hide = ["tax", "bank"]; L.issue(id, "o"); const i = L.inv(id)!, p = ivdPaper(ctx, i, "invoice"); assert.deepEqual(p.head, ["of_item", "of_quantity", "wh_f_unit", "of_price", "of_col_amount"]); assert.equal(p.pay.length, 0); assert.ok(p.facts.some(([k, v]) => k === "Project" && v === "Roof")); assert.equal(p.title2, "INV-1001");
  assert.equal(p.ink, undefined); L.look.colour = "#FFEE00"; assert.equal(ivdPaper(ctx, i, "invoice").ink, undefined); const own = ivdPaper(ctx, L.inv(L.draft({ customer: c.id, lines: [line({})] }, "o").id!)!, "pro_forma"); assert.notEqual(own.ink!.light.toUpperCase(), "#FFEE00"); assert.ok(ivPaperHtml(own).includes("--ivp-l:"));   // yellow words on white cannot be read, so the shade is made darker
  const dn = ivdPaper(ctx, i, "delivery_note"); assert.deepEqual([dn.head.length, dn.sums.length, dn.pay.length], [3, 0, 0]); assert.ok(!ivPaperHtml(dn).includes("1999"));
  L.receive({ customer: c.id, currency: "USD", amount: 1000, way: "cash", ref: "" }, "o"); const rc = ivdPaper(ctx, i, "receipt", L.receipts[0]!); assert.deepEqual(rc.rows, [["INV-1001", "1000 USD"]]); assert.deepEqual(rc.sums[rc.sums.length - 1], ["of_total", "1000 USD"]);
  assert.ok(ivPaperHtml({ ...p, note: "<b>x</b>" }).includes("&lt;b&gt;"));
});
