/** Johnny's task ERP-12B (catalog/requirements.v1.json): "Tax returns through a supported integration". Microsoft's invented sample
 *  company Contoso Ireland Operations keeps one set of books in euro and is registered for VAT in three countries (IE, DE, FR), each
 *  with its own tax accounts, tax codes and return boxes. November 2026 holds standard and reduced sales, exempt sales, reverse charge
 *  sales and purchases, credit notes, a mistaken journal and a late document. Passes when the return boxes agree to the ledger,
 *  nothing is filed without a person and filing happens only through the integration. Proves TAX-003.
 *  Every expected figure is worked by hand beside its check (TST-001); amounts are euro cents. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveBooks } from "../src/acclive.js";
import { TaxBook } from "../src/taxlive.js";
import { LiveTaxReturns, SandboxTaxFiling, trFromSales, trPeriodEnd } from "../src/taxreturnlive.js";
const PEOPLE = [{ id: "johnny", role: "accountant" }, { id: "ana", role: "manager" }, { id: "omar", role: "owner" }, { id: "lee", role: "staff" }];
const box = (id, takes, side, codes) => ({ id, name: `Box ${id}`, takes, side, codes });
const tot = (id, sum) => ({ id, name: `Total ${id}`, sum });
function setUp() {
    const b = new LiveBooks(PEOPLE), clock = { day: "2026-11-30" };
    b.now = () => `${clock.day} 09:00`;
    assert.ok(b.gl.setEntity({ id: "CON-IE", name: "Contoso Ireland Operations (sample)", kind: "legal_entity", jurisdiction: "IE", currency: "EUR", fiscal_start: "01-01", time_zone: "Europe/Dublin" }, "omar").ok);
    // Ireland is home and keeps the chart's own tax accounts (2100, 1400); Germany and France get their own under them.
    const own = (name, parent) => { const r = b.addAccount(name, parent); assert.ok(r.ok, r.why ?? ""); return r.id; };
    const A = { deOut: own("VAT Germany", "2100"), frOut: own("VAT France", "2100"), ieOwed: own("VAT Ireland owed", "2100"), deOwed: own("VAT Germany owed", "2100"), frOwed: own("VAT France owed", "2100"), deIn: own("Input VAT Germany", "1400"), frIn: own("Input VAT France", "1400") };
    assert.deepEqual(A, { deOut: "2100.1", frOut: "2100.2", ieOwed: "2100.3", deOwed: "2100.4", frOwed: "2100.5", deIn: "1400.1", frIn: "1400.2" });
    // The business's own codes (sample rates, set with its accountant): rate, account and box are the business's, never LynkOmni's.
    const tax = new TaxBook(), from = "2020-01-01";
    const code = (c, kind, bp, account) => { assert.ok(tax.setCode({ code: c, kind, rates: bp ? [{ from, rate_bp: bp }] : [], compound: false, account, box: c }).ok, c); };
    code("IE-S", "standard", 2300, "2100");
    code("IE-R", "reduced", 1350, "2100");
    code("IE-X", "exempt", 0, "");
    code("IE-RC", "reverse_charge", 0, "");
    code("IE-IN", "standard", 2300, "1400");
    code("IE-RCP", "standard", 2300, "1400");
    code("DE-S", "standard", 1900, A.deOut);
    code("DE-X", "exempt", 0, "");
    code("DE-RC", "reverse_charge", 0, "");
    code("DE-IN", "standard", 1900, A.deIn);
    code("FR-S", "standard", 2000, A.frOut);
    code("FR-X", "exempt", 0, "");
    code("FR-RC", "reverse_charge", 0, "");
    code("FR-IN", "standard", 2000, A.frIn);
    const door = new SandboxTaxFiling();
    door.countries = ["IE", "DE"]; // France's connection is not signed yet
    const X = new LiveTaxReturns(b, tax, PEOPLE, door, () => clock.day, (c) => door.countries.includes(c));
    return { b, clock, tax, door, X, A };
}
/** A journal typed by hand and approved by a second person; returns the posted journal's id. */
function journal(b, date, ref, lines, key) {
    const p = b.sendKeyed({ date, lines, ref, by: "johnny", key });
    assert.ok(p.ok, p.why ?? "");
    assert.ok(b.approvePending(p.id, "ana").ok);
    const id = b.gl.posted(key);
    assert.ok(id);
    return id;
}
const bal = (b, a) => b.entries.reduce((s, e) => s + e.lines.reduce((x, [c, d, cr]) => (c === a ? x + cr - d : x), 0), 0); // credits less debits
test("ERP-12B: boxes agree to the ledger, nothing is filed without a person, and filing is only through the integration", () => {
    const { b, clock, door, X, A } = setUp();
    // 1. Registrations: by finance only; an account and a code belong to one registration; the layout names real codes.
    const ie = { id: "VAT-IE", country: "IE", number: "IE-SAMPLE-1", period: "month", start: "2026-11-01", out: ["2100"], inp: ["1400"], owed: A.ieOwed, codes: ["IE-S", "IE-R", "IE-X", "IE-RC", "IE-IN", "IE-RCP"], plainSale: "IE-S", plainBuy: "IE-IN" };
    assert.equal(X.register(ie, "lee").why, "fa_why_role");
    assert.equal(X.register({ ...ie, start: "2026-11-15" }, "johnny").why, "vr_why_registration", "a period starts on the first of a month");
    assert.ok(X.register(ie, "johnny").ok);
    const de = { id: "VAT-DE", country: "DE", number: "DE-SAMPLE-2", period: "month", start: "2026-11-01", out: [A.deOut], inp: [A.deIn], owed: A.deOwed, codes: ["DE-S", "DE-X", "DE-RC", "DE-IN"] };
    assert.equal(X.register({ ...de, out: ["2100"] }, "johnny").why, "vr_why_taken", "Ireland's account");
    assert.equal(X.register({ ...de, codes: ["DE-S", "IE-X"] }, "johnny").why, "vr_why_taken", "Ireland's code");
    assert.ok(X.register(de, "johnny").ok);
    assert.ok(X.register({ id: "VAT-FR", country: "FR", number: "FR-SAMPLE-3", period: "month", start: "2026-11-01", out: [A.frOut], inp: [A.frIn], owed: A.frOwed, codes: ["FR-S", "FR-X", "FR-RC", "FR-IN"] }, "johnny").ok);
    assert.equal(X.prepare("VAT-IE", "johnny").why, "vr_why_layout", "no boxes yet");
    assert.equal(X.setLayout("VAT-IE", [box("T1a", "tax", "sale", ["DE-S"])], [tot("T3", [["T1a", 1]])], "T3", "johnny").why, "vr_why_layout", "another registration's code");
    assert.ok(X.setLayout("VAT-IE", [box("T1a", "tax", "sale", ["IE-S", "IE-R"]), box("T1b", "tax", "purchase", ["IE-RCP"]), box("T2", "tax", "purchase", ["IE-IN", "IE-RCP"]), box("NS", "net", "sale", ["IE-S", "IE-R"]),
        box("EX", "net", "sale", ["IE-X"]), box("ES2", "net", "sale", ["IE-RC"]), box("NP", "net", "purchase", ["IE-IN", "IE-RCP"])], [tot("T1", [["T1a", 1], ["T1b", 1]]), tot("T3", [["T1", 1], ["T2", -1]])], "T3", "johnny").ok);
    assert.ok(X.setLayout("VAT-DE", [box("81", "net", "sale", ["DE-S"]), box("81T", "tax", "sale", ["DE-S"]), box("21", "net", "sale", ["DE-RC"]), box("48", "net", "sale", ["DE-X"]), box("66", "tax", "purchase", ["DE-IN"])], [tot("83", [["81T", 1], ["66", -1]])], "83", "johnny").ok);
    assert.ok(X.setLayout("VAT-FR", [box("A1", "net", "sale", ["FR-S"]), box("08", "tax", "sale", ["FR-S"]), box("E2", "net", "sale", ["FR-X"]), box("A3", "net", "sale", ["FR-RC"]), box("20", "tax", "purchase", ["FR-IN"])], [tot("28", [["08", 1], ["20", -1]])], "28", "johnny").ok);
    // 2. November in Ireland. Simple documents take the usual code by themselves, because their tax is exactly 23 % of their net.
    //    S1 cash sale 1,000.00 -> tax 230.00.  S2 credit sale 12,345.67 -> 12,345.67 x 23 % = 2,839.5041 -> 2,839.50.
    assert.ok(b.sale({ date: "2026-11-03", net: 100_000, taxBp: 2300, way: "cash", ref: "S1", by: "lee" }).ok);
    assert.ok(b.sale({ date: "2026-11-05", net: 1_234_567, taxBp: 2300, way: "credit", ref: "S2", by: "lee", customer: "Fabrikam", due: "2026-12-05" }).ok);
    //    S8 credit note on S2: 1,000.00 and its 230.00 back.
    assert.ok(b.creditNote({ date: "2026-11-20", customer: "Fabrikam", invoice: "S2", net: 100_000, taxBp: 2300, reason: "returned", ref: "CN-S8", by: "lee" }).ok);
    //    P1 supplier bill 4,000.00 + 920.00, approved by a second person.  P2 cost paid 600.00 + 138.00.
    const p1 = b.enterBill({ date: "2026-11-06", supplier: "Northwind", number: "NW-1", account: "6000", net: 400_000, taxBp: 2300, by: "lee" });
    assert.ok(p1.ok, p1.why ?? "");
    assert.ok(b.approveBill(p1.id, "ana").ok);
    assert.ok(b.expense({ date: "2026-11-07", account: "6000", net: 60_000, taxBp: 2300, way: "bank", ref: "P2", by: "ana" }).ok);
    X.scan();
    const auto = X.lines.filter((l) => l.src === "plain");
    assert.deepEqual(auto.map((l) => [l.code, l.net, l.tax]), [["IE-S", 100_000, 23_000], ["IE-S", 1_234_567, 283_950], ["IE-S", -100_000, -23_000], ["IE-IN", 400_000, 92_000], ["IE-IN", 60_000, 13_800]]);
    //    S3 at the reduced rate: 20,000.00 x 13.5 % = 2,700.00. It does not fit the usual code, so it waits for a person.
    const s3 = b.invoiceFromSales({ date: "2026-11-10", customer: "Fabrikam", due: "2026-12-10", no: "IE-INV-3", income: [["4000", 2_000_000]], taxes: [["2100", 270_000]], by: "lee" });
    assert.ok(s3.ok, s3.why ?? "");
    X.scan();
    assert.equal(X.linesOf(s3.id).length, 0);
    assert.equal(X.code(s3.id, "sale", [{ code: "IE-R", net: 2_000_000 }], "lee").why, "fa_why_role");
    assert.equal(X.code(s3.id, "sale", [{ code: "IE-S", net: 2_000_000 }], "johnny").why, "vr_why_differs", "23 % would be 4,600.00, the journal holds 2,700.00");
    assert.equal(X.code(s3.id, "sale", [{ code: "IE-R", net: 1_999_990 }], "johnny").why, "vr_why_differs", "2,699.99 is one cent short");
    assert.ok(X.code(s3.id, "sale", [{ code: "IE-R", net: 2_000_000 }], "johnny").ok);
    //    S4 a mixed invoice handed over with its own parts: 5,000.00 at 23 % = 1,150.00; 3,000.00 at 13.5 % = 405.00; 2,500.00 exempt.
    const s4 = b.invoiceFromSales({ date: "2026-11-12", customer: "Fabrikam", due: "2026-12-12", no: "IE-INV-4", income: [["4000", 1_050_000]], taxes: [["2100", 155_500]], by: "lee" });
    assert.ok(s4.ok);
    assert.equal(X.take(s4.id, "sale", [{ code: "IE-S", net: 500_000, tax: 115_000 }, { code: "IE-R", net: 300_000, tax: 40_501 }, { code: "IE-X", net: 250_000, tax: 0 }]).why, "vr_why_differs", "one cent more than the journal");
    assert.ok(X.take(s4.id, "sale", [{ code: "IE-S", net: 500_000, tax: 115_000 }, { code: "IE-R", net: 300_000, tax: 40_500 }, { code: "IE-X", net: 250_000, tax: 0 }]).ok);
    //    S5 services to a business abroad (reverse charge, 8,000.00), S6 an exempt sale (1,500.00), S7 outside the tax (400.00): no tax
    //    in the journal, so each is coded by a person or marked as outside every return with a reason.
    const s5 = b.invoiceFromSales({ date: "2026-11-14", customer: "Adatum", due: "2026-12-14", no: "IE-INV-5", income: [["4000", 800_000]], taxes: [], by: "lee" });
    assert.ok(s5.ok);
    const s6 = b.sale({ date: "2026-11-15", net: 150_000, taxBp: 0, way: "cash", ref: "S6", by: "lee" }), s7 = b.sale({ date: "2026-11-16", net: 40_000, taxBp: 0, way: "cash", ref: "S7", by: "lee" });
    assert.ok(s6.ok && s7.ok);
    assert.deepEqual(X.untaxedSales("2026-11-30").map((e) => e.ref), ["IE-INV-5", "S6", "S7"]);
    assert.ok(X.code(s5.id, "sale", [{ code: "IE-RC", net: 800_000 }], "johnny").ok);
    assert.ok(X.code(s6.id, "sale", [{ code: "IE-X", net: 150_000 }], "johnny").ok);
    assert.equal(X.outside(s7.id, " ", "johnny").why, "fa_why_reason");
    assert.ok(X.outside(s7.id, "Deposit handed back, not a supply", "johnny").ok);
    assert.equal(X.untaxedSales("2026-11-30").length, 0);
    //    P3 services bought from abroad for 2,000.00: the buyer accounts for the tax, 2,000.00 x 23 % = 460.00 on both sides.
    assert.ok(b.expense({ date: "2026-11-18", account: "6000", net: 200_000, taxBp: 0, way: "bank", ref: "P3", by: "ana" }).ok);
    const rc = journal(b, "2026-11-18", "P3 reverse charge", [["1400", 46_000, 0], ["2100", 0, 46_000]], "t:rc");
    assert.equal(X.code(rc, "purchase", [{ code: "IE-RCP", net: 200_000 }], "johnny").why, "vr_why_differs", "without the output side the journal's 2100 is not explained");
    assert.ok(X.code(rc, "purchase", [{ code: "IE-RCP", net: 200_000, self: "2100" }], "johnny").ok);
    //    A journal put on the tax account by mistake (50.00): nobody can give it a code.
    const oops = journal(b, "2026-11-21", "Typed on the wrong account", [["6000", 5_000, 0], ["2100", 0, 5_000]], "t:oops");
    // 3. Germany and France: every document comes with its own parts or is coded by a person.
    //    G1 25,000.00 x 19 % = 4,750.00.  G2 999.99 x 19 % = 189.9981 -> 190.00.  G5 credit note on G1: 2,000.00 and 380.00 back.
    const g1 = b.invoiceFromSales({ date: "2026-11-04", customer: "Tailspin", due: "2026-12-04", no: "DE-INV-1", income: [["4000", 2_500_000]], taxes: [[A.deOut, 475_000]], by: "lee" });
    const g2 = b.invoiceFromSales({ date: "2026-11-09", customer: "Tailspin", due: "2026-12-09", no: "DE-INV-2", income: [["4000", 99_999]], taxes: [[A.deOut, 19_000]], by: "lee" });
    assert.ok(g1.ok && g2.ok);
    assert.equal(trFromSales(X, [{ no: "DE-INV-1", entry: g1.id, lines: [{ parts: [{ code: "DE-S", net: 2_500_000, tax: 475_000 }] }] }, { no: "DE-INV-2", entry: g2.id, lines: [{ parts: [{ code: "DE-S", net: 99_999, tax: 19_000 }] }] }]), 2);
    const g3 = b.invoiceFromSales({ date: "2026-11-11", customer: "Adatum", due: "2026-12-11", no: "DE-INV-3", income: [["4000", 600_000]], taxes: [], by: "lee" });
    const g4 = b.invoiceFromSales({ date: "2026-11-13", customer: "Tailspin", due: "2026-12-13", no: "DE-INV-4", income: [["4000", 120_000]], taxes: [], by: "lee" });
    assert.ok(g3.ok && g4.ok);
    assert.ok(X.code(g3.id, "sale", [{ code: "DE-RC", net: 600_000 }], "johnny").ok);
    assert.ok(X.code(g4.id, "sale", [{ code: "DE-X", net: 120_000 }], "johnny").ok);
    const g5 = b.creditNoteFromSales({ date: "2026-11-25", customer: "Tailspin", invoice: "DE-INV-1", income: [["4000", 200_000]], taxes: [[A.deOut, 38_000]], reason: "returned", ref: "DE-CN-1", by: "lee" });
    assert.ok(g5.ok, g5.why ?? "");
    assert.ok(X.take(g5.id, "sale", [{ code: "DE-S", net: -200_000, tax: -38_000 }]).ok);
    //    GP1 a German purchase 3,000.00 + 19 % = 570.00.
    const gp1 = journal(b, "2026-11-17", "DE purchase", [["6000", 300_000, 0], [A.deIn, 57_000, 0], ["1020", 0, 357_000]], "t:gp1");
    assert.ok(X.code(gp1, "purchase", [{ code: "DE-IN", net: 300_000 }], "johnny").ok);
    //    F1 10,000.01 x 20 % = 2,000.002 -> 2,000.00.  F2 exempt 750.00.  F3 reverse charge 4,300.00.  FP1 purchases 15,000.00 + 3,000.00.
    const f1 = b.invoiceFromSales({ date: "2026-11-08", customer: "Wingtip", due: "2026-12-08", no: "FR-INV-1", income: [["4000", 1_000_001]], taxes: [[A.frOut, 200_000]], by: "lee" });
    const f2 = b.invoiceFromSales({ date: "2026-11-19", customer: "Wingtip", due: "2026-12-19", no: "FR-INV-2", income: [["4000", 75_000]], taxes: [], by: "lee" });
    const f3 = b.invoiceFromSales({ date: "2026-11-22", customer: "Adatum", due: "2026-12-22", no: "FR-INV-3", income: [["4000", 430_000]], taxes: [], by: "lee" });
    assert.ok(f1.ok && f2.ok && f3.ok);
    assert.ok(X.code(f1.id, "sale", [{ code: "FR-S", net: 1_000_001 }], "johnny").ok);
    assert.ok(X.code(f2.id, "sale", [{ code: "FR-X", net: 75_000 }], "johnny").ok);
    assert.ok(X.code(f3.id, "sale", [{ code: "FR-RC", net: 430_000 }], "johnny").ok);
    const fp1 = journal(b, "2026-11-24", "FR purchases", [["6000", 1_500_000, 0], [A.frIn, 300_000, 0], ["1020", 0, 1_800_000]], "t:fp1");
    assert.ok(X.code(fp1, "purchase", [{ code: "FR-IN", net: 1_500_000 }], "johnny").ok);
    // 4. A return is prepared only once its period has ended, by finance, one at a time.
    assert.equal(trPeriodEnd("2026-11-01", "month"), "2026-11-30");
    assert.equal(trPeriodEnd("2027-01-01", "quarter"), "2027-03-31");
    assert.equal(trPeriodEnd("2028-02-01", "month"), "2028-02-29");
    assert.equal(X.prepare("VAT-IE", "johnny").why, "vr_why_not_ended", "30 November is not over");
    clock.day = "2026-12-10";
    assert.equal(X.prepare("VAT-IE", "lee").why, "fa_why_role");
    const rIE = X.prepare("VAT-IE", "johnny").id, rDE = X.prepare("VAT-DE", "johnny").id, rFR = X.prepare("VAT-FR", "johnny").id;
    assert.equal(X.prepare("VAT-IE", "johnny").why, "vr_why_open");
    //    Ireland does not agree yet: the mistaken 50.00 sits on 2100 with no tax line.
    //    Ledger 2100 = 230.00 + 2,839.50 + 2,700.00 + 1,555.00 - 230.00 + 460.00 + 50.00 = 7,604.50; lines = 7,554.50.
    assert.deepEqual(X.ret(rIE).recon, [{ account: "2100", ledger: 760_450, lines: 755_450, diff: 5_000 }, { account: "1400", ledger: 151_800, lines: 151_800, diff: 0 }]);
    assert.deepEqual(X.ret(rIE).uncoded, [oops]);
    assert.equal(X.sendForReview(rIE, "johnny").why, "vr_why_uncoded");
    assert.equal(X.ret(rIE).state, "draft");
    //    Johnny reverses the mistake in the books; a journal and its reversal cancel, and the return agrees.
    const rv = b.reverseJournal(oops, { date: "2026-11-21", reason: "Typed on the wrong account", authority: "ana", by: "johnny" });
    assert.ok(rv.ok, rv.why ?? "");
    if (b.pending.some((p) => p.id === rv.id))
        assert.ok(b.approvePending(rv.id, "ana").ok);
    assert.ok(X.refresh(rIE).ok);
    assert.equal(X.problem(rIE), null);
    //    Ireland's boxes, by hand:
    //    T1a = 230.00 + 2,839.50 + 2,700.00 + (1,150.00 + 405.00) - 230.00 = 7,094.50;  T1b = 460.00;  T1 = 7,554.50
    //    T2  = 920.00 + 138.00 + 460.00 = 1,518.00;  T3 = 7,554.50 - 1,518.00 = 6,036.50
    //    NS  = 1,000.00 + 12,345.67 + 20,000.00 + 5,000.00 + 3,000.00 - 1,000.00 = 40,345.67
    //    EX  = 2,500.00 + 1,500.00 = 4,000.00;  ES2 = 8,000.00;  NP = 4,000.00 + 600.00 + 2,000.00 = 6,600.00
    assert.deepEqual(X.ret(rIE).boxes, { T1a: 709_450, T1b: 46_000, T2: 151_800, NS: 4_034_567, EX: 400_000, ES2: 800_000, NP: 660_000 });
    assert.deepEqual(X.ret(rIE).totals, { T1: 755_450, T3: 603_650 });
    assert.deepEqual(X.ret(rIE).recon, [{ account: "2100", ledger: 755_450, lines: 755_450, diff: 0 }, { account: "1400", ledger: 151_800, lines: 151_800, diff: 0 }]);
    assert.equal(bal(b, "2100"), 755_450, "the ledger itself");
    assert.equal(-bal(b, "1400"), 151_800);
    //    Germany: 81 = 25,000.00 + 999.99 - 2,000.00 = 23,999.99; 81T = 4,750.00 + 190.00 - 380.00 = 4,560.00; 66 = 570.00; 83 = 3,990.00
    assert.deepEqual(X.ret(rDE).boxes, { "81": 2_399_999, "81T": 456_000, "21": 600_000, "48": 120_000, "66": 57_000 });
    assert.deepEqual(X.ret(rDE).totals, { "83": 399_000 });
    assert.equal(bal(b, A.deOut), 456_000);
    assert.equal(-bal(b, A.deIn), 57_000);
    //    France: 08 = 2,000.00; 20 = 3,000.00; 28 = -1,000.00 (the authority owes the business)
    assert.deepEqual(X.ret(rFR).boxes, { A1: 1_000_001, "08": 200_000, E2: 75_000, A3: 430_000, "20": 300_000 });
    assert.deepEqual(X.ret(rFR).totals, { "28": -100_000 });
    assert.equal(bal(b, A.frOut), 200_000);
    assert.equal(-bal(b, A.frIn), 300_000);
    // 5. Review: never the preparer, never staff; and never on books that changed since it was sent.
    assert.equal(X.file(rIE, "johnny").why, "fa_why_state", "nothing is filed before review");
    assert.equal(door.got.length, 0);
    for (const r of [rIE, rDE, rFR])
        assert.ok(X.sendForReview(r, "johnny").ok, r);
    assert.equal(X.review(rIE, true, "johnny").why, "acl_why_own");
    assert.equal(X.review(rIE, true, "lee").why, "fa_why_role");
    assert.equal(X.review(rDE, false, "ana").why, "fa_why_reason");
    //    A German invoice dated 27 November is posted while the return waits: 1,000.00 + 190.00. The review refuses and it is a draft again.
    const g6 = b.invoiceFromSales({ date: "2026-11-27", customer: "Tailspin", due: "2026-12-27", no: "DE-INV-6", income: [["4000", 100_000]], taxes: [[A.deOut, 19_000]], by: "lee" });
    assert.ok(g6.ok);
    assert.equal(X.review(rDE, true, "ana").why, "vr_why_changed");
    assert.equal(X.ret(rDE).state, "draft");
    assert.equal(X.problem(rDE), "vr_why_uncoded");
    assert.ok(X.take(g6.id, "sale", [{ code: "DE-S", net: 100_000, tax: 19_000 }]).ok);
    assert.ok(X.sendForReview(rDE, "johnny").ok);
    //    81 = 23,999.99 + 1,000.00 = 24,999.99; 81T = 4,560.00 + 190.00 = 4,750.00; 83 = 4,750.00 - 570.00 = 4,180.00
    assert.deepEqual([X.ret(rDE).boxes["81"], X.ret(rDE).boxes["81T"], X.ret(rDE).totals["83"]], [2_499_999, 475_000, 418_000]);
    for (const r of [rIE, rDE, rFR])
        assert.ok(X.review(r, true, "ana").ok, r);
    assert.equal(X.uncode(s3.id, "johnny").why, "vr_why_closed", "a line of a reviewed return never changes");
    assert.equal(X.code(s3.id, "sale", [{ code: "IE-R", net: 2_000_000 }], "johnny").why, "vr_why_closed");
    assert.equal(X.setLayout("VAT-IE", [box("T1a", "tax", "sale", ["IE-S"])], [tot("T3", [["T1a", 1]])], "T3", "johnny").why, "vr_why_open");
    // 6. Filing: by a person, only through the signed connection; the authority's answer alone moves it on.
    assert.equal(X.file(rIE, "lee").why, "fa_why_role");
    assert.equal(X.file(rFR, "omar").why, "vr_soon", "no connection is signed in France");
    assert.equal(X.ret(rFR).state, "approved");
    assert.equal(door.got.length, 0);
    assert.ok(X.file(rIE, "omar").ok);
    assert.ok(X.file(rDE, "omar").ok);
    assert.deepEqual(door.got.map((p) => [p.id, p.country, p.number, p.from, p.to]), [[`${rIE}.1`, "IE", "IE-SAMPLE-1", "2026-11-01", "2026-11-30"], [`${rDE}.1`, "DE", "DE-SAMPLE-2", "2026-11-01", "2026-11-30"]]);
    assert.deepEqual(Object.fromEntries(door.got[0].boxes.map((x) => [x.id, x.amount])), { ...X.ret(rIE).boxes, ...X.ret(rIE).totals }, "exactly the reviewed figures were sent");
    assert.equal(X.ret(rIE).state, "sent", "sent is not accepted");
    assert.equal(X.file(rIE, "omar").why, "fa_why_state", "never twice");
    assert.equal(X.answer(rIE, { state: "confirmed" }).why, "fa_why_state", "confirmed needs the authority's receipt");
    assert.ok(X.answer(rIE, { state: "accepted" }).ok);
    assert.ok(X.answer(rIE, { state: "accepted" }).ok, "a repeat changes nothing");
    assert.ok(X.answer(rIE, { state: "confirmed", receipt: "ROS-778" }).ok);
    assert.equal(X.answer(rIE, { state: "accepted" }).why, "fa_why_state", "never backwards");
    assert.equal(X.answer(rIE, { state: "failed", reason: "x" }).why, "fa_why_state");
    assert.deepEqual([X.ret(rIE).state, X.ret(rIE).receipt], ["confirmed", "ROS-778"]);
    //    Germany is refused by the authority: prepared again as version 2, reviewed again, filed again.
    assert.ok(X.answer(rDE, { state: "failed", reason: "Tax number not active for this period" }).ok);
    assert.equal(X.ret(rDE).state, "failed");
    assert.equal(X.settle(rDE, "johnny").why, "fa_why_state", "nothing is settled on a refused return");
    assert.equal(X.again(rDE, "", "johnny").why, "fa_why_reason");
    assert.ok(X.again(rDE, "Authority reactivated the number", "johnny").ok);
    assert.equal(X.file(rDE, "omar").why, "fa_why_state", "a new version is reviewed first");
    assert.ok(X.sendForReview(rDE, "johnny").ok);
    assert.ok(X.review(rDE, true, "omar").ok);
    assert.ok(X.file(rDE, "ana").ok);
    assert.equal(door.got.at(-1).id, `${rDE}.2`);
    assert.ok(X.answer(rDE, { state: "confirmed", receipt: "ELSTER-4410" }).ok);
    //    France: where no connection is signed the business files itself and records the reference; it is never shown as filed here.
    assert.equal(X.recordOutside(rFR, " ", "omar").why, "vr_why_ref");
    assert.equal(X.recordOutside(rFR, "FR-2026-11-0042", "lee").why, "fa_why_role");
    assert.ok(X.recordOutside(rFR, "FR-2026-11-0042", "omar").ok);
    assert.deepEqual([X.ret(rFR).state, X.ret(rFR).receipt, X.ret(rFR).submission], ["outside", "", ""]);
    assert.equal(door.got.filter((p) => p.country === "FR").length, 0);
    // 7. Settling: one journal a second person approves, once; the tax accounts of the period clear to the account owed.
    //    Ireland: Dr 2100 7,554.50; Cr 1400 1,518.00; Cr owed 6,036.50.
    const st = X.settle(rIE, "johnny");
    assert.ok(st.ok, st.why);
    assert.equal(X.settle(rIE, "johnny").why, "fa_why_state");
    assert.equal(bal(b, "2100"), 755_450, "not posted until the second person approves");
    assert.ok(b.approvePending(st.id, "ana").ok);
    assert.deepEqual([bal(b, "2100"), bal(b, "1400"), bal(b, A.ieOwed)], [0, 0, 603_650]);
    //    France: Dr 2100.2 2,000.00; Cr 1400.2 3,000.00; Dr owed 1,000.00 (a refund due).
    const sf = X.settle(rFR, "johnny");
    assert.ok(sf.ok, sf.why);
    assert.ok(b.approvePending(sf.id, "ana").ok);
    assert.deepEqual([bal(b, A.frOut), bal(b, A.frIn), bal(b, A.frOwed)], [0, 0, -100_000]);
    // 8. December in Germany, with a document dated in November that arrives after November closed (1,000.00 + 190.00): it joins
    //    December and is shown as late. November's return does not move, and the settlement journals are no part of any return.
    const nov = JSON.stringify([X.ret(rIE).boxes, X.ret(rDE).boxes, X.ret(rDE).hash]);
    const late = b.invoiceFromSales({ date: "2026-11-28", customer: "Tailspin", due: "2026-12-28", no: "DE-INV-7", income: [["4000", 100_000]], taxes: [[A.deOut, 19_000]], by: "lee" });
    const dec = b.invoiceFromSales({ date: "2026-12-15", customer: "Tailspin", due: "2027-01-15", no: "DE-INV-8", income: [["4000", 200_000]], taxes: [[A.deOut, 38_000]], by: "lee" });
    assert.ok(late.ok && dec.ok);
    assert.ok(X.take(late.id, "sale", [{ code: "DE-S", net: 100_000, tax: 19_000 }]).ok);
    assert.ok(X.take(dec.id, "sale", [{ code: "DE-S", net: 200_000, tax: 38_000 }]).ok);
    assert.equal(X.prepare("VAT-DE", "johnny").why, "vr_why_not_ended");
    clock.day = "2027-01-05";
    const dDE = X.prepare("VAT-DE", "johnny").id, D = X.ret(dDE);
    //    81 = 1,000.00 + 2,000.00 = 3,000.00; 81T = 190.00 + 380.00 = 570.00; 83 = 570.00
    assert.deepEqual([D.from, D.to, D.late, D.boxes["81"], D.boxes["81T"], D.totals["83"]], ["2026-12-01", "2026-12-31", 1, 300_000, 57_000, 57_000]);
    assert.deepEqual(D.recon, [{ account: A.deOut, ledger: 57_000, lines: 57_000, diff: 0 }, { account: A.deIn, ledger: 0, lines: 0, diff: 0 }]);
    assert.equal(X.problem(dDE), null);
    assert.equal(JSON.stringify([X.ret(rIE).boxes, X.ret(rDE).boxes, X.ret(rDE).hash]), nov, "a closed return never changes");
    //    Ireland's December is empty of tax lines and agrees, although the settlement journal moved 2100 and 1400 in December.
    const dIE = X.prepare("VAT-IE", "johnny").id;
    assert.deepEqual(X.ret(dIE).recon.map((x) => x.diff), [0, 0]);
    assert.deepEqual(X.ret(dIE).lines, []);
    assert.equal(X.ret(dIE).totals["T3"], 0);
    //    Every tax line sits in exactly one return.
    const seen = X.returns.flatMap((r) => r.lines);
    assert.equal(new Set(seen).size, seen.length);
    assert.equal(seen.length, X.lines.length);
    //    The log holds who did what; the only filings are the three a person sent through the connection.
    assert.equal(X.log.filter((l) => l.what === "filed").length, 3);
    assert.ok(X.log.filter((l) => l.what === "filed").every((l) => ["omar", "ana"].includes(l.by)));
    assert.equal(X.log.filter((l) => l.what === "file_refused").length, 1);
    assert.equal(door.got.length, 3);
});
