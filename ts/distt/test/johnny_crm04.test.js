/** Johnny's task CRM-04 (catalog/requirements.v1.json): "Quote to cash". Johnny sells at Microsoft to the invented sample customer
 *  Fabrikam Global: a bundle with a 28% discount that needs two approvals, two quote versions, an identity-checked signature through
 *  LynkFiles, the order and the invoice. Passes when approval cannot be skipped, one accepted quote makes one order and one invoice,
 *  and the status shows back in LynkCRM. Proves CPQ-001, CPQ-002, CPQ-003 (its signature part; FIL-01 proves the rest) and INT-001.
 *
 *  TST-001: every expected figure is a constant worked out by hand from the prices typed here (the working is beside it), never
 *  computed by the code under test. Money is whole cents, quantities whole thousandths (1,000 is one unit). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { LiveStock } from "../src/stocklive.js";
import { TaxBook } from "../src/taxlive.js";
import { LiveSales } from "../src/saleslive.js";
import { LiveCPQ } from "../src/cpqlive.js";
import { LiveSign } from "../src/signlive.js";
import { LiveCRM } from "../src/crmlive.js";
import { O2C } from "../src/o2c.generated.js";
const PEOPLE = [{ id: "johnny", role: "staff" }, { id: "ana", role: "manager" }, { id: "omar", role: "owner" }, { id: "lee", role: "staff" }];
const CUSTOMER = "Fabrikam Global (sample)";
const ITEMS = [["SURF-PRO", "Laptop Pro", 150_000, true], ["CARE", "Care plan, one year", 30_000, false], ["KEYB", "Keyboard cover", 15_000, true],
    ["PEN", "Pen", 10_000, true], ["DOCK-USB", "USB dock", 20_000, true], ["DOCK-TB", "Fast dock", 30_000, true]];
function setUp() {
    const clock = { day: "2026-12-07" };
    const books = new LiveBooks(PEOPLE), stock = new LiveStock(), tax = new TaxBook();
    books.now = () => `${clock.day} 10:00`;
    const sales = new LiveSales(PEOPLE, books, stock, tax, () => clock.day);
    sales.seller = { country: "US", business: true };
    assert.ok(tax.setCode({ code: "STD", kind: "standard", rates: [{ from: "2026-01-01", rate_bp: 1000 }], compound: false, account: "2100", box: "1" }).ok);
    for (const [sku, name, price, goods] of ITEMS) {
        stock.addItem(sku, name);
        if (goods)
            stock.receive({ sku, wh: "SEA", qty: 50_000, unitCost: 1_000, ref: `GRN-${sku}`, day: clock.day });
        assert.ok(sales.setPrice({ sku, price, taxCode: "STD", goods, wh: "SEA" }).ok);
    }
    assert.ok(sales.setProfile({ name: CUSTOMER, limit: 10_000_000, terms: 30, country: "US" }).ok);
    const cpq = new LiveCPQ((sku) => stock.items.some((i) => i.sku === sku), (sku) => sales.price(sku)?.price);
    const signer = new LiveSign(() => clock.day);
    sales.cpq = cpq;
    sales.signer = signer;
    const crm = new LiveCRM(PEOPLE, () => clock.day);
    return { clock, books, stock, sales, cpq, signer, crm };
}
test("CRM-04: a 28% bundle needs two approvals, two versions, a signature on the right version, one order and one invoice, shown in LynkCRM", () => {
    const { clock, books, stock, sales, cpq, signer, crm } = setUp();
    // ---- the price book and the bundle (CPQ-001) -----------------------------------------------------------------------------------
    assert.equal(cpq.saveBook({ id: "ENT-2026", name: "Enterprise 2026", from: "2026-12-01", to: "2026-11-30", entries: [{ sku: "SURF-PRO", price: 140_000 }] }).why, "cpq_why_dates");
    assert.equal(cpq.saveBook({ id: "ENT-2026", name: "Enterprise 2026", from: "2026-12-01", to: null, entries: [{ sku: "SURF-PRO", price: 140_000 }, { sku: "SURF-PRO", price: 1 }] }).why, "cpq_why_twice");
    assert.ok(cpq.saveBook({ id: "ENT-2026", name: "Enterprise 2026", from: "2026-12-01", to: "2027-06-30", entries: [{ sku: "SURF-PRO", price: 140_000 }, { sku: "CARE", price: 25_000 }] }).ok);
    assert.ok(cpq.give(CUSTOMER, "ENT-2026").ok);
    assert.deepEqual(cpq.priceFor(CUSTOMER, "SURF-PRO", "2026-12-07"), { price: 140_000, book: "ENT-2026" });
    assert.deepEqual(cpq.priceFor(CUSTOMER, "KEYB", "2026-12-07"), { price: 15_000, book: "" }, "not in the book: the list price");
    assert.deepEqual(cpq.priceFor(CUSTOMER, "SURF-PRO", "2027-07-01"), { price: 150_000, book: "" }, "after the book ends: the list price");
    assert.deepEqual(cpq.priceFor("Someone else", "SURF-PRO", "2026-12-07"), { price: 150_000, book: "" });
    const parts = [{ sku: "SURF-PRO", qty: 1_000, required: true }, { sku: "CARE", qty: 1_000, required: true }, { sku: "KEYB", qty: 1_000, required: false },
        { sku: "PEN", qty: 1_000, required: false }, { sku: "DOCK-USB", qty: 1_000, required: false }, { sku: "DOCK-TB", qty: 1_000, required: false }];
    const rules = [{ kind: "requires", sku: "PEN", other: "KEYB" }, { kind: "excludes", sku: "DOCK-USB", other: "DOCK-TB" }];
    assert.equal(cpq.saveBundle({ id: "EXEC", name: "Executive kit", parts, rules: [...rules, { kind: "requires", sku: "SURF-PRO", other: "DOCK-TB" }], discBp: 2800 }).why, "cpq_why_contradiction", "a required part cannot need a part that is only an option");
    assert.equal(cpq.saveBundle({ id: "EXEC", name: "Executive kit", parts, rules: [{ kind: "requires", sku: "PEN", other: "MOUSE" }], discBp: 2800 }).why, "cpq_why_rule");
    assert.ok(cpq.saveBundle({ id: "EXEC", name: "Executive kit", parts, rules, discBp: 2800 }).ok);
    const pen = cpq.configure("EXEC", ["PEN"], 10, CUSTOMER, clock.day);
    assert.deepEqual([pen.why, pen.rule], ["cpq_why_requires", { kind: "requires", sku: "PEN", other: "KEYB" }], "the pen needs the keyboard cover");
    assert.equal(cpq.configure("EXEC", ["DOCK-USB", "DOCK-TB"], 10, CUSTOMER, clock.day).why, "cpq_why_excludes");
    assert.equal(cpq.configure("EXEC", ["CARE"], 10, CUSTOMER, clock.day).why, "cpq_why_option", "a required part is not an option");
    // ---- version 1: ten kits with the keyboard cover, the pen and the fast dock ------------------------------------------------------
    // By hand, ten of each, less 28%:
    //   SURF-PRO 10 x 1,400.00 (book) = 14,000.00 less 3,920.00 = 10,080.00
    //   CARE     10 x   250.00 (book) =  2,500.00 less   700.00 =  1,800.00
    //   KEYB     10 x   150.00 (list) =  1,500.00 less   420.00 =  1,080.00
    //   PEN      10 x   100.00        =  1,000.00 less   280.00 =    720.00
    //   DOCK-TB  10 x   300.00        =  3,000.00 less   840.00 =  2,160.00      net 15,840.00
    const v1 = sales.quoteBundles({ customer: CUSTOMER, bundles: [{ id: "EXEC", chosen: ["KEYB", "PEN", "DOCK-TB"], count: 10 }], by: "johnny" });
    assert.ok(v1.ok, String(v1.why));
    const q1 = sales.q(v1.id);
    assert.deepEqual(q1.lines.map((l) => [l.sku, l.qty, l.price, l.discBp, l.bundle]), [["SURF-PRO", 10_000, 140_000, 2800, "EXEC"], ["CARE", 10_000, 25_000, 2800, "EXEC"], ["KEYB", 10_000, 15_000, 2800, "EXEC"], ["PEN", 10_000, 10_000, 2800, "EXEC"], ["DOCK-TB", 10_000, 30_000, 2800, "EXEC"]]);
    assert.equal(sales.quoteNet(q1), 1_584_000);
    // ---- two approvals that cannot be skipped (CPQ-001, CPQ-002) -------------------------------------------------------------------
    assert.equal(sales.needs(q1), 2, "28% is above the 20% level");
    assert.ok(sales.submit(q1.no).ok);
    assert.equal(q1.state, "in_review");
    assert.equal(sales.issue(q1.no).why, "so_why_not_approved");
    assert.equal(sales.sendForSignature(q1.no, ["Dana (sample)"], "simple", "johnny").why, "so_why_not_approved", "nor sent for signature");
    assert.equal(sales.approve(q1.no, "johnny").why, "so_why_own");
    assert.equal(sales.approve(q1.no, "lee").why, "so_why_role");
    assert.ok(sales.approve(q1.no, "ana").ok);
    assert.equal(sales.approve(q1.no, "ana").why, "so_why_twice", "one person counts once");
    assert.equal(q1.state, "in_review", "one of two");
    assert.ok(sales.approve(q1.no, "omar").ok);
    assert.equal(q1.state, "approved");
    assert.ok(sales.issue(q1.no).ok);
    // version 1 goes for signature; the customer then asks for the USB dock instead, so version 1 is revised and its request cancelled
    const s1 = sales.sendForSignature(q1.no, ["Dana Ruiz, CFO (sample)", "Raj Patel, Procurement (sample)"], "identity_checked", "johnny");
    assert.ok(s1.ok);
    assert.ok(signer.see(s1.id, "Dana Ruiz, CFO (sample)", sales.quoteHash(q1)).ok);
    const usb = cpq.configure("EXEC", ["KEYB", "PEN", "DOCK-USB"], 10, CUSTOMER, clock.day);
    const v2 = sales.revise(q1.no, { lines: usb.lines }, "johnny");
    assert.ok(v2.ok);
    assert.equal(q1.state, "revised");
    assert.equal(signer.state(signer.req(s1.id)), "cancelled");
    assert.equal(signer.sign(s1.id, "Dana Ruiz, CFO (sample)", sales.quoteHash(q1)).why, "sg_why_not_yours", "nothing is signed on a cancelled request");
    // ---- version 2: the USB dock is 10 x 200.00 = 2,000.00 less 560.00 = 1,440.00, so net 15,840.00 - 2,160.00 + 1,440.00 = 15,120.00
    const q2 = sales.q(v2.id);
    assert.deepEqual([q2.no, q2.version, q2.prev], [`${q1.no}/2`, 2, q1.no]);
    assert.equal(sales.quoteNet(q2), 1_512_000);
    assert.equal(sales.quoteNet(q1), 1_584_000, "version 1 is kept as it was");
    assert.ok(sales.submit(q2.no).ok);
    assert.equal(sales.issue(q2.no).why, "so_why_not_approved", "approval starts again for the new version");
    assert.ok(sales.approve(q2.no, "omar").ok);
    assert.ok(sales.approve(q2.no, "ana").ok);
    assert.ok(sales.issue(q2.no).ok);
    assert.ok(sales.respond(q2.no, "viewed").ok);
    // ---- signature through LynkFiles on the exact version (CPQ-003 signature part) -------------------------------------------------
    const s2 = sales.sendForSignature(q2.no, ["Dana Ruiz, CFO (sample)", "Raj Patel, Procurement (sample)"], "identity_checked", "johnny");
    assert.ok(s2.ok);
    assert.equal(sales.sendForSignature(q2.no, ["Dana Ruiz, CFO (sample)"], "simple", "johnny").why, "so_why_twice");
    const h1 = sales.quoteHash(q1), h2 = sales.quoteHash(q2);
    assert.notEqual(h1, h2);
    assert.ok(/^[0-9a-f]{64}$/.test(h2));
    assert.equal(signer.see(s2.id, "Raj Patel, Procurement (sample)", h2).why, "sg_why_not_yours", "in order: Dana first");
    assert.ok(signer.see(s2.id, "Dana Ruiz, CFO (sample)", h2).ok);
    assert.equal(signer.sign(s2.id, "Dana Ruiz, CFO (sample)", h1).why, "sg_why_not_seen", "she saw version 2, so she cannot sign version 1");
    assert.ok(signer.sign(s2.id, "Dana Ruiz, CFO (sample)", h2).ok);
    assert.equal(sales.respond(q2.no, "accepted").why, "so_why_unsigned", "not accepted before every signature counts");
    assert.ok(signer.partnerAnswer(s2.id, "Dana Ruiz, CFO (sample)", true).ok);
    assert.ok(signer.see(s2.id, "Raj Patel, Procurement (sample)", h2).ok);
    assert.ok(signer.sign(s2.id, "Raj Patel, Procurement (sample)", h2).ok);
    assert.ok(signer.partnerAnswer(s2.id, "Raj Patel, Procurement (sample)", false).ok, "the identity partner could not confirm Raj");
    assert.equal(sales.signState(q2), "partly_signed");
    assert.equal(sales.respond(q2.no, "accepted").why, "so_why_unsigned");
    assert.ok(signer.sign(s2.id, "Raj Patel, Procurement (sample)", h2).ok, "Raj signs again");
    assert.ok(signer.partnerAnswer(s2.id, "Raj Patel, Procurement (sample)", true).ok);
    assert.equal(sales.signState(q2), "completed");
    assert.deepEqual(signer.req(s2.id).history.map((h) => h.what), ["sent", "seen", "waiting", "partner_yes", "seen", "waiting", "partner_no", "waiting", "partner_yes"]);
    assert.ok(sales.respond(q2.no, "accepted").ok);
    // ---- one accepted quote makes one order and one invoice -----------------------------------------------------------------------
    const so = sales.convert(q2.no, "johnny");
    assert.ok(so.ok);
    assert.equal(sales.convert(q2.no, "johnny").why, "so_why_twice");
    assert.equal(sales.convert(q1.no, "johnny").why, "so_why_state", "the old version never makes an order");
    const o = sales.so(so.id);
    assert.equal(o.state, "confirmed");
    assert.equal(stock.held("SURF-PRO", "SEA"), 10_000);
    assert.equal(stock.held("CARE", "SEA"), 0, "the care plan is a service: nothing held");
    assert.ok(sales.deliver(o.no, "johnny").ok);
    assert.equal(o.state, "delivered", "goods sent and the care plan started");
    const inv = sales.invoice(o.no, "johnny");
    assert.ok(inv.ok);
    assert.equal(sales.invoice(o.no, "johnny").why, "so_why_nothing_delivered", "one invoice");
    // tax at 10% on each line: 1,008.00 + 180.00 + 108.00 + 72.00 + 144.00 = 1,512.00; total 15,120.00 + 1,512.00 = 16,632.00
    const iv = sales.inv(inv.id);
    assert.deepEqual([iv.net, iv.tax, iv.total], [1_512_000, 151_200, 1_663_200]);
    assert.equal(books.owedBy(CUSTOMER), 1_663_200);
    assert.equal(iv.due, "2027-01-06", "7 December plus 30 days");
    assert.deepEqual(sales.chain(q1.no).map((s) => `${s.kind} ${s.no}`), [`quote ${q1.no}`, `quote ${q2.no}`, `order ${o.no}`, `delivery ${sales.deliveries[0].no}`, `invoice ${iv.no}`]);
    // ---- the status shows back in LynkCRM, as copies LynkCRM cannot change (INT-001) ----------------------------------------------
    const acct = crm.addAccount({ name: CUSTOMER, kind: "company", country: "US" }, "johnny");
    assert.ok(acct.ok);
    const st = sales.statusFor(crm.account(acct.id).name);
    assert.deepEqual(st.quotes.map((x) => [x.no, x.state, x.net, x.signature]), [[q1.no, "revised", 1_584_000, "cancelled"], [q2.no, "converted", 1_512_000, "completed"]]);
    assert.deepEqual(st.orders.map((x) => [x.no, x.state]), [[o.no, "invoiced"]]);
    assert.deepEqual(st.invoices.map((x) => [x.no, x.total, x.open, x.due]), [[iv.no, 1_663_200, 1_663_200, "2027-01-06"]]);
    assert.throws(() => { st.invoices[0].open = 0; }, "a copy cannot be changed");
    assert.throws(() => { st.quotes.push({}); });
    assert.equal(books.owedBy(CUSTOMER), 1_663_200, "the books are untouched");
    // each record has one owner: LynkInv owns the quotes, orders and invoices, LynkCRM the account; neither writes the other's
    assert.ok(O2C.ownership.lynkinv.includes("invoices") && O2C.ownership.lynkcrm.includes("accounts"));
    assert.equal(crm.account(acct.id).name, CUSTOMER, "LynkInv never changed the account");
});
