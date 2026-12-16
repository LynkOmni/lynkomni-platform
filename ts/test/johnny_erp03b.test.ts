/** Johnny's task ERP-03B (catalog/requirements.v1.json): "Customer portal", at Microsoft with invented sample customers and figures.
 *  LynkInv's portal is proven on its own first (ts/src/portallive.ts on LynkInv's records alone): Northwind's people, invited to
 *  Northwind Traders and its branch Northwind Retail, see their own invoices, credit notes, statement and payments, download a
 *  document, pay several invoices in full or one in part (counted only when the provider confirms), dispute, promise a date and ask
 *  for a plan; nobody else's records are ever shown and every refusal is logged. Then it is proven again joined with LynkInv's order
 *  engine and LynkAcc's books: the buyer accepts a quote, sees the order, the delivery and the invoice, pays it, and every figure is
 *  LynkAcc's. Every expected figure is worked out beside it (TST-001). Proves SD-004. Money is whole cents. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveInvoices } from "../src/invlive.js";
import { LivePortal } from "../src/portallive.js";
import type { PtView } from "../src/portallive.js";
import { LiveBooks } from "../src/acclive.js";
import { LiveStock } from "../src/stocklive.js";
import { TaxBook } from "../src/taxlive.js";
import { LiveSales } from "../src/saleslive.js";

const PEOPLE = [{ id: "maria", role: "accountant" }, { id: "owner", role: "owner" }, { id: "ana", role: "staff" }];
const isView = (v: unknown): v is PtView => !!v && typeof v === "object" && "invoices" in (v as object);

function standalone() {
  const clock = { day: "2026-10-15" };
  const L = new LiveInvoices(PEOPLE, () => clock.day);
  const traders = L.addCustomer({ name: "Northwind Traders", currency: "USD", terms: "net_30" }).id!;
  const retail = L.addCustomer({ name: "Northwind Retail", currency: "USD", terms: "net_30" }).id!;
  const contoso = L.addCustomer({ name: "Contoso", currency: "USD", terms: "net_30" }).id!;
  const bill = (c: string, text: string, unit: number): string => { const d = L.draft({ customer: c, lines: [{ text, qty: 1000, unit, tax_bp: 0 }] }, "maria").id!; return L.issue(d, "maria").id!; };
  // 15 October: INV-1001 to Traders, 1,200.00, due in 30 days (14 November).
  assert.equal(bill(traders, "Consulting, October (sample)", 120_000), "INV-1001");
  clock.day = "2026-12-01";
  assert.equal(bill(traders, "Licences (sample)", 45_000), "INV-1002");
  assert.equal(bill(retail, "Training (sample)", 30_000), "INV-1003");
  assert.equal(bill(contoso, "Support (sample)", 99_900), "INV-1004");
  assert.equal(L.creditNote("INV-1002", 5_000, "One licence returned (sample)", "maria").id, "CN-1001");
  const P = new LivePortal(L);
  return { clock, L, P, traders, retail, contoso };
}

test("ERP-03B standalone: invitations, roles, companies and the log", () => {
  const { clock, P, traders, retail, contoso } = standalone();
  // Staff only (owner, manager, accountant) invite; a staff member without that role cannot.
  assert.equal(P.invite("ana", "acct-nadia", [traders, retail], "buyer_admin").why, "pt_why_role");
  const nadia = P.invite("maria", "acct-nadia", [traders, retail], "buyer_admin").id!;
  const ben = P.invite("maria", "acct-ben", [retail], "buyer").id!;
  const vic = P.invite("maria", "acct-vic", [traders], "viewer").id!;
  assert.equal(P.invite("maria", "acct-nadia", [contoso], "viewer").why, "pt_why_twice");
  // Joining needs the account the invitation named; an invitation lasts invite_days (7): sent 1 December, 9 December is 8 days.
  assert.equal(P.join(nadia, "acct-ben").why, "pt_why_not_yours");
  for (const p of [nadia, ben, vic]) assert.ok(P.join(p, `acct-${p === nadia ? "nadia" : p === ben ? "ben" : "vic"}`).ok);
  const zed = P.invite("maria", "acct-zed", [traders], "viewer").id!;
  clock.day = "2026-12-09";
  assert.equal(P.join(zed, "acct-zed").why, "pt_why_expired");
  clock.day = "2026-12-01";
  // A buyer admin invites within their own companies only, never changes their own role, and may take a person off.
  assert.ok(P.invite(nadia, "acct-ann", [retail], "viewer").ok);
  assert.equal(P.invite(nadia, "acct-eve", [contoso], "viewer").why, "pt_why_role");
  assert.equal(P.setRole(nadia, nadia, "viewer").why, "pt_why_own");
  assert.equal(P.setRole(ben, vic, "buyer").why, "pt_why_role");
  // Nobody else's records: Ben sees Retail only; nobody sees Contoso; every refusal is logged with who, which company and when
  // (Ana's refused invitation included).
  assert.deepEqual(P.companies(nadia), [traders, retail]);
  assert.equal((P.view(ben, traders) as { why: string }).why, "pt_why_not_yours");
  assert.equal((P.view(nadia, contoso) as { why: string }).why, "pt_why_not_yours");
  assert.ok(isView(P.view(ben, retail)));
  const refused = P.log.filter((l) => !l.ok);
  assert.deepEqual(refused.map((l) => [l.person, l.customer, l.what]), [["ana", traders, "invite"], [nadia, contoso, "invite"], [ben, traders, "view"], [nadia, contoso, "view"]]);
  assert.ok(P.log.every((l) => l.day === "2026-12-01"));
  // Taking Ben off ends his access at once.
  assert.ok(P.setRole(nadia, ben, "removed").ok);
  assert.equal((P.view(ben, retail) as { why: string }).why, "pt_why_not_in");
});

test("ERP-03B standalone: the buyer sees exactly LynkInv's figures, pays, and nothing counts before the provider confirms", () => {
  const { L, P, traders, retail } = standalone();
  const nadia = P.invite("maria", "acct-nadia", [traders, retail], "buyer_admin").id!; P.join(nadia, "acct-nadia");
  const vic = P.invite("maria", "acct-vic", [traders], "viewer").id!; P.join(vic, "acct-vic");
  // Traders on 1 December: INV-1001 1,200.00 (due 14 November, 17 days late) + INV-1002 450.00 less CN-1001 50.00 = 400.00 open.
  // Open 1,200.00 + 400.00 = 1,600.00; overdue 1,200.00; ageing: 1 to 30 days late 1,200.00, current 400.00.
  const v = P.view(nadia, traders) as PtView;
  assert.deepEqual([v.open, v.overdue, v.ageing["d1_30"], v.ageing["current"]], [160_000, 120_000, 120_000, 40_000]);
  assert.equal(v.open, L.owed(traders, "USD"), "the same figure as LynkInv's");
  assert.deepEqual(v.invoices.map((i) => [i.no, i.kind, i.total, i.open]), [["INV-1001", "invoice", 120_000, 120_000], ["INV-1002", "invoice", 45_000, 40_000], ["CN-1001", "credit_note", -5_000, 0]]);
  // Downloading: Nadia gets INV-1002 exactly as kept; Vic (Traders only) never gets Retail's INV-1003.
  const doc = P.download(nadia, "INV-1002") as { total: number; lines: readonly { unit: number }[] };
  assert.deepEqual([doc.total, doc.lines[0]!.unit], [45_000, 45_000]);
  assert.equal((P.download(vic, "INV-1003") as { why: string }).why, "pt_why_not_yours");
  // Paying: a viewer cannot; never cash (a remote payment); never more than is open; several invoices only in full.
  assert.equal(P.pay(vic, traders, [{ no: "INV-1001", amount: 120_000 }], "card").why, "pt_why_role");
  assert.equal(P.pay(nadia, traders, [{ no: "INV-1001", amount: 120_000 }], "cash" as never).why, "pt_why_way");
  assert.equal(P.pay(nadia, traders, [{ no: "INV-1002", amount: 40_001 }], "card").why, "pt_why_amount");
  assert.equal(P.pay(nadia, traders, [{ no: "INV-1001", amount: 120_000 }, { no: "INV-1002", amount: 10_000 }], "card").why, "pt_why_part_one");
  assert.equal(P.pay(nadia, traders, [{ no: "INV-1003", amount: 30_000 }], "card").why, "pt_why_not_yours", "Retail's invoice is not Traders'");
  // Both Traders invoices in full by card: 1,200.00 + 400.00 = 1,600.00 is sent; until the provider answers, nothing is paid and
  // nobody can pay them again.
  const pay = P.pay(nadia, traders, [{ no: "INV-1001", amount: 120_000 }, { no: "INV-1002", amount: 40_000 }], "card", "PO-7781");
  assert.ok(pay.ok);
  const sent = P.view(nadia, traders) as PtView;
  assert.deepEqual([sent.open, sent.payments[0]!.state, sent.payments[0]!.amount], [160_000, "sent", 160_000]);
  assert.equal(P.pay(nadia, traders, [{ no: "INV-1001", amount: 120_000 }], "bank").why, "pt_why_waiting");
  assert.ok(L.confirmReceipt(pay.id!, true, "cloud").ok);                         // the provider's answer, written by the cloud
  const paid = P.view(nadia, traders) as PtView;
  assert.deepEqual([paid.open, paid.overdue, paid.payments[0]!.state], [0, 0, "confirmed"]);
  assert.deepEqual(paid.payments[0]!.covers, ["INV-1001", "INV-1002"]);
  // The statement, as LynkInv keeps it: +1,200.00 (15 Oct), +450.00, -50.00, -1,600.00 (1 Dec): 1,200.00, 1,650.00, 1,600.00, 0.00.
  const st = P.statement(nadia, traders, "2026-10-01", "2026-12-31") as ReturnType<LiveInvoices["statement"]>;
  assert.deepEqual(st.rows.map((r) => r.balance), [120_000, 165_000, 160_000, 0]);
  assert.equal(st.closing, 0);
  // One invoice in part by mobile money; the provider turns it down: Retail still owes 300.00.
  const part = P.pay(nadia, retail, [{ no: "INV-1003", amount: 10_000 }], "mobile");
  assert.ok(L.confirmReceipt(part.id!, false, "cloud").ok);
  assert.equal((P.view(nadia, retail) as PtView).open, 30_000);
});

test("ERP-03B standalone: disputes, promises and plans are the business's to settle", () => {
  const { L, P, retail } = standalone();
  const ben = P.invite("maria", "acct-ben", [retail], "buyer").id!; P.join(ben, "acct-ben");
  assert.equal(P.dispute(ben, "INV-1003", "other", "").why, "pt_why_note");
  const d = P.dispute(ben, "INV-1003", "damaged", "Two training manuals arrived torn (sample).");
  assert.ok(d.ok);
  assert.equal(L.inv("INV-1003")!.state, "disputed", "reminders stop");
  assert.equal(P.dispute(ben, "INV-1003", "damaged", "Again").why, "pt_why_twice");
  // Only the business settles: not the buyer, not staff without the role. Maria accepts 50.00: credit note CN-1002, 300.00 - 50.00
  // leaves 250.00 open.
  assert.equal(P.settle(ben, d.id!, { credit: 5_000 }).why, "pt_why_role");
  assert.equal(P.settle("ana", d.id!, { credit: 5_000 }).why, "pt_why_role");
  assert.ok(P.settle("maria", d.id!, { credit: 5_000 }).ok);
  assert.deepEqual([P.requests[0]!.state, P.requests[0]!.answer, (P.view(ben, retail) as PtView).open], ["settled", "CN-1002", 25_000]);
  // A promise to pay by 20 December; a plan of 5 asked for, approved from 15 December: 250.00 / 5 = 50.00 a month.
  assert.ok(P.promise(ben, "INV-1003", "2026-12-20").ok);
  assert.equal(L.inv("INV-1003")!.promise, "2026-12-20");
  assert.equal(P.askPlan(ben, "INV-1003", 1).why, "pt_why_count");
  const plan = P.askPlan(ben, "INV-1003", 5);
  assert.equal(L.inv("INV-1003")!.plan, null, "a request, not a plan, until the business approves");
  assert.equal(P.decidePlan(ben, plan.id!, { start: "2026-12-15" }).why, "pt_why_role");
  assert.ok(P.decidePlan("maria", plan.id!, { start: "2026-12-15" }).ok);
  assert.deepEqual(L.inv("INV-1003")!.plan!.map((p) => [p.date, p.amount]), [["2026-12-15", 5_000], ["2027-01-15", 5_000], ["2027-02-15", 5_000], ["2027-03-15", 5_000], ["2027-04-15", 5_000]]);
  assert.equal(P.waitingForBusiness().length, 0);
});

test("ERP-03B joined with LynkInv's order engine and LynkAcc: quote, order, delivery, invoice and payment, every figure LynkAcc's", () => {
  const clock = { day: "2026-12-01" };
  const people = [{ id: "johnny", role: "manager" }, { id: "owner", role: "owner" }, { id: "maria", role: "accountant" }];
  const books = new LiveBooks(people as never), stock = new LiveStock(), tax = new TaxBook();
  const sales = new LiveSales(people, books, stock, tax, () => clock.day);
  sales.seller = { country: "US", business: true };
  assert.ok(tax.setCode({ code: "STD", kind: "standard", rates: [{ from: "2026-01-01", rate_bp: 1800 }], compound: false, account: "2100", box: "1" }).ok);
  stock.addItem("SURF-15", "Laptop 15");
  stock.receive({ sku: "SURF-15", wh: "SEA", qty: 10_000, unitCost: 90_000, ref: "GRN-1", day: clock.day });
  books.stockIn({ date: clock.day, ref: "GRN-1", amount: 900_000, way: "bank", by: "johnny" });
  sales.setPrice({ sku: "SURF-15", price: 120_000, taxCode: "STD", goods: true, wh: "SEA" });
  sales.setProfile({ name: "Northwind Global", limit: 5_000_000, terms: 30, shipTo: "Northwind Seattle", billTo: "Northwind Global", payer: "Northwind Global", country: "US" });
  const L = new LiveInvoices(people, () => clock.day); L.link(books);
  sales.numbers = L; sales.ledger = L;
  const nw = L.addCustomer({ name: "Northwind Global", currency: "USD", terms: "net_30" }).id!;
  L.customer(nw)!.party = "Northwind Global";
  const P = new LivePortal(L, sales);
  const nadia = P.invite("maria", "acct-nadia", [nw], "buyer_admin").id!; P.join(nadia, "acct-nadia");
  // A quote for 2 laptops at 1,200.00: net 2,400.00. The buyer accepts it on the portal.
  const q = sales.quote({ customer: "Northwind Global", lines: [{ sku: "SURF-15", qty: 2_000 }], by: "johnny" }).id!;
  assert.ok(sales.submit(q).ok);
  assert.deepEqual((P.view(nadia, nw) as PtView).quotes.map((x) => [x.no, x.state, x.net]), [[q, "issued", 240_000]]);
  // A quote still being prepared is never shown, and cannot be accepted from the portal.
  const draft = sales.quote({ customer: "Northwind Global", lines: [{ sku: "SURF-15", qty: 1_000 }], by: "johnny" }).id!;
  assert.equal((P.view(nadia, nw) as PtView).quotes.some((x) => x.no === draft), false);
  assert.equal(P.answerQuote(nadia, draft, "accepted").why, "pt_why_not_yours");
  assert.ok(P.answerQuote(nadia, q, "accepted").ok);
  // The business makes the order, delivers and invoices: 2,400.00 + 18% (432.00) = 2,832.00.
  const so = sales.convert(q, "johnny").id!;
  assert.ok(sales.deliver(so, "johnny").ok);
  const inv = sales.invoice(so, "johnny").id!;
  const v = P.view(nadia, nw) as PtView;
  assert.deepEqual([v.quotes[0]!.state, v.orders.map((o) => o.no), v.deliveries.length], ["converted", [so], 1]);   // the accepted quote became the order
  const line = v.invoices.find((i) => i.no === inv)!;
  assert.deepEqual([line.total, line.open], [283_200, 283_200]);
  assert.equal(line.open, books.findItem("1100", "Northwind Global", inv)!.open, "the portal shows exactly what LynkAcc holds");
  // Paid by bank transfer: LynkAcc still holds 2,832.00 open until the provider confirms; then both show 0.
  const p = P.pay(nadia, nw, [{ no: inv, amount: 283_200 }], "bank", "NW-REMIT-12");
  assert.equal(books.findItem("1100", "Northwind Global", inv)!.open, 283_200);
  assert.ok(L.confirmReceipt(p.id!, true, "cloud").ok);
  assert.deepEqual([(P.view(nadia, nw) as PtView).open, books.findItem("1100", "Northwind Global", inv)?.open ?? 0], [0, 0]);   // a settled item leaves the open list
});
