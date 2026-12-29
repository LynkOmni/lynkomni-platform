/** Johnny's task ERP-02B (catalog/requirements.v1.json): "Supplier e-invoices and photographed bills", at Microsoft with invented
 *  sample suppliers and figures. Contoso's bill arrives as an e-invoice through the e-invoice network in the sandbox and others as
 *  photos of paper; each is read into a draft that a person checks and confirms before it goes through the duplicate check and the
 *  three-way match. Passes when nothing posts before a person confirms, a duplicate e-invoice is refused, and the read figures equal
 *  the document's. Proves AP-002. Every expected figure is worked out by hand beside it (TST-001). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { LiveStock } from "../src/stocklive.js";
import { LiveSuppliers } from "../src/suplive.js";
import { LiveProcure } from "../src/p2plive.js";
import { LiveAP } from "../src/aplive.js";
import { LiveBillsIn, SandboxDocReader, SandboxEInvoiceInbox } from "../src/billsinlive.js";
const PEOPLE = [{ id: "johnny", role: "manager" }, { id: "owner", role: "owner" }, { id: "ana", role: "staff" }];
const png = (text) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new TextEncoder().encode(text)]);
test("ERP-02B: nothing posts before a person confirms, a duplicate e-invoice is refused, and the read figures are the document's", () => {
    const clock = { day: "2026-12-01" }, on = { reader: true };
    const books = new LiveBooks(PEOPLE), stock = new LiveStock(), sups = new LiveSuppliers(PEOPLE, books, () => clock.day);
    const proc = new LiveProcure(PEOPLE, books, stock, sups, () => clock.day), ap = new LiveAP(PEOPLE, books, sups, () => clock.day);
    const reader = new SandboxDocReader(), inbox = new SandboxEInvoiceInbox(), bin = new LiveBillsIn(PEOPLE, ap, sups, reader, inbox, () => clock.day, () => on.reader);
    stock.addItem("DOCK-1", "Docking station");
    assert.ok(books.reps.setBudget("2026", "1200", 1_000_000).ok);
    const c = sups.add({ name: "Contoso Hardware", legal_name: "Contoso Hardware Ltd", tax_id: "GB123456789", country: "GB", currency: "USD", terms: 30, bank: { iban: "GB82 WEST 1234 5698 7654 32", holder: "Contoso Hardware Ltd" } }, "ana");
    const f = sups.add({ name: "Fabrikam Services", legal_name: "Fabrikam Services Inc", tax_id: "US987654321", country: "US", currency: "USD", terms: 15, bank: { account: "000123456789", bankCode: "021000021", holder: "Fabrikam Services Inc" } }, "ana");
    const l = sups.add({ name: "Litware Estates", legal_name: "Litware Estates LLC", tax_id: "US555000111", country: "US", currency: "USD", terms: 0, bank: { account: "9988776655", bankCode: "026009593", holder: "Litware Estates LLC" } }, "ana");
    for (const s of [c, f, l])
        assert.ok(sups.approve(s.id, "johnny").ok);
    // The order the e-invoice is matched against: 10 docks at 120.00 = 1,200.00, all 10 received.
    const pr = proc.request({ supplier: "Contoso Hardware", lines: [{ sku: "DOCK-1", text: "Docking station", account: "1200", qty: 10_000, price: 12_000, wh: "SEA" }] }, "ana");
    assert.ok(pr.ok);
    assert.ok(proc.submit(pr.id).ok);
    assert.ok(proc.approve(pr.id, "owner").ok);
    assert.equal(proc.order(pr.id, "ana").id, "PO-1001");
    assert.ok(proc.confirm("PO-1001").ok);
    assert.ok(proc.receive("PO-1001", [{ line: 0, qty: 10_000 }], "ana").ok);
    // 1. Contoso's e-invoice INV-9001 of 10 December arrives through the network: 10 docks at 120.00 = 1,200.00, tax 10% = 120.00,
    //    total 1,320.00. It is only a draft: the books hold no bill yet.
    clock.day = "2026-12-10";
    const DOC = { id: "NET-1", supplier_tax_id: "GB 123 456 789", number: "INV-9001", date: "2026-12-10", currency: "USD", net: 120_000, tax_bp: 1000, total: 132_000, lines: [{ item: "DOCK-1", po: "PO-1001", qty: 10_000, price: 12_000 }] };
    inbox.waiting.push({ ...DOC });
    const got = bin.collect();
    assert.deepEqual([got.taken.length, got.twice], [1, 0]);
    const e1 = bin.draft(got.taken[0]);
    assert.equal(books.bills.length, 0, "nothing posts before a person confirms");
    //    The read figures are the document's, and the supplier is found by its tax number.
    assert.deepEqual(e1.read, { supplier: "Contoso Hardware", number: "INV-9001", date: "2026-12-10", currency: "USD", net: 120_000, tax_bp: 1000, total: 132_000 });
    assert.deepEqual(bin.toCheck(e1.id), [], "an e-invoice has no unsure fields");
    //    An e-invoice's own figures are never changed here.
    assert.equal(bin.set(e1.id, "net", 110_000, "ana").why, "bi_why_fixed");
    assert.equal(bin.set(e1.id, "number", "INV-9002", "ana").why, "bi_why_fixed");
    // 2. The network hands the same e-invoice over again, and once more under another network id: neither is taken.
    inbox.waiting.push({ ...DOC }, { ...DOC, id: "NET-7" });
    assert.deepEqual(bin.collect(), { taken: [], twice: 2 });
    assert.equal(bin.drafts.length, 1);
    // 3. Ana checks and confirms it: now it is a bill, waiting for someone else's approval. The three-way match finds the order and
    //    the receipt, so Johnny's approval approves all 1,200.00. Owed: 1,320.00.
    assert.equal(bin.confirm(e1.id, "1200", "nobody").why, "fa_why_role");
    const b1 = bin.confirm(e1.id, "1200", "ana");
    assert.ok(b1.ok, b1.why);
    assert.equal(b1.held, false);
    assert.equal(books.bills.length, 1);
    assert.equal(ap.bill(b1.id).state, "awaiting_approval");
    assert.equal(bin.confirm(e1.id, "1200", "ana").why, "acl_why_state", "a draft is confirmed once");
    assert.equal(ap.approveBill(b1.id, "ana").why, "acl_why_own");
    assert.ok(ap.approveBill(b1.id, "johnny").ok);
    const B1 = ap.bill(b1.id);
    assert.deepEqual([B1.state, B1.approved, B1.net, B1.tax], ["approved", 120_000, 120_000, 12_000]);
    assert.equal(ap.payable(B1), 132_000);
    // 4. An e-invoice from a tax number nobody knows: it cannot be confirmed, and is refused as not ours.
    inbox.waiting.push({ id: "NET-2", supplier_tax_id: "ZZ000000000", number: "X-1", date: "2026-12-10", currency: "USD", net: 50_000, tax_bp: 0, total: 50_000 });
    const e2 = bin.draft(bin.collect().taken[0]);
    assert.equal(bin.confirm(e2.id, "6000", "ana").why, "bi_why_supplier");
    assert.equal(bin.refuse(e2.id, "because", "ana").why, "ct_why_reason");
    assert.ok(bin.refuse(e2.id, "not_ours", "ana").ok);
    //    One whose total does not add up: 1,000.00 + 10% is 1,100.00, not 1,110.00. It cannot be confirmed or corrected here.
    inbox.waiting.push({ id: "NET-3", supplier_tax_id: "US987654321", number: "FS-219", date: "2026-12-10", currency: "USD", net: 100_000, tax_bp: 1000, total: 111_000 });
    const e3 = bin.draft(bin.collect().taken[0]);
    assert.equal(bin.confirm(e3.id, "6000", "ana").why, "bi_why_totals");
    assert.equal(bin.set(e3.id, "total", 110_000, "ana").why, "bi_why_fixed");
    assert.ok(bin.refuse(e3.id, "wrong_figures", "ana").ok);
    assert.equal(books.bills.length, 1);
    // 5. A photo of Fabrikam's paper bill FS-220 of 12 December: installation 2,500.00, tax 10% = 250.00, total 2,750.00.
    //    A text file or a program is not a picture, whatever it is called.
    clock.day = "2026-12-12";
    assert.equal(bin.photo(new TextEncoder().encode("supplier,number\nFabrikam,FS-220"), "ana").why, "bi_why_type");
    assert.equal(bin.photo(new Uint8Array([0x4d, 0x5a, 0x90, 0x00]), "ana").why, "bi_why_type");
    const PAPER = { supplier: "Fabrikam Services", number: "FS-220", date: "2026-12-12", currency: "USD", net: 250_000, tax_bp: 1000, total: 275_000 };
    const shot = png("FS-220");
    reader.put(shot, PAPER, { supplier: 9900, number: 9500, date: 9700, currency: 9900, net: 9800, tax_bp: 9600, total: 7000 });
    const p1 = bin.photo(shot, "ana");
    assert.ok(p1.ok);
    const d1 = bin.draft(p1.id);
    assert.deepEqual(d1.read, PAPER, "the read figures are the document's");
    assert.equal(books.bills.length, 1);
    //    The reader was 70% sure of the total, under the 90% line: it is marked, and the draft waits until a person has looked.
    assert.deepEqual(bin.toCheck(d1.id), ["total"]);
    assert.equal(bin.confirm(d1.id, "6000", "ana").why, "bi_why_check");
    assert.ok(bin.agree(d1.id, "total", "ana").ok);
    assert.deepEqual(bin.toCheck(d1.id), []);
    assert.equal(bin.photo(shot, "ana").why, "bi_why_twice", "the same file is taken once");
    const b2 = bin.confirm(d1.id, "6000", "ana");
    assert.ok(b2.ok, b2.why);
    assert.ok(ap.approveBill(b2.id, "johnny").ok);
    assert.equal(ap.payable(ap.bill(b2.id)), 275_000);
    // 6. A reader that gives an amount that is not a whole number of cents: the amount is dropped, never rounded, and typed from paper.
    //    Litware's rent bill LE-12: 3,000.00, no tax. The person types the net and agrees the rest.
    const rent = png("LE-12");
    reader.put(rent, { supplier: "Litware Estates", number: "LE-12", date: "2026-12-12", currency: "USD", net: 300_000.5, tax_bp: 0, total: 300_000 }, { supplier: 9900, number: 9900, date: 9900, currency: 9900, net: 9900, tax_bp: 9900, total: 9900 });
    const d2 = bin.draft(bin.photo(rent, "ana").id);
    assert.equal(d2.read.net, undefined);
    assert.deepEqual(bin.toCheck(d2.id), ["net"]);
    assert.equal(bin.confirm(d2.id, "6000", "ana").why, "bi_why_fill");
    assert.equal(bin.set(d2.id, "net", 3000.5, "ana").why, "bi_why_fill");
    assert.ok(bin.set(d2.id, "net", 300_000, "ana").ok);
    const b3 = bin.confirm(d2.id, "6000", "ana");
    assert.ok(b3.ok, b3.why);
    assert.ok(ap.approveBill(b3.id, "johnny").ok);
    assert.deepEqual([d2.read.net, d2.fields.net], [undefined, 300_000], "what was read stays beside what was confirmed");
    // 7. The reader is not signed in a country: the photo is still taken, every field is typed by hand, and it is checked the same.
    on.reader = false;
    const blank = bin.draft(bin.photo(png("LE-13"), "ana").id);
    assert.deepEqual(blank.read, {});
    assert.equal(bin.toCheck(blank.id).length, 7);
    assert.ok(bin.refuse(blank.id, "unreadable", "ana").ok);
    on.reader = true;
    // 8. A photo of Contoso's same bill, spelled "inv 09001": the person confirms it, and the duplicate check stops it.
    const again = png("inv 09001");
    reader.put(again, { supplier: "Contoso Hardware", number: "inv 09001", date: "2026-12-10", currency: "USD", net: 120_000, tax_bp: 1000, total: 132_000 }, { supplier: 9900, number: 9900, date: 9900, currency: 9900, net: 9900, tax_bp: 9900, total: 9900 });
    const d3 = bin.draft(bin.photo(again, "ana").id);
    assert.equal(bin.confirm(d3.id, "1200", "ana").why, "ap_why_duplicate");
    assert.deepEqual([d3.state, d3.why], ["refused", "duplicate"]);
    // 9. What is owed agrees: three bills, 1,320.00 + 2,750.00 + 3,000.00 = 7,070.00. Seven drafts: 3 confirmed, 4 refused
    //    (not ours, wrong figures, unreadable, duplicate). Two e-invoices and one photo were turned away as already taken.
    assert.equal(books.bills.length, 3);
    assert.equal(books.bills.reduce((s, b) => s + ap.payable(b), 0), 707_000);
    assert.deepEqual([bin.drafts.length, bin.drafts.filter((d) => d.state === "confirmed").length, bin.drafts.filter((d) => d.state === "refused").length, bin.waiting().length], [7, 3, 4, 0]);
    assert.equal(bin.log.filter((x) => x.kind === "twice").length, 3);
    assert.ok(books.bills.every((b) => b.by === "ana" && b.approvedBy === "johnny"), "the person who confirmed never approved");
});
